// Effets sonores (socle de QUEST.EXE). Chaque effet suit le même schéma : rien si le son est
// coupé (DS:3199) ; sinon, selon le pilote choisi (DS:3192) : 0 haut-parleur, notes jouées par
// son_bip en boucle active ; 3 Tandy, un numéro d'effet au pilote (int 60h, AX = 5) ; AdLib ou
// MT-32, l'effet précédent arrêté (AX = 4, sa poignée en DS:319E) puis un morceau lancé (AX = 3),
// dont la poignée revient dans DI. Le portage joue les morceaux AdLib ; le haut-parleur n'est pas
// rendu, mais ses boucles durent autant que dans l'original.

import { Module, QUEST } from './module.js';

const SON_ACTIF = 0x3199;
const SON_PILOTE = 0x3192;
const POIGNEE_EFFET = 0x319e;
const POIGNEE_MUSIQUE = 0x319c;
const SEGMENT_DONNEES_SON = 0x319a;
const MORCEAU_MUSIQUE = 0x31fe;            // un mot par pilote : 0, 1 pour le Tandy
const TOUCHE_F10 = 0x3912 + 0x44;          // etat_touches du code clavier 44h
const COMPTEUR = 0x0e57;                   // son_pas : un pas sur trois ; son_des : note alternée
const HAUT_PARLEUR = 0;
const TANDY = 3;
const PILOTE = { donnees: 2, joue: 3, arrete: 4, effetTandy: 5, silence: 0xb, fin: 0 };
const PORT_HAUT_PARLEUR = 0x61;
const PORT_NOTE = 0x42;
const HAUT_PARLEUR_ACTIF = 3;
const PILOTES = { noms: 0x31a0, donnees: 0x31d0, taillesPilote: 0x31f0, taillesDonnees: 0x31f8 };   // un mot par pilote
const PILOTE_APPEL = 0x3206;               // adresse lointaine du pilote chargé : offset, puis segment
const PILOTE_SEGMENT = 0x3208;
const RANG_PILOTE = 0x37f9;                // rang_pixel, servant ici de variable temporaire
const ERREUR_FICHIER = 0x37e9;             // sert aussi à garder le nom du fichier de données
const FICHIER = { segment: 0x3901, offset: 0x3903, nom: 0x3907 };
const ALLOUE = 0x48;
const INITIALISE = 0xa;                    // int 60h AX = 0Ah : le pilote s'installe
const REGISTRES = ['ax', 'bx', 'cx', 'dx', 'di', 'si', 'bp', 'es', 'ds'];

// Effets : numéro Tandy, morceau AdLib et MT-32, et les notes du haut-parleur. Une note :
// [bp, cx, ah, bh] de son_bip.
const NOTE_PORTE = [0x1f40, 0x20, 6, 5];
const NOTE_PAS = [0x1f4, 0xa, 1, 0x18];
const NOTE_CLIC = [2, 0x1770, 0x19, 0xfe];
const NOTE_PIEGE = [6, 0x1f40, 1, 0x10];
const NOTES_SORT = [[0x64, 0x3e8, 0x64, 0xff], [0xa, 0x2710, 2, 1]];
const NOTES_MONSTRE_TUE = [[0xa, 0x64, 1, 0], [0xa, 0x28, 2, 0]];
const NOTES_MONSTRE_TOUCHE = [[0x28, 0x64, 1, 0], [0x28, 0x64, 0x14, 0]];
const NOTES_DES = [[1, 0x1770, 4, 0], [1, 0x1770, 2, 0]];
const REPRISES_MONSTRE_TUE = 0x32;
const REPRISES_MONSTRE_TOUCHE = 2;
const SILENCE_MONSTRE_TOUCHE = 0x12c;      // tours de boucle vide entre les deux notes

export class Son extends Module {
  // Le schéma commun. `hautParleur` joue les notes et compte ses blocs.
  *effet(tandy, morceau, hautParleur) {
    if (!(yield* this.sonActif())) return undefined;
    return yield* this.selonPilote(tandy, morceau, hautParleur, 2);
  }

  // `avantPilote` : instructions du bloc qui teste le pilote (cmp, jne, et ce qui les précède).
  *selonPilote(tandy, morceau, hautParleur, avantPilote) {
    const d = this.donnees;
    this.compter(avantPilote);
    const pilote = d.octet(SON_PILOTE);
    if (pilote === HAUT_PARLEUR) {
      const sauves = Object.fromEntries(REGISTRES.map((r) => [r, this.machine[r]]));
      yield* hautParleur();
      Object.assign(this.machine, sauves);
      this.compter(11);                    // 9 registres et les drapeaux dépilés, ret
      return undefined;
    }
    yield* this.sautPris();
    yield* this.effetPilote(pilote, tandy, morceau);
    return undefined;
  }

  *sonActif() {
    this.compter(2);
    if (this.donnees.octet(SON_ACTIF) !== 1) {
      this.compter(1);
      return false;
    }
    yield* this.sautPris();
    return true;
  }

  *effetPilote(pilote, tandy, morceau) {
    const d = this.donnees;
    const m = this.machine;
    this.compter(2);
    if (pilote === TANDY) {
      m.dx = tandy;
      m.ax = PILOTE.effetTandy;
      this.compter(3);
      yield* this.interrompre(0x60);
      this.compter(1);
      return;
    }
    yield* this.sautPris();
    const { di, cx, dx } = m;
    m.di = d.mot(POIGNEE_EFFET);
    m.ax = PILOTE.arrete;
    this.compter(6);
    yield* this.interrompre(0x60);
    m.dx = morceau;
    m.cx = morceau;
    m.ax = PILOTE.joue;
    this.compter(4);
    yield* this.interrompre(0x60);
    d.ecrireMot(POIGNEE_EFFET, m.di);
    Object.assign(m, { di, cx, dx });
    this.compter(5);
  }

  // Coupe le haut-parleur (bits 0 et 1 du port 61h).
  couperHautParleur() {
    const m = this.machine;
    m.ax = (m.ax & 0xff00) | (m.entree(PORT_HAUT_PARLEUR, 1) & 0xfc);
    m.sortie(PORT_HAUT_PARLEUR, m.ax & 0xff, 1);
  }

  // Le service AX du pilote (int 60h), après `avant` instructions.
  *pilote(service, avant) {
    this.machine.ax = service;
    this.compter(avant);
    yield* this.interrompre(0x60);
  }

  // son_musique (0x4850) : la musique de fond joue jusqu'à F10. La première fois que F10 est
  // enfoncée, la musique s'arrête et les effets prennent le relais (son_actif = 1) ; ensuite plus
  // rien : la musique ne revient pas. Appelée à chaque lecture des commandes.
  *musique() {
    const d = this.donnees;
    const m = this.machine;
    this.compter(2);
    if (d.octet(SON_ACTIF) === 1) {
      this.compter(1);
      return undefined;
    }
    yield* this.sautPris();
    this.compter(2);
    if (d.octet(TOUCHE_F10) !== 1) {
      this.compter(1);
      return undefined;
    }
    yield* this.sautPris();
    d.ecrireOctet(SON_ACTIF, 1);
    this.compter(3);
    if (d.octet(SON_PILOTE) === TANDY) {
      m.dx = 0;
      yield* this.pilote(PILOTE.joue, 3);
      this.compter(1);
      return undefined;
    }
    yield* this.sautPris();
    m.di = d.mot(POIGNEE_MUSIQUE);
    yield* this.pilote(PILOTE.arrete, 3);
    this.compter(2);
    if (d.octet(SON_PILOTE) !== HAUT_PARLEUR) {
      yield* this.sautPris();
    } else {
      yield* this.pilote(PILOTE.silence, 2);
      this.couperHautParleur();
      this.compter(3);
    }
    this.compter(1);
    return undefined;
  }

  // son_arret (0x476E) : en quittant, tout se tait : l'effet en cours (ou la musique si les
  // effets n'ont pas pris le relais), puis silence et fin du pilote.
  *arreter() {
    const d = this.donnees;
    const m = this.machine;
    this.compter(2);
    if (d.octet(SON_PILOTE) !== HAUT_PARLEUR) {
      yield* this.sautPris();
    } else {
      yield* this.pilote(PILOTE.silence, 2);
      this.couperHautParleur();
      this.compter(3);
    }
    this.compter(2);
    if (d.octet(SON_PILOTE) === HAUT_PARLEUR) {
      yield* this.sautPris();
    } else {
      m.di = d.mot(POIGNEE_EFFET);
      this.compter(3);
      if (d.octet(SON_ACTIF) === 1) {
        yield* this.sautPris();
      } else {
        m.di = d.mot(POIGNEE_MUSIQUE);
        this.compter(1);
      }
      yield* this.pilote(PILOTE.arrete, 2);
    }
    yield* this.pilote(PILOTE.silence, 2);
    yield* this.pilote(PILOTE.fin, 2);
    this.compter(1);
  }

  // son_charge_pilote (0x47A6) : effets coupés ; la mémoire du pilote choisi (DS:3192), puis,
  // s'il en a, celle de ses données, lues depuis leur fichier ; enfin le pilote lui-même, appelé
  // une fois (le portage ne l'exécute pas) et initialisé par l'int 60h. Mémoire refusée : retour
  // avec CF mis. Le nom du fichier de données transite par erreur_fichier (DS:37E9).
  *chargerPilote() {
    const d = this.donnees;
    const m = this.machine;
    d.ecrireOctet(SON_ACTIF, 0);
    const rang = 2 * d.octet(SON_PILOTE);
    m.bx = rang;
    d.ecrireMot(RANG_PILOTE, rang);
    m.bx = d.mot(PILOTES.taillesPilote + rang);
    m.ax = (ALLOUE << 8) | (m.ax & 0xff);
    this.compter(8);
    yield* this.interrompre(0x21);
    this.compter(1);
    if (m.cf) {
      this.compter(1);
      return;
    }
    yield* this.sautPris();
    d.ecrireMot(PILOTE_SEGMENT, m.ax);
    m.bx = d.mot(RANG_PILOTE);
    m.cx = d.mot(PILOTES.donnees + m.bx);
    this.compter(5);
    if (m.cx === 0) yield* this.sautPris();
    else {
      d.ecrireMot(ERREUR_FICHIER, m.cx);
      m.bx = d.mot(PILOTES.taillesDonnees + m.bx);
      m.ax = (ALLOUE << 8) | (m.ax & 0xff);
      this.compter(4);
      yield* this.interrompre(0x21);
      this.compter(1);
      if (m.cf) {
        this.compter(1);
        return;
      }
      yield* this.sautPris();
      d.ecrireMot(SEGMENT_DONNEES_SON, m.ax);
      m.bx = d.mot(ERREUR_FICHIER);
      d.ecrireMot(FICHIER.nom, m.bx);
      d.ecrireMot(FICHIER.offset, 0);
      m.ax = d.mot(SEGMENT_DONNEES_SON);
      d.ecrireMot(FICHIER.segment, m.ax);
      this.compter(7);
      yield* this.appeler(QUEST.charge_fichier);
    }
    m.bx = d.mot(PILOTES.noms + 2 * d.octet(SON_PILOTE));
    d.ecrireMot(FICHIER.nom, m.bx);
    d.ecrireMot(FICHIER.offset, 0);
    m.ax = d.mot(PILOTE_SEGMENT);
    d.ecrireMot(FICHIER.segment, m.ax);
    this.compter(9);
    yield* this.appeler(QUEST.charge_fichier);
    m.appelLointain(d.mot(PILOTE_APPEL + 2), d.mot(PILOTE_APPEL));
    m.ax = INITIALISE;
    this.compter(3);
    yield* this.interrompre(0x60);
    m.cf = 0;
    this.compter(2);
  }

  // son_prepare (0x4825) : au démarrage, les données du pilote (sauf haut-parleur), puis la
  // musique de fond (morceau DS:31FE selon le pilote) ; sa poignée en DS:319C.
  *preparer() {
    const d = this.donnees;
    const m = this.machine;
    this.compter(2);
    if (d.octet(SON_PILOTE) === HAUT_PARLEUR) {
      yield* this.sautPris();
    } else {
      m.dx = d.mot(SEGMENT_DONNEES_SON);
      m.si = 0;
      yield* this.pilote(PILOTE.donnees, 4);
    }
    m.bx = d.octet(SON_PILOTE) << 1;
    m.dx = d.mot(MORCEAU_MUSIQUE + m.bx);
    m.cx = m.dx;
    yield* this.pilote(PILOTE.joue, 7);
    d.ecrireMot(POIGNEE_MUSIQUE, m.di);
    this.compter(2);
  }

  // Une note par son_bip, après `avant` instructions (les mov des paramètres et le call).
  *note([duree, longueur, note, pas], avant) {
    const m = this.machine;
    m.bp = duree;
    m.cx = longueur;
    m.ax = (note << 8) | (m.ax & 0xff);
    m.bx = (pas << 8) | (m.bx & 0xff);
    this.compter(avant);
    yield* this.appeler(QUEST.son_bip);
  }

  // son_bip (0x2B8E) : BP notes de CX tours chacune ; la note AH monte de BH à chaque fois. Le
  // compteur 2 de la minuterie (port 42h) reçoit AH ; la boucle réécrit sans cesse le port 61h.
  *bip() {
    const m = this.machine;
    const { ax, bx, cx, bp } = m;
    const activer = () => {
      m.ax = (m.ax & 0xff00) | (m.entree(PORT_HAUT_PARLEUR, 1) | HAUT_PARLEUR_ACTIF);
      m.sortie(PORT_HAUT_PARLEUR, m.ax & 0xff, 1);
    };
    activer();
    this.compter(7);
    for (;;) {
      const tours = m.cx === 0 ? 0x10000 : m.cx;
      const note = m.ax >> 8;
      m.ax = (m.ax & 0xff00) | note;
      m.sortie(PORT_NOTE, note, 1);
      m.sortie(PORT_NOTE, note, 1);
      this.compter(4);
      activer();
      yield* this.boucleComptee(tours, 4);
      m.ax = ((((m.ax >> 8) + (m.bx >> 8)) & 0xff) << 8) | (m.ax & 0xff);
      m.bp = (m.bp - 1) & 0xffff;
      this.compter(4);
      if (m.bp === 0) break;
      yield* this.sautPris();
    }
    m.ax = (m.ax & 0xff00) | (m.entree(PORT_HAUT_PARLEUR, 1) & 0xfc);
    m.sortie(PORT_HAUT_PARLEUR, m.ax & 0xff, 1);
    Object.assign(m, { ax, bx, cx, bp });
    this.compter(8);
  }

  // Effets d'une note : 10 registres empilés, 4 mov et le call (15 instructions).
  *uneNote(note) {
    yield* this.note(note, 15);
  }

  // son_porte (0x2827) : porte ouverte.
  *porte() { return yield* this.effet(8, 3, () => this.uneNote(NOTE_PORTE)); }

  // son_clic (0x2A48) : clic d'interface.
  *clic() { return yield* this.effet(6, 8, () => this.uneNote(NOTE_CLIC)); }

  // son_piege (0x2AA7)
  *piege() { return yield* this.effet(4, 9, () => this.uneNote(NOTE_PIEGE)); }

  // son_sort (0x2964) : deux notes.
  *sort() {
    return yield* this.effet(1, 9, function* () {
      yield* this.note(NOTES_SORT[0], 15);
      yield* this.note(NOTES_SORT[1], 5);
    }.bind(this));
  }

  // son_pas (0x28F9) : un pas sur trois seulement fait du bruit.
  *pas() {
    const d = this.donnees;
    if (!(yield* this.sonActif())) return undefined;
    d.ecrireOctet(COMPTEUR, d.octet(COMPTEUR) - 1);
    this.compter(2);
    if (d.octet(COMPTEUR) !== 0) {
      this.compter(1);
      return undefined;
    }
    yield* this.sautPris();
    d.ecrireOctet(COMPTEUR, 3);
    return yield* this.selonPilote(0, 2, () => this.uneNote(NOTE_PAS), 3);
  }

  // son_monstre_tue (0x2886) : 50 fois deux notes.
  *monstreTue() {
    return yield* this.effet(3, 5, function* () {
      const m = this.machine;
      this.compter(11);                    // 10 registres empilés, mov cx
      for (let reste = REPRISES_MONSTRE_TUE; ; ) {
        yield* this.note(NOTES_MONSTRE_TUE[0], 6);
        yield* this.note(NOTES_MONSTRE_TUE[1], 5);
        reste--;
        m.cx = reste;
        this.compter(2);
        if (reste === 0) break;
        yield* this.sautPris();
      }
    }.bind(this));
  }

  // son_monstre_touche (0x29D0) : deux fois une note, un silence, une note.
  *monstreTouche() {
    return yield* this.effet(1, 5, function* () {
      const m = this.machine;
      this.compter(11);
      for (let reste = REPRISES_MONSTRE_TOUCHE; ; ) {
        yield* this.note(NOTES_MONSTRE_TOUCHE[0], 6);
        this.compter(1);                   // mov cx
        yield* this.boucleComptee(SILENCE_MONSTRE_TOUCHE, 1);
        m.cx = 0;
        yield* this.note(NOTES_MONSTRE_TOUCHE[1], 5);
        reste--;
        m.cx = reste;
        this.compter(2);
        if (reste === 0) break;
        yield* this.sautPris();
      }
    }.bind(this));
  }

  // son_des (0x2B06) : dés de déplacement ; au haut-parleur, deux notes en alternance.
  *des() {
    return yield* this.effet(5, 6, function* () {
      const d = this.donnees;
      this.compter(12);                    // 10 registres empilés, cmp, je
      if (d.octet(COMPTEUR) === 1) {
        yield* this.sautPris();
        d.ecrireOctet(COMPTEUR, 0);
        yield* this.note(NOTES_DES[1], 6);
      } else {
        d.ecrireOctet(COMPTEUR, 1);
        yield* this.note(NOTES_DES[0], 6);
      }
    }.bind(this));
  }
}
