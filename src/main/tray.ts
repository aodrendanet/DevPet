// Icône dans la zone de notification (à côté de l'horloge) + son menu.
// Le tray ne connaît pas l'état de l'app : il lit et modifie via les callbacks qu'on lui passe,
// et `refresh()` reconstruit le menu quand l'état change (libellés, case cochée).
import { Menu, Tray, nativeImage } from 'electron'

export interface TrayActions {
  isPetVisible(): boolean
  setPetVisible(visible: boolean): void
  isTrackingPaused(): boolean
  setTrackingPaused(paused: boolean): void
  /** "Call Pixel back" quand le pet est chez un ami, sinon null. */
  callBackLabel(): string | null
  callBack(): void
  /** "Restart to update to 0.3.0" quand une mise à jour est prête, sinon null. */
  updateLabel(): string | null
  installUpdate(): void
  openStats(): void
  openSettings(): void
  quit(): void
}

export interface AppTray {
  refresh(): void
  /** Texte au survol de l'icône (ex. "Devpet — 1h 12m coded today"). */
  setTooltip(text: string): void
  /** Ouvre un autre menu sous le curseur (clic droit sur le pet). */
  popUp(menu: Menu): void
  destroy(): void
}

export function createTray(iconPath: string, actions: TrayActions): AppTray {
  const tray = new Tray(nativeImage.createFromPath(iconPath))
  tray.setToolTip('Devpet')

  const refresh = (): void => {
    const visible = actions.isPetVisible()
    const callBack = actions.callBackLabel()
    const update = actions.updateLabel()
    tray.setContextMenu(
      Menu.buildFromTemplate([
        callBack
          ? { label: callBack, click: () => actions.callBack() }
          : { label: visible ? 'Hide pet' : 'Show pet', click: () => actions.setPetVisible(!visible) },
        {
          label: 'Pause tracking',
          type: 'checkbox',
          checked: actions.isTrackingPaused(),
          click: (item) => actions.setTrackingPaused(item.checked)
        },
        { label: 'Open stats…', click: () => actions.openStats() },
        { label: 'Settings…', click: () => actions.openSettings() },
        { type: 'separator' },
        ...(update ? [{ label: update, click: () => actions.installUpdate() }] : []),
        { label: 'Quit Devpet', click: () => actions.quit() }
      ])
    )
  }

  // Sous Windows, le menu ne s'ouvre qu'au clic droit par défaut : on l'ouvre aussi au clic gauche.
  tray.on('click', () => tray.popUpContextMenu())
  refresh()

  let tooltip = ''
  const setTooltip = (text: string): void => {
    if (text === tooltip) return
    tooltip = text
    tray.setToolTip(text)
  }

  return { refresh, setTooltip, popUp: (menu) => tray.popUpContextMenu(menu), destroy: () => tray.destroy() }
}
