# Vidéo 5 : le tour de jeu

Leçon : [05-tour.md](../05-tour.md) · Cartouche : `LEÇON 05 · LE TOUR DE JEU` · Durée : 96 s

Message : la boucle de jeu (lire, mettre à jour, dessiner) n'a pas changé depuis 1991. On dessine hors de l'écran, et l'interface est une table de rectangles.

## Plan 1 · 0:00 à 0:10 · Accroche

- **Image** : à droite, la liste des personnages comme dans l'inspecteur : quatre héros, puis « Morcar ». À gauche, un extrait de plateau.
- **Mouvement** : la ligne jaune descend d'un héros au suivant ; à chaque fois, le pion correspondant reçoit son contour jaune et bouge un peu. Puis Morcar : les monstres rouges bougent.
- **Texte** : aucun.
- **Voix** : « Une partie, c'est le tour de chaque héros, puis celui de Morcar, qui fait jouer les monstres. Et pendant un tour, le jeu tourne en boucle, une fois par image. »

## Plan 2 · 0:10 à 0:22 · Notion : la boucle de jeu

- **Image** : un cercle en cinq secteurs : entrées, mise à jour, dessin, affichage, règles.
- **Mouvement** : un point ocre fait le tour, de plus en plus vite, jusqu'à devenir un anneau continu.
- **Texte** : « 1 tour de boucle = 1 image ».
- **Voix** : « Lire les entrées, mettre à jour, dessiner, afficher, recommencer. C'est la boucle de presque tous les jeux, d'hier et d'aujourd'hui. »

## Plan 3 · 0:22 à 0:36 · Code

- **Image** : `*passageDeLaBoucle` ([tour.js](../../web/jeu/lisible/tour.js)) à gauche, le cercle du plan 2 en petit à droite.
- **Mouvement** : chaque commentaire numéroté, de « 1. entrées » à « 5. règles de la quête », s'allume en même temps que son secteur du cercle.
- **Texte** : aucun, le code suffit.
- **Voix** : « Le code du tour suit exactement ce cercle. Le tour s'arrête quand une action pose finDuTour : l'icône de fin, le bouton droit, la mort du héros, un piège. »

## Plan 4 · 0:36 à 0:50 · Visualisation : le tampon

- **Image** : deux rectangles côte à côte, « écran » et « tampon ». Sous le tampon, un troisième, plus pâle : « fond sans sprites ».
- **Mouvement** : d'abord sans tampon : les pions s'effacent et se redessinent directement à l'écran, l'image clignote. Puis avec : les pions se dessinent dans le tampon, caché ; un seul bloc est copié vers l'écran ; le fond revient dans le tampon, prêt pour l'image suivante.
- **Texte** : `affiche_tampon`, puis `restaure_tampon`, en étiquettes sur les flèches.
- **Voix** : « Le jeu ne dessine pas à l'écran. Il dessine dans une copie en mémoire, puis l'envoie d'un coup. Sinon, on verrait les sprites s'effacer et se redessiner. »

## Plan 5 · 0:50 à 1:04 · Visualisation : les zones cliquables

- **Image** : le panneau d'icônes en rectangles nus, chacun avec ses coordonnées et une adresse de routine. À côté, la table : x1, x2, y1, y2, routine.
- **Mouvement** : un curseur se pose. Les lignes de la table sont testées l'une après l'autre (grises, puis la bonne en ocre). La première zone qui contient le curseur s'allume, une flèche saute vers sa routine.
- **Texte** : « ce rectangle → cette routine ».
- **Voix** : « Le panneau n'est pas codé bouton par bouton. Une table décrit chaque zone : un rectangle et l'adresse de la routine à lancer. Le clic prend la première zone qui contient le curseur. »

## Plan 6 · 1:04 à 1:16 · Machine de 1991

- **Image** : badge `1991`. Une bande de mémoire de 640 Ko ; un bloc de 64 000 octets s'y découpe.
- **Mouvement** : par paliers, le bloc se copie vers l'écran, octet par octet en accéléré, avec un compteur de temps qui grimpe.
- **Texte** : « 320 × 200 = 64 000 octets ».
- **Voix** : « En mode VGA, l'écran fait soixante-quatre mille octets, un dixième de la mémoire du PC. Les copier à chaque image était lourd pour les processeurs de l'époque. »

## Plan 7 · 1:16 à 1:30 · Bogue

- **Image** : un pion avec deux pastilles d'effet, « endormi » et « tempête ». Un petit arbre de décision.
- **Mouvement** : la tempête est consommée (sa pastille s'éteint). La flèche devrait aller vers « passe son tour » ; elle tombe sur « endormi ? » et vers « tente de se réveiller au dé ». Un dé roule. Glitch, tampon « bogue d'origine ».
- **Texte** : « tempête + sommeil : le tour n'est pas passé ».
- **Voix** : « Un héros à la fois endormi et pris dans la tempête : la tempête est consommée, mais au lieu de passer son tour, il tente de se réveiller au dé, comme s'il était seulement endormi. »

## Plan 8 · 1:30 à 1:36 · Défi

- **Image** : deux rectangles qui se chevauchent, un curseur dans l'intersection.
- **Texte** : « Défi : zoneSous(zones, x, y). Laquelle gagne ? »
- **Voix** : « À vous : écrivez la recherche de zone, et testez deux zones qui se chevauchent. »
