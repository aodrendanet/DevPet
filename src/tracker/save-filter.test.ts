import { describe, expect, it } from 'vitest'
import { SAVE_RULES, SaveFilter } from './save-filter'

describe('SaveFilter', () => {
  it('compte une sauvegarde de code faite depuis l’éditeur', () => {
    expect(new SaveFilter().judge('src/main.ts', 1000, 900)).toBe('counted')
  })

  it('ignore les fichiers qui ne sont pas du code', () => {
    expect(new SaveFilter().judge('package-lock.json', 1000, 1000)).toBe('not-code')
    expect(new SaveFilter().judge('Assets/hero.png', 1000, 1000)).toBe('not-code')
  })

  it('ignore les écritures faites sans éditeur au premier plan depuis 1 min (outil, build…)', () => {
    const f = new SaveFilter()
    expect(f.judge('src/gen.ts', 200_000, 200_000 - SAVE_RULES.editorWindowMs - 1)).toBe('not-in-editor')
    expect(f.judge('src/gen.ts', 200_000, -Infinity)).toBe('not-in-editor')
  })

  it('ne compte qu’une fois les sauvegardes rapprochées du même fichier', () => {
    const f = new SaveFilter()
    expect(f.judge('a.gml', 0, 0)).toBe('counted')
    expect(f.judge('a.gml', 50, 0)).toBe('duplicate')
    expect(f.judge('b.gml', 60, 0)).toBe('counted') // autre fichier : compté
    expect(f.judge('a.gml', SAVE_RULES.dedupeMs, SAVE_RULES.dedupeMs)).toBe('counted')
  })

  it('garde une mémoire bornée sur une longue journée', () => {
    const f = new SaveFilter()
    for (let i = 0; i < 5000; i++) f.judge(`src/f${i}.ts`, i * 20_000, i * 20_000)
    // Accès interne pour le test : la Map ne doit pas grossir indéfiniment.
    expect((f as unknown as { lastCounted: Map<string, number> }).lastCounted.size).toBeLessThan(600)
  })
})
