# Roadmap

État au 1er décembre 2026. Objectif : rejouer HeroQuest PC (Gremlin, 1991) dans un navigateur, à l'identique, à partir du code original. Chaque phase produit un livrable utilisable seul.

## Phase 0 : récupérer l'original (faite)

| Livrable | État |
| --- | --- |
| Exécutables décompressés (EXEPACK) | `original/binaires/` |
| Désassemblage suivant le flot, annoté par `symboles.txt` | QUEST 98,7 %, INTRO 97,9 % du code (le reste : des données dans le segment de code) |
| Segment de données en clair | `original/asm/*-donnees.txt` |
| Palettes du jeu et des 9 écrans de l'intro | `original/donnees/palettes.json` |
| Écrans, sprites, images d'interface | 13 écrans, 176 sprites, 327 images |
| Textes des 5 langues, titres des quêtes | décompressés ; messages découpés (`*-messages.txt`) |
| 24 quêtes | JSON champ par champ |

Déjà compris (voir [FORMATS.md](docs/FORMATS.md)) : compressions, palette, tables de sprites, format des quêtes, générateur de hasard, dés, déplacement, attaque du héros, mélange des trésors.

## Phase 1 : comprendre le code original

But : chaque routine nommée et décrite, chaque variable du segment de données identifiée. Livrable : `original/symboles.txt` complet et une note par sous-système dans `original/notes/`, avec le pseudo-code des règles.

Ordre proposé, du socle vers le jeu :

1. **Socle** : mémoire, fichiers, vidéo (copie d'image, palette, fondus, les 4 modes vidéo dont seul VGA est utile), souris, clavier, minuterie, son.
2. **Machine d'écrans** : intro, menu titre, choix et création des héros, armurerie, briefing (parchemin), plateau, carte, inventaire, sorts, Morcar, fin de quête, chargement et sauvegarde.
3. **Règles** : tour de jeu (héros puis Morcar), déplacement, révélation des pièces et des couloirs, combat, intelligence des monstres, pièges, fouille, portes secrètes, sorts, cartes trésor, objets, événements scriptés par zone (quêtes 5 et 10 comprises).
4. **Textes** : table d'index des messages de `FRENCH.BIN`, pour relier chaque numéro de message à son appel dans le code.

Méthode : lire le listing, poser des noms dans `symboles.txt`, régénérer. Vérifier les hypothèses sur l'original qui tourne, avec le débogueur de DOSBox-X (outils retirés le 20 novembre 2026, dans l'historique git) : points d'arrêt, lecture du segment de données.

Bogues vérifiés dans le code le 27 octobre (ligne de vue vers le haut, mur manqué et blocage des tirs, cache des meubles, `monstre_actif_case`, joystick B, chemin des monstres) : voir les notes. Les hypothèses (?) de `symboles.txt` ont toutes été relues le 27 octobre : il n'en reste aucune. La phase 1 est terminée le 18 novembre 2026 : les 4 sauts indirects de QUEST sont résolus (`SAUTS_INDIRECTS` de `desassembler.py`), et les 91 routines d'INTRO.EXE sont nommées et décrites ([04-intro.md](original/notes/04-intro.md)).

Avancement mesurable : la première ligne de `original/asm/quest-routines.txt` donne le nombre de routines nommées (379 sur 379 au 27 octobre : toutes ont un nom, une partie reste marquée (?) ; 0x5EB0 n'est plus comptée, c'est un fragment mort de `curseur_dessine`). Ce fichier résume aussi chaque routine (taille, appelants, interruptions, ports, variables), ce qui aide à les classer avant de les lire.

| Sous-système | État | Note |
| --- | --- | --- |
| Socle | configuration, commandes, fichiers et interface du son lus ; vidéo, saisie, joystick et outils de mise au point nommés | [01-socle.md](original/notes/01-socle.md) |
| Machine d'écrans | vue de la zone, carte et désignation d'une cible, ouverture des messages ; boucle principale, menu titre, héros, armurerie, choix de la quête, affichage, messages, boucle des tours, inventaire, briefing et préparation de la quête, sauvegarde des personnages | [02-ecrans.md](original/notes/02-ecrans.md) |
| Règles | ligne de vue (tir, sorts, cases alignées), chemin du héros vers la case cliquée, choix des sorts au départ ; dés, déplacement, attaque du héros, trésors ; tour d'un personnage, panneau d'icônes, événements et fouilles scriptés, sorts et leurs effets, objets (armes, armures, potions, artefacts, trousse à outils), monstres (chemin, attaque, types), dés d'attaque et de défense, fin de quête et récompenses, mort d'un héros, pièges, portée des armes, fouilles et cartes trésor, les 30 événements scriptés, événements de zone et morts des monstres spéciaux, panneau (positions) et déplacement | [03-regles.md](original/notes/03-regles.md) |
| Textes | index des messages décodé (`french-messages.txt`), annoté dans le listing | [02-ecrans.md](original/notes/02-ecrans.md#messages) |
| INTRO.EXE | configuration, intro VGA et EGA, langue, bibliothèque commune (en partie morte) | [04-intro.md](original/notes/04-intro.md) |

## Phase 2 : compléter les données

1. Index des messages des fichiers de textes : fait (`original/donnees/textes/*-messages.txt`), boutons compris (position, libellé, numéro).
2. MEN.VGA : fait (31 poses et séquences du gros plan du combat, `original/donnees/combat.json`).
3. ANIMS.VGA : fait (non compressé, 5 plans de bits ; 47 images des 6 scènes de l'intro, `original/donnees/anims.json`).
4. Musique et effets : interface du pilote et numéros des morceaux faits ([01-socle.md](original/notes/01-socle.md#son)). Reste le contenu des morceaux (GAME&FX.ALB), selon la décision D3.
5. `QUEST.SAV` : fait (32 personnages, noms et fiches ; voir FORMATS.md). Les quêtes accomplies ne sont mémorisées nulle part : le fichier fait exactement 32 noms et 32 fiches, et le joueur choisit librement sa quête.

## Phase 3 : portage JavaScript (faite le 28 octobre 2026)

Le jeu se joue dans un navigateur : [web/README.md](web/README.md).

Méthode retenue : plutôt que de réécrire 15 000 instructions à la main, `outils/recompiler.py` les traduit toutes, routine par routine, en gardant le nom de `symboles.txt` et l'adresse d'origine (une fonction JavaScript par routine, l'instruction d'origine en commentaire de chaque ligne). Le portage reproduit donc l'original par construction : même mémoire et mêmes offsets que le segment de données, même générateur de hasard et même graine, mêmes pixels. Cela répond à la décision D1 (au pixel près et mêmes dés).

| Étape prévue | Réalisation |
| --- | --- |
| Moteur d'affichage | un seul : VGA 13h et palette (DAC, int 10h), plus le mode texte de DOS ; la page force VGA et AdLib dans `QUEST.CFG`, si bien que l'intro ne pose pas ses questions (la langue se choisit dans l'adresse) ; temps compté en instructions (3000 par ms, comme DOSBox-X), retour de trame à 70 Hz |
| État du jeu | la mémoire de 1 Mo du PC, avec le programme chargé et relogé comme par DOS |
| Hasard | le code d'origine (`hasard`, 0x3613), graine tirée de l'heure (int 21h AH=2Ch) |
| Écrans | tous : HERO.EXE est remplacé par la page, qui enchaîne INTRO.EXE puis QUEST.EXE |
| Entrées | souris (int 33h), clavier (IRQ 1 et port 60h pour le gestionnaire du jeu, int 16h) |

Contrôles faits :

- `outils/difference.py` : chaque instruction traduite contre un vrai x86 (Unicorn), 10 états au hasard par instruction : QUEST 146 660 cas, INTRO 67 400 cas (18 novembre), 0 écart.
- `outils/essai.mjs` : parcours sans navigateur (menu, héros, choix de quête, briefing, plateau, dés, pas) et 4 parties de clics au hasard de 13 minutes chacune, sans erreur ni service DOS ou BIOS manquant.
- `outils/navigateur.mjs` : la page dans Chrome (intro en mode texte, écrans graphiques, clics, temps du jeu égal au temps réel).

Reste :

1. Comparer des écrans pixel à pixel avec des captures de DOSBox-X (le contrôle prévu), et rejouer une partie avec la même graine sur les deux.
2. Son : fait en phase 4 (WAV de l'AdLib).
3. Réécrire tout le code à la main, lisible (classes et méthodes), pour le manuel technique : commencé le 18 novembre 2026 dans `web/jeu/lisible/` ([méthode](web/README.md#code-lisible)). 381 routines sur 381 au 25 décembre 2026 (416 entrées de `ROUTINES_QUEST`, étiquettes comprises ; les comptes ci-dessous sont en entrées) ; avancement par sous-système dans « Suivi » ci-dessous. Bogues de l'original relevés en route : [bogues-reecriture.md](original/notes/bogues-reecriture.md).

## Phase 4 : PHP et finition

1. PHP sert le jeu et les fichiers de données, et garde les sauvegardes : fait pour un seul joueur (`web/fichiers.php`, dossier `web/sauvegardes/`) ; reste une sauvegarde par joueur.
2. Son : fait. Les morceaux du pilote AdLib sont rendus en WAV (`outils/son.py` puis `outils/sons.mjs`) et joués par la page ; un seul type de son, l'AdLib. Reste à les comparer à l'oreille avec DOSBox-X, et le MP3 si un encodeur est installé.
3. Mobile : fait le 20 novembre 2026. Le moteur est publié sur GitHub Pages sans rien du jeu d'origine ; les fichiers du jeu, le code traduit et les sons arrivent par un paquet importé sur l'appareil ; commandes tactiles, hors ligne, installation sur l'écran d'accueil ([WEB_DEPLOIEMENT.md](WEB_DEPLOIEMENT.md)). 25 novembre 2026 : clic droit par appui long ou deux doigts, vibration, disposition paysage. Reste : essai sur un vrai iPhone.
4. Langues : fait, les 5 langues se choisissent dans l'adresse de la page (`?langue=en`), l'écran des drapeaux de l'intro n'existant qu'en EGA.

## Phase 5 : cours et vue moderne (commencée le 27 novembre 2026)

But : se servir du jeu pour enseigner la programmation, et proposer une seconde façon de l'afficher. Chaque sous-système réécrit en JS lisible (phase 3, Reste 3) devient une leçon dans `cours/`, et un inspecteur montre le code au travail pendant la partie. La vue moderne lit l'état dans la mémoire du jeu émulé et le dessine avec des graphismes créés pour le projet. Elle agit uniquement par l'entrée du jeu (clics simulés), si bien que les règles et les dés restent ceux du code d'origine (D6). Plan détaillé et prompts de chaque étape : [docs/PLAN-cours-vue-moderne.md](docs/PLAN-cours-vue-moderne.md).

| Étape | Sujet | État |
| --- | --- | --- |
| 1 | Couche d'état lisible (`web/jeu/vue/etat.js`) | faite le 27 novembre 2026 ; le tour des héros ou de Morcar et l'écran en cours se lisent dans la pile d'appels (`vue/pile.js`) |
| 2 | Inspecteur (`?inspecteur=1`) | fait le 27 novembre 2026 |
| 3 | Dossier `cours/` et leçon 1 (hasard et dés) | fait le 27 novembre 2026 |
| 4 | Leçons du code déjà réécrit (routines par étapes, combat, déplacement, tour) | fait le 27 novembre 2026 (leçons 2 à 5) |
| 5 | Réécrire un sous-système, puis sa leçon (à répéter) | en cours : 17 leçons, 381 routines sur 381 ; détail dans « Suivi » ci-dessous |
| 6 | Prompts des graphismes (`docs/prompts-interface.md`) | fait le 27 novembre 2026 ; planches à générer |
| 7 | Script de découpe des planches | fait le 27 novembre 2026 (`outils/decouper-planches.py`, `outils/planches.json`) |
| 8 | Vue moderne : plateau en lecture seule | fait le 27 novembre 2026 (`?vue=moderne`, formes simples en attendant les planches) |
| 9 | Vue moderne : bascule et interface | fait le 27 novembre 2026 (bouton et F9, panneau des héros, dés, journal des messages ; reste un essai sur téléphone) |
| 10 | Vue moderne : commandes | fait le 27 novembre 2026 (clic sur une case, actions, clic droit et appui long ; mémoire identique à un parcours joué sur l'écran d'origine) |
| 11 | Vue moderne : graphismes définitifs | à faire |

## Suivi

Tableau de bord des chantiers en cours (phase 3, Reste 3, et phase 5). À mettre à jour à chaque commit d'étape.

### Réécriture lisible de QUEST.EXE, par sous-système

Une routine n'est comptée que vérifiée par `node outils/lisible.mjs` (identique à la version générée). Liste des routines : [web/README.md](web/README.md#code-lisible).

| Sous-système | Module | Réécrites | Reste dans ce sous-système | Leçon | Vérifié |
| --- | --- | --- | --- | --- | --- |
| Mécanisme par étapes | `routines.js`, `module.js` | (socle de la réécriture) | | [2](cours/02-routines-par-etapes.md) | 18 nov. |
| Hasard et dés | `hasard.js` | 2 | | [1](cours/01-hasard-et-des.md) | 27 nov. |
| Combat | `combat.js` | 18 | | [3](cours/03-combat.md) | 25 déc. |
| Déplacement et portes | `deplacement.js` | 24 | | [4](cours/04-deplacement.md) | 25 déc. |
| Tour d'un personnage | `tour.js` | 15 | | [5](cours/05-tour.md) | 25 déc. |
| Objets (inventaire) | `inventaire.js` | 20 | | [6](cours/06-objets.md) | 25 déc. |
| Fouille du trésor | `fouilles.js` | 5 | les 30 événements scriptés de fouille (`evenements_fouille`) | [7](cours/07-fouilles.md) | 27 nov. |
| Portes secrètes et pièges cherchés | `fouilles.js` | 4 | | [8](cours/08-portes-secretes.md) | 27 nov. |
| Pièges déclenchés | `pieges.js` | 3 | | [11](cours/11-pieges.md) | 1er déc. |
| Ligne de vue et cases alignées | `ligne-de-vue.js` | 15 | | [9](cours/09-ligne-de-vue.md) | 25 déc. |
| Monstres | `monstres.js` | 25 | | [10](cours/10-monstres.md) | 24 déc. |
| Sorts | `sorts.js` | 21 | | [12](cours/12-sorts.md) | 24 déc. |
| Événements de quête | `evenements.js` | 6 | | [13](cours/13-evenements.md) | 8 déc. |
| Événements scriptés de fouille | `evenements-fouille.js` | 31 | | [7](cours/07-fouilles.md) | 1er déc. |
| Fin de quête | `evenements.js` | 18 | | [14](cours/14-fin-de-quete.md) | 25 déc. |
| Écrans | `panneau.js`, `boite-message.js`, `ecrans.js`, `quete.js` | 55 | | [16](cours/16-messages.md) | 25 déc. |
| Affichage du plateau | `carte.js`, `vue.js`, `sprites.js` | 60 | | [15](cours/15-plateau.md) | 24 déc. |
| Socle | `texte.js`, `tampon.js`, `curseur.js`, `attentes.js`, `decompression.js`, `commandes.js`, `fichiers.js`, `son.js` | 90 | autres modes vidéo (versions EGA et Tandy des copies et des caractères, sautées vers le code généré) | [17](cours/17-socle.md) | 25 déc. |
| Lancement et boucle de jeu | `demarrage.js` | 7 | | [17](cours/17-socle.md) | 25 déc. |
| **Total** | | **416 entrées, 381 / 381 routines** | | **17 leçons** | |

Contrôle d'ensemble (`node lisible.mjs 100` sur chaque routine) : 25 décembre 2026, 411 entrées sur 413 identiques (réécriture finie ; `charge_men` et `charge_maps` ne diffèrent que sur des cas arrêtés « trop long » dans la version générée, `partie` et `demarrage` vérifiées par captures) ; 24 décembre 2026, 156 routines sur 156 identiques (avant le panneau d'icônes) ; 9 décembre 2026, 129 routines sur 129 identiques (avant le lancement des sorts) ; 1er décembre 2026, 80 sur 80. En route : un cas de `tour_personnage` tournait sans fin dans la version générée (temps arrêté, `lisible.mjs` l'arrête maintenant, « bloqué ») ; `quete_continue` rend les drapeaux de sa dernière comparaison (8 routines divergeaient sans).

### Vue moderne et graphismes

| Élément | État |
| --- | --- |
| Rendu du plateau, bascule, panneau, commandes | fait, en formes simples (étapes 8 à 10) |
| Planches générées (`graphismes/planches/`) | 0 / 11 ([prompts](docs/prompts-interface.md)) |
| Découpe et atlas (`web/vue/images/atlas.png`) | script prêt, en attente des planches |
| Graphismes branchés dans la vue (étape 11) | à faire |
| Essai sur téléphone (vue moderne, paysage) | à faire |

### Prochaines actions, dans l'ordre

1. Réécriture : finie le 25 décembre 2026, les 381 routines de QUEST.EXE (les écrans, le socle, le lancement). Suite : rendre exacts les derniers coûts moyens (`affiche_message`, `saisie_texte`), puis INTRO.EXE si on le veut lisible aussi.
2. Relancer le contrôle d'ensemble après chaque changement du code lisible.
3. Générer les planches des graphismes, les découper, puis l'étape 11.
4. Phase 3, Reste 1 : comparer des écrans avec DOSBox-X.
5. Storyboards des leçons 15 à 17 (les vidéos s'arrêtent à la leçon 14).

## Décisions à prendre

| N° | Question | Proposition |
| --- | --- | --- |
| D1 | Jusqu'où va « à l'identique » : au pixel près et mêmes suites de dés, ou seulement même rendu et mêmes règles ? | Tranchée par la méthode de la phase 3 : au pixel près et mêmes dés, par construction |
| D2 | Rôle de PHP : simple service (fichiers, sauvegardes) ou aussi les règles côté serveur ? | Simple service : le jeu d'origine tourne en local, les règles restent en JavaScript |
| D3 | Son : émulation AdLib ou musiques enregistrées ? | Tranchée le 28 octobre 2026 : musiques enregistrées (WAV), AdLib seulement |
| D4 | Langue par défaut | Français (`FRENCH.BIN`), les autres en option |
| D5 | Lien avec `donjon-v2` : projets séparés, ou le remake devient un mode de `donjon-v2` ? | Tranchée le 27 novembre 2026 : la vue moderne est un mode de heroquest_1991 (phase 5) ; `donjon-v2` reste un projet séparé, et ses atlas isométriques (extraits ou redessinés d'après le jeu) ne sont pas repris |
| D6 | La vue moderne est-elle tenue à l'identique ? | Tranchée le 27 novembre 2026 : pas au pixel près, mais mêmes règles et mêmes dés, puisqu'elle lit la mémoire et passe par l'entrée du jeu sans rien écrire elle-même |
