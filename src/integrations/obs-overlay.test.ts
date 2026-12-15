import { request } from 'node:http'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { LocalServer } from './local-server'
import { type ObsState, obsAnimation, obsRoutes } from './obs-overlay'

const TOKEN = 'cd'.repeat(16)

function get(port: number, path: string): Promise<{ status: number; headers: Record<string, unknown>; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, method: 'GET', path }, (res) => {
      let body = ''
      res.on('data', (c) => (body += c))
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }))
    })
    req.on('error', reject)
    req.end()
  })
}

const state: ObsState = {
  animation: 'type',
  appearanceKey: '3:crown',
  coding: true,
  language: 'TypeScript',
  todaySeconds: 3720,
  commits: 2,
  linesAdded: 40,
  linesRemoved: 3,
  streak: 5,
  level: 6,
  stageName: 'Bloom',
  petName: 'Pixel'
}

describe('obsAnimation', () => {
  it("choisit l'animation selon l'humeur", () => {
    expect(obsAnimation('sleep', false)).toBe('sleep')
    expect(obsAnimation('sad', false)).toBe('sad')
    expect(obsAnimation('focus', false)).toBe('type')
    expect(obsAnimation('normal', true)).toBe('type')
    expect(obsAnimation('normal', false)).toBe('idle')
  })
})

describe('routes OBS', () => {
  let server: LocalServer
  let spriteCalls = 0

  beforeEach(async () => {
    spriteCalls = 0
    server = new LocalServer({
      port: 0,
      token: TOKEN,
      onEvent: () => {},
      getRoutes: obsRoutes({
        state: () => state,
        sprites: () => {
          spriteCalls++
          return { frameWidth: 32, frameHeight: 32, animations: {}, layers: ['data:image/png;base64,AA=='], aura: [], auraFps: 6 }
        }
      })
    })
    await server.start()
  })
  afterEach(() => server.stop())

  it('sert la page avec une CSP stricte et sans Referer', async () => {
    const r = await get(server.port, `/obs?token=${TOKEN}`)
    expect(r.status).toBe(200)
    expect(r.headers['content-type']).toContain('text/html')
    expect(r.headers['content-security-policy']).toContain("default-src 'none'")
    expect(r.headers['referrer-policy']).toBe('no-referrer')
    expect(r.body).toContain('/obs/state.json')
  })

  it("sert l'état et les sprites en JSON", async () => {
    const s = await get(server.port, `/obs/state.json?token=${TOKEN}`)
    expect(JSON.parse(s.body)).toEqual(state)
    const sp = await get(server.port, `/obs/sprites.json?token=${TOKEN}`)
    expect(JSON.parse(sp.body).layers).toHaveLength(1)
    expect(spriteCalls).toBe(1)
  })

  it('refuse sans le bon jeton', async () => {
    expect((await get(server.port, '/obs')).status).toBe(401)
    expect((await get(server.port, '/obs/state.json?token=nope')).status).toBe(401)
  })

  it('404 pour un chemin inconnu', async () => {
    expect((await get(server.port, `/obs/other?token=${TOKEN}`)).status).toBe(404)
  })
})
