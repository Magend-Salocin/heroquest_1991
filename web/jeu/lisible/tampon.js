// Tampon de l'écran (socle de QUEST.EXE). Le jeu dessine dans un tampon (segment 1463h, relatif au
// chargement), envoyé ensuite à l'écran par affiche_tampon. Les routines qui dépendent du mode
// vidéo sautent par une table indexée par mode_video (DS:3190) : seule la version VGA (mode 8)
// est réécrite, les autres restent dans le code généré.

import { Module, QUEST, PAUSE } from './module.js';

const MODE_VIDEO = 0x3190;
const SEGMENT_TAMPON = 0x1463;
const SAUTS_EFFACE_TAMPON = 0x3f16;
const EFFACE_TAMPON_VGA = 0x6248;
const MOTS_TAMPON_VGA = 0x7d00;            // 320 × 200 octets
const SEGMENT_VGA = 0xa000;
const SEGMENT_DONNEES = 0x97c;             // relatif au chargement
const SAUTS_AFFICHE_TAMPON = 0x3f20;
const AFFICHE_TAMPON_VGA = 0x6148;
const SAUTS_RIDEAU = 0x3f52;
const SEGMENT_ECRAN_FOND = 0x5e23;         // seg_ecran : l'écran de fond compressé
const SEGMENT_FURN = 0x5e35;
const MODE_4 = 4;                          // le fond passe par FURN, puis est converti (code généré)
const FOND_MODE_4 = 0x6a5a;
const LARGEUR_ECRAN = 320;
// Rectangles recopiés depuis la copie du fond (FURN) : versions VGA, par table de sauts.
const RECTANGLE = {
  versEs: { sauts: 0x3f66, vga: 0x6265 },
  tampon: { sauts: 0x3f70, vga: 0x6313 },
  rect: { sauts: 0x3f7a, vga: 0x63c3 },
};
const SAUTS_COPIE_IMAGE = 0x3726;
const COPIE_IMAGE_VGA = 0x40ac;
const SAUTS_COPIE_OPAQUE = 0x3730;
const COPIE_OPAQUE_VGA = 0x43ea;
const SEGMENT_SOURCE = 0x374e;
const FIN_ECRAN = 0xfa00;                  // 320 × 200 : une ligne qui commence ici arrête la copie
const TRANSPARENT = 0;
const SAUTS_EFFACE_ECRAN = 0x3744;
const EFFACE_ECRAN_VGA = 0x368e;
const TEXTE_COLONNE = 0x3752;
const TEXTE_LIGNE = 0x3754;
const COULEUR_FOND = 0x3751;
const PALETTE = { vga: 0x5b23, ega: 0x5b01 };
const BIOS_VIDEO = { mode: 0, palette: 0x1012, registresPalette: 0x1002, modeVga: 0x13, modeEga: 0x0d, modeTandy: 8 };
const MODE_TANDY = 4;
const RANG_PIXEL = 0x37f9;
const ADRESSE_PLANE = 0x37fb;
const LIGNES_TANDY = 0x3a8b;               // adresse du début de chaque ligne en mémoire Tandy
const OCTETS_LIGNE_EGA = 160;              // 4 plans de 40 octets
const OCTETS_LIGNE_TANDY = 160;            // 2 pixels par octet
const RIDEAU_VGA = 0x6174;
// Rideau : 50 étapes ; à chaque étape, 4 lignes de plus (640 mots), prises 4 lignes plus haut dans
// le tampon, puis une attente active de (étapes restantes) tours de loop.
const RIDEAU = { etapes: 0x32, debut: 0xf500, motsParEtape: 0x280, recul: 0x500 };
// Instructions de l'original, bloc par bloc ; un rep compte pour une, plus un tour par unité. Le
// code généré rend la main à chaque saut pris si la tranche est épuisée : ces routines aussi
// (sautPris), d'où leur coût compté ici et non par le champ cout.
const INSTRUCTIONS = {
  effaceAvantSaut: 9, effaceVga: 3,            // ... jmp [bx] ; mov cx, rep stosw, ret
  afficheAvantSaut: 3, afficheVga: 19,         // mov bx, add, jmp [bx] ; copie et retour
  rideauAvantSaut: 3, rideauDebut: 12, rideauCopie: 9, rideauFinEtape: 2, rideauFin: 2,
  rectAvantSaut: 7, rectVga: 6, rectLigne: 7, rectFin: 5,
  rectEsAvantSaut: 3, rectEsVga: 6, rectTamponAvantSaut: 12, rectMotsVga: 3, rectMotsLigne: 9,
  imageAvantSaut: 3, imageVga: 2, imageLigne: 3,   // mov bx, add, jmp [bx] ; DS source ; mov dx, mov cx, push di
  imageLecture: 3 + 1, imageEcriture: 1, imageSuivant: 2,   // lodsb (chaîne), or, je ; mov ; inc di, loop
  imageFinLigne: 4, imageLigneSuivante: 2, imageFin: 5,    // pop di, add, cmp, je ; mov cx, loop ; retour
  opaqueLigne: 8,                                          // mov dx, mov cx, push di, rep movsb, pop di, add, mov cx, loop
};

export class Tampon extends Module {
  // efface_tampon (0x6202) : le tampon remis à 0 (en VGA, 64 000 octets).
  // adresse_ega (0x3ADC) : DI, une position d'écran VGA (y × 320 + x), devient l'adresse de l'octet
  // dans les plans EGA (y × 160 + x / 8, en DS:37FB) et le rang du pixel dans l'octet (x & 7, en
  // DS:37F9). Seul l'octet bas du rang est masqué : pour x ≥ 256, son octet haut vaut 1 (les
  // routines EGA ne servent pas en VGA). Registres et drapeaux intacts.
  adresseEga() {
    const d = this.donnees;
    const position = this.machine.di;
    const x = position % LARGEUR_ECRAN;
    const y = Math.floor(position / LARGEUR_ECRAN);
    d.ecrireMot(RANG_PIXEL, x & 0xff07);
    d.ecrireMot(ADRESSE_PLANE, (y * OCTETS_LIGNE_EGA + (x >> 3)) & 0xffff);
  }

  // adresse_tandy (0x3B17) : la même position en mémoire Tandy, deux pixels par octet : début de
  // la ligne lu dans une table, plus x / 2 ; le rang vaut 1 pour un x impair.
  adresseTandy() {
    const d = this.donnees;
    const position = this.machine.di;
    const impair = position & 1;
    d.ecrireMot(RANG_PIXEL, impair);
    const demi = position >> 1;
    const ligne = Math.floor(demi / OCTETS_LIGNE_TANDY);
    d.ecrireMot(ADRESSE_PLANE, (d.mot(LIGNES_TANDY + 2 * ligne) + demi % OCTETS_LIGNE_TANDY) & 0xffff);
    this.compter(impair ? 34 : 33);
  }

  *efface() {
    const m = this.machine;
    m.ax = 0;
    m.di = 0;
    m.es = (m.L + SEGMENT_TAMPON) & 0xffff;
    this.compter(INSTRUCTIONS.effaceAvantSaut);
    const version = this.versionMode(SAUTS_EFFACE_TAMPON);
    if (version !== EFFACE_TAMPON_VGA) return this.sauter(version);
    yield* this.sautPris();
    for (let mot = 0; mot < MOTS_TAMPON_VGA; mot++) m.ww(m.es, 2 * mot, 0);
    this.compter(INSTRUCTIONS.effaceVga + MOTS_TAMPON_VGA);
    m.cx = 0;
    m.di = 2 * MOTS_TAMPON_VGA;
    return undefined;
  }

  // affiche_tampon (0x60E4) : le tampon à l'écran (en VGA, copie des 64 000 octets en A000h).
  *afficher() {
    const m = this.machine;
    this.compter(INSTRUCTIONS.afficheAvantSaut);
    const version = this.versionMode(SAUTS_AFFICHE_TAMPON);
    if (version !== AFFICHE_TAMPON_VGA) return this.sauter(version);
    yield* this.sautPris();
    const tampon = (m.L + SEGMENT_TAMPON) & 0xffff;
    m.es = SEGMENT_VGA;
    for (let mot = 0; mot < MOTS_TAMPON_VGA; mot++) m.ww(SEGMENT_VGA, 2 * mot, m.rw(tampon, 2 * mot));
    this.compter(INSTRUCTIONS.afficheVga + MOTS_TAMPON_VGA);
    m.cx = 0;
    m.si = 2 * MOTS_TAMPON_VGA;
    m.di = 2 * MOTS_TAMPON_VGA;
    return undefined;
  }

  // affiche_tampon_rideau (0x616B) : le tampon descend sur l'écran depuis le haut, en 50 étapes.
  // L'attente entre deux étapes est une boucle vide, plus courte à chaque étape.
  *afficherRideau() {
    const m = this.machine;
    this.compter(INSTRUCTIONS.rideauAvantSaut);
    const version = this.versionMode(SAUTS_RIDEAU);
    if (version !== RIDEAU_VGA) return this.sauter(version);
    yield* this.sautPris();
    this.compter(INSTRUCTIONS.rideauDebut);
    const tampon = (m.L + SEGMENT_TAMPON) & 0xffff;
    m.es = SEGMENT_VGA;
    let source = RIDEAU.debut;
    let mots = RIDEAU.motsParEtape;
    for (let reste = RIDEAU.etapes; ; reste--) {
      for (let mot = 0; mot < mots; mot++) {
        m.ww(SEGMENT_VGA, 2 * mot, m.rw(tampon, (source + 2 * mot) & 0xffff));
      }
      m.si = (source + 2 * mots) & 0xffff;
      m.di = (2 * mots) & 0xffff;
      m.bx = reste;
      this.compter(INSTRUCTIONS.rideauCopie + mots);
      yield* this.boucleComptee(reste, 1);           // attente : loop sur place
      this.compter(INSTRUCTIONS.rideauFinEtape);      // pop cx, loop
      mots += RIDEAU.motsParEtape;
      source = (source - RIDEAU.recul) & 0xffff;
      if (reste === 1) break;
      yield* this.sautPris();
    }
    m.cx = 0;
    m.dx = mots;
    m.bp = source;
    this.compter(INSTRUCTIONS.rideauFin);
    return undefined;
  }

  // fond_vers_tampon (0x6A23) : l'écran de fond (seg_ecran) décompressé dans le tampon. En mode 4,
  // il est décompressé dans FURN puis converti (suite générée).
  *fondVersTampon() {
    const d = this.donnees;
    const m = this.machine;
    const mode4 = d.mot(MODE_VIDEO) === MODE_4;
    m.es = (m.L + SEGMENT_TAMPON) & 0xffff;
    this.compter(6);
    if (mode4) {
      m.es = d.mot(SEGMENT_FURN);
      this.compter(4);
    } else {
      yield* this.sautPris();
    }
    m.ds = d.mot(SEGMENT_ECRAN_FOND);
    this.compter(8);
    yield* this.appeler(QUEST.lz_decompresse, { di: 0, si: 0, cx: 0xffff });
    m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
    this.compter(6);
    if (d.mot(MODE_VIDEO) === MODE_4) {
      yield* this.sautPris();
      return this.sauter(FOND_MODE_4);
    }
    this.compter(1);
    return undefined;
  }

  // restaure_rect (0x6334) : recopie dans le tampon le rectangle DI (BP octets de large, CX lignes)
  // depuis la copie du fond (FURN).
  *restaurerRect() {
    const d = this.donnees;
    const m = this.machine;
    m.es = (m.L + SEGMENT_TAMPON) & 0xffff;
    this.compter(INSTRUCTIONS.rectAvantSaut);
    const version = this.versionMode(RECTANGLE.rect.sauts);
    if (version !== RECTANGLE.rect.vga) return this.sauter(version);
    yield* this.sautPris();
    this.compter(INSTRUCTIONS.rectVga);
    yield* this.copierLignes(d.mot(SEGMENT_FURN), 1, INSTRUCTIONS.rectLigne);
    return undefined;
  }

  // restaure_rect_es (0x624E) : même rectangle vers ES, que la routine ne pose pas. Bogue : en VGA,
  // la copie se fait par mots (movsw) avec BP pour nombre : deux fois la largeur demandée.
  *restaurerRectEs() {
    const d = this.donnees;
    const m = this.machine;
    this.compter(INSTRUCTIONS.rectEsAvantSaut);
    const version = this.versionMode(RECTANGLE.versEs.sauts);
    if (version !== RECTANGLE.versEs.vga) return this.sauter(version);
    yield* this.sautPris();
    m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
    this.compter(INSTRUCTIONS.rectEsVga);            // ... jmp vers la copie commune
    yield* this.sautPris();
    this.compter(INSTRUCTIONS.rectMotsVga);
    yield* this.copierLignes(d.mot(SEGMENT_FURN), 2, INSTRUCTIONS.rectMotsLigne);
    return undefined;
  }

  // restaure_rect_tampon (0x6273, étiquette de restaure_rect_es, atteinte depuis restaure_lignes) :
  // vers le tampon, depuis le segment DS de l'appelant ; même copie par mots en VGA.
  *restaurerRectTampon() {
    const m = this.machine;
    m.es = (m.L + SEGMENT_TAMPON) & 0xffff;
    const source = m.ds;
    m.dx = source;
    m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
    this.compter(INSTRUCTIONS.rectTamponAvantSaut);
    const version = this.versionMode(RECTANGLE.tampon.sauts);
    if (version !== RECTANGLE.tampon.vga) return this.sauter(version);
    yield* this.sautPris();
    this.compter(INSTRUCTIONS.rectMotsVga);
    yield* this.copierLignes(source, 2, INSTRUCTIONS.rectMotsLigne);
    return undefined;
  }

  // Adresse de la version du mode vidéo courant dans la table (BX la pointe, comme l'original).
  versionMode(table) {
    const m = this.machine;
    m.bx = (table + this.donnees.mot(MODE_VIDEO)) & 0xffff;
    return this.donnees.mot(m.bx);
  }

  // CX lignes de BP unités (1 octet ou 2) depuis `segment`:DI vers ES:DI, une ligne tous les 320
  // octets ; CX = 0 vaut 65 536 lignes (loop). DS revient au segment des données.
  *copierLignes(segment, unite, instructionsParLigne) {
    const m = this.machine;
    const largeur = m.bp;
    const lignes = m.cx === 0 ? 0x10000 : m.cx;
    let debut = m.di;
    for (let ligne = 0; ligne < lignes; ligne++) {
      for (let octet = 0; octet < unite * largeur; octet++) {
        m.wb(m.es, (debut + octet) & 0xffff, m.rb(segment, (debut + octet) & 0xffff));
      }
      m.si = (debut + unite * largeur) & 0xffff;
      debut = (debut + LARGEUR_ECRAN) & 0xffff;
      this.compter(instructionsParLigne + largeur);
      if (ligne < lignes - 1) yield* this.sautPris();
    }
    m.bx = (LARGEUR_ECRAN - largeur) & 0xffff;
    m.dx = 1;
    m.cx = 0;
    m.di = debut;
    m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
    this.compter(INSTRUCTIONS.rectFin);
  }

  // copie_image (0x3B53) : l'image SI (BP de large, CX lignes) du segment segment_source (DS:374E)
  // copiée en ES:DI, lignes de 320 octets ; l'octet 0 est transparent. La copie s'arrête quand une
  // ligne arrive exactement en FA00h, sous le bas de l'écran. BP ou CX nuls valent 65 536 (loop).
  // Appelée pour chaque image : le compte suit les blocs du code généré, et la tranche est testée
  // à chaque saut pris, en ligne (une boucle par pixel).
  *copierImageVga() {
    const d = this.donnees;
    const m = this.machine;
    this.compter(INSTRUCTIONS.imageAvantSaut);
    const version = this.versionMode(SAUTS_COPIE_IMAGE);
    if (version !== COPIE_IMAGE_VGA) return this.sauter(version);
    if (m.pas <= 0) yield PAUSE;
    m.ax = d.mot(SEGMENT_SOURCE);
    m.ds = m.ax;
    this.compter(INSTRUCTIONS.imageVga);
    for (;;) {
      m.dx = m.cx;
      m.cx = m.bp;
      const debut = m.di;
      this.compter(INSTRUCTIONS.imageLigne);
      for (;;) {
        const pixel = m.rb(m.ds, m.si);
        m.si = (m.si + 1) & 0xffff;
        m.ax = (m.ax & 0xff00) | pixel;
        this.compter(INSTRUCTIONS.imageLecture);
        if (pixel === TRANSPARENT) {
          if (m.pas <= 0) yield PAUSE;
        } else {
          m.wb(m.es, m.di, pixel);
          this.compter(INSTRUCTIONS.imageEcriture);
        }
        m.di = (m.di + 1) & 0xffff;
        m.cx = (m.cx - 1) & 0xffff;
        this.compter(INSTRUCTIONS.imageSuivant);
        if (m.cx === 0) break;
        if (m.pas <= 0) yield PAUSE;
      }
      m.di = (debut + 320) & 0xffff;
      this.compter(INSTRUCTIONS.imageFinLigne);
      if (m.di === FIN_ECRAN) {
        if (m.pas <= 0) yield PAUSE;
        break;
      }
      m.cx = (m.dx - 1) & 0xffff;
      this.compter(INSTRUCTIONS.imageLigneSuivante);
      if (m.cx === 0) break;
      if (m.pas <= 0) yield PAUSE;
    }
    m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
    this.compter(INSTRUCTIONS.imageFin);
    return undefined;
  }

  // copie_image_opaque (0x40D8) : comme copie_image, sans transparence ni arrêt en bas d'écran.
  // Pas d'appelant direct dans le jeu.
  *copierImageOpaqueVga() {
    const d = this.donnees;
    const m = this.machine;
    this.compter(INSTRUCTIONS.imageAvantSaut);
    const version = this.versionMode(SAUTS_COPIE_OPAQUE);
    if (version !== COPIE_OPAQUE_VGA) return this.sauter(version);
    if (m.pas <= 0) yield PAUSE;
    m.ax = d.mot(SEGMENT_SOURCE);
    m.ds = m.ax;
    this.compter(INSTRUCTIONS.imageVga);
    for (;;) {
      m.dx = m.cx;
      const largeur = m.bp;
      for (let i = 0; i < largeur; i++) {
        m.wb(m.es, (m.di + i) & 0xffff, m.rb(m.ds, (m.si + i) & 0xffff));
      }
      m.si = (m.si + largeur) & 0xffff;
      m.di = (m.di + 320) & 0xffff;
      m.cx = (m.dx - 1) & 0xffff;
      this.compter(INSTRUCTIONS.opaqueLigne + largeur);
      if (m.cx === 0) break;
      if (m.pas <= 0) yield PAUSE;
    }
    m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
    this.compter(INSTRUCTIONS.imageFin);
    return undefined;
  }

  // efface_ecran (0x3640) : remet la position du texte en haut à gauche et remplit l'écran de
  // couleur_fond. Les autres modes ont leur version (table DS:3744), restée générée.
  *effacerEcran() {
    const d = this.donnees;
    const m = this.machine;
    d.ecrireMot(TEXTE_COLONNE, 0);
    d.ecrireMot(TEXTE_LIGNE, 0);
    m.ax = 0;
    m.di = 0;
    m.cx = SEGMENT_DONNEES;
    m.ax = d.mot(MODE_VIDEO);
    m.bx = (SAUTS_EFFACE_ECRAN + d.mot(MODE_VIDEO)) & 0xffff;
    this.compter(10);
    const version = d.mot(m.bx);
    if (version !== EFFACE_ECRAN_VGA) return this.sauter(version);
    yield* this.sautPris();
    m.es = SEGMENT_VGA;
    const couleur = d.octet(COULEUR_FOND);
    m.ax = (couleur << 8) | couleur;
    for (let i = 0; i < 2 * MOTS_TAMPON_VGA; i++) m.wb(m.es, i, couleur);
    m.di = 2 * MOTS_TAMPON_VGA;
    m.cx = 0;
    this.compter(9 + MOTS_TAMPON_VGA);     // dont rep stosw
    return undefined;
  }

  // mode_vga (0x5FE3) : mode 13h (320 × 200, 256 couleurs), puis la palette DS:5B23.
  *passerEnVga() {
    const m = this.machine;
    m.es = (m.L + SEGMENT_DONNEES) & 0xffff;
    m.ax = BIOS_VIDEO.modeVga;
    this.compter(7);
    yield* this.interrompre(0x10);
    m.dx = PALETTE.vga;
    m.bx = 0;
    m.cx = 0xff;
    m.ax = BIOS_VIDEO.palette;
    this.compter(5);
    yield* this.interrompre(0x10);
    m.cf = 0;
    this.compter(2);
  }

  // mode_ega (0x6016) : mode 0Dh (320 × 200, 16 couleurs), registres de palette DS:5B01.
  *passerEnEga() {
    const m = this.machine;
    m.es = (m.L + SEGMENT_DONNEES) & 0xffff;
    m.ax = BIOS_VIDEO.modeEga;
    this.compter(7);
    yield* this.interrompre(0x10);
    m.ax = BIOS_VIDEO.registresPalette;
    m.dx = PALETTE.ega;
    this.compter(3);
    yield* this.interrompre(0x10);
    m.cf = 0;
    this.compter(2);
  }

  // mode_tandy (0x359E) : mode vidéo 4, int 10h mode 8 (Tandy, PCjr). Pas d'appelant direct.
  *passerEnTandy() {
    const m = this.machine;
    this.donnees.ecrireMot(MODE_VIDEO, MODE_TANDY);
    m.ax = BIOS_VIDEO.modeTandy;
    this.compter(4);
    yield* this.interrompre(0x10);
    this.compter(1);
  }

  // efface_ecran_tampon (0x602D) : l'écran (efface_ecran), puis le tampon.
  *effaceEcranEtTampon() {
    yield* this.appeler(QUEST.efface_ecran);
    return this.sauter(QUEST.efface_tampon);
  }
}
