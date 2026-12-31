import { useEffect, useState } from 'react'
import { diceLook, dieLookFor, emptyBox, type DiceBox, type DiceLook, type DiceSave, type DiceView, type DieContext } from '../../shared/diceLook'
import { theme } from './prefs'

/** The dice looks in this window: read when a campaign opens, changed by the workshop. */
let view: DiceView = { box: emptyBox(), saved: [], damageOn: true, slosh: true, tray: 'wood', campaign: { on: false } }
const watchers = new Set<(v: DiceView) => void>()
const show = (v: DiceView): void => {
  view = v
  watchers.forEach((w) => w(v))
}

export const diceView = (): DiceView => view
export const loadDice = async (): Promise<void> => show(await window.tabletop.dice.get())

let waiting: DiceSave = {}
let timer: ReturnType<typeof setTimeout> | undefined
/** Shown at once; written a moment later, so that dragging a slider is one write. */
export function saveDice(change: DiceSave): void {
  show({ ...view, ...change })
  waiting = { ...waiting, ...change }
  clearTimeout(timer)
  timer = setTimeout(() => void keepDice(), 300)
}
export async function keepDice(): Promise<void> {
  clearTimeout(timer)
  const now = waiting
  waiting = {}
  if (Object.keys(now).length) await window.tabletop.dice.save(now).catch((err) => console.error('dice', err))
}

/** The dice in use: this campaign's own, or the ones for every campaign. */
export const boxOf = (v: DiceView): DiceBox => ((v.campaign.on && v.campaign.box) || v.box)

const plain = (body: string, ink: string): DiceLook => diceLook('plastic', 'plain', `${body} ${body} ${ink} ${ink}`)
/** Until they pick others, the player's dice are in the theme's colours and the GM's are red. */
export const usualLook = (who: 'player' | 'gm'): DiceLook => (who === 'gm' ? plain('#7d2330', '#f6e9d0') : plain(theme().die.body, theme().die.ink))

export const lookOnTable = (who: 'player' | 'gm', die: DieContext): DiceLook => dieLookFor(boxOf(view), who, die, usualLook(who), view.damageOn, view.campaign.companions)

export function useDice(): DiceView {
  const [v, setV] = useState(view)
  useEffect(() => {
    watchers.add(setV)
    setV(view)
    return () => void watchers.delete(setV)
  }, [])
  return v
}
