# Vidéo 2 : des routines qui attendent

Leçon : [02-routines-par-etapes.md](../02-routines-par-etapes.md) · Cartouche : `LEÇON 02 · DES ROUTINES QUI ATTENDENT` · Durée : 86 s

Message : le jeu de 1991 attend dans une boucle qui ne rend jamais la main. Une fonction génératrice permet de couper cette boucle en étapes pour le navigateur, sans changer sa forme.

## Plan 1 · 0:00 à 0:10 · Accroche

- **Image** : les dés de déplacement qui tournent, à gauche. À droite, la pile d'appels de l'inspecteur, quatre cartes : `tirage_deplacement (lisible)`, `tour_personnage (lisible)`, `partie`, `demarrage`.
- **Mouvement** : les deux cartes « lisible » ont un liseré ocre, les deux autres sont grises. Les dés tournent sans fin.
- **Texte** : aucun.
- **Voix** : « En 1991, le jeu attend un clic avec une simple boucle : dessiner, lire la souris, recommencer. Un navigateur, lui, se fige si on ne lui rend jamais la main. »

## Plan 2 · 0:10 à 0:22 · Notion

- **Image** : deux frises horizontales. En haut, « DOS » : un anneau qui tourne seul, sans fin. En bas, « navigateur » : une suite de tranches verticales de 16 ms.
- **Mouvement** : l'anneau du haut se déroule et se découpe pour se ranger dans les tranches du bas, un morceau par tranche.
- **Texte** : « 60 tranches par seconde ».
- **Voix** : « Pour tourner dans une page, la routine doit pouvoir s'arrêter au milieu d'une image, puis reprendre à la suivante, exactement où elle en était. »

## Plan 3 · 0:22 à 0:36 · Code

- **Image** : fenêtre de code, la boucle `do … while` de `tirageDeplacement` ([deplacement.js](../../web/jeu/lisible/deplacement.js)), puis, en dessous, `*appeler` ([module.js](../../web/jeu/lisible/module.js)).
- **Mouvement** : les trois `yield*` s'allument l'un après l'autre. Puis `yield adresse` dans `appeler` : un petit symbole pause apparaît dans la marge.
- **Texte** : `function*` et `yield`, en étiquettes ocre.
- **Voix** : « Une fonction génératrice fait exactement ça. Chaque yield met la méthode en pause, avec ses variables, et rend l'adresse de la routine à exécuter. La boucle se lit comme celle de 1991. »

## Plan 4 · 0:36 à 0:54 · Visualisation : reprendre

- **Image** : diagramme circulaire. Une carte ocre « méthode lisible », une pile de cartes au centre, une carte grise « routine d'origine ».
- **Mouvement** : `next()` part de la méthode, ressort avec une adresse. Une carte `FFF0` se pose sur la pile. La routine d'origine s'exécute pendant plusieurs tranches (un compteur d'images défile). Son `ret` reprend la carte `FFF0`, la flèche revient à la méthode, juste après le `yield`. Le cycle recommence, plus vite.
- **Texte** : « fausse adresse de retour : 0xFFF0 ».
- **Voix** : « On pose sur la pile une fausse adresse de retour, 0xFFF0. Quand la routine d'origine se termine, elle y saute, et la méthode reprend juste après son yield. Sans générateur, il faudrait un numéro d'étape et un grand switch : une machine à états, écrite à la main. »

## Plan 5 · 0:54 à 1:06 · Machine de 1991

- **Image** : badge `1991`. Un écran cathodique schématique et son faisceau, une souris, une boucle d'instructions en VT323 : « lire le port VGA, retour de trame ? non, recommencer ».
- **Mouvement** : par paliers, la boucle tourne, puis le faisceau remonte en haut de l'écran : « oui ». Compteur « 70 / s ».
- **Texte** : « polling ».
- **Voix** : « Sous DOS, pas d'événements. Le programme interroge lui-même la souris, et guette le retour du faisceau de l'écran, soixante-dix fois par seconde. »

## Plan 6 · 1:06 à 1:20 · Bogue

- **Image** : l'octet `commandes`. Étiquettes sur les bits : 0x10 bouton gauche, 0x20 bouton droit, 0x40 quitter.
- **Mouvement** : les bits 0x40 et 0x10 s'allument ensemble, valeur `0x50`. À gauche, le test `commandes === 0x40` passe en braise : faux. À droite, `(commandes & 0x40) !== 0` en vert sauge : vrai. Tampon « bogue d'origine » sur le test de gauche.
- **Texte** : « Ctrl + Échap ignoré ».
- **Voix** : « Pour savoir si le joueur veut quitter, le jeu compare l'octet entier à 0x40, au lieu d'isoler le bit. Si un autre bit est posé au même instant, la demande passe inaperçue. »

## Plan 7 · 1:20 à 1:26 · Défi

- **Image** : fenêtre de code vide avec la signature `function* compteARebours(n)`.
- **Texte** : « Défi : un compte à rebours avec yield, avancé par setInterval. »
- **Voix** : « À vous : écrivez un compte à rebours avec yield, puis la même chose sans générateur. »
