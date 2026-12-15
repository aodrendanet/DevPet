// Cycle jour/nuit de la pièce : couleurs du ciel, position du soleil et de la lune, obscurité,
// météo. Module PUR : tout dépend seulement de l'heure et de la date (locales).
//
// Le lever et le coucher suivent la saison (latitude d'environ 47° nord) : en décembre il fait
// nuit tôt, en juin il fait jour tard.

export interface SkyColors {
  top: string
  mid: string
  low: string
}

export interface Daylight extends SkyColors {
  /** Heures décimales. */
  sunrise: number
  sunset: number
  /** 0 = plein jour, 1 = nuit noire. */
  dark: number
  /** Astre visible et son avancée dans le ciel (0 = lever, 1 = coucher). */
  body: 'sun' | 'moon'
  progress: number
  phase: 'night' | 'dawn' | 'day' | 'dusk'
}

const NIGHT: SkyColors = { top: '#0e1636', mid: '#18234a', low: '#2b3f78' }
const GLOW_AM: SkyColors = { top: '#4a4f8f', mid: '#c97a8e', low: '#ffbb85' }
const DAY: SkyColors = { top: '#4fa3e8', mid: '#7cc4f5', low: '#b9e4fb' }
const GLOW_PM: SkyColors = { top: '#4a3f7d', mid: '#d8655a', low: '#ffb060' }

/** Demi-durée d'une transition nuit ↔ jour, en heures. */
const TWILIGHT = 0.8

export function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const channel = (shift: number): string => {
    const from = (pa >> shift) & 255
    const to = (pb >> shift) & 255
    return Math.round(from + (to - from) * t)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${channel(16)}${channel(8)}${channel(0)}`
}

const mixSky = (a: SkyColors, b: SkyColors, t: number): SkyColors => ({
  top: mix(a.top, b.top, t),
  mid: mix(a.mid, b.mid, t),
  low: mix(a.low, b.low, t)
})

const dayOfYear = (d: Date): number =>
  Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86_400_000)

/** `hour` : heure décimale (0 à 24) ; `date` : pour la saison. */
export function daylight(hour: number, date: Date): Daylight {
  const h = ((hour % 24) + 24) % 24
  const length = 12 + 3.7 * Math.cos(((dayOfYear(date) - 172) / 365) * Math.PI * 2)
  const sunrise = 13 - length / 2
  const sunset = 13 + length / 2
  const up = h >= sunrise && h <= sunset

  let sky = up ? DAY : NIGHT
  let dark = up ? 0 : 1
  let phase: Daylight['phase'] = up ? 'day' : 'night'
  // Près du lever ou du coucher : nuit → lueur (à l'instant même) → jour.
  const dawn = Math.abs(h - sunrise) < TWILIGHT
  if (dawn || Math.abs(h - sunset) < TWILIGHT) {
    const glow = dawn ? GLOW_AM : GLOW_PM
    const t = (dawn ? h - sunrise : sunset - h) / TWILIGHT // -1 (nuit) … 0 (lueur) … 1 (jour)
    sky = t < 0 ? mixSky(NIGHT, glow, t + 1) : mixSky(glow, DAY, t)
    dark = (1 - t) / 2
    phase = dawn ? 'dawn' : 'dusk'
  }
  return {
    ...sky,
    sunrise,
    sunset,
    dark,
    phase,
    body: up ? 'sun' : 'moon',
    progress: up ? (h - sunrise) / length : ((h - sunset + 24) % 24) / (24 - length)
  }
}

export type Weather = 'clear' | 'cloudy' | 'rain' | 'snow'

/** Météo décorative : tirée de la date, elle change toutes les 6 h. */
export function weatherAt(date: Date): Weather {
  const block = Math.floor(date.getHours() / 6)
  const day = date.getFullYear() * 372 + date.getMonth() * 31 + date.getDate()
  let n = Math.imul(day * 4 + block, 2654435761)
  n = Math.imul(n ^ (n >>> 15), 2246822519)
  const roll = ((n ^ (n >>> 13)) >>> 0) % 100
  if (roll < 50) return 'clear'
  if (roll < 75) return 'cloudy'
  const winter = date.getMonth() === 11 || date.getMonth() <= 1
  return winter ? 'snow' : 'rain'
}
