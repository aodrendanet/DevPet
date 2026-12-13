// Géométrie de la fenêtre qui suit le pet. Module PUR.
//
//   ┌──────────── fenêtre ────────────┐
//   │          (marge du haut :        │  ← place pour chapeaux, ailes et effets de
//   │           1 × hauteur)           │    récompense (pièces, "LEVEL UP!", confettis)
//   │ marge ┌──────────────┐ marge     │
//   │ 0,5×  │     pet      │ 0,5×      │
//   └───────┴──────────────┴───────────┘  ← le bas de la fenêtre = les pieds du pet
//
// Le pet est TOUJOURS dessiné au même endroit dans la fenêtre (offsetX, offsetY) : déplacer
// le pet = déplacer la fenêtre, sans redessiner le canvas.
import type { Body } from './physics'
import type { Rect } from '@shared/types'

export const SIDE_MARGIN = 0.5
export const TOP_MARGIN = 1

export interface PetWindowLayout {
  /** Taille de la fenêtre (DIP, entiers). */
  width: number
  height: number
  /** Position du coin haut-gauche du pet DANS la fenêtre (DIP, entiers). */
  offsetX: number
  offsetY: number
}

export function petWindowLayout(petWidth: number, petHeight: number): PetWindowLayout {
  const offsetX = Math.ceil(petWidth * SIDE_MARGIN)
  const offsetY = Math.ceil(petHeight * TOP_MARGIN)
  return {
    width: Math.ceil(petWidth) + 2 * offsetX,
    height: Math.ceil(petHeight) + offsetY,
    offsetX,
    offsetY
  }
}

/**
 * Rectangle écran de la fenêtre pour un pet en `body` (coordonnées relatives à la zone de travail).
 * Écrit dans `out` (réutilisé : pas d'allocation par frame) et le renvoie.
 */
export function windowRectFor(body: Body, layout: PetWindowLayout, workArea: Rect, out: Rect): Rect {
  out.x = Math.round(workArea.x + body.x - layout.offsetX)
  out.y = Math.round(workArea.y + body.y - layout.offsetY)
  out.width = layout.width
  out.height = layout.height
  return out
}
