// Effets des sorts de QUEST.EXE. Règles : original/notes/03-regles.md, « Sorts ».
//
// Le lancement (action_sort, lance_sort, encore générés) choisit la cible et vérifie la vue, puis
// saute à l'effet du sort par la table effets_sorts, avec :
//   AL = heros_courant : le type du héros visé (0 à 4), ou 5 pour un monstre ;
//   SI = la fiche du héros visé, ou l'enregistrement du monstre ;
//   DI = la fiche du lanceur.
// Chaque effet finit par un message (sort_message : message, pause, fin de l'action), par la mort
// d'un héros (mort_puis_fin_action), ou par la mort d'un monstre.

import { Module, QUEST } from './module.js';
import { Fiche, EFFET_SORT, OCTET, definirVariables } from './donnees.js';
import { FACE } from './combat.js';

definirVariables({
  herosVise: [0x3fca, OCTET],
});

const SORT_MESSAGE = 0x0f6d;              // affiche le message BX, pause_250, fin_action
const MONSTRE = 5;                        // heros_courant pour une cible monstre
const CORPS_DEPART = 0x4394;
const ETAT_ACTION = 0x3f9b;
const ENCHANTEUR = 3;
const TEXTES = 0x5fc1;
const CHAINES_GENIE = { blessures: 0x188, zero: 0x18a };
const DRAPEAU_MONSTRE = { passeSonTour: 0x02, endormi: 0x04 };
const MESSAGE = {
  ennemiMort: 0x004e,
  genieBlesse: 0x0054,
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

  // Traversée de la roche : passer à travers un mur. Lancée par l'enchanteur après avoir bougé,
  // elle ne vaut qu'au tour suivant (bit 0x80, activé par fin_tour) ; sinon tout de suite (0x20).
  sortTraverseRoche(adresse) {
    const d = this.donnees;
    const tourSuivant = d.personnageCourant === ENCHANTEUR && (d.octet(ETAT_ACTION) & 0x01);
    const bit = tourSuivant ? EFFET_SORT.traverseeRocheLancee : EFFET_SORT.traverseeRoche;
    return this.poserEffet(adresse, bit, MESSAGE.traverseRoche);
  }

  lancerDe() {
    const face = this.jeu.combat.lancerDe();
    this.machine.bx = face;
    return face;
  }
}
