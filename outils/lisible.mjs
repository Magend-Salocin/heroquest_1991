// Compare chaque routine réécrite (web/jeu/lisible/) à sa version générée (quest.gen.js).
//   node lisible.mjs [cas par routine, 300 par défaut] [nom de routine...]
// Le jeu est d'abord mené jusqu'au plateau de la 1re quête (images chargées, segments réservés).
// Puis, pour chaque cas : registres et variables du jeu tirés au hasard (fiches, monstres,
// graine...), et la routine générée et la routine lisible partent du même état. On compare toute
// la mémoire (données, écran, images), sauf la pile, et les registres de sortie déclarés (champ
// sortie de routines.js). Les boîtes de message sont fermées par des clics simulés.
// Affiche aussi le nombre moyen d'instructions de la version générée.

import { machine, avancer } from './essai.mjs';
import { ROUTINES_QUEST, brancherRoutines } from '../web/jeu/lisible/routines.js';

const [casDemandes = '300', ...noms] = process.argv.slice(2);
const CAS = Number(casDemandes);
const RETOUR = 0xfffe;                       // adresse de retour fictive : fin de la routine
const DS = 0x1000 + 0x97c;                   // segment de données relogé
const PILE = 0x9000;                         // pile hors des données : ses restes ne comptent pas
const REGISTRES = ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'bp'];
const IMMOBILE_MAX = 1e6;                     // passages sans que le temps avance : cas arrêté (« bloqué »)
const LIMITE = 300e6;                        // instructions au plus par cas (100 s de jeu)
const LECTURES_PAR_CLIC = 40;                // les boutons changent d'état toutes les 40 lectures de la souris
// TEMOIN=e0e : compte les cas où cet octet de DS change (pour vérifier qu'un chemin rare est couvert).
const TEMOIN = process.env.TEMOIN ? parseInt(process.env.TEMOIN, 16) : null;
// Routines qui attendent un clic gauche (sinon le cas dure jusqu'à LIMITE).
const CLIC_GAUCHE = new Set(['tirage_deplacement', 'tour_personnage', 'action_sort']);
// Routines qui lisent la zone sous le curseur : le curseur est placé sur une zone du panneau
// (ou ailleurs, une fois sur trois).
const CURSEUR_SUR_LES_ZONES = new Set(['zone_panneau', 'clic_tour', 'commandes_tour']);
const SPRITES_HEROS = [0x4bc6, 0x4bdd, 0x4bf4, 0x4c0b, 0x4cf1];
// Registres d'entrée propres à une routine (tirés dans preparerCas, mêmes dans les deux versions).
const octetDS = (cas, offset, valeur) => { cas.memoire[DS * 16 + offset] = valeur; };
const lireOctetDS = (cas, offset) => cas.memoire[DS * 16 + offset];
// Un monstre existant sur une des 30 premières cases vues depuis le coin de la zone (DS:3FE0),
// devenu squelette, zombi ou momie, et le héros courant dans la zone de cette case.
const placerMortVivant = (cas) => {
  const caseZones = 0x546f + lireOctetDS(cas, 0x3fe1) * 26 + lireOctetDS(cas, 0x3fe0) + lireOctetDS(cas, 0x49d6 + alea(30));
  const numero = 1 + alea(6);                               // monstres de la 1re quête
  octetDS(cas, caseZones + 0x400, numero);
  octetDS(cas, 0x4d4a + 10 * (numero - 1) + 8, 4 + alea(3));
  const fiche = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
  octetDS(cas, fiche + 3, lireOctetDS(cas, caseZones) & 0x3f);
  return numero;
};
// Portes secrètes (bit 0x08, à gauche ou en haut, parfois déjà révélées) et pièges (fosse cachée,
// chute de pierre, lance) semés sur les cases du plateau.
const semerPortesEtPieges = (cas) => {
  for (let n = 0; n < 80; n++) {
    const index = alea(494);
    octetDS(cas, 0x566f + index, lireOctetDS(cas, 0x566f + index) | 0x08 | (alea(2) ? 0x10 : 0x20) | (alea(5) === 0 ? 0x04 : 0));
  }
  for (let n = 0; n < 40; n++) {
    const index = alea(494);
    if (lireOctetDS(cas, 0x546f + index) & 0x3f) octetDS(cas, 0x586f + index, [0x32, 0x34, 0x36][alea(3)]);
  }
};
// Sortie d'un héros par l'escalier : héros qui joue (sa fiche courante), drapeaux des primes, objets
// de quête portés, héros déjà sortis, coffres ramassés (4e quête), autres héros en colonne 3 ou 4,
// quête finie ou non ; le curseur sur le premier ou le second bouton des questions.
const preparerFinQuete = (cas) => {
  const joueur = alea(5);
  const fiche = 0x4663 + 26 * joueur;
  octetDS(cas, 0x3fa7, joueur);
  octetDS(cas, 0x4637, fiche & 0xff); octetDS(cas, 0x4638, fiche >> 8);
  octetDS(cas, 0x3fbf, alea(4));
  octetDS(cas, 0x3fc0, [0xff, joueur, alea(4)][alea(3)]);
  octetDS(cas, 0x3fbd, alea(3));
  octetDS(cas, 0x3fbe, alea(2) ? 3 : alea(3));
  octetDS(cas, fiche + 0x0f, alea(4) ? [0x20, 0x40, 0x60, 0][alea(4)] : alea(256));
  octetDS(cas, 0x3fc6, alea(2) ? 0x0f : alea(16));
  for (let n = 0; n < 4; n++) if (alea(2)) octetDS(cas, 0x4663 + 26 * n + 1, 3 + alea(2));
  cas.etat.si = [0xdc, 0xce, 0x92][alea(3)];
  cas.souris = alea(2) ? { x: 60, y: 92 } : { x: 60, y: 100 };
};
// Ligne de vue : position du héros courant, cases autour, case visée, obstacles.
const heroCoord = (cas) => {
  const fiche = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
  return [lireOctetDS(cas, fiche + 1), lireOctetDS(cas, fiche + 2)];
};
const autourDuHeros = (cas) => {
  const [hx, hy] = heroCoord(cas);
  const borne = (v, max) => Math.max(0, Math.min(max - 1, v));
  return [borne(hx - 6 + alea(13), 26), borne(hy - 6 + alea(13), 19)];
};
const caseVisee = (cas) => {
  const [hx, hy] = heroCoord(cas);
  const [x, y] = alea(3) === 0 ? [hx, hy + (alea(2) ? 3 : -3)] : alea(3) === 0 ? [hx - 3, hy - 3] : autourDuHeros(cas);
  return ((x & 0xff) << 8) | (y & 0xff);
};
const placerCibleVisee = (cas) => {
  const cible = lireOctetDS(cas, 0x3fd4) | (lireOctetDS(cas, 0x3fd5) << 8);
  const visee = caseVisee(cas);
  octetDS(cas, cible + 1, visee >> 8);
  octetDS(cas, cible + 2, visee & 0xff);
};
const semerObstacles = (cas) => {
  for (let n = 0; n < 12; n++) {
    const [x, y] = autourDuHeros(cas);
    octetDS(cas, 0x586f + y * 26 + x, [0x4b, 0x54, 0x57, 0x5c, 2 + alea(30), 0x31, 0x33][alea(7)]);
  }
};
// Un monstre posé près du héros courant, dans sa zone quand c'est possible, réveillé le plus souvent ;
// personnage visé (DS:3FBC) au hasard, obstacles semés. Rend l'adresse du monstre.
const monstrePres = (cas) => {
  if (alea(3) === 0) semerObstacles(cas);
  const numero = 1 + alea(6);
  const monstre = 0x4d4a + 10 * (numero - 1);
  const fiche = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
  const [hx, hy] = heroCoord(cas);
  const zone = lireOctetDS(cas, 0x546f + hy * 26 + hx) & 0x3f;
  octetDS(cas, fiche + 3, zone);                                   // la fiche dans la zone de sa case
  // Une case libre de la même zone, à 4 cases au plus (sinon une case quelconque autour).
  const proches = [];
  for (let y = Math.max(0, hy - 4); y <= Math.min(18, hy + 4); y++) {
    for (let x = Math.max(0, hx - 4); x <= Math.min(25, hx + 4); x++) {
      const index = y * 26 + x;
      if ((x !== hx || y !== hy) && (lireOctetDS(cas, 0x546f + index) & 0x3f) === zone && lireOctetDS(cas, 0x586f + index) === 0) proches.push([x, y]);
    }
  }
  const [x, y] = proches.length && alea(4) ? proches[alea(proches.length)] : autourDuHeros(cas);
  octetDS(cas, monstre, 1);
  octetDS(cas, monstre + 1, x); octetDS(cas, monstre + 2, y);
  octetDS(cas, monstre + 3, alea(6) ? zone : lireOctetDS(cas, 0x546f + y * 26 + x) & 0x3f);
  octetDS(cas, monstre + 6, [1, 1, 1, 3, 5, 0][alea(6)]);
  octetDS(cas, 0x586f + y * 26 + x, numero);
  octetDS(cas, 0x3fbc, alea(5));
  if (alea(6) === 0) octetDS(cas, fiche + 0x18, lireOctetDS(cas, fiche + 0x18) | 1);   // voile de brume
  else octetDS(cas, fiche + 0x18, lireOctetDS(cas, fiche + 0x18) & 0xfe);
  return monstre;
};
// Effet d'un sort : cible héros (0 à 4, sa fiche dans SI) ou monstre (5, la cible DS:3FD4),
// parfois 6 (génie sans cible) ; points de corps de 0 à 4 ; lanceur enchanteur ou non, a bougé ou non.
const preparerSort = (cas) => {
  const vise = alea(8) === 0 ? 6 : alea(6);
  octetDS(cas, 0x3fca, vise);
  cas.etat.ax = vise;
  const cible = lireOctetDS(cas, 0x3fd4) | (lireOctetDS(cas, 0x3fd5) << 8);
  const fiche = 0x4663 + 26 * (vise < 5 ? vise : 0);
  cas.etat.si = vise === 5 ? cible : fiche;
  octetDS(cas, fiche, 1);
  octetDS(cas, fiche + 6, alea(5));
  octetDS(cas, 0x3fa7, alea(4));
  octetDS(cas, 0x3f9b, alea(4));
  cas.etat.di = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
};
// Lancement d'un sort : lanceur elfe ou enchanteur (fiche courante), sort 1 à 13, sorts connus au
// hasard ; cible héros (parfois le lanceur), monstre posé près de lui ou case vide ; case désignée
// sur la cible, dans la même pièce que le lanceur une fois sur trois ; obstacles semés.
const preparerLancement = (cas) => {
  const lanceur = 2 + alea(2);
  const fiche = 0x4663 + 26 * lanceur;
  octetDS(cas, 0x4637, fiche & 0xff); octetDS(cas, 0x4638, fiche >> 8);
  octetDS(cas, 0x3fa7, lanceur);
  octetDS(cas, fiche, 1);
  octetDS(cas, fiche + 0x19, lanceur);
  octetDS(cas, fiche + 0x16, 1 + alea(13));
  octetDS(cas, fiche + 0x0b, alea(64)); octetDS(cas, fiche + 0x0c, alea(64));
  const monstre = monstrePres(cas);
  octetDS(cas, 0x3fd4, monstre & 0xff); octetDS(cas, 0x3fd5, monstre >> 8);
  const vise = alea(6) === 0 ? lanceur : alea(8) === 0 ? 6 : alea(6);
  octetDS(cas, 0x3fca, vise);
  const cible = vise === 5 ? monstre : 0x4663 + 26 * (vise < 5 ? vise : 0);
  if (vise < 5) {
    octetDS(cas, cible, 1);
    octetDS(cas, cible + 6, alea(5));
    const [x, y] = autourDuHeros(cas);
    if (vise !== lanceur) { octetDS(cas, cible + 1, x); octetDS(cas, cible + 2, y); }
  }
  cas.etat.si = cible;
  cas.etat.di = fiche;
  const [cx, cy] = [lireOctetDS(cas, cible + 1), lireOctetDS(cas, cible + 2)];
  const caseCible = cy * 26 + cx;
  octetDS(cas, 0x3fd0, (0x586f + caseCible) & 0xff); octetDS(cas, 0x3fd1, (0x586f + caseCible) >> 8);
  if (alea(3) === 0) {                                    // même pièce
    const piece = 0x15 + alea(20);
    const [hx, hy] = heroCoord(cas);
    octetDS(cas, 0x546f + hy * 26 + hx, piece);
    octetDS(cas, 0x546f + caseCible, piece);
  }
  octetDS(cas, 0x3f9b, alea(4));
};
// Événement scripté de fouille : DI la fiche courante, points de corps de 0 à 3, objet porté ou
// non, coffres et clés déjà ramassés, zones déjà fouillées, héros sur les cases du trône de Melar.
const preparerEvenementFouille = (cas) => {
  const fiche = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
  cas.etat.di = fiche;
  cas.etat.dx = alea(300);
  cas.etat.si = [0x9a, 0x22e, 0xa4][alea(3)];
  octetDS(cas, fiche + 6, alea(4));
  octetDS(cas, fiche + 0x0f, alea(2) ? 0x40 : 0);
  octetDS(cas, fiche + 0x10, alea(16));
  octetDS(cas, 0x3fa7, (fiche - 0x4663) / 26 + (alea(4) === 0 ? 3 : 0) & 3);
  octetDS(cas, 0x3fbe, alea(4));
  octetDS(cas, 0x3fe8, alea(5));
  for (const zone of [0x21, 0x25, 0x26, 0x27]) octetDS(cas, 0x4b9b + zone, alea(2) ? 0xff : 0);
  if (alea(3) === 0) { octetDS(cas, fiche + 4, 0xeb); octetDS(cas, fiche + 5, 0x56); }
  if (alea(4) === 0) { const autre = 0x4663 + 26 * alea(4); octetDS(cas, autre + 4, 0xb7); octetDS(cas, autre + 5, 0x56); }
};
const preparerEvenements = (cas, quetes) => {
  octetDS(cas, 0x3f92, quetes[alea(quetes.length)]);
  const valeurs = [0, 1, 2, 0x80, 0x81, 0x82, 0xff];
  octetDS(cas, 0x3fbf, valeurs[alea(valeurs.length)]);
  octetDS(cas, 0x3fc0, valeurs[alea(valeurs.length)]);
  octetDS(cas, 0x3fc1, alea(16));
  octetDS(cas, 0x3fc3, alea(3) === 0 ? 1 : 0);
  octetDS(cas, 0x3fa7, alea(4));
  const message = alea(3) === 0 ? 0x94 : 0;
  octetDS(cas, 0x3fea, message); octetDS(cas, 0x3feb, 0);
};
const preparerPiege = (cas, piege) => {
  octetDS(cas, 0x3fc2, piege);
  const sprite = lireOctetDS(cas, 0x4639) | (lireOctetDS(cas, 0x463a) << 8);
  octetDS(cas, sprite, alea(5) === 0 ? 2 : 0);
  const quete = [0, 0, 4, 0x0b][alea(4)];
  octetDS(cas, 0x3f92, quete);
  const fiche = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
  octetDS(cas, fiche + 6, 1 + alea(3));
  octetDS(cas, fiche + 0x13, alea(2) ? 0x02 : 0);
  octetDS(cas, 0x3fa7, (fiche - 0x4663) / 26);
  octetDS(cas, 0x3fc5, alea(2) ? 0x0e : alea(16));
  const index = alea(494);
  octetDS(cas, 0x3fec, index & 0xff); octetDS(cas, 0x3fed, index >> 8);
  if (alea(2)) {                                                    // un autre héros sous le rocher
    const [x, y] = quete === 0x0b ? [0, 0] : [25, 7];
    const autre = 0x4663 + 26 * ((((fiche - 0x4663) / 26) + 1 + alea(3)) % 4);
    octetDS(cas, autre, 1); octetDS(cas, autre + 1, x); octetDS(cas, autre + 2, y);
    octetDS(cas, autre + 6, 1 + alea(3));
  }
};
// Pioche des trésors : les 25 cartes mélangées, puis FFh ; carte_tresor (DS:4655) sur le FFh.
// Une fois sur quatre, des cartes sont déjà sorties du jeu ; celles qui sont toujours remises sous
// la pioche (or, arbalète, monstres) restent : sans carte d'or, une pioche de monstres errants
// sans case libre ferait tourner la fouille sans fin, dans l'original comme ici.
const melangerPioche = (cas) => {
  const remises = (c) => c <= 8 || c >= 17;
  const cartes = [...Array(25).keys()].filter((c) => remises(c) || alea(4) !== 0);
  for (let n = cartes.length - 1; n > 0; n--) { const k = alea(n + 1); [cartes[n], cartes[k]] = [cartes[k], cartes[n]]; }
  const nombre = cartes.length;
  for (let n = 0; n < 26; n++) octetDS(cas, 0x463b + n, n < nombre ? cartes[n] : 0xff);
  octetDS(cas, 0x4655, (0x463b + nombre) & 0xff);
  octetDS(cas, 0x4656, (0x463b + nombre) >> 8);
};
// Bouton gauche enfoncé (DS:3992 bit 0x10), pas de piège ni de pas en file la plupart du temps.
const clicEnCours = (cas) => {
  octetDS(cas, 0x3992, alea(4) ? 0x10 : alea(256));
  if (alea(4)) { octetDS(cas, 0x3fc8, 0); octetDS(cas, 0x3fc2, 0); }
};
const ENTREES = {
  clic_tour: clicEnCours,
  commandes_tour: clicEnCours,
  fin_tour: (cas) => {
    if (alea(4)) { octetDS(cas, 0x3fc8, 0); octetDS(cas, 0x3fc2, 0); }
  },
  // Page d'objets : BX zone cliquée (2 à 24), 12 objets au hasard (numéro × 2, bit 0x80 en
  // service, FFFFh vide), personnage courant (4 : Sir Ragnar), icône d'attaque allumée ou non.
  // Une fois sur deux, un mort-vivant sur une des 30 premières cases vues, dans la zone du héros
  // (eau bénite).
  utilise_objet: (cas) => {
    cas.etat.bx = 2 * (1 + alea(12));
    for (let n = 0; n < 12; n++) {
      const objet = alea(4) === 0 ? 0xffff : (2 * alea(36)) | (alea(3) === 0 ? 0x80 : 0);
      octetDS(cas, 0xad6a + 2 * n, objet & 0xff);
      octetDS(cas, 0xad6b + 2 * n, objet >> 8);
    }
    octetDS(cas, 0x3fa7, alea(5) === 0 ? 4 : alea(4));
    octetDS(cas, 0x4289, alea(2) ? 0x0b : 1);
    if (alea(2)) placerMortVivant(cas);
  },
  // Fouille du trésor : DI fiche courante, icône enfoncée trois fois sur quatre, personnage courant
  // (4 : Sir Ragnar), pioche mélangée au hasard, événement de la zone du héros (0 surtout : une carte).
  fouille_tresor: (cas) => {
    const fiche = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
    cas.etat.di = fiche;
    octetDS(cas, 0x42f5, alea(4) ? 0x1c : 0x0b);
    octetDS(cas, 0x3fa7, alea(6) === 0 ? 4 : (fiche - 0x4663) / 26);
    melangerPioche(cas);
    for (let zone = 0; zone < 43; zone++) {
      const tirage = alea(8);
      octetDS(cas, 0x4b70 + zone, tirage < 5 ? 0 : tirage === 5 ? 0xff : 1 + alea(30));
    }
    if (alea(3) === 0) octetDS(cas, fiche + 6, 1 + alea(2));       // héros à 1 ou 2 points : l'arbalète peut tuer
    // Un monstre dans la zone du héros ; à cause du bogue de monstre_actif_case, c'est l'octet +6 du
    // monstre précédent qui compte : on le rend actif une fois sur deux.
    if (alea(3) === 0) {
      const numero = placerMortVivant(cas);
      if (numero > 1 && alea(2)) octetDS(cas, 0x4d4a + 10 * (numero - 2) + 6, 4);
    }
  },
  // Fouille des portes et des pièges : DI fiche, icône enfoncée, zones déjà cherchées ou à
  // événement, zone_heros quelconque (lue avant d'être recalculée), piège déjà trouvé une fois
  // sur quatre (DS:37EB = 1), portes secrètes et pièges semés sur le plateau.
  fouille_portes: (cas) => {
    const fiche = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
    cas.etat.di = fiche;
    octetDS(cas, 0x42ad, alea(4) ? 0x1c : 0x0b);
    octetDS(cas, 0x3fa7, alea(6) === 0 ? 4 : (fiche - 0x4663) / 26);
    for (let zone = 0; zone < 43; zone++) {
      const tirage = alea(8);
      octetDS(cas, 0x4b9b + zone, tirage < 5 ? 0 : tirage === 5 ? 0xff : 1 + alea(30));
    }
    octetDS(cas, 0x3f94, alea(43));
    octetDS(cas, 0x37eb, alea(4) === 0 ? 1 : 0x34);
    octetDS(cas, 0x37ec, 0);
    semerPortesEtPieges(cas);
  },
  cherche_portes_pieges: (cas) => semerPortesEtPieges(cas),
  fouille_case: (cas) => {
    semerPortesEtPieges(cas);
    cas.etat.bx = 0x546f + 27 + alea(494 - 54);           // pas au bord : les voisines existent
    if (alea(2)) octetDS(cas, cas.etat.bx + 0x200, 0x08 | (alea(2) ? 0x10 : 0x20));
    if (alea(2)) octetDS(cas, cas.etat.bx + 0x400, [0x32, 0x34, 0x36][alea(3)]);
  },
  ouvre_porte_secrete: (cas) => { cas.etat.bx = 0x566f + alea(494); },
  // Ligne de vue : une case visée près du héros (souvent dans l'axe ou en diagonale), des meubles
  // et des personnages semés autour.
  ligne_de_vue: (cas) => { semerObstacles(cas); cas.etat.bx = caseVisee(cas); },
  vue_cible: (cas) => { semerObstacles(cas); placerCibleVisee(cas); },
  tir_ligne_libre: (cas) => { semerObstacles(cas); placerCibleVisee(cas); },
  case_coupe_vue: (cas) => {
    semerObstacles(cas);
    const [x, y] = autourDuHeros(cas);
    octetDS(cas, 0x3fa5, x); octetDS(cas, 0x3fa6, y);
    octetDS(cas, 0x37e9, alea(2)); octetDS(cas, 0x37ea, 0);
    octetDS(cas, 0x37eb, alea(4));
  },
  index_case: (cas) => { cas.etat.dx = (alea(19) << 8) | alea(26); },
  personnage_en_dx: (cas) => { cas.etat.dx = (alea(2) ? heroCoord(cas) : [alea(26), alea(19)]).reduce((x, y) => (y << 8) | x); },
  // Monstres : un monstre réveillé (ou endormi, ou qui passe son tour) près du héros courant, dans
  // sa zone, des obstacles autour ; le personnage visé tiré au hasard.
  fiche_personnage: (cas) => { cas.etat.ax = alea(5); },
  case_libre: (cas) => { const n = monstrePres(cas); cas.etat.di = n; cas.etat.dx = caseVisee(cas) >> 8 | (caseVisee(cas) & 0xff) << 8; },
  case_cible: (cas) => { const n = monstrePres(cas); cas.etat.di = n; const [hx, hy] = heroCoord(cas); cas.etat.dx = alea(2) ? (hy << 8) | hx : (caseVisee(cas) & 0xff) << 8 | caseVisee(cas) >> 8; },
  pas_chemin: (cas) => { octetDS(cas, 0x40ca, 0xa2 + 2 * alea(10)); octetDS(cas, 0x40cb, 0x40); cas.etat.ax = alea(0x10000); cas.etat.dx = alea(0x10000); },
  monstre_vise: (cas) => { cas.etat.di = monstrePres(cas); cas.etat.si = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8); },
  tour_monstre: (cas) => { cas.etat.di = monstrePres(cas); },
  tour_morcar: (cas) => { monstrePres(cas); },
  // Pièges : piège en cours (1 à 4), sprite au repos le plus souvent, quêtes 5 et 12 (rocher),
  // héros à 1 ou 2 points, casque ou non, héros sous le rocher.
  declenche_piege: (cas) => preparerPiege(cas, alea(5)),
  piege_des: (cas) => { const piege = 2 + alea(3); preparerPiege(cas, piege); cas.etat.ax = piege; },
  trois_des_un_point: (cas) => {
    preparerPiege(cas, 4);
    cas.etat.bx = 0x586f + alea(494);
    cas.etat.si = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
  },
  // Cases alignées : héros quelque part (souvent en colonne 0, 12 ou 13), monstres et portes semés.
  vue_alignee: (cas) => {
    const fiche = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
    if (alea(2)) octetDS(cas, fiche + 1, [0, 12, 13][alea(3)]);
    if (alea(6) === 0) octetDS(cas, 0x3f92, 9);
    semerObstacles(cas);
    semerPortesEtPieges(cas);
  },
  marque_case_ligne: (cas) => { const x = alea(26); const y = alea(19); cas.etat.bx = 0x546f + y * 26 + x; cas.etat.cx = (y << 8) | x; },
  reveille_monstre_case: (cas) => { semerObstacles(cas); cas.etat.bx = 0x566f + alea(494); },
  ...Object.fromEntries(['sort_brume', 'sort_guerison', 'sort_sommeil', 'sort_tempete', 'sort_vent', 'sort_genie', 'sort_courage',
    'sort_boule_feu', 'sort_feu_colere', 'sort_traverse_roche', 'sort_peau_pierre'].map((nom) => [nom, preparerSort])),
  lance_sort: preparerLancement,
  // Icône des sorts : la souris reste sur une case de sort de l'inventaire (12 sorts connus le plus
  // souvent) ; une fois la carte ouverte, elle est sur la case du plateau qui est dessous, où l'on
  // pose un monstre, un héros ou rien, case vue ou non. Lanceur parfois ni elfe ni enchanteur.
  action_sort: (cas) => {
    preparerLancement(cas);
    const fiche = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
    if (alea(8) === 0) octetDS(cas, 0x3fa7, alea(5));
    octetDS(cas, 0x4301, alea(8) ? 0x1c : alea(256));
    octetDS(cas, 0x402c, alea(3) === 0 ? 1 : 0);
    octetDS(cas, fiche + 0x0b, alea(4) ? 0x3f : alea(64));
    octetDS(cas, fiche + 0x0c, alea(4) ? 0x3f : alea(64));
    const [x, y] = [60 + 40 * alea(6), alea(2) ? 144 : 104];
    cas.souris = { x, y };
    const [cx, cy] = [(x - 56) >> 3, (y - 16) >> 3];
    const index = cy * 26 + cx;
    if (alea(5)) octetDS(cas, 0x546f + index, lireOctetDS(cas, 0x546f + index) | 0x40);
    const occupant = alea(3);
    if (occupant === 0) {
      const monstre = lireOctetDS(cas, 0x3fd4) | (lireOctetDS(cas, 0x3fd5) << 8);
      octetDS(cas, monstre, 1); octetDS(cas, monstre + 1, cx); octetDS(cas, monstre + 2, cy);
      octetDS(cas, 0x586f + index, (monstre - 0x4d4a) / 10 + 1);
    } else if (occupant === 1) {
      const autre = 0x4663 + 26 * alea(4);
      octetDS(cas, autre, 1); octetDS(cas, autre + 1, cx); octetDS(cas, autre + 2, cy);
      octetDS(cas, 0x586f + index, 0);
    } else {
      octetDS(cas, 0x586f + index, 0);
    }
  },
  sort_sur_heros: (cas) => {
    preparerLancement(cas);
    cas.etat.ax = (cas.etat.ax & 0xff00) | lireOctetDS(cas, 0x3fca) % 5;
  },
  sort_sur_monstre: (cas) => {
    preparerLancement(cas);
    const monstre = lireOctetDS(cas, 0x3fd4) | (lireOctetDS(cas, 0x3fd5) << 8);
    octetDS(cas, monstre + 9, alea(2) ? [11, 12, 14][alea(3)] : alea(20));
    octetDS(cas, 0x3f92, alea(2) ? 0x0f + alea(9) : alea(15));
  },
  retire_sort: (cas) => {
    const fiche = 0x4663 + 26 * alea(4);
    cas.etat.di = fiche;
    octetDS(cas, fiche + 0x16, alea(8) ? alea(14) : alea(256));
  },
  sort_message: (cas) => { cas.etat.bx = 0x24 + 2 * alea(54); },
  // Événements de quête : quêtes concernées, drapeaux et message en attente au hasard.
  quete_continue: (cas) => {
    octetDS(cas, 0x3fc6, alea(2) ? 0x0f : alea(16));
    octetDS(cas, 0x3f92, alea(2) ? 1 : alea(24));
    octetDS(cas, 0x46cb, alea(2));
  },
  evenements_quete: (cas) => preparerEvenements(cas, [1, 6, 9, 0x0f, 0x10, 0, 3]),
  // Révélation d'une zone : quêtes à événement le plus souvent, leur zone une fois sur deux, zone
  // pas encore révélée, drapeaux des événements aux valeurs testées ; BP = 1 une fois sur quatre.
  revele_zone: (cas) => {
    const [quete, zoneEvenement] = [[1, 0x16], [5, 0x1d], [6, 0x19], [9, 0x18], [0x0b, 0x1f], [0x0f, 0x1f], [alea(17), 0]][alea(7)];
    const zone = alea(2) && zoneEvenement ? zoneEvenement : alea(43);
    octetDS(cas, 0x3f92, quete);
    octetDS(cas, 0x53c3 + 4 * zone + 3, alea(4) ? 0 : 0xff);
    octetDS(cas, 0x3fbf, [0, 1, 0x81][alea(3)]);
    octetDS(cas, 0x3fc0, [0, 1, 2, 0xff][alea(4)]);
    octetDS(cas, 0x3fa7, alea(5));
    cas.etat.ax = (cas.etat.ax & 0xff00) | zone;
    cas.etat.bp = alea(4) ? 0 : 1;
  },
  ...Object.fromEntries(['fin_labyrinthe', 'fin_karlen', 'fin_ragnar', 'fin_or_faux', 'fin_or_prince', 'fin_course', 'fin_balur',
    'apres_sortie', 'message_puis_sortie'].map((nom) => [nom, preparerFinQuete])),
  case_prise_heros: (cas) => {
    for (let n = 0; n < 4; n++) octetDS(cas, 0x4663 + 26 * n + 1, alea(2) ? 3 + alea(2) : alea(26));
    cas.etat.di = 0x4663 + 26 * alea(5);
    cas.etat.ax = (cas.etat.ax & 0xff00) | (alea(2) ? 3 + alea(2) : alea(26));
  },
  adresse_case: (cas) => { cas.etat.cx = (alea(19) << 8) | alea(26); },
  pose_bit_heros: (cas) => { octetDS(cas, 0x3fca, alea(6)); cas.etat.bx = 0x3fc5 + alea(2); },
  heros_absent: (cas) => { octetDS(cas, 0x3fca, alea(6)); },
  heros_hors_quete: (cas) => { octetDS(cas, 0x3fca, alea(6)); },
  mort_heros: (cas) => {
    octetDS(cas, 0x3fca, alea(5)); octetDS(cas, 0x3fa7, alea(5));
    octetDS(cas, 0x3fc6, alea(2) ? 0x07 : alea(16)); octetDS(cas, 0x3f92, alea(2) ? 1 : alea(20));
    cas.etat.si = 0x4663 + 26 * alea(5);
  },
  // Fin de quête : le héros courant sur l'escalier (ou non), sprite au repos, quêtes 0 à 17.
  fin_quete: (cas) => {
    const fiche = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
    const sprite = lireOctetDS(cas, 0x4639) | (lireOctetDS(cas, 0x463a) << 8);
    octetDS(cas, sprite, alea(5) ? 1 : 2);
    const caseMurs = lireOctetDS(cas, fiche + 4) | (lireOctetDS(cas, fiche + 5) << 8);
    octetDS(cas, caseMurs + 0x200, alea(4) ? 0x38 + alea(4) : alea(0x40));
    octetDS(cas, 0x3f92, alea(17));
    octetDS(cas, 0x3fa7, (fiche - 0x4663) / 26);
    octetDS(cas, 0x3fbd, alea(2));
  },
  evenements_tour: (cas) => preparerEvenements(cas, [5, 0x0b, 0, 2]),
  evenements_et_piege: (cas) => { preparerEvenements(cas, [5, 0x0b, 0]); preparerPiege(cas, alea(3)); },
  ...Object.fromEntries(['evt_coffre_desarme_2', 'fouille_vide', 'evt_coffre_potion_50', 'evt_armoire', 'evt_coffre_100',
    'evt_lance', 'evt_coffre_magnus', 'evt_cle_melar', 'evt_talisman', 'evt_armure_borin', 'evt_coffre_karlen',
    'evt_coffre_course', 'evt_or_mine', 'evt_coffre_200', 'prend_lame_esprit', 'evt_coffre_200_b', 'evt_coffre_250',
    'evt_coffre_300', 'evt_coffre_350', 'evt_trone_500', 'evt_coffre_400', 'evt_coffre_potion_100', 'coffre_potion',
    'potion_or_message_b', 'coffre_fleche', 'coffre_desarme', 'cles_agrain', 'evt_baguette', 'evt_bouclier',
    'evt_coffre_piege', 'coffre_gargouille'].map((nom) => [nom, preparerEvenementFouille])),
  tire_carte: (cas) => melangerPioche(cas),
  remet_carte: (cas) => { melangerPioche(cas); cas.etat.ax = alea(25); },
  monstre_actif_case: (cas) => {
    cas.etat.bx = 0x546f + alea(494);
    if (alea(2)) octetDS(cas, cas.etat.bx + 0x400, 1 + alea(32));
  },
  // AL numéro du personnage, AH type de commande (souris), BX sa fiche, DX son sprite.
  // Sur le plateau de la 1re quête, seul Sigmar (fiche 0) joue : les autres fiches sont vides.
  tour_personnage: (cas) => {
    const n = alea(4) ? 0 : 1 + alea(4);
    Object.assign(cas.etat, { ax: n, bx: 0x4663 + 26 * n, dx: SPRITES_HEROS[n] });
    const effets = DS * 16 + 0x4663 + 26 * n + 0x18;
    if (alea(3)) cas.memoire[effets] &= ~0x06;              // ni endormi ni tempête, deux fois sur trois
  },
};

process.env.GENERE = '1';                    // la machine garde le code généré ; la version lisible est branchée ici
const m = await machine('QUEST');
m.journal = () => {};
const clic = (x, y) => {
  m.souris.x = x * 2; m.souris.y = y;
  avancer(m, 0.2); m.souris.boutons = 1; avancer(m, 0.2); m.souris.boutons = 0; avancer(m, 0.3);
};
avancer(m, 5); clic(68, 128); avancer(m, 3); clic(160, 44); avancer(m, 4); clic(160, 180); avancer(m, 4);
// Les clics simulés suivent le nombre de lectures de la souris (int 33h), pas le temps : le temps
// compté par une routine lisible diffère de quelques instructions de celui de l'original.
let lectures = 0;
let sequenceBoutons = [0];
const pilote33 = m.pilote33.bind(m);
m.pilote33 = () => {
  lectures++;
  m.souris.boutons = sequenceBoutons[Math.floor(lectures / LECTURES_PAR_CLIC) % sequenceBoutons.length];
  return pilote33();
};
const memoireDeDepart = m.mem.slice();
const machineDeDepart = { prochainHandle: m.prochainHandle, handles: new Map(m.handles), dac: m.dac.slice() };
const generee = m.table;
const lisible = brancherRoutines(generee.slice());

let graine = 12345;
const alea = (n) => { graine = (Math.imul(graine, 1103515245) + 12345) >>> 0; return (graine >>> 8) % n; };

function preparerCas() {
  const memoire = memoireDeDepart.slice();
  const base = DS * 16;
  const hasard = (debut, fin) => { for (let off = debut; off < fin; off++) memoire[base + off] = alea(256); };
  hasard(0x38fd, 0x3901);                            // graine
  hasard(0x3fb3, 0x3fbd);                            // dés, attaque répétée, personnage attaqué...
  for (let off = 0x3fb8; off < 0x3fbc; off++) memoire[base + off] = alea(5);   // dés : de 0 à 4, comme en jeu
  for (let n = 0; n < 5; n++) {
    hasard(0x4663 + 26 * n + 0x0d, 0x4663 + 26 * n + 0x19);   // objets, effets
    memoire[base + 0x4663 + 26 * n + 0x14] = 1 + alea(3);   // dés d'attaque et de défense de la fiche
    memoire[base + 0x4663 + 26 * n + 0x15] = 1 + alea(3);
  }
  const mot = (off, v) => { memoire[base + off] = v & 0xff; memoire[base + off + 1] = v >> 8; };
  const herosPresents = [0, 1, 2, 3].filter((n) => memoire[base + 0x4663 + 26 * n] !== 0);
  const heros = () => 0x4663 + 26 * herosPresents[alea(herosPresents.length)];
  mot(0x4637, heros());                              // fiche du héros courant
  mot(0x3fd6, heros());                              // héros attaquant ou attaqué
  memoire[base + 0x3fbc] = alea(4);                  // personnage attaqué
  const monstres = [];
  for (let n = 0; n < 32; n++) if (memoire[base + 0x4d4a + 10 * n] !== 0) monstres.push(0x4d4a + 10 * n);
  const cible = monstres.length ? monstres[alea(monstres.length)] : 0x4d4a;
  mot(0x3fd4, cible);                                // monstre visé
  memoire[base + 0x0e0e] = alea(2);
  memoire[base + cible + 7] = 1 + alea(255);         // vivant
  if (alea(2)) {                                     // orc, et poison d'orc en service : seconde attaque possible
    memoire[base + cible + 8] = 1;
    memoire[base + memoire[base + 0x4637] + (memoire[base + 0x4638] << 8) + 0x12] |= 8;
    memoire[base + 0x3fb3] &= 0xfe;
    memoire[base + 0x0e0e] = 0;
  }
  for (let n = 0; n < 5; n++) memoire[base + 0x4663 + 26 * n + 6] = 1 + alea(8);   // points de corps
  if (alea(4) === 0) memoire[base + 0x3f92] = [4, 9, 15][alea(3)];   // quêtes aux déplacements particuliers

  // Déplacement : état du tour, file du chemin, curseur, et alentours du héros courant.
  const lireMot = (off) => memoire[base + off] | (memoire[base + off + 1] << 8);
  memoire[base + 0x3f9b] = alea(16);                 // etat_action
  memoire[base + 0x3f9c] = alea(13);                 // deplacement_restant
  memoire[base + 0x3fc4] = alea(8) === 0 ? 0 : 1 + alea(4);   // des_deplacement (0 : 65 536 dés)
  if (memoire[base + 0x3fc4] === 0 && alea(4)) memoire[base + 0x3fc4] = 2;
  memoire[base + 0x409f] = alea(4) === 0 ? 1 : 0;
  memoire[base + 0x3eb4] = alea(2);                  // porte_franchie
  memoire[base + 0x3fc8] = alea(6);                  // pas en file
  mot(0x3fcc, 0x4013);
  for (let n = 0; n < 16; n++) memoire[base + 0x4013 + n] = alea(4);
  const fiche = lireMot(0x4637);
  const sprite = lireMot(0x4639);
  memoire[base + sprite] = alea(3);
  if (alea(4)) {                                     // héros ailleurs sur le plateau, loin des bords
    const nx = 1 + alea(24);
    const ny = 1 + alea(17);
    memoire[base + fiche + 1] = nx;
    memoire[base + fiche + 2] = ny;
    mot(fiche + 4, 0x566f + ny * 26 + nx);
    memoire[base + 0x546f + ny * 26 + nx] = (memoire[base + 0x546f + ny * 26 + nx] & 0xc0) | memoire[base + fiche + 3];
  }
  const x = memoire[base + fiche + 1];
  const y = memoire[base + fiche + 2];
  mot(0x3fea, 1 + alea(0xff));                       // message_en_attente : remis à 0 par un téléport
  mot(0x0e0f, alea(3) === 0 ? lireMot(fiche + 4) : 0xffff);   // case_apres_porte
  mot(0x0e11, alea(4) === 0 ? lireMot(fiche + 4) - 1 : 0xffff); // case_avant_porte
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const cx = x + dx;
      const cy = y + dy;
      if (cx < 0 || cx > 25 || cy < 0 || cy > 18) continue;
      const index = cy * 26 + cx;
      let murs = 0;
      if (alea(4) === 0) murs |= 0x40;
      if (alea(4) === 0) murs |= 0x80;
      if (alea(4) === 0) murs |= 0x10;
      if (alea(4) === 0) murs |= 0x20;
      if (alea(2) === 0) murs |= 0x04;
      if (alea(3) === 0) murs |= 0x08;
      memoire[base + 0x566f + index] = murs;
      if (dx === 0 && dy === 0) continue;
      const occupants = [0, 0, 0, 1 + alea(32), 0x30, 0x32 + alea(5), 0x37 + alea(9), 0x40 + alea(0x20)];
      memoire[base + 0x586f + index] = occupants[alea(occupants.length)];
      if (alea(5) === 0) memoire[base + 0x546f + index] &= 0xc0;          // hors zone
      else if (alea(5) === 0) memoire[base + 0x546f + index] ^= 1 + alea(3);  // autre zone
    }
  }
  // Scénarios de déplacement ciblés : la voie est libre autour du héros, et selon le cas
  // un pas ordinaire, un piège caché, le téléport du château, la pièce tournante.
  const scenario = alea(10);
  if (scenario < 4) {
    memoire[base + 0x3f9b] = 0;
    memoire[base + 0x3f9c] = 1 + alea(10);
    const zoneHeros = memoire[base + fiche + 3];
    for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const cx = x + dx;
      const cy = y + dy;
      if (cx < 0 || cx > 25 || cy < 0 || cy > 18) continue;
      const index = cy * 26 + cx;
      memoire[base + 0x566f + index] = 0;
      if (dx === 0 && dy === 0) continue;
      memoire[base + 0x586f + index] = scenario === 1 ? 0x32 + alea(5) : 0;
      const zone = scenario === 2 ? 0 : scenario === 3 ? 0x1e : zoneHeros;
      memoire[base + 0x546f + index] = (memoire[base + 0x546f + index] & 0xc0) | zone;
    }
    if (scenario === 2) memoire[base + 0x3f92] = 9;
    if (scenario === 3) { memoire[base + 0x3f92] = 15; memoire[base + fiche + 3] = 0x1f; }
  }
  if (alea(4) === 0) {                               // un autre héros à côté
    const autre = heros();
    if (autre !== fiche) {
      memoire[base + autre + 1] = x + [-1, 1, 0, 0][alea(4)];
      memoire[base + autre + 2] = y;
    }
  }
  const caseVue = 0x4119 + 4 * alea(52);             // curseur près d'une case visible
  mot(0x47e9, lireMot(caseVue) + 8 + alea(9) - 4);
  mot(0x47e7, lireMot(caseVue + 2) + 0x18 + alea(9) - 4);
  const etat = { sp: 0xf000 };
  for (const r of REGISTRES) etat[r] = alea(0x10000);
  etat.bx = (etat.bx & 0xff00) | (1 + alea(255));    // max de hasard : jamais 0
  etat.dx = (etat.dx & 0x00ff) | ((1 + alea(12)) << 8);  // dés de compte_cranes
  if (alea(4)) { etat.di = fiche; etat.si = sprite; }   // comme clic_tour avant un pas
  etat.cf = alea(2);
  const surUneZone = alea(3) !== 0;
  const zone = 0x48a4 + 10 * alea(12);
  const sourisX = surUneZone ? (lireMot(zone) + lireMot(zone + 2)) >> 1 : alea(320);
  const sourisY = surUneZone ? (lireMot(zone + 4) + lireMot(zone + 6)) >> 1 : alea(200);
  const curseur = { x: sourisX, y: sourisY, memoire: () => { mot(0x47e7, sourisX); mot(0x47e9, sourisY); } };
  memoire[base + 0x3f98] = alea(3) === 0 ? 1 : 0;   // pas_en_cours
  memoire[base + 0x3fc2] = alea(6) === 0 ? 1 : 0;   // piege_en_cours
  memoire[base + 0x3f9a] = 0;                        // fin_du_tour
  memoire[base + 0x40cc] = alea(3) === 0 ? alea(4) : 0xff;   // direction_pas
  return { etat, memoire, curseur, clicGauche: alea(2) === 1 };
}

function executer(table, adresse, fin, { etat, memoire, clicGauche, souris }) {
  m.mem.set(memoire);
  m.prochainHandle = machineDeDepart.prochainHandle;     // fichiers ouverts : même numéro dans les deux versions
  m.handles = new Map(machineDeDepart.handles);
  m.dac.set(machineDeDepart.dac);
  for (const [r, v] of Object.entries(etat)) m[r] = v;
  m.ds = m.es = DS;
  m.ss = PILE;
  m.lisibles = [];
  m.souris.boutons = 0;
  m.souris.x = souris ? souris.x * 2 : 124 * 2;      // par défaut : bouton OUI de « VOULEZ-VOUS ATTAQUER A NOUVEAU? »
  m.souris.y = souris ? souris.y : 100;
  m.push(RETOUR);
  const t = m.t;
  m.pas = 1e12;
  let ip = adresse;
  let erreur = null;
  try {
    // Cas pairs : clics droits seulement (OK, ou NON aux questions). Cas impairs : le curseur est
    // sur le bouton OUI des questions, et clics gauche et droit alternent.
    sequenceBoutons = clicGauche ? [0, 1, 0, 2] : [0, 2];
    lectures = 0;
    const fins = new Set([].concat(fin ?? []));    // fin : une adresse ou une liste
    let dernierTemps = m.t;
    let immobile = 0;
    while (ip !== RETOUR && !fins.has(ip)) {
      if (m.t > t + LIMITE) { erreur = 'trop long'; break; }
      if (m.t === dernierTemps) {                        // le temps n'avance plus : attente d'une touche BIOS
        if (++immobile > IMMOBILE_MAX) { erreur = 'bloqué'; break; }
      } else { immobile = 0; dernierTemps = m.t; }
      const f = table[ip];
      if (!f) throw new Error(`IP ${ip.toString(16)} hors du code`);
      ip = f(m, ip);
    }
  } catch (e) {
    erreur = e.message;
  }
  const resultat = { duree: m.t - t, sp: m.sp, ip, erreur, memoire: m.mem.slice() };
  for (const r of REGISTRES) resultat[r] = m[r];
  resultat.cf = m.cf;
  resultat.zf = m.zf;
  return resultat;
}

const lire = (resultat, registre) => (registre === 'al' ? resultat.ax & 0xff : resultat[registre]);
const hex = (v) => v.toString(16);

let echecs = 0;
for (const [adresse, routine] of Object.entries(ROUTINES_QUEST)) {
  if (noms.length && !noms.includes(routine.nom)) continue;
  let duree = 0;
  let ecarts = 0;
  let erreurs = 0;
  let temoins = 0;
  let exemple = '';
  for (let k = 0; k < CAS; k++) {
    const cas = preparerCas();
    if (CLIC_GAUCHE.has(routine.nom)) cas.clicGauche = true;
    if (ENTREES[routine.nom]) ENTREES[routine.nom](cas);
    if (CURSEUR_SUR_LES_ZONES.has(routine.nom)) {
      cas.curseur.memoire();                                // position du curseur en DS:47E7 (x), DS:47E9 (y)
      cas.souris = cas.curseur;                             // et la souris au même endroit
    }
    const a = executer(generee, Number(adresse), routine.fin, cas);
    const b = executer(lisible, Number(adresse), routine.fin, cas);
    if (a.erreur) erreurs++;
    if (TEMOIN !== null && a.memoire[DS * 16 + TEMOIN] !== cas.memoire[DS * 16 + TEMOIN]) temoins++;
    duree += a.duree;
    const differences = [];
    if (a.erreur !== b.erreur) differences.push(`erreur ${a.erreur} au lieu de ${b.erreur}`);
    if (a.ip !== b.ip) differences.push(`fin en ${hex(a.ip)} au lieu de ${hex(b.ip)}`);
    for (const r of [...routine.sortie, 'sp']) if (lire(a, r) !== lire(b, r)) differences.push(`${r} ${hex(lire(a, r))} au lieu de ${hex(lire(b, r))}`);
    for (let x = 0; x < a.memoire.length; x++) {
      if (x >= PILE * 16 && x < PILE * 16 + 0x10000) continue;
      if (a.memoire[x] !== b.memoire[x]) {
        const lieu = x >= DS * 16 && x < DS * 16 + 0x10000 ? `DS:${hex(x - DS * 16)}` : hex(x);
        differences.push(`${lieu} ${a.memoire[x]} au lieu de ${b.memoire[x]}`);
        break;
      }
    }
    if (differences.length) { ecarts++; exemple ||= `cas ${k} : ${differences.join(', ')}`; }
  }
  echecs += ecarts;
  const moyenne = Math.round(duree / CAS);
  const bilan = ecarts ? `${ecarts} écarts sur ${CAS} (attendu : ${exemple})` : `identique sur ${CAS} cas`;
  console.log(`${routine.nom.padEnd(24)} ${bilan}${erreurs ? `, dont ${erreurs} arrêts dans la version générée` : ''}${TEMOIN !== null ? `, témoin changé ${temoins} fois` : ''} ; durée générée ${moyenne}`);
}
process.exit(echecs ? 1 : 0);
