# Changing Solo Tabletop

You may do what you like with your own copy. If you make something others would enjoy, send it back as a pull request.

## With an AI

Open this folder in Claude Code or Codex and describe what you want. `AGENTS.md` tells it how the project is put together
and which checks to run.

## Where things are

| Folder | What is in it |
| --- | --- |
| `systems/shared` | The GM's instructions for every game: pacing, people, fights, maps. Plain text. **Start here to change how the GM plays.** |
| `systems/dnd5e-2024`, `systems/pf2e-remaster` | What each game system adds: GM instructions, classes, character sheet, starter adventures |
| `rules` | The free rules the GM looks things up in |
| `src/shared` | What the window and the tools share: rules of the table, spells, sprites, scene pictures, music |
| `src/main` | Files, dice, and the tools the GM uses (`mcp…Tools.ts`) |
| `src/renderer` | The window: maps, sheets, animations |
| `scripts/music` | How the recorded music is made |
| `tests` | Checks that everything still works |

**Your own class or creature.** A class is one JSON file in `systems/<game>/classes`; copy one and change it. Homebrew for one
campaign can also just be told to the GM.

## Running it from here

You need [Node.js](https://nodejs.org) 22 or newer.

    npm install
    npm run dev        start the app while you work on it
    npm run typecheck  quick check of the code
    npm test           the tests
    npm run dist       make the Windows installer (in dist/)

You can also let GitHub make the installer: on your own copy of the project, open **Actions, Installer, Run workflow**.

## What not to add

Only put in what you made yourself or what an open licence allows, and say where it came from in `licences/README.md`. That means:

- no text, names, pictures or characters from books that aren't free (fifth edition: only the SRD 5.2; second system: only ORC
  rules text, without the publisher's places, gods and people);
- no music or pictures from the internet without a licence that allows sharing.

`npm test` includes a check for the most common slips.
