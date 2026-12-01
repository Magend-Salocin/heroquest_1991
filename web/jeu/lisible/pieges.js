// Déclenchement des pièges dans QUEST.EXE : quand un héros entre sur une case piégée,
// entre_piege (deplacement.js) note le piège dans piegeEnCours ; à la fin du pas, la boucle du tour
// l'applique ici. Règles : original/notes/03-regles.md, « Pièges ».
//
//   1 fosse cachée : 1 point de corps ;
//   2 fosse connue : un dé de combat, un crâne la fait tenir ; sinon comme la fosse cachée ;
//   3 lance : un dé de combat, un crâne et elle manque ; sinon 1 point de corps ;
//   4 chute de pierre : un dé à 6 faces, sur un 6 et sans casque 1 point de corps ; la case devient
//     un éboulis. Quêtes 5 et 12 : un rocher bouche un couloir ailleurs, et blesse le héros qui s'y trouve.

import { Module, QUEST } from './module.js';
import { Fiche, ARMURE, OCTET, definirVariables } from './donnees.js';
import { FACE } from './combat.js';

definirVariables({
  vueARefaireAussi: [0x3f97, OCTET],
});

const SPRITE_EN_MOUVEMENT = 2;
const HEROS_COURANT = 0x3fca;
const PERSONNAGE_VISE = 0x3fbc;
const GRILLE_OCCUPANTS = 0x586f;
const EBOULIS = 0x31;
const OPERANDE_EBOULIS = 0x26c9;          // opérande de « mov bx, ... » dans trois_des_un_point (code automodifié)
const TOUS_ABSENTS = 0x0f;
const QUETE_LABYRINTHE = 4;               // 5e quête
const QUETE_BROUETTE = 0x0b;              // 12e quête
const MESSAGE = {
  lances: 0x0030,                         // ... PIEGE A LANCES ... 1 POINT DE CORPS
  rocher: 0x003e,                         // UN ROCHER TOMBE / DANS LE COULOIR ET / BOUCHE LE PASSAGE
  maconnerie: 0x0040,                     // DE LA MAÇONNERIE TOMBE DU TOIT ...
  maconnerieManque: 0x0042,
  trappeTient: 0x011e,                    // LE MECANISME DE LA TRAPPE / CRAQUE SOUS VOTRE POIDS / MAIS TIENT BON
  solEffondre: 0x0120,                    // LE SOL S'EFFONDRE SOUS VOS PIEDS
};
// Rocher des quêtes 5 et 12 : case libérée, case où il tombe (DH y, DL x) et son adresse.
const ROCHER = {
  [QUETE_LABYRINTHE]: { liberee: GRILLE_OCCUPANTS + 6 * 26 + 25, position: 0x0719, occupant: GRILLE_OCCUPANTS + 7 * 26 + 25 },
  [QUETE_BROUETTE]: { liberee: GRILLE_OCCUPANTS + 1, position: 0x0000, occupant: GRILLE_OCCUPANTS },
};

export class Pieges extends Module {
  // ---- declenche_piege (0x2575)
  // Atteinte par un saut depuis evenements_et_piege. Rien pendant l'animation d'un pas.

  *declencherPiege() {
    const d = this.donnees;
    if (d.octet(d.adresseSpriteCourant) === SPRITE_EN_MOUVEMENT) return undefined;
    const piege = d.piegeEnCours;
    if (piege === 0) return undefined;
    if (piege === 1) {
      d.piegeEnCours = 0;
      return yield* this.blesser(MESSAGE.solEffondre);
    }
    return yield* this.piegeDes(piege);
  }

  // 1 point de corps, message, déplacement arrêté. À 1 point, le héros meurt.
  *blesser(message) {
    const d = this.donnees;
    yield* this.appeler(QUEST.son_piege, { si: message });
    const fiche = d.ficheCourante;
    fiche.pointsCorps -= 1;
    yield* this.appeler(QUEST.affiche_message, { bx: message, si: message, di: fiche.adresse });
    yield* this.appeler(QUEST.redessine_plateau);
    yield* this.appeler(QUEST.pause_150);
    yield* this.appeler(QUEST.arrete_deplacement);
    d.ecrireOctet(HEROS_COURANT, d.personnageCourant);
    if (d.ficheCourante.pointsCorps !== 0) return undefined;
    return this.sauter(QUEST.mort_puis_fin_action, { si: d.adresseFicheCourante });
  }

  // ---- piege_des (0x25BF) : les pièges qui lancent un dé. Entrée AL : le piège (2, 3 ou 4).

  *piegeDes(piege) {
    const d = this.donnees;
    d.piegeEnCours = 0;
    if (piege === 2) {
      if (this.lancerDeCombat() !== FACE.crane) return yield* this.blesser(MESSAGE.solEffondre);
      yield* this.afficherMessage(MESSAGE.trappeTient);
      return undefined;
    }
    if (piege === 3) {
      if (this.lancerDeCombat() === FACE.crane) return undefined;
      return yield* this.blesser(MESSAGE.lances);
    }
    if (d.numeroQuete === QUETE_BROUETTE) return yield* this.rocherBrouette();
    if (d.numeroQuete === QUETE_LABYRINTHE) return yield* this.rocherLabyrinthe();
    return yield* this.chuteMaconnerie();
  }

  lancerDeCombat() {
    const face = this.jeu.combat.lancerDe();
    this.machine.bx = face;
    return face;
  }

  // Chute de pierre : un dé à 6 faces ; sur un 6, sans casque, 1 point de corps. La case du piège
  // devient un éboulis.
  *chuteMaconnerie() {
    const d = this.donnees;
    const de = this.jeu.hasard.de6();
    const fiche = d.ficheCourante;
    let message = MESSAGE.maconnerieManque;
    if (de >= 5 && !fiche.porte('armures', ARMURE.casque)) {
      fiche.pointsCorps -= 1;
      yield* this.appeler(QUEST.son_piege);
      message = MESSAGE.maconnerie;
    }
    yield* this.afficherMessage(message);
    yield* this.appeler(QUEST.redessine_plateau);
    yield* this.appeler(QUEST.arrete_deplacement);
    d.ecrireOctet(GRILLE_OCCUPANTS + d.casePiege, EBOULIS);
    if (fiche.pointsCorps !== 0) return undefined;
    d.ecrireOctet(HEROS_COURANT, fiche.type);
    return this.sauter(QUEST.mort_puis_fin_action, { si: fiche.adresse });
  }

  // 5e quête : un rocher tombe en (25, 7) et bouche le couloir.
  *rocherLabyrinthe() {
    const d = this.donnees;
    const rocher = ROCHER[QUETE_LABYRINTHE];
    yield* this.afficherMessage(MESSAGE.rocher);
    yield* this.appeler(QUEST.redessine_plateau);
    yield* this.appeler(QUEST.redessin_plateau);
    d.ecrireOctet(rocher.liberee, 0);
    return yield* this.poserRocher(rocher);
  }

  // 12e quête : le rocher ne tombe qu'une fois tous les héros sortis de la quête (heros_absents = 0Fh),
  // en (0, 0).
  *rocherBrouette() {
    const d = this.donnees;
    const rocher = ROCHER[QUETE_BROUETTE];
    d.ecrireOctet(HEROS_COURANT, d.personnageCourant);
    yield* this.appeler(QUEST.heros_absent);
    if ((this.machine.ax & 0xff) !== TOUS_ABSENTS) return undefined;
    yield* this.appeler(QUEST.arrete_deplacement);
    yield* this.afficherMessage(MESSAGE.rocher);
    d.vueARefaireAussi = 1;
    d.ecrireOctet(rocher.liberee, 0);
    return yield* this.poserRocher(rocher);
  }

  // Si un héros est sur la case du rocher, trois_des_un_point le blesse ; sinon l'éboulis est posé.
  *poserRocher(rocher) {
    const d = this.donnees;
    d.ecrireOctet(PERSONNAGE_VISE, d.personnageCourant);
    yield* this.appeler(QUEST.case_libre, { dx: rocher.position });
    if ((this.machine.ax & 0xff) === 1) return this.sauter(QUEST.trois_des_un_point, { bx: rocher.occupant });
    d.ecrireOctet(rocher.occupant, EBOULIS);
    return undefined;
  }

  // ---- trois_des_un_point (0x26AF) : le héros (fiche SI) sous le rocher.
  // L'adresse de l'éboulis (BX) est écrite dans le code, dans l'opérande d'un « mov bx, ... » plus
  // loin : du code qui se modifie lui-même, pour garder une valeur sans variable.
  // Bogues de l'original : trois dés sont lancés mais leur résultat ne sert pas, le héros perd
  // toujours 1 point ; et l'éboulis n'est posé que si le héros meurt : s'il survit, le couloir
  // reste ouvert.
  *troisDesUnPoint(adresseEboulis, adresseFiche) {
    const d = this.donnees;
    const m = this.machine;
    m.ww(m.cs, OPERANDE_EBOULIS, adresseEboulis);
    this.jeu.combat.compterCranes(3);
    const fiche = new Fiche(d, adresseFiche);
    const avant = fiche.pointsCorps;
    fiche.pointsCorps = avant - 1;
    if (avant > 1) return undefined;
    d.ecrireOctet(m.rw(m.cs, OPERANDE_EBOULIS), EBOULIS);
    d.ecrireOctet(HEROS_COURANT, fiche.type);
    return this.sauter(QUEST.mort_puis_fin_action, { si: adresseFiche });
  }
}

