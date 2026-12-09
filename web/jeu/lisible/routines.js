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
  0x3613: {
    nom: 'hasard', cout: 17, sortie: ['ax'],
    // Entrée BL = max. Sortie AL = 1 à max, AH = AL - 1.
    executer({ hasard }, m) {
      const resultat = hasard.tirer(m.bx & 0xff);
      m.ax = ((resultat - 1) << 8) | resultat;
    },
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
  0x92c8: {
    nom: 'utilise_objet', cout: 20, sortie: [], etapes: true, fin: [0x90e7, 0x91e2, 0x8f5d],
    executer: ({ inventaire }, m) => inventaire.utiliserObjet(m.bx),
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
    nom: 'vue_alignee', cout: 20, sortie: [], etapes: true,
    executer: ({ ligneDeVue }) => ligneDeVue.vueAlignee(),
  },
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

  // ---- Monstres (monstres.js)
  0x5d7f: {
    nom: 'fiche_personnage', cout: 14, sortie: ['ax', 'si'],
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
  jeu.evenements = new Evenements(jeu);
  jeu.evenementsFouille = new EvenementsFouille(jeu);
  return jeu;
}
