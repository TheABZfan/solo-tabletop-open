export type RollMode = 'normal' | 'advantage' | 'disadvantage'

/**
 * A roll the GM asks the player for, on a card on the table ("Perception, to spot what moved in the reeds").
 * The app works out the bonus from their sheet. The card never says how hard the roll is: no DC reaches the app.
 */

export interface RollChoice {
  /** The name the roll goes by on the sheet ("Perception", "Dexterity save"). */
  name: string
  /** "1d20+5" */
  formula: string
}

/** What was rolled, while the player decides whether to spend a reroll on it. */
export interface RollHeld {
  name: string
  total: number
  breakdown: string
}

export interface RollAskView {
  id: string
  sheet: string
  why: string
  mode: RollMode
  /** Usually one; more when the GM leaves the choice to the player. */
  choices: RollChoice[]
  /** The other checks on the sheet, for "Suggest another skill". */
  others: string[]
  /** What a reroll costs in this game, when they have one left. */
  reroll: 'Heroic Inspiration' | 'Hero Point' | null
  held?: RollHeld
}

export type RollAskAction =
  | { type: 'roll'; name: string; mode?: RollMode }
  /** After the roll: spend the point for another go, or send what they have. */
  | { type: 'reroll' }
  | { type: 'keep' }
  | { type: 'suggest'; name: string }
  | { type: 'later' }
