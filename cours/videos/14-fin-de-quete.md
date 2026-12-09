# Vidéo 14 : la fin d'une quête

Leçon : [14-fin-de-quete.md](../14-fin-de-quete.md) · Cartouche : `LEÇON 14 · LA FIN D'UNE QUÊTE` · Durée : 86 s

Message : une table de fonctions indexée par le numéro de quête, une fin commune partagée par toutes, et un test à moitié écrit qui passe inaperçu parce que le cas est rare.

## Plan 1 · 0:00 à 0:10 · Accroche

- **Image** : un pion sur le point d'atteindre une case cyan, l'escalier.
- **Mouvement** : le pion finit son pas sur l'escalier, s'efface. Bandeau de message. Un compteur d'or apparaît : « + 100 ».
- **Texte** : message du jeu : « VOUS AVEZ ECHAPPE INDEMNE A LA QUETE ».
- **Voix** : « Un héros finit son pas sur l'escalier : il sort de la quête. Puis chaque quête a sa propre fin : une prime, un coffre, de l'or qui se révèle faux. »

## Plan 2 · 0:10 à 0:22 · Code : sortir par l'escalier

- **Image** : `*finQuete` ([evenements.js](../../web/jeu/lisible/evenements.js)). À droite, le sprite du héros et l'octet occupant de sa case.
- **Mouvement** : premier test : le sprite bouge encore, sortie. Il s'arrête : test suivant. L'occupant vaut `0x39`, dans la plage `0x38` à `0x3B` : vert sauge. La dernière ligne s'allume.
- **Texte** : « escalier : 0x38 à 0x3B ».
- **Voix** : « À chaque passage de la boucle, le jeu attend que le pas soit fini, puis regarde ce qui occupe la case. L'escalier a quatre codes. »

## Plan 3 · 0:22 à 0:38 · Visualisation : une table de fins

- **Image** : la table `FINS_QUETES`, une adresse de 2 octets par quête. Plusieurs lignes pointent vers la même boîte, `apres_sortie`.
- **Mouvement** : le numéro de quête, multiplié par 2, descend la table et pointe sa ligne. Pour le labyrinthe : `finLabyrinthe`. Pour une quête sans fin particulière : la flèche rejoint `apres_sortie` avec les autres. La version JavaScript apparaît dessous : `FINS[numeroQuete]()`.
- **Texte** : « 2 octets par quête → × 2 ».
- **Voix** : « La suite est choisie dans une table : une adresse de routine par quête. C'est un tableau de fonctions indexé par le numéro de quête. Les quêtes sans fin particulière pointent toutes vers la même routine. »

## Plan 4 · 0:38 à 0:50 · Visualisation : une fin commune

- **Image** : `*finKarlen`, puis `*apresSortie`. Plusieurs boîtes de fins (labyrinthe, Ragnar, Karlen…) qui convergent vers `apresSortie`.
- **Mouvement** : `finKarlen` fait sa part (prime de 100 pièces si Karlen a été trouvé), puis sa flèche rejoint `apresSortie` : redessin, quête continue ?, pause, retour au panneau.
- **Texte** : « chacune fait sa part, puis passe la main ».
- **Voix** : « Chaque fin ne fait que sa part, une prime ou de l'or retiré, puis passe la main à la même routine : redessiner, vérifier si la quête continue, revenir au panneau. »

## Plan 5 · 0:50 à 1:00 · Machine de 1991

- **Image** : badge `1991`. L'instruction `jmp word ptr [bx + table]` en VT323.
- **Mouvement** : par paliers, l'instruction lit l'adresse dans la table et saute. Puis la fin de quête saute à `apres_sortie`, qui revient directement chez l'appelant de `fin_quete`.
- **Texte** : « une instruction, pas de retour en trop ».
- **Voix** : « Sur le 8086, une table de routines coûte une instruction. Et la fin commune n'est pas appelée : on y saute, et elle revient directement chez celui qui avait tout lancé. »

## Plan 6 · 1:00 à 1:18 · Bogue

- **Image** : extrait de plateau autour de l'entrée de la 4e quête. Case de départ (3, 11) repérée, puis (4, 11), (3, 12), (2, 12). Un pion N plus bas dans la colonne 3.
- **Mouvement** : le héros revient chercher de l'or. Test de (3, 11) : la routine compare la colonne du pion N, 3 : « prise », alors que N est loin. (4, 11) est prise par un autre héros. (3, 12) : même colonne, toujours « prise », et c'est pourtant celle qui est retenue. (2, 12) reste grisée : jamais choisie. Glitch, tampon « bogue d'origine ».
- **Texte** : « seule la colonne est comparée ».
- **Voix** : « Pour savoir si une case est prise, la routine compare la colonne de chaque héros, puis la ligne, mais ne lit jamais le résultat de la ligne. Un héros n'importe où dans la colonne suffit. Le cas est si rare que personne ne l'a remarqué. Le code lisible le garde. »

## Plan 7 · 1:18 à 1:26 · Défi et fin de série

- **Image** : `casePriseHeros(fiche, x, y)` corrigée, en vert sauge. Puis le récapitulatif des 14 cartouches, en mosaïque.
- **Texte** : « Défi : corriger le test, et voir lisible.mjs signaler l'écart. »
- **Voix** : « À vous : corrigez le test dans une copie. Si le contrôle signale un écart, c'est la preuve que la correction change le jeu. »
