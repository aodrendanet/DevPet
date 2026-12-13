// "Jour de code" : une journée commence à 4 h du matin (heure locale), pas à minuit.
// Une session de 23 h à 2 h compte donc entièrement pour la veille : une nuit de code ne se
// coupe pas en deux jours et ne casse pas une série (streak, Phase 4).
//
// Toutes les stats et séries passent par `dayKey` : c'est le SEUL endroit où la règle existe.

export const DAY_START_HOUR = 4

const pad = (n: number): string => String(n).padStart(2, '0')

/** Clé "AAAA-MM-JJ" du jour de code auquel appartient `date` (heure locale). */
export function dayKey(date: Date, startHour = DAY_START_HOUR): string {
  // On raisonne sur les composantes LOCALES (et pas "date - 4 h" en millisecondes) : les jours de
  // changement d'heure durent 23 h ou 25 h, et seule l'heure murale "4 h" a un sens pour toi.
  let y = date.getFullYear()
  let m = date.getMonth()
  let d = date.getDate()
  if (date.getHours() < startHour) {
    const prev = new Date(y, m, d - 1) // gère fin de mois / d'année
    y = prev.getFullYear()
    m = prev.getMonth()
    d = prev.getDate()
  }
  return `${y}-${pad(m + 1)}-${pad(d)}`
}

/** Clé "AAAA-MM-JJTHH" de l'heure locale (sert aux plafonds horaires anti-triche). */
export function hourKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}`
}
