# Classement entre amis — mise en place (une seule fois, ~5 min, gratuit)

Le classement passe par un projet **Supabase** gratuit qui t'appartient. Tes amis n'ont rien
à configurer : ils installent ton `.exe`, ouvrent **Stats → Friends**, créent un compte, puis
s'ajoutent en amis par pseudo (demande → accepter / refuser). Chacun ne voit dans le classement
que lui-même et ses amis acceptés.

## 1. Créer le projet

1. Va sur <https://supabase.com> → **Start your project** → connecte-toi (GitHub ou email).
2. **New project** : un nom (ex. `devpet`), un mot de passe de base de données (garde-le,
   Devpet n'en a pas besoin), la région la plus proche → **Create new project**.
   Le plan gratuit (Free) suffit ; aucune carte bancaire n'est demandée.

## 2. Créer les tables

1. Menu de gauche → **SQL Editor** → **New query**.
2. Colle tout le contenu de [`schema.sql`](schema.sql) → **Run**. « Success. No rows returned » = c'est bon.

(Pour une future mise à jour du schéma, recolle simplement la nouvelle version : le script est relançable.)

**Tu as installé le schéma avant la grande boutique ?** Lance aussi
[`migrations/002-more-cosmetics.sql`](migrations/002-more-cosmetics.sql) (même manip) : tes amis
verront jusqu'à 5 objets sur ton pet (skin, dos…) au lieu de 3. Sans elle, tout marche quand même.

**Tu as installé le schéma avant les visites de pièces ?** Lance aussi
[`migrations/003-rooms.sql`](migrations/003-rooms.sql) (même manip) : il ajoute les pièces ouvertes
aux amis et les petites attentions. Sans lui, le classement marche quand même.

**Tu as installé le schéma avant les profils ?** Lance aussi
[`migrations/004-cards.sql`](migrations/004-cards.sql) (même manip) : il ajoute les profils et le
classement de l'arcade entre amis. Il ne dépend pas de 003 ; sans lui, le reste marche quand même.

**Tu as installé le schéma avant les lancers de pet ?** Lance aussi
[`migrations/005-throws.sql`](migrations/005-throws.sql) (même manip) : il permet de lancer son pet
chez un ami, et active le temps réel (Realtime) sur la table `visits`. Sans lui, le reste marche
quand même. Pour vérifier : **Database → Publications → supabase_realtime** doit contenir `visits`.

## 3. Inscription sans email de confirmation (recommandé)

Par défaut, Supabase envoie un email de confirmation à chaque inscription, et son service
d'email gratuit est limité à quelques emails par heure. Pour que tes amis puissent jouer tout
de suite :

**Authentication → Sign In / Providers → Email** → décoche **Confirm email** → **Save**.

(Si tu laisses la confirmation, Devpet le gère : il demande de confirmer l'email puis de se connecter.)

## 4. Brancher Devpet

1. **Project Settings → API Keys** (ou **Data API**) : copie
   - l'URL du projet (`https://….supabase.co`) ;
   - la clé **publishable** (`sb_publishable_…`) — ou, sur un ancien projet, la clé **anon**.
   ⚠ Jamais la clé **secret** / **service_role** : elle donne tous les droits.
2. À la racine du projet Devpet, copie `.env.example` en `.env` et colle les deux valeurs.
3. Reconstruis l'application : `npm.cmd run dist`, puis envoie `dist/Devpet-Setup-….exe` à tes amis.

La clé publishable finit dans l'exe : c'est prévu. Elle ne donne que les droits définis dans
`schema.sql` (chacun ne modifie que sa ligne et ne voit que ses amis acceptés ; les amitiés ne
changent que par demande puis acceptation).

## Ce qui est stocké

Par joueur : pseudo, email + mot de passe (gérés par Supabase Auth, mot de passe haché), ses
amitiés et demandes d'ami, et pour la semaine en cours : temps de code, commits, série, niveau,
stade du pet, cosmétiques. S'il a ouvert sa pièce : son aménagement (refermer l'efface). Les
attentions offertes ou reçues (qui, quoi, quand) sont effacées après 30 jours, au fil des nouvelles. Seuls les amis
acceptés voient tout ça.
Rien d'autre (ni apps, ni langages, ni dossiers, ni frappes). Chaque joueur peut supprimer son
compte et ses données depuis **Settings → Friends → Delete account**.

## Limites du gratuit

Largement assez pour un groupe d'amis (des dizaines de milliers de comptes, 500 Mo de base).
Un projet gratuit **sans aucune activité pendant une semaine** est mis en pause par Supabase :
il suffit de le relancer depuis le tableau de bord (Devpet l'utilise dès qu'un joueur code,
donc ça n'arrive que si personne n'utilise Devpet pendant une semaine).

## Triche

Chacun pourrait modifier son Devpet pour envoyer de faux chiffres : aucun système ne
l'empêche totalement quand le comptage se fait sur le PC du joueur. Le serveur limite quand
même les dégâts : le temps de code d'une semaine ne peut pas monter plus vite que le temps
réellement écoulé, ni dépasser 16 h par jour.
