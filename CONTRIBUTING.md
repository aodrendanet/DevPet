# Participer à Devpet

*English speakers: code comments and docs are in French, the app itself is in English. Pull requests in English are welcome.*

## Proposer un changement

1. Sur GitHub, clique sur **Fork** pour avoir ta copie du projet, puis clone-la.
2. Il faut Windows et Node ≥ 22.12.

   ```bash
   npm install
   npm run dev
   ```

   Si Devpet est déjà installé chez toi, lance une instance à part, avec ses propres données. Sous
   PowerShell : `$env:DEVPET_USER_DATA = "C:\temp\devpet-test"; npm run dev`.
3. Crée une branche, fais ton changement, puis vérifie : `npm run typecheck` et `npm test`.
4. Pousse ta branche et ouvre une **pull request** vers `master`. Les tests se lancent tout seuls, puis
   le changement est relu. Pour une grosse idée, ouvre d'abord une *issue* pour en parler.

L'onglet Friends est vide en développement : c'est normal, il demande un serveur Supabase. Tu peux
créer le tien gratuitement ([supabase/README.md](supabase/README.md)). Tout le reste marche sans.

## Règles du projet

- **Vie privée** : on compte le *nombre* de frappes, jamais les touches. Pas de nom de fichier, de titre
  de fenêtre ni de message de commit. Toute donnée nouvelle envoyée au serveur doit être justifiée.
- **CPU presque nul au repos** : pas d'animation ni de minuterie qui tourne pour rien.
- **Interface en anglais, commentaires en français.**
- Les règles du jeu vont dans `src/game/` (code pur) avec leurs tests ; voir « Structure » dans le
  [README](README.md).
- Jouer ne doit jamais rapporter plus que coder.
- Une migration Supabase publiée ne se modifie plus : on en ajoute une nouvelle, et on la recopie à la
  fin de `supabase/schema.sql`.

En proposant un changement, tu acceptes qu'il soit publié sous la [licence MIT](LICENSE).

## Publier une version (propriétaire du dépôt)

Accepter une pull request n'envoie rien aux joueurs. Pour leur envoyer une mise à jour :

1. S'il y a une nouvelle migration Supabase, exécute-la d'abord. Elle ne doit rien casser pour les
   anciennes versions : tout le monde ne se met pas à jour le même jour.
2. Dans le projet, sur `master` à jour :

   ```bash
   npm version minor        # 0.2.0 → 0.3.0 ; "patch" pour un simple correctif
   git push --follow-tags
   ```

3. GitHub construit l'installeur (onglet **Actions**) et prépare une Release **en brouillon**.
4. Onglet **Releases** : installe l'exe et essaie-le, écris ce qui change, puis **Publish release**.

Chaque Devpet installé cherche une nouvelle version au démarrage puis toutes les 6 h, la télécharge, et
l'installe quand on quitte l'app ou quand on clique sur « Restart to update ».

**Si une version a un problème**, publie vite un correctif avec un numéro plus grand. Supprimer la Release
arrête les nouvelles installations, mais ne fait pas revenir ceux qui l'ont déjà.

### Réglages du dépôt (une seule fois)

- **Settings → Secrets and variables → Actions** : secrets `MAIN_VITE_SUPABASE_URL` et
  `MAIN_VITE_SUPABASE_KEY` (mêmes valeurs que ton `.env` ; clé *publishable*, jamais la clé secrète).
- **Settings → Rules → Rulesets**, une fois le dépôt public :
  - branche `master` : pull request obligatoire, vérification `check` obligatoire, force push interdit ;
    ajoute-toi à la liste *bypass* pour pouvoir publier ;
  - étiquettes `v*` : création, modification et suppression réservées à toi.
- **Settings → Actions → General** : approbation obligatoire pour les workflows de tous les
  contributeurs externes.
- **Double authentification** sur ton compte GitHub. Qui peut publier une version peut installer du code
  chez tous les joueurs : ne partage pas ce droit à la légère.
