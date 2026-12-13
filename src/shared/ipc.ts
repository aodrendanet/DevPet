// Contrat IPC entre main et renderer : noms de canaux + forme de l'API exposée par le preload.
// Centraliser les noms ici évite les fautes de frappe silencieuses ('overlay:set-interactiv'…).
import type { LiveStatus } from './activity'
import type { PetSettings, Rect, TrackingSettings } from './types'

export const IPC = {
  /** renderer → main (send) : le curseur est-il sur le pet ? → active/désactive la traversée des clics. */
  setInteractive: 'overlay:set-interactive',
  /** renderer → main (send) : position/taille voulues pour la fenêtre du pet (coordonnées écran, DIP). */
  place: 'overlay:place',
  /** renderer → main (invoke) : état initial, demandé une fois au démarrage. */
  getInitialState: 'overlay:get-initial-state',
  /** main → renderer : le pet est affiché / masqué (le renderer coupe sa boucle quand il est masqué). */
  visibility: 'overlay:visibility',
  /** main → renderer : la zone de travail a changé (résolution, barre des tâches…). */
  workArea: 'overlay:work-area'
} as const

export interface OverlayInitialState {
  pet: PetSettings
  visible: boolean
  /** Zone où le pet peut vivre : l'écran principal moins la barre des tâches. */
  workArea: Rect
}

/** API exposée dans `window.devpet` par le preload de l'overlay. */
export interface DevpetOverlayApi {
  setInteractive(interactive: boolean): void
  place(bounds: Rect): void
  getInitialState(): Promise<OverlayInitialState>
  /** Les fonctions `on…` retournent une fonction de désabonnement (pour ne pas fuir de listeners). */
  onVisibility(callback: (visible: boolean) => void): () => void
  onWorkArea(callback: (workArea: Rect) => void): () => void
}

// ─── Fenêtres "app" (réglages, stats) ────────────────────────────────────────────────────────

export const APP_IPC = {
  /** invoke : réglages actuels. */
  getSettings: 'app:get-settings',
  /** invoke : remplace les réglages de tracking (normalisés par le main, qui renvoie le résultat). */
  setTracking: 'app:set-tracking',
  /** invoke : ouvre le sélecteur de dossier natif ; renvoie le chemin ou null. */
  pickFolder: 'app:pick-folder',
  /** invoke : état en direct du tracker. */
  getStatus: 'app:get-status',
  /** main → renderer : état en direct, une fois par seconde tant que la fenêtre est ouverte. */
  status: 'app:status'
} as const

export interface AppSettings {
  tracking: TrackingSettings
  trackingPaused: boolean
}

/** API exposée dans `window.devpetApp` par le preload des fenêtres réglages/stats. */
export interface DevpetAppApi {
  getSettings(): Promise<AppSettings>
  setTracking(tracking: TrackingSettings): Promise<TrackingSettings>
  pickFolder(): Promise<string | null>
  getStatus(): Promise<LiveStatus>
  onStatus(callback: (status: LiveStatus) => void): () => void
}
