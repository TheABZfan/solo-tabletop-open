// Where the party stands with people and factions. Two halves, kept apart on purpose:
// - the record: what happened between the party and others (who killed, spared, captured, robbed or betrayed whom),
//   built by the app from what the table showed, with lines the GM and the AI player add; it holds only what the
//   party could know, so both consoles may read it;
// - bonds: how each party member feels about a person or a faction, and why, in their own words. The AI player keeps
//   its characters' bonds, the GM keeps those of the companions it runs, the player can change any of them.
// The app hands both halves to whichever console is about to play a scene with those people, and checks a warm line
// about someone the party has bad blood with once before it is shown.

export const RECORD_KINDS = [
  "killed",
  "downed",
  "captured",
  "robbed",
  "betrayed",
  "insulted",
  "fought",
  "spared",
  "freed",
  "helped",
  "promised",
  "owed",
  "other",
] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];

/** Kinds that leave bad blood: the other side has a grievance against the party. */
export const GRIEVANCE_KINDS: readonly RecordKind[] = [
  "killed",
  "downed",
  "captured",
  "robbed",
  "betrayed",
  "insulted",
  "fought",
];

export interface RecordEntry {
  id: string;
  /** Campaign day, when known. */
  day: number | null;
  /** When it was written (ISO). */
  time: string;
  kind: RecordKind;
  /** One line, as the party would tell it. */
  text: string;
  /** The people it happened to (names as the table uses them). */
  whom: string[];
  /** Their factions, when known to the party. */
  factions: string[];
  /** The party members who did it. */
  by: string[];
  /** The table log line it was read from. */
  seq?: number;
  source: "app" | "gm" | "player";
  /** Struck from the record (a mistake, a retcon). Kept so the app doesn't read it from the log again. */
  struck?: boolean;
}

export interface Bond {
  /** The party member's sheet id (lower case). */
  character: string;
  /** The person or faction it is about, as named at the table. */
  about: string;
  /** In the character's own voice: what they feel and why. */
  text: string;
  day: number | null;
  time: string;
}

export interface RelationsFile {
  schemaVersion: 1;
  record: RecordEntry[];
  bonds: Bond[];
  /** The last table log line read for the record. */
  scannedSeq: number;
}

export const EMPTY_RELATIONS: RelationsFile = {
  schemaVersion: 1,
  record: [],
  bonds: [],
  scannedSeq: 0,
};
export const BOND_MAX = 400;
export const RECORD_TEXT_MAX = 300;
export const RECORD_KEEP = 400;

const clean = (s: unknown, max: number): string =>
  typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "";
const names = (v: unknown): string[] =>
  Array.isArray(v)
    ? v
        .map((x) => clean(x, 80))
        .filter(Boolean)
        .slice(0, 12)
    : [];

/** Tidy a relations file read from disk. */
export function cleanRelations(raw: unknown): RelationsFile {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const record: RecordEntry[] = [];
  for (const r of Array.isArray(o.record) ? o.record : []) {
    if (!r || typeof r !== "object") continue;
    const e = r as Record<string, unknown>;
    const kind = (RECORD_KINDS as readonly string[]).includes(String(e.kind))
      ? (e.kind as RecordKind)
      : "other";
    const text = clean(e.text, RECORD_TEXT_MAX);
    if (!text || typeof e.id !== "string") continue;
    record.push({
      id: e.id.slice(0, 40),
      day: typeof e.day === "number" && Number.isFinite(e.day) ? e.day : null,
      time: typeof e.time === "string" ? e.time : new Date(0).toISOString(),
      kind,
      text,
      whom: names(e.whom),
      factions: names(e.factions),
      by: names(e.by),
      ...(typeof e.seq === "number" ? { seq: e.seq } : {}),
      source: e.source === "gm" || e.source === "player" ? e.source : "app",
      ...(e.struck === true ? { struck: true } : {}),
    });
  }
  const bonds: Bond[] = [];
  for (const b of Array.isArray(o.bonds) ? o.bonds : []) {
    if (!b || typeof b !== "object") continue;
    const e = b as Record<string, unknown>;
    const character = clean(e.character, 80).toLowerCase();
    const about = clean(e.about, 80);
    const text = clean(e.text, BOND_MAX);
    if (!character || !about || !text) continue;
    bonds.push({
      character,
      about,
      text,
      day: typeof e.day === "number" ? e.day : null,
      time: typeof e.time === "string" ? e.time : new Date(0).toISOString(),
    });
  }
  return {
    schemaVersion: 1,
    record: record.slice(-RECORD_KEEP),
    bonds,
    scannedSeq: typeof o.scannedSeq === "number" ? o.scannedSeq : 0,
  };
}

export const fold = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** The same person or faction (case, accents and "the" don't matter). */
export function sameName(a: string, b: string): boolean {
  const x = fold(a).replace(/^the /, "");
  const y = fold(b).replace(/^the /, "");
  return !!x && x === y;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A name standing on its own in a text. */
export function namedIn(text: string, name: string): boolean {
  const n = name.trim();
  if (n.length < 3) return false;
  return new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRe(n).replace(/\s+/g, "\\s+")}(?![\\p{L}\\p{N}])`,
    "iu",
  ).test(text);
}

// ---------------------------------------------------------------- reading the record from the table log

export interface ScanLine {
  seq: number;
  who: string;
  kind: string;
  text: string;
}

export interface ScanPerson {
  name: string;
  aliases?: string[];
  /** Only when the party knows it (a revealed card). */
  faction?: string;
}

const DEATH = /^(.+?) is now (.+?)(?: and is no longer .*)?\.$/;

/** The party member a roll, an attack or a spell line belongs to ("Selka: Lightning Bolt …", "Bodrick, Strength …"). */
function actorOf(line: ScanLine, party: string[]): string | null {
  // Someone being hurt or healed is not the one acting.
  if (/\b(?:takes|regains|loses)\s+\d+/i.test(line.text)) return null;
  for (const p of party) {
    const first = p.split(/\s+/)[0];
    for (const n of [p, first]) {
      if (n.length < 3) continue;
      if (
        line.kind === "say" &&
        new RegExp(`^${escapeRe(n)}\\s+\\p{Ll}`, "u").test(line.text)
      )
        return p;
      if (
        new RegExp(
          `^${escapeRe(n)}(?:\\s+\\(AI player\\))?(?:\\s*[:,]|['’]s\\s|\\s+(?:casts|attacks|hits|strikes|shoots|fires|swings|slashes|stabs|bites|claws|gores|rams|smites|unleashes|hurls|throws|breathes|uses)\\b)`,
          "i",
        ).test(line.text)
      )
        return p;
    }
  }
  return null;
}

/**
 * Events between the party and named people, read from table log lines: someone with a card (or a name the table
 * knows) is now Dead, Unconscious or Restrained-and-captured. Who did it: the party member whose roll, attack or spell
 * came last before it, among the few lines before (the record says "at the party's hands" when the log doesn't show).
 */
export function scanForRecord(
  lines: ScanLine[],
  o: {
    party: string[];
    people: ScanPerson[];
    day: number | null;
    now?: string;
  },
): RecordEntry[] {
  const out: RecordEntry[] = [];
  const isParty = (n: string): boolean =>
    o.party.some((p) => sameName(p, n) || sameName(p.split(/\s+/)[0], n));
  lines.forEach((l, i) => {
    if (l.kind !== "condition") return;
    const m = DEATH.exec(l.text.trim());
    if (!m) return;
    const who = m[1].trim();
    const conds = m[2].toLowerCase();
    const kind: RecordKind | null = /\bdead\b/.test(conds)
      ? "killed"
      : /\bunconscious\b/.test(conds)
        ? "downed"
        : null;
    if (!kind || isParty(who)) return;
    const person = o.people.find((p) =>
      [p.name, ...(p.aliases ?? [])].some((n) => sameName(n, who)),
    );
    if (!person) return;
    let by: string | null = null;
    for (let j = i - 1; j >= Math.max(0, i - 12) && !by; j--) {
      const prev = lines[j];
      if (prev.kind === "condition" && DEATH.test(prev.text) && j < i - 1)
        break;
      if (
        prev.kind === "roll" ||
        prev.kind === "effect" ||
        prev.kind === "say" ||
        prev.kind === "hp"
      )
        by = actorOf(prev, o.party);
    }
    const faction = person.faction ? ` (${person.faction})` : "";
    const text =
      kind === "killed"
        ? `${by ?? "The party"} killed ${person.name}${faction}.`
        : `${by ?? "The party"} knocked ${person.name}${faction} senseless.`;
    out.push({
      id: `log-${l.seq}`,
      day: o.day,
      time: o.now ?? new Date().toISOString(),
      kind,
      text,
      whom: [person.name],
      factions: person.faction ? [person.faction] : [],
      by: by ? [by] : [],
      seq: l.seq,
      source: "app",
    });
  });
  return out;
}

// ---------------------------------------------------------------- what bears on someone

/** Record entries that touch a person (or, with faction, anyone of their faction). */
export function recordAbout(
  record: RecordEntry[],
  o: { name: string; aliases?: string[]; faction?: string },
): RecordEntry[] {
  const nameList = [o.name, ...(o.aliases ?? [])];
  return record.filter(
    (e) =>
      !e.struck &&
      (e.whom.some((w) => nameList.some((n) => sameName(n, w))) ||
        (!!o.faction && e.factions.some((f) => sameName(f, o.faction!))) ||
        nameList.some((n) => e.factions.some((f) => sameName(f, n)))),
  );
}

/** The grievances among them: what the other side holds against the party. */
export const grievances = (entries: RecordEntry[]): RecordEntry[] =>
  entries.filter((e) => GRIEVANCE_KINDS.includes(e.kind));

/** One record line for a briefing. */
export function recordLine(e: RecordEntry): string {
  return `${e.day !== null ? `Day ${e.day}: ` : ""}${e.text}`;
}

/** Bonds about a person or their faction. */
export function bondsAbout(
  bonds: Bond[],
  o: { name: string; aliases?: string[]; faction?: string },
): Bond[] {
  const keys = [
    o.name,
    ...(o.aliases ?? []),
    ...(o.faction ? [o.faction] : []),
  ];
  return bonds.filter((b) => keys.some((k) => sameName(k, b.about)));
}

// ---------------------------------------------------------------- warmth toward someone with bad blood

/** Words that make a line warm: shared laughter, gifts and food, thanks, friendship, back-slaps. */
const WARM =
  /\b(?:laugh(?:s|ed|ing)?\s+(?:with|together)|(?:we|they|both)\s+laugh|grin(?:s|ned|ning)?\s+(?:at|back)|pie|cake|buy(?:ing)?\s+(?:you|her|him|them)\s+(?:a|an|the)\s+\w+|(?:a|another)\s+(?:drink|round|ale|pint)\s+(?:for|on)|cheers|toast(?:s|ed)?\s+(?:to|her|him)|friend(?:s|ly)?|mate|pal|like\s+(?:you|her|him)(?:\s+already)?|fond(?:ly|ness)?|thank(?:s|ed|ing)?|grateful|hug(?:s|ged)?|embrace(?:s|d)?|clap(?:s|ped|ping)?\s+(?:[\p{L}'’]+\s+)?on\s+the\s+(?:back|shoulder)|slap(?:s|ped|ping)?\s+(?:[\p{L}'’]+\s+)?(?:on\s+the\s+)?(?:back|shoulders?)|no\s+hard\s+feelings|warm(?:ly|th)?|wink(?:s|ed)?|best\s+\w+\s+i['’]?ve\s+ever)\b/iu;

/** The warm words in a line, or null. */
export function warmCue(text: string): string | null {
  const m = WARM.exec(text);
  return m ? m[0] : null;
}

// ---------------------------------------------------------------- briefings

export interface BriefPerson {
  name: string;
  aliases?: string[];
  faction?: string;
  attitude?: string;
  status?: string;
  /** What the party knows of them: a revealed card's Fixed facts (for the GM, any card). */
  facts?: string;
}

function clip(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s;
}

/**
 * What to know about each person in a scene: who they are, what is on the record between them and the party (their
 * own and their faction's), and each party member's bond. `characters` names the party members whose bonds count,
 * with their sheet ids; a character with no bond toward someone the party has bad blood with is listed as missing.
 */
export function briefPeople(
  people: BriefPerson[],
  rel: { record: RecordEntry[]; bonds: Bond[] },
  characters: { sheet: string; name: string }[],
  o: { factsMax?: number; recordMax?: number } = {},
): { text: string; missing: { character: string; about: string }[] } {
  const parts: string[] = [];
  const missing: { character: string; about: string }[] = [];
  for (const p of people) {
    const head = [
      p.faction,
      p.attitude,
      p.status && p.status !== "alive" ? p.status : "",
    ]
      .filter(Boolean)
      .join("; ");
    const lines = [`${p.name}${head ? ` (${head})` : ""}`];
    if (p.facts)
      lines.push(
        `  Known: ${clip(p.facts.replace(/\s*\n\s*/g, " "), o.factsMax ?? 400)}`,
      );
    const rec = recordAbout(rel.record, p);
    for (const e of rec.slice(-(o.recordMax ?? 6)))
      lines.push(`  On the record: ${recordLine(e)}`);
    const bonds = bondsAbout(rel.bonds, p);
    for (const c of characters) {
      const mine = bonds.filter((b) => b.character === c.sheet.toLowerCase());
      for (const b of mine)
        lines.push(
          `  ${c.name}'s bond${sameName(b.about, p.name) ? "" : ` (${b.about})`}: ${b.text}`,
        );
      if (!mine.length && grievances(rec).length)
        missing.push({
          character: c.name,
          about:
            p.faction &&
            rec.some((e) => e.factions.some((f) => sameName(f, p.faction!)))
              ? p.faction
              : p.name,
        });
    }
    if (rec.length || bonds.length || p.facts || head)
      parts.push(lines.join("\n"));
  }
  const seen = new Set<string>();
  return {
    text: parts.join("\n"),
    missing: missing.filter(
      (m) =>
        !seen.has(`${m.character}|${fold(m.about)}`) &&
        !!seen.add(`${m.character}|${fold(m.about)}`),
    ),
  };
}
