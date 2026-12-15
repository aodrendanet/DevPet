// La pièce à l'écran : une boucle à 12 images par seconde, seulement quand la fenêtre est visible.
// Deux usages : la regarder (caresser le pet, allumer une lampe) et l'aménager (glisser les objets).
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { type Weather, daylight, weatherAt } from '@game/daylight'
import { ROOM_H, ROOM_W, furnitureById } from '@game/furniture'
import type { RoomLayout } from '@shared/room'
import { PetActor, type PetLook } from './actor'
import { drawRoom, isSwitch, itemAt } from './draw'

const FPS = 12
const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export interface RoomPointer {
  /** Coordonnées dans la pièce et index de l'objet visé (-1 : aucun). */
  x: number
  y: number
  item: number
}

export function RoomCanvas(props: {
  layout: RoomLayout
  /** Le premier est chez lui (il dort dans son lit, tape à son ordinateur) ; les autres passent. */
  pets: readonly PetLook[]
  /** Change de valeur pour faire la fête au maître des lieux (attention offerte…). */
  cheer?: number
  coding: boolean
  /** Heure imposée (aperçu de l'éditeur) ; null : l'heure réelle. */
  hour?: number | null
  editing?: boolean
  selected?: number | null
  /** Agrandissement maximal. */
  maxScale: number
  /** Clic sur une lampe, un écran, une radio (hors aménagement). */
  onToggle?(item: number): void
  onDown?(p: RoomPointer): void
  onMove?(p: RoomPointer): void
  onUp?(): void
}): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [scale, setScale] = useState(4)
  const [hover, setHover] = useState(false)
  // La boucle lit toujours les dernières props, sans être relancée à chaque rendu.
  const live = useRef(props)
  live.current = props
  const actors = useRef<PetActor[]>([])
  while (actors.current.length < props.pets.length) actors.current.push(new PetActor(70 + actors.current.length * 34))
  actors.current.length = props.pets.length

  useEffect(() => {
    if (props.cheer) actors.current[0]?.pet()
  }, [props.cheer])

  // Échelle : un nombre entier de pixels PHYSIQUES par pixel de la pièce, pour rester net.
  useLayoutEffect(() => {
    const el = box.current!
    const fit = (): void => {
      const dpr = window.devicePixelRatio
      setScale(Math.max(1, Math.floor(Math.min(el.clientWidth / ROOM_W, props.maxScale) * dpr)) / dpr)
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    return () => observer.disconnect()
  }, [props.maxScale])

  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!
    const still = reducedMotion()
    let t = 0
    const frame = (): void => {
      if (document.hidden) return
      const p = live.current
      const dt = 1 / FPS
      t += dt
      const now = new Date()
      const hour = p.hour ?? now.getHours() + now.getMinutes() / 60
      const light = daylight(hour, now)
      const weather: Weather = weatherAt(now)
      const pets = actors.current
      const night = hour >= 22 || hour < 7
      pets.forEach((pet, i) => {
        pet.look = p.pets[i]!
        // Pendant l'aménagement, les pets attendent (ils gêneraient les objets qu'on déplace).
        if (still || p.editing) return
        pet.update(dt, i === 0 ? { items: p.layout.items, night, coding: p.coding } : { items: [], night, coding: false })
      })
      drawRoom(ctx, {
        layout: p.layout,
        light,
        weather,
        t: still ? 0 : t,
        hour,
        coding: p.coding,
        actors: p.editing ? [] : pets.map((pet) => ({ depth: pet.depth, draw: (c) => pet.draw(c, t) })),
        selected: p.editing ? p.selected : null
      })
      if (!p.editing) for (const pet of pets) pet.drawParticles(ctx)
    }
    frame()
    const timer = setInterval(frame, 1000 / FPS)
    return () => clearInterval(timer)
  }, [])

  const at = (e: React.PointerEvent): RoomPointer => {
    const r = canvas.current!.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * ROOM_W
    const y = ((e.clientY - r.top) / r.height) * ROOM_H
    return { x, y, item: itemAt(props.layout, x, y) }
  }
  const petAt = (p: RoomPointer): PetActor | undefined => actors.current.find((a) => a.contains(p.x, p.y))
  const isActive = (p: RoomPointer): boolean => {
    if (props.editing) return p.item >= 0
    if (petAt(p)) return true
    const def = p.item < 0 ? undefined : furnitureById(props.layout.items[p.item]!.id)
    return def !== undefined && props.onToggle !== undefined && isSwitch(def)
  }

  return (
    <div ref={box} className="room-box">
      <canvas
        ref={canvas}
        width={ROOM_W}
        height={ROOM_H}
        className={`room-canvas ${hover ? (props.editing ? 'grab' : 'hand') : ''}`}
        style={{ width: ROOM_W * scale, height: ROOM_H * scale }}
        role="img"
        aria-label="Your pet's room"
        onPointerDown={(e) => {
          if (e.button !== 0) return
          const p = at(e)
          if (props.editing) {
            e.currentTarget.setPointerCapture(e.pointerId)
            props.onDown?.(p)
            return
          }
          const pet = petAt(p)
          if (pet) pet.pet()
          else if (isActive(p)) props.onToggle?.(p.item)
        }}
        onPointerMove={(e) => {
          const p = at(e)
          setHover(isActive(p))
          if (props.editing) props.onMove?.(p)
        }}
        onPointerUp={props.onUp}
        onPointerCancel={props.onUp}
      />
    </div>
  )
}
