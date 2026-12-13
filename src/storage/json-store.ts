// Persistance d'un objet JSON dans un fichier (côté main uniquement : utilise node:fs).
//
// Trois garanties :
//  1. Écriture ATOMIQUE : on écrit `fichier.tmp` puis on le renomme par-dessus l'original.
//     Un crash pendant l'écriture laisse au pire un .tmp orphelin, jamais un JSON tronqué.
//  2. Écritures REGROUPÉES (debounce) : 20 changements en une seconde = 1 seule écriture disque.
//  3. Fichier corrompu → on le met de côté (`.corrupt-<date>`) et on repart des valeurs par défaut,
//     plutôt que de planter ou d'écraser silencieusement les données de l'utilisateur.
import { promises as fs, renameSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export class JsonStore<T> {
  private pending: T | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  /** Chaîne des écritures en cours : garantit qu'elles se font dans l'ordre, une à la fois. */
  private writeChain: Promise<void> = Promise.resolve()

  constructor(
    private readonly filePath: string,
    /** Transforme le contenu brut lu (ou `undefined` si absent) en valeur valide. */
    private readonly normalize: (raw: unknown) => T,
    private readonly debounceMs = 500
  ) {}

  async load(): Promise<T> {
    let text: string
    try {
      text = await fs.readFile(this.filePath, 'utf8')
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return this.normalize(undefined)
      throw err
    }
    try {
      return this.normalize(JSON.parse(text))
    } catch {
      const backup = `${this.filePath}.corrupt-${Date.now()}`
      await fs.rename(this.filePath, backup).catch(() => undefined)
      console.warn(`[storage] ${this.filePath} illisible, sauvegardé sous ${backup}`)
      return this.normalize(undefined)
    }
  }

  /** Programme une sauvegarde (regroupée avec les suivantes pendant `debounceMs`). */
  save(value: T): void {
    this.pending = value
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.flush(), this.debounceMs)
  }

  /** Écrit immédiatement ce qui est en attente. */
  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    const value = this.pending
    this.pending = null
    if (value !== null) {
      const data = JSON.stringify(value, null, 2)
      this.writeChain = this.writeChain.then(() => writeAtomic(this.filePath, data)).catch((err) => {
        console.error('[storage] écriture échouée', err)
      })
    }
    await this.writeChain
  }

  /**
   * Version synchrone pour la fermeture de l'app (`before-quit`) : à ce moment-là on ne peut
   * pas compter sur la boucle d'événements pour finir une écriture asynchrone.
   */
  flushSync(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    if (this.pending === null) return
    const tmp = `${this.filePath}.tmp`
    mkdirSync(dirname(this.filePath), { recursive: true })
    writeFileSync(tmp, JSON.stringify(this.pending, null, 2), 'utf8')
    renameSync(tmp, this.filePath)
    this.pending = null
  }
}

async function writeAtomic(filePath: string, data: string): Promise<void> {
  await fs.mkdir(dirname(filePath), { recursive: true })
  const tmp = `${filePath}.tmp`
  await fs.writeFile(tmp, data, 'utf8')
  // Sous Windows, un antivirus ou l'indexeur peut verrouiller brièvement le fichier
  // (EPERM/EBUSY) : on réessaie quelques fois avant d'abandonner.
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rename(tmp, filePath)
      return
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code
      if (attempt >= 4 || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES')) throw err
      await new Promise((r) => setTimeout(r, 50 * (attempt + 1)))
    }
  }
}
