# Vidéo 10 : le tour des monstres

Leçon : [10-monstres.md](../10-monstres.md) · Cartouche : `LEÇON 10 · LE TOUR DES MONSTRES` · Durée : 86 s

Message : une intelligence gloutonne avance sans réfléchir plus loin. Et un indicateur du processeur peut décider d'une règle sans que personne l'ait voulu.

## Plan 1 · 0:00 à 0:10 · Accroche

- **Image** : une pièce, deux héros, trois monstres rouges, l'un grisé (endormi). Le cartouche de phase indique « tour de Morcar ».
- **Mouvement** : les monstres réveillés avancent case par case vers le héros le plus proche, puis attaquent (un éclair de dé). Le monstre endormi lance un dé : 4, il reste gris.
- **Texte** : « réveil sur un 6 ».
- **Voix** : « Après les héros, Morcar joue. Chaque monstre réveillé avance vers un personnage de sa pièce, puis l'attaque. Un monstre endormi ne se réveille que sur un six. »

## Plan 2 · 0:10 à 0:22 · Code : la boucle de Morcar

- **Image** : `*tourMorcar` ([monstres.js](../../web/jeu/lisible/monstres.js)). À droite, la liste des monstres en colonne.
- **Mouvement** : un curseur descend la liste ; après chaque monstre, une petite porte « quête continue ? » s'ouvre. Au troisième, le dernier héros tombe : la porte se ferme, les monstres suivants restent immobiles.
- **Texte** : « testé après chaque monstre ».
- **Voix** : « Morcar fait jouer les monstres un par un, et vérifie après chacun si la quête continue. Si le dernier héros tombe, les suivants ne jouent pas. »

## Plan 3 · 0:22 à 0:40 · Visualisation : glouton contre largeur

- **Image** : écran partagé, la même pièce deux fois : un monstre, un héros, un meuble entre eux.
- **Mouvement** : à gauche, le glouton avance sur l'axe le plus long, bute sur le meuble, essaie l'autre axe, déjà aligné : bloqué, en braise. À droite, un parcours en largeur propage une onde de cases, contourne le meuble et atteint le héros, en vert sauge.
- **Texte** : « glouton » / « parcours en largeur ».
- **Voix** : « Le monstre construit son chemin un pas à la fois. Il essaie de se rapprocher sur un axe, sinon sur l'autre. C'est une méthode gloutonne : rapide, prévisible, mais un simple meuble suffit à le bloquer. Une vraie recherche de chemin, elle, contourne. »

## Plan 4 · 0:40 à 0:50 · Visualisation : qui est libre ?

- **Image** : une case et ses quatre réponses possibles, en cartes : 0 libre, 1 un personnage, 2 un occupant, 3 une autre zone.
- **Mouvement** : le monstre teste la porte de sa pièce : réponse 3, il fait demi-tour.
- **Texte** : « un monstre ne sort jamais de sa pièce ».
- **Voix** : « Pour chaque case, une routine répond : libre, un personnage, un meuble ou un autre monstre, ou une autre zone. Le monstre ne sort jamais de sa pièce. »

## Plan 5 · 0:50 à 1:02 · Machine de 1991

- **Image** : badge `1991`. Trois petites lampes : `ZF` zéro, `SF` signe, `CF` retenue. Une instruction `jae` en VT323.
- **Mouvement** : par paliers, une addition déborde : `CF` s'allume. L'appel revient, `jae` regarde la lampe et choisit sa branche.
- **Texte** : « une réponse rendue par un indicateur ».
- **Voix** : « Le 8086 garde l'état de sa dernière opération dans des indicateurs. Une routine peut répondre par la retenue : c'est rapide, mais la réponse dépend de la dernière instruction qui l'a touchée. »

## Plan 6 · 1:02 à 1:18 · Bogue

- **Image** : un squelette, « déplacement 6 », au bout d'une longue pièce. Un compteur de pas, et la lampe `CF`.
- **Mouvement** : le compteur descend : 5, 4, … 0, mais `CF` reste éteinte : c'est l'avance d'un pointeur qui l'a posée en dernier, et elle ne déborde jamais. Le squelette continue : 8, 10, 14 cases, jusqu'au héros, et attaque. Glitch, tampon « bogue d'origine ».
- **Texte** : « 6 cases prévues, 14 parcourues ».
- **Voix** : « Le chemin devait être limité au déplacement du monstre. Mais la retenue testée ne vient pas du décompte : elle vient d'un pointeur qui ne déborde jamais. La limite ne joue pas : un monstre qui a un chemin libre atteint le héros, quelle que soit la distance. »

## Plan 7 · 1:18 à 1:26 · Défi

- **Image** : la pièce du plan 3, un meuble à placer.
- **Texte** : « Défi : glouton contre largeur, avec un meuble entre les deux. »
- **Voix** : « À vous : programmez les deux, et construisez une pièce où seul l'un des deux atteint le héros. »
