import type { NpcCard, NotesState } from '../shared/notes'
import type { ArtRecipe } from '../shared/tokenArt'
import { autoSprite } from '../shared/spriteRules'
import type { Table } from './table'
import { sheetLook } from './tableSheets'

/**
 * The sprite each revealed card shows on the People page: the look on their sheet, the sprite the GM made for their
 * name, what their token wears, or (as on the map) one worked out from what the card says about them.
 */
export function npcFace(t: Table, card: NpcCard): ArtRecipe | undefined {
  const sheet = t.sheets.find(card.id) ?? t.sheets.find(card.name)
  const look = sheet ? sheetLook(t, sheet) : undefined
  const tok = t.scene?.tokens.find((x) => !x.hidden && x.npc?.toLowerCase() === card.id.toLowerCase())
  const worn = look ?? tok?.art
  const own = worn ? t.art.get(worn)?.art : undefined
  if (own && own.kind !== 'svg') return own
  const made = t.art.forName(card.name)?.art
  if (made && made.kind !== 'svg') return made
  const facts = tok ? t.spriteFacts(tok.id) : undefined
  return autoSprite(
    facts ?? {
      name: card.name,
      owner: 'gm',
      side: card.attitude === 'friendly' ? 'ally' : card.attitude === 'hostile' ? 'enemy' : 'neutral',
      companion: sheet?.kind === 'companion',
      npcLook: [...card.tags, card.body.slice(0, 240)].join(' '),
      season: t.wearSeason()
    },
    own
  )
}

/** The notes as the window gets them, with a face for every card it may show. */
export function notesForWindow(t: Table): NotesState {
  const v = t.notes.view()
  const faces: Record<string, ArtRecipe> = {}
  for (const c of v.npcs) {
    if (c.portrait) continue
    const art = npcFace(t, c)
    if (art) faces[c.id] = art
  }
  return { ...v, faces, companions: v.npcs.filter((c) => isCompanion(t, c)).map((c) => c.id) }
}

function isCompanion(t: Table, c: NpcCard): boolean {
  const s = t.sheets.find(c.id) ?? t.sheets.find(c.name)
  return s?.kind === 'companion' || c.tags.some((x) => /^companions?$/i.test(x))
}
