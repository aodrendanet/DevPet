// Lance Vitest avec un dossier courant dont la lettre de lecteur est en MAJUSCULE.
//
// Pourquoi : un terminal ouvert par VS Code sous Windows démarre souvent en `c:\…`. Vitest
// charge alors une partie de ses modules via `c:\…` et une autre via `C:\…` : Node les voit comme
// deux modules distincts, et chaque fichier de test échoue avec
// "Cannot read properties of undefined (reading 'config')". Le corriger dans vitest.config.ts
// est trop tard (le CLI a déjà chargé ses modules) : il faut le faire avant de lancer Vitest.
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..').replace(/^[a-z]:/, (drive) => drive.toUpperCase())
const vitest = resolve(root, 'node_modules/vitest/vitest.mjs')
const result = spawnSync(process.execPath, [vitest, ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' })
process.exit(result.status ?? 1)
