# Vidéo 7 : la fouille et la pioche des trésors

Leçon : [07-fouilles.md](../07-fouilles.md) · Cartouche : `LEÇON 07 · LA FOUILLE ET LA PIOCHE` · Durée : 94 s

Message : une pioche de cartes, c'est un tableau terminé par une sentinelle, qu'on tire par le dessus et complète par le dessous. Le numéro d'une carte dit ce qu'elle fait, par plages.

## Plan 1 · 0:00 à 0:10 · Accroche

- **Image** : un pion dans une pièce, l'icône de fouille du trésor. Une carte face cachée au-dessus du pion.
- **Mouvement** : clic sur l'icône, la carte se retourne : « or ». Deuxième fouille dans une autre pièce : « potion ». Troisième : « monstre errant », un carré rouge apparaît à côté du pion.
- **Texte** : aucun.
- **Voix** : « Fouiller une pièce, c'est tirer une carte trésor : de l'or, une potion, rien, un piège, ou un monstre errant. Comment ranger un paquet de cartes avec quelques octets ? »

## Plan 2 · 0:10 à 0:22 · Notion : la sentinelle

- **Image** : une rangée de 25 cases numérotées, suivie d'une case `FF` en bleu froid, cerclée d'ocre.
- **Mouvement** : un curseur de lecture parcourt la rangée et s'arrête net sur `FF`.
- **Texte** : « FF = fin de la pioche ».
- **Voix** : « La pioche est une suite d'octets : les numéros des cartes, puis FF. Aucune carte ne vaut FF : c'est une sentinelle, qui marque la fin. Pas besoin de ranger la longueur. »

## Plan 3 · 0:22 à 0:38 · Code : une file

- **Image** : `tirerCarte` puis `remettreCarte` ([fouilles.js](../../web/jeu/lisible/fouilles.js)). La rangée de cartes au-dessus.
- **Mouvement** : la carte de tête se soulève ; toutes les autres remontent d'un cran, `FF` compris. Une carte d'or est remise : elle se pose à la place de `FF`, un nouveau `FF` derrière elle. Puis une potion tirée sort du cadre et ne revient pas ; la rangée raccourcit.
- **Texte** : « premier entré, premier sorti ». À la fin : « les potions ne reviennent pas ».
- **Voix** : « On tire au début, on remet à la fin : c'est une file. L'or, l'arbalète et le monstre errant sont remis. Les potions sortent du jeu jusqu'à la quête suivante : la pioche s'appauvrit au fil des fouilles. »

## Plan 4 · 0:38 à 0:52 · Visualisation : des plages de valeurs

- **Image** : une règle graduée de 0 à 24, découpée en plages colorées : 0 à 8 or, 9 à 13 potion, 14 et 15 potions spéciales, 16 rien, 17 à 19 arbalète, 20 à 24 monstre errant.
- **Mouvement** : un numéro tiré, 11, tombe sur la règle et s'arrête dans la plage « potion ». Son rang dans la plage, 2, va chercher la bonne ligne dans une petite table de potions.
- **Texte** : les noms des plages.
- **Voix** : « Le numéro de la carte dit ce qu'elle fait, par plages. À l'intérieur d'une plage, son rang indexe une table : l'or, la potion ou le message de chaque carte. Toutes les cartes d'une sorte partagent le même code. »

## Plan 5 · 0:52 à 1:06 · Visualisation : passer la main

- **Image** : deux colonnes. À gauche, trois cartes d'appel empilées : « fouille », « carte », « message ». À droite, les mêmes, mais « carte » est remplacée par « message ».
- **Mouvement** : à gauche, les retours remontent une carte à la fois, trois flèches. À droite, un saut direct : le message revient d'un coup chez « fouille », une seule flèche.
- **Texte** : « appel terminal ».
- **Voix** : « Beaucoup de cartes finissent par un message. Le code ne fait pas : appeler le message, revenir, puis revenir encore. Il saute au message, qui reviendra directement chez celui qui a lancé la fouille. »

## Plan 6 · 1:06 à 1:16 · Machine de 1991

- **Image** : badge `1991`. La rangée de 25 octets, et deux instructions en VT323 : `lodsb`, `loop`.
- **Mouvement** : par paliers, `lodsb` lit un octet et avance, `loop` décompte. En surimpression pâle, une file circulaire en anneau, barrée d'un « plus rapide, plus compliqué ».
- **Texte** : « 25 cartes : la simplicité gagne ».
- **Voix** : « Faire remonter vingt-cinq octets coûte une petite boucle, et le 8086 a des instructions faites pour ça. Une file circulaire irait plus vite, mais pour vingt-cinq cartes, la simplicité l'emporte. »

## Plan 7 · 1:16 à 1:30 · Bogue

- **Image** : une liste de monstres numérotés 1 à 5, chacun avec un état : réveillé (ocre) ou endormi (gris). Un pion « monstre 3 » dans la pièce.
- **Mouvement** : le numéro 3 passe par un premier `−1` (l'appelant) : 2. Puis un second `−1` (la routine) : 1, en braise. La flèche pointe le monstre précédent dans la liste, endormi : la fouille est permise alors que le monstre 3 est réveillé. Glitch, tampon « bogue d'origine ».
- **Texte** : « −1 deux fois ».
- **Voix** : « Avant de fouiller, le jeu vérifie qu'aucun monstre de la pièce n'est réveillé. Mais il retire un au numéro du monstre, et la routine appelée le retire aussi. C'est l'état du voisin qui est regardé. »

## Plan 8 · 1:30 à 1:34 · Défi

- **Image** : signature `class Pioche { tirer() { } remettre(carte) { } }`.
- **Texte** : « Défi : une classe Pioche, et un mélange de Fisher-Yates. »
- **Voix** : « À vous : écrivez la pioche avec un tableau JavaScript, et comptez les potions. »
