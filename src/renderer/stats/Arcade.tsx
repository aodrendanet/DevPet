// Onglet Arcade : "Hotfix", joué avec ton propre pet. Les règles sont dans game/arcade.ts ; ici on
// lit le clavier et la souris, et on dessine. La boucle d'affichage ne tourne que pendant une partie.
import { useCallback, useEffect, useRef, useState } from 'react'
import manifest from '@assets/pets/default/spritesheet.json'
import {
  type ArcadeGame,
  type DropKind,
  FIELD,
  HEARTS,
  POINTS,
  dropX,
  multiplier,
  newArcade,
  stepArcade
} from '@game/arcade'
import { arcadeRanking } from '@game/news'
import type { Leaderboard } from '@shared/friends'
import type { GameView } from '@shared/game'
import { GLYPH_H, GLYPH_W, glyph, textWidth } from '@pet/pixel-font'
import { confettiFrom } from '../ui/celebrate'
import { useFriends, usePixelScale } from '../ui/hooks'
import { Icon } from '../ui/Icon'
import { ICONS, ICON_PALETTE } from '../ui/icons'
import { equippedIds } from './bits'
import { petLayerUrls } from './PetPreview'
import { imageOf } from './room/draw'

type Ctx = CanvasRenderingContext2D
type Phase = 'ready' | 'playing' | 'paused' | 'over'

const BRACE = ['..kkkk', '.kbbbk', '.kbkk.', 'kkbk..', 'kbbk..', 'kkbk..', '.kbkk.', '.kbbbk', '..kkkk']
const SEMICOLON = ['.kkk.', '.kok.', '.kkk.', '.....', '.kkk.', '.kok.', 'kook.', 'kkk..']
const DROP_ART: Record<DropKind, readonly string[]> = {
  brace: BRACE,
  semicolon: SEMICOLON,
  commit: ICONS.commit,
  coffee: ICONS.coffee,
  heart: ICONS.heart,
  bug: ICONS.bug
}
const HIT_COLOR: Record<DropKind, string> = {
  brace: '#5fb4ff',
  semicolon: '#ff9a3c',
  commit: '#ffd23f',
  coffee: '#fff8e8',
  heart: '#ff8fb1',
  bug: '#e2583e'
}

/** Petits dessins rendus une fois pour toutes, puis copiés. */
const sprites = new Map<string, HTMLCanvasElement>()
function spriteOf(key: string, w: number, h: number, draw: (ctx: Ctx) => void): HTMLCanvasElement {
  let c = sprites.get(key)
  if (!c) {
    c = document.createElement('canvas')
    c.width = w
    c.height = h
    draw(c.getContext('2d')!)
    sprites.set(key, c)
  }
  return c
}
const dropSprite = (kind: DropKind): HTMLCanvasElement => {
  const grid = DROP_ART[kind]
  return spriteOf(kind, grid[0]!.length, grid.length, (ctx) =>
    grid.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (ch === '.') return
        ctx.fillStyle = ICON_PALETTE[ch]!
        ctx.fillRect(x, y, 1, 1)
      })
    )
  )
}

/** Décor : un éditeur de code dans la pénombre, et un clavier pour sol. */
const backdrop = (): HTMLCanvasElement =>
  spriteOf('backdrop', FIELD.w, FIELD.h, (ctx) => {
    const r = (x: number, y: number, w: number, h: number, c: string): void => {
      ctx.fillStyle = c
      ctx.fillRect(x, y, w, h)
    }
    r(0, 0, FIELD.w, FIELD.h, '#21434a')
    r(0, 0, 11, FIELD.h, '#1b363c')
    const colors = ['#2f6283', '#34684f', '#6a5238', '#624267', '#2f6283']
    for (let i = 0; i < 17; i++) {
      const y = 5 + i * 5
      r(4, y, 3, 1, '#3a6067')
      let x = 15 + [0, 1, 2, 2, 1, 0, 0, 1, 2, 3, 3, 2, 1, 1, 2, 1, 0][i]! * 6
      if (i % 6 === 5) continue
      for (let k = 0; k < 2 + ((i * 7) % 3); k++) {
        const w = 6 + ((i * 13 + k * 17) % 20)
        r(x, y, w, 1, colors[(i + k * 2) % colors.length]!)
        x += w + 3
      }
    }
    r(0, FIELD.floor - 1, FIELD.w, 5, '#0a1715')
    for (let x = 1, i = 0; x < FIELD.w; i++) {
      const w = i % 9 === 4 ? 17 : 7
      r(x, FIELD.floor, w, 3, '#3c666d')
      r(x, FIELD.floor, w, 1, '#6f9aa0')
      x += w + 1
    }
  })

function text(ctx: Ctx, s: string, cx: number, y: number, color: string): void {
  const x0 = Math.round(cx - textWidth(s) / 2)
  for (const [dx, dy, c] of [
    [1, 1, '#0a1715'],
    [0, 0, color]
  ] as const) {
    ctx.fillStyle = c
    for (let i = 0; i < s.length; i++) {
      const g = glyph(s[i]!)
      for (let j = 0; j < GLYPH_W * GLYPH_H; j++)
        if (g[j])
          ctx.fillRect(x0 + i * (GLYPH_W + 1) + (j % GLYPH_W) + dx, Math.round(y) + Math.floor(j / GLYPH_W) + dy, 1, 1)
    }
  }
}

interface Pop {
  x: number
  y: number
  age: number
  text: string
  color: string
}

function draw(ctx: Ctx, g: ArcadeGame, pops: readonly Pop[], layers: readonly string[], shake: number): void {
  ctx.setTransform(1, 0, 0, 1, shake > 0 ? Math.round(Math.sin(shake * 60) * 2) : 0, 0)
  ctx.drawImage(backdrop(), 0, 0)
  if (g.slow > 0) {
    // Café : tout ralentit, l'écran prend une teinte chaude.
    ctx.fillStyle = 'rgba(255, 176, 74, 0.10)'
    ctx.fillRect(0, 0, FIELD.w, FIELD.h)
  }
  const anim = manifest.animations[g.over ? 'sad' : g.moving ? 'walk' : 'idle']
  const frame = Math.floor(g.time * anim.fps) % anim.frames
  if (g.blink <= 0 || Math.floor(g.blink * 12) % 2 === 0 || g.over) {
    ctx.save()
    ctx.translate(Math.round(g.x), FIELD.floor - 31)
    ctx.scale(g.dir, 1)
    for (const url of layers) {
      const img = imageOf(url)
      if (img) ctx.drawImage(img, frame * 32, anim.row * 32, 32, 32, -16, 0, 32, 32)
    }
    ctx.restore()
  }
  for (const d of g.drops) {
    const s = dropSprite(d.kind)
    ctx.drawImage(s, Math.round(dropX(d, g.time) - s.width / 2), Math.round(d.y - s.height / 2))
  }
  for (const p of pops) {
    if (p.text) text(ctx, p.text, Math.max(10, Math.min(FIELD.w - 10, p.x)), p.y - p.age * 22, p.color)
    const spread = p.age * 26
    ctx.fillStyle = p.color
    for (let i = 0; i < 6 && p.age < 0.35; i++) {
      const a = (i / 6) * Math.PI * 2
      ctx.fillRect(Math.round(p.x + Math.cos(a) * spread), Math.round(p.y + Math.sin(a) * spread), 1, 1)
    }
  }
}

const KEYS: Record<string, -1 | 1> = { ArrowLeft: -1, ArrowRight: 1, a: -1, q: -1, d: 1 }

export function ArcadeTab({ game }: { game: GameView }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const scale = usePixelScale(box, FIELD.w, 4)
  const [phase, setPhase] = useState<Phase>('ready')
  const [hud, setHud] = useState({ score: 0, hearts: HEARTS, mult: 1 })
  const [record, setRecord] = useState(false)
  const run = useRef({
    g: newArcade(),
    pops: [] as Pop[],
    held: new Set<string>(),
    target: null as number | null,
    shake: 0
  })
  const layers = petLayerUrls(game.stage.stage, equippedIds(game))
  const live = useRef(layers)
  live.current = layers

  const start = useCallback((): void => {
    run.current = { g: newArcade(), pops: [], held: new Set(), target: null, shake: 0 }
    setHud({ score: 0, hearts: HEARTS, mult: 1 })
    setRecord(false)
    setPhase('playing')
  }, [])

  // Image fixe avant la partie (les images du pet peuvent arriver un peu après).
  useEffect(() => {
    if (phase !== 'ready') return
    const ctx = canvas.current!.getContext('2d')!
    const show = (): void => draw(ctx, run.current.g, [], live.current, 0)
    show()
    const timer = setTimeout(show, 200)
    return () => clearTimeout(timer)
  }, [phase])

  useEffect(() => {
    if (phase !== 'playing') return
    const ctx = canvas.current!.getContext('2d')!
    let last = performance.now()
    let raf = 0
    const loop = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const s = run.current
      const held = [...s.held].map((k) => KEYS[k] ?? 0)
      const move = Math.sign(held.reduce((a: number, b) => a + b, 0)) as -1 | 0 | 1
      const hits = stepArcade(s.g, dt, move, s.target, Math.random)
      s.shake = Math.max(0, s.shake - dt)
      for (const p of s.pops) p.age += dt
      s.pops = s.pops.filter((p) => p.age < 0.8)
      for (const h of hits) {
        if (h.kind === 'bug') s.shake = 0.3
        s.pops.push({
          x: h.x,
          y: h.y,
          age: 0,
          text: h.kind === 'bug' ? 'OUCH' : h.kind === 'coffee' ? 'SLOW' : `+${h.points}`,
          color: HIT_COLOR[h.kind]
        })
      }
      const mult = multiplier(s.g.combo)
      setHud((v) =>
        v.score === s.g.score && v.hearts === s.g.hearts && v.mult === mult
          ? v
          : { score: s.g.score, hearts: s.g.hearts, mult }
      )
      draw(ctx, s.g, s.pops, live.current, s.shake)
      if (!s.g.over) {
        raf = requestAnimationFrame(loop)
        return
      }
      setPhase('over')
      void window.devpetApp.submitScore(s.g.score).then((best) => {
        if (!best || s.g.score === 0) return
        setRecord(true)
        confettiFrom(canvas.current, 120)
      })
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [phase])

  useEffect(() => {
    const key = (k: string): string => (k.length === 1 ? k.toLowerCase() : k)
    const down = (e: KeyboardEvent): void => {
      const k = key(e.key)
      if (phase === 'playing' && KEYS[k]) {
        run.current.held.add(k)
        run.current.target = null
        e.preventDefault()
      } else if (k === 'Escape' || k === 'p')
        setPhase((p) => (p === 'playing' ? 'paused' : p === 'paused' ? 'playing' : p))
      else if (k === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        if (phase === 'ready' || phase === 'over') start()
        else if (phase === 'paused') setPhase('playing')
      }
    }
    const up = (e: KeyboardEvent): void => void run.current.held.delete(key(e.key))
    const away = (): void => {
      run.current.held.clear()
      setPhase((p) => (p === 'playing' ? 'paused' : p))
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', away)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', away)
    }
  }, [phase, start])

  return (
    <div className="arcade">
      <div ref={box} className="room-box">
        <div className="cabinet" style={{ width: FIELD.w * scale }}>
          <div className="arcade-hud">
            <span className="hearts" role="img" aria-label={`${hud.hearts} hearts left`}>
              {Array.from({ length: HEARTS }, (_, i) => (
                <Icon key={i} name="heart" className={i < hud.hearts ? '' : 'off'} />
              ))}
            </span>
            <span className={`combo m${hud.mult}`}>x{hud.mult}</span>
            <span className="arcade-score">{hud.score.toLocaleString('en-US')}</span>
          </div>
          <div className="arcade-screen">
            <canvas
              ref={canvas}
              width={FIELD.w}
              height={FIELD.h}
              className="room-canvas"
              style={{ width: FIELD.w * scale, height: FIELD.h * scale }}
              aria-label="Hotfix, a small arcade game"
              onPointerMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                run.current.target = ((e.clientX - r.left) / r.width) * FIELD.w
              }}
            />
            {phase !== 'playing' && (
              <div className="arcade-overlay">
                {phase === 'ready' && (
                  <>
                    <h2 className="title">Hotfix</h2>
                    <p>Catch the falling code before it hits the keyboard. Dodge the bugs.</p>
                    <ul className="arcade-rules">
                      <Rule kind="semicolon" text={`${POINTS.semicolon} points`} />
                      <Rule kind="brace" text={`${POINTS.brace} points`} />
                      <Rule kind="commit" text={`${POINTS.commit} points`} />
                      <Rule kind="coffee" text="Slows time" />
                      <Rule kind="bug" text="Costs a heart" />
                    </ul>
                  </>
                )}
                {phase === 'paused' && <h2 className="title">Paused</h2>}
                {phase === 'over' && (
                  <>
                    <h2 className="title">{record ? 'New record!' : 'Game over'}</h2>
                    <p className="arcade-final">{hud.score.toLocaleString('en-US')}</p>
                    {!record && game.arcade.best > hud.score && (
                      <p>{(game.arcade.best - hud.score).toLocaleString('en-US')} points short of your record.</p>
                    )}
                  </>
                )}
                <button
                  className="primary"
                  autoFocus
                  onClick={() => (phase === 'paused' ? setPhase('playing') : start())}
                >
                  {phase === 'paused' ? 'Resume' : phase === 'over' ? 'Play again' : 'Play'}
                </button>
              </div>
            )}
          </div>
          <p className="muted small arcade-help">
            Move with the mouse, the arrow keys or A and D. Escape pauses. Eight catches in a row raise the multiplier.
          </p>
        </div>
      </div>
      <aside className="arcade-side">
        <section className="panel">
          <h2>Your scores</h2>
          <dl className="scores">
            <dt>Record</dt>
            <dd>{game.arcade.best.toLocaleString('en-US')}</dd>
            <dt>This week</dt>
            <dd>{game.arcade.weekBest.toLocaleString('en-US')}</dd>
            <dt>Games</dt>
            <dd>{game.arcade.plays.toLocaleString('en-US')}</dd>
          </dl>
        </section>
        <Ranking game={game} />
        <p className="muted small">Hotfix is a break between two commits: it never pays coins.</p>
      </aside>
    </div>
  )
}

function Rule({ kind, text }: { kind: DropKind; text: string }): React.JSX.Element {
  const show = useCallback(
    (c: HTMLCanvasElement | null): void => {
      const s = dropSprite(kind)
      c?.getContext('2d')!.drawImage(s, Math.floor((9 - s.width) / 2), Math.floor((9 - s.height) / 2))
    },
    [kind]
  )
  return (
    <li>
      <canvas ref={show} width={9} height={9} className="pixel-img" style={{ width: 27, height: 27 }} />
      {text}
    </li>
  )
}

/** Meilleurs scores de la semaine entre amis (seulement si on est connecté). */
function Ranking({ game }: { game: GameView }): React.JSX.Element | null {
  const status = useFriends()
  const [board, setBoard] = useState<Leaderboard | null>(null)
  useEffect(() => {
    if (!status?.signedIn) return setBoard(null)
    let alive = true
    void window.devpetApp.getLeaderboard().then((b) => alive && !('error' in b) && setBoard(b))
    return () => {
      alive = false
    }
  }, [status?.signedIn])
  if (!status?.configured) return null
  const rows = board ? arcadeRanking(board, game.arcade) : []
  return (
    <section className="panel">
      <h2>Friends this week</h2>
      {!status.signedIn ? (
        <p className="muted small">Sign in from the Friends tab to compare scores.</p>
      ) : rows.length === 0 ? (
        <p className="muted small">Nobody has played yet this week. Set the first score.</p>
      ) : (
        <ol className="scores ranking">
          {rows.slice(0, 8).map((r, i) => (
            <li key={r.entry.userId} className={r.entry.isMe ? 'me' : ''}>
              {i < 3 ? (
                <Icon name={`medal-${(i + 1) as 1 | 2 | 3}`} label={`Rank ${i + 1}`} />
              ) : (
                <span className="num-font">{i + 1}</span>
              )}
              <span className="grow ellipsis">{r.entry.isMe ? 'You' : r.entry.username}</span>
              <span className="num-font">{r.score.toLocaleString('en-US')}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
