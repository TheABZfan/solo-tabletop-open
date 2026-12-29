import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

// The project only holds what may be shared: the free rules, open-licence work and our own. This finds the slips that
// happen most: a creature, person or place that a publisher keeps for itself. It can't find everything; see "What not to
// add" in CONTRIBUTING.md.

const ROOT = path.resolve(__dirname, '../..')
const FOLDERS = ['src', 'systems', 'rules', 'docs', 'scripts']
const TEXT = /\.(ts|tsx|js|mjs|json|jsonl|md|txt|css|html|py)$/

const RESERVED = [
  // Creatures the fifth edition's publisher left out of its free rules.
  'beholder', 'carrion crawler', 'displacer beast', 'githyanki', 'githzerai', 'illithid', 'mind flayer', 'kuo-toa', 'slaad', 'slaadi', 'umber hulk',
  'yuan-ti', 'intellect devourer', 'owlin', 'warforged', 'kender', 'thri-kreen',
  // Its people and places.
  'mordenkainen', 'bigby', 'tasha', 'tenser', 'melf', 'leomund', 'otiluke', 'drawmij', 'rary', 'strahd', 'vecna', 'elminster', 'drizzt', 'faer[uû]n', 'forgotten realms',
  'greyhawk', 'eberron', 'waterdeep', "baldur's gate", 'neverwinter', 'dragonlance', 'ravenloft', 'spelljammer',
  // The second system's publisher's.
  'golarion', 'absalom', 'cheliax', 'varisia', 'andoran', 'osirion', 'taldor', 'ustalav', 'numeria', 'geb', 'irrisen', 'desna', 'sarenrae', 'cayden cailean', 'iomedae', 'pharasma', 'asmodeus',
  'urgathoa', 'lamashtu', 'norgorber', 'zon-kuthon', 'rovagug', 'treerazer', 'aroden', 'nethys', 'shelyn', 'gorum', 'calistria', 'irori', 'torag', 'abadar', 'erastil', 'gozreh'
]
/** The credits have to name the books, and the SRD's own words are free as they stand. */
const CREDITS = /^rules[\\/](README\.md|pf2e[\\/]README\.md|srd[\\/])/

function files(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : TEXT.test(e.name) ? [path.join(dir, e.name)] : []))
}

describe('what the project may share', () => {
  it('names nothing that a publisher keeps for itself', () => {
    const re = new RegExp(`(?<![\\p{L}-])(?:${RESERVED.join('|')})(?:['’]?s)?(?![\\p{L}-])`, 'iu')
    const found: string[] = []
    for (const f of FOLDERS.flatMap(files)) {
      if (CREDITS.test(f)) continue
      const text = readFileSync(path.join(ROOT, f), 'utf8')
      const m = re.exec(text)
      if (m) found.push(`${f}:${text.slice(0, m.index).split('\n').length}: "${m[0]}"`)
    }
    expect(found).toEqual([])
  }, 60000)
})
