// Teste le VRAI script supabase/schema.sql sur un Postgres local (PGlite), avec une imitation
// minimale de ce que fournit Supabase : schéma auth (users, uid()) et rôles anon/authenticated.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

const SCHEMA = readFileSync(resolve(import.meta.dirname, '../../supabase/schema.sql'), 'utf8')

const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
create schema auth;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create publication supabase_realtime;
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
`

const ALICE = '00000000-0000-0000-0000-00000000000a'
const BOB = '00000000-0000-0000-0000-00000000000b'
const CARL = '00000000-0000-0000-0000-00000000000c'

let db: PGlite

/** Exécute en tant que joueur connecté (ou anonyme si userId = null). */
async function as<T>(userId: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${userId ? 'authenticated' : 'anon'}`)
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? ''])
  try {
    return await fn()
  } finally {
    await db.exec('reset role')
  }
}

const signUp = (id: string, username: string | null): Promise<unknown> =>
  db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [
    id,
    `${id}@test`,
    username === null ? {} : { username }
  ])

/** Lundi de la semaine en cours (UTC), au format YYYY-MM-DD. */
async function thisMonday(): Promise<string> {
  const r = await db.query<{ d: string }>(`select to_char(date_trunc('week', now() at time zone 'utc'), 'YYYY-MM-DD') as d`)
  return r.rows[0]!.d
}

const push = (userId: string, values: Record<string, unknown>): Promise<unknown> => {
  const cols = Object.keys(values)
  const params = cols.map((_, i) => `$${i + 2}`)
  return db.query(
    `insert into public.stats (user_id, ${cols.join(', ')}) values ($1, ${params.join(', ')})
     on conflict (user_id) do update set ${cols.map((c) => `${c} = excluded.${c}`).join(', ')}`,
    [userId, ...Object.values(values)]
  )
}

/** Recule la date de dernière mise à jour (fixture, sans passer par le trigger). */
async function ageRow(userId: string, interval: string): Promise<void> {
  await db.exec(`set session_replication_role = replica`)
  await db.query(`update public.stats set updated_at = now() - $2::interval where user_id = $1`, [userId, interval])
  await db.exec(`set session_replication_role = origin`)
}

const row = async (userId: string): Promise<Record<string, unknown>> =>
  (await db.query<Record<string, unknown>>(`select * from public.stats where user_id = $1`, [userId])).rows[0]!

// Une seule base par fichier (démarrer PGlite prend ~1 s) ; vidée avant chaque test.
beforeAll(async () => {
  db = new PGlite()
  await db.exec(SUPABASE_STUB)
  await db.exec(SCHEMA)
})
beforeEach(async () => {
  await db.exec('truncate auth.users cascade')
})

describe('schema.sql', () => {
  it('est relançable (mise à jour du schéma sans erreur)', async () => {
    await expect(db.exec(SCHEMA)).resolves.toBeDefined()
  })

  it("crée le profil à l'inscription avec le pseudo ; refuse un pseudo pris ou invalide", async () => {
    await signUp(ALICE, 'Alice_42')
    expect((await db.query(`select username from public.profiles`)).rows).toEqual([{ username: 'Alice_42' }])
    await expect(signUp(BOB, 'alice_42')).rejects.toThrow() // même pseudo, autre casse
    await expect(signUp(BOB, 'a b')).rejects.toThrow()
    await expect(signUp(BOB, null)).rejects.toThrow()
  })

  it('username_available marche sans compte', async () => {
    await signUp(ALICE, 'alice')
    const check = (name: string): Promise<boolean> =>
      as(null, async () => (await db.query<{ ok: boolean }>(`select public.username_available($1) as ok`, [name])).rows[0]!.ok)
    expect(await check('ALICE')).toBe(false)
    expect(await check('bob')).toBe(true)
    expect(await check('x')).toBe(false)
  })

  it("un joueur n'écrit que sa ligne ; les anonymes ne voient rien", async () => {
    await signUp(ALICE, 'alice')
    await signUp(BOB, 'bob')
    const week = await thisMonday()
    await as(ALICE, () => push(ALICE, { week_key: week, week_seconds: 60 }))
    await expect(as(ALICE, () => push(BOB, { week_key: week, week_seconds: 60 }))).rejects.toThrow(/row-level security/)
    await as(BOB, () => push(BOB, { week_key: week }))
    // Alice ne peut pas modifier la ligne de Bob (0 ligne touchée, pas d'erreur).
    await as(ALICE, () => db.query(`update public.stats set week_seconds = 1 where user_id = $1`, [BOB]))
    expect((await row(BOB)).week_seconds).toBe(0)
    // Sans amitié, chacun ne voit que sa ligne ; les anonymes rien.
    expect((await as(BOB, () => db.query(`select * from public.stats`))).rows).toHaveLength(1)
    await expect(as(null, () => db.query(`select * from public.stats`))).rejects.toThrow(/permission denied/)
    await expect(as(null, () => db.query(`select * from public.profiles`))).rejects.toThrow(/permission denied/)
  })

  it('anti-triche : le temps ne monte pas plus vite que l’horloge', async () => {
    await signUp(ALICE, 'alice')
    const week = await thisMonday()
    await as(ALICE, () => push(ALICE, { week_key: week, week_seconds: 100 }))
    // Juste après : +10 h demandées → seulement +5 min de marge accordées.
    await as(ALICE, () => push(ALICE, { week_key: week, week_seconds: 100 + 36_000 }))
    expect((await row(ALICE)).week_seconds).toBeLessThanOrEqual(100 + 301)
    // 15 min plus tard : +15 min passent.
    await ageRow(ALICE, '15 minutes')
    const before = (await row(ALICE)).week_seconds as number
    await as(ALICE, () => push(ALICE, { week_key: week, week_seconds: before + 900 }))
    expect((await row(ALICE)).week_seconds).toBe(before + 900)
  })

  it('bornes : semaine future refusée, valeurs ramenées dans les limites, auteur imposé', async () => {
    await signUp(ALICE, 'alice')
    await signUp(BOB, 'bob')
    const week = await thisMonday()
    await expect(as(ALICE, () => push(ALICE, { week_key: '2999-01-04' }))).rejects.toThrow()
    await expect(as(ALICE, () => push(ALICE, { week_key: week, cosmetics: ['<script>'] }))).rejects.toThrow()
    await as(ALICE, () => push(ALICE, { week_key: week, stage: 9, level: -3, cosmetics: ['a', 'b', 'c', 'd', 'e', 'f'] }))
    const r = await row(ALICE)
    expect(r.stage).toBe(4)
    expect(r.level).toBe(1)
    expect(r.cosmetics).toEqual(['a', 'b', 'c', 'd', 'e'])
    // Impossible de "donner" sa ligne à quelqu'un d'autre : le trigger garde l'auteur d'origine.
    await as(ALICE, () => db.query(`update public.stats set user_id = $1`, [BOB]))
    expect((await db.query(`select user_id from public.stats`)).rows).toEqual([{ user_id: ALICE }])
  })

describe('amis', () => {
  const rpc = <T = unknown>(user: string, sql: string, params: unknown[] = []): Promise<T[]> =>
    as(user, async () => (await db.query<T>(sql, params)).rows)
  const send = (from: string, name: string): Promise<string> =>
    rpc<{ r: string }>(from, `select public.send_friend_request($1) as r`, [name]).then((r) => r[0]!.r)
  const list = (user: string) =>
    rpc<{ username: string; status: string; outgoing: boolean }>(user, `select username, status, outgoing from public.list_friends()`)
  const visibleStats = (user: string) =>
    rpc<{ user_id: string }>(user, `select user_id from public.stats order by user_id`).then((r) => r.map((x) => x.user_id))

  beforeEach(async () => {
    await signUp(ALICE, 'alice')
    await signUp(BOB, 'bob')
    await signUp(CARL, 'carl')
    const week = await thisMonday()
    for (const id of [ALICE, BOB, CARL]) await as(id, () => push(id, { week_key: week, week_seconds: 10 }))
  })

  it('demande → acceptation : les deux se voient dans le classement, pas les autres', async () => {
    expect(await send(ALICE, 'BOB')).toBe('sent')
    expect(await list(ALICE)).toEqual([{ username: 'bob', status: 'pending', outgoing: true }])
    expect(await list(BOB)).toEqual([{ username: 'alice', status: 'pending', outgoing: false }])
    // En attente : toujours pas visible.
    expect(await visibleStats(ALICE)).toEqual([ALICE])
    await rpc(BOB, `select public.respond_friend_request($1, true)`, [ALICE])
    expect(await visibleStats(ALICE)).toEqual([ALICE, BOB])
    expect(await visibleStats(BOB)).toEqual([ALICE, BOB])
    expect(await visibleStats(CARL)).toEqual([CARL])
    // Le pseudo de l'ami est lisible (pour le classement), pas celui d'un inconnu.
    expect((await rpc<{ username: string }>(ALICE, `select username from public.profiles order by username`)).map((r) => r.username)).toEqual(['alice', 'bob'])
  })

  it('refuser, annuler, retirer', async () => {
    await send(ALICE, 'bob')
    await rpc(BOB, `select public.respond_friend_request($1, false)`, [ALICE])
    expect(await list(ALICE)).toEqual([])
    await send(ALICE, 'bob')
    await rpc(ALICE, `select public.remove_friend($1)`, [BOB]) // annuler sa demande
    expect(await list(BOB)).toEqual([])
    await send(ALICE, 'bob')
    await rpc(BOB, `select public.respond_friend_request($1, true)`, [ALICE])
    await rpc(BOB, `select public.remove_friend($1)`, [ALICE]) // retirer un ami
    expect(await visibleStats(ALICE)).toEqual([ALICE])
  })

  it('demandes croisées = amis ; erreurs claires', async () => {
    await send(ALICE, 'bob')
    expect(await send(BOB, 'alice')).toBe('accepted')
    expect(await list(ALICE)).toEqual([{ username: 'bob', status: 'accepted', outgoing: true }])
    await expect(send(ALICE, 'bob')).rejects.toThrow(/already friends/)
    await expect(send(ALICE, 'nobody')).rejects.toThrow(/No player named "nobody"/)
    await expect(send(ALICE, 'alice')).rejects.toThrow(/That's you/)
    await send(ALICE, 'carl')
    await expect(send(ALICE, 'carl')).rejects.toThrow(/already sent/)
  })

  it("on ne peut ni accepter à la place de l'autre, ni écrire les amitiés directement", async () => {
    await send(ALICE, 'bob')
    // Alice tente d'accepter sa propre demande.
    await expect(rpc(ALICE, `select public.respond_friend_request($1, true)`, [BOB])).rejects.toThrow(/no longer exists/)
    await expect(
      rpc(CARL, `insert into public.friendships (requester, addressee, status) values ($1, $2, 'accepted')`, [CARL, ALICE])
    ).rejects.toThrow(/permission denied/)
    await expect(rpc(ALICE, `update public.friendships set status = 'accepted'`)).rejects.toThrow(/permission denied/)
    // Carl ne voit pas les amitiés des autres.
    expect(await rpc(CARL, `select * from public.friendships`)).toEqual([])
    // Les anonymes n'ont accès à rien.
    await expect(as(null, () => db.query(`select public.send_friend_request('bob')`))).rejects.toThrow(/permission denied/)
  })

  it('supprimer son compte efface aussi ses amitiés', async () => {
    await send(ALICE, 'bob')
    await rpc(BOB, `select public.respond_friend_request($1, true)`, [ALICE])
    await rpc(ALICE, `select public.delete_my_account()`)
    expect(await list(BOB)).toEqual([])
  })
})

describe('pièces et attentions', () => {
  const rpc = <T = unknown>(user: string | null, sql: string, params: unknown[] = []): Promise<T[]> =>
    as(user, async () => (await db.query<T>(sql, params)).rows)
  const ROOM = { wall: 'wall-teal', floor: 'floor-oak', items: [{ id: 'plant', x: 1, y: 2 }] }
  const saveRoom = (user: string, owner: string, layout: unknown): Promise<unknown> =>
    rpc(user, `insert into public.rooms (user_id, layout) values ($1, $2) on conflict (user_id) do update set layout = excluded.layout`, [owner, layout])
  const visible = (user: string): Promise<string[]> =>
    rpc<{ user_id: string }>(user, `select user_id from public.rooms order by user_id`).then((r) => r.map((x) => x.user_id))
  const give = (from: string, to: string, kind = 'coffee'): Promise<unknown> => rpc(from, `select public.send_treat($1, $2)`, [to, kind])

  beforeEach(async () => {
    await signUp(ALICE, 'alice')
    await signUp(BOB, 'bob')
    await signUp(CARL, 'carl')
    await rpc(ALICE, `select public.send_friend_request('bob')`)
    await rpc(BOB, `select public.respond_friend_request($1, true)`, [ALICE])
  })

  it('schema.sql contient les migrations 003 et 004, puis finit par la 005', () => {
    const read = (file: string): string => readFileSync(resolve(import.meta.dirname, '../../supabase/migrations', file), 'utf8').replaceAll('\r\n', '\n')
    const schema = SCHEMA.replaceAll('\r\n', '\n')
    expect(schema.includes(read('003-rooms.sql').trimEnd())).toBe(true)
    expect(schema.includes(read('004-cards.sql').trimEnd())).toBe(true)
    expect(schema.trimEnd().endsWith(read('005-throws.sql').trimEnd())).toBe(true)
  })

  it('un profil se voit entre amis acceptés seulement, et ne se modifie que par son propriétaire', async () => {
    const save = (user: string | null, owner: string, card: unknown): Promise<unknown> =>
      rpc(user, `insert into public.cards (user_id, card) values ($1, $2) on conflict (user_id) do update set card = excluded.card`, [owner, card])
    const seen = (user: string): Promise<unknown[]> => rpc(user, `select user_id, card from public.cards order by user_id`)
    await save(ALICE, ALICE, { petName: 'Pixel' })
    await save(ALICE, ALICE, { petName: 'Comet' })
    expect(await seen(ALICE)).toEqual([{ user_id: ALICE, card: { petName: 'Comet' } }])
    expect(await seen(BOB)).toHaveLength(1)
    expect(await seen(CARL)).toEqual([])
    await expect(save(BOB, ALICE, { petName: 'Hacked' })).rejects.toThrow()
    await expect(save(null, ALICE, {})).rejects.toThrow(/permission denied/)
    await expect(save(BOB, BOB, { petName: 'x'.repeat(4000) })).rejects.toThrow(/check constraint/)
    await expect(save(BOB, BOB, '[]')).rejects.toThrow(/check constraint/)
    await expect(rpc(ALICE, `delete from public.cards`)).rejects.toThrow(/permission denied/)
    // Une amitié retirée coupe l'accès, un compte supprimé efface la carte.
    await rpc(BOB, `select public.remove_friend($1)`, [ALICE])
    expect(await seen(BOB)).toEqual([])
    await rpc(ALICE, `select public.delete_my_account()`)
    expect((await db.query(`select * from public.cards`)).rows).toEqual([])
  })

  it('la migration 004 peut être relancée, même sans les pièces', async () => {
    await db.exec(readFileSync(resolve(import.meta.dirname, '../../supabase/migrations/004-cards.sql'), 'utf8'))
  })

  it('une pièce se voit entre amis acceptés seulement, et ne se modifie que par son propriétaire', async () => {
    await saveRoom(ALICE, ALICE, ROOM)
    expect(await visible(BOB)).toEqual([ALICE])
    expect(await visible(CARL)).toEqual([])
    await expect(rpc(null, `select * from public.rooms`)).rejects.toThrow(/permission denied/)
    await expect(saveRoom(BOB, CARL, ROOM)).rejects.toThrow(/row-level security/)
    await rpc(BOB, `update public.rooms set layout = '{}'`)
    await rpc(BOB, `delete from public.rooms`)
    expect((await db.query(`select layout from public.rooms`)).rows).toEqual([{ layout: ROOM }])
    await rpc(ALICE, `delete from public.rooms where user_id = $1`, [ALICE])
    expect(await visible(BOB)).toEqual([])
  })

  it('refuse un plan énorme ou qui n’est pas un objet', async () => {
    await expect(saveRoom(ALICE, ALICE, JSON.stringify([1, 2]))).rejects.toThrow()
    await expect(saveRoom(ALICE, ALICE, { wall: 'x'.repeat(9000) })).rejects.toThrow()
  })

  it('attentions : entre amis, types fixes, 5 par heure, lues par le destinataire seul', async () => {
    await give(ALICE, BOB)
    const inbox = (user: string) => rpc<{ username: string; kind: string }>(user, `select username, kind from public.list_treats()`)
    expect(await inbox(BOB)).toEqual([{ username: 'alice', kind: 'coffee' }])
    expect(await inbox(ALICE)).toEqual([])
    await expect(give(ALICE, CARL)).rejects.toThrow(/not friends/)
    await expect(give(ALICE, BOB, 'insult')).rejects.toThrow()
    for (let i = 0; i < 4; i++) await give(ALICE, BOB, 'star')
    await expect(give(ALICE, BOB)).rejects.toThrow(/This pet is full/)
    await expect(rpc(BOB, `select * from public.treats`)).rejects.toThrow(/permission denied/)
    await expect(rpc(null, `select * from public.list_treats()`)).rejects.toThrow(/permission denied/)
  })
})

describe('lancer son pet', () => {
  const rpc = async <T = unknown>(user: string | null, sql: string, params: unknown[] = []): Promise<T[]> =>
    as(user, async () => (await db.query<T>(sql, params)).rows)
  const open = (user: string): Promise<unknown> => rpc(user, `insert into public.desks (user_id) values ($1)`, [user])
  const toss = async (from: string, to: string, side = 'right'): Promise<number> =>
    Number((await rpc<{ t: string }>(from, `select public.throw_pet($1, $2, 1200, -300, 0.5) as t`, [to, side]))[0]!.t)
  const land = async (host: string, owner: string, trip: number): Promise<boolean> =>
    (await rpc<{ ok: boolean }>(host, `select public.land_visit($1, $2) as ok`, [owner, trip]))[0]!.ok
  const list = (user: string) =>
    rpc<{ owner: string; username: string; state: string; side: string }>(user, `select * from public.list_visits()`)
  const age = (interval: string): Promise<unknown> =>
    db.query(`update public.visits set started_at = now() - $1::interval`, [interval])

  beforeEach(async () => {
    for (const [id, name] of [[ALICE, 'alice'], [BOB, 'bob'], [CARL, 'carl']] as const) await signUp(id, name)
    await db.query(`insert into public.friendships (requester, addressee, status) values ($1,$2,'accepted'), ($3,$2,'accepted')`, [ALICE, BOB, CARL])
  })

  it('aller, atterrissage, retour : chaque joueur voit le voyage qui le concerne', async () => {
    await open(BOB)
    const trip = await toss(ALICE, BOB)
    expect(await list(BOB)).toMatchObject([{ owner: ALICE, username: 'alice', state: 'flying', side: 'right' }])
    expect(await list(CARL)).toEqual([])
    expect(await land(CARL, ALICE, trip)).toBe(false) // pas chez lui
    expect(await land(BOB, ALICE, trip)).toBe(true)
    expect(await list(ALICE)).toMatchObject([{ username: 'bob', state: 'landed' }])
    // Seul l'hôte peut le relancer.
    const back = (user: string) => rpc(user, `select public.return_pet($1, $2, 'left', 900, 0, 0.2)`, [ALICE, trip])
    await back(CARL)
    expect((await list(ALICE))[0]!.state).toBe('landed')
    await back(BOB)
    expect(await list(ALICE)).toMatchObject([{ state: 'returning', side: 'left' }])
    await rpc(ALICE, `select public.recall_pet($1)`, [trip - 1]) // un ancien voyage : sans effet
    expect(await list(ALICE)).toHaveLength(1)
    await rpc(ALICE, `select public.recall_pet()`)
    expect(await list(ALICE)).toEqual([])
    expect(await land(BOB, ALICE, trip)).toBe(false) // rentré : trop tard
  })

  it('refuse sans amitié, sans accord, ou si la place est prise', async () => {
    await expect(toss(ALICE, BOB)).rejects.toThrow(/desk is closed/)
    await open(BOB)
    await open(CARL)
    await expect(toss(ALICE, CARL)).rejects.toThrow(/not friends/)
    await expect(toss(ALICE, BOB, 'up')).rejects.toThrow(/check constraint/)
    await toss(ALICE, BOB)
    await expect(toss(CARL, BOB)).rejects.toThrow(/already visiting/)
    await age('30 seconds') // jamais arrivé : la place se libère, et il est trop tard pour atterrir
    expect(await land(BOB, ALICE, 1)).toBe(false)
    await toss(CARL, BOB)
  })

  it('20 lancers par heure et par ami au plus', async () => {
    await open(BOB)
    for (let i = 0; i < 20; i++) expect(await toss(ALICE, BOB)).toBe(i + 1)
    await expect(toss(ALICE, BOB)).rejects.toThrow(/Too many throws/)
    await db.exec(`update public.throw_log set created_at = now() - interval '2 hours'`)
    await toss(ALICE, BOB)
  })

  it('rien à lire ni à écrire hors des fonctions', async () => {
    await open(BOB)
    await toss(ALICE, BOB)
    expect(await rpc(CARL, `select * from public.visits`)).toEqual([])
    expect(await rpc(BOB, `select * from public.visits`)).toHaveLength(1)
    for (const sql of [`update public.visits set state = 'home'`, `delete from public.visits`, `select * from public.throw_log`, `select public.are_friends('${ALICE}', '${BOB}')`])
      await expect(rpc(ALICE, sql)).rejects.toThrow(/permission denied/)
    await expect(rpc(null, `select * from public.list_visits()`)).rejects.toThrow(/permission denied/)
    await expect(rpc(ALICE, `insert into public.desks (user_id) values ($1)`, [CARL])).rejects.toThrow(/row-level security/)
    // Le bureau ouvert de Bob se voit entre amis seulement.
    expect(await rpc(CARL, `select user_id from public.desks`)).toEqual([{ user_id: BOB }])
    await rpc(BOB, `select public.remove_friend($1)`, [ALICE])
    expect(await rpc(ALICE, `select user_id from public.desks`)).toEqual([])
    expect(await list(ALICE)).toEqual([]) // amitié retirée : le pet rentre
  })

  it('la migration 005 peut être relancée, et publie les voyages en direct', async () => {
    await db.exec(readFileSync(resolve(import.meta.dirname, '../../supabase/migrations/005-throws.sql'), 'utf8'))
    expect((await db.query(`select tablename from pg_publication_tables where pubname = 'supabase_realtime'`)).rows).toEqual([{ tablename: 'visits' }])
  })
})

describe('compte', () => {
  it('delete_my_account efface le compte et ses données, et seulement le sien', async () => {
    await signUp(ALICE, 'alice')
    await signUp(BOB, 'bob')
    const week = await thisMonday()
    await as(ALICE, () => push(ALICE, { week_key: week }))
    await as(BOB, () => push(BOB, { week_key: week }))
    await expect(as(null, () => db.query(`select public.delete_my_account()`))).rejects.toThrow(/permission denied/)
    await as(ALICE, () => db.query(`select public.delete_my_account()`))
    expect((await db.query(`select id from auth.users`)).rows).toEqual([{ id: BOB }])
    expect((await db.query(`select user_id from public.stats`)).rows).toEqual([{ user_id: BOB }])
  })
})
})
