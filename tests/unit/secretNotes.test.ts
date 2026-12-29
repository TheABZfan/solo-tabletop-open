import { afterEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { deleteSecret, editSecret, secretPath, writeSecret } from '../../src/main/secretNotes'
import { campaignIsolation, launchSettings, rulePath } from '../../src/main/launchConfig'

let dir: string | null = null
afterEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true })
  dir = null
})

async function campaign(): Promise<string> {
  dir = await mkdtemp(path.join(os.tmpdir(), 'secrets-'))
  await mkdir(path.join(dir, 'gm-secrets'), { recursive: true })
  return dir
}
const note = (d: string, f: string): Promise<string> => readFile(path.join(d, 'gm-secrets', ...f.split('/')), 'utf8')

describe('secret notes are written through the app, out of the player\'s sight', () => {
  it('keeps every note inside gm-secrets/', async () => {
    const d = await campaign()
    expect(secretPath(d, 'handover.md').rel).toBe('handover.md')
    expect(secretPath(d, 'gm-secrets/bosses/ram.md').rel).toBe('bosses/ram.md')
    expect(secretPath(d, 'gm-secrets\\bosses\\ram.md').rel).toBe('bosses/ram.md')
    for (const bad of ['../journal/quests.md', 'bosses/../../x.md', '/etc/x.md', 'C:/x.md', '', 'gm-secrets/', 'a//b.md'])
      expect(() => secretPath(d, bad), bad).toThrow()
    expect(() => secretPath(d, 'notes.exe')).toThrow(/\.md, \.txt or \.json/)
    expect(() => secretPath(d, 'powers.json')).toThrow(/write_power/)
    expect(() => secretPath(d, 'dice.jsonl')).toThrow()
    expect(() => secretPath(d, 'old-instructions/CLAUDE-1.md')).toThrow()
  })

  it('writes, appends and creates without ever repeating the note', async () => {
    const d = await campaign()
    const a = await writeSecret(d, { file: 'plans/the-east-war.md', text: 'The duke is the traitor.' })
    expect(a).toMatch(/^Created gm-secrets\/plans\/the-east-war\.md/)
    expect(a).not.toContain('traitor')
    expect(await note(d, 'plans/the-east-war.md')).toBe('The duke is the traitor.\n')
    const b = await writeSecret(d, { file: 'plans/the-east-war.md', text: 'His sister knows.', mode: 'append' })
    expect(b).toMatch(/^Added/)
    expect(b).not.toContain('sister')
    expect(await note(d, 'plans/the-east-war.md')).toBe('The duke is the traitor.\n\nHis sister knows.\n')
    await expect(writeSecret(d, { file: 'plans/the-east-war.md', text: 'x', mode: 'create' })).rejects.toThrow(/already exists/)
    expect(await writeSecret(d, { file: 'plans/the-east-war.md', text: 'All new.' })).toMatch(/^Rewrote/)
    expect(await note(d, 'plans/the-east-war.md')).toBe('All new.\n')
  })

  it('refuses broken JSON', async () => {
    const d = await campaign()
    await expect(writeSecret(d, { file: 'ram.json', text: '{ "hp": ' })).rejects.toThrow(/valid JSON/)
    await writeSecret(d, { file: 'ram.json', text: '{ "hp": 300 }' })
    await expect(editSecret(d, { file: 'ram.json', old_text: '300 }', new_text: '300' })).rejects.toThrow(/valid JSON/)
    expect(JSON.parse(await note(d, 'ram.json'))).toEqual({ hp: 300 })
  })

  it('edits one exact piece, or every copy, and keeps Windows line ends', async () => {
    const d = await campaign()
    await writeFile(path.join(d, 'gm-secrets', 'handover.md'), 'Line one\r\nThe ram waits.\r\nThe ram waits.\r\n')
    await expect(editSecret(d, { file: 'handover.md', old_text: 'nowhere', new_text: 'x' })).rejects.toThrow(/isn't in/)
    await expect(editSecret(d, { file: 'handover.md', old_text: 'The ram waits.', new_text: 'x' })).rejects.toThrow(/2 times/)
    const r = await editSecret(d, { file: 'handover.md', old_text: 'Line one\nThe ram', new_text: 'Line 1\nThe giant' })
    expect(r).toBe('Changed one place in gm-secrets/handover.md. Nothing was shown to the player.')
    expect(await note(d, 'handover.md')).toBe('Line 1\r\nThe giant waits.\r\nThe ram waits.\r\n')
    await editSecret(d, { file: 'handover.md', old_text: 'waits', new_text: 'sleeps', replace_all: true })
    expect(await note(d, 'handover.md')).toBe('Line 1\r\nThe giant sleeps.\r\nThe ram sleeps.\r\n')
    await expect(editSecret(d, { file: 'missing.md', old_text: 'a', new_text: 'b' })).rejects.toThrow(/secret_write creates/)
  })

  it('deletes a note', async () => {
    const d = await campaign()
    await writeSecret(d, { file: 'old.md', text: 'x' })
    expect(await deleteSecret(d, 'old.md')).toBe('Deleted gm-secrets/old.md.')
    await expect(deleteSecret(d, 'old.md')).rejects.toThrow()
  })

  it("the console may read gm-secrets but its file tools can't change it", async () => {
    const d = await campaign()
    const iso = await campaignIsolation({ campaignDir: d, campaignsDir: null, worldsDir: null, worldDir: null })
    const s = launchSettings('http://127.0.0.1:5/hooks/prompt', null, null, null, iso) as { permissions: { allow: string[]; deny: string[] } }
    const secrets = rulePath(path.join(d, 'gm-secrets'))
    expect(s.permissions.deny).toContain(`Edit(${secrets}/**)`)
    expect(s.permissions.deny.join(' ')).not.toContain(`Read(${secrets}`)
    expect(s.permissions.deny).not.toContain(`Edit(${rulePath(d)}/**)`)
  })
})
