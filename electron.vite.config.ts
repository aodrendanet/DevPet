// Build des 3 cibles Electron avec Vite :
//  - main     : process Node (fenêtres, tray, storage, plus tard tracker/ et game/) → ESM
//  - preload  : pont IPC → CommonJS (.cjs), car un preload SANDBOXÉ ne peut pas être un module ESM
//  - renderer : pages web (overlay du pet, stats) → multi-pages
import { resolve } from 'node:path'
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
      rollupOptions: {
        input: { overlay: resolve('src/preload/overlay.ts') },
        output: { format: 'cjs', entryFileNames: '[name].cjs' }
      }
    }
  },
  renderer: {
    root: resolve('src/renderer'),
    resolve: { alias },
    build: {
      rollupOptions: {
        input: {
          overlay: resolve('src/renderer/overlay/index.html'),
          stats: resolve('src/renderer/stats/index.html')
        }
      }
    }
  }
})
