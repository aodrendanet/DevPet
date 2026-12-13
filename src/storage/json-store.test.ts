import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { JsonStore } from './json-store'

interface Data {
  n: number
}
const normalize = (raw: unknown): Data =>
  typeof raw === 'object' && raw !== null && typeof (raw as Data).n === 'number' ? { n: (raw as Data).n } : { n: 0 }

let dir: string
let file: string

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'devpet-store-'))
  file = join(dir, 'sub', 'data.json')
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('JsonStore', () => {
  it('renvoie les valeurs par défaut si le fichier n’existe pas', async () => {
    expect(await new JsonStore(file, normalize).load()).toEqual({ n: 0 })
  })

  it('écrit puis relit (et crée le dossier parent)', async () => {
    const store = new JsonStore(file, normalize)
    store.save({ n: 7 })
    await store.flush()
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ n: 7 })
    expect(await new JsonStore(file, normalize).load()).toEqual({ n: 7 })
  })

  it('regroupe les sauvegardes rapprochées : seule la dernière valeur est écrite', async () => {
    const store = new JsonStore(file, normalize, 10_000)
    store.save({ n: 1 })
    store.save({ n: 2 })
    store.save({ n: 3 })
    await store.flush()
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ n: 3 })
  })

  it('ne laisse pas de fichier .tmp derrière lui', async () => {
    const store = new JsonStore(file, normalize)
    store.save({ n: 1 })
    await store.flush()
    expect(await readdir(join(dir, 'sub'))).toEqual(['data.json'])
  })

  it('met de côté un fichier corrompu et repart des valeurs par défaut', async () => {
    const store = new JsonStore(file, normalize)
    store.save({ n: 1 })
    await store.flush()
    await writeFile(file, '{ "n": 4', 'utf8') // JSON tronqué
    expect(await store.load()).toEqual({ n: 0 })
    const files = await readdir(join(dir, 'sub'))
    expect(files.some((f) => f.startsWith('data.json.corrupt-'))).toBe(true)
  })

  it('flushSync écrit immédiatement', async () => {
    const store = new JsonStore(file, normalize, 10_000)
    store.save({ n: 9 })
    store.flushSync()
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ n: 9 })
  })
})
