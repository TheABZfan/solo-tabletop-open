import { BROKEN_BUILDS } from './cardBroken'
import { COUNTRY_BUILDS } from './cardCountry'
import { bridge, bridgeSide } from './cardBridge'
import { EAST_BUILDS } from './cardEastYard'
import { FIGURE_BUILDS } from './cardFigures'
import { FURNITURE_BUILDS, type Build } from './cardFurniture'
import { GREAT_BUILDS, NEAR_BUILDS } from './cardGreat'
import type { Item } from './cardTypes'
import { WATCH_BUILDS } from './cardWatch'
import { YARD_BUILDS } from './cardYard'
import { WORK_BUILDS } from './cardWorks'

/** Every thing that has a real shape, and how it is built. */
export const BUILDS: Partial<Record<Item['p']['part'], Build>> = { ...FURNITURE_BUILDS, ...YARD_BUILDS, ...GREAT_BUILDS, ...FIGURE_BUILDS, ...WATCH_BUILDS, ...COUNTRY_BUILDS, ...BROKEN_BUILDS, ...EAST_BUILDS, ...WORK_BUILDS, bridge }
/** What is drawn after the things that lie in it. */
export const NEARS: typeof BUILDS = { ...NEAR_BUILDS, bridge: bridgeSide }
