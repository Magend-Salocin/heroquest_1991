// Événements de quête de QUEST.EXE : messages et effets propres à certaines quêtes, déclenchés par
// des drapeaux que posent la révélation d'une zone, une fouille ou la mort d'un monstre.
// Règles : original/notes/03-regles.md, « Événements de quête ».
//
// Les numéros de quête sont ceux du code (numero_quete, à partir de 0) : la quête 1 du code est la
// 2e du jeu.

import { Module, QUEST } from './module.js';
import { OCTET, MOT, OBJET_QUETE, TABLES, definirVariables } from './donnees.js';

definirVariables({
  evenementA: [0x3fbf, OCTET],
  evenementB: [0x3fc0, OCTET],
  equipementRepris: [0x3fc1, OCTET],     // quête 6 du jeu : bit n quand le héros n a repris son équipement
  sorcierReveille: [0x3fc3, OCTET],      // quête 12 du jeu : le message n'est affiché qu'une fois
  etatQuete: [0x3fc6, OCTET],            // bit n : héros n hors de la quête ; 0Fh = plus aucun
  herosAbsents: [0x3fc5, OCTET],
  zoneNouvelle: [0x3f9e, OCTET],         // FFh si revele_zone révèle la zone pour la première fois, sinon NOT zone
  coinZoneVue: [0x3fe0, MOT],
  herosSortis: [0x3fbd, OCTET],          // 1re quête du jeu : héros sortis par l'escalier            // x, y du coin de la zone révélée (origine de la fenêtre de vue)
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
const ATTENTE_PAUSE_150 = 0x96;
const ZONES_PANNEAU = 0x48a4;            // zones cliquables du panneau pendant un tour
const DEPART_OR_PRINCE = { x: 3, y: 11 };  // 4e quête : case de départ de celui qui retourne chercher l'or
const COFFRES_OR_PRINCE = 3;
const ZONES_REVELEES = 0x53c3;           // 4 octets par zone : x, y du coin, ?, FFh une fois révélée
const LIGNES_GRILLE = 0x5ac5;            // adresse de chaque rangée dans la grille (y × 26)
const GRILLE_ZONES = 0x546f;
const TAILLE_GRILLE = 0x200;
const MONSTRES = 0x4d4a;
const MONSTRE_PAS_VU = 0x80;             // octet +0 du monstre
const CASE_VUE = 0xc0;                   // case vue et bord vu (grille des zones)
const SANS_EVENEMENT = 1;                // BP : révélation sans drapeau de quête
// Zone dont la première révélation pose un drapeau, par quête.
const ZONE_EVENEMENT = { [QUETE.ragnar]: 0x16, [QUETE.legsOrc]: 0x1d, [QUETE.karlen]: 0x19, [QUETE.chateau]: 0x18, [QUETE.brouette]: 0x1f, [QUETE.sallesFroides]: 0x1f };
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
  premierSorti: 0x0092,                  // VOUS ETES LE PREMIER A ECHAPPER AU LABYRINTHE ... 100 PIECES D'OR
  sauveurRagnar: 0x009c,                 // L'EMPEREUR OFFRE 100 PIECES D'OR AU SAUVEUR DE SIR RAGNARD
  coffreGarde: 0x00ae,                   // VOUS DEVENEZ PLUS RICHE MAIS NE SEREZ PEUT-ETRE JAMAIS CHAMPION
  coffreRendu: 0x00b0,                   // LE PRINCE VOUS REMERCIE ... SA RECOMPENSE EST DE 200 PIECES
  deciderCoffre: 0x00b2,                 // VOUS DEVEZ DECIDER ... (0 GARDER LE COFFRE, 1 RENDEZ-LE AU PRINCE)
  encoreDeLOr: 0x00b4,                   // IL Y A ENCORE DE L'OR ... (0 ABANDONNEZ LA QUETE, 1 ALLEZ CHERCHER PLUS D'OR)
  primeKarlen: 0x00c6,                   // L'EMPEREUR VOUS REMERCIE D'AVOIR RECHERCHE KARLEN ... 100 PIECES D'OR
  primeBalur: 0x00cc,                    // L'EMPEREUR OFFRE AUX ASSASSINS DE BALUR ... 150 PIECES D'OR
  balurVivant: 0x00ce,                   // BALUR EST TOUJOURS VIVANT. VOUS NE RECEVEZ PAS DE PRIME
  orSansValeur: 0x00dc,                  // L'OR TROUVE DANS LA MINE ETAIT FAUX, SANS VALEUR
};
const BOUTON_RENDRE = 1;                 // deciderCoffre
const BOUTON_ABANDONNER = 0;             // encoreDeLOr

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

  // ---- revele_zone (0x1514) : AL = zone, BP = 1 pour une révélation sans événement. Note le coin de
  // la zone (coin_zone), puis, à la première révélation, pose le drapeau de la quête si c'est sa zone
  // (03-regles.md, « Événements de quête »). zone_nouvelle = FFh à la première révélation, NOT zone
  // sinon. Continue dans adresse_case avec le coin : BX = sa case dans la grille des zones.
  // Constat : dans les quêtes 6, 7, 10 et 12 du jeu, la zone de l'événement n'est pas marquée
  // révélée ; elle reste « nouvelle » et le drapeau est reposé à chaque révélation.
  reveleZone(zone, sansEvenement) {
    const d = this.donnees;
    const m = this.machine;
    const fiche = (ZONES_REVELEES + 4 * zone) & 0xffff;
    const coin = d.mot(fiche);
    d.coinZoneVue = coin;
    m.dx = (m.dx & 0xff00) | zone;
    let nouvelle = zone;
    if (sansEvenement !== SANS_EVENEMENT && d.octet(fiche + 3) === 0) {
      const marquer = this.evenementDeZone(zone);
      if (marquer) d.ecrireOctet(fiche + 3, 0xff);
      nouvelle = 0;
    }
    d.zoneNouvelle = ~nouvelle & 0xff;
    this.adresseCase(coin & 0xff, coin >> 8);
  }

  // Le drapeau de la quête pour la zone révélée. Rend faux si la zone ne doit pas être marquée.
  evenementDeZone(zone) {
    const d = this.donnees;
    const quete = d.numeroQuete;
    if (!(quete in ZONE_EVENEMENT) || ZONE_EVENEMENT[quete] !== zone) return true;
    switch (quete) {
      case QUETE.ragnar:
        this.alarmeRagnar();
        return true;
      case QUETE.sallesFroides:
        if (d.evenementA === 0) d.evenementA = 0x81;
        return true;
      case QUETE.chateau:
        if (d.evenementB === 1) return true;
        d.evenementB = 2;
        return false;
      case QUETE.karlen:
        if (d.evenementB !== 0xff) return true;
        d.evenementB = d.personnageCourant | 0x80;
        return false;
      default:                                    // legs du seigneur orc, brouette du sorcier
        d.evenementB = 1;
        return false;
    }
  }

  // 2e quête du jeu : Sir Ragnar trouvé. Sa fiche entre en jeu, tout le plateau est vu, et le bit
  // « pas encore vu » de chacun des 32 monstres est inversé (xor) : les monstres cachés entrent en
  // jeu, ceux déjà vus sont de nouveau cachés.
  alarmeRagnar() {
    const d = this.donnees;
    d.ecrireOctet(FICHE_RAGNAR, 1);
    d.evenementA = d.personnageCourant | 0x80;
    for (let n = 0; n < TAILLE_GRILLE; n++) d.ecrireOctet(GRILLE_ZONES + n, d.octet(GRILLE_ZONES + n) | CASE_VUE);
    for (let n = 0; n < 32; n++) d.ecrireOctet(MONSTRES + 10 * n, d.octet(MONSTRES + 10 * n) ^ MONSTRE_PAS_VU);
  }

  // adresse_case (0x1602) : BX = adresse de la case (x, y) dans la grille des zones, AL = sa zone.
  adresseCase(x, y) {
    const d = this.donnees;
    const m = this.machine;
    const ligne = d.mot(LIGNES_GRILLE + 2 * y);
    const adresse = (ligne + x + GRILLE_ZONES) & 0xffff;
    m.bx = adresse;
    m.cx = x;
    m.ax = (ligne & 0xff00) | (d.octet(adresse) & 0x3f);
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
    d.ecrireOctet(adresse, d.octet(adresse) | bit);
  }

  // heros_absent (0x26E8) : le héros est absent (heros_absents). BX = l'octet, même si rien n'est posé.
  herosAbsent() {
    this.machine.bx = 0x3fc5;
    this.poserBitHeros(0x3fc5);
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

  // pause_150 (0x665E) : temporise 150.
  *pause150() { return this.sauter(QUEST.temporise, { cx: ATTENTE_PAUSE_150 }); }

  // affiche_et_pause (0x665B) : le tampon à l'écran, puis pause_150.
  *afficherEtPause() {
    yield* this.appeler(QUEST.affiche_tampon);
    return yield* this.pause150();
  }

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

  // ---- Fins des quêtes (table fins_quetes), quand un héros sort par l'escalier. Chacune finit par
  // apres_sortie. Les numéros de quête sont ceux du jeu.

  // fin_labyrinthe (0x18BE), 1re quête : 100 pièces au premier héros sorti.
  *finLabyrinthe() {
    const d = this.donnees;
    d.herosSortis += 1;
    if (d.herosSortis === 1) yield* this.messageEtOr(MESSAGE.premierSorti, 100);
    return yield* this.apresSortie();
  }

  // fin_karlen (0x18DF), 7e quête : 100 pièces si Karlen a été trouvé (evenement_b n'est plus FFh).
  *finKarlen() {
    if (this.donnees.evenementB !== 0xff) yield* this.messageEtOr(MESSAGE.primeKarlen, 100);
    return yield* this.apresSortie();
  }

  *messageEtOr(message, pieces) {
    yield* this.appeler(QUEST.affiche_message, { bx: message, si: message });
    yield* this.appeler(QUEST.ajoute_or, { dx: pieces });
  }

  // fin_ragnar (0x18F1), 2e quête : quand Sir Ragnar sort, 200 pièces au héros qui l'a trouvé
  // (evenement_a). Constat : le message annonce 100 pièces.
  *finRagnar() {
    const d = this.donnees;
    if (d.personnageCourant === 4) {
      yield* this.afficherMessage(MESSAGE.sauveurRagnar);
      yield* this.appeler(QUEST.fiche_personnage, { al: d.evenementA });
      yield* this.appeler(QUEST.ajoute_or_di, { di: this.machine.si, dx: 200 });
    }
    return yield* this.apresSortie();
  }

  // fin_or_faux (0x1912), 10e quête : le héros qui porte l'or de la mine perd 5000 pièces.
  *finOrFaux() {
    const fiche = this.donnees.ficheCourante;
    this.machine.di = fiche.adresse;
    if (!fiche.porte('objetsQuete', OBJET_QUETE.orDeLaMine)) return yield* this.apresSortie();
    fiche.or -= 5000;
    return yield* this.messagePuisSortie(MESSAGE.orSansValeur);
  }

  // fin_course (0x1A04), 9e quête : l'objet de quête porté est retiré.
  *finCourse() {
    const fiche = this.donnees.ficheCourante;
    this.machine.di = fiche.adresse;
    fiche.retire('objetsQuete', OBJET_QUETE.objetPorte);
    return yield* this.apresSortie();
  }

  // fin_balur (0x1A0F), 8e quête : 150 pièces au héros qui a tué Balur (evenement_b), à sa sortie.
  *finBalur() {
    const d = this.donnees;
    this.machine.si = MESSAGE.balurVivant;
    if (d.evenementB === 0xff) return yield* this.messagePuisSortie(MESSAGE.balurVivant);
    if (d.personnageCourant === d.evenementB) {
      yield* this.afficherMessage(MESSAGE.primeBalur);
      this.machine.di = d.adresseFicheCourante;
      yield* this.appeler(QUEST.ajoute_or, { dx: 150 });
    }
    return yield* this.apresSortie();
  }

  // fin_or_prince (0x192A), 4e quête : le héros qui rapporte le coffre le garde ou le rend au prince
  // (« récompense de 200 pièces » : 50 pièces sont retirées). S'il reste de l'or (moins de 3 coffres
  // ramassés), il peut retourner le chercher : il repart de la case de départ et continue son tour.
  // Sinon, ou s'il abandonne, il sort de la quête (fin_quete ne l'a pas fait pour cette quête).
  // Bogue de l'original : case_prise_heros ne compare que la colonne ; la case de départ (3, 11)
  // est prise dès qu'un autre héros est en colonne 3, et le héros est alors placé en (4, 11) ou en
  // (3, 12), même occupées.
  *finOrPrince() {
    const d = this.donnees;
    yield* this.appeler(QUEST.apres_sortie);
    if (d.ficheCourante.porte('objetsQuete', OBJET_QUETE.objetPorte)) {
      yield* this.afficherMessage(MESSAGE.deciderCoffre);
      yield* this.appeler(QUEST.redessine_plateau);
      if (d.choixMenu === BOUTON_RENDRE) {
        yield* this.afficherMessage(MESSAGE.coffreRendu);
        yield* this.appeler(QUEST.redessine_plateau);
        d.ficheCourante.or -= 50;
      } else {
        yield* this.afficherMessage(MESSAGE.coffreGarde);
        yield* this.appeler(QUEST.redessine_plateau);
      }
    }
    let retourne = false;
    if (d.coffresRamasses !== COFFRES_OR_PRINCE) {
      yield* this.afficherMessage(MESSAGE.encoreDeLOr);
      yield* this.appeler(QUEST.redessine_plateau);
      retourne = d.choixMenu !== BOUTON_ABANDONNER;
    }
    const fiche = d.ficheCourante;
    this.machine.di = fiche.adresse;
    if (retourne) {
      d.ecrireOctet(HEROS_EN_JEU + d.personnageCourant, 0);
      fiche.present = 0xff;
      const { x, y } = this.caseDeRetour(fiche.adresse);
      fiche.x = x;
      fiche.y = y;
      fiche.retire('objetsQuete', OBJET_QUETE.objetPorte);
      d.deplacementRestant = 0;
      d.finDuTour = 0;
      d.vueARefaire = 1;                                  // redessin_plateau
    } else {
      d.ecrireOctet(HEROS_COURANT, d.personnageCourant);
      yield* this.appeler(QUEST.heros_hors_quete);
      d.ecrireOctet(HEROS_EN_JEU + d.personnageCourant, 0xff);
      fiche.present = 0;
      d.finDuTour = 1;
    }
    this.retourAuPanneau();
    return undefined;
  }

  // Case de départ de celui qui retourne chercher l'or. Les essais sont (3, 11), (4, 11) puis
  // (3, 12) ; ce dernier est retenu s'il est « pris », (2, 12) sinon. La colonne étant celle du
  // premier essai, déjà prise, (2, 12) n'est jamais choisie.
  caseDeRetour(fiche) {
    const { x, y } = DEPART_OR_PRINCE;
    if (!this.colonnePriseHeros(fiche, x)) return { x, y };
    if (!this.colonnePriseHeros(fiche, x + 1)) return { x: x + 1, y };
    if (this.colonnePriseHeros(fiche, x)) return { x, y: y + 1 };
    return { x: x - 1, y: y + 1 };
  }

  // case_prise_heros (0x19C2) : CF = 1 si une autre des 4 fiches de héros (vide ou non) est sur la
  // case (AL, AH). Bogue de l'original : le stc suit la comparaison de y sans la tester ; il suffit
  // que x soit égal. Rend SI sur la fiche trouvée (ou après la 4e), CX = fiches restantes.
  colonnePriseHeros(fiche, x) {
    const d = this.donnees;
    const m = this.machine;
    let restantes = 4;
    let adresse = TABLES.fichesPersonnages;
    while (restantes > 0 && (adresse === fiche || d.octet(adresse + 1) !== x)) {
      restantes -= 1;
      adresse += 26;
    }
    m.si = adresse;
    m.cx = restantes;
    m.cf = restantes > 0 ? 1 : 0;
    return restantes > 0;
  }

  // loc_6EAA : le panneau redevient cliquable et le plateau est redessiné (redessin_plateau).
  retourAuPanneau() {
    this.donnees.adresseZonesActives = ZONES_PANNEAU;
    this.donnees.vueARefaire = 1;
  }

  // message_puis_sortie (0x1A35) : le message SI, puis apres_sortie.
  *messagePuisSortie(message) {
    yield* this.appeler(QUEST.affiche_message, { bx: message, si: message });
    return yield* this.apresSortie();
  }

  // apres_sortie (0x1A3A) : plateau redessiné ; « LES JOUEURS SONT TOUS ELIMINES » si la quête est
  // finie ; pause ; retour au panneau.
  *apresSortie() {
    yield* this.appeler(QUEST.redessine_plateau);
    yield* this.appeler(QUEST.quete_continue);
    if ((this.machine.ax & 0xff) === 0) yield* this.afficherMessage(MESSAGE.tousElimines);
    yield* this.appeler(QUEST.pause_150);
    this.retourAuPanneau();
    return undefined;
  }

  // ---- evenements_et_piege (0x06D0) : evenements_tour, puis le piège en cours.
  *evenementsEtPiege() {
    yield* this.appeler(QUEST.evenements_tour);
    return this.sauter(QUEST.declenche_piege);
  }
}
