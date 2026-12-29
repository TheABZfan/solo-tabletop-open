import { describe, it, expect } from 'vitest'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { bulkDir } from '../../src/main/bulkFolder'

describe('where updates and autosaves live', () => {
  it('uses the folder outside Documents when it is there, and Documents otherwise', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'bulk-'))
    try {
      await mkdir(path.join(root, 'Updates'))
      expect(bulkDir('Updates', '/docs', root)).toBe(path.join(root, 'Updates'))
      expect(bulkDir('Autosaves', '/docs', root)).toBe(path.join('/docs', 'Solo Tabletop', 'Autosaves'))
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})
