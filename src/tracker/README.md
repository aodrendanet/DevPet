# tracker/ — Phase 2

Détection du « vrai » temps de code, côté process **main** (modules natifs Node).

- `uiohook-napi` : compte les événements clavier/souris globaux (**jamais** les touches elles-mêmes).
- `get-windows` : app/fenêtre au premier plan → est-ce une app de code configurée ?
- Heartbeats : une session compte si app de code au premier plan **et** activité < 2 min.
- `chokidar` + `simple-git` : sauvegardes, lignes modifiées, commits dans les dossiers suivis.
- Anti-triche : plafond horaire, touche maintenue, rythme trop régulier, le progrès réel pèse plus que le temps brut.

La logique (heartbeats, anti-triche) sera écrite en fonctions pures, testées avec Vitest.
Le drapeau `trackingPaused` de la config (menu du tray) existe déjà.
