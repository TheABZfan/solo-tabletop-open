/**
 * What a creature shrugs off or is hurt more by, and damage worked out against it. Kept as one line of text on the
 * sheet (or the token): "resist fire 5, physical 10 (except silver); immune poison; vulnerable cold", or "none".
 * 5e halves and doubles; 2e takes off or adds the number given. Pure logic.
 */

export interface Defence {
  kind: 'resist' | 'immune' | 'vulnerable' | 'weak'
  /** A damage type, a group ("physical"), a material or a trait ("cold iron", "critical hits"), or a condition. */
  type: string
  /** 2e: how much. */
  amount?: number
  /** What gets past it: "silver", "magical". */
  except?: string
}

export interface DamagePart {
  amount: number
  /** Undefined when nobody said what kind of damage it is. */
  type?: string
  precision?: boolean
}

const PHYSICAL = ['bludgeoning', 'piercing', 'slashing']
const ENERGY = ['acid', 'cold', 'electricity', 'fire', 'force', 'sonic', 'vitality', 'void']
/** Other words and the library's short forms for the damage types. */
const WORDS: Record<string, string> = {
  bludg: 'bludgeoning', bludgeon: 'bludgeoning', blunt: 'bludgeoning', pierce: 'piercing', pierc: 'piercing', slash: 'slashing',
  electric: 'electricity', negative: 'void', positive: 'vitality', necro: 'necrotic', rad: 'radiant'
}
export const DAMAGE_TYPES = [...new Set([...PHYSICAL, ...ENERGY, 'lightning', 'thunder', 'poison', 'necrotic', 'radiant', 'psychic', 'mental', 'spirit', 'bleed'])]

/** "Bludg" → "bludgeoning"; null when it isn't a kind of damage. */
export function damageType(word: string | undefined): string | null {
  const w = (word ?? '').trim().toLowerCase()
  const t = WORDS[w] ?? w
  return DAMAGE_TYPES.includes(t) ? t : null
}

const HEADINGS = /\b(resistances?|resistant(?:\s+to)?|resists?|res|immunit(?:y|ies)|immune(?:\s+to)?|imm|vulnerabilit(?:y|ies)|vulnerable(?:\s+to)?|vuln|weakness(?:es)?|weak(?:\s+to)?)\b[\s:]*/gi
const kindOf = (h: string): Defence['kind'] => (/^res/i.test(h) ? 'resist' : /^imm/i.test(h) ? 'immune' : /^vul/i.test(h) ? 'vulnerable' : 'weak')
/** Senses that the library prints on the same line. */
const SENSE = /^(dv|darkvision|blind(sight)?|tremorsense|truesight|low-light vision)\b.*\d/i

/** Commas and "and", but not inside brackets. */
function pieces(s: string): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (const c of s) {
    if (c === '(') depth++
    if (c === ')') depth = Math.max(0, depth - 1)
    if (!depth && (c === ',' || c === ';')) {
      out.push(cur)
      cur = ''
    } else cur += c
  }
  out.push(cur)
  return out.flatMap((p) => (p.includes('(') || /\bexcept\b/i.test(p) ? [p] : p.split(/\s+and\s+/i))).map((p) => p.replace(/^\s*and\s+/i, '').trim()).filter(Boolean)
}

export function parseDefences(text: string): Defence[] {
  const out: Defence[] = []
  const heads = [...text.matchAll(HEADINGS)]
  heads.forEach((h, i) => {
    const kind = kindOf(h[1])
    const body = text.slice(h.index + h[0].length, heads[i + 1]?.index ?? text.length)
    const from = out.length
    for (const raw of pieces(body)) {
      let p = raw.replace(/[.\s]+$/, '')
      if (!p || SENSE.test(p)) continue
      let except: string | undefined
      const ex = /[\s(]*\bexcept(?:\s+(?:from|for|by))?\s+([^)]*)\)?/i.exec(p)
      if (ex) {
        except = ex[1].trim().toLowerCase()
        p = (p.slice(0, ex.index) + p.slice(ex.index + ex[0].length)).trim()
      }
      // "bludgeoning, piercing and slashing from nonmagical attacks": magic gets past all three.
      if (/non-?magic/i.test(p)) {
        except = 'magical'
        p = p.replace(/\s*\(?\b(?:from|by)?\s*non-?magic(?:al)?\b(?:\s+(?:attacks?|weapons?|damage))*\)?\s*/i, ' ').trim()
        for (const d of out.slice(from)) if (PHYSICAL.includes(d.type)) d.except ??= except
      }
      const n = /^(.*?)\s+(\d+)\s*(?:\(.*\))?$/.exec(p)
      const amount = n ? Number(n[2]) : undefined
      const name = (n ? n[1] : p).toLowerCase().replace(/\s+damage$/, (m) => (/^all/i.test(p) ? m : '')).replace(/^all$|^damage$/, 'all damage').trim()
      const types = /^b\s*[/,]\s*p\s*[/,]\s*s$/.test(name) ? PHYSICAL : [damageType(name) ?? name]
      for (const type of types) if (type) out.push({ kind, type, ...(amount !== undefined ? { amount } : {}), ...(except ? { except } : {}) })
    }
  })
  return out
}

export const DEFENCES_HOW = 'e.g. "resist fire 5, physical 10 (except silver); immune poison; weak cold 5; vulnerable thunder", or "none"'
export const DEFENCES_MAX = 600

/** The line as it is kept, or null when nothing in it can be read. */
export function cleanDefences(text: string): string | null {
  const s = text.replace(/\s+/g, ' ').trim().slice(0, DEFENCES_MAX)
  if (/^(none|no|nothing|-)?\.?$/i.test(s)) return 'none'
  return parseDefences(s).length ? s : null
}

/**
 * The defences in a 5e library entry's summary ("... · AC 13 · ... · Res cold; Imm fire, poison · ..."). "none" when the
 * numbers are there and nothing is said; null when the entry has no numbers.
 */
export function libraryDefences(summary: string): string | null {
  const bits = summary.split(' · ').map((s) => s.trim())
  if (!bits.some((b) => /^AC \d/.test(b))) return null
  return cleanDefences(bits.filter((b) => /^(Res|Imm|Vuln)\b/.test(b)).join('; '))
}

const inGroup = (type: string, group: string): boolean =>
  type === group || group === 'all damage' || (group === 'physical' && PHYSICAL.includes(type)) || (group === 'energy' && ENERGY.includes(type))

const TAGS = ['magical', 'silver', 'cold iron', 'adamantine', 'orichalcum', 'mithral', 'holy', 'unholy', 'ghost touch', 'splash', 'area']

/** What a weapon's name and notes say about getting past a defence: "+1 silvered longsword" is magical and silver. */
export function weaponTags(text: string): string[] {
  const s = text.toLowerCase()
  const out = TAGS.filter((t) => new RegExp(`\\b${t}`).test(s) && !new RegExp(`\\bnon-?${t}`).test(s))
  if (!out.includes('magical') && /(^|\s)\+[123]\s+[a-z]|\bmagic\b/.test(s)) out.push('magical')
  return out
}

const passesBy = (d: Defence, type: string | undefined, tags: string[]): boolean => {
  if (!d.except) return false
  const ex = d.except.replace(/\bmagic\b/g, 'magical')
  return tags.some((t) => ex.includes(t)) || (!!type && ex.includes(type))
}

/** Defences that are about damage at all (not conditions). */
const aboutDamage = (d: Defence): boolean => d.kind !== 'immune' || inGroupName(d.type)
const inGroupName = (t: string): boolean => damageType(t) !== null || ['all damage', 'physical', 'energy', 'precision', 'critical hits', ...TAGS].includes(t)

/**
 * What the app can't tell by itself, as a question for the GM; null when the sum is clear. `tags`: what is known of
 * the weapon; `sure`: the GM said that is all of it.
 */
export function unclear(types: (string | undefined)[], defs: Defence[], tags: string[], sure: boolean): string | null {
  const real = defs.filter(aboutDamage)
  if (!real.length) return null
  if (types.some((t) => t === undefined)) return 'what type of damage it is'
  if (sure) return null
  const d = real.find((x) => x.except && types.some((t) => inGroup(t!, x.type)) && !types.some((t) => passesBy(x, t, tags)))
  return d ? `whether the weapon gets past its ${d.kind === 'immune' ? 'immunity' : 'resistance'} to ${d.type} (except ${d.except})` : null
}

export const immuneTo = (defs: Defence[], what: string): boolean => defs.some((d) => d.kind === 'immune' && d.type === what)

export interface SettleMore {
  /** Kinds of damage whose resistance the attacker ignores (Elemental Adept). */
  pierce?: string[]
  /** What the target takes off an ordinary blow by itself, before its resistance (Heavy Armor Master). */
  less?: { amount: number; name: string } | null
}

/** The damage that is left, and in words what was taken off or added. */
export function settle(parts: DamagePart[], defs: Defence[], family: 'dnd5e' | 'pf2e', tags: string[] = [], more: SettleMore = {}): { total: number; types: string[]; notes: string[] } {
  // Damage of one type counts as one lot.
  const lots = new Map<string, { type?: string; amount: number }>()
  const notes: string[] = []
  for (const p of parts) {
    if (p.precision && immuneTo(defs, 'precision')) {
      notes.push(`immune to precision damage (${p.amount} lost)`)
      continue
    }
    const k = p.type ?? ''
    lots.set(k, { type: p.type, amount: (lots.get(k)?.amount ?? 0) + Math.max(0, p.amount) })
  }
  const hits = (d: Defence, type: string | undefined): boolean => !!type && (inGroup(type, d.type) || (d.kind !== 'resist' && tags.includes(d.type))) && !passesBy(d, type, tags)
  const list = [...lots.values()].filter((l) => l.amount > 0)
  for (const l of list) {
    if (defs.some((d) => d.kind === 'immune' && hits(d, l.type))) {
      notes.push(`immune to ${l.type} (${l.amount} lost)`)
      l.amount = 0
    }
  }
  let less = more.less?.amount ?? 0
  let off = 0
  for (const l of list) {
    if (!less || !l.type || !PHYSICAL.includes(l.type)) continue
    const n = Math.min(less, l.amount)
    l.amount -= n
    less -= n
    off += n
  }
  if (off) notes.push(`${more.less!.name} -${off}`)
  if (family === 'pf2e') {
    // Weaknesses first, each once, on the biggest lot it touches; then the highest resistance to each type.
    for (const d of defs.filter((x) => (x.kind === 'weak' || x.kind === 'vulnerable') && x.amount)) {
      const l = list.filter((x) => x.amount > 0 && hits(d, x.type)).sort((a, b) => b.amount - a.amount)[0]
      if (!l) continue
      l.amount += d.amount!
      notes.push(`weak to ${d.type} (+${d.amount})`)
    }
    for (const l of list) {
      const best = defs.filter((d) => d.kind === 'resist' && d.amount && hits(d, l.type)).sort((a, b) => b.amount! - a.amount!)[0]
      if (!best || !l.amount) continue
      const off = Math.min(l.amount, best.amount!)
      l.amount -= off
      notes.push(`resists ${best.type} (-${off})`)
    }
  } else {
    for (const l of list) {
      if (!l.amount) continue
      if (defs.some((d) => d.kind === 'resist' && hits(d, l.type)) && more.pierce?.includes(l.type ?? '')) notes.push(`its resistance to ${l.type} is ignored`)
      else if (defs.some((d) => d.kind === 'resist' && hits(d, l.type))) {
        const now = Math.floor(l.amount / 2)
        notes.push(`resists ${l.type} (${l.amount} → ${now})`)
        l.amount = now
      }
      if (defs.some((d) => (d.kind === 'vulnerable' || d.kind === 'weak') && hits(d, l.type))) {
        notes.push(`vulnerable to ${l.type} (${l.amount} → ${l.amount * 2})`)
        l.amount *= 2
      }
    }
  }
  return { total: list.reduce((n, l) => n + l.amount, 0), types: list.filter((l) => l.amount > 0 && l.type).map((l) => l.type!), notes }
}

export interface DicePart {
  dice: string
  type?: string
  persistent?: boolean
  precision?: boolean
  /** The feature or trait it comes from (Sneak Attack). */
  from?: string
}

/** "1d6 fire + 2d4 persistent bleed", "2d6" (the weapon's own type): dice with their types. */
export function parseDamage(text: string, own?: string): DicePart[] {
  const out: DicePart[] = []
  const re = /(\d*d\d+(?:k[hl]\d+)?(?:\s*[+-]\s*\d+(?!\s*d|\d))*|\d+)((?:\s+[a-z-]+){0,3})/gi
  for (const m of text.matchAll(re)) {
    const words = m[2].toLowerCase().trim().split(/\s+/)
    const type = words.map((w) => damageType(w)).find(Boolean) ?? damageType(own) ?? undefined
    const dice = m[1].replace(/\s+/g, '')
    const same = out.find((p) => p.type === type && !p.persistent && !p.precision)
    const part: DicePart = { dice, ...(type ? { type } : {}), ...(words.includes('persistent') ? { persistent: true } : {}), ...(words.includes('precision') ? { precision: true } : {}) }
    if (same && !part.persistent && !part.precision) same.dice += `+${dice}`
    else out.push(part)
  }
  return out
}

/**
 * 2e's deadly and fatal weapons on a critical hit: bigger dice, and dice that aren't doubled. `grows`: a hero's
 * weapon, whose deadly dice grow with its striking rune (three dice: two, four dice: three).
 */
export function critTraits(notes: string, dice: string, grows = false): { dice: string; more?: string } {
  const fatal = /\bfatal\s+d(\d+)/i.exec(notes)
  if (fatal) return { dice: dice.replace(/d\d+/, `d${fatal[1]}`), more: `1d${fatal[1]}` }
  const deadly = /\bdeadly\s+(\d*)d(\d+)/i.exec(notes)
  const n = Number(/^(\d+)d/.exec(dice)?.[1] ?? 1)
  return { dice, ...(deadly ? { more: `${deadly[1] || (grows ? Math.max(1, n - 1) : 1)}d${deadly[2]}` } : {}) }
}
