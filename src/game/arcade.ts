// "Hotfix", le mini-jeu de l'arcade : attraper le code qui tombe, esquiver les bugs. Module PUR :
// la fenêtre (stats/Arcade.tsx) envoie le temps et les commandes, puis dessine l'état.
//
// Repère : terrain de 160×96 pixels. Le pet court en bas. Attraper sans rien rater fait monter le
// multiplicateur ; toucher un bug coûte un cœur et le remet à 1. Tout s'accélère peu à peu.
// Aucune pièce à gagner : jouer ne doit jamais rapporter plus que coder.

export const FIELD = { w: 160, h: 96, floor: 92 } as const
/** Largeur utile du pet (il attrape avec tout le corps). */
export const CATCH = { half: 11, top: 20 } as const
export const HEARTS = 3
const SPEED = 92
const BLINK = 1.4

export type DropKind = 'brace' | 'semicolon' | 'commit' | 'coffee' | 'heart' | 'bug'

export interface Drop {
  kind: DropKind
  x: number
  y: number
  vy: number
  /** Balancement (bugs) : phase et amplitude. */
  phase: number
  sway: number
}

/** Ce qui vient de se passer, pour les effets à l'écran. */
export interface ArcadeHit {
  kind: DropKind
  x: number
  y: number
  points: number
}

export interface ArcadeGame {
  x: number
  dir: 1 | -1
  moving: boolean
  hearts: number
  score: number
  /** Prises d'affilée. */
  combo: number
  time: number
  /** Temps avant la prochaine chute (s). */
  next: number
  /** Café : tout ralentit. */
  slow: number
  /** Invulnérable après un choc. */
  blink: number
  drops: Drop[]
  over: boolean
}

export const POINTS: Record<DropKind, number> = { brace: 10, semicolon: 5, commit: 40, coffee: 10, heart: 10, bug: 0 }

export const newArcade = (): ArcadeGame => ({
  x: FIELD.w / 2,
  dir: 1,
  moving: false,
  hearts: HEARTS,
  score: 0,
  combo: 0,
  time: 0,
  next: 0.6,
  slow: 0,
  blink: 0,
  drops: [],
  over: false
})

/** ×1, puis +1 toutes les 8 prises d'affilée, jusqu'à ×5. */
export const multiplier = (combo: number): number => Math.min(5, 1 + Math.floor(combo / 8))

/** Difficulté : de 0 au départ vers 1 (atteint après environ 2 minutes). */
const pressure = (t: number): number => 1 - Math.exp(-t / 45)

function spawn(g: ArcadeGame, rng: () => number): void {
  const p = pressure(g.time)
  const roll = rng()
  const bugs = 0.22 + p * 0.28
  const kind: DropKind =
    roll < bugs ? 'bug' : roll < bugs + 0.04 ? 'coffee' : roll < bugs + 0.065 && g.hearts < HEARTS ? 'heart' : roll < bugs + 0.16 ? 'commit' : roll < bugs + 0.45 ? 'brace' : 'semicolon'
  const vy = (34 + p * 40) * (0.85 + rng() * 0.4) * (kind === 'commit' ? 1.25 : 1)
  g.drops.push({ kind, x: 8 + rng() * (FIELD.w - 16), y: -6, vy, phase: rng() * 6, sway: kind === 'bug' ? 6 + p * 12 : 0 })
  g.next = (0.82 - p * 0.5) * (0.7 + rng() * 0.6)
}

/** Position affichée d'une chute (les bugs zigzaguent). */
export const dropX = (d: Drop, time: number): number =>
  Math.min(FIELD.w - 5, Math.max(5, d.x + Math.sin(time * 2.4 + d.phase) * d.sway))

/**
 * Avance d'un pas. `move` : -1, 0 ou 1 (clavier) ; `target` : position visée à la souris (null :
 * clavier). Renvoie ce qui a été touché pendant ce pas.
 */
export function stepArcade(g: ArcadeGame, dt: number, move: -1 | 0 | 1, target: number | null, rng: () => number): ArcadeHit[] {
  if (g.over) return []
  const hits: ArcadeHit[] = []
  g.time += dt
  g.blink = Math.max(0, g.blink - dt)
  g.slow = Math.max(0, g.slow - dt)

  const before = g.x
  if (move !== 0) g.x += move * SPEED * dt
  else if (target !== null) g.x += Math.max(-SPEED * 1.25 * dt, Math.min(SPEED * 1.25 * dt, target - g.x))
  g.x = Math.min(FIELD.w - CATCH.half, Math.max(CATCH.half, g.x))
  g.moving = Math.abs(g.x - before) > 0.05
  if (g.moving) g.dir = g.x > before ? 1 : -1

  g.next -= dt
  if (g.next <= 0) spawn(g, rng)

  const speed = g.slow > 0 ? 0.45 : 1
  g.drops = g.drops.filter((d) => {
    d.y += d.vy * speed * dt
    const x = dropX(d, g.time)
    const touching = Math.abs(x - g.x) <= CATCH.half && d.y >= FIELD.floor - CATCH.top && d.y <= FIELD.floor
    if (touching && d.kind === 'bug') {
      if (g.blink > 0) return true
      g.hearts--
      g.combo = 0
      g.blink = BLINK
      hits.push({ kind: 'bug', x, y: d.y, points: 0 })
      if (g.hearts <= 0) g.over = true
      return false
    }
    if (touching) {
      g.combo++
      const points = POINTS[d.kind] * multiplier(g.combo)
      g.score += points
      if (d.kind === 'coffee') g.slow = 5
      if (d.kind === 'heart') g.hearts = Math.min(HEARTS, g.hearts + 1)
      hits.push({ kind: d.kind, x, y: d.y, points })
      return false
    }
    if (d.y <= FIELD.floor + 2) return true
    // Du code perdu casse la série ; un bug évité, non.
    if (d.kind === 'brace' || d.kind === 'semicolon' || d.kind === 'commit') g.combo = 0
    return false
  })
  return hits
}

// ─── Records ─────────────────────────────────────────────────────────────────────────────────
export interface ArcadeState {
  best: number
  plays: number
  week: string
  weekBest: number
}
export const newArcadeState = (): ArcadeState => ({ best: 0, plays: 0, week: '', weekBest: 0 })
export const MAX_SCORE = 1_000_000

export function normalizeArcade(raw: unknown): ArcadeState {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(MAX_SCORE, Math.floor(v)) : 0)
  return {
    best: n(r.best),
    plays: n(r.plays),
    week: typeof r.week === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.week) ? r.week : '',
    weekBest: n(r.weekBest)
  }
}

/** Enregistre une partie ; `true` : nouveau record. */
export function recordScore(a: ArcadeState, score: number, week: string): boolean {
  if (!Number.isFinite(score) || score < 0) return false
  const s = Math.min(MAX_SCORE, Math.floor(score))
  a.plays++
  if (a.week !== week) {
    a.week = week
    a.weekBest = 0
  }
  a.weekBest = Math.max(a.weekBest, s)
  if (s <= a.best) return false
  a.best = s
  return true
}
