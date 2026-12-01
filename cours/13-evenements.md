# Leçon 13 : les événements de quête

## Ce qu'on va apprendre

Faire réagir un jeu à ce qui s'est passé plus tôt avec des drapeaux, plutôt qu'avec du code propre à chaque quête partout, et voir ce qu'une fonction « rend » vraiment quand l'appelant lit autre chose que sa valeur de retour.

## Ce que fait le jeu

Certaines quêtes ont des moments scriptés : Sir Ragnar retrouvé déclenche l'alarme, l'or de la mine se révèle faux, une pièce tournante est signalée, la brume de la mort est annoncée dès l'entrée. Le jeu vérifie aussi, après chaque monstre et chaque action importante, si la quête continue : tous les héros sortis ou morts, c'est fini.

## Le code

Le module est [web/jeu/lisible/evenements.js](../web/jeu/lisible/evenements.js).

### Des drapeaux plutôt que du code partout

Quand un héros entre pour la première fois dans une pièce, une fouille ou la mort d'un monstre peut poser un drapeau (`evenementA`, `evenementB`). La boucle du tour (leçon 5) appelle `evenementsQuete` à chaque passage, qui regarde le drapeau de la quête en cours :

```js
case QUETE.ragnar:
  if (d.evenementA < 0x80) return;
  d.evenementA ^= 0x80;                          // on efface « message à afficher »
  return yield* this.messageApresPause(MESSAGE.ragnarTrouve);
```

Le bit 0x80 sert de « message à afficher » : posé par l'événement, effacé quand le message est montré. Le reste de l'octet garde l'information utile (ici, le héros qui a trouvé Sir Ragnar). Celui qui pose le drapeau et celui qui affiche le message ne se connaissent pas : ils partagent seulement un octet.

### Quête finie ?

```js
queteContinue() {
  const d = this.donnees;
  let continue_ = 1;
  if (!this.comparer(d.etatQuete, TOUS_SORTIS)) {
    continue_ = 1;
  } else if (!this.comparer(d.numeroQuete, QUETE.ragnar)) {
    continue_ = 0;
  } else {
    continue_ = this.comparer(d.octet(FICHE_RAGNAR), 0) ? 0 : 1;
  }
  // ...
}
```

`etatQuete` a un bit par héros sorti ou mort ; 0x0F, ce sont les quatre. Dans la 2e quête, Sir Ragnar doit encore être escorté : la quête continue tant qu'il est en jeu.

## Ce qu'en faisait la machine de 1991

Une routine rend son résultat dans un registre (ici AL). Mais après le `ret`, les indicateurs du processeur (zéro, retenue, signe) gardent aussi l'état de la dernière comparaison faite dans la routine. Un appelant peut s'en servir directement, sans retester AL : c'est une instruction de moins. Encore faut-il que la dernière comparaison dise bien ce qu'on croit.

## Le bogue

Un des appelants de `quete_continue`, à la fin d'une attaque ou d'un sort, teste l'indicateur zéro au lieu de AL. Or, hors de la 2e quête, quand tous les héros sont éliminés, la dernière comparaison faite est « numéro de quête = 1 ? », qui est fausse : ZF vaut 0, et l'appelant croit que la quête continue. Le message « LES JOUEURS SONT TOUS ELIMINES » de ce chemin n'est jamais affiché.

Le code lisible doit donc rendre aussi les indicateurs, comme l'original :

```js
comparer(a, b) {
  const difference = (a - b) & 0xff;
  this.machine.zf = difference === 0 ? 1 : 0;
  this.machine.cf = a < b ? 1 : 0;
  this.machine.sf = difference >> 7;
  return difference === 0;
}
```

Ce bogue a été trouvé par le contrôle d'ensemble (`node outils/lisible.mjs 100`) : une première version qui ne rendait que AL faisait diverger huit autres routines (attaques, sorts, monstres, fouille), toutes sur le même octet. C'est l'intérêt de tout revérifier après chaque ajout. Voir [bogues-reecriture.md](../original/notes/bogues-reecriture.md#fin-de-quête).

## Exercices

1. **Observer.** Jouer la 17e quête (les couloirs silencieux) : le message de la brume apparaît-il au premier tour ? Quel drapeau l'empêche de revenir ?

2. **Des drapeaux.** Écrire un petit système d'événements : un objet `drapeaux`, une fonction `declencher(nom, valeur)` qui pose `valeur | 0x80`, et une fonction `traiter()` appelée à chaque tour qui affiche un message pour chaque drapeau marqué, puis efface le bit 0x80. Pourquoi garder la valeur dans les 7 autres bits ?

3. **Valeur et indicateurs.** Écrire en pseudo-assembleur la routine `quete_continue` corrigée, qui finit par `or al, al` avant le `ret` : ZF correspond alors à AL. Pourquoi `lisible.mjs` signalerait-il un écart si on écrivait cette version ?

4. **Aller plus loin.** Chercher dans les leçons 10 et 13 les deux cas où une routine de 1991 répond par un indicateur. Lequel est un oubli, lequel est voulu ?

## Pour aller plus loin

- Les événements de chaque quête : [original/notes/03-regles.md](../original/notes/03-regles.md#événements-de-quête).
- La leçon 5 (la boucle du tour qui appelle ces routines), la leçon 10 (la retenue de `pas_chemin`).
