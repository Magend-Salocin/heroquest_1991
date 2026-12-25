// Commandes du joueur (socle de QUEST.EXE). lit_commandes fusionne en un octet, `commandes`
// (DS:3992), le clavier, la manette et la souris, et déplace le curseur (DS:3993, DS:3995).
// Bits : 01 haut, 02 bas, 04 gauche, 08 droite, 10 clic gauche (ou action), 20 clic droit,
// 40 Échap avec Ctrl. Le type de commande choisi à l'installation (DS:3193 : 0 souris,
// 2 manette) dit lesquelles sont lues ; le clavier l'est toujours.
//
// Ces routines tournent sans cesse (chaque attente du joueur les appelle) : le compte suit les
// blocs du code généré, avec un retour à la machine à chaque saut pris.

import { Module, QUEST } from './module.js';

const COMMANDES = 0x3992;
const CURSEUR_X = 0x3993;
const CURSEUR_Y = 0x3995;
const COMMANDE_TYPE = 0x3193;
const SOURIS = 0;
const MANETTE = 2;
const TOUCHES_COMMANDES = 0x390b;          // codes clavier des 6 touches de commande
const ETAT_TOUCHES = 0x3912;               // un octet par code clavier, bit 0 si enfoncée
const NOMBRE_TOUCHES_COMMANDES = 6;
const TOUCHE_ECHAP = ETAT_TOUCHES + 0x01;
const TOUCHE_CTRL = ETAT_TOUCHES + 0x1d;
const MASQUE_MANETTE = 0x320a;             // 3 : manette A, sinon B
// Centres étalonnés. joystick_position rend l'axe X dans BX et l'axe Y (× 2) dans CX ; le centre
// nommé joystick_centre_x (DS:320B) est en fait celui de CX, l'axe vertical.
const CENTRE_CX = 0x320b;
const CENTRE_BX = 0x320d;
const ZONE_MORTE = 0x20;
const PORT_MANETTE = 0x201;
const MESSAGE_ETALONNAGE = 0x35ee;         // texte DOS terminé par « $ »
const BOUTONS_MANETTE = { a1: 0x10, a2: 0x20, b1: 0x40, b2: 0x80 };   // à 0 quand enfoncés
const MASQUE = { a: 3, b: 0xc0 };                   // écart au centre sous lequel la manette ne compte pas
const PAS_CLAVIER = 4;                     // pixels par lecture
const X_MAX = 0x12f;                       // 303 : le curseur garde 16 pixels à droite
const ANCIEN_VECTEUR_9 = 0x3999;           // segment, puis offset, de l'ancien gestionnaire
const GESTIONNAIRE_CLAVIER = 0x3709;       // clavier_interruption
const SEGMENT_DONNEES = 0x97c;
const DOS = { poseVecteur: 0x25, litVecteur: 0x35 };
const PORT_CLAVIER = 0x60;
const PORT_CONTROLE = 0x61;
const ACQUITTE_CLAVIER = 0x80;             // bit 7 du port 61h : touche lue
const PORT_PIC = 0x20;
const FIN_IRQ1 = 0x61;                     // fin d'interruption spécifique, niveau 1
const RELACHEE = 0x80;                     // bit 7 du code : touche relâchée
const SAISIE = { max: 0x3a84, pointeur: 0x3a86, longueur: 0x3a88, chiffres: 0x3a8a, nombre: 0x37f3 };
const TEXTE_COLONNE = 0x3752;
const TOUCHE = { entree: 0x0d, retourArriere: 0x0e, espace: 0x20, dernier: 0x7a };   // AL, sauf retour arrière (AH)
const BIT = { haut: 0x01, bas: 0x02, gauche: 0x04, droite: 0x08, gauche_clic: 0x10, droit_clic: 0x20, echap: 0x40 };

export class Commandes extends Module {
  ajouter(bit) {
    const d = this.donnees;
    d.ecrireOctet(COMMANDES, d.octet(COMMANDES) | bit);
  }

  // lit_commandes (0x3752)
  *lireCommandes() {
    const d = this.donnees;
    const m = this.machine;
    // Les 6 touches de commande, la première au bit 5 (rcl : chaque touche pousse les autres).
    d.ecrireOctet(COMMANDES, 0);
    m.bx = 0;
    m.si = TOUCHES_COMMANDES;
    m.di = ETAT_TOUCHES;
    this.compter(5);
    for (let reste = NOMBRE_TOUCHES_COMMANDES; ; ) {
      m.bx = d.octet(m.si);
      const etat = d.octet(m.bx + m.di);
      m.ax = (m.ax & 0xff00) | (etat >> 1);
      d.ecrireOctet(COMMANDES, ((d.octet(COMMANDES) << 1) | (etat & 1)) & 0xff);
      m.si = (m.si + 1) & 0xffff;
      reste--;
      m.cx = reste;
      this.compter(6);
      if (reste === 0) break;
      yield* this.sautPris();
    }
    d.ecrireOctet(COMMANDES, d.octet(COMMANDES) & 0x7f);
    this.compter(3);
    if ((d.octet(TOUCHE_ECHAP) & 1) === 0) {
      yield* this.sautPris();
    } else {
      this.compter(2);
      if ((d.octet(TOUCHE_CTRL) & 1) === 0) {
        yield* this.sautPris();
      } else {
        this.ajouter(BIT.echap);
        this.compter(1);
      }
      m.ax = (d.octet(TOUCHE_ECHAP) << 8) | d.octet(TOUCHE_CTRL);
      this.compter(2);
    }
    this.compter(1);
    yield* this.appeler(QUEST.lit_joystick);
    this.compter(1);
    yield* this.appeler(QUEST.curseur_clavier);
    this.compter(1);
    yield* this.appeler(QUEST.lit_souris);
    this.compter(2);
    if (d.mot(CURSEUR_X) <= X_MAX) {
      yield* this.sautPris();
    } else {
      d.ecrireMot(CURSEUR_X, X_MAX);
      this.compter(1);
    }
    this.compter(1);
    yield* this.appeler(QUEST.son_musique);
    this.compter(1);
  }

  // lit_joystick (0x37A9) : la manette, si elle est le type de commande. Position comparée au
  // centre étalonné, hors d'une zone morte de 32 ; quatre boutons, deux par clic.
  *lireManette() {
    const d = this.donnees;
    const m = this.machine;
    this.compter(2);
    if (d.octet(COMMANDE_TYPE) !== MANETTE) {
      this.compter(1);
      return undefined;
    }
    yield* this.sautPris();
    this.compter(1);
    yield* this.appeler(QUEST.joystick_position);
    this.compter(2);
    if (d.octet(MASQUE_MANETTE) === 3) {
      yield* this.sautPris();
    } else {
      m.bx = m.di;
      m.cx = m.si;
      this.compter(2);
    }
    m.cx = yield* this.axeManette(m.cx, d.mot(CENTRE_CX), BIT.bas, BIT.haut);
    m.bx = yield* this.axeManette(m.bx, d.mot(CENTRE_BX), BIT.droite, BIT.gauche);
    this.compter(1);
    yield* this.appeler(QUEST.joystick_boutons);
    for (const [masque, bit] of [[1, BIT.gauche_clic], [2, BIT.droit_clic], [4, BIT.gauche_clic], [8, BIT.droit_clic]]) {
      this.compter(2);
      if ((m.ax & masque) === 0) {
        yield* this.sautPris();
      } else {
        this.ajouter(bit);
        this.compter(1);
      }
    }
    this.compter(1);
    return undefined;
  }

  // Un axe de la manette : rend la valeur moins le centre (sur 16 bits, comme sub).
  *axeManette(valeur, centre, bitPlus, bitMoins) {
    const ecart = (valeur - centre) & 0xffff;
    this.compter(2);
    if (valeur >= centre) {
      this.compter(3);
      if (ecart < ZONE_MORTE) {
        yield* this.sautPris();
      } else {
        this.ajouter(bitPlus);
        this.compter(2);
        yield* this.sautPris();
      }
    } else {
      yield* this.sautPris();
      this.compter(3);
      if (ecart > 0x10000 - ZONE_MORTE) {
        yield* this.sautPris();
      } else {
        this.ajouter(bitMoins);
        this.compter(1);
      }
    }
    return ecart;
  }

  // joystick_position (0x470E) : chronomètre les axes au port 201h. Une écriture lance les quatre
  // monostables ; chaque lecture ajoute 1 au compteur de chaque axe encore à 1 (masqué par
  // DS:320A), jusqu'à ce que tous retombent. BX axe X et CX axe Y (× 2) de la manette A, DI et SI
  // ceux de la manette B. Interruptions coupées pendant la mesure.
  *positionManette() {
    const d = this.donnees;
    const m = this.machine;
    m.if = 0;
    m.bx = 0;
    m.cx = 0;
    m.di = 0;
    m.si = 0;
    m.dx = PORT_MANETTE;
    m.sortie(PORT_MANETTE, m.ax & 0xff, 1);
    this.compter(8);
    yield* this.sautPris();
    this.compter(1);                       // deux jmp courts : une attente de quelques cycles
    yield* this.sautPris();
    this.compter(1);
    yield* this.sautPris();
    for (;;) {
      this.compter(21);
      const axes = m.entree(PORT_MANETTE, 1) & d.octet(MASQUE_MANETTE);
      m.bp = axes;
      m.bx = (m.bx + (axes & 1)) & 0xffff;
      m.cx = (m.cx + (axes & 2)) & 0xffff;
      m.di = (m.di + ((axes & 4) >> 2)) & 0xffff;
      m.si = (m.si + ((axes & 8) >> 2)) & 0xffff;
      m.ax = (axes & 8) >> 2;
      if (axes === 0) break;
      yield* this.sautPris();
    }
    m.if = 1;
    this.compter(2);
    return undefined;
  }

  // joystick_boutons (0x4755) : les boutons des deux manettes (bits 4 à 7 du port, à 0 quand
  // enfoncés) dans les bits 0 à 3 de AL : bouton 1 de A ou de B en 0 et 2, bouton 2 en 1 et 3.
  boutonsManette() {
    const m = this.machine;
    const inverse = ~m.entree(PORT_MANETTE, 1) & 0xff;
    const boutons = (((inverse >> 2) | inverse) & 0xff) >> 4;
    m.dx = PORT_MANETTE;
    m.ax = (inverse << 8) | boutons;
  }

  // etalonne_joystick (0x46BE) : en mode texte, le message d'étalonnage, puis l'attente d'un
  // bouton : un bouton de A choisit la manette A (masque 3), un bouton de B la B (masque C0h, qui
  // garde les bits des boutons et non ceux des axes : voir bogues-reecriture.md). La position du
  // moment devient le centre.
  *etalonnerManette() {
    const d = this.donnees;
    const m = this.machine;
    m.ax = 3;
    this.compter(3);
    yield* this.interrompre(0x10);
    m.dx = MESSAGE_ETALONNAGE;
    m.ax = (9 << 8) | (m.ax & 0xff);
    this.compter(3);
    yield* this.interrompre(0x21);
    m.dx = PORT_MANETTE;
    this.compter(1);
    let masque;
    for (;;) {
      const etat = m.entree(PORT_MANETTE, 1);
      m.ax = (m.ax & 0xff00) | etat;
      this.compter(3);
      if (!(etat & BOUTONS_MANETTE.a1)) { yield* this.sautPris(); masque = MASQUE.a; break; }
      this.compter(2);
      if (!(etat & BOUTONS_MANETTE.a2)) { yield* this.sautPris(); masque = MASQUE.a; break; }
      this.compter(2);
      if (!(etat & BOUTONS_MANETTE.b1)) { yield* this.sautPris(); masque = MASQUE.b; break; }
      this.compter(2);
      if (!(etat & BOUTONS_MANETTE.b2)) { yield* this.sautPris(); masque = MASQUE.b; break; }
      this.compter(1);
      yield* this.sautPris();
    }
    d.ecrireOctet(MASQUE_MANETTE, masque);
    if (masque === MASQUE.a) {
      this.compter(2);
      yield* this.sautPris();
    } else {
      this.compter(1);
    }
    this.compter(1);
    yield* this.appeler(QUEST.joystick_position);
    this.compter(2);
    if (d.octet(MASQUE_MANETTE) === MASQUE.a) {
      d.ecrireMot(CENTRE_CX, m.cx);
      d.ecrireMot(CENTRE_BX, m.bx);
      this.compter(3);
      yield* this.sautPris();
    } else {
      yield* this.sautPris();
      m.ax = m.di;
      d.ecrireMot(CENTRE_CX, m.ax);
      m.ax = m.si;
      d.ecrireMot(CENTRE_BX, m.ax);
      this.compter(4);
    }
    this.compter(1);
    return undefined;
  }

  // curseur_clavier (0x3835) : 4 pixels par direction demandée, dans l'écran (x jusqu'à 319,
  // y jusqu'à 198 ; lit_commandes ramène ensuite x à 303 au plus).
  *curseurClavier() {
    const d = this.donnees;
    const commandes = () => d.octet(COMMANDES);
    const deplacer = function* (bit, adresse, permis, pas) {
      this.compter(2);
      if ((commandes() & bit) === 0) {
        yield* this.sautPris();
        return;
      }
      this.compter(2);
      if (!permis(d.mot(adresse))) {
        yield* this.sautPris();
        return;
      }
      d.ecrireMot(adresse, d.mot(adresse) + pas);
      this.compter(1);
    }.bind(this);
    yield* deplacer(BIT.haut, CURSEUR_Y, (y) => y >= PAS_CLAVIER, -PAS_CLAVIER);
    yield* deplacer(BIT.bas, CURSEUR_Y, (y) => y <= 0xc2, PAS_CLAVIER);
    yield* deplacer(BIT.gauche, CURSEUR_X, (x) => x >= PAS_CLAVIER, -PAS_CLAVIER);
    // La droite finit la routine par trois ret distincts.
    this.compter(2);
    if ((commandes() & BIT.droite) === 0) {
      this.compter(1);
      return undefined;
    }
    yield* this.sautPris();
    this.compter(2);
    if (d.mot(CURSEUR_X) > 0x13b) {
      this.compter(1);
      return undefined;
    }
    yield* this.sautPris();
    d.ecrireMot(CURSEUR_X, d.mot(CURSEUR_X) + PAS_CLAVIER);
    this.compter(2);
    return undefined;
  }

  // lit_souris (0x3886) : si la souris est le type de commande, ses boutons (int 33h, AX = 3)
  // et sa position (x divisé par 2 : le pilote compte 640 colonnes). Le sens du mouvement
  // depuis la dernière lecture s'ajoute aux commandes, comme une direction du clavier.
  *lireSouris() {
    const d = this.donnees;
    const m = this.machine;
    this.compter(2);
    if (d.octet(COMMANDE_TYPE) !== SOURIS) {
      this.compter(1);
      return undefined;
    }
    yield* this.sautPris();
    m.ax = 3;
    this.compter(2);
    yield* this.interrompre(0x33);
    for (const [masque, bit] of [[1, BIT.gauche_clic], [2, BIT.droit_clic]]) {
      this.compter(2);
      if ((m.bx & masque) === 0) {
        yield* this.sautPris();
      } else {
        this.ajouter(bit);
        this.compter(1);
      }
    }
    m.cx >>= 1;
    yield* this.sens(m.cx, d.mot(CURSEUR_X), BIT.droite, BIT.gauche, 3, 2);
    yield* this.sens(m.dx, d.mot(CURSEUR_Y), BIT.bas, BIT.haut, 2, 2);
    d.ecrireMot(CURSEUR_X, m.cx);
    d.ecrireMot(CURSEUR_Y, m.dx);
    this.compter(3);
    return undefined;
  }

  // Le sens d'un mouvement de souris sur un axe (deux blocs de test, puis un bit ou l'autre).
  *sens(nouveau, ancien, bitPlus, bitMoins, test, plus) {
    this.compter(test);
    if (nouveau === ancien) {
      yield* this.sautPris();
      return;
    }
    this.compter(1);
    if (nouveau < ancien) {
      yield* this.sautPris();
      this.ajouter(bitMoins);
      this.compter(1);
      return;
    }
    this.ajouter(bitPlus);
    this.compter(plus);
    yield* this.sautPris();
  }

  // clavier_installe (0x36BA) : détourne int 9 vers clavier_interruption et vide etat_touches.
  // Le test « déjà installé » porte sur l'offset de l'ancien vecteur gardé, pas sur le vecteur en
  // place.
  *installerClavier() {
    const d = this.donnees;
    const m = this.machine;
    m.bx = GESTIONNAIRE_CLAVIER;
    this.compter(3);
    if (d.mot(ANCIEN_VECTEUR_9 + 2) === GESTIONNAIRE_CLAVIER) {
      this.compter(1);
      return undefined;
    }
    yield* this.sautPris();
    const es = m.es;
    m.ax = (DOS.litVecteur << 8) | 9;
    this.compter(4);
    yield* this.interrompre(0x21);
    m.di = ANCIEN_VECTEUR_9;
    d.ecrireMot(ANCIEN_VECTEUR_9, m.es);
    d.ecrireMot(ANCIEN_VECTEUR_9 + 2, m.bx);
    m.es = es;
    const ds = m.ds;
    m.ds = m.cs;
    m.dx = GESTIONNAIRE_CLAVIER;
    m.ax = (DOS.poseVecteur << 8) | 9;
    this.compter(11);
    yield* this.interrompre(0x21);
    m.ds = ds;
    m.es = (m.L + SEGMENT_DONNEES) & 0xffff;
    for (let i = 0; i < 0x80; i++) m.wb(m.es, ETAT_TOUCHES + i, 0);
    m.di = ETAT_TOUCHES + 0x80;
    m.ax = 0;
    m.cx = 0;
    this.compter(8 + 0x40);                // dont rep stosw : 64 mots
    return undefined;
  }

  // clavier_retire (0x36F1) : remet l'ancien vecteur int 9, s'il y en a un (avant chaque accès
  // disque, et en quittant).
  *retirerClavier() {
    const d = this.donnees;
    const m = this.machine;
    const ds = m.ds;
    m.di = ANCIEN_VECTEUR_9;
    m.dx = d.mot(ANCIEN_VECTEUR_9 + 2);
    this.compter(5);
    if (m.dx === 0) {
      yield* this.sautPris();
    } else {
      m.ax = d.mot(ANCIEN_VECTEUR_9);
      m.ds = m.ax;
      m.ax = (DOS.poseVecteur << 8) | 9;
      this.compter(5);
      yield* this.interrompre(0x21);
    }
    m.ds = ds;
    this.compter(2);
    return undefined;
  }

  // clavier_interruption (0x3709) : gestionnaire de l'int 9. Le code lu au port 60h met à 1
  // (enfoncée) ou à 0 (relâchée, bit 7) l'octet de la touche dans etat_touches ; la touche est
  // acquittée au port 61h, l'interruption au contrôleur. Tout est rendu, puis iret.
  *interruptionClavier() {
    const m = this.machine;
    const sauves = { ax: m.ax, bx: m.bx, ds: m.ds };
    m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
    const code = m.entree(PORT_CLAVIER, 1);
    const controle = m.entree(PORT_CONTROLE, 1);
    m.sortie(PORT_CONTROLE, controle | ACQUITTE_CLAVIER, 1);
    m.sortie(PORT_CONTROLE, controle, 1);
    this.compter(27);
    if ((code & RELACHEE) === 0) {
      m.wb(m.ds, ETAT_TOUCHES + code, 1);
      this.compter(3);
      yield* this.sautPris();
    } else {
      yield* this.sautPris();
      m.wb(m.ds, ETAT_TOUCHES + (code & 0x7f), 0);
      this.compter(3);
    }
    m.sortie(PORT_PIC, FIN_IRQ1, 1);
    Object.assign(m, sauves);
    this.compter(13);
    const retour = m.pop();
    m.cs = m.pop();
    m.poserDrapeaux(m.pop());
    return retour;
  }

  // saisie_ligne (0x3A1F) : saisie au clavier de CX caractères au plus dans le tampon DI, rempli
  // d'espaces d'abord. Chaque caractère est affiché à la position du texte. Caractères de l'espace
  // à « z » (chiffres seuls si DS:3A8A = 1) ; le retour arrière efface le dernier ; Entrée finit.
  *saisirLigne() {
    const d = this.donnees;
    const m = this.machine;
    d.ecrireMot(SAISIE.max, m.cx);
    d.ecrireMot(SAISIE.pointeur, m.di);
    m.es = (m.L + SEGMENT_DONNEES) & 0xffff;
    m.ax = TOUCHE.espace;
    const longueur = m.cx;
    for (let i = 0; i < longueur; i++) m.wb(m.es, (m.di + i) & 0xffff, TOUCHE.espace);
    m.di = (m.di + longueur) & 0xffff;
    m.cx = 0;
    d.ecrireMot(SAISIE.longueur, 0);
    this.compter(9 + longueur);            // dont rep stosb
    for (;;) {
      this.compter(1);
      yield* this.appeler(QUEST.affiche_tampon);
      this.compter(1);
      yield* this.appeler(QUEST.attend_touche);
      const caractere = m.ax & 0xff;
      this.compter(2);
      if (caractere === TOUCHE.entree) {
        this.compter(1);
        return undefined;
      }
      yield* this.sautPris();
      this.compter(2);
      if (m.ax >> 8 === TOUCHE.retourArriere) {
        yield* this.sautPris();
        yield* this.effacerCaractere();
        continue;
      }
      if (!(yield* this.caracterePermis(caractere))) continue;
      m.bx = d.mot(SAISIE.longueur);
      this.compter(3);
      if (m.bx >= d.mot(SAISIE.max)) {
        yield* this.sautPris();
        continue;
      }
      m.es = (m.L + SEGMENT_DONNEES) & 0xffff;
      m.di = d.mot(SAISIE.pointeur);
      m.wb(m.es, m.di, caractere);
      m.di = (m.di + 1) & 0xffff;
      d.ecrireMot(SAISIE.pointeur, m.di);
      this.compter(8 + 1);                 // dont stosb
      yield* this.appeler(QUEST.affiche_caractere);
      d.ecrireMot(SAISIE.longueur, d.mot(SAISIE.longueur) + 1);
      this.compter(2);
      yield* this.sautPris();
    }
  }

  // Un test par bloc ; un caractère refusé ramène à l'attente (saut pris).
  *caracterePermis(caractere) {
    const d = this.donnees;
    const refuser = function* () {
      yield* this.sautPris();
      return false;
    }.bind(this);
    this.compter(2);
    if (caractere < TOUCHE.espace) return yield* refuser();
    this.compter(2);
    if (caractere > TOUCHE.dernier) return yield* refuser();
    this.compter(2);
    if (d.octet(SAISIE.chiffres) !== 1) {
      yield* this.sautPris();
      return true;
    }
    this.compter(2);
    if (caractere < 0x30) return yield* refuser();
    this.compter(2);
    if (caractere > 0x39) return yield* refuser();
    return true;
  }

  // Retour arrière : un espace à la place du dernier caractère, la position du texte reculée.
  *effacerCaractere() {
    const d = this.donnees;
    const m = this.machine;
    this.compter(2);
    if (d.mot(SAISIE.longueur) === 0) {
      yield* this.sautPris();
      return;
    }
    d.ecrireMot(TEXTE_COLONNE, d.mot(TEXTE_COLONNE) - 1);
    m.ax = (m.ax & 0xff00) | TOUCHE.espace;
    m.di = (d.mot(SAISIE.pointeur) - 1) & 0xffff;
    d.ecrireOctet(m.di, TOUCHE.espace);
    d.ecrireMot(SAISIE.pointeur, m.di);
    this.compter(7);
    yield* this.appeler(QUEST.affiche_caractere);
    d.ecrireMot(TEXTE_COLONNE, d.mot(TEXTE_COLONNE) - 1);
    d.ecrireMot(SAISIE.longueur, d.mot(SAISIE.longueur) - 1);
    this.compter(3);
    yield* this.sautPris();
  }

  // saisie_nombre (0x3AA8) : 1 ou 2 chiffres dans DS:37F3 (recommencée tant que rien n'est saisi),
  // valeur dans AX. Seul appelant : la vérification du code du bouclier, au démarrage.
  *saisirNombre() {
    const d = this.donnees;
    const m = this.machine;
    do {
      d.ecrireOctet(SAISIE.chiffres, 1);
      m.di = SAISIE.nombre;
      m.cx = 2;
      this.compter(4);
      yield* this.appeler(QUEST.saisie_ligne);
      this.compter(2);
      if (d.mot(SAISIE.longueur) !== 0) break;
      yield* this.sautPris();
    } while (true);
    d.ecrireOctet(SAISIE.chiffres, 0);
    m.cx = d.mot(SAISIE.longueur);
    m.di = SAISIE.nombre;
    m.ax = 0;
    m.dx = (m.dx & 0xff00) | 10;
    this.compter(5);
    for (;;) {
      const chiffre = (d.octet(m.di) - 0x30) & 0xff;
      m.bx = (m.bx & 0xff00) | chiffre;
      m.di = (m.di + 1) & 0xffff;
      m.ax = (m.ax & 0xff) * 10;                                  // mul dl
      m.ax = (m.ax & 0xff00) | (((m.ax & 0xff) + chiffre) & 0xff);  // add al, bl : sans retenue
      m.cx = (m.cx - 1) & 0xffff;
      this.compter(6);
      if (m.cx === 0) break;
      yield* this.sautPris();
    }
    m.ax &= 0xff;
    this.compter(2);
    return undefined;
  }

  // souris_position (0x38DD) : si la souris est le type de commande, int 33h AX = 4 avec CX = 0
  // (et DX inchangé, mov dx, dx) : place le curseur du pilote. Appelée à l'initialisation.
  *placerSouris() {
    const m = this.machine;
    this.compter(2);
    if (this.donnees.octet(COMMANDE_TYPE) !== SOURIS) {
      this.compter(1);
      return undefined;
    }
    yield* this.sautPris();
    m.cx = 0;
    m.ax = 4;
    this.compter(4);
    yield* this.interrompre(0x33);
    this.compter(1);
    return undefined;
  }
}
