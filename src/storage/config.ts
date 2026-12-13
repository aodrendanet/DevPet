// Configuration de l'app : type, valeurs par défaut et normalisation.
//
// `normalizeConfig` est volontairement tolérant : il reçoit ce qu'on a lu sur le disque
// (potentiellement corrompu, d'une ancienne version, ou édité à la main) et renvoie TOUJOURS
// une config complète et valide. Un champ invalide est remplacé par sa valeur par défaut,
// sans faire échouer le reste.
import type { PetSettings } from '@shared/types'

export interface AppConfig {
  /** Version du schéma, pour de futures migrations. */
  version: 1
  petVisible: boolean
  /** Pause du tracking (sans effet avant la Phase 2, mais déjà mémorisée). */
  trackingPaused: boolean
  pet: PetSettings
}

export const DEFAULT_CONFIG: Readonly<AppConfig> = Object.freeze({
  version: 1,
  petVisible: true,
  trackingPaused: false,
  pet: Object.freeze({ scale: 3, walkSpeed: 40 })
})

/** Bornes des réglages numériques : on évite un pet de 0 px ou qui traverse l'écran en 1 frame. */
export const LIMITS = {
  scale: { min: 1, max: 8 },
  walkSpeed: { min: 5, max: 300 }
} as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function num(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, value))
}

export function normalizeConfig(raw: unknown): AppConfig {
  const src = isRecord(raw) ? raw : {}
  const pet = isRecord(src.pet) ? src.pet : {}
  return {
    version: 1,
    petVisible: bool(src.petVisible, DEFAULT_CONFIG.petVisible),
    trackingPaused: bool(src.trackingPaused, DEFAULT_CONFIG.trackingPaused),
    pet: {
      // L'échelle du pixel art doit être entière, sinon les pixels deviennent flous/irréguliers.
      scale: Math.round(num(pet.scale, DEFAULT_CONFIG.pet.scale, LIMITS.scale.min, LIMITS.scale.max)),
      walkSpeed: num(pet.walkSpeed, DEFAULT_CONFIG.pet.walkSpeed, LIMITS.walkSpeed.min, LIMITS.walkSpeed.max)
    }
  }
}
