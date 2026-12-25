// Compare chaque routine réécrite (web/jeu/lisible/) à sa version générée (quest.gen.js).
//   node lisible.mjs [cas par routine, 300 par défaut] [nom de routine...]
// Le jeu est d'abord mené jusqu'au plateau de la 1re quête (images chargées, segments réservés).
// Puis, pour chaque cas : registres et variables du jeu tirés au hasard (fiches, monstres,
// graine...), et la routine générée et la routine lisible partent du même état. On compare toute
// la mémoire (données, écran, images), sauf la pile, et les registres de sortie déclarés (champ
// sortie de routines.js). Les boîtes de message sont fermées par des clics simulés.
// Affiche aussi le nombre moyen d'instructions de la version générée.

import fs from 'node:fs';
import { machine, avancer } from './essai.mjs';
import { ROUTINES_QUEST, brancherRoutines } from '../web/jeu/lisible/routines.js';
import { MESSAGE } from '../web/jeu/lisible/messages.js';

// Une méthode définie deux fois dans une classe masque la première sans erreur : à refuser.
for (const fichier of fs.readdirSync(new URL('../web/jeu/lisible/', import.meta.url))) {
  if (!fichier.endsWith('.js')) continue;
  const vues = new Set();
  let classe = null;
  for (const ligne of fs.readFileSync(new URL(`../web/jeu/lisible/${fichier}`, import.meta.url), 'utf8').split('\n')) {
    classe = ligne.match(/^(?:export )?class (\w+)/)?.[1] ?? classe;
    const methode = ligne.match(/^  \*?([a-zA-Z]\w*)\(/)?.[1];
    if (!methode || !classe || methode === 'constructor') continue;
    if (vues.has(`${classe}.${methode}`)) throw new Error(`${fichier} : ${classe}.${methode} définie deux fois`);
    vues.add(`${classe}.${methode}`);
  }
}

const [casDemandes = '300', ...noms] = process.argv.slice(2);
const CAS = Number(casDemandes);
const RETOUR = 0xfffe;                       // adresse de retour fictive : fin de la routine
const DS = 0x1000 + 0x97c;                   // segment de données relogé
const PILE = 0x9000;                         // pile hors des données : ses restes ne comptent pas
const REGISTRES = ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'bp'];
const IMMOBILE_MAX = 1e6;                     // passages sans que le temps avance : cas arrêté (« bloqué »)
const LIMITE = 300e6;                        // instructions au plus par cas (100 s de jeu)
const LECTURES_PAR_CLIC = 40;                // les boutons changent d'état toutes les 40 lectures de la souris
// SANS=nom,... : voir plus bas. DUREES=1 : durée moyenne de la version lisible aussi (pour régler les coûts). DETAIL=1 : jusqu'à 40 octets différents par cas. TEMOIN=e0e : compte les cas où cet octet de DS change (pour vérifier qu'un chemin rare est couvert).
// PROFIL=1 : temps passé par fonction (générée « g », lisible « l »), pour régler les coûts.
const PROFIL = process.env.PROFIL ? new Map() : null;
const TEMOIN = process.env.TEMOIN ? parseInt(process.env.TEMOIN, 16) : null;
// Routines qui attendent un clic gauche (sinon le cas dure jusqu'à LIMITE).
const CLIC_GAUCHE = new Set(['choix_quete', 'menu_liste', 'affiche_message', 'zone_cliquee', 'tirage_deplacement', 'tour_personnage', 'action_sort', 'attribue_sorts', 'choix_elements', 'choisit_element', 'mode_attaque', 'clic_attaque', 'choix_sort', 'menu_genie']);
// Routines qui lisent la zone sous le curseur : le curseur est placé sur une zone du panneau
// (ou ailleurs, une fois sur trois).
const CURSEUR_SUR_LES_ZONES = new Set(['zone_panneau', 'clic_tour', 'commandes_tour', 'survol_icones']);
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
  // Mise en place d'une quête : quête 0 à 13, héros en jeu au hasard ; le briefing se ferme au
  // bouton droit.
  lance_quete: (cas) => {
    octetDS(cas, 0x3f92, alea(14));
    for (let n = 0; n < 4; n++) octetDS(cas, 0x44a0 + n, alea(3) ? 0xff : 0);
    cas.boutons = [0, 2];
  },
  melange_tresors: (cas) => {
    octetDS(cas, 0x3f92, alea(14));
    cas.etat.bx = 0x46ff;
    for (let c = 0; c < 25; c++) octetDS(cas, 0x463b + c, c);
  },
  ...Object.fromEntries(['mot_table', 'mot_table_octets'].map((nom) => [nom, (cas) => {
    cas.etat.ax = alea(0x10000); cas.etat.bx = 0x4000 + alea(0x1000);
  }])),
  // Choix de la quête : héros en jeu et points de corps au hasard (parfois aucun héros) ; la souris
  // passe sur les cartes des éléments (attribue_sorts), puis descend les lignes du menu des quêtes.
  choix_quete: (cas) => {
    const aucun = alea(5) === 0;
    for (let n = 0; n < 4; n++) {
      octetDS(cas, 0x44a0 + n, aucun ? 0 : (alea(3) ? 0xff : 0));
      octetDS(cas, 0x4663 + 26 * n + 6, alea(4) ? 1 + alea(8) : 0);
    }
    if (!aucun) octetDS(cas, 0x44a0, 0xff), octetDS(cas, 0x4669, 4);
    octetDS(cas, 0x44a2, [0, 0xff][alea(2)]); octetDS(cas, 0x44a3, [0, 0xff][alea(2)]);
    const cartes = [{ x: 80, y: 72 }, { x: 224, y: 72 }, { x: 80, y: 152 }, { x: 224, y: 152 }];
    const lignes = Array.from({ length: 6 }, () => ({ x: 160, y: 8 * (2 + alea(22)) + 4 }));
    const parcours = [...cartes, ...lignes];
    cas.souris = { ...parcours[0], parcours };   // clics gauche et droit alternés (CLIC_GAUCHE)
  },
  // Menu titre : clic sur l'une des trois icônes (le test s'arrête à son écran), ou à côté puis sur une icône.
  ...Object.fromEntries(['menu_titre', 'boucle_menu_titre'].map((nom) => [nom, (cas) => {
    const icone = { x: [0x44, 0xa0, 0xfc][alea(3)], y: 0x7e };
    const parcours = alea(3) ? [icone] : [{ x: alea(320), y: alea(40) }, icone];
    cas.souris = { ...parcours[0], parcours };
    cas.boutons = [0, 1];
  }])),
  // Armurerie : un objet ou un portrait (zones DS:AAA4), cliqué à gauche puis bouton droit (qui
  // ferme le message de refus, ou quitte), quelques fois ; puis la flèche de retour. Or au hasard.
  ...Object.fromEntries(['armurerie', 'boucle_armurerie'].map((nom) => [nom, (cas) => {
    const zones = [];
    for (let z = 0xaaa4; lireMotDS(cas, z) !== 0xffff && zones.length < 40; z += 8) zones.push(z);
    const z = zones[alea(zones.length - 1)];
    const cible = { x: (lireMotDS(cas, z) + lireMotDS(cas, z + 4)) >> 1, y: (lireMotDS(cas, z + 2) + lireMotDS(cas, z + 6)) >> 1 };
    for (let n = 0; n < 4; n++) motDS(cas, 0x4663 + 26 * n + 9, [0, 50, 200, 1000, 5000][alea(5)]);
    if (nom === 'boucle_armurerie') motDS(cas, 0x4637, alea(4));
    cas.souris = { ...cible, parcours: [cible], finale: { x: 0x58, y: 0xb2 } };
    cas.boutons = Array.from({ length: 4 * (1 + alea(3)) }, (_, k) => [0, 1, 0, 2][k % 4]);
  }])),
  achete_objet: (cas) => {
    cas.etat.dx = 2 + 2 * alea(12);
    motDS(cas, 0x4637, alea(4));
    for (let n = 0; n < 4; n++) motDS(cas, 0x4663 + 26 * n + 9, [0, 50, 200, 1000, 5000][alea(5)]);
    cas.boutons = [0, 2];
  },
  // Écran des héros : héros sélectionné ou non ; clics sur un portrait, parfois sur « en jeu », la
  // plume ou la disquette (le test s'arrête à leur action), puis sur la flèche de retour.
  ...Object.fromEntries(['ecran_heros', 'boucle_heros'].map((nom) => [nom, (cas) => {
    octetDS(cas, 0x409e, alea(2) ? 0xff : alea(4));
    for (let k = 0; k < 4; k++) octetDS(cas, 0x44a0 + k, alea(2) ? 0xff : 0);
    const portrait = () => ({ x: 0x40 + 0x40 * alea(4), y: 0x48 });
    const parcours = [portrait()];
    if (alea(2)) parcours.push({ x: 0x58, y: 0x8c }, portrait());
    if (alea(4) === 0) parcours.push(alea(2) ? { x: 0x88, y: 0x8c } : { x: 0xe8, y: 0x8c });
    if (alea(3) === 0) parcours.unshift({ x: 0x58, y: 0x8c });
    parcours.push({ x: 0xa0, y: 0xb2 });
    cas.souris = { ...parcours[0], parcours, finale: { x: 0xa0, y: 0xb2 } };
    cas.boutons = Array.from({ length: 2 * parcours.length }, (_, k) => k % 2);
  }])),
  // Cadre d'une boîte de texte fabriquée en DS:7000 (ligne, colonne, hauteur, largeur).
  dessine_cadre: (cas) => {
    const boite = 0x7000;
    octetDS(cas, boite, 3 + alea(8)); octetDS(cas, boite + 1, 3 + alea(10));
    motDS(cas, boite + 2, alea(8)); motDS(cas, boite + 4, alea(16));
    cas.etat.si = boite;
  },
  // Emplacements de QUEST.SAV : héros au hasard ; clic sur un des boutons du message 12h, ou bouton droit.
  liste_emplacements: (cas) => {
    octetDS(cas, 0x409e, alea(4));
    const boite = preparerBoite(cas, 0x12);
    const bouton = boite.boutons[alea(boite.boutons.length)];
    const surBouton = alea(4) !== 0;
    cas.souris = surBouton ? { x: 8 * bouton.colonne + 4, y: 8 * bouton.ligne + 4 } : { x: 4, y: 4 };
    cas.boutons = surBouton ? [0, 1, 0, 2] : [0, 2];   // un emplacement vide (nom de longueur nulle) ne se survole pas
  },
  // Menu de sauvegarde (message 0Ch) : un de ses boutons, ou le bouton droit. Les messages suivants
  // (disquette, emplacements) reçoivent les mêmes clics, au même endroit.
  sauvegarde_menu: (cas) => {
    octetDS(cas, 0x409e, alea(4));
    octetDS(cas, 0x3190, alea(4) ? 8 : 4);
    const boite = preparerBoite(cas, 0x0c);
    const bouton = boite.boutons[alea(boite.boutons.length)];
    const surBouton = alea(4) !== 0;
    cas.souris = surBouton ? { x: 8 * bouton.colonne + 4, y: 8 * bouton.ligne + 4 } : { x: 4, y: 4 };
    cas.boutons = surBouton ? [0, 1, 0, 2] : [0, 2];
    if (alea(4) === 0) cas.absent = { nom: 'QUEST.SAV', duree: 1e9 };
  },
  saisie_fin: (cas) => { cas.etat.bx = alea(16); },
  // Écran des héros : héros sélectionné au hasard, en jeu ou non.
  ...Object.fromEntries(['heros_en_jeu', 'heros_renouvele', 'heros_nomme'].map((nom) => [nom, (cas) => {
    octetDS(cas, 0x409e, alea(4));
    for (let k = 0; k < 4; k++) octetDS(cas, 0x44a0 + k, alea(2) ? 0xff : 0);
  }])),
  // Clavier à l'écran de saisie_texte (y de 80 à 89, une touche par colonne de 8 pixels à partir de
  // x = 48) : quelques lettres, puis la zone de fin (DS:AB6D : x1, x2, y1, y2).
  ...Object.fromEntries(['heros_nomme', 'saisie_texte'].map((nom) => [nom, (cas) => {
    octetDS(cas, 0x409e, alea(4));
    const fin = { x: (lireMotDS(cas, 0xab6d) + lireMotDS(cas, 0xab6f)) >> 1, y: (lireMotDS(cas, 0xab71) + lireMotDS(cas, 0xab73)) >> 1 };
    const parcours = Array.from({ length: alea(6) }, () => ({ x: 48 + 8 * alea(28) + 4, y: 84 }));
    parcours.push(fin);
    cas.souris = { ...parcours[0], parcours, finale: fin };
    cas.boutons = Array.from({ length: 2 * parcours.length }, (_, k) => k % 2);
  }])),
  // Armurerie : curseur au milieu d'une zone de la table DS:AAA4 (ou ailleurs), achats au hasard.
  armurerie_survol: (cas) => {
    const zones = [];
    for (let z = 0xaaa4; lireMotDS(cas, z) !== 0xffff && zones.length < 40; z += 8) zones.push(z);
    const z = zones[alea(zones.length)];
    const [x, y] = alea(5) ? [(lireMotDS(cas, z) + lireMotDS(cas, z + 4)) >> 1, (lireMotDS(cas, z + 2) + lireMotDS(cas, z + 6)) >> 1] : [alea(320), alea(200)];
    motDS(cas, 0x47e7, x); motDS(cas, 0x47e9, y);
  },
  marque_achats: (cas) => {
    cas.etat.di = 0x4663 + 26 * alea(4);
    octetDS(cas, cas.etat.di + 0x0e, alea(256)); octetDS(cas, cas.etat.di + 0x0f, alea(16));
  },
  marque_bits: (cas) => {
    cas.etat.ax = alea(0x10000); cas.etat.cx = 1 + alea(8); cas.etat.bx = 0xad03 + 2 * alea(4);
  },
  dessine_elements: (cas) => { for (let k = 0; k < 4; k++) octetDS(cas, 0xac13 + k, alea(2) ? 0 : 1 + alea(2)); },
  // Menu en liste fabriqué en DS:7000 (sur des textes de la table chargée, inutiles ici) : 1 à 8 lignes,
  // la souris sur l'une d'elles, des clics gauches.
  menu_liste: (cas) => {
    const menu = 0x7000;
    const lignes = 1 + alea(8);
    const entete = [11, 4, lignes, 12, 0x0f, 0, 0x11, 0, lignes, 0x26];
    entete.forEach((v, i) => octetDS(cas, menu + i, v));
    let t = menu + 10;
    for (let k = 0; k < lignes; k++) {
      for (const v of [0x11, 12 + k, 6, 0x41 + k, 0x42, 0x43, 0]) octetDS(cas, t++, v);
    }
    cas.etat.si = menu;
    const ligne = alea(lignes);
    cas.souris = { x: 60, y: 8 * (12 + ligne) + 4 };
    cas.boutons = Array.from({ length: 8 }, (_, k) => k % 2);
  },
  marque_case: (cas) => { cas.etat.di = 0x4d4a + 10 * alea(32); },
  perd_arme_lancee: (cas) => { cas.etat.di = 0x4663 + 26 * alea(4); octetDS(cas, 0x3fb7, [0, 1, 0x20, 0x21][alea(4)]); },
  // Balayages de la vue : un héros au hasard, une direction ; pour les routines de direction, une
  // case quelconque du plateau.
  vue_direction: (cas) => {
    cas.etat.di = 0x4663 + 26 * alea(4);
    cas.etat.bx = [0x274f, 0x277a, 0x27a6, 0x27cf][alea(4)];
  },
  vue_depuis_case: (cas) => {
    cas.etat.di = 0x4663 + 26 * alea(4);
    motDS(cas, 0x409c, [0x274f, 0x277a, 0x27a6, 0x27cf][alea(4)]);
    cas.etat.cx = (cas.etat.cx & 0xff00) | [12, 13, alea(26)][alea(3)];
  },
  ...Object.fromEntries(['vue_haut', 'vue_bas', 'vue_gauche', 'vue_droite'].map((nom) => [nom, (cas) => {
    const [x, y] = [alea(26), alea(19)];
    cas.etat.bx = 0x546f + 26 * y + x;
    cas.etat.cx = (y << 8) | x;
  }])),
  // Sprite du curseur : état 2 (animé) une fois sur deux, script pris à un sprite de la table.
  // Texte à DS:7000 : position, couleurs parfois, quelques lettres.
  ...Object.fromEntries(['affiche_texte', 'affiche_texte_si', 'affiche_texte_sans_fond'].map((nom) => [nom, (cas) => {
    const texte = [0x11, alea(24), alea(30)];
    if (alea(2)) texte.push(0x10, alea(256), alea(256));
    for (let n = alea(12); n > 0; n--) texte.push(0x41 + alea(26));
    if (alea(3) === 0) texte.push(0x12, alea(30), alea(20), 0x41 + alea(26));
    texte.push(0);
    texte.forEach((octet, n) => octetDS(cas, 0x7000 + n, octet));
    cas.etat.si = 0x7000;
    cas.etat.bp = 0x7000;
  }])),
  ...Object.fromEntries(['affiche_chaine', 'affiche_chaine_sans_fond'].map((nom) => [nom, (cas) => {
    cas.etat.si = NUMEROS_MESSAGES[alea(NUMEROS_MESSAGES.length)];
  }])),
  // Rectangles du fond : coin, largeur et lignes au hasard, parfois au bord du tampon ; ES sur
  // le tampon pour restaure_rect_es ; DS sur la copie (FURN) pour restaure_rect_tampon.
  ...Object.fromEntries(['restaure_rect', 'restaure_rect_es', 'restaure_rect_tampon'].map((nom) => [nom, (cas) => {
    cas.etat.cx = 1 + alea(40);
    cas.etat.bp = alea(5) ? 8 + alea(150) : alea(8);
    cas.etat.di = 320 * alea(160) + alea(320);
    if (nom === 'restaure_rect_es') cas.segments = { es: DS - 0x97c + 0x1463 };
    if (nom === 'restaure_rect_tampon') cas.segments = { ds: lireMotDS(cas, 0x5e35) };
  }])),
  // Curseur : taille nulle parfois ; efface_sprite sur un sprite de la table, image parfois dans DS.
  // Curseur partout, souvent près des bords droit et bas.
  // Décompression : l'écran de fond (seg_ecran) dans le tampon, ou un flux au hasard en DS:7000
  // (toutes les commandes), au plus CX octets.
  lz_decompresse: (cas) => {
    cas.segments = { es: DS - 0x97c + 0x1463 };
    cas.etat.si = 0;
    cas.etat.di = 0;
    if (process.env.LZ ? process.env.LZ === 'fond' : alea(2)) {
      cas.segments.ds = lireMotDS(cas, 0x5e23);
      cas.etat.cx = 0xffff;
      return;
    }
    for (let n = 0; n < 0x800; n++) octetDS(cas, 0x7000 + n, alea(256));
    octetDS(cas, 0x7000 + alea(0x800), 0);
    if (process.env.LZ_FLUX) process.env.LZ_FLUX.split(',').forEach((octet, n) => octetDS(cas, 0x7000 + n, parseInt(octet, 16)));
    cas.etat.si = 0x7000;
    cas.etat.di = alea(2) ? 0 : 0x400 + alea(0x400);
    cas.etat.cx = 1 + alea(3000);
  },
  // Image d'un vrai segment, position au hasard (souvent près du bas : arrêt en FA00h), ES sur
  // le tampon.
  copie_image: (cas) => {
    cas.segments = { es: DS - 0x97c + 0x1463 };
    motDS(cas, 0x374e, lireMotDS(cas, [0x5e2d, 0x5e2b, 0x5e29][alea(3)]));
    cas.etat.si = alea(0x8000);
    cas.etat.bp = 1 + alea(48);
    cas.etat.cx = 1 + alea(48);
    cas.etat.di = alea(3) ? 320 * alea(150) + alea(260) : 320 * (180 + alea(20)) + alea(260);
  },
  copie_image_opaque: (cas) => {
    cas.segments = { es: DS - 0x97c + 0x1463 };
    motDS(cas, 0x374e, lireMotDS(cas, [0x5e2d, 0x5e2b, 0x5e29][alea(3)]));
    cas.etat.si = alea(0x8000);
    cas.etat.bp = alea(5) ? 1 + alea(48) : 0;
    cas.etat.cx = 1 + alea(48);
    cas.etat.di = 320 * alea(150) + alea(260);
  },
  temporise: (cas) => { cas.etat.cx = alea(4) ? 1 + alea(200) : 0x0101 * alea(2); },
  curseur_dessine: (cas) => {
    motDS(cas, 0x3993, alea(2) ? alea(320) : 300 + alea(20));
    motDS(cas, 0x3995, alea(2) ? alea(200) : 180 + alea(20));
  },
  // Boîte de 1 à 8 lignes, décrite en ABC0 comme à l'appel de 0x5013.
  efface_boite: (cas) => {
    cas.etat.si = 0xabc0;
    motDS(cas, 0xabc0, alea(20) | (alea(30) << 8));
    motDS(cas, 0xabc2, 1 + alea(8));     // 0 ferait 65 536 lignes, au-delà de la limite du cas
    motDS(cas, 0xabc4, alea(30));
    motDS(cas, 0xabc6, alea(0x10000));
  },
  // Description et texte écrits en B000 (zone libre du segment), 1 à 4 lignes de 0 à 20 lettres.
  boite_texte: (cas) => {
    const largeur = alea(21);
    const lignes = 1 + alea(4);
    const octets = [alea(18), alea(20), largeur, lignes];
    for (let n = largeur * lignes; n > 0; n--) octets.push(0x41 + alea(26));
    octets.forEach((octet, i) => octetDS(cas, 0xb000 + i, octet));
    octetDS(cas, 0xabc8, 0x11);
    cas.etat.si = 0xb000;
  },
  // Un clic gauche puis le relâchement : l'attente de point_arret se termine.
  // Touches de commande, Échap et Ctrl au hasard ; curseur souvent près des bords ; souris ailleurs
  // ou au même endroit, boutons pressés selon le cas.
  lit_commandes: (cas) => {
    for (let n = 0; n < 6; n++) if (alea(3) === 0) octetDS(cas, 0x3912 + lireOctetDS(cas, 0x390b + n), 1);
    if (alea(3) === 0) octetDS(cas, 0x3913, 1);
    if (alea(2)) octetDS(cas, 0x392f, 1);
    const x = alea(2) ? alea(320) : 300 + alea(20);
    const y = alea(2) ? alea(200) : alea(2) ? alea(6) : 190 + alea(10);
    motDS(cas, 0x3993, x);
    motDS(cas, 0x3995, y);
    cas.souris = alea(2) ? { x, y } : { x: alea(320), y: alea(200) };
    if (alea(4) === 0) octetDS(cas, 0x3193, [1, 2][alea(2)]);
    cas.boutons = [[0], [1], [2], [3]][alea(4)];
  },
  curseur_clavier: (cas) => {
    octetDS(cas, 0x3992, alea(16));
    motDS(cas, 0x3993, alea(2) ? alea(320) : [alea(6), 312 + alea(8)][alea(2)]);
    motDS(cas, 0x3995, alea(2) ? alea(200) : [alea(6), 192 + alea(8)][alea(2)]);
  },
  lit_souris: (cas) => {
    const x = alea(320);
    const y = alea(200);
    motDS(cas, 0x3993, x);
    motDS(cas, 0x3995, y);
    cas.souris = alea(3) ? { x: alea(320), y: alea(200) } : { x, y: alea(2) ? y : alea(200) };
    if (alea(4) === 0) octetDS(cas, 0x3193, 2);
    cas.boutons = [[0], [1], [2], [3]][alea(4)];
  },
  souris_position: (cas) => { if (alea(3) === 0) octetDS(cas, 0x3193, 2); cas.etat.dx = alea(200); },
  // Sans manette, le port 201h rend des axes à 0 : les centres au hasard couvrent les deux sens.
  joystick_position: (cas) => {
    octetDS(cas, 0x320a, alea(2) ? 3 : 0x0c);
    cas.manette = [...Array.from({ length: alea(40) }, () => 0xf0 | alea(16)), 0xf0];    // axes qui retombent un à un
  },
  ...Object.fromEntries([['charge_maps', 'MAPS'], ['charge_men', 'MEN'], ['charge_ecran_menus', 'SHOPMP'], ['charge_ecran_plateau', 'BOOK']].map(([nom, fichier]) => [nom, (cas) => {
    const ega = alea(3) === 0;
    if (ega) octetDS(cas, 0x3190, nom.startsWith('charge_ecran') ? 4 : 2);       // les écrans : EGA en mode 4 ou 6
    if (alea(2)) cas.absent = { nom: `${fichier}.${ega ? 'EGA' : 'VGA'}`, duree: 1000 + alea(200000) };   // message de disquette
    if (nom === 'charge_men') {                            // fiche du héros qui joue
      const fiche = [0x4663, 0x467d, 0x4697, 0x46b1][alea(4)];
      octetDS(cas, 0x4637, fiche & 0xff); octetDS(cas, 0x4638, fiche >> 8);
    }
  }])),
  // Mémoire libre pour DOS : de quoi réserver tous les blocs du lancement, ou une partie seulement.
  // QUEST.CFG (lu par la routine) fixe les commandes ; le joystick, s'il y en a un, est étalonné
  // avec la manette A. Fichier absent : message DOS et arrêt.
  lit_configuration: (cas) => {
    const configuration = Uint8Array.from([8, 0, 1, 0, 0, 0, 0, 0, 0]);   // VGA, AdLib, puis les commandes des 4 joueurs
    for (let joueur = 0; joueur < 4; joueur++) configuration[5 + joueur] = [0, 1, 2, 1][alea(4)];
    cas.absent = alea(4) === 0 ? { nom: 'QUEST.CFG', duree: 1e9 } : { nom: 'QUEST.CFG', duree: 1e9, octets: configuration };
    cas.manette = [0xff, 0xef, 0xf0];
    cas.sansSouris = alea(3) === 0;
  },
  // Protection contre la copie : quelques touches, Espace (39h), puis un nombre et Entrée.
  ecran_shields: (cas) => {
    octetDS(cas, 0x3190, [4, 8, 8][alea(3)]);
    const chiffres = [0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b];
    cas.frappes = [...Array.from({ length: alea(3) }, () => 0x1e), ...Array(8).fill(0x39), chiffres[1 + alea(2)], chiffres[alea(10)], 0x1c, 0x1c];
  },
  charge_donnees: (cas) => {
    octetDS(cas, 0x3190, [4, 6, 8, 8][alea(4)]);
    octetDS(cas, 0x3194, alea(5));                         // langue
    if (alea(4) === 0) {                                   // disquette absente : message DOS, une touche, nouvel essai
      cas.absent = { nom: 'ENGLISH.BIN', duree: 20 + alea(60) };
      cas.touchesBios = Array(10).fill(0x1c0d);
    }
  },
  ...Object.fromEntries(['alloue_memoire', 'initialise_jeu', 'son_charge_pilote'].map((nom) => [nom, (cas) => {
    octetDS(cas, 0x3190, [4, 6, 8, 8][alea(4)]);
    octetDS(cas, 0x3192, alea(4));                         // pilote : haut-parleur, AdLib, MT-32, Tandy
    // Les blocs chargés ne doivent pas recouvrir la pile du banc (segment 9000h) : pour
    // initialise_jeu, assez de place sous elle, ou plus rien (mémoire du jeu déjà prise).
    if (nom === 'initialise_jeu') cas.memoireLibre = alea(3) ? 0x2a00 + alea(0x500) : undefined;
    else cas.memoireLibre = 0xa000 - (alea(4) ? 0x5e00 : alea(0x5e00));
  }])),
  joystick_boutons: (cas) => { cas.manette = [alea(256)]; },
  // Quelques lectures sans bouton, puis un bouton (bits 4 à 7 à 0 quand enfoncé), puis les axes.
  etalonne_joystick: (cas) => {
    cas.manette = [...Array(alea(5)).fill(0xff), 0xff & ~(0x10 << alea(4)), ...Array.from({ length: alea(30) }, () => 0xf0 | alea(16)), 0];   // 0 : la mesure de la manette B (masque C0h) ne finit que boutons enfoncés
  },
  lit_joystick: (cas) => {
    if (alea(4)) octetDS(cas, 0x3193, 2);
    // 3 : manette A ; 0Ch : les axes de la manette B. C0h (bogue de l'étalonnage) figerait le jeu.
    octetDS(cas, 0x320a, alea(2) ? 3 : 0x0c);
    motDS(cas, 0x320b, alea(2) ? alea(0x40) : 0xffff - alea(0x40));
    motDS(cas, 0x320d, alea(2) ? alea(0x40) : 0xffff - alea(0x40));
  },
  // Fichiers : un vrai nom, un nom absent, ou un nom d'essai pour l'écriture (écrit en B000 ;
  // le banc d'essai garde les fichiers en mémoire). Lecture et écriture dans le tampon.
  ...Object.fromEntries(['fichier_ouvre', 'charge_fichier', 'fichier_lit', 'fichier_ferme', 'fichier_cree', 'fichier_ecrit', 'sauve_fichier'].map((nom) => [nom, (cas) => {
    const ecriture = ['fichier_cree', 'fichier_ecrit', 'sauve_fichier'].includes(nom);
    const noms = ecriture ? ['essai.tmp', 'essai2.tmp'] : ['english.bin', 'quest.cfg', 'absent.xyz'];
    const choisi = noms[alea(noms.length)];
    [...choisi, '\0'].forEach((c, i) => octetDS(cas, 0xb000 + i, c === '\0' ? 0 : c.charCodeAt(0)));
    motDS(cas, 0x3907, 0xb000);
    motDS(cas, 0x3901, DS - 0x97c + 0x1463);
    motDS(cas, 0x3903, alea(4) ? 0 : alea(0x8000));
    motDS(cas, 0x3905, alea(3000));
    if (['fichier_lit', 'fichier_ferme', 'fichier_ecrit'].includes(nom) && alea(4)) {
      cas.fichierOuvert = choisi;
      motDS(cas, 0x3909, machineDeDepart.prochainHandle);
    } else motDS(cas, 0x3909, 40 + alea(10));
  }])),
  // Effets sonores : son coupé ou non, chaque pilote (0 haut-parleur, 1 AdLib, 3 Tandy), compteur
  // des pas et des dés au hasard.
  ...Object.fromEntries(['son_porte', 'son_monstre_tue', 'son_pas', 'son_sort', 'son_monstre_touche', 'son_clic', 'son_piege', 'son_des'].map((nom) => [nom, (cas) => {
    octetDS(cas, 0x3199, alea(5) ? 1 : 0);
    octetDS(cas, 0x3192, [0, 0, 1, 2, 3][alea(5)]);
    octetDS(cas, 0x0e57, alea(4));
  }])),
  ...Object.fromEntries(['son_musique', 'son_arret', 'son_prepare'].map((nom) => [nom, (cas) => {
    octetDS(cas, 0x3199, alea(2));
    octetDS(cas, 0x3192, [0, 1, 2, 3][alea(4)]);
    octetDS(cas, 0x3912 + 0x44, alea(2));
  }])),
  // Quelques touches (lettres, chiffres, espace, retour arrière), puis Entrée ; la position du
  // texte au hasard. saisie_nombre : des chiffres seulement, parfois Entrée seule d'abord.
  // Un caractère ou un code de contrôle (paramètres en B000), à une position au hasard (parfois en
  // fin de ligne), encre, fond, transparence et inversion au hasard, dans le tampon ou l'écran.
  affiche_caractere: (cas) => {
    const codes = [0x01, 0x10, 0x11, 0x12];
    cas.etat.ax = (alea(0x100) << 8) | (alea(4) ? 0x20 + alea(0x60) : codes[alea(4)]);
    cas.etat.bp = 0xb000;
    octetDS(cas, 0xb001, alea(25));
    octetDS(cas, 0xb002, alea(40));
    motDS(cas, 0x3752, alea(3) ? alea(40) : 39);
    motDS(cas, 0x3754, alea(24));
    octetDS(cas, 0x3750, alea(256));
    octetDS(cas, 0x3751, alea(256));
    octetDS(cas, 0x3758, alea(4) ? 0 : 1);
    octetDS(cas, 0x3759, alea(2));
    motDS(cas, 0x3756, alea(2) ? DS - 0x97c + 0x1463 : 0xa000);
  },
  saisie_ligne: (cas) => {
    const touches = [0x10, 0x11, 0x12, 0x1e, 0x1f, 0x02, 0x03, 0x39, 0x0e, 0x0e, 0x01, 0x2c, 0x34];
    cas.frappes = Array.from({ length: alea(12) }, () => touches[alea(touches.length)]).concat([0x1c]);
    cas.etat.cx = 1 + alea(10);
    cas.etat.di = 0xb000;
    octetDS(cas, 0x3a8a, alea(4) ? 0 : 1);
    motDS(cas, 0x3752, alea(30));
    motDS(cas, 0x3754, alea(20));
  },
  saisie_nombre: (cas) => {
    const chiffre = () => 2 + alea(10);
    cas.frappes = (alea(3) ? [] : [0x1c]).concat(Array.from({ length: 1 + alea(3) }, chiffre), alea(3) ? [] : [0x0e, chiffre()], [0x1c]);
    motDS(cas, 0x3752, alea(30));
    motDS(cas, 0x3754, alea(20));
  },
  clavier_interruption: (cas) => {
    cas.interruption = true;
    cas.etat.port60 = alea(2) ? 2 + alea(80) : 0x80 | (2 + alea(80));
    octetDS(cas, 0x3912 + (cas.etat.port60 & 0x7f), alea(2));
  },
  clavier_installe: (cas) => { if (alea(3) === 0) motDS(cas, 0x399b, 0x3709); },
  clavier_retire: (cas) => {
    if (alea(3) === 0) motDS(cas, 0x399b, 0);
    else { motDS(cas, 0x3999, 0xf000); motDS(cas, 0x399b, 0xff09); }
  },
  son_bip: (cas) => {
    cas.etat.bp = 1 + alea(4);
    cas.etat.cx = alea(10) ? 1 + alea(3000) : 0;
    cas.etat.ax = alea(0x10000);
    cas.etat.bx = alea(0x10000);
  },
  point_arret: (cas) => { cas.boutons = [0, 1, 0]; },
  attend_clic: (cas) => { cas.boutons = [0, 1, 0]; },
  attend_clic_complet: (cas) => { cas.boutons = [0, 1, 0]; },
  // Une touche à caractère enfoncée au départ, relâchée après un délai : sans elle, l'attente ne
  // finirait pas.
  attend_touche: (cas) => {
    let code;
    do code = 2 + alea(50); while (lireOctetDS(cas, 0x399d + code) === 0);
    octetDS(cas, 0x3912 + code, 1);
    cas.relacheTouches = 500 + alea(5000);
  },
  attend_touches_relachees: (cas) => {
    if (alea(2)) octetDS(cas, 0x3912 + 2 + alea(50), 1);
    cas.relacheTouches = 500 + alea(5000);
  },
  curseur_efface: (cas) => {
    octetDS(cas, 0x47e5 + 6, alea(4) ? 16 : 0);
    octetDS(cas, 0x47e5 + 7, alea(4) ? 16 : 0);
    motDS(cas, 0x47e5 + 0x10, 320 * alea(184) + alea(304));
  },
  efface_sprite: (cas) => {
    const sprite = 0x4bc6 + 23 * alea(14);
    cas.etat.si = sprite;
    if (alea(3) === 0) motDS(cas, sprite + 8, DS);
    motDS(cas, sprite + 0x10, 320 * alea(150) + alea(250));
  },
  coord_caracteres: (cas) => { cas.etat.si = 0x4bc6 + 23 * alea(14); },
  ligne_ecran: (cas) => { cas.etat.ax = alea(3) ? alea(200) : alea(0x10000); cas.etat.bx = alea(0x10000); },
  affiche_texte_tampon: (cas) => {
    const texte = [0x11, alea(24), alea(30)];
    if (alea(2)) texte.push(0x10, alea(256), alea(256));
    for (let n = alea(12); n > 0; n--) texte.push(0x41 + alea(26));
    texte.push(0);
    texte.forEach((octet, n) => octetDS(cas, 0x7000 + n, octet));
    cas.etat.si = 0x7000;
  },
  anime_curseur: (cas) => {
    const modele = 0x4bc6 + 23 * alea(14);
    for (let n = 0; n < 23; n++) octetDS(cas, 0x47e5 + n, lireOctetDS(cas, modele + n));
    if (alea(2)) octetDS(cas, 0x47e5, 2);
  },
  sprite_porte_case: (cas) => {
    cas.etat.si = 0x4bc6 + 23 * alea(14);
    cas.etat.ax = alea(0x10000);
    cas.etat.cx = alea(0x10000);
    cas.etat.dx = alea(0x10000);
    octetDS(cas, 0x3f93, alea(30));
  },
  image_par_table: (cas) => {
    cas.etat.ax = alea(5);
    cas.etat.cx = [0x5e25, 0x5e29, 0x5e2d].map((v) => lireOctetDS(cas, v) | (lireOctetDS(cas, v + 1) << 8))[alea(3)];
  },
  porte_en_mur_carte: (cas) => { cas.etat.ax = alea(256); motDS(cas, 0x37eb, 320 * alea(150) + alea(300)); },
  image_cible: (cas) => { motDS(cas, 0x3fd4, 0x4d4a + 10 * alea(32)); },
  image_personnage: (cas) => { octetDS(cas, 0x3fa7, alea(5)); },
  fin_tir: (cas) => { cas.etat.di = 0x4663 + 26 * alea(4); octetDS(cas, 0x3fb7, [0, 1, 0x20, 0x21][alea(4)]); },
  retire_or_mine: (cas) => { cas.etat.di = 0x4663 + 26 * alea(4); octetDS(cas, 0x3f92, alea(18)); octetDS(cas, cas.etat.di + 0x0f, alea(256)); },
  choix_arme_mort: (cas) => {
    cas.etat.di = 0x4663 + 26 * alea(4);
    cas.etat.dx = 1 << alea(7);
    octetDS(cas, cas.etat.di + 0x14, alea(256));
  },
  plateau_ciblage: (cas) => { octetDS(cas, 0x3f91, alea(2)); },
  // Boîtes de message : un vrai message ; pour les routines de dessin, la boîte mesurée comme le
  // fait affiche_message, les barres entre ouvertes et fermées, l'attente du choix ou non, le
  // curseur sur un bouton ou à côté ; commandes au hasard (clic, bouton droit).
  ...Object.fromEntries(['affiche_message', 'dessine_boite_message', 'restaure_boite', 'restaure_lignes', 'dessine_rouleau',
    'dessine_boutons', 'dessine_bouton', 'texte_sous_curseur', 'longueur_texte', 'attente_briefing'].map((nom) => [nom, (cas) => {
    const numero = NUMEROS_MESSAGES[alea(NUMEROS_MESSAGES.length)];
    const boite = preparerBoite(cas, numero);
    const bouton = boite.boutons[alea(boite.boutons.length)];
    const [x, y] = alea(3) ? [8 * bouton.colonne + 4 + alea(8), 8 * bouton.ligne + alea(8)] : [alea(320), alea(200)];
    motDS(cas, 0x3993, x); motDS(cas, 0x3995, y);
    octetDS(cas, 0x3992, [0, 0, 0x10, 0x20, 0x30][alea(5)]);
    octetDS(cas, 0xad3b, alea(2));
    cas.etat.bx = nom === 'affiche_message' ? numero : bouton.adresse;
    cas.etat.bp = bouton.texte;
    cas.etat.ax = [boite.haut, boite.bas, alea(200)][alea(3)];
    cas.etat.cx = 1 + alea(40);
    cas.etat.di = 320 * alea(150) + alea(160);
    if (nom === 'affiche_message') {
      const surBouton = alea(3) !== 0;
      cas.souris = surBouton ? { x: 8 * bouton.colonne + 4, y: 8 * bouton.ligne + 4 } : { x: 4, y: 4 };
      cas.boutons = Array.from({ length: 8 }, (_, k) => (k % 2 ? (surBouton ? 1 : 2) : 0));
    }
  }])),
  clic_tour: clicEnCours,
  commandes_tour: clicEnCours,
  fin_tour: (cas) => {
    if (alea(4)) { octetDS(cas, 0x3fc8, 0); octetDS(cas, 0x3fc2, 0); }
  },
  // Page d'objets : BX zone cliquée (2 à 24), 12 objets au hasard (numéro × 2, bit 0x80 en
  // service, FFFFh vide), personnage courant (4 : Sir Ragnar), icône d'attaque allumée ou non.
  // Une fois sur deux, un mort-vivant sur une des 30 premières cases vues, dans la zone du héros
  // (eau bénite).
  // Trousse à outils : pièges (31h à 37h) sur la case du héros et ses voisines, souvent dans sa
  // zone ; héros courant au hasard (le nain réussit toujours), points de corps de 0 à 3.
  trousse_outils: (cas) => {
    const fiche = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
    const [hx, hy] = heroCoord(cas);
    const zone = lireOctetDS(cas, 0x546f + hy * 26 + hx) & 0x3f;
    octetDS(cas, fiche + 3, zone);
    octetDS(cas, fiche + 6, [0, 1, 1, 2, 3][alea(5)]);
    octetDS(cas, 0x3fa7, alea(5));
    for (const [dx, dy] of [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const [x, y] = [hx + dx, hy + dy];
      if (x < 0 || x > 25 || y < 0 || y > 18) continue;
      octetDS(cas, 0x586f + y * 26 + x, alea(3) === 0 ? 0x31 + alea(7) : 0);
    }
    cas.etat.di = fiche;
  },
  // Choix d'un sort : fiche de l'un des 4 héros, sort 1 à 13 (le génie souvent) ; la souris sur l'un
  // des trois boutons du menu du génie (révéler, attaquer, annuler), ou à côté.
  ...Object.fromEntries(['choix_sort', 'menu_genie'].map((nom) => [nom, (cas) => {
    cas.etat.di = 0x4663 + 26 * alea(4);
    cas.etat.ax = (cas.etat.ax & 0xff00) | (alea(2) ? 6 : 1 + alea(13));
    cas.souris = { x: 80, y: [92, 100, 116, 60][alea(4)] };
  }])),
  // Écran de l'inventaire : héros courant (parfois Sir Ragnar), catégories ou sorts, objets et sorts
  // au hasard ; la souris passe des cartes aux cases d'objets et à la sortie, clics gauches puis un
  // clic droit.
  ...Object.fromEntries(['inventaire_sorts', 'page_categories', 'ferme_inventaire', 'page_objets', 'boucle_objets'].map((nom) => [nom, (cas) => {
    const personnage = alea(8) === 0 ? 4 : alea(4);
    const fiche = 0x4663 + 26 * personnage;
    octetDS(cas, 0x4637, fiche & 0xff); octetDS(cas, 0x4638, fiche >> 8);
    octetDS(cas, 0x3fa7, personnage);
    octetDS(cas, 0xad67, [0, 1, 2, 3, 5][alea(5)]);
    for (const champ of [0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x11, 0x12, 0x13, 0x17]) octetDS(cas, fiche + champ, alea(256));
    for (let n = 0; n < 12; n++) {
      const objet = alea(4) === 0 ? 0xffff : (2 * alea(36)) | (alea(3) === 0 ? 0x80 : 0);
      octetDS(cas, 0xad6a + 2 * n, objet & 0xff); octetDS(cas, 0xad6b + 2 * n, objet >> 8);
    }
    octetDS(cas, 0xad68, 0x6a + 2 * alea(12)); octetDS(cas, 0xad69, 0xad);
    const positions = [{ x: 96, y: 111 }, { x: 168, y: 111 }, { x: 240, y: 111 }, { x: 304, y: 188 }];
    for (let k = 0; k < 6; k++) positions.push({ x: 60 + 40 * k, y: 104 }, { x: 60 + 40 * k, y: 144 });
    const parcours = Array.from({ length: 6 }, () => positions[alea(positions.length)]);
    cas.souris = { ...parcours[0], parcours, finale: { x: 304, y: 188 } };
    cas.boutons = Array.from({ length: 2 * (2 + alea(6)) }, (_, k) => (k % 2 ? 1 + (alea(5) === 0 ? 1 : 0) : 0));
  }])),
  // Page d'objets : cases vides ou objets (numéro × 2, bit 0x80 en service) au hasard.
  dessine_objets: (cas) => {
    for (let n = 0; n < 12; n++) {
      const objet = alea(4) === 0 ? 0xffff : (2 * alea(40)) | (alea(3) === 0 ? 0x80 : 0);
      octetDS(cas, 0xad6a + 2 * n, objet & 0xff); octetDS(cas, 0xad6b + 2 * n, objet >> 8);
    }
  },
  piege_case: (cas) => {
    const [hx, hy] = heroCoord(cas);
    const [x, y] = [Math.min(25, hx + alea(3)), Math.min(18, hy + alea(3))];
    octetDS(cas, 0x586f + y * 26 + x, alea(2) ? 0x30 + alea(9) : 0);
    cas.etat.cx = (y << 8) | x;
    cas.etat.dx = (cas.etat.dx & 0xff00) | (alea(3) ? lireOctetDS(cas, 0x546f + y * 26 + x) & 0x3f : alea(64));
  },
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
  // Panneau d'icônes : états des 12 icônes au hasard (normale, enfoncée, grisée, cachée), héros
  // courant parmi les 5 fiches, action faite ou non, baguette de rappel, monstres éveillés dans la
  // zone du héros.
  ...Object.fromEntries(['icones_actives', 'icones_etat', 'icones_init', 'icones_selon_situation', 'survol_icones', 'relache_icones'].map((nom) => [nom, (cas) => {
    for (let i = 0; i < 12; i++) {
      octetDS(cas, 0x4277 + 12 * i + 6, [0x01, 0x0b, 0x0b, 0x1c, 0xff, 0xfe][alea(6)]);
      octetDS(cas, 0x4277 + 12 * i + 7, alea(2));
    }
    const personnage = alea(5);
    const fiche = 0x4663 + 26 * personnage;
    octetDS(cas, 0x4637, fiche & 0xff); octetDS(cas, 0x4638, fiche >> 8);
    octetDS(cas, 0x3fa7, alea(4) ? personnage : alea(5));
    octetDS(cas, 0x3f9b, alea(16));
    octetDS(cas, 0x402c, alea(3) === 0 ? 1 : 0);
    const zone = lireOctetDS(cas, 0x3f94);
    for (let n = 0; n < 32; n++) {
      if (alea(8) === 0) { octetDS(cas, 0x4d4a + 10 * n + 3, zone); octetDS(cas, 0x4d4a + 10 * n + 6, alea(3) ? 0 : 1 + alea(4)); }
    }
    if (nom === 'icones_etat') {
      cas.etat.di = alea(2) ? 0x4277 + 12 * alea(12) : 0x4277;
      cas.etat.cx = alea(8) ? 1 + alea(12) : alea(3) ? alea(256) : 0;
      cas.etat.ax = (cas.etat.ax & 0xff00) | [1, 0x0b, 0x1c, 0xff][alea(4)];
    }
  }])),
  // Mort d'un monstre : type au hasard (souvent un type à routine de mort), sur une case du plateau ;
  // or du héros courant parfois au plafond (9999).
  retire_monstre: (cas) => {
    const monstre = 0x4d4a + 10 * alea(32);
    const type = alea(2) ? [8, 10, 14, 15, 16, 17, 18, 19, 22, 26][alea(10)] : alea(27);
    octetDS(cas, monstre + 9, type);
    const caseZones = 0x546f + alea(494);
    octetDS(cas, monstre + 4, caseZones & 0xff); octetDS(cas, monstre + 5, caseZones >> 8);
    const fiche = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
    if (alea(4) === 0) { octetDS(cas, fiche + 9, 0x0f); octetDS(cas, fiche + 10, 0x27); }
    cas.etat.si = monstre;
  },
  // Brume de la mort : un monstre au bord du plateau ou ailleurs (x 0 à 25, y 0 à 18, parfois
  // au-delà), direction au hasard.
  ...Object.fromEntries(['brume_gauche', 'brume_haut', 'brume_droite_haut', 'brume_gauche_2', 'brume_bas', 'brume_droite'].map((nom) => [nom, (cas) => {
    const monstre = 0x4d4a + 10 * alea(32);
    octetDS(cas, monstre + 1, alea(3) ? [0, 1, 23, 24, 25][alea(5)] : alea(256));
    octetDS(cas, monstre + 2, alea(3) ? [0, 1, 17, 18][alea(4)] : alea(19));
    octetDS(cas, 0x3fe6, alea(6));
    cas.etat.di = monstre;
  }])),
  // Brume sur la case d'un héros (souvent), points de corps de 0 à 3, héros présents ou non.
  brume_de_mort: (cas) => {
    const monstre = 0x4d4a + 10 * alea(32);
    const [x, y] = [alea(26), alea(19)];
    octetDS(cas, monstre + 1, x); octetDS(cas, monstre + 2, y);
    for (let n = 0; n < 5; n++) {
      const fiche = 0x4663 + 26 * n;
      octetDS(cas, fiche, alea(4) ? 1 : 0);
      octetDS(cas, fiche + 6, alea(4));
      if (alea(3) === 0) { octetDS(cas, fiche + 1, x); octetDS(cas, fiche + 2, alea(4) ? y : alea(19)); }
    }
    cas.etat.di = monstre;
  },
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
  // Moteur des sprites : sprites libres, posés ou animés, profondeurs proches (places prises),
  // scripts d'animation pris dans les données, tailles et positions tirées au hasard.
  ...Object.fromEntries(['sprite_libre', 'ordonne_sprites', 'dessine_sprites', 'dessine_sprite', 'anime_sprites', 'anime_sprite',
    'restaure_tampon'].map((nom) => [nom, (cas) => {
    const mot = (offset, valeur) => { octetDS(cas, offset, valeur & 0xff); octetDS(cas, offset + 1, valeur >> 8); };
    const lireMot = (offset) => lireOctetDS(cas, offset) | (lireOctetDS(cas, offset + 1) << 8);
    for (let n = 0; n < 14; n++) {
      const sprite = 0x4bc6 + 23 * n;
      if (alea(3) === 0) continue;                       // sprite d'origine
      octetDS(cas, sprite, [0, 0, 1, 2][alea(4)]);
      octetDS(cas, sprite + 1, alea(4) === 0 ? 0 : alea(3) ? 30 + alea(6) : alea(130));
      mot(sprite + 2, alea(280)); octetDS(cas, sprite + 4, alea(170));
      octetDS(cas, sprite + 6, 1 + alea(16)); octetDS(cas, sprite + 7, 1 + alea(16));
      mot(sprite + 8, lireMot([0x5e29, 0x5e2b, 0x5e2d][alea(3)]));
      mot(sprite + 0x0a, 0x4000 + alea(0x1000));
      mot(sprite + 0x0c, alea(0x8000));
      mot(sprite + 0x12, 0x4663 + 26 * alea(5) + 8);
      // un script fabriqué : image, puis une commande
      if (alea(2)) {
        const script = 0x4000 + alea(0x1000);
        mot(sprite + 0x0a, script);
        octetDS(cas, script, alea(60));
        octetDS(cas, script + 1, [0xfc, 0xfd, 0xfe, 0xff, alea(60)][alea(5)]);
        mot(script + 2, alea(0x10000));
      }
    }
    // copie_image d'une largeur ou d'une hauteur nulle copie 65 536 lignes ou colonnes : le cas
    // durerait au-delà de LIMITE.
    for (let n = 0; n < 14; n++) {
      const sprite = 0x4bc6 + 23 * n;
      if (lireOctetDS(cas, sprite + 6) === 0) octetDS(cas, sprite + 6, 8);
      if (lireOctetDS(cas, sprite + 7) === 0) octetDS(cas, sprite + 7, 8);
    }
    octetDS(cas, 0x3f99, alea(5) === 0 ? 1 : 0);
    const sprite = 0x4bc6 + 23 * alea(14);
    cas.etat.si = sprite;
    cas.etat.ax = (cas.etat.ax & 0xff00) | lireOctetDS(cas, sprite);
  }])),
  // Vue du plateau : portes semées (secrètes, ouvertes, vues de face), case de la fenêtre et case
  // dessinée tirées au hasard, zone nouvellement révélée ou non, sols spéciaux.
  ...Object.fromEntries(['affiche_zone_heros', 'marque_zone_vue', 'dessine_case_vue', 'murs_case_vue', 'sprite_porte', 'portes_avant_case',
    'murs_case', 'copie_mur_gauche', 'copie_mur_haut', 'source_mur_gauche', 'source_mur_haut', 'source_mur', 'dessine_sol_case', 'copie_sol',
    'redessine_vue', 'redessine_plateau', 'place_personnages', 'place_personnage', 'sprite_occupant', 'prepare_meuble', 'place_sprite_case',
    'image_personnage_sprite', 'adresse_case_perso', 'position_sprite_case', 'rang_case_heros', 'bords_zone', 'revele_derriere_porte'].map((nom) => [nom, (cas) => {
    if (alea(2)) semerPortesEtPieges(cas);
    for (let n = 0; n < 60; n++) {
      const index = alea(494);
      octetDS(cas, 0x566f + index, [0x80, 0x40, 0x20, 0x10, 0x21, 0x11, 0x2d, 0x1d, 0x29, 0x30, 0x3c, 0x34, 0xf0][alea(13)] | (alea(2) ? 0x04 : 0));
    }
    for (let n = 0; n < 20; n++) {
      const index = alea(494);
      octetDS(cas, 0x586f + index, 0x30 + alea(12));
    }
    if (alea(2)) semerObstacles(cas);
    const index = alea(494);
    const caseDessinee = 0x566f + index;
    octetDS(cas, 0x3fde, caseDessinee & 0xff); octetDS(cas, 0x3fdf, caseDessinee >> 8);
    if (nom === 'murs_case_vue' && alea(2)) octetDS(cas, caseDessinee, [0x21, 0x11, 0x2d, 0x1d, 0x29, 0x25, 0x15, 0x01][alea(8)]);
    octetDS(cas, 0x3f93, alea(30));
    octetDS(cas, 0x3f94, alea(43));
    octetDS(cas, 0x3f9e, alea(3) ? 0 : alea(256));
    const position = 0x1438 + 320 * alea(100) + alea(200);
    octetDS(cas, 0x3fe2, position & 0xff); octetDS(cas, 0x3fe3, position >> 8);
    cas.etat.bx = (nom === 'revele_derriere_porte' ? 0x566f : 0x546f) + index;
    cas.etat.ax = (cas.etat.ax & 0xff00) | (nom === 'marque_zone_vue' ? alea(43) : 4 * alea(16));
    if (nom === 'copie_mur_gauche' || nom === 'copie_mur_haut' || nom === 'copie_sol') {
      cas.etat.dx = [0x7e00, 0x82e0, 0x87c0, 0x8ca0][alea(4)];
      cas.etat.cx = alea(2) ? 0x34 : 0x2c;
    }
    if (nom === 'source_mur') cas.etat.dx = alea(2) ? 0x447a : 0x447e;
    // Sprites : occupant de la case dessinée (monstre, objet, meuble), meubles déjà décompressés ou
    // non, pas en cours, 2e quête (Sir Ragnar), sprite et fiche d'un personnage.
    const occupant = [0, 1 + alea(6), 0x30 + alea(27), 0x4b + alea(14), 0x4b + alea(14)][alea(5)];
    octetDS(cas, caseDessinee + 0x200, occupant);
    const meubles = [0, 0x4b + alea(14)];
    const cache = meubles[alea(2)];
    octetDS(cas, 0x0e58, cache); octetDS(cas, 0x0e59, 0);
    const cache2 = alea(2) ? 0 : 0x4b + alea(14);
    octetDS(cas, 0x0e5a, cache2); octetDS(cas, 0x0e5b, 0);
    if (nom === 'prepare_meuble') {                        // le code du meuble, empilé par sprite_occupant
      const code = [0x4b + alea(14), cache, cache2][alea(3)] || 0x4b;
      cas.etat.ax = code;
      cas.empiler = [code];
    }
    octetDS(cas, 0x40cc, alea(2) ? 0xff : alea(4));
    if (alea(4) === 0) octetDS(cas, 0x3f92, 1);
    const personnage = alea(5);
    cas.etat.di = [0x4663, 0x467d, 0x4697, 0x46b1, 0x46cb][personnage];
    if (nom !== 'image_personnage_sprite') cas.etat.si = [0x4bc6, 0x4bdd, 0x4bf4, 0x4c0b, 0x4cf1][personnage];
    if (alea(2)) { const fiche = cas.etat.di; octetDS(cas, 0x4637, fiche & 0xff); octetDS(cas, 0x4638, fiche >> 8); }
    if (alea(4)) {
      const fiche = cas.etat.di;
      octetDS(cas, fiche, 1 + alea(3));
      const x = lireOctetDS(cas, fiche + 1) % 26; const y = lireOctetDS(cas, fiche + 2) % 19;
      octetDS(cas, fiche + 1, x); octetDS(cas, fiche + 2, y);
      octetDS(cas, 0x3f94, lireOctetDS(cas, 0x546f + y * 26 + x) & 0x3f);
    }
    if (nom === 'image_personnage_sprite') cas.etat.ax = (cas.etat.ax & 0xff00) | alea(60);
  }])),
  // Désignation sur la carte : cases vues, monstres, héros et pièges semés, curseur sur la carte
  // (parfois hors d'elle ou sur l'icône d'annulation), sort en cours ou non.
  ...Object.fromEntries(['designe_case', 'mode_regarder', 'adresse_monstre'].map((nom) => [nom, (cas) => {
    for (let i = 0; i < 494; i++) if (alea(2)) octetDS(cas, 0x546f + i, lireOctetDS(cas, 0x546f + i) | 0x40);
    semerObstacles(cas);
    if (alea(2)) semerPortesEtPieges(cas);
    for (let n = 0; n < 30; n++) octetDS(cas, 0x586f + alea(494), [0x30, 0x31, 0x38, 0x3a, 0x40, 0x4b + alea(14)][alea(6)]);
    octetDS(cas, 0x3fae, alea(2));
    const [x, y] = alea(8) === 0 ? [224 + alea(16), 180 + alea(16)] : alea(8) === 0 ? [alea(320), alea(200)] : [56 + alea(208), 16 + alea(152)];
    cas.souris = { x, y };
    octetDS(cas, 0x47e9, y); octetDS(cas, 0x47ea, 0);   // ligne lue par designe_case
    if (alea(2)) {
      // un héros sous le curseur
      const fiche = 0x4663 + 26 * alea(5);
      octetDS(cas, fiche, 1); octetDS(cas, fiche + 1, (x - 56) >> 3); octetDS(cas, fiche + 2, (y - 16) >> 3);
    }
    else if (alea(2) && x >= 56 && y >= 16 && y < 168) {
      // un monstre de la 1re quête sous le curseur, dans une case vue
      const caseZones = 0x546f + ((y - 16) >> 3) * 26 + ((x - 56) >> 3);
      octetDS(cas, caseZones, lireOctetDS(cas, caseZones) | 0x40);
      octetDS(cas, caseZones + 0x400, 1 + alea(6));
    }
    if (nom === 'designe_case' && alea(4) === 0) cas.boutons = [1];
    cas.etat.ax = (cas.etat.ax & 0xff00) | (1 + alea(32));
  }])),
  // Carte : cases vues (40h) et bordées (80h) semées sur le plateau de la 1re quête, occupants
  // d'origine et quelques monstres ; carte simplifiée une fois sur trois ; case visée au hasard pour
  // les routines d'une seule case.
  ...Object.fromEntries(['dessine_carte', 'sol_carte', 'murs_carte', 'occupant_carte', 'tuile_murs', 'tuile_carte', 'copie_tuile_carte',
    'marque_case_vue', 'marque_case_courante'].map((nom) => [nom, (cas) => {
    for (let i = 0; i < 494; i++) {
      const tirage = alea(4);
      if (tirage === 0) octetDS(cas, 0x546f + i, lireOctetDS(cas, 0x546f + i) | 0x40);
      else if (tirage === 1) octetDS(cas, 0x546f + i, lireOctetDS(cas, 0x546f + i) | 0x80);
    }
    if (alea(2)) semerObstacles(cas);
    octetDS(cas, 0x3fb0, alea(3) === 0 ? 1 : 0);
    const index = alea(494);
    cas.etat.bx = 0x546f + index;
    octetDS(cas, 0x37ed, Math.floor(index / 26)); octetDS(cas, 0x37ee, 0);
    octetDS(cas, 0x37ef, index % 26); octetDS(cas, 0x37f0, 0);
    const position = 0x1438 + Math.floor(index / 26) * 0xa00 + 8 * (index % 26);
    octetDS(cas, 0x37eb, position & 0xff); octetDS(cas, 0x37ec, position >> 8);
    cas.etat.ax = (cas.etat.ax & 0xff00) | alea(256);
    cas.etat.bp = 0xc500 + 0x40 * alea(40);
    const caseDessinee = 0x566f + (alea(8) ? index : alea(494));
    octetDS(cas, 0x3fde, caseDessinee & 0xff); octetDS(cas, 0x3fdf, caseDessinee >> 8);
  }])),
  // Gros plan du combat : attaquant de chaque type, attaque à distance ou non (hache à main, lance en
  // main), monstre de chaque classe d'image (0 à 10), vivant ou tué ; héros touché ou mort ; pour
  // gros_plan_combat seul, des séquences prises dans les tables.
  ...Object.fromEntries(['animation_combat', 'animation_attaque_monstre', 'gros_plan_combat'].map((nom) => [nom, (cas) => {
    const type = alea(4);
    const fiche = 0x4663 + 26 * type;
    octetDS(cas, 0x3fd6, fiche & 0xff); octetDS(cas, 0x3fd7, fiche >> 8);
    octetDS(cas, fiche + 0x19, type);
    octetDS(cas, fiche + 6, alea(3) ? 1 + alea(4) : 0);
    octetDS(cas, fiche + 0x11, [0, 0x20, 0x40, 0x60, 1 << alea(8)][alea(5)]);
    octetDS(cas, fiche + 0x0e, alea(256));
    octetDS(cas, 0x3fb7, alea(2));
    const monstre = 0x4d4a + 10 * alea(32);
    octetDS(cas, 0x3fd4, monstre & 0xff); octetDS(cas, 0x3fd5, monstre >> 8);
    octetDS(cas, monstre + 8, alea(11));
    octetDS(cas, monstre + 7, alea(2));
    octetDS(cas, monstre + 6, alea(3) ? 1 : 0);
    if (nom === 'gros_plan_combat') {
      const mot = (o) => lireOctetDS(cas, o) | (lireOctetDS(cas, o + 1) << 8);
      const classe = 2 * alea(8);
      cas.etat.cx = mot([0xa1c9, 0xa1d9, 0xa1e9, 0xa1f9, 0xa209][alea(5)] + classe);
      cas.etat.dx = alea(3) === 0 ? 0xa3a4 : alea(2) ? 0xa381 + 7 * type : mot(0xa3ac + 2 * type);
      cas.etat.bx = mot(0xa1b7 + classe);
      octetDS(cas, 0x3fc8, 3 + alea(4));
      const son = [0x2886, 0x29d0][alea(2)];
      octetDS(cas, 0x3fcc, son & 0xff); octetDS(cas, 0x3fcd, son >> 8);
    }
  }])),
  // Mode attaque : icône enfoncée (le plus souvent), un monstre sur une case vue près du héros, sous
  // la souris (parfois la souris sur l'icône d'annulation) ; monstre réveillé ou non, quête de
  // l'extension une fois sur trois, arme en main et artefacts au hasard, or de la mine parfois.
  // Recherche de chemin : case courante autour du héros, cible proche, profondeur et longueur
  // maximale tirées, grille des profondeurs remise à 1Ah ou laissée telle quelle.
  ...Object.fromEntries(['chemin_essaie', 'pas_permis'].map((nom) => [nom, (cas) => {
    const fiche = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
    cas.etat.di = fiche;
    const [hx, hy] = heroCoord(cas);
    octetDS(cas, 0x3ff5, (hx + alea(5) - 2) & 0xff); octetDS(cas, 0x3ff6, (hy + alea(5) - 2) & 0xff);
    octetDS(cas, 0x3ff0, (hx + alea(7) - 3) & 0xff); octetDS(cas, 0x3ff1, (hy + alea(7) - 3) & 0xff);
    octetDS(cas, 0x3ff2, alea(4));
    octetDS(cas, 0x3ff3, nom === 'chemin_essaie' ? 0 : alea(4)); octetDS(cas, 0x3ff4, 0);
    octetDS(cas, 0x3ff9, nom === 'chemin_essaie' ? 2 + alea(7) : alea(12)); octetDS(cas, 0x3ffa, 0);
    if (alea(2)) for (let n = 0; n < 0x200; n++) octetDS(cas, 0xa0e + n, 0x1a);
    if (alea(3) === 0) octetDS(cas, fiche + 0x18, lireOctetDS(cas, fiche + 0x18) | 0x20);
  }])),
  // Panneau et or : or proche de 9999 ou au-delà, déplacement restant, corps et esprit.
  ...Object.fromEntries(['ajoute_or', 'ajoute_or_di', 'chiffre_decimal', 'affiche_or', 'affiche_or_fiche', 'affiche_valeurs_fiche',
    'affiche_corps_esprit'].map((nom) => [nom, (cas) => {
    const fiche = 0x4663 + 26 * alea(5);
    if (alea(2)) { octetDS(cas, 0x4637, fiche & 0xff); octetDS(cas, 0x4638, fiche >> 8); }
    cas.etat.di = fiche;
    const or = [alea(10000), 9999, 9998, 9900 + alea(200), alea(0x10000)][alea(5)];
    for (const f of [fiche, lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8)]) { octetDS(cas, f + 9, or & 0xff); octetDS(cas, f + 10, or >> 8); }
    octetDS(cas, 0x3f9c, alea(3) ? alea(25) : alea(256));
    cas.etat.dx = nom === 'chiffre_decimal' ? [1000, 100, 10, 1 + alea(500)][alea(4)] : alea(300);
    cas.etat.bp = alea(2) ? 0x44e3 : 0xac87;
  }])),
  // Zones : une des tables du jeu, curseur au milieu d'une zone ou n'importe où ; bouton gauche
  // enfoncé ou non, pas en cours ou non. Icônes dans des états variés.
  ...Object.fromEntries(['zone_cliquee', 'zone_sous_curseur'].map((nom) => [nom, (cas) => {
    const table = [0x4337, 0xaa00, 0xaa22, 0xaa82, 0xaaa4, 0xad82, 0xad9a, 0xada4, 0xae04][alea(9)];
    cas.etat.si = table;
    const mot = (o) => lireOctetDS(cas, o) | (lireOctetDS(cas, o + 1) << 8);
    let zones = 0;
    while (mot(table + 8 * zones) !== 0xffff && zones < 40) zones++;
    const zone = table + 8 * alea(Math.max(zones, 1));
    const [x, y] = alea(4) && zones ? [(mot(zone) + mot(zone + 4)) >> 1, (mot(zone + 2) + mot(zone + 6)) >> 1] : [alea(320), alea(200)];
    octetDS(cas, 0x47e7, x & 0xff); octetDS(cas, 0x47e8, x >> 8);
    octetDS(cas, 0x47e9, y & 0xff); octetDS(cas, 0x47ea, y >> 8);
    cas.souris = { x, y };
    octetDS(cas, 0x3992, alea(2) ? 0x10 : 0);
    octetDS(cas, 0x3f98, alea(4) ? 0 : 2);
  }])),
  dessine_icones: (cas) => {
    for (let n = 0; n < 12; n++) octetDS(cas, 0x4277 + 12 * n + 6, [0x01, 0x0b, 0x1c, 0xff][alea(4)]);
    const fiche = 0x4663 + 26 * alea(4);
    octetDS(cas, 0x4637, fiche & 0xff); octetDS(cas, 0x4638, fiche >> 8);
  },
  ...Object.fromEntries(['image_des', 'affiche_deplacement', 'affiche_chiffre', 'efface_des'].map((nom) => [nom, (cas) => {
    octetDS(cas, 0x4b6f, alea(4));
    octetDS(cas, 0x3f9c, alea(25));
    cas.etat.ax = (cas.etat.ax & 0xff00) | alea(10);
    cas.etat.bp = alea(2) ? 0xda25 : 0xda2d;
  }])),
  ordre_trace_heros: (cas) => {
    const sprite = 0x4bc6 + 23 * alea(4);
    octetDS(cas, 0x4639, sprite & 0xff); octetDS(cas, 0x463a, sprite >> 8);
    octetDS(cas, sprite, [0, 1, 2, 2][alea(4)]);
  },
  affiche_nom_portrait: (cas) => { octetDS(cas, 0x3fa7, alea(5)); },
  affiche_des: (cas) => {
    cas.etat.ax = (cas.etat.ax & 0xff00) | alea(11);
    cas.etat.bx = [0x3620, 0x4220, 0x5d20, 0x5f20][alea(4)];
    cas.etat.bp = 320 * alea(150) + alea(200);
    cas.etat.dx = [16, 18, 320 * 18][alea(3)];
  },
  // Portes autour du héros : sa case, celle de droite et celle du dessous, portes fermées,
  // ouvertes ou secrètes, zones derrière ; quêtes 5 et 16 (porte qui réveille), héros en (5, 3).
  ...Object.fromEntries(['ouvre_portes', 'ouvre_portes_case', 'porte_reveille', 'teste_porte_reveille'].map((nom) => [nom, (cas) => {
    const fiche = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
    cas.etat.di = fiche;
    const caseMurs = lireOctetDS(cas, fiche + 4) | (lireOctetDS(cas, fiche + 5) << 8);
    const porte = () => (alea(3) ? 0 : alea(2) ? 0x10 : 0x20) | (alea(3) ? 0 : 0x04) | (alea(3) ? 0 : 0x08) | (alea(2) ? 0 : 0xc0);
    for (const decalage of [0, 1, 26]) octetDS(cas, caseMurs + decalage, alea(3) ? porte() : (decalage === 0 ? 0x30 : decalage === 1 ? 0x10 : 0x20));
    if (alea(3) === 0) octetDS(cas, 0x3f92, alea(2) ? 4 : 15);
    if (alea(4) === 0) { octetDS(cas, fiche + 1, 5); octetDS(cas, fiche + 2, 3 + alea(2)); }
  }])),
  // Portée : cible au contact, en diagonale, à deux cases ou loin, sur la même case ; murs autour du
  // héros ; arme en main (épées, arbalète, hache à main, lance, rien, valeur quelconque).
  portee_attaque: (cas) => {
    const fiche = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
    cas.etat.di = fiche;
    const [hx, hy] = heroCoord(cas);
    const cible = 0x4d4a + 10 * alea(6);
    octetDS(cas, 0x3fd4, cible & 0xff); octetDS(cas, 0x3fd5, cible >> 8);
    const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [0, 0], [2, 0], [0, -3], [5, 4], [-2, 1]][alea(12)];
    octetDS(cas, cible + 1, (hx + dx) & 0xff); octetDS(cas, cible + 2, (hy + dy) & 0xff);
    octetDS(cas, fiche + 0x11, [0, 1, 2, 0x10, 0x20, 0x40, 4, 8, alea(256)][alea(9)]);
    const caseMurs = lireOctetDS(cas, fiche + 4) | (lireOctetDS(cas, fiche + 5) << 8);
    for (const decalage of [0, 1, 26]) octetDS(cas, caseMurs + decalage, alea(2) ? 0 : [0x40, 0x80, 0xc0, 0x10, 0x20][alea(5)]);
  },
  ...Object.fromEntries(['mode_attaque', 'clic_attaque'].map((nom) => [nom, (cas) => {
    const fiche = lireOctetDS(cas, 0x4637) | (lireOctetDS(cas, 0x4638) << 8);
    octetDS(cas, 0x3fa7, alea(6) ? 0 : alea(5));
    octetDS(cas, 0x4289, alea(8) ? 0x1c : 0x0b);
    if (alea(8) === 0) octetDS(cas, fiche + 0x0f, lireOctetDS(cas, fiche + 0x0f) | 0x20);
    else octetDS(cas, fiche + 0x0f, lireOctetDS(cas, fiche + 0x0f) & ~0x20);
    octetDS(cas, fiche + 0x11, alea(2) ? 1 << alea(8) : 0);
    octetDS(cas, fiche + 0x0e, alea(256));
    octetDS(cas, fiche + 0x0d, alea(32));
    octetDS(cas, fiche + 0x12, [0, 0x08, 0x10, 0x18][alea(4)]);
    if (alea(2) === 0) octetDS(cas, 0x3f92, 0x0f + alea(9));
    const [cx, cy] = autourDuHeros(cas);
    const index = cy * 26 + cx;
    octetDS(cas, 0x546f + index, lireOctetDS(cas, 0x546f + index) | 0x40);
    const numero = 1 + alea(6);
    const monstre = 0x4d4a + 10 * (numero - 1);
    octetDS(cas, monstre, 1); octetDS(cas, monstre + 1, cx); octetDS(cas, monstre + 2, cy);
    octetDS(cas, monstre + 6, alea(2) ? 1 : [0, 2, 4, 0x40, 0x80][alea(5)]);
    octetDS(cas, 0x586f + index, numero);
    cas.souris = alea(6) === 0 ? { x: 232, y: 188 } : { x: 56 + 8 * cx + 4, y: 16 + 8 * cy + 4 };
    if (alea(3) === 0) semerObstacles(cas);
  }])),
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
  // Génie qui révèle la pièce : case désignée quelque part sur le plateau, murs et portes semés.
  sort_genie_revele: (cas) => {
    semerPortesEtPieges(cas);
    const caseDesignee = 0x586f + alea(494);
    octetDS(cas, 0x3fd0, caseDesignee & 0xff); octetDS(cas, 0x3fd1, caseDesignee >> 8);
  },
  // Choix des éléments : elfe et enchanteur en jeu ou non, éléments déjà pris au hasard, sorts
  // connus au hasard ; la souris passe d'une carte à l'autre dans un ordre tiré au hasard.
  ...Object.fromEntries(['attribue_sorts', 'choix_elements', 'choisit_element'].map((nom) => [nom, (cas) => {
    octetDS(cas, 0x44a2, [0, 0xff][alea(2)]);
    octetDS(cas, 0x44a3, alea(4) ? [0, 0xff][alea(2)] : alea(256));
    for (const fiche of [0x4697, 0x46b1]) { octetDS(cas, fiche + 0x0b, alea(256)); octetDS(cas, fiche + 0x0c, alea(256)); }
    for (let e = 0; e < 4; e++) octetDS(cas, 0xac13 + e, alea(3) ? 0 : 1 + alea(2));
    if (nom === 'choisit_element') {
      octetDS(cas, 0xab7a, 1 + alea(2));
      octetDS(cas, 0xac13 + alea(4), 0);
      cas.etat.si = alea(2) ? 0x1b4 : 0x1b6;
    }
    const cartes = [{ x: 80, y: 72 }, { x: 224, y: 72 }, { x: 80, y: 152 }, { x: 224, y: 152 }];
    for (let i = 3; i > 0; i--) { const j = alea(i + 1); [cartes[i], cartes[j]] = [cartes[j], cartes[i]]; }
    cas.souris = { ...cartes[0], parcours: cartes };
  }])),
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
let parcoursSouris = null;                   // positions successives de la souris, une par cycle de clics
let positionFinale = null;                   // souris.finale : après la séquence cas.boutons, la souris y reste (clics alternés)
const pilote33 = m.pilote33.bind(m);
m.pilote33 = () => {
  lectures++;
  const rang = Math.floor(lectures / LECTURES_PAR_CLIC);
  if (positionFinale && rang >= sequenceBoutons.length) {
    m.souris.boutons = [0, 1, 0, 2][rang % 4];
    m.souris.x = positionFinale.x * 2;
    m.souris.y = positionFinale.y;
    return pilote33();
  }
  m.souris.boutons = sequenceBoutons[rang % sequenceBoutons.length];
  if (parcoursSouris) {
    const position = parcoursSouris[Math.floor(lectures / (LECTURES_PAR_CLIC * sequenceBoutons.length)) % parcoursSouris.length];
    m.souris.x = position.x * 2;
    m.souris.y = position.y;
  }
  return pilote33();
};
const memoireDeDepart = m.mem.slice();
const machineDeDepart = { t: m.t, vecteurs: new Map(m.vecteurs), poigneeSon: m.poigneeSon, curseurTexte: { ...m.curseur }, memoireLibre: m.memoireLibre, prochainHandle: m.prochainHandle, handles: new Map(m.handles), dac: m.dac.slice() };
const generee = m.table;
// SANS=nom1,nom2 : ces routines restent en version générée (pour isoler la cause d'un écart).
const SANS = new Set((process.env.SANS ?? '').split(',').filter(Boolean));
const lisible = brancherRoutines(generee.slice(),
  Object.fromEntries(Object.entries(ROUTINES_QUEST).filter(([, routine]) => !SANS.has(routine.nom))));

let graine = 12345;
const alea = (n) => { graine = (Math.imul(graine, 1103515245) + 12345) >>> 0; return (graine >>> 8) % n; };

const NUMEROS_MESSAGES = Object.values(MESSAGE);
const motDS = (cas, offset, valeur) => { octetDS(cas, offset, valeur & 0xff); octetDS(cas, offset + 1, (valeur >> 8) & 0xff); };
const lireMotDS = (cas, offset) => lireOctetDS(cas, offset) | (lireOctetDS(cas, offset + 1) << 8);

// Mesure de la boîte du message comme affiche_message (0x88ED) ; renvoie ses boutons.
function preparerBoite(cas, numero) {
  const entete = (lireMotDS(cas, 0x5fc1 + numero) + 0x5fc1) & 0xffff;
  const [colonne, ligne, largeur, hauteur] = [0, 1, 2, 3].map((i) => lireOctetDS(cas, entete + i));
  const lignes = (hauteur - 2) & 0xff;
  const bas = ((ligne << 3) + (lignes << 2)) & 0xff;
  const colonnes = (largeur + (largeur & 1)) & 0xff;
  const ouverture = alea(lignes + 1);
  const [haut, basOuvert] = [(bas - 0x10 - 4 * ouverture) & 0xffff, (bas + 4 * ouverture) & 0xffff];
  motDS(cas, 0xad20, haut); motDS(cas, 0xad22, basOuvert);
  motDS(cas, 0xad24, ((colonne - 3) & 0xff) << 3); motDS(cas, 0xad26, ((ligne - 2) & 0xff) << 3);
  motDS(cas, 0xad28, ((colonnes + 7) & 0xff) << 3); motDS(cas, 0xad2a, ((hauteur + 4) & 0xff) << 3);
  octetDS(cas, 0xad2c, lignes + 1);
  motDS(cas, 0xad2d, (((ligne - 2) & 0xff) << 3) * 320 + (((colonne - 3) & 0xff) << 3));
  octetDS(cas, 0xad2f, (ligne << 3) & 0xff); octetDS(cas, 0xad30, colonne);
  motDS(cas, 0xad31, ((ligne << 3) & 0xff) * 320 + ((colonne << 3) & 0xff));
  motDS(cas, 0xad33, (((colonnes + 7) & 0xff) << 7) & 0xffff);
  octetDS(cas, 0xad35, lignes); octetDS(cas, 0xad36, colonnes + 2);
  motDS(cas, 0xad37, entete + 4);
  let fin = 0;
  while (lireMotDS(cas, entete + fin) !== 0xffff) fin += 2;
  motDS(cas, 0xad39, entete + fin + 2);
  const boutons = [];
  for (let b = entete + 4; lireMotDS(cas, b) !== 0xffff && boutons.length < 8; b += 6) {
    boutons.push({ adresse: b, colonne: lireOctetDS(cas, b), ligne: lireOctetDS(cas, b + 1), texte: (lireMotDS(cas, b + 2) + 0x5fc1) & 0xffff });
  }
  if (!boutons.length) boutons.push({ adresse: entete + 4, colonne: 0, ligne: 0, texte: entete + fin + 2 });
  return { haut, bas: basOuvert, boutons };
}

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
  mot(0x3fea, 2 + (alea(0xff) & 0xfe));              // message_en_attente (pair : un numéro impair n'est pas un message) ; remis à 0 par un téléport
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

const PERIODE_FRAPPE = 200000;              // instructions entre deux frappes de cas.frappes

// Port 201h (manette) : la suite des valeurs lues donnée par le scénario, la dernière répétée.
// Sans scénario, la machine répond F0h (axes à 0, boutons relâchés).
let lecturesManette = null;
const entreeMachine = m.entree.bind(m);
m.entree = (port, taille) => {
  if (port !== 0x201 || !lecturesManette) return entreeMachine(port, taille);
  return lecturesManette.length > 1 ? lecturesManette.shift() : lecturesManette[0];
};

function executer(table, adresse, fin, { etat, memoire, clicGauche, souris, boutons, segments, relacheTouches, fichierOuvert, interruption, frappes, manette, empiler = [], absent, memoireLibre, touchesBios = [], sansSouris }) {
  m.mem.set(memoire);
  m.prochainHandle = machineDeDepart.prochainHandle;     // fichiers ouverts : même numéro dans les deux versions
  m.poigneeSon = machineDeDepart.poigneeSon;             // morceaux lancés : même poignée
  m.memoireLibre = memoireLibre ?? machineDeDepart.memoireLibre;   // blocs alloués par DOS : mêmes segments
  Object.assign(m.curseur, machineDeDepart.curseurTexte);  // texte DOS : même position d'écriture
  m.tamponBios = [...touchesBios];                     // touches lues par l'int 16h
  m.vecteurs = new Map(machineDeDepart.vecteurs);         // vecteurs d'interruption détournés
  if (sansSouris) m.vecteurs.set(0x33, [0, 0]);          // pas de pilote de souris
  m.handles = new Map(machineDeDepart.handles);
  if (fichierOuvert) {                                 // un fichier déjà ouvert (copie : le jeu chargé reste intact)
    const octets = (m.fichiers.get(fichierOuvert) ?? new Uint8Array(0)).slice();
    m.handles.set(m.prochainHandle++, { nom: fichierOuvert, octets, position: 0, modifie: false });
  }
  m.dac.set(machineDeDepart.dac);
  lecturesManette = manette ? [...manette] : null;
  for (const [r, v] of Object.entries(etat)) m[r] = v;
  m.ds = m.es = DS;
  if (segments) Object.assign(m, segments);          // ES ou DS fixés par le scénario
  m.ss = PILE;
  m.lisibles = [];
  m.souris.boutons = 0;
  m.souris.x = souris ? souris.x * 2 : 124 * 2;      // par défaut : bouton OUI de « VOULEZ-VOUS ATTAQUER A NOUVEAU? »
  m.souris.y = souris ? souris.y : 100;
  if (interruption) {                                // gestionnaire d'interruption : drapeaux et CS sous l'adresse
    m.push(m.drapeaux());
    m.push(m.cs);
  }
  m.push(RETOUR);
  for (const valeur of empiler) m.push(valeur);      // valeurs laissées sur la pile par l'appelant
  const fichiersAvant = new Map(m.fichiers);            // fichiers écrits : rendus après le cas
  // Un fichier absent (disquette retirée), remis après absent.duree instructions ; ou, avec
  // absent.octets, remplacé pendant tout le cas.
  const fichierAbsent = absent ? m.fichiers.get(absent.nom) : undefined;
  if (absent?.octets) m.fichiers.set(absent.nom, absent.octets);
  else if (absent) m.fichiers.delete(absent.nom);
  m.t = machineDeDepart.t;                           // même instant de départ : attentes de trame comparables
  const t = m.t;
  m.pas = 1e12;
  let ip = adresse;
  let erreur = null;
  try {
    // Cas pairs : clics droits seulement (OK, ou NON aux questions). Cas impairs : le curseur est
    // sur le bouton OUI des questions, et clics gauche et droit alternent.
    sequenceBoutons = boutons ?? (clicGauche ? [0, 1, 0, 2] : [0, 2]);
    positionFinale = boutons !== undefined ? souris?.finale ?? null : null;
    parcoursSouris = souris?.parcours ?? null;
    lectures = 0;
    const fins = new Set([].concat(fin ?? []));    // fin : une adresse ou une liste
    let dernierTemps = m.t;
    let immobile = 0;
    while (ip !== RETOUR && !fins.has(ip)) {
      if (m.t > t + LIMITE) { erreur = 'trop long'; break; }
      if (m.t === dernierTemps) {                        // le temps n'avance plus : attente d'une touche BIOS
        if (++immobile > IMMOBILE_MAX) { erreur = 'bloqué'; break; }
      } else { immobile = 0; dernierTemps = m.t; }
      if (relacheTouches !== undefined && m.t > t + relacheTouches) {   // toutes les touches relâchées
        m.mem.fill(0, DS * 16 + 0x3912, DS * 16 + 0x3992);
      }
      if (frappes) {                                   // une touche par période : enfoncée, puis relâchée
        const demi = Math.floor((m.t - t) / (PERIODE_FRAPPE / 2));
        m.mem.fill(0, DS * 16 + 0x3912, DS * 16 + 0x3992);
        const code = frappes[demi >> 1];
        if (code !== undefined && demi % 2 === 0) m.mem[DS * 16 + 0x3912 + code] = 1;
      }
      if (absent && fichierAbsent && m.t > t + absent.duree && !m.fichiers.has(absent.nom)) m.fichiers.set(absent.nom, fichierAbsent);
      const f = table[ip];
      if (!f) throw new Error(`IP ${ip.toString(16)} hors du code`);
      const avant = m.t;
      ip = f(m, ip);
      if (PROFIL) PROFIL.set(`${table === generee ? 'g' : 'l'} ${f.name}`, (PROFIL.get(`${table === generee ? 'g' : 'l'} ${f.name}`) ?? 0) + m.t - avant);
    }
  } catch (e) {
    erreur = e.message;
  }
  m.fichiers.clear();
  for (const [nom, octets] of fichiersAvant) m.fichiers.set(nom, octets);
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
  let dureeLisible = 0;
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
    dureeLisible += b.duree;
    const differences = [];
    if (a.erreur !== b.erreur) differences.push(`erreur ${a.erreur} au lieu de ${b.erreur}`);
    if (a.ip !== b.ip) differences.push(`fin en ${hex(a.ip)} au lieu de ${hex(b.ip)}`);
    for (const r of [...routine.sortie, 'sp']) if (lire(a, r) !== lire(b, r)) differences.push(`${r} ${hex(lire(a, r))} au lieu de ${hex(lire(b, r))}`);
    for (let x = 0; x < a.memoire.length; x++) {
      if (x >= PILE * 16 && x < PILE * 16 + 0x10000) continue;
      if (a.memoire[x] !== b.memoire[x]) {
        const lieu = x >= DS * 16 && x < DS * 16 + 0x10000 ? `DS:${hex(x - DS * 16)}` : hex(x);
        differences.push(`${lieu} ${a.memoire[x]} au lieu de ${b.memoire[x]}`);
        if (!process.env.DETAIL || differences.length > 40) break;
      }
    }
    if (differences.length && a.erreur) differences.push(`arrêt de la version générée : ${a.erreur}`);
    if (process.env.DETAIL && a.erreur) console.log(`cas ${k} : arrêt ${a.erreur} en ${hex(a.ip)}, lisible en ${hex(b.ip)}, bp ${hex(a.bp)} sp ${hex(a.sp)}, pile ${[0, 2, 4, 6, 8, 10, 12, 14].map((i) => hex(a.memoire[PILE * 16 + a.sp + i] | (a.memoire[PILE * 16 + a.sp + i + 1] << 8))).join(" ")}`);
    if (differences.length) { ecarts++; exemple ||= `cas ${k} : ${differences.join(', ')}`; }
  }
  echecs += ecarts;
  const moyenne = Math.round(duree / CAS);
  const bilan = ecarts ? `${ecarts} écarts sur ${CAS} (attendu : ${exemple})` : `identique sur ${CAS} cas`;
  if (PROFIL) {
    const noms = new Set([...PROFIL.keys()].map((k) => k.slice(2)));
    for (const nom of noms) {
      const g = PROFIL.get(`g ${nom}`) ?? 0, l = PROFIL.get(`l ${nom}`) ?? 0;
      if (Math.abs(g - l) > 100 * CAS) console.log(`  ${nom.padEnd(40)} générée ${Math.round(g / CAS)}, lisible ${Math.round(l / CAS)}`);
    }
    PROFIL.clear();
  }
  console.log(`${routine.nom.padEnd(24)} ${bilan}${erreurs ? `, dont ${erreurs} arrêts dans la version générée` : ''}${TEMOIN !== null ? `, témoin changé ${temoins} fois` : ''} ; durée générée ${moyenne}${process.env.DUREES ? `, lisible ${Math.round(dureeLisible / CAS)}` : ''}`);
}
process.exit(echecs ? 1 : 0);
