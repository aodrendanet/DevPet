# Devpet

Un compagnon de bureau qui vit au-dessus de la barre des tâches et récompense le vrai temps de code.

Envie d'y toucher ? Voir [CONTRIBUTING.md](CONTRIBUTING.md). Code sous [licence MIT](LICENSE).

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
sont aussi relayées dans le terminal. `DEVPET_OPEN=stats,settings npm run dev` ouvre directement
ces fenêtres au démarrage.

## Créer l'application Windows (.exe)

```bash
npm run dist        # sous PowerShell bloqué : npm.cmd run dist
```

Résultat dans `dist/` :

- `Devpet-Setup-<version>.exe` : **installeur**. Double-clic → installé pour ton compte (sans droits
  admin) dans `%LOCALAPPDATA%\Programs\Devpet`, avec raccourcis Bureau et menu Démarrer, puis lancé.
  Désinstallation : Paramètres Windows → Applications. Tes données (`%APPDATA%\devpet`) sont gardées.
- `win-unpacked/Devpet.exe` : la même app **sans installation** (tout le dossier `win-unpacked` est
  nécessaire, pas l'exe seul).

L'exe n'est pas signé : au premier lancement, Windows SmartScreen peut afficher « Windows a protégé
votre ordinateur » → **Informations complémentaires → Exécuter quand même**.

**Mises à jour** : l'app installée cherche une nouvelle version sur GitHub (Releases du dépôt) 30 s après
le démarrage puis toutes les 6 h, la télécharge, et l'installe quand on la quitte ou depuis « Restart to
update » (icône de la zone de notification, ou Settings → Updates, où la recherche se coupe aussi). Les données sont
gardées. `npm run dist` ne met rien en ligne : voir « Publier une version » dans
[CONTRIBUTING.md](CONTRIBUTING.md).

L'icône vient du pet : `npm run gen:icon` la régénère après un changement de spritesheet.

## Comment le pet vit sur le bureau

Le pet a sa **propre petite fenêtre** transparente (à peine plus grande que lui), toujours au premier
plan, qui ne prend jamais le focus et que l'on déplace pour le faire bouger. Les clics traversent ses
zones transparentes ; elle ne devient cliquable que quand le curseur est sur un pixel opaque du pet.

Pourquoi pas un calque plein écran ? Mesuré sous Windows : une fenêtre transparente est recomposée
en entier à chaque frame. En plein écran (2560×1600), le pet qui marche coûtait ~26 % d'un cœur ;
avec la petite fenêtre et une marche par pas à 12 fps, ~2–3 % en mouvement et ~1–2 % au repos
(au repos, c'est l'animation de respiration qui coûte : plus son `fps` est bas, moins ça consomme).

## Ce qui est compté (tracking)

Le menu du tray donne accès à **Settings…** (apps de code, dossiers de projet, délai d'inactivité)
et à **Open stats…** (la journée en direct).

**Temps de code.** Une seconde compte si une **app de code est au premier plan** (détectée par nom
d'exécutable, liste modifiable) **et** si tu as tapé ou cliqué dedans depuis moins de 2 min
(réglable). Sinon le temps s'arrête tout seul. La journée de code commence à **4 h** : une nuit
jusqu'à 2 h compte pour la veille.

**Progrès réel**, dans les dossiers de projet que tu ajoutes :
- **sauvegardes** de fichiers de code, si un éditeur était au premier plan dans la dernière minute,
  avec au plus une sauvegarde par fichier toutes les 10 s ;
- **lignes** ajoutées ou supprimées (`git diff --numstat HEAD` et nouveaux fichiers). Le travail
  fait avant le lancement de Devpet ne compte pas ;
- **tes commits** (filtrés par le `user.email` du dépôt, merges exclus), comptés une seule fois.

**Points de progrès** (base des récompenses) : 1/min de code, 2 par sauvegarde, 0,2 par ligne,
15 par commit. Chaque source a un **plafond horaire** (temps 60, sauvegardes 30, lignes 100,
commits 60), et il y a un plafond global de 200 points par heure. Le progrès réel peut donc
rapporter plus que le temps passé, mais aucune source ne peut être exploitée en boucle.

**Anti-triche** :
- une touche **maintenue** (auto-répétition) ne compte pas comme activité ;
- un rythme **trop régulier** (autoclicker, macro) ne compte pas ;
- au réveil de veille, on ne crédite pas les heures écoulées ;
- les frappes hors app de code ne comptent pas.

**Vie privée.** Devpet compte *combien* de frappes et de clics, jamais *lesquels*. Il ne lit ni les
titres de fenêtres, ni les messages de commit. Le contenu d'un fichier n'est lu que pour compter
les lignes d'un fichier nouveau. Il ne stocke que des durées et des compteurs
(`%APPDATA%\devpet\activity.json`) et n'envoie rien nulle part. Le hook clavier/souris ne tourne
que quand une app de code est au premier plan ; il est arrêté en pause.

**Coût CPU** (mesuré) : chaque collecteur seul coûte ~0 % au repos. Le hook coûte ~1 % d'un cœur
seulement quand la souris bouge en continu dans une app de code.

## Les humeurs du pet

Le pet suit ton activité (calculé côté main dans `src/game/mood.ts`, envoyé au pet seulement
quand ça change) :

| Humeur | Quand | Ce qu'il fait |
|---|---|---|
| **coding** | tu codes | s'assoit et tape sur son mini-clavier |
| **focus** | 20 min de code d'affilée | va dans le coin droit et tape sans bouger, pour ne pas te distraire |
| **sleep** | plus aucune entrée sur le PC depuis 5 min | dort (Zzz) |
| **sad** | rien codé hier ni aujourd'hui | s'assoit tristement, marche au ralenti |
| **normal** | le reste du temps | se promène, s'assoit |

Réactions ponctuelles : **saut de joie** à chaque commit et toutes les 30 min de code dans la
journée ; **panique** quand un build échoue.

**Build raté → panique.** Deviner les builds de chaque outil en lisant leurs logs serait fragile,
donc c'est ton script de build qui prévient le pet. Active **Settings → Integrations → Local
server** : un petit serveur écoute alors sur `127.0.0.1` (jamais sur le réseau) et exige un jeton
secret. Copie la commande proposée, par exemple :

```
npm run build || curl.exe -s -X POST -H "X-Devpet-Token: <jeton>" http://127.0.0.1:47823/event/build-failed
```

`/event/build-passed` le rend content. Une page web ouverte dans ton navigateur ne peut pas
déclencher ces événements : en-tête `Origin` refusé, en-tête personnalisé obligatoire, `Host` vérifié.

Dev : `DEVPET_FORCE_MOOD=sleep npm run dev` fige une humeur pour voir son animation.

## Récompenses

Tout se calcule dans le process **main** (`src/game/`) : les fenêtres affichent, elles ne
décident jamais des gains. La partie est enregistrée dans `game.json`, à côté de `activity.json`.

- **Pièces et XP** : chaque point de progrès (voir plus haut) rapporte 1 pièce et 1 XP.
  Niveaux : il faut `50 × N × (N − 1)` XP pour atteindre le niveau N (100, 300, 600, 1000…).
- **Évolutions** selon le temps de code total : Hatchling → **Sprout** (10 h) → **Bloom** (50 h)
  → **Legend** (100 h). Une évolution ne se perd jamais.
- **Série de jours** : un jour compte à partir de 15 min de code (la journée commence à 4 h).
  Bonus quotidien de 10 pièces × jours de série (plafond 70). Un **gel de série** (boutique,
  2 au plus) sauve automatiquement un jour manqué.
- **Boutique** : gel de série et **29 cosmétiques** en 4 raretés (commun, rare, épique,
  légendaire), sur 5 emplacements : **skin** (couleur du corps : menthe, océan, baie, minuit,
  galaxie), **tête** (casquette, bonnet, oreilles de chat, casque viking, hélice, chapeau de
  sorcier, couronne, auréole…), **visage** (lunettes, moustache, monocle, visière cyber…),
  **cou** (nœud papillon, badge, écharpe, médaille, chaîne en or) et **dos** (sac, cape, ailes,
  jetpack). Certains sont animés (hélice qui tourne, ailes qui battent, flamme du jetpack,
  étoiles de la skin galaxie) ; les plus rares demandent une évolution. Un achat s'équipe tout
  seul. La **cabine d'essayage** de l'onglet Shop montre un objet sur ton pet avant l'achat
  (immobile, en marche, content ou en train de coder).
- **Coffres et ambre** : l'onglet Shop a une vue **Chests**. Un coffre coûte 10 **ambre** (une
  deuxième monnaie) et donne un cosmétique : 60 % commun, 28 % rare, 10 % épique, 2 % légendaire,
  chances affichées dans la boutique. On reçoit d'abord un objet qu'on n'a pas encore dans la
  rareté tirée ; un doublon rend 4 ambre. **Garantie** : au plus 10 coffres d'affilée sans épique
  ou mieux. L'ambre se gagne par **étapes** et jamais au temps brut : objectif du jour atteint
  (+2), tous les 7 jours de série (+5), chaque niveau (+3), chaque succès (+3 à +8 selon sa
  difficulté). On peut aussi échanger 400 pièces contre 1 ambre, 5 fois par semaine au plus.
  Cadeau de bienvenue : 10 ambre (aussi pour une partie existante). Pas d'argent réel, nulle part.
  **11 exclusivités** ne se trouvent que dans les coffres : des **auras** (lucioles, neige,
  flammes pixel, cercle arc-en-ciel), des **traînées** laissées en marchant (empreintes,
  feuilles, poussière d'étoiles, symboles de code, arc-en-ciel) et deux carapaces brillantes
  (or, holo). Auras et traînées sont dessinées par le code (`src/pet/ambient.ts`) sur un calque
  derrière le pet : l'aura n'est redessinée que quand le pet l'est déjà, la traînée n'existe que
  pendant la marche. Coût mesuré : rien de visible face au pet seul.
- **Succès** (27) : premières 10 min, premier commit, code entre minuit et 4 h, code entre 5 et 7 h, 3 h d'affilée,
  polyglotte, 1000 sauvegardes, 10 000 lignes, 100 commits, séries de 7 et 30 jours,
  10, 50 et 100 h, niveaux 10 et 25, 5 et 15 cosmétiques, 12 meubles posés, pièce au confort maximal, 10 et 100 quêtes,
  10 sessions de concentration, première fleur, les 8 espèces du jardin, 1000 points à Hotfix, 50 caresses. Chacun paie une fois, avec une notification Windows (désactivable dans Settings).
- **Quêtes du jour** : trois petits objectifs tirés de la date (30 à 70 pièces chacun), dans
  l'onglet Today. Celles sur les sauvegardes, les lignes et les commits ne sortent que si un
  dossier de projet est suivi.
- **Minuteur de concentration** : 15, 25 ou 50 min (15, 30 ou 70 pièces). Une notification prévient
  à la fin ; la récompense demande d'avoir codé au moins la moitié du temps.
- **Effets de récompense** au-dessus du pet (pixel art, dans sa fenêtre) : pièces qui jaillissent
  avec « +N » en codant, « LEVEL UP! » et confettis, onde d'évolution, succès, achat, coffre, série. Ils ne
  tournent que pendant l'effet (1 à 2 s) : au repos, aucun travail.

Fenêtre **Stats** (tray) : onglets Today (objectif du jour, quêtes, minuteur), Home (la pièce du
pet, évolutions, série, tenue), Garden, Arcade, History (récap de la semaine à copier en image,
calendrier d'activité, records, par app et par langage), Shop, Awards, Friends. Pièces qui défilent, barres animées, confettis et toasts quand on monte
de niveau, débloque un succès ou achète un objet.

## La pièce du pet

L'onglet **Home** montre la chambre du pet, qui vit toute seule : il s'y promène, s'assoit, tape
devant l'ordinateur quand tu codes, dort dans son plus beau lit la nuit. Clique sur lui pour une
caresse, sur une lampe, un écran ou la radio pour l'allumer ou l'éteindre. **Photo** copie une
image de la pièce dans le presse-papiers.

- **Jour et nuit** : le ciel suit la vraie heure et la saison (nuit tôt en décembre, tard en
  juin), le soleil et la lune traversent la fenêtre, les lampes s'allument le soir. La météo
  change toutes les 6 h (décorative, tirée de la date : rien n'est demandé à Internet).
- **Decorate** : 47 meubles, 8 papiers peints et 6 sols. On essaie un objet dans la pièce avant de
  l'acheter en pièces. Glisser pour déplacer, flèches pour ajuster, F pour retourner, Suppr pour
  ranger, Ctrl+Z pour annuler. Un petit objet se pose sur le meuble du dessous et le suit.
- **Confort** : plus les meubles sont variés, plus la pièce gagne de cœurs (5 au plus). C'est pour
  le plaisir (et un succès) : les gains de pièces n'en dépendent pas.

Règles pures et testées dans `src/game/furniture.ts` et `daylight.ts`, dessin dans
`src/renderer/stats/room/`. La pièce n'est dessinée (12 images/s) que si la fenêtre est visible.

## Jardin, arcade et vie du pet

- **Garden** : trois pots. Chaque minute de code fait pousser les trois à la fois. 8 espèces, de
  45 min (Daisy) à 8 h (Byte blossom). Une graine tombe à l'objectif du jour et une autre quand les
  trois quêtes sont finies. Une fleur cueillie entre dans l'herbier et devient un meuble à poser
  dans la pièce. Rien ne fane.
- **Arcade** : « Hotfix », un petit jeu où le pet attrape le code qui tombe et évite les bugs
  (flèches ou souris). Il ne rapporte aucune pièce : jouer ne doit pas payer mieux que coder.
- **Nom, caresses, bulles** : on nomme le pet dans Home. Un clic bref sur lui le caresse (en le
  gardant appuyé, on le porte). Il commente parfois ce qui se passe (commit, build, fleur) et propose une
  pause dans les longues sessions. Les bulles et les pauses se coupent dans Settings.
- **Clic droit sur le pet** : le même menu que l'icône de la zone de notification.

Règles pures et testées dans `src/game/` : `garden.ts`, `arcade.ts`, `chatter.ts`, `history.ts`.

## Overlay OBS (stream)

Active **Settings → Integrations → Local server**, puis copie l'URL affichée
(`http://127.0.0.1:47823/obs?token=…`). Dans OBS : **Sources → + → Navigateur**, colle l'URL,
taille conseillée 520 × 220. La page montre le pet (stade, cosmétiques et aura compris, il tape quand
tu codes, dort quand tu es absent) et tes stats du jour, sur fond transparent.

- `&stats=0` : le pet seul ; `&scale=6` : plus gros (1 à 8, 4 par défaut).
- La page ne charge rien d'extérieur et ne parle qu'à ce serveur local ; le jeton est exigé.
  Ne montre pas l'URL à l'écran (elle contient le jeton) ; **Regenerate token** l'invalide.
- Coût nul quand OBS est fermé : c'est la page qui interroge l'app (toutes les 2 s).

## Classement entre amis

Onglet **Stats → Friends** : chacun crée un compte (pseudo, email, mot de passe), ajoute ses
amis **par pseudo** ; l'autre **accepte ou refuse** la demande (notification Windows + compteur
sur l'onglet). Le classement de la semaine (lundi → dimanche, trié par temps de code puis
commits) ne montre que **toi et tes amis acceptés**, avec le pet de chacun. On peut annuler une
demande envoyée ou retirer un ami. Opt-in : sans compte, rien n'est envoyé. Avec un compte, seuls partent les totaux de la semaine (temps de code,
commits), la série, le niveau et l'apparence du pet, ton profil (nom et humeur du pet, aura,
traînée, succès, fleurs cueillies, record d'arcade), plus l'aménagement de ta pièce si tu l'as
ouverte. L'envoi a lieu toutes les 15 min si quelque chose a changé.

Entre amis, il y a aussi :

- **Visites** : « Open room » ouvre ta pièce à tes amis (fermée par défaut). Ils la voient meublée,
  avec ton pet, et le leur vient avec eux. La refermer l'efface du serveur.
- **Petites attentions** : en visite, on laisse un café, un cookie, une fleur, une étoile ou un
  cœur. Le pet de l'ami saute de joie sur son bureau, avec une notification. Liste fixe, aucun
  texte libre, 5 par heure et par ami au plus.
- **Invités** : le pet d'un ami passe dans ta pièce (un différent toutes les 20 min).
- **Objectif d'équipe** : 5 h par joueur et par semaine, à atteindre ensemble.
- **Profils** : clique sur un joueur pour voir son pet, ses succès et son herbier. L'humeur se
  choisit dans une liste fixe, sans texte libre.
- **Classement de l'arcade** : le meilleur score de la semaine de chacun.
- **Actualités** : niveaux, évolutions, séries, succès, dépassements. Le fil est calculé sur ton PC
  en comparant deux classements successifs : rien de plus n'est envoyé.

Les profils et le classement de l'arcade demandent
[`supabase/migrations/004-cards.sql`](supabase/migrations/004-cards.sql) sur le serveur. Les visites et les attentions demandent
[`supabase/migrations/003-rooms.sql`](supabase/migrations/003-rooms.sql) sur le serveur ; sans lui,
le reste marche normalement.

### Lancer son pet chez un ami

Choisis un ami (clic droit sur le pet → **Throw to**, ou l'onglet Friends), puis jette ton pet fort
contre le bord gauche ou droit de l'écran : il en sort, et arrive par le bord opposé sur le bureau
de ton ami, avec son allure et son nom. Ton ami peut te le relancer ; sinon il rentre au bout de 10 min,
ou quand tu le rappelles (icône de la zone de notification, ou onglet Friends). Ton temps de code
compte normalement pendant son absence.

- **Accord** : ton ami doit avoir coché « Let my friends throw their pet onto my desktop » (décoché
  par défaut). Un seul visiteur à la fois, 20 lancers par heure et par ami au plus.
- **Personne pour l'attraper** (PC éteint, session verrouillée, pet masqué, absent depuis 10 min) : le
  pet revient en rebondissant après 6 s. Il n'est jamais à deux endroits.
- **Direct** : l'app est prévenue par Supabase Realtime. La connexion n'est ouverte que si ton bureau
  accepte les visites ou que ton pet est en voyage. Le visiteur a sa propre petite fenêtre, fermée
  dès qu'il repart : elle coûte à peu près un pet de plus.
- **Envoyé au serveur** : chez qui il va, et la vitesse et la hauteur du lancer. Une ligne par joueur,
  remplacée à chaque voyage, et l'heure de tes derniers lancers (pour la limite).

Demande [`supabase/migrations/005-throws.sql`](supabase/migrations/005-throws.sql) sur le serveur.
Règles testées dans `src/integrations/travel-service.ts`, fenêtres dans `src/main/travel.ts`.

### Serveur

Un projet **Supabase gratuit** à toi, branché au build. Mise en place (une fois,
~5 min) : [supabase/README.md](supabase/README.md). Session de connexion enregistrée chiffrée
(`friends-session.bin`, clé du compte Windows). Déconnexion et suppression du compte dans Settings.

Dev : `DEVPET_USER_DATA=<dossier> npm run dev` lance une instance séparée avec ses propres
données (utile quand l'app installée tourne déjà).

## Hors périmètre (et pourquoi)

- **Hackatime** : son API attend des « heartbeats » par fichier, envoyés par les plugins
  WakaTime des éditeurs. Devpet, lui, ne connaît volontairement aucun nom de fichier, et doubler
  un plugin déjà installé compterait ton temps deux fois. Pour Hackatime, installe le plugin
  WakaTime de ton éditeur et pointe-le vers Hackatime (procédure sur leur site) : il fonctionne
  à côté de Devpet sans conflit.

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

Les 6 animations ci-dessus sont obligatoires. Celles des humeurs sont **facultatives** :
`type`, `sleep`, `happy`, `sad` et `panic`. Si elles manquent, le pet utilise une animation de
repli (`sit`, `idle` ou `walk`). Une erreur dans le JSON est signalée en clair au démarrage.
Le hit-test (attraper le pet) se fait au pixel près sur l'alpha du PNG.
`npm run gen:sprites` régénère le pet par défaut, un petit scarabée dont les bouts d'antennes
changent à chaque évolution (⚠ écrase le PNG et le JSON).

**Interface** : les fenêtres Stats et Settings suivent le style pixel art du pet. Les icônes sont
dessinées à la main sur des grilles 9×9 dans `src/renderer/ui/icons.ts` (une lettre = une
couleur). Les décors de l'onglet Pet et de la cabine d'essayage sont générés par
`npm run gen:ui` (`assets/ui/closet.png`, coffres) et `npm run gen:furniture` (`assets/furniture/`, `assets/room/`). Titres et chiffres sont en Jersey 10,
une police libre (SIL OFL 1.1, licence dans `src/renderer/ui/fonts/`).

**Évolutions et cosmétiques** : des PNG facultatifs **sur exactement la même grille** que la
spritesheet (mêmes lignes, mêmes frames), dessinés en calques par-dessus le corps :

- `evolutions/stage2.png`, `stage3.png`, `stage4.png` remplacent le corps au stade atteint
  (s'il manque, le corps du stade précédent est gardé) ;
- `skins/<id>-<stade>.png` (`mint-1` … `galaxy-4`) : le corps recoloré, un par stade ;
- `cosmetics/<id>.png` (voir `src/game/shop.ts` pour la liste) : transparent partout sauf
  l'accessoire, aligné sur chaque frame. Ordre de dessin : dos (derrière le corps), corps, cou,
  visage, tête (voir `src/game/look.ts`).
  Les auras et traînées n'ont pas d'image : elles sont dessinées par `src/pet/ambient.ts`.

## Réglages

`config.json` dans le dossier userData d'Electron (`%APPDATA%\devpet\config.json` sous Windows) :

| Clé | Défaut | Rôle |
|---|---|---|
| `petVisible` | `true` | pet affiché |
| `trackingPaused` | `false` | pause du tracking (menu du tray) |
| `pet.scale` | `3` | taille du pixel art (1–8, entier) |
| `pet.walkSpeed` | `40` | vitesse de marche (px/s, 5–300) |
| `tracking.apps` | VS Code, Cursor, Visual Studio, Rider, Godot, GameMaker, Unity, terminaux | apps de code : `{ id, name, processes: ["code.exe", "godot*.exe"], enabled }` |
| `tracking.folders` | `[]` | dossiers de projet suivis |
| `tracking.idleTimeoutMinutes` | `2` | délai sans entrée avant la pause automatique (1–30) |
| `bubbles` | `true` | le pet parle dans de petites bulles |
| `breaks` | `true` | il propose une pause pendant les longues sessions |
| `deskOpen` | `false` | les amis peuvent lancer leur pet sur ce bureau |
| `throwTarget` | `null` | ami visé par les lancers (aucun : le pet rebondit) |
| `autoUpdate` | `true` | cherche les nouvelles versions sur GitHub |
| `notifications` | `true` | notifications Windows (succès, évolutions, niveaux, série) |
| `autoStartConfigured` | `false` | interne : le démarrage avec Windows a été activé au 1er lancement de l'app installée (ensuite seul le choix dans Settings compte) |
| `integrations.localServer` | `false` | serveur local (builds, overlay OBS) |
| `integrations.port` | `47823` | son port (1024–65535) |
| `integrations.token` | aléatoire | secret exigé par chaque requête |

**Start Devpet with Windows** (Settings → General) : activé par défaut au premier lancement de
l'app installée, décochable à tout moment.

Tout se règle aussi depuis **Settings…** dans le tray. Une valeur invalide dans le fichier est
remplacée par sa valeur par défaut, sans casser le reste.

## Structure

```
src/
  main/      process Electron : fenêtres, tray, cycle de vie
  preload/   pont IPC sécurisé (contextIsolation + sandbox)
  renderer/  pages : overlay (le pet, TypeScript pur), stats et settings (React)
  pet/       logique pure (états, physique, animation, hit-test) + rendu canvas
  storage/   config + JSON atomique
  shared/    types et canaux IPC communs main/renderer
  tracker/   détection d'activité : règles pures (testées) + collecteurs système
  game/      règles de jeu pures : humeur, récompenses, boutique, pièce, jardin, arcade, historique, profils
  integrations/ serveur HTTP local (builds, overlay OBS), service du classement entre amis
supabase/    schéma SQL du classement (à coller dans Supabase) + guide de mise en place
```
