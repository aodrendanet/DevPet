// Statistiques git d'un dossier de projet (process main uniquement), via simple-git.
//
//  - Lignes : instantanés `git diff --numstat HEAD`, comparés entre eux (voir numstat.ts). Le
//    premier instantané, pris à l'ouverture, sert de base : le travail fait AVANT le lancement de
//    Devpet n'est pas compté. Les fichiers nouveaux (non suivis) sont ajoutés à l'instantané.
//  - Commits : seulement les TIENS (user.email du dépôt), hors merges, dont la date d'AUTEUR est
//    postérieure au dernier comptage. Un rebase/amend/cherry-pick garde la date d'auteur → pas
//    de double comptage.
// On ne lit jamais les messages de commit ; le contenu d'un fichier nouveau n'est lu que pour
// compter ses lignes.
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { type SimpleGit, simpleGit } from 'simple-git'
import { isIgnoredPath, languageOf } from './languages'
import { type LinesDelta, type Numstat, numstatDelta, parseNumstat } from './numstat'

const escapeRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export class GitRepo {
  private baseline: Numstat | null = null
  /** Les appels git d'un même dépôt passent l'un après l'autre. */
  private queue: Promise<unknown> = Promise.resolve()

  private constructor(
    private readonly git: SimpleGit,
    /** Racine du dépôt (clé du curseur de commits). */
    readonly root: string,
    private readonly authorEmail: string | null
  ) {}

  /** Ouvre le dépôt qui contient `folder`, ou null si ce n'est pas un dépôt git (ou git absent). */
  static async open(folder: string): Promise<GitRepo | null> {
    try {
      const git = simpleGit({ baseDir: folder, maxConcurrentProcesses: 1, timeout: { block: 15_000 } })
      const root = (await git.revparse(['--show-toplevel'])).trim()
      if (!root) return null
      const email = (await git.getConfig('user.email')).value
      const repo = new GitRepo(simpleGit({ baseDir: root, maxConcurrentProcesses: 1, timeout: { block: 15_000 } }), root, email)
      repo.baseline = await repo.snapshot()
      return repo
    } catch {
      return null
    }
  }

  private serial<T>(job: () => Promise<T>): Promise<T> {
    const next = this.queue.then(job, job)
    this.queue = next.catch(() => undefined)
    return next
  }

  private async snapshot(): Promise<Numstat> {
    let stats: Numstat
    try {
      stats = parseNumstat(await this.git.raw(['diff', '--numstat', 'HEAD']))
    } catch {
      // Dépôt sans aucun commit : HEAD n'existe pas encore.
      stats = parseNumstat(await this.git.raw(['diff', '--numstat']).catch(() => ''))
    }
    await this.addUntracked(stats)
    return stats
  }

  /**
   * Les fichiers NOUVEAUX (pas encore `git add`) n'apparaissent pas dans `git diff HEAD` : on
   * compte leurs lignes nous-mêmes (= ce que ferait git). Le contenu n'est ni gardé ni transmis.
   * Bornes : fichiers de code seulement, hors dossiers ignorés, 200 fichiers et 1 Mo max chacun.
   */
  private async addUntracked(stats: Numstat): Promise<void> {
    const out = await this.git.raw(['ls-files', '--others', '--exclude-standard', '-z']).catch(() => '')
    const files = out
      .split('\0')
      .filter((f) => f && !isIgnoredPath(f) && languageOf(f) !== null)
      .slice(0, 200)
    for (const file of files) {
      try {
        const abs = join(this.root, file)
        if ((await stat(abs)).size > 1_000_000) continue
        const text = await readFile(abs, 'utf8')
        const lines = text.length === 0 ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0)
        stats.set(file, { added: lines, removed: 0 })
      } catch {
        // supprimé entre-temps, illisible : ignoré
      }
    }
  }

  /** Lignes touchées depuis l'appel précédent. */
  linesDelta(): Promise<LinesDelta> {
    return this.serial(async () => {
      const next = await this.snapshot()
      const delta = numstatDelta(this.baseline ?? next, next)
      this.baseline = next
      return delta
    })
  }

  /**
   * Nombre de tes commits (hors merges) dont la date d'auteur est > `sinceMs`,
   * et la date d'auteur du plus récent (nouveau curseur).
   */
  newCommits(sinceMs: number): Promise<{ count: number; newestMs: number }> {
    return this.serial(async () => {
      const args = ['log', '--no-merges', `--since=@${Math.floor(sinceMs / 1000)}`, '--format=%at']
      if (this.authorEmail) args.push(`--author=<${escapeRegex(this.authorEmail)}>`)
      const out = await this.git.raw(args).catch(() => '')
      let count = 0
      let newestMs = sinceMs
      for (const line of out.split(/\r?\n/)) {
        const ms = Number(line.trim()) * 1000
        if (!(ms > sinceMs)) continue // --since est inclusif à la seconde : on refiltre
        count++
        newestMs = Math.max(newestMs, ms)
      }
      return { count, newestMs }
    })
  }
}
