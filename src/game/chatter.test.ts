import { describe, expect, it } from 'vitest'
import { GLYPH_H, GLYPH_W, glyph } from '@pet/pixel-font'
import {
  ALL_LINES,
  BREAK_AFTER,
  BREAK_EVERY,
  LINE_MAX,
  type Moment,
  ambient,
  answer,
  newChatter,
  wrap
} from './chatter'

const MIN = 60_000
const moment = (patch: Partial<Moment> = {}): Moment => ({
  coding: true,
  sessionSeconds: 600,
  todaySeconds: 3600,
  streak: 3,
  dayKey: '2026-06-10',
  hour: 15,
  away: false,
  breaks: true,
  ...patch
})
const zero = (): number => 0

describe('phrases du pet', () => {
  it('tiennent toutes dans la bulle et n’utilisent que des lettres dessinées', () => {
    const blank = glyph('€')
    expect(blank).toHaveLength(GLYPH_W * GLYPH_H)
    for (const line of ALL_LINES) {
      const lines = wrap(line)
      expect(lines.join(' '), line).toBe(line) // rien de coupé
      for (const l of lines) expect(l.length, line).toBeLessThanOrEqual(LINE_MAX)
      for (const c of line.replaceAll(' ', '')) expect(glyph(c).some(Boolean), `${line} : ${c}`).toBe(true)
    }
  })

  it('répond aux événements, sans bavarder ni se répéter', () => {
    const s = newChatter(0)
    const first = answer(s, 'petted', 100_000, zero)
    expect(first).not.toBeNull()
    expect(answer(s, 'petted', 103_000, zero)).toBeNull()
    expect(answer(s, 'petted', 107_000, zero)).not.toBe(first)
  })

  it('propose une pause après 50 min, puis toutes les 30 ; une nouvelle session repart de zéro', () => {
    const s = newChatter(0)
    const at = (sessionSeconds: number, breaks = true): boolean =>
      ambient(s, moment({ sessionSeconds, breaks }), MIN, zero)?.pause ?? false
    expect(at(BREAK_AFTER - 1)).toBe(false)
    expect(at(BREAK_AFTER)).toBe(true)
    expect(at(BREAK_AFTER + 60)).toBe(false)
    expect(at(BREAK_AFTER + BREAK_EVERY)).toBe(true)
    expect(at(60)).toBe(false)
    expect(at(BREAK_AFTER)).toBe(true)
    expect(ambient(newChatter(0), moment({ sessionSeconds: BREAK_AFTER, breaks: false }), MIN, zero)).toBeNull()
  })

  it('rappelle la série une fois par soir, parle rarement, et se tait si personne n’est là', () => {
    const s = newChatter(0)
    const evening = moment({ hour: 21, todaySeconds: 60, coding: false, sessionSeconds: 0 })
    expect(ambient(s, evening, MIN, zero)?.text).toBe('Save the streak!')
    expect(ambient(s, evening, 2 * MIN, zero)).toBeNull()
    expect(ambient(s, moment(), 21 * MIN, zero)).not.toBeNull()
    expect(ambient(s, moment(), 22 * MIN, zero)).toBeNull()
    expect(ambient(s, moment({ sessionSeconds: 30 * 60 }), 60 * MIN, zero)).toBeNull()
    expect(ambient(s, moment({ away: true, sessionSeconds: BREAK_AFTER }), 99 * MIN, zero)).toBeNull()
  })
})
