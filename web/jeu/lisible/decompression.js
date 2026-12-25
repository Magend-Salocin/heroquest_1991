// Décompression LZ (socle de QUEST.EXE) : images .VGA, écrans, textes. Format : docs/FORMATS.md,
// « Compression LZ des .VGA et des textes ». Le flux est une suite de commandes d'un octet :
//
//   00                    fin
//   0 0 e nnnnn [n]       copier n octets du flux (e : longueur sur 13 bits, + 20h)
//   0 1 e nnnnn [n] o     répéter n + 3 fois l'octet o (e : 13 bits, + 21h)
//   1 0 l ddddd           recopier 2 (l = 0) ou 3 octets écrits d + 2 (ou d + 3) octets plus tôt
//   1 1 nnnn dd [d]       recopier n + 4 octets écrits (d sur 10 bits) + n + 4 octets plus tôt
//
// La sortie s'arrête aussi quand CX octets ont été écrits (CX = 0 : 65 536).
//
// Une image compte des centaines de milliers d'instructions, et le hasard du jeu dépend du temps
// écoulé : le coût est compté bloc par bloc, comme le code généré, et la routine rend la main à
// chaque saut pris quand la tranche de la machine est épuisée (sautPris). Les commentaires
// donnent les instructions de chaque bloc.

import { Module } from './module.js';

const FIN = 0x00;
const COPIE_DEPUIS_SORTIE = 0x80;
const REPETITION = 0x40;               // sous 80h : répétition ; sous C0h : copie longue
const LONGUEUR_ETENDUE = 0x20;         // pour les littéraux et la répétition ; 3 octets pour la copie courte
const NEGATIF = 0x8000;
// Une instruction de chaîne (lodsb, movsb) compte un tour de plus, comme un rep d'un tour.
const CHAINE = 1;

export class Decompression extends Module {
  // lz_decompresse (0x45D1) : le flux DS:SI décompressé en ES:DI, au plus CX octets ; DX compte
  // les octets écrits.
  *decompresser() {
    const m = this.machine;
    m.df = 0;
    m.dx = 0;
    this.compter(2);                                   // cld, mov dx, 0
    for (;;) {
      this.compter(4 + CHAINE);                        // mov ax, 0 ; lodsb ; cmp ; jne
      m.ax = this.lire();
      if (m.ax === FIN) {
        this.compter(1);                               // jmp vers le ret
        yield* this.finir();
        return undefined;
      }
      yield* this.sautPris();
      this.compter(2);                                 // test 80h ; jne
      let fini;
      if (m.ax & COPIE_DEPUIS_SORTIE) {
        yield* this.sautPris();
        fini = yield* this.copierDepuisSortie();
      } else {
        this.compter(2);                               // test 40h ; jne
        if (m.ax & REPETITION) {
          yield* this.sautPris();
          fini = yield* this.repeterOctet();
        } else {
          fini = yield* this.copierLitteraux();
        }
      }
      if (fini) return undefined;
      yield* this.sautPris();                          // jmp vers la commande suivante
    }
  }

  // Littéraux : AX - 1, puis un octet par tour tant que AX ne passe pas sous 0. Rend vrai si la
  // décompression est finie (CX à 0).
  *copierLitteraux() {
    const m = this.machine;
    this.compter(2);                                   // test 20h ; je
    if (m.ax & LONGUEUR_ETENDUE) {
      this.compter(4 + CHAINE);                        // and ; xchg ; lodsb ; add
      m.ax = ((((m.ax & 0xdf) << 8) | this.lire()) + 0x20) & 0xffff;
    } else {
      yield* this.sautPris();
    }
    this.compter(1);                                   // dec ax
    m.ax = (m.ax - 1) & 0xffff;
    for (;;) {
      this.compter(4 + CHAINE);                        // movsb ; inc dx ; dec cx ; jne
      if (this.ecrire(this.lire())) {
        this.compter(1);                               // jmp vers le ret
        return yield* this.finir();
      }
      yield* this.sautPris();
      this.compter(3);                                 // dec ax ; test ah ; je
      m.ax = (m.ax - 1) & 0xffff;
      if (m.ax & NEGATIF) { this.compter(1); return false; }   // jmp
      yield* this.sautPris();
    }
  }

  // Répétition d'un octet, n + 3 fois.
  *repeterOctet() {
    const m = this.machine;
    this.compter(3);                                   // and bfh ; test 20h ; je
    m.ax &= 0xbf;
    if (m.ax & LONGUEUR_ETENDUE) {
      this.compter(4 + CHAINE);                        // and ; xchg ; lodsb ; add
      m.ax = ((((m.ax & 0xdf) << 8) | this.lire()) + 0x21) & 0xffff;
    } else {
      yield* this.sautPris();
    }
    this.compter(3);                                   // add ax, 2 ; mov bl ; inc si
    m.ax = (m.ax + 2) & 0xffff;
    const octet = this.lire();
    m.bx = (m.bx & 0xff00) | octet;
    for (;;) {
      this.compter(5);                                 // mov es:[di] ; inc di ; inc dx ; dec cx ; je
      if (this.ecrire(octet)) return yield* this.finir();
      this.compter(3);                                 // dec ax ; test ah ; je
      m.ax = (m.ax - 1) & 0xffff;
      if (m.ax & NEGATIF) { this.compter(1); return false; }   // jmp
      yield* this.sautPris();
    }
  }

  // Copie depuis la sortie déjà écrite : courte (2 ou 3 octets, distance sur 5 bits) ou longue
  // (n + 4 octets, distance sur 10 bits).
  *copierDepuisSortie() {
    const m = this.machine;
    this.compter(3);                                   // and 7fh ; test 40h ; jne
    m.ax &= 0x7f;
    if (m.ax & REPETITION) {
      yield* this.sautPris();
      this.compter(12 + CHAINE);                       // and, mov bp, xchg, lodsb, and, 2 shr, add, mov, dec, 2 sub
      m.ax &= 0xbf;
      m.bp = (m.ax >> 2) + 3;
      m.ax = ((m.ax << 8) | this.lire()) & 0x3ff;
    } else {
      this.compter(3);                                 // mov bp, 2 ; test 20h ; jne
      m.bp = 2;
      if (m.ax & LONGUEUR_ETENDUE) {
        yield* this.sautPris();
      } else {
        this.compter(1);                               // mov bp, 1
        m.bp = 1;
      }
      this.compter(5);                                 // and dfh ; mov bx ; dec bx ; sub ; sub
      m.ax &= 0xdf;
    }
    m.bx = (m.di - 1 - m.ax - m.bp) & 0xffff;
    for (;;) {
      this.compter(7);                                 // mov al ; mov es:[di] ; inc bx ; inc di ; inc dx ; dec cx ; je
      const octet = m.rb(m.es, m.bx);
      m.ax = (m.ax & 0xff00) | octet;
      m.bx = (m.bx + 1) & 0xffff;
      if (this.ecrire(octet)) return yield* this.finir();
      this.compter(3);                                 // dec bp ; test bp ; je
      m.bp = (m.bp - 1) & 0xffff;
      if (m.bp & NEGATIF) { this.compter(1); return false; }   // jmp
      yield* this.sautPris();
    }
  }

  // Le saut vers le ret final (0x4686), puis le ret.
  *finir() {
    yield* this.sautPris();
    this.compter(1);
    return true;
  }

  lire() {
    const m = this.machine;
    const octet = m.rb(m.ds, m.si);
    m.si = (m.si + 1) & 0xffff;
    return octet;
  }

  // Écrit un octet en ES:DI ; vrai quand CX arrive à 0.
  ecrire(octet) {
    const m = this.machine;
    m.wb(m.es, m.di, octet);
    m.di = (m.di + 1) & 0xffff;
    m.dx = (m.dx + 1) & 0xffff;
    m.cx = (m.cx - 1) & 0xffff;
    return m.cx === 0;
  }
}
