# Vidéo 1 : le hasard et les dés

Leçon : [01-hasard-et-des.md](../01-hasard-et-des.md) · Cartouche : `LEÇON 01 · LE HASARD ET LES DÉS` · Durée : 98 s

Message : un ordinateur ne tire pas au hasard. Le jeu calcule ses dés à partir de 32 bits et de l'heure du lancement, et ses faces 1 à 4 sortent un peu plus souvent que 5 et 6.

## Plan 1 · 0:00 à 0:10 · Accroche

- **Image** : deux dés de déplacement au centre, qui tournent. En haut à droite, un compteur « tirages : 1 204 » en Plex Mono.
- **Mouvement** : les faces des dés changent à chaque image, le compteur grimpe à la même cadence. Un curseur arrive, clic : les dés s'arrêtent sur 3 et 5, le compteur se fige.
- **Texte** : aucun.
- **Voix** : « Pendant que les dés tournent, le jeu en tire de nouveaux à chaque image. Ceux qui comptent sont ceux de l'instant du clic. Mais d'où viennent-ils ? »

## Plan 2 · 0:10 à 0:22 · Notion

- **Image** : à gauche, une horloge numérique `12:00:00.37`. Une flèche ocre mène à une colonne de nombres qui défile. Puis l'écran se divise : deux colonnes côte à côte, même horloge en tête.
- **Mouvement** : les deux colonnes défilent en même temps ; les nombres sont identiques ligne à ligne, un trait vert sauge les relie.
- **Texte** : « graine », sous l'horloge. « même graine → mêmes dés ».
- **Voix** : « Un ordinateur ne sait pas tirer au hasard. Il calcule une suite qui en a l'air, à partir d'une valeur de départ : la graine. Ici, l'heure du PC au lancement. Même graine, mêmes dés. »

## Plan 3 · 0:22 à 0:36 · Code

- **Image** : fenêtre de code, `tirer(max)` de [hasard.js](../../web/jeu/lisible/hasard.js). À droite, la bande mémoire de 4 octets à `DS:38FD`.
- **Mouvement** : `this.decaler()` s'allume, la bande change de valeur. Puis `% max) + 1` s'allume : l'octet du haut se détache de la bande, `% 6` s'applique, le résultat 3 apparaît.
- **Texte** : `DS:38FD` au-dessus de la bande.
- **Voix** : « L'état du hasard tient en quatre octets de la mémoire du jeu. Chaque tirage le fait avancer d'un pas, puis garde l'octet du haut, modulo le nombre de faces, plus un. »

## Plan 4 · 0:36 à 0:52 · Visualisation : le registre à décalage

- **Image** : 32 cellules en ligne, groupées en 4 octets. Les bits 30 et 27 sont repérés par deux flèches ocre qui descendent vers un nœud `XOR`.
- **Mouvement** : les deux bits s'allument, le nœud calcule 1. Tout glisse d'un cran vers la gauche : le bit de tête tombe hors du cadre, le bit calculé entre à droite. Trois pas lents, puis une dizaine en accéléré.
- **Texte** : à la fin, centré : « 2³¹ − 1 = 2 147 483 647 tirages avant de boucler ».
- **Voix** : « Deux bits sont combinés par un OU exclusif, tout glisse d'un cran, et le résultat entre par la droite. C'est un registre à décalage à rétroaction. Plus de deux milliards de tirages avant de revenir au départ. »

## Plan 5 · 0:52 à 1:04 · Visualisation : un dé presque juste

- **Image** : une grille de 16 × 16 cases, les 256 valeurs d'un octet. Chaque case prend la couleur de son reste modulo 6 (six teintes atténuées).
- **Mouvement** : les cases se regroupent en six colonnes, une par face. Quatre colonnes montent à 43, deux s'arrêtent à 42 ; les deux plus courtes passent en braise.
- **Texte** : « 256 = 6 × 42 + 4 ». Sous les colonnes : « 16,8 % » et « 16,4 % ».
- **Voix** : « Un octet prend 256 valeurs, et 256 n'est pas un multiple de 6. Les faces 1 à 4 sortent un peu plus souvent que 5 et 6. »

## Plan 6 · 1:04 à 1:16 · Machine de 1991

- **Image** : badge `1991`. Quatre boîtes de registre 8 bits côte à côte, et une petite case `CF`, la retenue.
- **Mouvement** : par paliers, chaque octet décale à son tour ; le bit qui sort de l'un saute dans `CF`, puis de `CF` dans l'octet suivant.
- **Texte** : « registres de 16 bits ».
- **Voix** : « Le 8086 n'a que des registres de seize bits. Le code d'origine décale les quatre octets un par un, en faisant passer chaque bit par la retenue du processeur. »

## Plan 7 · 1:16 à 1:30 · Bogue

- **Image** : un compteur de dés en octet, affiché `00`. Badge `1991`.
- **Mouvement** : `−1` s'applique : le compteur fait le tour et affiche `FF`. Glitch, arrêt sur image, tampon « bogue d'origine ». Puis une pluie de 256 dés, et un compteur de crânes qui s'arrête vers 128.
- **Texte** : « 0 dé → 256 dés ».
- **Voix** : « Le nombre de dés est rangé dans un octet, et décrémenté avant le test. Avec zéro dé, il passe à 255, et la boucle en lance 256. Le code lisible le garde : il doit faire exactement comme l'original. »

## Plan 8 · 1:30 à 1:38 · Défi

- **Image** : fenêtre de code avec la fonction `tirer(registre, max)` de l'exercice 2 et l'appel `tirer(0x3a59342b, 6)`.
- **Texte** : « Défi : refaire un tirage à la main, à partir du registre de l'inspecteur. »
- **Voix** : « À vous : refaites un tirage à la main, à partir du registre affiché dans l'inspecteur. »
