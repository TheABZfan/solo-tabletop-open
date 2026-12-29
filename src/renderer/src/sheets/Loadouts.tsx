import { useState } from 'react'
import { ArtThumb } from '../TokenLook'
import { Dialog } from '../SheetParts'
import type { Ctx } from './context'
import type { SavedLoadout } from '../../../shared/loadouts'
import { AWAY, WEAPON_DRAWINGS } from '../../../shared/loadouts'
import { OFFHAND, SHIELDS } from '../../../shared/creatures/gear'
import type { ArtRecipe } from '../../../shared/tokenArt'

type View = NonNullable<Ctx['sheet']['loadouts']>[number]

const words = (id: string): string => id.replace(/-/g, ' ')

/** The weapons as small pictures of the character holding them; the one in hand is outlined. A click takes one in hand. */
export function Loadouts({ c }: { c: Ctx }): JSX.Element | null {
  const [edit, setEdit] = useState<{ of: View; add?: true } | null>(null)
  const [all, setAll] = useState(false)
  const list = c.sheet.loadouts ?? []
  if (!list.some((l) => l.id !== AWAY)) return null
  const hidden = list.filter((l) => l.hidden && !l.held).length
  const send = async (choice: Parameters<typeof window.tabletop.table.loadout>[1]): Promise<boolean> => {
    const r = await window.tabletop.table.loadout(c.sheet.id, choice)
    if (!r.ok) c.onError(r.error ?? 'That did not work.')
    return r.ok
  }
  const held = list.find((l) => l.held) ?? list[0]
  return (
    <div className="loadouts" data-testid="loadouts">
      {list
        .filter((l) => all || !l.hidden || l.held)
        .map((l) => (
          <div key={l.id} className={`loadout${l.held ? ' held' : ''}${l.hidden ? ' off-row' : ''}`} data-testid={`loadout-${l.id}`}>
            <button
              className="loadout-pick"
              title={l.held ? `${l.name}: in hand` : c.sheet.editable ? `Take in hand: ${l.name}` : `${l.name} (the GM decides what ${c.sheet.name} holds)`}
              aria-pressed={!!l.held}
              disabled={!c.sheet.editable && !l.held}
              onClick={() => !l.held && void send({ hold: l.id })}
            >
              <ArtThumb art={l.art} />
              <span className="loadout-name">{l.name}</span>
            </button>
            <button className="icon tiny loadout-edit" title={`Change the picture for ${l.name}`} aria-label={`Change the picture for ${l.name}`} onClick={() => setEdit({ of: l })} data-testid={`loadout-edit-${l.id}`}>
              ✎
            </button>
          </div>
        ))}
      <div className="loadout-more">
        <button className="link-btn" onClick={() => setEdit({ of: held, add: true })} data-testid="loadout-add">
          + Add a loadout
        </button>
        {hidden > 0 && (
          <button className="link-btn" onClick={() => setAll(!all)}>
            {all ? 'Hide the rest' : `${hidden} hidden`}
          </button>
        )}
      </div>
      {edit && <LoadoutDialog of={edit.of} add={edit.add} weapons={list.filter((l) => l.id !== AWAY && !l.from)} send={send} onClose={() => setEdit(null)} />}
    </div>
  )
}

function LoadoutDialog({ of, add, weapons, send, onClose }: { of: View; add?: true; weapons: View[]; send: (c: { save: SavedLoadout } | { remove: string }) => Promise<boolean>; onClose: () => void }): JSX.Element {
  // A loadout of their own stands for one of the weapons on the sheet, so that attacks with it know this one.
  const [from, setFrom] = useState(add ? (weapons.find((w) => w.id === (of.from ?? of.id)) ?? weapons[0])?.id : of.from)
  const [name, setName] = useState(add ? '' : of.name)
  const [weapon, setWeapon] = useState(add ? (weapons.find((w) => w.id === from)?.weapon ?? of.weapon) : of.weapon)
  const [offhand, setOffhand] = useState(of.offhand ?? 'none')
  const [shield, setShield] = useState(of.shield ?? '')
  const [oneHanded, setOneHanded] = useState(!!of.oneHanded)
  const saved: SavedLoadout = {
    id: add ? `own-${Date.now().toString(36)}` : of.id,
    name: name.trim() || words(weapon),
    weapon,
    ...(offhand !== 'none' ? { offhand } : {}),
    ...(shield ? { shield } : {}),
    ...(oneHanded ? { oneHanded } : {}),
    ...(from ? { from } : {})
  }
  const options = of.art.kind === 'creature' ? of.art.options : undefined
  const preview = { ...of.art, options: { ...options, weapon, offhand, oneHanded, ...(shield ? { shield } : {}) } } as ArtRecipe
  const done = async (choice: { save: SavedLoadout } | { remove: string }): Promise<void> => {
    if (await send(choice)) onClose()
  }
  const own = of.id.startsWith('own-')
  const removal = add || (of.id === AWAY && !of.saved) ? null : own ? 'Delete it' : of.hidden ? 'Show it again' : of.saved ? 'Back to the app’s picture' : 'Take it off the row'
  return (
    <Dialog title={add ? 'A loadout of your own' : of.name} onClose={onClose} testId="loadout-dialog">
      <div className="loadout-edit-body">
        <ArtThumb art={preview} />
        <div className="loadout-fields">
          <label>
            Name
            <input value={name} maxLength={60} placeholder={words(weapon)} onChange={(e) => setName(e.target.value)} data-testid="loadout-name" />
          </label>
          {add && weapons.length > 0 && (
            <label>
              Used for attacks with
              <select
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value)
                  setWeapon(weapons.find((w) => w.id === e.target.value)!.weapon)
                }}
              >
                {weapons.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Drawn as
            <select value={weapon} onChange={(e) => setWeapon(e.target.value)} data-testid="loadout-weapon">
              {[...new Set([weapon, 'none', ...WEAPON_DRAWINGS])].map((w) => (
                <option key={w} value={w}>
                  {w === 'none' ? 'empty hands' : words(w)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Left hand
            <select value={offhand} onChange={(e) => setOffhand(e.target.value)} data-testid="loadout-offhand">
              {OFFHAND.map((w) => (
                <option key={w} value={w}>
                  {w === 'none' ? 'nothing' : words(w)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Shield
            <select value={shield} onChange={(e) => setShield(e.target.value)} data-testid="loadout-shield">
              <option value="">as on the sheet</option>
              {SHIELDS.map((w) => (
                <option key={w} value={w}>
                  {w === 'none' ? 'no shield' : words(w)}
                </option>
              ))}
            </select>
          </label>
          <label className="loadout-check">
            <input type="checkbox" checked={oneHanded} onChange={(e) => setOneHanded(e.target.checked)} />
            Held in one hand
          </label>
        </div>
      </div>
      <div className="dialog-actions">
        {removal && <button onClick={() => void done({ remove: of.id })} data-testid="loadout-remove">{removal}</button>}
        <button onClick={onClose}>Cancel</button>
        <button className="primary" onClick={() => void done({ save: saved })} data-testid="loadout-save">
          Save
        </button>
      </div>
    </Dialog>
  )
}
