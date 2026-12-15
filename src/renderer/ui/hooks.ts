// Hooks React partagés par les fenêtres app.
import { type RefObject, useEffect, useLayoutEffect, useState } from 'react'
import type { LiveStatus } from '@shared/activity'
import type { FriendsStatus } from '@shared/friends'

/** État en direct du tracker (poussé par le main chaque seconde). */
export function useLiveStatus(): LiveStatus | null {
  const [status, setStatus] = useState<LiveStatus | null>(null)
  useEffect(() => {
    let alive = true
    void window.devpetApp.getStatus().then((s) => alive && setStatus(s))
    const off = window.devpetApp.onStatus(setStatus)
    return () => {
      alive = false
      off()
    }
  }, [])
  return status
}

/** État du compte Friends, tenu à jour par le main. */
export function useFriends(): FriendsStatus | null {
  const [status, setStatus] = useState<FriendsStatus | null>(null)
  useEffect(() => {
    let alive = true
    void window.devpetApp.getFriends().then((s) => alive && setStatus(s))
    const off = window.devpetApp.onFriends(setStatus)
    return () => {
      alive = false
      off()
    }
  }, [])
  return status
}

/**
 * Échelle d'un dessin en pixel art : un nombre entier de pixels PHYSIQUES par pixel du dessin
 * (pour rester net), au plus `max`, selon la largeur disponible dans `box`.
 */
export function usePixelScale(box: RefObject<HTMLElement | null>, width: number, max: number): number {
  const [scale, setScale] = useState(max)
  useLayoutEffect(() => {
    const el = box.current!
    const fit = (): void => {
      const dpr = window.devicePixelRatio
      setScale(Math.max(1, Math.floor(Math.min(el.clientWidth / width, max) * dpr)) / dpr)
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    return () => observer.disconnect()
  }, [box, width, max])
  return scale
}
