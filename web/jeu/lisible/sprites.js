// Moteur des sprites de QUEST.EXE : 14 sprites de 23 octets (DS:4BC6), dessinés dans le tampon par
// ordre de profondeur, et animés par un script d'images. Écran : original/notes/02-ecrans.md.
//
// Un sprite : +0 état (0 libre, 1 posé, 2 animé), +1 profondeur, +2 x (mot), +4 y, +6 largeur,
// +7 hauteur, +8 segment de l'image, +0x0A position dans le script, +0x0C image, +0x10 position
// dans le tampon, +0x12 octet qui reçoit le numéro de l'image (fiche du personnage), +0x16 octet
// bas de y × 320.
//
// Les quatre premiers sprites sont ceux des héros ; sprite_libre cherche à partir du cinquième.

import { Module, QUEST } from './module.js';

const SPRITES = { premier: 0x4bc6, nombre: 14, taille: 0x17 };
const SPRITES_LIBRES = { premier: 0x4c22, nombre: 13 };   // à partir du 5e
const ORDRE_SPRITES = { premier: 0x4ab3, places: 90 };     // adresses des sprites, par profondeur
const PLACE_LIBRE = 0xffff;
const ETAT = { libre: 0, pose: 1, anime: 2 };
// Script d'animation : numéros d'image, chacun suivi d'une commande ou de l'image suivante.
const SCRIPT = { fige: 0xfc, desactive: 0xfd, saut: 0xfe, pas: 0xff };
const IMAGES_PERSONNAGES = 0x4f38;       // largeur, hauteur, position de l'image
const DECALAGE_X = 0x0c;
const SEGMENT_SOURCE = 0x374e;
const SEGMENT_TAMPON = 0x1463;           // relatif au chargement du programme
const SEGMENT_DONNEES = 0x97c;
const SEGMENT_COPIE_FOND = 0x5e35;       // seg_furn, qui garde aussi la copie du fond
const ERREUR_FICHIER = 0x37e9;           // octet réutilisé
const MODE_VIDEO = 0x3190;
const MODE_VGA = 8;
const TAILLE_TAMPON_MOTS = 0x7d00;       // 64 000 octets en VGA, moitié sinon
const MOTS_EGA = 0x4000;                 // sauve_tampon et restaure_tampon_combat, hors VGA
const MOTS_EFFACES = (0x142 - 1) >> 1;
const SEGMENT_SHOPSP = 0x5e25;
const SPRITES_SHOPSP = 10;
const ICONES = { panneau: 0x4277, taille: 12, depart: 0x41ff, tailleDepart: 10, nombre: 12 };
const SPRITE_COURANT = 0x4639;

export class Sprites extends Module {
  get segmentDonnees() { return (SEGMENT_DONNEES + this.machine.L) & 0xffff; }

  // sprite_libre (0x58DF) : SI = le premier sprite libre à partir du 5e, AX = son rang parmi ces
  // 13. Si tous sont pris, SI pointe après le dernier.
  spriteLibre() {
    const d = this.donnees;
    const m = this.machine;
    m.ax = 0;
    m.si = SPRITES_LIBRES.premier;
    for (let n = SPRITES_LIBRES.nombre; n > 0; n--) {
      m.cx = n;
      if (d.octet(m.si) === ETAT.libre) return;
      m.si = (m.si + SPRITES.taille) & 0xffff;
      m.ax++;
    }
    m.cx = 0;
  }

  // ordonne_sprites (0x5779) : range les sprites actifs dans la table d'ordre, à la place
  // 2 × profondeur, ou à celle d'avant si elle est prise, sinon à celle d'après, prise ou non.
  // Bogue : un troisième sprite de même profondeur écrase celui de la place d'après.
  ordonnerSprites() {
    const d = this.donnees;
    const m = this.machine;
    for (let n = 0; n < ORDRE_SPRITES.places; n++) d.ecrireMot(ORDRE_SPRITES.premier + 2 * n, PLACE_LIBRE);
    m.ax = PLACE_LIBRE;
    m.es = this.segmentDonnees;
    m.di = ORDRE_SPRITES.premier;
    for (let n = 0; n < SPRITES.nombre; n++) {
      const sprite = SPRITES.premier + SPRITES.taille * n;
      if (d.octet(sprite) === ETAT.libre) continue;
      let place = (2 * d.octet(sprite + 1)) & 0xff;
      if (d.mot(ORDRE_SPRITES.premier + place) !== PLACE_LIBRE) {
        place = (place - 2) & 0xffff;
        if (d.mot(ORDRE_SPRITES.premier + place) !== PLACE_LIBRE) place = (place + 4) & 0xffff;
      }
      m.bx = place;
      d.ecrireMot(ORDRE_SPRITES.premier + place, sprite);
    }
    m.si = SPRITES.premier + SPRITES.taille * SPRITES.nombre;
    m.cx = 0;
  }

  // dessine_sprites (0x57B8) : les sprites dans l'ordre de profondeur, sauf si sprites_figes.
  *dessinerSprites() {
    const d = this.donnees;
    const m = this.machine;
    if (d.spritesFiges !== 0) return;
    for (let n = 0; n < ORDRE_SPRITES.places; n++) {
      const place = ORDRE_SPRITES.premier + 2 * n;
      const sprite = d.mot(place);
      if (sprite === PLACE_LIBRE) continue;
      m.si = sprite;
      if (d.octet(sprite) !== ETAT.libre) yield* this.appeler(QUEST.dessine_sprite);
    }
    m.bx = ORDRE_SPRITES.premier + 2 * ORDRE_SPRITES.places;
    m.cx = 0;
  }

  // dessine_sprite (0x57E1) : copie l'image du sprite SI dans le tampon.
  *dessinerSprite(sprite) {
    const d = this.donnees;
    const m = this.machine;
    const segment = d.mot(sprite + 8);
    d.ecrireMot(SEGMENT_SOURCE, segment);
    d.ecrireOctet(ERREUR_FICHIER, d.octet(sprite + 0x16));
    const image = d.mot(sprite + 0x0c);
    m.es = (m.L + SEGMENT_TAMPON) & 0xffff;
    yield* this.appeler(QUEST.copie_image, {
      ax: image, bx: segment, si: image, di: d.mot(sprite + 0x10),
      bp: d.octet(sprite + 6), cx: d.octet(sprite + 7),
    });
    m.ds = this.segmentDonnees;
    m.si = sprite;
  }

  // anime_sprites (0x5814) : anime_sprite sur chaque sprite actif, sauf si sprites_figes.
  *animerSprites() {
    const d = this.donnees;
    const m = this.machine;
    if (d.spritesFiges !== 0) return;
    for (let n = 0; n < SPRITES.nombre; n++) {
      const sprite = SPRITES.premier + SPRITES.taille * n;
      m.si = sprite;
      m.cx = SPRITES.nombre - n;
      const etat = d.octet(sprite);
      m.ax = (m.ax & 0xff00) | etat;
      if (etat !== ETAT.libre) yield* this.appeler(QUEST.anime_sprite);
    }
    m.si = SPRITES.premier + SPRITES.taille * SPRITES.nombre;
    m.cx = 0;
  }

  // anime_sprite (0x5838) : AL = état du sprite SI. Un sprite animé fait un bruit de pas et prend
  // l'image suivante de son script ; la commande qui suit l'image le fige (FCh), le désactive
  // (FDh), saute ailleurs dans le script (FEh) ou le déplace de (dx, dy) (FFh). Puis sa position
  // dans le tampon est recalculée.
  *animerSprite(sprite, etat) {
    const d = this.donnees;
    const m = this.machine;
    if (etat === ETAT.anime) {
      yield* this.appeler(QUEST.son_pas);
      let script = d.mot(sprite + 0x0a);
      const image = d.octet(script);
      d.ecrireOctet(d.mot(sprite + 0x12), image);
      m.bx = (IMAGES_PERSONNAGES + 4 * image) & 0xffff;
      d.ecrireMot(sprite + 6, d.mot(m.bx));
      d.ecrireMot(sprite + 0x0c, d.mot(m.bx + 2));
      script = (script + 1) & 0xffff;
      const commande = d.octet(script);
      m.ax = (d.mot(m.bx + 2) & 0xff00) | commande;
      if (commande < SCRIPT.fige) d.ecrireMot(sprite + 0x0a, script);
      else if (commande === SCRIPT.fige) d.ecrireOctet(sprite, ETAT.pose);
      else if (commande === SCRIPT.desactive) {
        d.ecrireOctet(sprite, ETAT.libre);
        m.di = script;
        return;
      } else if (commande === SCRIPT.saut) {
        m.ax = d.mot(script + 1);
        d.ecrireMot(sprite + 0x0a, m.ax);
        script = (script + 2) & 0xffff;
      } else {
        const deplacement = d.mot(script + 1);
        m.ax = (((deplacement & 0xff) << 24) >> 24) & 0xffff;
        m.ax = (m.ax + d.mot(sprite + 2)) & 0xffff;
        d.ecrireMot(sprite + 2, m.ax);
        const y = ((deplacement >> 8) + d.octet(sprite + 4)) & 0xff;
        m.cx = (m.cx & 0xff00) | y;
        d.ecrireOctet(sprite + 4, y);
        script = (script + 3) & 0xffff;
        d.ecrireMot(sprite + 0x0a, script);
      }
      m.di = script;
    }
    const y = d.octet(sprite + 4);
    const produit = y * 320;
    m.ax = produit & 0xffff;
    m.dx = produit >>> 16;
    m.bx = (d.mot(sprite + 2) + DECALAGE_X + produit) & 0xffff;
    d.ecrireOctet(sprite + 0x16, m.ax & 0xff);
    d.ecrireMot(sprite + 0x10, m.bx);
  }

  // sauve_tampon (0x656F) : copie le tampon dans le segment DS:5E35 (la copie du fond).
  sauverTampon() {
    const d = this.donnees;
    const m = this.machine;
    const mots = d.mot(MODE_VIDEO) === MODE_VGA ? TAILLE_TAMPON_MOTS : MOTS_EGA;
    const source = ((m.L + SEGMENT_TAMPON) & 0xffff) << 4;
    const segmentCopie = d.mot(SEGMENT_COPIE_FOND);
    m.mem.copyWithin(segmentCopie << 4, source, source + 2 * mots);
    m.es = segmentCopie;
    this.finirCopie(mots);
  }

  // restaure_tampon_combat (0x6598) : l'inverse, avec la même taille que sauve_tampon (EGA :
  // 16 384 mots, contre 16 000 pour restaure_tampon).
  restaurerTamponCombat() {
    const d = this.donnees;
    const m = this.machine;
    const mots = d.mot(MODE_VIDEO) === MODE_VGA ? TAILLE_TAMPON_MOTS : MOTS_EGA;
    const source = d.mot(SEGMENT_COPIE_FOND) << 4;
    m.mem.copyWithin(((m.L + SEGMENT_TAMPON) & 0xffff) << 4, source, source + 2 * mots);
    m.es = (m.L + SEGMENT_TAMPON) & 0xffff;
    this.finirCopie(mots);
  }

  finirCopie(mots) {
    const m = this.machine;
    m.si = (2 * mots) & 0xffff;
    m.di = (2 * mots) & 0xffff;
    m.cx = 0;
  }

  // init_sprites_icones (0x65C1) : sprites vidés (les 10 premiers prêts pour SHOPSP, 24 × 40) et
  // icônes du panneau remises à leur état de départ (DS:41FF). Bogue : (0x142 - 1) / 2 = 160 mots
  // sont effacés, soit 320 octets sur 322 ; les deux derniers octets du dernier sprite restent.
  initSpritesIcones() {
    const d = this.donnees;
    const m = this.machine;
    for (let n = 0; n < MOTS_EFFACES; n++) d.ecrireMot(SPRITES.premier + 2 * n, 0);
    m.es = this.segmentDonnees;
    d.ecrireMot(SPRITES.premier + 0x0c, 0);
    m.ax = d.mot(SEGMENT_SHOPSP);
    for (let n = 0; n < SPRITES_SHOPSP; n++) {
      const sprite = SPRITES.premier + SPRITES.taille * n;
      d.ecrireOctet(sprite + 6, 0x18);
      d.ecrireOctet(sprite + 7, 0x28);
      d.ecrireMot(sprite + 8, m.ax);
    }
    for (let n = 0; n < ICONES.nombre; n++) {
      const icone = ICONES.panneau + ICONES.taille * n;
      const depart = ICONES.depart + ICONES.tailleDepart * n;
      d.ecrireMot(icone, d.mot(depart));
      d.ecrireMot(icone + 2, d.mot(depart + 2));
      d.ecrireOctet(icone + 4, d.octet(depart + 4));
      d.ecrireOctet(icone + 5, d.octet(depart + 5));
      d.ecrireMot(icone + 8, d.mot(depart + 6));
      d.ecrireMot(icone + 0x0a, d.mot(depart + 8));
      d.ecrireOctet(icone + 7, 1);
    }
    m.ax = d.mot(ICONES.depart + ICONES.tailleDepart * ICONES.nombre - 2);
    m.di = ICONES.panneau + ICONES.taille * ICONES.nombre;
    m.si = ICONES.depart + ICONES.tailleDepart * ICONES.nombre;
    m.cx = 0;
  }

  // ordre_trace_heros (0x6916) : le sprite du héros qui marche prend la profondeur de sa case.
  ordreTraceHeros() {
    const d = this.donnees;
    const m = this.machine;
    const fiche = d.adresseFicheCourante;
    const sprite = d.mot(SPRITE_COURANT);
    m.di = fiche;
    m.si = sprite;
    const etat = d.octet(sprite);
    m.ax = (m.ax & 0xff00) | etat;
    if (etat !== ETAT.anime) return;
    this.jeu.vue.rangCaseHeros(fiche);
    const rang = m.ax & 0xff;
    m.cx = (m.cx & 0x00ff) | (rang << 8);
    const profondeur = (3 * rang + 1) & 0xff;
    m.ax = (m.ax & 0xff00) | profondeur;
    d.ecrireOctet(sprite + 1, profondeur);
  }

  // restaure_tampon (0x58B5) : recopie dans le tampon la copie du fond (segment DS:5E35).
  restaurerTampon() {
    const d = this.donnees;
    const m = this.machine;
    let mots = TAILLE_TAMPON_MOTS;
    if (d.mot(MODE_VIDEO) !== MODE_VGA) mots >>= 1;
    const source = d.mot(SEGMENT_COPIE_FOND) << 4;
    const destination = ((m.L + SEGMENT_TAMPON) & 0xffff) << 4;
    m.mem.copyWithin(destination, source, source + 2 * mots);
    m.es = (m.L + SEGMENT_TAMPON) & 0xffff;
    m.si = (2 * mots) & 0xffff;
    m.di = (2 * mots) & 0xffff;
    m.cx = 0;
  }
}
