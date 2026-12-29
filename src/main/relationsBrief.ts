import type { Table } from "./table";
import type { HiddenFilter } from "./playerHidden";
import {
  partyNames,
  peopleInPlay,
  readRelations,
  sceneKey,
  toneNote,
} from "./relations";
import {
  bondsAbout,
  briefPeople,
  fold,
  grievances,
  namedIn,
  recordLine,
  sameName,
  type BriefPerson,
  type RecordEntry,
  type RelationsFile,
} from "../shared/bonds";

// What each console is handed about the people in play: the record between them and the party, and the party's bonds.
// The AI player gets it with every hand-over (it owns its characters' relationships and tone); the GM gets it with
// its prompts. A warm line about someone the party has bad blood with is handed back once per scene.

interface Character {
  sheet: string;
  name: string;
}

/** How many hand-overs before someone already briefed in the same scene is briefed again. */
const REBRIEF_AFTER = 12;
/** How many hand-overs between full catch-ups (the Player's conversation may have been compacted in between). */
const CATCH_UP_EVERY = 40;

/** The record as the AI player may see it: nothing read from a line that answered one of the player's whispers. */
function playerRecord(
  rel: RelationsFile,
  hidden: HiddenFilter | null,
): RelationsFile {
  return hidden
    ? {
        ...rel,
        record: rel.record.filter(
          (e) => !(e.seq !== undefined && hidden.seq(e.seq)),
        ),
      }
    : rel;
}

/** Party members with no bond toward people the record says hold a grievance against the party. */
export function missingBonds(
  entries: RecordEntry[],
  rel: RelationsFile,
  characters: Character[],
  limit = 10,
): { character: string; about: string }[] {
  const out: { character: string; about: string }[] = [];
  for (const e of grievances(entries)) {
    if (e.struck) continue;
    const target = e.factions[0] ?? e.whom[0];
    if (!target) continue;
    for (const c of characters) {
      const mine = rel.bonds.filter(
        (b) => b.character === c.sheet.toLowerCase(),
      );
      const has = [...e.whom, ...e.factions].some((n) =>
        mine.some((b) => sameName(b.about, n)),
      );
      if (
        !has &&
        !out.some((m) => m.character === c.name && sameName(m.about, target))
      )
        out.push({ character: c.name, about: target });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

function missingText(
  missing: { character: string; about: string }[],
): string | null {
  if (!missing.length) return null;
  const by = new Map<string, string[]>();
  for (const m of missing)
    by.set(m.character, [...(by.get(m.character) ?? []), m.about]);
  return (
    `Bonds to write before you answer (with the bond tool, in each character's own voice: what they feel and why): ` +
    [...by]
      .map(([c, list]) => `${c} has none for ${list.join(", ")}`)
      .join("; ") +
    ". Bonds are how your characters remember who they have wronged and who has wronged them."
  );
}

/** The AI player's briefings, one per hand-over. Restarted with the Player console. */
export class PlayerBriefing {
  private briefed = new Map<string, number>();
  private scene: string | null = null;
  private steps = 0;
  private known: Set<string> | null = null;
  private lastCatchUp = -Infinity;
  private toneChecked = new Set<string>();

  reset(): void {
    this.briefed.clear();
    this.scene = null;
    this.steps = 0;
    this.known = null;
    this.lastCatchUp = -Infinity;
    this.toneChecked.clear();
  }

  /** What to add to a hand-over: a catch-up now and then, what is new on the record, who is here, and missing bonds. */
  async forStep(
    t: Table,
    o: { mine: Character[]; text: string; hidden: HiddenFilter | null },
  ): Promise<string | null> {
    this.steps++;
    const rel = playerRecord(await readRelations(t, o.hidden), o.hidden);
    const live = rel.record.filter((e) => !e.struck);
    const parts: string[] = [];
    const scene = sceneKey(t);
    if (scene !== this.scene) {
      this.scene = scene;
      this.briefed.clear();
      this.toneChecked.clear();
    }
    let missing: { character: string; about: string }[] = [];
    if (
      this.known === null ||
      this.steps - this.lastCatchUp >= CATCH_UP_EVERY
    ) {
      this.lastCatchUp = this.steps;
      this.known = new Set(live.map((e) => e.id));
      const bonds = o.mine.map((c) => {
        const mine = rel.bonds.filter(
          (b) => b.character === c.sheet.toLowerCase(),
        );
        return `${c.name}: ${mine.length ? "\n" + mine.map((b) => `  - ${b.about}: ${b.text}`).join("\n") : "(no bonds written yet)"}`;
      });
      parts.push(
        "Where your characters stand (the app's record of what the party has done to and for people, and your characters' bonds; " +
          "the journal, through records, has the story so far):\n" +
          `Bonds:\n${bonds.join("\n")}` +
          (live.length
            ? `\nOn the record (latest ${Math.min(live.length, 15)}):\n${live
                .slice(-15)
                .map((e) => `- ${recordLine(e)}`)
                .join("\n")}`
            : "\nNothing on the record yet."),
      );
      missing = missingBonds(live, rel, o.mine);
    } else {
      const fresh = live.filter((e) => !this.known!.has(e.id));
      for (const e of fresh) this.known.add(e.id);
      if (fresh.length) {
        parts.push(
          `New on the record since your last turn:\n${fresh.map((e) => `- ${recordLine(e)}`).join("\n")}`,
        );
        missing = missingBonds(fresh, rel, o.mine);
      }
    }
    const people = peopleInPlay(t, rel, o.text, { gm: false }).filter((p) => {
      const last = this.briefed.get(fold(p.name));
      return last === undefined || this.steps - last >= REBRIEF_AFTER;
    });
    if (people.length) {
      const b = briefPeople(people, rel, o.mine);
      for (const p of people) this.briefed.set(fold(p.name), this.steps);
      if (b.text)
        parts.push(
          `Who is here, and where your characters stand with them:\n${b.text}`,
        );
      for (const m of b.missing)
        if (
          !missing.some(
            (x) => x.character === m.character && sameName(x.about, m.about),
          )
        )
          missing.push(m);
    }
    const need = missingText(missing);
    if (need) parts.push(need);
    return parts.length ? parts.join("\n\n") : null;
  }

  /**
   * Before an answer goes to the GM: warm words near the name of someone the party has bad blood with are handed back
   * once per person and scene, with the record and the bonds. Null when the answer may go on.
   */
  async checkAnswer(
    t: Table,
    o: { mine: Character[]; answer: string; hidden: HiddenFilter | null },
  ): Promise<string | null> {
    const rel = playerRecord(await readRelations(t, o.hidden), o.hidden);
    const scene = sceneKey(t);
    const notes: string[] = [];
    for (const p of namedPeople(t, rel, o.answer, false)) {
      const key = `${scene}|${fold(p.name)}`;
      if (this.toneChecked.has(key)) continue;
      const note = toneNote(rel, p, o.answer, o.mine, "Your answer");
      if (!note) continue;
      this.toneChecked.add(key);
      notes.push(note);
    }
    if (!notes.length) return null;
    return (
      `((From the app: ${TONE_PLAYER_HEAD}\n\n${notes.join("\n\n")}\n\n` +
      "Your characters' history with them comes first and their personality second. If something in play has earned the warmth and their bonds say why, " +
      "send the same answer again. If not, rewrite it to fit the history (respect for a fair fighter can stay; friendliness cannot) and update the bonds if " +
      "they are missing. Nothing has been passed to the GM yet.))"
    );
  }
}

export const TONE_PLAYER_HEAD =
  "before your answer goes to the GM, a tone check.";

/** People the text names (cards, record names, factions), whatever the map shows. */
function namedPeople(
  t: Table,
  rel: RelationsFile,
  text: string,
  gm: boolean,
): BriefPerson[] {
  return peopleInPlay(t, rel, text, { gm, limit: 20 }).filter((p) =>
    [p.name, ...(p.aliases ?? [])].some((n) => namedIn(text, n)),
  );
}

/** The GM's side: the record and the party's bonds for the people in play, with its prompts, and the tone check on its lines. */
export class GmRelationHints {
  private sessions = new Map<
    string,
    { count: number; seen: Map<string, number>; scene: string }
  >();
  private toneChecked = new Set<string>();
  private toneScene = "";

  constructor(private readonly repeatAfter = 4) {}

  forget(sessionId: string): void {
    this.sessions.delete(sessionId);
  }

  async forPrompt(
    t: Table,
    text: string,
    sessionId: string,
  ): Promise<string | null> {
    if (!sessionId) return null;
    const rel = await readRelations(t);
    let s = this.sessions.get(sessionId);
    if (!s) {
      s = { count: 0, seen: new Map(), scene: "" };
      this.sessions.set(sessionId, s);
      if (this.sessions.size > 50)
        this.sessions.delete(this.sessions.keys().next().value as string);
    }
    s.count++;
    const scene = sceneKey(t);
    if (scene !== s.scene) {
      s.scene = scene;
      s.seen.clear();
    }
    const people = peopleInPlay(t, rel, text, { gm: true })
      .filter((p) => {
        const last = s!.seen.get(fold(p.name));
        return last === undefined || s!.count - last >= this.repeatAfter;
      })
      // Only people with something between them and the party; their facts come with the Fixed facts hints.
      .filter((p) => recordAboutAny(rel, p) || bondsAbout(rel.bonds, p).length)
      .map((p) => ({ ...p, facts: undefined }));
    if (!people.length) return null;
    for (const p of people) s.seen.set(fold(p.name), s.count);
    const b = briefPeople(people, rel, partyNames(t));
    if (!b.text) return null;
    return (
      "Where the party stands with people in play (the record of what happened between them, and the party members' bonds). " +
      "Play their side to fit it: people carry their dead and their grudges, and answer the party in character instead of mirroring its mood.\n" +
      b.text
    );
  }

  /** The tone check for one of the GM's lines: a note per person named with bad blood, once per scene. */
  async toneForLine(t: Table, line: string): Promise<string | null> {
    const scene = sceneKey(t);
    if (scene !== this.toneScene) {
      this.toneScene = scene;
      this.toneChecked.clear();
    }
    const rel = await readRelations(t);
    const notes: string[] = [];
    for (const p of namedPeople(t, rel, line, true)) {
      const key = fold(p.name);
      if (this.toneChecked.has(key)) continue;
      const note = toneNote(rel, p, line, partyNames(t), "This line");
      if (!note) continue;
      this.toneChecked.add(key);
      notes.push(note);
    }
    return notes.length ? notes.join("\n") : null;
  }
}

function recordAboutAny(rel: RelationsFile, p: BriefPerson): boolean {
  return rel.record.some(
    (e) =>
      !e.struck &&
      (e.whom.some((w) =>
        [p.name, ...(p.aliases ?? [])].some((n) => sameName(n, w)),
      ) ||
        e.factions.some(
          (f) => sameName(f, p.name) || (!!p.faction && sameName(f, p.faction)),
        )),
  );
}

/** The tone check's words for the GM, under the line check. */
export const TONE_GM_FOOTER =
  "History sets the tone: someone whose people the party killed or wronged does not turn friendly because a player is friendly. Unless something in play has earned it, play their grudge (respect for a fair fighter at most) and don't reward charm. If the warmth is earned, send the line again as it was.";
