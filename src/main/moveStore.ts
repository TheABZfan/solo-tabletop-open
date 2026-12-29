import path from 'node:path'
import { promises as fs } from 'node:fs'
import { SavedEffectSchema } from '../shared/effects'
import { MOVE_ID_RE, MoveSchema, checkMove, type SignatureMove } from '../shared/signatureMoves'
import type { z } from 'zod'
import { atomicWriteText, exists, readText } from './fileStore'
import { TableError, describeIssues } from './jsonStore'

/**
 * Animations saved in the campaign, played by name like a preset: effects/<name>.json (one retuned effect, or a
 * signature move) and gm-secrets/moves/<name>.json (signature moves made ahead for a creature the player hasn't met).
 */

const OPEN = 'effects'
const SECRET = 'gm-secrets/moves'

const fileOf = (dir: string, folder: string, id: string): string => path.join(dir, ...folder.split('/'), `${id}.json`)

/** Read an animation file: a signature move has parts, a retuned effect a recipe. */
async function read(file: string, shown: string): Promise<SignatureMove | z.infer<typeof SavedEffectSchema>> {
  let json: unknown
  try {
    json = JSON.parse(await readText(file))
  } catch (err) {
    throw new TableError(`${shown} is not valid JSON: ${(err as Error).message}`)
  }
  if (json && typeof json === 'object' && 'parts' in json) return parseMove(json, `${shown} has problems: `)
  const r = SavedEffectSchema.safeParse(json)
  if (!r.success) throw new TableError(`${shown} has problems: ${describeIssues(r.error.issues, json)}`)
  return r.data
}

export function parseMove(json: unknown, before = ''): SignatureMove {
  const r = MoveSchema.safeParse(json)
  if (!r.success) throw new TableError(before + describeIssues(r.error.issues, json))
  const bad = checkMove(r.data)
  if (bad) throw new TableError(before + bad)
  return r.data
}

const checkId = (id: string): void => {
  if (!MOVE_ID_RE.test(id)) throw new TableError(`"${id}" is not a preset name: use lower-case letters, digits, - and _.`)
}

export async function savedEffect(dir: string, id: string): Promise<SignatureMove | z.infer<typeof SavedEffectSchema>> {
  checkId(id)
  for (const folder of [OPEN, SECRET]) if (await exists(fileOf(dir, folder, id))) return read(fileOf(dir, folder, id), `${folder}/${id}.json`)
  throw new TableError(`There is no preset "${id}" (gm_guide step-effect lists the built-in ones). Save your own as effects/${id}.json, or make a signature move with make_move.`)
}

/** Save a move: out of the player's sight unless `open`. A name already used in the other folder is refused, or it would play the wrong one. */
export async function saveMove(dir: string, id: string, move: SignatureMove, open = false): Promise<string> {
  checkId(id)
  const [here, other] = open ? [OPEN, SECRET] : [SECRET, OPEN]
  if (await exists(fileOf(dir, other, id))) throw new TableError(`There is already an animation "${id}" in ${other}. Use another id.`)
  await fs.mkdir(path.dirname(fileOf(dir, here, id)), { recursive: true })
  await atomicWriteText(fileOf(dir, here, id), `${JSON.stringify(move, null, 1)}\n`)
  return `${here}/${id}.json`
}

export async function deleteMove(dir: string, id: string): Promise<void> {
  if ('recipe' in (await savedEffect(dir, id))) throw new TableError(`"${id}" is a saved effect, not a signature move.`)
  for (const folder of [OPEN, SECRET]) await fs.rm(fileOf(dir, folder, id), { force: true })
}

/** Every signature move of the campaign, by id. */
export async function listMoves(dir: string): Promise<{ id: string; label: string; secret: boolean }[]> {
  const out: { id: string; label: string; secret: boolean }[] = []
  for (const folder of [OPEN, SECRET])
    for (const name of (await fs.readdir(path.dirname(fileOf(dir, folder, 'x'))).catch(() => [] as string[])).sort()) {
      const id = name.replace(/\.json$/i, '')
      if (id === name || !MOVE_ID_RE.test(id)) continue
      const m = await read(fileOf(dir, folder, id), name).catch(() => null)
      if (m && 'parts' in m) out.push({ id, label: m.label, secret: folder === SECRET })
    }
  return out
}
