// Build des 3 cibles Electron avec Vite :
//  - main     : process Node (fenêtres, tray, storage, plus tard tracker/ et game/) → ESM
//  - preload  : pont IPC → CommonJS (.cjs), car un preload SANDBOXÉ ne peut pas être un module ESM
//  - renderer : pages web → multi-pages : overlay du pet (TypeScript pur, le plus léger possible),
//               stats et réglages (React)
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import { alias } from './aliases.ts'


export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: { alias },
    build: {
      rollupOptions: { input: { index: resolve('src/main/index.ts') } }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: { alias },
    build: {
      // Un preload SANDBOXÉ ne peut require() qu'electron : pas de chunk partagé entre les deux
      // preloads, chacun doit être un fichier autonome.
      isolatedEntries: true,
      rollupOptions: {
        input: { overlay: resolve('src/preload/overlay.ts'), app: resolve('src/preload/app.ts') },
        output: { format: 'cjs', entryFileNames: '[name].cjs' }
      }
    }
  },
  renderer: {
    root: resolve('src/renderer'),
    resolve: { alias },
    plugins: [react()],
    build: {
      rollupOptions: {
        input: {
          overlay: resolve('src/renderer/overlay/index.html'),
          stats: resolve('src/renderer/stats/index.html'),
          settings: resolve('src/renderer/settings/index.html')
        }
      }
    }
  }
})
