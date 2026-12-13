// Alias d'import partagés par electron.vite.config.ts et vitest.config.ts.
// (Fichier séparé pour que la config des tests n'ait pas à charger electron-vite.)
// À garder en phase avec les "paths" des tsconfig*.json.
import { resolve } from 'node:path'

export const alias = {
  '@shared': resolve(import.meta.dirname, 'src/shared'),
  '@pet': resolve(import.meta.dirname, 'src/pet'),
  '@storage': resolve(import.meta.dirname, 'src/storage'),
  '@tracker': resolve(import.meta.dirname, 'src/tracker'),
  '@game': resolve(import.meta.dirname, 'src/game'),
  '@assets': resolve(import.meta.dirname, 'assets')
}
