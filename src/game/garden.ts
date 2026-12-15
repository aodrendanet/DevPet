// Jardin : des plantes qui poussent avec le temps de code. Module PUR.
//
// Une graine se plante dans un pot ; chaque seconde de code validée fait pousser TOUS les pots à la
// fois. Une fleur éclose se cueille : l'espèce entre dans l'herbier et la plante en pot rejoint les
// meubles (game/furniture.ts, id "grown-…"). Rien ne fane : une pause ne fait jamais rien perdre.
// Les graines viennent de l'objectif du jour et des trois quêtes terminées (une chacune).
import type { GardenView, Rarity } from '@shared/game'

export interface Species {
  id: string
  name: string
  rarity: Rarity
  /** Minutes de code pour éclore. */
  minutes: number
  /** Petite phrase de l'herbier. */
  note: string
}

export const SPECIES: readonly Species[] = [
  { id: 'daisy', name: 'Daisy', rarity: 'common', minutes: 45, note: 'Opens at the first commit of the day.' },
  { id: 'tulip', name: 'Tulip', rarity: 'common', minutes: 60, note: 'Stands straight, like good indentation.' },
  { id: 'glowcap', name: 'Glowcap', rarity: 'common', minutes: 75, note: 'Grows best after midnight.' },
  { id: 'sunflower', name: 'Sunflower', rarity: 'rare', minutes: 120, note: 'Always turns toward the brightest screen.' },
  { id: 'lavender', name: 'Lavender', rarity: 'rare', minutes: 150, note: 'Calms you down during merge conflicts.' },
  { id: 'moonlily', name: 'Moon lily', rarity: 'epic', minutes: 240, note: 'Its petals only reflect dark themes.' },
  { id: 'emberfern', name: 'Ember fern', rarity: 'epic', minutes: 300, note: 'Warm to the touch, like an old laptop.' },
  { id: 'byteblossom', name: 'Byte blossom', rarity: 'legendary', minutes: 480, note: 'Nobody knows who wrote it. It just works.' }
]

export const speciesById = (id: string): Species | undefined => SPECIES.find((s) => s.id === id)

export const POTS = 3
/** Étapes dessinées : graine, pousse, feuilles, bouton, fleur. */
export const GROWTH_STEPS = [0, 0.12, 0.42, 0.75, 1] as const
/** Chances d'une graine par rareté (poids). */
const ODDS: Record<Rarity, number> = { common: 58, rare: 27, epic: 12, legendary: 3 }
export const MAX_SEEDS = 20

export interface GardenState {
  pots: Array<{ id: string; seconds: number } | null>
  /** Graines en réserve : espèce → nombre. */
  seeds: Record<string, number>
  /** Fleurs cueillies : espèce → nombre. */
  grown: Record<string, number>
}

export const newGarden = (): GardenState => ({
  pots: Array.from({ length: POTS }, () => null),
  seeds: { daisy: 1, tulip: 1 },
  grown: {}
})

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0)

/** Lecture tolérante ; une sauvegarde d'avant le jardin reçoit les deux graines de départ. */
export function normalizeGarden(raw: unknown): GardenState {
  const g = newGarden()
  if (!isRecord(raw)) return g
  const counts = (v: unknown): Record<string, number> =>
    Object.fromEntries(SPECIES.flatMap((s) => (isRecord(v) && count(v[s.id]) ? [[s.id, count(v[s.id])]] : [])))
  g.seeds = counts(raw.seeds)
  g.grown = counts(raw.grown)
  if (Array.isArray(raw.pots))
    g.pots = g.pots.map((_, i) => {
      const p: unknown = (raw.pots as unknown[])[i]
      const s = isRecord(p) && typeof p.id === 'string' ? speciesById(p.id) : undefined
      if (!s || !isRecord(p)) return null
      const seconds = typeof p.seconds === 'number' && p.seconds > 0 ? Math.min(p.seconds, s.minutes * 60) : 0
      return { id: s.id, seconds }
    })
  return g
}

/** Fait pousser tous les pots ; renvoie les plantes qui viennent d'éclore. */
export function grow(g: GardenState, seconds: number): Species[] {
  if (!(seconds > 0)) return []
  const bloomed: Species[] = []
  for (const pot of g.pots) {
    const s = pot && speciesById(pot.id)
    if (!pot || !s) continue
    const goal = s.minutes * 60
    if (pot.seconds >= goal) continue
    pot.seconds = Math.min(goal, pot.seconds + seconds)
    if (pot.seconds >= goal) bloomed.push(s)
  }
  return bloomed
}

/** Tire une graine au sort et la met en réserve (null : réserve pleine). */
export function giveSeed(g: GardenState, rng: () => number): Species | null {
  if (Object.values(g.seeds).reduce((a, b) => a + b, 0) >= MAX_SEEDS) return null
  const total = Object.values(ODDS).reduce((a, b) => a + b, 0)
  let roll = rng() * total
  let rarity: Rarity = 'common'
  for (const [r, w] of Object.entries(ODDS) as Array<[Rarity, number]>) {
    rarity = r
    if ((roll -= w) < 0) break
  }
  const pool = SPECIES.filter((s) => s.rarity === rarity)
  const s = pool[Math.floor(rng() * pool.length)]!
  g.seeds[s.id] = (g.seeds[s.id] ?? 0) + 1
  return s
}

type Result = { ok: true } | { ok: false; reason: string }

export function plant(g: GardenState, pot: number, id: string): Result {
  if (!Number.isInteger(pot) || pot < 0 || pot >= g.pots.length) return { ok: false, reason: 'No such pot' }
  if (g.pots[pot]) return { ok: false, reason: 'This pot is taken' }
  if (!speciesById(id) || !g.seeds[id]) return { ok: false, reason: 'You have no seed of this kind' }
  if (--g.seeds[id]! <= 0) delete g.seeds[id]
  g.pots[pot] = { id, seconds: 0 }
  return { ok: true }
}

/** Cueille une fleur éclose. `first` : espèce jamais cueillie avant. */
export function harvest(g: GardenState, pot: number): { species: Species; first: boolean } | null {
  const p = g.pots[pot]
  const s = p && speciesById(p.id)
  if (!p || !s || p.seconds < s.minutes * 60) return null
  g.pots[pot] = null
  const first = !g.grown[s.id]
  g.grown[s.id] = (g.grown[s.id] ?? 0) + 1
  return { species: s, first }
}

/** Étape dessinée (0 à 4) pour une avancée de 0 à 1. */
export const stepOf = (progress: number): number => GROWTH_STEPS.filter((s) => progress >= s).length - 1

export function gardenView(g: GardenState): GardenView {
  return {
    pots: g.pots.map((p) => {
      const s = p && speciesById(p.id)
      if (!p || !s) return null
      const goal = s.minutes * 60
      return { id: s.id, name: s.name, rarity: s.rarity, step: stepOf(p.seconds / goal), progress: p.seconds / goal, left: goal - p.seconds }
    }),
    species: SPECIES.map((s) => ({
      id: s.id,
      name: s.name,
      rarity: s.rarity,
      minutes: s.minutes,
      note: s.note,
      seeds: g.seeds[s.id] ?? 0,
      grown: g.grown[s.id] ?? 0
    }))
  }
}
