// Hook clavier/souris global (process main uniquement), via uiohook-napi.
//
// VIE PRIVÉE — ce module est la frontière :
//   - il transforme chaque événement natif en { kind, t } (+ le code de touche, utilisé
//     uniquement en mémoire par l'InputFilter pour reconnaître une touche maintenue) ;
//   - il ignore les mouvements de souris ;
//   - il ne stocke, ne logge et n'envoie rien : les compteurs sont faits plus loin.
// Quand le tracking est en pause, le hook est ARRÊTÉ (pas seulement ignoré).
import uiohook from 'uiohook-napi'
import type { InputEvent } from './input-filter'

const { uIOhook } = uiohook

export class InputMonitor {
  private running = false

  constructor(private readonly onEvent: (e: InputEvent) => void) {}

  start(): void {
    if (this.running) return
    // Un seul listener générique : on trie nous-mêmes par type (et on jette mousemove tout de suite).
    uIOhook.on('input', this.handle)
    uIOhook.start()
    this.running = true
  }

  stop(): void {
    if (!this.running) return
    uIOhook.off('input', this.handle)
    uIOhook.stop()
    this.running = false
  }

  get isRunning(): boolean {
    return this.running
  }

  private readonly handle = (e: { type: number; keycode?: number }): void => {
    const t = Date.now()
    switch (e.type) {
      case 4: // EVENT_KEY_PRESSED
        this.onEvent({ kind: 'key', phase: 'down', key: e.keycode ?? 0, t })
        break
      case 5: // EVENT_KEY_RELEASED
        this.onEvent({ kind: 'key', phase: 'up', key: e.keycode ?? 0, t })
        break
      case 7: // EVENT_MOUSE_PRESSED (un clic = un appui, peu importe le relâchement)
        this.onEvent({ kind: 'click', t })
        break
      case 11: // EVENT_MOUSE_WHEEL
        this.onEvent({ kind: 'wheel', t })
        break
      // EVENT_MOUSE_MOVED (9) et le reste : ignorés.
    }
  }
}
