import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { Scene, SceneInput } from '../shared/scene'
import { TableError } from './jsonStore'
import { SceneStore } from './sceneStore'
import { atomicWriteJson, exists } from './fileStore'
import type { Table } from './table'

// Scene files for the Table: ids, listing, creating, and stores for other scenes.

export const SCENE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/

export function scenePath(campaignDir: string, sceneId: string): string {
  if (!SCENE_ID_RE.test(sceneId)) {
    throw new TableError(`"${sceneId}" is not a valid scene id. Use letters, digits, - and _ only.`)
  }
  return path.join(campaignDir, 'scenes', `${sceneId}.json`)
}

export async function listScenes(t: Table): Promise<{ id: string; name: string; current: boolean }[]> {
  const dir = path.join(t.dir, 'scenes')
  const files = (await fs.readdir(dir).catch(() => [])).filter((f) => f.endsWith('.json') && !f.endsWith('.fog.json'))
  const out = []
  for (const f of files.sort()) {
    const id = f.slice(0, -5)
    let name = id
    try {
      name = (JSON.parse(await fs.readFile(path.join(dir, f), 'utf8')) as { name?: string }).name ?? id
    } catch {
      name = `${id} (unreadable)`
    }
    out.push({ id, name, current: id === t.campaign.current?.currentScene })
  }
  return out
}

export async function createScene(t: Table, scene: SceneInput, opts: { overwrite?: boolean; switchTo?: boolean } = {}): Promise<Scene> {
  const file = scenePath(t.dir, scene.id)
  if (!opts.overwrite && (await exists(file))) {
    throw new TableError(`Scene "${scene.id}" already exists. Use update_map to change it, or pass overwrite: true.`)
  }
  const probe = new SceneStore(file)
  const checked = probe.parse({ ...scene, schemaVersion: 1 })
  await atomicWriteJson(file, checked)
  if (opts.switchTo !== false) await t.setScene(scene.id)
  else if (file === t.scenes.file) await t.scenes.load()
  return checked
}

/** A scene store for another scene, or the current one. Close it if it isn't the current one. */
export async function sceneStore(t: Table, id?: string): Promise<{ store: SceneStore; temporary: boolean }> {
  if (!id || scenePath(t.dir, id) === t.scenes.file) return { store: t.scenes, temporary: false }
  const file = scenePath(t.dir, id)
  if (!(await exists(file))) throw new TableError(`There is no scene "${id}".`)
  const store = new SceneStore(file)
  await store.load()
  return { store, temporary: true }
}
