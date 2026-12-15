// Icônes pixel art de l'interface, dessinées à la main sur une grille de 9×9 : une lettre = une
// couleur, '.' = transparent. Elles remplacent les emoji (qui changent selon le système et
// font "générique") par des dessins assortis au pet.

/** Palette commune : les mêmes teintes que le pet et le thème. */
export const ICON_PALETTE: Record<string, string> = {
  k: '#10201c', // contour (encre)
  w: '#fff8e8',
  l: '#c9d6cf',
  d: '#5d6f69',
  y: '#ffd23f',
  Y: '#c8901c',
  o: '#ff9a3c',
  r: '#e2583e',
  R: '#9c2f2a',
  g: '#7cc35a',
  G: '#3f7f3a',
  b: '#5fb4ff',
  B: '#2f6fbf',
  c: '#a6ecff',
  p: '#ff8fb1',
  v: '#b07cff',
  V: '#6d43b8',
  n: '#a8703f',
  N: '#6b4426',
  s: '#ffd9a8'
}

const ICON_GRIDS = {
  gamepad: [
    '.........',
    '.kk...kk.',
    'kllkkkllk',
    'klkllllrk',
    'kkkklbllk',
    'klklllllk',
    'kllkkkllk',
    'kdk...kdk',
    '.k.....k.'
  ],
  book: [
    '.........',
    '.kkk.kkk.',
    'kwwwkwwwk',
    'kwddkddwk',
    'kwwwkwwwk',
    'kwddkdwwk',
    'kBBBkBBBk',
    '.kkkkkkk.',
    '.........'
  ],
  pencil: [
    '......kk.',
    '.....kpkk',
    '....kykpk',
    '...kyYyk.',
    '..kyYyk..',
    '.kyYyk...',
    '.ksyk....',
    '.kksk....',
    '.kk......'
  ],
  leaf: [
    '.....kkkk',
    '...kkggGk',
    '..kggggGk',
    '.kggggGGk',
    '.kgggGgGk',
    '.kggGggk.',
    '..kGggk..',
    '.kNkkk...',
    'kNk......'
  ],
  tulip: [
    '.k..k..k.',
    'krkkrkkrk',
    'krrkrkrrk',
    'krrrrrrRk',
    '.krrrrRk.',
    '..kkgkk..',
    'kgkkgkkgk',
    '.kggggGk.',
    '..kkkkk..'
  ],
  hand: [
    '...k.k...',
    '.kkskskk.',
    '.kskskskk',
    '.ksksksks',
    'kksssssss',
    'ksssssssk',
    '.ksssssnk',
    '..ksssnk.',
    '...kkkk..'
  ],
  news: [
    '.kkkkkkk.',
    'kwwwwwwwk',
    'kwkkkwdwk',
    'kwkbkwwwk',
    'kwkkkwdwk',
    'kwwwwwwwk',
    'kwddddwwk',
    'kwwwwwwwk',
    '.kkkkkkk.'
  ],
  home: [
    '....k....',
    '...krk...',
    '..krrrk..',
    '.krrrrrk.',
    'krrrrrrrk',
    '.kswwwsk.',
    '.kswkwsk.',
    '.kswkwsk.',
    '.kkkkkkk.'
  ],
  heart: [
    '.........',
    '.kk...kk.',
    'krrk.krrk',
    'krwrkrrrk',
    'krrrrrrRk',
    '.krrrrRk.',
    '..krrRk..',
    '...kRk...',
    '....k....'
  ],
  quest: [
    '.kkkkkkk.',
    'ksswwwwwk',
    'kkkwwwwwk',
    '..kwkkkwk',
    '..kwwwwwk',
    '..kwkkkwk',
    'kkkwwwwwk',
    'ksssssssk',
    'kkkkkkkkk'
  ],
  target: [
    '..kkkkk..',
    '.krrrrrk.',
    'krwwwwwrk',
    'krwrrrwrk',
    'krwryrwrk',
    'krwrrrwrk',
    'krwwwwwrk',
    '.krrrrrk.',
    '..kkkkk..'
  ],
  flip: [
    '.........',
    '..k...k..',
    '.kw...wk.',
    'kwwkkkwwk',
    'kwwwwwwwk',
    'kwwkkkwwk',
    '.kw...wk.',
    '..k...k..',
    '.........'
  ],
  undo: [
    '...k.....',
    '..kwk....',
    '.kwwkkkk.',
    'kwwwwwwwk',
    '.kwwkkkwk',
    '..kwk.kwk',
    '...k..kwk',
    '...kkkwwk',
    '...kkkkk.'
  ],
  brush: [
    '......kkk',
    '.....knnk',
    '....knnk.',
    '...knnk..',
    '..kllk...',
    '.kbblk...',
    'kbbbk....',
    'kbbk.....',
    'kkk......'
  ],
  coffee: [
    '..w...w..',
    '...w.w...',
    '.kkkkkk..',
    '.kNNNNkkk',
    '.kwwwwk.k',
    '.kwwwwkkk',
    '.kwwwwk..',
    '.klwwlk..',
    '..kkkk...'
  ],
  cookie: [
    '..kkkkk..',
    '.kssssok.',
    'ksNsssook',
    'kssssNsok',
    'ksNsssook',
    'kssssssok',
    'koNssNook',
    '.kooooNk.',
    '..kkkkk..'
  ],
  camera: [
    '.........',
    '..kkk....',
    'kkdddkkkk',
    'kdddddddk',
    'kddkkkdyk',
    'kdkcbbkdk',
    'kdkbbbkdk',
    'kddkkkddk',
    'kkkkkkkkk'
  ],
  door: [
    '.kkkkkkk.',
    '.knnnnnk.',
    '.knNNNnk.',
    '.knNNNnk.',
    '.knnnnnk.',
    '.knnnnyk.',
    '.knNNNnk.',
    '.knnnnnk.',
    'kkkkkkkkk'
  ],
  box: [
    '.........',
    '.kkkkkkk.',
    'knnnsnnnk',
    'kkkkkkkkk',
    'knnkkknnk',
    'knnnnnnnk',
    'knnnnnnnk',
    'kNNNNNNNk',
    'kkkkkkkkk'
  ],
  clock: [
    '..kkkkk..',
    '.kwwwwwk.',
    'kwwwkwwwk',
    'kwwwkwwwk',
    'kwwwkkkwk',
    'kwwwwwwwk',
    'kwwwwwwlk',
    '.kllwwlk.',
    '..kkkkk..'
  ],
  calendar: [
    '.k.....k.',
    'kkkkkkkkk',
    'krrrrrrrk',
    'kkkkkkkkk',
    'kwwwwwwwk',
    'kwkwkwkwk',
    'kwwwwwwwk',
    'kwkwkwwwk',
    'kkkkkkkkk'
  ],
  bug: [
    '.k.....k.',
    '..k...k..',
    '..kkkkk..',
    '.krrwrrk.',
    'krryrrrrk',
    'kRRRRRRRk',
    'ksksssksk',
    '.ksssssk.',
    '..kkkkk..'
  ],
  bag: [
    '..kkkkk..',
    '.k.....k.',
    'kkkkkkkkk',
    'koooooook',
    'kooyyyook',
    'koooooook',
    'koooooook',
    'kRRRRRRRk',
    'kkkkkkkkk'
  ],
  trophy: [
    '.kkkkkkk.',
    'kkwyyyykk',
    'k.kyyyk.k',
    '.kkyyykk.',
    '..kkykk..',
    '...kyk...',
    '..kkkkk..',
    '..kYYYk..',
    '..kkkkk..'
  ],
  friends: [
    '.........',
    '.kk...kk.',
    'kssk.kssk',
    'kssk.kssk',
    '.kk...kk.',
    'kbbk.kggk',
    'kbbbkgggk',
    'kbbbkgggk',
    'kkkkkkkkk'
  ],
  coin: [
    '..kkkkk..',
    '.kyyyyyk.',
    'kyywyyyYk',
    'kywyYyyYk',
    'kyyyYyyYk',
    'kyyyYyyYk',
    'kYyyyyYYk',
    '.kYYYYYk.',
    '..kkkkk..'
  ],
  flame: [
    '....k....',
    '...kok...',
    '..kook.k.',
    '..koookok',
    '.kooyyook',
    '.koyyyyok',
    '.koywwyok',
    '..kowwok.',
    '...kkkk..'
  ],
  snowflake: [
    '....b....',
    '.b..c..b.',
    '..b.c.b..',
    '...ccc...',
    'bcccwcccb',
    '...ccc...',
    '..b.c.b..',
    '.b..c..b.',
    '....b....'
  ],
  lock: [
    '..kkkkk..',
    '.kl...lk.',
    '.kl...lk.',
    'kkkkkkkkk',
    'kyyyyyyyk',
    'kyyykyyyk',
    'kyyykyyyk',
    'kYYYYYYYk',
    'kkkkkkkkk'
  ],
  check: [
    '.........',
    '.......kk',
    '......kgk',
    '.....kgk.',
    'kk..kgk..',
    'kgkkgk...',
    '.kggk....',
    '..kk.....',
    '.........'
  ],
  sparkle: [
    '....k....',
    '...kyk...',
    '...kyk...',
    '.kkkykkk.',
    'kyyywyyyk',
    '.kkkykkk.',
    '...kyk...',
    '...kyk...',
    '....k....'
  ],
  star: [
    '....k....',
    '...kyk...',
    'kkkkyykkk',
    'kyyywyyyk',
    '.kyyyyyk.',
    '..kyyyk..',
    '.kyykyyk.',
    '.kyk.kyk.',
    '.kk...kk.'
  ],
  key: [
    '.........',
    '.kkkkkkk.',
    'kwwwwwwlk',
    'kwllllldk',
    'kwllllldk',
    'kwllllldk',
    'klddddddk',
    '.kkkkkkk.',
    '.........'
  ],
  mouse: [
    '...kkk...',
    '..klkwk..',
    '.kllkwwk.',
    '.kllkwwk.',
    '.kkkkkkk.',
    '.kwwwwwk.',
    '.kwwwwwk.',
    '.kwwwwlk.',
    '..kkkkk..'
  ],
  floppy: [
    'kkkkkkkk.',
    'kbbllkbbk',
    'kbbllkbbk',
    'kbbbbbbbk',
    'kbwwwwwbk',
    'kbwdddwbk',
    'kbwwwwwbk',
    'kbwdddwbk',
    'kkkkkkkkk'
  ],
  page: [
    'kkkkkk...',
    'kwwwwkk..',
    'kwddwkwk.',
    'kwwwwkkkk',
    'kwgggggwk',
    'kwwwwwwwk',
    'kwrrrrwwk',
    'kwwwwwwwk',
    'kkkkkkkkk'
  ],
  commit: [
    '...klk...',
    '...klk...',
    '..kkkkk..',
    '.koooook.',
    '.koowook.',
    '.koooook.',
    '..kkkkk..',
    '...klk...',
    '...klk...'
  ],
  rocket: [
    '....k....',
    '...kwk...',
    '...kwk...',
    '..kwbwk..',
    '..kwwwk..',
    '..kwwwk..',
    '.krwwwrk.',
    'krkkkkkrk',
    '...oyo...'
  ],
  hourglass: [
    'kkkkkkkkk',
    '.kwwwwwk.',
    '.kyyyyyk.',
    '..kyyyk..',
    '...kyk...',
    '..kwywk..',
    '.kwwywwk.',
    '.kyyyyyk.',
    'kkkkkkkkk'
  ],
  moon: [
    '..kkkk...',
    '.kyyyyk..',
    'kyyykk.w.',
    'kyyk.....',
    'kyyk.....',
    'kyyk..w..',
    'kyyykk...',
    '.kyyyyk..',
    '..kkkk...'
  ],
  sun: [
    '....y....',
    '.y..y..y.',
    '..kkkkk..',
    '.koooook.',
    'ykoowooky',
    '.koooook.',
    '..kkkkk..',
    '.y..y..y.',
    '....y....'
  ],
  flag: [
    'kk.......',
    'klkkkkk..',
    'klrrrrrk.',
    'klrwrrrrk',
    'klrrrrrk.',
    'klkkkkk..',
    'kl.......',
    'kl.......',
    'kk.......'
  ],
  shoe: [
    '.........',
    '..kkk....',
    '.kbbbk...',
    '.kbwbk...',
    '.kbbbkkk.',
    'kbbbbbbbk',
    'kbbbbbbbk',
    'kwwwwwwwk',
    '.kkkkkkk.'
  ],
  globe: [
    '..kkkkk..',
    '.kbbggbk.',
    'kbgggbbbk',
    'kbbggbbbk',
    'kbbbbggbk',
    'kbbbgggbk',
    'kbbbbgbbk',
    '.kbbbbbk.',
    '..kkkkk..'
  ],
  gem: [
    '.........',
    '..kkkkk..',
    '.kcwccbk.',
    'kcwccbbbk',
    'kkkkkkkkk',
    '.kcwcbbk.',
    '..kccbk..',
    '...kbk...',
    '....k....'
  ],
  bolt: [
    '.....kkk.',
    '....kyyk.',
    '...kyyk..',
    '..kyyk...',
    '.kyyyyyk.',
    '..kkyyk..',
    '...kyk...',
    '..kyk....',
    '..kk.....'
  ],
  sprout: [
    '.........',
    '.kk...kk.',
    'kggk.kggk',
    '.kggkggk.',
    '..kkGkk..',
    '...kGk...',
    '..kkkkk..',
    '..knnnk..',
    '..kkkkk..'
  ],
  flower: [
    '..kkkkk..',
    '.kppkppk.',
    '.kpyyypk.',
    '.kpyyypk.',
    '.kppkppk.',
    '..kkGkk..',
    '.kgkGk...',
    '..kkGk...',
    '...kkk...'
  ],
  chevrons: [
    '....k....',
    '...kyk...',
    '..kyyyk..',
    '.kyykyyk.',
    'kyyk.kyyk',
    'kk.kyk.kk',
    '..kyyyk..',
    '.kyykyyk.',
    'kyyk.kyyk'
  ],
  medal: [
    '.kbk.kbk.',
    '..kbkbk..',
    '...kbk...',
    '..kkkkk..',
    '.kywyyyk.',
    '.kyyyyYk.',
    '.kyyyyYk.',
    '..kYYYk..',
    '...kkk...'
  ],
  chest: [
    '.........',
    '.kkkkkkk.',
    'knnnnnnnk',
    'kNNNNNNNk',
    'kkkkykkkk',
    'knnnynnnk',
    'knnnnnnnk',
    'kNNNNNNNk',
    'kkkkkkkkk'
  ],
  crown: [
    'y...y...y',
    'k..kyk..k',
    'kk.kyk.kk',
    'kykyyykyk',
    'kyyyyyyyk',
    'kyryyyryk',
    'kyyyyyyyk',
    'kYYYYYYYk',
    'kkkkkkkkk'
  ],
  drop: [
    '....k....',
    '...kvk...',
    '..kvvvk..',
    '.kvvvvvk.',
    'kvwvvvvvk',
    'kvwvvvvvk',
    'kvvvvvvVk',
    '.kvvvVVk.',
    '..kkkkk..'
  ],
  hat: [
    '..kkkkk..',
    '..kdddk..',
    '..kdddk..',
    '..kdddk..',
    '..krrrk..',
    'kkkkkkkkk',
    'kdddddddk',
    'kkkkkkkkk',
    '.........'
  ],
  glasses: [
    '.........',
    '.........',
    '.........',
    'kkkk.kkkk',
    'kcwkkkcwk',
    'kcck.kcck',
    'kkkk.kkkk',
    '.........',
    '.........'
  ],
  bowtie: [
    '.........',
    'kk.....kk',
    'krk...krk',
    'krrkkkrrk',
    'krRkrkRrk',
    'krrkkkrrk',
    'krk...krk',
    'kk.....kk',
    '.........'
  ],
  backpack: [
    '..kkkkk..',
    '.kk...kk.',
    'kkkkkkkkk',
    'kgggggggk',
    'kgGGGGGgk',
    'kgGgggGgk',
    'kgGGGGGgk',
    'kgggggggk',
    'kkkkkkkkk'
  ],
  warning: [
    '....k....',
    '...kyk...',
    '..kyyyk..',
    '..kykyk..',
    '.kyykyyk.',
    '.kyykyyk.',
    'kyyyyyyyk',
    'kyyykyyyk',
    'kkkkkkkkk'
  ],
  gift: [
    '..kk.kk..',
    '.kpkkkpk.',
    'kkkkkkkkk',
    'krrrprrrk',
    'kkkkkkkkk',
    '.krrprrk.',
    '.krrprrk.',
    '.krrprrk.',
    '.kkkkkkk.'
  ],
  amber: [
    '..kkkkk..',
    '.kyyoook.',
    'kyoNoNook',
    'koooNooYk',
    'kooNNNoYk',
    'kooNNNoYk',
    '.kooooYk.',
    '..kYYYk..',
    '...kkk...'
  ],
  aura: [
    '....y....',
    '.c.....p.',
    '.........',
    '...kkk...',
    'y..krk..y',
    '...kkk...',
    '.........',
    '.p.....c.',
    '....y....'
  ],
  trail: [
    '......kk.',
    '.....knnk',
    '.....knnk',
    '......kk.',
    '.kk......',
    'knnk.....',
    'knnk.....',
    '.kk......',
    '.........'
  ],
  'level-up': [
    '....k....',
    '...kgk...',
    '..kgggk..',
    '.kgggggk.',
    'kkkgggkkk',
    '..kgggk..',
    '..kgggk..',
    '..kgggk..',
    '..kkkkk..'
  ]
} satisfies Record<string, readonly string[]>

/** Médailles du classement : la même médaille, recolorée. */
const recolor = (grid: readonly string[], map: Record<string, string>): string[] =>
  grid.map((row) => [...row].map((ch) => map[ch] ?? ch).join(''))

export const ICONS = {
  ...ICON_GRIDS,
  'medal-1': ICON_GRIDS.medal.map((r) => r.replaceAll('b', 'r')),
  'medal-2': recolor(ICON_GRIDS.medal, { b: 'B', y: 'l', Y: 'd' }),
  'medal-3': recolor(ICON_GRIDS.medal, { b: 'g', y: 'o', Y: 'N' })
}

export type IconName = keyof typeof ICONS

export interface IconPaths {
  width: number
  height: number
  /** Une couleur → un chemin SVG (rectangles fusionnés par ligne). */
  paths: Array<{ color: string; d: string }>
}

const cache = new Map<IconName, IconPaths>()

/** Grille texte → chemins SVG, mis en cache (chaque icône n'est calculée qu'une fois). */
export function iconPaths(name: IconName): IconPaths {
  const hit = cache.get(name)
  if (hit) return hit
  const grid = ICONS[name]
  const byColor = new Map<string, string>()
  grid.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const ch = row[x]!
      let end = x + 1
      while (end < row.length && row[end] === ch) end++
      if (ch !== '.') {
        const color = ICON_PALETTE[ch]
        if (!color) throw new Error(`icon ${name}: unknown color "${ch}"`)
        byColor.set(color, `${byColor.get(color) ?? ''}M${x} ${y}h${end - x}v1h${x - end}z`)
      }
      x = end
    }
  })
  const result = {
    width: Math.max(...grid.map((r) => r.length)),
    height: grid.length,
    paths: [...byColor].map(([color, d]) => ({ color, d }))
  }
  cache.set(name, result)
  return result
}
