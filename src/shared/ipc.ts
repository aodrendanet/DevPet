// Contrat IPC entre main et renderer : noms de canaux + forme de l'API exposée par le preload.
// Centraliser les noms ici évite les fautes de frappe silencieuses ('overlay:set-interactiv'…).
import type { FriendEntry, FriendsResult, FriendsStatus, Leaderboard, NewsItem, ReceivedTreat, TreatKind, Vibe } from './friends'
import type { DayStats, LiveStatus } from './activity'
import type { ChestResult, GameView, PetAppearance, PetFx, SlotName } from './game'
import type { PetMood, PetReaction } from './mood'
import type { RoomLayout } from './room'
import type { Arrival, Launch, TravelView } from './travel'
import type { IntegrationSettings, PetSettings, Rect, TrackingSettings } from './types'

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
  workArea: 'overlay:work-area',
  /** main → renderer : nouvelle humeur (envoyée seulement quand elle change). */
  mood: 'overlay:mood',
  /** main → renderer : réaction ponctuelle (joie, panique). */
  react: 'overlay:react',
  /** main → renderer : stade d'évolution + cosmétiques portés. */
  appearance: 'overlay:appearance',
  /** main → renderer : effet de récompense à jouer (pièces, niveau, évolution…). */
  fx: 'overlay:fx',
  /** main → renderer : taille et vitesse du pet (réglages). */
  petSettings: 'overlay:pet-settings',
  /** renderer → main (send) : le pet a été caressé (clic sans le déplacer). */
  petted: 'overlay:petted',
  /** renderer → main (send) : clic droit sur le pet. */
  menu: 'overlay:menu',
  /** main → renderer : les bords de l'écran sont-ils ouverts (un ami est visé) ? */
  exit: 'overlay:exit',
  /** renderer → main (send) : le pet est sorti de l'écran. */
  left: 'overlay:left',
  /** main → renderer : le pet arrive du dehors. */
  arrive: 'overlay:arrive',
  /** main → renderer : le pet d'un ami rentre chez lui, d'un bond. */
  leap: 'overlay:leap'
} as const

export interface OverlayInitialState {
  pet: PetSettings
  visible: boolean
  /** Zone où le pet peut vivre : l'écran principal moins la barre des tâches. */
  workArea: Rect
  mood: PetMood
  appearance: PetAppearance
  /** Bords de l'écran ouverts dès le départ. */
  exit: boolean
  /** Le pet d'un ami commence par arriver en vol ; null : notre pet, déjà là. */
  arrival: Arrival | null
}

/** API exposée dans `window.devpet` par le preload de l'overlay. */
export interface DevpetOverlayApi {
  setInteractive(interactive: boolean): void
  place(bounds: Rect): void
  getInitialState(): Promise<OverlayInitialState>
  /** Les fonctions `on…` retournent une fonction de désabonnement (pour ne pas fuir de listeners). */
  onVisibility(callback: (visible: boolean) => void): () => void
  onWorkArea(callback: (workArea: Rect) => void): () => void
  onMood(callback: (mood: PetMood) => void): () => void
  onReact(callback: (reaction: PetReaction) => void): () => void
  onAppearance(callback: (appearance: PetAppearance) => void): () => void
  onFx(callback: (fx: PetFx) => void): () => void
  onPetSettings(callback: (pet: PetSettings) => void): () => void
  petted(): void
  openMenu(): void
  onExit(callback: (open: boolean) => void): () => void
  left(launch: Launch): void
  onArrive(callback: (arrival: Arrival) => void): () => void
  onLeap(callback: () => void): () => void
}

// ─── Fenêtres "app" (réglages, stats) ────────────────────────────────────────────────────────

export const APP_IPC = {
  /** invoke : réglages actuels. */
  getSettings: 'app:get-settings',
  /** invoke : remplace les réglages de tracking (normalisés par le main, qui renvoie le résultat). */
  setTracking: 'app:set-tracking',
  /** invoke : active/désactive le serveur local, change son port. Renvoie les réglages à jour. */
  setIntegrations: 'app:set-integrations',
  /** invoke : nouveau jeton secret (l'ancien cesse de marcher). Renvoie les réglages à jour. */
  regenerateToken: 'app:regenerate-token',
  /** invoke : ouvre le sélecteur de dossier natif ; renvoie le chemin ou null. */
  pickFolder: 'app:pick-folder',
  /** invoke : état en direct du tracker. */
  getStatus: 'app:get-status',
  /** main → renderer : état en direct, une fois par seconde tant que la fenêtre est ouverte. */
  status: 'app:status',
  /** invoke : état de la partie (pièces, niveau, boutique, succès…). */
  getGame: 'app:get-game',
  /** main → renderer : la partie a changé. */
  game: 'app:game',
  /** invoke : acheter un objet de la boutique. */
  buy: 'app:buy',
  /** invoke : équiper / retirer un cosmétique. */
  equip: 'app:equip',
  /** invoke : ouvrir un coffre (payé en ambre). */
  openChest: 'app:open-chest',
  /** invoke : échanger des pièces contre de l'ambre. */
  tradeAmber: 'app:trade-amber',
  /** invoke : enregistrer l'aménagement de la pièce (revalidé par le main). */
  setRoom: 'app:set-room',
  /** invoke : acheter un meuble, un papier peint ou un sol. */
  buyFurniture: 'app:buy-furniture',
  /** invoke : lancer (minutes) ou arrêter (null) le minuteur de concentration. */
  setFocus: 'app:set-focus',
  /** invoke : nommer le pet ('' : sans nom). */
  setPetName: 'app:set-pet-name',
  /** invoke : humeur montrée aux amis (null : aucune). */
  setVibe: 'app:set-vibe',
  /** invoke : planter une graine dans un pot, cueillir une fleur. */
  plant: 'app:plant',
  harvest: 'app:harvest',
  /** invoke : fin d'une partie du mini-jeu. */
  submitScore: 'app:submit-score',
  /** invoke : taille et vitesse du pet, bulles, rappels de pause. */
  setPet: 'app:set-pet',
  /** invoke : actualités des amis. */
  getNews: 'app:get-news',
  /** invoke : ouvrir la fenêtre des réglages. */
  openSettings: 'app:open-settings',
  /** invoke : historique des N derniers jours (fenêtre de stats : semaine, récap). */
  getHistory: 'app:get-history',
  /** invoke : réglages divers (notifications). */
  setNotifications: 'app:set-notifications',
  /** invoke : lancer Devpet au démarrage de Windows. */
  setAutoStart: 'app:set-auto-start',
  /** invoke : état du compte "Friends". */
  getFriends: 'app:get-friends',
  /** main → renderer : l'état du compte a changé (connexion, synchro, erreur). */
  friends: 'app:friends',
  friendsSignUp: 'app:friends-sign-up',
  friendsSignIn: 'app:friends-sign-in',
  friendsSignOut: 'app:friends-sign-out',
  friendsDelete: 'app:friends-delete',
  /** invoke : classement de la semaine (soi + amis acceptés). */
  getLeaderboard: 'app:get-leaderboard',
  /** main → renderer : afficher tel onglet (fenêtre stats déjà ouverte). */
  openTab: 'app:open-tab',
  /** invoke : amis et demandes en cours. */
  getFriendList: 'app:get-friend-list',
  addFriend: 'app:add-friend',
  respondFriend: 'app:respond-friend',
  removeFriend: 'app:remove-friend',
  /** invoke : ouvrir ou refermer ma pièce aux amis. */
  setRoomOpen: 'app:set-room-open',
  visitRoom: 'app:visit-room',
  sendTreat: 'app:send-treat',
  /** invoke : attentions reçues par mon pet. */
  getTreats: 'app:get-treats',
  /** invoke : voyages du pet entre amis (relit la liste des amis qui acceptent les lancers). */
  getTravel: 'app:get-travel',
  /** main → renderer : un voyage commence, finit, ou un réglage a changé. */
  travel: 'app:travel',
  /** invoke : accepter ou non les lancers sur mon bureau. */
  setDeskOpen: 'app:set-desk-open',
  /** invoke : ami visé par mes lancers (null : personne). */
  setThrowTarget: 'app:set-throw-target',
  callPetBack: 'app:call-pet-back',
  /** invoke : version installée et mise à jour en cours. */
  getUpdate: 'app:get-update',
  /** main → renderer : l'état de la mise à jour a changé. */
  update: 'app:update',
  checkUpdate: 'app:check-update',
  installUpdate: 'app:install-update',
  setAutoUpdate: 'app:set-auto-update',
  /** invoke : copier une zone de la fenêtre dans le presse-papiers (photo de la pièce). */
  copyPhoto: 'app:copy-photo'
} as const

export type Slot = SlotName

export interface AppSettings {
  tracking: TrackingSettings
  trackingPaused: boolean
  integrations: IntegrationSettings
  /** Le serveur local n'a pas pu démarrer (port pris…). */
  integrationsError: string | null
  /** Notifications Windows (succès, évolutions, niveaux). */
  notifications: boolean
  /** Lancement avec Windows ; null : indisponible (app non installée, mode dev). */
  autoStart: boolean | null
  pet: PetSettings
  /** Le pet parle dans une bulle ; il propose des pauses. */
  bubbles: boolean
  breaks: boolean
}

export interface UpdateView {
  /** Version installée. */
  version: string
  /** 'unavailable' : mode dev ; 'current' : vérifié, rien de neuf ; 'ready' : téléchargée. */
  state: 'unavailable' | 'idle' | 'checking' | 'current' | 'downloading' | 'ready' | 'error'
  /** Nouvelle version trouvée. */
  next: string | null
  /** Recherche automatique. */
  auto: boolean
}

/** Réglages du pet modifiables depuis la fenêtre Settings (champs absents : inchangés). */
export type PetPatch = Partial<PetSettings & { bubbles: boolean; breaks: boolean }>

/** API exposée dans `window.devpetApp` par le preload des fenêtres réglages/stats. */
export interface DevpetAppApi {
  getSettings(): Promise<AppSettings>
  setTracking(tracking: TrackingSettings): Promise<TrackingSettings>
  setIntegrations(settings: Pick<IntegrationSettings, 'localServer' | 'port'>): Promise<AppSettings>
  regenerateToken(): Promise<AppSettings>
  pickFolder(): Promise<string | null>
  getStatus(): Promise<LiveStatus>
  onStatus(callback: (status: LiveStatus) => void): () => void
  getGame(): Promise<GameView>
  onGame(callback: (game: GameView) => void): () => void
  buy(itemId: string): Promise<{ ok: boolean; reason?: string }>
  equip(slot: Slot, itemId: string | null): Promise<GameView>
  openChest(): Promise<ChestResult>
  tradeAmber(): Promise<{ ok: boolean; reason?: string }>
  setRoom(layout: RoomLayout): Promise<GameView>
  buyFurniture(id: string): Promise<{ ok: boolean; reason?: string }>
  setFocus(minutes: number | null): Promise<GameView>
  setPetName(name: string): Promise<GameView>
  setVibe(vibe: Vibe | null): Promise<GameView>
  plant(pot: number, speciesId: string): Promise<{ ok: boolean; reason?: string }>
  harvest(pot: number): Promise<{ name: string; first: boolean } | null>
  /** Renvoie `true` si c'est un nouveau record. */
  submitScore(score: number): Promise<boolean>
  setPet(patch: PetPatch): Promise<AppSettings>
  getNews(): Promise<NewsItem[]>
  openSettings(): Promise<void>
  /** Jours (clé "AAAA-MM-JJ") des `days` derniers jours de code, aujourd'hui compris. */
  getHistory(days: number): Promise<Record<string, DayStats>>
  setNotifications(enabled: boolean): Promise<AppSettings>
  setAutoStart(enabled: boolean): Promise<AppSettings>
  getFriends(): Promise<FriendsStatus>
  onFriends(callback: (status: FriendsStatus) => void): () => void
  friendsSignUp(email: string, password: string, username: string): Promise<FriendsResult>
  friendsSignIn(email: string, password: string): Promise<FriendsResult>
  friendsSignOut(): Promise<FriendsStatus>
  friendsDelete(): Promise<FriendsResult>
  getLeaderboard(): Promise<Leaderboard | { error: string }>
  onOpenTab(callback: (tab: string) => void): () => void
  getFriendList(): Promise<FriendEntry[] | { error: string }>
  addFriend(username: string): Promise<FriendsResult>
  respondFriend(requesterId: string, accept: boolean): Promise<FriendsResult>
  /** Retirer un ami ou annuler une demande envoyée. */
  removeFriend(userId: string): Promise<FriendsResult>
  setRoomOpen(open: boolean): Promise<FriendsResult>
  visitRoom(userId: string): Promise<{ layout: RoomLayout } | { error: string }>
  sendTreat(userId: string, kind: TreatKind): Promise<FriendsResult>
  getTreats(): Promise<ReceivedTreat[]>
  getTravel(): Promise<TravelView>
  onTravel(callback: (view: TravelView) => void): () => void
  setDeskOpen(open: boolean): Promise<FriendsResult>
  setThrowTarget(userId: string | null): Promise<void>
  callPetBack(): Promise<void>
  getUpdate(): Promise<UpdateView>
  onUpdate(callback: (view: UpdateView) => void): () => void
  checkUpdate(): Promise<void>
  installUpdate(): Promise<void>
  setAutoUpdate(on: boolean): Promise<void>
  /** Zone en pixels CSS de la fenêtre. */
  copyPhoto(rect: { x: number; y: number; width: number; height: number }): Promise<boolean>
}
