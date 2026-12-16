import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, LIMITS, normalizeConfig } from './config'

describe('normalizeConfig', () => {
  it('renvoie les valeurs par défaut pour une entrée absente ou invalide', () => {
    for (const raw of [undefined, null, 42, 'texte', [], [1, 2]]) {
      expect(normalizeConfig(raw)).toEqual(DEFAULT_CONFIG)
    }
  })

  it('conserve les valeurs valides', () => {
    const cfg = normalizeConfig({ petVisible: false, trackingPaused: true, pet: { scale: 4, walkSpeed: 60 } })
    expect(cfg).toEqual({
      version: 1,
      petVisible: false,
      trackingPaused: true,
      pet: { scale: 4, walkSpeed: 60 },
      tracking: DEFAULT_CONFIG.tracking,
      integrations: DEFAULT_CONFIG.integrations,
      notifications: true,
      autoStartConfigured: false,
      roomOpen: false, // rien n'est partagé sans le demander
      lastTreat: 0,
      bubbles: true,
      breaks: true,
      deskOpen: false,
      throwTarget: null,
      autoUpdate: true
    })
  })

  it('remplace champ par champ ce qui a un mauvais type, sans toucher au reste', () => {
    const cfg = normalizeConfig({ petVisible: 'oui', trackingPaused: true, pet: { scale: '3', walkSpeed: 80 } })
    expect(cfg.petVisible).toBe(DEFAULT_CONFIG.petVisible)
    expect(cfg.trackingPaused).toBe(true)
    expect(cfg.pet.scale).toBe(DEFAULT_CONFIG.pet.scale)
    expect(cfg.pet.walkSpeed).toBe(80)
  })

  it('borne les nombres et arrondit l’échelle à un entier', () => {
    expect(normalizeConfig({ pet: { scale: 100 } }).pet.scale).toBe(LIMITS.scale.max)
    expect(normalizeConfig({ pet: { scale: 0 } }).pet.scale).toBe(LIMITS.scale.min)
    expect(normalizeConfig({ pet: { scale: 2.6 } }).pet.scale).toBe(3)
    expect(normalizeConfig({ pet: { walkSpeed: Number.NaN } }).pet.walkSpeed).toBe(DEFAULT_CONFIG.pet.walkSpeed)
    expect(normalizeConfig({ pet: { walkSpeed: 1e9 } }).pet.walkSpeed).toBe(LIMITS.walkSpeed.max)
  })

  it('ignore les champs inconnus', () => {
    expect(normalizeConfig({ hacked: true })).not.toHaveProperty('hacked')
  })
})

describe('normalizeConfig — tracking', () => {
  it('fournit la liste d’apps par défaut et aucun dossier', () => {
    const cfg = normalizeConfig(undefined)
    expect(cfg.tracking.apps.map((a) => a.id)).toContain('vscode')
    expect(cfg.tracking.folders).toEqual([])
    expect(cfg.tracking.idleTimeoutMinutes).toBe(2)
  })

  it('les défauts ne sont pas partagés entre deux configs (pas de mutation croisée)', () => {
    const a = normalizeConfig(undefined)
    a.tracking.apps[0].processes.push('evil.exe')
    expect(normalizeConfig(undefined).tracking.apps[0].processes).not.toContain('evil.exe')
  })

  it('garde les apps valides, ignore les mal formées et les doublons', () => {
    const cfg = normalizeConfig({
      tracking: {
        apps: [
          { id: 'mine', name: 'Mon IDE', processes: ['myide.exe', '', 42], enabled: false },
          { id: 'mine', name: 'Doublon', processes: ['x.exe'] },
          { id: '', processes: ['y.exe'] },
          { id: 'noproc', processes: [] },
          'texte'
        ]
      }
    })
    expect(cfg.tracking.apps).toEqual([{ id: 'mine', name: 'Mon IDE', processes: ['myide.exe'], enabled: false }])
  })

  it('dédoublonne les dossiers et borne le délai d’inactivité', () => {
    const cfg = normalizeConfig({ tracking: { folders: ['C:/a', 'C:/a', '', 3], idleTimeoutMinutes: 999 } })
    expect(cfg.tracking.folders).toEqual(['C:/a'])
    expect(cfg.tracking.idleTimeoutMinutes).toBe(LIMITS.idleTimeoutMinutes.max)
  })

  it('integrations : serveur local désactivé par défaut, port borné, jeton validé', () => {
    expect(DEFAULT_CONFIG.integrations.localServer).toBe(false)
    const ok = normalizeConfig({ integrations: { localServer: true, port: 50000, token: 'a'.repeat(32) } })
    expect(ok.integrations).toEqual({ localServer: true, port: 50000, token: 'a'.repeat(32) })
    const bad = normalizeConfig({ integrations: { localServer: 'yes', port: 80, token: 'short' } })
    expect(bad.integrations).toEqual({ localServer: false, port: LIMITS.port.min, token: '' })
  })
})
