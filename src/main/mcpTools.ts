import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Table } from './table'
import { guard, type ToolDeps, type ToolResult } from './mcpToolKit'
import { registerSceneTools } from './mcpSceneTools'
import { registerLookTools } from './mcpLookTools'
import { registerMapGenTools } from './mcpMapGenTools'
import { registerTokenTools } from './mcpTokenTools'
import { registerVehicleTools } from './mcpVehicleTools'
import { registerCombatTools } from './mcpCombatTools'
import { registerTurnTools } from './mcpTurnTools'
import { registerJournalTools } from './mcpJournalTools'
import { registerSheetTools } from './mcpSheetTools'
import { registerClassTools } from './mcpClassTools'
import { registerRulesTool, registerNpcNotesTool, registerRulesBrowseTools, registerBackupTool, registerHandoverTool } from './mcpExtraTools'
import { registerArtAndFogTools } from './mcpArtFogTools'
import { registerAuraTools } from './mcpAuraTools'
import { registerMarkTools } from './mcpMarkTools'
import { registerStatusTools } from './mcpStatusTools'
import { registerSpellTools } from './mcpSpellTools'
import { registerAudioTools } from './mcpAudioTools'
import { registerPlaceTools } from './mcpPlaceTools'
import { registerWorldTools } from './mcpWorldTools'
import { registerLootTools } from './mcpLootTools'
import { registerRandomTableTools } from './mcpRandomTableTools'
import { registerModuleTools } from './mcpDowntimeTools'
import { registerCalendarTools } from './mcpCalendarTools'
import { registerAskTools } from './mcpAskTools'
import { registerHeroTools } from './mcpHeroTools'
import { registerAiPlayerGmTools } from './mcpAiPlayerTools'
import { registerRelationTools } from './mcpRelationTools'
import { registerNarratorTools } from './mcpNarratorTools'
import { registerRecallTools } from './mcpRecallTools'
import { registerGuideTool } from './mcpGuideTool'
import { registerCompanyTools } from './mcpCompanyTools'
import { registerCreatureTools } from './mcpCreatureTools'
import { registerEncounterTools } from './mcpEncounterTools'
import { registerPowerTools } from './mcpPowerTools'
import { registerDiceTools } from './mcpDiceTools'
import { registerSecretTools } from './mcpSecretTools'
import { registerMoveTools } from './mcpMoveTools'
import { registerPf2eTools } from './mcpPf2eTools'
import { toolAllowed, type Family } from '../shared/gameSystems'

export type { Content, ToolDeps, ToolResult } from './mcpToolKit'

/** Every tool the GM has, registered in a fixed order (the order the GM sees them in). */
export function registerTableTools(mcp: McpServer, deps: ToolDeps): void {
  const server = gateByFamily(mcp, deps.table()?.family() ?? 'dnd5e')
  const g = <A,>(fn: (t: Table, a: A) => Promise<ToolResult>) => guard<A>(deps, fn)
  registerSceneTools(server, g, deps)
  registerLookTools(server, g, deps)
  registerMapGenTools(server, g, deps)
  registerTokenTools(server, g, deps)
  registerVehicleTools(server, g)
  registerCombatTools(server, g, deps.rules ?? (() => null))
  registerTurnTools(server, g, deps.speechCheck, deps.proseNudge)
  registerJournalTools(server, g, deps.campaignsDir)
  registerRecallTools(server, g, deps.world ?? (() => null))
  registerGuideTool(server, g)
  // ------------------------------------------------------------ sheets, NPC notes, rules
  registerSheetTools(server, g)
  registerClassTools(server, g, deps.rules ?? (() => null))
  registerNpcNotesTool(server, g)
  registerRulesTool(server, deps.rules ?? (() => null))
  registerRulesBrowseTools(server, deps.rules ?? (() => null))
  registerBackupTool(server, deps.backup)
  registerHandoverTool(server, deps.finishHandover)
  registerArtAndFogTools(server, g, { rules: deps.rules, renderArt: deps.renderArt })
  registerCompanyTools(server, g, deps.renderArt)
  registerCreatureTools(server, g, { rules: deps.rules, renderArt: deps.renderArt })
  registerMoveTools(server, g, { filmMove: deps.filmMove })
  // 2e campaigns only (nothing is registered in a 5e campaign).
  registerPf2eTools(server, g, deps.rules ?? (() => null))
  registerAuraTools(server, g)
  registerMarkTools(server, g)
  registerStatusTools(server, g)
  registerSpellTools(server, g)
  registerAudioTools(server, g, { probeDurations: deps.probeDurations })
  registerPlaceTools(server, g, { renderSvg: deps.renderSvg, mapPicture: deps.mapPicture })
  registerWorldTools(server, deps.world ?? (() => null))
  registerLootTools(server, g)
  registerRandomTableTools(server, g)
  registerEncounterTools(server, g, deps.rules ?? (() => null))
  registerPowerTools(server, g)
  // gm-secrets/ notes, written out of the player's sight (the console's file tools are denied there).
  registerDiceTools(server, g)
  registerSecretTools(server, g)
  registerNarratorTools(server, g)
  // The calendar (date, what is due, pass_time): every campaign, every system.
  registerCalendarTools(server, g)
  registerHeroTools(server, g)
  registerAskTools(server, g, deps)
  // The AI player: who plays whom, and the notes that keep its characters distinct.
  registerAiPlayerGmTools(server, g, deps.aiPlayerChanged)
  // Where the party stands with people: the record of what happened between them, and the party's bonds.
  registerRelationTools(server, g)
  // Optional rules modules (Downtime): only when the open campaign switched them on.
  registerModuleTools(server, g, deps)
}

/**
 * The server as the register functions see it: tools that only fit another game system (5e's encounter and magic
 * item draws, class files, calendar...) are left out, so a 2e GM never sees them. The server is built
 * fresh for every request, so this always follows the open campaign.
 */
export function gateByFamily(server: McpServer, family: Family): McpServer {
  if (family === 'dnd5e') return server
  return new Proxy(server, {
    get(target, prop, receiver) {
      if (prop === 'registerTool') {
        return (name: string, ...rest: unknown[]) => {
          if (!toolAllowed(family, name)) return undefined
          return (target.registerTool as (...a: unknown[]) => unknown).call(target, name, ...rest)
        }
      }
      const v = Reflect.get(target, prop, receiver)
      return typeof v === 'function' ? v.bind(target) : v
    }
  })
}
