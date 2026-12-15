// Overlay OBS (Phase 5) : pages servies par le serveur local (local-server.ts), qui vérifie
// déjà le jeton (?token=) et l'en-tête Host avant d'arriver ici.
//
// Dans OBS : Sources → + → "Navigateur" → URL http://127.0.0.1:<port>/obs?token=<jeton>
// (copiable depuis Settings → Integrations). Fond transparent par défaut dans OBS.
//
//   GET /obs               page autonome (HTML + JS inline) : le pet animé + les stats du jour
//   GET /obs/state.json    état courant (humeur, temps du jour, série…), lu toutes les 2 s
//   GET /obs/sprites.json  images du pet (data URLs) — relu seulement quand l'apparence change
//
// Options de la page (dans l'URL) : &stats=0 pour n'afficher que le pet, &scale=1..8.
// Coût : rien tant qu'OBS n'est pas ouvert (c'est la page qui interroge, pas un timer côté app).
import type { ServerResponse } from 'node:http'
import type { GetRoute } from './local-server'

/** Ce que la page affiche, rafraîchi toutes les 2 s. */
export interface ObsState {
  /** Animation à jouer (nom d'une animation du manifeste). */
  animation: string
  /** Change quand le stade ou les cosmétiques changent : la page recharge alors /obs/sprites.json. */
  appearanceKey: string
  coding: boolean
  language: string | null
  todaySeconds: number
  commits: number
  linesAdded: number
  linesRemoved: number
  streak: number
  level: number
  stageName: string
  petName: string
}

export interface ObsSprites {
  frameWidth: number
  frameHeight: number
  /** Animations (déjà complétées par leurs replis) : ligne, nombre de frames, fps, boucle. */
  animations: Record<string, { row: number; frames: number; fps: number; loop: boolean }>
  /** Calques dans l'ordre de dessin (corps du stade, puis cosmétiques), en data URLs PNG. */
  layers: string[]
  /** Aura : images successives ([x, y, l, h, couleur, opacité]), en pixels de sprite ; vide : aucune. */
  aura: Array<Array<[number, number, number, number, string, number]>>
  auraFps: number
}

export interface ObsSource {
  state(): ObsState
  sprites(): ObsSprites
}

/** Humeur du pet → animation affichée dans OBS (le pet n'y marche pas : il reste sur place). */
export function obsAnimation(mood: string, coding: boolean): string {
  if (mood === 'sleep') return 'sleep'
  if (mood === 'sad') return 'sad'
  if (coding || mood === 'coding' || mood === 'focus') return 'type'
  return 'idle'
}

// La page ne charge rien d'extérieur : CSP stricte (le script et le style sont inline, les images
// sont des data URLs, les requêtes ne vont qu'à ce même serveur). Pas de Referer : le jeton est
// dans l'URL, il ne doit fuiter nulle part.
const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer'
}
const PAGE_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'"

function sendJson(res: ServerResponse, body: unknown): void {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS })
  res.end(JSON.stringify(body))
}

export function obsRoutes(source: ObsSource): GetRoute[] {
  return [
    (path, res) => {
      if (path !== '/obs' && path !== '/obs/') return false
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': PAGE_CSP,
        ...SECURITY_HEADERS
      })
      res.end(OBS_PAGE)
      return true
    },
    (path, res) => {
      if (path !== '/obs/state.json') return false
      sendJson(res, source.state())
      return true
    },
    (path, res) => {
      if (path !== '/obs/sprites.json') return false
      sendJson(res, source.sprites())
      return true
    }
  ]
}

// Page autonome. Le script reste petit et sans dépendance : il ne redessine que quand la frame
// change (comme l'overlay du bureau), et le texte n'est mis à jour qu'au rafraîchissement.
export const OBS_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Devpet — OBS overlay</title>
<style>
  html, body { margin: 0; background: transparent; overflow: hidden; }
  body { display: flex; align-items: flex-end; gap: 14px; padding: 12px;
         font: 600 18px/1.25 "Segoe UI", system-ui, sans-serif; color: #fff;
         text-shadow: 0 1px 2px #000, 0 0 6px rgba(0,0,0,.7); }
  canvas { image-rendering: pixelated; display: block; }
  .stats { padding-bottom: 6px; }
  .stats .big { font-size: 28px; }
  .stats .dim { opacity: .8; font-weight: 500; font-size: 15px; }
  .hidden { display: none; }
</style>
</head>
<body>
<canvas id="pet" width="1" height="1"></canvas>
<div class="stats" id="stats">
  <div class="big" id="time">0m</div>
  <div id="status"></div>
  <div class="dim" id="details"></div>
</div>
<script>
(() => {
  const params = new URLSearchParams(location.search)
  const token = params.get('token') || ''
  const scale = Math.min(8, Math.max(1, parseInt(params.get('scale') || '4', 10) || 4))
  if (params.get('stats') === '0') document.getElementById('stats').classList.add('hidden')
  const canvas = document.getElementById('pet')
  const ctx = canvas.getContext('2d')
  const M = 10 // marge autour du pet : l'aura déborde
  let lastAura = -1
  let sprites = null, images = [], appearanceKey = null, animation = 'idle', lastFrame = -1, started = performance.now()

  const get = (path) => fetch(path + '?token=' + encodeURIComponent(token), { cache: 'no-store' })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json() })

  function fmt(s) {
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
    return h ? h + 'h ' + String(m).padStart(2, '0') + 'm' : m + 'm'
  }
  function text(id, value) {
    const el = document.getElementById(id)
    if (el.textContent !== value) el.textContent = value
  }

  async function loadSprites() {
    const s = await get('/obs/sprites.json')
    const imgs = await Promise.all(s.layers.map((src) => new Promise((ok, ko) => {
      const img = new Image(); img.onload = () => ok(img); img.onerror = ko; img.src = src
    })))
    sprites = s; images = imgs; lastFrame = -1
    canvas.width = (s.frameWidth + 2 * M) * scale
    canvas.height = (s.frameHeight + M) * scale
    ctx.imageSmoothingEnabled = false
  }

  function draw(now) {
    if (sprites) {
      const anim = sprites.animations[animation] || sprites.animations.idle
      const n = Math.floor(((now - started) / 1000) * anim.fps)
      const frame = anim.loop ? n % anim.frames : Math.min(n, anim.frames - 1)
      const key = anim.row * 1000 + frame
      const aura = sprites.aura.length ? Math.floor((now / 1000) * sprites.auraFps) % sprites.aura.length : -1
      if (key !== lastFrame || aura !== lastAura) {
        lastFrame = key
        lastAura = aura
        const fw = sprites.frameWidth, fh = sprites.frameHeight
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        for (const c of aura < 0 ? [] : sprites.aura[aura]) {
          ctx.globalAlpha = c[5]
          ctx.fillStyle = c[4]
          ctx.fillRect((c[0] + M) * scale, (c[1] + M) * scale, c[2] * scale, c[3] * scale)
        }
        ctx.globalAlpha = 1
        for (const img of images) ctx.drawImage(img, frame * fw, anim.row * fh, fw, fh, M * scale, M * scale, fw * scale, fh * scale)
      }
    }
    // ~10 images/s suffisent pour du pixel art à 2–8 fps.
    setTimeout(() => requestAnimationFrame(draw), 100)
  }

  async function refresh() {
    try {
      const s = await get('/obs/state.json')
      if (s.appearanceKey !== appearanceKey) { await loadSprites(); appearanceKey = s.appearanceKey }
      if (s.animation !== animation) { animation = s.animation; started = performance.now(); lastFrame = -1 }
      text('time', fmt(s.todaySeconds) + ' today')
      text('status', s.coding ? 'Coding' + (s.language ? ' in ' + s.language : '') : s.petName + ', level ' + s.level)
      text('details', s.streak + ' day streak, ' + s.commits + (s.commits === 1 ? ' commit, +' : ' commits, +') + s.linesAdded + ' / −' + s.linesRemoved + ' lines')
    } catch (e) {
      // App fermée ou serveur coupé : on garde le dernier affichage et on réessaie.
    }
    setTimeout(refresh, 2000)
  }

  refresh()
  requestAnimationFrame(draw)
})()
</script>
</body>
</html>
`
