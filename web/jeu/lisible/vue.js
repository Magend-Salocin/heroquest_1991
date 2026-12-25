// Vue du plateau dans QUEST.EXE : la fenêtre de 6 × 5 cases autour du coin de la zone du héros,
// en perspective. Écran : original/notes/02-ecrans.md.
//
// Les 30 cases de la fenêtre sont parcourues dans l'ordre DS:49D6 (du fond vers l'avant). Seules
// celles de la zone du héros sont dessinées : sol, murs et portes du haut et de gauche copiés dans
// le tampon, occupant en sprite, bords de la zone, puis portes de droite et du bas en sprites
// (devant les personnages). index_case_courante (DS:3F93) suit la case dans la fenêtre ; elle donne
// la position à l'écran (DS:4119, 4 octets : y, x) et la profondeur des sprites (3 × index).

import { Module, QUEST, SEGMENT } from './module.js';
import { OCTET, MOT, definirVariables } from './donnees.js';

definirVariables({
  indexCaseCourante: [0x3f93, OCTET],    // case de la fenêtre en cours de dessin (0 à 29)
  spritesFiges: [0x3f99, OCTET],
  ecranCaseCourante: [0x3fe2, MOT],      // position dans le tampon du sol de la case
  meubleCache: [0x0e58, MOT],
  meubleCache2: [0x0e5a, MOT],
});

// image_cible et image_personnage (code mort) : numéro d'image par type de monstre ou par
// personnage, puis source (4 octets par image) et placement (position, largeur, hauteur) par ligne.
const IMAGES_PORTRAITS = { monstres: 0x45ba, personnages: 0x45b5 };
const SOURCES_PORTRAITS = 0x4f3a;
const PLACEMENT_PORTRAITS = { position: 0x4efe, largeur: 0x4ec4, hauteur: 0x4e8a };
const SEGMENTS_PORTRAITS = { monstres: 0x5e29, personnages: 0x5e25 };   // seg_monsters, seg_shopsp
const POSITION_TUILE_CARTE = 0x37eb;
const LIGNE_CARTE = 0x37ed;
const SEGMENT_IMAGE = 0x374e;
const TAMPON_ECRAN = 0x1463;            // relatif au chargement du programme
const ORDRE_CASES_VUE = 0x49d6;          // 30 décalages depuis la case du coin
const CASES_VUE = 30;
const POSITION_CASES = 0x4119;
const ZONE = 0x3f;
const DECALAGE_MURS = 0x200;
const SPRITE_POSE = 1;
const MONSTRES = { premier: 0x4d4a, nombre: 32, taille: 10, cache: 0x80 };
// Compteurs en mémoire tenus par affiche_zone_heros et lus nulle part ailleurs.
const COMPTEUR_CASES = 0x37f5;
const COMPTEUR_RANGEE = 0x37f7;
const FIN_DE_RANGEE = 26;

// Octet de murs d'une case : 0x80 mur en haut, 0x40 mur à gauche, 0x20 porte en haut, 0x10 porte à
// gauche ; bits 0x0C le genre de porte (8 = secrète non trouvée, dessinée en mur) ; bit 0x01 une
// porte vue de face (sprite, table DS:4A6F).
const MUR = { haut: 0x80, gauche: 0x40 };
const PORTE = { haut: 0x20, gauche: 0x10, deFace: 0x01, genre: 0x0c, secrete: 0x08, ouverte: 0x0c, image: 0x1c };
const PORTES_VUE = 0x4a2f;               // par décalage : dx, dy, image (24 × 44 de GRAPHICS)
const PORTES_DE_FACE = 0x4a6f;
const PORTES_AVANT = 0x20;               // décalage des portes de droite et du bas dans PORTES_VUE
const SPRITE_PORTE = { largeur: 0x18, hauteur: 0x2c };
const CODE_SPRITE_PORTE_CASE = { decalageX: 0x1675, decalageY: 0x167e, ordre: 0x169f };   // opérandes réécrits
const IMAGES_PORTES_HAUT = 0x4a31;
const IMAGES_PORTES_GAUCHE = 0x4a41;
const MURS_GAUCHES = 0x447a;             // deux variantes, choisies par la case (DS:4482)
const MURS_HAUTS = 0x447e;
const VARIANTE_MUR = 0x4482;
const MUR_HAUTEUR = 0x34;
const MUR_LARGEUR = 0x18;
const PORTE_HAUTEUR = 0x2c;
// Positions relatives au sol de la case (DS:3FE2), dans le tampon.
const POSITION = {
  murHaut: 0xce18,                       // (x + 24, y - 40)
  murGauche: 0xcf40,                     // (x, y - 39)
  porteHaut: 0xd598,
  porteHautOuverte: 0xd598 + 0x140,      // une ligne plus bas
  porteGauche: 0xd6c0,
};
const FIN_DES_MURS_PORTES_BAS = 0x5855;  // portes_avant_case : pas de porte du bas à partir d'ici
const SOLS_ZONES = 0xa543;               // dalle par zone
const SOLS_SPECIAUX = 0x50d0;            // codes 30h à 3Bh ; FFFFh = dalle de la zone
const SOL_SPECIAL = { premier: 0x30, fin: 0x3c, aucun: 0xffff };
const SOL = { largeur: 0x30, hauteur: 0x18 };
const GRILLE_OCCUPANTS = 0x586f;

// bords_zone : les quatre côtés, dans l'ordre des liserés (DS:4101 : dy, dx, image). Les bornes
// sont celles de l'original : pas de test de colonne, si bien qu'à gauche de la colonne 0 et à
// droite de la colonne 25 la voisine est sur l'autre bord du plateau ; et la case (25, 17) n'a
// jamais de liseré en bas.
const BORDS = [
  { bit: 2, murs: 0, masque: 0xa0, voisine: -26, borne: (c) => c < 0x5689 },        // haut
  { bit: 1, murs: 0, masque: 0x50, voisine: -1, borne: () => false },              // gauche
  { bit: 8, murs: 1, masque: 0x50, voisine: 1, borne: (c) => c >= 0x585c },        // droite
  { bit: 4, murs: 26, masque: 0xa0, voisine: 26, borne: (c) => c >= 0x5842 },      // bas
];
const LISERES = { premier: 0x4101, taille: 6, nombre: 4, largeur: 0x10, hauteur: 6 }; // gauche, haut, bas, droite
const EBOULIS = 0x30;
const ERREUR_FICHIER = 0x37e9;           // octet réutilisé : reçoit l'octet bas du produit y × 320

// Sprites (23 octets) : +0 état, +1 profondeur, +2 x, +4 y, +6 largeur, +7 hauteur, +8 segment de
// l'image, +0x0C position de l'image, +0x10 position à l'écran, +0x12 image animée (adresse).
const FICHES_HEROS = [0x4663, 0x467d, 0x4697, 0x46b1];
const SPRITES_HEROS = [0x4bc6, 0x4bdd, 0x4bf4, 0x4c0b];
const FICHE_RAGNAR = 0x46cb;
const SPRITE_RAGNAR = 0x4cf1;
const QUETE_RAGNAR = 1;
const DIRECTION_PAS = 0x40cc;            // FFh : pas de pas en cours
const IMAGES_DIRECTION = 0x40cd;         // par direction, puis par personnage
const PERSONNAGE_COURANT = 0x3fa7;
const IMAGES_PERSONNAGES = 0x4f38;       // largeur, hauteur, position de l'image
const SANS_DIRECTION = 0xff;
const OCCUPANT = { premierCode: 0x30, premierMeuble: 0x4b };
const MEUBLES = { premier: 0x43fc, taille: 6 }; // largeur, hauteur, dy, dx, position dans FURN
const MEUBLE_DECOMPRESSE = [0x0e5c, 0x1ff0]; // deux meubles gardés dans DS
const MEUBLE_VGA = 8;                    // mode_video : en EGA, positions moitié
const SEGMENT_PERSONNAGES = { monsters: 0x5e29, shopsp: 0x5e25, furn: 0x5e35, furnBrut: 0x5e2f };
const MODE_VIDEO = 0x3190;
const ANCRE_SPRITE = { y: 0x12, x: 0x1a };
const VALEUR_BX_INUTILE = 0x7800;        // posé avant place_sprite_case, qui l'écrase aussitôt
const RANG_CASES_VUE = 0x4a11;           // par (y × 6 + x) depuis le coin de la zone
const COIN_ZONE = 0x3fe0;
const LARGEUR_FENETRE = 6;
const SEGMENT_DONNEES = 0x97c;           // relatif au chargement du programme

export class Vue extends Module {
  get positionCase() {
    return POSITION_CASES + ((this.donnees.indexCaseCourante * 4) & 0xff);
  }

  // affiche_zone_heros (0x0555) : la zone du héros qui joue (notée dans sa fiche, +3) est révélée
  // avec ses événements, puis chacune de ses cases dans la fenêtre est dessinée. Si la zone vient
  // d'être révélée, ses monstres sortent de l'ombre (bit 0x80 effacé).
  *afficherZoneHeros() {
    const d = this.donnees;
    const m = this.machine;
    const fiche = d.adresseFicheCourante;
    yield* this.appeler(QUEST.adresse_case_perso, { di: fiche });
    const zone = m.ax & 0xff;
    d.zoneHeros = zone;
    d.ecrireOctet(fiche + 3, zone);
    yield* this.appeler(QUEST.revele_zone, { bp: 0 });
    const coin = m.bx;
    d.caseCoinZone = coin;
    d.indexCaseCourante = 0;
    d.ecrireMot(COMPTEUR_CASES, 0);
    d.ecrireMot(COMPTEUR_RANGEE, 0);
    for (let i = 0; i < CASES_VUE; i++) {
      const decalage = d.octet(ORDRE_CASES_VUE + i);
      const caseZones = (coin + decalage) & 0xffff;
      const zoneCase = d.octet(caseZones) & ZONE;
      m.ax = (m.ax & 0xff00) | zoneCase;
      if (zoneCase === d.zoneHeros) {
        yield* this.appeler(QUEST.dessine_case_vue, { bx: caseZones, cx: CASES_VUE - i, dx: decalage, di: ORDRE_CASES_VUE + i });
      }
      d.indexCaseCourante = (d.indexCaseCourante + 1) & 0xff;
      d.ecrireMot(COMPTEUR_CASES, (d.mot(COMPTEUR_CASES) + 1) & 0xffff);
      if (d.mot(COMPTEUR_CASES) === FIN_DE_RANGEE) {
        d.ecrireMot(COMPTEUR_RANGEE, 0);
        d.ecrireMot(COMPTEUR_CASES, FIN_DE_RANGEE + 1);
      }
    }
    m.bx = coin;
    yield* this.appeler(QUEST.vue_alignee, { cx: 0, di: ORDRE_CASES_VUE + CASES_VUE });
    const nouvelle = d.zoneNouvelle;
    m.ax = (m.ax & 0xff00) | nouvelle;
    if (nouvelle === 0) return;
    d.zoneNouvelle = ~nouvelle & 0xff;
    this.revelerMonstresZone();
  }

  // Fin commune (0x6664) : les monstres de la zone du héros sortent de l'ombre (bit 0x80 effacé).
  revelerMonstresZone() {
    const d = this.donnees;
    const m = this.machine;
    m.ax = (m.ax & 0xff00) | d.zoneHeros;
    for (let n = 0; n < MONSTRES.nombre; n++) {
      const monstre = MONSTRES.premier + MONSTRES.taille * n;
      const etat = d.octet(monstre);
      if (etat !== 0 && d.zoneHeros === d.octet(monstre + 3)) d.ecrireOctet(monstre, etat & ~MONSTRES.cache);
    }
    m.si = MONSTRES.premier + MONSTRES.taille * MONSTRES.nombre;
    m.cx = 0;
  }

  // revele_derriere_porte (0x12FF) : BX = octet de murs de la case derrière une porte qui s'ouvre.
  // Si elle est dans une zone, la zone est révélée sans événement, ses cases marquées vues sur la
  // carte, et ses monstres sortent de l'ombre, que la zone soit nouvelle ou non.
  *revelerDerrierePorte(caseMurs) {
    const d = this.donnees;
    const m = this.machine;
    const caseZones = (caseMurs - DECALAGE_MURS) & 0xffff;
    m.bx = caseZones;
    const zone = d.octet(caseZones) & ZONE;
    m.ax = (m.ax & 0xff00) | zone;
    if (zone === 0) return undefined;
    d.zoneHeros = zone;
    m.di = d.adresseFicheCourante;
    yield* this.appeler(QUEST.revele_zone, { bp: 1 });
    this.marquerCasesZone(m.bx);
    yield* this.appeler(QUEST.vue_alignee);
    this.revelerMonstresZone();
    return undefined;
  }

  // Les cases de la fenêtre (depuis le coin de la zone) qui sont dans la zone du héros sont
  // marquées vues sur la carte (marque_case_vue).
  marquerCasesZone(coin) {
    const d = this.donnees;
    const m = this.machine;
    m.dx &= 0x00ff;
    for (let i = 0; i < CASES_VUE; i++) {
      const decalage = d.octet(ORDRE_CASES_VUE + i);
      m.dx = (m.dx & 0xff00) | decalage;
      const caseZones = (coin + m.dx) & 0xffff;
      const zoneCase = d.octet(caseZones) & ZONE;
      m.ax = (m.ax & 0xff00) | zoneCase;
      if (zoneCase === d.zoneHeros) {
        m.bx = caseZones;
        this.jeu.carte.marquerCaseVue(caseZones);
      }
    }
    m.bx = coin;
    m.cx = 0;
    m.di = ORDRE_CASES_VUE + CASES_VUE;
  }

  // marque_zone_vue (0x05CB) : AL = zone. Révélée sans événement, puis ses cases de la fenêtre
  // marquées vues sur la carte (et leurs voisines bordées).
  *marquerZoneVue(zone) {
    const d = this.donnees;
    const m = this.machine;
    d.zoneHeros = zone;
    yield* this.appeler(QUEST.revele_zone, { bp: 1 });
    this.marquerCasesZone(m.bx);
  }

  // dessine_case_vue (0x05F3) : BX = case dans la grille des zones.
  *dessinerCaseVue(caseZones) {
    const d = this.donnees;
    const caseMurs = (caseZones + DECALAGE_MURS) & 0xffff;
    d.caseDessinee = caseMurs;
    yield* this.appeler(QUEST.marque_case_courante, { bx: caseMurs });
    yield* this.appeler(QUEST.dessine_sol_case);
    yield* this.appeler(QUEST.murs_case_vue);
    yield* this.appeler(QUEST.sprite_occupant);
    yield* this.appeler(QUEST.bords_zone);
    return this.sauter(QUEST.portes_avant_case);
  }

  // murs_case_vue (0x060D) : une porte vue de face est un sprite (sauf ouverte, ou secrète non
  // trouvée) ; sinon les murs et portes du haut et de gauche sont copiés dans le fond (murs_case).
  *mursCaseVue() {
    const d = this.donnees;
    const m = this.machine;
    const caseMurs = d.caseDessinee;
    m.bx = caseMurs;
    const murs = d.octet(caseMurs);
    if (!(murs & PORTE.deFace)) return this.sauter(QUEST.murs_case);
    m.ax = (m.ax & 0xff00) | (murs & (PORTE.haut | PORTE.gauche));
    if ((murs & (PORTE.haut | PORTE.gauche)) === 0) return undefined;
    m.ax = (m.ax & 0xff00) | (murs & PORTE.genre);
    if ((murs & PORTE.genre) === PORTE.secrete) return undefined;
    const decalage = murs & PORTE.image;
    const description = PORTES_DE_FACE + decalage;
    yield* this.appeler(QUEST.sprite_libre, { ax: decalage, bp: description });
    const sprite = m.si;
    d.ecrireOctet(sprite, SPRITE_POSE);
    const position = this.positionCase;
    d.ecrireOctet(sprite + 4, d.octet(position) - d.octet(description));
    // Le dx s'ajoute à l'octet bas de x seul, sans retenue.
    const x = d.mot(position + 2);
    d.ecrireMot(sprite + 2, (x & 0xff00) | ((x + d.octet(description + 1)) & 0xff));
    m.bx = position;
    this.finirSpritePorte(sprite, description);
    return undefined;
  }

  // sprite_porte (0x065D) : AL = décalage dans DS:4A2F. Sprite 24 × 44 de la porte, décalé de
  // (dx, dy) depuis la case courante. Rend SI = le sprite.
  *spritePorte(decalage) {
    const d = this.donnees;
    const m = this.machine;
    const description = PORTES_VUE + decalage;
    m.bx = (m.bx & 0xff00) | d.indexCaseCourante;
    yield* this.appeler(QUEST.sprite_libre, { ax: decalage, bp: description });
    const sprite = m.si;
    d.ecrireOctet(sprite, SPRITE_POSE);
    const position = this.positionCase;
    d.ecrireOctet(sprite + 4, d.octet(position) - d.octet(description));
    const x = d.mot(position + 2);
    const dy = (d.octet(description + 1) << 24) >> 24;
    m.cx = x;
    m.ax = (x + dy) & 0xffff;
    d.ecrireMot(sprite + 2, m.ax);
    m.bx = position;
    this.finirSpritePorte(sprite, description);
  }

  // sprite_porte_case (0x1652) : code mort, doublon de sprite_porte. Le sprite SI devient l'image DX
  // de GRAPHICS, 24 × 44, sur la case courante décalée de (CH, CL), profondeur 3 × index + AL.
  // Le décalage et la profondeur sont écrits dans les opérandes de ses propres instructions
  // (CS:1675, CS:167E, CS:169F), puis relus : la case est décalée du mot CS:1675 et CS:167E.
  spritePorteCase(sprite, ordre, decalageX, decalageY, image) {
    const d = this.donnees;
    const m = this.machine;
    m.wb(m.cs, CODE_SPRITE_PORTE_CASE.ordre, ordre);
    m.wb(m.cs, CODE_SPRITE_PORTE_CASE.decalageX, decalageX);
    m.wb(m.cs, CODE_SPRITE_PORTE_CASE.decalageY, decalageY);
    d.ecrireOctet(sprite, SPRITE_POSE);
    const position = this.positionCase;
    d.ecrireMot(sprite + 4, d.mot(position) + m.rw(m.cs, CODE_SPRITE_PORTE_CASE.decalageX));
    const y = (d.mot(position + 2) + m.rw(m.cs, CODE_SPRITE_PORTE_CASE.decalageY)) & 0xffff;
    d.ecrireMot(sprite + 2, y);
    d.ecrireOctet(sprite + 6, SPRITE_PORTE.largeur);
    d.ecrireOctet(sprite + 7, SPRITE_PORTE.hauteur);
    d.ecrireMot(sprite + 0x0c, image);
    m.dx = d.mot(SEGMENT.graphics);
    d.ecrireMot(sprite + 8, m.dx);
    const profondeur = (3 * d.indexCaseCourante + m.rb(m.cs, CODE_SPRITE_PORTE_CASE.ordre)) & 0xff;
    d.ecrireOctet(sprite + 1, profondeur);
    m.ax = (y & 0xff00) | profondeur;
  }

  finirSpritePorte(sprite, description) {
    const d = this.donnees;
    const m = this.machine;
    d.ecrireOctet(sprite + 6, SPRITE_PORTE.largeur);
    d.ecrireOctet(sprite + 7, SPRITE_PORTE.hauteur);
    d.ecrireMot(sprite + 0x0c, d.mot(description + 2));
    d.ecrireMot(sprite + 8, d.mot(SEGMENT.graphics));
    const profondeur = (3 * d.indexCaseCourante) & 0xff;
    d.ecrireOctet(sprite + 1, profondeur);
    m.ax = (d.mot(SEGMENT.graphics) & 0xff00) | profondeur;
    m.si = sprite;
    m.bp = description;
  }

  // bords_zone (0x5B8D) : un liseré (16 × 6, ODDS&SOD) sur chaque côté de la case dessinée qui
  // n'a ni mur ni porte et donne sur une autre zone (non nulle), sauf si la voisine porte un
  // éboulis. Les bornes de la grille sont mal tenues : voir BORDS.
  *bordsZone() {
    const d = this.donnees;
    const m = this.machine;
    const caseMurs = d.caseDessinee;
    m.bx = caseMurs;
    let cotes = 0;
    for (const bord of BORDS) {
      if (bord.borne(caseMurs)) continue;
      if (d.octet(caseMurs + bord.murs) & bord.masque) continue;
      const zone = d.octet(caseMurs + bord.voisine - DECALAGE_MURS) & ZONE;
      m.ax = (m.ax & 0xff00) | zone;
      if (zone === d.zoneHeros || zone === 0) continue;
      if (d.octet(caseMurs + bord.voisine + DECALAGE_MURS) === EBOULIS) continue;
      cotes |= bord.bit;
    }
    m.bp = cotes;
    if (cotes === 0) return;
    for (let n = 0; n < LISERES.nombre; n++) {
      const lisere = LISERES.premier + LISERES.taille * n;
      if (!(cotes & (1 << n))) continue;
      const position = this.positionCase;
      this.ligneEcran((d.mot(position) + d.mot(lisere)) & 0xffff, (d.mot(position + 2) + d.mot(lisere + 2)) & 0xffff);
      d.positionTuileCarte = m.bx;
      d.ecrireOctet(ERREUR_FICHIER, m.ax & 0xff);
      yield* this.copierImage(SEGMENT.odds, d.mot(lisere + 4), d.positionTuileCarte, LISERES.largeur, LISERES.hauteur);
    }
    m.si = LISERES.premier + LISERES.taille * LISERES.nombre;
    m.cx = 0;
    m.bp = 0;
  }

  // portes_avant_case (0x16A5) : portes du côté droit (case suivante, bit 0x10) et du bas (case
  // en dessous, bit 0x20), en sprites devant les personnages. Bogue : une porte secrète non
  // trouvée à droite fait aussi oublier la porte du bas.
  *portesAvantCase() {
    const d = this.donnees;
    const m = this.machine;
    let caseMurs = d.caseDessinee;
    m.bx = caseMurs;
    const droite = d.octet(caseMurs + 1);
    if (droite & PORTE.gauche) {
      m.ax = (m.ax & 0xff00) | (droite & PORTE.genre);
      if ((droite & PORTE.genre) === PORTE.secrete) return;
      yield* this.spritePorte((droite & PORTE.image) | PORTES_AVANT);
      d.ecrireOctet(m.si + 1, d.octet(m.si + 1) + 2);
    }
    caseMurs = d.caseDessinee;
    m.bx = caseMurs;
    if (caseMurs >= FIN_DES_MURS_PORTES_BAS) return;
    const dessous = d.octet(caseMurs + 26);
    if (!(dessous & PORTE.haut)) return;
    m.ax = (m.ax & 0xff00) | (dessous & PORTE.genre);
    if ((dessous & PORTE.genre) === PORTE.secrete) return;
    yield* this.spritePorte((dessous & PORTE.image) | PORTES_AVANT);
    d.ecrireOctet(m.si + 1, d.octet(m.si + 1) + 2);
  }

  // murs_case (0x16F2) : murs du haut et de gauche (une porte se dessine d'abord en mur), puis
  // l'image de la porte du haut, sinon celle de gauche. Une case qui a les deux portes ne montre
  // que celle du haut ; celle de gauche reste un mur.
  *mursCase() {
    const d = this.donnees;
    const m = this.machine;
    const caseMurs = d.caseDessinee;
    let murs = d.octet(caseMurs);
    if (murs & (MUR.haut | PORTE.haut)) {
      this.sourceMur(MURS_HAUTS);
      yield* this.copierMur(POSITION.murHaut, m.dx, MUR_HAUTEUR);
    }
    murs = d.octet(caseMurs);
    if (murs & (MUR.gauche | PORTE.gauche)) {
      this.sourceMur(MURS_GAUCHES);
      yield* this.copierMur(POSITION.murGauche, m.dx, MUR_HAUTEUR);
    }
    m.bx = caseMurs;
    murs = d.octet(caseMurs);
    if (murs & PORTE.haut) {
      const genre = murs & PORTE.genre;
      m.ax = (m.ax & 0xff00) | genre;
      if (genre === PORTE.secrete) {
        this.sourceMur(MURS_HAUTS);
        return yield* this.copierMur(POSITION.murHaut, m.dx, MUR_HAUTEUR);
      }
      this.motTable(IMAGES_PORTES_HAUT, genre);
      const position = genre === PORTE.ouverte ? POSITION.porteHautOuverte : POSITION.porteHaut;
      return yield* this.copierMur(position, m.dx, PORTE_HAUTEUR);
    }
    if (!(murs & PORTE.gauche)) return undefined;
    const genre = murs & PORTE.genre;
    m.ax = (m.ax & 0xff00) | genre;
    if (genre === PORTE.secrete) {
      this.sourceMur(MURS_GAUCHES);
      return yield* this.copierMur(POSITION.murGauche, m.dx, MUR_HAUTEUR);
    }
    this.motTable(IMAGES_PORTES_GAUCHE, genre);
    return yield* this.copierMur(POSITION.porteGauche, m.dx, PORTE_HAUTEUR);
  }

  // mot_table_octets : DX = mot à l'offset AL de la table, BX avancé.
  motTable(table, decalage) {
    const m = this.machine;
    m.ax = decalage & 0xff;
    m.bx = (table + decalage) & 0xffff;
    m.dx = this.donnees.mot(m.bx);
  }

  // copie_mur_gauche (0x1776), copie_mur_haut (0x177C) : image DX de 24 × CX de GRAPHICS, à la
  // position donnée relative au sol de la case.
  *copierMur(position, source, hauteur) {
    const m = this.machine;
    const si = m.si;
    yield* this.copierImage(SEGMENT.graphics, source, (position + this.donnees.ecranCaseCourante) & 0xffff, MUR_LARGEUR, hauteur);
    m.si = si;
  }

  // source_mur (0x17A5) : DX = image du mur dans la table (deux variantes, selon la case de la
  // fenêtre). BX reste sur l'octet haut du mot lu.
  sourceMur(table) {
    const d = this.donnees;
    const m = this.machine;
    const variante = d.octet(VARIANTE_MUR + d.indexCaseCourante);
    const entree = (table + 2 * variante) & 0xffff;
    m.dx = d.mot(entree);
    m.bx = (entree + 1) & 0xffff;
  }

  // dessine_sol_case (0x17B9) : dalle de la zone du héros, ou sol spécial d'un code 30h à 3Bh
  // (trappes, escalier...).
  *dessinerSolCase() {
    const d = this.donnees;
    const m = this.machine;
    let dalle = d.mot((SOLS_ZONES + 2 * d.zoneHeros) & 0xffff);
    const occupant = d.octet(d.caseDessinee + DECALAGE_MURS);
    m.ax = (d.octet(GRILLE_OCCUPANTS) << 8) | occupant;
    m.bx = d.caseDessinee;
    if (occupant >= SOL_SPECIAL.premier && occupant < SOL_SPECIAL.fin) {
      m.bx = (2 * occupant) & 0xff;
      const special = d.mot(SOLS_SPECIAUX + m.bx);
      if (special !== SOL_SPECIAL.aucun) dalle = special;
    }
    yield* this.copierSol(dalle);
  }

  // copie_sol (0x17EA) : dalle DX de 48 × 24 sur la case courante ; sa position dans le tampon est
  // gardée (DS:3FE2) pour les murs.
  *copierSol(dalle) {
    const d = this.donnees;
    const m = this.machine;
    const position = this.positionCase;
    const ligne = d.mot(position);
    const ecran = (d.mot(position + 2) + ligne * 320) & 0xffff;
    d.ecranCaseCourante = ecran;
    m.bx = ecran;
    const di = m.di;
    yield* this.copierImage(SEGMENT.graphics, dalle, ecran, SOL.largeur, SOL.hauteur);
    m.di = di;
  }

  // ---- Sprites des occupants et des personnages

  // place_personnages (0x1341) : les quatre héros, et Sir Ragnar dans la 2e quête (code 1).
  *placerPersonnages() {
    const d = this.donnees;
    for (let n = 0; n < FICHES_HEROS.length; n++) {
      yield* this.appeler(QUEST.place_personnage, { di: FICHES_HEROS[n], si: SPRITES_HEROS[n] });
    }
    if (d.numeroQuete !== QUETE_RAGNAR) return undefined;
    d.ecrireMot(SPRITE_RAGNAR + 8, d.mot(SEGMENT_PERSONNAGES.shopsp));
    return this.sauter(QUEST.place_personnage, { di: FICHE_RAGNAR, si: SPRITE_RAGNAR, ax: d.mot(SEGMENT_PERSONNAGES.shopsp) });
  }

  // place_personnage (0x1379) : fiche DI, sprite SI. Note la zone et la case du personnage dans sa
  // fiche ; s'il est dans la zone du héros, son sprite va sur sa case. Le héros qui joue, s'il vient
  // de faire un pas, prend l'image de sa direction.
  *placerPersonnage(fiche, sprite) {
    const d = this.donnees;
    const m = this.machine;
    if (d.octet(fiche) === 0) return undefined;
    this.adresseCasePerso(fiche);
    const zone = m.ax & 0xff;
    d.ecrireOctet(fiche + 3, zone);
    m.bx = (m.bx + DECALAGE_MURS) & 0xffff;
    d.ecrireMot(fiche + 4, m.bx);
    if (zone !== d.zoneHeros) return undefined;
    const direction = d.octet(DIRECTION_PAS);
    if (fiche === d.adresseFicheCourante && direction !== SANS_DIRECTION) {
      const image = (d.mot(IMAGES_DIRECTION + 2 * direction) + d.octet(PERSONNAGE_COURANT)) & 0xffff;
      m.ax = d.octet(PERSONNAGE_COURANT);
      m.bx = image;
      d.ecrireOctet(fiche + 8, d.octet(image));
      m.ax = (m.ax & 0xff00) | d.octet(image);
    }
    this.rangCaseHeros(fiche);
    m.si = sprite;
    return yield* this.poserSpriteAnime(fiche + 8);
  }

  // sprite_occupant (0x13C1) : l'occupant de la case dessinée en sprite : un monstre (code 1 à 2Fh),
  // ou un meuble (4Bh et plus). Les codes 30h à 4Ah (trappes, escalier, objets) n'en ont pas.
  *spriteOccupant() {
    const d = this.donnees;
    const m = this.machine;
    const caseMurs = d.caseDessinee;
    m.bx = caseMurs;
    const occupant = d.octet(caseMurs + DECALAGE_MURS);
    m.ax = (m.ax & 0xff00) | occupant;
    if (occupant === 0) return undefined;
    if (occupant < OCCUPANT.premierCode) {
      yield* this.appeler(QUEST.adresse_monstre);
      const image = (m.bx + 8) & 0xffff;
      yield* this.appeler(QUEST.sprite_libre, { bx: image });
      m.ax = d.mot(SEGMENT_PERSONNAGES.monsters);
      d.ecrireMot(m.si + 8, m.ax);
      return yield* this.poserSpriteAnime(image);
    }
    if (occupant < OCCUPANT.premierMeuble) return undefined;
    m.ax = occupant;
    return yield* this.prepareMeuble(occupant);
  }

  // Fin commune de sprite_occupant et place_personnage : le sprite SI suit l'image animée (un
  // octet de la fiche du monstre ou du personnage), posé sur la case courante.
  *poserSpriteAnime(image) {
    const d = this.donnees;
    const m = this.machine;
    const sprite = m.si;
    d.ecrireMot(sprite + 0x12, image);
    d.ecrireOctet(sprite, SPRITE_POSE);
    this.imagePersonnageSprite(d.octet(image));
    m.bx = VALEUR_BX_INUTILE;
    this.placerSpriteCase();
  }

  // place_sprite_case (0x13F2) : sprite SI sur la case courante, profondeur 3 × index + 1 (devant
  // la porte de face de la même case).
  placerSpriteCase() {
    const d = this.donnees;
    const m = this.machine;
    this.positionSpriteCase();
    const profondeur = (3 * d.indexCaseCourante + 1) & 0xff;
    m.ax = (m.ax & 0xff00) | profondeur;
    d.ecrireOctet(m.si + 1, profondeur);
  }

  // position_sprite_case (0x1620) : le sprite SI posé sur la case courante, ancré en bas à droite
  // (y + 18 - hauteur, x + 26 - largeur, sur l'octet bas de x seul).
  positionSpriteCase() {
    const d = this.donnees;
    const m = this.machine;
    const sprite = m.si;
    const position = this.positionCase;
    const y = (d.octet(position) + ANCRE_SPRITE.y - d.octet(sprite + 7)) & 0xff;
    d.ecrireOctet(sprite + 4, y);
    const x = (d.octet(position + 2) + ANCRE_SPRITE.x - d.octet(sprite + 6)) & 0xff;
    d.ecrireOctet(sprite + 2, x);
    this.ligneEcran(y, x);
    d.ecrireOctet(sprite + 0x16, m.ax & 0xff);
    d.ecrireMot(sprite + 0x10, m.bx);
  }

  // ligne_ecran : BX = x + y × 320 ; AX et DX gardent le produit (mul).
  ligneEcran(y, x) {
    const m = this.machine;
    const produit = y * 320;
    m.ax = produit & 0xffff;
    m.dx = produit >>> 16;
    m.bx = (x + produit) & 0xffff;
  }

  // image_personnage_sprite (0x14FC) : taille et position de l'image AL dans le sprite SI.
  imagePersonnageSprite(image) {
    const d = this.donnees;
    const m = this.machine;
    m.bx = (IMAGES_PERSONNAGES + 4 * image) & 0xffff;
    d.ecrireMot(m.si + 6, d.mot(m.bx));
    m.ax = d.mot(m.bx + 2);
    d.ecrireMot(m.si + 0x0c, m.ax);
  }

  // prepare_meuble (0x1411, atteinte seulement depuis sprite_occupant) : sprite d'un meuble. Son image est copiée de FURN, que
  // le jeu décompresse à chaque fois en entier, dans l'une des deux places de DS. Bogue : la seconde
  // place (meuble_cache_2) n'est jamais notée ; le second type de meuble de la vue est décompressé
  // à chaque fois.
  *prepareMeuble(code) {
    const d = this.donnees;
    const m = this.machine;
    const meuble = (MEUBLES.premier + MEUBLES.taille * ((code - OCCUPANT.premierMeuble) & 0xff)) & 0xffff;
    m.bx = meuble;
    m.dx = 2 * ((code - OCCUPANT.premierMeuble) & 0xff);
    yield* this.appeler(QUEST.sprite_libre);
    const sprite = m.si;
    d.ecrireOctet(sprite, SPRITE_POSE);
    d.ecrireOctet(sprite + 7, d.octet(meuble + 1));
    d.ecrireOctet(sprite + 6, d.octet(meuble));
    const registres = { ax: code, bx: meuble, cx: m.cx, dx: m.dx, si: sprite, di: m.di, bp: m.bp, es: m.es, ds: m.ds };

    let place = MEUBLE_DECOMPRESSE[0];
    let decompresser = true;
    if (d.meubleCache === 0) d.meubleCache = code;
    else if (d.meubleCache === code) decompresser = false;
    else {
      place = MEUBLE_DECOMPRESSE[1];
      if (d.meubleCache2 === code) decompresser = false;
    }
    if (decompresser) {
      const positionImage = d.mot(meuble + 4);
      m.es = d.mot(SEGMENT_PERSONNAGES.furn);
      m.ds = d.mot(SEGMENT_PERSONNAGES.furnBrut);
      yield* this.appeler(QUEST.lz_decompresse, { ax: positionImage, di: 0, si: 0, cx: 0xffff });
      m.ds = registres.ds;
      const taille = d.octet(sprite + 7) * d.octet(sprite + 6);
      let source = d.mot(MODE_VIDEO) === MEUBLE_VGA ? positionImage : positionImage >> 1;
      const segmentFurn = d.mot(SEGMENT_PERSONNAGES.furn);
      let destination = place;
      for (let n = 0; n < taille; n++) {
        m.wb(m.ds, destination, m.rb(segmentFurn, source));
        source = (source + 1) & 0xffff;
        destination = (destination + 1) & 0xffff;
      }
    }
    if (d.mot(MODE_VIDEO) !== MEUBLE_VGA) place = (place << 1) & 0xffff;
    d.ecrireMot(sprite + 0x0c, place);
    d.ecrireMot(sprite + 8, (SEGMENT_DONNEES + m.L) & 0xffff);
    Object.assign(m, registres);

    this.placerSpriteCase();
    m.bx = meuble;
    const y = (d.octet(sprite + 4) + d.octet(meuble + 2)) & 0xff;
    const x = (d.octet(sprite + 2) + d.octet(meuble + 3)) & 0xff;
    d.ecrireOctet(sprite + 4, y);
    d.ecrireOctet(sprite + 2, x);
    m.cx = (m.cx & 0xff00) | x;
    this.ligneEcran(y, x);
    d.ecrireOctet(sprite + 0x16, m.ax & 0xff);
    d.ecrireMot(sprite + 0x10, m.bx);
    yield* this.appeler(QUEST.anime_sprite);
  }

  // rang_case_heros (0x6934) : index_case_courante de la case du personnage DI, par son écart au
  // coin de la zone (table DS:4A11, 6 colonnes).
  rangCaseHeros(fiche) {
    const d = this.donnees;
    const m = this.machine;
    const coin = d.mot(COIN_ZONE);
    const produit = ((d.octet(fiche + 2) - (coin >> 8)) & 0xff) * LARGEUR_FENETRE;
    const rang = ((produit & 0xff) + d.octet(fiche + 1) - (coin & 0xff)) & 0xff;
    m.cx = coin;
    m.dx = (m.dx & 0xff00) | LARGEUR_FENETRE;
    m.bx = RANG_CASES_VUE + rang;
    m.ax = (produit & 0xff00) | d.octet(m.bx);
    d.indexCaseCourante = d.octet(m.bx);
  }

  // adresse_case_perso (0x161B) : adresse_case pour la case du personnage DI (+1 x, +2 y).
  adresseCasePerso(fiche) {
    const position = this.donnees.mot(fiche + 1);
    this.machine.cx = position;
    this.jeu.evenements.adresseCase(position & 0xff, position >> 8);
  }

  // prepare_heros (0x02F3) : avant la quête, la zone de départ de chaque héros présent est
  // révélée et marquée vue sur la carte. Chacun devient tour à tour le héros courant.
  *preparerHeros() {
    const d = this.donnees;
    for (const fiche of FICHES_HEROS) {
      d.adresseFicheCourante = fiche;
      this.machine.di = fiche;
      if (d.octet(fiche) === 0) continue;
      this.adresseCasePerso(fiche);
      yield* this.appeler(QUEST.marque_zone_vue);
      yield* this.appeler(QUEST.vue_alignee);
    }
  }

  // redessine_vue (0x0526) : vue entière refaite après un changement du plateau.
  *redessinerVue() {
    const d = this.donnees;
    yield* this.appeler(QUEST.fond_vers_tampon);
    d.meubleCache = 0;
    d.meubleCache2 = 0;
    yield* this.appeler(QUEST.init_sprites_icones);
    d.spritesFiges = 0;
    d.vueARefaire = 0;
    yield* this.appeler(QUEST.affiche_zone_heros);
    yield* this.appeler(QUEST.affiche_nom_portrait);
    yield* this.appeler(QUEST.dessine_icones_fiche);
    yield* this.appeler(QUEST.dessine_icones);
    yield* this.appeler(QUEST.sauve_tampon);
    yield* this.appeler(QUEST.place_personnages);
  }

  // redessine_plateau (0x1825) : comme redessine_vue, mais les sprites sont dessinés aussitôt et
  // restent figés.
  *redessinerPlateau() {
    const d = this.donnees;
    d.spritesFiges = 0;
    yield* this.appeler(QUEST.init_sprites_icones);
    yield* this.appeler(QUEST.fond_vers_tampon);
    yield* this.appeler(QUEST.affiche_zone_heros);
    yield* this.appeler(QUEST.place_personnages);
    yield* this.appeler(QUEST.affiche_nom_portrait);
    yield* this.appeler(QUEST.dessine_icones_fiche);
    yield* this.appeler(QUEST.ordonne_sprites);
    yield* this.appeler(QUEST.anime_sprites);
    yield* this.appeler(QUEST.dessine_sprites);
    yield* this.appeler(QUEST.dessine_icones);
    d.spritesFiges = 1;
  }
  // image_cible (0x5711) : code mort. L'image du monstre visé (DS:3FD4), d'après son type (+8).
  // La ligne de placement est le type + 5, rangée aussi dans position_tuile_carte.
  imageCible() {
    const d = this.donnees;
    const type = d.octet(d.mot(0x3fd4) + 8);
    d.ecrireMot(POSITION_TUILE_CARTE, type + 5);
    d.ecrireMot(LIGNE_CARTE, type + 5);
    return this.imageParTable(IMAGES_PORTRAITS.monstres, type, d.mot(SEGMENTS_PORTRAITS.monstres));
  }

  // image_personnage (0x5737) : code mort. Le portrait du personnage courant ; son numéro est aussi
  // écrit dans erreur_fichier, variable sans rapport.
  imagePersonnage() {
    const d = this.donnees;
    const personnage = d.personnageCourant;
    d.ecrireMot(ERREUR_FICHIER, personnage);
    d.ecrireMot(LIGNE_CARTE, personnage);
    return this.imageParTable(IMAGES_PORTRAITS.personnages, personnage, d.mot(SEGMENTS_PORTRAITS.personnages));
  }

  // Fin commune (0x574C) : l'image `numero` de la table, du segment donné, copiée par copie_image
  // (saut) à la place de la ligne DS:37ED. image_par_table (0x0C92, code mort) y entre avec la
  // table DS:34FE, AL et CX tels quels.
  imageParTable(table, numero, segment) {
    const d = this.donnees;
    const m = this.machine;
    const image = d.octet((table + numero) & 0xffff);
    d.ecrireMot(SEGMENT_IMAGE, segment);
    const ligne = (d.mot(LIGNE_CARTE) << 1) & 0xffff;
    m.es = (m.L + TAMPON_ECRAN) & 0xffff;
    return this.sauter(QUEST.copie_image, {
      ax: image, bx: ligne, si: d.mot(SOURCES_PORTRAITS + 4 * image),
      di: d.mot(PLACEMENT_PORTRAITS.position + ligne),
      bp: d.mot(PLACEMENT_PORTRAITS.largeur + ligne),
      cx: d.mot(PLACEMENT_PORTRAITS.hauteur + ligne),
    });
  }

  // redessin_plateau (0x6EB0) : la boucle du tour redessinera tout le plateau.
  redessinPlateau() {
    this.donnees.vueARefaire = 1;
  }
}
