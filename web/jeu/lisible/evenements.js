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
  herosAbsents: [0x3fc5, OCTET],
});

const QUETE = { ragnar: 1, legsOrc: 5, karlen: 6, chateau: 9, brouette: 0x0b, sallesFroides: 0x0f, couloirsSilencieux: 0x10 };
const MESSAGE_EN_ATTENTE = 0x3fea;
const FICHE_RAGNAR = 0x46cb;             // 5e fiche : présente tant que Sir Ragnar est en jeu
const TOUS_SORTIS = 0x0f;
const EQUIPEMENT_FICHES = 0x4a8f;        // adresse de l'octet +0x0B de chaque fiche
const EQUIPEMENT_SAUVE = 0x4a97;         // équipement confisqué au départ, par héros
const TAILLE_EQUIPEMENT = 5;             // sorts connus (2 octets), artefacts, armes et armures
const ATTENTE_MESSAGE = 0x12c;
const HEROS_COURANT = 0x3fca;
const HEROS_EN_JEU = 0x44a0;             // un octet par héros, FFh une fois sorti par l'escalier
const FINS_QUETES = 0x44a9;              // une routine par quête 0 à 14, quand un héros sort
const ESCALIER = { premier: 0x38, dernier: 0x3b };
const QUETE_OR_PRINCE = 3;               // 4e quête : le héros sorti peut revenir chercher l'or
const QUETE_SANS_FIN = 0x0f;             // à partir de la 16e quête : pas de routine de fin
const SPRITE_AU_REPOS = 1;
const ATTENTE_PAUSE_250 = 0xfa;
const MESSAGE = {
  blessuresMortelles: 0x0020,           // VOUS AVEZ ESSUYE DES BLESSURES MORTELLES. VOUS AVEZ ECHOUE DANS CETTE QUETE
  tousElimines: 0x001e,                  // LES JOUEURS SONT TOUS ELIMINES
  echappe: 0x001c,                       // VOUS AVEZ ECHAPPE INDEMNE A LA QUETE
  echappeExtension: 0x024c,              // même message, textes de l'extension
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

  // ---- Héros hors de la quête

  // pose_bit_heros (0x26EB) : pose le bit du héros heros_courant (0 à 3) dans l'octet donné.
  // Rend AL = 0 (le compteur du décalage), ou heros_courant s'il vaut 4 ou plus (rien n'est posé).
  // Bogue de l'original : le rocher de la 12e quête teste AL = 0Fh après heros_absent, comme si elle
  // rendait l'octet des héros absents ; AL vaut 0, et le rocher ne tombe jamais.
  poserBitHeros(adresse) {
    const d = this.donnees;
    const m = this.machine;
    const heros = d.octet(HEROS_COURANT);
    if (heros >= 4) { m.ax = (m.ax & 0xff00) | heros; return; }
    const bit = (1 << heros) & 0xff;
    m.cx = (m.cx & 0x00ff) | (bit << 8);
    m.ax = m.ax & 0xff00;
    m.bx = adresse;
    d.ecrireOctet(adresse, d.octet(adresse) | bit);
  }

  // heros_hors_quete (0x26E2) : le héros est sorti ou mort (etat_quete), et absent (heros_absents).
  herosHorsQuete() {
    this.poserBitHeros(0x3fc6);
    this.poserBitHeros(0x3fc5);
    this.machine.bx = 0x3fc5;
  }

  // ---- mort_heros (0x10D8) : la fiche SI est vidée (points, or, équipement, artefacts) et le héros
  // sort de la quête. Si c'est celui qui joue, son tour s'arrête. Si plus personne ne reste, « LES
  // JOUEURS SONT TOUS ELIMINES » (testé sur ZF, voir queteContinue). Finit par pause_250.
  *mortHeros(adresseFiche) {
    const d = this.donnees;
    for (const decalage of [6, 0, 0x0e, 0x0f, 0x0d]) d.ecrireOctet(adresseFiche + decalage, 0);
    d.ecrireMot(adresseFiche + 9, 0);
    for (const decalage of [0x11, 0x12, 0x13]) d.ecrireOctet(adresseFiche + decalage, 0);
    yield* this.appeler(QUEST.heros_hors_quete, { si: adresseFiche });
    yield* this.afficherMessage(MESSAGE.blessuresMortelles);
    yield* this.appeler(QUEST.redessine_plateau);
    if (d.personnageCourant === d.octet(HEROS_COURANT)) d.ecrireOctet(0x3f9a, 1);   // fin du tour
    yield* this.appeler(QUEST.quete_continue);
    if (this.machine.zf) {
      yield* this.afficherMessage(MESSAGE.tousElimines);
      yield* this.appeler(QUEST.redessine_plateau);
    }
    return this.sauter(QUEST.pause_250);
  }

  // pause_250 (0x1124) : temporise 250.
  *pause250() { return this.sauter(QUEST.temporise, { cx: ATTENTE_PAUSE_250 }); }

  // ---- fin_quete (0x184E) : à la fin d'un pas, un héros sur l'escalier sort de la quête. Dans la
  // 4e quête, il garde sa place (il peut revenir chercher l'or). Puis la routine de fin de la quête
  // (table fins_quetes : primes, choix du coffre...), jusqu'à la 15e ; ensuite un simple message.
  *finQuete() {
    const d = this.donnees;
    if (d.octet(d.adresseSpriteCourant) !== SPRITE_AU_REPOS) return undefined;
    const fiche = d.ficheCourante;
    const occupant = d.octet(fiche.caseMurs + 0x200);
    if (occupant < ESCALIER.premier || occupant > ESCALIER.dernier) return undefined;
    yield* this.appeler(QUEST.curseur_efface, { di: fiche.adresse, bx: fiche.caseMurs });
    d.ecrireOctet(0x3fc8, 0);                        // pas en file
    if (d.numeroQuete !== QUETE_OR_PRINCE) {
      d.ecrireOctet(HEROS_COURANT, d.personnageCourant);
      yield* this.appeler(QUEST.heros_hors_quete);
      d.ecrireOctet(HEROS_EN_JEU + d.personnageCourant, 0xff);
      d.ecrireOctet(d.adresseFicheCourante, 0);
    }
    d.ecrireOctet(0x3f9a, 1);                        // fin du tour
    if (d.numeroQuete >= QUETE_SANS_FIN) {
      yield* this.afficherMessage(MESSAGE.echappeExtension);
      return undefined;
    }
    yield* this.afficherMessage(MESSAGE.echappe);
    return this.sauter(d.mot(FINS_QUETES + ((2 * d.numeroQuete) & 0xff)));
  }

  // ---- evenements_et_piege (0x06D0) : evenements_tour, puis le piège en cours.
  *evenementsEtPiege() {
    yield* this.appeler(QUEST.evenements_tour);
    return this.sauter(QUEST.declenche_piege);
  }
}
