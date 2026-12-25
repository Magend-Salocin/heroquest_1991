# Leçon 15 : dessiner le plateau

## Ce qu'on va apprendre

Dessiner une scène en perspective par l'algorithme du peintre (du fond vers l'avant), découper une image en tuiles, et tenir une grille de drapeaux qui retient ce que le joueur a déjà vu.

## Ce que fait le jeu

L'écran principal montre la pièce ou le couloir du héros qui joue, en vue de trois quarts : une fenêtre de 6 × 5 cases. Seules les cases de la zone du héros sont dessinées ; les murs du haut et de gauche font partie du fond, les portes de droite et du bas passent devant les personnages.

La carte (pour viser une attaque, lancer un sort ou regarder, et quand le génie révèle une pièce) montre le plateau entier, case par case, en tuiles de 8 × 8 pixels : les cases déjà vues, leurs murs, les meubles, les monstres et les héros.

Dans l'inspecteur, regarder `indexCaseCourante` (la case de la fenêtre en cours de dessin), `caseDessinee`, et les bits 0x40 (vue) et 0x80 (bordée) de la grille des zones.

## Le code

Les modules sont [web/jeu/lisible/vue.js](../web/jeu/lisible/vue.js) et [web/jeu/lisible/carte.js](../web/jeu/lisible/carte.js).

### Du fond vers l'avant

```js
for (let i = 0; i < CASES_VUE; i++) {
  const decalage = d.octet(ORDRE_CASES_VUE + i);
  const caseZones = (coin + decalage) & 0xffff;
  if ((d.octet(caseZones) & ZONE) === d.zoneHeros) {
    yield* this.appeler(QUEST.dessine_case_vue, { bx: caseZones /* ... */ });
  }
  d.indexCaseCourante = (d.indexCaseCourante + 1) & 0xff;
}
```

La fenêtre n'est pas parcourue ligne par ligne : une table de 30 décalages (`ORDRE_CASES_VUE`) donne l'ordre, de la case la plus au fond à la plus proche. Chaque case recouvre ce qui est derrière elle : c'est l'algorithme du peintre. Le numéro de la case dans cet ordre (`indexCaseCourante`) sert deux fois : il donne la position à l'écran (table `POSITION_CASES`) et la profondeur des sprites (3 × index), pour que les personnages et les portes soient triés de la même façon.

### Une case

```js
*dessinerCaseVue(caseZones) {
  d.caseDessinee = (caseZones + DECALAGE_MURS) & 0xffff;
  yield* this.appeler(QUEST.marque_case_courante, /* ... */);   // vue sur la carte
  yield* this.appeler(QUEST.dessine_sol_case);                  // dalle
  yield* this.appeler(QUEST.murs_case_vue);                     // murs du haut et de gauche
  yield* this.appeler(QUEST.sprite_occupant);                   // monstre ou meuble
  yield* this.appeler(QUEST.bords_zone);
  return this.sauter(QUEST.portes_avant_case);                  // portes de droite et du bas
}
```

Chaque case ne dessine que ses murs du haut et de gauche : le mur de droite d'une case est le mur de gauche de sa voisine. Le plateau range ainsi chaque mur une seule fois (voir la leçon 4). Les portes de droite et du bas, elles, sont des sprites, pour passer devant un héros qui se tient sur la case.

### Les sprites, triés par profondeur

Les personnages, les monstres, les meubles et les portes de devant sont des sprites : 14 enregistrements de 23 octets, redessinés à chaque image par-dessus le fond. Le module [web/jeu/lisible/sprites.js](../web/jeu/lisible/sprites.js) les range d'abord dans une table, à la place 2 × profondeur :

```js
let place = (2 * d.octet(sprite + 1)) & 0xff;
if (d.mot(ORDRE_SPRITES.premier + place) !== PLACE_LIBRE) {
  place = (place - 2) & 0xffff;
  if (d.mot(ORDRE_SPRITES.premier + place) !== PLACE_LIBRE) place = (place + 4) & 0xffff;
}
d.ecrireMot(ORDRE_SPRITES.premier + place, sprite);
```

C'est un tri par casiers (bucket sort) : pas de comparaison entre sprites, un seul passage. La profondeur vaut 3 × le rang de la case (plus 1 pour un personnage, plus 2 pour une porte de devant), d'où trois places par case et des voisines pour les conflits.

### La carte et ce qui a été vu

```js
marquerCaseVue(caseZones) {
  d.ecrireOctet(caseZones, d.octet(caseZones) | VUE | BORDEE);
  // ... la case de droite et celle du dessous deviennent bordées
}
```

Chaque case dessinée dans la vue est marquée vue sur la carte. Ses voisines de droite et du dessous sont marquées « bordées » : la carte dessine les murs qu'elles partagent avec une case vue, sans montrer leur contenu. La carte se dessine en trois passes sur la grille de 26 × 19 : les sols, puis les murs et les occupants, puis les héros.

## Ce qu'en faisait la machine de 1991

Le jeu dessine dans un tampon de 64 000 octets (320 × 200, un octet par pixel), puis l'envoie à l'écran d'un coup. Une position à l'écran se calcule `y × 320 + x` ; le jeu range plutôt, pour chaque case de la fenêtre, une position déjà calculée dans une table, et les murs se placent par un décalage constant depuis le sol de la case. Sur un 8086, une multiplication coûtait plus de 100 cycles : une table et une addition étaient bien plus rapides.

Les images (sols, murs, portes) sont dans un segment à part, celui de GRAPHICS. La copie change de segment de données le temps de lire l'image, puis le rétablit : d'où le `copierImage` du module de base, qui sauve et rend DS.

## Le bogue

`portes_avant_case` regarde d'abord la porte de droite. Si c'est une porte secrète pas encore trouvée, la routine s'arrête là, sans regarder la porte du bas : une porte du bas bien visible n'est alors pas dessinée. De même, `murs_case` ne montre que la porte du haut d'une case qui en a aussi une à gauche.

Et la carte marque « bordée » la case du dessous même pour la dernière rangée, sauf pour une seule case : le bit tombe en dehors de la grille des zones (dans la grille des murs ou entre les deux grilles).

Enfin, des deux places qui gardent l'image d'un meuble déjà décompressée, `prepare_meuble` ne note jamais la seconde : le second type de meuble de la vue fait décompresser tout le fichier FURN à chaque fois. Rien ne se voit, le jeu est seulement plus lent.

Le tri des sprites a aussi sa faille : si les places 2 × profondeur et celle d'avant sont prises, le sprite va à celle d'après sans vérifier qu'elle est libre, et efface de la table le sprite qui s'y trouvait.

Le code lisible garde ces comportements : il doit produire la même image que l'original, octet pour octet.

## Exercices

1. Observer : dans le jeu, choisir l'icône « regarder » au début de la 1re quête pour ouvrir la carte, puis faire quelques pas dans le couloir et la rouvrir. Les cases bordées montrent leurs murs mais pas leur sol.
2. Modifier : dans une copie de `vue.js`, inverser l'ordre du parcours (`i` de 29 à 0). Comparer les captures `node essai.mjs 20 a.png "clic:68:128,attendre:3"` avant et après : les cases du fond recouvrent celles de devant.
3. Aller plus loin : écrire une fonction qui reconstruit la table `ORDRE_CASES_VUE` à partir des positions à l'écran (trier par y, puis par x) et vérifier dans l'inspecteur qu'on retrouve le même ordre.

## Pour aller plus loin

- [original/notes/02-ecrans.md](../original/notes/02-ecrans.md) : l'écran principal et la carte.
- [original/notes/bogues-reecriture.md](../original/notes/bogues-reecriture.md), section « Carte et vue du plateau ».
- Algorithme du peintre : <https://fr.wikipedia.org/wiki/Algorithme_du_peintre>.
