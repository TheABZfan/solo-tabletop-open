import { useEffect, useState } from 'react'
import { CAMPAIGN_OPTIONS, type CampaignsResult, type CampaignsView } from '../../shared/campaigns'
import { AGENTS, AGENT_IDS, type AgentId, type AgentRole, type AgentsView } from '../../shared/agents'
import { Dialog } from './SheetParts'
import { CompanyDialog } from './CompanyDialog'
import { HouseRulesTab } from './HouseRulesTab'
import { DeleteCampaignConfirm } from './DeleteCampaignConfirm'

export type CampaignsTab = 'list' | 'new' | 'import' | 'this' | 'rules'

const when = (ms: number): string => {
  const d = new Date(ms)
  return `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`
}
const size = (b: number): string => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`)

/** Per-campaign switches (carrying weight, and later others). Off unless turned on. */
export function CampaignOptions(props: { onChanged?: (key: string, on: boolean) => void; title?: string }): JSX.Element {
  const [on, setOn] = useState<Record<string, boolean> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [companies, setCompanies] = useState(false)
  useEffect(() => {
    void window.tabletop.options.get().then(setOn)
  }, [])
  return (
    <>
      <h3>{props.title ?? 'Rules options'}</h3>
      {CAMPAIGN_OPTIONS.filter((o) => !on || o.key in on).map((o) => {
        return (
        <label key={o.key} className="campaign-option" data-testid={`option-${o.key}`}>
          <input
            type="checkbox"
            disabled={!on}
            checked={!!on?.[o.key]}
            onChange={(e) => {
              const v = e.target.checked
              setOn((x) => ({ ...(x ?? {}), [o.key]: v }))
              void window.tabletop.options.set(o.key, v).then((r) => {
                if (r.ok) {
                  setError(null)
                  props.onChanged?.(o.key, v)
                } else {
                  setError(r.error ?? 'That didn’t work.')
                  setOn((x) => ({ ...(x ?? {}), [o.key]: !v }))
                }
              })
            }}
          />{' '}
          <b>{o.label}</b>
          <div className="muted small">{o.help}</div>
        </label>
        )
      })}
      {error && <p className="campaign-message error">{error}</p>}
      {!props.title && (
        <>
          <h3>Company colours</h3>
          <p className="muted small">One token look for a whole company, with a symbol for each squad.</p>
          <button onClick={() => setCompanies(true)} data-testid="campaign-companies">
            Company colours…
          </button>
        </>
      )}
      {companies && <CompanyDialog onClose={() => setCompanies(false)} onError={setError} />}
    </>
  )
}

/** Which coding agent runs the GM and the AI player in this campaign (both start on Claude Code). */
function CampaignAgents(): JSX.Element {
  const [v, setV] = useState<AgentsView | null>(null)
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null)
  useEffect(() => {
    void window.tabletop.agents.get().then(setV)
  }, [])
  const pick = (role: AgentRole, agent: AgentId): void => {
    void window.tabletop.agents.set(role, agent).then((r) => {
      if (!r.ok) return setNote({ text: r.error ?? 'That didn’t work.', error: true })
      if (r.view) setV(r.view)
      const missing = r.view && !r.view.found[agent] ? ` ${AGENTS[agent].label} wasn’t found on this PC: install it and sign in once first.` : ''
      setNote({
        text:
          role === 'gm'
            ? `The GM runs on ${AGENTS[agent].label} from the next time its console starts. To switch now, press New session: the GM writes its hand-over notes, and the new GM starts fresh from those and the campaign files.${missing}`
            : `The AI player runs on ${AGENTS[agent].label} from the next time its console starts.${missing}`
      })
    })
  }
  const row = (role: AgentRole, label: string, help: string): JSX.Element => (
    <label className="campaign-option" data-testid={`agent-${role}`}>
      <b>{label}</b>{' '}
      <select disabled={!v} value={v?.[role] ?? 'claude'} onChange={(e) => pick(role, e.target.value as AgentId)}>
        {AGENT_IDS.map((id) => (
          <option key={id} value={id}>
            {AGENTS[id].label}
            {v && !v.found[id] ? ' (not found on this PC)' : ''}
          </option>
        ))}
      </select>
      <div className="muted small">{help}</div>
    </label>
  )
  return (
    <>
      <h3>Who runs the game</h3>
      {row('gm', 'GM', `The agent in the GM console. It uses ${v ? AGENTS[v.gm].plan : 'your plan'}.`)}
      {row('player', 'AI player', `The agent in the Player console, chosen on its own. It uses ${v ? AGENTS[v.player].plan : 'your plan'}.`)}
      {note && <p className={`campaign-message${note.error ? ' error' : ''}`}>{note.text}</p>}
    </>
  )
}

/** The Campaigns dialog: your campaigns, a new one, importing, and this campaign's backups and GM instructions. */
export function CampaignsDialog(props: { tab: CampaignsTab; onTab: (t: CampaignsTab) => void; onClose: (message?: string) => void; onRestartConsole: () => void; onSessionZero: () => void }): JSX.Element {
  const [view, setView] = useState<CampaignsView | null>(null)
  const [busy, setBusy] = useState(false)
  const [allSaves, setAllSaves] = useState(false)
  const [backupCooling, setBackupCooling] = useState(false)
  const [message, setMessage] = useState<{ text: string; error?: boolean; restart?: boolean } | null>(null)
  // New campaign form
  const [name, setName] = useState('')
  const [hero, setHero] = useState('')
  const [systemId, setSystemId] = useState('')
  const [templateId, setTemplateId] = useState('')
  const [parent, setParent] = useState<string | null>(null)
  const [world, setWorld] = useState('')
  const [deleting, setDeleting] = useState<{ dir: string; name: string; lastPlayed: number } | null>(null)

  useEffect(() => {
    void window.tabletop.campaigns.view().then((v) => {
      setView(v)
      const sys = v.systems[0]
      if (sys) {
        setSystemId((s) => s || sys.id)
        setTemplateId((t) => t || sys.templates[0]?.id || '')
      }
    })
  }, [])

  const run = async (fn: () => Promise<CampaignsResult>, opts: { close?: boolean; restart?: boolean } = {}): Promise<void> => {
    setBusy(true)
    setMessage(null)
    try {
      const r = await fn()
      if (r.ok) {
        if (r.view) setView(r.view)
        if (opts.close) return props.onClose(r.message)
        if (r.message) setMessage({ text: r.message, restart: opts.restart })
      } else if (!r.cancelled) setMessage({ text: r.error, error: true })
    } finally {
      setBusy(false)
    }
  }

  const system = view?.systems.find((s) => s.id === systemId)
  const sep = view?.campaignsDir.includes('\\') ? '\\' : '/'
  const folderName = name.trim().replace(/[<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').trim()
  const tabs: { id: CampaignsTab; label: string }[] = [
    { id: 'list', label: 'Your campaigns' },
    { id: 'new', label: 'New campaign' },
    { id: 'import', label: 'Import' },
    { id: 'this', label: 'This campaign' },
    { id: 'rules', label: 'House rules' }
  ]
  const brief = view?.brief
  // No campaign is open (the last one couldn't be): there is nothing for "This campaign" and "House rules" to show.
  const shownTabs = view && !view.current ? tabs.filter((t) => t.id !== 'this' && t.id !== 'rules') : tabs

  return (
    <Dialog title="Campaigns" onClose={() => props.onClose()} testId="campaigns-dialog" wide>
      <nav className="campaign-tabs" role="tablist">
        {shownTabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={props.tab === t.id} className={props.tab === t.id ? 'active' : ''} onClick={() => props.onTab(t.id)} data-testid={`campaigns-tab-${t.id}`}>
            {t.label}
          </button>
        ))}
      </nav>
      {message && (
        <div className={`campaign-message ${message.error ? 'error' : ''}`} role="status" data-testid="campaigns-message">
          {message.text}
          {message.restart && (
            <button
              onClick={() => {
                props.onRestartConsole()
                setMessage(null)
              }}
              data-testid="campaigns-restart-console"
            >
              Restart GM console
            </button>
          )}
        </div>
      )}
      {!view && <div className="muted">Loading…</div>}

      {view && props.tab === 'list' && (
        <div className="campaign-pane">
          {!view.campaigns.length && <p className="muted">No campaigns in {view.campaignsDir} yet.</p>}
          <ul className="campaign-list">
            {view.campaigns.map((c) => {
              const current = c.dir === view.current
              return (
                <li key={c.dir} className={current ? 'current' : ''} data-testid="campaign-row">
                  <div>
                    <b>{c.name}</b>
                    {current && <span className="tag">open now</span>}
                    {c.damaged && <span className="tag">damaged</span>}
                    <div className="muted small">
                      {c.damaged ? 'Open it to bring back its newest good autosave' : (view.systems.find((s) => s.id === c.system)?.name ?? c.system)} · last played{' '}
                      {when(c.lastPlayed)}
                    </div>
                  </div>
                  {!current && (
                    <span className="campaign-row-buttons">
                      <button disabled={busy} onClick={() => void run(() => window.tabletop.campaigns.open(c.dir), { close: true })} data-testid="campaign-open">
                        Open
                      </button>
                      <button
                        className="campaign-delete"
                        disabled={busy}
                        title="Delete this campaign (you'll be asked three times)"
                        onClick={() => setDeleting({ dir: c.dir, name: c.name, lastPlayed: c.lastPlayed })}
                        data-testid="campaign-delete"
                      >
                        Delete…
                      </button>
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
          {view.campaigns.length > 1 && <p className="muted small">To delete the campaign that is open now, open another one first.</p>}
          {deleting && (
            <DeleteCampaignConfirm
              name={deleting.name}
              played={when(deleting.lastPlayed)}
              onCancel={() => setDeleting(null)}
              onConfirm={() => {
                const dir = deleting.dir
                setDeleting(null)
                void run(() => window.tabletop.campaigns.delete(dir))
              }}
            />
          )}
          <div className="dialog-buttons">
            <button disabled={busy} onClick={() => void run(() => window.tabletop.campaigns.openOther(), { close: true })}>
              Open another folder…
            </button>
            <button className="primary" onClick={() => props.onTab('new')}>
              New campaign…
            </button>
          </div>
        </div>
      )}

      {view && props.tab === 'new' && (
        <form
          className="campaign-pane new-campaign"
          onSubmit={(e) => {
            e.preventDefault()
            void run(() => window.tabletop.campaigns.create({ name, systemId, templateId, characterName: hero.trim() || undefined, parent: parent ?? undefined, world: world || null }), { close: true })
          }}
        >
          <label>
            Campaign name
            <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="The Sunken Crown" autoFocus data-testid="new-name" />
          </label>
          <label>
            Game system
            <select value={systemId} onChange={(e) => setSystemId(e.target.value)} data-testid="new-system">
              {view.systems.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <div className="template-cards" role="radiogroup" aria-label="Template">
            {system?.templates.map((t) => (
              <button
                type="button"
                key={t.id}
                role="radio"
                aria-checked={templateId === t.id}
                className={`template-card ${templateId === t.id ? 'chosen' : ''}`}
                onClick={() => setTemplateId(t.id)}
                data-testid={`template-${t.id}`}
              >
                <b>{t.name}</b>
                <span>{t.description}</span>
              </button>
            ))}
          </div>
          <label>
            World <span className="muted small">(one of your own worlds; the GM reads its lore and keeps to it)</span>
            <select value={world} onChange={(e) => setWorld(e.target.value)} data-testid="new-world">
              <option value="">None: the GM makes the world up as you go</option>
              {view.worlds.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
            {!view.worlds.length && (
              <span className="muted small">
                No worlds yet. Make a folder for each world in <code>{view.worldsDir}</code> and put its lore files and maps in it.
              </span>
            )}
          </label>
          <label>
            Your character's name <span className="muted small">(optional; you can change it on the sheet later)</span>
            <input value={hero} maxLength={60} onChange={(e) => setHero(e.target.value)} placeholder={templateId === 'starter' ? 'Hero' : 'Your character'} data-testid="new-hero" />
          </label>
          <div className="campaign-where muted small">
            Goes in <code>{(parent ?? view.campaignsDir) + sep + (folderName || '…')}</code>{' '}
            <button
              type="button"
              onClick={() =>
                void window.tabletop.campaigns.chooseParent().then((p) => {
                  if (p) setParent(p)
                })
              }
            >
              Change…
            </button>
          </div>
          <div className="dialog-buttons">
            <button type="submit" className="primary" disabled={busy || !folderName || !templateId} data-testid="new-create">
              Create and open
            </button>
          </div>
        </form>
      )}

      {view && props.tab === 'import' && (
        <div className="campaign-pane">
          <h3>Import a campaign folder</h3>
          <p>
            A Solo Tabletop campaign is copied into your Campaigns folder (or opened where it is, if you prefer). Any other folder, such as a campaign you
            ran with Claude before this app, becomes a new campaign with the old files kept in <code>imported</code>; the GM reads them and sets up the
            journal, NPC cards, your sheet and the first scene. The original files are never changed.
          </p>
          <button disabled={busy} onClick={() => void run(() => window.tabletop.campaigns.importFolder(), { close: true })} data-testid="import-folder">
            Import a folder…
          </button>
          <h3>Restore a backup</h3>
          <p>Unpacks a backup zip into a new folder in your Campaigns folder and opens it. Nothing is ever restored over a campaign.</p>
          <button disabled={busy} onClick={() => void run(() => window.tabletop.campaigns.restore(), { close: true })} data-testid="restore-zip">
            Restore a backup…
          </button>
        </div>
      )}

      {view?.current && props.tab === 'rules' && (
        <div className="campaign-pane">
          <HouseRulesTab name={view.campaigns.find((c) => c.dir === view.current)?.name ?? 'this campaign'} others={view.campaigns.filter((c) => c.dir !== view.current && !c.damaged)} />
        </div>
      )}
      {view && props.tab === 'this' && (
        <div className="campaign-pane">
          <h3>World</h3>
          <p data-testid="world-status">
            {view.world ? (
              <>
                This campaign is set in <b>{view.world}</b>. The GM reads its lore (including the GM only files) and you can read the rest in the Lore tab.
              </>
            ) : (
              "This campaign isn't set in one of your worlds, so the GM makes the setting up as you go."
            )}
          </p>
          <p>
            <select
              value={view.world ?? ''}
              disabled={busy}
              onChange={(e) => {
                const w = e.target.value || null
                void run(() => window.tabletop.campaigns.linkWorld(w), { restart: true })
              }}
              data-testid="world-link"
            >
              <option value="">No world</option>
              {view.worlds.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
              {view.world && !view.worlds.includes(view.world) && <option value={view.world}>{view.world} (folder missing)</option>}
            </select>{' '}
            <button onClick={() => window.tabletop.campaigns.openWorldsFolder()}>Open Worlds folder</button>
          </p>
          <p className="muted small">
            Worlds live in <code>{view.worldsDir}</code>, one folder each. Put a file or folder whose name starts with "GM only" in a world to keep it secret
            from you: the GM uses it, but never shows it.
          </p>

          <h3>Session zero</h3>
          <p className="muted small">Tone, the mix of play, how dangerous it is, how the GM runs it, and your limits. The GM keeps to them for the whole campaign.</p>
          <button onClick={props.onSessionZero} data-testid="session-zero-answers">
            Session zero answers…
          </button>

          <h3>Backups</h3>
          {view.backupDir ? (
            <p>
              Backups go to <code data-testid="backup-dir">{view.backupDir}</code>{' '}
              <button disabled={busy} onClick={() => void run(() => window.tabletop.backup.chooseFolder())}>
                Change…
              </button>{' '}
              <button onClick={() => window.tabletop.backup.openFolder()}>Open folder</button>
            </p>
          ) : (
            <p>
              Choose a folder for backups first. Your Google Drive folder works well: each backup is one zip file, and the campaign you play from stays on
              this PC.{' '}
              <button disabled={busy} onClick={() => void run(() => window.tabletop.backup.chooseFolder())} data-testid="backup-choose">
                Choose folder…
              </button>
            </p>
          )}
          <button
            className="primary"
            disabled={busy || backupCooling}
            onClick={() =>
              void run(async () => {
                const r = await window.tabletop.backup.now()
                if (!r.ok) return r
                // Greyed out for a few seconds after a backup, so a double click can't make two.
                setBackupCooling(true)
                setTimeout(() => setBackupCooling(false), 3500)
                return { ...r, message: `Backup successful. ${r.message ?? ''}`.trim() }
              })
            }
            data-testid="backup-now-dialog"
          >
            {backupCooling ? 'Backed up ✓' : 'Back up now'}
          </button>
          {view.backups.length > 0 && (
            <ul className="backup-list" data-testid="backup-list">
              {view.backups.map((b) => (
                <li key={b.file}>
                  <span>
                    {when(b.time)} <span className="muted small">· {size(b.size)}{b.daily ? ' · daily copy' : ''}</span>
                  </span>
                  <button disabled={busy} onClick={() => void run(() => window.tabletop.campaigns.restore(b.file), { close: true })} data-testid="backup-restore">
                    Restore as a copy
                  </button>
                </li>
              ))}
            </ul>
          )}
          {view.backupDir && !view.backups.length && <p className="muted small">No backups of this campaign yet.</p>}

          <h3>Autosave</h3>
          <p className="autosave-settings">
            <label className="check">
              <input
                type="checkbox"
                checked={view.autosave.settings.enabled}
                disabled={busy}
                onChange={(e) => void run(() => window.tabletop.autosave.set({ enabled: e.target.checked }))}
                data-testid="autosave-enabled"
              />
              Autosave this campaign every
            </label>{' '}
            <select
              value={view.autosave.settings.minutes}
              disabled={busy || !view.autosave.settings.enabled}
              onChange={(e) => void run(() => window.tabletop.autosave.set({ minutes: Number(e.target.value) }))}
              data-testid="autosave-minutes"
            >
              {[5, 10, 15, 30, 60].map((m) => (
                <option key={m} value={m}>
                  {m} minutes
                </option>
              ))}
            </select>{' '}
            when something changed, and when you close it.
          </p>
          <p className="muted small">
            The newest {view.autosave.settings.keep} autosaves are kept in <code data-testid="autosave-dir">{view.autosave.dir}</code>, plus the last one of
            each day for two weeks and of each week for two months. While autosave is on, the day's last one is also copied to your backup folder. Backups you
            make yourself are never removed.{' '}
            <button onClick={() => window.tabletop.autosave.openFolder()}>Open folder</button>{' '}
            <button disabled={busy} onClick={() => void run(() => window.tabletop.autosave.now())} data-testid="autosave-now">
              Autosave now
            </button>
          </p>
          {view.autosave.lastError && <p className="campaign-message error">The last autosave failed: {view.autosave.lastError}</p>}
          {view.autosave.list.length > 0 ? (
            <ul className="backup-list" data-testid="autosave-list">
              {view.autosave.list.slice(0, allSaves ? undefined : 8).map((b) => (
                <li key={b.file}>
                  <span>
                    {when(b.time)} <span className="muted small">· {size(b.size)}</span>
                  </span>
                  <button disabled={busy} onClick={() => void run(() => window.tabletop.campaigns.restore(b.file), { close: true })} data-testid="autosave-restore">
                    Restore as a copy
                  </button>
                </li>
              ))}
              {view.autosave.list.length > 8 && !allSaves && (
                <li>
                  <button onClick={() => setAllSaves(true)}>Show {view.autosave.list.length - 8} older</button>
                </li>
              )}
            </ul>
          ) : (
            <p className="muted small">No autosaves of this campaign yet.</p>
          )}

          <CampaignOptions
            onChanged={(key) => {
              if (key !== 'downtime') return
              // A module changes the GM's tools and instructions: the app rewrites the instructions by itself, and a
              // running GM is told the changed lines with the player's next message (no console restart).
              void window.tabletop.campaigns.view().then(setView)
              setTimeout(() => void window.tabletop.campaigns.view().then(setView), 800)
              setMessage({ text: 'The GM instructions are updated to match. The GM is told what changed with your next message, so no restart is needed.' })
            }}
          />

          <CampaignAgents />

          <h3>GM instructions</h3>
          <p data-testid="brief-status">
            {brief?.state === 'current' && 'The GM instructions (AGENTS.md) match this version of the app.'}
            {brief?.state === 'outdated' && 'The GM instructions (AGENTS.md) are from an older version of the app, so they miss some tools.'}
            {brief?.state === 'old' && 'This campaign was made before the app could update its GM instructions (AGENTS.md), so they describe older tools.'}
            {brief?.state === 'missing' && 'This campaign has no GM instructions (AGENTS.md).'}
            {brief?.state === 'modules' && "The optional rules switched on don't match the GM instructions (AGENTS.md): update them so the GM knows."}
          </p>
          <p className="muted small">
            Update rewrites the app's part of AGENTS.md from the current template and your rules library notes. Your campaign notes are kept, and the old file
            is saved in the GM's secrets folder first.
          </p>
          <button disabled={busy} onClick={() => void run(() => window.tabletop.campaigns.refreshBrief(), { restart: true })} data-testid="brief-update">
            Update GM instructions
          </button>
        </div>
      )}
    </Dialog>
  )
}
