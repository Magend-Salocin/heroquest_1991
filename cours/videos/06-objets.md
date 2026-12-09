# Vidéo 6 : les objets et l'inventaire

Leçon : [06-objets.md](../06-objets.md) · Cartouche : `LEÇON 06 · LES OBJETS ET L'INVENTAIRE` · Durée : 94 s

Message : des bits à la liste et retour, une table plutôt qu'une cascade de `if`, des exclusions écrites avec des masques, et le danger d'un compteur partagé.

## Plan 1 · 0:00 à 0:10 · Accroche

- **Image** : trois cartes d'inventaire schématiques (armes et armures, potions, artefacts), une grille de 12 cases sur la première. Pictogrammes plats maison : épée, hache, bouclier, casque, cotte, plastron. Sous l'écran, l'octet des armures portées.
- **Mouvement** : un clic sur le casque : un cadre ocre l'entoure, et un bit s'allume dans l'octet.
- **Texte** : « fiche + 0x13 : armures portées ».
- **Voix** : « Un clic dans l'inventaire : le héros met son casque. Dans la mémoire, un seul bit a changé. »

## Plan 2 · 0:10 à 0:26 · Code : des bits à la liste

- **Image** : `listerBits` ([inventaire.js](../../web/jeu/lisible/inventaire.js)) à gauche. À droite, l'octet des potions possédées et, dessous, une liste de cases vide.
- **Mouvement** : `bits & 1` s'allume : le bit de droite est lu. S'il vaut 1, le numéro de la potion tombe dans la liste. `bits >>= 1` : l'octet glisse d'un cran vers la droite. Le numéro avance à chaque bit, posé ou non. Huit passages, les premiers lents.
- **Texte** : « le bit 3 est toujours la même potion ».
- **Voix** : « La fiche range les potions dans un octet, un bit chacune. Pour afficher la page, il faut une liste. On lit le bit le plus faible, on décale, on recommence. Le numéro avance à chaque bit : le bit trois est toujours la même potion. »

## Plan 3 · 0:26 à 0:40 · Visualisation : une table plutôt que des if

- **Image** : à gauche, une cascade de `if` grisée, barrée. À droite, la table `objets_champs` : 36 lignes groupées en cinq familles (potions, artefacts, armes, armures, sorts), deux colonnes « champ » et « valeur ».
- **Mouvement** : un clic sur un objet pointe sa ligne. Le champ glisse vers un `switch` à quatre sorties ; la sortie « armures » s'allume.
- **Texte** : « ajouter une armure = une ligne de table ».
- **Voix** : « Au clic, le jeu ne teste pas : est-ce le casque, est-ce la hache ? Une table de trente-six lignes donne, pour chaque objet, le champ de la fiche qu'il touche et sa valeur. Le code n'a plus qu'à choisir la règle. »

## Plan 4 · 0:40 à 0:54 · Visualisation : l'exclusion par masque

- **Image** : l'octet des armures, bouclier et casque posés, cotte de mailles posée. Au-dessus, la ligne `(armures & (bouclier | casque)) | valeur`.
- **Mouvement** : le héros prend l'armure de plates. Le masque bouclier | casque glisse sous l'octet : seuls ces deux bits passent, la cotte s'éteint. Puis `| valeur` pose le bit des plates.
- **Texte** : « jamais cotte et plates ensemble, sans aucun test ».
- **Voix** : « La règle d'exclusion tient en une ligne : on garde le bouclier et le casque, on efface tout le reste, on pose la nouvelle armure. La cotte de mailles et l'armure de plates ne peuvent jamais être portées ensemble. »

## Plan 5 · 0:54 à 1:06 · Machine de 1991

- **Image** : badge `1991`. Sept registres en VT323 : AX, BX, CX, DX, SI, DI, BP. `CX` porte l'étiquette « compteur ».
- **Mouvement** : par paliers, une instruction `loop` décrémente `CX` et reboucle. Une seconde routine arrive et prend le même `CX`, sans `push` : son liseré clignote.
- **Texte** : « 7 registres pour tout le programme ».
- **Voix** : « Le 8086 a peu de registres, partagés par tout le programme. Par convention, CX compte les tours de boucle. Chaque routine doit sauvegarder ceux qu'elle abîme. Rien ne le vérifie. »

## Plan 6 · 1:06 à 1:22 · Bogue

- **Image** : deux boucles imbriquées, chacune avec son compteur dessiné comme une jauge. Elles pointent vers la même boîte `CX`. À droite, la grille d'inventaire.
- **Mouvement** : la boucle extérieure en est à 5 tours restants. La boucle intérieure cherche un objet, trouve à la dernière place, laisse `CX` à 1. La boucle extérieure reprend avec 1 : elle s'arrête. Deux objets en service restent sans cadre. Glitch, tampon « bogue d'origine ». En incrustation : `0 → 65 535 tours`.
- **Texte** : « deux boucles, un seul compteur ».
- **Voix** : « Deux routines comptent leurs tours dans CX, et l'une ne le sauvegarde pas. La boucle extérieure reprend avec le compteur de l'autre : les objets suivants n'ont pas de cadre. Et si l'objet manquait, la boucle tournerait soixante-cinq mille fois pour rien. »

## Plan 7 · 1:22 à 1:34 · Défi

- **Image** : `versBits([1, 4])` → `0b00010010`, et l'inverse.
- **Texte** : « Défi : versBits et versListe, vérifiés sur les 256 valeurs. »
- **Voix** : « À vous : écrivez la conversion dans les deux sens, et vérifiez-la sur les deux cent cinquante-six valeurs d'un octet. »
