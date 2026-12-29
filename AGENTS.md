# Working on this project

Solo Tabletop: a Windows desktop virtual tabletop (Electron, TypeScript, React, PixiJS) for solo roleplaying. The Game Master is
Claude Code or Codex in a console inside the app, connected through a local MCP server that the app runs.

The people who use this project are often not programmers. Explain what you did in plain words, and run things for them.

## How it fits together

- `src/main` is the Electron main process. It owns the state (`table.ts` and the `table*.ts` files), saves campaigns as plain
  files, and serves the GM's tools (`mcp*Tools.ts`). Every change goes through `Table`, which logs it and tells the window.
- `src/shared` is pure code used by both sides: schemas (zod), rules, spells (`spellBook.ts`, `spellLibrary.ts`, `greatSpells.ts`),
  class features (`dndFeatures*.ts`), sprites, scene pictures (`card*.ts`), music.
- `src/renderer/src` is the window. `MapView.ts` draws the battlemap with PixiJS; `sheets/` holds the character sheets.
- `systems/<game>` is data: the GM's instructions (`gm-brief.md`, with `{{shared:name}}` filled in from `systems/shared/brief`),
  longer guides the GM opens when it needs them (`guide/`), classes, sheet layout, templates.
- `rules/` is the rules library that comes with the app. `src/main/rules.ts` searches it.

## Rules

- Raise `briefVersion` in a game's `system.json` when its GM instructions change; the app then updates open campaigns.
- What the player may not see (hidden tokens, GM notes, secret doors, `gm-secrets`) must never reach the window. The
  tests check it; keep it so.
- The app never rolls the player's own dice, and never decides for their character.
- Write to disk only through `fileStore.ts` and `jsonStore.ts`: they write safely.
- Only add material you may share: see "What not to add" in `CONTRIBUTING.md`.

## Checks

`npm run typecheck` and the tests of what you changed (`npx vitest run tests/unit/<name>.test.ts`) after a change; `npm test` before a
commit. `npm run test:e2e` drives the real window; it needs a screen (on Linux: `xvfb-run -a`).
