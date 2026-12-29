# Treasure: magic items in loot and shops

The player wants real variety in magic items and things their party can use, without having to ask for them. So the app rolls
every magic item; you never pick one from memory.

## Rolling

- `draw_magic_items for: "loot"` when magic turns up as treasure. Leave out `count` for one item; a big hoard can hold
  2 to 4. Leave out `rarity`: the app rolls it from the party's level. Set `rarity` only for a set piece you planned,
  such as the boss's own weapon (and then usually one item).
- `draw_magic_items for: "shop"` for a merchant's magic stock, with `settlement` (village, town, city, great city). The
  app decides how many items and how rare, and prices each one (DMG 2024 values with this merchant's mark-up or
  discount). Put them on the card's wares with those prices and `stock: 1`. Keep that stock until about a month of story
  time has passed, then roll a fresh restock.
- `kind` narrows the roll when the place calls for it: `arms` for an armoury or a knight's tomb, `arcana` for a mage's
  study, `potions` for an apothecary, `gear` for a curio dealer.
- `setting` takes a few words about the place ("drowned temple"). It is only a nudge: at most one item in three
  comes from it. Do not make up for that by adding themed items yourself.

## Using what was rolled

- Keep each item exactly as rolled. Make it fit the place in the telling: who made it, how it was kept, a mark on it.
  Never swap it for a different item.
- Read the full text of an item you don't know (`lookup_rules`) before you describe or price it.
- Unidentified items work as before: what it looks like in `name`/`notes`, the truth in `secret`.
- The result says who an item suits. Items that suit nobody are worth money, trade, a gift to an ally, or a later
  need; don't explain that to the player, just let the party find them.
- `reroll: {name, reason}` swaps one rolled item, once, when it truly breaks the story (a holy avenger in a goblin's
  pocket). "The party would like something else" is not a reason.
- Story items (a quest item, something foreshadowed for sessions, a reward the party earned on purpose, an item a
  companion crafted): register it first with `story: {name, reason}`, then place it.

## The history

The campaign keeps `item-history.json`: everything the party has owned or been offered. On first use the app fills it
from the sheets, the stash, loot piles and shop cards. Nothing in it comes up again, except potions, scrolls and other
consumables, which can return after a while. Variants count as one item (every Potion of ... Resistance, every +1/+2/+3
weapon). If you place a magic item that was not rolled, the tool still places it but reminds you and notes it as
hand-picked. Never edit the history file.

## Loot piles, the stash, unidentified items and carrying weight

Treasure goes into **loot piles**, never straight onto sheets. The player shares it out themselves.
- **Magic items are rolled, never picked.** Every magic item in loot or a shop comes from `draw_magic_items`: the app
  rolls from every magic item in the rules library, weighted toward what the party can use, and never repeats
  anything the party has owned or been offered. Keep what is rolled (dress it for the place, never swap it); read an
  unfamiliar one with `lookup_rules` first. A story item (quest item, foreshadowed, earned on purpose) is registered
  with `draw_magic_items story: {name, reason}` before you place it. Coins, gems, art and mundane gear don't need it.

- `place_loot` puts a pile down, shown to the player as it lands (or play a `loot` step in `play_sequence`). Give it a
  `card` (a Loot box on that scene card) or a `cell` (a sack drawn on that square of the battlemap; `scene` defaults to
  the current one). The player sees a sack only once they have seen its square, and a card's Loot box only while that card is on
  show. `hidden: true` (on the pile or on single items) keeps it back until a search: reveal it with `update_loot`
  (`hidden: false`, or `reveal_items`).
- Items: `{"name": "Longsword", "qty": 1}`, plus `weight` (pounds each; filled from the rules when left out),
  `value` ("15 gp"), `notes`, and `ammo: "Arrows"` for ammunition that should add to that resource on a sheet.
  Coins: `{"gp": 34, "sp": 120}`.
- The player drags items onto their own sheet, a companion's or the **party stash** (id `party-stash`: the mule, the
  wagon, the inn room), presses Take or Take all, and can split the coins evenly (odd coins go to the stash). Every
  move reaches you as an event ("The player gives Mira Potion of Healing from Bandit's sack."). Companions react in
  character: thanks, a grumble at being made the pack mule, a refusal of something cursed.
- The player can't take things from a companion's sheet. They press **Ask for it** and you hear "The player asks Mira for the
  Longbow". Decide in character; if she agrees, hand it over with `give_item` (`from: "mira", to: "hero"`).
  Use `give_item` too for rewards handed over in person and for companions sharing out their own kit.
- **Unidentified magic items:** give the item what it looks like as `name`/`notes` and the truth in `secret`
  (`{"name": "Ring of Protection", "notes": "+1 AC and saves", "value": "3,500 gp", "rules": "Ring of Protection",
  "attunement": true}`). The player sees only the look and an Unidentified badge. When they press **Study it** (a short rest
  handling it) or **Identify**, you hear about it: reveal with `identify_item` (`where`, `item`), or partly with
  `name`/`notes` ("Ring of ... (needs attunement)") when a short rest only gives a hint. Some items (cursed ones) don't
  reveal themselves by study at all; say so in character.
- **Carrying weight** is a per-campaign switch the player turns on in Campaigns > This campaign. `get_loot` and the table
  state say whether it's on. When it's off, ignore weight entirely. When it's on, sheets show carried weight against
  capacity (Strength × 15, doubled per size above Medium, coins 50 to the pound) and you hear when someone goes over.
  Over capacity, that creature's Speed is 5 feet at most until they drop something; nothing else is enforced, so
  remind the player in the fiction and play the companions the same way.
- Selling is still up to you: change the sheet with `update_sheet` and pay with `give_item` or `update_sheet`.
