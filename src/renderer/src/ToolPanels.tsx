import { useRef, useState, type ReactNode } from 'react'
import type { RollRecord } from '../../shared/ipc'
import { beginDrag, isFloating, justDragged, usePanelPlace } from './panelLayout'
import { FoldTitle, MovablePanel, PanelTools, ResizeGrips, useFold } from './TablePanels'

type ToolId = 'dice' | 'oracle' | 'rolls'
const TOOLS: { id: ToolId; name: string; className: string; testId: string }[] = [
  { id: 'dice', name: 'Dice', className: 'dice-tray', testId: 'dice-tray' },
  { id: 'oracle', name: 'Oracle', className: 'oracle-panel', testId: 'oracle-panel' },
  { id: 'rolls', name: 'Rolls', className: 'roll-log', testId: 'roll-log' }
]
const TAB_KEY = 'tool-tab'

/** One of the three in a window of its own, where the player dragged it. */
function OwnPanel({ tool, children }: { tool: (typeof TOOLS)[number]; children: ReactNode }): JSX.Element {
  const [folded, toggle] = useFold(tool.id)
  return (
    <MovablePanel
      id={tool.id}
      name={tool.name}
      className={tool.className}
      folded={folded}
      testId={tool.testId}
      title={
        <FoldTitle folded={folded} onToggle={toggle} testId={`fold-${tool.id}`}>
          {tool.name}
        </FoldTitle>
      }
    >
      {children}
    </MovablePanel>
  )
}

/**
 * Dice, the oracle and the roll list share one panel with three tabs, so the side column fits. Dragging a tab pulls that
 * one out into a panel of its own; put back, it is a tab again. The last three rolls stay in sight under the first two.
 */
export function ToolPanels(props: { rolls: RollRecord[]; pending: Set<string>; bodies: Record<ToolId, ReactNode> }): JSX.Element {
  const places = { dice: usePanelPlace('dice'), oracle: usePanelPlace('oracle'), rolls: usePanelPlace('rolls') }
  const [picked, setPicked] = useState<ToolId>(() => (localStorage.getItem(TAB_KEY) as ToolId | null) ?? 'dice')
  const [folded, toggle] = useFold('tools')
  const box = useRef<HTMLDivElement>(null)
  const docked = TOOLS.filter((t) => !isFloating(places[t.id]))
  const now = docked.find((t) => t.id === picked) ?? docked[0]
  const pick = (id: ToolId): void => {
    if (justDragged()) return
    setPicked(id)
    localStorage.setItem(TAB_KEY, id)
    if (folded) toggle()
  }
  const last = props.rolls.filter((r) => !props.pending.has(r.id)).slice(-3).reverse()
  return (
    <>
      {now && (
        <div ref={box} className={`panel movable tool-panel ${folded ? 'folded' : ''} ${places[now.id].locked ? 'locked' : ''}`} data-panel-id={now.id} data-floating="false" data-testid="tool-panel">
          <div className="panel-title panel-head tool-head">
            <span className="tool-tabs" role="tablist">
              {docked.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={t.id === now.id}
                  className={t.id === now.id ? 'active' : ''}
                  title={places[t.id].locked ? undefined : `Drag to give ${t.name} a panel of its own`}
                  onMouseDown={(e) => beginDrag(e, t.id, box.current, 'move')}
                  onClick={() => pick(t.id)}
                  data-testid={`panel-head-${t.id}`}
                >
                  {t.name}
                </button>
              ))}
            </span>
            <button className="fold-title tool-fold" onClick={toggle} aria-expanded={!folded} title={folded ? 'Show' : 'Fold away'} data-testid="fold-tools">
              <span className="fold-mark">{folded ? '+' : '−'}</span>
            </button>
            <PanelTools id={now.id} name={now.name} floating={false} locked={!!places[now.id].locked} />
          </div>
          {docked.map((t) => (
            <div key={t.id} className={`tool-body ${t.className}`} hidden={t.id !== now.id} data-testid={t.testId} data-floating="false" data-locked={places[t.id].locked ? 'true' : 'false'}>
              {props.bodies[t.id]}
            </div>
          ))}
          {docked.some((t) => t.id === 'rolls') && now.id !== 'rolls' && last.length > 0 && (
            <button className="last-rolls" onClick={() => pick('rolls')} title="Show the whole list" data-testid="last-rolls">
              {last.map((r) => (
                <span key={r.id} className={r.who}>
                  <span>{r.reason ?? r.formula}</span>
                  <b>{r.tag && r.result ? r.result : r.total}</b>
                </span>
              ))}
            </button>
          )}
          {!folded && !places[now.id].locked && <ResizeGrips id={now.id} box={box} />}
        </div>
      )}
      {TOOLS.filter((t) => isFloating(places[t.id])).map((t) => (
        <OwnPanel key={t.id} tool={t}>
          {props.bodies[t.id]}
        </OwnPanel>
      ))}
    </>
  )
}
