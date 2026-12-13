// Petit serveur HTTP local (process main), DÉSACTIVÉ par défaut (Settings → Integrations).
//
// À quoi il sert :
//   - Phase 3 : ton script de build prévient le pet qu'il a échoué → le pet panique ;
//       npm run build || curl.exe -s -X POST -H "X-Devpet-Token: <jeton>" http://127.0.0.1:47823/event/build-failed
//   - Phase 5 : servir l'overlay OBS (une "source navigateur" qui affiche le pet et tes stats).
//
// Sécurité — ce port ne doit être utilisable que par TOI, sur CETTE machine :
//   - écoute sur 127.0.0.1 uniquement (jamais sur le réseau) ;
//   - chaque requête doit porter le jeton secret (en-tête X-Devpet-Token, ou ?token= pour les
//     pages GET qu'OBS charge), comparé en temps constant ;
//   - en-tête Host vérifié (127.0.0.1 / localhost) : bloque le "DNS rebinding" ;
//   - les événements (POST) refusent toute requête qui vient d'une page web (en-tête Origin) et
//     exigent un en-tête personnalisé : un site web ouvert dans ton navigateur ne peut pas les
//     déclencher (le navigateur ferait une requête "preflight" à laquelle on ne répond pas).
// Aucun module Electron ici : testable directement.
import { timingSafeEqual } from 'node:crypto'
import { type IncomingMessage, type Server, type ServerResponse, createServer } from 'node:http'

export type ServerEvent = 'build-failed' | 'build-passed'
const EVENTS: readonly ServerEvent[] = ['build-failed', 'build-passed']

/** Route GET supplémentaire (Phase 5 : overlay OBS). Renvoie false si elle ne gère pas ce chemin. */
export type GetRoute = (path: string, res: ServerResponse) => boolean

export interface LocalServerOptions {
  port: number
  token: string
  onEvent(event: ServerEvent): void
  getRoutes?: GetRoute[]
}

function sameSecret(a: string, b: string): boolean {
  const ba = Buffer.from(a)
  const bb = Buffer.from(b)
  return ba.length === bb.length && timingSafeEqual(ba, bb)
}

function send(res: ServerResponse, status: number, body = ''): void {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  })
  res.end(body)
}

export class LocalServer {
  private server: Server | null = null

  constructor(private readonly options: LocalServerOptions) {}

  /** Démarre l'écoute. Rejette avec un message clair si le port est pris. */
  start(): Promise<void> {
    const server = createServer((req, res) => this.handle(req, res))
    // Pas de connexions qui traînent (OBS garde parfois des sockets ouvertes).
    server.keepAliveTimeout = 5_000
    server.requestTimeout = 10_000
    return new Promise((resolve, reject) => {
      server.once('error', (err: NodeJS.ErrnoException) => {
        reject(
          new Error(
            err.code === 'EADDRINUSE'
              ? `Port ${this.options.port} is already in use — pick another one in Settings.`
              : `Local server error: ${err.message}`
          )
        )
      })
      server.listen(this.options.port, '127.0.0.1', () => {
        this.server = server
        resolve()
      })
    })
  }

  stop(): Promise<void> {
    const server = this.server
    this.server = null
    if (!server) return Promise.resolve()
    return new Promise((resolve) => {
      server.close(() => resolve())
      server.closeAllConnections()
    })
  }

  /** Port réellement écouté (utile avec port 0 dans les tests). */
  get port(): number {
    const addr = this.server?.address()
    return typeof addr === 'object' && addr ? addr.port : this.options.port
  }

  private handle(req: IncomingMessage, res: ServerResponse): void {
    const host = (req.headers.host ?? '').replace(/:\d+$/, '')
    if (host !== '127.0.0.1' && host !== 'localhost') return send(res, 403, 'Forbidden host')

    const url = new URL(req.url ?? '/', 'http://127.0.0.1')

    if (req.method === 'POST' && url.pathname.startsWith('/event/')) {
      // Une page web ajoute toujours Origin : on refuse (seuls les scripts/terminal sont admis).
      if (req.headers.origin !== undefined) return send(res, 403, 'Forbidden origin')
      const token = req.headers['x-devpet-token']
      if (typeof token !== 'string' || !sameSecret(token, this.options.token)) return send(res, 401, 'Bad token')
      const event = url.pathname.slice('/event/'.length) as ServerEvent
      if (!EVENTS.includes(event)) return send(res, 404, `Unknown event. Known: ${EVENTS.join(', ')}`)
      req.resume() // on ignore le corps éventuel
      this.options.onEvent(event)
      return send(res, 204)
    }

    if (req.method === 'GET') {
      const token = url.searchParams.get('token') ?? req.headers['x-devpet-token']
      if (typeof token !== 'string' || !sameSecret(token, this.options.token)) return send(res, 401, 'Bad token')
      for (const route of this.options.getRoutes ?? []) if (route(url.pathname, res)) return
      return send(res, 404, 'Not found')
    }

    return send(res, 405, 'Method not allowed')
  }
}
