import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CREATURE_LOOKS, DAMAGE_LOOKS, DICE_BORDERS, DICE_LETTERS, DICE_MATERIALS, DICE_NUMERALS, DICE_PATTERNS, DICE_PRESETS, DICE_SOUNDS, DICE_TRAYS, MOVING,
  creatureLook, damageLook, dieLookFor, emptyBox, lookFromText, outlineFor, readable,
  type DiceBox, type DiceLook, type DieContext, type DiceTray, type SavedDice
} from '../../shared/diceLook'
import type { DieKind } from '../../shared/polyhedra'
import { audio } from './audio/engine'
import { DiceEasel } from './DiceEasel'
import { pictureReady } from './diceMesh'
import { lettersReady } from './diceStage'
import { boxOf, diceView, keepDice, saveDice, usualLook, useDice } from './diceStore'
import { randomLook } from './diceRandom'
import { WorkshopStage, closeStudio, pictureOfLook, type StageDie } from './diceWorkshopStage'
import { Dialog } from './SheetParts'

type Mode = 'die' | 'damage' | 'creature'
interface Scope {
  mode: Mode
  /** A die size, a damage type or a creature kind; "all": the usual dice. */
  key: string
}
const MODES: [Mode, string][] = [['die', 'Your dice'], ['damage', 'By damage'], ['creature', "The GM's dice"]]
const SIZES = { all: 'All dice', d4: 'd4', d6: 'd6', d8: 'd8', d10: 'd10', d100: 'd100 tens', d12: 'd12', d20: 'd20' } as const
const KEYS: Record<Mode, [string, string][]> = {
  die: Object.entries(SIZES),
  damage: Object.entries(DAMAGE_LOOKS).map(([k, v]) => [k, v.name]),
  creature: [['all', 'Everyone else'], ...Object.entries(CREATURE_LOOKS).filter(([k]) => k !== 'humanoid').map(([k, v]): [string, string] => [k, v.name])]
}
const FULL_SET: [string, DieKind, 'tens'?][] = [['d4', 'd4'], ['d6', 'd6'], ['d8', 'd8'], ['d10', 'd10'], ['d100', 'd10', 'tens'], ['d12', 'd12'], ['d20', 'd20']]

/** The usual dice behind a choice: the player's, or the GM's. */
const usualOf = (box: DiceBox, mode: Mode): DiceLook => (mode === 'creature' ? (box.gm ?? usualLook('gm')) : (box.all ?? usualLook('player')))
function lookAt(box: DiceBox, { mode, key }: Scope): DiceLook {
  const own = key === 'all' ? undefined : mode === 'die' ? box.die[key as DieKind] : mode === 'damage' ? damageLook(box, key) : creatureLook(box, key)
  return own ?? usualOf(box, mode)
}
/** Give a choice a look; null: the usual dice; undefined: as it was before they touched it. */
function put(box: DiceBox, { mode, key }: Scope, look: DiceLook | null | undefined): DiceBox {
  if (key === 'all') return mode === 'creature' ? { ...box, gm: look ?? undefined } : { ...box, all: look ?? undefined }
  const part = mode === 'die' ? 'die' : mode === 'damage' ? 'damage' : 'creature'
  const { [key]: _was, ...rest } = box[part] as Record<string, DiceLook | null>
  const next = look === undefined || (look === null && part === 'die') ? rest : { ...rest, [key]: look }
  return { ...box, [part]: next }
}

interface Toss {
  name: string
  who: 'player' | 'gm'
  dice: DieContext[]
  /** Show the damage's look on every die, whatever the box says of the d20. */
  whole?: boolean
}
const many = (n: number, c: DieContext): DieContext[] => Array.from({ length: n }, () => c)
function tosses({ mode, key }: Scope): Toss[] {
  const set = (more: Partial<DieContext>): DieContext[] => FULL_SET.map(([, kind, variant]) => ({ kind, ...(variant ? { variant } : {}), ...more }))
  if (mode === 'creature') {
    const creature = key === 'all' ? undefined : key
    return [
      { name: 'The full set', who: 'gm', dice: set({ creature }) },
      { name: 'An attack: d20 and 2d8', who: 'gm', dice: [{ kind: 'd20', creature }, ...many(2, { kind: 'd8', creature })] },
      { name: 'Something big: 12d6', who: 'gm', dice: many(12, { kind: 'd6', creature }) }
    ]
  }
  const damage = mode === 'damage' ? key : 'fire'
  const magic = damage === 'weapon' ? 'fire' : damage
  const blade: Toss = { name: `A longsword with ${magic} damage`, who: 'player', dice: [{ kind: 'd20', damage: magic }, { kind: 'd8', damage: 'weapon' }, ...many(2, { kind: 'd6', damage: magic })] }
  const all: Toss = { name: 'The full set', who: 'player', dice: set(mode === 'damage' ? { damage } : {}), whole: mode === 'damage' }
  return mode === 'damage'
    ? [blade, { name: `8d6 ${damage} damage`, who: 'player', dice: many(8, { kind: 'd6', damage }) }, all]
    : [all, { name: 'A check with advantage: 2d20', who: 'player', dice: many(2, { kind: 'd20' }) }, blade]
}
function said(dice: DieContext[], values: number[]): string {
  const groups = new Map<string, string[]>()
  dice.forEach((d, i) => {
    const name = d.variant ? 'tens' : `${d.kind}${d.damage && d.kind !== 'd20' ? ` ${d.damage}` : ''}`
    const value = d.variant ? String((values[i] % 10) * 10).padStart(2, '0') : String(values[i])
    groups.set(name, [...(groups.get(name) ?? []), value])
  })
  return [...groups].map(([n, v]) => `${n}: ${v.join(', ')}`).join(' · ')
}

/** A look as a small picture of a d20. */
function Thumb({ look }: { look: DiceLook }): JSX.Element {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let on = true
    // One at a time, so that the window opens at once and the pictures follow.
    void Promise.all([lettersReady(), pictureReady(look)]).then(() => setTimeout(() => on && setUrl(pictureOfLook(look))))
    return () => void (on = false)
  }, [look])
  return url ? <img alt="" width={62} height={62} src={url} /> : <span className="no-thumb" />
}

function Chips<T extends string>(props: { label: string; value: T; options: readonly (readonly [T, string])[]; own?: (v: T) => boolean; onPick: (v: T) => void }): JSX.Element {
  return (
    <div className="dw-chips" role="group" aria-label={props.label}>
      {props.options.map(([v, name]) => (
        <button key={v} className={`${v === props.value ? 'active' : ''} ${props.own?.(v) ? 'own' : ''}`} aria-pressed={v === props.value} onClick={() => props.onPick(v)} data-value={v}>
          {name}
        </button>
      ))}
    </div>
  )
}

function Pick<T extends string>(props: { label: string; value: T; options: Record<string, string | readonly [string, ...unknown[]]>; onPick: (v: T) => void; first?: string }): JSX.Element {
  return (
    <label className="dw-row">
      <span>{props.label}</span>
      <select value={props.value} onChange={(e) => props.onPick(e.target.value as T)}>
        {props.first && <option value="">{props.first}</option>}
        {Object.entries(props.options).map(([k, v]) => (
          <option key={k} value={k}>
            {typeof v === 'string' ? v : v[0]}
          </option>
        ))}
      </select>
    </label>
  )
}

function Slide(props: { label: string; value: number; min?: number; max: number; onChange: (v: number) => void }): JSX.Element {
  return (
    <label className="dw-row">
      <span>{props.label}</span>
      <input type="range" min={props.min ?? 0} max={props.max} step={0.05} value={props.value} onChange={(e) => props.onChange(Number(e.target.value))} />
    </label>
  )
}

const entries = <T extends object>(o: T): [keyof T & string, string][] => Object.entries(o) as [keyof T & string, string][]

/** Make your own dice: how they look and sound, which ones show when, and sets to keep. Every change shows at once. */
export function DiceWorkshop(props: { campaign: string; onClose: () => void }): JSX.Element {
  const view = useDice()
  const box = boxOf(view)
  const [scope, setScope] = useState<Scope>({ mode: 'die', key: 'all' })
  const look = lookAt(box, scope)
  const host = useRef<HTMLDivElement>(null)
  const stage = useRef<WorkshopStage | null>(null)
  const [past, setPast] = useState<DiceBox[]>([])
  const [future, setFuture] = useState<DiceBox[]>([])
  const last = useRef({ key: '', at: 0 })
  const [toss, setToss] = useState(0)
  const [news, setNews] = useState<{ title: string; text: string } | null>(null)
  const [note, setNote] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [others, setOthers] = useState<{ name: string; box: DiceBox }[]>([])
  const throws = tosses(scope)
  const throwing = useRef(0)

  // ---------------------------------------------------------------- changing things
  const write = (next: DiceBox): void => {
    const v = diceView()
    saveDice(v.campaign.on ? { campaign: { on: true, box: next } } : { box: next })
  }
  /** Every change goes through here. Undo takes back a whole drag of one slider. */
  const change = (next: DiceBox, key = ''): void => {
    const now = Date.now()
    if (!key || key !== last.current.key || now - last.current.at > 900) setPast((p) => [...p.slice(-60), boxOf(diceView())])
    last.current = { key, at: now }
    setFuture([])
    write(next)
  }
  const edit = (p: Partial<DiceLook>, key = ''): void => {
    const now = boxOf(diceView())
    change(put(now, scope, { ...lookAt(now, scope), ...p }), key)
  }
  const travel = (from: DiceBox[], setFrom: typeof setPast, setTo: typeof setPast): void => {
    const to = from.at(-1)
    if (!to) return
    setFrom(from.slice(0, -1))
    setTo((l) => [...l, box])
    last.current.key = ''
    write(to)
  }
  const forCampaign = (on: boolean): void => {
    setPast([])
    setFuture([])
    saveDice({ campaign: { on, box: view.campaign.box ?? view.box } })
  }

  // ---------------------------------------------------------------- the 3D half
  useEffect(() => {
    let s: WorkshopStage
    try {
      s = new WorkshopStage(host.current!)
    } catch {
      setNote("This PC can't show 3D here, but your choices are kept.")
      return
    }
    stage.current = s
    void lettersReady().then(() => stage.current === s && s.repaint())
    window.tabletop.dice.others().then(setOthers, () => undefined)
    return () => {
      stage.current = null
      s.dispose()
      closeStudio()
      void keepDice()
    }
  }, [])
  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => setNote(''), 6000)
    return () => clearTimeout(t)
  }, [note])
  const dice = useMemo((): StageDie[] => {
    const { mode, key } = scope
    const set = mode === 'die' && key !== 'all' ? FULL_SET.filter(([id]) => id === key) : FULL_SET
    return set.map(([id, kind, variant]) => ({ id, kind, variant, look: mode === 'die' ? dieLookFor({ ...box, damage: {} }, 'player', { kind, variant }, usualLook('player')) : look }))
  }, [box, scope, look])
  useEffect(() => {
    throwing.current++
    setNews(null)
    stage.current?.show(dice)
  }, [dice])
  useEffect(() => stage.current?.layFloor(view.tray), [view.tray])
  useEffect(() => {
    if (stage.current) stage.current.onPick = (id) => scope.mode === 'die' && setScope({ mode: 'die', key: scope.key !== 'all' || !id ? 'all' : id })
  }, [scope])

  const roll = async (): Promise<void> => {
    const what = throws[toss] ?? throws[0]
    const mine = ++throwing.current
    const t = await window.tabletop.dice.toss(what.dice.map((d) => d.kind))
    if (!t || mine !== throwing.current) return
    const from = what.whole ? { ...box, d20Damage: true } : box
    // The damage tab shows its looks even while they are switched off.
    const made = what.dice.map((d) => ({ kind: d.kind, variant: d.variant, look: dieLookFor(from, what.who, d, usualLook(what.who), scope.mode === 'damage' || view.damageOn) }))
    setNews({ title: what.name, text: 'Rolling…' })
    stage.current?.throw(made, t, () => setNews({ title: what.name, text: said(what.dice, t.values) }))
    audio.throwDice(t, made)
  }

  // ---------------------------------------------------------------- keeping and sharing
  const keep = (what: 'look' | 'box'): void => {
    const kept: SavedDice = { id: crypto.randomUUID(), name: name.trim().slice(0, 40), ...(what === 'look' ? { look } : { box }) }
    saveDice({ saved: [...view.saved, kept] })
    setName('')
    setNote(`Kept "${kept.name}". You can use it in every campaign.`)
  }
  const use = (s: SavedDice): void => {
    if (s.box) change(s.box)
    else if (s.look) change(put(box, scope, s.look))
  }
  const copy = async (): Promise<void> => {
    const { picture, ...rest } = look
    const text = JSON.stringify(rest)
    setCode(text)
    await navigator.clipboard.writeText(text).then(
      () => setNote(`Copied.${picture ? ' Its picture is left out.' : ''}`),
      () => setNote('Select the text and copy it.')
    )
  }
  const paste = (): void => {
    const l = lookFromText(code)
    if (l) change(put(box, scope, l))
    setNote(l ? 'Done.' : "That text isn't a dice look.")
  }

  const { mode, key } = scope
  const keyName = KEYS[mode].find(([k]) => k === key)![1]
  const title = mode === 'die' ? (key === 'all' ? 'Your dice' : `Your ${keyName}`) : mode === 'damage' ? `${keyName} damage` : key === 'all' ? "The GM's dice" : `The GM's dice: ${keyName.toLowerCase()}`
  const help = mode !== 'die' ? 'Drag to turn them.' : key === 'all' ? 'Drag to turn them. Click one to give it a look of its own.' : 'Drag to turn it. Click it to go back to the set.'
  const isOwn = (k: string): boolean => k !== 'all' && (box[mode] as Record<string, unknown>)[k] !== undefined
  const changed = key === 'all' ? !!(mode === 'creature' ? box.gm : box.all) : isOwn(key)
  const followsUsual = key !== 'all' && (mode === 'die' ? !isOwn(key) : (box[mode] as Record<string, unknown>)[key] === null)

  return (
    <Dialog title="Dice workshop" onClose={props.onClose} testId="dice-workshop" wide>
      <div className="dw">
        <div className="dw-top">
          <span className="seg" role="tablist" aria-label="Whose dice">
            {MODES.map(([m, n]) => (
              <button key={m} role="tab" aria-selected={m === mode} className={m === mode ? 'active' : ''} onClick={() => setScope({ mode: m, key: m === 'damage' ? 'fire' : 'all' })} data-testid={`dice-mode-${m}`}>
                {n}
              </button>
            ))}
          </span>
          <button disabled={!past.length} onClick={() => travel(past, setPast, setFuture)} data-testid="dice-undo">
            Undo
          </button>
          <button disabled={!future.length} onClick={() => travel(future, setFuture, setPast)}>
            Redo
          </button>
          <label className="dw-for">
            These dice are for
            <select value={view.campaign.on ? 'one' : 'all'} onChange={(e) => forCampaign(e.target.value === 'one')} data-testid="dice-for">
              <option value="all">every campaign</option>
              <option value="one">{props.campaign ? `${props.campaign} only` : 'this campaign only'}</option>
            </select>
          </label>
        </div>
        <div className="dw-stage">
          <div className="dw-view" ref={host} data-testid="dice-view" />
          <div className="dw-say" aria-live="polite" data-testid="dice-say">
            <b>{news?.title ?? title}</b>
            <span>{news?.text ?? help}</span>
          </div>
          <div className="dw-bar">
            <button className="primary" onClick={() => void roll()} data-testid="dice-throw">
              Throw
            </button>
            {news && news.text !== 'Rolling…' && (
              <button
                onClick={() => {
                  stage.current?.back()
                  setNews(null)
                }}
              >
                Pick them up
              </button>
            )}
            <select value={toss} onChange={(e) => setToss(Number(e.target.value))} aria-label="What to throw">
              {throws.map((t, i) => (
                <option key={i} value={i}>
                  {t.name}
                </option>
              ))}
            </select>
            <select value={view.tray} onChange={(e) => saveDice({ tray: e.target.value as DiceTray })} aria-label="What they fall on" data-testid="dice-tray-sound">
              {entries(DICE_TRAYS).map(([k, n]) => (
                <option key={k} value={k}>
                  On {k === 'wood' ? 'a wooden table' : n.toLowerCase()}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="dw-panel">
          <section>
            <h3>{{ die: 'Which dice', damage: 'Which damage', creature: 'Which creatures' }[mode]}</h3>
            {mode === 'damage' && (
              <>
                <label className="dw-tick">
                  <input type="checkbox" checked={view.damageOn} onChange={(e) => saveDice({ damageOn: e.target.checked })} data-testid="dice-damage-on" /> Dice change with the damage they roll
                </label>
                <label className="dw-tick">
                  <input type="checkbox" checked={box.d20Damage} disabled={!view.damageOn} onChange={(e) => change({ ...box, d20Damage: e.target.checked })} data-testid="dice-d20-damage" /> The attack's d20 changes too
                </label>
              </>
            )}
            <Chips label="Which" value={key} options={KEYS[mode]} own={isOwn} onPick={(k) => setScope({ mode, key: k })} />
            <p className="muted small">
              {mode === 'die'
                ? 'A dot marks a die with a look of its own. The others follow All dice.'
                : mode === 'damage'
                  ? "A sword that also burns throws both kinds together. The GM's damage dice change as well."
                  : "The GM's dice follow the creature that rolls, as far as you can tell what it is. A villain may have dice of their own."}
            </p>
            <div className="dw-chips">
              {changed && (
                <button onClick={() => change(put(box, scope, undefined))} data-testid="dice-reset">
                  {mode === 'die' && key !== 'all' ? 'Same as all my dice' : 'As it was at first'}
                </button>
              )}
              {mode !== 'die' && key !== 'all' && !followsUsual && <button onClick={() => change(put(box, scope, null))}>{mode === 'creature' ? 'Same as everyone else' : 'Same as all my dice'}</button>}
              <button onClick={() => edit(randomLook())} data-testid="dice-random">
                Surprise me
              </button>
            </div>
          </section>

          <section>
            <h3>Ready-made sets</h3>
            <div className="dw-sets">
              {DICE_PRESETS.map((p) => (
                <button key={p.id} onClick={() => change(put(box, scope, p.look))} data-testid={`dice-set-${p.id}`}>
                  <Thumb look={p.look} />
                  {p.name}
                </button>
              ))}
            </div>
          </section>

          <section>
            <h3>Saved dice</h3>
            <p className="muted small">Kept for every campaign. A look goes on the dice you have chosen above; a full set changes all of them.</p>
            {view.saved.length > 0 && (
              <div className="dw-sets" data-testid="dice-saved">
                {view.saved.map((s) => (
                  <span key={s.id} className="dw-saved">
                    <button onClick={() => use(s)} title={s.box ? 'Use this full set' : 'Use this look'}>
                      <Thumb look={s.look ?? s.box?.all ?? usualLook('player')} />
                      {s.name}
                      {s.box && <small>Full set</small>}
                    </button>
                    <button className="icon" onClick={() => saveDice({ saved: view.saved.filter((x) => x.id !== s.id) })} aria-label={`Delete ${s.name}`} title="Delete">
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="dw-keep">
              <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Name to save under" data-testid="dice-save-name" />
              <button disabled={!name.trim()} onClick={() => keep('look')} data-testid="dice-save-look">
                Save this look
              </button>
              <button disabled={!name.trim()} onClick={() => keep('box')} title="All your dice, the damage looks and the GM's dice" data-testid="dice-save-set">
                Save the full set
              </button>
            </div>
            {others.length > 0 && (
              <label className="dw-row">
                <span>Load from</span>
                <select
                  value=""
                  onChange={(e) => {
                    const o = others[Number(e.target.value)]
                    change(o.box)
                    setNote(`These are the dice of ${o.name} now. Undo takes it back.`)
                  }}
                  data-testid="dice-others"
                >
                  <option value="" disabled>
                    Another campaign's dice…
                  </option>
                  {others.map((o, i) => (
                    <option key={i} value={i}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {view.campaign.on && (
              <button className="dw-wide" onClick={() => change(view.box ?? emptyBox())}>
                Load my usual dice
              </button>
            )}
          </section>

          <section>
            <h3>Material and sound</h3>
            <Chips
              label="Material"
              value={look.material}
              options={entries(DICE_MATERIALS)}
              onPick={(material) => {
                edit({ material, sound: undefined })
                void audio.tryDice({ ...look, material, sound: undefined }, view.tray)
              }}
            />
            <Pick
              label="Sound"
              value={look.sound ?? ''}
              options={DICE_SOUNDS}
              first="Same as the material"
              onPick={(v) => {
                const sound = (v || undefined) as DiceLook['sound']
                edit({ sound })
                void audio.tryDice({ ...look, sound }, view.tray)
              }}
            />
          </section>

          <section>
            <h3>Pattern</h3>
            <Chips label="Pattern" value={look.pattern} options={entries(DICE_PATTERNS).filter(([p]) => p !== 'picture' || look.picture)} onPick={(pattern) => edit({ pattern, ...(pattern === 'picture' && look.pictureOn === 'top' ? { pictureOn: 'tiled' } : {}) })} />
            <Slide label="Size" min={0.4} max={3} value={look.scale} onChange={(scale) => edit({ scale }, 'scale')} />
            <Slide label="Strength" max={1} value={look.strength} onChange={(strength) => edit({ strength }, 'strength')} />
            <Slide label="Glow" max={1.5} value={look.glow} onChange={(glow) => edit({ glow }, 'glow')} />
            {MOVING.includes(look.pattern) && (
              <label className="dw-tick">
                <input type="checkbox" checked={look.moves} onChange={(e) => edit({ moves: e.target.checked })} /> The pattern moves
              </label>
            )}
          </section>

          <section>
            <h3>Colours</h3>
            <div className="dw-colours">
              {([['body', 'Body'], ['second', 'Second'], ['accent', 'Accent'], ['ink', 'Numbers'], ['outline', 'Edge']] as const).map(([k, n]) => (
                <label key={k}>
                  <input type="color" value={look[k] || outlineFor(look.ink)} onChange={(e) => edit({ [k]: e.target.value }, k)} data-testid={`dice-colour-${k}`} />
                  {n}
                </label>
              ))}
            </div>
            <label className="dw-tick">
              <input type="checkbox" checked={!!look.outline} onChange={(e) => edit({ outline: e.target.checked ? outlineFor(look.ink) : '' })} /> An edge round the numbers
            </label>
            {!readable(look) && (
              <p className="dw-warn" role="status" data-testid="dice-warn">
                These numbers are hard to read.
                <button onClick={() => edit({ outline: outlineFor(look.ink) })} data-testid="dice-fix">
                  Fix it
                </button>
              </p>
            )}
          </section>

          <section>
            <h3>Numbers and border</h3>
            <Pick label="Lettering" value={look.letters} options={DICE_LETTERS} onPick={(letters) => edit({ letters })} />
            <Pick label="Style" value={look.numerals} options={DICE_NUMERALS} onPick={(numerals) => edit({ numerals })} />
            <Pick label="Border" value={look.border} options={DICE_BORDERS} onPick={(border) => edit({ border })} />
            <Slide label="Glow" max={1.5} value={look.inkGlow} onChange={(inkGlow) => edit({ inkGlow }, 'inkGlow')} />
          </section>

          <DiceEasel look={look} onEdit={edit} onNote={setNote} />

          <section>
            <h3>Share a look</h3>
            <div className="dw-chips">
              <button onClick={() => void copy()}>Copy this look as text</button>
              <button disabled={!code.trim()} onClick={paste} data-testid="dice-paste">
                Use the text below
              </button>
            </div>
            <textarea value={code} onChange={(e) => setCode(e.target.value)} aria-label="A look as text" placeholder="Paste a look here" data-testid="dice-code" />
          </section>
        </div>
        {note && (
          <p className="dw-note" role="status" data-testid="dice-note">
            {note}
          </p>
        )}
      </div>
    </Dialog>
  )
}
