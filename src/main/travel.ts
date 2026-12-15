// Voyages du pet, côté bureau : fait sortir et rentrer notre pet, ouvre une deuxième petite fenêtre
// pour celui d'un ami, et relie tout ça aux menus. Les règles sont dans integrations/travel-service.ts.
//
// La fenêtre du visiteur est la même que celle du pet (même page, mêmes protections) ; elle n'existe
// que pendant la visite, donc rien à payer le reste du temps.
import { Menu, ipcMain, powerMonitor } from 'electron'
import type { PetAppearance } from '@shared/game'
import { APP_IPC, IPC, type OverlayInitialState } from '@shared/ipc'
import type { PetSettings } from '@shared/types'
import { type Arrival, type Person, type TravelView, parseLaunch } from '@shared/travel'
import { type HomeReason, type TravelBackend, TravelService, type Visitor } from '../integrations/travel-service'
import { openStatsWindow } from './app-windows'
import { OverlayWindow, currentWorkArea } from './overlay-window'

/** Personne devant le PC depuis ce temps (s) : pas de visite dans le vide. */
const ABSENT_AFTER = 10 * 60
/** Délai (ms) laissé au visiteur pour sauter hors de l'écran avant de fermer sa fenêtre. */
const LEAP_MS = 3_000

interface TravelOptions {
  backend: TravelBackend | null
  settings: {
    deskOpen: boolean
    target: Person | null
    save(patch: { deskOpen?: boolean; target?: Person | null }): void
  }
  overlay(): OverlayWindow | null
  petVisible(): boolean
  pet(): PetSettings
  petName(): string
  /** Le pet a-t-il le droit de parler (réglage des bulles) ? */
  bubbles(): boolean
  popUp(menu: Menu): void
  broadcast(view: TravelView): void
  /** L'état des menus a changé (icône de la zone de notification). */
  changed(): void
  notify(title: string, body: string): void
  /** Notre pet est content de la visite. */
  cheer(): void
}

export interface Travel {
  readonly service: TravelService
  /** Sous-menu "Throw to" du clic droit sur le pet. */
  menuItem(): Electron.MenuItemConstructorOptions
  /** État initial si la page qui le demande est la fenêtre du visiteur. */
  initialStateFor(sender: Electron.WebContents): OverlayInitialState | null
  /** Réglages de taille ou de vitesse changés. */
  applyPetSettings(): void
}

export function setupTravel(opts: TravelOptions): Travel {
  let guest: { window: OverlayWindow; visitor: Visitor; leaving: boolean } | null = null
  let locked = false
  powerMonitor.on('lock-screen', () => (locked = true))
  powerMonitor.on('unlock-screen', () => (locked = false))

  const closeGuest = (): void => {
    const g = guest
    guest = null
    if (g && !g.window.win.isDestroyed()) g.window.win.destroy()
  }

  const service: TravelService = new TravelService({
    backend: opts.backend,
    settings: opts.settings,
    canReceive: () => opts.petVisible() && !locked && powerMonitor.getSystemIdleTime() < ABSENT_AFTER,
    petHome: (arrival, reason, username, message) => {
      const overlay = opts.overlay()
      const full: Arrival = { ...arrival, say: opts.bubbles() ? greeting(reason, message) : null }
      // D'abord la position de départ (hors de l'écran), ensuite l'affichage.
      overlay?.send(IPC.arrive, full)
      if (opts.petVisible()) overlay?.show()
      if (reason === 'away') opts.notify(`${username} isn't around`, `Nobody caught ${opts.petName()}. Try again later.`)
      if (reason === 'refused' && message) opts.notify(`${opts.petName()} bounced back`, message)
    },
    petLanded: (username) =>
      opts.notify(`${opts.petName()} landed at ${username}'s`, 'It comes back in 10 minutes, or when you call it from the tray icon.'),
    visitorArrives: (visitor) => {
      closeGuest()
      const window = new OverlayWindow()
      guest = { window, visitor, leaving: false }
      window.win.once('ready-to-show', () => window.show())
      opts.notify(`${visitor.username} threw a pet at you`, `${petNameOf(visitor)} is visiting. Grab it and throw it back!`)
      opts.cheer()
    },
    visitorLeaves: (now) => {
      const g = guest
      if (!g || now) return closeGuest()
      g.leaving = true
      g.window.send(IPC.leap, null)
      setTimeout(() => guest === g && closeGuest(), LEAP_MS)
    },
    onView: (view) => {
      opts.overlay()?.send(IPC.exit, service.armed)
      opts.broadcast(view)
      opts.changed()
    }
  })

  // Un pet vient de passer le bord de l'écran.
  ipcMain.on(IPC.left, (e, raw: unknown) => {
    const launch = parseLaunch(raw)
    const overlay = opts.overlay()
    if (guest && e.sender === guest.window.win.webContents) {
      if (guest.leaving || !launch) closeGuest()
      else service.returnVisitor(launch)
    } else if (overlay && e.sender === overlay.win.webContents && !service.isAway) {
      overlay.hide()
      void service.throwPet(launch ?? { side: 'right', speed: 900, lift: 0, height: 0.5 })
    }
  })

  // Clic droit sur le visiteur.
  ipcMain.on(IPC.menu, (e) => {
    if (!guest || e.sender !== guest.window.win.webContents) return
    const { username } = guest.visitor
    opts.popUp(
      Menu.buildFromTemplate([
        { label: `${petNameOf(guest.visitor)}, ${username}'s pet`, enabled: false },
        { type: 'separator' },
        { label: 'Send it home', click: () => service.sendHome() },
        { label: 'Stop receiving visits', click: () => void service.setDeskOpen(false) }
      ])
    )
  })

  ipcMain.handle(APP_IPC.getTravel, async () => {
    await service.refreshDesks()
    return service.view()
  })
  ipcMain.handle(APP_IPC.setDeskOpen, (_e, open: unknown) => service.setDeskOpen(open === true))
  ipcMain.handle(APP_IPC.setThrowTarget, (_e, id: unknown) => service.setTarget(typeof id === 'string' ? id : null))
  ipcMain.handle(APP_IPC.callPetBack, () => service.callBack())

  return {
    service,
    menuItem: () => {
      const { available, candidates, target } = service.view()
      const armed = service.armed ? target?.userId : null
      return {
        label: 'Throw to',
        visible: available,
        submenu: [
          { label: 'Nobody, bounce on the edges', type: 'radio', checked: !armed, click: () => service.setTarget(null) },
          ...candidates.map((c): Electron.MenuItemConstructorOptions => ({
            label: c.username,
            type: 'radio',
            checked: c.userId === armed,
            click: () => service.setTarget(c.userId)
          })),
          ...(candidates.length === 0
            ? [{ type: 'separator' as const }, { label: 'None of your friends accept visits yet', enabled: false }]
            : []),
          { type: 'separator' },
          { label: 'Set up visits…', click: () => openStatsWindow('Friends') }
        ]
      }
    },
    initialStateFor: (sender) => {
      if (!guest || sender !== guest.window.win.webContents) return null
      const { visitor } = guest
      const appearance: PetAppearance = { stage: visitor.stage, cosmetics: visitor.cosmetics, aura: visitor.aura, trail: visitor.trail }
      return {
        pet: opts.pet(),
        visible: true,
        workArea: currentWorkArea(),
        mood: 'normal',
        appearance,
        exit: true, // on peut toujours le relancer chez lui
        arrival: { ...visitor.arrival, say: opts.bubbles() ? `Hi! I'm ${plain(petNameOf(visitor))}` : null }
      }
    },
    applyPetSettings: () => guest?.window.send(IPC.petSettings, opts.pet())
  }
}

const petNameOf = (v: Visitor): string => v.petName || `${v.username}'s pet`

/** La police des bulles n'a que des lettres simples ; un nom trop long ne tient pas. */
const plain = (name: string): string => {
  const ascii = name.normalize('NFD').replace(/[^A-Za-z0-9 '-]/g, '').trim()
  return ascii && ascii.length <= 14 ? ascii : 'new here'
}

function greeting(reason: HomeReason, message?: string): string {
  if (reason === 'returned') return 'What a trip!'
  if (reason === 'recalled') return 'Home sweet home'
  if (reason === 'away') return 'Nobody caught me'
  if (/closed/i.test(message ?? '')) return 'Door was closed'
  if (/visiting/i.test(message ?? '')) return 'No room for me there'
  if (/too many/i.test(message ?? '')) return 'I need a rest'
  return 'Could not get through'
}
