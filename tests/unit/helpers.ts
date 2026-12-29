import { mkdtemp, cp, rm, mkdir, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export const TEMPLATE = path.resolve(__dirname, '../../systems/dnd5e-2024/template')
export const SYSTEMS = path.resolve(__dirname, '../../systems')
export const RULES_FIXTURE = path.resolve(__dirname, 'fixtures/rules')

export async function tempCampaign(): Promise<{ dir: string; cleanup: () => Promise<void> }> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'tabletop-test-'))
  const dir = path.join(root, 'Solo Tabletop Campaign')
  await cp(TEMPLATE, dir, { recursive: true })
  return { dir, cleanup: () => rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }) }
}

export async function waitFor(check: () => boolean | Promise<boolean>, ms = 4000): Promise<void> {
  const start = Date.now()
  while (Date.now() - start < ms) {
    if (await check()) return
    await new Promise((r) => setTimeout(r, 25))
  }
  throw new Error('Timed out waiting for condition')
}

/** A small rules library with GM-INSTRUCTIONS.md, entries in the real index's formats and a fake rules.js. */
export async function makeLibrary(root: string): Promise<string> {
  const lib = path.join(root, 'Rules & Things')
  await mkdir(path.join(lib, 'index'), { recursive: true })
  await mkdir(path.join(lib, 'srd', 'spells'), { recursive: true })
  await mkdir(path.join(lib, 'srd', 'monsters'), { recursive: true })
  await mkdir(path.join(lib, 'tools'), { recursive: true })
  await writeFile(path.join(lib, 'GM-INSTRUCTIONS.md'), '# Rules lookups (paste into a campaign\'s CLAUDE.md)\n\n- Prefer 2024 rules.\n- Library notes line two.\n')
  const entries = [
    { name: 'Acid Splash', kind: 'spell', book: 'SRD', pdfPage: 107, path: 'srd/spells/acid-splash.md', summary: 'Cantrip Evocation (Sorcerer, Wizard). You create an acidic bubble…' },
    { name: 'Acid Splash', kind: 'spell', book: 'PHB', pdfPage: 238, pdfPages: '238-238', summary: 'cantrip evocation · action · 60 ft · V,S · instant · Dex save; 1d6 acid · [Sor, Wiz] [SRD]', srd: 'srd/spells/acid-splash.md' },
    { name: 'Blight', kind: 'spell', book: 'PHB', pdfPage: 246, pdfPages: '246-246', summary: 'L4 necromancy · action · 30 ft · V,S · instant · Con save; 8d8 necrotic · [Dru, Sor, War, Wiz] [SRD]', srd: null },
    { name: 'Hunter Sense', kind: 'spell', book: 'SRD', pdfPage: 150, path: 'srd/spells/hunter-sense.md', summary: 'Level 2 Divination (Druid, Ranger). You sense…' },
    { name: 'Absorb Elements', kind: 'spell', book: 'XGE', pdfPage: 151, pdfPages: '151-151', summary: 'L1 abjuration · 1 reaction · self · S · 1 round', srd: null },
    { name: 'Ghoul', kind: 'monster', book: 'SRD', pdfPage: 300, path: 'srd/monsters/ghoul.md', summary: 'Medium Undead, Chaotic Evil; CR 1 (XP 200)' },
    { name: 'Young Blue Dragon', kind: 'monster', book: 'MM', pdfPage: 51, pdfPages: '51-51', summary: '[SRD] CR 9 · Large Dragon (Chromatic) · AC 18 · HP 152', srd: null },
    { name: 'Guard Drake', kind: 'monster', book: 'VGM', pdfPage: 159, pdfPages: '159-159', summary: 'CR 2 (450 XP) · Medium dragon, unaligned · AC 14', srd: null },
    { name: 'Swarm of Crawling Claws', kind: 'monster', book: 'MM', pdfPage: 86, pdfPages: '86-87', summary: '[SRD] CR 3 · Medium Swarm Of Tiny Undead · AC 12', srd: null },
    { name: 'Owl', kind: 'creature', book: 'PHB', pdfPage: 353, pdfPages: '353-353', summary: 'CR 0. Tiny beast; Fly 60 ft; Flyby.', srd: null },
    { name: 'Skeleton', kind: 'creature', book: 'PHB', pdfPage: 355, pdfPages: '355-355', summary: 'CR 1/4. Medium undead; shortsword/shortbow.', srd: null },
    { name: 'Sun Blade', kind: 'magic-item', book: 'DMG', pdfPage: 316, pdfPages: '316-316', summary: '[SRD] Weapon (Longsword), Rare (Requires Attunement). A sword hilt…', srd: null },
    { name: 'Bead of Nourishment', kind: 'magic-item', book: 'XGE', pdfPage: 137, pdfPages: '137-137', summary: 'Common magic item. Bead swallowed to provide a day of food.', srd: null },
    { name: 'Gloves of Missile Snaring', kind: 'magic-item', book: 'SRD', pdfPage: 223, path: 'srd/x.md', summary: 'Wondrous Item, Uncommon (Requires Attunement). If you’re hit…' },
    { name: 'Absorbing Tattoo', kind: 'magic-item', book: 'TCE', pdfPage: 120, pdfPages: '120-120', summary: 'Wondrous item (tattoo), very rare (requires attunement) Resistance', srd: null },
    { name: 'Poisoner', kind: 'feat', book: 'PHB', pdfPage: 205, pdfPages: '205-205', summary: 'General Feat. Prereq: Level 4+.', srd: null },
    { name: 'Way of Mercy', kind: 'subclass', book: 'TCE', pdfPage: 50, pdfPages: '50-50', summary: 'Monk subclass. Monk L3. Implements of Mercy.', srd: null },
    { name: 'Path of the Berserker (Barbarian subclass)', kind: 'subclass', book: 'SRD', pdfPage: 28, path: 'srd/classes/b.md', summary: 'Channel Rage into Violent Fury' },
    { name: 'Chamber Hooks', kind: 'table', book: 'FTD', pdfPage: 3113, pdfPages: '3113-3131', locator: 'line', summary: 'd6 hook table.', srd: null }
  ]
  await writeFile(path.join(lib, 'index', 'entries.jsonl'), entries.map((e) => JSON.stringify(e)).join('\n') + '\n')
  await writeFile(path.join(lib, 'srd', 'spells', 'acid-splash.md'), '# Acid Splash\n\nFull SRD text of acid splash.\n')
  await writeFile(path.join(lib, 'srd', 'monsters', 'ghoul.md'), '# Ghoul\n\nGhoul text.\n')
  await writeFile(path.join(lib, 'tools', 'books.json'), JSON.stringify({ PHB: { title: "Player's Handbook" }, FTD: { title: 'A Book of Dragons', format: 'txt' } }))
  await writeFile(path.join(lib, 'tools', 'rules.js'), "console.log('PAGE ' + process.argv.slice(2).join(' ') + ' node=' + (process.env.ELECTRON_RUN_AS_NODE || ''))\n")
  return lib
}
