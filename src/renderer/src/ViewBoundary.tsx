import { Component, type ReactNode } from 'react'

/**
 * If a tab (Journal, NPCs, Log) hits an error, show a message with a way back to the map
 * instead of losing the whole window.
 */
export class ViewBoundary extends Component<{ children: ReactNode; onBack: () => void }, { error: string | null }> {
  state = { error: null as string | null }

  static getDerivedStateFromError(err: unknown): { error: string } {
    return { error: err instanceof Error ? err.message : String(err) }
  }

  componentDidCatch(err: unknown): void {
    console.error('[view] a tab failed to show', err)
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="notes-view view-error" role="alert" data-testid="view-error">
          <h1>This tab hit a problem</h1>
          <p className="muted">{this.state.error}</p>
          <button onClick={this.props.onBack}>Back to the map</button>
        </div>
      )
    }
    return this.props.children
  }
}
