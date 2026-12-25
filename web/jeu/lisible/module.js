// Base des modules lisibles.
//
// Une méthode qui doit attendre (le joueur, l'écran, une animation) est une fonction génératrice
// (function*). Pour appeler une routine du code d'origine, elle écrit :
//   yield* this.appeler(QUEST.affiche_message, { bx: MESSAGE.ennemiMort });
// La machine exécute alors cette routine, au rythme du temps réel, puis reprend la méthode
// juste après. Voir routines.js pour le mécanisme.

import { QUEST } from './adresses.gen.js';
import { MESSAGE } from './messages.js';

// Valeur cédée par une méthode génératrice pour rendre la main à la machine sans rien appeler.
export const PAUSE = -1;

// Segments des images, lus par copie_image dans segment_source.
export const SEGMENT = { odds: 0x5e2d, annexe: 0x5e27, graphics: 0x5e2b };   // seg_odds (ODDS&SOD), seg_annexe (image de l'écran), seg_graphics
const SEGMENT_SOURCE = 0x374e;
const SEGMENT_TAMPON = 0x1463;            // tampon de l'écran, relatif au chargement du programme

export class Module {
  constructor(jeu) {
    this.jeu = jeu;
    this.donnees = jeu.donnees;
    this.machine = jeu.machine;
  }

  // Appelle une routine d'origine. registres : valeurs à poser avant l'appel
  // (ax, bx, cx, dx, si, di, bp, ou al pour l'octet bas de AX seul).
  *appeler(adresse, registres = {}) {
    this.poserRegistres(registres);
    yield adresse;
  }

  // Fin d'une routine d'origine qui se termine par un saut (jmp) vers une autre routine :
  // la méthode renvoie l'adresse, la machine continue là-bas.
  sauter(adresse, registres = {}) {
    this.poserRegistres(registres);
    return adresse;
  }

  // Saut pris dans une longue boucle : le code généré rend la main à la machine à chaque saut pris
  // dès que sa tranche d'instructions est épuisée. Une routine lisible qui compte ses instructions
  // au fur et à mesure fait de même aux mêmes endroits : le temps du jeu avance alors par les mêmes
  // tranches (le compteur d'horloge du BIOS est mis à jour au début de chacune).
  *sautPris() {
    if (this.machine.pas <= 0) yield PAUSE;
  }

  // Interruption du BIOS, du DOS ou d'un pilote, réessayée tant qu'elle ne peut pas répondre
  // (une touche attendue, par exemple), comme le code généré.
  *interrompre(numero) {
    const m = this.machine;
    while (!m.interruption(numero)) {
      m.pas = 0;
      yield PAUSE;
    }
  }

  // Boucle vide de `tours` tours de `parTour` instructions, revenant au début par un saut pris
  // (loop) : comptée par paquets, avec les fins de tranche aux mêmes tours que le code généré
  // (après chaque saut pris, pas après le dernier tour).
  *boucleComptee(tours, parTour) {
    const m = this.machine;
    while (tours > 0) {
      const avantFinDeTranche = m.pas > 0 ? Math.ceil(m.pas / parTour) : 1;
      const paquet = Math.min(tours, avantFinDeTranche);
      this.compter(paquet * parTour);
      tours -= paquet;
      if (tours > 0) yield* this.sautPris();
    }
  }

  // Instructions à compter en plus du coût de l'étape : les copies (rep movs, rep stos) et les
  // boucles que l'original compte une à une, pour que le temps du jeu reste le même.
  compter(instructions) {
    this.machine.t += instructions;
    this.machine.pas -= instructions;
  }

  poserRegistres(registres) {
    for (const [nom, valeur] of Object.entries(registres)) {
      if (nom === 'al') this.machine.ax = (this.machine.ax & 0xff00) | (valeur & 0xff);
      else this.machine[nom] = valeur & 0xffff;
    }
  }

  // Copie une image (copie_image) du segment lu en `variableSegment` (SEGMENT.odds...) vers le
  // tampon de l'écran, en `position` (y × 320 + x). Les appelants d'origine encadrent l'appel de
  // push ds / pop ds : copie_image change DS.
  *copierImage(variableSegment, source, position, largeur, hauteur) {
    const m = this.machine;
    const segment = this.donnees.mot(variableSegment);
    this.donnees.ecrireMot(SEGMENT_SOURCE, segment);
    m.es = (m.L + SEGMENT_TAMPON) & 0xffff;
    const ds = m.ds;
    yield* this.appeler(QUEST.copie_image, { ax: segment, si: source, di: position, bp: largeur, cx: hauteur });
    m.ds = ds;
  }

  // Boîte de message (affiche_message) ; le bouton choisi est ensuite dans donnees.choixMenu.
  *afficherMessage(numero) {
    yield* this.appeler(QUEST.affiche_message, { bx: numero });
  }
}

export { QUEST, MESSAGE };
