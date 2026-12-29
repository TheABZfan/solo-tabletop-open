/**
 * 2e creature stat blocks from the rules library (Rules\pf2e\text\<BOOK>\creature\<slug>.md) read into the
 * numbers an NPC sheet needs. Only game statistics are taken; the book's flavour text is never copied. No Node.
 */

import { cleanDefences, parseDamage } from './defences'

export interface Pf2eStrike {
  kind: 'melee' | 'ranged'
  name: string
  bonus: number
  traits: string
  damage: string
  damageType: string
  extra: string
}

export interface Pf2eAbility {
  name: string
  actions: string
  text: string
}

export interface Pf2eCreature {
  name: string
  level: number
  traits: string[]
  size: string
  perception: number
  senses: string
  languages: string
  skills: Record<string, number>
  attributes: Record<'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha', number>
  ac: number
  fort: number
  ref: number
  will: number
  saveNote: string
  hp: number
  hpNote: string
  speed: string
  strikes: Pf2eStrike[]
  spells: string[]
  abilities: Pf2eAbility[]
  /** What it carries, as printed ("dogslicer, leather armor, shortbow (10 arrows)"). */
  items?: string
}

const SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan']
const SKILLS = ['acrobatics', 'arcana', 'athletics', 'crafting', 'deception', 'diplomacy', 'intimidation', 'medicine', 'nature', 'occultism', 'performance', 'religion', 'society', 'stealth', 'survival', 'thievery']
const ACTION_WORDS: Record<string, string> = { 'one-action': '1 action', 'two-actions': '2 actions', 'three-actions': '3 actions', reaction: 'reaction', 'free-action': 'free action' }

/** "+12", "–4" (en dash), "−4" and "+ 7" all read as numbers. */
function num(s: string | undefined): number {
  if (!s) return 0
  const m = /([+\-–−])?\s*(\d+)/.exec(s)
  if (!m) return 0
  return (m[1] && m[1] !== '+' ? -1 : 1) * Number(m[2])
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

/** A run of capitals (a sidebar or the next creature's lore heading) ends the stat block. */
function cutLore(s: string): string {
  const m = /\s(?:[A-Z][A-Z’'-]{2,}\s+){2,}/.exec(s)
  return (m ? s.slice(0, m.index) : s).trim()
}

const SMALL = new Set(['of', 'the', 'and', 'to', 'in', 'on', 'a', 'an', 'from', 'with'])

/**
 * "Pus Burst [reaction] Trigger ..." or "Sneak Attack The dragon's Strikes ..." into a name, its actions and its text.
 * Stray lines of the book's lore (short, unfinished, or in capitals) are left out.
 */
function splitAbility(p: string): Pf2eAbility | null {
  const icon = /^(.{2,60}?)\s*\[([a-z-]+)\]\s*(.*)$/.exec(p)
  let name: string
  let actions = ''
  let body: string
  if (icon && /^[A-Z]/.test(icon[1]) && icon[1].split(/\s+/).length <= 6) {
    name = icon[1]
    actions = ACTION_WORDS[icon[2]] ?? icon[2]
    body = icon[3]
  } else {
    const words = p.split(/\s+/)
    const run: string[] = []
    for (const w of words.slice(0, 6)) {
      if (/^[A-Z][\w’'-]*$/.test(w) || (run.length && SMALL.has(w))) run.push(w)
      else break
    }
    // "Sneak Attack The dragon's...": the last capital word starts the sentence.
    while (run.length > 1 && /^[a-z(]/.test(words[run.length] ?? '')) run.pop()
    if (!run.length || run.length === words.length) return null
    name = run.join(' ')
    body = words.slice(run.length).join(' ')
  }
  body = cutLore(body)
  if (name === name.toUpperCase() || body.length < 20 || !/[.)]$/.test(body)) return null
  return { name: name.trim(), actions, text: body.length > 1200 ? `${body.slice(0, 1197)}…` : body }
}

/** The library's text for a creature family can hold its siblings' spell lists: keep the one nearest this level. */
function pickSpells(lines: string[], level: number): string[] {
  const kind = (l: string): string => l.split(/\s+DC/)[0].trim()
  const dc = (l: string): number => Number(/DC\s+(\d+)/.exec(l)?.[1] ?? 0)
  const best = new Map<string, string>()
  for (const l of lines) {
    const k = kind(l)
    const had = best.get(k)
    if (!had || Math.abs(dc(l) - (level + 20)) < Math.abs(dc(had) - (level + 20))) best.set(k, l)
  }
  return [...best.values()]
}

export function parseCreature(md: string): Pf2eCreature | null {
  const text = md.replace(/\r\n/g, '\n')
  const name = /^#\s+(.+)$/m.exec(text)?.[1]?.trim()
  const level = /\*\*Creature\s+([+\-–−]?\d+)\*\*/.exec(text)
  if (!name || !level) return null
  const raw = text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean)
    // "AC 23; ... Will +10 HP (body) 90 ...": the HP line run into the defenses.
    .flatMap((p) => (/^AC\s+\d+/.test(p) ? p.split(/\s(?=HP\s+(?:\(|\d))/) : [p]))
  // Trigger, Effect, Requirements and degrees of success belong to the ability above them.
  const paras: string[] = []
  for (const p of raw) {
    if (paras.length && /^(Trigger|Effect|Requirements?|Frequency|Critical Success|Success|Failure|Critical Failure)\s/.test(p)) paras[paras.length - 1] += ` ${p}`
    else paras.push(p)
  }
  let items = ''
  const traits = (/^Traits:\s*(.+?)\s*(?:Source:|$)/m.exec(text)?.[1] ?? '').split(/,\s*/).map((t) => t.trim()).filter(Boolean)
  const c: Pf2eCreature = {
    name,
    level: num(level[1]),
    traits,
    size: cap(traits.find((t) => SIZES.includes(t.toLowerCase())) ?? 'medium'),
    perception: 0,
    senses: '',
    languages: '',
    skills: {},
    attributes: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
    ac: 10,
    fort: 0,
    ref: 0,
    will: 0,
    saveNote: '',
    hp: 1,
    hpNote: '',
    speed: '25 feet',
    strikes: [],
    spells: [],
    abilities: []
  }
  let afterHp = false
  for (const p of paras) {
    if (p.startsWith('#') || p.startsWith('**Creature') || p.startsWith('Traits:')) continue
    let m: RegExpExecArray | null
    if ((m = /^Perception\s+([+\-–−]\s*\d+)(.*)$/.exec(p))) {
      c.perception = num(m[1])
      c.senses = m[2].replace(/^\s*[;,]\s*/, '').replace(/\s*\(page \d+\)/g, '').trim()
    } else if ((m = /^Items\s+(.+)$/.exec(p))) {
      items = cutLore(m[1])
    } else if ((m = /^Languages\s+(.+)$/.exec(p))) {
      c.languages = m[1].replace(/\s*\(page \d+\)/g, '').trim()
    } else if ((m = /^Skills\s+(.+)$/.exec(p))) {
      for (const part of m[1].split(/,\s*(?![^()]*\))/)) {
        const s = /^(.+?)\s+([+\-–−]\s*\d+)/.exec(part.trim())
        if (s) c.skills[s[1].trim()] = num(s[2])
      }
    } else if (/^Str\s+[+\-–−]/.test(p)) {
      for (const a of ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const) {
        const v = new RegExp(`\\b${cap(a)}\\s*([+\\-–−]\\s*\\d+)`).exec(p)
        if (v) c.attributes[a] = num(v[1])
      }
    } else if ((m = /^AC\s+(\d+)(.*)$/.exec(p)) && /\bFort\s/.test(p)) {
      c.ac = Number(m[1])
      c.fort = num(/\bFort\s+([+\-–−]\s*\d+)/.exec(p)?.[1])
      c.ref = num(/\bRef\s+([+\-–−]\s*\d+)/.exec(p)?.[1])
      c.will = num(/\bWill\s+([+\-–−]\s*\d+)/.exec(p)?.[1])
      const after = /\bWill\s+[+\-–−]\s*\d+(.*)$/.exec(p)?.[1] ?? ''
      const acNote = /^AC\s+\d+\s*(\([^)]*\))?/.exec(p)?.[1] ?? ''
      c.saveNote = [acNote ? `AC ${c.ac} ${acNote}` : '', after.replace(/^\s*[;,]\s*/, '').trim()].filter(Boolean).join('; ')
    } else if (afterHp && /^HP\s/.test(p)) {
      c.hpNote = `${c.hpNote}; ${p.replace(/\s*\(page \d+\)/g, '')}`.replace(/^;\s*/, '')
    } else if ((m = /^HP\s+(?:\([^)]*\)\s*)?(\d+)(.*)$/.exec(p))) {
      c.hp = Number(m[1])
      c.hpNote = m[2].replace(/^\s*[;,]\s*/, '').replace(/\s*\(page \d+\)/g, '').trim()
      afterHp = true
    } else if ((m = /^Speed\s+(.+)$/.exec(p))) {
      c.speed = cutLore(m[1])
    } else if ((m = /^(Melee|Ranged)\s+(?:\[[a-z-]+\]\s+)?(.+?)\s+([+\-–−]\s*\d+)\s*(?:\(([^)]*)\))?,\s*Damage\s+(\S+)\s+([a-z]+)?(.*)$/i.exec(p))) {
      c.strikes.push({
        kind: m[1].toLowerCase() === 'melee' ? 'melee' : 'ranged',
        name: m[2].trim(),
        bonus: num(m[3]),
        traits: (m[4] ?? '').trim(),
        damage: m[5].trim(),
        damageType: (m[6] ?? '').trim(),
        extra: cutLore(m[7].replace(/\s*\(page \d+\)/g, '')).trim()
      })
    } else if (/Spells\s+DC\s+\d+/.test(p) || /^(?:Arcane|Divine|Occult|Primal)?\s*Rituals\s+DC/.test(p)) {
      c.spells.push(cutLore(p))
    } else if (afterHp || /\[(?:reaction|free-action)\]/.test(p)) {
      // An ability: "Name [two-actions] (traits) text" or "Name text". Degrees of success under it join the ability.
      const deg = /^(Critical Success|Success|Failure|Critical Failure)\s/.exec(p)
      if (deg && c.abilities.length) {
        c.abilities[c.abilities.length - 1].text += ` ${cutLore(p)}`
        continue
      }
      const a = splitAbility(p)
      if (!a) continue
      c.abilities.push(a)
    }
  }
  c.spells = pickSpells(c.spells, c.level)
  c.items = items
  return c
}

/** Weak or elite (GM Core): ±2 to AC, attacks, DCs, saves, Perception and skills, ±2 damage, and HP by level. */
export function adjustCreature(c: Pf2eCreature, how: 'weak' | 'elite'): Pf2eCreature {
  const d = how === 'elite' ? 2 : -2
  const hpStep = (lvl: number): number => (lvl <= 1 ? 10 : lvl <= 4 ? 15 : lvl <= 19 ? 20 : 30)
  const hp = how === 'elite' ? c.hp + hpStep(c.level) : Math.max(1, c.hp - hpStep(c.level))
  const dmg = (s: string): string => {
    const m = /^(\d+d\d+)([+-]\d+)?$/.exec(s)
    if (!m) return s
    const n = Number(m[2] ?? 0) + d
    return `${m[1]}${n ? (n > 0 ? `+${n}` : String(n)) : ''}`
  }
  return {
    ...c,
    name: `${how === 'elite' ? 'Elite' : 'Weak'} ${c.name}`,
    level: c.level + (how === 'elite' ? 1 : c.level <= 1 ? -2 : -1),
    perception: c.perception + d,
    skills: Object.fromEntries(Object.entries(c.skills).map(([k, v]) => [k, v + d])),
    ac: c.ac + d,
    fort: c.fort + d,
    ref: c.ref + d,
    will: c.will + d,
    hp,
    strikes: c.strikes.map((s) => ({ ...s, bonus: s.bonus + d, damage: dmg(s.damage) })),
    spells: c.spells.map((s) => `${s} (${how}: DCs and attacks ${d > 0 ? '+2' : '-2'})`)
  }
}

/** "plus 1d6 fire and Grab" → "1d6 fire". */
const extraText = (extra: string): string =>
  parseDamage(extra)
    .map((p) => [p.dice, p.persistent ? 'persistent' : '', p.precision ? 'precision' : '', p.type ?? ''].filter(Boolean).join(' '))
    .join(' + ')
    .slice(0, 200)

/** An NPC sheet (pf2e-remaster layout) from a parsed creature: printed numbers go in overrides. */
export function creatureSheet(c: Pf2eCreature, opts: { id: string; name?: string; book?: string; page?: string }): Record<string, unknown> {
  const skillOverrides: Record<string, number> = {}
  const ranks: Record<string, number> = {}
  const lore: string[] = []
  for (const [k, v] of Object.entries(c.skills)) {
    const key = k.toLowerCase()
    if (SKILLS.includes(key)) {
      skillOverrides[`skill_${key}`] = v
      ranks[`prof_${key}`] = 1
    } else lore.push(`${k} ${v >= 0 ? '+' : ''}${v}`)
  }
  const strikes = c.strikes.map((s, i) => ({
    id: `strike-${i + 1}`,
    name: cap(s.name),
    kind: s.kind,
    attack: s.bonus,
    damage: s.damage,
    ...(s.damageType ? { damageType: s.damageType } : {}),
    ...(/\d+d\d+/.test(s.extra) ? { extraDamage: extraText(s.extra) } : {}),
    ...(s.traits || s.extra ? { notes: [s.traits, s.extra].filter(Boolean).join('; ').slice(0, 1000) } : {})
  }))
  const features = [
    ...(c.hpNote ? [{ id: 'defenses', name: 'Defenses', kind: 'trait', text: c.hpNote.slice(0, 4000) }] : []),
    ...(c.saveNote ? [{ id: 'save-bonus', name: 'Saves', kind: 'trait', text: c.saveNote.slice(0, 4000) }] : []),
    ...c.spells.map((s, i) => ({ id: `spells-${i + 1}`, name: s.split(/\s+DC/)[0].trim().slice(0, 80) || 'Spells', kind: 'action', text: s.slice(0, 4000) })),
    ...c.abilities.map((a, i) => ({
      id: `ability-${i + 1}`,
      name: a.name.slice(0, 80),
      kind: a.actions === 'reaction' ? 'reaction' : a.actions ? 'action' : 'trait',
      text: `${a.actions ? `[${a.actions}] ` : ''}${a.text}`.slice(0, 4000)
    }))
  ]
  const where = opts.book ? `${opts.book}${opts.page ? ` ${opts.page}` : ''}` : 'the rules library'
  return {
    id: opts.id,
    name: opts.name ?? c.name,
    kind: 'npc',
    shown: false,
    subtitle: `Creature ${c.level}: ${c.name} (${c.traits.join(', ')})`.slice(0, 200),
    values: {
      level: c.level,
      size: SIZES.includes(c.size.toLowerCase()) ? c.size : 'Medium',
      creature_traits: c.traits.join(', '),
      speed: c.speed,
      senses: c.senses,
      languages: c.languages,
      ...c.attributes,
      ...ranks
    },
    overrides: { ac: c.ac, fort: c.fort, ref: c.ref, will: c.will, perception: c.perception, initiative: c.perception, ...skillOverrides },
    hp: { current: c.hp, max: c.hp, temp: 0 },
    defences: cleanDefences(c.hpNote) ?? 'none',
    actions: strikes,
    features,
    notes: [lore.length ? `Lore skills: ${lore.join(', ')}` : '', c.items ? `Carries: ${c.items}` : ''].filter(Boolean).join('\n'),
    gmNotes: `Stat block from ${where}, made by npc_from_library. Strikes: the multiple attack penalty is -5/-10 (-4/-8 agile).`
  }
}
