import type { LayoutItem, SheetAction, SheetView, SystemSheet } from '../../../shared/sheet'

export type Act = (a: SheetAction) => Promise<boolean>

export interface Ctx {
  sheet: SheetView
  sys: SystemSheet
  act: Act
  flash: Set<string>
  onRules: (name: string, kind?: string) => void
  onError: (m: string) => void
  /** Loot: giving items away, asking a companion for one, studying an unidentified one. */
  loot?: LootHooks
}

export interface LootHooks {
  /** The campaign tracks carrying weight (weights and the carrying bar show). */
  encumbrance: boolean
  /** Who the player can give things to. */
  targets: { id: string; name: string }[]
  give(itemId: string, name: string, qty: number, to: string): void
  ask(sheetId: string, itemId: string): void
  study(itemId: string, how: 'rest' | 'identify'): void
}

export const fl = (c: Ctx, key: string): string => (c.flash.has(key) ? ' flash' : '')

export function labelOf(it: LayoutItem, sys: SystemSheet): string {
  return it.label ?? sys.fields[it.key]?.label ?? sys.computed[it.key]?.label ?? it.key
}
