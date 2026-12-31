import path from 'node:path'
import { app, ipcMain } from 'electron'
import { act, str, type IpcContext } from './context'
import { KokoroEngine, StubEngine, narrator, narratorOn, lookalikesFor, pickLineSound, setNarratorOn, spokenFor } from '../narrator'
import type { NarratorPrefs } from '../../shared/narrator'
import { PronunciationSchema, type Pronunciation, type PronunciationsView } from '../../shared/pronunciations'
import { deletePronunciation, lexicon, setPronunciation, setPronunciationWorldsDir, worldPronunciationFile } from '../pronunciations'
import { explainWord, tableSources } from '../explain'
import type { Explanation } from '../../shared/explain'

/** The narrator voice: on/off for the campaign, the player's settings, and audio for the window to play. */
export function registerNarratorIpc(ctx: IpcContext): void {
  // Tests use a stand-in engine (TABLETOP_TEST_NARRATOR=stub) so nothing is downloaded.
  narrator.setEngine(
    process.env.TABLETOP_TEST_NARRATOR === 'stub' ? new StubEngine() : new KokoroEngine(path.join(app.getPath('userData'), 'narrator-model'))
  )
  const push = (): void => ctx.win()?.webContents.send('narrator:status', narrator.status(narratorOn(ctx.table())))
  narrator.on('status', push)

  ipcMain.handle('narrator:status', () => narrator.status(narratorOn(ctx.table())))
  ipcMain.handle('narrator:set', async (_e, on: unknown) => {
    if (typeof on !== 'boolean') return { ok: false, error: 'Bad request.' }
    const r = await act(ctx, (t) => setNarratorOn(t, on))
    push()
    return r
  })
  ipcMain.on('narrator:prefs', (_e, p: unknown) => {
    if (p && typeof p === 'object') narrator.setPrefs(p as Partial<NarratorPrefs>)
  })
  ipcMain.handle('narrator:sentence', (_e, text: unknown, speed: unknown) => {
    if (!str(text, 2000) || !text.trim()) return { ok: false, error: 'Bad request.' }
    return narrator.sentence(text, typeof speed === 'number' ? speed : undefined)
  })
  // The pronunciation list (campaign over world).
  setPronunciationWorldsDir(() => ctx.worldsDir())
  const pronView = (): PronunciationsView => {
    const t = ctx.table()
    return t ? { entries: lexicon(t), hasWorld: !!worldPronunciationFile(t) } : { entries: [], hasWorld: false }
  }
  ipcMain.handle('narrator:pronunciations', () => pronView())
  // A line as the narrator would say it now (replays and trying out a fix use the current list).
  ipcMain.handle('narrator:voiceFor', (_e, text: unknown, trying: unknown) => {
    const t = ctx.table()
    if (!t || !str(text, 4000)) return ''
    const p = PronunciationSchema.safeParse(trying)
    return spokenFor(t, text, p.success ? p.data : undefined)
  })
  // The player picked the sound of a look-alike word (lead: "led" or "leed") for one line, the time it comes up there.
  ipcMain.handle('narrator:lineSound', (_e, text: unknown, word: unknown, nth: unknown, as: unknown) => {
    if (!str(text, 4000) || !str(word, 40) || !str(as, 60) || typeof nth !== 'number' || !Number.isInteger(nth) || nth < 0 || nth > 50)
      return { ok: false, error: 'Bad request.' }
    pickLineSound(text, word, nth, as)
    return { ok: true }
  })
  ipcMain.handle('narrator:lookalikes', (_e, text: unknown) => {
    const t = ctx.table()
    if (!t || !str(text, 4000)) return []
    return lookalikesFor(t, text)
  })
  ipcMain.handle('narrator:setPronunciation', async (_e, p: unknown, world: unknown) => {
    const r = await act(ctx, (t) => setPronunciation(t, p as Pronunciation, { world: world === true }))
    return { ...r, view: pronView() }
  })
  ipcMain.handle('narrator:deletePronunciation', async (_e, word: unknown, world: unknown) => {
    if (!str(word, 60)) return { ok: false, error: 'Bad request.', view: pronView() }
    const r = await act(ctx, (t) => deletePronunciation(t, word, { world: world === true }))
    return { ...r, view: pronView() }
  })
  // Double-click a word in the narration: what the player has already been shown about it (cards, maps, lore, journal, rules).
  ipcMain.handle('narrator:explain', async (_e, req: unknown): Promise<Explanation | null> => {
    const t = ctx.table()
    if (!t || !req || typeof req !== 'object') return null
    const r = req as Record<string, unknown>
    if (!str(r.word, 80) || !r.word.trim() || !str(r.line, 4000) || !(r.at === undefined || (typeof r.at === 'number' && Number.isFinite(r.at)))) return null
    try {
      return await explainWord(tableSources(t, ctx.world(), ctx.rules()), { word: r.word, line: r.line, ...(typeof r.at === 'number' ? { at: r.at } : {}) })
    } catch (err) {
      console.error(err)
      return null
    }
  })
  // The end-to-end tests read what the engine was asked to say.
  ipcMain.handle('narrator:testLog', () => (process.env.TABLETOP_TEST_NARRATOR ? [...narrator.synthLog] : []))
}
