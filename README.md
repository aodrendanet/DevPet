# Devpet

Un compagnon de bureau qui vit au-dessus de la barre des tâches et (bientôt) récompense le vrai temps de code.

## Lancer

```bash
npm install
npm run dev         # app en mode dev (rechargement à chaud du renderer)
npm test            # tests unitaires (Vitest) — sous Windows, toujours via npm test (voir scripts/vitest.mjs)
npm run typecheck   # vérification TypeScript (main / renderer / tests)
npm run build       # build de production dans out/
```

Prérequis : Node ≥ 22.12 (exigé par l'installeur d'Electron).

Debug de la fenêtre du pet : `DEVPET_DEVTOOLS=1 npm run dev` ouvre ses DevTools dans une fenêtre séparée
(la fenêtre du pet ne prend jamais le focus, donc pas de Ctrl+Shift+I). Les erreurs du renderer
sont aussi relayées dans le terminal.

## Comment le pet vit sur le bureau

Le pet a sa **propre petite fenêtre** transparente (à peine plus grande que lui), toujours au premier
plan, qui ne prend jamais le focus et que l'on déplace pour le faire bouger. Les clics traversent ses
zones transparentes ; elle ne devient cliquable que quand le curseur est sur un pixel opaque du pet.

Pourquoi pas un calque plein écran ? Mesuré sous Windows : une fenêtre transparente est recomposée
en entier à chaque frame. En plein écran (2560×1600), le pet qui marche coûtait ~26 % d'un cœur ;
avec la petite fenêtre et une marche par pas à 12 fps, ~2–3 % en mouvement et ~1–2 % au repos
(au repos, c'est l'animation de respiration qui coûte : plus son `fps` est bas, moins ça consomme).

## Remplacer le pet

1. Dessine une spritesheet PNG : **une ligne par animation**, frames de gauche à droite,
   le personnage **regarde vers la droite** (il est retourné automatiquement pour aller à gauche).
2. Remplace `assets/pets/default/spritesheet.png`.
3. Si la taille des frames, le nombre de frames, la vitesse ou l'ordre des lignes change,
   adapte `assets/pets/default/spritesheet.json` :

```json
{
  "frameWidth": 32,
  "frameHeight": 32,
  "animations": {
    "idle": { "row": 0, "frames": 4, "fps": 4, "loop": true },
    "walk": { "row": 1, "frames": 4, "fps": 8, "loop": true },
    "sit":  { "row": 2, "frames": 2, "fps": 2, "loop": true },
    "drag": { "row": 3, "frames": 2, "fps": 6, "loop": true },
    "fall": { "row": 4, "frames": 2, "fps": 8, "loop": true },
    "land": { "row": 5, "frames": 2, "fps": 8, "loop": false }
  }
}
```

Les 6 animations sont obligatoires ; une erreur dans le JSON est signalée en clair au démarrage.
Le hit-test (attraper le pet) se fait au pixel près sur l'alpha du PNG.
`npm run gen:sprites` régénère le placeholder (⚠ écrase le PNG et le JSON).

## Réglages

`config.json` dans le dossier userData d'Electron (`%APPDATA%\devpet\config.json` sous Windows) :

| Clé | Défaut | Rôle |
|---|---|---|
| `petVisible` | `true` | pet affiché |
| `trackingPaused` | `false` | pause du tracking (Phase 2) |
| `pet.scale` | `3` | taille du pixel art (1–8, entier) |
| `pet.walkSpeed` | `40` | vitesse de marche (px/s, 5–300) |

## Structure

```
src/
  main/      process Electron : fenêtres, tray, cycle de vie
  preload/   pont IPC sécurisé (contextIsolation + sandbox)
  renderer/  pages : overlay (le pet), stats
  pet/       logique pure (états, physique, animation, hit-test) + rendu canvas
  storage/   config + JSON atomique
  shared/    types et canaux IPC communs main/renderer
  tracker/   Phase 2 — détection d'activité
  game/      Phase 4 — monnaie, XP, succès, boutique
```
