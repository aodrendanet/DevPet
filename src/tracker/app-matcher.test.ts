import { describe, expect, it } from 'vitest'
import { AppMatcher, type CodeApp, DEFAULT_CODE_APPS, exeName } from './app-matcher'

const matcher = new AppMatcher(DEFAULT_CODE_APPS)

describe('AppMatcher', () => {
  it('reconnaît les apps par défaut, quel que soit le chemin ou la casse', () => {
    expect(matcher.match('C:\\Users\\me\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe')?.id).toBe('vscode')
    expect(matcher.match('rider64.exe')?.id).toBe('rider')
    expect(matcher.match('GameMaker.exe')?.id).toBe('gamemaker')
  })

  it('accepte les jokers (nom d’exécutable qui change avec la version)', () => {
    expect(matcher.match('D:\\Tools\\Godot_v4.3-stable_win64.exe')?.id).toBe('godot')
    expect(matcher.match('Godot_v4.4-stable_mono_win64.exe')?.id).toBe('godot')
  })

  it('ne reconnaît pas les autres apps', () => {
    expect(matcher.match('firefox.exe')).toBeNull()
    expect(matcher.match('Discord.exe')).toBeNull()
    expect(matcher.match('codec.exe')).toBeNull() // "code.exe" n'est pas un préfixe
    expect(matcher.match(null)).toBeNull()
    expect(matcher.match('')).toBeNull()
  })

  it('ignore les apps désactivées', () => {
    const apps: CodeApp[] = DEFAULT_CODE_APPS.map((a) => ({ ...a, enabled: a.id !== 'terminal' }))
    expect(new AppMatcher(apps).match('WindowsTerminal.exe')).toBeNull()
  })

  it('traite les caractères spéciaux des motifs littéralement', () => {
    const m = new AppMatcher([{ id: 'x', name: 'X', processes: ['my(app)+.exe'], enabled: true }])
    expect(m.match('my(app)+.exe')?.id).toBe('x')
    expect(m.match('myappp.exe')).toBeNull()
  })
})

describe('exeName', () => {
  it('extrait le nom de l’exécutable', () => {
    expect(exeName('C:\\a\\b\\Code.exe')).toBe('Code.exe')
    expect(exeName('/usr/bin/code')).toBe('code')
    expect(exeName('Code.exe')).toBe('Code.exe')
  })
})
