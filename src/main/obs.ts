// Source de l'overlay OBS (Phase 5) : assemble l'état du tracker, de la partie et de l'humeur
// pour les routes de integrations/obs-overlay.ts. Ne fait rien tant qu'OBS ne demande rien.
import manifestJson from '@assets/pets/default/spritesheet.json'
import type { PetMood } from '@shared/mood'
import type { LiveStatus } from '@shared/activity'
import type { GameView, PetAppearance } from '@shared/game'
import { validateManifest } from '@pet/manifest'
import { assetKey, planLayers } from '@game/look'
import { DEFAULT_NAME } from '@game/profile'
import { AURA_FPS, auraCells } from '@pet/ambient'
import { type ObsSource, type ObsSprites, obsAnimation } from '../integrations/obs-overlay'

// Mêmes calques que l'overlay du bureau, embarqués en data URLs au build.
const ASSETS = new Map(
  Object.entries(
    import.meta.glob('@assets/pets/default/**/*.png', { query: '?inline', import: 'default', eager: true }) as Record<
      string,
      string
    >
  ).map(([path, url]) => [assetKey(path), url])
)

const manifest = validateManifest(manifestJson)

export interface ObsDeps {
  status(): LiveStatus
  game(): GameView
  appearance(): PetAppearance
  mood(): PetMood
}

export function obsSource(deps: ObsDeps): ObsSource {
  // Les data URLs pèsent ~20 ko par calque : on ne les reconstruit que si l'apparence change.
  let cached: { key: string; sprites: ObsSprites } | null = null
  const keyOf = (a: PetAppearance): string => [a.stage, a.aura ?? '', ...a.cosmetics].join(':')

  return {
    state() {
      const s = deps.status()
      const g = deps.game()
      const coding = s.state === 'coding'
      return {
        animation: obsAnimation(deps.mood(), coding),
        appearanceKey: keyOf(deps.appearance()),
        coding,
        language: s.language,
        todaySeconds: s.today.activeSeconds,
        commits: s.today.commits,
        linesAdded: s.today.linesAdded,
        linesRemoved: s.today.linesRemoved,
        streak: g.streak.current,
        level: g.level.level,
        stageName: g.stage.name,
        petName: g.petName || DEFAULT_NAME
      }
    },
    sprites() {
      const a = deps.appearance()
      const key = keyOf(a)
      if (cached?.key !== key) {
        const layers = planLayers(a.stage, a.cosmetics, (k) => ASSETS.has(k)).keys.map((k) => ASSETS.get(k)!)
        cached = {
          key,
          sprites: {
            frameWidth: manifest.frameWidth,
            frameHeight: manifest.frameHeight,
            animations: { ...manifest.animations },
            layers,
            // 10 s d'aura calculées d'avance, jouées en boucle par la page.
            aura: a.aura
              ? Array.from({ length: AURA_FPS * 10 }, (_, i) =>
                  auraCells(a.aura!, (i + 0.5) / AURA_FPS).map((c) => [c.x, c.y, c.w, c.h, c.color, c.alpha] as [number, number, number, number, string, number])
                )
              : [],
            auraFps: AURA_FPS
          }
        }
      }
      return cached.sprites
    }
  }
}
