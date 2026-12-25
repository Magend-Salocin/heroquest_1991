# Leçon 17 : le socle, tampon, texte et curseur

## Ce qu'on va apprendre

Dessiner hors de l'écran puis tout montrer d'un coup (double tampon), choisir une version de code selon le matériel par une table de sauts, décrire un texte avec un petit langage de codes de contrôle, et effacer ce qui bouge en recopiant seulement le fond qu'il cachait.

## Ce que fait le jeu

Tout ce qu'on voit passe par trois services de bas niveau. Le jeu dessine dans un tampon en mémoire, de la taille de l'écran, puis l'envoie à la carte vidéo. Il écrit ses textes caractère par caractère, avec des codes qui changent la couleur ou la position. Et il promène un curseur de 16 × 16 pixels qu'il efface et redessine à chaque image.

Au lancement d'une quête, le plateau ne s'affiche pas d'un bloc : il descend du haut de l'écran en 50 étapes, de plus en plus vite. C'est `affiche_tampon_rideau`.

Dans l'inspecteur, regarder `curseur_x` et `curseur_y` (DS:3993, DS:3995) bouger avec la souris, et `curseur_adresse` (DS:3997), la même position comptée en octets depuis le coin de l'écran.

## Le code

Les modules sont [web/jeu/lisible/tampon.js](../web/jeu/lisible/tampon.js), [web/jeu/lisible/texte.js](../web/jeu/lisible/texte.js) et [web/jeu/lisible/curseur.js](../web/jeu/lisible/curseur.js).

### Une version par carte vidéo

Le jeu de 1991 tournait sur quatre types de cartes (VGA, EGA, Tandy, CGA). Chaque routine qui touche à la mémoire vidéo commence de la même façon : elle ajoute le mode vidéo (DS:3190, 8 pour le VGA) à l'adresse d'une table, et saute à l'adresse qu'elle y lit.

```text
mov bx, 0x3f20          ; table des versions de affiche_tampon
add bx, [mode_video]
jmp word ptr [bx]
```

C'est le polymorphisme d'un langage objet, fait à la main : une table de fonctions par « classe » de matériel. Le code lisible ne réécrit que la version VGA, et saute vers le code généré pour les autres :

```js
versionMode(table) {
  const m = this.machine;
  m.bx = (table + this.donnees.mot(MODE_VIDEO)) & 0xffff;
  return this.donnees.mot(m.bx);
}
```

### Le double tampon

En VGA, l'écran fait 320 × 200 pixels, un octet par pixel : 64 000 octets. Le jeu dessine tout dans un tampon de cette taille (segment 1463h), puis `affiche_tampon` le copie en A000h, la mémoire de la carte, en 32 000 mots. Le joueur ne voit jamais une image à moitié dessinée.

```js
for (let mot = 0; mot < MOTS_TAMPON_VGA; mot++) m.ww(SEGMENT_VGA, 2 * mot, m.rw(tampon, 2 * mot));
this.compter(INSTRUCTIONS.afficheVga + MOTS_TAMPON_VGA);
```

Le rideau fait la même copie en 50 étapes. La première copie les 4 dernières lignes du tampon en haut de l'écran ; chaque étape suivante copie 4 lignes de plus, en partant 4 lignes plus haut dans le tampon. L'image glisse donc vers le bas. Entre deux étapes, une boucle vide de (étapes restantes) tours : l'attente raccourcit, le rideau accélère.

### Un texte est un petit programme

Un texte est une suite d'octets terminée par 0. La plupart sont des caractères ; quelques-uns sont des instructions, suivies de leurs paramètres :

```text
01 xx xx   segment où dessiner
10 e f     encre e, fond f
11 l c     aller ligne l, colonne c
12 c l     aller colonne c, ligne l + 4
```

`affiche_texte` ne fait que lire et transmettre ; c'est `affiche_caractere` qui interprète, et qui avance le pointeur sur les paramètres qu'il consomme :

```js
for (;;) {
  const octet = d.octet(m.bp);
  if (octet === 0) return;
  yield* this.appeler(QUEST.affiche_caractere);
  m.bp = (m.bp + 1) & 0xffff;
  this.compter(INSTRUCTIONS_SUIVANT);
}
```

Les messages du jeu sont dans une table (DS:5FC1) : un mot par numéro, l'adresse du texte. `affiche_chaine` va chercher le texte par son numéro.

### Effacer le curseur

Redessiner tout l'écran à chaque mouvement de souris serait trop cher. Le jeu garde une copie du fond sans curseur (FURN). Pour effacer le curseur, `curseur_efface` recopie de cette copie vers le tampon le seul rectangle qu'il occupait (`restaure_rect`). Puis `curseur_dessine` le redessine à la nouvelle place.

Près du bord droit ou du bas, le curseur est rogné : sa largeur devient (320 - x) et sa hauteur (200 - y). L'image est d'abord recopiée, rognée, en DS:46E5, puis dessinée par `copie_image`.

### Copier une image

`copie_image` ([tampon.js](../web/jeu/lisible/tampon.js)) pose chaque image du jeu : BP pixels de large, CX lignes, vers ES:DI, l'octet 0 étant transparent. Elle s'arrête si une ligne commence exactement en FA00h, juste sous le bas de l'écran, ce qui protège le bas du tampon des images posées trop bas :

```js
m.di = (debut + 320) & 0xffff;
if (m.di === FIN_ECRAN) break;
```

### Attendre le joueur

Les attentes du joueur ([attentes.js](../web/jeu/lisible/attentes.js)) relisent les commandes (`lit_commandes` : souris, clavier, manette) jusqu'à ce que la condition voulue soit vraie. `attend_bouton_droit`, qui ferme les messages, veut le bouton droit seul : un clic des deux boutons à la fois ne compte pas. Chaque tour de boucle rend la main à la machine (`sautPris`), sans quoi la page ne reprendrait jamais la main pour recevoir les mouvements de la souris et les touches du navigateur.

```js
*attendreCommandes(finie) {
  for (;;) {
    this.compter(COMMANDE.appel);
    yield* this.appeler(QUEST.lit_commandes);
    this.compter(COMMANDE.test);
    if (finie(this.donnees.octet(COMMANDES))) return;
    yield* this.sautPris();
  }
}
```

### Le lancement

`demarrage` ([demarrage.js](../web/jeu/lisible/demarrage.js)) est le point d'entrée du programme. Il rend à DOS la mémoire qu'il n'occupe pas, lit QUEST.CFG, réserve les blocs des images (`alloue_memoire`, plus petits en EGA), charge les textes de la langue et les graphismes, puis le pilote de son. Chaque échec renvoie au DOS avec un message. Les tailles des blocs sont une simple table :

```js
const BLOCS = {
  0x4e19: [['ecran', 0x59d], ['shopsp', 0xe00], ['odds', 0x656], ['annexe', 0xef4], ...],
};
```

Trois `nop` à 0x0121 occupent la place d'un appel : celui de `ecran_shields`, la protection contre la copie (un bouclier tiré au hasard, dont il fallait taper le numéro). Cette version du jeu ne l'appelle plus ; la routine est restée dans le programme.

## Ce qu'en faisait la machine de 1991

Le jeu attend en comptant : les pauses (`temporise`, `pause_150`, dans [attentes.js](../web/jeu/lisible/attentes.js)) et le rideau sont des boucles vides. Leur durée dépend donc de la vitesse du processeur. Le portage compte les instructions au lieu du temps, et chaque routine réécrite doit coûter autant que l'originale. Un écart de deux instructions par texte affiché suffisait à décaler le jeu : sur la même capture, le dé de déplacement de la première quête s'arrêtait plus tôt.

Le total ne suffit pas toujours. La machine du portage exécute le jeu par tranches et met à jour l'horloge du BIOS entre deux tranches ; le code généré s'arrête à un saut dès que sa tranche est épuisée. Une routine lisible qui compterait 760 000 instructions d'un coup (la décompression de l'écran de fond, [decompression.js](../web/jeu/lisible/decompression.js)) déborderait de plusieurs tranches. Les routines longues comptent donc bloc par bloc et rendent la main aux mêmes sauts :

```js
this.compter(4 + CHAINE);                        // movsb ; inc dx ; dec cx ; jne
if (this.ecrire(this.lire())) { /* fin */ }
yield* this.sautPris();                          // le jne est pris : fin de tranche ?
```

Voir le paragraphe sur le temps dans [web/README.md](../web/README.md#code-lisible).

## Le bogue

En VGA, `restaure_rect_es` copie par mots (`movsw`) mais prend la largeur en pixels pour nombre de mots : elle recopie deux fois la largeur demandée. Pour le survol de l'armurerie, la copie déborde sur le début de la ligne suivante. Rien ne se voit, car la source est la copie du fond, identique au tampon à cet endroit. `restaure_rect`, la routine sœur, copie bien octet par octet.

Le code lisible garde ce comportement (voir [original/notes/bogues-reecriture.md](../original/notes/bogues-reecriture.md), section « Socle »).

## Exercices

1. Observer : lancer une quête et compter les étapes du rideau. Retrouver dans `afficherRideau` pourquoi la dernière étape copie tout l'écran.
2. Modifier : dans une copie de `texte.js`, écrire un texte de test en DS:7000 avec un code 11 puis un code 10, comme le scénario `affiche_texte` de [outils/lisible.mjs](../outils/lisible.mjs), et l'afficher.
3. Aller plus loin : écrire en JavaScript une fonction qui décode un texte du jeu (caractères et codes 01, 10, 11, 12) en une liste d'instructions lisibles.

## Pour aller plus loin

- [original/notes/01-socle.md](../original/notes/01-socle.md) : le socle du jeu (configuration, vidéo, fichiers, son).
- La leçon 15 pour les sprites du plateau, la leçon 16 pour la sauvegarde du fond sous un message.
- Double tampon : <https://en.wikipedia.org/wiki/Multiple_buffering>.
