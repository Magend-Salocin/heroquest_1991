# Vidéo 4 : le déplacement

Leçon : [04-deplacement.md](../04-deplacement.md) · Cartouche : `LEÇON 04 · LE DÉPLACEMENT` · Durée : 90 s

Message : un plateau se range dans des tableaux à une dimension, un mur n'est écrit qu'une fois, et une recherche en profondeur bien coupée trouve le chemin du héros.

## Plan 1 · 0:00 à 0:10 · Accroche

- **Image** : plateau complet 26 × 19, murs blancs, portes oranges et vertes. Le pion E (elfe) dans une pièce.
- **Mouvement** : un curseur clique une case de l'autre côté d'une porte. Le chemin se dessine en pointillés ocre, contourne un meuble, passe la porte ; le pion le suit case par case.
- **Texte** : aucun.
- **Voix** : « Un clic sur le plateau, et le héros trouve tout seul le plus court chemin, sans traverser ni mur, ni meuble, ni porte secrète. »

## Plan 2 · 0:10 à 0:24 · Notion : trois grilles

- **Image** : la grille 2D du plateau.
- **Mouvement** : les rangées se détachent et s'alignent bout à bout en une longue bande. Une case s'allume, son index s'affiche : `y × 26 + x`. Ses quatre voisines s'allument avec `−26`, `+1`, `+26`, `−1`. Puis trois bandes s'empilent en couches décalées : zones, murs, occupants, reliées par « + 512 ».
- **Texte** : « (x, y) → y × 26 + x ».
- **Voix** : « Le plateau est rangé dans trois tableaux d'octets, l'un après l'autre : les zones, les murs, les occupants. Les voisines d'une case sont à plus ou moins un, et plus ou moins vingt-six. Pour passer des murs d'une case à son occupant, on ajoute 512. »

## Plan 3 · 0:24 à 0:38 · Code : les murs sans doublon

- **Image** : deux cases voisines agrandies. À gauche, `MUR`, `PORTE` et la table des pas, lignes `gauche` et `droite` ([deplacement.js](../../web/jeu/lisible/deplacement.js)).
- **Mouvement** : le mur commun aux deux cases clignote : il appartient à la case de droite, comme bord gauche. Le pion veut aller à droite : la flèche de lecture saute sur la case d'arrivée. Il veut aller à gauche : elle reste sur la case de départ. `surArrivee: true` puis `false` s'allument en même temps.
- **Texte** : « chaque case ne garde que ses bords gauche et haut ».
- **Voix** : « Un mur entre deux cases n'est rangé qu'une fois : chaque case garde son bord gauche et son bord haut. Pour aller à droite, on lit donc la case d'arrivée. Tout ce qui change d'une direction à l'autre tient dans une table. »

## Plan 4 · 0:38 à 0:56 · Visualisation : chercher un chemin

- **Image** : extrait de plateau de 8 × 6 cases, le héros et la case visée. Une grille de petits chiffres gris, les profondeurs.
- **Mouvement** : depuis le héros, des branches partent dans l'ordre haut, droite, bas, gauche, et s'enfoncent. Les branches coupées virent en braise et se rétractent : trop longues, cible trop loin sur un axe, case déjà atteinte en moins de pas (le chiffre de profondeur s'allume). Un premier chemin arrive ; les suivants doivent être au moins aussi courts. Le meilleur reste en ocre.
- **Texte** : trois étiquettes au moment de chaque coupe : « trop de pas », « trop loin », « déjà vu plus court ».
- **Voix** : « Le jeu essaie les quatre directions, puis recommence depuis chaque case atteinte : une recherche en profondeur. Explorer tous les chemins serait trop long. Trois coupes élaguent l'arbre, et une grille garde le plus petit nombre de pas pour chaque case. »

## Plan 5 · 0:56 à 1:08 · Machine de 1991

- **Image** : badge `1991`. Une zone de mémoire remplie du texte du briefing, en lignes grises illisibles (barres, pas de vrai texte).
- **Mouvement** : par paliers, la grille des profondeurs s'écrit par-dessus, ligne par ligne, et recouvre le texte. À côté, une pile d'appels monte d'une carte par case essayée, jusqu'à 24.
- **Texte** : « 512 octets réutilisés ».
- **Voix** : « Pas de mémoire en trop sur un PC de 640 Ko : la grille des profondeurs est écrite par-dessus le texte du briefing, qui ne sert plus. Et la recherche est récursive : un appel de plus par case, au plus vingt-quatre. »

## Plan 6 · 1:08 à 1:22 · Bogue

- **Image** : couloir étroit, pion E, pion N devant lui, case visée derrière N.
- **Mouvement** : à la flèche, E bute contre N : refus (petit choc gris). Au clic sur la case derrière, E avance et traverse N. Glitch, arrêt sur image au moment où les deux pions se chevauchent, tampon « bogue d'origine ».
- **Texte** : « le pas automatique saute le test des héros ».
- **Voix** : « Un pas à la flèche refuse une case occupée par un autre héros. Le pas automatique, lui, saute ce test. En cliquant derrière un héros, on passe à travers lui. »

## Plan 7 · 1:22 à 1:30 · Défi

- **Image** : la même pièce, une onde de chiffres qui se propage depuis le héros, 1, 2, 3…
- **Texte** : « Défi : un parcours en largeur, avec une file au lieu de la récursion. »
- **Voix** : « À vous : écrivez un parcours en largeur. Pourquoi trouve-t-il le plus court chemin sans aucune coupe ? »
