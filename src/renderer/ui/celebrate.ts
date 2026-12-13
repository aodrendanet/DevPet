// Petites récompenses visuelles des fenêtres app : confettis et notifications "toast".
// Le canvas des confettis n'existe que pendant l'effet (~2 s) : zéro coût le reste du temps.
import { useEffect, useRef, useState } from 'react'
import type { IconName } from './icons'

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const CONFETTI = ['#ff8fb1', '#5fb4ff', '#ffd23f', '#7cc35a', '#b07cff', '#ff9a3c', '#e2583e']

interface Bit {
  x: number
  y: number
  vx: number
  vy: number
  spin: number
  angle: number
  w: number
  h: number
  color: string
}

/** Pluie de confettis partant de (x, y) (pixels de la fenêtre ; par défaut : haut-centre). */
export function confetti(origin?: { x: number; y: number }, count = 90, colors: readonly string[] = CONFETTI): void {
  if (reducedMotion()) return
  const canvas = document.createElement('canvas')
  canvas.className = 'confetti-canvas'
  const dpr = window.devicePixelRatio
  canvas.width = innerWidth * dpr
  canvas.height = innerHeight * dpr
  document.body.append(canvas)
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  const ox = origin?.x ?? innerWidth / 2
  const oy = origin?.y ?? innerHeight * 0.25
  const bits: Bit[] = Array.from({ length: count }, () => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9
    const v = 300 + Math.random() * 450
    return {
      x: ox,
      y: oy,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      spin: (Math.random() - 0.5) * 14,
      angle: Math.random() * Math.PI,
      w: Math.random() < 0.3 ? 9 : 6,
      h: 6,
      color: colors[Math.floor(Math.random() * colors.length)]!
    }
  })
  let last = performance.now()
  const start = last
  const step = (now: number): void => {
    const dt = Math.min(0.033, (now - last) / 1000)
    last = now
    const age = (now - start) / 1000
    ctx.clearRect(0, 0, innerWidth, innerHeight)
    ctx.globalAlpha = age > 1.6 ? Math.max(0, 1 - (age - 1.6) / 0.6) : 1
    for (const b of bits) {
      b.vy += 900 * dt
      b.vx *= 1 - 1.8 * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.angle += b.spin * dt
      // Carrés "pixel" alignés sur la grille ; leur hauteur varie pour l'effet de papier qui tourne.
      const h = Math.max(3, Math.round(Math.abs(Math.cos(b.angle)) * b.h / 3) * 3)
      ctx.fillStyle = b.color
      ctx.fillRect(Math.round(b.x / 3) * 3, Math.round((b.y - h / 2) / 3) * 3, b.w, h)
    }
    if (age < 2.2) requestAnimationFrame(step)
    else canvas.remove()
  }
  requestAnimationFrame(step)
}

/** Confettis qui partent d'un élément (bouton cliqué…). */
export function confettiFrom(el: Element | null, count = 70): void {
  const r = el?.getBoundingClientRect()
  confetti(r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : undefined, count)
}

// ─── Toasts ─────────────────────────────────────────────────────────────────────────────────
export interface Toast {
  id: number
  icon: IconName
  title: string
  body?: string
  kind?: 'gold' | 'success' | 'info' | 'error'
}
let nextId = 1
const listeners = new Set<(toasts: Toast[]) => void>()
let current: Toast[] = []
const emit = (): void => listeners.forEach((l) => l(current))

export function toast(t: Omit<Toast, 'id'>, ms = 3800): void {
  const item = { ...t, id: nextId++ }
  current = [...current.slice(-3), item] // 4 au plus à l'écran
  emit()
  setTimeout(() => {
    current = current.filter((x) => x.id !== item.id)
    emit()
  }, ms)
}

export function useToasts(): Toast[] {
  const [toasts, setToasts] = useState<Toast[]>(current)
  useEffect(() => {
    listeners.add(setToasts)
    return () => void listeners.delete(setToasts)
  }, [])
  return toasts
}

/** Nombre qui "défile" jusqu'à sa nouvelle valeur (compteur de pièces, XP…). */
export function useCountUp(value: number, ms = 700): number {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    const start = from.current
    if (start === value || reducedMotion()) {
      from.current = value
      setShown(value)
      return
    }
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number): void => {
      const t = Math.min(1, (now - t0) / ms)
      const eased = 1 - (1 - t) ** 3
      const v = Math.round(start + (value - start) * eased)
      from.current = v
      setShown(v)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, ms])
  return shown
}
