// Mise en forme partagée (main : tooltip du tray ; fenêtres : stats).

/** 59 → "59s", 754 → "12m", 4380 → "1h 13m". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  const rest = m % 60
  return rest ? `${h}h ${rest}m` : `${h}h`
}
