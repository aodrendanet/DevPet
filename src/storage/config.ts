// Configuration de l'app : type, valeurs par défaut et normalisation.
//
// `normalizeConfig` est volontairement tolérant : il reçoit ce qu'on a lu sur le disque
// (potentiellement corrompu, d'une ancienne version, ou édité à la main) et renvoie TOUJOURS
// une config complète et valide. Un champ invalide est remplacé par sa valeur par défaut,
// sans faire échouer le reste.
import type { CodeApp } from '@shared/activity'
import type { Person } from '@shared/travel'
import type { IntegrationSettings, PetSettings, TrackingSettings } from '@shared/types'
import { DEFAULT_CODE_APPS } from '@tracker/app-matcher'

export interface AppConfig {
  /** Version du schéma, pour de futures migrations. */
  version: 1
  petVisible: boolean
  /** Pause du tracking (menu du tray). */
  trackingPaused: boolean
  pet: PetSettings
  tracking: TrackingSettings
  integrations: IntegrationSettings
  /** Notifications Windows : succès, évolutions, niveaux. */
  notifications: boolean
  /**
   * Démarrage avec Windows déjà réglé une première fois ? (Activé par défaut au 1er lancement de
   * l'app installée ; ensuite, seul le choix de l'utilisateur compte.)
   */
  autoStartConfigured: boolean
  /** Pièce ouverte aux amis (fermée par défaut : rien n'est partagé sans le demander). */
  roomOpen: boolean
  /** Dernière attention d'ami déjà annoncée. */
  lastTreat: number
  /** Le pet parle dans une petite bulle ; il propose une pause après une longue session. */
  bubbles: boolean
  breaks: boolean
  /** Les amis peuvent lancer leur pet sur ce bureau (fermé par défaut). */
  deskOpen: boolean
  /** Ami vers qui part le pet quand on le jette hors de l'écran ; null : il rebondit. */
  throwTarget: Person | null
  /** Cherche les nouvelles versions sur GitHub. */
  autoUpdate: boolean
}

export const DEFAULT_CONFIG: Readonly<AppConfig> = Object.freeze({
  version: 1,
  petVisible: true,
  trackingPaused: false,
  pet: Object.freeze({ scale: 3, walkSpeed: 40 }),
  tracking: Object.freeze({
    apps: DEFAULT_CODE_APPS.map((a) => ({ ...a, processes: [...a.processes] })),
    folders: [] as string[],
    idleTimeoutMinutes: 2
  }),
  // Le jeton vide est remplacé par un secret aléatoire au démarrage (main/index.ts).
  integrations: Object.freeze({ localServer: false, port: 47823, token: '' }),
  notifications: true,
  autoStartConfigured: false,
  roomOpen: false,
  lastTreat: 0,
  bubbles: true,
  breaks: true,
  deskOpen: false,
  throwTarget: null,
  autoUpdate: true
}) as Readonly<AppConfig>

/** Bornes des réglages numériques. */
export const LIMITS = {
  scale: { min: 1, max: 8 },
  walkSpeed: { min: 5, max: 300 },
  idleTimeoutMinutes: { min: 1, max: 30 },
  // Ports non privilégiés uniquement.
  port: { min: 1024, max: 65535 }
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

const nonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** Une app mal formée est ignorée (les autres sont gardées). */
function normalizeApp(raw: unknown): CodeApp | null {
  if (!isRecord(raw) || !nonEmptyString(raw.id) || !Array.isArray(raw.processes)) return null
  const processes = raw.processes.filter(nonEmptyString).map((p) => p.trim())
  if (processes.length === 0) return null
  return {
    id: raw.id.trim(),
    name: nonEmptyString(raw.name) ? raw.name.trim() : raw.id.trim(),
    processes,
    enabled: bool(raw.enabled, true)
  }
}

export function normalizeTracking(raw: unknown): TrackingSettings {
  const src = isRecord(raw) ? raw : {}
  const defaults = DEFAULT_CONFIG.tracking
  let apps = defaults.apps.map((a) => ({ ...a, processes: [...a.processes] }))
  if (Array.isArray(src.apps)) {
    const seen = new Set<string>()
    apps = src.apps
      .map(normalizeApp)
      .filter((a): a is CodeApp => a !== null && !seen.has(a.id) && (seen.add(a.id), true))
  }
  const folders = Array.isArray(src.folders) ? [...new Set(src.folders.filter(nonEmptyString))] : []
  const { min, max } = LIMITS.idleTimeoutMinutes
  return { apps, folders, idleTimeoutMinutes: num(src.idleTimeoutMinutes, defaults.idleTimeoutMinutes, min, max) }
}

export function normalizeIntegrations(raw: unknown): IntegrationSettings {
  const src = isRecord(raw) ? raw : {}
  const d = DEFAULT_CONFIG.integrations
  const token = typeof src.token === 'string' && /^[a-f0-9]{32,128}$/.test(src.token) ? src.token : ''
  return {
    localServer: bool(src.localServer, d.localServer),
    port: Math.round(num(src.port, d.port, LIMITS.port.min, LIMITS.port.max)),
    token
  }
}

const normalizePerson = (raw: unknown): Person | null =>
  isRecord(raw) && nonEmptyString(raw.userId) && nonEmptyString(raw.username) ? { userId: raw.userId, username: raw.username } : null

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
    },
    tracking: normalizeTracking(src.tracking),
    integrations: normalizeIntegrations(src.integrations),
    notifications: bool(src.notifications, DEFAULT_CONFIG.notifications),
    autoStartConfigured: bool(src.autoStartConfigured, DEFAULT_CONFIG.autoStartConfigured),
    roomOpen: bool(src.roomOpen, DEFAULT_CONFIG.roomOpen),
    lastTreat: Math.floor(num(src.lastTreat, 0, 0, Number.MAX_SAFE_INTEGER)),
    bubbles: bool(src.bubbles, DEFAULT_CONFIG.bubbles),
    breaks: bool(src.breaks, DEFAULT_CONFIG.breaks),
    deskOpen: bool(src.deskOpen, DEFAULT_CONFIG.deskOpen),
    throwTarget: normalizePerson(src.throwTarget),
    autoUpdate: bool(src.autoUpdate, DEFAULT_CONFIG.autoUpdate)
  }
}
