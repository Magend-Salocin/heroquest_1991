# Leçon 14 : la fin d'une quête

## Ce qu'on va apprendre

Choisir un traitement selon un numéro avec une table de fonctions, partager une même fin entre plusieurs traitements, et voir comment un test à moitié écrit passe inaperçu quand le cas qui le révèle est rare.

## Ce que fait le jeu

Un héros qui finit son pas sur l'escalier sort de la quête : « VOUS AVEZ ECHAPPE INDEMNE A LA QUETE ». Puis chaque quête a sa propre fin : 100 pièces au premier sorti du labyrinthe, une prime pour le sauveur de Sir Ragnar, le coffre du prince Magnus à garder ou à rendre, l'or de la mine qui se révèle faux. Un héros mort sort aussi de la quête. Quand il n'en reste plus aucun, « LES JOUEURS SONT TOUS ELIMINES », même s'ils sont tous sortis vivants.

Dans l'inspecteur, la fiche du héros perd son premier octet (0 : absent) et `etatQuete` gagne un bit par héros sorti ou mort.

## Le code

Le module est [web/jeu/lisible/evenements.js](../web/jeu/lisible/evenements.js).

### Sortir par l'escalier

```js
*finQuete() {
  const d = this.donnees;
  if (d.octet(d.adresseSpriteCourant) !== SPRITE_AU_REPOS) return undefined;
  const fiche = d.ficheCourante;
  const occupant = d.octet(fiche.caseMurs + 0x200);
  if (occupant < ESCALIER.premier || occupant > ESCALIER.dernier) return undefined;
  // ... le héros sort, son tour s'arrête
  yield* this.afficherMessage(MESSAGE.echappe);
  return this.sauter(d.mot(FINS_QUETES + ((2 * d.numeroQuete) & 0xff)));
}
```

`fin_quete` est appelée à chaque passage de la boucle du tour. Elle attend que l'animation du pas soit finie (sprite au repos), puis regarde ce qui occupe la case : l'escalier a les codes 0x38 à 0x3B.

La dernière ligne choisit la suite dans une table : `FINS_QUETES` contient une adresse de routine par quête, rangées les unes après les autres (2 octets chacune, d'où le `2 *`). C'est un tableau de fonctions indexé par le numéro de quête. Les quêtes sans fin particulière pointent toutes vers la même routine, `apres_sortie`. En JavaScript moderne, on écrirait :

```js
const FINS = [finLabyrinthe, finRagnar, apresSortie, finOrPrince /* ... */];
yield* FINS[numeroQuete]();
```

### Une fin commune

Chaque fin de quête se termine par la même routine :

```js
*apresSortie() {
  yield* this.appeler(QUEST.redessine_plateau);
  yield* this.appeler(QUEST.quete_continue);
  if ((this.machine.ax & 0xff) === 0) yield* this.afficherMessage(MESSAGE.tousElimines);
  yield* this.appeler(QUEST.pause_150);
  this.retourAuPanneau();
  return undefined;
}
```

Les fins propres aux quêtes ne font que leur part (une prime, un or retiré), puis passent la main :

```js
*finKarlen() {
  if (this.donnees.evenementB !== 0xff) yield* this.messageEtOr(MESSAGE.primeKarlen, 100);
  return yield* this.apresSortie();
}
```

`evenementB` vaut FFh tant que Karlen n'a pas été trouvé (leçon 13 : les drapeaux d'événements).

### Le coffre du prince

La 4e quête est la plus longue : le héros qui rapporte le coffre choisit de le garder ou de le rendre ; s'il reste de l'or dans le donjon, il peut y retourner. Il repart alors de la case de départ, (3, 11), ou d'une case voisine si un autre héros s'y trouve :

```js
caseDeRetour(fiche) {
  const { x, y } = DEPART_OR_PRINCE;
  if (!this.colonnePriseHeros(fiche, x)) return { x, y };
  if (!this.colonnePriseHeros(fiche, x + 1)) return { x: x + 1, y };
  if (this.colonnePriseHeros(fiche, x)) return { x, y: y + 1 };
  return { x: x - 1, y: y + 1 };
}
```

Le nom de la fonction lisible annonce déjà le bogue.

## Ce qu'en faisait la machine de 1991

Sur le 8086, une table de routines coûte une seule instruction : `jmp word ptr [bx + table]` saute à l'adresse lue dans la table. C'est plus court et plus rapide qu'une suite de comparaisons « quête 1 ? quête 2 ? ». La même instruction sert aux événements de fouille (leçon 7) et aux sorts (leçon 12).

Pour la fin commune, pas besoin d'appel : chaque fin de quête saute (`jmp`) vers `apres_sortie`, qui revient directement à celui qui avait appelé `fin_quete`. Le code lisible l'écrit `return yield* this.apresSortie()` : un appel terminal.

## Le bogue

Pour savoir si une case est prise, la routine `case_prise_heros` compare la colonne de chaque autre héros, puis sa ligne. Mais l'instruction qui répond « prise » suit la comparaison de la ligne sans en lire le résultat : il suffit qu'un héros soit dans la même colonne.

```js
// case_prise_heros : seule la colonne x est comparée
while (restantes > 0 && (adresse === fiche || d.octet(adresse + 1) !== x)) { /* fiche suivante */ }
```

Conséquences : un héros n'importe où dans la colonne 3 suffit à refuser (3, 11). Le troisième essai, (3, 12), est dans la même colonne que le premier : il est toujours « pris », et le code retient ce dernier essai justement quand il est pris : le héros y est placé même si la case est occupée. La case (2, 12) n'est jamais choisie. Les fiches des héros sortis ou morts comptent aussi.

Ce cas n'arrive que dans une quête, quand un héros revient chercher de l'or alors qu'un autre est près de l'entrée : assez rare pour que personne ne le remarque. Le code lisible le garde, comme tous les bogues de l'original. Voir [bogues-reecriture.md](../original/notes/bogues-reecriture.md#fin-de-quête), qui relève aussi deux primes dont le message ne dit pas le bon montant.

## Exercices

1. **Observer.** Jouer la 1re quête et sortir deux héros par l'escalier. Lequel reçoit les 100 pièces ? Dans l'inspecteur, quel octet compte les héros sortis ?

2. **Une table de fonctions.** Réécrire `finQuete` avec un tableau JavaScript de méthodes indexé par le numéro de quête, sans `sauter`. Que faut-il mettre dans les cases des quêtes sans fin particulière ? Vérifier avec `node outils/lisible.mjs 60 fin_quete` : la mémoire doit rester identique.

3. **Corriger le test.** Dans une copie, écrire une `casePriseHeros(fiche, x, y)` qui compare aussi la ligne et ignore les fiches vides, et une `caseDeRetour` qui prend la première case vraiment libre. `lisible.mjs 60 case_prise_heros` doit signaler des écarts : pourquoi est-ce la preuve que la correction change le jeu ?

4. **Aller plus loin.** Dans la 2e quête, l'alarme de Sir Ragnar inverse un bit de chaque monstre au lieu de l'effacer (`alarmeRagnar`). Quels monstres en profitent, lesquels disparaissent ? Comparer avec la remise à zéro de ce bit quand un héros voit une zone.

## Pour aller plus loin

- Les fins de chaque quête et la mort d'un héros : [original/notes/03-regles.md](../original/notes/03-regles.md#fin-de-quête).
- La leçon 13 (les drapeaux d'événements, `quete_continue`), la leçon 7 (une autre table de routines : les événements de fouille).
