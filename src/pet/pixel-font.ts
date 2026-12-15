// Mini police pixel 3×5 pour les textes des effets ("+12", "LEVEL UP!"). Module PUR.
// Glyphe = 5 lignes de 3 caractères séparées par "/" ('#' = pixel allumé). Inconnu → espace.
const GLYPHS: Record<string, string> = {
  '0': '###/#.#/#.#/#.#/###',
  '1': '.#./##./.#./.#./###',
  '2': '###/..#/###/#../###',
  '3': '###/..#/.##/..#/###',
  '4': '#.#/#.#/###/..#/..#',
  '5': '###/#../###/..#/###',
  '6': '###/#../###/#.#/###',
  '7': '###/..#/.#./.#./.#.',
  '8': '###/#.#/###/#.#/###',
  '9': '###/#.#/###/..#/###',
  '+': '.../.#./###/.#./...',
  '-': '.../.../###/.../...',
  '!': '.#./.#./.#./.../.#.',
  // Symboles de code (traînée "Code trail").
  '{': '.##/.#./##./.#./.##',
  '}': '##./.#./.##/.#./##.',
  ';': '.../.#./.../.#./#..',
  '<': '..#/.#./#../.#./..#',
  '>': '#../.#./..#/.#./#..',
  '/': '..#/..#/.#./#../#..',
  A: '.#./#.#/###/#.#/#.#',
  B: '##./#.#/##./#.#/##.',
  C: '.##/#../#../#../.##',
  D: '##./#.#/#.#/#.#/##.',
  E: '###/#../##./#../###',
  F: '###/#../##./#../#..',
  G: '.##/#../#.#/#.#/.##',
  H: '#.#/#.#/###/#.#/#.#',
  I: '###/.#./.#./.#./###',
  J: '..#/..#/..#/#.#/.#.',
  K: '#.#/#.#/##./#.#/#.#',
  L: '#../#../#../#../###',
  M: '#.#/###/###/#.#/#.#',
  N: '##./#.#/#.#/#.#/#.#',
  O: '.#./#.#/#.#/#.#/.#.',
  P: '##./#.#/##./#../#..',
  Q: '.#./#.#/#.#/.#./..#',
  R: '##./#.#/##./#.#/#.#',
  S: '.##/#../.#./..#/##.',
  T: '###/.#./.#./.#./.#.',
  U: '#.#/#.#/#.#/#.#/###',
  V: '#.#/#.#/#.#/#.#/.#.',
  W: '#.#/#.#/###/###/#.#',
  X: '#.#/#.#/.#./#.#/#.#',
  Y: '#.#/#.#/.#./.#./.#.',
  Z: '###/..#/.#./#../###',
  '?': '###/..#/.#./.../.#.',
  '.': '.../.../.../.../.#.',
  ',': '.../.../.../.#./#..',
  "'": '.#./.#./.../.../...',
  ':': '.../.#./.../.#./...'
}

export const GLYPH_W = 3
export const GLYPH_H = 5

/** Grilles décodées une fois (true = pixel allumé), 15 cases ligne par ligne. */
const CACHE = new Map<string, boolean[]>()
const BLANK: boolean[] = new Array(GLYPH_W * GLYPH_H).fill(false)

export function glyph(ch: string): boolean[] {
  const key = ch.toUpperCase()
  let g = CACHE.get(key)
  if (!g) {
    const src = GLYPHS[key]
    g = src ? [...src.replaceAll('/', '')].map((c) => c === '#') : BLANK
    CACHE.set(key, g)
  }
  return g
}

export const knownGlyphs = (): string[] => Object.keys(GLYPHS)

/** Largeur d'un texte en pixels de police (1 pixel d'espace entre les lettres). */
export const textWidth = (text: string): number => (text.length === 0 ? 0 : text.length * (GLYPH_W + 1) - 1)
