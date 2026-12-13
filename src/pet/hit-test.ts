// Hit-test au pixel près : le point (px, py) est-il sur un pixel OPAQUE du pet ?
// Module PUR : la lecture de l'alpha est fournie par une fonction (`isOpaque`), ce qui permet
// de tester sans canvas.
//
// En deux temps pour être bon marché (appelé à chaque mousemove) :
//  1. rectangle englobant → rejette 99 % des cas en 4 comparaisons ;
//  2. sinon, conversion en coordonnées "pixel du sprite" et lecture de l'alpha.

export interface DrawnRect {
  /** Position et taille du sprite à l'écran, en pixels CSS. */
  x: number
  y: number
  width: number
  height: number
  /** Taille de la frame dans la spritesheet, en pixels du sprite. */
  frameWidth: number
  frameHeight: number
  /** true si le sprite est dessiné retourné horizontalement (pet tourné vers la gauche). */
  flipX: boolean
}

export function hitTestPet(
  px: number,
  py: number,
  rect: DrawnRect,
  isOpaque: (frameX: number, frameY: number) => boolean
): boolean {
  if (px < rect.x || py < rect.y || px >= rect.x + rect.width || py >= rect.y + rect.height) return false
  let fx = Math.floor(((px - rect.x) / rect.width) * rect.frameWidth)
  const fy = Math.floor(((py - rect.y) / rect.height) * rect.frameHeight)
  if (rect.flipX) fx = rect.frameWidth - 1 - fx
  return isOpaque(fx, fy)
}
