# Portage web

HeroQuest PC (Gremlin, 1991) dans un navigateur, à partir du code original traduit en JavaScript. Les fichiers du jeu ne sont pas copiés ici : en local, `fichiers.php` les lit dans `../jeu/` ; sur le site publié (GitHub Pages, téléphone), ils arrivent par un paquet de données importé sur l'appareil ([WEB_DEPLOIEMENT.md](../WEB_DEPLOIEMENT.md)).

## Lancer

```bash
php -S 127.0.0.1:8765 -t web       # depuis la racine du dépôt
```

Puis ouvrir `http://127.0.0.1:8765/`. La page enchaîne les programmes comme `HERO.EXE` : `INTRO.EXE`, puis `QUEST.EXE`.

Un seul affichage, le VGA, et un seul son, l'AdLib. La page fournit `QUEST.CFG` avec ces choix : l'intro ne pose donc pas ses questions de configuration, et la touche S (« Press S to change config ») est ignorée, car elle rouvrirait ces questions et l'écran des drapeaux, qui n'existe qu'en EGA. La langue se choisit dans l'adresse. Les commandes des joueurs restent celles du `QUEST.CFG` enregistré (souris par défaut).

| Adresse | Effet |
| --- | --- |
| `index.html?sans-intro` | lance directement le jeu ; pendant l'intro, Échap ou le bouton « Passer l'intro » font de même |
| `index.html?langue=en` | langue des textes : `fr` (par défaut), `en`, `es`, `de`, `it` |
| `index.html?genere` | code généré seul, sans les routines réécrites de `jeu/lisible/` (pour comparer) |
| `index.html?debug` | affiche sous l'écran le programme, le temps de jeu et l'IP ; expose `window.jeu` (son, machine) |
| `index.html?paquet`, `?paquet=URL`, `?importer` | ignore le serveur PHP et utilise le paquet de l'appareil ; l'importe depuis une adresse ; propose d'en importer un autre |
| `index.html?tactile`, `?sans-tactile` | force ou masque les commandes tactiles (affichées d'office sur un écran tactile) |
| `index.html?inspecteur` | panneau qui montre la partie telle que le code la voit (voir « Inspecteur ») |
| `index.html?vue=moderne`, `?vue=origine` | force la vue moderne du plateau ou l'écran d'origine, sans garder le choix ; sinon le choix gardé (bouton, F9), d'origine par défaut (voir « Vue moderne ») |

Le jeu dessine son propre curseur. Clavier : positions physiques du PC (voir `jeu/clavier.js`) ; Ctrl quitte.

Son : comme dans l'original, la musique joue au départ (dès l'intro) et les effets sont muets ; F10 coupe la musique et active les effets. Le navigateur n'ouvre le son qu'au premier clic ou à la première touche.

## Fichiers

| Chemin | Rôle |
| --- | --- |
| `jeu/quest.gen.js`, `jeu/intro.gen.js` | code traduit, généré par `outils/recompiler.py` : une fonction par routine, au nom de `original/symboles.txt` (ou `symboles-intro.txt`), chaque instruction d'origine en commentaire. Ne pas modifier à la main |
| `jeu/machine.js` | ce que le code attend autour de lui : registres et drapeaux du 8086, mémoire de 1 Mo, pile, DOS (fichiers, mémoire, vecteurs), BIOS (vidéo, clavier, zone de données), VGA 13h, mode texte, souris, ports, IRQ clavier, temps |
| `jeu/exepack.js` | décompression EXEPACK et relocations, comme DOS au chargement |
| `jeu/principal.js` | la page : source des fichiers (serveur PHP ou paquet), boucle au rythme du temps réel, affichage, entrées souris, tactiles et clavier |
| `jeu/paquet.js`, `jeu/archive.js` | paquet de données du site publié (IndexedDB, sauvegardes) ; format d'archive commun avec `fichiers.php` |
| `jeu/tactile.js` | commandes tactiles : clic droit, clavier de l'appareil, F10, vibration ; gestes sur l'écran (appui long, deux doigts) dans `principal.js` |
| `sw.js`, `manifest.webmanifest`, `icones/` | hors ligne et installation sur l'écran d'accueil (site publié) |
| `jeu/lisible/` | le code réécrit à la main, lisible (voir « Code lisible ») |
| `jeu/vue/` | lecture de l'état de la partie (voir « État de la partie ») et inspecteur (voir « Inspecteur ») |
| `jeu/clavier.js` | codes clavier du PC |
| `jeu/son.js` | joue les WAV (de `sons/` ou du paquet) quand le jeu appelle son pilote (int 60h : jouer, arrêter, silence) ; la musique en boucle |
| `sons/` | les morceaux du pilote AdLib en WAV (mono, 16 bits, 22 050 Hz), générés (voir « Son »), ignorés par git |
| `fichiers.php` | les fichiers d'origine en une archive, sans ceux des autres versions (`.EGA`, pilotes Tandy et MT-32) ; écrit `QUEST.SAV` et `QUEST.CFG` dans `sauvegardes/` (ignoré par git), jamais dans le jeu d'origine |

## Comment le code est traduit

`recompiler.py` part du désassemblage suivant le flot (`desassembler.py`) et traduit chaque instruction atteinte. Une routine devient une fonction `nom_adresse(m, ip)` : elle exécute ses instructions tant que IP reste chez elle, puis rend IP à `machine.executer`. Appels, retours et sauts passent par la vraie pile du programme, comme sur le processeur d'origine : les astuces de pile et les sauts entre routines du code d'origine marchent sans traitement particulier.

- Les segments relogés par DOS (table EXEPACK) deviennent `valeur + m.L`.
- Les octets de code que le programme réécrit (code automodifié, par exemple 0x26C9) sont relus en mémoire à chaque passage ; une écriture dans un autre octet du code traduit est signalée dans la console.
- Le temps est compté en instructions, 3000 par milliseconde, comme `cycles = fixed 3000` sous DOSBox-X : attentes, animations et retour de trame (70 Hz) durent comme sous DOSBox-X.

Le résultat est identique à l'original par construction : même mémoire, mêmes adresses, même générateur de hasard. On peut ensuite réécrire une routine à la main en gardant la version générée comme référence.

## Code lisible

`jeu/lisible/` réécrit les routines du jeu en classes et méthodes, avec des noms clairs, pour expliquer le fonctionnement du jeu de 1991. Chaque routine réécrite remplace sa version générée et travaille sur la même mémoire : le reste du jeu, encore généré, ne voit pas la différence.

| Fichier | Contenu |
| --- | --- |
| `donnees.js` | vue nommée du segment de données : variables communes (`numeroQuete`, `adresseCible`...), fiche d'un personnage (`Fiche`), monstre (`Monstre`), bits des objets et des sorts ; chaque module ajoute ses variables avec `definirVariables` |
| `module.js` | base des modules : `appeler` une routine d'origine et attendre son retour, `sauter` vers elle, `afficherMessage` |
| `hasard.js` | le générateur de hasard (registre à décalage de 32 bits) |
| `combat.js` | dés de combat, attaque d'un héros, attaque d'un monstre |
| `deplacement.js` | dés de déplacement, fin du déplacement, flèches, les 4 pas, pièges cachés, téléports des quêtes 10 et 16, clic sur le plateau, chemin automatique |
| `panneau.js` | valeurs du panneau (corps, esprit, or, déplacement) et ajout d'or |
| `boite-message.js` | boîtes de message (parchemin, boutons) et attente du briefing |
| `ecrans.js` | écrans hors du plateau : menu titre, choix de la quête, héros, armurerie, cartes des éléments, menus en liste, saisie d'un nom |
| `quete.js` | mise en place d'une quête (QUESTn.BIN), briefing, mélange de la pioche des trésors |
| `texte.js` | socle : texte à l'écran (suite d'octets et codes de contrôle), messages de la table `textes` |
| `decompression.js` | socle : décompression LZ (images, écrans, textes), comptée bloc par bloc |
| `attentes.js` | socle : attentes actives (boucles vides comptées en instructions), attentes du joueur et de l'écran |
| `commandes.js` | socle : commandes du joueur (clavier, manette, souris) fusionnées en un octet, curseur |
| `fichiers.js` | socle : fichiers par l'int 21h (ouvrir, lire, créer, écrire, fermer) |
| `son.js` | socle : effets sonores (haut-parleur, Tandy, ou morceau du pilote AdLib et MT-32) |
| `curseur.js` | socle : curseur de la souris (fond restauré, image rognée au bord, position notée pour les zones) |
| `tampon.js` | socle : tampon de l'écran (effacé, envoyé à l'écran, en rideau) ; seul le mode VGA est réécrit, les autres modes sautent vers le code généré |
| `sprites.js` | moteur des sprites : place libre, ordre de profondeur, dessin, scripts d'animation |
| `vue.js` | vue du plateau : fenêtre de 6 × 5 cases, sols, murs, portes, sprites des personnages, des monstres et des meubles |
| `carte.js` | carte du plateau : parchemin, sols, murs, occupants et héros, cases vues et bordées |
| `tour.js` | tour d'un personnage : préparation, tempête, réveil d'un héros endormi, boucle du tour ; clic sur une zone du panneau, fin du tour |
| `fouilles.js` | fouille du trésor : pioche des cartes (tirer, remettre), monstre actif dans la zone, effet de chaque carte (or, potions, rien, arbalète, monstre errant) ; fouille des portes secrètes et des pièges, case par case |
| `ligne-de-vue.js` | ligne de vue du héros vers une case (Bresenham, avec le bogue du seuil sur l'axe x), mur ou occupant qui coupe la vue, index d'une case, personnage sur une case ; cases alignées vues à chaque redessin |
| `monstres.js` | tour de Morcar : tour de chaque monstre (réveil, tempête), chemin vers un personnage, cases libres, avance pas à pas puis attaque, brume de la quête 17 |
| `pieges.js` | déclenchement des pièges (fosse, lance, chute de pierre), rochers des quêtes 5 et 12, héros sous le rocher (code automodifié) |
| `sorts.js` | lancement d'un sort (choix dans l'inventaire, désignation de la cible, Sorcier-Roi, ligne de vue, sort retiré) et effets des 12 sorts (cible héros ou monstre, résistance aux dés, mort, génie) |
| `evenements.js` | événements de quête (révélation d'une zone, messages scriptés, équipement repris, Sorcier réveillé), quête finie ou non (avec les drapeaux de sa dernière comparaison) ; fin de quête : sortie par l'escalier, fin propre à chaque quête (primes, coffre du prince), mort d'un héros |
| `evenements-fouille.js` | les 31 événements scriptés de fouille (coffres, objets, pièges, objets à porter, clé de Melar, gargouille) |
| `inventaire.js` | liste des objets d'une page (bits de la fiche vers la liste, objets en service), règles d'un clic sur un objet (armures, armes, artefacts, potions, eau bénite) |
| `messages.js` | numéros des messages utilisés, avec leur texte |
| `adresses.gen.js` | adresse de chaque routine nommée, générée par `outils/adresses.py` depuis `original/symboles.txt` |
| `routines.js` | branchement : adresse d'origine -> méthode, registres rendus aux appelants, temps compté |

Réécrites à ce jour (QUEST.EXE), les 381 routines, en 416 entrées de `ROUTINES_QUEST` (35 sont des étiquettes au milieu d'une routine, comme les fins de quête ou `lance_sort`) :

- hasard et combat : `hasard`, `de6_moins_un`, `de_combat`, `compte_cranes`, `calcule_des_monstre`, `bonus_attaque_heros`, `calcule_defense_heros`, `calcule_attaque_heros`, `attaque_heros`, `perd_arme_lancee` et `fin_tir` (code mort), `combat_monstre`, `attaque_contre_heros`, le mode attaque (`mode_attaque`, `clic_attaque`, `portee_attaque`), `affiche_des`, le gros plan du combat (`animation_combat`, `animation_attaque_monstre` et leur boucle commune, l'étiquette `gros_plan_combat`) ;
- déplacement et portes : les dés à l'écran (`image_des`, `efface_des`, `affiche_deplacement`, `affiche_chiffre`), `chemin_essaie` et `pas_permis` (déjà en ligne dans `chemin_heros`), `ouvre_portes` (étiquette), `ouvre_portes_case`, `porte_reveille`, `teste_porte_reveille`, `des_deplacement_tour`, `tirage_deplacement` (avec `lancer_deplacement`), `fin_deplacement`, `arrete_deplacement`, `fleches_deplacement`, `pas_gauche`, `pas_droite`, `pas_haut`, `pas_bas` (avec `pas_fait`, `personnage_en_dx`, `porte_reveille`), `pas_automatique`, `clic_plateau`, `chemin_heros` (avec `chemin_essaie` et `pas_permis`), `tire_teleport`, `entre_piege` ;
- tour d'un personnage : `tour_personnage`, `commandes_tour`, `clic_tour`, `zone_panneau`, `zone_cliquee`, `zone_sous_curseur`, `dessine_icones`, `fin_tour`, le panneau d'icônes (`icones_actives`, `icones_etat`, `icones_init`, `icones_selon_situation`, `survol_icones`, `relache_icones`, `fleches_grisees` (code mort)) ;
- inventaire : `numero_bit`, `liste_bits`, `marque_en_service`, `marque_objet`, `eau_benite_case`, `utilise_objet` (règles d'un clic sur un objet ; déclarée comme routine dans `symboles.txt` le 27 novembre 2026, c'était un bloc de `inventaire_sorts`), `choix_arme_mort` (code mort, entre deux choix de `utilise_objet`), l'écran (`inventaire_sorts` avec ses étiquettes `page_categories`, `page_objets`, `boucle_objets`, `ferme_inventaire` ; `dessine_objets`, `barre_texte`), le choix d'un sort (`choix_sort`, `menu_genie`), la trousse à outils (`trousse_outils`, `piege_case`) ;
- fouille du trésor : `fouille_tresor`, `tire_carte`, `remet_carte`, `monstre_dans_zone`, `monstre_actif_case`. Encore générés : les événements scriptés de fouille ;
- portes secrètes et pièges : `fouille_portes`, `cherche_portes_pieges`, `fouille_case`, `ouvre_porte_secrete`. Le déclenchement : `declenche_piege` (déclarée comme routine dans `symboles.txt` le 1er décembre 2026), `piege_des`, `trois_des_un_point` ;
- ligne de vue : `ligne_de_vue`, `case_coupe_vue`, `vue_cible`, `tir_ligne_libre`, `index_case`, `personnage_en_dx`. Sorts : le lancement (`action_sort`, `sort_sur_heros`, `sort_sur_monstre`, `lance_sort`, `retire_sort`, `sort_message`) et les 11 routines d'effet (`sort_brume`, `sort_guerison`, `sort_sommeil`, `sort_tempete`, `sort_vent`, `sort_genie`, `sort_courage`, `sort_boule_feu`, `sort_feu_colere`, `sort_traverse_roche`, `sort_peau_pierre`), le génie qui révèle la pièce (`sort_genie_revele`, étiquette dans `sort_genie`) et le choix des sorts au départ (`attribue_sorts`, `choix_elements`, `choisit_element`) ;
- événements de quête : `evenements_quete`, `evenements_tour`, `evenements_et_piege`, `quete_continue` (rend aussi ZF et CF : un appelant teste ZF), `revele_zone` (avec `adresse_case`, où elle aboutit) ;
- fin de quête : `fin_quete`, les 7 fins propres aux quêtes de la table `fins_quetes` (`fin_labyrinthe`, `fin_ragnar`, `fin_or_prince` avec `case_prise_heros`, `fin_karlen`, `fin_balur`, `fin_course`, `fin_or_faux`), `apres_sortie`, `message_puis_sortie`, `mort_heros`, `pause_250`, `pause_150`, `affiche_et_pause`, `heros_hors_quete`, `heros_absent`, `pose_bit_heros` ;
- événements scriptés de fouille : les 31 routines de la table `evenements_fouille` et `potion_or_message_b` (liste dans `evenements-fouille.js`) ;
- cases alignées : `vue_alignee`, `vue_direction`, `vue_depuis_case`, les 4 balayages `vue_bas`, `vue_gauche`, `vue_droite` et `vue_haut` (étiquette de `vue_depuis_case`), `marque_case_ligne`, `reveille_monstre_case` ;
- valeurs du panneau et or (`panneau.js`) : `ajoute_or`, `ajoute_or_di`, `chiffre_decimal`, `affiche_or`, `affiche_or_fiche`, `affiche_valeurs_fiche`, `affiche_corps_esprit`, `affiche_nom_portrait`, `dessine_icones_fiche` ;
- boîtes de message (`boite-message.js`) : `affiche_message`, `dessine_boite_message`, `restaure_boite`, `restaure_lignes`, `dessine_rouleau`, `dessine_boutons`, `dessine_bouton`, `attente_briefing`, `texte_sous_curseur`, `longueur_texte` ;
- mise en place d'une quête (`quete.js`) : `lance_quete` (plateau, héros, monstres, occupants, briefing, règles des quêtes 1, 5 et 7) et son étiquette `melange_tresors`, `mot_table`, `mot_table_octets`, `retire_or_mine` (code mort) ;
- écrans hors du plateau (`ecrans.js`) : `affiche_texte_tampon` (code mort), `menu_titre` et son étiquette `boucle_menu_titre`, `choix_quete` (héros en jeu, chargement des images, menu des quêtes sur deux pages), `armurerie` et ses étiquettes `boucle_armurerie` et `achete_objet` (testée jusqu'au retour au menu, le saut vers la boucle restant dans la routine), `armurerie_survol`, `marque_achats`, `marque_bits`, `dessine_elements`, `menu_liste`, l'écran des héros (`ecran_heros` et son étiquette `boucle_heros`, où reviennent ses boutons) et ses boutons (`choisit_heros_1` à `choisit_heros_4`, `heros_en_jeu`, `heros_renouvele`, `heros_nomme`, testé avec le clavier à l'écran de `saisie_texte`), `saisie_texte` (clavier à l'écran), `dessine_cadre`, `liste_emplacements`, `saisie_fin`, la sauvegarde (`sauvegarde_menu`, avec ses accès DOS directs), les chargements d'images (`charge_ecran_menus`, `charge_ecran_plateau`, `charge_men`, `charge_maps`) ;
- tampon de l'écran (`tampon.js`, socle) : `efface_tampon`, `efface_ecran_tampon`, `affiche_tampon`, `affiche_tampon_rideau`, `fond_vers_tampon`, `restaure_rect`, `restaure_rect_es` et son étiquette `restaure_rect_tampon` (nommée le 25 décembre 2026 dans `symboles.txt`), la copie d'une image avec transparence (`copie_image`, appelée pour chaque image du jeu) et sans (`copie_image_opaque`, code mort), `efface_ecran`, les changements de mode (`mode_vga`, `mode_ega`, `mode_tandy`), les adresses EGA et Tandy d'un pixel (`adresse_ega`, `adresse_tandy`) ;
- décompression (`decompression.js`, socle) : `lz_decompresse` ;
- commandes du joueur (`commandes.js`, socle) : `lit_commandes`, `lit_joystick`, `curseur_clavier`, `lit_souris`, `souris_position`, le clavier (`clavier_installe`, `clavier_retire`, et le gestionnaire de l'int 9 `clavier_interruption`, qui finit par `iret`), la saisie (`saisie_ligne`, `saisie_nombre`), la manette (`joystick_position`, `joystick_boutons`, `etalonne_joystick`) ;
- effets sonores (`son.js`, socle) : `son_porte`, `son_clic`, `son_piege`, `son_sort`, `son_pas`, `son_des`, `son_monstre_tue`, `son_monstre_touche`, la note du haut-parleur `son_bip`, la musique de fond (`son_prepare`, `son_musique`, coupée par F10) `son_arret` et le chargement du pilote (`son_charge_pilote`) ;
- fichiers (`fichiers.js`, socle) : `charge_fichier`, `sauve_fichier`, `fichier_ouvre`, `fichier_lit`, `fichier_cree`, `fichier_ecrit`, `fichier_ferme`, la création de QUEST.SAV (`sauve_quest_sav`), et l'erreur critique (`installe_erreur_disque`, `erreur_disque`) ;
- attentes (`attentes.js`, socle) : `pause_courte`, `pause_longue` (code mort), `temporise`, les attentes du joueur (`attend_clic`, `attend_clic_complet`, `attend_relache_boutons`, `attend_relache`, l'étiquette `attend_bouton_droit`, `attend_commande` (code mort), `attend_touche`, `touche_enfoncee`, `attend_touches_relachees`) et de l'écran (`attend_retour_vertical`, `attend_trame`, avec `lit_ports_video`) ;
- curseur (`curseur.js`, socle) : `curseur_efface`, `curseur_dessine`, `curseur_memorise`, `lit_commandes_al`, `efface_sprite` (code mort) ;
- texte à l'écran (`texte.js`, socle) : `affiche_texte`, `affiche_texte_si`, `affiche_texte_sans_fond`, `affiche_chaine`, `affiche_chaine_sans_fond`, `ligne_ecran`, `coord_caracteres` (code mort), le fond d'une boîte de texte (`efface_boite`) et la boîte complète (`boite_texte`, code mort), et pour la mise au point `affiche_registres`, `affiche_registres_attend`, `point_arret` (code mort), `affiche_hexa`, `chiffre_hexa_haut`, `chiffre_hexa_bas`, `chiffre_hexa`, le dessin d'un caractère et les codes de contrôle (`affiche_caractere`, version VGA ; les autres modes restent générés) ;
- moteur des sprites (`sprites.js`) : `sprite_libre`, `ordonne_sprites`, `dessine_sprites`, `dessine_sprite`, `anime_sprites`, `anime_sprite`, `anime_curseur` (code mort), `restaure_tampon`, `sauve_tampon`, `restaure_tampon_combat`, `init_sprites_icones`, `ordre_trace_heros` ;
- vue du plateau (`vue.js`) : `redessin_plateau`, `image_cible`, `image_personnage`, `image_par_table` et `sprite_porte_case` (code mort ; cette dernière écrit dans ses propres opérandes), `affiche_zone_heros`, `marque_zone_vue`, `dessine_case_vue`, `murs_case_vue`, `sprite_porte`, `portes_avant_case` et `murs_case` (étiquettes), `copie_mur_gauche`, `copie_mur_haut`, `source_mur_gauche`, `source_mur_haut`, `source_mur`, `dessine_sol_case`, `copie_sol`, `redessine_vue`, `redessine_plateau`, `place_personnages`, `place_personnage`, `sprite_occupant`, `prepare_meuble` (on y entre par un saut, le code du meuble empilé), `place_sprite_case`, `image_personnage_sprite`, `adresse_case_perso`, `position_sprite_case`, `rang_case_heros`, `bords_zone`, `revele_derriere_porte`, `prepare_heros` ;
- carte du plateau (`carte.js`) : `plateau_ciblage`, `porte_en_mur_carte` (code mort), `marque_case`, `mode_regarder`, `designe_case`, `dessine_carte`, `sol_carte`, `murs_carte`, `occupant_carte` (étiquette), `tuile_murs`, `tuile_carte`, `copie_tuile_carte`, `marque_case_vue`, `marque_case_courante` ;
- lancement et boucle de jeu (`demarrage.js`) : `demarrage` (point d'entrée, menu titre, écran de la victoire finale), `partie`, `lit_configuration`, `initialise_jeu`, `alloue_memoire`, `charge_donnees`, et `ecran_shields`, la protection contre la copie (code mort : son appel est remplacé par trois `nop` dans `demarrage`, et SHIELDS.EGA n'est pas fourni ; testée avec Espace et un nombre au clavier) ;
- monstres : `adresse_monstre`, `tour_morcar`, `tour_monstre`, `monstre_vise`, `monstre_avance`, `case_libre`, `case_cible`, `pas_chemin`, `fiche_personnage`, la brume de la mort (les 6 pas de `circuit_brume`, `brume_de_mort`), `retire_monstre` et les routines de mort de `types_monstres` (`prime_ulag`, `mort_balur`, `prime_10`, `prime_monstre`, `prime_30`, `mort_chaos_poison`, `etoile_ouest`, `mort_ouvre_escalier`, `mort_sorcier_final`).

Les bogues de l'original rencontrés en route sont dans [bogues-reecriture.md](../original/notes/bogues-reecriture.md) : le code lisible les reproduit.

Deux sortes de routines :

- d'un seul tenant : une méthode qui ne fait que calculer (`Combat.calculerDefenseHeros`). Elle rend les registres que ses appelants lisent (champ `sortie`), pas les drapeaux du processeur ;
- par étapes : une méthode génératrice (`*attaqueHeros`), pour une routine qui attend le joueur, l'écran ou une animation. `yield* this.appeler(QUEST.charge_men)` pose sur la pile du programme une adresse de retour réservée (`RETOUR_LISIBLE`, 0xFFF0), exécute la routine d'origine au rythme du temps réel, et reprend la méthode quand elle revient. Une méthode qui finit par `return this.sauter(QUEST.fin_action)` continue par un saut, comme le `jmp` d'origine.

Le temps du jeu avance du nombre moyen d'instructions de la version générée (champ `cout`), à quelques instructions près selon le chemin suivi : le rythme reste celui de l'original, pas au cycle près.

Pour réécrire une routine : lire son listing dans `original/asm/quest.asm` (`python desassembler.py QUEST` s'il manque), écrire la méthode dans le module du sous-système, l'ajouter à `routines.js`, puis la comparer.

Vérifier, depuis `outils/` :

```bash
node lisible.mjs 100                         # chaque routine réécrite contre sa version générée, 100 états au hasard
node lisible.mjs 40 attaque_heros            # une seule routine
TEMOIN=e0e node lisible.mjs 60 attaque_heros # compte aussi les cas où DS:0E0E change (chemin rare couvert ?)
GENERE=1 node essai.mjs 5 gen.png "…"        # le même parcours avec le code généré seul, pour comparer les captures
SANS=lance_quete node essai.mjs 5 l.png "…"  # ces routines restent générées (aussi pour lisible.mjs) : isoler un écart
DUREES=1 node lisible.mjs 8 affiche_message  # durée moyenne de la version lisible aussi, pour régler les coûts
PROFIL=1 node lisible.mjs 4 lance_quete      # temps par fonction générée, pour trouver ce qu'une routine lisible ne compte pas
DETAIL=1 node lisible.mjs 10 choix_quete     # octets différents, et où chaque version s'est arrêtée
```

Le temps compte : le hasard tourne pendant les attentes, et les captures de `essai.mjs` (clics à heure fixe) ne restent identiques que si chaque routine lisible coûte autant d'instructions que l'originale. Le coût d'une routine par étapes est compté à chaque reprise ; une copie ou une boucle faite en JavaScript sans appel s'ajoute avec `this.compter(n)` (un `rep` compte une instruction par tour). Exemple : `lance_quete` mélange la pioche dans la même fonction générée, jusqu'à 255 × 24 tours. Une routine appelée très souvent doit tomber juste à l'instruction près : `affiche_texte` comptait 2 instructions de trop par texte, et le dé de déplacement de la première quête s'arrêtait plus tôt ; `SANS` par groupes de routines sur une capture de `essai.mjs` a désigné le groupe, puis la routine.

La machine exécute le jeu par tranches d'instructions et met à jour le compteur d'horloge du BIOS au début de chacune. Le code généré rend la main à chaque saut pris dès que sa tranche est épuisée ; une routine lisible longue (décompression, rideau, attentes, rectangles, curseur) fait de même : elle compte ses instructions bloc par bloc (`this.compter`) et appelle `yield* this.sautPris()` aux sauts pris du listing, ou `this.boucleComptee(tours, parTour)` pour une boucle vide. `sautPris` cède alors `PAUSE` (module.js) et la routine reprend à la tranche suivante. Son champ `cout` reste à 0, sinon il serait compté à chaque reprise. Sans cela, `lz_decompresse`, comptée d'un bloc (760 000 instructions pour l'écran de fond), décalait la capture du plateau. Les attentes du joueur et les écrans qui bouclent sur un clic suivent la même règle : une capture avec des touches envoyées à heure fixe (`touche:44`, puis les flèches) divergeait par le coût moyen de `boucle_heros` (le dé de déplacement donnait 5 au lieu de 10). Une dichotomie sur toutes les routines (garder une moitié lisible, l'autre générée par `SANS`) l'a désignée ; `ecran_heros`, `zone_cliquee`, `zone_sous_curseur`, `fond_vers_tampon`, `heros_renouvele` et `heros_nomme` comptent depuis bloc par bloc. Restent à des coûts moyens, entre autres : `fiche_personnage` (1 de trop), `saisie_texte` et `affiche_message` (quelques milliers d'instructions sur une saisie ou un message de plusieurs secondes).

`lisible.mjs` mène d'abord le jeu jusqu'au plateau de la 1re quête, puis tire au hasard la graine, les fiches, le monstre visé, l'état du tour et les alentours du héros (murs, portes, occupants, zones), avec des scénarios ciblés (voie libre, piège caché, téléport du château, pièce tournante). Il compare toute la mémoire (données, écran, images), sauf la pile. DS et ES valent le segment des données, sauf si le scénario en fixe un (`cas.segments`, par exemple ES sur le tampon pour `restaure_rect_es`). Un cas s'arrête « trop long » après 300 millions d'instructions, ou « bloqué » quand le temps du jeu n'avance plus (attente d'une touche par le BIOS) ; l'arrêt doit être le même dans les deux versions. Les boîtes de message et les attentes de clic reçoivent des clics simulés (droit, ou gauche sur OUI), réglés sur le nombre de lectures de la souris et non sur le temps, qui diffère de quelques instructions entre les deux versions. Une attente de touche reçoit une touche enfoncée au départ et relâchée après un délai (`cas.relacheTouches`, en instructions) ; une saisie reçoit une suite de touches (`cas.frappes`, codes clavier, une par période de 200 000 instructions : enfoncée la première moitié, relâchée la seconde). Un scénario de fichier peut ouvrir un fichier d'avance (`cas.fichierOuvert`, une copie : les fichiers du jeu chargés ne changent pas) ; les fichiers écrits restent en mémoire. Les numéros de fichier, la poignée des morceaux du pilote de son et les vecteurs d'interruption repartent de la même valeur dans les deux versions. Un gestionnaire d'interruption est appelé avec les drapeaux et CS sous l'adresse de retour (`cas.interruption`). Les deux versions partent du même instant (depuis le 25 décembre 2026) : une attente du retour de trame, qui dépend de l'instant, dure alors autant dans les deux, et `DUREES=1` les compare aussi. Sont aussi remis à l'identique avant chaque exécution : la mémoire libre de DOS (`cas.memoireLibre` la fixe), la position du texte DOS, les touches du BIOS (`cas.touchesBios`), et les fichiers après chaque exécution (une sauvegarde de la version générée changeait QUEST.SAV pour la version lisible). D'autres champs de scénario : `cas.manette` (valeurs lues au port 201h, la dernière répétée ; sans elle, F0h), `cas.empiler` (valeurs laissées sur la pile par l'appelant, pour `prepare_meuble`), `cas.absent` (un fichier retiré, remis après `duree` instructions, ou remplacé par `octets`), `cas.sansSouris` (vecteur de l'int 33h nul). Les blocs que DOS alloue ne doivent pas recouvrir la pile du banc (segment 9000h) : `initialise_jeu` y chargeait les fichiers du jeu et la version générée partait au hasard. `partie` et `demarrage` dépassent la limite de 300 millions d'instructions à chaque cas : elles sont vérifiées par les captures (menu, plateau, parcours long, parcours au clavier, identiques à la version générée).

Au démarrage, `lisible.mjs` refuse une méthode définie deux fois dans une même classe de `web/jeu/lisible/` : la seconde masquerait la première sans erreur (arrivé avec `afficherDes`, dont les deux versions prennent des arguments différents : le mode attaque bouclait sans fin).

Le champ `fin` d'une routine peut être une liste d'adresses : `utilise_objet` finit vers la page d'objets, sa boucle, ou la fermeture de l'inventaire.

Au 25 décembre 2026, réécriture finie : contrôle d'ensemble sur les 413 entrées vérifiables (toutes sauf `partie` et `demarrage`, vérifiées par captures), 411 identiques sur 100 cas chacune ; `charge_men` (30 cas) et `charge_maps` (18 cas) ne diffèrent que sur des cas arrêtés « trop long » dans la version générée elle-même. Plus tôt le même jour : contrôle d'ensemble sur les 223 premières routines, 223 identiques (100 cas chacune) ; `preparerCas` met désormais un numéro de message pair en DS:3FEA (un numéro impair faisait lire à `affiche_message` un texte sans fin). Les boîtes de message sont testées sur les vrais messages de `messages.js`, la boîte mesurée comme le fait `affiche_message`. Au 24 décembre 2026 : contrôle d'ensemble sur les 156 premières routines, 156 identiques (100 cas chacune). Les 159 nouvelles routines sont identiques sur 100 cas chacune (60 pour l'écran de l'inventaire). Pour l'inventaire, la souris parcourt cartes, cases et sortie (`souris.parcours`), avec une suite de clics propre au cas (`cas.boutons`) ; une fois la suite épuisée, la souris reste sur la sortie (`souris.finale`) : des clics droits seuls bloqueraient `zone_cliquee`, qui attend un clic gauche. Le rapport donne aussi la nature d'un arrêt de la version générée. Parmi elles, les 21 premières routines (génie qui révèle la pièce, choix des sorts au départ, brume de la mort, morts des monstres) sont identiques sur 100 cas chacune. Pour le choix des éléments, `lisible.mjs` sait déplacer la souris d'une carte à l'autre (`parcours` : une position par cycle de clics). Au 9 décembre 2026 : contrôle d'ensemble sur l'état du 8 décembre, 129 routines sur 129 identiques (100 cas chacune). Les 6 routines du lancement des sorts sont identiques sur 100 à 200 cas (sort choisi et cible cliquée dans `action_sort`, sur soi, même pièce, ligne de vue vers un héros ou un monstre, Sorcier-Roi, génie et feu de colère sans vue, sorts 0 à 255 pour `retire_sort`) ; seule l'annulation par l'icône (224, 180) n'est pas couverte, la souris simulée restant au même endroit pour les deux clics. Au 8 décembre 2026 : les 18 routines de la fin de quête et de la révélation d'une zone sont identiques sur 60 à 200 cas (chaque quête à événement, zone déjà révélée ou non, alarme de Sir Ragnar ; primes données ou non, coffre gardé ou rendu, retour chercher l'or ou abandon, quête finie ou non) ; `heros_absent` divergeait d'abord (BX = 3FC5h même quand le héros vaut 4 ou plus). Les 31 événements scriptés de fouille sont identiques sur 100 cas (1er décembre 2026). Contrôle d'ensemble du 1er décembre 2026 (`node lisible.mjs 100` sur chaque routine) : 80 routines identiques, après une correction : `quete_continue` doit rendre les drapeaux de sa dernière comparaison, sans quoi 8 routines qui finissent par la mort d'un héros divergeaient sur DS:37F3. `lisible.mjs` compare aussi ZF. Au 1er décembre 2026 : les 11 effets de sorts sont identiques sur 200 cas (cible héros, monstre ou aucune, résistance, mort), comparés jusqu'au retour après `fin_action` : `sort_message` est à l'intérieur d'une autre routine. Les 3 routines des cases alignées sont identiques sur 200 cas (colonnes 0, 12 et 13, château des mystères). Les 3 routines du déclenchement des pièges sont identiques sur 400 cas (chaque piège, rochers des quêtes 5 et 12, héros sous le rocher qui survit ou meurt). Les 8 routines des monstres sont identiques sur 100 cas, `tour_monstre` et `monstre_vise` sur 600 (chemins dans les deux axes, attaques après plusieurs pas, monstres bloqués, endormis, voile de brume). Au 27 novembre 2026 : les 6 routines de la ligne de vue sont identiques sur 300 cas (cases visées près du héros, dans l'axe et en diagonale, meubles et personnages semés) ; une première version avec le seuil de Bresenham juste donnait 10 écarts, ce qui a révélé le bogue de l'axe x. Les 4 routines de la fouille des portes et des pièges sont identiques sur 300 cas (porte sur le bord de la case avec le bogue des pop, portes des voisines, trappe, lance, rien, déjà fouillée, événement). Les 5 routines de la fouille du trésor sont identiques sur 300 cas (toutes les cartes, zone déjà fouillée, événement de zone, monstre actif dans la zone, mort par l'arbalète, monstre errant avec ou sans case libre ; la pioche tirée au hasard garde toujours les cartes remises, sans quoi une pioche de seuls monstres errants tourne sans fin dans l'original aussi). Les 6 routines de l'inventaire sont identiques sur 100 cas chacune, et `utilise_objet` sur 600 cas (toutes les règles couvertes : refus de Sir Ragnar, bouclier et hache, potion déjà bue, héroïque, curative, eau bénite qui tue ou gaspillée, trousse à outils, sorts). Au 18 novembre 2026 : les 25 routines sont identiques sur 100 cas chacune (seconde attaque du poison d'orc, pas réussis, portes, pièges cachés et téléport du château couverts), et un parcours avec lancer de dés, clics sur le plateau et sur les 4 flèches donne la même image qu'avec le code généré seul.

## État de la partie

`jeu/vue/etat.js` lit la partie en cours dans la mémoire du jeu et la rend sous forme d'objet JavaScript simple, sans référence à la mémoire et sans rien y écrire. C'est la base de l'inspecteur et de la vue moderne (phase 5 de la [roadmap](../ROADMAP.md)). Toutes les lectures passent par `jeu/lisible/donnees.js`.

La lecture se fait dans le segment de données du jeu (`machine.L + 0x97C`), pas avec le DS du moment : le code d'origine change DS par moments (décompression, copies d'images), et une image du navigateur peut tomber à cet instant.

`lireEtat(machine)` renvoie :

| Champ | Contenu |
| --- | --- |
| `quete` | numéro de la quête (0 = la 1re) |
| `graine` | registre du hasard (DS:38FD, 4 octets, le premier en haut) |
| `personnageCourant` | personnage qui joue, ou qui a joué en dernier (0 à 4) ; le tour des monstres se lit dans la pile d'appels (`phaseDuJeu`, ci-dessous) |
| `desDeplacement`, `deplacementRestant` | dés de déplacement du tour, cases qu'il reste à parcourir |
| `combat` | `cranes`, `boucliers` du dernier combat |
| `plateau.cases` | 26 × 19 cases, rangées `y × 26 + x` : `zone`, `vue`, `bordVu`, les 4 bords (`haut`, `gauche`, `bas`, `droite` : `mur`, `porte` avec `ouverte` et `secrete`) et `occupant` |
| `heros` | fiches présentes : `numero`, `type` et `nomType`, `x`, `y`, `zone`, points de corps et d'esprit, dés d'attaque et de défense, `or` |
| `monstres` | enregistrements non vides : `numero`, `type` et `nomType`, `x`, `y`, `zone`, `vu`, `vivant`, `reveille`, `passeSonTour`, `endormi` |

Un occupant a une `sorte` : `monstre` (avec son `numero` dans `monstres`), `éboulis`, `piège` (avec `cache` pour une fosse non trouvée), `escalier`, `meuble` (`nom` ; `suite` pour les cases supplémentaires d'un meuble). Les pièges cachés et les portes secrètes sont présents dans l'état : c'est à la vue de ne pas montrer ce que les héros n'ont pas trouvé.

Dans `outils/essai.mjs`, `case:x:y` et `zone:routine` jouent les commandes de la vue moderne, et `MEMOIRE=fichier` écrit la mémoire entière à la fin. Le 27 novembre 2026, un parcours joué par `case:4:0,zone:mode_attaque,zone:fin_tour` et le même joué par des clics directs sur l'écran d'origine laissent une mémoire et une image identiques. Dans `outils/navigateur.mjs`, `clicpage:x:y` clique un point de la page (le canvas de la vue moderne).

Pour écrire l'état en JSON à la fin d'un essai (ici au début de la 1re quête) :

```bash
ETAT=etat.json node essai.mjs 5 plateau.png "clic:68:128,attendre:3,clic:160:44,attendre:4,clic:160:180,attendre:4"
```

`jeu/vue/pile.js` lit la pile d'appels du programme (`pileAppels`, estimée : les mots de la pile qui suivent un `call` dans le code) et en déduit `phaseDuJeu(machine)` : `ecran` vaut `plateau` pendant une partie (`tour_personnage` ou `tour_morcar` en cours), `inventaire` (`inventaire_sorts`), ou `autre` ; `tour` vaut `heros` ou `monstres`. Aucune variable du segment de données ne donne l'écran : `zones_actives` reste sur le panneau après la fin d'une quête.

`jeu/vue/messages.js` relit le texte d'un message dans le fichier de textes en mémoire (`lireMessage`) et peut noter chaque appel de `affiche_message` (`journaliserMessages`, qui remplace l'entrée de la routine dans la table).

## Inspecteur

`index.html?inspecteur` (ou `?inspecteur=1`) ajoute un panneau à droite de l'écran du jeu, en dessous sur un écran de moins de 900 px. Il est rafraîchi tous les dixièmes de seconde et ne fait que lire la mémoire. Sans le paramètre, `jeu/vue/inspecteur.js` n'est pas chargé.

| Partie | Contenu |
| --- | --- |
| En-tête | quête, personnage courant ou tour de Morcar, routine en cours (nom de `symboles.txt`) et IP |
| Pile d'appels | estimée : les mots de la pile du programme qui suivent un `call` proche (E8 ou FF /2) dans le code, de la plus récente à la plus ancienne, et les routines lisibles par étapes en cours, marquées « (lisible) ». Une donnée de la pile qui ressemble à une adresse de retour peut s'y glisser |
| Hasard | nombre de tirages depuis l'ouverture du panneau, dernier tirage (1 à max, résultat, registre avant et après) et registre actuel (DS:38FD). Le suivi passe par `Hasard.observateur` de `jeu/lisible/hasard.js` : avec `?genere`, seul le registre est montré |
| Héros, monstres vus | fiches présentes (personnage courant en jaune), monstres vus et vivants |
| Plateau | les trois grilles (zones, murs et portes, occupants), une case par 8 px ; le survol d'une case la détaille |

`machine.js` garde le fond de la pile au chargement (`spDepart`) pour que la lecture de la pile s'y arrête.

## Vue moderne

Le bouton sous l'écran, ou la touche F9, passe de l'écran d'origine à la vue moderne (`jeu/vue/plateau.js`) ; le choix est gardé dans le navigateur, et `?vue=moderne` ou `?vue=origine` le forcent sans le garder. Pendant une partie, sur le plateau, un canvas dessine la partie en isométrique (cases de 64 × 32), avec à droite (en dessous en portrait) un panneau : tour en cours (héros ou Morcar), fiches des héros avec leur portrait (`vue/images/portraits/`), dés de déplacement et du dernier combat, actions, journal des 6 derniers messages. L'écran d'origine passe en petit dans le coin du plateau, toujours jouable. L'inventaire, les menus et les autres écrans restent ceux d'origine, en grand (`phaseDuJeu`, confirmée sur 3 images de suite). La vue moderne ne fait que lire `lireEtat` à chaque image ; les règles et les dés restent ceux du code d'origine (décision D6 de la roadmap).

- Seuls les murs du fond (bords haut et gauche de chaque case) sont dessinés ; une case dont seul le bord est connu n'a qu'un muret.
- On ne montre que ce que les héros ont vu : cases vues, monstres vus et vivants, pièges trouvés, portes secrètes ouvertes (une porte secrète cachée est dessinée comme un mur).
- La caméra suit le personnage courant.
- Commandes (`jeu/vue/commandes.js`) : elles passent toutes par l'entrée du jeu, jamais par la mémoire. Un clic sur une case devient un clic sur la même case de l'écran d'origine (position retrouvée comme le fait `clic_plateau`, dans `position_cases` et `ordre_cases_vue`) ; il fait marcher le héros, arrête les dés ou vise. Une case hors des 52 cases de la vue d'origine ne peut pas être cliquée : le panneau le signale. Un bouton d'action clique l'icône correspondante de `zones_panneau`, et il est grisé comme elle. Clic droit, ou appui long au doigt : le clic droit du jeu (fin du tour, fermer un message).
- Images de l'atlas (`vue/images/atlas.json`) quand il existe ; sinon, ou pour une image absente, des formes simples (losanges, pans de mur, blocs, figurines).

## Graphismes de la vue moderne

La vue moderne (phase 5) utilise des images créées pour le projet, versionnées dans `vue/images/` : `atlas.png` et `atlas.json` (nom -> `x`, `y`, `l`, `h`, `ancrage` en pixels, point de pose de l'image sur sa case). Elles sont découpées dans les planches de `graphismes/planches/` par `outils/decouper-planches.py`, d'après `outils/planches.json` ; les prompts sont dans [docs/prompts-interface.md](../docs/prompts-interface.md).

## Son

Le pilote d'origine (`ADLIB.DRV`) n'est pas exécuté dans la page. Ses morceaux sont rendus une fois en WAV, depuis `outils/` :

```bash
python son.py        # fait jouer chaque morceau par ADLIB.DRV (Unicorn) et relève les écritures dans la puce
node sons.mjs        # les rend en WAV avec opl2.mjs, émulateur de la puce OPL2 écrit pour le projet
```

| Fichier | Contenu |
| --- | --- |
| `morceau00.wav` | la musique, 603 s ; elle n'a pas de boucle globale (chaque voix boucle à sa façon) : la page la rejoue depuis le début |
| `morceau02.wav`, `06`, `08`, `05`, `09` | pas, dés, clic, gros plan du combat, sort et piège |

Le morceau 3 (porte) ne fait qu'arrêter une note : avec l'AdLib, une porte qui s'ouvre est muette, comme dans l'original. Le rendu suit le fonctionnement de la puce décrit par Nuked-OPL3 (tables, enveloppes, vibrato, trémolo, mode rythmique) ; les hauteurs ont été vérifiées par analyse de fréquence, pas encore à l'oreille contre DOSBox-X. Le MP3 demanderait un encodeur (lame ou ffmpeg), absent pour l'instant.

## Vérifier

Depuis `outils/` (prérequis : `pip install capstone unicorn`, Node 22 ou plus) :

```bash
python recompiler.py QUEST        # puis INTRO : régénère jeu/*.gen.js
node essai.mjs 5 menu.png "clic:68:128,attendre:3,clic:160:44,attendre:4"   # le jeu sans navigateur
PROGRAMME=INTRO node essai.mjs 15 intro.png "espace,attendre:8"             # l'intro
node navigateur.mjs "http://127.0.0.1:8765/?sans-intro&debug" page.png "attendre:5,clic:163:130"  # dans Chrome
```

Le test différentiel de chaque instruction traduite contre un vrai x86 (`difference.py`, retiré le 20 novembre 2026, dans l'historique git) donnait au 18 novembre 2026 : QUEST 146 660 cas, INTRO 67 400 cas, 0 écart.

## Limites

- Son : morceaux préenregistrés ; un effet se mêle à la musique au lieu de lui prendre le canal 0 comme sur la vraie puce.
- Joystick non émulé (le port 201h répond « rien de branché »).
- Les modes EGA et Tandy du jeu ne sont pas émulés : un seul affichage, le VGA.
- Les écrans n'ont pas encore été comparés pixel à pixel avec des captures de DOSBox-X.
