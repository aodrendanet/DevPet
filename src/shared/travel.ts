// Lancer son pet chez un ami : types partagés main ↔ fenêtres.

export type Side = 'left' | 'right'
export const opposite = (side: Side): Side => (side === 'left' ? 'right' : 'left')

/** Le pet vient de sortir de l'écran. */
export interface Launch {
  /** Bord de sortie. */
  side: Side
  /** Vitesse horizontale (px/s, positive). */
  speed: number
  /** Vitesse verticale (px/s, négative vers le haut). */
  lift: number
  /** Hauteur de sortie : 0 = haut de l'écran, 1 = sol. Les écrans n'ont pas tous la même taille. */
  height: number
}

/** Le pet entre à l'écran. */
export interface Arrival {
  from: Side
  speed: number
  lift: number
  height: number
  /** Ce qu'il dit une fois au sol. */
  say: string | null
}

export interface Person {
  userId: string
  username: string
}

/** État affiché dans l'onglet Friends et les menus. */
export interface TravelView {
  /** false : pas connecté, ou serveur sans supabase/migrations/005-throws.sql. */
  available: boolean
  /** Mes amis peuvent lancer leur pet chez moi. */
  deskOpen: boolean
  /** Ami visé par les lancers ; null : le pet rebondit sur les bords. */
  target: Person | null
  /** Amis qui acceptent les lancers. */
  candidates: Person[]
  /** Mon pet est parti chez cet ami. `until` : retour automatique (ms). */
  away: { username: string; landed: boolean; until: number } | null
  /** Le pet d'un ami est sur mon bureau. */
  visitor: { username: string; petName: string } | null
}

const num = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null

/** Valide un lancer venu d'une page ou d'un autre joueur ; null s'il est inutilisable. */
export function parseLaunch(raw: unknown): Launch | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const speed = num(r.speed, 0, 3000)
  const lift = num(r.lift, -3000, 3000)
  const height = num(r.height, 0, 1)
  if ((r.side !== 'left' && r.side !== 'right') || speed === null || lift === null || height === null) return null
  return { side: r.side, speed: Math.round(speed), lift: Math.round(lift), height }
}
