# Setting up Solo Tabletop

## 1. The AI

The Game Master is an AI agent that you already have or can get: **Claude Code** (with a Claude plan) or **Codex** (with a
ChatGPT plan). One is enough.

1. Install it: [Claude Code](https://code.claude.com/docs/en/setup) or [Codex](https://developers.openai.com/codex/cli).
2. Open a terminal, type `claude` (or `codex`) and sign in. You only do this once. Then close the terminal.

The app finds it by itself. Each campaign has a switch for which of the two runs it.

## 2. The app

1. Download `Solo-Tabletop-Setup-….exe` from the Releases page and run it.
2. Windows shows "Windows protected your PC", because the installer isn't signed. Choose **More info**, then **Run anyway**.
   If you would rather not, you can build the installer yourself: see [CONTRIBUTING.md](../CONTRIBUTING.md).

## 3. Your first game

1. Open the campaign list and choose **New campaign**. Pick the game system and one of:
   - **Starter adventure** (*The Drowned Lantern*): a tavern, a cellar and a small town, with a character ready to play.
   - **Blank campaign**: the GM asks what you'd like to play, helps you build a character, and starts from there.
2. The GM's console is on one side. Type what your character does or says, as you would at a table. Press Enter.
3. In **Settings, The table**, put in your name, so the GM knows what to call you.

The GM may ask permission for something the first time. Its tools for the table are allowed already.

**Tips.** Talk to the GM out of character whenever you want ("make the fights harder", "shorter descriptions please"): it writes your
wishes down. Start a **New session** when the memory gauge fills up; the GM hands over its notes to itself.

## 4. If you want them

- **Recorded music** (about 1 GB, 346 tracks played by recorded instruments). Download
  the three `Solo-Tabletop-Music` zips from the Releases page and unpack them all into `Documents\Solo Tabletop`, so that
  `Documents\Solo Tabletop\Music` holds `music.json` and 16 folders. Start the app again.
  Without it, the app plays simpler music of its own.
- **The narrator's voice.** Turn it on in the Sound panel. The first time, it downloads the voice (about 330 MB). It runs on your own computer.
- **Your own rules books.** The free rules are built in. The app can read a library of your own instead: `rules/README.md` says how.

## Where your things are

| What | Where |
| --- | --- |
| Campaigns | `Documents\Solo Tabletop\Campaigns` |
| Worlds (places and history several campaigns share) | `Documents\Solo Tabletop\Worlds` |
| Your own music and sounds | `Documents\Solo Tabletop\Audio` |
| Autosaves | `Documents\Solo Tabletop\Autosaves` |

Autosaves and music are large. If OneDrive or Google Drive uploads your Documents, you can make the folders
`C:\Solo Tabletop Open\Autosaves` and `C:\Solo Tabletop Open\Music` instead, and the app uses those.

Don't look in a campaign's `gm-secrets` folder unless you like spoilers.

## When something doesn't work

- **"Claude Code wasn't found"**: open a new terminal and type `claude`. If that doesn't work either, install it again. If it does, restart the app.
- **The GM doesn't answer**: look at the console. It may be asking you something, or your plan's allowance may be used up for now.
- **Something looks wrong on the table**: tell the GM. It can see the map and put it right.
- **Anything else**: open an issue on this project's page and say what you did and what happened.
