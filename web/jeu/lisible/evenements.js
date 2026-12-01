// Événements de quête de QUEST.EXE : messages et effets propres à certaines quêtes, déclenchés par
// des drapeaux que posent la révélation d'une zone, une fouille ou la mort d'un monstre.
// Règles : original/notes/03-regles.md, « Événements de quête ».
//
// Les numéros de quête sont ceux du code (numero_quete, à partir de 0) : la quête 1 du code est la
// 2e du jeu.

import { Module, QUEST } from './module.js';
import { OCTET, MOT, definirVariables } from './donnees.js';

definirVariables({
  evenementA: [0x3fbf, OCTET],
  evenementB: [0x3fc0, OCTET],
  equipementRepris: [0x3fc1, OCTET],     // quête 6 du jeu : bit n quand le héros n a repris son équipement
  sorcierReveille: [0x3fc3, OCTET],      // quête 12 du jeu : le message n'est affiché qu'une fois
  etatQuete: [0x3fc6, OCTET],            // bit n : héros n hors de la quête ; 0Fh = plus aucun
});

const QUETE = { ragnar: 1, legsOrc: 5, karlen: 6, chateau: 9, brouette: 0x0b, sallesFroides: 0x0f, couloirsSilencieux: 0x10 };
const MESSAGE_EN_ATTENTE = 0x3fea;
const FICHE_RAGNAR = 0x46cb;             // 5e fiche : présente tant que Sir Ragnar est en jeu
const TOUS_SORTIS = 0x0f;
const EQUIPEMENT_FICHES = 0x4a8f;        // adresse de l'octet +0x0B de chaque fiche
const EQUIPEMENT_SAUVE = 0x4a97;         // équipement confisqué au départ, par héros
const TAILLE_EQUIPEMENT = 5;             // sorts connus (2 octets), artefacts, armes et armures
const ATTENTE_MESSAGE = 0x12c;
const MESSAGE = {
  ragnarTrouve: 0x0094,                  // VOUS AVEZ TROUVE SIR RAGNARD. UNE ALARME A AVERTI TOUS LES GARDES
  equipementRepris: 0x00bc,              // CETTE PIECE CONTIENT L'EQUIPEMENT QUE VOUS AVEZ CAPTURE
  karlen: 0x00c4,                        // KARLEN EST LE ZOMBI...
  orFaux: 0x00de,                        // L'OR TROUVE DANS LA MINE ETAIT FAUX
  sorcierReveille: 0x00ee,               // VOUS AVEZ ROMPU LE CACHET MAGIQUE ...
  pieceTournante: 0x022c,                // C'EST UNE PIECE TOURNANTE. ATTENTION EN LA QUITTANT
  brumeMort: 0x0234,                     // LA BRUME DE LA MORT HANTE CES SALLES ...
};

export class Evenements extends Module {
  // ---- quete_continue (0x06B4) : AL = 1 tant que la quête continue. Elle s'arrête quand tous les
  // héros sont sortis ou morts ; dans la 2e quête, pas tant que Sir Ragnar est encore en jeu.
  // Les drapeaux sont ceux de la dernière comparaison faite, comme dans l'original : un appelant
  // (0x1119, après une attaque ou un sort) teste ZF au lieu de AL.
  // Bogue de l'original : hors de la 2e quête, la quête finie laisse ZF = 0 (comparaison du numéro de
  // quête à 1) ; cet appelant croit alors qu'elle continue et n'affiche pas « LES JOUEURS SONT TOUS
  // ELIMINES ».
  queteContinue() {
    const d = this.donnees;
    let continue_ = 1;
    if (!this.comparer(d.etatQuete, TOUS_SORTIS)) {
      continue_ = 1;
    } else if (!this.comparer(d.numeroQuete, QUETE.ragnar)) {
      continue_ = 0;
    } else {
      continue_ = this.comparer(d.octet(FICHE_RAGNAR), 0) ? 0 : 1;
    }
    this.machine.ax = (this.machine.ax & 0xff00) | continue_;
    return continue_;
  }

  // cmp sur un octet : pose ZF, CF et SF comme le processeur ; rend vrai si égal.
  comparer(a, b) {
    const difference = (a - b) & 0xff;
    this.machine.zf = difference === 0 ? 1 : 0;
    this.machine.cf = a < b ? 1 : 0;
    this.machine.sf = difference >> 7;
    return difference === 0;
  }

  // ---- evenements_quete (0x0480) : un message à chaque passage de la boucle du tour, selon les
  // drapeaux. Le bit 80h d'un drapeau marque « message à afficher » ; il est effacé ensuite.

  *evenementsQuete() {
    const d = this.donnees;
    switch (d.numeroQuete) {
      case QUETE.ragnar:
        if (d.evenementA < 0x80) return;
        d.evenementA ^= 0x80;
        return yield* this.messageApresPause(MESSAGE.ragnarTrouve);
      case QUETE.karlen:
        if (d.evenementB < 0x80 || d.evenementB === 0xff) return;
        d.evenementB ^= 0x80;
        return yield* this.messageApresPause(MESSAGE.karlen);
      case QUETE.chateau: {
        const enAttente = d.mot(MESSAGE_EN_ATTENTE);
        if (enAttente !== 0) {
          d.ecrireMot(MESSAGE_EN_ATTENTE, 0);
          yield* this.appeler(QUEST.affiche_message, { bx: enAttente, si: enAttente });
        }
        if (d.evenementB !== 2) return;
        d.evenementB = 1;
        return yield* this.messageApresPause(MESSAGE.orFaux);
      }
      case QUETE.sallesFroides:
        if (d.evenementA !== 0x81) return;
        d.evenementA = 1;
        return yield* this.messageApresPause(MESSAGE.pieceTournante);
      case QUETE.couloirsSilencieux:
        if (d.evenementA !== 0) return;
        d.evenementA = 1;
        return yield* this.messageApresPause(MESSAGE.brumeMort);
      default:
        return;
    }
  }

  *messageApresPause(message) {
    yield* this.appeler(QUEST.temporise, { cx: ATTENTE_MESSAGE, si: message });
    yield* this.appeler(QUEST.affiche_message, { bx: message, si: message });
  }

  // ---- evenements_tour (0x06D6) : au tour d'un personnage.
  // 6e quête : le héros qui joue reprend l'équipement confisqué au départ.
  // Bogue de l'original : le drapeau est effacé dès le premier héros qui joue, qu'il reprenne son
  // équipement ou non ; un seul héros le reprend, pas chacun.
  // 12e quête : une fois, le Sorcier se réveille.

  *evenementsTour() {
    const d = this.donnees;
    if (d.numeroQuete === QUETE.legsOrc) {
      if (d.evenementB === 0) return undefined;
      d.evenementB = 0;
      const bit = (1 << d.personnageCourant) & 0xff;
      if (d.equipementRepris & bit) return undefined;
      d.equipementRepris |= bit;
      const destination = d.mot(EQUIPEMENT_FICHES + 2 * d.personnageCourant);
      const source = d.mot(EQUIPEMENT_SAUVE + 2 * d.personnageCourant);
      for (let n = 0; n < TAILLE_EQUIPEMENT; n++) d.ecrireOctet(destination + n, d.octet(source + n));
      this.poserRegistres({ si: source + TAILLE_EQUIPEMENT, di: destination + TAILLE_EQUIPEMENT, cx: 0 });
      this.machine.es = this.machine.ds;
      yield* this.appeler(QUEST.redessine_plateau);
      yield* this.afficherMessage(MESSAGE.equipementRepris);
      yield* this.appeler(QUEST.redessin_plateau);
      return this.sauter(QUEST.pause_puis_fin_fouille);
    }
    if (d.numeroQuete !== QUETE.brouette) return undefined;
    if (d.evenementB === 0 || d.sorcierReveille !== 0) return undefined;
    d.sorcierReveille += 1;
    yield* this.appeler(QUEST.redessine_plateau);
    return this.sauter(QUEST.message_puis_sortie, { si: MESSAGE.sorcierReveille });
  }

  // ---- evenements_et_piege (0x06D0) : evenements_tour, puis le piège en cours.
  *evenementsEtPiege() {
    yield* this.appeler(QUEST.evenements_tour);
    return this.sauter(QUEST.declenche_piege);
  }
}
