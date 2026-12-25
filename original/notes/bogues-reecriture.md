# Bogues relevés pendant la réécriture lisible

Comportements du code de 1991 trouvés en réécrivant les routines dans `web/jeu/lisible/`. Le code lisible les reproduit tels quels : rien n'est corrigé. Certains contredisent les autres notes, qui ne sont pas encore mises à jour : la colonne « Note à revoir » le signale.

## Combat

| Routine | Constat | Note à revoir |
| --- | --- | --- |
| `attaque_heros` (0x0936) | Les boucliers du monstre sont lancés avec `loop` sur un compteur de 16 bits, sans test préalable : un monstre à 0 dé de défense en lance 65 536. | |
| `compte_cranes` (0x5D8C) | Le compteur de dés est un octet décrémenté avant le test : 0 dé en lance 256. `attaque_contre_heros` l'appelle sans test, avec les dés d'attaque du monstre. | |
| `ouvre_portes_case` (0x07C0) | Pour les portes du haut et de gauche de la case du héros, les tests « déjà ouverte » et « secrète » sont écrits `test [bx], 0FBh` et `test [bx], 0F7h` (masques inversés) et ne sautent jamais : l'icône d'ouverture ouvre aussi une porte secrète pas encore trouvée en haut ou à gauche du héros, et révèle la pièce derrière. Avec deux portes sur la case, seul le côté gauche est révélé. Les portes de la case de droite et de celle du dessous sont bien testées. | |
| `portee_attaque` (0x0A3E) | Au contact, seul le bit de mur (0x40 à gauche, 0x80 en haut) bloque l'attaque. Les portes n'ont pas ce bit (19 portes sur 19 dans la 1re quête) : un héros peut frapper un monstre de l'autre côté d'une porte fermée, s'il peut le désigner sur la carte. | Vérifier en jeu si la situation se présente (monstre vu derrière une porte fermée). |
| `mode_attaque` (0x0833) | Un monstre pas encore réveillé (+6 bit 1) est toujours « ENNEMI HORS DE PORTEE ». Dans les quêtes de l'extension (code 15 et plus), si ce monstre a un autre drapeau (sauf 0x40), le héros perd son arme en main (retirée de +0x0E aussi), et ses artefacts d'attaque en service quittent +0x0D. Mais +0x12 est inversé deux fois (xor F7h puis EFh, soit xor 18h) : avec un seul des deux artefacts en service, l'autre, qu'il n'a plus, passe en service. | 03-regles.md, « Attaque du héros » |
| `mode_attaque` | DS:3FB1 est remis à 0 avant la visée et testé après `portee_attaque`, mais rien ne le pose : le test est mort. | |
| `animation_attaque_monstre` (0x20BB) | Le son du gros plan (coup ou mort, après 3 ou 4 images) est choisi d'après les drapeaux du monstre (+6 de l'enregistrement pointé par `cible`), toujours non nuls pour un monstre qui attaque, et non d'après le héros : même quand le héros meurt, c'est le son du coup. Les poses du héros, elles, suivent bien ses points de corps. | |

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
| `trousse_outils` (0x96CB) | Le piège est effacé même quand le désarmement rate. Raté (crâne, sauf le nain) : 1 point de corps perdu ; à 0, le compteur passe à 255 et le héros survit. À 1, `mort_heros` est appelée avec SI laissé par `affiche_message` (un pointeur dans les textes chargés en DS:5FC1 et plus), pas avec la fiche : les octets mis à zéro tombent dans les textes, et la fiche du héros garde son or et son équipement, avec 0 point de corps. | 03-regles.md, « Objets » |
| `trousse_outils` | Le code compare encore le piège à 37h, que `piege_case` ne rend jamais (elle s'arrête à 36h). | |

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
| `vue_haut` (0x274F), étiquette de `vue_depuis_case` | Le bord du plateau est testé sur CL (x = 0) au lieu de CH (y = 0) : en colonne 0, aucune case n'est vue vers le haut ; ailleurs, seul un mur arrête le balayage. Reproduit dans `balayer` (ligne-de-vue.js). | aucune : déjà décrit dans 03-regles.md, « Cases alignées » |

## Monstres

| Routine | Constat | Note à revoir |
| --- | --- | --- |
| `case_libre` (0x248B) | Les personnages qui bloquent une case sont cherchés dans les fiches 0 à 3 seulement (`cmp ch, 4`) : Sir Ragnar (fiche 4) ne bloque jamais le chemin d'un monstre, qui peut passer sur sa case. | 03-regles.md, « Monstres » : « un autre héros ... le bloque » |
| `tour_monstre` (0x2217) | Le personnage visé (DS:3FBC) reçoit le type du personnage (+0x19), puis sert de numéro de fiche dans `case_cible` : juste tant que les fiches sont rangées dans l'ordre des types, ce qui est toujours le cas. Le test `resultat_vise = 3` après `monstre_vise` n'est jamais vrai : `monstre_vise` ne rend que 0, 1 ou 2. | |
| `monstre_vise` (0x22C3) | Le chemin n'est pas un L : il essaie un axe, se rabat sur l'autre quand le premier est aligné ou bloqué, puis revient au premier. La limite de longueur ne joue jamais (retenue de `pas_chemin`, déjà décrit dans 03-regles.md). | 03-regles.md : « Le chemin est en L » |
| `brume_de_mort` (0x2C36) | Seul le premier héros trouvé sur la case de la brume est touché, et seules les fiches 0 à 3 sont regardées : un second héros sur la même case, ou Sir Ragnar, est épargné. | 03-regles.md, « Monstres », point 4 : « un héros qui s'y trouve » |
| `brume_droite_haut` (0x2BFA) | La fin du segment compare un mot (x et y ensemble) à 24 : sans effet, y valant toujours 0 sur ce segment du circuit. | |
| `prime_ulag` (0x0C20) | « L'EMPEREUR OFFRE 200 PIECES D'OR A L'ASSASSIN D'ULAG », mais 100 pièces sont ajoutées. | 03-regles.md le dit déjà |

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

## Carte et vue du plateau

| Routine | Constat | Note à revoir |
| --- | --- | --- |
| `marque_case_vue` (0x1D65) | La case du dessous est marquée bordée (bit 80h) sauf pour la seule case DS:5655, soit (18, 18). Pour les cases (19, 18) à (25, 18), le bit tombe dans la grille des murs, sur les cases (1, 0) à (7, 0) ; pour (0, 18) à (17, 18), dans les 18 octets entre les deux grilles. | |
| `portes_avant_case` (0x16A5) | Une porte secrète non trouvée sur le côté droit de la case fait sortir de la routine avant le test de la porte du bas : une porte du bas visible n'est alors pas dessinée. Les cases (0, 18) à (17, 18) lisent leur « case du dessous » dans les 18 octets entre la grille des murs et celle des occupants. | |
| `murs_case` (0x16F2) | Une case qui a une porte en haut et une à gauche ne montre que celle du haut ; celle de gauche reste dessinée en mur. | |
| `bords_zone` (0x5B8D) | Pas de test de colonne : à gauche de la colonne 0 et à droite de la colonne 25, la « voisine » est la case de l'autre bord du plateau, une rangée plus haut ou plus bas ; un liseré peut s'y dessiner. La borne du bas (DS:5842) exclut aussi la case (25, 17), qui n'a jamais de liseré en bas. | |
| `init_sprites_icones` (0x65C1) | Efface (0x142 - 1) / 2 = 160 mots, soit 320 octets, alors que les 14 sprites en font 322 : les deux derniers octets du dernier sprite (+0x15 et +0x16) gardent leur valeur. | |
| `ordonne_sprites` (0x5779) | Un sprite prend la place 2 × profondeur, sinon celle d'avant, sinon celle d'après sans vérifier qu'elle est libre : un troisième sprite de même profondeur efface le précédent de la table, qui n'est plus dessiné. La profondeur 0 essaie la place d'avant la table (DS:4AB1), et les places au-delà de 90 ne sont jamais dessinées. | |
| `prepare_meuble` (0x1411) | Deux places gardent l'image d'un meuble déjà décompressée (DS:0E5C et DS:1FF0), notées par `meuble_cache` et `meuble_cache_2`. La seconde n'est jamais notée (seulement remise à 0) : le second type de meuble de la vue fait décompresser tout FURN à chaque meuble. Sans effet visible, le jeu est seulement plus lent. | |
| `affiche_zone_heros` (0x0555) | Tient deux compteurs en mémoire (DS:37F5, DS:37F7, remis à 0 au passage de 26) que rien ne lit. | |
| `mode_regarder` (0x0CB3) | Sans clic gauche, `zone_sous_curseur` n'est pas appelée, mais BX est quand même comparé à 2 (icône d'annulation) : il vaut ce qu'ont laissé `curseur_efface` ou `affiche_tampon`. | Vérifier si BX peut valoir 2 à cet endroit (sortie du regard sans clic). |
| `dessine_carte` (0x1A50) | Avec la carte simplifiée, le test qui choisirait une autre icône pour les héros saute à l'instruction suivante (`je` vers elle-même) : rien ne change. | |

## Panneau, boîtes de message et écrans

| Routine | Constat | Note à revoir |
| --- | --- | --- |
| `affiche_message` (0x88ED) | Les barres du parchemin (DS:AD20, DS:AD22) ne sont posées qu'en octet bas ; l'octet haut garde la valeur du message précédent. Sans effet : les boîtes tiennent dans l'écran et l'octet haut reste nul. | |
| `attente_briefing` (0x8827) | Un clic sur « JE COMPRENDS MENTOR » et le bouton droit avancent chacun `choix_menu` de 1 : les deux à la fois le font avancer de 2. | à revoir : effet sur la boucle du briefing |
| `menu_liste` (0x8379) | Le numéro de la ligne survolée reste dans `choix_menu` quand le curseur la quitte : un clic hors des lignes choisit la dernière survolée. Et après la ligne survolée, les suivantes comparent leur ligne à ce numéro (AL réutilisé), d'où une autre ligne parfois éclairée. | à revoir : cas visible en jeu ? |
| `lance_quete` (0x84F0) | La remise à zéro des monstres s'arrête un octet trop tôt (`dec cx` : 0x13F octets sur 0x140). Sans effet : la copie des monstres de la quête suit. | |
| `melange_tresors` (0x87DD) | Le mélange ne tire qu'un nombre (1 à 255) : il donne le nombre de passes et le point de départ dans des octets de DS pris pour du hasard (2 × (6FCh + n)). Si ces octets ne changent pas d'une partie à l'autre, la pioche ne peut prendre que 255 ordres différents. | à revoir : contenu de DS:0DF8 et suivants |
| `ajoute_or` (0x6906) | La limite de 9999 pièces est testée avant l'ajout : 9998 + 100 donne 10 098. `affiche_or_fiche` écrit alors le caractère qui suit « 9 » (« : ») comme chiffre des milliers ; au-delà, l'or continue de monter jusqu'au prochain ajout refusé. | |

## Socle

| Routine | Constat | Note à revoir |
| --- | --- | --- |
| `restaure_rect_es` (0x624E) et son étiquette `restaure_rect_tampon` (0x6273), version VGA | La copie se fait par mots (`movsw`) avec BP, la largeur en pixels, pour nombre : deux fois la largeur demandée. Pour le survol de l'armurerie (BP = 144 depuis x = 144), la copie déborde sur le début de la ligne suivante. Sans effet visible : la source est la copie du fond, qui a le même contenu que le tampon à cet endroit, sauf si quelque chose y a été dessiné entre-temps. `restaure_rect` copie bien BP octets (`movsb`). | 02-ecrans.md, tampon et copies : « BP largeur » |
| `fichier_lit` (0x39FC) et `charge_fichier` (0x3981) | `fichier_lit` n'a pas de `ret` : après une lecture réussie, elle continue dans `fichier_ferme` et ferme le fichier. `charge_fichier` le referme ensuite : la seconde fermeture échoue (handle invalide), `erreur_fichier` (DS:37E9) vaut 6 au retour, et `fichier_taille` (DS:3905) reçoit AX après la fermeture au lieu du nombre d'octets lus. Sans effet : les appelants ne testent que l'erreur 2 (fichier absent) et ne lisent pas la taille. Les autres appelants de `fichier_lit` (chargement des cartes, des quêtes) ne la referment pas. | 01-socle.md, Fichiers : « ouvrir, lire, fermer ; taille lue dans DS:3905 » |
| `etalonne_joystick` (0x46BE) et `joystick_position` (0x470E) | Un bouton de la manette B pose le masque `masque_joystick` (DS:320A) à C0h. Ce masque garde les bits 6 et 7 du port 201h, ceux des boutons de B (à 1 relâchés), et non les bits 2 et 3 de ses axes. La mesure de `joystick_position` ne s'arrête que si les deux boutons B sont enfoncés : relâchés, le jeu se fige dans la boucle, interruptions coupées. Le masque attendu était 0Ch. Avec la manette A (masque 3), tout fonctionne. | 01-socle.md, « Bogue du joystick B » (déjà relevé) |
| `initialise_jeu` (0x5F82) | BEEPER.DRV est ouvert pour vérifier que la disquette est là, puis jamais refermé : un handle DOS reste pris pendant toute la partie. Sans effet (DOS en offre assez). | 01-socle.md, démarrage |
| `sauvegarde_menu` (0x7954) | Après `liste_emplacements`, seul le choix 8 (retour) est testé. Un clic droit dans la liste rend FEh : la sauvegarde continue avec DI au début des noms du type de héros et SI tel que l'a laissé `affiche_message`. Le nom du héros va dans le premier emplacement, sa fiche à l'adresse SI de l'image annexe, et QUEST.SAV est réécrit ; au chargement, le premier nom est repris et la fiche lue à cette même adresse. | 02-ecrans.md, Écran des héros (bouton 4) |
| `partie` (0x0246) | Échap pendant le tour de Morcar ramène au menu titre par un `jmp` dans `demarrage` (0x0150), sans dépiler l'adresse de retour de `partie`. Chaque abandon de quête par Échap laisse un mot de plus sur la pile. Sans effet visible en jeu normal. | 02-ecrans.md, Boucle principale |
