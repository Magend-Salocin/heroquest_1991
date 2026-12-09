# Vidéo 12 : les sorts

Leçon : [12-sorts.md](../12-sorts.md) · Cartouche : `LEÇON 12 · LES SORTS` · Durée : 86 s

Message : une table de routines choisit une fonction en une instruction, une fin commune évite de se répéter, et une adresse sans type peut désigner n'importe quoi.

## Plan 1 · 0:00 à 0:10 · Accroche

- **Image** : une grille de 12 cartes de sorts, quatre colonnes (eau, air, feu, terre), trois sorts chacune, en pictogrammes plats maison.
- **Mouvement** : la carte « boule de feu » s'allume ; une cible est choisie, un monstre carré ; deux dés roulent ; le monstre s'efface. La carte se grise : un seul usage par quête.
- **Texte** : « 4 éléments × 3 sorts ».
- **Voix** : « Le mage et l'elfe connaissent des sorts : trois par élément, chacun utilisable une fois par quête. Comment le jeu choisit-il le bon effet ? »

## Plan 2 · 0:10 à 0:24 · Notion : une table de routines

- **Image** : à gauche, une cascade grisée « si sort 1… si sort 2… ». À droite, la table `effets_sorts` : 12 lignes, chacune une adresse en bleu froid.
- **Mouvement** : le numéro du sort, 7, descend la table d'un coup et pointe sa ligne ; une flèche saute vers la routine. Puis la version JavaScript apparaît dessous : `EFFETS[sort - 1](cible)`.
- **Texte** : « pointeur de fonction ».
- **Voix** : « Le jeu ne teste pas les sorts un par un. Une table range l'adresse de la routine de chaque sort : on lit la bonne ligne, et on y saute. C'est un pointeur de fonction. En JavaScript, un tableau de fonctions. »

## Plan 3 · 0:24 à 0:38 · Code : une fin commune

- **Image** : `message(numero)` et `sortCourage` ([sorts.js](../../web/jeu/lisible/sorts.js)). À droite, cinq cartes de sorts qui convergent vers une seule boîte `poserEffet`, puis vers `sort_message`.
- **Mouvement** : les cinq sorts à effet glissent vers `poserEffet`. Puis les onze sorts glissent vers `sort_message` : message, pause, fin de l'action.
- **Texte** : « 11 sorts, 1 seule fin ».
- **Voix** : « Tous les sorts finissent pareil : un message, une pause, la fin de l'action. Chacun saute à la même routine de fin. Et cinq sorts se réduisent à : poser un bit dans les effets de la cible, puis afficher un message. »

## Plan 4 · 0:38 à 0:50 · Visualisation : la résistance

- **Image** : `*sortBouleFeu`, deux dés de combat, un compteur « dégâts : 2 ».
- **Mouvement** : premier dé : bouclier blanc, le compteur passe à 1. Second dé : crâne. Dégâts 1 : la cible est touchée. Deuxième lancer : deux boucliers blancs, dégâts 0, « résiste ».
- **Texte** : « chaque bouclier blanc retire un dégât ».
- **Voix** : « Les sorts de feu lancent deux dés de combat. Chaque bouclier blanc retire un dégât. Dans le jeu de plateau, la résistance dépendait de l'esprit de la cible. Ici, l'esprit ne sert à rien pendant la quête. »

## Plan 5 · 0:50 à 1:00 · Machine de 1991

- **Image** : badge `1991`. L'instruction `jmp [bx]` en VT323, face à une échelle de comparaisons.
- **Mouvement** : par paliers, l'échelle descend une comparaison par sort ; le saut par la table arrive en un seul palier.
- **Texte** : « une instruction, quel que soit le nombre de cas ».
- **Voix** : « Un saut par une table coûte une seule instruction, quel que soit le nombre de sorts. On en trouve partout dans le jeu : sorts, événements de fouille, zones cliquables. »

## Plan 6 · 1:00 à 1:18 · Bogue

- **Image** : deux fiches côte à côte : un héros, 26 octets ; un monstre, 10 octets. Une flèche `SI` pointe la fiche visée. L'octet +6 est repéré sur les deux.
- **Mouvement** : la guérison vise un héros : +6, ses points de corps, monte de 4. Puis elle vise un monstre : la même flèche se pose sur la fiche du monstre, +6 contient ses drapeaux (réveillé, endormi, passe son tour). +4 : les bits changent n'importe comment. Glitch, tampon « bogue d'origine ».
- **Texte** : « +6 : points de corps chez un héros, drapeaux chez un monstre ».
- **Voix** : « La guérison écrit à la place des points de corps d'un héros. Mais elle peut viser un monstre, dont la fiche est rangée autrement : à cet endroit, il y a ses drapeaux. Soigner un monstre change son état au hasard. Un langage typé refuserait ; en assembleur, une adresse est une adresse. »

## Plan 7 · 1:18 à 1:26 · Défi

- **Image** : un objet `{ aide: f1, quitter: f2 }` et une invite de commande.
- **Texte** : « Défi : un interpréteur de commandes avec une table de fonctions. »
- **Voix** : « À vous : écrivez un petit interpréteur de commandes. Que se passe-t-il pour un mot inconnu ? »
