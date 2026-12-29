import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { fail, text, type Guard } from "./mcpToolKit";
import {
  addRecord,
  bondsText,
  partyNames,
  readRelations,
  setBond,
  strikeRecord,
} from "./relations";
import { partyFor, readSetup } from "./aiPlayer";
import {
  BOND_MAX,
  RECORD_KINDS,
  RECORD_TEXT_MAX,
  recordAbout,
  recordLine,
  sameName,
  type RecordKind,
} from "../shared/bonds";

/** Up to `n` record lines with their ids, newest last. */
export function listRecord(
  entries: {
    id: string;
    text: string;
    day: number | null;
    struck?: boolean;
    kind: string;
  }[],
  n = 40,
): string {
  const shown = entries.slice(-n);
  return shown.length
    ? shown
        .map(
          (e) =>
            `- [${e.id}] ${e.struck ? "(struck) " : ""}${recordLine(e as Parameters<typeof recordLine>[0])}`,
        )
        .join("\n")
    : "Nothing on the record yet.";
}

/**
 * The GM's side of where the party stands: the record of what happened between the party and others (which the app
 * also reads from the table log by itself), and the party's bonds (the AI player keeps its characters' own).
 */
export function registerRelationTools(server: McpServer, guard: Guard): void {
  server.registerTool(
    "relations",
    {
      title: "Where the party stands",
      description:
        "The record of what happened between the party and other people (who they killed, downed, captured, robbed, betrayed, insulted or fought, and " +
        "whom they spared, freed, helped, promised or owe), and how each party member feels about people (bonds). The app adds a line by itself when a " +
        "named person is marked Dead or Unconscious on the table; you add what the table log cannot show. Everything here is player-safe: the AI player " +
        "and the player read it, so no secrets. Both halves are handed to you with your prompts whenever those people are in play.\n" +
        "action:\n" +
        '- "list": the record (with ids) and every bond; about: only what touches one person or faction\n' +
        `- "add": a record line: kind (${RECORD_KINDS.join(", ")}), text (one line, under ${RECORD_TEXT_MAX} characters, as the party would tell it), whom ` +
        "(people) and/or factions, by (party members who did it), day (default today)\n" +
        '- "strike": take a wrong line off the record (id), e.g. after a correction; "restore" puts it back\n' +
        `- "bond": set the bond of a companion YOU run toward someone (character, about, text under ${BOND_MAX} characters, in their own voice: what they ` +
        "feel and why; empty text clears it). The AI player keeps its own characters' bonds and the player their own; you cannot change those.",
      inputSchema: {
        action: z.enum(["list", "add", "strike", "restore", "bond"]),
        about: z
          .string()
          .max(80)
          .optional()
          .describe("list: a person or faction"),
        kind: z.enum(RECORD_KINDS).optional(),
        text: z
          .string()
          .max(BOND_MAX + 100)
          .optional(),
        whom: z.array(z.string().max(80)).max(12).optional(),
        factions: z.array(z.string().max(80)).max(6).optional(),
        by: z.array(z.string().max(80)).max(8).optional(),
        day: z.number().int().min(-100000).max(1000000).optional(),
        id: z.string().max(40).optional(),
        character: z
          .string()
          .max(80)
          .optional()
          .describe("bond: a companion you run"),
      },
    },
    guard(
      async (
        t,
        a: {
          action: "list" | "add" | "strike" | "restore" | "bond";
          about?: string;
          kind?: RecordKind;
          text?: string;
          whom?: string[];
          factions?: string[];
          by?: string[];
          day?: number;
          id?: string;
          character?: string;
        },
      ) => {
        if (a.action === "list") {
          const rel = await readRelations(t);
          const party = partyNames(t);
          const entries = a.about
            ? recordAbout(rel.record, { name: a.about, faction: a.about })
            : rel.record;
          const bonds = party
            .map((p) => {
              const own = bondsText(
                a.about
                  ? rel.bonds.filter((b) => sameName(b.about, a.about!))
                  : rel.bonds,
                p.sheet,
              );
              return own ? `${p.name}:\n${own}` : "";
            })
            .filter(Boolean);
          return text(
            `The record${a.about ? ` touching ${a.about}` : ""}:\n${listRecord(entries)}\n\nBonds:\n${bonds.join("\n") || "None written yet."}`,
          );
        }
        if (a.action === "add") {
          if (!a.kind || !a.text)
            return fail("Give kind and text (and whom and/or factions).");
          const e = await addRecord(
            t,
            {
              kind: a.kind,
              text: a.text,
              whom: a.whom,
              factions: a.factions,
              by: a.by,
              ...(a.day !== undefined ? { day: a.day } : {}),
            },
            "gm",
          );
          return text(`On the record [${e.id}]: ${recordLine(e)}`);
        }
        if (a.action === "strike" || a.action === "restore") {
          if (!a.id)
            return fail("Give the id of the record line (list shows them).");
          const e = await strikeRecord(t, a.id, a.action === "strike");
          return text(
            `${a.action === "strike" ? "Struck" : "Restored"}: ${recordLine(e)}`,
          );
        }
        if (!a.character || !a.about)
          return fail("Give character (a companion you run), about, and text.");
        const m = partyFor(t, await readSetup(t.dir)).find(
          (x) =>
            sameName(x.sheet, a.character!) || sameName(x.name, a.character!),
        );
        if (!m) return fail(`No party member "${a.character}".`);
        if (m.who !== "gm")
          return fail(
            `${m.name} is played by ${m.who === "ai" ? "the AI player, which keeps their bonds" : "The player, who keeps their own bonds"}.`,
          );
        const b = await setBond(t, m.sheet, a.about, a.text ?? "");
        return text(
          b
            ? `${m.name}'s bond toward ${b.about}: ${b.text}`
            : `Cleared ${m.name}'s bond toward ${a.about}.`,
        );
      },
    ),
  );
}
