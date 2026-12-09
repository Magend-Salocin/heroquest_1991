# Bogues relevés pendant la réécriture lisible

Comportements du code de 1991 trouvés en réécrivant les routines dans `web/jeu/lisible/`. Le code lisible les reproduit tels quels : rien n'est corrigé. Certains contredisent les autres notes, qui ne sont pas encore mises à jour : la colonne « Note à revoir » le signale.

## Combat

| Routine | Constat | Note à revoir |
| --- | --- | --- |
| `attaque_heros` (0x0936) | Les boucliers du monstre sont lancés avec `loop` sur un compteur de 16 bits, sans test préalable : un monstre à 0 dé de défense en lance 65 536. | |
| `compte_cranes` (0x5D8C) | Le compteur de dés est un octet décrémenté avant le test : 0 dé en lance 256. `attaque_contre_heros` l'appelle sans test, avec les dés d'attaque du monstre. | |

## Déplacement

| Routine | Constat | Note à revoir |
| --- | --- | --- |
| `porte_reveille` (0x0790) | Quêtes 5 et 16 : x et y sont comparés d'un coup au mot 5 (donc y = 0), puis le code exige y = 3 ou 4. La condition n'est jamais vraie : la porte ne réveille jamais le monstre 1. | 03-regles.md, « Déplacement » : décrit le réveil comme effectif |
| `fin_deplacement` (0x6049) | Si le héros n'a pas bougé, la potion héroïque est lue dans la fiche pointée par le DI de l'appelant, pas dans celle du héros courant. | |
| `pas_automatique` (0x6784) | Il entre au milieu des routines de pas et saute le test des autres personnages ; `pas_permis` ne les regarde pas non plus. Le chemin automatique peut traverser un autre héros. | 03-regles.md : « les héros ne se traversent pas » vaut seulement pour les flèches |
| pas (0x48A0 à 0x4BBF) | Devant une porte secrète cachée, `porte_franchie` est posé avant le refus et reste posé : le pas réussi suivant compte comme un passage de porte. | |
| pas | Pas refusé à cause de l'occupant d'arrivée : le son de porte a déjà été joué et la dernière porte notée, alors que la porte n'est pas ouverte. | |
| `entre_piege` (0x4DC7) | `case_piege` reçoit la case que le héros quitte, pas celle du piège. | |
| pièce tournante (quête 16) | Le test porte sur l'ancienne zone de la fiche, pas encore mise à jour : le saut arrive en quittant la zone 31, pas en y entrant. | 03-regles.md : « entrer dans la zone 31 » |
| `des_deplacement_tour` (0x68AE) | Le plafond de 6 dés n'est appliqué qu'après le vent rapide : la potion de rapidité seule peut donner 4 dés sans plafond. | 03-regles.md : « 6 au plus » sans condition |
| `pas_bas` (0x4AF7) | Le bord teste d'abord la rangée 19, puis la rangée 18. | |
| `pas_permis` (0x2EB7) | Accepte l'occupant 0x40 (premier meuble), que les pas refusent. | 03-regles.md : « code 0x32 à 0x40 » est exact, mais diffère des flèches |
| `clic_plateau` (0x67B6) | Accepte de cibler une case occupée par un monstre ; `pas_permis` la refuse ensuite. | |
| révélation de zone (téléport du château, héros déplacé) | La dernière case touche aussi le premier octet de la grille des murs. Après un `retire_monstre`, la zone est relue dans la fiche pointée par DI. | |
| `tirage_deplacement` (0x66F9) | Chaque image de l'animation tire de nouveaux dés : la graine avance selon le moment du clic. 0 dé de déplacement en lance 65 536. | |
| téléport du château (quête 10) | Le bit 0x10 de +0x0F est effacé ; la note l'appelle « or de la mine », nom qu'elle donne ailleurs au bit 0x20. Nommé `retireParTeleport` dans `donnees.js` en attendant d'en connaître le sens. | 03-regles.md : bit 0x10 ou 0x20 |

## Tour d'un personnage

| Routine | Constat | Note à revoir |
| --- | --- | --- |
| `tour_personnage` (0x0349) | La boucle du tour compare l'octet `commandes` entier à 0x40 (`cmp`), alors que `partie` teste le seul bit (`test`). Échap + Ctrl n'interrompt la quête depuis la boucle du tour que si aucun autre bit de commande n'est posé au même moment ; sinon il faut attendre la fin du tour de Morcar. | |
| `tour_personnage` | Un héros endormi et pris dans la tempête : la tempête est consommée, mais elle ne lui fait pas passer son tour ; il tente son réveil au dé comme un héros seulement endormi. | 03-regles.md, « Tour d'un personnage » : ne parle pas de la tempête |
| `tour_personnage` | Le réveil passe par `tirage_deplacement` avec 1 dé : le joueur doit cliquer pour arrêter le dé, et c'est `deplacement_restant` = 6 qui réveille. Le nombre de dés du tour est gardé par un `push` du mot DS:3FC4, qui sauve et remet aussi l'octet DS:3FC5. | |
| `tour_personnage` | `fin_du_tour` n'est pas remis à 0 par `tour_personnage` mais par `des_deplacement_tour`, appelée au début du tour : une fiche vide (+0 = 0) sort avant, sans toucher à la fin du tour. | |
| `action_sort` (0x2C74) | Hors du tour, relevé en passant : `test byte ptr [0x3f9b], 0` en 0x2C93 teste un masque nul : le `je` qui suit est toujours pris, et le test suivant (`attaque_repetee` bit 2, puis sa mise à 1) n'est jamais atteint. | |

## Inventaire

| Routine | Constat | Note à revoir |
| --- | --- | --- |
| `marque_en_service` (0x9661) | `marque_objet` réutilise CX, le compteur de la boucle, et le rend à sa valeur à elle : après un objet trouvé à la place k de la liste, il ne reste que 11 - k tours ; si l'objet en service n'est pas dans la liste, CX vaut 0 et la boucle repart pour 65 535 tours (sans effet, les bits sont épuisés). Un objet en service placé en fin de liste peut donc empêcher de marquer ceux des bits suivants. | |
| `utilise_objet` (0x92C8), potion héroïque | L'icône d'attaque se rallume, mais le bit « action faite » de `etat_action` (DS:3F9B bit 8) est inversé (`xor`) au lieu d'être effacé : bue avant d'avoir agi, la potion marque l'action comme faite. Si l'icône est déjà allumée, la potion est bue et reste en cours (+0x17 bit 0x40). | 03-regles.md : « le héros attaque deux fois » |
| `utilise_objet`, eau bénite | Seules les 30 premières cases de `ordre_cases_vue` autour du coin de la zone sont regardées, pas toute la pièce. Le nombre de morts est écrit comme un seul chiffre dans le message : 10 morts afficheraient « : ». | 03-regles.md : « de la pièce » |
| `utilise_objet`, potion curative | Boire une curative efface toutes les autres potions en cours (+0x17 ne garde que le bit de la curative, qui n'y est jamais posé). | 03-regles.md le dit déjà |
| `utilise_objet`, armes | Lâcher l'arme en main écrit un mot nul en +0x11 : les artefacts en service (+0x12) sont effacés avec elle. | 03-regles.md le dit déjà |

## Fouilles

| Routine | Constat | Note à revoir |
| --- | --- | --- |
| `fouille_case` (0x7247) | Porte secrète sur le bord de la case elle-même : `push bx`, `push cx`, puis `pop bx`, `pop cx` dans le même ordre. BX reçoit le pas (1 ou 26) et `sub bx, cx` donne pas - adresse : le piège de cette case est cherché entre DS:A9A5 et DS:ABAB selon la case (variables des boîtes de message et des écrans), qui peut être modifiée si elle vaut 32h (incrémentée) ou 36h (mise à 0). Le piège de la case elle-même n'est pas trouvé. | 03-regles.md, « Portes secrètes et pièges » |
| `fouille_case` | Porte d'une voisine trouvée : la zone de l'autre côté est passée à `marque_zone_vue` sans masque (`and al, 3Fh` absent), avec les bits « case vue » (40h, 80h). Pour la porte du bord de la case, le masque est fait. | |
| `fouille_portes` (0x6DFA) | Le test « déjà fouillée » du début lit `zone_heros` avant que `cherche_portes_pieges` la recalcule : c'est la zone du dernier calcul, pas forcément celle du héros. | |
| `fouille_portes` | Le piège trouvé est noté dans `position_tuile_carte` (DS:37EB), une variable du dessin de la carte, jamais remise à 0 avant la recherche : s'il vaut encore 1, la fouille sort sans message ni marque, même sans rien trouver. | |

## Ligne de vue

| Routine | Constat | Note à revoir |
| --- | --- | --- |
| `ligne_de_vue` (0x1148), axe principal x | L'écart en x est rangé dans CL, qui sert aussi de compteur à `loop` : l'erreur cumulée est comparée aux cases restantes au lieu de l'écart en x. Le seuil baisse à chaque pas : le tracé change de rangée de plus en plus souvent et n'arrive pas sur la cible. De (13, 14) vers (9, 12), le jeu teste (12, 14), (11, 13), (10, 12) et finit en (9, 11), au lieu de (12, 14), (11, 13), (10, 13), (9, 12) ; de (10, 0) vers (0, 3), il finit en (0, 6). La vue est donc vérifiée le long d'une autre ligne que celle qui mène à la cible. Sur l'axe y, les deux sont dans des registres différents (CL et CH) : le tracé est juste. | 03-regles.md, « Ligne de vue » : « une ligne de type Bresenham » |

## Monstres

| Routine | Constat | Note à revoir |
| --- | --- | --- |
| `case_libre` (0x248B) | Les personnages qui bloquent une case sont cherchés dans les fiches 0 à 3 seulement (`cmp ch, 4`) : Sir Ragnar (fiche 4) ne bloque jamais le chemin d'un monstre, qui peut passer sur sa case. | 03-regles.md, « Monstres » : « un autre héros ... le bloque » |
| `tour_monstre` (0x2217) | Le personnage visé (DS:3FBC) reçoit le type du personnage (+0x19), puis sert de numéro de fiche dans `case_cible` : juste tant que les fiches sont rangées dans l'ordre des types, ce qui est toujours le cas. Le test `resultat_vise = 3` après `monstre_vise` n'est jamais vrai : `monstre_vise` ne rend que 0, 1 ou 2. | |
| `monstre_vise` (0x22C3) | Le chemin n'est pas un L : il essaie un axe, se rabat sur l'autre quand le premier est aligné ou bloqué, puis revient au premier. La limite de longueur ne joue jamais (retenue de `pas_chemin`, déjà décrit dans 03-regles.md). | 03-regles.md : « Le chemin est en L » |

## Pièges

| Routine | Constat | Note à revoir |
| --- | --- | --- |
| `trois_des_un_point` (0x26AF) | Trois dés de combat sont lancés (`compte_cranes`, DH = 3), mais le résultat n'est pas lu : le héros sous le rocher perd toujours 1 point de corps. Les dés font seulement avancer le hasard. | 03-regles.md, « Pièges » |
| `trois_des_un_point` | L'adresse de l'éboulis est écrite dans le code (opérande de `mov bx` en 0x26C9) et l'éboulis n'est posé que si le héros meurt. S'il survit, le rocher « bouche le passage » sans qu'aucun éboulis n'apparaisse. | 03-regles.md : « un éboulis est posé en (25, 7) » |
| `piege_des`, rocher des quêtes 5 et 12 | `case_libre` saute le personnage visé, ici le héros qui a déclenché le piège : seul un autre héros peut être blessé par le rocher. | |
| `piege_des`, rocher de la 12e quête | Après `heros_absent`, le code teste AL = 0Fh, comme si la routine rendait l'octet des héros absents ; elle rend AL = 0 (compteur de `pose_bit_heros`). Le rocher de la 12e quête ne tombe jamais. | 03-regles.md, « Pièges » : « le rocher ne tombe qu'une fois tous les héros passés » |

## Sorts

| Routine | Constat | Note à revoir |
| --- | --- | --- |
| `sort_guerison` (0x0F06) | La guérison du corps (sort 12) peut viser un monstre (`proprietes_sorts` = 3). SI est alors l'enregistrement du monstre : ses drapeaux (+6) gagnent 4, plafonnés par l'octet lu en DS:4394 + 5, après la table des points de départ. | 03-regles.md, « Sorts » |
| `retire_sort` (0x2D84) | Le génie qui révèle la pièce est rangé comme sort 13 (`menu_genie`). `retire_sort` en tire le bit 0x40 de +0x0C, qu'elle inverse : le bit du génie (+0x0B bit 0x20) reste. Ordonner au génie de révéler la pièce ne le consomme pas, et chaque fois le bit 0x40 de +0x0C change. | 03-regles.md, « Sorts », point 5 : « chaque sort ne sert qu'une fois par quête » |
| `sort_sur_monstre` (0x0E4E) | Sur le Sorcier-Roi, « IL A ETE GASPILLE », mais seul le sort choisi (+0x16) est effacé : `retire_sort` n'est pas appelée et le sort reste connu. Ailleurs (cible hors de vue, aucune cible), le sort gaspillé est bien retiré. | 03-regles.md, « Sorts » |
| `sort_feu_colere` (0x0FBC), `sort_boule_feu` | Un héros qui résiste au feu (bouclier blanc) reçoit le message 0x78 de la boule de feu, même pour le feu de colère. Le feu de colère tue un héros à 1 point ; à 0, le compteur passe à 255. | |

## Événements de quête

| Routine | Constat | Note à revoir |
| --- | --- | --- |
| `revele_zone` (0x1514) | Dans les quêtes 6, 7, 10 et 12 du jeu, la zone de l'événement n'est pas marquée révélée (le 4e octet de `zones_revelees` reste à 0) : chaque nouvelle entrée la traite comme une première révélation. Les drapeaux des quêtes 7, 10 et 12 sont gardés par un autre test ; dans la 6e, `evenement_b` repasse à 1 à chaque entrée, et un autre héros peut reprendre son équipement (ce que `evenements_tour` semblait réserver au premier). | |
| `revele_zone`, 2e quête | L'alarme inverse (`xor`) le bit « pas encore vu » des 32 monstres au lieu de l'effacer : les monstres déjà vus redeviennent cachés et ne jouent plus jusqu'à ce que leur zone soit revue ; les enregistrements vides reçoivent le bit. | |

## Fin de quête

| Routine | Constat | Note à revoir |
| --- | --- | --- |
| `case_prise_heros` (0x19C2) | `stc` suit la comparaison de y sans la tester : une case est « prise » dès qu'une autre fiche de héros, vide ou non, est dans la même colonne. Dans la 4e quête, le héros qui retourne chercher l'or repart de (3, 11) si personne n'est en colonne 3, sinon de (4, 11) si personne n'est en colonne 4, sinon de (3, 12), même occupée ; (2, 12) n'est jamais choisie. | 03-regles.md, « Fin de quête » |
| `fin_or_prince` (0x192A) | Rendre le coffre au prince annonce « SA RECOMPENSE EST DE 200 PIECES » et retire 50 pièces de l'or du héros. | 03-regles.md le dit déjà |
| `fin_ragnar` (0x18F1) | Le message annonce 100 pièces, le héros qui a trouvé Sir Ragnar en reçoit 200. | 03-regles.md le dit déjà |
| `quete_continue` (0x06B4) | Rend AL, mais l'appelant de 0x1119 (fin d'une attaque ou d'un sort) teste ZF, laissé par la dernière comparaison. Hors de la 2e quête, quand tous les héros sont éliminés, cette comparaison est celle du numéro de quête à 1 : ZF = 0, et le message « LES JOUEURS SONT TOUS ELIMINES » de ce chemin n'est pas affiché. Les autres appelants testent AL. | |

## Événements scriptés de fouille

| Routine | Constat | Note à revoir |
| --- | --- | --- |
| `evt_coffre_400` (0x710E) | 400 pièces d'or, mais le message annonce 200. | |
| `evt_coffre_100` (0x6F63) | Le piège du coffre est évité si la zone 37 a été fouillée (portes_fouillees = FFh), mais le test lit un mot : il faut aussi que l'octet de la zone 38 vaille 0. | |
| `evt_cle_melar` (0x6FFA) | Le trône qui glisse va en (20, 4), ou en (20, 2) si un héros occupe (20, 4) ; si les deux cases sont occupées, il disparaît. Seules les 4 premières fiches sont regardées. | |
