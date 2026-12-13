import { describe, expect, it } from 'vitest'
import type { Rect } from '@shared/types'
import { petWindowLayout, windowRectFor } from './window-layout'

describe('petWindowLayout', () => {
  it('ajoute les marges et donne des tailles entières', () => {
    // 32 px × 4 (échelle physique) / 1,25 (DPI 125 %) = 102,4 DIP
    const l = petWindowLayout(102.4, 102.4)
    expect(l.offsetX).toBe(52)
    expect(l.offsetY).toBe(103)
    expect(l.width).toBe(103 + 104)
    expect(l.height).toBe(103 + 103)
    for (const v of Object.values(l)) expect(Number.isInteger(v)).toBe(true)
  })
})

describe('windowRectFor', () => {
  const layout = petWindowLayout(96, 96) // offsets 48 / 96
  const workArea: Rect = { x: 0, y: 0, width: 1920, height: 1040 }

  it('place la fenêtre pour que le pet soit dessiné à sa position', () => {
    const out: Rect = { x: 0, y: 0, width: 0, height: 0 }
    windowRectFor({ x: 500, y: 944, vx: 0, vy: 0 }, layout, workArea, out)
    expect(out).toEqual({ x: 452, y: 848, width: 192, height: 192 })
    // Le bas de la fenêtre tombe sur le sol (bas de la zone de travail).
    expect(out.y + out.height).toBe(workArea.height)
  })

  it('tient compte de l’origine de la zone de travail (barre des tâches en haut/à gauche)', () => {
    const out: Rect = { x: 0, y: 0, width: 0, height: 0 }
    windowRectFor({ x: 0, y: 0, vx: 0, vy: 0 }, layout, { x: 60, y: 40, width: 1000, height: 800 }, out)
    expect(out.x).toBe(60 - 48)
    expect(out.y).toBe(40 - 96)
  })

  it('arrondit au pixel et réutilise l’objet de sortie', () => {
    const out: Rect = { x: 0, y: 0, width: 0, height: 0 }
    const r = windowRectFor({ x: 10.6, y: 20.4, vx: 0, vy: 0 }, layout, workArea, out)
    expect(r).toBe(out)
    expect(out.x).toBe(-37)
    expect(out.y).toBe(-76)
  })
})
