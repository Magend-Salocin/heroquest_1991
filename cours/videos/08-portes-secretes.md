# Vidéo 8 : portes secrètes et pièges

Leçon : [08-portes-secretes.md](../08-portes-secretes.md) · Cartouche : `LEÇON 08 · PORTES SECRÈTES ET PIÈGES` · Durée : 86 s

Message : fouiller une grille, c'est regarder les bons voisins. La pile rend les valeurs à l'envers, et une variable empruntée doit être rendue propre.

## Plan 1 · 0:00 à 0:10 · Accroche

- **Image** : une pièce vue de dessus, un pion au centre. Sur un mur, un segment violet : une porte secrète pas encore trouvée.
- **Mouvement** : clic sur l'icône de fouille des portes. Le segment violet passe à l'orange, la pièce voisine apparaît en fondu. Bandeau de message.
- **Texte** : message du jeu : « UNE PORTE SECRETE S'OUVRE EN GRINÇANT DANS LE MUR ».
- **Voix** : « L'autre fouille cherche les portes secrètes et les pièges. Une porte trouvée s'ouvre, et révèle la pièce d'à côté. »

## Plan 2 · 0:10 à 0:24 · Notion : trois bords par case

- **Image** : une case agrandie, sa voisine de droite et sa voisine du dessous.
- **Mouvement** : la case s'allume. Son bord gauche et son bord haut s'allument (les siens). Puis le bord gauche de la voisine de droite, qui est son bord droit. Puis le bord haut de la voisine du dessous, qui est son bord bas.
- **Texte** : « son bord + le bord gauche à droite + le bord haut en dessous ».
- **Voix** : « Une case ne range que ses bords gauche et haut. Pour trouver toutes les portes, la fouille regarde donc aussi chez deux voisines : à droite, et en dessous. »

## Plan 3 · 0:24 à 0:38 · Code

- **Image** : la boucle sur les deux voisines de `fouillerCase` ([fouilles.js](../../web/jeu/lisible/fouilles.js)). À droite, l'octet de murs de la voisine, avec ses bits : porte gauche, porte haute, secrète 0x08, révélée 0x04.
- **Mouvement** : la condition `fermee` s'allume : bits porte et secrète posés, révélée éteint. La porte s'ouvre, le bit révélée s'allume. Puis la case elle-même : un occupant `0x32`, fosse cachée, devient `0x33`, fosse connue ; un occupant `0x36`, lance, devient `0`.
- **Texte** : « 0x32 → 0x33 », « 0x36 → 0 ».
- **Voix** : « Une porte secrète, c'est une porte avec le bit secrète. La trouver pose le bit révélée, et on ne la retrouve pas deux fois. Une fosse cachée devient une fosse connue, toujours là. Une lance disparaît. »

## Plan 4 · 0:38 à 0:50 · Machine de 1991

- **Image** : badge `1991`. Une pile verticale, deux registres `BX` et `CX`. À côté, deux variables du dessin de la carte, `ligne_carte` et `position_tuile_carte`.
- **Mouvement** : par paliers, `push BX`, `push CX` ; puis `pop CX`, `pop BX` : l'ordre inverse, chaque valeur retourne chez elle. Ensuite, les deux variables de la carte reçoivent une étiquette provisoire : « porte trouvée », « piège trouvé ».
- **Texte** : « dernier entré, premier sorti ».
- **Voix** : « La pile rend les valeurs dans l'ordre inverse : on empile A puis B, on dépile B, puis A. Et faute de mémoire, la fouille emprunte deux variables qui servent d'habitude à dessiner la carte. »

## Plan 5 · 0:50 à 1:04 · Bogue : la pile à l'envers

- **Image** : la même pile.
- **Mouvement** : `push BX`, `push CX`, puis `pop BX`, `pop CX` : les deux valeurs se croisent en braise. Le calcul suivant donne une adresse qui part loin dans la bande mémoire, entre `DS:A9A5` et `DS:ABAB`, au milieu des variables des messages. Glitch, tampon « bogue d'origine ».
- **Texte** : « BX et CX échangés ».
- **Voix** : « Le code d'origine empile deux registres, puis les dépile dans le même ordre : ils sont échangés. Le piège n'est pas cherché sur la case, mais au milieu des variables des messages. Si l'octet qui s'y trouve ressemble à un piège, le jeu le modifie. »

## Plan 6 · 1:04 à 1:16 · Bogue : la variable empruntée

- **Image** : la variable « piège trouvé », valeur 1, restée d'une fouille précédente.
- **Mouvement** : nouvelle fouille, rien n'est trouvé. Le jeu lit 1 : il sort sans message, la pièce n'est pas marquée fouillée.
- **Texte** : « jamais remise à 0 ».
- **Voix** : « Et la variable empruntée n'est jamais remise à zéro. Si elle vaut encore un, une fouille qui ne trouve rien sort sans un mot. »

## Plan 7 · 1:16 à 1:26 · Défi

- **Image** : un tableau JavaScript qui sert de pile, `push(a)`, `push(b)`, deux `pop()`.
- **Texte** : « Défi : simuler la pile, puis écrire la version correcte. »
- **Voix** : « À vous : simulez la pile avec un tableau, et écrivez la version correcte. Pourquoi le contrôle signalerait-il un écart ? »
