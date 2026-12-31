import path from 'node:path'
import { promises as fs } from 'node:fs'
import { z } from 'zod'
import { CREATURE_LOOKS, campaignDiceSchema, diceFileSchema, diceLookSchema, type DiceLook } from '../shared/diceLook'
import type { Token } from '../shared/scene'
import { isShown } from '../shared/sheet'
import { typeFromName } from '../shared/spriteRules'
import { kindOfType, type FoeKind } from '../shared/variety'
import { JsonStore } from './jsonStore'
import type { Table } from './table'

// Which dice a roll of the GM's gets. The window draws them, but only the table knows who rolls and what the player knows of them.

const npcFile = z.object({ npcs: z.record(z.string(), z.object({ name: z.string(), look: diceLookSchema })) })

/** The campaign's own dice (dice.json) and the sets the GM gave to NPCs (gm-secrets/dice.json: the player may not have met them). */
export class DiceLooks {
  readonly campaign: JsonStore<typeof campaignDiceSchema>
  readonly npcs: JsonStore<typeof npcFile>

  constructor(dir: string) {
    this.campaign = new JsonStore(path.join(dir, 'dice.json'), campaignDiceSchema, { whenMissing: () => ({ on: false }) })
    this.npcs = new JsonStore(path.join(dir, 'gm-secrets', 'dice.json'), npcFile, { whenMissing: () => ({ npcs: {} }) })
  }

  async load(): Promise<void> {
    await Promise.all([this.campaign.load(), this.npcs.load()])
  }

  /** Give an NPC dice of its own, or (null) take them away. */
  setNpc(name: string, look: DiceLook | null): Promise<boolean> {
    return this.npcs.update((cur) => {
      const npcs = { ...cur.npcs }
      const key = name.trim().toLowerCase()
      const had = key in npcs
      if (look) npcs[key] = { name: name.trim(), look }
      else delete npcs[key]
      return { next: { npcs }, result: had }
    })
  }

  /** What the window may know about the one who rolls. Reasons start with their name ("Ulric: longsword at Torvin"). */
  roller(t: Table, reason: string | undefined): { companion?: string; creature?: string; look?: DiceLook } {
    const said = (reason ?? '').toLowerCase()
    const begins = (name: string): boolean => !!name && said.startsWith(name.toLowerCase()) && !/^[a-z0-9]/.test(said.slice(name.length))
    const longest = <T extends { name: string }>(list: T[]): T | undefined => list.filter((x) => begins(x.name)).sort((a, b) => b.name.length - a.name.length)[0]
    const npc = longest(Object.values(this.npcs.current?.npcs ?? {}))
    const tok = longest((t.scene?.tokens ?? []).filter((x) => t.canSee(x)))
    // "Ulric's Wolf" is not Ulric.
    const look = npc && (!tok || npc.name.length >= tok.name.length) ? npc.look : undefined
    const creature = tok && knownCreature(t, tok)
    const company = t.sheets.list().filter((s) => s.kind === 'companion' && isShown(s))
    const named = longest(company)
    const companion = named && (!tok || named.name.length >= tok.name.length) ? named.id : company.find((s) => tok && s.id === t.linkedSheet(tok)?.id)?.id
    return { ...(companion ? { companion } : {}), ...(creature ? { creature } : {}), ...(look ? { look } : {}) }
  }
}

/** The player's dice, for every campaign. */
export const diceStore = (userData: string): JsonStore<typeof diceFileSchema> => new JsonStore(path.join(userData, 'dice.json'), diceFileSchema, { whenMissing: () => diceFileSchema.parse({ box: {} }) })

/** A file that can't be read is put aside, and the dice start plain again. */
export async function loadDice(store: JsonStore<typeof diceFileSchema>): Promise<void> {
  await store.load()
  if (!store.lastError) return
  await fs.rename(store.file, store.file.replace(/json$/, 'damaged.json')).catch(() => undefined)
  await store.load()
}

const CREATURE_OF: Record<FoeKind, string> = {
  people: 'humanoid', beast: 'beast', monster: 'monstrosity', undead: 'undead', fiend: 'fiend', planar: 'celestial', aberration: 'aberration', fey: 'fey',
  dragon: 'dragon', elemental: 'elemental', construct: 'construct', plant: 'plant', ooze: 'ooze', giant: 'giant', spirit: 'undead'
}
const creatureOf = (type: string | undefined): string | undefined => {
  const s = (type ?? '').trim().toLowerCase()
  const kind = s in CREATURE_LOOKS ? undefined : kindOfType(s)
  return s in CREATURE_LOOKS ? s : kind ? CREATURE_OF[kind] : undefined
}

/**
 * The kind of creature the player can tell a token to be. Its type shows in the sprite the app draws for it; when the GM drew
 * the picture, that may be a disguise, so its name or description has to say it too.
 */
export function knownCreature(t: Table, tok: Token): string | undefined {
  const real = creatureOf(tok.kind)
  const byName = creatureOf(typeFromName(tok.name))
  if (!real) return byName
  const facts = t.spriteFacts(tok.id)
  const drawn = !!facts?.keepPicture || !!facts?.sheetLook || (!!tok.art && t.art.get(tok.art)?.art.kind !== 'svg') || !!t.art.forName(tok.name)
  if (!drawn || byName === real) return real
  const words = `${tok.name} ${tok.description ?? ''}`.toLowerCase().split(/[^a-z]+/)
  return words.some((w) => creatureOf(w) === real) ? real : undefined
}
