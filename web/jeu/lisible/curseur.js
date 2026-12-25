// Curseur de la souris (socle de QUEST.EXE). Le curseur est un sprite (DS:47E5, 16 × 16) dessiné
// dans le tampon ; avant de redessiner, le jeu remet le fond sous lui depuis la copie (FURN).
// Les commandes (souris, clavier, joystick) sont lues par lit_commandes, qui reste générée.

import { Module, QUEST } from './module.js';

const SPRITE_CURSEUR = 0x47e5;
const COMMANDES = 0x3992;
const CURSEUR = { x: 0x3993, y: 0x3995 };
const CURSEUR_MEMORISE = 0x47e7;           // x, puis y : position lue par les zones cliquables
const SEGMENT_DONNEES = 0x97c;             // relatif au chargement
const SEGMENT_TAMPON = 0x1463;
const SEGMENT_ODDS = 0x5e2d;
const SEGMENT_SOURCE = 0x374e;
const MODE_VIDEO = 0x3190;
const MODE_VGA = 8;
const CURSEUR_ADRESSE = 0x3997;
const IMAGE_CURSEUR = 0x46e5;              // l'image rognée, recopiée pour copie_image
const TAILLE = 16;
const X_MAX_AUTRES_MODES = 0x12f;
const ECRAN = { largeur: 320, hauteur: 200 };
const SAUTS_CURSEUR = 0x3f0c;
const CURSEUR_VGA = 0x5ee1;
// efface_sprite : coin, largeur, hauteur, push si et call, en plus du test (coût de l'étape).
const INSTRUCTIONS_AVANT_RESTAURE = 8;
// curseur_dessine, bloc par bloc : la routine est appelée à chaque image, son coût doit tomber
// juste, et elle rend la main aux mêmes sauts que le code généré.
const INSTRUCTIONS = {
  debut: 5,              // mov si, 2 tailles, cmp mode, je
  test: 2,               // cmp, saut
  bord: 4,               // mov ax, sub, or, saut
  preparation: 25,       // adresse, push ds, push si, tailles, segments, source, jmp [bx]
  segmentImage: 4,       // DS = ODDS&SOD
  ligne: 6,              // push cx, mov cx, rep movsb (+ un par octet), pop cx, add si, loop
  fin: 17,               // pop si, pop ds, ES, segment_source, taille, position, cmp, jne, jmp
};

export class Curseur extends Module {
  // curseur_efface (0x5DD7) : le fond sous le curseur, s'il a une taille, revient dans le tampon.
  effacer() {
    const d = this.donnees;
    const m = this.machine;
    m.si = SPRITE_CURSEUR;
    if (d.octet(m.si + 7) === 0 || d.octet(m.si + 6) === 0) return undefined;
    return this.sauter(QUEST.restaure_rect, this.rectangleSprite(m.si));
  }

  // efface_sprite (0x5DF8) : code mort. Le fond sous le sprite SI revient dans le tampon, sauf si
  // l'image du sprite est dans le segment des données.
  *effacerSprite() {
    const d = this.donnees;
    const m = this.machine;
    const sprite = m.si;
    m.bx = (m.L + SEGMENT_DONNEES) & 0xffff;
    if (d.mot(sprite + 8) === m.bx) return;
    this.compter(INSTRUCTIONS_AVANT_RESTAURE);
    yield* this.appeler(QUEST.restaure_rect, this.rectangleSprite(sprite));
    m.si = sprite;
  }

  // Coin (+0x10), largeur (+6) et hauteur (+7) du sprite, pour restaure_rect.
  rectangleSprite(sprite) {
    const d = this.donnees;
    return { di: d.mot(sprite + 0x10), bp: d.octet(sprite + 6), cx: d.octet(sprite + 7) };
  }

  // curseur_dessine (0x5E14) : le curseur (16 × 16, rogné au bord droit et en bas de l'écran) en
  // curseur_x, curseur_y. Son image (ODDS&SOD) est recopiée en DS:46E5, puis dessinée dans le
  // tampon par copie_image. Hors VGA, x est limité à 303 ; la recopie suit alors la version du
  // mode (code généré).
  *dessiner() {
    const d = this.donnees;
    const m = this.machine;
    const sprite = SPRITE_CURSEUR;
    m.si = sprite;
    d.ecrireOctet(sprite + 6, TAILLE);
    d.ecrireOctet(sprite + 7, TAILLE);
    this.compter(INSTRUCTIONS.debut);
    if (d.mot(MODE_VIDEO) === MODE_VGA) {
      yield* this.sautPris();
    } else {
      this.compter(INSTRUCTIONS.test);
      if (d.mot(CURSEUR.x) >= X_MAX_AUTRES_MODES) {
        this.compter(1);
        d.ecrireMot(CURSEUR.x, X_MAX_AUTRES_MODES);
      } else {
        yield* this.sautPris();
      }
    }
    const x = d.mot(CURSEUR.x);
    const y = d.mot(CURSEUR.y);
    // Seul l'octet bas est testé pour la hauteur ; le mot entier pour la largeur.
    this.compter(INSTRUCTIONS.bord);
    m.ax = (ECRAN.hauteur - y) & 0xffff;
    if ((m.ax & 0xff) === 0) { this.compter(1); return undefined; }
    yield* this.sautPris();
    this.compter(INSTRUCTIONS.test);
    if (m.ax < TAILLE) { this.compter(1); d.ecrireOctet(sprite + 7, m.ax & 0xff); } else yield* this.sautPris();
    this.compter(INSTRUCTIONS.bord);
    m.ax = (ECRAN.largeur - x) & 0xffff;
    if (m.ax === 0) { this.compter(1); return undefined; }
    yield* this.sautPris();
    this.compter(INSTRUCTIONS.test);
    if (m.ax <= TAILLE) { this.compter(1); d.ecrireOctet(sprite + 6, m.ax & 0xff); } else yield* this.sautPris();

    const adresse = (y * ECRAN.largeur + x) & 0xffff;
    d.ecrireMot(CURSEUR_ADRESSE, adresse);
    d.ecrireMot(sprite + 0x10, adresse);
    const largeur = d.octet(sprite + 6);
    const hauteur = d.octet(sprite + 7);
    const donnees = (m.L + SEGMENT_DONNEES) & 0xffff;
    const segmentImage = d.mot(SEGMENT_ODDS);
    let source = d.mot(sprite + 0x0c);
    m.ax = adresse;
    this.compter(INSTRUCTIONS.preparation);
    const version = this.versionMode(SAUTS_CURSEUR);
    if (version !== CURSEUR_VGA) {
      m.push(m.ds);
      m.push(sprite);
      m.es = donnees;
      return this.sauter(version, { cx: hauteur, dx: largeur, si: source, di: IMAGE_CURSEUR, bp: TAILLE - largeur });
    }
    yield* this.sautPris();
    this.compter(INSTRUCTIONS.segmentImage);
    let destination = IMAGE_CURSEUR;
    for (let ligne = 0; ligne < hauteur; ligne++) {
      for (let colonne = 0; colonne < largeur; colonne++) {
        m.wb(donnees, destination, m.rb(segmentImage, (source + colonne) & 0xffff));
        destination = (destination + 1) & 0xffff;
      }
      source = (source + TAILLE) & 0xffff;
      this.compter(INSTRUCTIONS.ligne + largeur);
      if (ligne < hauteur - 1) yield* this.sautPris();
    }
    m.es = (m.L + SEGMENT_TAMPON) & 0xffff;
    m.ax = donnees;
    d.ecrireMot(SEGMENT_SOURCE, donnees);
    this.compter(INSTRUCTIONS.fin);
    return this.sauter(QUEST.copie_image, {
      bx: m.bx, dx: largeur, cx: hauteur, bp: largeur, di: adresse, si: IMAGE_CURSEUR,
    });
  }

  // Adresse de la version du mode vidéo courant dans la table (BX la pointe, comme l'original).
  versionMode(table) {
    const m = this.machine;
    m.bx = (table + this.donnees.mot(MODE_VIDEO)) & 0xffff;
    return this.donnees.mot(m.bx);
  }

  // lit_commandes_al (0x63E5) : commandes remises à 0, lues (lit_commandes), rendues dans AL.
  *lireCommandes() {
    const d = this.donnees;
    const m = this.machine;
    d.ecrireOctet(COMMANDES, 0);
    yield* this.appeler(QUEST.lit_commandes);
    m.ax = (m.ax & 0xff00) | d.octet(COMMANDES);
  }

  // curseur_memorise (0x63FC) : les commandes lues, la position du curseur est notée en DS:47E7.
  *memoriser() {
    const d = this.donnees;
    const m = this.machine;
    yield* this.lireCommandes();
    m.bx = CURSEUR_MEMORISE;
    d.ecrireMot(CURSEUR_MEMORISE, d.mot(CURSEUR.x));
    m.ax = d.mot(CURSEUR.y);
    d.ecrireMot(CURSEUR_MEMORISE + 2, m.ax);
  }
}
