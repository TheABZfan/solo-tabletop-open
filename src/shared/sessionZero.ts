import { z } from 'zod'
import type { Family } from './gameSystems'

/**
 * The session zero form a new campaign opens with: its questions, the answers as kept in campaign.json "sessionZero",
 * and what the GM is told. The answers that hold for the whole campaign (tone, mix, limits...) become a section of the
 * GM's instructions; all of them go into session-zero.md, which the GM reads as it starts. No Node, no DOM.
 */

export type Step = 'you' | 'world' | 'tone' | 'mix' | 'story' | 'character' | 'rules' | 'limits' | 'check'
export const STEPS: { key: Step; label: string }[] = [
  { key: 'you', label: 'You at the table' },
  { key: 'world', label: 'The world' },
  { key: 'tone', label: 'Tone' },
  { key: 'mix', label: 'The mix' },
  { key: 'story', label: 'The story' },
  { key: 'character', label: 'Your character' },
  { key: 'rules', label: 'House rules' },
  { key: 'limits', label: 'Limits' },
  { key: 'check', label: 'Check and send' }
]
/** The pages for changing the answers later: only what stays in the GM's instructions. */
export const LATER_STEPS: Step[] = ['you', 'tone', 'mix', 'story', 'limits']

export interface Choice {
  key: string
  label: string
  help?: string
  family?: Family
}
export interface Question {
  key: string
  step: Step
  /** Its name on the check page and in what the GM reads. */
  label: string
  ask: string
  choices: Choice[]
  /** Several answers fit. */
  many?: boolean
  family?: Family
  placeholder?: string
  /** A big box for their own words. */
  long?: boolean
  /** How the GM keeps to it for the whole campaign; without it the answer matters at the start only. */
  stands?: string
}

const c = (key: string, label: string, help?: string, family?: Family): Choice => ({ key, label, help, family })

export const QUESTIONS: Question[] = [
  {
    key: 'xp',
    step: 'you',
    label: 'Experience',
    ask: 'How well do you know this game?',
    choices: [c('beginner', 'Beginner', 'New to it, or only a game or two'), c('intermediate', 'Intermediate', 'I know the basics and look things up'), c('expert', 'Expert', 'I know the rules well')],
    stands: 'Pitch rules talk at this level.'
  },
  {
    key: 'help',
    step: 'you',
    label: 'Rules help',
    ask: 'How much should the GM explain the rules as you play?',
    choices: [c('walk', 'Walk me through it', 'What my options are and why'), c('remind', 'Short reminders', 'When a rule first comes up'), c('ask', 'Only if I ask', 'Get on with the story')],
    stands: 'Explain that much, no more.'
  },
  {
    key: 'pace',
    step: 'you',
    label: 'Pace',
    ask: 'How fast should scenes move?',
    choices: [c('slow', 'Slowly', 'One moment at a time, plenty of room to talk'), c('steady', 'Steadily', 'Skip the quiet parts'), c('brisk', 'Briskly', 'Straight to the next decision')],
    stands: 'This decides how much one reply covers. Never decide for their character at any pace.'
  },
  {
    key: 'worldok',
    step: 'world',
    label: 'World',
    ask: 'Is that okay?',
    choices: [c('yes', 'Yes, play here'), c('other', 'Pick another world'), c('none', 'No, something else')]
  },
  {
    key: 'world',
    step: 'world',
    label: 'World',
    ask: 'Which world are you playing in?',
    choices: [
      c('have', 'One I already have', 'Pick it from your Worlds folder'),
      c('make', 'Make one for me', 'The GM builds it from your answers'),
      c('together', 'Build it together', 'You trade ideas in the chat'),
      c('published', 'A published setting', 'Name it below')
    ],
    placeholder: 'Anything you already know you want in it…'
  },
  {
    key: 'where',
    step: 'world',
    label: 'Starting place',
    ask: 'Where should it begin?',
    choices: [c('surprise', 'Surprise me', 'The GM picks a good place'), c('offer', 'Offer me a few places', 'Choose in the chat'), c('mine', 'I have a place in mind', 'Say where below')],
    placeholder: 'A city, a region, a year, or a kind of place…'
  },
  {
    key: 'tone',
    step: 'tone',
    label: 'Tone',
    ask: 'What should it feel like?',
    many: true,
    choices: [
      c('dungeons', 'Dungeon delving'),
      c('monsters', 'Classic monster hunting'),
      c('heroic', 'Heroic high fantasy'),
      c('low', 'Low fantasy'),
      c('dark', 'Dark and gritty'),
      c('light', 'Light-hearted and whimsical'),
      c('horror', 'Horror'),
      c('intrigue', 'Political intrigue'),
      c('mystery', 'Mystery'),
      c('swashbuckling', 'Swashbuckling adventure'),
      c('war', 'War and battle'),
      c('survival', 'Wilderness survival'),
      c('heists', 'Heists and crime'),
      c('epic', 'Epic, world-shaking'),
      c('small', 'Small and personal'),
      c('fairy', 'Fairy tale'),
      c('sailing', 'Sailing and exploration'),
      c('comedy', 'Comedy')
    ],
    placeholder: 'Or describe it: a book, film or game it should feel like, or what you want less of…',
    stands: 'Quests, places, people and scenes should fit it.'
  },
  {
    key: 'fights',
    step: 'mix',
    label: 'Battles',
    ask: 'How often should a proper battle come?',
    choices: [c('often', 'Often', 'Several in a long session'), c('one', 'About one a session'), c('story', 'Only when the story calls for it')],
    stands: 'This is the fight frequency your other instructions ask about.'
  },
  {
    key: 'danger',
    step: 'mix',
    label: 'Danger',
    ask: 'How dangerous is it?',
    choices: [c('forgiving', 'Forgiving', 'Defeat has a cost, but you live'), c('fair', 'Fair', 'You can die if things go badly'), c('deadly', 'Deadly', 'Death is close, and it stays')],
    stands: 'It sets what defeat costs and how hard ordinary fights hit. Bosses stay hard.'
  },
  {
    key: 'length',
    step: 'story',
    label: 'Length',
    ask: 'How long should it run?',
    choices: [c('evening', 'One evening'), c('short', 'A short campaign', 'A handful of sessions'), c('long', 'A long campaign', 'Months, with room to grow'), c('open', 'See where it goes')],
    stands: 'Size the threats and the main plot to fit.'
  },
  {
    key: 'shape',
    step: 'story',
    label: 'Story',
    ask: 'Who leads the story?',
    choices: [c('plot', 'A strong main plot', 'Something big is coming and finds you'), c('open', 'An open world', 'You wander and choose your own aims'), c('both', 'A bit of both')],
    stands: 'It says how hard the main plot pulls.'
  },
  {
    key: 'company',
    step: 'story',
    label: 'Companions',
    ask: 'Do you want companions?',
    choices: [c('none', 'Just me'), c('one', 'One companion'), c('party', 'A small party', 'Two or three'), c('meet', 'Let me meet them', 'They join through the story')],
    placeholder: 'What kind of people you would like along…'
  },
  {
    key: 'idea',
    step: 'character',
    label: 'Character',
    ask: 'Do you have a character in mind?',
    choices: [c('yes', 'Yes', 'Tell the GM a little below'), c('rough', 'A rough idea', 'A class, a look, a feeling'), c('no', 'Not yet', 'Start from nothing')],
    placeholder: 'A short description is plenty. The GM asks for the rest in the chat.',
    long: true
  },
  {
    key: 'guide',
    step: 'character',
    label: 'Help making them',
    ask: 'How much help do you want making them?',
    choices: [c('build', 'Build it for me', 'You check the finished sheet'), c('guide', 'Guide me through it', 'Two or three suggestions at each choice'), c('self', 'I’ll build it myself', 'The GM checks it and fills gaps')]
  },
  {
    key: 'level',
    step: 'character',
    label: 'Starting level',
    ask: 'What level do you start at?',
    choices: [c('1', 'Level 1'), c('3', 'Level 3', 'Your subclass from the start', 'dnd5e'), c('3', 'Level 3', undefined, 'pf2e'), c('5', 'Level 5'), c('other', 'Another level', 'Write it below')],
    placeholder: 'Or a level and a reason: “10, a retired soldier”'
  },
  {
    key: 'variants',
    step: 'rules',
    label: 'Optional rules',
    ask: 'Optional rules for building characters',
    many: true,
    family: 'pf2e',
    choices: [
      c('archetype', 'Free Archetype', 'An extra archetype feat at every even level'),
      c('abp', 'Automatic Bonus Progression', 'No need for +1 weapons and armour to keep up'),
      c('paragon', 'Ancestry paragon', 'More ancestry feats')
    ],
    stands: 'Use these optional rules when characters are built and level up.'
  }
]

/** What the four sliders share out, always 100 together. */
export const MIX = ['Roleplay', 'Exploration', 'Combat', 'Puzzles and mystery'] as const
export const MIX_START = [35, 25, 25, 15]

/** Moving one slider: the others keep their proportions and the four still make 100. */
export function moveMix(mix: number[], at: number, to: number): number[] {
  const v = Math.max(0, Math.min(100, Math.round(to)))
  const rest = mix.reduce((a, x, i) => (i === at ? a : a + x), 0)
  const next = mix.map((x, i) => (i === at ? v : Math.floor(rest ? ((100 - v) * x) / rest : (100 - v) / (mix.length - 1))))
  // What rounding left over goes to the biggest of the others.
  const big = next.map((_, i) => i).filter((i) => i !== at).sort((a, b) => next[b] - next[a])[0]
  next[big] += 100 - next.reduce((a, x) => a + x, 0)
  return next
}

export type Limit = 'fine' | 'off' | 'never'
/** Common subjects to rule out. `start`: how it stands until they change it. */
export const LIMITS: { key: string; label: string; start: Limit }[] = [
  { key: 'romance', label: 'Romance scenes', start: 'fine' },
  { key: 'sex', label: 'Sexual content', start: 'fine' },
  { key: 'gore', label: 'Graphic violence and gore', start: 'fine' },
  { key: 'torture', label: 'Torture', start: 'fine' },
  { key: 'sexualViolence', label: 'Sexual violence', start: 'never' },
  { key: 'racism', label: 'Racism and bigotry', start: 'fine' },
  { key: 'slavery', label: 'Slavery', start: 'fine' },
  { key: 'children', label: 'Harm to children', start: 'fine' },
  { key: 'animals', label: 'Harm to animals', start: 'fine' },
  { key: 'suicide', label: 'Suicide and self-harm', start: 'fine' },
  { key: 'abuse', label: 'Domestic abuse', start: 'fine' },
  { key: 'drugs', label: 'Drugs and addiction', start: 'fine' },
  { key: 'bodyHorror', label: 'Body horror', start: 'fine' },
  { key: 'spiders', label: 'Spiders and insects', start: 'fine' },
  { key: 'control', label: 'Losing control of your character', start: 'fine' },
  { key: 'swearing', label: 'Heavy swearing', start: 'fine' }
]
/** The settings a subject offers: one that starts at "never" can be put off screen, but not on show. */
export const limitChoices = (start: Limit): Limit[] => (start === 'never' ? ['off', 'never'] : ['fine', 'off', 'never'])

export const TEXT_MAX = 1500

export interface Answers {
  /** Question key to the choices picked. */
  pick: Record<string, string[]>
  /** Question key to their own words. */
  text: Record<string, string>
  /** The world picked on the form (a folder in their Worlds folder). */
  world?: string
  /** Missing: they left the sliders alone. */
  mix?: number[]
  /** Missing: they never looked at the limits, so nothing is settled. */
  limits?: Record<string, Limit>
  limitsText?: string
}

/** open: waiting to be filled in. later: they closed it. sent: the GM has the answers. talk: they skipped it for the chat. */
export type SessionZeroState = 'open' | 'later' | 'sent' | 'talk'
export interface SessionZero {
  state: SessionZeroState
  answers: Answers
}
/** campaign.json "sessionZero": kept loosely, so a slip in it never stops a campaign from opening (cleanSessionZero reads it). */
export const SessionZeroFileSchema = z.object({ state: z.string().max(20), answers: z.unknown() })

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const words = (v: unknown): string => (typeof v === 'string' ? v.slice(0, TEXT_MAX) : '')

/** Answers from the window or a file, with anything that isn't a real answer left out. */
export function cleanAnswers(raw: unknown): Answers {
  const r = obj(raw)
  const out: Answers = { pick: {}, text: {} }
  for (const q of QUESTIONS) {
    const p = obj(r.pick)[q.key]
    const picked = Array.isArray(p) ? q.choices.map((x) => x.key).filter((k, i, all) => p.includes(k) && all.indexOf(k) === i) : []
    if (picked.length) out.pick[q.key] = q.many ? picked : picked.slice(0, 1)
    const t = words(obj(r.text)[q.key])
    if (t.trim()) out.text[q.key] = t
  }
  if (typeof r.world === 'string' && r.world.trim() && r.world.length <= 120) out.world = r.world
  if (Array.isArray(r.mix) && r.mix.length === MIX.length && r.mix.every((n) => Number.isInteger(n) && n >= 0 && n <= 100) && r.mix.reduce((a: number, n: number) => a + n, 0) === 100) out.mix = r.mix as number[]
  if (r.limits && typeof r.limits === 'object') {
    const l = obj(r.limits)
    out.limits = Object.fromEntries(LIMITS.map((x) => [x.key, limitChoices(x.start).find((v) => v === l[x.key]) ?? x.start]))
  }
  const lt = words(r.limitsText)
  if (lt.trim()) out.limitsText = lt
  return out
}

export function cleanSessionZero(raw: unknown): SessionZero | null {
  const r = obj(raw)
  const state = (['open', 'later', 'sent', 'talk'] as const).find((s) => s === r.state)
  return state ? { state, answers: cleanAnswers(r.answers) } : null
}

/** What carries over to their next campaign: who they are at the table doesn't change with the story. */
export interface Remembered {
  /** Experience, by game family. */
  xp?: Partial<Record<Family, { pick?: string[]; text?: string }>>
  help?: { pick?: string[]; text?: string }
  limits?: Record<string, Limit>
  limitsText?: string
}

export function remember(was: Remembered | undefined, a: Answers, family: Family): Remembered {
  const one = (k: string): { pick?: string[]; text?: string } => ({ ...(a.pick[k] ? { pick: a.pick[k] } : {}), ...(a.text[k] ? { text: a.text[k] } : {}) })
  const some = (k: string): boolean => !!(a.pick[k] || a.text[k])
  return {
    ...was,
    ...(some('xp') ? { xp: { ...was?.xp, [family]: one('xp') } } : {}),
    ...(some('help') ? { help: one('help') } : {}),
    ...(a.limits ? { limits: a.limits, limitsText: a.limitsText ?? '' } : {})
  }
}

/** The form as a new campaign starts it, with what is remembered filled in. */
export function startingAnswers(r: Remembered | undefined, family: Family): Answers {
  const xp = r?.xp?.[family]
  return cleanAnswers({
    pick: { xp: xp?.pick, help: r?.help?.pick },
    text: { xp: xp?.text, help: r?.help?.text },
    limits: r?.limits,
    limitsText: r?.limitsText
  })
}

/** The questions this game asks. */
export const questionsFor = (family: Family): Question[] => QUESTIONS.filter((q) => !q.family || q.family === family)
export const choicesFor = (q: Question, family: Family): Choice[] => q.choices.filter((x) => !x.family || x.family === family)

/** An answer in words: the choices, then what they wrote. Empty: not answered. */
export function answerText(a: Answers, key: string, family: Family): string {
  const q = QUESTIONS.find((x) => x.key === key)
  if (!q) return ''
  const picked = choicesFor(q, family)
    .filter((x) => a.pick[key]?.includes(x.key))
    .map((x) => x.label)
    .join(', ')
  const own = (a.text[key] ?? '').replace(/\s+/g, ' ').trim()
  return [picked, own && (picked ? `“${own}”` : own)].filter(Boolean).join('. ')
}

export const mixText = (a: Answers): string => (a.mix ? MIX.map((m, i) => `${m} ${a.mix![i]}%`).join(', ') : '')
const limitList = (a: Answers, v: Limit): string => LIMITS.filter((l) => a.limits?.[l.key] === v).map((l) => l.label).join(', ')

/**
 * The world the campaign is to be set in once the form is sent (null: none of theirs). `linked` is the world chosen when
 * the campaign was made.
 */
export function chosenWorld(a: Answers, linked: string | null): string | null {
  const ok = a.pick.worldok?.[0]
  if (linked) return ok === 'other' ? (a.world ?? linked) : ok === 'none' ? null : linked
  return a.pick.world?.[0] === 'have' ? (a.world ?? null) : null
}

/** Is a starting place worth asking about: there is a world to start in. */
export const asksWhere = (a: Answers, linked: string | null): boolean => chosenWorld(a, linked) !== null

export interface AnswerLine {
  label: string
  value: string
  step: Step
}

/** Every answer on a line of its own, in the order of the form (empty value: not answered). House rules are the window's to add. */
export function answerLines(a: Answers, family: Family, linked: string | null): AnswerLine[] {
  const line = (key: string): AnswerLine => {
    const q = QUESTIONS.find((x) => x.key === key)!
    return { label: q.label, value: answerText(a, key, family), step: q.step }
  }
  const world = chosenWorld(a, linked)
  // A world picked when the campaign was made is only settled once they have said yes to it, or picked another.
  const ok = a.pick.worldok?.[0]
  const settled = !linked || (!!ok && (ok !== 'other' || !!a.world))
  const lines: AnswerLine[] = [line('xp'), line('help'), line('pace'), { label: 'World', value: world ? (settled ? world : '') : answerText(a, 'world', family), step: 'world' }]
  if (world) lines.push(line('where'))
  lines.push(line('tone'), { label: 'Mix', value: mixText(a), step: 'mix' }, line('fights'), line('danger'), line('length'), line('shape'), line('company'), line('idea'), line('guide'), line('level'))
  if (family === 'pf2e') lines.push(line('variants'))
  if (a.limits) lines.push({ label: 'Never', value: limitList(a, 'never') || 'Nothing', step: 'limits' }, { label: 'Off screen', value: limitList(a, 'off') || 'Nothing', step: 'limits' })
  else lines.push({ label: 'Limits', value: '', step: 'limits' })
  if (a.limitsText?.trim()) lines.push({ label: 'Other limits', value: a.limitsText.replace(/\s+/g, ' ').trim(), step: 'limits' })
  return lines
}

/** Their limits as instructions; for the GM and the AI player alike. Empty when they set none. */
export function limitLines(raw: unknown): string[] {
  const a = cleanSessionZero(raw)
  if (a?.state !== 'sent') return []
  const never = limitList(a.answers, 'never')
  const off = limitList(a.answers, 'off')
  const own = a.answers.limitsText?.replace(/\s+/g, ' ').trim()
  return [
    ...(never ? [`- **Never in this game:** ${never}. Not shown, not hinted at, not in anyone's past, and not in names, pictures or rumours.`] : []),
    ...(off ? [`- **Off screen:** ${off}. It can exist in the world, but cut away before it is shown and never describe it.`] : []),
    ...(own ? [`- **Also, in their words:** ${own}`] : [])
  ]
}

/** The section of the GM's instructions with what holds for the whole campaign; null until the form is sent. */
export function sessionZeroText(raw: unknown, family: Family): string | null {
  const s = cleanSessionZero(raw)
  if (s?.state !== 'sent') return null
  const a = s.answers
  const limits = limitLines(raw)
  const lines = questionsFor(family).flatMap((q) => {
    const v = q.stands ? answerText(a, q.key, family) : ''
    return v ? [`- **${q.label}:** ${v}${/[.?!”]$/.test(v) ? '' : '.'} ${q.stands}`] : []
  })
  if (a.mix) lines.push(`- **The mix they want:** ${mixText(a)}. A share over several sessions, not of every scene.`)
  if (!lines.length && !limits.length) return null
  return [
    '### What the player chose at session zero',
    '',
    'Their answers on the app\'s form, for the whole campaign. They win over your usual habits (pace, how often fights come) and over an older',
    'campaign note on the same point. They can change them in the Campaigns window.',
    '',
    ...(limits.length ? ['Their limits come before everything else, the story, the dice and the books included. Keep to them without mentioning them:', '', ...limits, ''] : []),
    ...lines
  ]
    .join('\n')
    .trimEnd()
}

/** session-zero.md: the whole form, for the GM to start from. */
export function sessionZeroFile(a: Answers, o: { family: Family; linked: string | null; system: string; campaign: string }): string {
  const lines = answerLines(a, o.family, o.linked)
  const open = lines.filter((l) => !l.value).map((l) => l.label.toLowerCase())
  return [
    `# Session zero: ${o.campaign}`,
    '',
    `The player's answers on the app's form, for ${o.system}. Their own words are in quotation marks or stand alone.`,
    '',
    ...lines.filter((l) => l.value).map((l) => `- **${l.label}:** ${l.value}`),
    '- **House rules and options:** set by the app; the ones that are on are in your instructions.',
    '',
    open.length ? `Not answered, so ask about these when they come up: ${open.join(', ')}.` : 'They answered everything.',
    ''
  ].join('\n')
}

/** What the window needs to show the form. */
export interface SessionZeroView {
  state: SessionZeroState | null
  answers: Answers
  /** Something was filled in from their last campaign. */
  remembered: boolean
  family: Family
  system: string
  campaign: string
  /** The world chosen when the campaign was made. */
  linked: string | null
  worlds: string[]
}

/** The first message to a GM that starts with the form. "start-up routine" also keeps the app's own catch-up note away. */
export const FORM_PROMPT =
  '((Session zero, from the app: the player filled in the form. Read session-zero.md in the campaign folder and gm_guide topic session-zero, then carry on from their answers. ' +
  'Do not ask again what they have settled. This is a new campaign, so skip the start-up routine.))'
export const TALK_PROMPT =
  '((Session zero, from the app: the player skipped the form and would rather talk. Read gm_guide topic session-zero and begin with your first questions. ' +
  'This is a new campaign, so skip the start-up routine.))'
