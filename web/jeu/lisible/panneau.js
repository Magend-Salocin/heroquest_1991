// Valeurs du panneau de QUEST.EXE : corps, esprit, or et déplacement restant du héros qui joue,
// écrits en chiffres dans des textes du segment de données, puis affichés (affiche_texte, blanc
// sans fond). Écran : original/notes/02-ecrans.md.

import { Module, QUEST, SEGMENT } from './module.js';
import { OCTET, definirVariables } from './donnees.js';

definirVariables({
  couleurTexte: [0x3750, OCTET],
  texteTransparent: [0x3759, OCTET],
});

const TEXTE = { or: 0x44e3, deplacement: 0x44eb, corpsEsprit: 0x44f1 };
const BLANC = 0x0f;
const ZERO = 0x30;
const ESPACE = 0x20;
const OR_MAXIMUM = 9999;
const FICHE = { corps: 6, esprit: 7, or: 9 };
const EFFACE_NOM = 0x45e1;               // texte qui efface le nom précédent
const NOMS_HEROS = 0x45d7;
const PORTRAITS = { table: 0x41e9, position: 0xf00, largeur: 0x20, hauteur: 0x2d };   // (0, 12)
const PERSONNAGE_COURANT = 0x3fa7;
// Icônes à gauche des valeurs (ODDS&SOD, 16 × 16) : or, déplacement, corps, esprit.
const ICONES_FICHE = [[0x5f20, 0x0de8], [0x5d20, 0x25a8], [0x5e20, 0x0e20], [0x6020, 0x25e0]];
const TAILLE_ICONE = 16;

export class Panneau extends Module {
  // ajoute_or (0x6906), ajoute_or_di (0x690A) : DX pièces pour la fiche DI. Bogue : la limite de
  // 9999 est testée avant l'ajout ; l'or peut la dépasser, et le chiffre des milliers s'affiche
  // alors avec le caractère qui suit '9' (« : »).
  ajouterOr(fiche, pieces) {
    const d = this.donnees;
    this.machine.di = fiche;
    if (d.mot(fiche + FICHE.or) >= OR_MAXIMUM) return;
    d.ecrireMot(fiche + FICHE.or, d.mot(fiche + FICHE.or) + pieces);
  }

  // chiffre_decimal (0x6509) : AL = '0' + nombre de fois que DX entre dans BX ; BX = le reste.
  chiffreDecimal(diviseur) {
    const m = this.machine;
    const quotient = Math.floor(m.bx / diviseur);
    m.bx -= quotient * diviseur;
    m.ax = (m.ax & 0xff00) | ((ZERO + quotient) & 0xff);
    m.dx = diviseur;
    return m.ax & 0xff;
  }

  // affiche_or (0x64D6) : l'or du héros qui joue.
  *afficherOr() {
    return yield* this.afficherOrFiche(this.donnees.adresseFicheCourante, TEXTE.or);
  }

  // affiche_or_fiche (0x64DD) : l'or de la fiche DI en 4 chiffres, aux octets 3 à 6 du texte BP.
  *afficherOrFiche(fiche, texte) {
    const d = this.donnees;
    const m = this.machine;
    m.di = fiche;
    m.bp = texte;
    m.bx = d.mot(fiche + FICHE.or);
    d.ecrireOctet(texte + 3, this.chiffreDecimal(1000));
    d.ecrireOctet(texte + 4, this.chiffreDecimal(100));
    d.ecrireOctet(texte + 5, this.chiffreDecimal(10));
    m.ax = (m.ax & 0xff00) | ((ZERO + m.bx) & 0xff);
    d.ecrireOctet(texte + 6, m.ax & 0xff);
    return this.afficherBlanc();
  }

  // affiche_valeurs_fiche (0x6518) : corps et esprit, or, puis le déplacement restant sur deux
  // chiffres (la dizaine nulle laissée en blanc).
  *afficherValeursFiche() {
    const d = this.donnees;
    const m = this.machine;
    yield* this.appeler(QUEST.affiche_corps_esprit);
    yield* this.appeler(QUEST.affiche_or);
    m.bp = TEXTE.deplacement;
    let unites = d.deplacementRestant;
    let dizaines = 0;
    while (unites >= 10) { unites -= 10; dizaines++; }
    m.cx = (m.cx & 0x00ff) | (dizaines << 8);
    const chiffre = (ZERO + dizaines) & 0xff;
    m.ax = (((ZERO + unites) & 0xff) << 8) | (chiffre === ZERO ? ESPACE : chiffre);
    d.ecrireOctet(TEXTE.deplacement + 3, m.ax & 0xff);
    d.ecrireOctet(TEXTE.deplacement + 4, m.ax >> 8);
    return this.afficherBlanc();
  }

  // affiche_corps_esprit (0x6554) : un chiffre pour le corps, un pour l'esprit.
  *afficherCorpsEsprit() {
    const d = this.donnees;
    const m = this.machine;
    const fiche = d.adresseFicheCourante;
    m.di = fiche;
    m.bp = TEXTE.corpsEsprit;
    d.ecrireOctet(TEXTE.corpsEsprit + 3, ZERO + d.octet(fiche + FICHE.corps));
    const esprit = (ZERO + d.octet(fiche + FICHE.esprit)) & 0xff;
    m.ax = (m.ax & 0xff00) | esprit;
    d.ecrireOctet(TEXTE.corpsEsprit + 7, esprit);
    return this.afficherBlanc();
  }

  // affiche_nom_portrait (0x661C) : nom et portrait du personnage qui joue.
  *afficherNomPortrait() {
    const d = this.donnees;
    const m = this.machine;
    yield* this.appeler(QUEST.affiche_texte_si, { si: EFFACE_NOM });
    const personnage = d.octet(PERSONNAGE_COURANT);
    m.bx = (NOMS_HEROS + 2 * personnage) & 0xffff;
    yield* this.appeler(QUEST.affiche_texte_sans_fond, { ax: (2 * personnage) & 0xff, dx: d.mot(m.bx), si: d.mot(m.bx) });
    m.bx = (2 * personnage) & 0xff;
    yield* this.copierImage(SEGMENT.odds, d.mot(PORTRAITS.table + m.bx), PORTRAITS.position, PORTRAITS.largeur, PORTRAITS.hauteur);
  }

  // dessine_icones_fiche (0x6680) : les quatre icônes à gauche des valeurs du panneau.
  *dessinerIconesFiche() {
    for (const [image, position] of ICONES_FICHE) {
      yield* this.copierImage(SEGMENT.odds, image, position, TAILLE_ICONE, TAILLE_ICONE);
    }
  }

  // Fin commune (0x6547) : le texte BP en blanc, sans fond.
  afficherBlanc() {
    const d = this.donnees;
    d.couleurTexte = BLANC;
    d.texteTransparent = 1;
    return this.sauter(QUEST.affiche_texte);
  }
}
