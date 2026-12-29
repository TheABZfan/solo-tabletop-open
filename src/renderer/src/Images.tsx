import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { ImageView } from '../../shared/images'
import type { SheetView } from '../../shared/sheet'
import { assetUrl } from './Markdown'
import { Dialog } from './SheetParts'
import { addFiles, useImages } from './imageFiles'
import './images.css'

/** When a picture was added: "today", or "14 Dec". */
function addedText(ms: number): string {
  const d = new Date(ms)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return 'Added today'
  return `Added ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })}`
}

/** The pictures as cards, with a place to drop more. While it is on screen, dropping or pasting anywhere adds. */
function ImageGrid(props: { images: ImageView[]; picked?: string | null; note: (i: ImageView) => string; onPick: (i: ImageView) => void; onAdd: (files: File[], pasted?: boolean) => void; busy: boolean }): JSX.Element {
  const [over, setOver] = useState(false)
  const add = useRef(props.onAdd)
  add.current = props.onAdd
  useEffect(() => {
    const drag = (e: DragEvent): void => {
      if (!e.dataTransfer?.types.includes('Files')) return
      e.preventDefault()
      setOver(true)
    }
    const leave = (e: DragEvent): void => {
      if (!e.relatedTarget) setOver(false)
    }
    const drop = (e: DragEvent): void => {
      setOver(false)
      const files = [...(e.dataTransfer?.files ?? [])]
      if (!files.length) return
      e.preventDefault()
      add.current(files)
    }
    const paste = (e: ClipboardEvent): void => {
      const files = [...(e.clipboardData?.files ?? [])]
      if (!files.length) return
      e.preventDefault()
      add.current(files, true)
    }
    window.addEventListener('dragover', drag)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('dragover', drag)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
      window.removeEventListener('paste', paste)
    }
  }, [])
  return (
    <div className="image-grid">
      {props.images.map((i) => (
        <button key={i.path} className={`image-card${props.picked === i.path ? ' picked' : ''}`} onClick={() => props.onPick(i)} title={i.name} aria-pressed={props.picked === undefined ? undefined : props.picked === i.path} data-testid="image-card" data-path={i.path}>
          <img src={assetUrl(i.path) ?? undefined} alt="" loading="lazy" decoding="async" />
          <span className="image-name">{i.name}</span>
          <span className="muted small">{props.note(i)}</span>
        </button>
      ))}
      <div className={`image-drop${over ? ' over' : ''}`} data-testid="image-drop">
        {props.busy ? 'Adding…' : 'Drop pictures here, or paste one with Ctrl+V'}
      </div>
    </div>
  )
}

/** A button that asks Windows for picture files. */
function AddButton(props: { label: string; multiple?: boolean; busy: boolean; onFiles: (f: File[]) => void }): JSX.Element {
  const input = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  // The keyboard leaves the GM console, so Ctrl+V lands here and not there.
  useEffect(() => button.current?.focus(), [])
  return (
    <>
      <button ref={button} className="primary" disabled={props.busy} onClick={() => input.current?.click()} data-testid="images-add">
        {props.label}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif"
        multiple={props.multiple}
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) props.onFiles(files)
        }}
        data-testid="images-input"
      />
    </>
  )
}

function useAdding(onAdded: (paths: string[]) => void): { busy: boolean; problem: string | null; setProblem: (p: string | null) => void; add: (files: File[], pasted?: boolean) => void } {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const add = (files: File[], pasted?: boolean): void => {
    if (busy) return
    setBusy(true)
    setProblem(null)
    void addFiles(files, pasted)
      .then((r) => {
        setProblem(r.problem)
        if (r.paths.length) onAdded(r.paths)
      })
      .catch(() => setProblem("The pictures couldn't be added."))
      .finally(() => setBusy(false))
  }
  return { busy, problem, setProblem, add }
}

/** A picture on its own, as big as the window allows. */
function BigPicture(props: { path: string; name: string; onClose: () => void; children?: ReactNode }): JSX.Element {
  return (
    <Dialog title={props.name} onClose={props.onClose} testId="image-big" wide>
      <img className="image-big" src={assetUrl(props.path) ?? undefined} alt={props.name} />
      <div className="image-foot">{props.children}</div>
    </Dialog>
  )
}

/** The Images window: everything in the campaign's images/ folder. */
export function ImagesDialog(props: { campaign: string; sheets: SheetView[]; onClose: () => void }): JSX.Element {
  const { images } = useImages()
  const [open, setOpen] = useState<ImageView | null>(null)
  const [sure, setSure] = useState(false)
  const adding = useAdding(() => undefined)
  const wornBy = (path: string): string[] => props.sheets.filter((s) => s.portrait === path).map((s) => s.name)
  if (open) {
    const worn = wornBy(open.path)
    const back = (): void => {
      setOpen(null)
      setSure(false)
    }
    const remove = async (): Promise<void> => {
      const r = await window.tabletop.images.remove(open.path)
      if (!r.ok) adding.setProblem(r.error ?? 'It could not be removed.')
      back()
    }
    return (
      <BigPicture path={open.path} name={open.name} onClose={back}>
        {sure ? (
          <>
            <span className="muted small">
              It goes to the Recycle Bin.{worn.length ? ` ${worn.join(' and ')} will have no portrait.` : ''}
            </span>
            <button onClick={() => setSure(false)}>Keep it</button>
            <button className="primary" onClick={() => void remove()} data-testid="image-remove-sure">
              Remove
            </button>
          </>
        ) : (
          <>
            <button onClick={() => setSure(true)} data-testid="image-remove">
              Remove…
            </button>
            <button onClick={back}>Back to all images</button>
          </>
        )}
      </BigPicture>
    )
  }
  return (
    <Dialog title={`Images: ${props.campaign}`} onClose={props.onClose} testId="images-dialog" wide>
      <div className="image-bar">
        <AddButton label="Add images…" multiple busy={adding.busy} onFiles={adding.add} />
        <button onClick={() => window.tabletop.images.openFolder()} data-testid="images-folder">
          Open the folder
        </button>
        <span className="muted small">
          {images.length ? `${images.length} ${images.length === 1 ? 'image' : 'images'}. ` : ''}The GM can see everything here.
        </span>
      </div>
      {adding.problem && (
        <p className="image-problem" role="alert" data-testid="images-problem">
          {adding.problem}
        </p>
      )}
      <ImageGrid
        images={images}
        note={(i) => {
          const worn = wornBy(i.path)
          return i.isNew ? 'New: the GM hears of it with your next message' : worn.length ? `Portrait of ${worn.join(' and ')}` : addedText(i.added)
        }}
        onPick={setOpen}
        onAdd={adding.add}
        busy={adding.busy}
      />
    </Dialog>
  )
}

/** Pick a sheet's portrait from the Images folder, or from the PC (which puts it in the folder too). */
function PortraitDialog(props: { sheet: SheetView; onClose: () => void; onError: (m: string) => void }): JSX.Element {
  const { images } = useImages()
  const [picked, setPicked] = useState<string | null>(props.sheet.portrait ?? null)
  const adding = useAdding((paths) => setPicked(paths[0]))
  const save = async (path: string | null): Promise<void> => {
    const r = await window.tabletop.images.portrait(props.sheet.id, path)
    if (!r.ok) return props.onError(r.error ?? 'The portrait could not be changed.')
    props.onClose()
  }
  const there = images.some((i) => i.path === picked)
  return (
    <Dialog title={`${props.sheet.name}'s portrait`} onClose={props.onClose} testId="portrait-dialog" wide>
      <div className="image-bar">
        <AddButton label="New image from my PC…" busy={adding.busy} onFiles={adding.add} />
        <span className="muted small">A new image is also put in the Images folder.</span>
      </div>
      {adding.problem && (
        <p className="image-problem" role="alert">
          {adding.problem}
        </p>
      )}
      <ImageGrid images={images} picked={picked} note={(i) => addedText(i.added)} onPick={(i) => setPicked(i.path)} onAdd={adding.add} busy={adding.busy} />
      <div className="image-foot">
        {props.sheet.portrait && (
          <button onClick={() => void save(null)} data-testid="portrait-none">
            No portrait
          </button>
        )}
        <button onClick={props.onClose}>Cancel</button>
        <button className="primary" disabled={!there} onClick={() => void save(picked)} data-testid="portrait-use">
          Use this one
        </button>
      </div>
    </Dialog>
  )
}

/** The portrait in a sheet's header. On their own sheets and their companions' an empty frame asks for one. */
export function SheetPortrait(props: { sheet: SheetView; canChange: boolean; onError: (m: string) => void }): JSX.Element | null {
  const { sheet } = props
  const [broken, setBroken] = useState<string | null>(null)
  const [mode, setMode] = useState<'big' | 'pick' | null>(null)
  const url = sheet.portrait && broken !== sheet.portrait ? assetUrl(sheet.portrait) : null
  if (!url && !props.canChange) return null
  return (
    <>
      <button
        className={`sheet-portrait${url ? '' : ' empty'}`}
        onClick={() => setMode(url ? 'big' : 'pick')}
        title={url ? 'See the whole picture' : `Give ${sheet.name} a portrait`}
        data-testid="sheet-portrait"
      >
        {url ? (
          <img src={url} alt={`Portrait of ${sheet.name}`} onError={() => setBroken(sheet.portrait!)} />
        ) : (
          <span>
            <b>+</b>
            Add a portrait
          </span>
        )}
      </button>
      {mode === 'big' && url && (
        <BigPicture path={sheet.portrait!} name={sheet.name} onClose={() => setMode(null)}>
          {props.canChange && (
            <button onClick={() => setMode('pick')} data-testid="portrait-change">
              Change portrait…
            </button>
          )}
          <button onClick={() => setMode(null)}>Close</button>
        </BigPicture>
      )}
      {mode === 'pick' && (
        <PortraitDialog
          sheet={sheet}
          onError={props.onError}
          onClose={() => {
            // A picture that was missing may be back in the folder.
            setBroken(null)
            setMode(null)
          }}
        />
      )}
    </>
  )
}
