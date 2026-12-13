# game/ — Phase 4

Économie et progression, côté process **main** (c'est la « source de vérité » : le renderer
affiche, il ne calcule jamais les gains).

Monnaie, XP et évolutions, séries de jours (streaks) et gel, boutique de cosmétiques,
succès, données de la fenêtre de stats.

Les cosmétiques sont des spritesheets sur la même grille que le corps du pet, dessinées
en calques par `src/pet/pet-renderer.ts` (tableau `layers`).
