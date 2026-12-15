// Onglet Garden : trois pots derrière une verrière (le même ciel que dans la pièce), puis les
// espèces à découvrir. Les plantes poussent pendant qu'on code ; une fleur cueillie devient un
// objet de la pièce.
import { useEffect, useRef, useState } from 'react'
import { daylight, mix, weatherAt } from '@game/daylight'
import { formatDuration } from '@shared/format'
import type { GameView, GardenView } from '@shared/game'
import { confetti, toast } from '../ui/celebrate'
import { usePixelScale } from '../ui/hooks'
import { RARITY_LABEL } from './bits'
import { drawSky, imageOf } from './room/draw'

const ART = new Map(
  Object.entries(
    import.meta.glob('@assets/garden/*.png', { import: 'default', eager: true }) as Record<string, string>
  ).map(([path, url]) => [path.split('/').pop()!.replace('.png', ''), url])
)

const W = 160
const H = 62
const SILL = 47
const FPS = 8
/** Milieu de chaque pot, au centre de sa vitre. */
const POT_X = [28, 80, 132] as const
const GLOWING = new Set(['glowcap', 'moonlily', 'emberfern', 'byteblossom'])

type Pot = GardenView['pots'][number]
const WOOD = { base: '#a8703f', light: '#c98f58', dark: '#7d4f2b', deep: '#5e3d24' }

function drawGarden(ctx: CanvasRenderingContext2D, pots: readonly Pot[], t: number): void {
  const now = new Date()
  const light = daylight(now.getHours() + now.getMinutes() / 60, now)
  const r = (x: number, y: number, w: number, h: number, c: string): void => {
    ctx.fillStyle = mix(c, '#1a2046', light.dark * 0.55)
    ctx.fillRect(x, y, w, h)
  }
  drawSky(ctx, 0, 0, W, SILL, { light, weather: weatherAt(now), t })
  // Verrière : montants, traverse et lierre.
  for (const x of [0, 53, 105, 158]) {
    r(x, 0, 2, SILL, WOOD.base)
    r(x, 0, 1, SILL, WOOD.light)
  }
  r(0, 0, W, 3, WOOD.base)
  r(0, 0, W, 1, WOOD.light)
  r(0, 3, W, 1, WOOD.dark)
  // Chaque brin zigzague : une feuille à gauche, une à droite.
  for (const [x, leaves] of [[2, 7], [8, 4], [15, 6], [23, 2], [58, 2], [98, 1], [111, 2], [134, 3], [141, 6], [148, 4], [154, 8]] as const)
    for (let k = 0; k < leaves; k++) {
      const lx = x + (k % 2 ? 2 : 0)
      r(x + 1, 2 + k * 2, 1, 2, '#3f7f3a')
      r(lx - 1, 2 + k * 2, 3, 2, '#3f7f3a')
      r(lx - 1, 2 + k * 2, 2, 1, k % 3 ? '#5ea94a' : '#86cc62')
    }
  // Appui de fenêtre, avec l'arrosoir.
  r(0, SILL, W, H - SILL, WOOD.base)
  r(0, SILL, W, 2, WOOD.light)
  r(0, SILL + 9, W, 1, WOOD.dark)
  r(0, SILL + 10, W, H - SILL - 10, WOOD.deep)
  for (let x = 5; x < W; x += 23) r(x, SILL + 5, 9, 1, WOOD.dark)
  r(50, 43, 9, 8, '#2f6fbf')
  r(50, 43, 9, 1, '#5fb4ff')
  r(50, 43, 1, 8, '#5fb4ff')
  r(47, 45, 3, 1, '#2f6fbf')
  r(45, 43, 3, 2, '#5fb4ff')
  r(59, 44, 2, 1, '#5fb4ff')
  r(61, 45, 1, 4, '#5fb4ff')
  r(59, 49, 2, 1, '#5fb4ff')

  pots.forEach((pot, i) => {
    const x = POT_X[i]! - 8
    const y = SILL + 7 - 24
    const url = ART.get(pot ? `${pot.id}-${pot.step}` : 'empty')
    const img = url && imageOf(url)
    ctx.globalAlpha = 0.25
    ctx.fillStyle = '#10201c'
    ctx.fillRect(x + 2, y + 23, 13, 2)
    ctx.globalAlpha = 1
    if (img) {
      // La nuit, les plantes s'assombrissent, sauf celles qui brillent.
      const dim = light.dark * (pot && pot.step === 4 && GLOWING.has(pot.id) ? 0 : 0.35)
      ctx.filter = dim > 0.02 ? `brightness(${(1 - dim).toFixed(2)})` : 'none'
      ctx.drawImage(img, x, y)
      ctx.filter = 'none'
    }
    // Une fleur prête scintille : c'est le moment de la cueillir.
    if (pot?.step === 4)
      for (let k = 0; k < 5; k++) {
        const phase = (t * 0.9 + k * 0.37) % 1.6
        if (phase > 0.5) continue
        const sx = x + ((k * 11 + Math.floor((t * 0.9 + k * 0.37) / 1.6) * 7) % 18) - 1
        const sy = y + ((k * 7 + Math.floor((t * 0.9 + k * 0.37) / 1.6) * 5) % 16) - 2
        ctx.fillStyle = '#fff8e8'
        ctx.fillRect(sx, sy, 1, 1)
        if (phase > 0.15 && phase < 0.4) {
          ctx.fillStyle = '#ffd23f'
          ctx.fillRect(sx - 1, sy, 3, 1)
          ctx.fillRect(sx, sy - 1, 1, 3)
        }
      }
  })
}

export function GardenTab({
  game,
  coding,
  openHome
}: {
  game: GameView
  coding: boolean
  openHome(): void
}): React.JSX.Element {
  const { pots, species } = game.garden
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const scale = usePixelScale(box, W, 5)
  const [hand, setHand] = useState(false)
  const live = useRef(pots)
  live.current = pots

  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let t = 0
    const timer = setInterval(() => {
      if (document.hidden) return
      if (!still) t += 1 / FPS
      drawGarden(ctx, live.current, t)
    }, 1000 / FPS)
    return () => clearInterval(timer)
  }, [])

  const pick = async (i: number): Promise<void> => {
    const r = await window.devpetApp.harvest(i)
    if (!r) return
    const rect = canvas.current!.getBoundingClientRect()
    confetti({ x: rect.left + (POT_X[i]! / W) * rect.width, y: rect.top + rect.height * 0.6 }, r.first ? 110 : 60)
    toast(
      {
        icon: 'tulip',
        title: r.first ? `New species: ${r.name}` : `${r.name} picked`,
        body: 'It is waiting in your furniture, in the Garden category.',
        kind: 'gold'
      },
      5000
    )
  }
  const plant = async (id: string, name: string): Promise<void> => {
    const r = await window.devpetApp.plant(
      pots.findIndex((p) => p === null),
      id
    )
    toast(
      r.ok
        ? { icon: 'sprout', title: `${name} planted`, body: 'It grows while you code.', kind: 'success' }
        : { icon: 'warning', title: r.reason ?? 'Not possible', kind: 'error' }
    )
  }
  const potAt = (e: React.PointerEvent): number => {
    const r = canvas.current!.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * W
    return POT_X.findIndex((cx, i) => Math.abs(x - cx) < 14 && pots[i]?.step === 4)
  }

  const free = pots.some((p) => p === null)
  const found = species.filter((s) => s.grown > 0).length
  const seeds = species.reduce((n, s) => n + s.seeds, 0)
  return (
    <>
      <section className="garden-view">
        <div ref={box} className="room-box">
          <div style={{ width: W * scale }}>
            <canvas
              ref={canvas}
              width={W}
              height={H}
              className={`room-canvas garden-canvas ${hand ? 'hand' : ''}`}
              style={{ width: W * scale, height: H * scale }}
              role="img"
              aria-label="Your garden"
              onPointerMove={(e) => setHand(potAt(e) >= 0)}
              onPointerDown={(e) => {
                const i = potAt(e)
                if (i >= 0) void pick(i)
              }}
            />
            <div className="pots">
              {pots.map((p, i) => (
                <div key={i} className="pot">
                  {p ? (
                    <>
                      <div className="row spread">
                        <strong className="ellipsis">{p.name}</strong>
                        <span className={`rarity-text ${p.rarity}`}>{RARITY_LABEL[p.rarity]}</span>
                      </div>
                      {p.left > 0 ? (
                        <>
                          <div className="progress">
                            <div style={{ width: `${p.progress * 100}%` }} />
                          </div>
                          <span className="muted small">
                            Blooms after {formatDuration(Math.max(60, p.left))} of coding
                          </span>
                        </>
                      ) : (
                        <button className="primary wide" onClick={() => void pick(i)}>
                          Pick the flower
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <strong>Empty pot</strong>
                      <span className="muted small">
                        {seeds > 0 ? 'Choose a seed below to plant it here.' : 'Waiting for your next seed.'}
                      </span>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="header-line garden-head">
        <div>
          <h2>Seeds and species</h2>
          <p className="muted small flush">
            {coding ? 'Everything is growing right now.' : 'Plants grow while you code, and nothing ever wilts.'} You
            get a seed for reaching the daily goal, and another for finishing all three quests.
          </p>
        </div>
        <span className="num-font nowrap">
          {found} of {species.length} grown
        </span>
      </div>
      <div className="species-grid">
        {species.map((s) => {
          const known = s.grown > 0
          return (
            <div key={s.id} className={`panel species r-${s.rarity} ${known ? '' : 'unknown'}`}>
              <img className="pixel-img" src={ART.get(`${s.id}-4`)} width={64} height={96} alt="" />
              <div className="species-info">
                <div className="row spread">
                  <strong>{s.name}</strong>
                  <span className={`rarity-text ${s.rarity}`}>{RARITY_LABEL[s.rarity]}</span>
                </div>
                <p className="muted small">
                  {known ? s.note : `Needs ${formatDuration(s.minutes * 60)} of coding to bloom.`}
                </p>
                <div className="species-foot">
                  {s.seeds > 0 ? (
                    <button
                      className="primary small-btn"
                      disabled={!free}
                      onClick={() => void plant(s.id, s.name)}
                      title={free ? undefined : 'All pots are taken'}
                    >
                      Plant ({s.seeds})
                    </button>
                  ) : (
                    <span className="muted small">No seed</span>
                  )}
                  {known && <span className="muted small">Grown {s.grown === 1 ? 'once' : `${s.grown} times`}</span>}
                </div>
              </div>
            </div>
          )
        })}
      </div>
      {found > 0 && (
        <p className="muted small">
          Picked flowers decorate your room.{' '}
          <button className="link inline" onClick={openHome}>
            Go to the room
          </button>
        </p>
      )}
    </>
  )
}

/** Petite image d'une espèce éclose (profils). */
export const plantArt = (id: string): string | undefined => ART.get(`${id}-4`)
