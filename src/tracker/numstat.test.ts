import { describe, expect, it } from 'vitest'
import { numstatDelta, parseNumstat } from './numstat'

describe('parseNumstat', () => {
  it('lit les lignes ajoutées/supprimées des fichiers de code', () => {
    const n = parseNumstat('12\t3\tsrc/main.ts\r\n0\t7\tscripts/scr_player/scr_player.gml\n')
    expect(n.get('src/main.ts')).toEqual({ added: 12, removed: 3 })
    expect(n.get('scripts/scr_player/scr_player.gml')).toEqual({ added: 0, removed: 7 })
  })

  it('ignore binaires, fichiers non-code et lignes vides', () => {
    const n = parseNumstat('-\t-\tsprites/hero.png\n900\t850\tpackage-lock.json\n\n5\t1\tPlayer.cs\n')
    expect([...n.keys()]).toEqual(['Player.cs'])
  })

  it('gère les renommages', () => {
    const n = parseNumstat('4\t2\tsrc/{old => new}/a.ts\n1\t1\tb.ts => c.ts\n')
    expect(n.has('src/new/a.ts')).toBe(true)
    expect(n.has('c.ts')).toBe(true)
  })
})

describe('numstatDelta', () => {
  it('compte ce qui a augmenté depuis la mesure précédente', () => {
    const prev = parseNumstat('10\t2\ta.ts\n')
    const next = parseNumstat('15\t2\ta.ts\n3\t0\tb.gd\n')
    expect(numstatDelta(prev, next)).toEqual({ added: 8, removed: 0, topLanguage: 'TypeScript' })
  })

  it('après un commit (instantané qui retombe), ne compte rien de négatif', () => {
    const prev = parseNumstat('40\t10\ta.ts\n')
    expect(numstatDelta(prev, parseNumstat(''))).toEqual({ added: 0, removed: 0, topLanguage: null })
  })

  it('attribue le langage du fichier le plus modifié', () => {
    const d = numstatDelta(new Map(), parseNumstat('2\t0\ta.ts\n30\t5\tscr.gml\n'))
    expect(d.topLanguage).toBe('GML')
  })
})
