/** Rules library results the window can show. */

/** What the window shows for a name clicked on a sheet. */
export interface RulesLookup {
  name: string
  kind: string
  book: string
  /** SRD full text (Markdown), if the entry has one. */
  text?: string
  summary?: string
  page?: string
  /** The text is the free System Reference Document's own. */
  srd?: true
}

/** Spell details for "Add spell". */
export interface SpellInfo {
  name: string
  level: number
  school?: string
  castingTime?: string
  range?: string
  components?: string
  duration?: string
  concentration: boolean
  ritual: boolean
  book: string
}

export interface RulesHit {
  name: string
  kind: string
  book: string
  summary: string
}
