// Fichiers (socle de QUEST.EXE), par les services DOS de l'int 21h. Les paramètres sont en DS :
// segment DS:3901, offset DS:3903, taille DS:3905, pointeur vers le nom DS:3907, handle DS:3909,
// erreur DS:37E9 (code DOS, 2 = fichier absent). Le clavier du jeu est retiré pendant l'accès
// (clavier_retire, clavier_installe), le temps que DOS reprenne l'int 9.

import { Module, QUEST, SEGMENT } from './module.js';

const FICHIER_SEGMENT = 0x3901;
const FICHIER_OFFSET = 0x3903;
const FICHIER_TAILLE = 0x3905;
const FICHIER_NOM = 0x3907;
const FICHIER_HANDLE = 0x3909;
const ERREUR_FICHIER = 0x37e9;
const DOS = { cree: 0x3c, ouvre: 0x3d, ferme: 0x3e, lit: 0x3f, ecrit: 0x40 };
const LECTURE = 0;                         // mode d'ouverture, et attributs à la création
const LECTURE_MAX = 0xffff;
const MODE_CREATION = 2;                   // AL à la création, sans effet pour DOS

const ERREUR_DISQUE = 0x45cd;               // gestionnaire de l'int 24h
const DOS_POSE_VECTEUR = 0x25;
const IGNORER = 0;
const NOMS_PAR_DEFAUT = 0x45e5;            // 4 noms de 16 caractères, un par type de héros
const NOM_QUEST_SAV = 0x5fb3;
const QUEST_SAV = { types: 4, emplacements: 8, longueurNom: 16, fiches: 0x1a0 * 2, taille: 0x560 };
const MESSAGE_ERREUR_DISQUETTE = 0x18;

export class Fichiers extends Module {
  // installe_erreur_disque (0x45BF) : l'int 24h (erreur critique) vers erreur_disque, pour que DOS
  // n'affiche pas « Abort, Retry, Fail ».
  *installerErreurDisque() {
    const m = this.machine;
    const ds = m.ds;
    m.ax = (DOS_POSE_VECTEUR << 8) | 0x24;
    m.dx = ERREUR_DISQUE;
    m.ds = m.cs;
    this.compter(7);
    yield* this.interrompre(0x21);
    m.ds = ds;
    this.compter(2);
  }

  // erreur_disque (0x45CD) : répond « ignorer » (AL = 0) ; CF mis, sans effet pour DOS.
  repondreErreurDisque() {
    const m = this.machine;
    m.ax = (m.ax & 0xff00) | IGNORER;
    m.cf = 1;
  }

  // Le service DOS `fonction` (AH) ; rend vrai s'il a échoué (CF), le code d'erreur dans AX.
  *dos(fonction) {
    const m = this.machine;
    m.ax = (fonction << 8) | (m.ax & 0xff);
    yield* this.interrompre(0x21);
    return m.cf !== 0;
  }

  // Un échec : le code DOS dans erreur_fichier (saut pris vers le bloc commun).
  *echec() {
    yield* this.sautPris();
    this.donnees.ecrireMot(ERREUR_FICHIER, this.machine.ax);
    this.compter(2);
  }

  // charge_fichier (0x3981) : ouvrir, lire 0xFFFF octets au plus, fermer. fichier_lit ferme déjà
  // le fichier (elle n'a pas de ret) : la seconde fermeture échoue, erreur_fichier vaut 6, et
  // fichier_taille reçoit AX après la première fermeture, pas la taille lue. Les appelants ne
  // regardent que l'erreur 2 (fichier absent).
  *charger() {
    const d = this.donnees;
    d.ecrireMot(ERREUR_FICHIER, 0);
    this.compter(2);
    yield* this.appeler(QUEST.clavier_retire);
    this.compter(1);
    yield* this.appeler(QUEST.fichier_ouvre);
    this.compter(2);
    if (d.mot(ERREUR_FICHIER) !== 0) {
      this.compter(1);
      yield* this.sautPris();
    } else {
      yield* this.sautPris();
      this.compter(1);
      yield* this.appeler(QUEST.fichier_lit);
      d.ecrireMot(FICHIER_TAILLE, this.machine.ax);
      this.compter(2);
      yield* this.sautPris();
      this.compter(1);
      yield* this.appeler(QUEST.fichier_ferme);
    }
    this.compter(1);
    yield* this.appeler(QUEST.clavier_installe);
    this.compter(1);
  }

  // sauve_fichier (0x39A0) : créer, écrire fichier_taille octets, fermer. Une erreur à la création
  // n'arrête pas la suite : l'écriture et la fermeture échouent à leur tour.
  *sauver() {
    this.donnees.ecrireMot(ERREUR_FICHIER, 0);
    this.compter(2);
    yield* this.appeler(QUEST.clavier_retire);
    for (const routine of [QUEST.fichier_cree, QUEST.fichier_ecrit, QUEST.fichier_ferme, QUEST.clavier_installe]) {
      this.compter(1);
      yield* this.appeler(routine);
    }
    this.compter(1);
  }

  // sauve_quest_sav (0x8443) : crée QUEST.SAV quand il manque. Chacun des 8 emplacements de
  // chaque type de héros reçoit le nom par défaut du type (16 caractères, puis 0), les fiches sont
  // à zéro. L'image est montée dans seg_annexe, puis écrite ; en cas d'erreur, le message
  // « IL Y A UNE ERREUR DE DISQUETTE » et un nouvel essai, sans fin.
  *creerQuestSav() {
    const d = this.donnees;
    const m = this.machine;
    m.es = d.mot(SEGMENT.annexe);
    m.cx = QUEST_SAV.types;
    m.bx = NOMS_PAR_DEFAUT;
    m.di = 0;
    this.compter(7);
    for (let type = 0; type < QUEST_SAV.types; type++) {
      this.compter(2);
      for (let emplacement = 0; emplacement < QUEST_SAV.emplacements; emplacement++) {
        for (let n = 0; n < QUEST_SAV.longueurNom; n += 2) {
          m.ax = d.mot(m.bx + n);
          m.ww(m.es, m.di, m.ax);
          m.di = (m.di + 2) & 0xffff;
        }
        m.wb(m.es, m.di, 0);
        m.di = (m.di + 1) & 0xffff;
        this.compter(37);
        if (emplacement < QUEST_SAV.emplacements - 1) yield* this.sautPris();
      }
      m.bx = (m.bx + QUEST_SAV.longueurNom) & 0xffff;
      this.compter(3);
      if (type < QUEST_SAV.types - 1) yield* this.sautPris();
    }
    for (let n = 0; n < QUEST_SAV.fiches; n++) m.wb(m.es, (m.di + n) & 0xffff, 0);
    m.di = (m.di + QUEST_SAV.fiches) & 0xffff;
    m.ax = 0;
    m.cx = 0;
    this.compter(3 + QUEST_SAV.fiches / 2);
    for (;;) {
      d.ecrireMot(FICHIER_NOM, NOM_QUEST_SAV);
      d.ecrireMot(FICHIER_OFFSET, 0);
      d.ecrireMot(FICHIER_TAILLE, QUEST_SAV.taille);
      m.ax = d.mot(SEGMENT.annexe);
      d.ecrireMot(FICHIER_SEGMENT, m.ax);
      this.compter(6);
      yield* this.appeler(QUEST.sauve_fichier);
      this.compter(2);
      if (d.mot(ERREUR_FICHIER) === 0) break;
      yield* this.sautPris();
      this.compter(2);
      yield* this.appeler(QUEST.affiche_message, { bx: MESSAGE_ERREUR_DISQUETTE });
      this.compter(1);
      yield* this.sautPris();
    }
    this.compter(1);
  }

  // fichier_cree (0x39B6) : crée (ou vide) le fichier nommé, handle dans fichier_handle.
  *creer() {
    const m = this.machine;
    m.dx = this.donnees.mot(FICHIER_NOM);
    m.cx = LECTURE;
    m.ax = (m.ax & 0xff00) | MODE_CREATION;
    this.compter(5);
    const echec = yield* this.dos(DOS.cree);
    this.compter(1);
    if (echec) return yield* this.echec();
    this.donnees.ecrireMot(FICHIER_HANDLE, m.ax);
    this.compter(2);
    return undefined;
  }

  // fichier_ouvre (0x39C8) : ouvre en lecture ; erreur_fichier remise à 0 si tout va bien.
  *ouvrir() {
    const d = this.donnees;
    const m = this.machine;
    m.dx = d.mot(FICHIER_NOM);
    m.ax = (m.ax & 0xff00) | LECTURE;
    this.compter(4);
    const echec = yield* this.dos(DOS.ouvre);
    this.compter(1);
    if (echec) return yield* this.echec();
    d.ecrireMot(ERREUR_FICHIER, 0);
    d.ecrireMot(FICHIER_HANDLE, m.ax);
    this.compter(3);
    return undefined;
  }

  // Lecture ou écriture : la zone fichier_segment:fichier_offset, DS changé le temps de l'appel.
  *transferer(fonction, taille) {
    const d = this.donnees;
    const m = this.machine;
    m.ax = d.mot(FICHIER_SEGMENT);
    m.bx = d.mot(FICHIER_HANDLE);
    m.cx = taille;
    m.dx = d.mot(FICHIER_OFFSET);
    const ds = m.ds;
    m.ds = m.ax;
    this.compter(8);
    const echec = yield* this.dos(fonction);
    m.ds = ds;
    this.compter(2);
    return echec;
  }

  // fichier_ecrit (0x39E2) : fichier_taille octets.
  *ecrire() {
    const echec = yield* this.transferer(DOS.ecrit, this.donnees.mot(FICHIER_TAILLE));
    if (echec) return yield* this.echec();
    this.compter(1);
    return undefined;
  }

  // fichier_lit (0x39FC) : 0xFFFF octets au plus, AX le nombre lu ; puis, faute de ret, la suite
  // de fichier_ferme, qui ferme le fichier.
  *lire() {
    const echec = yield* this.transferer(DOS.lit, LECTURE_MAX);
    if (echec) return yield* this.echec();
    return this.sauter(QUEST.fichier_ferme);
  }

  // fichier_ferme (0x3A14)
  *fermer() {
    const m = this.machine;
    m.bx = this.donnees.mot(FICHIER_HANDLE);
    this.compter(3);
    const echec = yield* this.dos(DOS.ferme);
    this.compter(1);
    if (echec) return yield* this.echec();
    this.compter(1);
    return undefined;
  }
}
