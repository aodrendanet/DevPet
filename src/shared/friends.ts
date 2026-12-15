// Classement entre amis : types partagés main ↔ fenêtres.

export interface FriendsStatus {
  /** L'app a été construite avec l'adresse d'un serveur Supabase (sinon : fonction indisponible). */
  configured: boolean
  signedIn: boolean
  username: string | null
  email: string | null
  /** Dernier envoi réussi des totaux (ms). */
  lastSyncAt: number | null
  /** Dernière erreur réseau/serveur, en clair. */
  error: string | null
  /** Demandes d'ami reçues en attente de réponse. */
  incomingRequests: number
  /** Ma pièce est ouverte à mes amis. */
  roomOpen: boolean
  /** false : le serveur n'a pas encore les tables des pièces (supabase/migrations/003-rooms.sql). */
  roomsAvailable: boolean
}

/** Petites attentions pour le pet d'un ami : une liste fixe, jamais de texte libre. */
export const TREATS = ['heart', 'coffee', 'cookie', 'flower', 'star'] as const
export type TreatKind = (typeof TREATS)[number]
export const isTreat = (v: unknown): v is TreatKind => (TREATS as readonly unknown[]).includes(v)

/** Une attention reçue. */
export interface ReceivedTreat {
  id: number
  username: string
  kind: TreatKind
  at: number
}

/** Une ligne de "ma liste" : ami accepté, ou demande en cours (reçue ou envoyée). */
export interface FriendEntry {
  userId: string
  username: string
  status: 'pending' | 'accepted'
  /** true : c'est moi qui ai envoyé la demande. */
  outgoing: boolean
  since: number
}

export interface LeaderboardEntry {
  userId: string
  /** null : rien codé cette semaine (pas de rang ni de médaille). */
  rank: number | null
  username: string
  isMe: boolean
  /** Temps de code de la semaine en cours (0 si le joueur n'a rien envoyé cette semaine). */
  weekSeconds: number
  weekCommits: number
  streak: number
  level: number
  stage: number
  cosmetics: string[]
  /** Sa pièce est ouverte : on peut la visiter. */
  hasRoom: boolean
  updatedAt: number
}

export interface Leaderboard {
  /** Lundi de la semaine affichée (YYYY-MM-DD). */
  weekKey: string
  entries: LeaderboardEntry[]
}

/** Résultat d'une action de compte : ok, ou un message à afficher. */
export type FriendsResult = { ok: true; needsConfirmation?: boolean; message?: string } | { ok: false; error: string }
