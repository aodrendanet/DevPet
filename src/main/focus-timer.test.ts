import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FocusTimer } from './focus-timer'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('FocusTimer', () => {
  const setup = () => {
    const coded = { s: 100 }
    const ends: Array<[number, boolean]> = []
    return { coded, ends, timer: new FocusTimer(() => coded.s, (m, ok) => ends.push([m, ok])) }
  }

  it('réussie si on a codé au moins la moitié du temps', () => {
    const { coded, ends, timer } = setup()
    timer.start(25)
    expect(timer.running?.minutes).toBe(25)
    coded.s += 12.5 * 60
    vi.advanceTimersByTime(25 * 60_000)
    expect(ends).toEqual([[25, true]])
    expect(timer.running).toBeNull()
    timer.start(15)
    vi.advanceTimersByTime(15 * 60_000)
    expect(ends.at(-1)).toEqual([15, false])
  })

  it('arrêtée ou relancée : l’ancienne session ne se termine jamais', () => {
    const { ends, timer } = setup()
    timer.start(15)
    timer.stop()
    vi.advanceTimersByTime(60 * 60_000)
    expect(ends).toEqual([])
    timer.start(15)
    vi.advanceTimersByTime(10 * 60_000)
    timer.start(50)
    vi.advanceTimersByTime(10 * 60_000)
    expect(ends).toEqual([])
    timer.stop()
  })
})
