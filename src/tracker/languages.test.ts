import { describe, expect, it } from 'vitest'
import { isIgnoredPath, languageOf } from './languages'

describe('languageOf', () => {
  it('reconnaît les langages de jeu et web', () => {
    expect(languageOf('scripts/scr_player/scr_player.gml')).toBe('GML')
    expect(languageOf('Assets\\Scripts\\Player.cs')).toBe('C#')
    expect(languageOf('player.gd')).toBe('GDScript')
    expect(languageOf('src/App.TSX')).toBe('TypeScript') // insensible à la casse
  })

  it('renvoie null pour ce qui n’est pas du code', () => {
    expect(languageOf('package-lock.json')).toBeNull()
    expect(languageOf('sprites/hero.png')).toBeNull()
    expect(languageOf('Makefile')).toBeNull()
    expect(languageOf('.env')).toBeNull()
    expect(languageOf('objects/o_player/o_player.yy')).toBeNull()
  })
})

describe('isIgnoredPath', () => {
  it('ignore dépendances, caches et builds', () => {
    expect(isIgnoredPath('node_modules/react/index.js')).toBe(true)
    expect(isIgnoredPath('Library\\ScriptAssemblies\\Assembly-CSharp.dll')).toBe(true) // Unity
    expect(isIgnoredPath('.godot/imported/icon.png')).toBe(true)
    expect(isIgnoredPath('src/obj/Debug/x.cs')).toBe(true)
  })

  it('garde le code du projet', () => {
    expect(isIgnoredPath('src/main.ts')).toBe(false)
    expect(isIgnoredPath('Assets/Scripts/Player.cs')).toBe(false)
    expect(isIgnoredPath('scripts/scr_player/scr_player.gml')).toBe(false)
  })

  it('dossiers Unity : seulement avec la casse exacte', () => {
    expect(isIgnoredPath('Temp/UnityLockfile/x.cs')).toBe(true)
    expect(isIgnoredPath('src/library/math.ts')).toBe(false)
    expect(isIgnoredPath('src/temp/scratch.ts')).toBe(false)
  })

  it('ne juge que les dossiers, pas le nom du fichier', () => {
    expect(isIgnoredPath('src/build.ts')).toBe(false)
    expect(isIgnoredPath('scripts/temp.gd')).toBe(false)
  })
})
