import type { Table } from './table'
import { TableError } from './jsonStore'
import { CAMPAIGN_OPTIONS } from '../shared/campaigns'
import { FAMILY_RULES } from '../shared/gameSystems'

/** Optional rules a campaign switches on (campaign.json "options"; a missing key means off). */

/** The options this campaign's game system offers (Downtime is 5e only). */
export function offeredOptions(t: Table): string[] {
  const allowed: readonly string[] = FAMILY_RULES[t.family()].options
  return CAMPAIGN_OPTIONS.map((o) => o.key).filter((k) => allowed.includes(k))
}

export function campaignOption(t: Table, key: string): boolean {
  return offeredOptions(t).includes(key) && t.campaign.current?.options?.[key] === true
}

/** The offered options and whether each is on (an option the system doesn't offer is left out). */
export function campaignOptions(t: Table): Record<string, boolean> {
  return Object.fromEntries(offeredOptions(t).map((k) => [k, campaignOption(t, k)]))
}

export async function setCampaignOption(t: Table, key: string, on: boolean): Promise<void> {
  if (!CAMPAIGN_OPTIONS.some((o) => o.key === key)) throw new TableError(`There is no campaign option "${key}".`)
  if (!offeredOptions(t).includes(key)) throw new TableError(`This campaign's game system has no "${key}" option.`)
  await t.campaign.update((c) => ({ next: { ...c, options: { ...(c.options ?? {}), [key]: on } }, result: null }))
  t.emit('change')
  t.emit('sheets')
}
