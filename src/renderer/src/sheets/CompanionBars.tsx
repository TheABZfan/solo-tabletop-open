import { injuryStage, INJURY_LABELS } from "../../../shared/scene";
import type { SheetView, SheetsState } from "../../../shared/sheet";
import { useLootDrop } from "../LootPanel";
import { FoldTitle, MovablePanel, useFold } from "../TablePanels";

/** The companions' health at a glance, under the player's own sheet: a bar each, click for the sheet. A long list scrolls. */
export function CompanionBars(props: {
  state: SheetsState;
  onOpen: (id: string) => void;
  onToast?: (m: string) => void;
}): JSX.Element | null {
  const companions = props.state.sheets.filter((s) => s.kind === "companion");
  const [folded, toggle] = useFold("companions");
  if (!companions.length) return null;
  return (
    <MovablePanel
      id="companions"
      name="Companions"
      className="companion-bars"
      folded={folded}
      testId="companion-bars"
      title={
        <FoldTitle folded={folded} onToggle={toggle} testId="fold-companions">
          Companions
        </FoldTitle>
      }
    >
      <div className="companion-list" data-testid="companion-list">
        {companions.map((s) => (
          <CompanionRow key={s.id} s={s} onOpen={props.onOpen} onToast={props.onToast} />
        ))}
      </div>
    </MovablePanel>
  );
}

/** One companion's bar. Loot dropped on it goes to them. */
function CompanionRow(props: { s: SheetView; onOpen: (id: string) => void; onToast?: (m: string) => void }): JSX.Element {
  const s = props.s;
  const drop = useLootDrop(props.onToast ? { sheet: s.id } : null, props.onToast ?? (() => undefined));
          const frac =
            s.hp.max > 0
              ? Math.max(0, Math.min(1, s.hp.current / s.hp.max))
              : 0;
          const injury = injuryStage(s.hp);
          return (
            <button
              className={`companion-row${drop.over ? " drop-over" : ""}`}
              {...drop.props}
              onClick={() => props.onOpen(s.id)}
              title={`Open ${s.name}'s sheet`}
              data-testid="companion-bar"
              data-sheet-id={s.id}
              data-hp={`${s.hp.current}/${s.hp.max}`}
            >
              <span className="companion-name">{s.name}</span>
              <span className="companion-hp-bar">
                <span
                  className={`companion-hp-fill ${frac > 0.5 ? "ok" : frac > 0.25 ? "low" : "crit"}`}
                  style={{ width: `${frac * 100}%` }}
                />
                {s.hp.temp ? (
                  <span
                    className="companion-hp-temp"
                    style={{
                      width: `${Math.min(1, s.hp.temp / s.hp.max) * 100}%`,
                    }}
                  />
                ) : null}
              </span>
              <span className="companion-hp-num">
                {s.hp.current}/{s.hp.max}
                {s.hp.temp ? ` +${s.hp.temp}` : ""}
              </span>
              {(injury === "down" || s.conditions.length > 0) && (
                <span className="companion-extra muted">
                  {[
                    ...(injury === "down" ? [INJURY_LABELS.down] : []),
                    ...s.conditions,
                  ].join(", ")}
                </span>
              )}
            </button>
          );
}
