/**
 * Wild Shape: the druid's token wears the beast's sprite while the status "Wild Shape (Wolf)" lasts, and
 * takes the beast's size. The beast's name picks the sprite (spriteRules' animals), its size comes from here.
 */

/** Beasts a druid can become, by size (0 Tiny, 1 Small or Medium, 2 Large, 3 Huge). Unknown beasts are Medium. */
const SIZES: [RegExp, number][] = [
  [/\b(giant (elk|crocodile|constrictor|shark)|mammoth|elephant|killer whale|orca|triceratops|tyrannosaurus|t-?rex|ankylosaurus|brontosaurus|plesiosaurus|whale)\b/, 3],
  [/\b(brown bear|polar bear|cave bear|dire wolf|giant (eagle|spider|toad|scorpion|octopus|boar|vulture|owl|goat|hyena|lizard|wasp|frog|seahorse|badger|ape)|ape|elk|tiger|saber-?toothed|lion|horse|warhorse|draft horse|riding horse|camel|crocodile|rhinoceros|rhino|hippo|cow|ox|bull|moose|bison|allosaurus|pteranodon|hunter shark|swarm|axe beak|grizzly)\b/, 2],
  [/\b(cat|rat|bat|raven|crow|owl|hawk|falcon|frog|toad|spider|lizard|weasel|crab|scorpion|seahorse|sparrow|mouse|squirrel|rabbit|hare|quipper|hedgehog|raccoon|skunk|duck|hen|rooster|chicken|pigeon|gull|songbird|robin)\b/, 0]
]

/** How many squares across the beast form is (0 = Tiny, drawn half a square). */
export function beastSquares(beast: string): number {
  const n = beast.toLowerCase()
  for (const [re, size] of SIZES) if (re.test(n)) return size
  return 1
}

/** The beast in a Wild Shape status name: "Wild Shape (Brown Bear)" → "Brown Bear". */
export function beastOfStatus(name: string): string | undefined {
  return /^wild shape \((.+)\)$/i.exec(name.trim())?.[1]
}

/** Common forms offered on the player's sheet (they can also type one). */
export const COMMON_BEASTS = ['Wolf', 'Brown Bear', 'Dire Wolf', 'Panther', 'Giant Spider', 'Giant Eagle', 'Cat', 'Rat', 'Owl', 'Hawk', 'Horse', 'Elk', 'Tiger', 'Crocodile', 'Giant Toad', 'Polar Bear', 'Giant Elk', 'Mammoth'] as const
