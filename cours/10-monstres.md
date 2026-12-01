# Leçon 10 : le tour des monstres

## Ce qu'on va apprendre

Écrire une « intelligence » de monstre très simple, qui avance vers sa cible sans réfléchir plus loin (une méthode gloutonne), la comparer à une vraie recherche de chemin, et voir comment un indicateur du processeur, la retenue, peut décider d'une règle sans que personne l'ait voulu.

## Ce que fait le jeu

Après les héros, Morcar joue : chaque monstre réveillé cherche le premier personnage de sa pièce qu'il peut atteindre, avance case par case jusqu'à lui, puis l'attaque. Un monstre endormi ne se réveille que sur un 6 ; un monstre pris dans une tempête passe son tour.

L'en-tête de l'inspecteur indique « tour de Morcar » pendant ce temps, et la grille des occupants montre les monstres (en rouge) qui se déplacent.

## Le code

Le module est [web/jeu/lisible/monstres.js](../web/jeu/lisible/monstres.js).

### La boucle de Morcar

```js
*tourMorcar() {
  yield* this.appeler(QUEST.plateau_ciblage);
  for (let n = 0; n < NOMBRE_MONSTRES; n++) {
    yield* this.appeler(QUEST.tour_monstre, { di: TABLES.monstres + TAILLE_MONSTRE * n });
    yield* this.appeler(QUEST.quete_continue, /* ... */);
    if ((this.machine.ax & 0xff) === 0) return undefined;   // quête finie : on s'arrête
  }
  // ... le voile de brume des héros ne dure qu'un tour
}
```

Le test de fin de quête après chaque monstre compte : si le dernier héros meurt, les monstres suivants ne jouent pas.

### Une intelligence gloutonne

`monstreVise` construit le chemin un pas à la fois. À chaque pas, il essaie de se rapprocher sur un axe ; si c'est impossible (déjà aligné, ou case occupée), sur l'autre ; puis il recommence par le premier :

```js
const [premier, second] = enX.ecart < enY.ecart ? ['y', 'x'] : ['x', 'y'];
for (;;) {
  let resultat = essayer(premier);
  if (resultat === 'impossible') {
    resultat = essayer(second);
    if (resultat === 'impossible') return this.finVise(RESULTAT.bloque);
  }
  if (resultat === 'attaque') return this.finVise(RESULTAT.attaque);
  // ...
}
```

C'est une méthode **gloutonne** : elle prend toujours le pas qui rapproche, sans jamais reculer ni contourner. Elle est rapide et prévisible, mais un simple meuble entre le monstre et le héros suffit à le bloquer. Comparer avec la recherche de chemin du héros (leçon 4), qui explore toutes les possibilités dans la limite de ses cases.

### Qui est libre ?

`caseLibre` répond pour une case : 0 libre, 1 un personnage, 2 un occupant (meuble, autre monstre), 3 une autre zone. Le monstre ne sort donc jamais de sa pièce.

## Ce qu'en faisait la machine de 1991

Le 8086 garde le résultat de sa dernière opération dans des indicateurs : zéro, signe, retenue (CF, posée quand une addition déborde). Une routine peut « rendre » une réponse par un indicateur : l'appelant fait un saut conditionnel juste après l'appel (`jae` saute si la retenue est à 0). C'est rapide, mais fragile : la réponse dépend de la dernière instruction qui a touché l'indicateur.

## Le bogue

Le chemin d'un monstre devait être limité par son déplacement : 6 cases pour un squelette, 10 pour un gobelin. `pasChemin` décompte bien ce déplacement, et l'appelant teste ensuite la retenue pour savoir s'il faut s'arrêter. Mais la dernière instruction qui pose la retenue n'est pas le décompte (`dec` ne la touche pas) : c'est l'avance du pointeur dans la liste des pas, qui ne déborde jamais.

```js
const suivante = place + 2;
d.prochainPasMonstre = suivante;
d.longueurChemin += 1;
d.deplacementRestant -= 1;
this.machine.bx = place;
return suivante > 0xffff;              // retenue : toujours fausse
```

La limite ne joue donc jamais : un monstre qui a un chemin libre vers un héros de sa pièce l'atteint et l'attaque, quelle que soit la distance. Un autre bogue : `caseLibre` ne regarde que les quatre premières fiches. Sir Ragnar, le cinquième personnage, ne bloque jamais un monstre. Les deux sont dans [bogues-reecriture.md](../original/notes/bogues-reecriture.md#monstres).

## Exercices

1. **Observer.** Placer un héros au bout d'une longue pièce, loin d'un monstre réveillé, et finir le tour. Le monstre traverse-t-il toute la pièce ? Comparer avec son déplacement dans la table des monstres ([03-regles.md](../original/notes/03-regles.md#monstres)).

2. **Glouton contre largeur.** Avec `etat.json` (leçon 4), écrire la version gloutonne (`essayer` sur un axe, puis l'autre) et un parcours en largeur. Construire une pièce avec un meuble entre le monstre et le héros : lequel des deux atteint le héros ?

3. **Corriger, dans une copie.** Faire que `pasChemin` rende `true` quand `deplacementRestant` tombe à 0. Les monstres s'arrêtent-ils en chemin ? `node outils/lisible.mjs 100 monstre_vise` doit signaler des écarts.

4. **Aller plus loin.** Le chemin est construit en entier avant que le monstre bouge. Pourquoi est-ce plus simple pour l'affichage, et qu'est-ce qui pourrait mal tourner si un autre monstre bougeait entre-temps ?

## Pour aller plus loin

- Les règles des monstres et la table des types : [original/notes/03-regles.md](../original/notes/03-regles.md#monstres).
- La leçon 3 (le combat qui suit), la leçon 4 (la recherche de chemin du héros).
- « Greedy algorithm » et « breadth-first search » sous leur nom anglais.
