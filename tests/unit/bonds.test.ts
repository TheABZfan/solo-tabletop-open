import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Table } from "../../src/main/table";
import { seededRng } from "../../src/main/dicePhysics";
import { SYSTEMS, tempCampaign, waitFor } from "./helpers";
import { PlayerRelay, changeSetup } from "../../src/main/aiPlayer";
import {
  readRelations,
  replaceBonds,
  setBond,
  strikeRecord,
  addRecord,
} from "../../src/main/relations";
import { GmRelationHints, PlayerBriefing } from "../../src/main/relationsBrief";
import { scanForRecord, warmCue } from "../../src/shared/bonds";
import { FROM_PLAYER_MARK, type PartyMember } from "../../src/shared/aiPlayer";

describe("the record read from the table log", () => {
  const people = [
    { name: "Sister Honora", aliases: ["Honora"], faction: "The Boars" },
    { name: "Yev Kolt", faction: "The Boars" },
  ];
  const line = (seq: number, kind: string, text: string, who = "gm") => ({
    seq,
    who,
    kind,
    text,
  });

  it('names the party member whose attack came last, and skips the party, strangers and repeated deaths; spots warm words, not plain ones', () => {
    // names the party member whose attack came last, and skips the party, strangers and repeated deaths
    {
      const lines = [
        line(1, "roll", "Bodrick: Strength check: 1d20+4 = 15"),
        line(2, "roll", "Selka: Lightning Bolt damage: 8d6 = 31"),
        line(3, "hp", "Sister Honora takes 31 lightning damage."),
        line(4, "condition", "Sister Honora is now Dead."),
        line(5, "condition", "Bodrick is now Unconscious."),
        line(6, "condition", "Boar thug is now Dead."),
        line(7, "say", "Nessa slams the pommel into her temple."),
        line(8, "condition", "Yev Kolt is now Unconscious."),
      ];
      const found = scanForRecord(lines, {
        party: ["Nessa Aldren", "Bodrick", "Selka"],
        people,
        day: 23,
      });
      expect(found.map((e) => [e.kind, e.text, e.by])).toEqual([
        ["killed", "Selka killed Sister Honora (The Boars).", ["Selka"]],
        [
          "downed",
          "Nessa Aldren knocked Yev Kolt (The Boars) senseless.",
          ["Nessa Aldren"],
        ],
      ]);
      expect(found[0]).toMatchObject({
        day: 23,
        factions: ["The Boars"],
        seq: 4,
        source: "app",
      });
    }

    // spots warm words, not plain ones
    expect(warmCue('"I like you already."')).toMatch(/like you already/i);
    expect(warmCue("I'm buying you a pie either way.")).toBeTruthy();
    expect(warmCue("Bodrick slaps her on the shoulder.")).toBeTruthy();
    expect(warmCue("Yev spits in the sand and raises the axe.")).toBeNull();
  })
});

describe("where the party stands, at the table", () => {
  let dir: string;
  let cleanup: () => Promise<void>;
  let t: Table;
  const mira = { sheet: "mira", name: "Mira" };

  beforeEach(async () => {
    ({ dir, cleanup } = await tempCampaign());
    t = await Table.open(dir, { rng: seededRng(3), systemsDir: SYSTEMS });
    await t.notes.writeCard({
      id: "honora",
      name: "Sister Honora",
      faction: "The Boars",
      revealed: true,
      body: "## Fixed facts\n- A Boar healer.",
    });
    await t.notes.writeCard({
      id: "yev",
      name: "Yev Kolt",
      faction: "The Boars",
      attitude: "hostile",
      revealed: true,
      body: '## Fixed facts\n- Orc, greataxe "the Bishop".',
    });
    await changeSetup(t, { sheet: "mira", who: "ai" });
    await t.logLine("gm", "roll", "Mira: Longbow attack: 1d20+6 = 21");
    await t.logLine("gm", "condition", "Sister Honora is now Dead.");
  });

  afterEach(async () => {
    await t.close();
    await cleanup();
  });

  it("the AI player is told what is on the record, who is here, and which bonds are missing, then not again within the scene", async () => {
    const rel = await readRelations(t);
    expect(rel.record.map((e) => e.text)).toEqual([
      "Mira killed Sister Honora (The Boars).",
    ]);
    const b = new PlayerBriefing();
    const first = (await b.forStep(t, {
      mine: [mira],
      text: "Yev Kolt steps into the ring.",
      hidden: null,
    }))!;
    expect(first).toContain("Mira killed Sister Honora (The Boars).");
    expect(first).toMatch(
      /Who is here[\s\S]*Yev Kolt \(The Boars; hostile\)[\s\S]*Known: - Orc, greataxe/,
    );
    expect(first).toContain("Mira has none for The Boars");

    await setBond(
      t,
      "mira",
      "The Boars",
      "We killed their healer. They will want blood, and they are owed it.",
    );
    const second = await b.forStep(t, {
      mine: [mira],
      text: "Yev Kolt circles.",
      hidden: null,
    });
    expect(second).toBeNull();

    // Something new on the record reaches the next hand-over.
    await addRecord(
      t,
      {
        kind: "robbed",
        text: "Mira took Yev Kolt's axe.",
        whom: ["Yev Kolt"],
        factions: ["The Boars"],
        by: ["Mira"],
      },
      "gm",
    );
    expect(
      await b.forStep(t, { mine: [mira], text: "Quiet.", hidden: null }),
    ).toMatch(
      /New on the record since your last turn:\n- (Day \d+: )?Mira took Yev Kolt's axe\./,
    );
  });

  it("keeps lines that answered a whisper out of what the AI player is told", async () => {
    const rel = await readRelations(t);
    const seq = rel.record[0].seq!;
    const b = new PlayerBriefing();
    const text = await b.forStep(t, {
      mine: [mira],
      text: "",
      hidden: { seq: (n) => n === seq, text: () => false },
    });
    expect(text).not.toContain("Honora");
  });

  it("a warm answer toward someone with bad blood is handed back once per scene", async () => {
    const b = new PlayerBriefing();
    const note = (await b.checkAnswer(t, {
      mine: [mira],
      answer: 'Mira grins back at Yev Kolt. "I like you already."',
      hidden: null,
    }))!;
    expect(note).toContain("Yev Kolt (The Boars) has bad blood with the party");
    expect(note).toContain("Mira killed Sister Honora");
    expect(
      await b.checkAnswer(t, {
        mine: [mira],
        answer: 'Mira grins back at Yev Kolt. "I like you already."',
        hidden: null,
      }),
    ).toBeNull();
    expect(
      await new PlayerBriefing().checkAnswer(t, {
        mine: [mira],
        answer: "Mira watches Yev Kolt and says nothing.",
        hidden: null,
      }),
    ).toBeNull();
  });

  it("the GM is shown the record and the bonds with its prompts, and its warm lines are checked once", async () => {
    await setBond(t, "mira", "The Boars", "They owe us nothing but a knife.");
    const g = new GmRelationHints();
    const hint = (await g.forPrompt(t, "Yev Kolt walks in.", "s1"))!;
    expect(hint).toContain("Mira killed Sister Honora");
    expect(hint).toContain(
      "Mira's bond (The Boars): They owe us nothing but a knife.",
    );
    expect(await g.forPrompt(t, "Yev Kolt walks in.", "s1")).toBeNull();
    expect(
      await g.toneForLine(t, "Yev Kolt claps Mira on the shoulder."),
    ).toContain("bad blood");
    expect(
      await g.toneForLine(t, "Yev Kolt claps Mira on the shoulder."),
    ).toBeNull();
    // Struck from the record, it stops counting.
    const rel = await readRelations(t);
    await strikeRecord(t, rel.record[0].id, true);
    expect(
      await new GmRelationHints().toneForLine(t, "Yev Kolt laughs with Mira."),
    ).toBeNull();
  });

  it('The player edits a character\'s bonds as text, one "Who: feeling" per line', async () => {
    await replaceBonds(
      t,
      "mira",
      "- Yev Kolt: Wants her axe back; I would too.\nTobin: Waters the ale.",
    );
    expect((await readRelations(t)).bonds.map((x) => x.about)).toEqual([
      "Yev Kolt",
      "Tobin",
    ]);
    await expect(replaceBonds(t, "mira", "no colon here")).rejects.toThrow(
      /no colon/,
    );
  });
});

describe("the tone check in the Step relay", () => {
  it("hands a flagged answer back to the Player once, then passes the next one on", async () => {
    const gm: string[] = [];
    const player: string[] = [];
    const party: PartyMember[] = [
      { sheet: "mira", name: "Mira", kind: "companion", who: "ai", note: "" },
    ];
    const checks: string[] = [];
    const relay = new PlayerRelay({
      gmRunning: () => true,
      playerRunning: () => true,
      gmWrite: (d) => gm.push(d),
      playerWrite: (d) => player.push(d),
      party: async () => party,
      logSince: () => [],
      logSeq: () => 0,
      typeDelayMs: 5,
      standing: async () => "Who is here: Yev Kolt.",
      answerCheck: async (a) => {
        checks.push(a);
        return "((From the app: tone check.))";
      },
    });
    relay.gmStopped({ message: "Yev steps up.", sessionId: "s" });
    await relay.step();
    expect(player[0]).toContain("Who is here: Yev Kolt.");
    relay.playerStopped({ message: "Mira offers pie.", sessionId: "p" });
    await waitFor(() => player.some((p) => p.includes("tone check")));
    expect(gm).toEqual([]);
    expect(relay.view().phase).toBe("player");
    relay.playerStopped({ message: "Mira spits.", sessionId: "p" });
    expect(gm[0]).toContain(
      `${FROM_PLAYER_MARK}, speaking for Mira)) Mira spits.`,
    );
    expect(checks).toEqual(["Mira offers pie."]);
    relay.dispose();
  });
});
