// Attentes actives (socle de QUEST.EXE) : le jeu attend en faisant tourner des boucles vides, dont
// la durée dépendait de la vitesse du processeur. Le portage compte les instructions : chaque tour
// de boucle (nop, loop) en vaut deux, et la machine reprend la main aux mêmes tours que le code
// généré (boucleComptee). Les registres et les drapeaux sont conservés (empilés).
//
// Les autres attentes lisent les commandes du joueur (lit_commandes : souris, clavier, manette),
// le clavier ou le port d'état de l'écran, en boucle. Chaque saut pris rend la main à la machine
// comme le code généré (sautPris), ce qui laisse passer le temps et les événements.

import { Module, QUEST } from './module.js';

const TOURS = { courte: 1000, longue: 0xffff };
const INSTRUCTIONS_PAR_TOUR = 2;
const INSTRUCTIONS = {
  entree: 11,            // pushf, 9 registres empilés, mov cx
  sortie: 11,            // 9 registres dépilés, popf, ret
  saut: 1,               // pause_longue rejoint la boucle de pause_courte par un jmp
  appel: 2,              // temporise : push cx, call
  retour: 2,             // temporise : pop cx, loop
  ret: 1,
};
const COMMANDES = 0x3992;
const CLIC_GAUCHE = 0x10;
const CLIC_DROIT = 0x20;
const ETAT_TOUCHES = 0x3912;               // un octet par code clavier, 1 si la touche est enfoncée
const NOMBRE_TOUCHES = 0x80;
const ASCII_TOUCHES = 0x399d;
const PORT_ETAT_VIDEO = 0x3a82;
const PORT_CRTC = 0x3a80;
const ZONE_BIOS = 0x40;
const PORT_CRTC_BIOS = 0x63;
const PORT_ETAT_VGA = 0x3da;
const RETOUR_TRAME = 8;
const SEGMENT_DONNEES = 0x97c;
// Blocs du code généré pour les attentes du joueur.
const COMMANDE = { appel: 1, test: 2, ret: 1 };
const SAUVEGARDE = { entree: 14, sortie: 11 };  // pushf, 9 registres, DS du jeu ; l'inverse et ret
const TOUCHE = { entree: 9, test: 2, suivante: 2, aucune: 3, trouvee: 7 };
const TRAME = { entree: 8, lecture: 3, sortie: 4, vga: 3 };
const REGISTRES = ['ax', 'bx', 'cx', 'dx', 'di', 'si', 'bp', 'es', 'ds'];   // ordre des push

export class Attentes extends Module {
  // pause_courte (0x35AB) : 1000 tours de boucle vide.
  *pauseCourte() {
    this.compter(INSTRUCTIONS.entree);
    yield* this.boucleComptee(TOURS.courte, INSTRUCTIONS_PAR_TOUR);
    this.compter(INSTRUCTIONS.sortie);
  }

  // pause_longue (0x35C6) : code mort. 65 535 tours.
  *pauseLongue() {
    this.compter(INSTRUCTIONS.entree + INSTRUCTIONS.saut);
    yield* this.sautPris();
    yield* this.boucleComptee(TOURS.longue, INSTRUCTIONS_PAR_TOUR);
    this.compter(INSTRUCTIONS.sortie);
  }

  // temporise (0x4687) : CX pauses courtes (CX = 0 en ferait 65 536).
  *temporiser() {
    const m = this.machine;
    let reste = m.cx === 0 ? 0x10000 : m.cx;
    for (;;) {
      this.compter(INSTRUCTIONS.appel);
      yield* this.appeler(QUEST.pause_courte);
      this.compter(INSTRUCTIONS.retour);
      reste--;
      if (reste === 0) break;
      yield* this.sautPris();
    }
    m.cx = 0;
    this.compter(INSTRUCTIONS.ret);
  }

  // Une commande du joueur lue en boucle jusqu'à ce que `finie(commandes)` soit vrai.
  *attendreCommandes(finie) {
    for (;;) {
      this.compter(COMMANDE.appel);
      yield* this.appeler(QUEST.lit_commandes);
      this.compter(COMMANDE.test);
      if (finie(this.donnees.octet(COMMANDES))) return;
      yield* this.sautPris();
    }
  }

  // Les drapeaux et les registres empilés à l'entrée (sur la pile de la machine, comme l'original :
  // une partie coupée en route laisse la même pile), DS sur les données du jeu.
  sauverRegistres() {
    const m = this.machine;
    m.push(m.drapeaux());
    for (const r of REGISTRES) m.push(m[r]);
    m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
    this.compter(SAUVEGARDE.entree);
  }

  rendreRegistres() {
    const m = this.machine;
    for (const r of [...REGISTRES].reverse()) m[r] = m.pop();
    m.poserDrapeaux(m.pop());
    this.compter(SAUVEGARDE.sortie);
  }

  // attend_commande (0x38EF) : une commande quelconque. Pas d'appelant direct.
  *attendreCommande() {
    yield* this.attendreCommandes((commandes) => commandes !== 0);
    this.compter(COMMANDE.ret);
  }

  // attend_relache (0x38FA) : plus aucune commande.
  *attendreRelache() {
    yield* this.attendreCommandes((commandes) => commandes === 0);
    this.compter(COMMANDE.ret);
  }

  // attend_bouton_droit (0x3905) : le bouton droit seul (rien d'autre en même temps), puis le
  // relâchement de tout. Les messages se ferment ainsi.
  *attendreBoutonDroit() {
    this.sauverRegistres();
    yield* this.attendreCommandes((commandes) => commandes === CLIC_DROIT);
    this.compter(COMMANDE.appel);
    yield* this.appeler(QUEST.attend_relache);
    this.rendreRegistres();
  }

  // attend_clic (0x392E) : le bouton gauche, quelles que soient les autres commandes.
  *attendreClic() {
    this.sauverRegistres();
    yield* this.attendreCommandes((commandes) => (commandes & CLIC_GAUCHE) !== 0);
    this.rendreRegistres();
  }

  // attend_relache_boutons (0x3954) : les deux boutons relâchés (deux tests, deux blocs).
  *attendreRelacheBoutons() {
    this.sauverRegistres();
    for (;;) {
      this.compter(COMMANDE.appel);
      yield* this.appeler(QUEST.lit_commandes);
      const commandes = this.donnees.octet(COMMANDES);
      this.compter(COMMANDE.test);
      if ((commandes & CLIC_GAUCHE) === 0) {
        this.compter(COMMANDE.test);
        if ((commandes & CLIC_DROIT) === 0) break;
      }
      yield* this.sautPris();
    }
    this.rendreRegistres();
  }

  // attend_clic_complet (0x5F21) : attend_clic, puis attend_relache_boutons.
  *attendreClicComplet() {
    this.compter(COMMANDE.appel);
    yield* this.appeler(QUEST.attend_clic);
    this.compter(1);
    return this.sauter(QUEST.attend_relache_boutons);
  }

  // touche_enfoncee (0x35E2) : la première touche enfoncée, par code clavier croissant ; AH son
  // code, AL son caractère (table DS:399D, lue par xlat). AX = 0 si aucune.
  *toucheEnfoncee() {
    const m = this.machine;
    const es = m.es;
    m.es = (m.L + SEGMENT_DONNEES) & 0xffff;
    m.cx = NOMBRE_TOUCHES;
    m.ax = (m.ax & 0xff00) | 1;
    m.di = ETAT_TOUCHES;
    this.compter(TOUCHE.entree);
    for (;;) {
      this.compter(TOUCHE.test);
      if (m.rb(m.es, m.di) === 1) break;
      m.di = (m.di + 1) & 0xffff;
      m.cx = (m.cx - 1) & 0xffff;
      this.compter(TOUCHE.suivante);
      if (m.cx === 0) {
        m.ax = 0;
        m.es = es;
        this.compter(TOUCHE.aucune);
        return undefined;
      }
      yield* this.sautPris();
    }
    yield* this.sautPris();
    const code = (NOMBRE_TOUCHES - (m.cx & 0xff)) & 0xff;
    m.bx = ASCII_TOUCHES;
    m.ax = (code << 8) | this.donnees.octet(ASCII_TOUCHES + code);
    m.es = es;
    this.compter(TOUCHE.trouvee);
    return undefined;
  }

  // attend_touche (0x35D5) : une touche, puis le relâchement de toutes ; AL caractère, AH code.
  *attendreTouche() {
    const m = this.machine;
    for (;;) {
      this.compter(COMMANDE.appel);
      yield* this.appeler(QUEST.touche_enfoncee);
      this.compter(COMMANDE.test);
      if ((m.ax & 0xff) !== 0) break;
      yield* this.sautPris();
    }
    const touche = m.ax;
    this.compter(2);                       // push ax, call
    yield* this.appeler(QUEST.attend_touches_relachees);
    m.ax = touche;
    this.compter(2);                       // pop ax, ret
  }

  // attend_touches_relachees (0x360B) : jusqu'à ce que touche_enfoncee ne trouve plus rien.
  // Une touche sans caractère (AL = 0) compte comme relâchée.
  *attendreTouchesRelachees() {
    const m = this.machine;
    for (;;) {
      this.compter(COMMANDE.appel);
      yield* this.appeler(QUEST.touche_enfoncee);
      this.compter(COMMANDE.test);
      if ((m.ax & 0xff) === 0) break;
      yield* this.sautPris();
    }
    this.compter(COMMANDE.ret);
  }

  // lit_ports_video (0x46AB) : le port du CRTC donné par le BIOS (0040:0063), et le port d'état
  // qui le suit de 6 (3DAh en couleur).
  lirePortsVideo() {
    const d = this.donnees;
    const m = this.machine;
    m.es = ZONE_BIOS;
    m.ax = m.rw(m.es, PORT_CRTC_BIOS);
    d.ecrireMot(PORT_CRTC, m.ax);
    m.ax = (m.ax + 6) & 0xffff;
    d.ecrireMot(PORT_ETAT_VIDEO, m.ax);
  }

  // attend_retour_vertical (0x36A0) : le début du retour de trame (port 3DAh, bit 3).
  *attendreRetourVertical() {
    const m = this.machine;
    const { ax, dx } = m;
    m.dx = PORT_ETAT_VGA;
    this.compter(TRAME.vga);
    yield* this.attendreTrame(true);
    m.ax = ax;
    m.dx = dx;
    this.compter(TRAME.vga);
  }

  // attend_trame (0x468F) : le début puis la fin du retour de trame, sur le port d'état
  // DS:3A82 (celui de la carte détectée).
  *attendreDebutEtFinTrame() {
    const m = this.machine;
    const { ax, dx, ds } = m;
    m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
    m.dx = this.donnees.mot(PORT_ETAT_VIDEO);
    this.compter(TRAME.entree);
    yield* this.attendreTrame(true);
    yield* this.attendreTrame(false);
    Object.assign(m, { ax, dx, ds });
    this.compter(TRAME.sortie);
  }

  // Lit le port DX jusqu'à ce que le bit du retour de trame vaille `debut`.
  *attendreTrame(debut) {
    const m = this.machine;
    for (;;) {
      this.compter(TRAME.lecture);            // compté avant la lecture : l'état dépend de l'instant
      m.ax = (m.ax & 0xff00) | m.entree(m.dx, 1);
      if (((m.ax & RETOUR_TRAME) !== 0) === debut) return;
      yield* this.sautPris();
    }
  }
}
