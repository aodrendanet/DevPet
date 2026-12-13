// Types partagés entre le process main et le renderer.
// Ce fichier ne doit rien importer d'Electron ni du DOM : il est inclus des deux côtés.

/** Réglages du pet envoyés au renderer de l'overlay. */
export interface PetSettings {
  /** Facteur d'agrandissement du pixel art (1 pixel du sprite = `scale` pixels CSS). */
  scale: number
  /** Vitesse de marche en pixels CSS par seconde. */
  walkSpeed: number
}

/** Réglages du tracking (écran Settings). */
export interface TrackingSettings {
  /** Apps considérées comme "du code". */
  apps: import('./activity').CodeApp[]
  /** Dossiers de projet surveillés (sauvegardes, lignes, commits). */
  folders: string[]
  /** Délai sans frappe/clic après lequel la session passe en pause automatique. */
  idleTimeoutMinutes: number
}

/**
 * Intégrations locales : un petit serveur HTTP sur 127.0.0.1 (désactivé par défaut) pour
 * signaler un build raté au pet (Phase 3) et servir l'overlay OBS (Phase 5).
 */
export interface IntegrationSettings {
  localServer: boolean
  port: number
  /** Secret exigé par chaque requête (généré au premier lancement). */
  token: string
}

/** Rectangle en coordonnées écran, en DIP (pixels "logiques", ceux d'Electron et du CSS). */
export interface Rect {
  x: number
  y: number
  width: number
  height: number
}
