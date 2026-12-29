import type { Opts } from '../shared/creatures/kit'
import { resolveCreature } from '../shared/creatureArt'
import { AWAY, LoadoutSchema, armedOptions, drawnOptions, heldLoadout, inPack, isThrown, loadoutFor, loadoutViews, loadoutsOf, shortName, weaponIn, type Loadout, type LoadoutView } from '../shared/loadouts'
import type { SceneView, Token } from '../shared/scene'
import { findIn, isShown, playerRuns, type Action, type Sheet } from '../shared/sheet'
import { isRanged } from '../shared/sheetRolls'
import { applyAutoSprites, autoSprite, type TokenFactsIn } from '../shared/spriteRules'
import { describePerson } from '../shared/spriteWords'
import type { ArtRecipe, CreatureArt } from '../shared/tokenArt'
import { TableError } from './jsonStore'
import type { Table } from './table'
import { sheetLook } from './tableSheets'

// What everybody holds. The characters (pc and companion sheets) keep the loadout in hand on their sheet; anyone else
// keeps the weapon drawn on their token (`inHand`), so bandits sharing one sheet each have their own. An attack with
// another weapon puts that one in hand first. The sprite itself is never rewritten: the hands are put on as it is shown.

/** A weapon in the air: held for the throw only, then the usual one is back. By token id. */
const throwing = new WeakMap<Table, Map<string, string>>()

const person = (a: ArtRecipe | undefined): CreatureArt | undefined => (a?.kind === 'creature' && a.template === 'person' ? a : undefined)
const optionsOf = (a: CreatureArt): Opts => resolveCreature(a as Parameters<typeof resolveCreature>[0]).o
const ownLoadouts = (s: Sheet | undefined): s is Sheet => !!s && s.kind !== 'npc'

/** The same sprite with other hands; itself when nothing changes. */
function rearmed(a: CreatureArt, arm: (base: Opts) => Opts): CreatureArt {
  const base = optionsOf(a)
  const next = arm(base)
  if (next === base) return a
  const changed = Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== base[k]))
  return Object.keys(changed).length ? { ...a, options: { ...a.options, ...changed } } : a
}

/** The sprite a character's sheet gives them, as it was drawn; undefined when they wear a disc or no person's shape. */
function sheetSprite(t: Table, s: Sheet): CreatureArt | undefined {
  const look = sheetLook(t, s)
  if (look) return person(t.art.get(look)?.art)
  // No look chosen: the one their token wears on this map, or what the app would draw.
  const tok = t.scene?.tokens.find((x) => x.sheet?.toLowerCase() === s.id.toLowerCase())
  if (tok) return tokenSprite(t, tok)
  const facts: TokenFactsIn = { name: s.name, owner: s.kind === 'pc' ? 'player' : 'gm', companion: s.kind === 'companion', attacks: s.actions.filter((a) => a.attack !== undefined).map((a) => a.name) }
  return person(autoSprite(facts))
}

/** The sprite a token wears before anything is put in its hands. */
function tokenSprite(t: Table, tok: Token): CreatureArt | undefined {
  const s = t.linkedSheet(tok)
  const id = (s && sheetLook(t, s)) ?? tok.art
  const own = id ? t.art.get(id) : undefined
  const art: Record<string, ArtRecipe> = own ? { [own.id]: own.art } : {}
  const one = { tokens: [{ id: tok.id, name: tok.name, ...(own ? { art: own.id } : {}), ...(tok.spell ? { spell: tok.spell } : {}) }] as { id: string; name: string; art?: string }[] }
  applyAutoSprites(one, art, (x) => t.spriteFacts(x), (name) => t.art.forName(name))
  const worn = one.tokens[0].art
  return person(worn ? art[worn] : undefined)
}

const optionsFor = (t: Table, tok: Token, base: Opts): Opts => {
  const s = t.linkedSheet(tok)
  const air = throwing.get(t)?.get(tok.id)
  return ownLoadouts(s) ? armedOptions(s, base, air ?? s.loadout) : drawnOptions(s, base, air ?? tok.inHand)
}

/** Put what everybody holds into their hands, on the map as it is shown. */
export function applyHands(t: Table, scene: SceneView, art: Record<string, ArtRecipe>): void {
  scene.tokens = scene.tokens.map((tk) => {
    const worn = tk.art ? person(art[tk.art]) : undefined
    const tok = worn && t.scene?.tokens.find((x) => x.id === tk.id)
    if (!worn || !tok || tok.spell) return tk
    const next = rearmed(worn, (base) => optionsFor(t, tok, base))
    if (next === worn) return tk
    const o = next.options ?? {}
    const key = `${tk.art}~in-hand-${[o.weapon, o.offhand, o.shield, o.oneHanded ? 'one' : '', o.back, o.shieldOn].map((x) => x ?? '').join('.')}`
    art[key] = next
    return { ...tk, art: key }
  })
}

/** A sheet's loadouts with a picture of each, for its row on the sheet, and the sprite with what is in hand now. */
export function loadoutRow(t: Table, s: Sheet): { loadouts: (LoadoutView & { art: ArtRecipe })[]; now: ArtRecipe } | undefined {
  const sprite = ownLoadouts(s) ? sheetSprite(t, s) : undefined
  if (!sprite) return undefined
  const base = optionsOf(sprite)
  const all = loadoutsOf(s, base)
  const held = heldLoadout(all, s.loadout)
  return {
    loadouts: loadoutViews(all, held).map((l) => ({ ...l, art: rearmed(sprite, (b) => armedOptions(s, b, l.id)) })),
    now: rearmed(sprite, (b) => armedOptions(s, b))
  }
}

/** What someone holds, in words, for the GM. */
export function inHands(t: Table, tok: Token): string {
  const sprite = tokenSprite(t, tok)
  if (!sprite) return ''
  const s = t.linkedSheet(tok)
  if (ownLoadouts(s)) {
    const held = heldLoadout(loadoutsOf(s, optionsOf(sprite)), s.loadout)
    if (held) return held.name
  }
  const o = optionsFor(t, tok, optionsOf(sprite))
  return o.weapon === 'none' ? 'nothing' : String(o.weapon).replace(/-/g, ' ')
}

// ---------------------------------------------------------------- changing it

/** The attacks on the sheet made with what is in hand now. */
export function heldAttacks(t: Table, tok: Token): string[] {
  const s = t.linkedSheet(tok)
  const sprite = tokenSprite(t, tok)
  return ownLoadouts(s) && sprite ? (heldLoadout(loadoutsOf(s, optionsOf(sprite)), s.loadout)?.actions ?? []) : []
}

/** A weapon to take in hand, worked out before anything moves. */
interface Draw {
  tok: Token
  sheet?: Sheet
  /** The loadout's id, or the drawing for someone without loadouts. Undefined: back to the usual one. */
  key: string | undefined
  name: string
  was: string
  /** Only for the throw. */
  thrown: boolean
}

/** What to keep on the sheet for a loadout: nothing for the usual one, so that a new sprite brings its own weapon. */
const keep = (l: Loadout): string | undefined => (l.usual ? undefined : l.id)

/** The weapon of an attack, if it isn't in hand already. */
function drawFor(t: Table, tok: Token, attack: { id?: string; name: string }, far: boolean): Draw | undefined {
  const sprite = tokenSprite(t, tok)
  // Already in the air: the special move behind a throw.
  if (!sprite || throwing.get(t)?.has(tok.id)) return undefined
  const base = optionsOf(sprite)
  const s = t.linkedSheet(tok)
  const was = inHands(t, tok)
  if (ownLoadouts(s)) {
    const all = loadoutsOf(s, base)
    const held = heldLoadout(all, s.loadout)
    const l = loadoutFor(all, held, attack)
    if (!l || l === held) return undefined
    const thrown = far && isThrown(l.weapon)
    return { tok, sheet: s, key: thrown ? l.id : keep(l), name: l.name, was, thrown }
  }
  const w = weaponIn(attack.name)
  const now = optionsFor(t, tok, base)
  if (!w || w === now.weapon || w === now.offhand) return undefined
  const next = drawnOptions(s, base, w)
  if (next.weapon === now.weapon) return undefined
  return { tok, key: next.weapon === base.weapon ? undefined : w, name: shortName(attack.name), was, thrown: far && isThrown(w) }
}

async function take(t: Table, d: Draw): Promise<() => void> {
  if (d.thrown) {
    const m = throwing.get(t) ?? new Map<string, string>()
    throwing.set(t, m)
    m.set(d.tok.id, d.key ?? AWAY)
    t.emit('change')
    return () => {
      m.delete(d.tok.id)
      t.emit('change')
    }
  }
  if (d.sheet) await t.sheets.update(d.sheet.id, (x) => ({ ...x, loadout: d.key }))
  else await t.scenes.updateToken(d.tok.id, (x) => ({ ...x, inHand: d.key }))
  return () => undefined
}

/** The GM's attack: the weapon is drawn on screen before the roll. Returns what to tell the GM. */
export async function drawForAttack(t: Table, by: Token, w: { name: string; action?: Pick<Action, 'id'> }, far: boolean): Promise<{ note: string; done(): void }> {
  const tok = t.scenes.findToken(by.id)
  const d = drawFor(t, tok, { id: w.action?.id, name: w.name }, far)
  if (!d) return { note: '', done: () => undefined }
  // The throw itself shows it: no step of its own.
  if (d.thrown) return { note: '', done: await take(t, d) }
  const done = await t.stage.step(async () => {
    const result = await take(t, d)
    return tok.hidden || !t.canSee(tok) ? { result, secret: true } : { result, log: { kind: 'token' as const, text: `${tok.name} takes ${d.name} in hand.` } }
  })
  return { note: `${tok.name} switched to ${d.name}${d.was ? ` (from ${d.was})` : ''}; the app doesn't count what that costs.`, done }
}

/**
 * Their own roll: the weapon is in hand before the swing. `throwAt`: how far off the target they aimed at is, in feet;
 * undefined when they only rolled, and then a weapon that may have been thrown changes nothing.
 */
export async function drawForRoll(t: Table, sheetId: string, item: string, throwAt: number | undefined): Promise<() => void> {
  const nothing = (): void => undefined
  const s = t.sheets.find(sheetId)
  const a = s && findIn(s.actions, item)
  const tok = s && t.scene?.tokens.find((x) => x.sheet?.toLowerCase() === s.id.toLowerCase())
  if (!s || !a || !tok) return nothing
  const reach = /reach\s*(\d+)/i.exec(`${a.range ?? ''} ${a.notes ?? ''}`)?.[1]
  const far = isRanged(a) && (throwAt === undefined || throwAt > Number(reach ?? 5))
  const d = drawFor(t, tok, a, far)
  if (!d || (d.thrown && throwAt === undefined)) return nothing
  const done = await take(t, d)
  if (!d.thrown) await tell(t, s, d.name, d.was)
  return done
}

const tell = async (t: Table, s: Sheet, name: string, was: string): Promise<void> => {
  await t.events.append('sheet', `${s.name} now holds ${name}${was ? ` (before: ${was})` : ''}. The app doesn't count what the switch costs: that is yours to judge.`)
  await t.logLine('player', 'sheet', `${s.name} takes ${name} in hand.`)
}

/** The GM puts something in someone's hands without an attack. */
export function readInHand(t: Table, tok: Token, what: string): { sheet?: string; key: string | undefined; name: string } {
  const sprite = tokenSprite(t, tok)
  if (!sprite) throw new TableError(`${tok.name} doesn't wear a person's sprite, so there are no hands to fill. For its picture use art or make_creature_sprite.`)
  const s = t.linkedSheet(tok)
  const key = what.trim().toLowerCase()
  const away = /^(none|nothing|empty|away|put away)$/.test(key)
  if (ownLoadouts(s)) {
    const all = loadoutsOf(s, optionsOf(sprite))
    const l = away ? all.find((x) => x.id === AWAY) : (all.find((x) => x.id === key || x.name.toLowerCase() === key) ?? loadoutFor(all, undefined, { name: what }) ?? all.find((x) => x.name.toLowerCase().includes(key)))
    if (!l) throw new TableError(`${s.name} has no weapon "${what}". There: ${all.filter((x) => !x.gone).map((x) => x.name).join(', ')}.`)
    return { sheet: s.id, key: keep(l), name: l.name }
  }
  const w = away ? 'none' : weaponIn(what)
  if (!w) throw new TableError(`"${what}" is no weapon the app can draw. Name it plainly (shortsword, crossbow), or "none".`)
  return { key: w === optionsOf(sprite).weapon ? undefined : w, name: away ? 'nothing' : what }
}

/** What the sprite shows with this in hand, for a tool's answer. */
export function handsInWords(t: Table, tok: Token): string {
  const sprite = tokenSprite(t, tok)
  return sprite ? describePerson(optionsFor(t, tok, optionsOf(sprite)) as never, sprite.colors) : ''
}

// ---------------------------------------------------------------- the player's row of loadouts

export type LoadoutChoice = { hold: string } | { save: unknown } | { remove: string }

/** The player takes a loadout in hand, saves one (their own, or a correction), or takes one off the row. */
export async function playerLoadout(t: Table, sheetId: string, c: LoadoutChoice): Promise<void> {
  const s = t.sheets.find(sheetId)
  const sprite = ownLoadouts(s) && isShown(s) ? sheetSprite(t, s) : undefined
  if (!s || !sprite) throw new TableError('That character has no loadouts.')
  const all = loadoutsOf(s, optionsOf(sprite))
  const find = (id: string): Loadout => {
    const l = all.find((x) => x.id === id)
    if (!l) throw new TableError('That loadout is gone.')
    return l
  }
  if ('hold' in c) {
    if (!playerRuns(s)) throw new TableError(`The GM decides what ${s.name} holds.`)
    const l = find(c.hold)
    const was = heldLoadout(all, s.loadout)
    if (l === was) return
    const ch = await t.sheets.update(s.id, (x) => ({ ...x, loadout: keep(l) }))
    const text = l.id === AWAY ? `${s.name} puts their weapons away.` : `${s.name} takes ${l.name} in hand.`
    await t.sheetDone(ch, `${t.playerName}: ${text}${was ? ` (Before: ${was.name}.)` : ''} The app doesn't count what the switch costs: that is yours to judge.`, text.replace(/\.$/, ''), text)
    return
  }
  let ch
  if ('save' in c) {
    const r = LoadoutSchema.safeParse(c.save)
    if (!r.success) throw new TableError(r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '))
    const own = !all.some((x) => x.id === r.data.id)
    if (own && (s.loadouts?.length ?? 0) >= 30) throw new TableError('That is as many loadouts as a sheet can hold.')
    ch = await t.sheets.update(s.id, (x) => ({ ...x, loadouts: [...(x.loadouts ?? []).filter((l) => l.id !== r.data.id), r.data] }))
  } else {
    const l = find(c.remove)
    const saved = s.loadouts?.find((x) => x.id === l.id)
    if (l.id === AWAY && !saved) throw new TableError('That one always stays.')
    // Their own goes; a corrected one goes back to what the app made of it; the app's own is hidden.
    const app = loadoutsOf({ ...s, loadouts: undefined }, optionsOf(sprite)).some((x) => x.id === l.id)
    const rest = (s.loadouts ?? []).filter((x) => x.id !== l.id)
    const next = app && !saved ? [...rest, { id: l.id, name: l.name, weapon: l.weapon, hidden: true }] : rest
    ch = await t.sheets.update(s.id, (x) => {
      const { loadouts: _l, ...n } = x
      return { ...n, ...(next.length ? { loadouts: next } : {}) } as Sheet
    })
  }
  await t.sheetDone(ch, `${t.playerName} changed ${s.name}'s weapon pictures.`, `${s.name}'s weapon pictures`, null)
}

/**
 * A weapon that leaves the pack leaves the hand as well (sold, given away). Part of the same change of the sheet, so
 * Undo gives both back.
 */
export function dropLost(t: Table, before: Sheet, after: Sheet): Sheet {
  if (!ownLoadouts(after) || before.loadout !== after.loadout || after.inventory.length + sum(after) >= before.inventory.length + sum(before)) return after
  const sprite = sheetSprite(t, before)
  if (!sprite) return after
  const held = heldLoadout(loadoutsOf(before, optionsOf(sprite)), before.loadout)
  if (!held || held.gone || held.id === AWAY) return after
  return inPack(before, held) && !inPack(after, held) ? { ...after, loadout: AWAY } : after
}
const sum = (s: Sheet): number => s.inventory.reduce((n, i) => n + i.qty, 0)
