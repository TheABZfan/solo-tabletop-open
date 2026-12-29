import type { TableState } from '../../shared/ipc'
import type { NotesState } from '../../shared/notes'
import type { SheetsState } from '../../shared/sheet'
import type { DowntimeView } from '../../shared/downtime'
import type { CalendarView } from '../../shared/calendar'
import type { PopoutView } from '../../shared/popouts'
import { peopleHere } from './Handouts'
import { JournalView, LogView, NpcView } from './NotesViews'
import { CalendarTab } from './CalendarViews'
import { RulesView } from './RulesView'
import { LoreView } from './LoreView'
import { MapsView } from './PlacesViews'
import { SheetsView } from './sheets/SheetsView'

/** Everything a tab other than the Table shows, in the main window or in a window of its own. */
export interface TabContentProps {
  view: PopoutView
  state: TableState | null
  notes: NotesState
  sheets: SheetsState
  downtime: DowntimeView | null
  calendar: CalendarView | null
  journalId: string | null
  onJournal(id: string): void
  npcId: string | null
  onNpc(id: string | null): void
  sheetId: string | null
  onSheet(id: string): void
  /** NPC cards and maps the GM just revealed (highlighted for a moment). */
  fresh: Set<string>
  freshMaps: Set<string>
  loreOpen: { ref: string; n: number } | null
  flash: { sheetId: string; keys: Set<string> } | null
  onLink(target: string): void
  onLore(ref: string): void
  onRules(name: string, kind?: string): void
  onToast(text: string): void
}

export function TabContent(p: TabContentProps): JSX.Element | null {
  switch (p.view) {
    case 'journal':
      return <JournalView tabs={p.notes.journal} draftScope={p.state?.campaignDir ?? ''} openId={p.journalId} onOpen={p.onJournal} onLink={p.onLink} onError={p.onToast} people={peopleHere(p.state, p.sheets)} />
    case 'npcs':
      return <NpcView cards={p.notes.npcs} faces={p.notes.faces ?? {}} companions={p.notes.companions ?? []} places={p.state?.places ?? null} openId={p.npcId} fresh={p.fresh} onOpen={p.onNpc} onLink={p.onLink} onError={p.onToast} />
    case 'log':
      return <LogView lines={p.state?.log ?? []} />
    case 'calendar':
      return p.calendar ? <CalendarTab v={p.calendar} downtime={p.downtime} onToast={p.onToast} /> : null
    case 'rules':
      return <RulesView onLink={(n) => p.onRules(n)} />
    case 'lore':
      return <LoreView open={p.loreOpen} onToast={p.onToast} />
    case 'maps':
      return <MapsView maps={p.state?.places?.maps ?? []} fresh={p.freshMaps} onToast={p.onToast} onLore={p.onLore} onOpenNpc={p.onLink} faces={p.notes.faces ?? {}} />
    case 'sheets':
      return (
        <SheetsView state={p.sheets} openId={p.sheetId} onOpen={p.onSheet} flash={p.flash} onError={p.onToast} onRules={p.onRules} loot={p.state?.loot} art={p.state?.art} />
      )
  }
}
