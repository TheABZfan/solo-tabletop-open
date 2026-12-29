# D&D 5.2 System Reference Document (SRD 5.2) - Markdown edition

This folder is a plain-Markdown conversion of the **System Reference Document 5.2** (the 2024 D&D rules) so that a game master can open exactly one small file for one spell, one monster, one magic item, one feat or one rules topic.

## Attribution (required by CC-BY-4.0)

This work includes material from the System Reference Document 5.2 (“SRD 5.2”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

(Verbatim from page 1 of the SRD 5.2 PDF.)

## Folder guide

| Folder | Contents |
|---|---|
| `spells/` | One file per spell (header block: level, school, casting time, range, components, duration, classes, then full text). `spells/index.md` lists all spells by level. |
| `monsters/` | One file per stat block (Monsters A-Z and Animals). `monsters/index.md` lists name, CR, size, type; also grouped by CR. |
| `magic-items/` | One file per magic item. `magic-items/index.md` lists type, rarity, attunement. |
| `rules/playing-the-game/` | Core rules: abilities, D20 Tests, proficiency, actions, social interaction, exploration, combat, damage and healing. |
| `rules/character-creation/` | Character creation steps, level advancement, multiclassing, trinkets. |
| `rules/spellcasting/` | How spells work (gaining, preparing, casting, spell level, components...). |
| `rules/glossary/` | The Rules Glossary, one file per entry (including every condition). Start at `rules/glossary/index.md`. |
| `rules/magic-items/` | Rules for magic items: categories, rarity, attunement, cursed items, crafting. |
| `rules/monsters/` | How to read a stat block. |
| `classes/` | Per class: `<class>.md` (core traits, features table, all class features), `<class>-spell-list.md` for spellcasters, and `<class>-<subclass>.md` for the SRD subclass. `classes/index.md`. |
| `origins/` | Backgrounds and species (`origins/backgrounds/`, `origins/species/`). |
| `feats/` | One file per feat plus `overview.md` and `index.md`. |
| `equipment/` | Coins, weapons, armor, tools, adventuring gear, mounts and vehicles, lifestyle, services, crafting. |
| `toolbox/` | Gameplay Toolbox: travel pace, curses, environmental effects, fear, poison, traps, combat encounters. |
| `srd-entries.jsonl` | Machine-readable index: one JSON object per entry (name, kind, book, pdfPage, path, summary). |

## Conventions

- Every folder with many files has an `index.md`.
- File names are lowercase ASCII slugs of the entry name (apostrophes removed, spaces become hyphens).
- Page numbers in `srd-entries.jsonl` are PDF page numbers of the SRD 5.2 PDF.
- Tables were rebuilt from the PDF layout; if a table looks off, check the nearby text or the original PDF page.
