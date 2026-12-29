import path from "node:path";
import { atomicWriteJson, readText } from "./fileStore";
import { readJsonl } from "./eventLog";
import { TableError } from "./jsonStore";
import { cardAliases, cardsNamedIn, fixedFacts } from "./continuity";
import type { Table } from "./table";
import type { HiddenFilter } from "./playerHidden";
import type { NpcCard } from "../shared/notes";
import type { LogLine } from "../shared/stage";
import {
  BOND_MAX,
  EMPTY_RELATIONS,
  RECORD_KEEP,
  RECORD_TEXT_MAX,
  bondsAbout,
  briefPeople,
  cleanRelations,
  fold,
  grievances,
  namedIn,
  recordAbout,
  recordLine,
  sameName,
  scanForRecord,
  warmCue,
  type BriefPerson,
  type Bond,
  type RecordEntry,
  type RecordKind,
  type RelationsFile,
} from "../shared/bonds";

// The record of what happened between the party and others, and the party's bonds, kept in the campaign folder
// (relations.json, no secrets in it: both consoles and the player may read all of it). The record reads itself from the
// table log as play goes on; the GM and the AI player add what the log can't show.

export const RELATIONS_FILE = "relations.json";

const file = (dir: string): string => path.join(dir, RELATIONS_FILE);
const queues = new Map<string, Promise<unknown>>();

/** One change at a time per campaign. */
function serial<T>(dir: string, fn: () => Promise<T>): Promise<T> {
  const prev = queues.get(dir) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  queues.set(
    dir,
    run.catch(() => undefined),
  );
  return run;
}

async function load(dir: string): Promise<RelationsFile> {
  try {
    return cleanRelations(JSON.parse(await readText(file(dir))));
  } catch {
    return { ...EMPTY_RELATIONS, record: [], bonds: [] };
  }
}

const save = (dir: string, rel: RelationsFile): Promise<void> =>
  atomicWriteJson(file(dir), {
    ...rel,
    record: rel.record.slice(-RECORD_KEEP),
  });

/** The party's names: player characters and companions. */
export function partyNames(t: Table): { sheet: string; name: string }[] {
  return t.sheets
    .list()
    .filter((s) => s.kind === "pc" || s.kind === "companion")
    .map((s) => ({ sheet: s.id, name: s.name }));
}

const today = (t: Table): number | null => {
  const d = t.campaign.current?.day;
  return typeof d === "number" ? d : null;
};

/** Read new table log lines into the record. The first time, the campaign's whole log (an older campaign catches up). */
async function syncInto(
  t: Table,
  rel: RelationsFile,
  hidden: HiddenFilter | null,
): Promise<boolean> {
  const recent = t.log.recent();
  const newest = recent.length ? recent[recent.length - 1].seq : 0;
  if (newest <= rel.scannedSeq) return false;
  const fromFile = recent.length && recent[0].seq > rel.scannedSeq + 1;
  const lines: LogLine[] = fromFile
    ? await readJsonl<LogLine>(
        path.join(t.dir, "logs", "table-log.jsonl"),
      ).catch(() => recent)
    : recent;
  const fresh = lines.filter(
    (l) => l.seq > rel.scannedSeq && !hidden?.seq(l.seq),
  );
  // A few lines before the first new one, so a death's cause can be found.
  const firstAt = lines.findIndex((l) => l.seq > rel.scannedSeq);
  const window =
    firstAt > 0
      ? [...lines.slice(Math.max(0, firstAt - 12), firstAt), ...fresh]
      : fresh;
  const cards = t.notes.cards();
  const found = scanForRecord(window, {
    party: partyNames(t).map((p) => p.name),
    people: cards.map((c) => ({
      name: c.name,
      aliases: cardAliases(c),
      ...(c.revealed && c.faction ? { faction: c.faction } : {}),
    })),
    // Lines read from the old log: their day is not known any more.
    day: fromFile ? null : today(t),
  }).filter((e) => (e.seq ?? 0) > rel.scannedSeq);
  for (const e of found) {
    if (rel.record.some((x) => x.id === e.id)) continue;
    // A person dies once (a second "Dead" is the same death shown again).
    if (
      e.kind === "killed" &&
      rel.record.some(
        (x) =>
          x.kind === "killed" &&
          x.whom.some((w) => e.whom.some((v) => sameName(w, v))),
      )
    )
      continue;
    rel.record.push(e);
  }
  rel.scannedSeq = newest;
  return true;
}

/** The relations file with the record brought up to date. */
export function readRelations(
  t: Table,
  hidden: HiddenFilter | null = null,
): Promise<RelationsFile> {
  return serial(t.dir, async () => {
    const rel = await load(t.dir);
    if (await syncInto(t, rel, hidden)) await save(t.dir, rel);
    return rel;
  });
}

export function changeRelations<T>(
  t: Table,
  fn: (rel: RelationsFile) => T,
): Promise<T> {
  return serial(t.dir, async () => {
    const rel = await load(t.dir);
    await syncInto(t, rel, null);
    const out = fn(rel);
    await save(t.dir, rel);
    return out;
  });
}

/** Add a line to the record (from the GM or the AI player). */
export async function addRecord(
  t: Table,
  e: {
    kind: RecordKind;
    text: string;
    whom?: string[];
    factions?: string[];
    by?: string[];
    day?: number | null;
  },
  source: "gm" | "player",
): Promise<RecordEntry> {
  const text = e.text.replace(/\s+/g, " ").trim();
  if (!text) throw new TableError("Say what happened.");
  if (text.length > RECORD_TEXT_MAX)
    throw new TableError(
      `Keep it to one line (under ${RECORD_TEXT_MAX} characters).`,
    );
  const whom = (e.whom ?? []).map((w) => w.trim()).filter(Boolean);
  const factions = (e.factions ?? []).map((w) => w.trim()).filter(Boolean);
  if (!whom.length && !factions.length)
    throw new TableError(
      "Say whom it happened to (whom) or which faction (factions).",
    );
  return changeRelations(t, (rel) => {
    const entry: RecordEntry = {
      id: `${source}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      day: e.day === undefined ? today(t) : e.day,
      time: new Date().toISOString(),
      kind: e.kind,
      text,
      whom,
      factions,
      by: (e.by ?? []).map((w) => w.trim()).filter(Boolean),
      source,
    };
    rel.record.push(entry);
    return entry;
  });
}

/** Strike a line from the record (a mistake or a retcon), or put it back. */
export async function strikeRecord(
  t: Table,
  id: string,
  struck: boolean,
  may?: (e: RecordEntry) => boolean,
): Promise<RecordEntry> {
  return changeRelations(t, (rel) => {
    const e = rel.record.find((x) => x.id === id);
    if (!e)
      throw new TableError(
        `No record line "${id}". List the record to see the ids.`,
      );
    if (may && !may(e))
      throw new TableError(
        "That line is not yours to strike. Ask the GM (Out of character).",
      );
    if (struck) e.struck = true;
    else delete e.struck;
    return e;
  });
}

/** Set (or with empty text, clear) one party member's bond toward a person or faction. */
export async function setBond(
  t: Table,
  character: string,
  about: string,
  text: string,
): Promise<Bond | null> {
  const a = about.replace(/\s+/g, " ").trim();
  const words = text.replace(/\s+/g, " ").trim();
  if (!a) throw new TableError("Say whom the bond is about.");
  if (words.length > BOND_MAX)
    throw new TableError(
      `Keep a bond under ${BOND_MAX} characters: what they feel and why.`,
    );
  const key = character.toLowerCase();
  return changeRelations(t, (rel) => {
    rel.bonds = rel.bonds.filter(
      (b) => !(b.character === key && sameName(b.about, a)),
    );
    if (!words) return null;
    const bond: Bond = {
      character: key,
      about: a,
      text: words,
      day: today(t),
      time: new Date().toISOString(),
    };
    rel.bonds.push(bond);
    return bond;
  });
}

/** Replace all of one character's bonds (the player editing them as text: one "About: feeling" per line). */
export async function replaceBonds(
  t: Table,
  character: string,
  textBlock: string,
): Promise<Bond[]> {
  const key = character.toLowerCase();
  const parsed: Bond[] = [];
  for (const raw of textBlock.split(/\r?\n/)) {
    const line = raw.replace(/^\s*[-*•]\s*/, "").trim();
    if (!line) continue;
    const m = /^([^:]{2,80}):\s*(.+)$/.exec(line);
    if (!m)
      throw new TableError(
        `Write each bond as "Who: what they feel and why". This line has no colon: "${line.slice(0, 60)}"`,
      );
    if (m[2].length > BOND_MAX)
      throw new TableError(
        `Keep each bond under ${BOND_MAX} characters ("${m[1].trim()}" is longer).`,
      );
    parsed.push({
      character: key,
      about: m[1].trim(),
      text: m[2].trim(),
      day: today(t),
      time: new Date().toISOString(),
    });
  }
  return changeRelations(t, (rel) => {
    const kept = new Map(
      rel.bonds
        .filter((b) => b.character === key)
        .map((b) => [`${fold(b.about)}|${b.text}`, b]),
    );
    // Unchanged lines keep the day they were written.
    const next = parsed.map((b) => kept.get(`${fold(b.about)}|${b.text}`) ?? b);
    rel.bonds = [...rel.bonds.filter((b) => b.character !== key), ...next];
    return next;
  });
}

export function bondsText(bonds: Bond[], character: string): string {
  return bonds
    .filter((b) => b.character === character.toLowerCase())
    .map((b) => `- ${b.about}: ${b.text}`)
    .join("\n");
}

// ---------------------------------------------------------------- who is in a scene

/** A card as a briefing person: for the AI player only what a revealed card shows. */
function cardPerson(c: NpcCard, gm: boolean): BriefPerson {
  const facts = gm || c.revealed ? fixedFacts(c.body) : null;
  return {
    name: c.name,
    aliases: cardAliases(c),
    ...((gm || c.revealed) && c.faction ? { faction: c.faction } : {}),
    ...((gm || c.revealed) && c.attitude ? { attitude: c.attitude } : {}),
    ...((gm || c.revealed) && c.status ? { status: c.status } : {}),
    ...(facts ? { facts } : {}),
  };
}

/**
 * The people and factions in play: tokens on the map (for the AI player only those the party can see), people on the
 * scene card, cards named in the text, and factions named in it. Party members are left out.
 */
export function peopleInPlay(
  t: Table,
  rel: RelationsFile,
  text: string,
  o: { gm: boolean; limit?: number },
): BriefPerson[] {
  const party = partyNames(t);
  const isParty = (n: string): boolean =>
    party.some((p) => sameName(p.name, n) || sameName(p.sheet, n));
  const cards = t.notes.cards().filter((c) => o.gm || c.revealed);
  const out: BriefPerson[] = [];
  const add = (p: BriefPerson): void => {
    if (isParty(p.name) || out.some((x) => sameName(x.name, p.name))) return;
    out.push(p);
  };
  const sceneCardIds = new Set(
    (t.view().places.card?.npcs ?? []).map((n) => n.id),
  );
  for (const tok of t.scene?.tokens ?? []) {
    if (
      tok.sheet &&
      party.some((p) => p.sheet.toLowerCase() === tok.sheet!.toLowerCase())
    )
      continue;
    if (!o.gm && (tok.hidden || !t.canSee(tok))) continue;
    const card =
      (tok.npc ? cards.find((c) => c.id === tok.npc) : undefined) ??
      cards.find((c) => sameName(c.name, tok.name));
    if (card) add(cardPerson(card, o.gm));
    else if (recordAbout(rel.record, { name: tok.name }).length)
      add({ name: tok.name });
  }
  for (const c of cards) if (sceneCardIds.has(c.id)) add(cardPerson(c, o.gm));
  for (const c of cardsNamedIn(cards, text, 8)) {
    const card = cards.find((x) => x.id === c.id);
    if (card) add(cardPerson(card, o.gm));
  }
  // People the record knows by name only (no card), and factions, when the text names them.
  const factions = new Set<string>();
  for (const c of cards) if (c.faction) factions.add(c.faction);
  for (const e of rel.record) {
    if (e.struck) continue;
    for (const f of e.factions) factions.add(f);
    for (const w of e.whom)
      if (namedIn(text, w) && !cards.some((c) => sameName(c.name, w)))
        add({ name: w });
  }
  for (const f of factions)
    if (namedIn(text, f) || namedIn(text, f.replace(/^the\s+/i, "")))
      add({ name: f });
  return out.slice(0, o.limit ?? 8);
}

/** A scene's key: a new map or a new scene card is a new scene. */
export function sceneKey(t: Table): string {
  const v = t.view();
  return `${t.scene?.id ?? ""}|${v.places.card?.id ?? ""}`;
}

// ---------------------------------------------------------------- the warmth check

export const TONE_HEADER = "Tone check (nothing has been shown yet)";

/** A note when a line is warm toward someone the party has bad blood with, or null. */
export function toneNote(
  rel: RelationsFile,
  person: BriefPerson,
  line: string,
  characters: { sheet: string; name: string }[],
  who: string,
): string | null {
  const cue = warmCue(line);
  if (!cue) return null;
  const bad = grievances(recordAbout(rel.record, person));
  if (!bad.length) return null;
  const bonds = bondsAbout(rel.bonds, person).flatMap((b) => {
    const c = characters.find((x) => x.sheet.toLowerCase() === b.character);
    return c ? [`- ${c.name}'s bond: ${b.text}`] : [];
  });
  return (
    `${person.name}${person.faction ? ` (${person.faction})` : ""} has bad blood with the party:\n` +
    bad
      .slice(-4)
      .map((e) => `- ${recordLine(e)}`)
      .join("\n") +
    (bonds.length ? `\n${bonds.join("\n")}` : "") +
    `\n${who} reads warm ("${cue}").`
  );
}
