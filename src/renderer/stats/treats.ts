// Petites attentions entre amis : icônes et textes.
import type { TreatKind } from '@shared/friends'
import type { IconName } from '../ui/icons'

export const TREAT_ICON: Record<TreatKind, IconName> = {
  heart: 'heart',
  coffee: 'coffee',
  cookie: 'cookie',
  flower: 'flower',
  star: 'star'
}
export const TREAT_LABEL: Record<TreatKind, string> = {
  heart: 'Send love',
  coffee: 'Bring a coffee',
  cookie: 'Leave a cookie',
  flower: 'Give a flower',
  star: 'Give a star'
}
export const TREAT_RECEIVED: Record<TreatKind, string> = {
  heart: 'sent some love',
  coffee: 'brought a coffee',
  cookie: 'left a cookie',
  flower: 'gave a flower',
  star: 'gave a star'
}

/** "just now", "5 min ago", "3 h ago", "2 days ago". */
export function ago(at: number, now = Date.now()): string {
  const min = Math.floor((now - at) / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} h ago`
  const days = Math.floor(h / 24)
  return `${days} day${days === 1 ? '' : 's'} ago`
}
