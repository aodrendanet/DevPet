/// <reference types="vite/client" />
import type { DevpetOverlayApi } from '@shared/ipc'

declare global {
  interface Window {
    /** Exposé par src/preload/overlay.ts (absent dans la fenêtre de stats). */
    devpet: DevpetOverlayApi
  }
}
