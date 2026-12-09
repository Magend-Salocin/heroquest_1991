# Vidéo 9 : la ligne de vue

Leçon : [09-ligne-de-vue.md](../09-ligne-de-vue.md) · Cartouche : `LEÇON 09 · LA LIGNE DE VUE` · Durée : 88 s

Message : Bresenham trace une ligne avec des additions et des comparaisons d'entiers. Une seule variable utilisée pour deux rôles suffit à le casser.

## Plan 1 · 0:00 à 0:10 · Accroche

- **Image** : le pion E, une arbalète en pictogramme à côté, et un monstre à quelques cases. Un mur entre eux, en partie.
- **Mouvement** : une ligne de cases s'allume une à une du héros vers le monstre. Une case passe sur le mur : la ligne s'arrête en braise, « pas de vue ». Le monstre se déplace : la ligne passe, en ocre.
- **Texte** : aucun.
- **Voix** : « Pour tirer ou lancer un sort de loin, il faut voir sa cible. Le jeu trace une ligne, case par case. Un mur ou une porte fermée coupe la vue. »

## Plan 2 · 0:10 à 0:28 · Notion : Bresenham

- **Image** : une grille avec le départ (13, 14) et la cible (9, 12). Un compteur « erreur » en jauge horizontale, avec un trait vertical au seuil 4.
- **Mouvement** : à chaque pas, une case avance sur x ; la jauge reçoit +2. Quand elle atteint 4, la case monte d'une rangée et la jauge perd 4. Les cases (12, 14), (11, 13), (10, 13), (9, 12) s'allument et finissent sur la cible.
- **Texte** : « 4 pas en x, 2 en y : changer de rangée 2 fois sur 4 ».
- **Voix** : « On avance d'une case à chaque pas sur l'axe le plus long. À chaque pas, on ajoute l'écart court à une erreur. Dès qu'elle atteint l'écart long, on change de rangée et on retire l'écart long. Pas de division, pas de virgule. »

## Plan 3 · 0:28 à 0:42 · Code

- **Image** : la boucle de tracé ([ligne-de-vue.js](../../web/jeu/lisible/ligne-de-vue.js)), puis le test du bord dans `caseCoupeVue`. La grille du plan 2 en petit.
- **Mouvement** : les trois lignes de la boucle s'allument dans l'ordre, la jauge suit. Puis le test du bord : un mur blanc coupe, une porte orange (fermée) coupe, une porte verte (ouverte) laisse passer.
- **Texte** : aucun.
- **Voix** : « À chaque case, le jeu regarde le bord par lequel on entre. Une porte ne laisse voir que si elle est ouverte. Puis, sauf sur la cible, un meuble ou un personnage peut aussi couper la vue. »

## Plan 4 · 0:42 à 0:54 · Machine de 1991

- **Image** : badge `1991`. Le registre `CX`, coupé en deux moitiés `CH` et `CL`. L'instruction `loop` en VT323.
- **Mouvement** : par paliers, `loop` retire 1 à `CX` et reboucle. Une étiquette « écart en x = 4 » vient se poser sur `CL`, déjà marqué « compteur = 4 ».
- **Texte** : « le même nombre… au départ ».
- **Voix** : « La boucle du 8086 impose son compteur : CX. Au départ, l'écart long et le nombre de pas sont le même nombre. Mais le compteur diminue, et l'écart, lui, ne devrait pas. »

## Plan 5 · 0:54 à 1:10 · Bogue

- **Image** : la grille du plan 2. Deux tracés : le juste en ocre, celui de 1991 en braise.
- **Mouvement** : le seuil de la jauge recule à chaque pas : 4, 3, 2, 1. Le tracé braise monte de plus en plus souvent : (12, 14), (11, 13), (10, 12), (9, 11), et finit à côté de la cible. Glitch, tampon « bogue d'origine ». Puis un mur s'ajoute sur la ligne juste mais pas sur l'autre : le tir passe quand même.
- **Texte** : « le seuil diminue à chaque pas ».
- **Voix** : « Le code d'origine range l'écart dans le compteur de la boucle. Le seuil diminue à chaque pas, et le tracé n'arrive même pas sur la cible. Un tir presque horizontal peut traverser un mur, ou être bloqué par un mur qui n'est pas entre les deux. »

## Plan 6 · 1:10 à 1:20 · Comment on l'a trouvé

- **Image** : sortie de terminal stylisée de `node outils/lisible.mjs 300 ligne_de_vue` : une barre de 300 cas, dont 10 en braise.
- **Mouvement** : les cas défilent ; dix s'arrêtent en braise.
- **Texte** : « 10 écarts sur 300 ».
- **Voix** : « Ce bogue a été trouvé en réécrivant ce code. La première version, avec le bon seuil, donnait dix écarts sur trois cents avec l'original. »

## Plan 7 · 1:20 à 1:28 · Défi

- **Image** : une feuille quadrillée, départ (10, 0), cible (0, 3).
- **Texte** : « Défi : tracer à la main, avec le bon seuil et avec celui de 1991. »
- **Voix** : « À vous : tracez cette ligne sur papier, des deux façons. Le jeu finit en zéro, six. »
