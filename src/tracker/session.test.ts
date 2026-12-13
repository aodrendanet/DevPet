import { describe, expect, it } from 'vitest'
import { type CodeApp, DEFAULT_CODE_APPS } from './app-matcher'
import { DEFAULT_SESSION_RULES, Session } from './session'

const vscode = DEFAULT_CODE_APPS.find((a) => a.id === 'vscode') as CodeApp
const S = 1000
const MIN = 60 * S

/** Fait tourner la session à 1 Hz de `from` à `to` (exclu) ; renvoie les secondes créditées. */
function run(s: Session, from: number, to: number, paused = false): number {
  let total = 0
  for (let t = from; t < to; t += S) total += s.tick(t, paused).seconds
  return total
}

describe('Session (heartbeat)', () => {
  it('compte le temps quand on tape dans une app de code', () => {
    const s = new Session()
    s.setForeground(vscode, 0)
    s.tick(0, false)
    s.onInput('counted', 0)
    expect(run(s, S, 61 * S)).toBe(60)
  })

  it('continue à compter jusqu’à 2 min sans entrée (lecture), puis passe en idle', () => {
    const s = new Session()
    s.setForeground(vscode, 0)
    s.tick(0, false)
    s.onInput('counted', 0)
    const credited = run(s, S, 10 * MIN)
    expect(credited).toBe(DEFAULT_SESSION_RULES.idleTimeoutMs / S)
    expect(s.tick(10 * MIN, false).state).toBe('idle')
  })

  it('ne compte rien si l’app au premier plan n’est pas une app de code', () => {
    const s = new Session()
    s.setForeground(null, 0)
    s.tick(0, false)
    s.onInput('counted', 0)
    expect(run(s, S, MIN)).toBe(0)
    expect(s.tick(MIN, false).state).toBe('not-coding')
  })

  it('une entrée faite dans une AUTRE app ne valide pas le temps dans l’éditeur', () => {
    const s = new Session()
    s.setForeground(null, 0)
    s.onInput('counted', 0) // tape dans Discord…
    s.setForeground(vscode, S) // …puis bascule sur VS Code sans rien taper
    s.tick(S, false)
    expect(run(s, 2 * S, MIN)).toBe(0)
  })

  it('ignore les entrées rejetées par le filtre anti-triche', () => {
    const s = new Session()
    s.setForeground(vscode, 0)
    s.tick(0, false)
    s.onInput('robotic', 0)
    s.onInput('repeat', 0)
    expect(run(s, S, MIN)).toBe(0)
  })

  it('pause manuelle : rien n’est crédité', () => {
    const s = new Session()
    s.setForeground(vscode, 0)
    s.tick(0, true)
    s.onInput('counted', 0)
    expect(run(s, S, MIN, true)).toBe(0)
    expect(s.tick(MIN, true).state).toBe('paused')
  })

  it('après une veille, ne crédite pas tout l’écart d’un coup', () => {
    const s = new Session()
    s.setForeground(vscode, 0)
    s.tick(0, false)
    s.onInput('counted', 3 * 60 * MIN) // première frappe au réveil
    const r = s.tick(3 * 60 * MIN, false)
    expect(r.state).toBe('coding')
    expect(r.seconds).toBe(DEFAULT_SESSION_RULES.maxTickGapMs / S)
  })

  it('le délai d’inactivité est réglable', () => {
    const s = new Session({ ...DEFAULT_SESSION_RULES, idleTimeoutMs: 10 * S })
    s.setForeground(vscode, 0)
    s.tick(0, false)
    s.onInput('counted', 0)
    expect(run(s, S, MIN)).toBe(10)
  })

  it('mémorise le dernier instant où une app de code était au premier plan', () => {
    const s = new Session()
    s.setForeground(vscode, 5 * S)
    s.tick(7 * S, false)
    s.setForeground(null, 8 * S)
    s.tick(9 * S, false)
    expect(s.lastCodeForegroundAt).toBe(7 * S)
  })
})
