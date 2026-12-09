# Vidéos des leçons : direction artistique et storyboards

Une vidéo courte par leçon de [cours/](../README.md), produite avec Claude motion à partir des storyboards de ce dossier. Elle ne remplace pas la leçon, elle donne envie de l'ouvrir : un comportement du jeu, le code qui le produit, la contrainte de 1991, le bogue, un défi.

Public : celui des leçons, des débutants qui connaissent les bases de JavaScript.

## Format

- 16:9, 1920 × 1080, 30 images par seconde.
- 80 à 100 secondes par vidéo, plus le générique (3 s) et le carton de fin (4 s), communs à toutes.
- Voix off en français, sous-titres incrustés. Le texte de la voix sert aussi à caler la durée des plans (environ 2,5 mots par seconde).
- Les plans suivent le plan des leçons ([GABARIT.md](../GABARIT.md)) :

| Plan | Rôle | Durée indicative |
| --- | --- | --- |
| Accroche | ce qu'on voit en jouant | 8 à 12 s |
| Notion | l'idée de programmation, sans code | 10 à 15 s |
| Code | un extrait de `web/jeu/lisible/`, ligne par ligne | 12 à 15 s |
| Visualisation | l'algorithme ou la structure en mouvement | 12 à 18 s |
| Machine de 1991 | la contrainte du 8086 ou du PC | 10 à 12 s |
| Bogue | le comportement de l'original que le code lisible garde | 12 à 15 s |
| Défi | un exercice de la leçon, et où le trouver | 8 à 10 s |

Une leçon riche peut avoir un plan de plus ; l'ordre ne change pas.

Les minutages des storyboards partent de 0:00 après le générique.

## Ce qu'on montre, ce qu'on ne montre pas

Le dépôt est public et les vidéos seront publiées : mêmes règles que pour la vue moderne ([docs/prompts-interface.md](../../docs/prompts-interface.md)).

- Aucun élément de Gremlin ni de Hasbro : pas de capture d'écran du jeu, de sprite, de logo, de jaquette, de police, de musique ni de son du jeu. Le jeu est montré par des reconstitutions schématiques (plateau vu de dessus, pions, dés), dans l'esprit de l'inspecteur.
- Les images de la vue moderne (`web/vue/images/`), créées pour le projet, sont utilisables.
- Le nom du jeu apparaît en texte simple, comme sujet de la leçon, jamais en logo.
- Les messages du jeu cités à l'écran tiennent sur une ligne.
- Le code montré vient de `web/jeu/lisible/` uniquement, comme dans les leçons. Jamais de désassemblage ni de `*.gen.js`.

## Direction artistique

### Intention

Sombre, précis, calme. L'écran d'un développeur, la nuit, éclairé d'une lumière chaude. Le code est le personnage principal ; le donjon n'existe que sous forme de schéma, comme dans l'inspecteur. Les passages sur la machine de 1991 changent de texture : police de terminal, mouvement par paliers.

### Palette

| Rôle | Couleur | Hex |
| --- | --- | --- |
| Fond | nuit | `#0b0d12` |
| Surface (fenêtres de code, cartes) | ardoise | `#151a23` |
| Traits, grille, bits à 0 | gris bleu | `#2a3140` |
| Texte principal | parchemin clair | `#e6e2d6` |
| Texte secondaire, commentaires | gris | `#8a93a3` |
| Accent : élément actif, bits à 1, mots-clés | ocre | `#e0b040` |
| Nombres et adresses hexadécimales | bleu froid | `#7fb4ff` |
| Bogue, danger, valeur fausse | braise | `#e8643c` |
| Résultat juste, validation | vert sauge | `#7fc97f` |

Couleurs du plateau, reprises de l'inspecteur ([web/jeu/vue/inspecteur.js](../../web/jeu/vue/inspecteur.js)) pour que la vidéo et l'outil se lisent pareil :

| Élément | Hex |
| --- | --- |
| mur | `#dddddd` |
| porte fermée | `#ff9933` |
| porte ouverte | `#44ee44` |
| porte secrète pas trouvée | `#bb44ff` |
| monstre | `#ee3333` |
| piège | `#eeee33` (caché : `#777755`) |
| escalier | `#33cccc` |
| meuble | `#aa6633` |
| héros dont c'est le tour | contour `#ffff66` |

### Typographie

Polices libres (licence OFL), à embarquer dans le rendu :

- IBM Plex Sans : titres (64 px, semi-gras), sous-titres (40 px), étiquettes (28 px). Un clin d'œil discret au PC d'IBM.
- IBM Plex Mono : code (30 px, interligne 1,5), valeurs, cartouche.
- VT323 : uniquement dans les plans « machine de 1991 » (registres, instructions du 8086, mémoire), 36 px.

Pas d'italique sauf les commentaires de code. Pas de majuscules forcées, sauf les messages du jeu, cités tels qu'ils s'affichent.

### Mise en page

- Marges de 96 px. Grille de 12 colonnes.
- Plans avec du code : fenêtre de code sur 7 colonnes à gauche, schéma sur 5 colonnes à droite.
- Cartouche permanent en haut à gauche, IBM Plex Mono 24 px, ocre : `LEÇON 03 · LE COMBAT`.
- En haut à droite, un badge qui dit d'où vient ce qu'on voit : `lisible` (ocre, Plex Mono) pour le code réécrit, `1991` (gris, VT323) pour le comportement de la machine.
- Sous-titres en bas, centrés, 2 lignes au plus, sur un bandeau `#0b0d12` à 80 %.
- Fond : trame très discrète de pixels de 6 px (`#2a3140` à 25 %), rappel des 320 × 200 du mode VGA.

### Bibliothèque d'éléments

Ces éléments reviennent dans toutes les vidéos. Les dessiner une fois, les réutiliser.

- **Plateau** : 26 × 19 cases vues de dessus, cases de 32 px (ou un extrait agrandi), sol `#151a23`, murs en traits de 3 px. Pas d'isométrie ni de décor.
- **Pions** : héros en disques de 28 px, ocre, avec une initiale en Plex Sans (B barbare, N nain, E elfe, M mage ou enchanteur) ; monstres en carrés `#ee3333` avec leur numéro. Aucun personnage dessiné.
- **Dé de combat** : carré arrondi de 96 px, `#e6e2d6`, une face par pictogramme plat maison : crâne, bouclier blanc, bouclier noir. Dé de déplacement : mêmes proportions, des points.
- **Octet** : 8 cellules carrées alignées, bit 7 à gauche, numéro du bit au-dessus en Plex Mono 16 px. 1 en ocre, 0 en `#2a3140`. Valeur hexadécimale à droite, en bleu froid.
- **Registre du 8086** : boîte à bord pixelisé, nom en VT323 (`CX`), valeur hexadécimale dedans.
- **Mémoire** : bande d'octets horizontale avec adresses au-dessus (`DS:38FD`).
- **Fenêtre de code** : surface `#151a23`, coins de 12 px, numéros de ligne gris. La ligne commentée reçoit un bandeau ocre à 12 % et une barre ocre de 4 px à gauche. Coloration : mots-clés ocre, nombres bleu froid, commentaires gris italique, le reste parchemin.
- **Pile** : cartes empilées verticalement, la dernière arrivée en haut.
- **Tampon « bogue d'origine »** : cadre braise de 3 px, texte `BOGUE D'ORIGINE` en Plex Mono, posé de biais (−4°).
- **Messages du jeu** : bandeau `#151a23`, texte en majuscules Plex Mono, bord ocre de 2 px.

### Mouvement

- Rythme posé : un seul élément important bouge à la fois.
- Entrées en 400 ms, sortie douce (ease-out cubique) ; sorties en 250 ms. Pas de rebond, pas de zoom brutal.
- Le code s'écrit ligne par ligne (60 ms par ligne), puis la ligne commentée s'allume pendant que la voix en parle.
- Les bits basculent un par un, 80 ms d'écart.
- Plans « machine de 1991 » : animation par paliers, 12 images par seconde, sans interpolation.
- Le bogue : un décalage de couleurs de 2 images (glitch court), puis arrêt sur image et pose du tampon.
- Transitions entre plans : fondu par le noir de 300 ms, ou balayage horizontal ligne par ligne (rappel du faisceau de l'écran) pour entrer dans un plan 1991.

### Son

- Musique originale ou libre de droits, synthétique et douce (chiptune lente, 70 à 90 BPM), à −22 dB sous la voix.
- Bruitages courts et sobres : clic, dés, bascule de bit, tampon. Rien qui vienne du jeu.

## Générique et carton de fin

**Générique (3 s).** Fond nuit. La trame de pixels s'allume ligne par ligne, de haut en bas, comme un balayage d'écran. Titre de la série au centre, Plex Sans 64 px : « Le code de 1991 » (titre de travail). Dessous, en ocre, le numéro et le titre de la leçon. Petit son de mise sous tension.

**Carton de fin (4 s).** « La leçon complète : `cours/NN-sujet.md` », puis l'adresse du dépôt. Le cartouche de la leçon suivante apparaît en bas à droite.

## Bloc de style

À coller en tête de chaque prompt donné à Claude motion, suivi du plan du storyboard.

```text
Animation 1920x1080, 30 i/s, pour une série de vidéos pédagogiques sur la programmation à partir du code d'un jeu PC de 1991. Style sombre, précis, calme, en aplats, sans dégradés ni effets 3D.
Fond #0b0d12 avec une trame discrète de pixels de 6 px (#2a3140 à 25 %). Surfaces #151a23, traits #2a3140, texte #e6e2d6, texte secondaire #8a93a3, accent ocre #e0b040, nombres hexadécimaux #7fb4ff, erreur #e8643c, validation #7fc97f.
Polices : IBM Plex Sans pour les titres et étiquettes, IBM Plex Mono pour le code et les valeurs, VT323 seulement pour les éléments de la machine de 1991 (registres, instructions 8086).
Plateau vu de dessus en cases carrées ; murs #dddddd ; portes fermées #ff9933, ouvertes #44ee44, secrètes #bb44ff ; monstres en carrés #ee3333 numérotés ; héros en disques ocre avec une initiale. Aucun personnage dessiné, aucune image, police ou logo d'un jeu existant.
Code dans une fenêtre #151a23 aux coins de 12 px, numéros de ligne gris, mots-clés ocre, nombres bleu froid, commentaires gris italique ; ligne active surlignée en ocre à 12 % avec une barre ocre à gauche.
Cartouche en haut à gauche en IBM Plex Mono 24 px ocre. Marges de 96 px. Sous-titres en bas sur bandeau sombre.
Mouvement : un élément important à la fois, entrées 400 ms ease-out, pas de rebond. Les passages « machine de 1991 » s'animent par paliers à 12 i/s.
```

## Méthode

1. Un prompt par plan : le bloc de style, le cartouche de la leçon, puis les champs Image, Mouvement et Texte du plan. La voix sert à caler la durée ; elle s'enregistre ou se synthétise à part, et les sous-titres viennent de son texte.
2. Générer d'abord le générique et la bibliothèque d'éléments, puis les réutiliser d'une vidéo à l'autre.
3. Avant le rendu, revérifier chaque extrait de code contre son fichier dans `web/jeu/lisible/` : le code lisible évolue, les storyboards non.
4. Les rendus vidéo restent hors du dépôt (`cours/videos/rendus/`, ignoré par git) : fichiers lourds.

## Storyboards

| N° | Vidéo | Durée |
| --- | --- | --- |
| 1 | [Le hasard et les dés](01-hasard-et-des.md) | 98 s |
| 2 | [Des routines qui attendent](02-routines-par-etapes.md) | 86 s |
| 3 | [Le combat](03-combat.md) | 96 s |
| 4 | [Le déplacement](04-deplacement.md) | 90 s |
| 5 | [Le tour de jeu](05-tour.md) | 96 s |
| 6 | [Les objets et l'inventaire](06-objets.md) | 94 s |
| 7 | [La fouille et la pioche des trésors](07-fouilles.md) | 94 s |
| 8 | [Portes secrètes et pièges](08-portes-secretes.md) | 86 s |
| 9 | [La ligne de vue](09-ligne-de-vue.md) | 88 s |
| 10 | [Le tour des monstres](10-monstres.md) | 86 s |
| 11 | [Les pièges](11-pieges.md) | 86 s |
| 12 | [Les sorts](12-sorts.md) | 86 s |
| 13 | [Les événements de quête](13-evenements.md) | 82 s |
| 14 | [La fin d'une quête](14-fin-de-quete.md) | 86 s |

Chaque storyboard donne, par plan : le minutage, l'image, le mouvement, le texte à l'écran (hors sous-titres) et la voix.
