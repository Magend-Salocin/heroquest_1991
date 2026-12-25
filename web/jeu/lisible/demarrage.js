// Lancement de QUEST.EXE : la graine du hasard, la mémoire, les fichiers du jeu, le pilote de son
// et le mode vidéo, avant le premier écran.

import { Module, QUEST } from './module.js';

const MODE_VIDEO = 0x3190;
const GRAINE = 0x38fd;
const TEXTE_SEGMENT = 0x3756;
const SEGMENT_TAMPON = 0x1463;             // relatif au chargement
const SPRITE_CURSEUR = 0x47e5;
const CURSEUR_ORDINAIRE = 0x2c20;
const FICHIER_NOM = 0x3907;
const ERREUR_FICHIER = 0x37e9;
const FICHIER_ABSENT = 2;
const NOM_BEEPER = 0x31a8;                 // « beeper.drv » : sert à vérifier la disquette
const MESSAGE_DISQUETTE = 0x3ee2;          // texte DOS terminé par « $ »
const SAUTS_MODE = 0x3f5c;                 // mode_vga, mode_ega ou l'entrée Tandy de mode_vga
const DOS = { heure: 0x2c, affiche: 9, alloue: 0x48, vecteur: 0x35 };
const SAUTS_MEMOIRE = 0x3f48;
const SEGMENT_DONNEES = 0x97c;             // relatif au chargement
const LANGUE = 0x3194;
const FICHIERS_LANGUES = 0x5f6f;           // un mot par langue : english.bin, puis les autres
const NOM_ANGLAIS = 0x5f79;                // « english.bin » : sert à vérifier la disquette
const MESSAGE_DISQUETTE_1 = 0x3ec0;        // texte DOS terminé par « $ »
const TEXTES = 0x5fc1;                     // les textes du jeu, décompressés en DS
const FICHIER = { segment: 0x3901, offset: 0x3903 };
const SAUTS_DONNEES = 0x3f3e;
const NOM_CONFIGURATION = 0x368d;          // « quest.cfg »
const CONFIGURATION = 0x3190;              // 9 octets : mode vidéo, pilote de son, commandes, langue…
const COMMANDES_JOUEURS = 0x3195;          // commande de chacun des 4 joueurs
const JOUEURS = 4;
const COMMANDE = { souris: 0, joystick: 2 };
const SOURIS_PRESENTE = 0x3211;
const MESSAGE_SANS_CONFIGURATION = 0x36bf; // textes DOS terminés par « $ »
const MESSAGE_SANS_SOURIS = 0x36ff;
const MODE_TEXTE = 3;
const ZONES_ACTIVES = 0x4635;
const ZONES_PANNEAU = 0x48a4;
const SANS_SPRITES = 0x3fe9;
const COMMANDES = 0x3992;
const ECHAP = 0x40;
const MENU_TITRE = 0x0150;                 // dans demarrage : retour au menu titre
const QUITTE = 0x02bc;                     // son coupé, clavier rendu, mode texte, retour au DOS
const QUITTE_ERREUR = 0x2fcc;              // « PRESS ANY KEY TO CONTINUE », une touche, retour au DOS
const MESSAGE_DEMARRAGE_RATE = 0x3610;     // texte DOS terminé par « $ »
const PILE_EN_PLUS = 0x194;                // paragraphes gardés au-delà de la pile
const HEROS_EN_JEU = 0x44a0;               // un octet par héros : FFh en jeu
const OCTET_468B = 0x468b;                 // rôle non relevé, 80h au lancement
const NUMERO_QUETE = 0x3f92;
const DERNIERE_QUETE = 0x0e;               // quêtes 0 à 14
const FIN_DU_JEU = 0x3fe7;
const SEGMENT_ECRAN = 0x5e23;
const FICHIER_QUESTB = { vga: 0xace1, ega: 0xacec };   // écran de la victoire finale
const MESSAGE_DISQUETTE_3 = 0x252;
const COULEUR_TEXTE = 0x3750;
const TEXTE_TRANSPARENT = 0x3759;
const COULEUR_VICTOIRE = 0x11;
const TEXTES_VICTOIRE = [0xa5c4, 0xa7c2];  // deux pages, chacune jusqu'à un clic
const MODE_VGA = 8;
const SHIELDS = {
  fichier: 0xe13, boucliers: 0xe1f, nombre: 0x1d,    // « shields.ega », adresses des 29 images
  destination: 0x2890, taille: 0x30, octet962: 0x962,
  textes: { titre: 0x960, question: 0x998, erreur: 0x9f6 },
};
const MODE_EGA_SHIELDS = 6;
const MODE_TANDY = 4;
const BOUCLIER_TIRE = 0x37ed;              // ligne_carte, servant ici à garder le bouclier tiré
const SEGMENT_SOURCE = 0x374e;
const ESPACE = 0x20;
// Ordre des tours : les 4 héros, puis Sir Ragnar (2e quête) avec la commande du joueur 1.
const TOURS = [
  { sprite: 0x4bc6, fiche: 0x4663, joueur: 0 }, { sprite: 0x4bdd, fiche: 0x467d, joueur: 1 },
  { sprite: 0x4bf4, fiche: 0x4697, joueur: 2 }, { sprite: 0x4c0b, fiche: 0x46b1, joueur: 3 },
  { sprite: 0x4cf1, fiche: 0x46cb, joueur: 0 },
];
// Graphismes chargés après les textes : fichiers décompressés (nom, segment de destination), puis
// FURN, gardé compressé dans seg_furn_brut (version VGA à 0x50E2, version EGA et Tandy à 0x518B).
const GRAPHISMES = {
  0x50e2: { decompresses: [[0x5e59, 'odds'], [0x5e40, 'monsters'], [0x5e6f, 'graphics']], furn: 0x5e7c },
  0x518b: { decompresses: [[0x5ef5, 'odds'], [0x5edc, 'monsters'], [0x5f0b, 'graphics']], furn: 0x5f18 },
};
// Blocs réservés au lancement, dans l'ordre : variable qui reçoit le segment, taille en
// paragraphes de 16 octets (version VGA à 0x4E19, version EGA et Tandy à 0x4E8F).
const SEGMENTS = {
  ecran: 0x5e23, shopsp: 0x5e25, odds: 0x5e2d, annexe: 0x5e27, monsters: 0x5e29,
  graphics: 0x5e2b, furnBrut: 0x5e2f, quete: 0x5e31, furn: 0x5e35,
};
const BLOCS = {
  0x4e19: [['ecran', 0x59d], ['shopsp', 0xe00], ['odds', 0x656], ['annexe', 0xef4], ['monsters', 0xcfa],
    ['graphics', 0xc30], ['furnBrut', 0x465], ['quete', 0x83], ['furn', 0xfa0]],
  0x4e8f: [['ecran', 0x426], ['shopsp', 0x700], ['odds', 0x32b], ['annexe', 0x8ca], ['monsters', 0x67e],
    ['graphics', 0x618], ['furnBrut', 0x465], ['quete', 0x83], ['furn', 0xa00]],
};

export class Demarrage extends Module {
  // ecran_shields (0x0000) : protection contre la copie, plus appelée. L'écran SHIELDS (en EGA ;
  // le mode VGA passe en EGA le temps de l'écran) montre un bouclier tiré au hasard parmi 29,
  // jusqu'à ce que le joueur appuie sur Espace, puis demande son numéro. erreur_fichier vaut 0 si
  // le nombre saisi moins 2 est le rang du bouclier, FFFFh sinon (avec un message et une touche).
  *ecranShields() {
    const d = this.donnees;
    const m = this.machine;
    m.push(d.mot(MODE_VIDEO));
    this.compter(3);
    if (d.mot(MODE_VIDEO) === MODE_VGA) {
      d.ecrireMot(MODE_VIDEO, MODE_EGA_SHIELDS);
      this.compter(2);
      yield* this.appeler(QUEST.mode_ega);
      d.ecrireOctet(TEXTE_TRANSPARENT, 0);
      this.compter(1);
    } else yield* this.sautPris();
    this.compter(2);
    if (d.mot(MODE_VIDEO) === MODE_TANDY) {
      d.ecrireOctet(SHIELDS.octet962, 0x0c);
      this.compter(1);
    } else yield* this.sautPris();
    this.compter(1);
    yield* this.appeler(QUEST.efface_tampon);
    this.compter(1);
    yield* this.appeler(QUEST.affiche_tampon);
    const tampon = (m.L + SEGMENT_TAMPON) & 0xffff;
    this.chargerParametres(SHIELDS.fichier, tampon);
    this.compter(5);
    yield* this.appeler(QUEST.charge_fichier);
    m.es = d.mot(SEGMENTS.annexe);
    m.ds = tampon;
    this.compter(8);
    yield* this.appeler(QUEST.lz_decompresse, { ax: tampon, si: 0, di: 0, cx: 0xffff });
    m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
    this.compter(5);
    yield* this.appeler(QUEST.efface_tampon);
    this.compter(2);
    yield* this.appeler(QUEST.affiche_texte, { bp: SHIELDS.textes.titre });
    for (;;) {
      this.compter(2);
      yield* this.appeler(QUEST.hasard, { bx: (m.bx & 0xff00) | SHIELDS.nombre });
      const bouclier = (m.ax - 1) & 0xff;
      m.ax = bouclier;
      d.ecrireMot(BOUCLIER_TIRE, bouclier);
      m.bx = d.mot(SHIELDS.boucliers + 2 * bouclier);
      m.si = m.bx;
      m.di = SHIELDS.destination;
      m.ax = d.mot(SEGMENTS.annexe);
      d.ecrireMot(SEGMENT_SOURCE, m.ax);
      m.es = tampon;
      m.bp = SHIELDS.taille;
      m.cx = SHIELDS.taille;
      const ds = m.ds;
      m.push(ds);
      this.compter(18);
      yield* this.appeler(QUEST.copie_image);
      m.ds = m.pop();
      this.compter(2);
      yield* this.appeler(QUEST.affiche_tampon);
      this.compter(1);
      yield* this.appeler(QUEST.touche_enfoncee);
      this.compter(2);
      if ((m.ax & 0xff) === ESPACE) {
        yield* this.sautPris();
        break;
      }
      this.compter(4);
      yield* this.appeler(QUEST.restaure_rect, { di: SHIELDS.destination, bp: SHIELDS.taille, cx: SHIELDS.taille });
      this.compter(1);
      yield* this.sautPris();
    }
    this.compter(2);
    yield* this.appeler(QUEST.affiche_texte, { bp: SHIELDS.textes.question });
    this.compter(1);
    yield* this.appeler(QUEST.affiche_tampon);
    this.compter(1);
    yield* this.appeler(QUEST.saisie_nombre);
    m.ax = (m.ax - 2) & 0xffff;
    this.compter(3);
    if (m.ax === d.mot(BOUCLIER_TIRE)) {
      yield* this.sautPris();
      d.ecrireMot(ERREUR_FICHIER, 0);
      this.compter(1);
    } else {
      d.ecrireMot(ERREUR_FICHIER, 0xffff);
      this.compter(3);
      yield* this.appeler(QUEST.affiche_texte, { bp: SHIELDS.textes.erreur });
      this.compter(1);
      yield* this.appeler(QUEST.affiche_tampon);
      this.compter(1);
      yield* this.appeler(QUEST.attend_touche);
      this.compter(1);
      yield* this.sautPris();
    }
    d.ecrireMot(MODE_VIDEO, m.pop());
    this.compter(3);
    if (d.mot(MODE_VIDEO) === MODE_VGA) {
      this.compter(1);
      yield* this.appeler(QUEST.mode_vga);
    } else yield* this.sautPris();
    this.compter(1);
    return undefined;
  }

  // demarrage (0x00ED) : point d'entrée. La mémoire du programme est réduite à ce qu'il occupe,
  // le clavier du jeu installé, la configuration lue et le jeu initialisé ; un échec renvoie au
  // DOS. Puis la boucle du menu titre : une quête par tour ; après la quinzième, si le jeu est
  // fini, l'écran QUESTB et ses deux pages de texte. Échap au menu ou en jeu : sortie. Les trois
  // nop à 0x0121 remplacent l'appel à ecran_shields (protection contre la copie retirée) ; le
  // test qui suit n'a plus d'effet.
  *demarrer() {
    const d = this.donnees;
    const m = this.machine;
    m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
    m.bx = (m.ss - m.es + PILE_EN_PLUS) & 0xffff;
    m.ax = (0x4a << 8) | (m.es & 0xff);
    this.compter(10);
    yield* this.interrompre(0x21);
    this.compter(1);
    if (m.cf) {
      yield* this.sautPris();
      return yield* this.demarrageRate();
    }
    this.compter(1);
    yield* this.appeler(QUEST.clavier_installe);
    this.compter(1);
    yield* this.appeler(QUEST.lit_configuration);
    this.compter(1);
    if (m.cf) {
      this.compter(1);
      return this.sauter(QUITTE_ERREUR);
    }
    yield* this.sautPris();
    this.compter(1);
    yield* this.appeler(QUEST.initialise_jeu);
    this.compter(1);
    if (m.cf) return yield* this.demarrageRate();
    yield* this.sautPris();
    this.compter(5);
    yield* this.sautPris();
    this.compter(1);
    yield* this.appeler(QUEST.efface_tampon);
    this.compter(1);
    yield* this.appeler(QUEST.affiche_tampon);
    this.compter(1);
    yield* this.appeler(QUEST.init_sprites_icones);
    for (const [numero, valeur] of [0xff, 0, 0, 0].entries()) d.ecrireOctet(HEROS_EN_JEU + numero, valeur);
    d.ecrireOctet(OCTET_468B, 0x80);
    this.compter(5);
    for (;;) {
      d.ecrireOctet(SANS_SPRITES, 1);
      this.compter(2);
      yield* this.appeler(QUEST.menu_titre);
      this.compter(2);
      if (d.octet(COMMANDES) & ECHAP) {
        this.compter(1);
        return this.sauter(QUITTE);
      }
      yield* this.sautPris();
      this.compter(1);
      yield* this.appeler(QUEST.charge_ecran_plateau);
      d.ecrireOctet(SANS_SPRITES, 0);
      this.compter(2);
      yield* this.appeler(QUEST.partie);
      this.compter(2);
      if (d.octet(COMMANDES) & ECHAP) {
        this.compter(1);
        return this.sauter(QUITTE);
      }
      yield* this.sautPris();
      this.compter(2);
      if (d.octet(NUMERO_QUETE) <= DERNIERE_QUETE) {
        yield* this.sautPris();
        continue;
      }
      this.compter(2);
      if (d.octet(FIN_DU_JEU) === 0) {
        yield* this.sautPris();
        continue;
      }
      yield* this.ecranVictoire();
    }
  }

  // Fin de demarrage : l'écran QUESTB (gardé compressé dans seg_ecran, décompressé dans le tampon
  // par fond_vers_tampon), avec ses deux pages de texte.
  *ecranVictoire() {
    const d = this.donnees;
    const vga = d.mot(MODE_VIDEO) === MODE_VGA;
    this.compter(2);
    if (!vga) yield* this.sautPris();
    yield* this.jeu.ecrans.chargerCompte(vga ? FICHIER_QUESTB.vga : FICHIER_QUESTB.ega, d.mot(SEGMENT_ECRAN), MESSAGE_DISQUETTE_3);
    if (vga) {
      this.compter(1);
      yield* this.sautPris();
    }
    for (const [page, texte] of TEXTES_VICTOIRE.entries()) {
      this.compter(1);
      yield* this.appeler(QUEST.fond_vers_tampon);
      if (page === 0) {
        d.ecrireOctet(COULEUR_TEXTE, COULEUR_VICTOIRE);
        d.ecrireOctet(TEXTE_TRANSPARENT, 1);
      }
      this.compter(page === 0 ? 4 : 2);
      yield* this.appeler(QUEST.affiche_texte, { bp: texte });
      this.compter(1);
      yield* this.appeler(QUEST.affiche_tampon);
      this.compter(1);
      yield* this.appeler(QUEST.attend_clic);
    }
    this.compter(1);
    yield* this.sautPris();
  }

  // Démarrage raté (mémoire, fichiers ou pilote) : clavier rendu, message DOS, retour au DOS.
  *demarrageRate() {
    const m = this.machine;
    this.compter(1);
    yield* this.appeler(QUEST.clavier_retire);
    m.dx = MESSAGE_DEMARRAGE_RATE;
    m.ax = (DOS.affiche << 8) | (m.ax & 0xff);
    this.compter(3);
    yield* this.interrompre(0x21);
    this.compter(1);
    return this.sauter(QUITTE_ERREUR);
  }

  // partie (0x0246) : une quête. Le panneau devient la zone cliquable, les héros sont posés, puis
  // les tours s'enchaînent : chaque héros (et Sir Ragnar), puis Morcar, tant que la quête continue.
  // Échap pendant le tour de Morcar ramène au menu titre par un saut, sans dépiler l'adresse de
  // retour de partie : voir bogues-reecriture.md.
  *partie() {
    const d = this.donnees;
    const m = this.machine;
    d.ecrireMot(ZONES_ACTIVES, ZONES_PANNEAU);
    d.ecrireOctet(SANS_SPRITES, 0);
    this.compter(3);
    yield* this.appeler(QUEST.fond_vers_tampon);
    this.compter(1);
    yield* this.appeler(QUEST.init_sprites_icones);
    this.compter(1);
    yield* this.appeler(QUEST.prepare_heros);
    for (;;) {
      for (const [numero, { sprite, fiche, joueur }] of TOURS.entries()) {
        this.compter(5);
        yield* this.appeler(QUEST.tour_personnage, {
          dx: sprite, bx: fiche, ax: (d.octet(COMMANDES_JOUEURS + joueur) << 8) | numero,
        });
      }
      this.compter(1);
      yield* this.appeler(QUEST.quete_continue);
      this.compter(2);
      if ((m.ax & 0xff) === 0) {
        this.compter(1);
        return undefined;
      }
      yield* this.sautPris();
      this.compter(1);
      yield* this.appeler(QUEST.tour_morcar);
      this.compter(2);
      if (d.octet(COMMANDES) & ECHAP) {
        this.compter(1);
        return this.sauter(MENU_TITRE);
      }
      yield* this.sautPris();
      this.compter(1);
      yield* this.sautPris();
    }
  }

  // alloue_memoire (0x4E10) : réserve auprès de DOS les blocs des images et des fichiers du jeu,
  // plus petits en EGA. Au premier refus, retour avec CF mis (le jeu s'arrête) ; les blocs déjà
  // obtenus restent réservés.
  *allouerMemoire() {
    const d = this.donnees;
    const m = this.machine;
    m.bx = (SAUTS_MEMOIRE + d.mot(MODE_VIDEO)) & 0xffff;
    const version = d.mot(m.bx);
    this.compter(3);
    const blocs = BLOCS[version];
    if (!blocs) return this.sauter(version);
    yield* this.sautPris();
    let avant = 3;                             // mov bx, mov ah, int ; puis, à chaque bloc, mov [segment], ax
    for (const [nom, paragraphes] of blocs) {
      m.bx = paragraphes;
      m.ax = (DOS.alloue << 8) | (m.ax & 0xff);
      this.compter(avant);
      yield* this.interrompre(0x21);
      this.compter(1);
      if (m.cf) {
        this.compter(1);
        return undefined;
      }
      yield* this.sautPris();
      d.ecrireMot(SEGMENTS[nom], m.ax);
      avant = 4;
    }
    this.compter(2);
    return undefined;
  }

  // lit_configuration (0x30F6) : QUEST.CFG en DS:3190. S'il manque, retour en mode texte et un
  // message DOS. Puis la souris : présente si le vecteur de l'int 33h est posé et que le pilote
  // répond. Un joueur à la souris sans souris : message DOS. Dans ces deux cas, le clavier du jeu
  // est retiré et CF mis (le jeu s'arrête). Sinon, le premier joueur au joystick le fait étalonner.
  *lireConfiguration() {
    const d = this.donnees;
    const m = this.machine;
    this.compter(1);
    yield* this.appeler(QUEST.installe_erreur_disque);
    d.ecrireMot(FICHIER_NOM, NOM_CONFIGURATION);
    d.ecrireMot(FICHIER.offset, CONFIGURATION);
    m.ax = (m.L + SEGMENT_DONNEES) & 0xffff;
    d.ecrireMot(FICHIER.segment, m.ax);
    this.compter(5);
    yield* this.appeler(QUEST.charge_fichier);
    this.compter(2);
    if (d.mot(ERREUR_FICHIER) === FICHIER_ABSENT) {
      yield* this.sautPris();
      m.ax = MODE_TEXTE;
      this.compter(3);
      yield* this.interrompre(0x10);
      return yield* this.arreter(MESSAGE_SANS_CONFIGURATION, 3);
    }
    this.compter(1);
    yield* this.sautPris();
    m.ax = (DOS.vecteur << 8) | 0x33;
    this.compter(2);
    yield* this.interrompre(0x21);
    m.ax = m.es | m.bx;
    d.ecrireMot(SOURIS_PRESENTE, m.ax);
    this.compter(4);
    if (m.ax === 0) yield* this.sautPris();
    else {
      m.ax = 0;
      this.compter(2);
      yield* this.interrompre(0x33);
      d.ecrireMot(SOURIS_PRESENTE, m.ax);
      this.compter(2);
    }
    m.cx = JOUEURS;
    m.bx = COMMANDES_JOUEURS;
    this.compter(2);
    for (;;) {
      this.compter(2);
      if (d.octet(m.bx) !== COMMANDE.souris) yield* this.sautPris();
      else {
        this.compter(2);
        if (d.mot(SOURIS_PRESENTE) === 0) {
          yield* this.sautPris();
          return yield* this.arreter(MESSAGE_SANS_SOURIS, 3);
        }
      }
      m.bx = (m.bx + 1) & 0xffff;
      m.cx = (m.cx - 1) & 0xffff;
      this.compter(2);
      if (m.cx === 0) break;
      yield* this.sautPris();
    }
    m.cx = JOUEURS;
    m.bx = COMMANDES_JOUEURS;
    this.compter(2);
    for (;;) {
      this.compter(2);
      if (d.octet(m.bx) === COMMANDE.joystick) {
        yield* this.sautPris();
        this.compter(1);
        yield* this.appeler(QUEST.etalonne_joystick);
        break;
      }
      m.bx = (m.bx + 1) & 0xffff;
      m.cx = (m.cx - 1) & 0xffff;
      this.compter(2);
      if (m.cx === 0) break;
      yield* this.sautPris();
    }
    m.cf = 0;
    this.compter(2);
    return undefined;
  }

  // Fin en erreur de lit_configuration : le message DOS, le clavier du jeu retiré, CF mis.
  // `avant` : instructions du bloc du message.
  *arreter(message, avant) {
    const m = this.machine;
    m.dx = message;
    m.ax = (DOS.affiche << 8) | (m.ax & 0xff);
    this.compter(avant);
    yield* this.interrompre(0x21);
    if (message === MESSAGE_SANS_SOURIS) {
      this.compter(1);
      yield* this.sautPris();
    }
    this.compter(1);
    yield* this.appeler(QUEST.clavier_retire);
    m.cf = 1;
    this.compter(2);
    return undefined;
  }

  // charge_donnees (0x5070) : vérifie la disquette (ENGLISH.BIN, ouvert puis refermé, quelle que
  // soit la langue ; s'il manque, un message DOS et une touche, sans fin), puis les textes de la
  // langue choisie, décompressés en DS:5FC1, et les graphismes du mode vidéo. Les erreurs de
  // lecture de ces fichiers ne sont pas testées. Le clavier du jeu reste retiré au retour.
  *chargerDonnees() {
    const d = this.donnees;
    const m = this.machine;
    const tampon = (m.L + SEGMENT_TAMPON) & 0xffff;
    d.ecrireMot(FICHIER_NOM, NOM_ANGLAIS);
    this.compter(2);
    yield* this.appeler(QUEST.clavier_retire);
    for (;;) {
      d.ecrireMot(ERREUR_FICHIER, 0);
      this.compter(2);
      yield* this.appeler(QUEST.fichier_ouvre);
      this.compter(2);
      if (d.mot(ERREUR_FICHIER) === 0) {
        this.compter(1);
        yield* this.sautPris();
        break;
      }
      yield* this.sautPris();
      m.dx = MESSAGE_DISQUETTE_1;
      m.ax = (DOS.affiche << 8) | (m.ax & 0xff);
      this.compter(3);
      yield* this.interrompre(0x21);
      m.ax &= 0xff;
      this.compter(2);
      yield* this.interrompre(0x16);
      this.compter(1);
      yield* this.sautPris();
    }
    this.compter(1);
    yield* this.appeler(QUEST.fichier_ferme);
    m.bx = d.mot(FICHIERS_LANGUES + 2 * d.octet(LANGUE));
    this.chargerParametres(m.bx, tampon);
    this.compter(10);
    yield* this.appeler(QUEST.charge_fichier);
    m.es = (m.L + SEGMENT_DONNEES) & 0xffff;
    m.ds = tampon;
    this.compter(8);
    yield* this.appeler(QUEST.lz_decompresse, { ax: tampon, si: 0, di: TEXTES, cx: 0xffff });
    m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
    m.bx = (SAUTS_DONNEES + d.mot(MODE_VIDEO)) & 0xffff;
    const version = d.mot(m.bx);
    this.compter(7);
    const graphismes = GRAPHISMES[version];
    if (!graphismes) return this.sauter(version);
    yield* this.sautPris();
    let avant = 5;                             // nom, offset, segment, puis l'appel
    for (const [nom, segment] of graphismes.decompresses) {
      this.chargerParametres(nom, tampon);
      this.compter(avant);
      yield* this.appeler(QUEST.charge_fichier);
      m.es = d.mot(SEGMENTS[segment]);
      m.ds = tampon;
      this.compter(8);
      yield* this.appeler(QUEST.lz_decompresse, { ax: tampon, si: 0, di: 0, cx: 0xffff });
      m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
      avant = 9;                               // DS rendu (4), puis le fichier suivant (5)
    }
    this.chargerParametres(graphismes.furn, d.mot(SEGMENTS.furnBrut));
    this.compter(avant);
    yield* this.appeler(QUEST.charge_fichier);
    this.compter(1);
    return undefined;
  }

  // Le fichier `nom` à lire au début du segment `segment` (AX garde le segment, comme l'original).
  chargerParametres(nom, segment) {
    const d = this.donnees;
    d.ecrireMot(FICHIER_NOM, nom);
    d.ecrireMot(FICHIER.offset, 0);
    this.machine.ax = segment;
    d.ecrireMot(FICHIER.segment, segment);
  }

  // initialise_jeu (0x5F82) : la graine du hasard prend l'heure DOS (DX : secondes et centièmes),
  // le texte s'écrit dans le tampon, le curseur prend son image ordinaire ; puis la mémoire, les
  // données du jeu, la vérification de la disquette (BEEPER.DRV ; s'il manque, un message DOS et
  // une touche, sans fin), le pilote de son et le mode vidéo. CF mis au retour si la mémoire ou le
  // pilote manquent. BEEPER.DRV reste ouvert : voir bogues-reecriture.md.
  *initialiserJeu() {
    const d = this.donnees;
    const m = this.machine;
    m.df = 0;
    this.compter(2);
    yield* this.appeler(QUEST.lit_ports_video);
    this.compter(1);
    yield* this.appeler(QUEST.souris_position);
    m.ax = (DOS.heure << 8) | (m.ax & 0xff);
    this.compter(2);
    yield* this.interrompre(0x21);
    d.ecrireMot(GRAINE, m.dx);
    m.ax = (m.L + SEGMENT_TAMPON) & 0xffff;
    d.ecrireMot(TEXTE_SEGMENT, m.ax);
    m.si = SPRITE_CURSEUR;
    d.ecrireMot(SPRITE_CURSEUR + 0x0c, CURSEUR_ORDINAIRE);
    this.compter(6);
    yield* this.appeler(QUEST.alloue_memoire);
    this.compter(1);
    if (m.cf) {
      this.compter(1);
      return undefined;
    }
    yield* this.sautPris();
    this.compter(1);
    yield* this.appeler(QUEST.charge_donnees);
    d.ecrireMot(FICHIER_NOM, NOM_BEEPER);
    this.compter(2);
    yield* this.appeler(QUEST.clavier_retire);
    for (;;) {
      d.ecrireMot(ERREUR_FICHIER, 0);
      this.compter(2);
      yield* this.appeler(QUEST.fichier_ouvre);
      this.compter(2);
      if (d.mot(ERREUR_FICHIER) !== FICHIER_ABSENT) {
        this.compter(1);
        yield* this.sautPris();
        break;
      }
      yield* this.sautPris();
      m.dx = MESSAGE_DISQUETTE;
      m.ax = (DOS.affiche << 8) | (m.ax & 0xff);
      this.compter(3);
      yield* this.interrompre(0x21);
      m.ax &= 0xff;
      this.compter(2);
      yield* this.interrompre(0x16);
      this.compter(1);
      yield* this.sautPris();
    }
    this.compter(1);
    yield* this.appeler(QUEST.son_charge_pilote);
    this.compter(1);
    if (m.cf) {
      this.compter(1);
      return undefined;
    }
    yield* this.sautPris();
    this.compter(1);
    yield* this.appeler(QUEST.son_prepare);
    m.bx = (SAUTS_MODE + d.mot(MODE_VIDEO)) & 0xffff;
    this.compter(3);
    return this.sauter(d.mot(m.bx));
  }
}
