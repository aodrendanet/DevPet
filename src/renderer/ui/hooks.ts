// Hooks React partagés par les fenêtres app.
import { useEffect, useState } from 'react'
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
