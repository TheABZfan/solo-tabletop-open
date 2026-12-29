# Treasure

- **Party treasure by level** is in GM Core (`lookup_rules "Party Treasure by Level"`): for each level, the total
  value, the permanent items (two of the party's level and two one level higher, for four characters), the
  consumables and the currency. For the player and one companion give about half, plus a little for each extra character.
- Spread it over the level: a level takes about three or four sessions of moderate and severe fights.
- **Choose items from the library** with `browse_rules group: "items" level_max: <level+1>` and a trait (weapon,
  armor, consumable, potion, scroll, talisman...), favouring what the party can use. Fundamental runes (weapon
  potency, striking, armor potency, resilient) keep characters on par unless the campaign uses Automatic Bonus
  Progression.
- Rarity: common items can be bought; uncommon ones are rewards or need access; rare and unique ones are story items.
- Selling: items sell for half their price, gems, art and coins for full value.
- Put treasure in loot piles with `place_loot` and let the player share it out. Mark magic items unidentified (`secret`)
  when they haven't identified them yet; Identify Magic takes 10 minutes.
