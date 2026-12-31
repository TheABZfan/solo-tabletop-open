import { z } from 'zod'
import { IPA_OPEN, IPA_CLOSE } from './pronunciations'

/**
 * Look-alike words (heteronyms): one spelling, two sounds, picked by meaning. "Made of lead" is "led",
 * "lead them home" is "leed". The narrator's engine (espeak under Kokoro) always picks one sound, so the
 * app decides: first a sound the GM marked on the line, then a choice the player clicked for that line, then a
 * guess from the nearby words. Only the spoken audio changes, never the text on screen.
 */

export interface Reading {
  /** How it sounds, spelled out (what the GM and the player pick by): "led". */
  say: string
  /** What it means here: "the metal". */
  means: string
  /** Exact sounds for the engine. */
  ipa: string
}

/** What part of speech a word is in its sentence, from a tagger (main process: src/main/wordTags.ts). */
export interface WordTag {
  pos: 'noun' | 'verb' | 'adj' | 'adv' | 'other'
  /** A past-tense or participle verb ("she read", "had wound"). */
  past: boolean
}
/** Tags every word of a text, given in order (undefined where it can't tell). */
export type WordTagger = (text: string, words: string[]) => (WordTag | undefined)[]

interface Ctx {
  /** Words before and after in the same clause (lower case, no punctuation crossed), nearest first. */
  prev: string[]
  next: string[]
  /** Every word of the sentence (lower case). */
  sentence: string[]
  /** The word starts its sentence. */
  first: boolean
  /** Its part of speech in the sentence, when a tagger was given, and the word before's. */
  tag?: WordTag
  prevTag?: WordTag
}

/** For each part of speech, the reading it means, or 'rules' to look closer at the nearby words. */
type ByTag = Partial<Record<WordTag['pos'] | 'past', 'a' | 'b' | 'rules'>>

interface Heteronym {
  /** Spellings this entry covers (lower case). */
  words: string[]
  a: Reading
  b: Reading
  /** Which reading the nearby words point to; null leaves it to the engine. */
  guess(c: Ctx): 'a' | 'b' | null
  /** Which reading each part of speech means (checked before the nearby-word rules). */
  byTag?: ByTag
}

const set = (s: string): Set<string> => new Set(s.split(/\s+/).filter(Boolean))

/** Words that make what follows a verb: "will lead", "to read", "don't tear". */
const MODAL = set(
  "to will would can could shall should may might must 'll i'll you'll he'll she'll we'll they'll it'll don't doesn't didn't won't can't cannot couldn't wouldn't shouldn't mustn't let let's please do does did never"
)
/** Words that make what follows a noun: "the lead", "his bow". */
const DET = set('the a an this that these those his her their my your our its some any no every each whose one another such')
const SUBJ = set('i you he she it we they who which that one someone something')
const SUBJ3 = set('he she it who which that one someone something')
const HAVE_BE = set("had has have 've 'd having was were been being is are be am 's 're 'm")
const OBJ = set('the a an it them him her his their its my your our me us you this that these those every everything something one')

const p0 = (c: Ctx): string => c.prev[0] ?? ''
const n0 = (c: Ctx): string => c.next[0] ?? ''
const isModal = (c: Ctx): boolean => MODAL.has(p0(c))
const afterDet = (c: Ctx, adjectives = ''): boolean => DET.has(p0(c)) || (adjectives ? set(adjectives).has(p0(c)) : false)
/** Some other verb in the sentence is plainly past: "was", "said", "-ed". */
const pastSentence = (c: Ctx): boolean =>
  c.sentence.some((w) => set('was were had said did took went came saw told knew found gave made thought felt stood sat began').has(w) || (/ed$/.test(w) && w.length > 4))

/** Noun/verb pairs that differ by stress (OBject / obJECT): only marked when the words around say so plainly. */
function stressPair(word: string, noun: string, verb: string, nounMeans: string, verbMeans: string, verbAfter = ''): Heteronym {
  const after = set(verbAfter)
  return {
    words: [word],
    a: { say: noun, means: nounMeans, ipa: '' },
    b: { say: verb, means: verbMeans, ipa: '' },
    byTag: { noun: 'a', adj: 'a', verb: 'b' },
    guess: (c) => {
      if (afterDet(c)) return 'a'
      if (isModal(c) || (SUBJ.has(p0(c)) && !DET.has(p0(c))) || after.has(n0(c))) return 'b'
      return null
    }
  }
}

function pair(h: Omit<Heteronym, 'a' | 'b'> & { a: [string, string, string]; b: [string, string, string] }): Heteronym {
  const r = ([say, means, ipa]: [string, string, string]): Reading => ({ say, means, ipa })
  return { ...h, a: r(h.a), b: r(h.b) }
}

const HETERONYMS: Heteronym[] = [
  pair({
    words: ['lead'],
    a: ['led', 'the metal', 'lˈɛd'],
    b: ['leed', 'to guide, or in front', 'lˈiːd'],
    guess: (c) => {
      const metalBefore = set('of molten solid heavy cold poured cast melted sheet sheets lump lumps')
      const metalAfter = set(
        'pipe pipes shot weight weights ball balls lined sheet sheets coffin casket urn tank cistern gutter flashing ingot ingots bar bars roof roofs seal seals box soldier soldiers paint poisoning mine mines ore slug slugs pencil pencils sinker sinkers shielding casket crystal glass came cames bullet bullets plate plates foil'
      )
      if (metalBefore.has(p0(c)) || metalAfter.has(n0(c)) || metalAfter.has(n0(c).replace(/e?s$/, ''))) return 'a'
      if (p0(c) === 'with' && set('lined filled weighted heavy plated coated sealed').has(c.prev[1] ?? '')) return 'a'
      if (p0(c) === 'in' && set('cast sealed wrapped encased').has(c.prev[1] ?? '')) return 'a'
      return 'b'
    }
  }),
  pair({
    words: ['read'],
    a: ['red', 'already read, in the past', 'ɹˈɛd'],
    b: ['reed', 'to read, now', 'ɹˈiːd'],
    guess: (c) => {
      const w = p0(c)
      if (HAVE_BE.has(c.prev[1] ?? '') && set('never already just not ever once also all often rarely seldom been').has(w)) return 'a'
      if (isModal(c) || c.first) return 'b'
      if (HAVE_BE.has(w) || set('well widely already once just badly misread').has(w)) return 'a'
      if (!w) return 'b'
      // "I/you/we/they read", "the guards read", "and read": tense from the rest of the sentence.
      if (set('i you we they and then or but also both all who which that few many some people men women never').has(w) || /s$/.test(w)) return pastSentence(c) ? 'a' : 'b'
      // He, she, a name, "the guard": now would be "reads", so it's the past.
      return 'a'
    }
  }),
  pair({
    words: ['wind'],
    a: ['wind', 'moving air', 'wˈɪnd'],
    b: ['wined', 'to turn or twist', 'wˈaɪnd'],
    guess: (c) => {
      if (afterDet(c, 'cold bitter north south east west sea fresh warm biting howling icy strong high light gentle chill harsh hot dry ill')) return 'a'
      if (isModal(c)) return 'b'
      if (set('up down around round it them the his her their its my your our a back').has(n0(c))) return 'b'
      return 'a'
    }
  }),
  pair({
    words: ['winds'],
    a: ['winds', 'moving air', 'wˈɪndz'],
    b: ['wynds', 'turns or twists', 'wˈaɪndz'],
    guess: (c) => {
      if (afterDet(c, 'cold bitter north south east west sea fresh warm biting howling icy strong high light gentle trade four')) return 'a'
      if (SUBJ3.has(p0(c)) || set('road path river stream trail track lane street stair stairs staircase corridor passage tunnel line').has(p0(c))) return 'b'
      if (set('through around round up down along past toward towards back between into away its his her their the').has(n0(c))) return 'b'
      return 'a'
    }
  }),
  pair({
    words: ['wound'],
    a: ['woond', 'an injury', 'wˈuːnd'],
    b: ['wowned', 'turned or twisted', 'wˈaʊnd'],
    guess: (c) => {
      if (afterDet(c, 'deep open fresh old mortal gaping festering bleeding grievous terrible nasty shallow flesh stab sword arrow bite head chest neck')) return 'a'
      const turned = set('up down around round through along its his her their the a tight tightly back about between into itself himself herself themselves')
      if (turned.has(n0(c)) && !set('to').has(p0(c))) {
        if (SUBJ.has(p0(c)) || HAVE_BE.has(p0(c)) || set('road path river stream trail track lane stair stairs staircase corridor passage tunnel and then').has(p0(c))) return 'b'
      }
      return 'a'
    }
  }),
  pair({
    words: ['tear'],
    a: ['teer', 'from crying', 'tˈiə'],
    b: ['tair', 'to rip', 'tˈeə'],
    guess: (c) => {
      if (afterDet(c, 'single lone fat hot silent stray solitary')) return 'a'
      if (isModal(c)) return 'b'
      if (set('apart up down open off through into out away at it them the his her their its free loose').has(n0(c)) && !set('a').has(p0(c))) return 'b'
      return 'a'
    }
  }),
  pair({
    words: ['tears'],
    a: ['teers', 'from crying', 'tˈiəz'],
    b: ['tairs', 'rips', 'tˈeəz'],
    guess: (c) => {
      if (afterDet(c, 'hot silent bitter fresh happy angry no')) return 'a'
      if (set('in to into').has(p0(c)) && !SUBJ3.has(c.prev[1] ?? '')) return 'a'
      if (SUBJ3.has(p0(c)) && set('apart up down open off through into out away at it them the his her their its free loose').has(n0(c))) return 'b'
      if (set('apart open off loose free').has(n0(c))) return 'b'
      return 'a'
    }
  }),
  pair({
    words: ['bow'],
    a: ['boh', 'for arrows, or a ribbon', 'bˈəʊ'],
    b: ['bough', 'to bend low, or a ship’s front', 'bˈaʊ'],
    guess: (c) => {
      const bendBefore = set('deep low slight polite curt stiff small courtly formal mocking quick little shallow graceful elaborate sweeping theatrical respectful awkward brief exaggerated')
      if (bendBefore.has(p0(c))) return 'b'
      if (p0(c) === 'a' && set('take took takes taking give gave gives giving sketch sketched sketches offer offered offers make made makes swept sweep').has(c.prev[1] ?? '')) return 'b'
      if (isModal(c)) return 'b'
      if (n0(c) === 'of' || set("ship's ship’s").has(p0(c))) return 'b'
      if (set('to down before low deeply slightly politely respectfully stiffly curtly his her their its my your our').has(n0(c)) && !DET.has(p0(c))) return 'b'
      return 'a'
    }
  }),
  pair({
    words: ['bows'],
    a: ['bohs', 'for arrows, or ribbons', 'bˈəʊz'],
    b: ['boughs', 'bends low', 'bˈaʊz'],
    guess: (c) => {
      if (afterDet(c, 'long short crossbows')) return 'a'
      if (SUBJ3.has(p0(c)) || set('to down before low deeply slightly politely respectfully stiffly curtly his her their its').has(n0(c))) return 'b'
      return 'a'
    }
  }),
  pair({
    words: ['close'],
    a: ['cloce', 'near', 'klˈəʊs'],
    b: ['cloze', 'to shut, or the end', 'klˈəʊz'],
    guess: (c) => {
      const near = set('very so too come came comes coming stay stayed stays stand stood draw drew draws drawn get got keep kept hold held worn wore pressed packed huddled sat sit quite is was were are be been being am uncomfortably dangerously fairly pretty perilously')
      if (near.has(p0(c))) return 'a'
      if (DET.has(p0(c)) && n0(c) === 'of') return 'b'
      if (isModal(c)) return 'b'
      if (set('the a an it them his her their your my our its this that these those ranks in off around over').has(n0(c))) return 'b'
      return 'a'
    }
  }),
  pair({
    words: ['live'],
    a: ['liv', 'to be alive, to dwell', 'lˈɪv'],
    b: ['lyve', 'alive, or burning', 'lˈaɪv'],
    guess: (c) => {
      if (set('a an').has(p0(c))) return 'b'
      if (set('wire wires coal coals bait ammunition round rounds shell shells music prey animal animals creature creatures audience specimen specimens steel grenade embers ember cargo').has(n0(c))) return 'b'
      return 'a'
    }
  }),
  pair({
    words: ['lives'],
    a: ['lyves', 'more than one life', 'lˈaɪvz'],
    b: ['livs', 'dwells, is alive', 'lˈɪvz'],
    guess: (c) => {
      if (afterDet(c, 'many nine two three four several countless innocent our their whose own long short')) return 'a'
      if (SUBJ3.has(p0(c)) || set('still now also only nobody everyone anyone somebody else alone').has(p0(c))) return 'b'
      if (set('in at on here there near by alone with under beneath among within inside nearby off out beyond').has(n0(c)) && !DET.has(p0(c))) return 'b'
      return 'a'
    }
  }),
  pair({
    words: ['row', 'rows'],
    a: ['roe', 'a line, or to use oars', 'ɹˈəʊ'],
    b: ['rao', 'a loud argument', 'ɹˈaʊ'],
    guess: (c) => {
      if (n0(c) === 'of') return 'a'
      if (set('blazing almighty flaming bitter terrible furious huge big family screaming shouting').has(p0(c))) return 'b'
      if (set('a the').has(p0(c)) && set('had have has having start started starts cause caused causing pick picked kick kicked').has(c.prev[1] ?? '')) return 'b'
      if (set('a the').has(p0(c)) && set('broke erupted erupts breaks about between brewing').has(n0(c))) return 'b'
      return 'a'
    }
  }),
  pair({
    words: ['dove'],
    a: ['duv', 'the bird', 'dˈʌv'],
    b: ['dohv', 'jumped head first', 'dˈəʊv'],
    guess: (c) => {
      if (afterDet(c, 'white grey gray mourning turtle rock little')) return 'a'
      if (SUBJ.has(p0(c)) || set('then and quickly suddenly instinctively also both all').has(p0(c))) return 'b'
      if (set('into in for under off down behind aside out through toward towards at beneath over after forward low back clear away headfirst deep onto').has(n0(c))) return 'b'
      return 'a'
    }
  }),
  pair({
    words: ['does'],
    a: ['duz', 'as in “does it?”', 'dˈʌz'],
    b: ['doze', 'female deer', 'dˈəʊz'],
    guess: (c) => {
      if (set('two three four five six several few many some wild young white grazing').has(p0(c))) return 'b'
      if (p0(c) === 'and' && set('bucks stags harts').has(c.prev[1] ?? '')) return 'b'
      if (p0(c) === 'the' && set('grazed graze grazing and bolted fled ran scattered of startled lifted raised').has(n0(c))) return 'b'
      return 'a'
    }
  }),
  pair({
    words: ['minute'],
    a: ['minnit', 'sixty seconds', 'mˈɪnɪt'],
    b: ['my-newt', 'tiny', 'maɪnjˈuːt'],
    guess: (c) => {
      if (set('most very so too').has(p0(c))) return 'b'
      if (
        set(
          'detail details amount amounts quantity quantities crack cracks particle particles speck specks trace traces difference differences change changes fraction hole holes insect insects flaw flaws grain grains scratch scratches adjustment adjustments movement movements tremor tremors gap gaps'
        ).has(n0(c))
      )
        return 'b'
      return 'a'
    }
  }),
  pair({
    words: ['desert'],
    a: ['dezzert', 'sand and dunes', 'dˈɛzət'],
    b: ['dizzurt', 'to abandon', 'dɪzˈɜːt'],
    guess: (c) => {
      if (afterDet(c, 'open endless burning deep vast great salt red')) return 'a'
      if (isModal(c) || set('me us him her them you his their our your its').has(n0(c))) return 'b'
      return 'a'
    }
  }),
  pair({
    words: ['deserts'],
    a: ['dezzerts', 'sandy places', 'dˈɛzəts'],
    b: ['dizzurts', 'abandons, or what one deserves', 'dɪzˈɜːts'],
    guess: (c) => {
      if (set('just due').has(p0(c)) || SUBJ3.has(p0(c))) return 'b'
      return 'a'
    }
  }),
  pair({
    words: ['refuse'],
    a: ['re-fewz', 'to say no', 'ɹɪfjˈuːz'],
    b: ['ref-yoose', 'rubbish', 'ɹˈɛfjuːs'],
    guess: (c) => {
      if (afterDet(c, 'of rotting stinking household kitchen piled')) return 'b'
      if (set('heap heaps pile piles pit pits tip').has(n0(c))) return 'b'
      return 'a'
    }
  }),
  pair({
    words: ['sow'],
    a: ['soe', 'to plant seed', 'sˈəʊ'],
    b: ['sau', 'a female pig', 'sˈaʊ'],
    guess: (c) => (afterDet(c, 'old fat great wild breeding pregnant brood') ? 'b' : 'a')
  }),
  pair({
    words: ['bass'],
    a: ['base', 'a low sound', 'bˈeɪs'],
    b: ['bas', 'the fish', 'bˈas'],
    guess: (c) =>
      set('sea striped largemouth smallmouth river caught fat').has(p0(c)) || set('fishing fish boat lure').has(n0(c)) ? 'b' : 'a'
  }),
  pair({
    words: ['excuse'],
    a: ['ex-kyoos', 'a reason given', 'ɛkskjˈuːs'],
    b: ['ex-kyooz', 'to forgive or let off', 'ɛkskjˈuːz'],
    guess: (c) => {
      if (afterDet(c, 'poor good flimsy feeble lame thin')) return 'a'
      if (isModal(c) || c.first || set('me us him her them you myself yourself himself herself themselves').has(n0(c))) return 'b'
      return 'a'
    }
  }),
  pair({
    words: ['content'],
    a: ['CON-tent', 'what is inside', 'kˈɒntɛnt'],
    b: ['con-TENT', 'satisfied', 'kəntˈɛnt'],
    guess: (c) => {
      if (afterDet(c)) return 'a'
      if (set("be is was were are am seem seems seemed feel feels felt look looks looked quite perfectly more less very not 'm 're remain remains remained stay stayed sit sat lie lay").has(p0(c))) return 'b'
      if (set('to with').has(n0(c))) return 'b'
      return null
    }
  }),
  pair({
    words: ['entrance'],
    a: ['EN-trance', 'a way in', 'ˈɛntɹəns'],
    b: ['en-TRANCE', 'to enchant', 'ɪntɹˈɑːns'],
    guess: (c) => {
      if (afterDet(c, 'main front back grand hidden secret narrow wide side north south east west')) return 'a'
      if (isModal(c) || set('me us him her them you').has(n0(c))) return 'b'
      return 'a'
    }
  }),
  stressPair('object', 'OB-ject', 'ob-JECT', 'a thing', 'to disagree', 'to'),
  stressPair('present', 'PREZ-ent', 'pre-ZENT', 'a gift, or here now', 'to show or offer', 'the a an it them him himself herself themselves itself'),
  stressPair('record', 'REK-ord', 're-CORD', 'a written account', 'to write down', 'the it every everything what how'),
  stressPair('rebel', 'REB-el', 're-BELL', 'one who rises up', 'to rise up', 'against'),
  stressPair('project', 'PROJ-ect', 'pro-JECT', 'a plan', 'to throw or cast forward', ''),
  stressPair('suspect', 'SUS-pect', 'sus-PECT', 'someone suspected', 'to think it likely', 'that'),
  stressPair('protest', 'PRO-test', 'pro-TEST', 'an objection', 'to object', 'against that'),
  stressPair('conduct', 'CON-duct', 'con-DUCT', 'how one behaves', 'to lead or carry out', 'the a an'),
  stressPair('permit', 'PER-mit', 'per-MIT', 'a licence', 'to allow', 'me us him her them you it the')
]

// IPA for the stress pairs (their noun reading is what espeak says on its own).
const STRESS_IPA: Record<string, [string, string]> = {
  object: ['ˈɒbdʒɛkt', 'əbdʒˈɛkt'],
  present: ['pɹˈɛzənt', 'pɹɪzˈɛnt'],
  record: ['ɹˈɛkɔːd', 'ɹɪkˈɔːd'],
  rebel: ['ɹˈɛbəl', 'ɹɪbˈɛl'],
  project: ['pɹˈɒdʒɛkt', 'pɹədʒˈɛkt'],
  suspect: ['sˈʌspɛkt', 'səspˈɛkt'],
  protest: ['pɹˈəʊtɛst', 'pɹətˈɛst'],
  conduct: ['kˈɒndʌkt', 'kəndˈʌkt'],
  permit: ['pˈɜːmɪt', 'pəmˈɪt']
}
// What each part of speech means, word by word. 'rules': the nearby words decide (a noun "lead" can be the metal
// or the front, so "made of lead" vs "took the lead" is up to the rules).
const BY_TAG: Record<string, ByTag> = {
  lead: { verb: 'b', noun: 'rules', adj: 'rules' },
  read: { past: 'a' },
  wind: { noun: 'a', verb: 'b' },
  winds: { noun: 'a', verb: 'b' },
  wound: { noun: 'a', verb: 'b', adj: 'b' },
  tear: { verb: 'b', noun: 'rules' },
  tears: { verb: 'b', noun: 'rules' },
  bow: { verb: 'b', noun: 'rules' },
  bows: { verb: 'b', noun: 'rules' },
  close: { verb: 'b', adj: 'a', adv: 'a', noun: 'rules' },
  live: { verb: 'a', adj: 'b' },
  lives: { verb: 'b', noun: 'a' },
  row: { verb: 'a', noun: 'rules' },
  dove: { verb: 'b', noun: 'rules' },
  does: { noun: 'rules', verb: 'rules' },
  minute: { adj: 'b' },
  desert: { verb: 'b', noun: 'a', adj: 'a' },
  deserts: { verb: 'b', noun: 'rules' },
  refuse: { noun: 'b', verb: 'a' },
  sow: { noun: 'b', verb: 'a' },
  excuse: { verb: 'b', noun: 'a' },
  content: { adj: 'b', verb: 'b', noun: 'a' },
  entrance: { verb: 'b', noun: 'a' }
}
for (const h of HETERONYMS) {
  const ipa = STRESS_IPA[h.words[0]]
  if (ipa) [h.a.ipa, h.b.ipa] = ipa
  h.byTag ??= BY_TAG[h.words[0]]
}

/**
 * The nearby-word rules that are surer than any tagger (a tagger calls the bow in "a deep bow" a noun, and so it
 * is, but it is the bending one). Checked first; anything else goes by the tag, then the rules.
 */
function sureRule(h: Heteronym, c: Ctx): 'a' | 'b' | null {
  const w = h.words[0]
  if (w === 'read' && (isModal(c) || HAVE_BE.has(p0(c)))) return null
  if (w === 'tear' && set('a the').has(p0(c)) && n0(c) === 'in') return 'b'
  if (w === 'does' && set("not n't it he she they so too that this what").has(n0(c))) return 'a'
  if (w === 'live' && !set('a an the').has(p0(c)) && set('as in at on among with by near here there longest long together off out through under beside alone like apart').has(n0(c))) return 'a'
  if (w === 'live' && set('some they we i you people who men women families folk many most few all').has(p0(c))) return 'a'
  if (
    (w === 'bow' || w === 'bows') &&
    !set('arrow arrows string strung shot shoot shoots shooting crossbow quiver archer archers nocked drew draw fletcher bowyer').has(n0(c)) &&
    c.sentence.some((x) => set('boat boats ship ships barge barges keel stern deck hull punt raft sail sails oar oars coaster tiller prow mast galley').has(x)) &&
    !c.sentence.some((x) => set('arrow arrows string shot shoot crossbow quiver archer nocked fletcher').has(x))
  )
    return 'b'
  if (w === 'bow' && n0(c) === 'from' && set('short small quick slight low little').has(p0(c))) return 'b'
  if (
    w === 'wound' &&
    set('road path river stream trail track lane stair stairs staircase corridor passage tunnel').has(p0(c)) &&
    set('up down around round through along between into past back away toward towards').has(n0(c))
  )
    return 'b'
  return null
}

/**
 * The tag, mended where taggers slip: right after "the"/"a" (or "the old") a word isn't a verb, and "the X of"
 * is a noun ("the content of", "the close of day").
 */
function mendedTag(c: Ctx): WordTag | undefined {
  const t = c.tag
  if (!t) return t
  if (DET.has(p0(c)) && n0(c) === 'of') return { pos: 'noun', past: false }
  if (t.pos === 'verb' && (DET.has(p0(c)) || (c.prevTag?.pos === 'adj' && (DET.has(c.prev[1] ?? '') || /['’]s$/.test(c.prev[1] ?? ''))))) return { pos: 'noun', past: false }
  return t
}

function decideGuess(h: Heteronym, c: Ctx): 'a' | 'b' | null {
  const sure = sureRule(h, c)
  if (sure) return sure
  const t = mendedTag(c)
  if (t && h.byTag) {
    const byPast = t.pos === 'verb' && t.past ? h.byTag.past : undefined
    const pick = byPast ?? h.byTag[t.pos]
    if (pick === 'a' || pick === 'b') return pick
  }
  return h.guess(c)
}

const BY_WORD = new Map<string, Heteronym>()
for (const h of HETERONYMS) for (const w of h.words) BY_WORD.set(w, h)

/** The rows/rows readings share an entry: the plural adds /z/. */
function ipaFor(h: Heteronym, word: string, r: Reading): string {
  return h.words[0] === 'row' && word === 'rows' ? `${r.ipa}z` : r.ipa
}

/** Every look-alike word the app knows (for the GM's instructions and tests). */
export function heteronymWords(): string[] {
  return [...BY_WORD.keys()]
}

/** The two sounds of a look-alike word, or null if it isn't one. */
export function heteronymReadings(word: string): [Reading, Reading] | null {
  const h = BY_WORD.get(word.trim().toLowerCase())
  return h ? [h.a, h.b] : null
}

/**
 * A sound marked for a look-alike word in one line: by the GM (`as` is one of its spelled-out sounds, e.g. "led",
 * or any respelling) or by the player's click (`nth`: which time the word comes up in the line, from 0).
 */
export const SoundHintSchema = z.object({
  word: z.string().trim().min(1).max(40),
  as: z.string().trim().min(1).max(60),
  nth: z.number().int().min(0).max(50).optional()
})
export type SoundHint = z.infer<typeof SoundHintSchema>

const WORD_RE = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu
const CUT = /[.!?;:,—–()"“”]/

/** For a hint's `as`: one of the word's readings ("led", "the metal", "a"/"b"), or null for a plain respelling. */
function readingFor(h: Heteronym, as: string): Reading | null {
  const a = as.trim().toLowerCase().replace(/^["“']|["”']$/g, '')
  for (const r of [h.a, h.b]) if (r.say.toLowerCase() === a || r.means.toLowerCase() === a || r.ipa === a) return r
  if (a === 'a' || a === '1') return h.a
  if (a === 'b' || a === '2') return h.b
  return null
}

/** How one look-alike word in a line is said, and who decided it. */
export interface LookalikeChoice {
  word: string
  /** Which time this word comes up in the line, from 0. */
  nth: number
  /** Where it starts in the text. */
  at: number
  /** The reading used, or null when the voice is left to say it its own way. */
  reading: Reading | null
  /** A plain respelling the GM gave instead of one of the readings. */
  respelled?: string
  /** you: the player clicked it; gm: the GM marked it; guess: the app worked it out; list: the player's pronunciation list. */
  from: 'you' | 'gm' | 'guess' | 'list'
}

/**
 * How every look-alike word in a spoken line is said. The player's click for that one time wins, then the GM's mark (for
 * that word in order, the last one carrying on), then the app's guess from the sentence (the tagger's part of
 * speech, then the nearby words). `skip`: words the pronunciation list already covers (the player's choice wins).
 */
export function lookalikeChoices(text: string, hints: SoundHint[] = [], skip: Set<string> = new Set(), tagger?: WordTagger): LookalikeChoice[] {
  if (!text) return []
  const matches = [...text.matchAll(WORD_RE)]
  if (!matches.some((m) => BY_WORD.has(m[0].toLowerCase()))) return []
  const lower = matches.map((m) => m[0].toLowerCase())
  const tags = tagger ? tagger(text, matches.map((m) => m[0])) : []
  // Words in the same clause: no sentence or clause punctuation between them.
  const gap = (i: number, j: number): boolean => CUT.test(text.slice(matches[i].index! + matches[i][0].length, matches[j].index!))
  const seen = new Map<string, number>()
  const out: LookalikeChoice[] = []
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i]
    const w = lower[i]
    const h = BY_WORD.get(w)
    if (!h) continue
    const nth = seen.get(w) ?? 0
    seen.set(w, nth + 1)
    const base = { word: w, nth, at: m.index! }
    if (skip.has(w)) {
      out.push({ ...base, reading: null, from: 'list' })
      continue
    }
    // Hyphenated ("lead-lined") is left as it is.
    const before = text[m.index! - 1] ?? ''
    const after = text[m.index! + m[0].length] ?? ''
    if (/[-‐]/.test(before) || /[-‐]/.test(after)) continue
    const mine = hints.filter((x) => x.word.trim().toLowerCase() === w)
    const picked = mine.find((x) => x.nth === nth)
    const ordered = mine.filter((x) => x.nth === undefined)
    const marked = ordered.length ? ordered[Math.min(nth, ordered.length - 1)] : undefined
    const hint = picked ?? marked
    if (hint) {
      const r = readingFor(h, hint.as)
      out.push({ ...base, reading: r, ...(r ? {} : { respelled: hint.as }), from: picked ? 'you' : 'gm' })
      continue
    }
    const prev: string[] = []
    for (let j = i - 1; j >= 0 && prev.length < 3 && !gap(j, j + 1); j--) prev.push(lower[j])
    const next: string[] = []
    for (let j = i + 1; j < matches.length && next.length < 3 && !gap(j - 1, j); j++) next.push(lower[j])
    // The sentence around it.
    let s0 = i
    while (s0 > 0 && !/[.!?]/.test(text.slice(matches[s0 - 1].index! + matches[s0 - 1][0].length, matches[s0].index!))) s0--
    let s1 = i
    while (s1 < matches.length - 1 && !/[.!?]/.test(text.slice(matches[s1].index! + matches[s1][0].length, matches[s1 + 1].index!))) s1++
    const pick = decideGuess(h, { prev, next, sentence: lower.slice(s0, s1 + 1), first: s0 === i, tag: tags[i], prevTag: i > 0 && !gap(i - 1, i) ? tags[i - 1] : undefined })
    out.push({ ...base, reading: pick ? (pick === 'a' ? h.a : h.b) : null, from: 'guess' })
  }
  return out
}

/** A spoken line with every look-alike word given its sound (exact sounds, ⟦…⟧, that the engine reads as written). */
export function applyHeteronyms(text: string, hints: SoundHint[] = [], skip: Set<string> = new Set(), tagger?: WordTagger): string {
  const choices = lookalikeChoices(text, hints, skip, tagger)
  let out = ''
  let at = 0
  for (const c of choices) {
    const sound = c.respelled ?? (c.reading ? `${IPA_OPEN}${ipaFor(BY_WORD.get(c.word)!, c.word, c.reading)}${IPA_CLOSE}` : null)
    if (sound === null) continue
    out += text.slice(at, c.at) + sound
    at = c.at + c.word.length
  }
  return out + text.slice(at)
}

/** Which time a word comes up in a line (from 0), counting only up to character `upTo` (the clicked one). */
export function occurrenceAt(text: string, word: string, upTo: number): number {
  const w = word.toLowerCase()
  let n = 0
  for (const m of text.matchAll(WORD_RE)) {
    if (m.index! >= upTo) break
    if (m[0].toLowerCase() === w) n++
  }
  return n
}

/** The look-alike list for the GM's instructions: word: "say" (means) or "say" (means). */
export function heteronymGuideLines(): string[] {
  return HETERONYMS.map((h) => `${h.words.join('/')}: "${h.a.say}" (${h.a.means}) or "${h.b.say}" (${h.b.means})`)
}
