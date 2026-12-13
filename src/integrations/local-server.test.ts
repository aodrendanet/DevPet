import { request } from 'node:http'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { LocalServer, type ServerEvent } from './local-server'

const TOKEN = 'ab'.repeat(16)

function call(
  port: number,
  opts: { method?: string; path: string; headers?: Record<string, string> }
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request(
      { host: '127.0.0.1', port, method: opts.method ?? 'POST', path: opts.path, headers: opts.headers },
      (res) => {
        let body = ''
        res.on('data', (c) => (body += c))
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body }))
      }
    )
    req.on('error', reject)
    req.end()
  })
}

describe('LocalServer', () => {
  let server: LocalServer
  let events: ServerEvent[]

  beforeEach(async () => {
    events = []
    server = new LocalServer({
      port: 0,
      token: TOKEN,
      onEvent: (e) => events.push(e),
      getRoutes: [
        (path, res) => {
          if (path !== '/hello') return false
          res.end('hi')
          return true
        }
      ]
    })
    await server.start()
  })
  afterEach(() => server.stop())

  it('accepte un événement avec le bon jeton', async () => {
    const r = await call(server.port, { path: '/event/build-failed', headers: { 'X-Devpet-Token': TOKEN } })
    expect(r.status).toBe(204)
    expect(events).toEqual(['build-failed'])
  })

  it('refuse sans jeton ou avec un mauvais jeton', async () => {
    expect((await call(server.port, { path: '/event/build-failed' })).status).toBe(401)
    expect(
      (await call(server.port, { path: '/event/build-failed', headers: { 'X-Devpet-Token': 'cd'.repeat(16) } })).status
    ).toBe(401)
    expect(events).toEqual([])
  })

  it('refuse les requêtes venant d’une page web (Origin) même avec le jeton', async () => {
    const r = await call(server.port, {
      path: '/event/build-failed',
      headers: { 'X-Devpet-Token': TOKEN, Origin: 'https://evil.example' }
    })
    expect(r.status).toBe(403)
    expect(events).toEqual([])
  })

  it('refuse un Host étranger (DNS rebinding)', async () => {
    const r = await call(server.port, {
      path: '/event/build-failed',
      headers: { 'X-Devpet-Token': TOKEN, Host: 'evil.example' }
    })
    expect(r.status).toBe(403)
  })

  it('événement inconnu → 404 ; mauvaise méthode → 405', async () => {
    expect((await call(server.port, { path: '/event/nope', headers: { 'X-Devpet-Token': TOKEN } })).status).toBe(404)
    expect((await call(server.port, { method: 'PUT', path: '/event/build-failed' })).status).toBe(405)
  })

  it('routes GET : jeton en paramètre', async () => {
    expect((await call(server.port, { method: 'GET', path: '/hello' })).status).toBe(401)
    const ok = await call(server.port, { method: 'GET', path: `/hello?token=${TOKEN}` })
    expect(ok).toEqual({ status: 200, body: 'hi' })
    expect((await call(server.port, { method: 'GET', path: `/other?token=${TOKEN}` })).status).toBe(404)
  })

  it('port déjà pris : message clair', async () => {
    const other = new LocalServer({ port: server.port, token: TOKEN, onEvent: () => {} })
    await expect(other.start()).rejects.toThrow(/already in use/)
  })
})
