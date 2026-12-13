// Une sauvegarde de fichier compte-t-elle comme "progrès" ? Module PUR.
//
//  - 'not-code'      : pas un fichier de code reconnu (image, lockfile, .meta…) ;
//  - 'not-in-editor' : aucune app de code au premier plan dans la dernière minute → c'est un
//                      outil (build, générateur, git checkout…) qui écrit, pas toi ;
//  - 'duplicate'     : même fichier déjà compté il y a moins de 10 s (les éditeurs écrivent
//                      parfois 2-3 fois par sauvegarde, et l'auto-save peut s'emballer) ;
//  - 'counted'       : oui.
import { languageOf } from './languages'

export type SaveVerdict = 'counted' | 'duplicate' | 'not-in-editor' | 'not-code'

export const SAVE_RULES = {
  dedupeMs: 10_000,
  editorWindowMs: 60_000
} as const

export class SaveFilter {
  /** Chemin → instant où sa dernière sauvegarde a été comptée (en mémoire seulement). */
  private readonly lastCounted = new Map<string, number>()

  constructor(private readonly rules = SAVE_RULES) {}

  judge(filePath: string, t: number, lastCodeForegroundAt: number): SaveVerdict {
    if (languageOf(filePath) === null) return 'not-code'
    if (t - lastCodeForegroundAt > this.rules.editorWindowMs) return 'not-in-editor'
    const last = this.lastCounted.get(filePath)
    if (last !== undefined && t - last < this.rules.dedupeMs) return 'duplicate'
    this.lastCounted.set(filePath, t)
    this.prune(t)
    return 'counted'
  }

  /** Garde la Map petite sur une longue journée (pas de fuite mémoire). */
  private prune(t: number): void {
    if (this.lastCounted.size < 500) return
    for (const [path, at] of this.lastCounted) {
      if (t - at >= this.rules.dedupeMs) this.lastCounted.delete(path)
    }
  }
}
