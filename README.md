# Solo Tabletop

A tabletop for playing fantasy roleplaying games on your own, with an AI as the Game Master.

The Game Master (GM) is Claude Code or Codex, running in a console inside the app. It tells the story, plays everyone you
meet, draws the maps, moves the monsters and rolls their dice where you can see them. You play one character, on a real
character sheet, with your own dice.

![A fight in a bandit camp at night](docs/pictures/battle.jpg)

## What it does

- **Two game systems, with their free rules built in:** fifth edition (the whole SRD 5.2, all 12 classes) and a second one
  under the ORC License (18 classes, over 6,000 feats, spells, items and creatures). Plus **the Summoner**, a class made for
  this app, with an eidolon that has a sheet of its own.
- **Battlemaps** with fog of war, line of sight, light, several floors, doors, weather, and animations for spells and attacks.
- **Scene pictures** for everywhere else: towns, taverns, forests, ruins, by day and night. **Region maps** for travel.
- **Character sheets** that work out their own numbers, a character builder and a level-up helper.
- **A GM with habits worth having:** two months of play went into its instructions. People remember what you did to them, bosses
  fight to win, good plans pay off, the dice are never fudged, and it never decides for your character.
- **Books you open and leaf through**, with covers, stains and margin notes, and journals you can write and sketch in.
- A journal, quests, letters, shops, loot, a calendar, random tables, an oracle, companions, music and sounds.
- **An AI player**, if you would rather have company, or watch.

| | |
| --- | --- |
| ![A scene](docs/pictures/scene.jpg) | ![A character sheet](docs/pictures/sheet.jpg) |
| ![A region map](docs/pictures/region.jpg) | ![The rules](docs/pictures/rules.jpg) |

## What you need

- **Windows 10 or 11.**
- **Claude Code or Codex, with your own plan.** The app doesn't sell or include any AI: it uses the one you are signed in to,
  and playing uses up that plan's allowance. A long evening of play is heavy use.

## Install

1. Install [Claude Code](https://code.claude.com/docs/en/setup) or [Codex](https://developers.openai.com/codex/cli) and sign in once.
2. Download the installer from [Releases](../../releases) and run it. Windows will warn you that it doesn't know the
   program: choose **More info**, then **Run anyway**. (The installer isn't signed, because signing costs money every year.)
3. Start Solo Tabletop, open the campaign list and make a new campaign. *The Drowned Lantern* is a short adventure to learn on;
   *Blank campaign* starts with a talk about what you want to play.

The [setup guide](docs/SETUP.md) has every step, the recorded music, the narrator's voice, and what to do when something doesn't work.

What changed in each version is in the [changelog](CHANGELOG.md).

## Make it yours

Everything is here, and you may change all of it. You don't need to be a programmer: open this folder in Claude Code or Codex
and say what you want ("make the fog darker", "add a frost giant shaman"). The [guide to changing the app](CONTRIBUTING.md) shows where things are.

The easiest place to start is the GM itself: its instructions are plain text files in `systems/`.

## Licence

The app is under the [MIT licence](LICENSE). The rules, fonts, music and other parts have their own open licences: see
[licences and credits](licences/README.md).

This work includes material from the System Reference Document 5.2 (“SRD 5.2”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

Rules of the second system are used under the ORC License ([notice and credits](licences/ORC-NOTICE.md)).

Solo Tabletop is a fan-made project. It isn't made, approved or supported by Wizards of the Coast, Paizo, Anthropic or OpenAI.
