/**
 * Monsters by name: which picture suits a monster whose name doesn't say it in the words its template already knows
 * ("Chuul", "Stirge", "Otyugh"). Checked before the templates' own words; the first line that fits wins, so
 * narrower names come first. Used by matchCreature (creatureArt.ts) and the automatic sprite (spriteRules.ts).
 */

import type { Opts } from './creatures/kit'

export interface NamedLook {
  template: string
  preset?: string
  options?: Opts
  colors?: Record<string, string>
}

const k = (template: string, kind: string, preset?: string, more?: Opts): NamedLook => ({ template, ...(preset ? { preset } : {}), options: { kind, ...(more ?? {}) } })
const horror = (kind: string, preset?: string): NamedLook => k('horror', kind, preset)
const insect = (kind: string, preset?: string, more?: Opts): NamedLook => k('insect', kind, preset, more)
const swarm = (kind: string, preset?: string): NamedLook => k('swarm', kind, preset)
const made = (kind: string, preset?: string): NamedLook => k('construct', kind, preset)
const plant = (kind: string, preset?: string, more?: Opts): NamedLook => k('plant-monster', kind, preset, more)
const beast = (kind: string, preset?: string): NamedLook => k('magic-beast', kind, preset)
const odd = (kind: string, preset?: string): NamedLook => k('oddity', kind, preset)
const animal = (kind: string, preset?: string, more?: Opts): NamedLook => k('animal', kind, preset, more)
const giant = (preset: string, options: Opts = {}): NamedLook => ({ template: 'giant', preset, options })
const ooze = (preset?: string, more?: Opts): NamedLook => ({ template: 'ooze', ...(preset ? { preset } : {}), options: { kind: 'ooze', ...(more ?? {}) } })
/** Someone drawn as a person: their kit and colours. */
const folk = (options: Opts, colors: Record<string, string> = {}, preset = 'leather'): NamedLook => ({ template: 'person', preset, options: { cloak: 'none', ...options }, colors })
const small: Opts = { build: 'skinny', ears: 'long' }

const ANY_GOLEM: [RegExp, string][] = [
  [/iron|steel|adamant|brass|bronze|copper|metal|mithral|silver|gold|clockwork/, 'iron'],
  [/clay|mud|effigy|terra/, 'clay'],
  [/flesh|carrion|charnel|corpse|meat|blood/, 'flesh'],
  [/wood|straw|wicker|bark|root|timber|trebuchet/, 'wood']
]

/** The golem that a made thing's name says, if any. */
export const golemKind = (n: string): string | undefined => ANY_GOLEM.find(([re]) => re.test(n))?.[1]

const NAMED: [RegExp, NamedLook | ((n: string) => NamedLook)][] = [
  // ------------------------------------------------ swarms, before the single creatures they are made of
  [/(crawling (claw|hand)s?|hand) swarm|swarm of (crawling )?(claws|hands)/, swarm('hands')],
  [/fire jellyfish swarm|jellyfish swarm|swarm of jellyfish/, horror('jellyfish')],
  [/amoeba swarm/, ooze('frost')],
  [/animated silverware|swarm of (animated )?(blades|knives|cutlery)/, made('sword')],
  [/(swarm|troop) of (dretch|manes|lemure|larva|imp|quasit|skeleton|zombie)|(shambler|zombie|skeleton) (troop|horde)/, (n) => (/lemure|larva/.test(n) ? k('devil', 'lemure') : /dretch|manes/.test(n) ? k('demon', 'dretch') : k('corpse', 'zombie'))],
  [
    /\bswarms?\b/,
    (n) =>
      /\brats?\b(?! snake)|mice|rodent/.test(n) ? swarm('rats')
        : /\bbats?\b|stirge/.test(n) ? swarm('bats')
          : /raven|crow|bird|gull|magpie|vulture/.test(n) ? swarm('birds')
            : /snake|viper|serpent|adder/.test(n) ? swarm('snakes')
              : /spider/.test(n) ? swarm('spiders')
                : /fish|piranha|quipper|\beels?\b/.test(n) ? swarm('fish')
                  : /crab|scorpion|trilobite/.test(n) ? swarm('crabs')
                    : /wasp|bee|hornet|mosquito|fen|locust|\bfly\b|flies|fairy|sprite|vescavor/.test(n) ? swarm('wasps')
                      : /fire|ember/.test(n) ? swarm('insects', 'fire')
                        : /compsognathus/.test(n) ? k('dinosaur', 'raptor')
                          : swarm('insects')
  ],
  [/ghostly mob|spectral host/, k('spirit', 'ghost')],

  // ------------------------------------------------ slimes
  [/gibbering|shoggoth|mouther|grothlut|globster|nasurgeth/, { template: 'ooze', preset: 'mouths', options: { kind: 'mouths' } }],
  [/black pudding|living tar|\btar\b|omox/, ooze('black')],
  [/psychic gr[ae]y ooze/, ooze('psychic')],
  [/gr[ae]y ooze|tomb jelly/, ooze('grey')],
  [/ochre jelly|slithering pit/, ooze('ochre')],
  [/blob of annihilation/, ooze('psychic')],
  [/carnivorous blob|blood ooze/, ooze('blood')],
  [/(sewer|gutter) ooze|string slime/, ooze('sewer')],
  [/(giant )?amoeba/, ooze('frost', { bits: false })],
  [/\b(oozes?|slimes?|puddings?|slime mold|blob)\b/, (n) => ooze(/ice|frost|snow/.test(n) ? 'frost' : /red|blood|crimson/.test(n) ? 'blood' : /black|shadow/.test(n) ? 'black' : undefined)],

  // ------------------------------------------------ plants
  [/needle blight/, plant('blight', undefined, { foliage: 'needle' })],
  [/vine blight|drainberry|awakened shrub|twigjack|living bush/, plant('blight', undefined, { foliage: 'vine' })],
  [/tree blight|gulthias/, { template: 'treant', preset: 'dead' }],
  [/ambush copse|wemmuth|green man/, { template: 'treant', preset: 'oak' }],
  [/twig blight|\bblights?\b|mandragora|wyrwood/, plant('blight')],
  [/violet fungus|shrieker|gas spore|fungus|mushroom|spore cloud/, (n) => plant('fungus', /shriek|gas/.test(n) ? 'sick' : undefined)],
  [/myconid|myceloid|mi-?go/, (n) => plant('myconid', /sovereign|mi-?go/.test(n) ? 'frost' : /sprout/.test(n) ? 'sick' : undefined)],
  [/fly ?trap|dezullon|praskith|carnivorous plant|(?:strangle|assassin) ?(?:weed|vine)/, plant('flytrap')],
  [/shambling mound|\bshamblers?\b|sargassum|doldrums heap|living compost/, plant('mound')],

  // ------------------------------------------------ insects and crawling things
  [/ankheg|ankhrav|khravgodon/, insect('ankheg')],
  [/rust monster/, insect('rust-monster')],
  [/\bants?\b|army ant|formian/, insect('ant')],
  [/\b(wasps?|hornets?|bees?)\b/, insect('wasp')],
  [/stirge|mosquito/, insect('fly', undefined, { bite: true })],
  [/dragonfly nymph/, insect('grub')],
  [/dragon ?fly|dragonflies|damselfly/, insect('dragonfly')],
  [/\bmantis\b|mantid/, insect('mantis')],
  [/centipede|mukradi|millipede/, insect('centipede')],
  [/maggot|\bgrubs?\b|larva|slurk|\bslugs?\b/, insect('grub')],
  [/leech/, insect('leech')],
  [/(giant|dire) fly|blowfly/, insect('fly')],
  [/cockroach/, animal('beetle')],

  // ------------------------------------------------ made things
  [/gargoyle/, made('gargoyle')],
  [/scarecrow|tupilaq/, made('scarecrow')],
  [/mimic/, made('chest')],
  [/(flying|animated|dancing) (sword|blade|weapon)/, made('sword')],
  // nobody inside: a suit of plate walking by itself
  [/(animated|living|empty|haunted|possessed|enchanted|walking|cursed) (suits? of )?([\w-]+ )?armou?rs?\b|^((the|an?) )?([\w-]+ )?suits? of ([\w-]+ )?armou?r\b|helmed horror/, folk({ body: 'empty', armour: 'plate', helm: 'great', weapon: 'longsword', hair: 'bald', beard: 'none', build: 'average' }, { glow: '#5ad0ff' }, 'steel')],
  [/animated broom|broom of/, made('broom')],
  [/rug of|animated (rug|carpet)|flying carpet/, made('rug')],
  [/inevitable/, made('cube')],
  [/dig-?widget|clockwork (?!soldier|knight)|spiral centurion|needler/, made('sphere')],
  [/animated furnace|\bkolyarut|sentinel of adamant|adamant sentinel|levaloch/, made('iron')],
  [/homuncul(us|i)/, { template: 'imp', preset: 'mud', options: { kind: 'imp' } }],
  [/soulbound doll|living doll/, folk({ ancestry: 'poppet', armour: 'clothes', weapon: 'dagger' })],
  [/\bgolems?\b|colossus|animated statue|living statue|stone bulwark|guthallath|clay effigy|charnel creation|paleohemoth/, (n) => made(golemKind(n) ?? 'stone', /obsidian/.test(n) ? 'obsidian' : /marble|alabaster/.test(n) ? 'marble' : /bone/.test(n) ? 'bone' : /ice|frost|snow/.test(n) ? 'frost' : undefined)],

  // ------------------------------------------------ horrors
  [/aboleth|vidileth/, horror('fish-mind')],
  [/chuul|reefclaw|con rit/, horror('lobster')],
  [/otyugh|ofalth/, horror('heap-maw')],
  [/\bsnails?\b|\bslugs?\b(?=.*shell)/, odd('snail')],
  [/scorpion ?(folk|people|m[ae]n)|girtablilu/, odd('scorpion-folk')],
  [/leuc?rotta|leucrocotta/, odd('mocker')],
  [/\bki-?rin\b|\bqilin\b/, odd('sky-beast')],
  [/\bgricks?\b|grikkitog/, horror('tentacle-worm')],
  [/\bropers?\b|storoper/, horror('roper')],
  [/cloaker|darkmantle|skaveling/, (n) => (/skaveling/.test(n) ? animal('bat', 'black', { glow: true }) : horror('cloaker', /darkmantle/.test(n) ? 'violet' : undefined))],
  [/jelly ?fish|irlgaunt|nymolus/, horror('jellyfish')],
  [/gogiteth|shriezyx/, { template: 'giant-spider', preset: 'phase' }],

  // ------------------------------------------------ beasts that magic made
  [/bulette|shuln/, beast('burrower')],
  [/behir|water orm|\borms?\b/, beast('storm-serpent')],
  [/phoenix|firebird/, beast('firebird')],
  [/\bgorgon\b/, beast('iron-bull')],
  [/catoblepas/, beast('iron-bull', 'moss')],
  [/bandersnatch|hodag|volnagur/, beast('plated-prowler')],
  [/chupacabra|barghest|festrog|trollhound|ahuizotl/, (n) => (/barghest|trollhound/.test(n) ? animal('wolf', 'black', { dire: true, glow: true }) : beast('prowler', /festrog/.test(n) ? 'pale' : undefined))],
  [/witchwarg/, animal('wolf', 'white', { dire: true, glow: true })],
  [/dweomercat|elananx|ovinnik/, (n) => animal('cat', /ovinnik/.test(n) ? 'black' : 'grey', { glow: true })],
  [/pipefox|cunning fox/, animal('weasel', 'tawny')],
  [/kelpie|nuckelavee|tikbalang/, animal('horse', 'black', { glow: true })],
  [/amphisbaena/, animal('snake', 'green')],
  [/archelon/, k('sea-beast', 'turtle')],
  [/grodair/, k('sea-beast', 'fish')],
  [/krooth/, animal('crocodile', 'grey', { dire: true })],
  [/tatzlwyrm/, { template: 'dragon', preset: 'copper', options: { wings: 'none', ridge: 'none' } }],
  [/mobogo/, animal('frog', 'green', { dire: true })],
  [/poracha/, animal('weasel', 'grey', { dire: true })],
  [/carbuncle/, animal('crocodile', 'tawny')],
  [/quetz coatl|(mix|xiuh) coatl|\w+ coatl\b/, { template: 'couatl' }],
  [/linnorm/, (n) => ({ template: 'dragon', preset: /ice/.test(n) ? 'white' : /tarn/.test(n) ? 'green' : /crag/.test(n) ? 'red' : 'black', options: { wings: 'none' } })],
  [/faerie dragon|fey dragonet|pseudo-?dragon/, (n) => ({ template: 'dragon', preset: /pseudo/.test(n) ? 'copper' : 'green', options: { tail: /pseudo/.test(n) ? 'stinger' : 'plain', ridge: 'none' } })],
  [/vilderavn/, animal('bird', 'black', { dire: true, glow: true })],

  // ------------------------------------------------ the dead
  [/(crawling|severed) hand|crawling claw/, swarm('hands')],
  [/graveknight/, { template: 'death-knight' }],
  [/dullahan/, { template: 'death-knight' }],
  [/draugr|totenmaske|unrisen|warsworn|herexen|skulltaker/, (n) => k('corpse', /totenmaske|skulltaker/.test(n) ? 'ghoul' : 'zombie', /draugr/.test(n) ? 'drowned' : undefined)],
  [/ravener/, { template: 'dragon', preset: 'bone' }],
  [/severed head/, { template: 'flameskull', options: { flames: false } }],
  [/(greater )?shadow$/, k('spirit', 'shadow')],
  [/lesser death|dybbuk|lovelorn|attic whisperer|bodach|sykever/, (n) => k('spirit', /death|bodach/.test(n) ? 'wraith' : 'specter')],
  [/skeletal (giant|hulk|titan)/, giant('bone', { beard: false })],
  [/nosferatu/, folk({ armour: 'coat', hair: 'bald', weapon: 'none', cloak: 'plain', ears: 'pointed' }, { skin: '#d8d4cc', armour: '#1a1014', cloak: '#2a1418' })],

  // ------------------------------------------------ giants
  [/caldera oni/, giant('red-oni', { beard: false })],
  [/\boni\b/, giant('blue-oni', { beard: false })],
  [/(marsh|shadow|rune|desert|ash|tomb|tide|cave|sea) giant/, (n) => {
    const w = /(marsh|shadow|rune|desert|ash|tomb|tide|cave|sea) giant/.exec(n)?.[1] ?? 'ash'
    return giant(w === 'tide' ? 'sea' : w === 'cave' ? 'ogre' : w, /rune|desert|tomb/.test(w) ? { weapon: 'sword', armour: true } : /shadow|ash|tide|sea/.test(w) ? { weapon: 'axe' } : { beard: false })
  }],
  [/aigamuxa|berberoka/, (n) => giant(/berber/.test(n) ? 'sea' : 'ogre', { beard: false })],

  // ------------------------------------------------ folk of other shapes
  [/spider ?(?:folk|centaur)/, folk({ lower: 'spider', ears: 'pointed', hair: 'long', armour: 'leather', weapon: 'bow' }, { skin: '#4a4058', hair: '#e8e4f0', coat: '#2a2230' })],
  [/ettercap/, folk({ head: 'spider', armour: 'hide', weapon: 'none', build: 'built' }, { skin: '#5a4a5a', hair: '#a8c040', armour: '#4a4048' })],
  [/lamia/, folk({ lower: 'horse', hair: 'long', armour: 'clothes', weapon: 'dagger' }, { skin: '#d0a078', hair: '#2a1a14', coat: '#c89a54', armour: '#7a2a3a' })],
  [/rakshasa/, folk({ head: 'cat', armour: 'robe', weapon: 'none', build: 'built' }, { skin: '#d08a3a', hair: '#2a1a10', armour: '#7a1a2a', trim: '#e0b040' }, 'robes')],
  [/sahuagin|sea devil/, (n) => folk({ head: 'lizard', ears: 'fin', tail: 'lizard', armour: 'hide', weapon: 'trident', build: 'built' }, { skin: '#3a7a6a', hair: '#c83a4a', ...(/priest/.test(n) ? { armour: '#4a2a5a' } : { armour: '#3a4a3a' }) })],
  [/merrow/, folk({ ears: 'fin', hair: 'long', armour: 'hide', weapon: 'trident', build: 'huge' }, { skin: '#4a7a5a', hair: '#1a2a1a', armour: '#3a4a34' })],
  [/fish-?folk|grindylow|fuath|haniver|incutilis/, (n) => folk({ head: 'frog', armour: /whip|monitor/.test(n) ? 'robe' : 'hide', weapon: /folk/.test(n) ? 'spear' : 'none', build: 'average' }, { skin: '#8a94a0', hair: '#4a2a4a', armour: '#5a5a48' })],
  [/bullywug|boggard/, folk({ head: 'frog', armour: 'hide', weapon: 'spear', build: 'built' }, { skin: '#6a7a3a', hair: '#2a3a1a' })],
  [/troglodyte|xulgath/, folk({ head: 'lizard', tail: 'lizard', armour: 'hide', weapon: 'club', build: 'built' }, { skin: '#7a746a', hair: '#4a5a5a', armour: '#4a3e30' })],
  [/grimlock|morlock/, folk({ hair: 'bald', armour: 'hide', weapon: 'club', build: 'built', beard: 'none' }, { skin: '#9a9a96', armour: '#4a4238' })],
  [/doppelg[aä]nger|faceless stalker|ugothol/, folk({ hair: 'bald', armour: 'clothes', weapon: 'none', build: 'skinny', beard: 'none' }, { skin: '#b8b4b4', armour: '#5a5a5e' })],
  [/azer\b/, folk({ build: 'built', beard: 'full', armour: 'scale', weapon: 'warhammer', shield: 'round' }, { skin: '#c8783a', hair: '#ff8a2a', armour: '#a87a3a' }, 'steel')],
  [/kappa/, k('sea-beast', 'turtle')],
  [/denizen of leng/, folk({ helm: 'hood', armour: 'robe', weapon: 'dagger', cloak: 'plain' }, { armour: '#4a2a5a', cloak: '#2a1a34' }, 'robes')],
  [/quai dau to|smaranava|vicharamuni/, folk({ head: 'cat', armour: 'robe', weapon: 'staff' }, { armour: '#a86a2a' }, 'robes')],
  [/skull peeler/, { template: 'tentacle-horror' }],

  // ------------------------------------------------ elemental kin
  [/magmin|magma child/, k('imp', 'mephit', 'magma')],
  [/galeb duhr|living boulder/, k('elemental', 'earth')],
  [/invisible stalker/, k('elemental', 'air')],
  [/water weird/, k('elemental', 'water')],

  // ------------------------------------------------ the little people and other fey
  [/nixie|lampad|hesperid|marrmora|millindemalion/, k('wildfolk', 'naiad')],
  [/larabay|kikimora|norn\b/, (n) => k('wildfolk', 'hag', /norn/.test(n) ? 'winter-hag' : undefined)],
  [/draxie|tooth fairy|gimmerling|\bfairy\b|\bfairies\b/, folk({ ancestry: 'sprite', armour: 'clothes', weapon: 'none' })],
  [/redcap/, folk({ ...small, helm: 'wool-cap', beard: 'full', armour: 'leather', weapon: 'scythe' }, { skin: '#c89a7a', hair: '#e8e0d0', hat: '#a81a1a' })],
  [/leprechaun/, folk({ ...small, ears: 'pointed', helm: 'hat', beard: 'full', armour: 'coat', weapon: 'club' }, { skin: '#e0b090', hair: '#c8642a', hat: '#2a6a2a', armour: '#2a6a2a' })],
  [/brownie|domovoi|dvorovoi|grimple|tomte|kobold spirit/, folk({ ...small, ears: 'pointed', beard: 'full', armour: 'clothes', weapon: 'none' }, { skin: '#b88a5a', hair: '#8a6a4a', armour: '#6a4a2a' })],
  [/gremlin|mitflit|pugwampi|jinkin|nuglub|pukwudgie|vexgit|grig\b/, (n) => folk({ ...small, hair: /pukwud|pugwampi/.test(n) ? 'topknot' : 'bald', armour: 'clothes', weapon: 'dagger', beard: 'none' }, { skin: /mitflit/.test(n) ? '#5a7a9a' : /pugwampi/.test(n) ? '#a8784a' : /jinkin/.test(n) ? '#8a4a5a' : '#7a7a5a', armour: '#5a4632' })],

  // ------------------------------------------------ the outer planes
  [/shadow demon/, { template: 'spirit', options: { kind: 'shadow' } }],
  [/hellcat/, animal('cat', 'black', { glow: true })],
  [/\w+daemons?\b/, (n) => k('mercenary-fiend', ['mantis', 'winged', 'jackal', 'grey'][n.length % 4])],
  [/\b(sacristan|interlocutor|ostiarius|evangelist|eremite|augur|kytons?|velstracs?)\b/, k('devil', 'chain')],
  [/raja-?krodha|pairaka/, folk({ head: 'cat', armour: 'scale', weapon: 'scimitar', build: 'built' }, { skin: '#d08a3a', hair: '#2a1a10', armour: '#7a1a2a' })],
  [/raktavarna/, animal('snake', 'sable', { glow: true })],
  [/cythnigot|thulgant|augnagar/, { template: 'giant-spider' }],
  [/axiomite|einherji/, folk({ armour: 'plate', helm: 'open', weapon: 'greatsword', build: 'built' }, { trim: '#d8b050' }, 'steel')],
  [/azuretzi|izfiitar/, beast('storm-serpent', 'dusk')],
  [/silvanshee/, animal('cat', 'black', { glow: true })],
  [/vulpinal/, folk({ ancestry: 'kitsune', armour: 'clothes', weapon: 'none' })],
  [/garuda/, folk({ ancestry: 'aarakocra', armour: 'scale', weapon: 'spear' })],
  [/esobok/, animal('dog', 'white', { glow: true })],
  [/nosoi/, animal('bird', 'black', { glow: true })],
  [/vanth|grim reaper|shoki|catrina/, folk({ head: 'skull', armour: 'robe', weapon: 'scythe', cloak: 'torn' }, { skin: '#e4dcc4', armour: '#1e1c24', cloak: '#141218' }, 'robes')],
  [/cassisian/, { template: 'angel', options: { form: 'wheel' } }],

  // ------------------------------------------------ elementals and genies by their other names
  [/jaathoom|\bjann\b/, k('genie', 'djinni')],
  [/faydhaan/, k('genie', 'marid')],
  [/jabali/, k('genie', 'dao')],
  [/assault alloy/, made('iron')],
  [/ember fox/, animal('dog', 'tawny', { glow: true })],
  [/spark moth/, insect('wasp', 'venom')],
  [/tsunami|quatoid|living waterfall|mist stalker|totum font/, k('elemental', 'water')],
  [/blizzardborn|icewyrm/, { template: 'elemental', preset: 'ice', options: { kind: 'water' } }],
  [/hurricane|tempest|thunderclap|phade|whirlwind/, k('elemental', 'air')],
  [/landslide|avalanche|granite|terra carver/, k('elemental', 'earth')],
  [/elemental cataclysm/, { template: 'elemental', preset: 'storm', options: { kind: 'air' } }],

  // ------------------------------------------------ names that would mislead
  [/goblin dog/, animal('dog', 'grey', { dire: true })],
  [/goblin snake/, animal('snake', 'green')],
  [/compsognathus/, k('dinosaur', 'raptor')],
  [/trilobite/, animal('beetle')],
  [/piercer/, horror('roper', 'grey')],
  [/girtablilu/, folk({ lower: 'spider', armour: 'scale', weapon: 'spear', hair: 'long' }, { skin: '#b07848', hair: '#1a1410', coat: '#3a2a1e', armour: '#a87a3a' })],
  [/kodama/, plant('blight', 'frost')],
  [/terotricus/, plant('fungus')],
  [/hyakume/, { template: 'ooze', preset: 'mouths', options: { kind: 'mouths' } }],
  [/shining child/, { template: 'wisp' }],
  [/animate dream|seraptis/, k('spirit', 'specter')],
  [/\bowb\b|\bshae\b/, k('spirit', 'shadow')],
  [/tzitzimitl/, giant('bone', { beard: false })],
  [/bikkhasura/, k('devil', 'horned')],
  [/\baeons?\b|\b(arbiter|theletos|akhana|bythos|pleroma)\b/, { template: 'angel', options: { form: 'wheel' } }],
  [/protean|\b(voidworm|naunet|imentesh|keketar)\b/, beast('storm-serpent', 'dusk')],
  [/nightgaunt/, k('devil', 'bone')],
  [/cambion/, k('demon', 'succubus')]
]

/** The look a monster's name asks for, if it is one of these. */
export function namedLook(name: string): NamedLook | null {
  const n = name.toLowerCase()
  const hit = NAMED.find(([re]) => re.test(n))
  if (!hit) return null
  return typeof hit[1] === 'function' ? hit[1](n) : hit[1]
}
