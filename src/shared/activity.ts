// Types d'activité partagés entre le main (tracker, stockage) et les fenêtres (réglages, stats).
// Aucun import Node/Electron/DOM ici.

export type TrackingState =
  /** Pause manuelle (menu du tray). */
  | 'paused'
  /** Aucune app de code au premier plan. */
  | 'not-coding'
  /** App de code au premier plan, mais aucune entrée depuis trop longtemps. */
  | 'idle'
  /** Temps validé. */
  | 'coding'

export interface CodeApp {
  /** Identifiant stable (clé des stats). */
  id: string
  /** Nom affiché. */
  name: string
  /** Motifs de nom d'exécutable, insensibles à la casse, `*` = n'importe quoi. */
  processes: string[]
  enabled: boolean
}

/**
 * Compteurs d'UNE journée de code (qui commence à 4 h). C'est tout ce que Devpet stocke sur
 * ton activité : des durées et des nombres, jamais de touches, titres de fenêtres ou fichiers.
 */
export interface DayStats {
  /** Secondes de code validées. */
  activeSeconds: number
  /** Secondes par app (clé = CodeApp.id). */
  byApp: Record<string, number>
  /** Secondes par langage (déduit des fichiers sauvegardés). */
  byLanguage: Record<string, number>
  /** Secondes par heure locale (24 cases) : "nuit de code", heatmap… */
  byHour: number[]
  /** Nombre de frappes / clics humains validés (pas QUELLES touches). */
  keys: number
  clicks: number
  saves: number
  linesAdded: number
  linesRemoved: number
  commits: number
  /** Score de progrès gagné (après plafonds anti-triche). */
  points: number
  /** Plus longue session continue de la journée (secondes). */
  longestSessionSeconds: number
}

export const emptyDay = (): DayStats => ({
  activeSeconds: 0,
  byApp: {},
  byLanguage: {},
  byHour: new Array<number>(24).fill(0),
  keys: 0,
  clicks: 0,
  saves: 0,
  linesAdded: 0,
  linesRemoved: 0,
  commits: 0,
  points: 0,
  longestSessionSeconds: 0
})

/** État en direct envoyé aux fenêtres (panneau "Today") et, en Phase 3, au pet. */
export interface LiveStatus {
  state: TrackingState
  /** Nom de l'app de code au premier plan, s'il y en a une. */
  appName: string | null
  /** Langage en cours (dernier fichier de code sauvegardé récemment). */
  language: string | null
  /** Durée de la session continue en cours (secondes). */
  sessionSeconds: number
  dayKey: string
  today: DayStats
  /** Dossiers suivis dont le dépôt git est introuvable (pas de lignes/commits pour eux). */
  foldersWithoutGit: string[]
  /** Erreur bloquante d'un collecteur (ex. hook clavier indisponible), à afficher. */
  error: string | null
}
