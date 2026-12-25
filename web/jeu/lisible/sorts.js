// Effets des sorts de QUEST.EXE. Règles : original/notes/03-regles.md, « Sorts ».
//
// Le lancement (action_sort, puis sort_sur_heros, sort_sur_monstre ou lance_sort) choisit la cible
// et vérifie la vue, puis saute à l'effet du sort par la table effets_sorts, avec :
//   AL = heros_courant : le type du héros visé (0 à 4), ou 5 pour un monstre ;
//   SI = la fiche du héros visé, ou l'enregistrement du monstre ;
//   DI = la fiche du lanceur.
// Chaque effet finit par un message (sort_message : message, pause, fin de l'action), par la mort
// d'un héros (mort_puis_fin_action), ou par la mort d'un monstre.

import { Module, QUEST, SEGMENT } from './module.js';
import { Fiche, EFFET_SORT, OCTET, MOT, definirVariables } from './donnees.js';
import { FACE } from './combat.js';

definirVariables({
  herosVise: [0x3fca, OCTET],
  carteCible: [0x3f91, OCTET],            // 1 : carte ouverte pour désigner une case
  monstreDesigne: [0x3fac, OCTET],        // monstre sous le curseur (1 à 32), 0 aucun
  caseVideDesignee: [0x3fad, OCTET],
  sortEnCours: [0x3fae, OCTET],           // 1 pendant le choix de la cible
  herosDesigne: [0x3fb5, OCTET],          // type du personnage sous le curseur, FFh aucun
  proprietesSort: [0x3fc9, OCTET],        // PROPRIETE du sort choisi
  caseDesignee: [0x3fd0, MOT],            // case sous le curseur (grille des occupants)
  effetSortChoisi: [0x4097, MOT],         // routine d'effet du sort en cours
  etatIconeSorts: [0x4301, OCTET],        // état de l'icône des sorts (icône 11 du panneau)
});

const SORT_MESSAGE = 0x0f6d;              // affiche le message BX, pause_250, fin_action
const MONSTRE = 5;                        // heros_courant pour une cible monstre
const CASE_VIDE = 6;                      // heros_courant pour une case vide
const EFFET_SORT_CHOISI = 0x4097;
const EFFETS_SORTS = 0x5a6f;              // 13 routines d'effet, par numéro de sort - 1
const PROPRIETES_SORTS = 0x4387;          // un octet par sort (1 à 13)
const PROPRIETE = { personnage: 1, monstre: 2, caseVide: 4 };
const SANS_VUE = [6, 9, 13];              // génie, feu de colère, génie qui révèle la pièce
const PREMIERE_PIECE = 0x15;              // zones 21 et plus : les pièces (en dessous, les couloirs)
const LANCEURS = { premier: 2, dernier: 3 };  // elfe et enchanteur
const ICONE_ENFONCEE = 0x1c;
const ZONE_ANNULER = 0x4337;              // icône d'annulation, (224, 180)-(240, 196)
const ZONE_CLIQUEE_ANNULER = 2;
const MODE_SORTS = 5;                     // mode_inventaire
const A_BOUGE = 0x02;                     // etat_action
const SORCIER_ROI = { types: 0x0c, typeExtension: 0x0e };  // types 11 et 12 (11 + 1 et 12, bit 0 effacé)
const QUETE_EXTENSION = 0x0f;
const DECALAGE_GRILLE_ZONES = 0x400;      // grille des occupants - grille des zones
const DECALAGE_GRILLE_MURS = 0x200;       // grille des occupants - grille des murs
const IMAGE_ANNULER = 0x3620;             // icône d'annulation, 16 × 16, dans seg_odds
const POSITION_ANNULER = 180 * 320 + 224;
const FICHE = { elfe: 0x4697, enchanteur: 0x46b1 };
const HEROS_EN_JEU = 0x44a0;              // un octet par héros (0 à 3)
const COMMANDES_JOUEURS = 0x3195;         // commande du joueur de chaque héros (QUEST.CFG)
const ELFE = 2;
const ELEMENTS = 4;                       // air, feu, terre, eau
const ELEMENTS_SORTS = 0xac13;            // un octet par élément : 0 libre, 1 elfe, 2 enchanteur
const LIBRE = 0;
const SORTS_ELEMENTS = 0xacd9;            // bits de +0x0B et +0x0C de chaque élément
const ZONES_ELEMENTS = 0xaa82;            // zones cliquables des 4 cartes
const TEXTE_CHOIX = { elfe: 0x1b4, enchanteur: 0x1b6 };
const BOUCLE_REGARDER = 0x0cbb;           // boucle de mode_regarder, après l'ouverture de la carte
const CORPS_DEPART = 0x4394;
const ETAT_ACTION = 0x3f9b;
const ENCHANTEUR = 3;
const TEXTES = 0x5fc1;
const CHAINES_GENIE = { blessures: 0x188, zero: 0x18a };
const DRAPEAU_MONSTRE = { passeSonTour: 0x02, endormi: 0x04 };
const MESSAGE = {
  ennemiMort: 0x004e,
  genieBlesse: 0x0054,
  pasVu: 0x0024,                          // VOUS NE POUVEZ PAS JETER CE SORT A QUELQU'UN QUE VOUS NE VOYEZ PAS
  gaspille: 0x0056,                       // CE SORT N'A AUCUN / EFFET SUR UN ENNEMI. / IL A ETE GASPILLE
  guerison: 0x0058,
  traverseRoche: 0x005a,
  vent: 0x005c,
  tempeteHeros: 0x005e,
  tempeteMonstre: 0x0062,
  sommeilHeros: 0x0064,
  sommeilMonstre: 0x0068,
  sommeilHerosResiste: 0x006a,
  sommeilMonstreResiste: 0x006c,
  feuMonstreResiste: 0x0072,
  feuColere: 0x0074,
  bouleFeu: 0x0078,
  brume: 0x0080,
  courage: 0x008c,
  peauPierre: 0x008e,
};

export class Sorts extends Module {
  get herosEstVise() { return this.donnees.herosVise !== MONSTRE; }
  cible(adresse) { return new Fiche(this.donnees, adresse); }
  message(numero) { return this.sauter(SORT_MESSAGE, { bx: numero }); }

  // ---- Lancement

  // action_sort (0x2C74) : icône des sorts enfoncée, pour l'elfe et l'enchanteur. Le joueur choisit
  // un sort dans l'inventaire (fiche +0x16), puis désigne la cible sur la carte, ou annule.
  // Avec la baguette de rappel, les sprites ne sont pas redessinés pendant le choix.
  // Selon les propriétés du sort et la cible : sort_sur_heros, sort_sur_monstre, lance_sort (case
  // vide, aucun sort ne le permet), ou « IL A ETE GASPILLE » et le sort est retiré.
  // Constat : le test d'etat_action (masque 0, déjà relevé) est toujours vrai ; attaque_repetee
  // n'est jamais lue ni posée ici.
  *actionSort() {
    const d = this.donnees;
    const m = this.machine;
    if (d.personnageCourant < LANCEURS.premier || d.personnageCourant > LANCEURS.dernier) return undefined;
    if (d.etatIconeSorts !== ICONE_ENFONCEE) return undefined;
    if (d.baguetteDeRappel === 1) d.sansSprites = 1;
    d.modeInventaire = MODE_SORTS;
    yield* this.appeler(QUEST.inventaire_sorts);
    if (d.objetChoisi === 0) return undefined;

    const fiche = d.ficheCourante;
    const index = (fiche.sortChoisi - 1) & 0xff;
    m.di = fiche.adresse;
    m.bx = index;
    m.ax = (m.ax & 0xff00) | d.octet(PROPRIETES_SORTS + index);
    d.proprietesSort = m.ax & 0xff;
    d.sortEnCours = 1;
    d.carteCible = 1;
    yield* this.appeler(QUEST.plateau_ciblage);
    d.cibleValidee = 0;
    d.monstreDesigne = 0;
    d.caseVideDesignee = 0;
    d.herosDesigne = 0xff;
    do {
      yield* this.appeler(QUEST.curseur_memorise);
      yield* this.appeler(QUEST.designe_case);
      yield* this.appeler(QUEST.curseur_dessine);
      yield* this.appeler(QUEST.affiche_tampon);
      yield* this.appeler(QUEST.curseur_efface);
      yield* this.appeler(QUEST.zone_cliquee, { si: ZONE_ANNULER });
      if (m.bx === ZONE_CLIQUEE_ANNULER) return this.sauter(QUEST.fin_action);
    } while (d.cibleValidee === 0);

    if (d.etatAction & A_BOUGE) d.baguetteDeRappel = 0;
    yield* this.appeler(QUEST.fin_deplacement);
    d.objetChoisi = 0;
    m.di = d.adresseFicheCourante;
    const proprietes = d.proprietesSort;
    m.cx = (m.cx & 0xff00) | proprietes;
    if ((proprietes & PROPRIETE.personnage) && d.herosDesigne !== 0xff) {
      return this.sauter(QUEST.sort_sur_heros, { al: d.herosDesigne });
    }
    if (proprietes & PROPRIETE.monstre) {
      this.poserRegistres({ al: d.monstreDesigne });
      if (d.monstreDesigne !== 0) return this.sauter(QUEST.sort_sur_monstre);
    }
    if ((proprietes & PROPRIETE.caseVide) && d.caseVideDesignee !== 0) {
      d.herosVise = CASE_VIDE;
      return this.sauter(QUEST.lance_sort);
    }
    yield* this.afficherMessage(MESSAGE.gaspille);
    yield* this.appeler(QUEST.retire_sort, { di: d.adresseFicheCourante });
    return this.sauter(QUEST.fin_action);
  }

  // sort_sur_monstre (0x0E4E) : la cible est le monstre désigné (DS:3FD4). Sur le Sorcier-Roi, le
  // sort est sans effet. Bogue de l'original : dans ce cas, seul le sort choisi est effacé, pas le
  // sort connu (retire_sort n'est pas appelée) : « IL A ETE GASPILLE », mais il reste utilisable.
  *sortSurMonstre() {
    const d = this.donnees;
    const m = this.machine;
    d.herosVise = MONSTRE;
    m.si = d.adresseCible;
    let type = d.octet(m.si + 9);
    let sorcierRoi;
    if (d.numeroQuete >= QUETE_EXTENSION) {
      sorcierRoi = type === SORCIER_ROI.typeExtension;
    } else {
      type = (type + 1) & 0xfe;
      sorcierRoi = type === SORCIER_ROI.types;
    }
    this.poserRegistres({ al: type });
    if (!sorcierRoi) return yield* this.lancerSort();
    d.sortEnCours = 0;
    d.ecrireOctet(m.di + 0x16, 0);
    return this.message(MESSAGE.gaspille);
  }

  // sort_sur_heros (0x0E79) : AL = type du personnage visé ; SI = sa fiche.
  *sortSurHeros(vise) {
    this.donnees.herosVise = vise;
    yield* this.appeler(QUEST.fiche_personnage);
    return yield* this.lancerSort();
  }

  // lance_sort (0x0E7F) : le sort est retiré de la fiche (une fois par quête) et son son joué. Puis il
  // faut voir la cible (ligne de vue), sauf pour le génie, le feu de colère, sur soi-même, ou si la
  // cible est dans la même pièce que le lanceur. Sinon le sort est perdu : « VOUS NE POUVEZ PAS
  // JETER CE SORT A QUELQU'UN QUE VOUS NE VOYEZ PAS » pour un héros, « IL A ETE GASPILLE » pour un
  // monstre. Enfin, saut à la routine d'effet (effets_sorts) avec AL = heros_courant.
  *lancerSort() {
    const d = this.donnees;
    const m = this.machine;
    d.sortEnCours = 0;
    const fiche = d.ficheCourante;
    m.di = fiche.adresse;
    const sort = fiche.sortChoisi;
    const ah = m.ax & 0xff00;
    yield* this.appeler(QUEST.mot_table, { al: sort - 1, bx: EFFETS_SORTS });
    d.effetSortChoisi = m.dx;
    m.ax = ah | sort;
    yield* this.appeler(QUEST.retire_sort);
    yield* this.appeler(QUEST.son_sort);
    m.ax = ah | sort;
    if (SANS_VUE.includes(sort)) return this.effet();
    this.poserRegistres({ al: d.herosVise });
    if (d.herosVise === fiche.type) return this.effet();       // sur soi-même

    yield* this.appeler(QUEST.adresse_case_perso);
    const zone = m.ax & 0xff;
    if (zone >= PREMIERE_PIECE) {
      m.cx = (m.cx & 0x00ff) | (zone << 8);
      const zoneCible = d.octet(d.caseDesignee - DECALAGE_GRILLE_ZONES) & 0x3f;
      this.poserRegistres({ al: zoneCible });
      if (zoneCible === zone) return this.effet();
    }
    if (d.herosVise >= MONSTRE) {
      yield* this.appeler(QUEST.vue_cible);
      if (d.resultatVise !== 0) return this.message(MESSAGE.gaspille);
      return this.effet();
    }
    yield* this.appeler(QUEST.fiche_personnage, { al: d.herosVise });
    const cible = this.cible(m.si);
    yield* this.appeler(QUEST.ligne_de_vue, { bx: (cible.x << 8) | cible.y });
    m.bx = MESSAGE.pasVu;
    if (d.resultatVise !== 0) return this.message(MESSAGE.pasVu);
    return this.effet();
  }

  effet() {
    return this.sauter(this.donnees.effetSortChoisi, { al: this.donnees.herosVise, bx: EFFET_SORT_CHOISI });
  }

  // retire_sort (0x2D84) : efface le bit du sort choisi dans les sorts connus (+0x0B : sorts 1 à 6,
  // +0x0C : 7 à 12) et le sort choisi. Le bit est inversé (xor), pas effacé.
  // Bogue de l'original : le génie qui révèle la pièce est rangé comme sort 13 ; son bit serait le
  // 7e de +0x0C (0x40), qui n'est pas un sort. Le génie (sort 6, +0x0B bit 0x20) n'est jamais retiré
  // quand on lui ordonne de révéler la pièce, et peut resservir.
  retirerSort(adresseFiche) {
    const d = this.donnees;
    const m = this.machine;
    let sort = d.octet(adresseFiche + 0x16);
    let bits = 0;
    if (sort !== 0) {
      bits = 1;
      if (sort >= 7) { bits = 0x100; sort -= 6; }
      for (sort -= 1; sort !== 0; sort -= 1) bits = (bits * 2) & 0xffff;
    }
    d.ecrireOctet(adresseFiche + 0x0b, d.octet(adresseFiche + 0x0b) ^ (bits & 0xff));
    d.ecrireOctet(adresseFiche + 0x0c, d.octet(adresseFiche + 0x0c) ^ (bits >> 8));
    d.ecrireOctet(adresseFiche + 0x16, 0);
    m.ax = (m.ax & 0xff00) | sort;
    m.bx = bits;
  }

  // sort_message (0x0F6D) : le message BX du sort, une pause, puis fin de l'action.
  *sortMessage(message) {
    yield* this.appeler(QUEST.affiche_message, { bx: message });
    yield* this.appeler(QUEST.pause_250);
    return this.sauter(QUEST.fin_action);
  }

  // Effets qui posent un bit dans les effets de sorts de la cible (+0x18). Lancés sur un monstre
  // (ce que proprietes_sorts n'autorise pas pour eux), ils écriraient hors de son enregistrement.
  poserEffet(adresse, bit, message) {
    this.cible(adresse).effetsSorts |= bit;
    return this.message(message);
  }

  sortBrume(adresse) { return this.poserEffet(adresse, EFFET_SORT.voileDeBrume, MESSAGE.brume); }
  sortVent(adresse) { return this.poserEffet(adresse, EFFET_SORT.ventRapide, MESSAGE.vent); }
  sortCourage(adresse) { return this.poserEffet(adresse, EFFET_SORT.courage, MESSAGE.courage); }
  sortPeauPierre(adresse) { return this.poserEffet(adresse, EFFET_SORT.peauDePierre, MESSAGE.peauPierre); }

  // Eau de guérison et guérison du corps : +4 points de corps, sans dépasser ceux du départ.
  // Bogue de l'original : la guérison du corps peut viser un monstre ; SI est alors l'enregistrement
  // du monstre, et ce sont ses drapeaux (+6) qui gagnent 4, avec le plafond lu après la table des
  // points de départ.
  sortGuerison(adresse) {
    const d = this.donnees;
    const maximum = d.octet(CORPS_DEPART + d.herosVise);
    const points = (d.octet(adresse + 6) + 4) & 0xff;
    d.ecrireOctet(adresse + 6, points <= maximum ? points : maximum);
    return this.message(MESSAGE.guerison);
  }

  // Tempête : la cible passe son prochain tour.
  sortTempete(adresse) {
    const d = this.donnees;
    if (this.herosEstVise) return this.poserEffet(adresse, EFFET_SORT.tempete, MESSAGE.tempeteHeros);
    const monstre = d.adresseCible;
    d.ecrireOctet(monstre + 6, d.octet(monstre + 6) | DRAPEAU_MONSTRE.passeSonTour);
    return this.message(MESSAGE.tempeteMonstre);
  }

  // Sommeil : un dé de combat ; un bouclier blanc et la cible résiste.
  sortSommeil(adresse) {
    const d = this.donnees;
    const resiste = this.lancerDe() === FACE.bouclierBlanc;
    if (this.herosEstVise) {
      if (resiste) return this.message(MESSAGE.sommeilHerosResiste);
      return this.poserEffet(adresse, EFFET_SORT.endormi, MESSAGE.sommeilHeros);
    }
    if (resiste) return this.message(MESSAGE.sommeilMonstreResiste);
    const monstre = d.adresseCible;
    d.ecrireOctet(monstre + 6, d.octet(monstre + 6) | DRAPEAU_MONSTRE.endormi);
    return this.message(MESSAGE.sommeilMonstre);
  }

  // Boule de feu : deux dés de combat ; 2 points de dégâts, moins un par bouclier blanc.
  // Un monstre touché meurt.
  *sortBouleFeu(adresse) {
    let boucliers = 0;
    if (this.lancerDe() === FACE.bouclierBlanc) boucliers++;
    if (this.lancerDe() === FACE.bouclierBlanc) boucliers++;
    const degats = 2 - boucliers;
    if (degats === 0) return this.resister();
    if (!this.herosEstVise) return yield* this.tuerMonstre(adresse);
    return this.blesser(adresse, degats, MESSAGE.bouleFeu);
  }

  // Feu de colère : un dé de combat ; sauf bouclier blanc, 1 point de dégât. Le héros meurt à
  // 1 point ; à 0, le compteur (un octet) passe à 255 et il survit.
  *sortFeuColere(adresse) {
    if (this.lancerDe() === FACE.bouclierBlanc) return this.resister();
    if (!this.herosEstVise) return yield* this.tuerMonstre(adresse);
    const fiche = this.cible(adresse);
    if (fiche.pointsCorps === 1) return this.sauter(QUEST.mort_puis_fin_action, { si: adresse });
    fiche.pointsCorps -= 1;
    return this.message(MESSAGE.feuColere);
  }

  // Un héros qui résiste au feu reçoit le message de la boule de feu (0x78), quel que soit le sort.
  resister() {
    return this.message(this.herosEstVise ? MESSAGE.bouleFeu : MESSAGE.feuMonstreResiste);
  }

  // Dégâts à un héros (boule de feu) : à 0 point ou moins, il meurt.
  blesser(adresse, degats, message) {
    const fiche = this.cible(adresse);
    if (fiche.pointsCorps <= degats) return this.sauter(QUEST.mort_puis_fin_action, { si: adresse });
    fiche.pointsCorps -= degats;
    return this.message(message);
  }

  *tuerMonstre(adresse) {
    yield* this.appeler(QUEST.retire_monstre, { si: adresse });
    return this.message(MESSAGE.ennemiMort);
  }

  // Génie : cinq dés de combat contre la cible. Un monstre meurt au premier crâne (sinon le sort
  // est gaspillé) ; un héros perd un point par crâne, et le nombre s'écrit dans le message.
  // heros_courant = 6 (aucune cible) : le génie révèle la pièce (sort 13, sort_genie_revele).
  *sortGenie(adresse) {
    const d = this.donnees;
    if (d.herosVise === 6) return this.sauter(QUEST.sort_genie_revele);
    const cranes = this.jeu.combat.compterCranes(5);
    if (!this.herosEstVise) {
      if (cranes === 0) return this.message(MESSAGE.gaspille);
      return yield* this.tuerMonstre(adresse);
    }
    const fiche = this.cible(adresse);
    if (fiche.pointsCorps <= cranes) {
      fiche.pointsCorps -= cranes;
      return this.sauter(QUEST.mort_puis_fin_action, { si: adresse });
    }
    fiche.pointsCorps -= cranes;
    d.ecrireOctet((d.mot(TEXTES + CHAINES_GENIE.blessures) + TEXTES) & 0xffff, cranes + 0x30);
    d.ecrireOctet((d.mot(TEXTES + CHAINES_GENIE.zero) + TEXTES) & 0xffff, 0x30);
    return this.message(MESSAGE.genieBlesse);
  }

  // sort_genie_revele (0x102D) : le génie révèle la pièce de l'autre côté de la case désignée
  // (deux lignes plus haut dans la grille des murs), la carte est redessinée avec l'icône
  // d'annulation en (224, 180), puis le joueur regarde la carte comme avec l'icône « regarder »
  // (mode_regarder, sans retour) jusqu'au bouton droit ou à l'annulation.
  *sortGenieRevele() {
    const d = this.donnees;
    yield* this.appeler(QUEST.revele_derriere_porte, { bx: d.caseDesignee - DECALAGE_GRILLE_MURS });
    yield* this.appeler(QUEST.dessine_carte);
    yield* this.copierImage(SEGMENT.odds, IMAGE_ANNULER, POSITION_ANNULER, 16, 16);
    yield* this.appeler(QUEST.sauve_tampon);
    yield* this.appeler(QUEST.affiche_tampon);
    return this.sauter(BOUCLE_REGARDER);
  }

  // Traversée de la roche : passer à travers un mur. Lancée par l'enchanteur après avoir bougé,
  // elle ne vaut qu'au tour suivant (bit 0x80, activé par fin_tour) ; sinon tout de suite (0x20).
  sortTraverseRoche(adresse) {
    const d = this.donnees;
    const tourSuivant = d.personnageCourant === ENCHANTEUR && (d.octet(ETAT_ACTION) & 0x01);
    const bit = tourSuivant ? EFFET_SORT.traverseeRocheLancee : EFFET_SORT.traverseeRoche;
    return this.poserEffet(adresse, bit, MESSAGE.traverseRoche);
  }

  // ---- Choix des sorts au départ de la quête

  // attribue_sorts (0x7F74) : l'elfe et l'enchanteur perdent leurs sorts, choisissent les éléments
  // (choix_elements), puis chacun reçoit les trois sorts de ses éléments (sorts_elements : bits de
  // +0x0B et +0x0C). Si les deux héros jouent, un élément resté libre va à l'enchanteur.
  *attribuerSorts() {
    const d = this.donnees;
    for (const fiche of [FICHE.elfe, FICHE.enchanteur]) {
      d.ecrireOctet(fiche + 0x0b, 0);
      d.ecrireOctet(fiche + 0x0c, 0);
    }
    yield* this.appeler(QUEST.choix_elements);
    const deuxLanceurs = d.octet(HEROS_EN_JEU + ELFE) !== 0 && d.octet(HEROS_EN_JEU + ENCHANTEUR) !== 0;
    for (let element = 0; element < ELEMENTS; element++) {
      let proprietaire = d.octet(ELEMENTS_SORTS + element);
      if (proprietaire === LIBRE) {
        if (!deuxLanceurs) continue;
        proprietaire = 2;
        d.ecrireOctet(ELEMENTS_SORTS + element, proprietaire);
      }
      const fiche = proprietaire === 1 ? FICHE.elfe : FICHE.enchanteur;
      const bits = SORTS_ELEMENTS + 2 * element;
      d.ecrireOctet(fiche + 0x0b, d.octet(fiche + 0x0b) | d.octet(bits));
      d.ecrireOctet(fiche + 0x0c, d.octet(fiche + 0x0c) | d.octet(bits + 1));
    }
  }

  // choix_elements (0x7FD1) : l'enchanteur choisit trois éléments (un seul si l'elfe joue aussi),
  // puis l'elfe un, chacun avec les commandes de son joueur (souris, clavier ou joystick).
  *choisirElements() {
    const d = this.donnees;
    const elfe = d.octet(HEROS_EN_JEU + ELFE);
    const enchanteur = d.octet(HEROS_EN_JEU + ENCHANTEUR);
    if (((elfe + enchanteur) & 0xff) === 0) return undefined;
    d.choixMenu = 0;
    d.ecrireMot(ELEMENTS_SORTS, 0);
    d.ecrireMot(ELEMENTS_SORTS + 2, 0);
    if (enchanteur !== 0) {
      d.choixMenu = 2;
      d.commandeType = d.octet(COMMANDES_JOUEURS + ENCHANTEUR);
      for (let choix = elfe !== 0 ? 1 : 3; choix > 0; choix--) {
        yield* this.appeler(QUEST.choisit_element, { si: TEXTE_CHOIX.enchanteur });
      }
    }
    if (d.octet(HEROS_EN_JEU + ELFE) === 0) return undefined;
    d.choixMenu = 1;
    d.commandeType = d.octet(COMMANDES_JOUEURS + ELFE);
    return this.sauter(QUEST.choisit_element, { si: TEXTE_CHOIX.elfe });
  }

  // choisit_element (0x802A) : le message SI (« ... CHOISIS TES SORTS ») sur les cartes des
  // éléments encore libres ; un clic sur une carte libre la donne au héros (choix_menu : 1 elfe,
  // 2 enchanteur). Un clic sur une carte déjà prise est ignoré.
  *choisirElement(message) {
    const d = this.donnees;
    const m = this.machine;
    yield* this.appeler(QUEST.dessine_elements);
    yield* this.appeler(QUEST.affiche_chaine_sans_fond, { si: message });
    yield* this.appeler(QUEST.sauve_tampon);
    for (;;) {
      yield* this.appeler(QUEST.curseur_memorise);
      yield* this.appeler(QUEST.curseur_dessine);
      yield* this.appeler(QUEST.affiche_tampon);
      yield* this.appeler(QUEST.curseur_efface);
      yield* this.appeler(QUEST.lit_commandes);
      yield* this.appeler(QUEST.zone_cliquee, { si: ZONES_ELEMENTS });
      if (m.bx < 2 || m.bx > 8) continue;
      const element = ((m.bx & 0xff) >> 1) - 1;
      if (d.octet(ELEMENTS_SORTS + element) !== LIBRE) continue;
      d.ecrireOctet(ELEMENTS_SORTS + element, d.choixMenu);
      yield* this.appeler(QUEST.son_clic);
      return this.sauter(QUEST.attend_relache_boutons);
    }
  }

  lancerDe() {
    const face = this.jeu.combat.lancerDe();
    this.machine.bx = face;
    return face;
  }
}
