// Branche les routines réécrites à la place du code généré (quest.gen.js).
//
// La machine appelle une routine par son adresse d'origine. Deux sortes de routines lisibles :
//
// - Routine d'un seul tenant : une méthode ordinaire, qui ne fait que calculer. Elle rend les
//   registres que ses appelants lisent (champ sortie), puis revient comme le ret d'origine.
//
// - Routine par étapes (etapes: true) : une méthode génératrice, qui appelle d'autres routines
//   d'origine et attend leur fin (yield). À chaque appel, on pose sur la pile du programme
//   l'adresse de retour RETOUR_LISIBLE ; quand la routine appelée y revient, la méthode reprend.
//   Une méthode qui se termine en renvoyant une adresse continue par un saut (jmp) vers elle.
//
// Les drapeaux du processeur ne sont pas rendus : les appelants de ces routines ne les lisent pas.
// Chaque remplacement est vérifié contre la version générée par outils/lisible.mjs.
// Dans la page, ?genere garde le code généré seul (pour comparer).

import { Donnees } from './donnees.js';
import { Texte } from './texte.js';
import { Tampon } from './tampon.js';
import { Curseur } from './curseur.js';
import { Attentes } from './attentes.js';
import { Commandes } from './commandes.js';
import { Fichiers } from './fichiers.js';
import { Son } from './son.js';
import { Demarrage } from './demarrage.js';
import { Decompression } from './decompression.js';
import { QUEST, PAUSE } from './module.js';
import { Hasard } from './hasard.js';
import { Combat } from './combat.js';
import { Deplacement } from './deplacement.js';
import { Tour } from './tour.js';
import { Inventaire, numeroBit } from './inventaire.js';
import { Fouilles } from './fouilles.js';
import { LigneDeVue } from './ligne-de-vue.js';
import { Monstres } from './monstres.js';
import { Pieges } from './pieges.js';
import { Sorts } from './sorts.js';
import { Carte } from './carte.js';
import { Vue } from './vue.js';
import { Sprites } from './sprites.js';
import { Panneau } from './panneau.js';
import { BoiteMessage } from './boite-message.js';
import { Ecrans } from './ecrans.js';
import { Quete } from './quete.js';
import { Evenements } from './evenements.js';
import { EvenementsFouille, EVENEMENTS_FOUILLE } from './evenements-fouille.js';
import { Fiche } from './donnees.js';

// Adresse de retour réservée : le segment de code de QUEST s'arrête à 0x97C0.
export const RETOUR_LISIBLE = 0xfff0;

const octetBas = (registre, valeur) => (registre & 0xff00) | (valeur & 0xff);

// adresse -> { nom, cout, sortie, etapes, fin, executer(jeu, m) }
//   cout   : instructions comptées pour le temps du jeu (moyenne de la version générée ;
//            pour une routine par étapes, à chaque reprise, hors routines appelées)
//   sortie : registres rendus aux appelants, comparés par outils/lisible.mjs ('al' = octet bas seul)
//   fin    : routine qui se termine par un saut : l'adresse où elle finit, ou la liste des adresses
//            possibles (pour la comparaison)
export const ROUTINES_QUEST = {
  0x2827: {
    nom: 'son_porte', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'di'], etapes: true,
    executer: ({ son }) => son.porte(),
  },
  0x2886: {
    nom: 'son_monstre_tue', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'di'], etapes: true,
    executer: ({ son }) => son.monstreTue(),
  },
  0x28f9: {
    nom: 'son_pas', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'di'], etapes: true,
    executer: ({ son }) => son.pas(),
  },
  0x2964: {
    nom: 'son_sort', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'di'], etapes: true,
    executer: ({ son }) => son.sort(),
  },
  0x29d0: {
    nom: 'son_monstre_touche', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'di'], etapes: true,
    executer: ({ son }) => son.monstreTouche(),
  },
  0x2a48: {
    nom: 'son_clic', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'di'], etapes: true,
    executer: ({ son }) => son.clic(),
  },
  0x2aa7: {
    nom: 'son_piege', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'di'], etapes: true,
    executer: ({ son }) => son.piege(),
  },
  0x2b06: {
    nom: 'son_des', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'di'], etapes: true,
    executer: ({ son }) => son.des(),
  },
  0x2b8e: {
    nom: 'son_bip', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'di'], etapes: true,
    executer: ({ son }) => son.bip(),
  },
  0x318b: {
    nom: 'affiche_caractere', cout: 0, sortie: ['ax', 'bx', 'bp'], etapes: true,
    executer: ({ texte }) => texte.afficherCaractere(),
  },
  0x359e: {
    nom: 'mode_tandy', cout: 0, sortie: ['ax'], etapes: true,
    executer: ({ tampon }) => tampon.passerEnTandy(),
  },
  0x35d5: {
    nom: 'attend_touche', cout: 0, sortie: ['ax', 'bx', 'cx', 'di'], etapes: true,
    executer: ({ attentes }) => attentes.attendreTouche(),
  },
  0x35e2: {
    nom: 'touche_enfoncee', cout: 0, sortie: ['ax', 'bx', 'cx', 'di', 'es'], etapes: true,
    executer: ({ attentes }) => attentes.toucheEnfoncee(),
  },
  0x360b: {
    nom: 'attend_touches_relachees', cout: 0, sortie: ['ax', 'bx', 'cx', 'di'], etapes: true,
    executer: ({ attentes }) => attentes.attendreTouchesRelachees(),
  },
  0x3613: {
    nom: 'hasard', cout: 17, sortie: ['ax'],
    // Entrée BL = max. Sortie AL = 1 à max, AH = AL - 1.
    executer({ hasard }, m) {
      const resultat = hasard.tirer(m.bx & 0xff);
      m.ax = ((resultat - 1) << 8) | resultat;
    },
  },
  0x3640: {
    nom: 'efface_ecran', cout: 0, sortie: ['ax', 'bx', 'cx', 'di', 'es'], etapes: true,
    executer: ({ tampon }) => tampon.effacerEcran(),
  },
  0x36a0: {
    nom: 'attend_retour_vertical', cout: 0, sortie: ['ax', 'dx'], etapes: true,
    executer: ({ attentes }) => attentes.attendreRetourVertical(),
  },
  0x36ba: {
    nom: 'clavier_installe', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'di', 'es'], etapes: true,
    executer: ({ commandes }) => commandes.installerClavier(),
  },
  0x36f1: {
    nom: 'clavier_retire', cout: 0, sortie: ['ax', 'dx', 'di', 'ds'], etapes: true,
    executer: ({ commandes }) => commandes.retirerClavier(),
  },
  0x3709: {
    nom: 'clavier_interruption', cout: 0, sortie: ['ax', 'bx', 'ds'], etapes: true,
    // Gestionnaire d'interruption : finit par iret (la méthode dépile IP, CS et les drapeaux).
    executer: ({ commandes }) => commandes.interruptionClavier(),
  },
  0x3752: {
    nom: 'lit_commandes', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di'], etapes: true,
    executer: ({ commandes }) => commandes.lireCommandes(),
  },
  0x37a9: {
    nom: 'lit_joystick', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di'], etapes: true,
    executer: ({ commandes }) => commandes.lireManette(),
  },
  0x3835: {
    nom: 'curseur_clavier', cout: 0, sortie: [], etapes: true,
    executer: ({ commandes }) => commandes.curseurClavier(),
  },
  0x3886: {
    nom: 'lit_souris', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx'], etapes: true,
    executer: ({ commandes }) => commandes.lireSouris(),
  },
  0x38dd: {
    nom: 'souris_position', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx'], etapes: true,
    executer: ({ commandes }) => commandes.placerSouris(),
  },
  0x38ef: {
    nom: 'attend_commande', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'bp', 'es', 'ds'], etapes: true,
    executer: ({ attentes }) => attentes.attendreCommande(),
  },
  0x38fa: {
    nom: 'attend_relache', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'bp', 'es', 'ds'], etapes: true,
    executer: ({ attentes }) => attentes.attendreRelache(),
  },
  0x3905: {
    nom: 'attend_bouton_droit', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'bp', 'es', 'ds'], etapes: true,
    executer: ({ attentes }) => attentes.attendreBoutonDroit(),
  },
  0x392e: {
    nom: 'attend_clic', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'bp', 'es', 'ds'], etapes: true,
    executer: ({ attentes }) => attentes.attendreClic(),
  },
  0x3954: {
    nom: 'attend_relache_boutons', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'bp', 'es', 'ds'], etapes: true,
    executer: ({ attentes }) => attentes.attendreRelacheBoutons(),
  },
  0x3981: {
    nom: 'charge_fichier', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'ds'], etapes: true,
    executer: ({ fichiers }) => fichiers.charger(),
  },
  0x39a0: {
    nom: 'sauve_fichier', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'ds'], etapes: true,
    executer: ({ fichiers }) => fichiers.sauver(),
  },
  0x8443: {
    nom: 'sauve_quest_sav', cout: 0, sortie: ['ax', 'bx', 'cx', 'di'], etapes: true,
    executer: ({ fichiers }) => fichiers.creerQuestSav(),
  },
  0x39b6: {
    nom: 'fichier_cree', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'ds'], etapes: true,
    executer: ({ fichiers }) => fichiers.creer(),
  },
  0x39c8: {
    nom: 'fichier_ouvre', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'ds'], etapes: true,
    executer: ({ fichiers }) => fichiers.ouvrir(),
  },
  0x39e2: {
    nom: 'fichier_ecrit', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'ds'], etapes: true,
    executer: ({ fichiers }) => fichiers.ecrire(),
  },
  0x39fc: {
    nom: 'fichier_lit', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'ds'], etapes: true, fin: QUEST.fichier_ferme,
    executer: ({ fichiers }) => fichiers.lire(),
  },
  0x3a14: {
    nom: 'fichier_ferme', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'ds'], etapes: true,
    executer: ({ fichiers }) => fichiers.fermer(),
  },
  0x3a1f: {
    nom: 'saisie_ligne', cout: 0, sortie: ['ax', 'bx', 'cx', 'di', 'es'], etapes: true,
    executer: ({ commandes }) => commandes.saisirLigne(),
  },
  0x3aa8: {
    nom: 'saisie_nombre', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'di', 'es'], etapes: true,
    executer: ({ commandes }) => commandes.saisirNombre(),
  },
  0x3adc: {
    nom: 'adresse_ega', cout: 38, sortie: [],
    executer: ({ tampon }) => tampon.adresseEga(),
  },
  0x3b17: {
    nom: 'adresse_tandy', cout: 0, sortie: [],
    executer: ({ tampon }) => tampon.adresseTandy(),
  },
  0x45bf: {
    nom: 'installe_erreur_disque', cout: 0, sortie: ['ax', 'dx', 'ds'], etapes: true,
    executer: ({ fichiers }) => fichiers.installerErreurDisque(),
  },
  0x45cd: {
    nom: 'erreur_disque', cout: 3, sortie: ['ax', 'cf'],
    executer: ({ fichiers }) => fichiers.repondreErreurDisque(),
  },
  0x468f: {
    nom: 'attend_trame', cout: 0, sortie: ['ax', 'dx', 'ds'], etapes: true,
    executer: ({ attentes }) => attentes.attendreDebutEtFinTrame(),
  },
  0x46ab: {
    nom: 'lit_ports_video', cout: 7, sortie: ['ax', 'es'],
    executer: ({ attentes }) => attentes.lirePortsVideo(),
  },
  0x46be: {
    nom: 'etalonne_joystick', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'bp'], etapes: true,
    executer: ({ commandes }) => commandes.etalonnerManette(),
  },
  0x470e: {
    nom: 'joystick_position', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'bp'], etapes: true,
    executer: ({ commandes }) => commandes.positionManette(),
  },
  0x4755: {
    nom: 'joystick_boutons', cout: 14, sortie: ['ax', 'dx'],
    executer: ({ commandes }) => commandes.boutonsManette(),
  },
  0x476e: {
    nom: 'son_arret', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di'], etapes: true,
    executer: ({ son }) => son.arreter(),
  },
  0x47a6: {
    nom: 'son_charge_pilote', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'cf'], etapes: true,
    executer: ({ son }) => son.chargerPilote(),
  },
  0x4825: {
    nom: 'son_prepare', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di'], etapes: true,
    executer: ({ son }) => son.preparer(),
  },
  0x4850: {
    nom: 'son_musique', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di'], etapes: true,
    executer: ({ son }) => son.musique(),
  },
  0x5f21: {
    nom: 'attend_clic_complet', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'bp', 'es', 'ds'], etapes: true, fin: QUEST.attend_relache_boutons,
    executer: ({ attentes }) => attentes.attendreClicComplet(),
  },
  0x5fe3: {
    nom: 'mode_vga', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'es', 'cf'], etapes: true,
    executer: ({ tampon }) => tampon.passerEnVga(),
  },
  0x6016: {
    nom: 'mode_ega', cout: 0, sortie: ['ax', 'dx', 'es', 'cf'], etapes: true,
    executer: ({ tampon }) => tampon.passerEnEga(),
  },
  0x6033: {
    nom: 'de6_moins_un', cout: 34, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'bp'],
    // Sortie BL = 0 à 5 ; les autres registres sont conservés.
    executer({ hasard }, m) { m.bx = octetBas(m.bx, hasard.de6()); },
  },
  0x21b7: {
    nom: 'de_combat', cout: 38, sortie: ['bx'],
    // Sortie BX = face (FACE dans combat.js).
    executer({ combat }, m) { m.bx = combat.lancerDe(); },
  },
  0x5d8c: {
    nom: 'compte_cranes', cout: 130, sortie: ['al', 'dx'],
    // Entrée DH = nombre de dés. Sortie AL = DL = crânes, DH = 0.
    executer({ combat }, m) {
      const cranes = combat.compterCranes(m.dx >> 8);
      m.ax = octetBas(m.ax, cranes);
      m.dx = cranes;
    },
  },
  0x0b28: {
    nom: 'calcule_des_monstre', cout: 10, sortie: ['si', 'bx', 'ax'],
    // Sortie SI = cible, BX = 5 × type, AX = dés (attaque, défense).
    executer({ combat, donnees }, m) {
      combat.calculerDesMonstre();
      m.si = donnees.adresseCible;
      m.bx = (5 * donnees.cible.type) & 0xff;
      m.ax = (donnees.desDefenseMonstre << 8) | donnees.desAttaqueMonstre;
    },
  },
  0x0b44: {
    nom: 'bonus_attaque_heros', cout: 18, sortie: ['di', 'si'],
    // Sortie DI = fiche courante, SI = cible.
    executer({ combat, donnees }, m) {
      combat.appliquerBonusAttaque();
      m.di = donnees.adresseFicheCourante;
      m.si = donnees.adresseCible;
    },
  },
  0x0b8b: {
    nom: 'calcule_defense_heros', cout: 15, sortie: ['di', 'al'],
    // Sortie DI = fiche courante, AL = dés de défense.
    executer({ combat, donnees }, m) {
      combat.calculerDefenseHeros();
      m.di = donnees.adresseFicheCourante;
      m.ax = octetBas(m.ax, donnees.desDefenseHeros);
    },
  },
  0x214d: {
    nom: 'calcule_attaque_heros', cout: 20, sortie: ['di'],
    // Sortie DI = fiche courante, lue par portee_attaque qui suit.
    executer({ combat, donnees }, m) {
      combat.calculerAttaqueHeros();
      m.di = donnees.adresseFicheCourante;
    },
  },
  0x0833: {
    nom: 'mode_attaque', cout: 15, sortie: [], etapes: true, fin: [0x12aa, 0x0936],
    // Finit par fin_action, ou par un saut vers attaque_heros.
    executer: ({ combat }) => combat.modeAttaque(),
  },
  0x0c98: {
    nom: 'clic_attaque', cout: 6, sortie: [], etapes: true,
    executer: ({ combat }) => combat.clicAttaque(),
  },
  0x1f14: {
    nom: 'animation_combat', cout: 40, sortie: [], etapes: true,
    executer: ({ combat }) => combat.animationCombat(),
  },
  0x20bb: {
    nom: 'animation_attaque_monstre', cout: 40, sortie: [], etapes: true,
    executer: ({ combat }) => combat.animationAttaqueMonstre(),
  },
  0x1fbf: {
    nom: 'gros_plan_combat', cout: 20, sortie: [], etapes: true,
    // Entrée CX : séquence du monstre, DX : du héros, BX : position du monstre.
    executer: ({ combat }, m) => combat.grosPlanCombat(m.cx, m.dx, m.bx),
  },
  0x0936: {
    nom: 'attaque_heros', cout: 10, sortie: [], etapes: true, fin: 0x12aa,
    executer: ({ combat }) => combat.attaqueHeros(),
  },
  0x1d8f: {
    nom: 'combat_monstre', cout: 10, sortie: [], etapes: true,
    executer: ({ combat }) => combat.combatMonstre(),
  },
  0x1e90: {
    nom: 'attaque_contre_heros', cout: 10, sortie: [], etapes: true,
    executer: ({ combat }) => combat.attaqueContreHeros(),
  },

  // ---- Déplacement (deplacement.js)
  0x68ae: {
    nom: 'des_deplacement_tour', cout: 18, sortie: ['di'],
    executer({ deplacement, donnees }, m) {
      deplacement.calculerDesDeplacement();
      m.di = donnees.adresseFicheCourante;
    },
  },
  0x6049: {
    nom: 'fin_deplacement', cout: 9, sortie: ['di'],
    // Entrée DI : lue par l'original quand le héros n'a pas bougé (voir terminerDeplacement).
    executer({ deplacement }, m) { m.di = deplacement.terminerDeplacement(m.di); },
  },
  0x26d7: {
    nom: 'arrete_deplacement', cout: 3, sortie: [],
    executer({ deplacement }) { deplacement.arreterDeplacement(); },
  },
  0x66f9: {
    nom: 'tirage_deplacement', cout: 10, sortie: [], etapes: true,
    executer: ({ deplacement }) => deplacement.tirageDeplacement(),
  },
  0x58f4: {
    nom: 'fleches_deplacement', cout: 51, sortie: ['di', 'cx', 'bp'],
    executer({ deplacement }, m) {
      deplacement.calculerFleches();
      m.di = 0x42bf + 4 * 12;
      m.cx = 0;
      m.bp = 0;
    },
  },
  // Les 4 pas sont atteints par un saut depuis clic_tour (DI fiche, SI sprite) ; ils reviennent
  // par ret, ou continuent par un saut vers vue_alignee ou redessin_plateau.
  0x48a0: {
    nom: 'pas_gauche', cout: 30, sortie: [], etapes: true,
    executer: ({ deplacement }, m) => deplacement.pas('gauche', m.di, m.si),
  },
  0x4968: {
    nom: 'pas_droite', cout: 30, sortie: [], etapes: true,
    executer: ({ deplacement }, m) => deplacement.pas('droite', m.di, m.si),
  },
  0x4a2f: {
    nom: 'pas_haut', cout: 30, sortie: [], etapes: true,
    executer: ({ deplacement }, m) => deplacement.pas('haut', m.di, m.si),
  },
  0x4af7: {
    nom: 'pas_bas', cout: 30, sortie: [], etapes: true,
    executer: ({ deplacement }, m) => deplacement.pas('bas', m.di, m.si),
  },
  0x6784: {
    nom: 'pas_automatique', cout: 15, sortie: [], etapes: true,
    executer: ({ deplacement }) => deplacement.pasAutomatique(),
  },
  0x4daa: {
    nom: 'tire_teleport', cout: 81, sortie: ['al', 'bx', 'dx'],
    // Entrée DI : la fiche du héros téléporté. Sortie AL zone, BX téléport, DX décalage dans la table.
    executer({ deplacement, donnees }, m) {
      const teleport = deplacement.tirerTeleport(new Fiche(donnees, m.di));
      m.ax = octetBas(m.ax, donnees.octet(teleport));
      m.bx = teleport;
      m.dx = teleport - 0x43b2;
    },
  },
  0x4dc7: {
    nom: 'entre_piege', cout: 15, sortie: ['ax', 'bx', 'dx', 'bp'],
    // Entrée AL code de la case, BX son adresse (grille des occupants), DL x et DH y, DI fiche.
    executer({ deplacement, donnees }, m) {
      const code = m.ax & 0xff;
      const fiche = new Fiche(donnees, m.di);
      const x = m.dx & 0xff;
      const y = m.dx >> 8;
      const piegeArme = code < 0x37 && !deplacement.personnageEn(x, y);
      deplacement.entrerPiege(code, m.bx, x, y, fiche);
      if (piegeArme) {
        m.bx = donnees.casePiege;
        m.dx = (m.dx & 0xff00) | 0x1a;
        m.bp = 0x45a6 + 2 * ((code - 0x32) & 0xff);
      }
    },
  },
  0x67b6: {
    nom: 'clic_plateau', cout: 2600, sortie: [],
    executer({ deplacement }) { deplacement.clicPlateau(); },
  },
  0x2dac: {
    nom: 'chemin_heros', cout: 700, sortie: [],
    executer({ deplacement }) { deplacement.chercherChemin(); },
  },

  // ---- Tour d'un personnage (tour.js)
  0x0349: {
    nom: 'tour_personnage', cout: 10, sortie: [], etapes: true, fin: 0x02cd,
    // Entrée AL numéro du personnage, AH type de commande, BX fiche, DX sprite.
    executer: ({ tour }, m) => tour.tourPersonnage(m.ax & 0xff, m.bx, m.dx, m.ax >> 8),
  },
  0x6413: {
    nom: 'commandes_tour', cout: 8, sortie: [], etapes: true,
    executer: ({ tour }) => tour.commandesTour(),
  },
  // Atteinte aussi depuis 0x7EC2 ; finit par un saut vers la routine de la zone cliquée
  // (DI fiche, SI sprite, BX entrée de la zone) ou vers clic_plateau.
  0x6441: {
    nom: 'clic_tour', cout: 8, sortie: [], etapes: true,
    executer: ({ tour }) => tour.clicTour(),
  },
  0x64a7: {
    nom: 'zone_panneau', cout: 60, sortie: ['si', 'ax', 'dx', 'bp', 'cf'],
    // Sortie SI zone (ou fin de table), AX rang ; survol_icones lit SI et AL (xlat), pas CF.
    executer({ tour }) { tour.rendreZone(tour.zoneSousLeCurseur()); },
  },
  // Panneau d'icônes (tour.js).
  0x0c92: {
    nom: 'image_par_table', cout: 19, sortie: [], etapes: true,
    // Code mort. Entrée AL : l'indice dans la table DS:34FE, CX : le segment de l'image.
    *executer({ vue }, m) { return vue.imageParTable(0x34fe, m.ax & 0xff, m.cx); },
  },
  0x1652: {
    nom: 'sprite_porte_case', cout: 28, sortie: ['ax', 'dx'],
    // Code mort. Entrée SI : le sprite, AL : l'ordre, CH, CL : le décalage, DX : l'image.
    executer({ vue }, m) { vue.spritePorteCase(m.si, m.ax & 0xff, m.cx >> 8, m.cx & 0xff, m.dx); },
  },
  0x1d89: {
    nom: 'affiche_texte_tampon', cout: 2, sortie: [], etapes: true,
    // Code mort. Entrée SI : le texte.
    executer: ({ ecrans }) => ecrans.afficherTexteTampon(),
  },
  // ---- Tampon de l'écran (tampon.js, socle). Coût compté par les méthodes, qui rendent la main
  // en fin de tranche aux mêmes sauts que le code généré : cout reste à 0.
  0x6202: {
    nom: 'efface_tampon', cout: 0, sortie: ['ax', 'bx', 'cx', 'di'], etapes: true,
    executer: ({ tampon }) => tampon.efface(),
  },
  0x60e4: {
    nom: 'affiche_tampon', cout: 0, sortie: ['bx', 'cx', 'si', 'di'], etapes: true,
    executer: ({ tampon }) => tampon.afficher(),
  },
  0x616b: {
    nom: 'affiche_tampon_rideau', cout: 0, sortie: ['bx', 'cx', 'dx', 'si', 'di', 'bp'], etapes: true,
    executer: ({ tampon }) => tampon.afficherRideau(),
  },
  0x6956: {
    nom: 'charge_maps', cout: 0, sortie: ['ax', 'cx', 'si', 'di'], etapes: true,
    executer: ({ ecrans }) => ecrans.chargerMaps(),
  },
  0x6a23: {
    nom: 'fond_vers_tampon', cout: 0, sortie: [], etapes: true,
    executer: ({ tampon }) => tampon.fondVersTampon(),
  },
  0x6334: {
    nom: 'restaure_rect', cout: 0, sortie: ['bx', 'cx', 'dx', 'si', 'di'], etapes: true,
    // Entrée DI : le coin, BP : la largeur, CX : les lignes.
    executer: ({ tampon }) => tampon.restaurerRect(),
  },
  0x624e: {
    nom: 'restaure_rect_es', cout: 0, sortie: ['bx', 'cx', 'dx', 'si', 'di'], etapes: true,
    executer: ({ tampon }) => tampon.restaurerRectEs(),
  },
  0x6273: {
    nom: 'restaure_rect_tampon', cout: 0, sortie: ['bx', 'cx', 'dx', 'si', 'di'], etapes: true,
    executer: ({ tampon }) => tampon.restaurerRectTampon(),
  },
  0x3b53: {
    nom: 'copie_image', cout: 0, sortie: ['ax', 'cx', 'dx', 'si', 'di'], etapes: true,
    // Entrée SI : la source, DI : la position, BP : la largeur, CX : la hauteur.
    executer: ({ tampon }) => tampon.copierImageVga(),
  },
  0x40d8: {
    nom: 'copie_image_opaque', cout: 0, sortie: ['ax', 'cx', 'dx', 'si', 'di'], etapes: true,
    executer: ({ tampon }) => tampon.copierImageOpaqueVga(),
  },
  0x4407: {
    nom: 'efface_boite', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'bp', 'es', 'ds'], etapes: true,
    executer: ({ texte }) => texte.effacerBoite(),
  },
  0x44a7: {
    nom: 'affiche_registres_attend', cout: 0, sortie: [], etapes: true, fin: QUEST.attend_bouton_droit,
    executer: ({ texte }) => texte.afficherRegistresEtAttendre(),
  },
  0x44ad: {
    nom: 'affiche_registres', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'bp', 'es', 'ds'], etapes: true,
    executer: ({ texte }) => texte.afficherRegistres(),
  },
  0x4ff0: {
    nom: 'boite_texte', cout: 0, sortie: ['ax', 'cx', 'dx', 'si', 'di', 'bp', 'es'], etapes: true,
    executer: ({ texte }) => texte.afficherBoiteTexte(),
  },
  0x5f27: {
    nom: 'point_arret', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'bp', 'es', 'ds'], etapes: true,
    executer: ({ texte }) => texte.pointArret(),
  },
  0x602d: {
    nom: 'efface_ecran_tampon', cout: 1, sortie: ['ax', 'bx', 'cx', 'di'], etapes: true,
    executer: ({ tampon }) => tampon.effaceEcranEtTampon(),
  },

  // ---- Attentes actives (attentes.js, socle). Coût compté par les méthodes, qui rendent la main
  // en fin de tranche (PAUSE) : cout reste à 0, il serait compté à chaque reprise.
  0x35ab: {
    nom: 'pause_courte', cout: 0, sortie: [], etapes: true,
    executer: ({ attentes }) => attentes.pauseCourte(),
  },
  0x35c6: {
    nom: 'pause_longue', cout: 0, sortie: [], etapes: true,
    executer: ({ attentes }) => attentes.pauseLongue(),
  },
  0x4687: {
    nom: 'temporise', cout: 0, sortie: ['cx'], etapes: true,
    executer: ({ attentes }) => attentes.temporiser(),
  },

  // ---- Décompression LZ (decompression.js, socle). Coût compté par la méthode, qui rend la
  // main en fin de tranche (PAUSE) : cout reste à 0, il serait compté à chaque reprise.
  0x45d1: {
    nom: 'lz_decompresse', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'bp'], etapes: true,
    executer: ({ decompression }) => decompression.decompresser(),
  },

  // ---- Curseur (curseur.js, socle).
  0x5dd7: {
    nom: 'curseur_efface', cout: 7, sortie: ['cx', 'bp', 'si', 'di'], etapes: true,
    *executer({ curseur }) { return curseur.effacer(); },
  },
  0x5e14: {
    nom: 'curseur_dessine', cout: 0, sortie: [], etapes: true,
    // Coût compté par la méthode (une routine qui rend la main en fin de tranche).
    executer: ({ curseur }) => curseur.dessiner(),
  },
  0x5df8: {
    nom: 'efface_sprite', cout: 2, sortie: ['bx', 'cx', 'bp', 'si', 'di'], etapes: true,
    executer: ({ curseur }) => curseur.effacerSprite(),
  },
  0x63e5: {
    nom: 'lit_commandes_al', cout: 2, sortie: ['ax'], etapes: true,
    executer: ({ curseur }) => curseur.lireCommandes(),
  },
  0x63fc: {
    nom: 'curseur_memorise', cout: 6, sortie: ['ax', 'bx'], etapes: true,
    executer: ({ curseur }) => curseur.memoriser(),
  },

  // ---- Texte à l'écran (texte.js, socle).
  0x3174: {
    nom: 'ligne_ecran', cout: 4, sortie: ['ax', 'bx', 'dx'],
    executer({ texte }) { texte.ligneEcran(); },
  },
  0x317c: {
    // Coût compté à chaque étape : lecture, test, saut, appel (ou ret) ; inc bp et le saut en plus.
    nom: 'affiche_texte', cout: 4, sortie: ['ax', 'bp'], etapes: true,
    executer: ({ texte }) => texte.afficherTexte(),
  },
  0x60a4: {
    nom: 'affiche_texte_si', cout: 2, sortie: ['bp'], etapes: true,
    *executer({ texte }) { return texte.afficherTexteSi(); },
  },
  0x63f1: {
    nom: 'affiche_chaine', cout: 3, sortie: ['bp'], etapes: true,
    *executer({ texte }) { return texte.afficherChaine(); },
  },
  0x60a9: {
    nom: 'affiche_chaine_sans_fond', cout: 2, sortie: ['bx', 'si', 'di', 'bp'], etapes: true,
    executer: ({ texte }) => texte.afficherChaineSansFond(),
  },
  0x60b4: {
    nom: 'affiche_texte_sans_fond', cout: 2, sortie: ['bp'], etapes: true,
    executer: ({ texte }) => texte.afficherTexteSansFond(),
  },
  0x4571: {
    nom: 'affiche_hexa', cout: 0, sortie: ['ax'], etapes: true,
    executer: ({ texte }) => texte.afficherHexa(),
  },
  0x458f: {
    nom: 'chiffre_hexa_bas', cout: 0, sortie: ['ax', 'bx'], etapes: true,
    executer: ({ texte }) => texte.chiffreHexaBas(),
  },
  0x4595: {
    nom: 'chiffre_hexa_haut', cout: 0, sortie: ['ax', 'bx'], etapes: true,
    executer: ({ texte }) => texte.chiffreHexaHaut(),
  },
  0x45a3: {
    nom: 'chiffre_hexa', cout: 2, sortie: ['ax', 'bx'], etapes: true,
    executer: ({ texte }) => texte.chiffreHexa(),
  },
  0x6091: {
    nom: 'coord_caracteres', cout: 9, sortie: ['ax', 'bx'],
    executer({ texte }) { texte.coordCaracteres(); },
  },
  0x1c51: {
    nom: 'porte_en_mur_carte', cout: 22, sortie: [], etapes: true,
    // Code mort. Entrée AL : l'octet de murs.
    executer: ({ carte }) => carte.porteEnMurCarte(),
  },
  0x5711: {
    nom: 'image_cible', cout: 28, sortie: [], etapes: true,
    *executer({ vue }) { return vue.imageCible(); },
  },
  0x5737: {
    nom: 'image_personnage', cout: 24, sortie: [], etapes: true,
    *executer({ vue }) { return vue.imagePersonnage(); },
  },
  0x5a72: {
    nom: 'fleches_grisees', cout: 20, sortie: ['ax', 'cx', 'di'],
    executer({ tour }) { tour.flechesGrisees(); },
  },
  0x5a7d: {
    nom: 'icones_actives', cout: 60, sortie: ['ax', 'cx', 'di'],
    executer({ tour }) { tour.iconesActives(); },
  },
  0x5ab1: {
    nom: 'icones_etat', cout: 70, sortie: ['cx', 'di'],
    // Entrée CX : nombre d'icônes, DI : la première, AL : l'état.
    executer({ tour }, m) { tour.iconesEtat(m.di, m.cx, m.ax & 0xff); },
  },
  0x5abe: {
    nom: 'icones_init', cout: 140, sortie: ['ax', 'bx', 'cx', 'di'],
    executer({ tour }) { tour.iconesInit(); },
  },
  0x5ae4: {
    nom: 'icones_selon_situation', cout: 90, sortie: ['ax', 'bx', 'cx', 'di'],
    executer({ tour }) { tour.iconesSelonSituation(); },
  },
  0x6464: {
    nom: 'survol_icones', cout: 110, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'bp'],
    executer({ tour }) { tour.survolIcones(); },
  },
  0x648c: {
    nom: 'relache_icones', cout: 23, sortie: ['cx', 'si'],
    executer({ tour }) { tour.relacherIcones(); },
  },
  0x0756: {
    nom: 'fin_tour', cout: 12, sortie: [], etapes: true,
    executer: ({ tour }) => tour.finTour(),
  },

  // ---- Inventaire (inventaire.js)
  0x45ab: {
    nom: 'numero_bit', cout: 11, sortie: ['ax', 'cx'],
    // Entrée AL. Sortie AL = AH = numéro du premier bit posé, ou AX = 0.
    executer(jeu, m) {
      const bits = m.ax & 0xff;
      const numero = numeroBit(bits);
      m.ax = bits ? (numero << 8) | numero : 0;
    },
  },
  0x9652: {
    nom: 'liste_bits', cout: 40, sortie: ['ax', 'bx', 'cx', 'si'],
    // Entrée AL bits, CX nombre, BX premier numéro d'objet, SI place dans la liste.
    executer({ inventaire }, m) {
      const r = inventaire.listerBits(m.ax & 0xff, m.cx, m.bx, m.si);
      Object.assign(m, { si: r.place, bx: r.numero, cx: 0, ax: octetBas(m.ax, r.bits) });
    },
  },
  0x9661: {
    nom: 'marque_en_service', cout: 60, sortie: ['ax', 'cx', 'si', 'di'],
    // Entrée AL bits en service, CX nombre, SI premier numéro d'objet ; DI laissé par marque_objet.
    executer({ inventaire }, m) {
      const r = inventaire.marquerEnService(m.ax & 0xff, m.cx, m.si, m.di);
      Object.assign(m, { si: r.numero, di: r.place, cx: 0, ax: octetBas(m.ax, r.bits) });
    },
  },
  0x9670: {
    nom: 'marque_objet', cout: 51, sortie: ['cx', 'di'],
    // Entrée SI numéro d'objet. Sortie DI place atteinte, CX reste du compteur.
    executer({ inventaire }, m) {
      const r = inventaire.marquerObjet(m.si);
      Object.assign(m, { di: r.place, cx: r.reste });
    },
  },
  0x94f7: {
    nom: 'eau_benite_case', cout: 9, sortie: [], etapes: true,
    // Entrée BX : la case dans grille_zones. Finit par un saut vers retire_monstre quand elle tue.
    executer: ({ inventaire }, m) => inventaire.eauBeniteCase(m.bx),
  },
  // Atteinte par un saut depuis la page d'objets (BX zone cliquée) ; finit par un saut vers la page
  // ou la boucle des objets, ou passe par le choix d'un sort ou la trousse à outils, qui finissent
  // par fermer l'inventaire ou par revenir à la page.
  // Écran de l'inventaire (inventaire.js). page_categories, ferme_inventaire, page_objets et
  // boucle_objets sont des étiquettes de inventaire_sorts, atteintes par des sauts.
  0x8c20: {
    nom: 'inventaire_sorts', cout: 15, sortie: [], etapes: true,
    executer: ({ inventaire }) => inventaire.inventaireSorts(),
  },
  0x8e67: {
    nom: 'page_categories', cout: 10, sortie: [], etapes: true,
    executer: ({ inventaire }) => inventaire.pageCategories(),
  },
  0x8f5d: {
    nom: 'ferme_inventaire', cout: 12, sortie: [], etapes: true,
    executer: ({ inventaire }) => inventaire.fermeInventaire(),
  },
  0x90e7: {
    nom: 'page_objets', cout: 30, sortie: [], etapes: true,
    executer: ({ inventaire }) => inventaire.pageObjets(),
  },
  0x91e2: {
    nom: 'boucle_objets', cout: 30, sortie: [], etapes: true,
    executer: ({ inventaire }) => inventaire.boucleObjets(),
  },
  0x9527: {
    nom: 'dessine_objets', cout: 20, sortie: ['cx', 'si', 'di'], etapes: true,
    executer: ({ inventaire }) => inventaire.dessinerObjets(),
  },
  0x95d6: {
    nom: 'barre_texte', cout: 20, sortie: ['cx'], etapes: true,
    executer: ({ inventaire }) => inventaire.barreTexte(),
  },
  0x9685: {
    nom: 'choix_sort', cout: 6, sortie: [], etapes: true, fin: 0x8f5d,
    // Entrée DI : la fiche, AL : le sort cliqué.
    executer: ({ inventaire }, m) => inventaire.choisirSort(m.di, m.ax & 0xff),
  },
  0x9696: {
    nom: 'menu_genie', cout: 4, sortie: [], etapes: true, fin: 0x8f5d,
    executer: ({ inventaire }, m) => inventaire.menuGenie(m.di),
  },
  0x96cb: {
    nom: 'trousse_outils', cout: 15, sortie: [], etapes: true, fin: [0x90e7, 0x8f5d],
    // Entrée DI : la fiche. Finit par page_objets, ou ferme_inventaire si le héros meurt.
    executer: ({ inventaire }, m) => inventaire.trousseOutils(m.di),
  },
  0x979a: {
    nom: 'piege_case', cout: 23, sortie: ['ax', 'bx', 'dx'], etapes: true,
    // Entrée CL, CH : la case ; DL : la zone.
    executer: ({ inventaire }) => inventaire.piegeCase(),
  },
  0x92c8: {
    nom: 'utilise_objet', cout: 20, sortie: [], etapes: true, fin: [0x90e7, 0x91e2, 0x8f5d],
    executer: ({ inventaire }, m) => inventaire.utiliserObjet(m.bx),
  },

  0x93b1: {
    nom: 'choix_arme_mort', cout: 3, sortie: [], etapes: true, fin: 0x90e7,
    // Code mort. Entrée DI : la fiche, DL : l'arme.
    executer: ({ inventaire }, m) => inventaire.choisirArmeMort(m.di, m.dx & 0xff),
  },

  // ---- Fouille du trésor (fouilles.js)
  0x6d66: {
    nom: 'tire_carte', cout: 120, sortie: ['al', 'si', 'cx', 'bp'],
    // Sortie AL la carte tirée ; SI, CX, BP laissés par la boucle.
    executer({ fouilles }, m) {
      const r = fouilles.tirerCarte();
      Object.assign(m, { ax: octetBas(m.ax, r.carte), si: r.lue, cx: r.reste, bp: r.place });
    },
  },
  0x6d8b: {
    nom: 'remet_carte', cout: 6, sortie: ['bx'],
    // Entrée AL la carte. Sortie BX la nouvelle fin de pioche.
    executer({ fouilles }, m) { m.bx = fouilles.remettreCarte(m.ax & 0xff); },
  },
  0x6dd7: {
    nom: 'monstre_actif_case', cout: 12, sortie: [], etapes: true,
    // Entrée BX : la case dans grille_zones.
    executer: ({ fouilles }, m) => fouilles.monstreActifCase(m.bx),
  },
  0x6d9a: {
    nom: 'monstre_dans_zone', cout: 20, sortie: [], etapes: true,
    executer: ({ fouilles }) => fouilles.chercherMonstreDansZone(),
  },
  // Atteinte par un saut depuis clic_tour (DI fiche) ; finit par ret, ou par un saut vers
  // affiche_message, mort_heros, l'événement de la zone, la fin de fouille ou le monstre errant.
  0x6be0: {
    nom: 'fouille_tresor', cout: 12, sortie: [], etapes: true,
    executer: ({ fouilles }) => fouilles.fouillerTresor(),
  },

  // ---- Fouille des portes secrètes et des pièges (fouilles.js)
  0x72f4: {
    nom: 'ouvre_porte_secrete', cout: 8, sortie: ['bx'], etapes: true,
    // Entrée BX : le bord (grille des murs) qui porte la porte.
    executer: ({ fouilles }, m) => fouilles.ouvrirPorteSecrete(m.bx),
  },
  0x7247: {
    nom: 'fouille_case', cout: 30, sortie: [], etapes: true,
    // Entrée BX : la case dans grille_zones.
    executer: ({ fouilles }, m) => fouilles.fouillerCase(m.bx),
  },
  0x720a: {
    nom: 'cherche_portes_pieges', cout: 20, sortie: [], etapes: true,
    executer: ({ fouilles }) => fouilles.chercherPortesEtPieges(),
  },
  // Atteinte par un saut depuis clic_tour (DI fiche) ; finit par ret, ou par un saut vers la fin
  // de fouille ou l'événement de la zone.
  0x6dfa: {
    nom: 'fouille_portes', cout: 12, sortie: [], etapes: true,
    executer: ({ fouilles }) => fouilles.fouillerPortes(),
  },

  // ---- Ligne de vue (ligne-de-vue.js)
  0x607e: {
    nom: 'index_case', cout: 9, sortie: ['ax', 'bx', 'dx'],
    // Entrée DL x, DH y. Sortie AX début de la rangée, BX = DX = index de la case.
    executer({ ligneDeVue }, m) {
      const index = ligneDeVue.indexCase(m.dx & 0xff, m.dx >> 8);
      m.bx = m.dx = index;
    },
  },
  0x1287: {
    nom: 'personnage_en_dx', cout: 45, sortie: ['ax', 'cx', 'di'],
    // Entrée DL x, DH y. Sortie AX = 1 si un personnage y est, 0 sinon.
    executer({ deplacement }, m) { m.ax = deplacement.personnageEn(m.dx & 0xff, m.dx >> 8) ? 1 : 0; },
  },
  0x1214: {
    nom: 'case_coupe_vue', cout: 30, sortie: ['ax', 'bx', 'dx'],
    executer({ ligneDeVue }) { ligneDeVue.caseCoupeVue(); },
  },
  0x1148: {
    nom: 'ligne_de_vue', cout: 120, sortie: ['ax', 'bx', 'cx', 'dx', 'di'],
    // Entrée BH x, BL y de la case visée.
    executer({ ligneDeVue }, m) { ligneDeVue.ligneDeVue(m.bx >> 8, m.bx & 0xff); },
  },
  0x113e: {
    nom: 'vue_cible', cout: 125, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di'],
    executer({ ligneDeVue }) { ligneDeVue.vueCible(); },
  },
  0x0b1c: {
    nom: 'tir_ligne_libre', cout: 130, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di'],
    executer({ ligneDeVue }) { ligneDeVue.tirLigneLibre(); },
  },
  0x2702: {
    nom: 'vue_alignee', cout: 1, sortie: [], etapes: true,
    executer: ({ ligneDeVue }) => ligneDeVue.vueAlignee(),
  },
  0x2723: {
    nom: 'vue_direction', cout: 6, sortie: [], etapes: true,
    // Entrée DI : la fiche du héros, BX : la routine de la direction (vue_haut à vue_droite).
    executer: ({ ligneDeVue }, m) => ligneDeVue.vueDirection(m.di, ['haut', 'bas', 'gauche', 'droite'].find((nom) => QUEST[`vue_${nom}`] === m.bx)),
  },
  0x2740: {
    nom: 'vue_depuis_case', cout: 6, sortie: [], etapes: true,
    // Entrée DI : la fiche du héros, CL : la colonne ; la direction est rangée en DS:409C.
    executer: ({ ligneDeVue, donnees }, m) => ligneDeVue.vueDepuisCase(ligneDeVue.directionRangee(), m.cx & 0xff, donnees.octet(m.di + 2)),
  },
  ...Object.fromEntries(['haut', 'bas', 'gauche', 'droite'].map((direction) => [QUEST[`vue_${direction}`], {
    nom: `vue_${direction}`, cout: 2, sortie: [], etapes: true,
    // Entrée BX : la case (grille des zones), CL x, CH y.
    executer: ({ ligneDeVue }, m) => ligneDeVue.balayer(direction, m.bx, m.cx & 0xff, m.cx >> 8),
  }])),
  0x27f9: {
    nom: 'marque_case_ligne', cout: 12, sortie: [],
    // Entrée BX la case (grille des zones), CL x, CH y.
    executer({ ligneDeVue }, m) { ligneDeVue.marquerCaseLigne(m.bx, m.cx & 0xff, m.cx >> 8); },
  },
  0x2810: {
    nom: 'reveille_monstre_case', cout: 15, sortie: ['bx'], etapes: true,
    // Entrée BX : la case dans la grille des murs.
    executer: ({ ligneDeVue }, m) => ligneDeVue.reveillerMonstreCase(m.bx),
  },

  // ---- Morts des monstres (monstres.js). retire_monstre saute à la routine de mort du type, avec
  // BX = son entrée dans types_monstres ; la routine revient à l'appelant de retire_monstre.
  0x2120: {
    nom: 'retire_monstre', cout: 20, sortie: ['bx', 'si', 'di'], etapes: true,
    // Entrée SI : le monstre.
    executer: ({ monstres }, m) => monstres.retirerMonstre(m.si),
  },
  ...Object.fromEntries([
    [0x0c20, 'prime_ulag', (monstres) => monstres.primeUlag()],
    [0x0c2c, 'mort_balur', (monstres) => monstres.mortBalur()],
    [0x0c4a, 'prime_10', (monstres) => monstres.prime(10)],
    [0x0c52, 'prime_monstre', (monstres) => monstres.prime(20)],
    [0x0c7b, 'prime_30', (monstres) => monstres.prime(30)],
    [0x0c6f, 'mort_chaos_poison', (monstres) => monstres.mortChaosPoison()],
    [0x0c82, 'etoile_ouest', (monstres) => monstres.etoileOuest()],
  ].map(([adresse, nom, methode]) => [adresse, {
    nom, cout: 8, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di'], etapes: true,
    executer: ({ monstres }) => methode(monstres),
  }])),
  0x2bb8: {
    nom: 'mort_ouvre_escalier', cout: 8, sortie: [],
    executer({ monstres }) { monstres.mortOuvreEscalier(); },
  },
  0x2bdc: {
    nom: 'mort_sorcier_final', cout: 2, sortie: [],
    executer({ monstres }) { monstres.mortSorcierFinal(); },
  },
  0x0be6: {
    nom: 'affiche_des', cout: 12, sortie: ['bp', 'cx'], etapes: true,
    // Entrée AL = nombre de dés, BX = icône, BP = position, DX = décalage.
    executer: ({ combat }, m) => combat.dessinerDes(m.ax & 0xff, m.bx, m.bp, m.dx),
  },
  0x02f3: {
    nom: 'prepare_heros', cout: 8, sortie: [], etapes: true,
    executer: ({ vue }) => vue.preparerHeros(),
  },
  0x0a3e: {
    nom: 'portee_attaque', cout: 40, sortie: ['al'],
    // Entrée DI = fiche du héros. Sortie AL : 0 permis, FCh, FDh ou FEh (voir combat.js).
    executer({ combat }, m) { combat.porteeAttaque(m.di); },
  },
  // ---- Dés de déplacement à l'écran (deplacement.js).
  0x4f9b: {
    nom: 'image_des', cout: 12, sortie: [], etapes: true,
    executer: ({ deplacement }) => deplacement.imageDes(),
  },
  0x4fe4: {
    nom: 'efface_des', cout: 4, sortie: [], etapes: true,
    executer: ({ deplacement }) => deplacement.effacerDes(),
  },
  0x4f47: {
    nom: 'affiche_deplacement', cout: 10, sortie: [], etapes: true,
    executer: ({ deplacement }) => deplacement.afficherDeplacement(),
  },
  0x4f74: {
    nom: 'affiche_chiffre', cout: 14, sortie: [], etapes: true,
    executer: ({ deplacement }, m) => deplacement.afficherChiffre(m.ax & 0xff, m.bp),
  },
  // ---- Zones cliquables et icônes du panneau (tour.js).
  0x4f05: {
    nom: 'zone_cliquee', cout: 0, sortie: ['bx'], etapes: true,
    executer: ({ tour }) => tour.zoneCliquee(),
  },
  0x4f1a: {
    nom: 'zone_sous_curseur', cout: 0, sortie: ['bx', 'si'], etapes: true,
    executer: ({ tour }) => tour.zoneSousCurseur(tour.machine.si),
  },
  0x5234: {
    nom: 'dessine_icones', cout: 15, sortie: [], etapes: true,
    executer: ({ tour }) => tour.dessinerIcones(),
  },
  // ---- Portes (deplacement.js).
  // La recherche de chemin, déjà en ligne dans chemin_heros, a aussi ses deux entrées. DI = fiche
  // du héros (traversée de la roche).
  0x2dff: {
    nom: 'chemin_essaie', cout: 60, sortie: [],
    executer({ deplacement }, m) { deplacement.adresseFicheChemin = m.di; deplacement.essayerCase(); },
  },
  0x2eb7: {
    nom: 'pas_permis', cout: 40, sortie: ['cf'],
    executer({ deplacement }, m) {
      deplacement.adresseFicheChemin = m.di;
      m.cf = deplacement.casePermise() === false ? 1 : 0;
    },
  },
  0x0785: {
    nom: 'ouvre_portes', cout: 6, sortie: [], etapes: true,
    executer: ({ deplacement }) => deplacement.ouvrirPortes(),
  },
  0x07c0: {
    nom: 'ouvre_portes_case', cout: 12, sortie: [], etapes: true,
    executer: ({ deplacement }, m) => deplacement.ouvrirPortesCase(m.di),
  },
  0x0790: {
    nom: 'porte_reveille', cout: 8, sortie: ['al', 'di'],
    executer({ deplacement }) { deplacement.porteReveille(); },
  },
  0x0788: {
    nom: 'teste_porte_reveille', cout: 12, sortie: [],
    // porte_reveille en gardant AX et DI.
    executer({ deplacement }) { deplacement.porteReveilleMonstre(); },
  },
  // ---- Valeurs du panneau et or (panneau.js).
  0x6906: {
    nom: 'ajoute_or', cout: 6, sortie: ['di'],
    executer({ panneau, donnees }, m) { panneau.ajouterOr(donnees.adresseFicheCourante, m.dx); },
  },
  0x690a: {
    nom: 'ajoute_or_di', cout: 4, sortie: [],
    executer({ panneau }, m) { panneau.ajouterOr(m.di, m.dx); },
  },
  0x6509: {
    nom: 'chiffre_decimal', cout: 20, sortie: ['al', 'bx'],
    executer({ panneau }, m) { panneau.chiffreDecimal(m.dx); },
  },
  0x64d6: {
    nom: 'affiche_or', cout: 50, sortie: [], etapes: true,
    executer: ({ panneau }) => panneau.afficherOr(),
  },
  0x64dd: {
    nom: 'affiche_or_fiche', cout: 48, sortie: [], etapes: true,
    executer: ({ panneau }, m) => panneau.afficherOrFiche(m.di, m.bp),
  },
  0x6518: {
    nom: 'affiche_valeurs_fiche', cout: 10, sortie: [], etapes: true,
    executer: ({ panneau }) => panneau.afficherValeursFiche(),
  },
  0x6554: {
    nom: 'affiche_corps_esprit', cout: 14, sortie: [], etapes: true,
    executer: ({ panneau }) => panneau.afficherCorpsEsprit(),
  },
  0x661c: {
    nom: 'affiche_nom_portrait', cout: 10, sortie: [], etapes: true,
    executer: ({ panneau }) => panneau.afficherNomPortrait(),
  },
  0x6680: {
    nom: 'dessine_icones_fiche', cout: 12, sortie: [], etapes: true,
    executer: ({ panneau }) => panneau.dessinerIconesFiche(),
  },
  // ---- Cadre, ciblage, redessin, arme lancée.
  0x253f: {
    nom: 'marque_case', cout: 20, sortie: [], etapes: true,
    executer: ({ carte }, m) => carte.marquerCase(m.di),
  },
  0x56d0: {
    nom: 'plateau_ciblage', cout: 12, sortie: [], etapes: true,
    executer: ({ carte }) => carte.plateauCiblage(),
  },
  0x6eb0: {
    nom: 'redessin_plateau', cout: 2, sortie: [],
    executer({ vue }) { vue.redessinPlateau(); },
  },
  0x0b09: {
    nom: 'perd_arme_lancee', cout: 4, sortie: ['al'],
    executer({ combat }, m) { combat.perdArmeLancee(m.di); },
  },
  0x0b03: {
    nom: 'fin_tir', cout: 8, sortie: ['al'],
    // Code mort : perd_arme_lancee, puis AL = 0.
    executer({ combat }, m) { combat.perdArmeLancee(m.di); m.ax &= 0xff00; },
  },
  // ---- Écrans hors du plateau (ecrans.js).
  0x8245: {
    nom: 'armurerie_survol', cout: 12, sortie: [], etapes: true,
    executer: ({ ecrans }) => ecrans.survolArmurerie(),
  },
  0x8270: {
    nom: 'marque_achats', cout: 10, sortie: [], etapes: true,
    executer: ({ ecrans }, m) => ecrans.marquerAchats(m.di),
  },
  0x82b1: {
    nom: 'marque_bits', cout: 10, sortie: ['al', 'bx', 'cx'], etapes: true,
    executer: ({ ecrans }, m) => ecrans.marquerBits(m.ax & 0xff, m.cx, m.bx),
  },
  0x82e0: {
    nom: 'dessine_elements', cout: 10, sortie: [], etapes: true,
    executer: ({ ecrans }) => ecrans.dessinerElements(),
  },
  0x8379: {
    nom: 'menu_liste', cout: 20, sortie: [], etapes: true,
    executer: ({ ecrans }, m) => ecrans.menuListe(m.si),
  },
  // menu_titre et son étiquette boucle_menu_titre, où reviennent les écrans.
  0x7310: {
    nom: 'menu_titre', cout: 12, sortie: [], etapes: true, fin: [0x73ed, 0x7717, 0x8070],
    executer: ({ ecrans }) => ecrans.menuTitre(true),
  },
  0x732a: {
    nom: 'boucle_menu_titre', cout: 12, sortie: [], etapes: true, fin: [0x73ed, 0x7717, 0x8070],
    executer: ({ ecrans }) => ecrans.menuTitre(false),
  },
  0x73ed: {
    nom: 'choix_quete', cout: 20, sortie: [], etapes: true, fin: [0x84f0, 0x732a],
    executer: ({ ecrans }) => ecrans.choixQuete(),
  },
  // ---- Mise en place de la quête (quete.js). melange_tresors est une étiquette de lance_quete.
  0x84f0: {
    nom: 'lance_quete', cout: 6, sortie: [], etapes: true,
    executer: ({ quete }) => quete.lancerQuete(),
  },
  0x112a: {
    nom: 'retire_or_mine', cout: 5, sortie: [],
    // Code mort. Entrée DI : la fiche.
    executer({ quete }, m) { quete.retirerOrMine(m.di); },
  },
  0x87dd: {
    nom: 'melange_tresors', cout: 0, sortie: [],
    executer({ quete }) { quete.melangerTresors(); },
  },
  0x60db: {
    nom: 'mot_table', cout: 5, sortie: ['ax', 'bx', 'dx'],
    executer({ quete }, m) { quete.motTable(m.ax & 0xff, m.bx); },
  },
  0x60dd: {
    nom: 'mot_table_octets', cout: 5, sortie: ['ax', 'bx', 'dx'],
    executer({ quete }, m) { quete.motTableOctets(m.ax & 0xff, m.bx); },
  },
  // armurerie, son étiquette boucle_armurerie, et achete_objet (étiquette, atteinte par sa table de sauts).
  0x8070: {
    nom: 'armurerie', cout: 12, sortie: [], etapes: true, fin: 0x732a,
    executer: ({ ecrans }) => ecrans.armurerie(true),
  },
  0x807c: {
    nom: 'boucle_armurerie', cout: 12, sortie: [], etapes: true, fin: 0x732a,
    executer: ({ ecrans }) => ecrans.armurerie(false),
  },
  0x81b3: {
    nom: 'achete_objet', cout: 20, sortie: [], etapes: true, fin: 0x732a,
    // Puis boucle_armurerie, comme l'original (un saut dans la même routine).
    *executer({ ecrans }, m) { yield* ecrans.acheterObjet(m.dx); return yield* ecrans.armurerie(false); },
  },
  // ecran_heros et son étiquette boucle_heros, où reviennent les actions de ses zones.
  0x7717: {
    nom: 'ecran_heros', cout: 0, sortie: [], etapes: true, fin: [0x732a, 0x7954, 0x791b],
    executer: ({ ecrans }) => ecrans.ecranHeros(true),
  },
  0x771c: {
    nom: 'boucle_heros', cout: 0, sortie: [], etapes: true, fin: [0x732a, 0x7954, 0x791b],
    executer: ({ ecrans }) => ecrans.ecranHeros(false),
  },
  0x7887: {
    nom: 'choisit_heros_1', cout: 4, sortie: [], etapes: true, fin: 0x771c,
    *executer({ ecrans }) { return ecrans.choisirHeros(0); },
  },
  0x7895: {
    nom: 'choisit_heros_2', cout: 4, sortie: [], etapes: true, fin: 0x771c,
    *executer({ ecrans }) { return ecrans.choisirHeros(1); },
  },
  0x78a3: {
    nom: 'choisit_heros_3', cout: 4, sortie: [], etapes: true, fin: 0x771c,
    *executer({ ecrans }) { return ecrans.choisirHeros(2); },
  },
  0x78b1: {
    nom: 'choisit_heros_4', cout: 4, sortie: [], etapes: true, fin: 0x771c,
    *executer({ ecrans }) { return ecrans.choisirHeros(3); },
  },
  0x78bf: {
    nom: 'heros_en_jeu', cout: 4, sortie: [], etapes: true, fin: 0x771c,
    *executer({ ecrans }) { return ecrans.herosEnJeu(); },
  },
  0x78cd: {
    nom: 'heros_renouvele', cout: 0, sortie: [], etapes: true, fin: 0x771c,
    executer: ({ ecrans }) => ecrans.herosRenouvele(),
  },
  0x791b: {
    nom: 'heros_nomme', cout: 0, sortie: [], etapes: true, fin: 0x771c,
    executer: ({ ecrans }) => ecrans.herosNomme(),
  },
  0x7bfa: {
    nom: 'dessine_cadre', cout: 20, sortie: [], etapes: true,
    executer: ({ ecrans }, m) => ecrans.dessinerCadre(m.si),
  },
  0x7954: {
    nom: 'sauvegarde_menu', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di'], etapes: true, fin: 0x771c,
    executer: ({ ecrans }) => ecrans.sauvegardeMenu(),
  },
  0x7b7a: {
    nom: 'liste_emplacements', cout: 60, sortie: ['di', 'si'], etapes: true,
    executer: ({ ecrans }) => ecrans.listeEmplacements(),
  },
  0x7d86: {
    nom: 'saisie_texte', cout: 12, sortie: [], etapes: true,
    executer: ({ ecrans }) => ecrans.saisieTexte(),
  },
  0x7f4f: {
    nom: 'saisie_fin', cout: 6, sortie: [], etapes: true,
    executer: ({ ecrans }) => ecrans.saisieFin(),
  },
  // ---- Boîtes de message (boite-message.js).
  0x88ed: {
    nom: 'affiche_message', cout: 6, sortie: [], etapes: true,
    executer: ({ boiteMessage }, m) => boiteMessage.afficherMessage(m.bx),
  },
  0x8a70: {
    nom: 'dessine_boite_message', cout: 22, sortie: [], etapes: true,
    executer: ({ boiteMessage }) => boiteMessage.dessinerBoiteMessage(),
  },
  0x8b7d: {
    nom: 'restaure_boite', cout: 7, sortie: [], etapes: true,
    executer: ({ boiteMessage }) => boiteMessage.restaurerBoite(),
  },
  0x8b85: {
    nom: 'restaure_lignes', cout: 5, sortie: [], etapes: true,
    executer: ({ boiteMessage }) => boiteMessage.restaurerLignes(),
  },
  0x8b95: {
    nom: 'dessine_rouleau', cout: 15, sortie: [], etapes: true,
    executer: ({ boiteMessage }, m) => boiteMessage.dessinerRouleau(m.ax),
  },
  0x8870: {
    nom: 'dessine_boutons', cout: 8, sortie: [], etapes: true,
    executer: ({ boiteMessage }) => boiteMessage.dessinerBoutons(),
  },
  0x8898: {
    nom: 'dessine_bouton', cout: 20, sortie: [], etapes: true,
    executer: ({ boiteMessage }, m) => boiteMessage.dessinerBouton(m.bx),
  },
  0x8827: {
    nom: 'attente_briefing', cout: 30, sortie: [], etapes: true,
    executer: ({ boiteMessage }) => boiteMessage.attenteBriefing(),
  },
  0x5d9f: {
    nom: 'texte_sous_curseur', cout: 26, sortie: ['zf', 'si', 'ax', 'cx'],
    executer({ boiteMessage }, m) { boiteMessage.texteSousCurseur(m.bp); },
  },
  0x449a: {
    nom: 'longueur_texte', cout: 4, sortie: ['si'],
    executer({ boiteMessage }, m) { boiteMessage.longueurTexte(m.bp); },
  },
  // ---- Moteur des sprites (sprites.js).
  0x656f: {
    nom: 'sauve_tampon', cout: 32019, sortie: [],
    executer({ sprites }) { sprites.sauverTampon(); },
  },
  0x6598: {
    nom: 'restaure_tampon_combat', cout: 32019, sortie: [],
    executer({ sprites }) { sprites.restaurerTamponCombat(); },
  },
  0x65c1: {
    nom: 'init_sprites_icones', cout: 465, sortie: [],
    executer({ sprites }) { sprites.initSpritesIcones(); },
  },
  0x6916: {
    nom: 'ordre_trace_heros', cout: 25, sortie: ['ax'],
    executer({ sprites }) { sprites.ordreTraceHeros(); },
  },
  0x58df: {
    nom: 'sprite_libre', cout: 20, sortie: ['ax', 'cx', 'si'],
    executer({ sprites }) { sprites.spriteLibre(); },
  },
  0x5779: {
    nom: 'ordonne_sprites', cout: 200, sortie: ['ax', 'bx', 'cx', 'si', 'di'],
    executer({ sprites }) { sprites.ordonnerSprites(); },
  },
  0x57b8: {
    nom: 'dessine_sprites', cout: 60, sortie: [], etapes: true,
    executer: ({ sprites }) => sprites.dessinerSprites(),
  },
  0x57e1: {
    nom: 'dessine_sprite', cout: 12, sortie: ['si'], etapes: true,
    executer: ({ sprites }, m) => sprites.dessinerSprite(m.si),
  },
  0x5814: {
    nom: 'anime_sprites', cout: 15, sortie: [], etapes: true,
    executer: ({ sprites }) => sprites.animerSprites(),
  },
  0x5833: {
    nom: 'anime_curseur', cout: 16, sortie: ['ax', 'bx', 'dx', 'di', 'si'], etapes: true,
    // Code mort : anime_sprite sur le sprite du curseur (DS:47E5).
    *executer({ sprites, donnees }, m) {
      m.si = 0x47e5;
      return yield* sprites.animerSprite(m.si, donnees.octet(m.si));
    },
  },
  0x5838: {
    nom: 'anime_sprite', cout: 18, sortie: ['ax', 'bx', 'dx', 'di'], etapes: true,
    executer: ({ sprites }, m) => sprites.animerSprite(m.si, m.ax & 0xff),
  },
  0x58b5: {
    nom: 'restaure_tampon', cout: 32019, sortie: ['cx', 'si', 'di'],
    executer({ sprites }) { sprites.restaurerTampon(); },
  },
  // ---- Vue du plateau (vue.js). portes_avant_case et murs_case sont des étiquettes.
  0x0555: {
    nom: 'affiche_zone_heros', cout: 15, sortie: [], etapes: true,
    executer: ({ vue }) => vue.afficherZoneHeros(),
  },
  0x05cb: {
    nom: 'marque_zone_vue', cout: 200, sortie: [], etapes: true,
    executer: ({ vue }, m) => vue.marquerZoneVue(m.ax & 0xff),
  },
  0x05f3: {
    nom: 'dessine_case_vue', cout: 4, sortie: [], etapes: true,
    executer: ({ vue }, m) => vue.dessinerCaseVue(m.bx),
  },
  0x060d: {
    nom: 'murs_case_vue', cout: 15, sortie: [], etapes: true,
    executer: ({ vue }) => vue.mursCaseVue(),
  },
  0x065d: {
    nom: 'sprite_porte', cout: 15, sortie: ['si'], etapes: true,
    executer: ({ vue }, m) => vue.spritePorte(m.ax & 0xff),
  },
  0x16a5: {
    nom: 'portes_avant_case', cout: 10, sortie: [], etapes: true,
    executer: ({ vue }) => vue.portesAvantCase(),
  },
  0x16f2: {
    nom: 'murs_case', cout: 8, sortie: [], etapes: true,
    executer: ({ vue }) => vue.mursCase(),
  },
  0x1776: {
    nom: 'copie_mur_gauche', cout: 10, sortie: [], etapes: true,
    executer: ({ vue }, m) => vue.copierMur(0xcf40, m.dx, m.cx),
  },
  0x177c: {
    nom: 'copie_mur_haut', cout: 10, sortie: [], etapes: true,
    executer: ({ vue }, m) => vue.copierMur(0xce18, m.dx, m.cx),
  },
  0x179d: {
    nom: 'source_mur_gauche', cout: 10, sortie: ['bx', 'dx'],
    executer({ vue }) { vue.sourceMur(0x447a); },
  },
  0x17a2: {
    nom: 'source_mur_haut', cout: 9, sortie: ['bx', 'dx'],
    executer({ vue }) { vue.sourceMur(0x447e); },
  },
  0x17a5: {
    nom: 'source_mur', cout: 8, sortie: ['bx', 'dx'],
    executer({ vue }, m) { vue.sourceMur(m.dx); },
  },
  0x17b9: {
    nom: 'dessine_sol_case', cout: 15, sortie: [], etapes: true,
    executer: ({ vue }) => vue.dessinerSolCase(),
  },
  0x17ea: {
    nom: 'copie_sol', cout: 15, sortie: [], etapes: true,
    executer: ({ vue }, m) => vue.copierSol(m.dx),
  },
  // Sprites des occupants et des personnages.
  0x1341: {
    nom: 'place_personnages', cout: 5, sortie: [], etapes: true,
    executer: ({ vue }) => vue.placerPersonnages(),
  },
  0x1379: {
    nom: 'place_personnage', cout: 60, sortie: [], etapes: true,
    executer: ({ vue }, m) => vue.placerPersonnage(m.di, m.si),
  },
  0x13c1: {
    nom: 'sprite_occupant', cout: 20, sortie: [], etapes: true,
    executer: ({ vue }) => vue.spriteOccupant(),
  },
  // prepare_meuble : on n'y arrive qu'en suivant sprite_occupant, le code du meuble empilé au-dessus
  // de l'adresse de retour.
  0x1411: {
    nom: 'prepare_meuble', cout: 0, sortie: [], etapes: true,
    executer: ({ vue }, m) => vue.prepareMeuble(m.pop()),
  },
  0x13f2: {
    nom: 'place_sprite_case', cout: 30, sortie: ['ax', 'bx', 'dx'],
    executer({ vue }) { vue.placerSpriteCase(); },
  },
  0x14fc: {
    nom: 'image_personnage_sprite', cout: 11, sortie: ['ax', 'bx'],
    executer({ vue }, m) { vue.imagePersonnageSprite(m.ax & 0xff); },
  },
  0x161b: {
    nom: 'adresse_case_perso', cout: 12, sortie: ['ax', 'bx', 'cx'],
    executer({ vue }, m) { vue.adresseCasePerso(m.di); },
  },
  0x1620: {
    nom: 'position_sprite_case', cout: 20, sortie: ['ax', 'bx', 'dx'],
    executer({ vue }) { vue.positionSpriteCase(); },
  },
  0x6934: {
    nom: 'rang_case_heros', cout: 15, sortie: ['ax', 'bx', 'cx', 'dx'],
    executer({ vue }, m) { vue.rangCaseHeros(m.di); },
  },
  0x5b8d: {
    nom: 'bords_zone', cout: 30, sortie: [], etapes: true,
    executer: ({ vue }) => vue.bordsZone(),
  },
  0x12ff: {
    nom: 'revele_derriere_porte', cout: 150, sortie: [], etapes: true,
    executer: ({ vue }, m) => vue.revelerDerrierePorte(m.bx),
  },
  0x0526: {
    nom: 'redessine_vue', cout: 4, sortie: [], etapes: true,
    executer: ({ vue }) => vue.redessinerVue(),
  },
  0x1825: {
    nom: 'redessine_plateau', cout: 4, sortie: [], etapes: true,
    executer: ({ vue }) => vue.redessinerPlateau(),
  },
  // ---- Désignation d'une case sur la carte (carte.js) et adresse d'un monstre (monstres.js).
  0x0cb3: {
    nom: 'mode_regarder', cout: 8, sortie: [], etapes: true, fin: 0x12aa,
    executer: ({ carte }) => carte.modeRegarder(),
  },
  0x0ce9: {
    nom: 'designe_case', cout: 12, sortie: [], etapes: true,
    executer: ({ carte }) => carte.designerCase(),
  },
  0x0e40: {
    nom: 'adresse_monstre', cout: 7, sortie: ['ax', 'bx'],
    executer({ monstres }, m) { monstres.adresseMonstre(m.ax & 0xff); },
  },
  // ---- Carte du plateau (carte.js). occupant_carte est une étiquette de murs_carte.
  0x1a50: {
    nom: 'dessine_carte', cout: 12, sortie: ['si'], etapes: true,
    executer: ({ carte }) => carte.dessinerCarte(),
  },
  0x1bb5: {
    nom: 'sol_carte', cout: 6, sortie: [], etapes: true,
    executer: ({ carte }, m) => carte.solCarte(m.bx),
  },
  0x1bca: {
    nom: 'murs_carte', cout: 15, sortie: [], etapes: true,
    executer: ({ carte }, m) => carte.mursCarte(m.bx),
  },
  0x1c61: {
    nom: 'occupant_carte', cout: 10, sortie: [], etapes: true,
    executer: ({ carte }, m) => carte.occupantCarte(m.bx),
  },
  0x1d0f: {
    nom: 'tuile_murs', cout: 3, sortie: [], etapes: true,
    executer: ({ carte }) => carte.tuileMurs(0x5148),
  },
  0x1d13: {
    nom: 'tuile_carte', cout: 12, sortie: [], etapes: true,
    executer: ({ carte }) => carte.tuileCarte(),
  },
  0x1d3e: {
    nom: 'copie_tuile_carte', cout: 10, sortie: [], etapes: true,
    executer: ({ carte }) => carte.copieTuileCarte(),
  },
  0x1d65: {
    nom: 'marque_case_vue', cout: 14, sortie: ['ax', 'dx', 'bp'],
    executer({ carte }, m) { carte.marquerCaseVue(m.bx); },
  },
  0x1d5d: {
    nom: 'marque_case_courante', cout: 16, sortie: ['ax', 'bx', 'dx', 'bp'],
    executer({ carte }) { carte.marquerCaseCourante(); },
  },
  // ---- Brume de la mort, quête 17 (monstres.js). Entrée DI : la brume (un monstre en réserve).
  ...Object.fromEntries([[0x2be2, 'brume_gauche'], [0x2bee, 'brume_haut'], [0x2bfa, 'brume_droite_haut'],
    [0x2c0a, 'brume_gauche_2'], [0x2c16, 'brume_bas'], [0x2c26, 'brume_droite']].map(([adresse, nom], direction) => [adresse, {
    nom, cout: 4, sortie: [],
    executer({ monstres }, m) { monstres.pasBrume(direction, m.di); },
  }])),
  0x2c36: {
    nom: 'brume_de_mort', cout: 60, sortie: [], etapes: true,
    executer: ({ monstres }, m) => monstres.brumeDeMort(m.di),
  },
  // ---- Monstres (monstres.js)
  0x0000: {
    nom: 'ecran_shields', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'bp'], etapes: true,
    executer: ({ demarrage }) => demarrage.ecranShields(),
  },
  0x00ed: {
    nom: 'demarrage', cout: 0, sortie: [], etapes: true, fin: [0x02bc, 0x2fcc],
    executer: ({ demarrage }) => demarrage.demarrer(),
  },
  0x0246: {
    nom: 'partie', cout: 0, sortie: ['ax'], etapes: true, fin: 0x0150,
    executer: ({ demarrage }) => demarrage.partie(),
  },
  0x30f6: {
    nom: 'lit_configuration', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'cf'], etapes: true,
    executer: ({ demarrage }) => demarrage.lireConfiguration(),
  },
  0x4e10: {
    nom: 'alloue_memoire', cout: 0, sortie: ['ax', 'bx', 'cf'], etapes: true,
    executer: ({ demarrage }) => demarrage.allouerMemoire(),
  },
  0x5070: {
    nom: 'charge_donnees', cout: 0, sortie: ['ax', 'bx', 'cx', 'si', 'di'], etapes: true,
    executer: ({ demarrage }) => demarrage.chargerDonnees(),
  },
  0x5f82: {
    nom: 'initialise_jeu', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'cf'], etapes: true,
    fin: [0x5fe3, 0x5fff, 0x6016],
    executer: ({ demarrage }) => demarrage.initialiserJeu(),
  },
  0x5292: {
    nom: 'charge_ecran_menus', cout: 0, sortie: ['ax', 'bx', 'cx', 'si', 'di'], etapes: true,
    executer: ({ ecrans }) => ecrans.chargerEcranMenus(),
  },
  0x54b1: {
    nom: 'charge_ecran_plateau', cout: 0, sortie: ['ax', 'bx', 'cx', 'si', 'di'], etapes: true,
    executer: ({ ecrans }) => ecrans.chargerEcranPlateau(),
  },
  0x5c80: {
    nom: 'charge_men', cout: 0, sortie: ['ax', 'bx', 'cx', 'dx', 'si', 'di'], etapes: true,
    executer: ({ ecrans }) => ecrans.chargerMen(),
  },
  0x5d7f: {
    nom: 'fiche_personnage', cout: 13, sortie: ['ax', 'si'],
    // Entrée AL numéro du personnage. Sortie SI sa fiche, AX = 2 × AL sur un octet.
    executer({ monstres }, m) { m.si = monstres.fichePersonnage(m.ax & 0xff); },
  },
  0x248b: {
    nom: 'case_libre', cout: 90, sortie: ['ax', 'bx', 'cx', 'si'],
    // Entrée DL x, DH y, DI monstre. Sortie AL : 0 libre, 1 personnage, 2 occupant, 3 autre zone.
    executer({ monstres }, m) { monstres.caseLibre(m.dx & 0xff, m.dx >> 8, m.di); },
  },
  0x2478: {
    nom: 'case_cible', cout: 100, sortie: ['ax', 'bx', 'cx', 'si'],
    // Comme case_libre, avec AL = FFh sur la case du personnage visé.
    executer({ monstres }, m) { monstres.caseCible(m.dx & 0xff, m.dx >> 8, m.di); },
  },
  0x245d: {
    nom: 'pas_chemin', cout: 8, sortie: ['bx', 'cf'],
    // Entrée AL, AH le pas, DX la case atteinte. Sortie CF : retenue de l'addition du pointeur.
    executer({ monstres }, m) { m.cf = monstres.pasChemin(m.ax & 0xff, m.ax >> 8, m.dx & 0xff, m.dx >> 8) ? 1 : 0; },
  },
  0x22c3: {
    nom: 'monstre_vise', cout: 40, sortie: [], etapes: true,
    // Entrée SI fiche du personnage, DI monstre.
    executer: ({ monstres }, m) => monstres.monstreVise(m.si, m.di),
  },
  // Atteinte par un saut depuis tour_monstre ou par un appel ; finit par un saut vers plateau_ciblage.
  0x24ce: {
    nom: 'monstre_avance', cout: 20, sortie: [], etapes: true,
    executer: ({ monstres }, m) => monstres.avancerMonstre(m.di),
  },
  0x2217: {
    nom: 'tour_monstre', cout: 20, sortie: [], etapes: true,
    // Entrée DI : le monstre.
    executer: ({ monstres }, m) => monstres.tourMonstre(m.di),
  },
  0x21c1: {
    nom: 'tour_morcar', cout: 20, sortie: [], etapes: true,
    executer: ({ monstres }) => monstres.tourMorcar(),
  },

  // ---- Pièges (pieges.js). Les trois sont atteintes par un saut ; un héros tué continue vers
  // mort_puis_fin_action (mort_heros, puis fin_action).
  0x2575: {
    nom: 'declenche_piege', cout: 12, sortie: [], etapes: true, fin: [0x10d2],
    executer: ({ pieges }) => pieges.declencherPiege(),
  },
  0x25bf: {
    nom: 'piege_des', cout: 12, sortie: [], etapes: true, fin: [0x10d2],
    // Entrée AL : le piège (2, 3 ou 4).
    executer: ({ pieges }, m) => pieges.piegeDes(m.ax & 0xff),
  },
  // ---- Lancement des sorts (sorts.js). sort_sur_monstre, sort_sur_heros, lance_sort et
  // sort_message sont des étiquettes à l'intérieur d'autres routines, atteintes par un saut.
  0x2c74: {
    nom: 'action_sort', cout: 12, sortie: [], etapes: true,
    executer: ({ sorts }) => sorts.actionSort(),
  },
  0x0e4e: {
    nom: 'sort_sur_monstre', cout: 12, sortie: [], etapes: true,
    // Entrée DI : la fiche du lanceur.
    executer: ({ sorts }) => sorts.sortSurMonstre(),
  },
  0x0e79: {
    nom: 'sort_sur_heros', cout: 4, sortie: [], etapes: true,
    // Entrée AL : le type du personnage visé.
    executer: ({ sorts }, m) => sorts.sortSurHeros(m.ax & 0xff),
  },
  0x0e7f: {
    nom: 'lance_sort', cout: 12, sortie: [], etapes: true,
    // Entrée DS:3FCA : le personnage visé (0 à 4), 5 monstre (SI la cible), 6 case vide.
    executer: ({ sorts }) => sorts.lancerSort(),
  },
  0x0f6d: {
    nom: 'sort_message', cout: 3, sortie: [], etapes: true,
    // Entrée BX : le message.
    executer: ({ sorts }, m) => sorts.sortMessage(m.bx),
  },
  0x102d: {
    nom: 'sort_genie_revele', cout: 10, sortie: [], etapes: true, fin: 0x0cbb,
    // Entrée DS:3FD0 : la case désignée (grille des occupants).
    executer: ({ sorts }) => sorts.sortGenieRevele(),
  },
  // ---- Choix des sorts au départ (sorts.js), après le choix des héros.
  0x7f74: {
    nom: 'attribue_sorts', cout: 20, sortie: [], etapes: true,
    executer: ({ sorts }) => sorts.attribuerSorts(),
  },
  0x7fd1: {
    nom: 'choix_elements', cout: 15, sortie: [], etapes: true,
    // Finit par un saut vers choisit_element (0x802A), qu'elle appelle aussi : pas de champ fin.
    executer: ({ sorts }) => sorts.choisirElements(),
  },
  0x802a: {
    nom: 'choisit_element', cout: 10, sortie: [], etapes: true, fin: 0x3954,
    // Entrée SI : le message (« ... CHOISIS TES SORTS »).
    executer: ({ sorts }, m) => sorts.choisirElement(m.si),
  },
  0x2d84: {
    nom: 'retire_sort', cout: 20, sortie: ['ax', 'bx'],
    // Entrée DI : la fiche du lanceur.
    executer({ sorts }, m) { sorts.retirerSort(m.di); },
  },
  // ---- Effets des sorts (sorts.js). Atteints par jmp [effet_sort_choisi] (AL héros visé ou 5,
  // SI cible) ; finissent par un saut vers sort_message, mort_puis_fin_action ou sort_genie_revele.
  // Pas de champ fin : ces adresses sont à l'intérieur d'autres routines, que le code généré
  // atteint sans repasser par la table ; la comparaison va jusqu'au retour, après fin_action.
  ...[
    [0x101c, 'sort_brume', 'sortBrume'], [0x0f06, 'sort_guerison', 'sortGuerison'], [0x0fe1, 'sort_sommeil', 'sortSommeil'],
    [0x0f45, 'sort_tempete', 'sortTempete'], [0x0f27, 'sort_vent', 'sortVent'], [0x1026, 'sort_genie', 'sortGenie'],
    [0x0f31, 'sort_courage', 'sortCourage'], [0x0f76, 'sort_boule_feu', 'sortBouleFeu'], [0x0fbc, 'sort_feu_colere', 'sortFeuColere'],
    [0x10b3, 'sort_traverse_roche', 'sortTraverseRoche'], [0x0f3b, 'sort_peau_pierre', 'sortPeauPierre'],
  ].reduce((table, [adresse, nom, methode]) => Object.assign(table, {
    [adresse]: {
      nom, cout: 15, sortie: ['bx'], etapes: true,
      executer: ({ sorts }, m) => {
        const effet = sorts[methode](m.si);
        return effet && typeof effet.next === 'function' ? effet : (function* () { return effet; }());
      },
    },
  }), {}),
  // ---- Événements scriptés de fouille (evenements-fouille.js). Appelés par la table
  // evenements_fouille avec DI = la fiche ; potion_or_message_b reçoit aussi DX (or) et SI (message).
  ...Object.fromEntries(EVENEMENTS_FOUILLE.map(([adresse, nom, methode]) => [adresse, {
    nom, cout: 10, sortie: [], etapes: true,
    executer: ({ evenementsFouille }, m) => {
      const effet = nom === 'potion_or_message_b'
        ? evenementsFouille.potionPuisOrB(m.di, m.dx, m.si)
        : evenementsFouille[methode](m.di);
      return effet && typeof effet.next === 'function' ? effet : (function* () { return effet; }());
    },
  }])),

  // ---- Événements de quête (evenements.js)
  0x06b4: {
    nom: 'quete_continue', cout: 9, sortie: ['ax', 'zf', 'cf'],
    // Sortie AL, et les drapeaux de la dernière comparaison (un appelant teste ZF).
    executer({ evenements }) { evenements.queteContinue(); },
  },
  0x18be: {
    nom: 'fin_labyrinthe', cout: 10, sortie: [], etapes: true,
    executer: ({ evenements }) => evenements.finLabyrinthe(),
  },
  0x18df: {
    nom: 'fin_karlen', cout: 10, sortie: [], etapes: true,
    executer: ({ evenements }) => evenements.finKarlen(),
  },
  0x18f1: {
    nom: 'fin_ragnar', cout: 10, sortie: [], etapes: true,
    executer: ({ evenements }) => evenements.finRagnar(),
  },
  0x1912: {
    nom: 'fin_or_faux', cout: 10, sortie: [], etapes: true,
    executer: ({ evenements }) => evenements.finOrFaux(),
  },
  0x192a: {
    nom: 'fin_or_prince', cout: 10, sortie: [], etapes: true,
    executer: ({ evenements }) => evenements.finOrPrince(),
  },
  0x1a04: {
    nom: 'fin_course', cout: 10, sortie: [], etapes: true,
    executer: ({ evenements }) => evenements.finCourse(),
  },
  0x1a0f: {
    nom: 'fin_balur', cout: 10, sortie: [], etapes: true,
    executer: ({ evenements }) => evenements.finBalur(),
  },
  0x1a3a: {
    nom: 'apres_sortie', cout: 10, sortie: [], etapes: true,
    executer: ({ evenements }) => evenements.apresSortie(),
  },
  0x1a35: {
    nom: 'message_puis_sortie', cout: 10, sortie: [], etapes: true,
    // Entrée SI : le message.
    executer: ({ evenements }, m) => evenements.messagePuisSortie(m.si),
  },
  0x19c2: {
    nom: 'case_prise_heros', cout: 25, sortie: ['si', 'cx'],
    // Entrée DI : la fiche du héros, AL = x (AH = y, non comparé). Sortie CF = 1 si prise.
    executer({ evenements }, m) { evenements.colonnePriseHeros(m.di, m.ax & 0xff); },
  },
  0x1514: {
    nom: 'revele_zone', cout: 106, sortie: ['ax', 'bx', 'cx', 'dx'],
    // Entrée AL = zone, BP = 1 sans événement. Sortie BX = case du coin de la zone (grille des zones).
    executer({ evenements }, m) { evenements.reveleZone(m.ax & 0xff, m.bp); },
  },
  0x1602: {
    nom: 'adresse_case', cout: 11, sortie: ['ax', 'bx', 'cx'],
    // Entrée CL = x, CH = y. Sortie BX = adresse dans la grille des zones, AL = zone.
    executer({ evenements }, m) { evenements.adresseCase(m.cx & 0xff, m.cx >> 8); },
  },
  0x26eb: {
    nom: 'pose_bit_heros', cout: 12, sortie: ['ax', 'cx'],
    // Entrée BX : l'octet où poser le bit du héros heros_courant.
    executer({ evenements }, m) { evenements.poserBitHeros(m.bx); },
  },
  0x26e8: {
    nom: 'heros_absent', cout: 14, sortie: ['ax', 'bx', 'cx'],
    executer({ evenements }) { evenements.herosAbsent(); },
  },
  0x26e2: {
    nom: 'heros_hors_quete', cout: 28, sortie: ['ax', 'bx', 'cx'],
    executer({ evenements }) { evenements.herosHorsQuete(); },
  },
  0x10d8: {
    nom: 'mort_heros', cout: 30, sortie: [], etapes: true,
    // Entrée SI : la fiche du héros. Finit par un saut vers pause_250.
    executer: ({ evenements }, m) => evenements.mortHeros(m.si),
  },
  0x1124: {
    nom: 'pause_250', cout: 2, sortie: [], etapes: true,
    executer: ({ evenements }) => evenements.pause250(),
  },
  0x665b: {
    nom: 'affiche_et_pause', cout: 2, sortie: [], etapes: true,
    executer: ({ evenements }) => evenements.afficherEtPause(),
  },
  0x665e: {
    nom: 'pause_150', cout: 2, sortie: [], etapes: true,
    executer: ({ evenements }) => evenements.pause150(),
  },
  0x184e: {
    nom: 'fin_quete', cout: 20, sortie: [], etapes: true,
    executer: ({ evenements }) => evenements.finQuete(),
  },
  0x0480: {
    nom: 'evenements_quete', cout: 15, sortie: [], etapes: true,
    executer: ({ evenements }) => evenements.evenementsQuete(),
  },
  0x06d6: {
    nom: 'evenements_tour', cout: 15, sortie: [], etapes: true,
    executer: ({ evenements }) => evenements.evenementsTour(),
  },
  0x06d0: {
    nom: 'evenements_et_piege', cout: 3, sortie: [], etapes: true,
    executer: ({ evenements }) => evenements.evenementsEtPiege(),
  },
  0x26af: {
    nom: 'trois_des_un_point', cout: 150, sortie: [], etapes: true, fin: [0x10d2],
    // Entrée BX : la case de l'éboulis (grille des occupants), SI : la fiche du héros.
    executer: ({ pieges }, m) => pieges.troisDesUnPoint(m.bx, m.si),
  },
};

// Remplace, dans la table des routines générées, l'entrée de chaque routine réécrite.
// Les adresses intérieures gardent le code généré : on n'y arrive jamais, la routine
// lisible remplaçant la routine entière.
export function brancherRoutines(table, routines = ROUTINES_QUEST) {
  let jeu = null;
  const jeuDe = (m) => {
    if (!jeu || jeu.machine !== m) jeu = creerJeu(m);
    return jeu;
  };
  table[RETOUR_LISIBLE] = (m) => reprendre(m);
  for (const [adresse, routine] of Object.entries(routines)) {
    table[Number(adresse)] = routine.etapes
      ? (m) => commencer(m, routine, routine.executer(jeuDe(m), m))
      : (m) => {
        routine.executer(jeuDe(m), m);
        compter(m, routine.cout);
        return m.pop();
      };
  }
  return table;
}

function compter(m, instructions) {
  m.t += instructions;
  m.pas -= instructions;
}

// m.lisibles : routines par étapes en cours, de la plus ancienne à la plus récente.
function commencer(m, routine, etapes) {
  m.lisibles ||= [];
  // Une routine dont la pile a été abandonnée (le programme est reparti plus haut sans revenir)
  // ne reprendra jamais : on l'oublie.
  while (m.lisibles.length && m.lisibles.at(-1).sp <= m.sp) m.lisibles.pop();
  m.lisibles.push({ routine, etapes, sp: m.sp });
  return reprendre(m);
}

function reprendre(m) {
  const enCours = m.lisibles.at(-1);
  compter(m, enCours.routine.cout);
  const { value: adresse, done } = enCours.etapes.next();
  if (adresse === PAUSE) return RETOUR_LISIBLE;   // fin de tranche : la machine reprendra ici
  if (!done) {
    m.push(RETOUR_LISIBLE);       // la routine appelée reviendra ici
    return adresse;
  }
  m.lisibles.pop();
  return adresse === undefined ? m.pop() : adresse;   // ret, ou saut final
}

export function creerJeu(machine) {
  const donnees = new Donnees(machine);
  const jeu = { machine, donnees, hasard: new Hasard(donnees) };
  jeu.combat = new Combat(jeu);
  jeu.deplacement = new Deplacement(jeu);
  jeu.tour = new Tour(jeu);
  jeu.inventaire = new Inventaire(jeu);
  jeu.fouilles = new Fouilles(jeu);
  jeu.ligneDeVue = new LigneDeVue(jeu);
  jeu.monstres = new Monstres(jeu);
  jeu.pieges = new Pieges(jeu);
  jeu.sorts = new Sorts(jeu);
  jeu.carte = new Carte(jeu);
  jeu.vue = new Vue(jeu);
  jeu.sprites = new Sprites(jeu);
  jeu.panneau = new Panneau(jeu);
  jeu.boiteMessage = new BoiteMessage(jeu);
  jeu.ecrans = new Ecrans(jeu);
  jeu.quete = new Quete(jeu);
  jeu.texte = new Texte(jeu);
  jeu.tampon = new Tampon(jeu);
  jeu.curseur = new Curseur(jeu);
  jeu.attentes = new Attentes(jeu);
  jeu.commandes = new Commandes(jeu);
  jeu.fichiers = new Fichiers(jeu);
  jeu.son = new Son(jeu);
  jeu.demarrage = new Demarrage(jeu);
  jeu.decompression = new Decompression(jeu);
  jeu.evenements = new Evenements(jeu);
  jeu.evenementsFouille = new EvenementsFouille(jeu);
  return jeu;
}
