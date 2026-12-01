# Leçon 11 : les pièges

## Ce qu'on va apprendre

Ce qu'est un programme qui écrit dans son propre code, pourquoi on le faisait, et pourquoi on ne le fait plus. Et comment un tirage au hasard dont on ignore le résultat change quand même la suite de la partie.

## Ce que fait le jeu

Un héros qui marche sur une case piégée déclenche le piège à la fin de son pas :

| Piège | Effet |
| --- | --- |
| fosse cachée | « LE SOL S'EFFONDRE SOUS VOS PIEDS » : 1 point de corps |
| fosse connue | un dé de combat ; un crâne et la trappe tient, sinon comme la fosse cachée |
| lance | un dé de combat ; un crâne et elle manque, sinon 1 point de corps |
| chute de pierre | un dé à 6 faces ; sur un 6, sans casque, 1 point de corps ; la case devient un éboulis |

Dans les quêtes 5 et 12, la chute de pierre fait aussi tomber un rocher qui bouche un couloir ailleurs.

## Le code

Le module est [web/jeu/lisible/pieges.js](../web/jeu/lisible/pieges.js).

```js
*piegeDes(piege) {
  const d = this.donnees;
  d.piegeEnCours = 0;
  if (piege === 2) {
    if (this.lancerDeCombat() !== FACE.crane) return yield* this.blesser(MESSAGE.solEffondre);
    yield* this.afficherMessage(MESSAGE.trappeTient);
    return undefined;
  }
  // ...
}
```

Le piège n'est pas appliqué au moment où le héros entre sur la case, mais à la fin de son pas, quand l'animation est finie : `declencherPiege` ne fait rien tant que le sprite du héros est en mouvement. Le déplacement (leçon 4) se contente de noter le piège dans `piegeEnCours`, et la boucle du tour (leçon 5) l'applique au bon moment.

### Le rocher et le code qui se modifie

Quand le rocher tombe sur un héros, `trois_des_un_point` doit se souvenir de l'endroit où poser l'éboulis. Le code de 1991 ne range pas cette adresse dans une variable : il l'écrit **dans son propre code**, à la place de l'opérande d'une instruction `mov bx, 0` placée plus loin. Quand le processeur arrive à cette instruction, il charge l'adresse écrite.

Le code lisible fait la même chose, pour laisser la mémoire identique à celle de l'original :

```js
m.ww(m.cs, OPERANDE_EBOULIS, adresseEboulis);       // écrit dans le code, segment CS
// ...
d.ecrireOctet(m.rw(m.cs, OPERANDE_EBOULIS), EBOULIS);  // relit l'adresse dans le code
```

Le traducteur automatique (`recompiler.py`) doit le savoir : ces octets de code sont relus en mémoire à chaque passage au lieu d'être traduits une fois pour toutes. C'est la liste `CODE_REECRIT` en fin de `quest.gen.js` (voir [web/README.md](../web/README.md#comment-le-code-est-traduit)).

## Ce qu'en faisait la machine de 1991

Sur un 8086, le code et les données sont dans la même mémoire, et rien n'empêche un programme d'écrire dans son code. Le code automodifié économisait une variable, ou quelques cycles : lire une valeur déjà dans l'instruction évite un accès mémoire de plus.

Aujourd'hui, les processeurs gardent le code dans des mémoires cache séparées et l'exécutent en avance : un code qui se réécrit les oblige à tout recharger, et les systèmes interdisent en général d'écrire dans le code, pour la sécurité. La technique a disparu des programmes ordinaires.

## Le bogue

Deux bogues dans `trois_des_un_point` :

```js
this.jeu.combat.compterCranes(3);        // trois dés lancés...
const avant = fiche.pointsCorps;
fiche.pointsCorps = avant - 1;           // ... mais toujours 1 point perdu
if (avant > 1) return undefined;         // le héros survit : pas d'éboulis
```

- Trois dés de combat sont lancés, mais leur résultat n'est pas lu : le héros perd toujours 1 point. Les dés ne servent qu'à faire avancer le générateur de hasard, ce qui change tous les dés qui suivront dans la partie (leçon 1).
- L'éboulis n'est posé que si le héros meurt. S'il survit, le message dit que le rocher « bouche le passage », mais le couloir reste ouvert.

Voir [bogues-reecriture.md](../original/notes/bogues-reecriture.md#pièges).

## Exercices

1. **Observer.** Dans la 1re quête, marcher sur une fosse déjà trouvée (leçon 8) plusieurs fois. Combien de fois la trappe tient-elle ? Comparer à la probabilité d'un crâne (leçon 1).

2. **Lire le code automodifié.** Dans `trois_des_un_point`, l'adresse est écrite à l'offset 0x26C9 du segment de code. Avec la console (`?debug`, `jeu.machine()`), lire `m.rw(m.cs, 0x26c9)` avant et après un rocher. Que vaut-elle au départ ?

3. **Les dés invisibles.** Avec `essai.mjs`, jouer deux fois le même parcours, une fois avec et une fois sans l'appel `compterCranes(3)` (dans une copie). Les dés de déplacement du tour suivant sont-ils les mêmes ? Pourquoi ?

4. **Réécrire sans automodification.** Remplacer l'écriture dans le code par une simple variable JavaScript. Pourquoi `lisible.mjs` signale-t-il alors un écart, alors que le jeu se comporte pareil ?

## Pour aller plus loin

- Les règles des pièges : [original/notes/03-regles.md](../original/notes/03-regles.md#pièges).
- La leçon 8 (trouver les pièges), la leçon 4 (où le piège est noté pendant le pas).
- « Self-modifying code » : l'histoire de la technique, des premiers ordinateurs aux protections contre la copie.
