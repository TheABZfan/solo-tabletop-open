import { promises as fs } from 'node:fs'
import path from 'node:path'
import { atomicWriteJson } from './fileStore'
import type { AgentId } from '../shared/agents'

// The GM conversation each campaign was last played with, so opening the app carries on with the same GM. Kept with
// the app's own data, not in the campaign: conversations live on this PC only.

export interface LastGm {
  agent: AgentId
  sessionId: string
  /** The agent's own file of the conversation. Gone (cleaned up after some weeks): it can't be reopened. */
  transcript: string
  /** When the conversation sent its first message (ms). */
  startedAt: number
}

const FILE = 'gm-conversations.json'
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,199}$/

async function readAll(userData: string): Promise<Record<string, LastGm>> {
  try {
    const all: unknown = JSON.parse(await fs.readFile(path.join(userData, FILE), 'utf8'))
    return all && typeof all === 'object' && !Array.isArray(all) ? (all as Record<string, LastGm>) : {}
  } catch {
    return {}
  }
}

let writing: Promise<void> = Promise.resolve()

/** Remember the conversation this campaign is being played with (nothing is written when it is the same one). */
export function rememberGm(userData: string, campaignDir: string, gm: LastGm): Promise<void> {
  if (!SAFE_ID.test(gm.sessionId) || !path.isAbsolute(gm.transcript)) return Promise.resolve()
  const next = writing.then(async () => {
    const all = await readAll(userData)
    const had = all[campaignDir]
    if (had?.sessionId === gm.sessionId && had.transcript === gm.transcript) return
    await atomicWriteJson(path.join(userData, FILE), { ...all, [campaignDir]: gm })
  })
  writing = next.catch(() => undefined)
  return next
}

/** The conversation to carry on in this campaign: the last one, if the same agent runs the GM and its file is there. */
export async function lastGm(userData: string, campaignDir: string, agent: AgentId): Promise<LastGm | null> {
  await writing
  const gm = (await readAll(userData))[campaignDir]
  if (!gm || gm.agent !== agent || !SAFE_ID.test(String(gm.sessionId)) || typeof gm.transcript !== 'string') return null
  const there = await fs.stat(gm.transcript).then((s) => s.isFile() && s.size > 0, () => false)
  return there ? { ...gm, startedAt: Number(gm.startedAt) || 0 } : null
}
