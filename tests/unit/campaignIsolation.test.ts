import { afterEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { campaignIsolation, launchSettings, rulePath } from '../../src/main/launchConfig'
import { campaignCast, checkName, nameWords, soundsAlike, STOCK_NAMES } from '../../src/main/otherCampaigns'
import { composeBrief, loadSystems } from '../../src/main/campaign'
import { SYSTEMS } from './helpers'

let root: string | null = null
afterEach(async () => {
  if (root) await rm(root, { recursive: true, force: true })
  root = null
})

async function layout(): Promise<Record<string, string>> {
  root = await mkdtemp(path.join(os.tmpdir(), 'isolation-'))
  const p = (...s: string[]): string => path.join(root!, ...s)
  const dirs = {
    campaigns: p('Campaigns'),
    corin: p('Campaigns', 'Corin Hartwell'),
    pf2e: p('Campaigns', 'PF2e Kineticist'),
    worlds: p('Worlds'),
    eastmere: p('Worlds', 'Eastmere'),
    vaskar: p('Worlds', 'Vaskar'),
    imports: p('Imports'),
    autosaves: p('Autosaves'),
    rules: p('Rules')
  }
  for (const d of Object.values(dirs)) await mkdir(d, { recursive: true })
  return dirs
}

describe('each campaign GM is fenced off from the others', () => {
  it('denies other campaigns, other worlds and copies of campaigns, never its own', async () => {
    const d = await layout()
    const iso = await campaignIsolation({
      campaignDir: d.pf2e,
      campaignsDir: d.campaigns,
      worldsDir: d.worlds,
      worldDir: d.vaskar,
      extra: [d.imports, d.autosaves, null]
    })
    expect(iso.deny).toEqual([d.corin, d.eastmere, d.imports, d.autosaves].map((x) => path.resolve(x)).sort())
    expect(iso.deny).not.toContain(path.resolve(d.pf2e))
    expect(iso.deny).not.toContain(path.resolve(d.vaskar))
  })

  it('never fences a folder that holds the campaign itself', async () => {
    const d = await layout()
    const iso = await campaignIsolation({ campaignDir: d.pf2e, campaignsDir: d.campaigns, worldsDir: null, worldDir: null, extra: [root!] })
    expect(iso.deny).toEqual([path.resolve(d.corin)])
  })

  it('a campaign without a world gets every world denied', async () => {
    const d = await layout()
    const iso = await campaignIsolation({ campaignDir: d.corin, campaignsDir: d.campaigns, worldsDir: d.worlds, worldDir: null })
    expect(iso.deny).toEqual([d.pf2e, d.eastmere, d.vaskar].map((x) => path.resolve(x)).sort())
  })

  it('the settings allow only the own world and rules, and deny reading and editing the fenced folders', async () => {
    const d = await layout()
    const iso = await campaignIsolation({ campaignDir: d.pf2e, campaignsDir: d.campaigns, worldsDir: d.worlds, worldDir: d.vaskar })
    const s = launchSettings('http://127.0.0.1:5/hooks/prompt', d.rules, d.vaskar, null, iso) as {
      permissions: { allow: string[]; deny: string[]; additionalDirectories: string[] }
    }
    expect(s.permissions.additionalDirectories).toEqual([path.resolve(d.rules), path.resolve(d.vaskar)])
    expect(s.permissions.allow).toContain(`Read(${rulePath(d.vaskar)}/**)`)
    expect(s.permissions.allow.join(' ')).not.toContain('Eastmere')
    expect(s.permissions.allow.join(' ')).not.toContain(rulePath(d.worlds) + '/**')
    for (const x of [d.corin, d.eastmere]) {
      expect(s.permissions.deny).toContain(`Read(${rulePath(x)}/**)`)
      expect(s.permissions.deny).toContain(`Edit(${rulePath(x)}/**)`)
    }
    expect(s.permissions.deny).toContain(`Edit(${rulePath(d.vaskar)}/**)`)
    expect(s.permissions.deny).not.toContain(`Read(${rulePath(d.vaskar)}/**)`)
    expect(s.permissions.deny).not.toContain(`Read(${rulePath(d.pf2e)}/**)`)
  })
})

describe('names', () => {
  it('splits a name into the words that carry it; hears near misses but not unrelated names', () => {
    // splits a name into the words that carry it
    expect(nameWords('Ser Hugo Fennick')).toEqual(['hugo', 'fennick'])
    expect(nameWords('Mother Josephine Dabney')).toEqual(['josephine', 'dabney'])
    expect(nameWords('Zoë of the Reeds')).toEqual(['zoe', 'reeds'])

    // hears near misses but not unrelated names
    expect(soundsAlike('wren', 'wrena')).toBe('close')
    expect(soundsAlike('basia', 'basia')).toBe('same')
    expect(soundsAlike('torvin', 'basia')).toBeNull()
    expect(soundsAlike('tom', 'tim')).toBeNull()
    expect(STOCK_NAMES).toContain('wren')
  })

  it("reads only what the player has seen in a campaign: revealed cards and PC/companion sheets", async () => {
    const d = await layout()
    const { writeFile } = await import('node:fs/promises')
    await mkdir(path.join(d.corin, 'npcs'), { recursive: true })
    await mkdir(path.join(d.corin, 'sheets'), { recursive: true })
    await writeFile(path.join(d.corin, 'campaign.json'), JSON.stringify({ name: 'Corin Hartwell' }))
    await writeFile(path.join(d.corin, 'npcs', 'a.md'), '---\nname: Basia Wrena\naliases: [Sergeant Basia]\nrevealed: true\n---\n## Fixed facts\n- **Barge** daughter.\n')
    await writeFile(path.join(d.corin, 'npcs', 'b.md'), '---\nname: Hidden Villain\nrevealed: false\n---\n')
    await writeFile(path.join(d.corin, 'sheets', 'pc.json'), JSON.stringify({ name: 'Corin Hartwell', kind: 'pc', subtitle: 'Level 15 Fighter' }))
    await writeFile(path.join(d.corin, 'sheets', 'ogre.json'), JSON.stringify({ name: 'Ogre Boss', kind: 'npc' }))
    const cast = await campaignCast(d.corin)
    expect(cast.map((c) => c.name).sort()).toEqual(['Basia Wrena', 'Corin Hartwell'])
    expect(cast.find((c) => c.name === 'Basia Wrena')!.role).toBe('Barge daughter.')
    expect(checkName('Sergeant Basia Fenn', cast).taken.map((c) => c.name)).toEqual(['Basia Wrena'])
    expect(await campaignCast(d.imports)).toEqual([])
  })
})

describe('GM instructions carry no other campaign', () => {
  it('both systems compose the freshness rule, and the 2e brief names nobody from Corin\'s game', async () => {
    for (const sys of await loadSystems(SYSTEMS)) {
      const brief = await composeBrief(sys, null, '/x/Worlds')
      expect(brief).toContain('### Fresh names and stories')
      expect(brief).toContain('name_check')
      expect(brief).not.toContain('/x/Worlds')
      if (sys.id === 'pf2e-remaster') expect(brief).not.toMatch(/Corin|Odette|Basia|Hartwell|Thornwick|Groth|Berno/)
    }
    const guide = await readFile(path.join(SYSTEMS, 'pf2e-remaster', 'guide', 'token-art.md'), 'utf8')
    expect(guide).not.toMatch(/Corin|Thornwick/)
  })
})
