# Règles de QUEST.EXE

Ce que fait le jeu pendant une quête : tour d'un personnage, panneau d'icônes, événements de quête, monstres. Les dés, le déplacement, l'attaque du héros et la pioche des trésors sont décrits dans [FORMATS.md](../../docs/FORMATS.md#code-du-jeu-règles) ; la boucle des tours dans [02-ecrans.md](02-ecrans.md#une-partie).

État : tour, panneau, déplacement, combat, sorts, objets, fouilles, pièges, événements, monstres et fin de quête lus. Les points incertains sont marqués « ? » et sont à vérifier au débogueur.

## Fiche d'un personnage (26 octets, DS:4663 + 26 × n)

| Octet | Contenu |
| --- | --- |
| +0 | 0 = place vide (le personnage ne joue pas) |
| +1, +2 | x, y sur le plateau |
| +3 | zone (pièce ou couloir) où il se trouve |
| +6 | points de corps (0 : mort ; remis à la valeur de DS:4394 par `heros_renouvele`) |
| +7 | points d'esprit (confirmé par QUEST.SAV : elfe neuf 6 et 4, enchanteur 4 et 6) |
| +8 | image du personnage, donnée par la case de départ de QUESTn.BIN : 29 + 12n pour le héros n, plus 0, 3, 6 ou 9 selon l'orientation (?) |
| +9, +0x0A | or, sur 16 bits |
| +0x0B, +0x0C | sorts connus, un bit par sort : sorts 1 à 6 dans +0x0B, 7 à 12 dans +0x0C |
| +0x0D | artefacts possédés : 1 armure de Borin, 2 baguette de rappel (lue au début du tour), 4 talisman du savoir, 8 poison d'orc, 0x10 lame de l'esprit |
| +0x0E, +0x0F | équipement acheté, un bit par objet (voir l'armurerie dans [02-ecrans.md](02-ecrans.md#armurerie)) ; +0x0F bit 0x20 : l'or de la mine de la 10e quête (`evt_or_mine`, `fin_or_faux`) ; le héros qui le porte ne peut ni attaquer ni se défendre. +0x0F bit 0x40 : objet de quête porté (coffre de la 4e quête, 9e quête) |
| +0x10 | potions possédées : 1 force, 2 ténacité, 4 et 8 curatives, 0x10 eau bénite, 0x20 rapidité, 0x40 héroïque |
| +0x11 | arme en main (un seul bit, dans l'ordre de +0x0E) |
| +0x12 | artefacts en service (bits de +0x0D) |
| +0x13 | armures portées : 1 bouclier, 2 casque, 4 cotte de mailles, 8 armure de plates |
| +0x17 | potions bues dont l'effet dure (bits de +0x10) |
| +0x14, +0x15 | dés d'attaque et de défense (barbare 3 et 2, nain et elfe 2 et 2, enchanteur 1 et 2) |
| +0x16 | sort choisi (1 à 12, 0 = aucun) |
| +0x18 | effets de sorts : 1 voile de brume (ignoré par les monstres), 2 endormi, 4 passe son tour (tempête), 8 déplacement doublé (vent rapide), 0x10 deux dés d'attaque de plus (courage), 0x20 ou 0x80 passe à travers un mur (traversée de la roche), 0x40 deux dés de défense de plus (peau de pierre) |
| +0x19 | type de héros : 0 barbare, 1 nain, 2 elfe, 3 enchanteur (4 : Sir Ragnar, 5e fiche) |

Noms par défaut (DS:45E5, 16 octets chacun) : SIGMAR, GRUNGI, LADRIL, ZOLTAR, RAGNAR. La 5e fiche est donc bien Sir Ragnar, le chevalier escorté. Les fiches sont sauvegardées dans QUEST.SAV ([format](../../docs/FORMATS.md#questsav)).

## Tour d'un personnage

`tour_personnage` (0x0349) :

1. Pose le type de commande du joueur, remet à zéro les dés de déplacement et l'état du tour.
2. Endormi (+0x18 bit 2) : un dé ; sur un 6, message « VOUS VOUS REVEILLEZ D'UN SOMMEIL PROFOND » et le personnage joue ; sinon son tour s'arrête.
3. Boucle d'événements jusqu'à la fin du tour (DS:3F9A) : lecture des commandes, bouton droit, mise à jour et dessin des icônes, du plateau et du curseur, `evenements_quete`, test de fin de quête. Le bit 0x40 des commandes interrompt la partie.

## Panneau d'icônes

12 icônes, décrites en DS:4277 (12 octets chacune) : taille, état, position à l'écran, image dans ODDS&SOD. L'état choisit l'image : 0x0B normale (image de base), 0x1C survolée (+0x0C00 : `survol_icones` y met l'icône sous le curseur, sans clic), 1 grisée (+0x1800) ; 0xFF cache l'icône.

| Icône | Identification | Règle d'état |
| --- | --- | --- |
| 1 (DS:4283) | attaque | enfoncée : `mode_attaque` attend un clic sur une cible |
| 4 et 10 | fouilles (trésor, portes, pièges ?) | grisées si un monstre réveillé est dans la zone |
| 6 à 9 (DS:42BF) | 4 directions de déplacement | grisée si un mur ou un objet bloque ce côté |
| 11 (DS:42FB) | sorts | cachée pour le barbare, le nain et le 5e personnage |

Les clics sont lus dans une autre table, `zones_panneau` (DS:48A4, pointée par DS:4635) : x1, x2, y1, y2 puis la routine appelée, 10 octets par zone, terminée par FFFFh. Elle donne la position des 12 icônes à l'écran :

| Zone (x, y) | Action | Routine |
| --- | --- | --- |
| (24-41, 148-165) | fin du tour | `fin_tour` (0x0756) |
| (259-275, 162-178) | pas vers la gauche (x − 1) | 0x48A0 |
| (275-291, 162-178) | pas vers le haut (y − 1) | 0x4A2F |
| (259-275, 178-194) | pas vers le bas (y + 1) | 0x4AF7 |
| (275-291, 178-194) | pas vers la droite (x + 1) | 0x4968 |
| (48-64, 162-178) | fouille des portes secrètes et des pièges | `fouille_portes` |
| (48-64, 178-194) | fouille du trésor | `fouille_tresor` |
| (20-36, 165-181) | attaque | `mode_attaque` |
| (299-315, 156-172) | sorts | `action_sort` |
| (80-96, 180-196) | inventaire | `inventaire_sorts` |
| (4-20, 172-188) | ouvrir les portes de la case | `ouvre_portes` (0x0785) |
| (224-240, 180-196) | regarder : informations sous le curseur, jusqu'à un clic sur la même zone (?) | `mode_regarder` (0x0CB3) |

`fin_tour` arrête le tour (DS:3F9A = 1) ; une traversée de la roche lancée ce tour (+0x18 bit 0x80) devient active pour le tour suivant (bit 0x20).

## Déplacement

Au début du tour, les dés de déplacement tournent jusqu'à un clic : `lancer_deplacement` (0x672A) tire DS:3FC4 dés et la somme va dans `deplacement_restant` (DS:3F9C) ; au-delà de 24, elle est ramenée à 5. Le nombre de dés (`des_deplacement_tour`, 0x68AE) : 2 ; 1 avec l'armure de plates ou un objet de quête porté (+0x0F bit 0x40), sauf pour Sir Ragnar ; doublé par la potion de rapidité, puis par le vent rapide (effets consommés), 6 au plus.

Un pas (routines des 4 flèches) est refusé :

- si un personnage occupe la case d'arrivée (`personnage_en_dx`) : les héros ne se traversent pas ;
- s'il ne reste plus de déplacement, ou si le héros a déjà agi après avoir bougé (DS:3F9B bit 4) ;
- au bord du plateau ;
- s'il y a un mur de ce côté (octet de murs : 0x40 à gauche, 0x80 en haut, de la case ou de sa voisine), sauf avec la traversée de la roche (+0x18 bit 0x20) vers une case de la quête ;
- devant une porte secrète non révélée (bits 0x08 sans 0x04) ;
- si la case d'arrivée contient un monstre (1 à 32), un éboulis (0x30, 0x31) ou un meuble (0x40 et plus).

Un clic sur une case du plateau (`clic_plateau`) fait marcher le héros tout seul. Le jeu prend la case la plus proche du curseur parmi les positions de `position_cases`, puis `chemin_heros` (0x2DAC) cherche le plus court chemin en profondeur, borné par `deplacement_restant`. La coupe teste |dx| et |dy| séparément, pas leur somme. Une case est permise (`pas_permis`) si elle est dans une zone, vide ou de code 0x32 à 0x40, sans mur (sauf traversée de la roche) ni porte secrète non trouvée. La grille des profondeurs écrase `texte_briefing` (DS:0A0E). Les directions vont dans `chemin_trouve` (DS:4013), et `pas_automatique` joue un pas à chaque passage de la boucle.

Après avoir franchi une porte, le héros ne peut plus repasser une porte depuis la case où il est entré (`case_apres_porte`, DS:0E0F), et la case qu'il a quittée (`case_avant_porte`, DS:0E11) est exclue du chemin automatique et des cases cliquables, jusqu'au tour suivant.

Une porte fermée (bit 0x10 ou 0x20 sans 0x04) s'ouvre au passage (bit 0x04, son) et révèle la zone de l'autre côté. Une case de piège ou d'escalier (0x32 à 0x3F) se traverse ; les pièges se déclenchent ([pièges](#pièges)). Chaque pas retire 1 à `deplacement_restant` et pose DS:3F9B bit 1 (le héros a bougé).

Agir (fouille, attaque, sort : `fin_deplacement`, 0x6049) après avoir bougé met le déplacement restant à 0 ; la potion héroïque l'évite. Agir avant de bouger laisse le déplacement.

Déplacements propres à certaines quêtes :

- 5e LABYRINTHE DE MELAR et 16e LES SALLES FROIDES : passer la porte en (5, 3) ou (5, 4) réveille le monstre 1.
- 10e CHATEAU DES MYSTERES : un pas sur une case hors zone (0) téléporte le héros au hasard (table DS:43B2 : zone, x, y, porte) dans une autre zone ; il perd l'or de la mine (+0x0F bit 0x10). Un monstre sur la case d'arrivée est tué : « VOUS AVEZ TUE UN ENNEMI EN VOUS TELEPORTANT SUR LUI ». La destination (`tire_teleport`) est la somme de deux tirages de 0 à 5 : les 11 destinations ne sont pas équiprobables.
- 16e LES SALLES FROIDES : entrer dans la zone 31 (la pièce tournante) envoie le héros sur une des 6 positions de la table DS:43DE, tirée au dé, libre de tout personnage.

## Événements de quête

La première fois qu'une zone est révélée (`revele_zone`, 0x1514 ; table DS:53C3, 4 octets par zone, le 4e passe à FFh), certaines quêtes posent un drapeau. Dans les 6e, 7e, 10e et 12e quêtes, la zone de l'événement n'est pas marquée révélée : elle reste « nouvelle » et le drapeau est reposé à chaque révélation (la 6e en dépend : un autre héros peut encore reprendre son équipement). `evenements_quete` (0x0480) et `evenements_tour` (0x06D6), appelées à chaque passage de la boucle du tour, en tirent un message ou un effet.

| Quête du jeu (code) | Zone | Effet |
| --- | --- | --- |
| 2 SAUVETAGE DE SIR RAGNARD (1) | 22 | Sir Ragnar entre en jeu (5e fiche), `evenement_a` = héros qui l'a trouvé ; tout le plateau est révélé (bits 0xC0 des zones) et le bit 0x80 de chaque monstre est inversé (les monstres en réserve entrent en jeu). « VOUS AVEZ TROUVE SIR RAGNARD. UNE ALARME A AVERTI TOUS LES GARDES » |
| 6 LEGS DU SEIGNEUR ORC (5) | 29 | `evenement_b` = 1. Chaque héros qui joue ensuite reprend une fois l'équipement confisqué au départ (DS:4A9F) : « CETTE PIECE CONTIENT L'EQUIPEMENT QUE VOUS AVEZ CAPTURE » |
| 7 LE CHASSEUR DE PIERRES (6) | 25 | `evenement_b` = héros \| 80h : « KARLEN EST LE ZOMBI... » ; sert à la prime de fin (`fin_karlen`) |
| 10 CHATEAU DES MYSTERES (9) | 24 | `evenement_b` = 2 (sauf s'il vaut 1), puis 1 : « L'OR TROUVE DANS LA MINE ETAIT FAUX » ; affiche aussi un message mis en attente (DS:3FEA) |
| 12 BROUETTE DU SORCIER (11) | 31 | `evenement_b` = 1, puis une fois : « VOUS AVEZ ROMPU LE CACHET MAGIQUE QUI RETENAIT PRISONNIER LE SORCIER ... SEULE LA LAME DE L'ESPRIT PEUT LUI FAIRE DU MAL » |
| 16 LES SALLES FROIDES (15) | 31 | « C'EST UNE PIECE TOURNANTE. ATTENTION EN LA QUITTANT » |
| 17 LES COULOIRS SILENCIEUX (16) | toutes | dès le début : « LA BRUME DE LA MORT HANTE CES SALLES, SOYEZ PRUDENT A CHAQUE PAS » |

Pour LE MAGE DU FEU (8), `evenement_b` reçoit le héros qui tue Balur (routine de mort de Balur), et la prime est versée à la sortie.

Les numéros de quête du code (`numero_quete`, DS:3F92) commencent à 0 : la quête 1 du code est la 2e du jeu (Sir Ragnar), la 6 la 7e (LE CHASSEUR DE PIERRES, Karlen), la 9 la 10e (CHATEAU DES MYSTERES, la mine d'or). Les trois messages le confirment. Les quêtes 15 et 16 du code sont donc les 16e et 17e du jeu (LES SALLES FROIDES, LES COULOIRS SILENCIEUX).

## Fouilles

### Trésor

`fouille_tresor` (0x6BE0), icône de fouille du trésor enfoncée (pas pour Sir Ragnar) :

1. Si un monstre actif est dans la zone, rien ne se passe.
2. Octet de la zone dans `evenement_par_zone` (DS:4B70, octets 1036 à 1078 de QUESTn.BIN), mis à FFh : FFh = « CETTE PIECE A DEJA ETE FOUILLEE » ; n non nul = événement scripté n (ci-dessous) ; 0 = carte trésor.
3. La carte du dessus de `pioche_tresors` est retirée. Certaines sont remises sous la pioche (`remet_carte`) :

| Carte | Effet | Remise |
| --- | --- | --- |
| 0 à 7 | or : 50, 50, 100, 10, 25, 25, 50, 20 pièces (table DS:49CD), messages 0xF4 à 0x102 | oui |
| 8 | 10 × un dé de pièces d'or, et le héros passe son prochain tour (+0x18 bit 4) : « ... VOUS PERDEZ LA NOTION DU TEMPS ET MANQUEZ VOTRE PROCHAIN TOUR » | oui |
| 9 à 13 | potion (+0x10) : rapidité, curative, curative, force, ténacité (tables DS:43AD et DS:4892) | non |
| 14 | potion héroïque | non |
| 15 | eau bénite | non |
| 16 | « VOUS FOUILLEZ MAIS NE DECOUVREZ RIEN » | non |
| 17 à 19 | fil de détente, coup d'arbalète : 1 point de corps perdu | oui |
| 20 à 24 | monstre errant : le monstre 0 de la quête est posé sur la première case libre à côté du héros (haut, droite, bas, gauche) et l'attaque aussitôt. Sans case libre, la zone redevient fouillable et le jeu tire une autre carte | oui |

Une pioche de 25 cartes mélangée à chaque quête (`lance_quete`) ; les cartes non remises sortent du jeu jusqu'à la quête suivante.

### Portes secrètes et pièges

`fouille_portes` (0x6DFA), l'autre icône de fouille, cherche à la fois les portes secrètes et les pièges de la zone (`cherche_portes_pieges`, 0x720A, puis `fouille_case` pour chaque case) :

- Porte secrète : bit 0x08 de l'octet de murs de la case (QUESTn.BIN, +0x200), avec 0x10 (porte à gauche) ou 0x20 (porte en haut). Le jeu pose le bit 0x04 (révélée) et révèle la zone de l'autre côté. « UNE PORTE SECRETE S'OUVRE EN GRINÇANT DANS LE MUR ».
- Fosse cachée (0x32) : devient 0x33, « VOUS DECOUVREZ L'ENTREE D'UNE TRAPPE ».
- Lance (0x36) : retirée, « VOUS TROUVEZ ET DESARMEZ UN PIEGE A LANCES CACHE ».
- Chute de pierre (0x34) : repérée (DS:3FCB), sans message.

Ensuite, selon l'octet de la zone dans `portes_fouillees` (DS:4B9B, octets 1079 à 1121 de QUESTn.BIN) :

| Cas | Effet |
| --- | --- |
| déjà FFh | « CETTE PIECE A DEJA ETE FOUILLEE » (avant la recherche) |
| porte trouvée | la zone passe à FFh |
| fosse ou lance trouvée | rien de plus ; la zone n'est pas marquée et peut être fouillée de nouveau |
| rien trouvé, octet 0 | « MALGRE UNE RECHERCHE MINUTIEUSE VOUS NE DECOUVREZ RIEN », la zone passe à FFh |
| rien trouvé, octet n | événement scripté n (même table que pour le trésor), la zone passe à FFh |

### Événements scriptés

Un numéro n non nul dans `evenement_par_zone` ou `portes_fouillees` appelle la routine n − 1 de la table `evenements_fouille` (DS:5A89, 30 routines), une seule fois.

Chaque événement sert dans une seule quête. « Fouille » indique la table qui le déclenche : T trésor (`evenement_par_zone`), P portes et pièges (`portes_fouillees`). « Réarmé » : la routine remet le numéro dans la table, l'événement peut se reproduire.

| N° | Routine | Quête, zone, fouille | Effet |
| --- | --- | --- | --- |
| 1 | `evt_coffre_desarme_2` | 2 (z39, P), 3 (z37, P) | « VOUS DECOUVREZ QUE LE COFFRE A ETE PIEGE. VOUS LE DESARMEZ » |
| 2 | `fouille_vide` | 2 (z39, T) | coffre piégé si le piège n'a pas été trouvé (P de la zone 39 différent de FFh) : 1 point de corps perdu ; sinon « VOUS FOUILLEZ MAIS NE DECOUVREZ RIEN » |
| 3 | `evt_armoire` | 3 (z33, T) | potion curative et 30 pièces (« L'ARMOIRE DE CHENE ») |
| 4 | `evt_coffre_100` | 3 (z37, T) | 100 pièces ; coffre piégé (1 point de corps) si le piège n'a pas été trouvé |
| 5 | `evt_lance` | 3 (z26, T) | une lance (+0x0E bit 0x40), sauf pour l'enchanteur (rien) |
| 6 | `evt_coffre_potion_50` | 2 (z21, T) | potion curative et 50 pièces |
| 7 | `evt_coffre_magnus` | 4 (z35, T) | un des 3 coffres du prince (positions DS:44D9) : 250 pièces, coffre porté (+0x0F bit 0x40), « LE POIDS VOUS RALENTIT ». Réarmé tant que les 3 ne sont pas rapportés |
| 8 | `evt_cle_melar` | 5 (z25, T) | « VOUS DECOUVREZ LA CLE DE MELAR ... LE TRONE GLISSE DE COTE » : le trône est déplacé et un passage s'ouvre |
| 9 | `evt_talisman` | 5 (z32, T) | talisman du savoir (+0x0D bit 4), +2 points d'esprit |
| 10 | `evt_armure_borin` | 7 (z21, T) | armure de Borin (+0x0D bit 1) |
| 11 | `evt_coffre_karlen` | 7 (z25, T) | 200 pièces |
| 12 | `evt_baguette` | 8 (z35, T) | baguette de rappel (+0x0D bit 2) et 150 pièces |
| 13 | `evt_coffre_course` | 9 (z25, T) | un coffre (positions DS:44DF) : 100 pièces, coffre porté ; « VOUS NE POUVEZ TRANSPORTER QU'UN SEUL COFFRE ». Réarmé |
| 14 | `evt_bouclier` | 11 (z41, T) | un bouclier (+0x0F bit 1) ; l'enchanteur ne le prend pas (réarmé) |
| 15 | `evt_coffre_piege` | 11 (z33, P) | « ATTENTION, LE COFFRE EST PIEGE » |
| 16 | `coffre_gargouille` | 11 (z33, T) | le monstre 1 de la quête (la gargouille) s'anime et attaque |
| 17 | `prend_lame_esprit` | 13 (z38, T) | lame de l'esprit (+0x0D bit 0x10) |
| 18 | `evt_coffre_200` | 13 (z25, T) | 200 pièces |
| 19 | `evt_coffre_200_b` | 15 (z31, T) | 200 pièces |
| 20 | `evt_coffre_300` | 16 (z35, T) | 300 pièces |
| 21 | `evt_coffre_potion_100` | 17 (z15, T) | potion curative et 100 pièces |
| 22 | `coffre_fleche` | 17 (z33, T) | flèche : 1 point de corps ; P de la zone passe à FFh |
| 23 | `coffre_desarme` | 17 (z33, P) | piège désarmé ; T de la zone passe à FFh, le coffre ne se fouille plus |
| 24 | `cles_agrain` | 18 (z37, T) | une clé d'Agrain, 100 pièces, objet porté ; une seule par héros. Réarmé jusqu'à 4 clés |
| 25 | `evt_coffre_400` | 19 (z40, T) | 400 pièces (le message dit 200) |
| 26 | `evt_coffre_350` | 22 (z34, T) | 350 pièces |
| 27 | `evt_coffre_250` | 23 (z40, T) | 250 pièces |
| 28 | `evt_trone_500` | 24 (z31, T) | 500 pièces sous le trône |
| 29 | `coffre_potion` | 24 (z32, T) | potion curative |
| 30 | `evt_or_mine` | 10 (z24, T) | 5000 pièces et l'or de la mine (+0x0F bits 0x20 et 0x10) : « VOUS NE POUVEZ PLUS ATTAQUER OU VOUS DEFENDRE » ; `evenement_b` à 0 |

Une potion curative va dans le premier emplacement libre (+0x10 bit 4, sinon bit 8). C'est ce qui manquait à donjon-v2 pour les objets et passages scriptés (quêtes 5 et 10).

## Sorts

Les 12 sorts du jeu de plateau, numérotés par élément, trois par trois. Leurs messages sont les numéros 0x24 à 0x8E de `french-messages.txt`.

| N° | Élément | Sort | Routine | Effet |
| --- | --- | --- | --- | --- |
| 1 | Eau | Voile de brume | `sort_brume` | fiche +0x18 bit 1 : les monstres ignorent le héros |
| 2 | Eau | Eau de guérison | `sort_guerison` | +4 points de corps, sans dépasser le départ (DS:4394) |
| 3 | Eau | Sommeil | `sort_sommeil` | un dé ; sauf bouclier blanc, la cible s'endort (« L'ENNEMI S'EFFONDRE ET S'ENDORT SUR PLACE ») |
| 4 | Air | Tempête | `sort_tempete` | la cible passe son prochain tour |
| 5 | Air | Vent rapide | `sort_vent` | déplacement doublé au prochain tour |
| 6 | Air | Génie | `sort_genie` | menu « ORDONNEZ AU GENIE DE » : attaquer quelqu'un (5 dés de combat) ou révéler le contenu de la pièce (effet 13, `sort_genie_revele`). Bogue : « ANNULEZ » et le bouton droit révèlent aussi la pièce, le test d'annulation (`choix_menu` = 2 et FEh à la fois) ne pouvant jamais réussir |
| 7 | Feu | Courage | `sort_courage` | deux dés d'attaque de plus |
| 8 | Feu | Boule de feu | `sort_boule_feu` | deux dés : 2 points de dégâts, moins un par bouclier blanc |
| 9 | Feu | Feu de colère | `sort_feu_colere` | un dé : 1 point de dégât, sauf bouclier blanc |
| 10 | Terre | Traversée de la roche | `sort_traverse_roche` | passer à travers un mur au prochain déplacement |
| 11 | Terre | Peau de pierre | `sort_peau_pierre` | deux dés de défense de plus |
| 12 | Terre | Guérison du corps | `sort_guerison` | comme l'eau de guérison |

Écart avec le jeu de plateau : la résistance au sommeil et aux sorts de feu se joue sur un ou deux dés de combat (bouclier blanc), et non sur les points d'esprit de la cible.

Les sorts sont sans effet sur le Sorcier-Roi : avant l'effet, le jeu teste le type de la cible (champ +9 du monstre : 0x0B ou 0x0C avant la quête 15 du code, 0x0E ensuite) et affiche « CE SORT N'A AUCUN EFFET SUR UN ENNEMI ». Le sort n'est pas retiré dans ce cas ([bogue](bogues-reecriture.md#sorts)).

`action_sort` (0x2C74), quand l'icône des sorts (icône 11) est enfoncée, pour l'elfe et l'enchanteur seulement (personnages 2 et 3) :

1. Ouvre `inventaire_sorts` en mode 5 (DS:AD67) : le joueur choisit un sort, rangé dans la fiche (+0x16).
2. Lit les propriétés du sort dans `proprietes_sorts` (DS:4387, un octet par sort : 1, 1, 3, 3, 1, 3, 1, 3, 3, 1, 1, 3) : bit 0 = peut viser un personnage, bit 1 = un monstre, bit 2 = une case vide (aucun sort ne l'a). La guérison du corps (12) peut donc viser un monstre, pas l'eau de guérison (2).
3. Attend un clic sur la cible ; la zone (224, 180)-(240, 196) annule.
4. Range la routine d'effet du sort (table `effets_sorts`, DS:5A6F, 13 entrées : les 12 sorts, puis le génie qui révèle la pièce ; le menu du génie, dans l'inventaire, remplace le sort 6 par 13) dans DS:4097, puis l'appelle (`jmp [0x4097]`, en 0x0F01) ; l'effet affiche son message par `sort_message`. Sans cible valide : « CE SORT N'A AUCUN EFFET SUR UN ENNEMI. IL A ETE GASPILLE ».
5. `retire_sort` efface le bit du sort dans la fiche (avant la vérification de la vue : un sort perdu faute de voir la cible est retiré) : chaque sort ne sert qu'une fois par quête, comme dans le jeu de plateau. Sauf le génie qui révèle la pièce, rangé comme sort 13 : son bit n'est pas le bon, et le génie reste ([bogue](bogues-reecriture.md#sorts)).

Il faut voir la cible ([ligne de vue](#ligne-de-vue)), sauf pour les sorts 6, 9 et 13, un sort sur soi-même, ou une cible dans la même pièce (zone 21 et plus). Sinon le sort est gaspillé : « VOUS NE POUVEZ PAS JETER CE SORT A QUELQU'UN QUE VOUS NE VOYEZ PAS » pour un héros, message 0x56 pour un monstre.

## Ligne de vue

Deux mécanismes distincts.

**Vers une cible** (tir et sorts) : `ligne_de_vue` (0x1148) trace une ligne de type Bresenham du héros à la case visée, une case à la fois sur l'axe le plus long. `case_coupe_vue` teste le mur du haut (masque 0xAC) ou de gauche (0x5C) de chaque case ; une porte ne laisse voir que si elle est ouverte (bit 0x04). `resultat_vise` vaut 0 si la ligne est libre ; `portee_attaque` ne refuse le tir que s'il vaut 1 (mur, porte fermée ou personnage). L'occupant de la dernière case n'est pas testé. Deux bogues, vérifiés dans le code :

- Mur manqué. Le tracé teste toujours le mur du haut (ou de gauche) de la case où il entre. C'est juste en descendant ou vers la droite. En montant ou vers la gauche, le mur franchi est celui de la case qu'il quitte : le jeu teste donc le mur suivant, et saute le dernier test pour ne pas dépasser la cible. Le mur du haut (ou de gauche) de la case du tireur n'est jamais testé : un héros adossé à un mur voit et tire à travers lui vers le haut ou vers la gauche.
- Occupants. `case_coupe_vue` lit `occupants_vue` (DS:4946) indexée par le code brut de l'occupant. La table n'est cohérente (0 ou 1) que pour les meubles 0x40 à 0x5F : armoires, râteliers et cheminées bloquent, tables et coffres non. Pour un monstre (1 à 32) et pour les codes 0x30 à 0x3F, le jeu lit les tables voisines (`occupants_noms`...), jamais écrites pendant la partie. Le tir n'est refusé que si le résultat vaut 1 : seuls les monstres rangés 13, 15, 16 et 17 dans la quête bloquent un tir, et pièges ni éboulis ne bloquent. Le sort, lui, échoue dès que le résultat n'est pas nul : tout monstre sauf ceux rangés 2, 3, 18, 20 à 23 et 28 à 31, et tous les codes 0x30 à 0x3F, coupent la vue d'un sort.

**Cases alignées** : `vue_alignee` (0x2702), appelée à chaque redessin, marque vues sur la carte les cases alignées avec le héros dans les 4 directions, jusqu'au premier mur ou porte fermée, et réveille les monstres croisés. Rien dans la quête de code 9 (château des mystères). En colonne 12 ou 13, les deux colonnes sont balayées. Bogue (vérifié dans le code) : `vue_haut` teste `cl` (x) là où `vue_bas` teste `ch` (y). En colonne 0, le couloir de gauche du plateau, rien n'est révélé vers le haut ; ailleurs, le balayage vers le haut ne s'arrête que sur un mur. Dans les 24 quêtes, il en rencontre toujours un avant de sortir du plateau, même portes ouvertes (vérifié sur les données des quêtes) : pas de lecture hors de la grille.

## Objets

L'inventaire ([écran](02-ecrans.md#inventaire)) liste 36 objets. Pour chacun, la table `objets_champs` (DS:AE0E) donne le champ de la fiche à modifier au clic et la valeur à y mettre :

| Objets | Champ | Règle au clic |
| --- | --- | --- |
| Potions (0 à 6) | +0x17 | voir ci-dessous ; la potion est retirée de +0x10 |
| Artefacts (7 à 11) | +0x12 | baguette de rappel et talisman : sans effet (passifs). Les autres se prennent ou se posent. L'armure de Borin retire la cotte et l'armure de plates. Le poison d'orc et la lame de l'esprit lâchent l'arme en main |
| Armes (12 à 19) | +0x11 | une seule en main ; recliquer la lâche (et remet aussi +0x12 à zéro). La hache d'armes retire le bouclier. La trousse à outils désarme un piège |
| Armures (20 à 23) | +0x13 | se portent ou s'enlèvent. Cotte et plates : une seule des deux, et elles retirent l'armure de Borin. Bouclier refusé avec la hache d'armes en main |
| Sorts (24 à 35) | +0x16 | le sort choisi ; le génie ouvre son menu ([sorts](#sorts)) |

Le personnage 4 a des restrictions dans ce code (pas d'armure, seulement le bâton et la trousse à outils, table DS:AE56), mais l'inventaire ne s'ouvre pas pour lui : elles ne servent pas. L'enchanteur n'a ici aucune restriction.

Potions :

| Potion | Effet |
| --- | --- |
| Curatives (deux emplacements) | +4 points de corps, sans dépasser le départ ; « LE FLUIDE VOUS RANIME ». Le code efface aussi les autres potions en cours (+0x17) |
| Eau bénite | tue les squelettes, zombis et momies de la pièce (types 4 à 6) ; « VOTRE EAU BENITE A TUE n », sinon « VOUS AVEZ GASPILLE VOTRE EAU BENITE » |
| Force | deux dés d'attaque de plus |
| Ténacité | deux dés de défense de plus |
| Rapidité | déplacement doublé |
| Héroïque | rallume l'icône d'attaque : le héros attaque deux fois |

Boire une potion dont l'effet dure encore : « VOUS AVEZ TOUJOURS CETTE POTION DANS LE SANG ».

Trousse à outils (`trousse_outils`) : le jeu cherche un piège (codes 0x31 à 0x36) sur la case du héros puis sur les 4 cases voisines de la même zone (table DS:4399), et l'efface. Le nain réussit toujours ; les autres lancent un dé de combat. Sur un échec, le héros perd 1 point de corps :

| Piège | Réussite | Échec |
| --- | --- | --- |
| Fosse | « VOUS POSEZ UNE TRAPPE » | « LA PIERRE ... S'EFFONDRE ... ET PERDEZ 1 POINT DE CORPS » |
| Chute de pierre (0x34, 0x35) | « VOUS DEGAGEZ LE ROCHER » | « UN ROCHER TOMBE DU TOIT SUR LA TETE DU (héros) » |
| Lance (0x36) | « ... IL VOUS A MANQUE » | « ... PIEGE A LANCES ... PERDEZ 1 POINT DE CORPS » |

Sans piège à portée : « IL N'Y A PAS DE PIEGES SUR LESQUELS VOUS POUVEZ UTILISER VOS OUTILS ». La réussite sur un dé de combat (valeur non nulle renvoyée par `de_combat`) reste à confirmer.

## Monstres

`tour_morcar` joue les 32 monstres de DS:4D4A (10 octets, même format que dans QUESTn.BIN : +1 x, +2 y, +3 zone, +4 case, +6 drapeaux).

`tour_monstre` (0x2217) :

1. Rien si le monstre n'existe pas ou porte le bit 0x80.
2. Octet +6 : bit 1 = réveillé (sinon il ne joue pas) ; bit 4 = endormi, il ne se réveille que sur un 6 ; bit 2 = passe ce tour.
3. Pour chacun des 5 personnages, dans l'ordre des fiches, `monstre_vise` cherche un chemin jusqu'à lui (ci-dessous). Le premier personnage atteignable est attaqué : le monstre avance (`monstre_avance`), puis frappe (`combat_monstre`). Sinon le monstre reste sur place.
4. Quête 16 du code (17e du jeu, LES COULOIRS SILENCIEUX) : un monstre en réserve (+6 bit 0x80, non réveillé) est la brume de la mort. Elle avance de 6 cases par tour, sans tenir compte des murs, sur un circuit fixe (table DS:4657, direction en DS:3FE6) : vers la gauche jusqu'à x = 0, vers le haut jusqu'à y = 0, vers la droite jusqu'à (24, 0), vers la gauche jusqu'à x = 0, vers le bas jusqu'à y = 18, vers la droite jusqu'à x = 24, et ainsi de suite. À chaque case, un héros qui s'y trouve perd 1 point de corps (« L'AIR GLACIAL DE LA BRUME DE LA MORT VOUS FAIT DU MAL ») ; à 1 point, il meurt.

`monstre_vise` (0x22C3) :

1. Le personnage doit exister, être dans la même zone que le monstre et ne pas porter le voile de brume (+0x18 bit 1).
2. Le chemin est en L : d'abord sur l'axe où l'écart est le plus grand, puis sur l'autre, une case à la fois vers le personnage. Chaque pas (dx, dy) est rangé en DS:40A2.
3. Chaque case testée (`case_libre`) : la case du personnage visé termine le chemin (résultat 0 : attaque) ; un autre héros, un occupant (monstre, meuble) ou une autre zone le bloque (résultat 2 : pas d'attaque). Le monstre ne contourne pas un obstacle.
4. Le déplacement du monstre (premier octet de `types_monstres`) est décompté à chaque pas (`pas_chemin`), mais le test qui devrait arrêter le chemin (`jae` après l'appel) lit la retenue d'un `add` sur le pointeur du chemin, qui ne déborde jamais ; `inc` et `dec` ne la changent pas. Le chemin n'est donc pas limité : un monstre qui a un chemin libre vers un personnage de sa zone l'atteint et l'attaque, quelle que soit la distance (vérifié dans le code).

`combat_monstre` (0x1D8F) charge les images de combat (MEN), calcule les dés, appelle `attaque_contre_heros`, puis recharge MAPS. Les dés :

- Attaque du monstre : deuxième octet de `types_monstres` (DS:4806, 5 octets par type : déplacement, attaque, défense, routine appelée à sa mort).
- Défense du héros (`calcule_defense_heros`, 0x0B8B) : +0x15, remplacé par 4 avec l'armure de Borin ou l'armure de plates, 3 avec la cotte de mailles ; +1 avec le bouclier, +1 avec le casque ; +2 avec la potion de ténacité ou la peau de pierre, effets consommés par cette défense. Aucun dé si +0x0F bit 0x20 est posé (l'or de la mine).
- `attaque_contre_heros` : le héros compte comme boucliers toutes les faces sauf le bouclier blanc (4 faces sur 6, au lieu des 2 boucliers blancs du jeu de plateau) ; les crânes du monstre moins ces boucliers sont retirés des points de corps. « VOUS AVEZ SURVECU A L'ATTAQUE », ou `mort_heros`.

Types de monstres (`types_monstres`) :

| Type | Déplacement | Attaque | Défense | Type | Déplacement | Attaque | Défense |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 gobelin | 10 | 2 | 1 | 7 gargouille | 6 | 4 | 4 |
| 1 orc | 8 | 3 | 2 | 8 Ulag | 10 | 4 | 5 |
| 2 fimir | 6 | 3 | 3 | 9 Grak | 8 | 4 | 4 |
| 3 guerrier du chaos | 6 | 3 | 4 | 10 Balur | 8 | 2 | 5 |
| 4 squelette | 6 | 2 | 2 | 11 Sorcier-Roi (sur son trône ?) | 1 | 2 | 6 |
| 5 zombi | 4 | 2 | 3 | 12 Sorcier-Roi | 10 | 5 | 6 |
| 6 momie | 4 | 3 | 4 | 13 (?) | 6 | 3 | 5 |

Les types 13 et suivants servent à des quêtes précises (le 13 dans LE CHASSEUR DE PIERRES, 14 à 18 dans BASTION DU CHAOS, 19 et plus dans les dernières quêtes). La 24e quête utilise aussi un type 27, qui lit au-delà de la table. `retire_monstre` (0x2120) appelle la routine de mort du type :

| Type | Routine | Effet |
| --- | --- | --- |
| 8 Ulag | `prime_ulag` | « L'EMPEREUR OFFRE 200 PIECES D'OR A L'ASSASSIN D'ULAG », mais 100 pièces ajoutées |
| 10 Balur | `mort_balur` | 150 pièces à chacun des 4 héros, sans message ; le tueur est noté pour la prime de sortie |
| 14 | `prime_10` | prime de 10 pièces |
| 15 | `prime_monstre` | prime de 20 pièces |
| 16, 17 | `prime_30` | prime de 30 pièces |
| 18 | `mort_chaos_poison` | prime de 30 pièces et poison d'orc (+0x0D bit 8) |
| 19 | `etoile_ouest` | « LE ZOMBI LACHE L'ETOILE DE L'OUEST », 200 pièces |
| 22 | `mort_ouvre_escalier` | l'escalier apparaît (sortie de la quête) |
| 26 | `mort_sorcier_final` | `fin_du_jeu` : écran final au retour au menu |

## Attaque du héros

`calcule_attaque_heros` (0x214D) : +0x14 de la fiche, remplacé par le nombre de dés de l'arme en main (table DS:47FF, bits 0-1, plus 1) :

| Arme | Dés | Arme | Dés |
| --- | --- | --- | --- |
| Bâton | 2 | Arbalète | 3 |
| Épée courte | 2 | Hache à main | 2 |
| Glaive (épée large) | 3 | Lance | 2 |
| Hache d'armes | 4 | | |

Les bits hauts de la table (0x80, 0x40, 0x20, 0x10) ne sont pas lus : la portée est codée dans `portee_attaque`. Le poison d'orc donne 2 dés, la lame de l'esprit 3 (4 contre squelettes, zombis et momies). Puis (`bonus_attaque_heros`, 0x0B44) : contre le Sorcier-Roi, aucun dé sans la lame de l'esprit ; +2 avec la potion de force ou le courage, consommés par cette attaque.

`mode_attaque` (0x0833), quand l'icône d'attaque est enfoncée (pas pour Sir Ragnar, ni avec l'or de la mine, +0x0F bit 0x20) : le joueur clique sur un monstre ; la zone DS:4337 ou le bouton droit annulent. Le monstre doit être actif (+6 bit 1), sinon « ENNEMI HORS DE PORTEE DE VOTRE ARME ». Puis `portee_attaque` (0x0A3E), selon l'arme en main (+0x11) :

| Position du monstre | Armes permises | Refus |
| --- | --- | --- |
| case voisine, sans mur entre les deux | toutes sauf l'arbalète | arbalète, ou mur : « VOUS NE POUVEZ PAS TIRER D'ICI » |
| case en diagonale | bâton, épée courte, lance | les autres : « ENNEMI HORS DE PORTEE » |
| plus loin | arbalète, hache à main, lance, si la ligne de vue est libre (`sub_113e`) | les autres : « ENNEMI HORS DE PORTEE » ; ligne de vue coupée : « VOUS NE POUVEZ PAS TIRER D'ICI » |

Une hache à main ou une lance lancée est perdue (retirée de +0x11 et de +0x0E), l'arbalète non.

`attaque_heros` (0x0936) : le héros lance ses dés et compte les crânes ; le monstre lance ses dés de défense (`types_monstres`) et compte les boucliers noirs (face 2, 1 sur 6). Plus de crânes que de boucliers : le monstre est tué (+7 = 0, puis `retire_monstre`), quel que soit son type ; il n'a pas de points de corps. « L'ENNEMI EST MORT » ou « L'ENEMI A SURVECU ». Avec le poison d'orc, un orc qui survit peut être attaqué une seconde fois (« VOULEZ-VOUS ATTAQUER A NOUVEAU? », une fois par tour). La potion héroïque est consommée après l'attaque.

## Pièges

Quand un héros entre sur une case dont le code de `grille_occupants` est entre 0x32 et 0x36, `entre_piege` (0x4DC7) arrête son déplacement, change le code de la case et déclenche un piège (table `pieges`, DS:45A6). Rien ne se passe si un personnage est déjà sur la case (?).

| Code | Devient | Piège | Effet (`declenche_piege`, `piege_des`) |
| --- | --- | --- | --- |
| 0x32 fosse cachée | 0x33 | 1 | « LE SOL S'EFFONDRE SOUS VOS PIEDS », 1 point de corps perdu |
| 0x33 fosse connue | 0x33 | 2 | un dé de combat : sur un crâne, « LE MECANISME DE LA TRAPPE CRAQUE ... MAIS TIENT BON » ; sinon comme la fosse cachée |
| 0x34 chute de pierre | 0x34 | 4 | un dé à 6 faces : sur un 6, sans casque, « DE LA MAÇONNERIE TOMBE DU TOIT », 1 point de corps perdu ; sinon elle manque. La case passe ensuite à 0x31 |
| 0x35 | 0x35 | 0 | rien |
| 0x36 lance | 0 (retirée) | 3 | un dé de combat : sur un crâne, rien ; sinon « PIEGE A LANCES », 1 point de corps perdu |

Le déplacement restant tombe à 0 après le piège. Un héros à 0 point de corps meurt (`mort_heros`).

Chute de pierre, règles propres :

- 5e quête (LABYRINTHE DE MELAR) : « UN ROCHER TOMBE DANS LE COULOIR ET BOUCHE LE PASSAGE » ; un éboulis est posé en (25, 7). Si un héros y est, il perd 1 point de corps (`trois_des_un_point`).
- 12e quête (BROUETTE DU SORCIER, code 11) : le rocher ne tombe qu'une fois tous les héros passés (`heros_absents` = 0Fh) ; l'éboulis est posé en (0, 0) (?).

La trousse à outils et la fouille des pièges retirent ces codes ([objets](#objets)).

## Fin de quête

Un héros sort de la quête quand il est sur l'escalier (codes 0x38 à 0x3B de `grille_occupants`) et que son sprite (`sprite_courant`, DS:4639) est au repos (premier octet à 1 : le pas est fini). C'est `fin_quete` (0x184E), appelée à chaque passage de la boucle du tour :

1. Son bit est posé dans `etat_quete`, il quitte `heros_en_jeu` (FFh) et sa fiche est désactivée (+0 = 0). Exception : dans la 4e quête, ces trois points sont faits par la routine de la quête.
2. « VOUS AVEZ ECHAPPE INDEMNE A LA QUETE », puis la routine de la quête (`fins_quetes`, DS:44A9, quêtes du code 0 à 14 ; les quêtes de l'extension n'en ont pas).

| Quête du jeu | Routine | Effet |
| --- | --- | --- |
| 1 LE LABYRINTHE | `fin_labyrinthe` | le premier sorti reçoit 100 pièces d'or |
| 2 SAUVETAGE DE SIR RAGNARD | `fin_ragnar` | quand Sir Ragnar sort : « L'EMPEREUR OFFRE 100 PIECES D'OR AU SAUVEUR », mais le héros qui l'a trouvé (`evenement_a`) reçoit 200 pièces |
| 4 L'OR DU PRINCE MAGNUS | `fin_or_prince` | avec le coffre (+0x0F bit 0x40) : « GARDER LE COFFRE » ou « RENDEZ-LE AU PRINCE » (récompense de 200 annoncée, 50 pièces retirées de l'or). Puis, s'il reste des coffres : « ABANDONNEZ LA QUETE » ou « ALLEZ CHERCHER PLUS D'OR » (le héros repart de (3, 11), sinon de (4, 11) ou de (3, 12) ; seule la colonne est testée, voir [bogues-reecriture.md](bogues-reecriture.md#fin-de-quête)), et il continue son tour |
| 7 LE CHASSEUR DE PIERRES | `fin_karlen` | 100 pièces si Karlen a été trouvé (`evenement_b` posé) |
| 8 LE MAGE DU FEU | `fin_balur` | 150 pièces au héros qui a tué Balur ; sinon « BALUR EST TOUJOURS VIVANT » |
| 9 COURSE CONTRE LA MONTRE | `fin_course` | retire l'objet de quête (+0x0F bit 0x40) |
| 10 CHATEAU DES MYSTERES | `fin_or_faux` | si le héros a l'or de la mine (+0x0F bit 0x20) : 5000 pièces retirées, « L'OR TROUVE DANS LA MINE ETAIT FAUX » |

`ajoute_or` (0x6906) n'ajoute rien si le héros a déjà 9999 pièces ou plus.

Mort d'un héros (`mort_heros`, 0x10D8) : points de corps, or, équipement (+0x0E, +0x0F), artefacts (+0x0D) et objets en service remis à zéro ; la fiche est désactivée et le bit du héros posé dans `etat_quete`. Le héros reste « en jeu » à l'écran des héros, mais `choix_quete` ne compte pas un héros sans points de corps.

La quête s'arrête (`quete_continue`) quand `etat_quete` vaut 0Fh : les 4 héros sont sortis, morts ou absents. Dans la 2e quête, elle continue tant que Sir Ragnar est sur le plateau. Le jeu affiche alors « LES JOUEURS SONT TOUS ELIMINES », même si tous sont sortis vivants, et revient au menu titre. Après la 15e quête (`numero_quete` ≥ 15) et si DS:3FE7 est posé, l'écran final s'affiche ([02-ecrans.md](02-ecrans.md#boucle-principale)).

Abandon de la partie (`commandes` = 40h pendant un tour) : les fiches et `heros_en_jeu` sont restaurés depuis la copie faite par `lance_quete`, et `numero_quete` est remis à 0.

## Plateau en mémoire

`lance_quete` recopie les 1024 premiers octets de QUESTn.BIN en DS:546F (`grille_zones`) : zone de chaque case (bits 0 à 5), puis (+0x200) murs et portes. La grille des occupants suit, en DS:586F (= `grille_zones` + 0x400) : pour chaque case, le numéro du monstre qui l'occupe (1 à 32) ou le code du mobilier et des pièges (0x30 et plus, voir [FORMATS.md](../../docs/FORMATS.md#quêtes--questnbin)). `index_case` (0x607E) donne l'index d'une case à partir de (x, y).

Octet de zone : bits 0 à 5 la zone, bit 0x40 case vue sur la carte, bit 0x80 bord vu (une voisine de gauche ou du haut est vue, ses murs sont tracés). Fiche d'un personnage : +4 et +5 pointent sa case dans la grille des murs (`place_personnage`). Monstre : +8 l'image (sprite, nom, carte), +9 le type (`types_monstres`), +0 bit 0x80 « pas encore vu », effacé quand un héros voit la zone.

Bogue (vérifié dans le code) : `monstre_actif_case` (0x6DD7) retire 1 au numéro du monstre avant `adresse_monstre`, qui le retire déjà ; c'est le seul des 6 appelants à le faire. Quand un héros fouille le trésor, `monstre_dans_zone` teste donc l'octet +6 du monstre n − 1 au lieu du monstre n. Pour le monstre 1, l'index devient FEh : le pointeur est lu en DS:4E06, c'est-à-dire les octets +8 et +9 (image et type) du monstre 19.
