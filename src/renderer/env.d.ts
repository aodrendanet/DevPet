/// <reference types="vite/client" />
import type { DevpetAppApi, DevpetOverlayApi } from '@shared/ipc'

declare global {
  interface Window {
    /** Exposé par src/preload/overlay.ts — uniquement dans la fenêtre du pet. */
    devpet: DevpetOverlayApi
    /** Exposé par src/preload/app.ts — uniquement dans les fenêtres stats et réglages. */
    devpetApp: DevpetAppApi
  }
}
