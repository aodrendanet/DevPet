# game/

Règles de jeu **pures** (aucun import Electron ni DOM, tout est testé dans `*.test.ts`).
Elles tournent dans le process **main**, qui est la source de vérité : les fenêtres affichent,
elles ne calculent jamais les gains.

| Fichier | Rôle |
|---|---|
| `mood.ts` | humeur du pet à partir de l'état du tracker (Phase 3) |
| `progression.ts` | stades d'évolution (heures) et niveaux (XP) |
| `streak.ts` | série de jours : règlement jour par jour, gels, bonus quotidien |
| `achievements.ts` | catalogue des succès, totaux, détection des nouveaux |
| `shop.ts` | catalogue, achat, équipement, calques à dessiner |
| `game.ts` | `Game` : assemble le tout (`credit`, `update`, `buy`, `equip`, `view`) |

Le câblage (horloge, sauvegarde de `game.json`, notifications, IPC) est dans
`src/main/game-controller.ts`. Les cosmétiques sont des spritesheets sur la même grille que
le corps du pet, dessinées en calques par `src/pet/pet-renderer.ts`.
