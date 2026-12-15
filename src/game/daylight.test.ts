import { describe, expect, it } from 'vitest'
import { daylight, mix, weatherAt } from './daylight'

const DEC = new Date(2026, 11, 21)
const JUN = new Date(2026, 5, 21)

describe('daylight', () => {
  it('jour à midi, nuit à minuit, soleil puis lune', () => {
    expect(daylight(12, DEC)).toMatchObject({ dark: 0, phase: 'day', body: 'sun' })
    expect(daylight(0, DEC)).toMatchObject({ dark: 1, phase: 'night', body: 'moon' })
  })

  it('suit les saisons : à 18 h il fait nuit en décembre et jour en juin', () => {
    expect(daylight(18, DEC).dark).toBe(1)
    expect(daylight(18, JUN).dark).toBe(0)
  })

  it('transitions continues : pas de saut d’obscurité ni d’avancée hors de 0..1', () => {
    for (const date of [DEC, JUN]) {
      let before = daylight(0, date).dark
      for (let h = 0.02; h < 24; h += 0.02) {
        const d = daylight(h, date)
        expect(Math.abs(d.dark - before)).toBeLessThan(0.05)
        expect(d.progress).toBeGreaterThanOrEqual(0)
        expect(d.progress).toBeLessThanOrEqual(1)
        before = d.dark
      }
    }
    expect(daylight(daylight(12, DEC).sunrise, DEC).phase).toBe('dawn')
    expect(daylight(daylight(12, DEC).sunset, DEC).phase).toBe('dusk')
  })

  it('mix', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(mix('#102030', '#102030', 0.7)).toBe('#102030')
  })
})

describe('weatherAt', () => {
  it('stable pendant 6 h, variée sur l’année, neige seulement en hiver', () => {
    expect(weatherAt(new Date(2026, 3, 2, 13))).toBe(weatherAt(new Date(2026, 3, 2, 17, 59)))
    const summer = new Set<string>()
    const winter = new Set<string>()
    for (let d = 1; d <= 28; d++)
      for (const h of [1, 7, 13, 19]) {
        summer.add(weatherAt(new Date(2026, 6, d, h)))
        winter.add(weatherAt(new Date(2026, 0, d, h)))
      }
    expect([...summer].sort()).toEqual(['clear', 'cloudy', 'rain'])
    expect([...winter].sort()).toEqual(['clear', 'cloudy', 'snow'])
  })
})
