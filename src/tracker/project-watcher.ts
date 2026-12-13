// Surveillance des dossiers de projet (process main uniquement).
//
// `fs.watch` en mode RÉCURSIF : sous Windows et macOS, c'est natif (ReadDirectoryChangesW /
// FSEvents) → UN SEUL handle par dossier suivi, quelle que soit la taille du projet. (Chokidar,
// lui, ouvre un watcher par sous-dossier : des milliers sur un projet Unity.)
//
// Ce module ne fait que signaler "ce fichier de code vient d'être écrit". Savoir si ça compte
// comme une sauvegarde (éditeur au premier plan, doublons…) est le rôle de SaveFilter.
import { type FSWatcher, watch } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { isIgnoredPath, languageOf } from './languages'

/** Un fichier dont la date de modification a plus que ça n'est pas une écriture "fraîche". */
const FRESH_WRITE_MS = 5_000

export class ProjectWatcher {
  private watchers = new Map<string, FSWatcher>()

  constructor(
    private readonly onFileWritten: (absolutePath: string, folder: string) => void,
    private readonly onError: (folder: string, message: string) => void
  ) {}

  /** Remplace la liste des dossiers suivis. */
  setFolders(folders: readonly string[]): void {
    for (const [folder, w] of this.watchers) {
      if (!folders.includes(folder)) {
        w.close()
        this.watchers.delete(folder)
      }
    }
    for (const folder of folders) {
      if (this.watchers.has(folder)) continue
      try {
        // persistent: false → ne retient pas l'app ouverte à la fermeture.
        const w = watch(folder, { recursive: true, persistent: false }, (_event, filename) => {
          if (filename) this.onChange(folder, filename.toString())
        })
        w.on('error', (err) => {
          this.onError(folder, err.message)
          w.close()
          this.watchers.delete(folder)
        })
        this.watchers.set(folder, w)
      } catch (err) {
        this.onError(folder, err instanceof Error ? err.message : String(err))
      }
    }
  }

  close(): void {
    for (const w of this.watchers.values()) w.close()
    this.watchers.clear()
  }

  private onChange(folder: string, relativePath: string): void {
    // Filtrage bon marché AVANT tout accès disque : Unity/Godot génèrent des rafales d'événements.
    if (isIgnoredPath(relativePath) || languageOf(relativePath) === null) return
    const abs = join(folder, relativePath)
    // 'rename' couvre aussi suppressions et renommages : on ne garde que les fichiers qui
    // existent ET viennent d'être modifiés.
    stat(abs)
      .then((st) => {
        if (st.isFile() && Date.now() - st.mtimeMs < FRESH_WRITE_MS) this.onFileWritten(abs, folder)
      })
      .catch(() => undefined)
  }
}
