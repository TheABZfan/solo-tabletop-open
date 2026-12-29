/**
 * The kit card: everything a creature the GM runs could do on its turn, worked out from its sheet, so the GM
 * weighs the whole sheet (attacks, spells it can still cast, features, resources, reactions, items, tactics)
 * before picking a move. Plain text for the GM only; never shown to the player.
 */
import { diceFrom, evalFormula, makeCalc, signed, type Feature, type Sheet, type Spell, type SystemSheet } from './sheet'
import { castOptions } from './sheetOps'

export interface KitContext {
  /** 2e: actions left this turn and whether the reaction is ready (from the initiative tracker). */
  actionsLeft?: number
  reactionReady?: boolean
  /** Running statuses on it, as the tracker lists them ("Bless 7 rds; concentrating on Bless"). */
  statuses?: string
}

const cut = (s: string, n: number): string => {
  const one = s.replace(/\s+/g, ' ').trim()
  return one.length > n ? `${one.slice(0, n - 1).trimEnd()}…` : one
}

/** Things a creature carries that it might use in a fight. */
const CONSUMABLE = /potion|elixir|scroll|oil of|bomb|alchemist'?s fire|acid \(vial\)|acid vial|holy water|antitoxin|poison|caltrops|ball bearings|\bnet\b|javelin|dart|tanglefoot|thunderstone|smokestick|flask|talisman|mutagen|draught|salve|grenade/i

/** How a feature is used: "action", "bonus", "reaction", "free" or "passive". */
function featureUse(f: Feature): 'action' | 'bonus' | 'reaction' | 'free' | 'passive' {
  const k = (f.kind ?? '').toLowerCase()
  const txt = `${k} ${f.text ?? ''}`.toLowerCase()
  if (/react/.test(k)) return 'reaction'
  if (/bonus/.test(k)) return 'bonus'
  if (/free/.test(k)) return 'free'
  if (/action|activity|\[[123]\]|^[123]$/.test(k)) return 'action'
  if (/^\s*(as a )?reaction\b|\buse your reaction\b|\[reaction\]/.test(txt)) return 'reaction'
  if (/\bas a bonus action\b/.test(txt)) return 'bonus'
  return 'passive'
}

function spellUse(sp: Spell): 'reaction' | 'bonus' | 'action' {
  const t = `${sp.castingTime ?? ''} ${sp.actions ?? ''}`.toLowerCase()
  if (t.includes('reaction')) return 'reaction'
  if (t.includes('bonus')) return 'bonus'
  return 'action'
}

function usesLeft(sheet: Sheet, ref: string | undefined): string {
  if (!ref) return ''
  const r = sheet.resources.find((x) => x.id.toLowerCase() === ref.toLowerCase() || x.name.toLowerCase() === ref.toLowerCase())
  if (!r) return ''
  return r.current > 0 ? ` (${r.name} ${r.current}/${r.max})` : ` (NONE LEFT: ${r.name} 0/${r.max})`
}

/** Spells it could cast right now (prepared, with a slot, free use or as a cantrip), and the ones it can't. */
function spellLines(sheet: Sheet, sys: SystemSheet | null, pf2e: boolean): string[] {
  const prepared = sheet.spells.filter((s) => s.prepared !== false)
  if (!prepared.length) return []
  const out: string[] = []
  const calc = sys ? makeCalc(sheet, sys) : null
  const dc = sys?.spellDc && calc ? calc.num(sys.spellDc) : null
  const atk = sys?.spellAttack && calc ? calc.num(sys.spellAttack) : null
  const slots = sheet.resources.filter((r) => (r.kind === 'slot' || r.kind === 'pact') && r.max > 0)
  const head = [dc !== null ? `DC ${dc}` : '', atk !== null ? `attack ${signed(atk)}` : ''].filter(Boolean).join(', ')
  const slotText = slots.map((r) => `${r.name} ${r.current}/${r.max}`).join(', ')
  out.push(`Spells${head ? ` (${head})` : ''}${slotText ? `. Slots: ${slotText}` : ''}${sheet.concentration ? `. Concentrating on ${sheet.concentration}: a new concentration spell ends it` : ''}.`)
  const word = pf2e ? 'Rank' : 'Level'
  const levels = [...new Set(prepared.map((s) => s.level))].sort((a, b) => a - b)
  const blocked: string[] = []
  for (const lv of levels) {
    const ready: string[] = []
    for (const sp of prepared.filter((s) => s.level === lv)) {
      const opts = castOptions(sheet, sp)
      const can = lv === 0 || opts.some((o) => o.id !== null && o.left > 0)
      const tags = [
        spellUse(sp) !== 'action' ? spellUse(sp) : '',
        pf2e && sp.actions && spellUse(sp) === 'action' ? `${sp.actions} act` : '',
        sp.concentration ? 'conc.' : '',
        sp.attack ? 'attack' : '',
        sp.save ? `${sp.save} save` : '',
        sp.damage && calc ? safeDice(sp.damage, calc) : '',
        sp.range ?? ''
      ].filter(Boolean)
      const free = sp.uses ? usesLeft(sheet, sp.uses) : ''
      const label = `${sp.name}${tags.length ? ` [${tags.join(', ')}]` : ''}${free}`
      if (can) ready.push(label)
      else blocked.push(sp.name)
    }
    if (ready.length) out.push(`- ${lv === 0 ? 'Cantrips' : `${word} ${lv}`}: ${ready.join('; ')}`)
  }
  if (blocked.length) out.push(`- No slot or use left for: ${blocked.join(', ')}`)
  const unprepared = sheet.spells.length - prepared.length
  if (unprepared) out.push(`- (${unprepared} known but not prepared)`)
  return out
}

function safeDice(f: string, calc: ReturnType<typeof makeCalc>): string {
  try {
    return diceFrom(f, calc)
  } catch {
    return f
  }
}

/** The full kit card for one creature's sheet. */
export function kitCard(sheet: Sheet, sys: SystemSheet | null, ctx: KitContext = {}): string {
  const pf2e = sys?.family === 'pf2e'
  const calc = sys ? makeCalc(sheet, sys) : null
  const lines: string[] = []
  const num = (k: string): string | null => {
    if (!sys || !calc || !(sys.fields[k] || sys.computed[k])) return null
    return sys.fields[k]?.type === 'text' ? calc.text(k) || null : String(calc.num(k))
  }
  const ac = num('ac')
  const speed = num('speed') ?? (typeof sheet.values.speed === 'string' ? sheet.values.speed : null)
  const top = [
    `HP ${sheet.hp.current}/${sheet.hp.max}${sheet.hp.temp ? ` +${sheet.hp.temp} temp` : ''}`,
    ac ? `AC ${ac}` : '',
    speed ? `speed ${speed}` : '',
    sheet.conditions.length ? `conditions: ${sheet.conditions.join(', ')}` : 'no conditions'
  ].filter(Boolean)
  lines.push(`KIT — ${sheet.name} (${sheet.kind}, sheet ${sheet.id}): ${top.join('; ')}${ctx.statuses ? `; ${ctx.statuses}` : ''}.`)
  if (sheet.defences && sheet.defences !== 'none') lines.push(`Defences: ${sheet.defences}.`)
  if (pf2e && (ctx.actionsLeft !== undefined || ctx.reactionReady !== undefined)) {
    lines.push(`Turn: ${ctx.actionsLeft ?? 3} actions; reaction ${ctx.reactionReady === false ? 'used' : 'ready'}. Strikes after the first take the multiple attack penalty (-5/-10, agile -4/-8).`)
  }

  // Attacks
  if (sheet.actions.length) {
    const atk = sheet.actions.map((a) => {
      let bonus = ''
      if (a.attack !== undefined && a.attack !== '' && calc) {
        try {
          bonus = ` ${signed(evalFormula(a.attack, calc))}`
        } catch {
          bonus = ` ${a.attack}`
        }
      }
      const dmg = a.damage ? `, ${calc ? safeDice(a.damage, calc) : a.damage}${a.damageType ? ` ${a.damageType}` : ''}` : ''
      const extra = a.extraDamage ? ` + ${a.extraDamage}` : ''
      const range = a.range ? `, ${a.range}` : ''
      const ammo = a.ammo ? usesLeft(sheet, a.ammo) : ''
      const uses = a.uses ? usesLeft(sheet, a.uses) : ''
      const note = a.notes ? ` — ${cut(a.notes, 90)}` : ''
      return `${a.name}${bonus}${dmg}${extra}${range}${ammo}${uses}${note}`
    })
    lines.push(`Attacks: ${atk.join('; ')}.`)
  }

  lines.push(...spellLines(sheet, sys, pf2e))

  // Features, grouped by how they are used
  const groups: Record<string, string[]> = { action: [], bonus: [], reaction: [], free: [], passive: [] }
  for (const f of sheet.features) {
    const left = f.uses ? usesLeft(sheet, f.uses) : ''
    groups[featureUse(f)].push(`${f.name}${left}${f.text ? `: ${cut(f.text, featureUse(f) === 'passive' ? 110 : 160)}` : ''}`)
  }
  const names: Record<string, string> = {
    action: pf2e ? 'Actions and activities' : 'Actions',
    bonus: 'Bonus actions',
    reaction: 'Reactions',
    free: 'Free actions',
    passive: 'Traits and passives'
  }
  for (const k of ['action', 'bonus', 'reaction', 'free', 'passive']) {
    if (groups[k].length) lines.push(`${names[k]}: ${groups[k].join(' | ')}`)
  }

  // Resources not already shown with spells or attacks
  const shownRes = new Set<string>()
  for (const a of sheet.actions) for (const r of [a.ammo, a.uses]) if (r) shownRes.add(r.toLowerCase())
  for (const f of sheet.features) if (f.uses) shownRes.add(f.uses.toLowerCase())
  const res = sheet.resources.filter(
    (r) => r.kind !== 'slot' && r.kind !== 'pact' && r.kind !== 'hitdie' && !shownRes.has(r.id.toLowerCase()) && !shownRes.has(r.name.toLowerCase())
  )
  if (res.length) lines.push(`Resources: ${res.map((r) => `${r.name} ${r.current}/${r.max} (${r.reset === 'none' ? 'no refill' : `back on ${r.reset}`})`).join(', ')}.`)

  // Items it could use in a fight
  const items = sheet.inventory.filter((i) => i.qty > 0 && (i.charges || i.attuned || CONSUMABLE.test(i.name)))
  if (items.length) {
    lines.push(
      `Items to use: ${items
        .map((i) => `${i.name}${i.qty > 1 ? ` x${i.qty}` : ''}${i.charges ? usesLeft(sheet, i.charges) : ''}${i.attuned ? ' (attuned)' : ''}${i.notes ? ` — ${cut(i.notes, 80)}` : ''}`)
        .join('; ')}.`
    )
  }

  if (sheet.tactics) lines.push(`Tactics: ${sheet.tactics}`)
  else if (sheet.kind !== 'pc') lines.push('Tactics: none written yet. Add one line on how this character fights (update_sheet set tactics).')
  return lines.join('\n')
}

/** Its reactions, and the reaction spells it can cast, with their words on the sheet. */
function reactions(sheet: Sheet): { label: string; words: string; spent: boolean }[] {
  const out: { label: string; words: string; spent: boolean }[] = []
  for (const f of sheet.features) {
    if (featureUse(f) !== 'reaction') continue
    const left = f.uses ? usesLeft(sheet, f.uses) : ''
    out.push({ label: `${f.name}${left}`, words: `${f.name} ${f.text ?? ''}`, spent: left.includes('NONE LEFT') })
  }
  for (const sp of sheet.spells) {
    if (sp.prepared === false || spellUse(sp) !== 'reaction') continue
    const can = sp.level === 0 || castOptions(sheet, sp).some((o) => o.id !== null && o.left > 0)
    if (can) out.push({ label: `${sp.name} (spell)`, words: `${sp.name} ${sp.notes ?? ''}`, spent: false })
  }
  return out
}

/** One line of what a creature can do off its turn: its reactions, reaction spells it can cast, and readied uses. */
export function reactionLine(sheet: Sheet): string | null {
  return reactions(sheet).map((r) => r.label).join(', ') || null
}

const GUARDS = /shield|parry|deflect|uncanny dodge|absorb elements|cutting words|defensive duelist|silvery barbs|block|interception|protect|stone.?s endurance|\bdodge\b|reduc\w+[^.]{0,60}damage|halv\w+[^.]{0,40}damage|half (?:of )?the damage|bonus to (?:your |its |their )?AC|resistance to/i
const FOR_OTHERS = /\bally|\ballies|another creature|other than you|a creature (?:you can see|within)|your (?:eidolon|summoner|companion|master)/i

/** The reactions it has left that could stop or soften a blow: on itself, or (`others`) on somebody beside it. */
export function guardReactions(sheet: Sheet, others = false): string[] {
  return reactions(sheet)
    .filter((r) => !r.spent && GUARDS.test(r.words) && (!others || FOR_OTHERS.test(r.words)))
    .map((r) => r.label)
}
