// Lignes modifiées, d'après `git diff --numstat HEAD`. Module PUR.
//
// `git diff --numstat HEAD` liste, pour chaque fichier modifié depuis le dernier commit :
//     <ajoutées>\t<supprimées>\t<chemin>        ("-\t-\t…" pour un fichier binaire)
// C'est un INSTANTANÉ "travail en cours vs dernier commit". Pour savoir combien de lignes tu as
// touchées depuis la dernière mesure, on compare deux instantanés et on n'additionne que ce qui
// a AUGMENTÉ. Après un commit, l'instantané retombe à zéro : la baisse est ignorée et sert de
// nouvelle base. Limite assumée : réécrire une ligne déjà modifiée ne compte pas deux fois.
import { languageOf } from './languages'

export interface FileLines {
  added: number
  removed: number
}

export type Numstat = Map<string, FileLines>

/** Parse la sortie de `git diff --numstat`. Ne garde que les fichiers de code reconnus. */
export function parseNumstat(output: string): Numstat {
  const result: Numstat = new Map()
  for (const line of output.split(/\r?\n/)) {
    const m = /^(\d+|-)\t(\d+|-)\t(.+)$/.exec(line)
    if (!m || m[1] === '-' || m[2] === '-') continue // ligne vide ou fichier binaire
    const path = renamedTarget(m[3])
    if (languageOf(path) === null) continue // lockfiles, JSON générés, assets… ne comptent pas
    result.set(path, { added: Number(m[1]), removed: Number(m[2]) })
  }
  return result
}

/** Renommage : "src/{old => new}/a.ts" ou "old.ts => new.ts" → chemin de destination. */
function renamedTarget(path: string): string {
  const braces = /^(.*)\{(.*) => (.*)\}(.*)$/.exec(path)
  if (braces) return (braces[1] + braces[3] + braces[4]).replace(/\/\//g, '/')
  const arrow = path.split(' => ')
  return arrow.length === 2 ? arrow[1] : path
}

export interface LinesDelta {
  added: number
  removed: number
  /** Langage du fichier le plus modifié dans ce delta (pour attribuer le temps). */
  topLanguage: string | null
}

/** Lignes ajoutées/supprimées entre deux instantanés (seulement les augmentations). */
export function numstatDelta(prev: Numstat, next: Numstat): LinesDelta {
  let added = 0
  let removed = 0
  let topLanguage: string | null = null
  let topChange = 0
  for (const [path, now] of next) {
    const before = prev.get(path) ?? { added: 0, removed: 0 }
    const a = Math.max(0, now.added - before.added)
    const r = Math.max(0, now.removed - before.removed)
    added += a
    removed += r
    if (a + r > topChange) {
      topChange = a + r
      topLanguage = languageOf(path)
    }
  }
  return { added, removed, topLanguage }
}
