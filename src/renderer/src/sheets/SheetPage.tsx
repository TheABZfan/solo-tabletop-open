import { useState } from 'react'
import { useKept } from '../keep'
import type { SheetView, SystemSheet } from '../../../shared/sheet'
import { TextEdit, useSheetAct } from '../SheetParts'
import { ConditionsRow, ConcentrationCheck, StatusSaveCheck } from './Conditions'
import { EidolonSetupDialog } from './Eidolon'
import { HpBlock } from './HpBlock'
import { RestDialog } from './RestDialog'
import { LevelUpDialog } from './LevelUpDialog'
import { Pf2eLevelUpDialog } from './Pf2eLevelUpDialog'
import { SectionBody } from './SectionBody'
import { type Ctx, type LootHooks, fl, labelOf } from './context'
import { CalcValue, FieldEditor } from './editors'
import type { ArtRecipe } from '../../../shared/tokenArt'
import { ArtThumb, LookDialog } from '../TokenLook'
import { PurseBadge } from './PurseBadge'
import { SheetPortrait } from '../Images'

export function SheetPage(props: {
  sheet: SheetView
  sys: SystemSheet
  flash: Set<string>
  onError: (m: string) => void
  onRules: (name: string, kind?: string) => void
  loot?: LootHooks
  /** Pictures on the map now (for the token look picker). */
  art?: Record<string, ArtRecipe>
}): JSX.Element {
  const { sheet, sys } = props
  const act = useSheetAct(sheet, props.onError)
  const c: Ctx = { sheet, sys, act, flash: props.flash, onRules: props.onRules, onError: props.onError, loot: props.loot }
  const layout = sys.layouts[sheet.layoutName]
  const [tab, setTab] = useKept(`sheet:${sheet.id}`, layout?.tabs[0]?.id ?? '')
  const [resting, setResting] = useState<string | null>(null)
  const [levelling, setLevelling] = useState(false)
  const [settingUp, setSettingUp] = useState(false)
  const [looking, setLooking] = useState(false)
  const canLook = sheet.kind === 'pc' || sheet.kind === 'companion'
  if (!layout) return <div className="muted">This sheet's layout "{sheet.layoutName}" is missing.</div>
  const current = layout.tabs.find((t) => t.id === tab) ?? layout.tabs[0]
  // The tab that holds the coin fields (Inventory), for the purse in the header.
  const coinKeys = new Set((sys.currency ?? []).map((x) => x.key))
  const coinTab = layout.tabs.find((t) => t.sections.some((s) => (s.items ?? []).some((it) => coinKeys.has(it.key))))
  return (
    <div className={`sheet-page ${sheet.editable ? 'editable' : 'readonly'}`} data-testid="sheet-page" data-sheet-id={sheet.id}>
      <header className="sheet-head">
        <SheetPortrait key={sheet.id} sheet={sheet} canChange={canLook} onError={props.onError} />
        <div className="sheet-title">
          <h1>{sheet.editable ? <TextEdit value={sheet.name} onCommit={(v) => v.trim() && void act({ type: 'set', key: 'name', value: v.trim() })} className="name-input" /> : sheet.name}</h1>
          <div className="muted">
            {sheet.editable ? <TextEdit value={sheet.subtitle ?? ''} placeholder="Level, species, class…" onCommit={(v) => void act({ type: 'set', key: 'subtitle', value: v })} /> : sheet.subtitle}
          </div>
          <div className="sheet-title-row">
            {canLook && (
              <button className="sheet-look-btn" onClick={() => setLooking(true)} data-testid="sheet-token-look" title={`Choose how ${sheet.name}'s token looks on every map`}>
                {sheet.tokenArt ? <ArtThumb art={sheet.tokenArt} /> : <span className="sheet-look-disc">{sheet.name.slice(0, 1).toUpperCase()}</span>}
                <span>Token look</span>
              </button>
            )}
            <PurseBadge c={c} onOpen={coinTab && coinTab.id !== current.id ? () => setTab(coinTab.id) : undefined} />
          </div>
          {!sheet.editable && <div className="readonly-note">{sheet.kind === 'companion' ? 'Your companion. The GM runs this sheet; you can read it.' : 'Shown by the GM. Read only.'}</div>}
        </div>
        <HpBlock c={c} />
        <div className="head-boxes">
          {layout.header.map((it) => (
            <div key={it.key} className={`head-box${fl(c, `value:${it.key}`)}`}>
              <div className="muted small">{it.label ?? labelOf(it, sys)}</div>
              {sys.computed[it.key] ? <CalcValue c={c} k={it.key} roll={it.roll} testId={`head-${it.key}`} /> : <FieldEditor c={c} it={it} />}
            </div>
          ))}
        </div>
        {sheet.editable && sheet.eidolon && layout.tabs.some((t) => t.id === 'aspects') && (
          <div className="rest-buttons">
            <button className="levelup-btn" onClick={() => setTab('aspects')} data-testid="eidolon-aspects" title="Its aspects can be changed after a Long Rest">
              {sheet.eidolon.unlocked ? 'Change aspects' : 'Aspects'}
            </button>
          </div>
        )}
        {sheet.editable && !sheet.eidolon && (
          <div className="rest-buttons">
            {Object.entries(sys.rests)
              .filter(([k]) => k !== 'dawn')
              .map(([k, r]) => (
                <button key={k} onClick={() => setResting(k)} data-testid={`rest-${k}`}>
                  {r.label}
                </button>
              ))}
            {/* 5e and 2e each have their own wizard; on a 2e sheet with no class yet it builds a level 1 character. */}
            {sheet.kind === 'pc' && (
              <button className="levelup-btn" onClick={() => setLevelling(true)} data-testid="levelup-open" title="Gain a level: hit points, features and choices, checked against the class files">
                {sys.family === 'pf2e' && !String(sheet.values.class_name ?? '').trim() ? 'Build character' : 'Level up'}
              </button>
            )}
            {sheet.wantsEidolon && (
              <button className="levelup-btn" onClick={() => setSettingUp(true)} data-testid="eidolon-setup-open" title="A sheet for your Eidolon that follows your level, with aspects you can change after a Long Rest">
                Set up Eidolon
              </button>
            )}
          </div>
        )}
      </header>
      <ConditionsRow c={c} />
      <ConcentrationCheck c={c} />
      <StatusSaveCheck c={c} />
      <nav className="sheet-tabs" role="tablist">
        {layout.tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={t.id === current.id} className={t.id === current.id ? 'active' : ''} onClick={() => setTab(t.id)} data-testid={`sheet-tab-${t.id}`}>
            {t.label}
          </button>
        ))}
      </nav>
      <div className="sheet-sections">
        {current.sections.map((s) => (
          <section key={s.id} className={`sheet-section kind-${s.kind}`} data-testid={`section-${s.id}`}>
            <h2>{s.label}</h2>
            <SectionBody c={c} s={s} />
          </section>
        ))}
      </div>
      {resting && <RestDialog c={c} rest={resting} onClose={() => setResting(null)} />}
      {levelling && (sys.family === 'pf2e' ? <Pf2eLevelUpDialog c={c} onClose={() => setLevelling(false)} /> : <LevelUpDialog c={c} onClose={() => setLevelling(false)} />)}
      {settingUp && <EidolonSetupDialog c={c} onClose={() => setSettingUp(false)} />}
      {looking && (
        <LookDialog
          name={sheet.name}
          currentId={sheet.tokenLook}
          current={sheet.tokenArt}
          disc={sheet.discLook}
          art={props.art ?? {}}
          onSave={(choice) => window.tabletop.table.sheetLook(sheet.id, choice)}
          onClose={() => setLooking(false)}
          onError={props.onError}
        />
      )}
    </div>
  )
}
