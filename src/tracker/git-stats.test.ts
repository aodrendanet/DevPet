// Test d'intégration : vrai git, dépôt temporaire.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GitRepo } from './git-stats'

let dir: string
const git = (...args: string[]): string => execFileSync('git', args, { cwd: dir, encoding: 'utf8' })
const lines = (n: number, tag = 'v'): string => Array.from({ length: n }, (_, i) => `const ${tag}${i} = ${i}`).join('\n') + '\n'

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'devpet-git-'))
  git('init', '-q')
  git('config', 'user.email', 'me@example.invalid')
  git('config', 'user.name', 'me')
  git('config', 'core.autocrlf', 'false')
  writeFileSync(join(dir, 'a.ts'), lines(10))
  git('add', '.')
  git('commit', '-qm', 'init')
})

afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('GitRepo', () => {
  it('ignore un dossier qui n’est pas un dépôt', async () => {
    expect(await GitRepo.open(tmpdir())).toBeNull()
  })

  it('compte les lignes modifiées ET celles des nouveaux fichiers, une seule fois', async () => {
    writeFileSync(join(dir, 'a.ts'), lines(10) + lines(3, 'w')) // travail fait avant l'ouverture
    const repo = (await GitRepo.open(dir))!
    expect(repo).not.toBeNull()
    expect(await repo.linesDelta()).toMatchObject({ added: 0, removed: 0 }) // base = l'existant

    writeFileSync(join(dir, 'a.ts'), lines(10) + lines(5, 'w')) // +2
    writeFileSync(join(dir, 'b.ts'), lines(20)) // nouveau fichier : +20
    writeFileSync(join(dir, 'notes.bin'), 'x\n'.repeat(50)) // pas du code
    expect(await repo.linesDelta()).toMatchObject({ added: 22, removed: 0 })
    expect(await repo.linesDelta()).toMatchObject({ added: 0, removed: 0 }) // rien de neuf

    git('add', '.')
    git('commit', '-qm', 'work')
    expect(await repo.linesDelta()).toMatchObject({ added: 0, removed: 0 }) // le commit ne recompte pas
  })

  it('ne compte que les commits postérieurs au curseur', async () => {
    const repo = (await GitRepo.open(dir))!
    const before = Date.now() - 1000
    writeFileSync(join(dir, 'c.ts'), lines(2))
    git('add', '.')
    git('commit', '-qm', 'c')
    const { count, newestMs } = await repo.newCommits(before)
    expect(count).toBe(1)
    expect(newestMs).toBeGreaterThan(before)
    expect((await repo.newCommits(newestMs)).count).toBe(0)
  })
})
