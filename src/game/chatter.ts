// Ce que dit le pet, dans une petite bulle au-dessus de sa tête. Module PUR : on lui donne ce qui
// se passe, il choisit une phrase ou se tait. Il parle peu (une phrase au hasard toutes les 20 min
// au plus) et jamais pendant une longue concentration, sauf pour proposer une pause.
// Police pixel 3×5 : textes courts, deux lignes de 14 signes au plus.

export const LINE_MAX = 14
const MIN = 60_000

export type Cue = 'commit' | 'build-failed' | 'build-passed' | 'bloom' | 'harvest' | 'overtaken' | 'petted' | 'hello'

const LINES: Record<Cue | 'break' | 'streak' | 'late' | 'idle' | 'coding', readonly string[]> = {
  commit: ['Nice commit!', 'Shipped!', 'Clean work!', 'Into history it goes'],
  'build-failed': ['Uh oh...', 'It was the cache', 'We can fix it!'],
  'build-passed': ['All green!', 'It works!'],
  bloom: ['A flower bloomed!', 'Come see the garden'],
  harvest: ['Smells nice!', 'So pretty!'],
  overtaken: ['We got passed!', 'Catch them!'],
  petted: ['Hehe!', 'More!', 'That tickles!', 'You are kind'],
  hello: ['Hello!', 'Ready to code?', 'Good to see you'],
  break: ['Stretch time!', 'Look far away a moment', 'Drink some water!'],
  streak: ['Save the streak!', '15 min today?'],
  late: ['Bed soon?', 'One more bug?', 'The moon is up'],
  idle: ['Any bugs to eat?', 'I like it here', 'Tea or coffee?', 'Tabs or spaces?', 'La la la'],
  coding: ['Tap tap tap', 'Good flow!', 'You got this', 'Looks clever']
}

export interface ChatterState {
  /** Dernière phrase spontanée, et dernière phrase tout court. */
  lastAmbient: number
  lastAny: number
  /** Session continue (s) à laquelle la dernière pause a été proposée. */
  breakAt: number
  streakDay: string
  recent: string[]
}
export const newChatter = (now: number): ChatterState => ({ lastAmbient: now, lastAny: 0, breakAt: 0, streakDay: '', recent: [] })

function pick(s: ChatterState, lines: readonly string[], now: number, rng: () => number): string {
  const fresh = lines.filter((l) => !s.recent.includes(l))
  const pool = fresh.length ? fresh : lines
  const line = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]!
  s.recent = [...s.recent.slice(-5), line]
  s.lastAny = now
  return line
}

/** Réponse à un événement (null : il vient de parler, on ne le laisse pas bavarder). */
export function answer(s: ChatterState, cue: Cue, now: number, rng: () => number): string | null {
  if (now - s.lastAny < (cue === 'petted' ? 6_000 : 10_000)) return null
  return pick(s, LINES[cue], now, rng)
}

export interface Moment {
  coding: boolean
  sessionSeconds: number
  /** Secondes codées aujourd'hui. */
  todaySeconds: number
  streak: number
  dayKey: string
  /** Heure locale. */
  hour: number
  /** Il dort, ou personne n'est là. */
  away: boolean
  breaks: boolean
}

/** Première proposition de pause, puis rappels (secondes de session continue). */
export const BREAK_AFTER = 50 * 60
export const BREAK_EVERY = 30 * 60
const AMBIENT_EVERY = 20 * MIN

/** Phrase spontanée, évaluée de temps en temps. `pause` : c'est une proposition de pause. */
export function ambient(s: ChatterState, m: Moment, now: number, rng: () => number): { text: string; pause: boolean } | null {
  if (m.sessionSeconds < s.breakAt) s.breakAt = 0 // nouvelle session
  if (m.away) return null
  const due = s.breakAt === 0 ? BREAK_AFTER : s.breakAt + BREAK_EVERY
  if (m.coding && m.sessionSeconds >= due) {
    s.breakAt = m.sessionSeconds
    if (m.breaks) return { text: pick(s, LINES.break, now, rng), pause: true }
  }
  if (m.hour >= 20 && m.streak > 0 && m.todaySeconds < 15 * 60 && s.streakDay !== m.dayKey) {
    s.streakDay = m.dayKey
    return { text: pick(s, LINES.streak, now, rng), pause: false }
  }
  if (now - s.lastAmbient < AMBIENT_EVERY || m.sessionSeconds > 25 * 60) return null
  s.lastAmbient = now
  const lines = m.hour >= 23 || m.hour < 4 ? LINES.late : m.coding ? LINES.coding : LINES.idle
  return { text: pick(s, lines, now, rng), pause: false }
}

/** Coupe en deux lignes au plus, sans couper un mot. */
export function wrap(text: string): string[] {
  const lines: string[] = []
  for (const word of text.split(/\s+/)) {
    const last = lines.at(-1)
    if (last !== undefined && last.length + 1 + word.length <= LINE_MAX) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word.slice(0, LINE_MAX))
  }
  return lines.slice(0, 2)
}

export const ALL_LINES: readonly string[] = Object.values(LINES).flat()
