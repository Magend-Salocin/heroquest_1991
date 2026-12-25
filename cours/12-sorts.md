# Leçon 12 : les sorts

## Ce qu'on va apprendre

Choisir une fonction dans une table (des pointeurs de fonctions), factoriser la fin commune de plusieurs fonctions, et voir ce qui arrive quand une même variable désigne tantôt un héros, tantôt un monstre.

## Ce que fait le jeu

Le mage et l'elfe connaissent des sorts, un par élément : eau, air, feu, terre, trois sorts chacun. Le joueur clique l'icône des sorts, choisit un sort, puis sa cible. Chaque sort ne sert qu'une fois par quête.

| Sort | Effet |
| --- | --- |
| voile de brume, vent rapide, courage, peau de pierre, traversée de la roche | un effet sur la fiche de la cible, pour son prochain tour ou sa prochaine défense |
| eau de guérison, guérison du corps | +4 points de corps, sans dépasser ceux du départ |
| sommeil, tempête | la cible s'endort ou passe son tour ; un bouclier blanc fait résister au sommeil |
| boule de feu, feu de colère | des dégâts ; chaque bouclier blanc en retire un ; un monstre touché meurt |
| génie | cinq dés de combat contre la cible, ou la pièce révélée |

## Le code

Le module est [web/jeu/lisible/sorts.js](../web/jeu/lisible/sorts.js) : le lancement (choix du sort et de la cible, ligne de vue) et les effets.

### Le lancement

Après le choix du sort dans l'inventaire et le clic sur une cible, `lancerSort` retire le sort de la fiche (une fois par quête), joue son son, puis vérifie qu'on voit la cible :

```js
if (SANS_VUE.includes(sort)) return this.effet();          // génie, feu de colère
this.poserRegistres({ al: d.herosVise });
if (d.herosVise === fiche.type) return this.effet();       // sur soi-même
yield* this.appeler(QUEST.adresse_case_perso);
const zone = m.ax & 0xff;
if (zone >= PREMIERE_PIECE) {
  const zoneCible = d.octet(d.caseDesignee - DECALAGE_GRILLE_ZONES) & 0x3f;
  if (zoneCible === zone) return this.effet();               // même pièce
}
```

Les tests les moins chers passent d'abord : le numéro du sort, puis la cible, puis la zone. La ligne de vue (leçon 9), qui parcourt des cases une à une, ne vient qu'en dernier. Dans une pièce, tout le monde se voit ; dans un couloir (zones 1 à 20), il faut tracer la ligne.

### Une table de routines

Le jeu ne teste pas « si sort 1… si sort 2… ». Une table, `effets_sorts`, range l'adresse de la routine de chaque sort. Le lancement lit l'adresse du sort choisi et y saute :

```text
effet = effets_sorts[sort - 1]
saut vers effet, avec AL = cible (0 à 4 un héros, 5 un monstre) et SI = sa fiche
```

C'est un **pointeur de fonction**. En JavaScript, on écrirait un tableau de fonctions :

```js
const EFFETS = [sortBrume, sortGuerison, sortSommeil /* ... */];
EFFETS[sort - 1](cible);
```

Le banc d'essai fait la même chose pour brancher les 11 routines d'un coup, à partir d'une liste `[adresse, nom, méthode]` (voir [routines.js](../web/jeu/lisible/routines.js)).

### Une fin commune

Tous les sorts finissent de la même façon : un message, une pause, la fin de l'action. Plutôt que de répéter ces trois appels onze fois, chaque effet saute à `sort_message` avec le numéro de son message :

```js
message(numero) { return this.sauter(SORT_MESSAGE, { bx: numero }); }

sortCourage(adresse) { return this.poserEffet(adresse, EFFET_SORT.courage, MESSAGE.courage); }
```

Cinq sorts se réduisent à « poser un bit dans les effets de la cible, puis afficher un message » : une seule fonction, `poserEffet`, les sert tous.

### Choisir ses éléments

Avant la quête, l'enchanteur choisit trois éléments (un seul si l'elfe joue), l'elfe un ; chaque élément apporte trois sorts. Le choix est rangé dans un tableau de 4 octets (0 libre, 1 elfe, 2 enchanteur), puis `attribuerSorts` traduit chaque élément en bits dans la fiche de son propriétaire :

```js
for (let element = 0; element < ELEMENTS; element++) {
  let proprietaire = d.octet(ELEMENTS_SORTS + element);
  if (proprietaire === LIBRE) {
    if (!deuxLanceurs) continue;
    proprietaire = 2;                                   // le reste va à l'enchanteur
  }
  // fiche +0x0B et +0x0C |= les bits des trois sorts de l'élément
}
```

Le choix (une interface) et l'attribution (une règle) sont séparés : la règle se teste sans cliquer. Pour la vérifier quand même avec les clics, `lisible.mjs` promène la souris d'une carte à l'autre.

### Le génie qui révèle

Le génie a deux usages : attaquer, ou révéler une pièce. Le second n'a pas de cible (`heros_courant` = 6) : `sortGenieRevele` révèle la zone de l'autre côté de la case désignée, redessine la carte avec l'icône d'annulation, puis saute au milieu de la boucle « regarder » de l'icône d'observation. Le code de 1991 réutilise ainsi une boucle d'attente existante en y entrant par un saut, sans passer par son début.

### La résistance

Les sorts de feu et le sommeil lancent des dés de combat. Un bouclier blanc fait résister :

```js
*sortBouleFeu(adresse) {
  let boucliers = 0;
  if (this.lancerDe() === FACE.bouclierBlanc) boucliers++;
  if (this.lancerDe() === FACE.bouclierBlanc) boucliers++;
  const degats = 2 - boucliers;
  if (degats === 0) return this.resister();
  if (!this.herosEstVise) return yield* this.tuerMonstre(adresse);
  return this.blesser(adresse, degats, MESSAGE.bouleFeu);
}
```

C'est un écart avec le jeu de plateau, où la résistance dépend des points d'esprit de la cible. Ici, les points d'esprit ne servent à rien pendant la quête.

## Ce qu'en faisait la machine de 1991

Un saut par une table (`jmp [bx]`) coûte une seule instruction de plus qu'un saut direct, quel que soit le nombre de cas. Une suite de comparaisons coûterait une comparaison par sort. Les tables de routines sont partout dans le jeu : effets des sorts, événements de fouille (leçon 7), zones cliquables (leçon 5).

## Le bogue

SI pointe sur la fiche de la cible : 26 octets pour un héros, 10 pour un monstre. Les effets écrivent à des décalages de la fiche d'un héros : +6 pour les points de corps, +0x18 pour les effets de sorts. Tant que la cible est bien un héros, tout va bien.

Mais la guérison du corps peut viser un monstre (sa ligne dans `proprietes_sorts` le permet). Alors `sortGuerison` ajoute 4 à l'octet +6… qui, pour un monstre, contient ses drapeaux (réveillé, endormi, passe son tour) :

```js
sortGuerison(adresse) {
  const d = this.donnees;
  const maximum = d.octet(CORPS_DEPART + d.herosVise);      // herosVise = 5 : lu après la table
  const points = (d.octet(adresse + 6) + 4) & 0xff;
  d.ecrireOctet(adresse + 6, points <= maximum ? points : maximum);
```

Soigner un monstre change son état de façon imprévisible. Les langages modernes évitent ce genre d'erreur avec des types : une fonction qui attend une fiche de héros refuserait un monstre. En assembleur, une adresse est une adresse. Voir [bogues-reecriture.md](../original/notes/bogues-reecriture.md#sorts).

Un second bogue vient d'un numéro inventé. Les sorts connus sont des bits : sorts 1 à 6 dans un octet, 7 à 12 dans le suivant. Quand on ordonne au génie (sort 6) de révéler la pièce, le jeu range un sort 13 qui n'existe pas, pour choisir une autre routine dans la table. Mais `retirerSort` calcule le bit à partir de ce numéro :

```js
if (sort >= 7) { bits = 0x100; sort -= 6; }      // 13 : 7e bit du second octet (0x40)
for (sort -= 1; sort !== 0; sort -= 1) bits = (bits * 2) & 0xffff;
```

C'est le bit 0x40 du second octet qui est inversé, et non celui du génie. Le génie qui révèle la pièce n'est jamais retiré : on peut le relancer à chaque tour. Un même nombre sert à deux choses (choisir la routine, désigner le bit), et la seconde n'a pas été prévue pour la valeur ajoutée.

## Exercices

1. **Observer.** Lancer la boule de feu sur un monstre plusieurs fois (en rejouant la quête). Combien de fois résiste-t-il ? Calculer la probabilité qu'aucun des deux dés ne soit un bouclier blanc (leçon 1).

2. **Table de fonctions.** Écrire un petit interpréteur de commandes : un objet `{ aide: f1, quitter: f2, ... }` et une fonction qui appelle la bonne selon le mot tapé. Que se passe-t-il pour un mot inconnu ? Comment le jeu de 1991 s'en protège-t-il (ou pas) ?

3. **Des types.** Réécrire `sortGuerison` pour qu'elle prenne un objet `{ sorte: 'heros' | 'monstre', adresse }` et refuse un monstre. Pourquoi `lisible.mjs` signale-t-il alors un écart ?

4. **Le génie infini.** Avec l'enchanteur, lancer le génie et lui ordonner de révéler la pièce. Rouvrir les sorts au tour suivant : le génie est-il encore là ? Dans l'inspecteur, regarder les octets +0x0B et +0x0C de la fiche avant et après.

5. **Aller plus loin.** Chercher dans `proprietes_sorts` ([03-regles.md](../original/notes/03-regles.md#sorts)) quels autres sorts « à effet » pourraient viser un monstre si la table était différente, et ce qu'ils écriraient.

## Pour aller plus loin

- Les 12 sorts, leurs propriétés et le lancement : [original/notes/03-regles.md](../original/notes/03-regles.md#sorts).
- La leçon 3 (dés de combat), la leçon 6 (champs de bits de la fiche), la leçon 9 (la vue nécessaire pour lancer un sort).
