import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Launch, Person } from '@shared/travel'
import { CATCH_MS, STAY_CHECK_MS, STAY_MS, type TravelBackend, type TravelDeps, TravelService, type VisitRow } from './travel-service'

const LAUNCH: Launch = { side: 'right', speed: 1000, lift: -100, height: 0.5 }
const ALEX: Person = { userId: 'alex', username: 'alex' }
const NOVA: Person = { userId: 'nova', username: 'Nova' }

/** Serveur en mémoire, mêmes règles que 005-throws.sql ; `live` : le direct fonctionne. */
function fakeServer() {
  const desks = new Set<string>()
  const visits = new Map<string, { trip: number; host: string; state: VisitRow['state'] | 'home'; launch: Launch; at: number }>()
  const watchers = new Map<string, Set<() => void>>()
  const server = { live: true, down: false, missing: false, friends: true, desks, visits, watchers }
  const people = [ALEX, NOVA]
  const check = (): void => {
    if (server.down) throw new TypeError('fetch failed')
    if (server.missing) throw { code: 'PGRST202', message: 'not in the schema cache' }
  }
  const ring = (owner: string): void => {
    if (!server.live) return
    for (const id of [owner, visits.get(owner)!.host]) watchers.get(id)?.forEach((f) => queueMicrotask(f))
  }
  const backendFor = (me: string): TravelBackend => ({
    async setDesk(_id, open) {
      check()
      if (open) desks.add(me)
      else desks.delete(me)
    },
    async desks() {
      check()
      return people.filter((p) => p.userId !== me && desks.has(p.userId))
    },
    async throwPet(host, launch) {
      check()
      if (!desks.has(host)) throw new Error('This desk is closed.')
      const trip = (visits.get(me)?.trip ?? 0) + 1
      visits.set(me, { trip, host, state: 'flying', launch, at: Date.now() })
      ring(me)
      return trip
    },
    async land(owner, trip) {
      check()
      const v = visits.get(owner)
      if (v?.host !== me || v.trip !== trip || v.state !== 'flying') return false
      v.state = 'landed'
      v.at = Date.now()
      ring(owner)
      return true
    },
    async returnPet(owner, trip, launch) {
      check()
      const v = visits.get(owner)
      if (v?.host !== me || v.trip !== trip || v.state === 'home') return
      Object.assign(v, { state: 'returning', launch })
      ring(owner)
    },
    async recall(trip) {
      check()
      const v = visits.get(me)
      if (!v || v.state === 'home' || (trip !== null && v.trip !== trip)) return
      v.state = 'home'
      ring(me)
    },
    async visits() {
      check()
      return [...visits].flatMap(([owner, v]): VisitRow[] =>
        server.friends && v.state !== 'home' && (owner === me || v.host === me)
          ? [{ trip: v.trip, owner, host: v.host, username: people.find((p) => p.userId === (owner === me ? v.host : owner))!.username, state: v.state, launch: v.launch, age: (Date.now() - v.at) / 1000 }]
          : []
      )
    },
    async look(owner) {
      check()
      return { petName: `${owner}-pet`, stage: 2, cosmetics: ['cap'], aura: null, trail: null }
    },
    watch(id, onChange) {
      const set = watchers.get(id) ?? new Set()
      watchers.set(id, set.add(onChange))
      return () => void set.delete(onChange)
    }
  })
  return { ...server, server, backendFor }
}

function player(who: Person, backend: TravelBackend) {
  const log: string[] = []
  const settings = { deskOpen: false, target: null as Person | null }
  const p = {
    log,
    settings,
    receives: true,
    service: null as unknown as TravelService
  }
  const deps: TravelDeps = {
    backend,
    settings: {
      get deskOpen() {
        return settings.deskOpen
      },
      get target() {
        return settings.target
      },
      save: (patch) => void Object.assign(settings, patch)
    },
    canReceive: () => p.receives,
    petHome: (a, reason, username) => log.push(`home:${reason}:${a.from}:${username}`),
    petLanded: (username) => log.push(`landed:${username}`),
    visitorArrives: (v) => log.push(`visitor:${v.petName}:${v.arrival.from}`),
    visitorLeaves: (now) => log.push(`leaves:${now}`),
    onView: () => {}
  }
  p.service = new TravelService(deps)
  return Object.assign(p, { who })
}

describe('TravelService', () => {
  let srv: ReturnType<typeof fakeServer>
  let alex: ReturnType<typeof player>
  let nova: ReturnType<typeof player>
  const settle = (ms = 0): Promise<unknown> => vi.advanceTimersByTimeAsync(ms)

  beforeEach(async () => {
    vi.useFakeTimers()
    srv = fakeServer()
    alex = player(ALEX, srv.backendFor('alex'))
    nova = player(NOVA, srv.backendFor('nova'))
    nova.settings.deskOpen = true
    await nova.service.setUser(NOVA)
    await alex.service.setUser(ALEX)
    alex.service.setTarget('nova')
  })
  afterEach(() => {
    alex.service.stop()
    nova.service.stop()
    vi.useRealTimers()
  })

  it('lancé à droite, il entre par la gauche chez l’ami, qui le relance', async () => {
    expect(alex.service.armed).toBe(true)
    await alex.service.throwPet(LAUNCH)
    await settle()
    expect(nova.log).toEqual(['visitor:alex-pet:left'])
    expect(alex.log).toEqual(['landed:Nova'])
    expect(alex.service.view().away).toMatchObject({ username: 'Nova', landed: true })
    expect(alex.service.armed).toBe(false)
    nova.service.returnVisitor({ ...LAUNCH, side: 'left' })
    await settle()
    expect(nova.log.slice(1)).toEqual(['leaves:true'])
    expect(alex.log.slice(1)).toEqual(['home:returned:right:Nova'])
    expect(alex.service.armed).toBe(true)
    // Et on recommence : pas de confusion avec le premier voyage.
    await alex.service.throwPet(LAUNCH)
    await settle(STAY_CHECK_MS)
    expect(nova.log.slice(2)).toEqual(['visitor:alex-pet:left'])
  })

  it('marche même sans le direct pour le lanceur, par relecture', async () => {
    srv.server.live = false
    await alex.service.throwPet(LAUNCH)
    await nova.service.refresh()
    expect(alex.log).toEqual([])
    await settle(1300)
    expect(alex.log).toEqual(['landed:Nova'])
    nova.service.sendHome()
    await settle(STAY_CHECK_MS)
    expect(alex.log.slice(1)).toEqual(['home:returned:left:Nova'])
  })

  it('personne pour l’attraper : il revient par où il est parti, et n’apparaît plus chez l’ami', async () => {
    nova.receives = false
    await alex.service.throwPet(LAUNCH)
    await settle(CATCH_MS - 10)
    expect(alex.log).toEqual([])
    await settle(20)
    expect(alex.log).toEqual(['home:away:right:Nova'])
    nova.receives = true
    await nova.service.refresh()
    expect(nova.log).toEqual([])
  })

  it('refus ou panne du serveur : il rebondit tout de suite', async () => {
    srv.desks.delete('nova')
    await alex.service.throwPet(LAUNCH)
    expect(alex.log).toEqual(['home:refused:right:Nova'])
    srv.server.down = true
    await alex.service.throwPet(LAUNCH)
    expect(alex.log).toHaveLength(2)
    expect(alex.service.isAway).toBe(false)
  })

  it('rentre au bout de 10 minutes, ou quand on l’appelle', async () => {
    await alex.service.throwPet(LAUNCH)
    await settle(STAY_MS - 1000)
    expect(alex.log).toEqual(['landed:Nova'])
    await settle(2000)
    expect(alex.log.slice(1)).toEqual(['home:recalled:right:Nova'])
    expect(nova.log.slice(1)).toEqual(['leaves:false'])
    await alex.service.throwPet(LAUNCH)
    await settle()
    alex.service.callBack()
    await settle()
    expect(nova.log.slice(2)).toEqual(['visitor:alex-pet:left', 'leaves:false'])
  })

  it('rappelé pendant l’envoi : aucun pet en double', async () => {
    const sending = alex.service.throwPet(LAUNCH)
    alex.service.callBack()
    await sending
    await settle(STAY_CHECK_MS)
    expect(alex.log).toEqual(['home:recalled:right:Nova'])
    expect(srv.visits.get('alex')!.state).toBe('home')
    expect(nova.service.view().visitor).toBeNull()
  })

  it('fermer son bureau renvoie le visiteur ; plus d’amitié, il rentre aussi', async () => {
    await alex.service.throwPet(LAUNCH)
    await settle()
    expect(await nova.service.setDeskOpen(false)).toEqual({ ok: true })
    await settle()
    expect(nova.log.at(-1)).toBe('leaves:false')
    expect(alex.log.at(-1)).toBe('home:returned:left:Nova')
    await nova.service.setDeskOpen(true)
    await alex.service.throwPet(LAUNCH)
    await settle()
    srv.server.friends = false
    await settle(STAY_CHECK_MS)
    expect(alex.log.at(-1)).toBe('home:recalled:right:Nova')
    expect(nova.service.view().visitor).toBeNull()
  })

  it('l’hôte relance l’app pendant la visite : le visiteur réapparaît ; le lanceur, lui, récupère son pet', async () => {
    await alex.service.throwPet(LAUNCH)
    await settle()
    const nova2 = player(NOVA, srv.backendFor('nova'))
    nova2.settings.deskOpen = true
    await nova2.service.setUser(NOVA)
    expect(nova2.log).toEqual(['visitor:alex-pet:left'])
    const alex2 = player(ALEX, srv.backendFor('alex'))
    await alex2.service.setUser(ALEX)
    await settle()
    expect(nova2.log.slice(1)).toEqual(['leaves:false'])
    nova2.service.stop()
  })

  it('aucune connexion ouverte quand la fonction ne sert pas', async () => {
    const open = (id: string): number => srv.watchers.get(id)?.size ?? 0
    expect([open('nova'), open('alex')]).toEqual([1, 0])
    await alex.service.throwPet(LAUNCH)
    await settle()
    expect(open('alex')).toBe(1)
    alex.service.callBack()
    expect(open('alex')).toBe(0)
    await nova.service.setUser(null)
    expect(open('nova')).toBe(0)
    await settle()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('serveur sans la migration 005 : indisponible, sans rien casser', async () => {
    srv.server.missing = true
    const p = player(ALEX, srv.backendFor('alex'))
    await p.service.setUser(ALEX)
    expect(p.service.view().available).toBe(false)
    expect(p.service.armed).toBe(false)
    expect(await p.service.setDeskOpen(true)).toMatchObject({ ok: false, error: expect.stringContaining('005-throws.sql') })
    expect(p.settings.deskOpen).toBe(false)
  })
})
