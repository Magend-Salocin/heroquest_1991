# Leçon 16 : boîtes de message et écrans

## Ce qu'on va apprendre

Décrire une interface par des données plutôt que par du code, animer une ouverture en faisant varier un seul paramètre, remettre le fond sous ce qui bouge, et tenir une boucle d'interface qui redessine tout à chaque image.

## Ce que fait le jeu

Chaque message du jeu (« VOUS NE POUVEZ PAS VOUS PERMETTRE CELA », le choix d'un emplacement de sauvegarde, la mort d'un héros...) s'affiche sur un parchemin qui se déroule entre deux barres, puis attend un clic sur l'un de ses boutons. Le bouton sous le curseur s'éclaire. Après le clic, le parchemin s'enroule et le plateau revient tel quel.

Les écrans hors du plateau suivent la même idée : l'armurerie écrit le nom de l'objet survolé et marque ceux déjà achetés, le choix de la quête est un menu de lignes de texte, et le nom d'un héros se saisit sur un clavier dessiné, lettre par lettre, à la souris.

Dans l'inspecteur, regarder `rouleauHaut` et `rouleauBas` pendant l'ouverture, puis `messageAttendChoix` et `choixMenu` pendant l'attente.

## Le code

Les modules sont [web/jeu/lisible/boite-message.js](../web/jeu/lisible/boite-message.js) et [web/jeu/lisible/ecrans.js](../web/jeu/lisible/ecrans.js). Les numéros des messages sont dans [web/jeu/lisible/messages.js](../web/jeu/lisible/messages.js).

### Un message est une donnée

Un message n'est pas une routine : c'est un texte de la table chargée en DS:5FC1, qui commence par un en-tête.

```text
colonne, ligne, largeur, hauteur      (en caractères de 8 pixels)
bouton : colonne, ligne, texte        (6 octets, autant de fois qu'il y a de boutons)
FFFFh                                 (fin des boutons)
le texte du message
```

`affiche_message` lit cet en-tête et en déduit tout le reste : la taille du fond en tuiles de 8 × 8, la place des deux barres, la position du texte à l'écran.

```js
const entete = (d.mot((numero + TEXTES) & 0xffff) + TEXTES) & 0xffff;
d.boutonsMessage = (entete + 4) & 0xffff;
let fin = 0;
while (d.mot((entete + fin) & 0xffff) !== FIN_TABLE) fin = (fin + 2) & 0xffff;
d.texteMessage = (fin + entete + 2) & 0xffff;
this.mesurerBoite(entete);
```

Ajouter un message ou un bouton ne demande donc aucune ligne de code, seulement des octets dans le fichier des textes. C'est aussi pourquoi le jeu existe en plusieurs langues avec le même programme.

### Ouvrir le parchemin

```js
*deroulerRouleaux(pas) {
  let etapes = d.pasOuverture || 0x10000;
  while (etapes > 0) {
    yield* this.appeler(QUEST.dessine_boite_message);
    yield* this.appeler(QUEST.restaure_boite);
    d.rouleauHaut = (d.rouleauHaut + pas) & 0xffff;
    d.rouleauBas = (d.rouleauBas - pas) & 0xffff;
    etapes--;
  }
}
```

Toute l'animation tient dans deux nombres : la ligne de la barre du haut et celle du bas. À chaque étape, la boîte entière est dessinée (fond, texte, boutons, barres), puis `dessine_boite_message` remet le fond d'origine au-dessus de la barre du haut et sous celle du bas. Ce qui reste visible est la partie déroulée. Pour fermer, le même code tourne avec le pas opposé.

### Remettre le fond

Avant d'ouvrir la boîte, `sauve_tampon` copie l'écran entier dans un autre segment. `restaure_lignes` en recopie ensuite des bandes, sur la largeur de la boîte seulement. C'est la technique de tous les jeux de l'époque pour un curseur ou une fenêtre : on ne sait pas redessiner « ce qu'il y avait dessous », on le garde.

### Une boucle qui redessine tout

```js
d.messageAttendChoix = 1;
do {
  yield* this.appeler(QUEST.curseur_memorise);
  yield* this.appeler(QUEST.dessine_boite_message);
  yield* this.appeler(QUEST.dessine_boutons);
  yield* this.appeler(QUEST.curseur_dessine);
  yield* this.appeler(QUEST.affiche_tampon);
  yield* this.appeler(QUEST.curseur_efface);
  yield* this.appeler(QUEST.lit_commandes);
} while (d.choixMenu === CHOIX.aucun);
```

Le jeu ne retient pas quel bouton est éclairé : à chaque image il redessine tout, et c'est en dessinant chaque bouton qu'il regarde s'il est sous le curseur (`texte_sous_curseur`) et si on vient de cliquer. Le dessin et la gestion de la souris sont le même code. On appelle aujourd'hui cette façon de faire une interface en « mode immédiat ».

### Le clavier à l'écran

`saisie_texte` découpe la ligne du clavier en colonnes de 8 pixels : la colonne sous la souris, moins 6, donne la lettre dans une table de 28 caractères ; la dernière colonne efface. Il n'y a pas de zone par touche, seulement une division.

## Ce qu'en faisait la machine de 1991

Copier un écran entier de 64 000 octets prenait un temps visible sur un PC de l'époque : le jeu ne le fait qu'une fois par message (`sauve_tampon`), puis ne recopie que les bandes nécessaires. Le dessin se fait dans un tampon en mémoire, et `affiche_tampon` l'envoie à la carte vidéo d'un coup : le joueur ne voit jamais une boîte à moitié dessinée.

## Le bogue

`menu_liste` (le choix de la quête) ne remet jamais à zéro le numéro de la ligne survolée : une fois une ligne survolée, un clic n'importe où la choisit. Et le numéro est rangé dans le registre qui sert à comparer les lignes suivantes à la ligne du curseur : une ligne plus bas peut s'éclairer par erreur.

À l'écran du briefing, un clic sur « JE COMPRENDS MENTOR » et le bouton droit ajoutent chacun 1 au choix : les deux en même temps ajoutent 2.

Les barres du parchemin ne sont écrites qu'en octet bas, alors qu'elles sont ensuite lues en mot : l'octet haut garde la valeur du message précédent. Sans effet, car il reste nul.

Le code lisible garde ces comportements (voir [original/notes/bogues-reecriture.md](../original/notes/bogues-reecriture.md), section « Panneau, boîtes de message et écrans »).

## Exercices

1. Observer : dans l'inspecteur, suivre `rouleauHaut` et `rouleauBas` à l'ouverture d'un message. Combien d'étapes pour un message de 6 lignes ? Retrouver la formule dans `mesurerBoite`.
2. Modifier : dans une copie de `boite-message.js`, passer `PAS_ROULEAU` à 8. Le nombre d'étapes ne change pas : que deviennent les barres, et que montre alors `restaure_boite` ?
3. Aller plus loin : écrire une petite fonction qui lit l'en-tête d'un message (par exemple `MESSAGE.vousAvezSurvecu`) et affiche ses boutons et leur position, comme le fait `preparerBoite` dans [outils/lisible.mjs](../outils/lisible.mjs).

## Pour aller plus loin

- [original/notes/02-ecrans.md](../original/notes/02-ecrans.md) : les écrans du jeu.
- La leçon 15 pour le tampon et les sprites du plateau.
- Interface en mode immédiat : <https://en.wikipedia.org/wiki/Immediate_mode_GUI>.
