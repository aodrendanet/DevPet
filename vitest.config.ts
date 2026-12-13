// Tests unitaires : uniquement la logique pure (pet/, storage/, plus tard tracker/ et game/).
// Environnement Node, sans Electron ni navigateur : rapide et déterministe.
// Sous Windows, lance-les avec `npm test` (passe par scripts/vitest.mjs : voir pourquoi là-bas).
import { defineConfig } from 'vitest/config'
import { alias } from './aliases.ts'

export default defineConfig({
  resolve: { alias },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node'
  }
})
