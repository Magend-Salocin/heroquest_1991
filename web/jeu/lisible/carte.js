// Carte du plateau dans QUEST.EXE : le parchemin (MAPS) et la grille de 26 × 19 tuiles de 8 × 8
// qui montre ce que les héros ont vu. Écran : original/notes/02-ecrans.md.
//
// Une case de la grille des zones (DS:546F + y × 26 + x) porte sa zone (bits 0 à 5), le bit 0x40
// « vue » et le bit 0x80 « bordée » (voisine d'une case vue). La carte se dessine en trois passes :
// les sols des cases vues, puis les murs (et les occupants des cases vues), puis les héros.
// Les murs d'une case bordée ne montrent que ceux qu'elle partage avec une case vue.

import { Module, QUEST, SEGMENT } from './module.js';
import { OCTET, MOT, definirVariables } from './donnees.js';

definirVariables({
  positionTuileCarte: [0x37eb, MOT],      // position dans le tampon de la tuile à dessiner
  ligneCarte: [0x37ed, MOT],
  colonneCarte: [0x37ef, MOT],
  carteSimplifiee: [0x3fb0, OCTET],       // posé par portee_attaque : la carte ne montre que les monstres
  caseDessinee: [0x3fde, MOT],
  curseurX: [0x3993, MOT],
  ligneCurseur: [0x4096, OCTET],
  colonneCurseur: [0x4095, OCTET],
});

const GRILLE_ZONES = 0x546f;
const DERNIERE_RANGEE = 0x5643;           // grille_zones, rangée 18
const LARGEUR = 26;
const HAUTEUR = 19;
const DECALAGE_MURS = 0x200;              // grille des murs - grille des zones
const DECALAGE_OCCUPANTS = 0x400;         // grille des occupants - grille des zones
const GRILLE_OCCUPANTS = 0x586f;
const CADRE_CASE = { image: 0x6320, taille: 24, decalage: 0xa30 };   // ODDS&SOD ; carte en (48, 8)
const SPRITE_CURSEUR = 0x47e5;
const IMAGE_VISEUR = 0x2d20;
const DEBUT_RANGEE = 0x37e9;              // mot temporaire (erreur_fichier) : début de la rangée en cours
const PREMIERE_TUILE = 16 * 320 + 56;     // (56, 16)
const RANGEE_SUIVANTE = 8 * 320;
const PARCHEMIN = { image: 0, position: 2 * 320 + 32, largeur: 256, hauteur: 197 };
const ZONE = 0x3f;
const VUE = 0x40;
const BORDEE = 0x80;
const TUILE = { bordDroit: 0x22, bordBas: 0x21, premiere: 0xc500, taille: 0x40 };
const TUILES_SOLS = 0xa599;               // par zone
const TUILES_MURS = 0x5148;               // par octet de murs
const TUILES_CODES = 0x51ed;              // codes 30h à 3Fh, par code × 2 ; 0 = rien
const ICONES_MONSTRES = 0x5265;           // par image du monstre (+8)
const ICONES_HEROS = 0x52a1;              // par type de personnage
const MEUBLES = 0x521f;                   // codes 4Bh et plus : image, puis positions des tuiles, FFFFh
const ICONE_MONSTRE_SIMPLE = 0x489c;
const IMAGE_SANS_ICONE = 0x15;
const OCCUPANT = { premierCode: 0x30, trappe: 0x30, premierObjet: 0x40, objetB: 0x41, premierMeuble: 0x4b };
const IMAGES_OBJETS = { 0x40: 0xc9c0, 0x41: 0xc980 };
const FICHES = 0x4663;
const TAILLE_FICHE = 26;
const PERSONNAGES = 5;
const CASE_SANS_DESSOUS = 0x5655;         // marque_case_vue : seule case de la rangée 18 exclue
const DERNIERE_COLONNE = 25;

// Désignation d'une case sur la carte (mode_regarder, visée des attaques et des sorts).
const BOUTON = { gauche: 0x10, droit: 0x20 };
const ZONE_ANNULER = 0x4337;
const ZONE_ANNULER_TOUCHEE = 2;          // zone_sous_curseur
const ICONE_ANNULER = { normale: 0x3620, survolee: 0x4220, position: 0xe1e0, taille: 16 };
const NOM_DESIGNE = { blanc: 0x5fbd, position: 0xdc38, largeur: 0x58, hauteur: 8 };
const CARTE_ECRAN = { y: 0x10, hauteur: 0x98, x: 0x38 };  // grille de la carte à l'écran
const LIGNES_GRILLE = 0x5ac5;
const PIEGES_VISIBLES = { premier: 0x32, fin: 0x38 }; // pièges et portail : nommés comme une case vide
const NOMS_MONSTRES = 0x491e;            // par image
const OCCUPANTS_NOMS = 0x4956;           // par code - 30h : numéro du nom
const NOMS_OCCUPANTS = 0x49a7;           // adresses des noms, 0 = sans nom
const NOMS_HEROS = 0x434b;
const FICHE_TYPE = 0x19;

export class Carte extends Module {
  // dessine_carte (0x1A50) : le parchemin, puis les trois passes. Avec la carte simplifiée (visée
  // d'une attaque), le héros qui joue n'est pas dessiné.
  *dessinerCarte() {
    const d = this.donnees;
    const m = this.machine;
    const si = m.si;
    yield* this.copierImage(SEGMENT.annexe, PARCHEMIN.image, PARCHEMIN.position, PARCHEMIN.largeur, PARCHEMIN.hauteur);

    yield* this.parcourirGrille(function* (caseZones) { yield* this.appeler(QUEST.sol_carte, { bx: caseZones }); });

    yield* this.parcourirGrille(function* (caseZones, colonne) {
      if (colonne === 0 && (d.octet(caseZones) & ZONE) === 0) return;
      yield* this.appeler(QUEST.murs_carte, { bx: caseZones });
    }, function* (derniereCase) {
      // Bord droit de la rangée, après la dernière case, si elle est vue.
      const octet = d.octet(derniereCase);
      m.ax = (m.ax & 0xff00) | (octet & ZONE);
      if ((octet & ZONE) === 0) return;
      m.ax = (m.ax & 0xff00) | TUILE.bordDroit;
      if (octet & VUE) yield* this.appeler(QUEST.tuile_carte);
    });

    // Bord bas, sous la dernière rangée.
    d.positionTuileCarte = d.mot(DEBUT_RANGEE);
    for (let x = 0; x < LARGEUR; x++) {
      const octet = d.octet(DERNIERE_RANGEE + x);
      m.ax = (m.ax & 0xff00) | (octet & ZONE);
      if ((octet & ZONE) !== 0) {
        m.ax = (m.ax & 0xff00) | TUILE.bordBas;
        if (octet & VUE) yield* this.appeler(QUEST.tuile_carte, { bx: DERNIERE_RANGEE + x, cx: LARGEUR - x });
      }
      d.positionTuileCarte += 8;
      d.colonneCarte += 1;
    }

    for (let n = 0; n < PERSONNAGES; n++) {
      const fiche = FICHES + TAILLE_FICHE * n;
      m.si = fiche;
      m.cx = PERSONNAGES - n;
      if (d.carteSimplifiee !== 0) {
        m.ax = (m.ax & 0xff00) | d.personnageCourant;
        if (d.personnageCourant === d.octet(fiche + 0x19)) continue;
      }
      if (d.octet(fiche) === 0) continue;
      const position = (d.octet(fiche + 2) * RANGEE_SUIVANTE + d.octet(fiche + 1) * 8 + PREMIERE_TUILE) & 0xffff;
      d.positionTuileCarte = position;
      m.bx = ICONES_HEROS + 2 * d.octet(fiche + 0x19);
      m.dx = 0;
      yield* this.appeler(QUEST.copie_tuile_carte, { bp: d.mot(m.bx) });
    }
    m.si = si;
    m.cx = 0;
  }

  // Une passe sur les 19 rangées : `pourChaqueCase` reçoit la case (grille des zones) et sa colonne ;
  // `finDeRangee` (facultatif) la dernière case de la rangée.
  *parcourirGrille(pourChaqueCase, finDeRangee) {
    const d = this.donnees;
    const m = this.machine;
    d.ecrireMot(DEBUT_RANGEE, PREMIERE_TUILE);
    d.ligneCarte = 0;
    d.colonneCarte = 0;
    for (let y = 0; y < HAUTEUR; y++) {
      const debut = GRILLE_ZONES + LARGEUR * y;
      d.positionTuileCarte = d.mot(DEBUT_RANGEE);
      for (let x = 0; x < LARGEUR; x++) {
        m.cx = LARGEUR - x;
        yield* pourChaqueCase.call(this, debut + x, x);
        d.positionTuileCarte += 8;
        d.colonneCarte += 1;
      }
      m.bx = debut + LARGEUR;
      if (finDeRangee) yield* finDeRangee.call(this, debut + LARGEUR - 1);
      d.ligneCarte += 1;
      d.colonneCarte = 0;
      d.ecrireMot(DEBUT_RANGEE, d.mot(DEBUT_RANGEE) + RANGEE_SUIVANTE);
      m.cx = HAUTEUR - y;
    }
    m.bx = GRILLE_ZONES + LARGEUR * HAUTEUR;
    m.cx = 0;
  }

  // sol_carte (0x1BB5) : une case vue d'une zone montre le sol de sa zone.
  *solCarte(caseZones) {
    const octet = this.donnees.octet(caseZones);
    if (!(octet & VUE)) return undefined;
    this.machine.ax = (this.machine.ax & 0xff00) | (octet & ZONE);
    if ((octet & ZONE) === 0) return undefined;
    return yield* this.tuileMurs(TUILES_SOLS);
  }

  // murs_carte (0x1BCA) : une case vue montre ses murs, puis son occupant. Une case bordée ne
  // montre que les murs qu'elle partage avec une case vue (le haut si la case du dessus est vue, la
  // gauche si celle de gauche l'est). Hors des zones, une case montre le bord d'une case vue au-dessus
  // (81h) ou à gauche (41h).
  *mursCarte(caseZones) {
    const d = this.donnees;
    const m = this.machine;
    const octet = d.octet(caseZones);
    let murs;
    if ((octet & ZONE) === 0) {
      murs = 0;
      if (d.ligneCarte !== 0 && this.caseVueDansZone(caseZones - LARGEUR)) murs = 0x81;
      if (d.colonneCarte !== 0 && this.caseVueDansZone(caseZones - 1)) murs |= 0x41;
      m.ax = (m.ax & 0xff00) | murs;
      if (murs === 0) return undefined;
      return this.sauter(QUEST.tuile_murs);
    }
    murs = d.octet(caseZones + DECALAGE_MURS) & 0xfe;
    m.ax = ((octet & ZONE) << 8) | murs;
    if (octet & VUE) {
      yield* this.appeler(QUEST.tuile_murs);
      m.bx = caseZones;
      return this.sauter(QUEST.occupant_carte);
    }
    if (!(octet & BORDEE)) return undefined;
    if (!this.caseVueDansZone(caseZones - LARGEUR)) {
      murs &= 0x5c;
      if (!(murs & 0x10)) murs &= 0x40;
    }
    if (!(d.octet(caseZones - 1) & VUE)) {
      murs &= 0xac;
      if (!(murs & 0x20)) murs &= 0xc0;
    }
    m.ax = (m.ax & 0xff00) | murs;
    if (murs === 0) return undefined;
    return this.sauter(QUEST.tuile_murs);
  }

  caseVueDansZone(caseZones) {
    const octet = this.donnees.octet(caseZones);
    this.machine.ax = ((octet & ZONE) << 8) | (this.machine.ax & 0xff);
    return (octet & ZONE) !== 0 && (octet & VUE) !== 0;
  }

  // occupant_carte (0x1C61) : l'occupant d'une case vue. Un monstre : son icône (ou une icône unique
  // sur la carte simplifiée ; aucune pour l'image 15h). Codes 30h à 3Fh : leur tuile, la trappe (30h)
  // seule sur la carte simplifiée. Objets 40h et 41h. Meubles (4Bh et plus) : plusieurs tuiles.
  *occupantCarte(caseZones) {
    const d = this.donnees;
    const m = this.machine;
    const occupant = d.octet(caseZones + DECALAGE_OCCUPANTS);
    m.ax = (m.ax & 0xff00) | occupant;
    if (occupant === 0) return undefined;
    if (occupant < OCCUPANT.premierCode) {
      if (d.carteSimplifiee !== 0) return this.sauter(QUEST.copie_tuile_carte, { bp: ICONE_MONSTRE_SIMPLE });
      yield* this.appeler(QUEST.adresse_monstre);
      const image = d.octet(m.bx + 8);
      m.bx = image;
      if (image === IMAGE_SANS_ICONE) return undefined;
      m.bx = 2 * image;
      return this.sauter(QUEST.copie_tuile_carte, { bp: d.mot(ICONES_MONSTRES + 2 * image) });
    }
    if (occupant < OCCUPANT.premierObjet) {
      if (occupant !== OCCUPANT.trappe && d.carteSimplifiee !== 0) return undefined;
      m.bx = 2 * occupant;
      const tuile = d.mot(TUILES_CODES + 2 * occupant);
      m.bp = tuile;
      if (tuile === 0) return undefined;
      return this.sauter(QUEST.copie_tuile_carte);
    }
    if (occupant <= OCCUPANT.objetB) return this.sauter(QUEST.copie_tuile_carte, { bp: IMAGES_OBJETS[occupant] });
    if (occupant < OCCUPANT.premierMeuble) return undefined;
    m.bx = 2 * occupant;
    let liste = d.mot(MEUBLES + 2 * occupant);
    let image = d.mot(liste);
    for (liste += 2; ; ) {
      const position = (d.mot(liste) + d.positionTuileCarte) & 0xffff;
      yield* this.copierImage(SEGMENT.annexe, image, position, 8, 8);
      liste += 2;
      image = (image + TUILE.taille) & 0xffff;
      if (d.mot(liste) === 0xffff) break;
    }
    m.si = liste;
    m.bp = image;
    return undefined;
  }

  // porte_en_mur_carte (0x1C51) : code mort. Les bits de porte (0x30) de l'octet de murs AL
  // deviennent des bits de mur (0xC0) : la porte est dessinée comme un mur. Puis tuile_murs.
  *porteEnMurCarte() {
    const m = this.machine;
    const murs = m.ax & 0xff;
    const conserves = murs & 0xc3;
    m.cx = (m.cx & 0xff00) | conserves;
    m.ax = (m.ax & 0xff00) | (((murs << 2) & 0xc0) | conserves);
    return this.sauter(QUEST.tuile_murs);
  }

  // tuile_murs (0x1D0F) : la tuile de l'octet de murs AL (xlat dans tuiles_murs_carte).
  // Entrée à 0x1D12 (sol_carte) : xlat dans la table BX.
  *tuileMurs(table) {
    const m = this.machine;
    const tuile = this.donnees.octet(table + (m.ax & 0xff));
    m.bx = table;
    m.ax = (m.ax & 0xff00) | tuile;
    return yield* this.tuileCarte();
  }

  // tuile_carte (0x1D13) : la tuile AL (image annexe 0xC500 + AL × 64) en position_tuile_carte.
  *tuileCarte() {
    const m = this.machine;
    const source = (TUILE.premiere + (m.ax & 0xff) * TUILE.taille) & 0xffff;
    m.dx = 0;
    yield* this.copierImage(SEGMENT.annexe, source, this.donnees.positionTuileCarte, 8, 8);
  }

  // copie_tuile_carte (0x1D3E) : l'image BP de l'image annexe en position_tuile_carte.
  *copieTuileCarte() {
    yield* this.copierImage(SEGMENT.annexe, this.machine.bp, this.donnees.positionTuileCarte, 8, 8);
  }

  // marque_case_vue (0x1D65) : la case BX est vue et bordée, ses voisines de droite (sauf en
  // colonne 25) et du dessous sont bordées. Bogue de l'original : seule la case (18, 18) est exclue
  // pour le dessous ; pour les cases (19, 18) à (25, 18), le bit 80h tombe dans la grille des murs,
  // sur les cases (1, 0) à (7, 0).
  marquerCaseVue(caseZones) {
    const d = this.donnees;
    const m = this.machine;
    d.ecrireOctet(caseZones, d.octet(caseZones) | VUE | BORDEE);
    const rang = (caseZones - GRILLE_ZONES) & 0xffff;
    const colonne = rang % LARGEUR;
    m.ax = Math.floor(rang / LARGEUR);
    m.dx = colonne;
    m.bp = LARGEUR;
    if (colonne !== DERNIERE_COLONNE) d.ecrireOctet(caseZones + 1, d.octet(caseZones + 1) | BORDEE);
    if (caseZones === CASE_SANS_DESSOUS) return;
    d.ecrireOctet(caseZones + LARGEUR, d.octet(caseZones + LARGEUR) | BORDEE);
  }

  // mode_regarder (0x0CB3) : la carte avec le viseur ; le nom de ce qui est sous le curseur
  // s'affiche, jusqu'au bouton droit ou à un clic sur l'icône d'annulation. Bogue : sans clic,
  // le test de l'icône lit BX tel que l'a laissé curseur_efface.
  *modeRegarder() {
    const d = this.donnees;
    const m = this.machine;
    d.carteCible = 1;
    yield* this.appeler(QUEST.plateau_ciblage);
    for (;;) {
      yield* this.appeler(QUEST.curseur_memorise);
      yield* this.appeler(QUEST.designe_case);
      yield* this.appeler(QUEST.curseur_dessine);
      yield* this.appeler(QUEST.affiche_tampon);
      yield* this.appeler(QUEST.curseur_efface);
      if (d.commandes & BOUTON.droit) return this.sauter(QUEST.fin_action);
      m.si = ZONE_ANNULER;
      if (d.commandes & BOUTON.gauche) yield* this.appeler(QUEST.zone_sous_curseur);
      if (m.bx === ZONE_ANNULER_TOUCHEE) return this.sauter(QUEST.fin_action);
    }
  }

  // designe_case (0x0CE9) : la case de la carte sous le curseur. Un clic la valide
  // (cible_validee) ; sinon, si elle a été vue, le nom du monstre, du meuble ou du héros qui
  // l'occupe s'écrit sous la carte. Les pièges et le portail (32h à 37h) passent pour une case
  // vide, où un héros peut se tenir. Une case vide (ou pas vue) pendant le choix d'un sort est
  // notée case_vide_designee.
  *designerCase() {
    const d = this.donnees;
    const m = this.machine;
    yield* this.appeler(QUEST.lit_commandes_al);
    if (d.commandes & BOUTON.gauche) {
      d.cibleValidee = 1;
      return undefined;
    }
    d.monstreDesigne = 0;
    d.caseVideDesignee = 0;
    d.herosDesigne = 0xff;
    yield* this.appeler(QUEST.restaure_rect_es, { cx: NOM_DESIGNE.hauteur, bp: NOM_DESIGNE.largeur, di: NOM_DESIGNE.position });
    yield* this.appeler(QUEST.affiche_texte_sans_fond, { si: NOM_DESIGNE.blanc });
    yield* this.appeler(QUEST.zone_sous_curseur, { si: ZONE_ANNULER });
    const survolee = m.bx === ZONE_ANNULER_TOUCHEE;
    const icone = survolee ? ICONE_ANNULER.survolee : ICONE_ANNULER.normale;
    yield* this.copierImage(SEGMENT.odds, icone, ICONE_ANNULER.position, ICONE_ANNULER.taille, ICONE_ANNULER.taille);
    if (survolee) return undefined;

    let y = d.sourisY & 0xff;              // l'octet bas seul
    m.ax = (m.ax & 0xff00) | y;
    if (y < CARTE_ECRAN.y) return undefined;
    y -= CARTE_ECRAN.y;
    m.ax = (m.ax & 0xff00) | y;
    if (y >= CARTE_ECRAN.hauteur) return undefined;
    const ligne = y >> 3;
    d.ligneCurseur = ligne;
    m.ax = 2 * ligne;
    m.bx = LIGNES_GRILLE + 2 * ligne;
    m.dx = d.mot(m.bx);
    m.ax = d.curseurX;
    if (m.ax < CARTE_ECRAN.x) return undefined;
    m.ax = (m.ax - CARTE_ECRAN.x) >> 3;
    const colonne = m.ax & 0xff;
    if (colonne > DERNIERE_COLONNE) return undefined;
    d.colonneCurseur = colonne;
    const caseOccupants = (colonne + m.dx + GRILLE_OCCUPANTS) & 0xffff;
    m.bx = caseOccupants;
    d.caseDesignee = caseOccupants;
    if (d.octet(caseOccupants - DECALAGE_OCCUPANTS) & VUE) {
      const occupant = d.octet(caseOccupants);
      m.ax = (m.ax & 0xff00) | occupant;
      const commeVide = occupant === 0 || (occupant >= PIEGES_VISIBLES.premier && occupant < PIEGES_VISIBLES.fin);
      if (!commeVide && occupant < OCCUPANT.premierCode) {
        d.monstreDesigne = occupant;
        this.jeu.monstres.adresseMonstre(occupant);
        d.adresseCible = m.bx;
        const image = d.octet(m.bx + 8);
        m.ax = (m.ax & 0xff00) | image;
        if (image === IMAGE_SANS_ICONE) return undefined;
        m.ax = (2 * image) & 0xff;
        m.bx = NOMS_MONSTRES + m.ax;
        m.dx = d.mot(m.bx);
        return this.sauter(QUEST.affiche_chaine_sans_fond, { si: m.dx });
      }
      if (!commeVide) {
        m.ax = (m.ax & 0xff00) | ((occupant - OCCUPANT.premierCode) & 0xff);
        m.bx = (NOMS_OCCUPANTS + 2 * d.octet(OCCUPANTS_NOMS + ((occupant - OCCUPANT.premierCode) & 0xff))) & 0xffff;
        const nom = d.mot(m.bx);
        m.si = nom;
        if (nom === 0) return undefined;
        return this.sauter(QUEST.affiche_chaine_sans_fond);
      }
      for (let n = 0; n < PERSONNAGES; n++) {
        const fiche = FICHES + TAILLE_FICHE * n;
        if (d.octet(fiche) === 0) continue;
        if (d.octet(fiche + 2) !== d.ligneCurseur || d.octet(fiche + 1) !== d.colonneCurseur) continue;
        d.herosDesigne = d.octet(fiche + FICHE_TYPE);
        m.ax = (m.ax & 0xff00) | d.herosDesigne;
        m.cx = PERSONNAGES - n;
        m.bx = NOMS_HEROS + 2 * n;
        return this.sauter(QUEST.affiche_texte_sans_fond, { si: d.mot(m.bx) });
      }
      m.cx = 0;
      m.si = FICHES + TAILLE_FICHE * PERSONNAGES;
      m.bx = NOMS_HEROS + 2 * PERSONNAGES;
    }
    if (d.sortEnCours === 0) return undefined;
    d.caseVideDesignee = 1;
    return undefined;
  }

  // marque_case_courante (0x1D5D) : marque_case_vue sur la case en cours de dessin (grille des murs).
  marquerCaseCourante() {
    const caseZones = (this.donnees.caseDessinee - DECALAGE_MURS) & 0xffff;
    this.machine.bx = caseZones;
    this.marquerCaseVue(caseZones);
  }

  // marque_case (0x253F) : cadre de 24 × 24 sur la case du monstre DI, à l'écran de la carte.
  *marquerCase(monstre) {
    const d = this.donnees;
    const m = this.machine;
    const produit = d.octet(monstre + 2) * 0xa00;
    m.bx = produit & 0xffff;
    m.dx = ((produit >>> 16) & 0xff00) | 8;
    const position = (d.octet(monstre + 1) * 8 + m.bx + CADRE_CASE.decalage) & 0xffff;
    yield* this.copierImage(SEGMENT.odds, CADRE_CASE.image, position, CADRE_CASE.taille, CADRE_CASE.taille);
  }

  // plateau_ciblage (0x56D0) : la carte seule, le viseur pour curseur ; pour viser une case, l'icône
  // d'annulation en (224, 180) et l'écran qui s'ouvre en rideau.
  *plateauCiblage() {
    const d = this.donnees;
    yield* this.appeler(QUEST.efface_tampon);
    this.machine.si = SPRITE_CURSEUR;
    d.ecrireMot(SPRITE_CURSEUR + 0x0c, IMAGE_VISEUR);
    d.sansSprites = 1;
    yield* this.appeler(QUEST.dessine_carte);
    if (d.carteCible !== 0) {
      yield* this.copierImage(SEGMENT.odds, ICONE_ANNULER.normale, ICONE_ANNULER.position, ICONE_ANNULER.taille, ICONE_ANNULER.taille);
      yield* this.appeler(QUEST.affiche_tampon_rideau);
    }
    yield* this.appeler(QUEST.sauve_tampon);
    return this.sauter(QUEST.affiche_tampon);
  }
}
