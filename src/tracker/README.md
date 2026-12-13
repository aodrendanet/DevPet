# tracker/ — détection du vrai temps de code (process main)

Deux familles de modules :

**Règles pures** (aucun accès système, le temps est passé en paramètre, testées avec Vitest) :

| Module | Rôle |
|---|---|
| `session.ts` | heartbeat : app de code au premier plan + entrée récente → seconde validée |
| `input-filter.ts` | anti-triche des entrées : touche maintenue, rythme robotique |
| `save-filter.ts` | une écriture de fichier compte-t-elle comme sauvegarde ? |
| `numstat.ts` | parse `git diff --numstat`, delta entre deux instantanés |
| `progress.ts` | points de progrès + plafonds horaires |
| `activity-log.ts` | additionne tout dans la bonne journée (qui commence à 4 h, `day.ts`) |
| `app-matcher.ts`, `languages.ts` | apps de code, langages, dossiers ignorés |

**Collecteurs système** (fins, derrière des interfaces) :

| Module | Technique |
|---|---|
| `foreground.ts` | API Win32 via koffi : chemin de l'exe au premier plan (jamais le titre) |
| `input-monitor.ts` | uiohook-napi ; transforme chaque événement en `{ kind, t }`, jette les mouvements |
| `project-watcher.ts` | `fs.watch` récursif natif (1 handle par dossier) |
| `git-stats.ts` | simple-git : lignes, commits |

`tracker.ts` relie le tout. Il n'importe pas Electron : les collecteurs lui sont injectés, et
`tracker.test.ts` le pilote avec des faux et une horloge manuelle. `git-stats.test.ts` utilise un
vrai dépôt git temporaire.

Pour la couche jeu (Phase 4), le tracker publie `onCredit` (chaque gain de points) et
`onStatus` (l'état en direct, une fois par seconde).
