// Texte à l'écran (socle de QUEST.EXE). Un texte est une suite d'octets terminée par 0 : des
// caractères 8 × 8, et des codes de contrôle lus par affiche_caractere (01 segment de destination,
// 10 encre et fond, 11 ligne puis colonne, 12 colonne puis ligne + 4). Les messages du jeu sont
// rangés dans la table `textes` (DS:5FC1) : un mot par numéro, l'adresse relative du texte.
// Le dessin d'un caractère dépend du mode vidéo : seule la version VGA est réécrite.

import { Module, QUEST } from './module.js';

const TEXTES = 0x5fc1;
const MODE_VIDEO = 0x3190;
const MODE_VGA = 8;
const COULEUR_SANS_FOND = { vga: 0x33, autre: 0x0f };
const LARGEUR_ECRAN = 320;
// affiche_texte : 4 instructions par étape (lecture, test, saut, appel), plus inc bp et le saut
// de retour au début de la boucle après chaque caractère.
const INSTRUCTIONS_SUIVANT = 2;
const CHIFFRES_HEXA = 0x3a70;              // "0123456789ABCDEF"
const NOMBRE_AFFICHE = 0x37f3;             // mot réutilisé (saisie_chiffres_lus)
// affiche_caractere : codes de contrôle, police 8 × 8 (un octet par ligne, bit 7 à gauche),
// position en caractères (40 colonnes), couleurs, et segment de destination.
const CODE = { segment: 0x01, couleurs: 0x10, ligneColonne: 0x11, colonneLigne: 0x12 };
const SAUTS_CARACTERE = 0x373a;
const CARACTERE_VGA = 0x34bc;
const POLICE = 0x3113;
const TEXTE = { couleur: 0x3750, fond: 0x3751, colonne: 0x3752, ligne: 0x3754, segment: 0x3756, inverse: 0x3758, transparent: 0x3759 };
const COLONNES = 40;
const OCTETS_LIGNE_CARACTERES = 0xa00;     // 8 lignes de 320 pixels
const REGISTRES_CARACTERE = ['ax', 'bx', 'cx', 'dx', 'di', 'si', 'bp', 'es', 'ds'];
const CHAINE = 1;                          // lodsb, stosb : une instruction de plus (machine)
// efface_boite : la ligne de travail ligne_boite (DS:3791) commence par le code 11 (ligne,
// colonne) ; les espaces suivent en 3794.
const LIGNE_BOITE = 0x3791;
const BOITE_HAUTEUR = 0x37e5;
const BOITE_LARGEUR = 0x37e7;
const COULEUR_TEXTE = 0x3750;
const ESPACE = 0x20;
const SEGMENT_DONNEES = 0x97c;
// Blocs du code généré : avant le premier appel, après lui, une ligne du milieu (avant et après
// l'appel), après la boucle, et la fin. Chaque stosb compte en plus un par octet écrit.
const INSTRUCTIONS_BOITE = { debut: 36, apresPremiere: 13, ligne: 4, apresLigne: 3, derniere: 12, fin: 11 };
// boite_texte : la description de la boîte remplie pour efface_boite, et la ligne de texte
// (code 11 en ABC8, ligne et colonne, puis le texte en ABCB).
const BOITE_DESCRIPTION = 0xabbd;
const BOITE_FOND = 0xabc0;
const BOITE_LIGNE = 0xabc8;
// affiche_registres : variables du texte préservées, et pour chaque registre son étiquette
// ("AX=" etc., texte avec position) suivie de sa valeur.
const ETAT_TEXTE = [0x3750, 0x3752, 0x3754, 0x3759]; // couleur, colonne, ligne, transparent (mots)
const TEXTE_TRANSPARENT = 0x3759;
const ETIQUETTES_REGISTRES = [
  ['ax', 0x3513], ['bx', 0x351d], ['cx', 0x3527], ['dx', 0x3531], ['bp', 0x3563],
  ['di', 0x353b], ['si', 0x3545], ['es', 0x354f], ['ds', 0x3559],
];
const INSTRUCTIONS_REGISTRES = { debut: 21, etiquette: 2, valeur: 3, fin: 16 };
// point_arret : couleur de la bordure de l'écran (int 10h, AX = 1001h, BH = couleur).
const BORDURE = 0x1001;
const BORDURE_BLANCHE = 0xff;
const BORDURE_NOIRE = 0;
const INSTRUCTIONS_ARRET = { debut: 27, apresBordure: 11, appel: 1, bordureNoire: 13, fin: 21 };
const INSTRUCTIONS_BOITE_TEXTE = { debut: 14, apresFond: 10, ligne: 24, apresLigne: 13, fin: 1 };

export class Texte extends Module {
  // affiche_texte (0x317C) : le texte BP, caractère par caractère. affiche_caractere avance BP
  // sur les octets que lit un code de contrôle.
  *afficherTexte() {
    const d = this.donnees;
    const m = this.machine;
    for (;;) {
      const octet = d.octet(m.bp);
      m.ax = (m.ax & 0xff00) | octet;
      if (octet === 0) return;
      yield* this.appeler(QUEST.affiche_caractere);
      m.bp = (m.bp + 1) & 0xffff;
      this.compter(INSTRUCTIONS_SUIVANT);
    }
  }

  // efface_boite (0x4407) : le fond d'une boîte de texte. SI pointe sur ligne, colonne, hauteur,
  // largeur, couleurs (mots) ; affiche hauteur + 2 lignes de largeur + 2 espaces, de la ligne
  // donnée vers le bas. Une hauteur nulle fait 65 536 lignes (loop). Tous les registres sont
  // rendus.
  *effacerBoite() {
    const m = this.machine;
    const sauves = [m.ax, m.bx, m.cx, m.dx, m.di, m.si, m.bp, m.es, m.ds];
    const segment = (m.L + SEGMENT_DONNEES) & 0xffff;
    m.es = segment;
    const lire = (decalage) => m.rw(m.ds, (m.si + decalage) & 0xffff);
    m.ww(m.ds, LIGNE_BOITE + 1, lire(0));
    m.ww(m.ds, BOITE_HAUTEUR, lire(2));
    const largeur = lire(4);
    m.ww(m.ds, BOITE_LARGEUR, largeur);
    m.ww(m.ds, COULEUR_TEXTE, lire(6));
    m.wb(m.ds, LIGNE_BOITE + 3, ESPACE);
    const espaces = () => {
      const debut = LIGNE_BOITE + 4;
      for (let i = 0; i < largeur; i++) m.wb(m.es, debut + i, ESPACE);
      m.wb(m.es, debut + largeur, ESPACE);
      m.cx = 0;
      return debut + largeur + 1;
    };
    const fin = espaces();
    m.wb(m.es, fin, 0);
    m.di = fin + 1;
    m.ax = (m.ax & 0xff00);
    this.compter(INSTRUCTIONS_BOITE.debut + largeur + 2);
    yield* this.afficherLigneBoite();
    m.es = segment;
    // Les lignes suivantes refont les espaces (même contenu) puis descendent d'une ligne.
    m.wb(m.es, LIGNE_BOITE + 3, ESPACE);
    m.di = espaces();
    m.ax = (m.ax & 0xff00) | ESPACE;
    m.cx = m.rw(m.ds, BOITE_HAUTEUR);
    this.compter(INSTRUCTIONS_BOITE.apresPremiere + largeur + 2);
    for (;;) {
      this.descendreLigneBoite();
      this.compter(INSTRUCTIONS_BOITE.ligne);
      const reste = m.cx;
      yield* this.afficherLigneBoite();
      m.cx = (reste - 1) & 0xffff;
      this.compter(INSTRUCTIONS_BOITE.apresLigne);
      if (m.cx === 0) break;
      yield* this.sautPris();
    }
    m.es = segment;
    m.wb(m.es, LIGNE_BOITE + 3, ESPACE);
    m.di = espaces();
    m.ax = (m.ax & 0xff00) | ESPACE;
    this.descendreLigneBoite();
    this.compter(INSTRUCTIONS_BOITE.derniere + largeur + 2);
    yield* this.afficherLigneBoite();
    [m.ax, m.bx, m.cx, m.dx, m.di, m.si, m.bp, m.es, m.ds] = sauves;
    this.compter(INSTRUCTIONS_BOITE.fin);
  }

  // boite_texte (0x4FF0) : une boîte de texte complète. SI pointe sur ligne, colonne, largeur,
  // nombre de lignes (octets), puis les lignes de texte, chacune de largeur octets. Le fond va de
  // trois colonnes à gauche à deux lignes au-dessus du texte ; sa couleur est celle laissée en
  // ABC6. Aucun appel dans le jeu.
  *afficherBoiteTexte() {
    const m = this.machine;
    const lireOctet = (decalage) => m.rb(m.ds, (m.si + decalage) & 0xffff);
    m.ww(m.ds, BOITE_DESCRIPTION, m.si);
    const ligne = lireOctet(0);
    const colonne = lireOctet(1);
    m.ww(m.ds, BOITE_FOND, ligne | (((colonne + 3) & 0xff) << 8));
    m.ww(m.ds, BOITE_FOND + 4, (lireOctet(2) + 2) & 0xff);
    m.ax = (lireOctet(3) + 3) & 0xff;
    m.ww(m.ds, BOITE_FOND + 2, m.ax);
    m.si = BOITE_FOND;
    m.di = BOITE_FOND;
    this.compter(INSTRUCTIONS_BOITE_TEXTE.debut);
    yield* this.appeler(QUEST.efface_boite);
    const fond = m.rw(m.ds, BOITE_FOND);
    m.ax = ((fond + 2) & 0xff) | ((((fond >> 8) + 2) & 0xff) << 8);
    m.bp = BOITE_LIGNE;
    m.ww(m.ds, BOITE_LIGNE + 1, m.ax);
    m.si = m.rw(m.ds, BOITE_DESCRIPTION);
    m.dx = (m.si + 4) & 0xffff;
    m.cx = m.rb(m.ds, (m.si + 3) & 0xffff);
    this.compter(INSTRUCTIONS_BOITE_TEXTE.apresFond);
    for (;;) {
      const reste = m.cx;
      const description = m.rw(m.ds, BOITE_DESCRIPTION);
      // mov cl seul : CH reste celui du compteur de lignes (non nul seulement après 0 ligne).
      const largeur = (reste & 0xff00) | m.rb(m.ds, (description + 2) & 0xffff);
      m.es = (m.L + SEGMENT_DONNEES) & 0xffff;
      for (let i = 0; i < largeur; i++) {
        m.wb(m.es, (BOITE_LIGNE + 3 + i) & 0xffff, m.rb(m.ds, (m.dx + i) & 0xffff));
      }
      m.si = (m.dx + largeur) & 0xffff;
      m.di = (BOITE_LIGNE + 3 + largeur) & 0xffff;
      m.cx = 0;
      m.wb(m.ds, m.di, 0);
      m.bp = BOITE_LIGNE;
      m.dx = m.si;
      this.compter(INSTRUCTIONS_BOITE_TEXTE.ligne + largeur);
      const sauves = [m.ax, m.bx, m.cx, m.dx, m.di, m.si, m.bp, m.es, m.ds];
      yield* this.appeler(QUEST.affiche_texte);
      [m.ax, m.bx, m.cx, m.dx, m.di, m.si, m.bp, m.es, m.ds] = sauves;
      m.wb(m.ds, BOITE_LIGNE + 1, m.rb(m.ds, BOITE_LIGNE + 1) + 1);
      m.cx = (reste - 1) & 0xffff;
      this.compter(INSTRUCTIONS_BOITE_TEXTE.apresLigne);
      if (m.cx === 0) break;
      yield* this.sautPris();
    }
    this.compter(INSTRUCTIONS_BOITE_TEXTE.fin);
  }

  // affiche_registres (0x44AD) : outil de mise au point, les registres de AX à DS en hexadécimal,
  // après le retour vertical de l'écran. Tout est rendu, l'état du texte compris. Appelée par
  // point_arret et affiche_registres_attend, que le jeu n'appelle pas.
  *afficherRegistres() {
    const m = this.machine;
    const etat = ETAT_TEXTE.map((adresse) => m.rw(m.ds, adresse));
    const registres = { ax: m.ax, bx: m.bx, cx: m.cx, dx: m.dx, di: m.di, si: m.si, bp: m.bp, es: m.es, ds: m.ds };
    m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
    m.wb(m.ds, TEXTE_TRANSPARENT, 0);
    this.compter(INSTRUCTIONS_REGISTRES.debut);
    yield* this.appeler(QUEST.attend_retour_vertical);
    for (const [registre, etiquette] of ETIQUETTES_REGISTRES) {
      m.bp = etiquette;
      this.compter(INSTRUCTIONS_REGISTRES.etiquette);
      yield* this.appeler(QUEST.affiche_texte);
      m.bp = m.sp;
      m.dx = registres[registre];
      this.compter(INSTRUCTIONS_REGISTRES.valeur);
      yield* this.appeler(QUEST.affiche_hexa);
    }
    Object.assign(m, registres);
    ETAT_TEXTE.forEach((adresse, i) => m.ww(m.ds, adresse, etat[i]));
    this.compter(INSTRUCTIONS_REGISTRES.fin);
  }

  // affiche_registres_attend (0x44A7) : affiche_registres, puis attend_bouton_droit.
  *afficherRegistresEtAttendre() {
    this.compter(1);
    yield* this.appeler(QUEST.affiche_registres);
    this.compter(1);
    return this.sauter(QUEST.attend_bouton_droit);
  }

  // point_arret (0x5F27) : outil de mise au point, non appelé. Bordure blanche, registres à
  // l'écran (dans le tampon, montré ensuite), attente d'un clic, bordure noire. Tout est rendu.
  *pointArret() {
    const m = this.machine;
    const registres = { ax: m.ax, bx: m.bx, cx: m.cx, dx: m.dx, di: m.di, si: m.si, bp: m.bp, es: m.es, ds: m.ds };
    m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
    this.compter(INSTRUCTIONS_ARRET.debut);
    yield* this.colorerBordure(BORDURE_BLANCHE);
    Object.assign(m, registres, { ds: m.ds });
    this.compter(INSTRUCTIONS_ARRET.apresBordure);
    yield* this.appeler(QUEST.affiche_registres);
    this.compter(INSTRUCTIONS_ARRET.appel);
    yield* this.appeler(QUEST.affiche_tampon);
    this.compter(INSTRUCTIONS_ARRET.appel);
    yield* this.appeler(QUEST.attend_clic_complet);
    this.compter(INSTRUCTIONS_ARRET.bordureNoire);
    const avant = { ax: m.ax, bx: m.bx, cx: m.cx, dx: m.dx, di: m.di, si: m.si, bp: m.bp, es: m.es, ds: m.ds };
    yield* this.colorerBordure(BORDURE_NOIRE);
    Object.assign(m, avant);
    Object.assign(m, registres);
    this.compter(INSTRUCTIONS_ARRET.fin);
  }

  *colorerBordure(couleur) {
    const m = this.machine;
    m.bx = (couleur << 8) | (m.bx & 0xff);
    m.ax = BORDURE;
    yield* this.interrompre(0x10);
  }

  *afficherLigneBoite() {
    const m = this.machine;
    m.bp = LIGNE_BOITE;
    yield* this.appeler(QUEST.affiche_texte);
  }

  descendreLigneBoite() {
    const m = this.machine;
    m.wb(m.ds, LIGNE_BOITE + 1, m.rb(m.ds, LIGNE_BOITE + 1) + 1);
  }

  // affiche_caractere (0x318B) : l'octet AL du texte BP. Les codes de contrôle lisent leurs
  // paramètres après lui et avancent BP d'autant : 01 segment de destination (mot), 10 encre et
  // fond, 11 ligne puis colonne, 12 colonne puis ligne (+ 4). Un autre octet est un caractère,
  // dessiné à la position du texte (en VGA : encre pour les bits à 1, fond pour les autres, sauf
  // en transparent ; inversé si DS:3758 = 1), qui avance ensuite d'une colonne, à la ligne après 40.
  *afficherCaractere() {
    const d = this.donnees;
    const m = this.machine;
    const parametre = (decalage) => m.rb(m.ds, (m.bp + decalage) & 0xffff);
    const code = m.ax & 0xff;
    this.compter(2);
    if (code === CODE.segment) {
      yield* this.sautPris();
      m.ax = m.rw(m.ds, (m.bp + 1) & 0xffff);
      d.ecrireMot(TEXTE.segment, m.ax);
      m.bp = (m.bp + 2) & 0xffff;
      this.compter(4);
      return undefined;
    }
    m.bx = (SAUTS_CARACTERE + d.mot(MODE_VIDEO)) & 0xffff;
    this.compter(3);
    const version = d.mot(m.bx);
    if (version !== CARACTERE_VGA) return this.sauter(version);
    yield* this.sautPris();
    // Trois codes testés l'un après l'autre (2 instructions chacun, 1 de plus pour le saut).
    for (const [valeur, instructions] of [[CODE.couleurs, 6], [CODE.ligneColonne, 7], [CODE.colonneLigne, 8]]) {
      this.compter(2);
      if (code !== valeur) {
        yield* this.sautPris();
        continue;
      }
      this.compter(1);
      yield* this.sautPris();
      if (valeur === CODE.couleurs) {
        d.ecrireOctet(TEXTE.couleur, parametre(1));
        m.ax = (m.ax & 0xff00) | parametre(2);
        d.ecrireOctet(TEXTE.fond, m.ax);
      } else if (valeur === CODE.ligneColonne) {
        // La ligne est rangée avec AH tel quel ; sans effet, car ligne × 0A00h efface l'octet haut.
        m.ax = (m.ax & 0xff00) | parametre(1);
        d.ecrireMot(TEXTE.ligne, m.ax);
        m.ax = parametre(2);
        d.ecrireMot(TEXTE.colonne, m.ax);
      } else {
        m.ax = (parametre(2) + 4) & 0xff;
        d.ecrireMot(TEXTE.ligne, m.ax);
        m.ax = parametre(1);
        d.ecrireMot(TEXTE.colonne, m.ax);
      }
      m.bp = (m.bp + 2) & 0xffff;
      this.compter(instructions);
      return undefined;
    }
    yield* this.dessinerCaractereVga(code);
    return undefined;
  }

  *dessinerCaractereVga(code) {
    const d = this.donnees;
    const m = this.machine;
    m.push(m.drapeaux());
    for (const r of REGISTRES_CARACTERE) m.push(m[r]);
    const police = m.ds;
    let source = (POLICE + code * 8) & 0xffff;
    let position = ((d.mot(TEXTE.ligne) * OCTETS_LIGNE_CARACTERES) + d.mot(TEXTE.colonne) * 8) & 0xffff;
    const destination = d.mot(TEXTE.segment);
    const encre = d.octet(TEXTE.couleur);
    const fond = d.octet(TEXTE.fond);
    this.compter(30);
    for (let ligne = 0; ligne < 8; ligne++) {
      let motif = m.rb(police, source);
      source = (source + 1) & 0xffff;
      this.compter(4 + CHAINE);
      if ((d.octet(TEXTE.inverse) & 1) === 0) {
        yield* this.sautPris();
      } else {
        motif = ~motif & 0xff;
        this.compter(1);
      }
      this.compter(2);
      for (let pixel = 0; pixel < 8; pixel++) {
        const allume = (motif & 0x80) !== 0;
        motif = (motif << 1) & 0xff;
        this.compter(3);
        let ecrire = true;
        if (allume) {
          yield* this.sautPris();
        } else {
          this.compter(3);
          if (d.octet(TEXTE.transparent) === 0) {
            yield* this.sautPris();
          } else {
            ecrire = false;
            this.compter(2);
            yield* this.sautPris();
          }
        }
        if (ecrire) {
          m.wb(destination, position, allume ? encre : fond);
          this.compter(1 + CHAINE);
        }
        position = (position + 1) & 0xffff;
        this.compter(1);
        if (pixel < 7) yield* this.sautPris();
      }
      position = (position + 320 - 8) & 0xffff;
      this.compter(3);
      if (ligne < 7) yield* this.sautPris();
    }
    m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
    let colonne = (d.mot(TEXTE.colonne) + 1) & 0xffff;
    d.ecrireMot(TEXTE.colonne, colonne);
    this.compter(7);
    if (colonne < COLONNES) {
      yield* this.sautPris();
    } else {
      d.ecrireMot(TEXTE.colonne, 0);
      d.ecrireMot(TEXTE.ligne, d.mot(TEXTE.ligne) + 1);
      this.compter(2);
    }
    for (const r of [...REGISTRES_CARACTERE].reverse()) m[r] = m.pop();
    m.poserDrapeaux(m.pop());
    this.compter(11);
  }

  // affiche_texte_si (0x60A4) : affiche_texte avec BP = SI.
  afficherTexteSi() {
    this.machine.bp = this.machine.si;
    return this.sauter(QUEST.affiche_texte);
  }

  // affiche_chaine (0x63F1) : le message numéro SI (décalage dans la table), couleur inchangée.
  afficherChaine() {
    const d = this.donnees;
    return this.sauter(QUEST.affiche_texte, { bp: (d.mot(TEXTES + this.machine.si) + TEXTES) & 0xffff });
  }

  // affiche_chaine_sans_fond (0x60A9) : le message numéro SI, sans fond.
  *afficherChaineSansFond() {
    const d = this.donnees;
    const m = this.machine;
    m.bx = TEXTES;
    m.di = (d.mot(TEXTES + m.si) + TEXTES) & 0xffff;
    m.si = m.di;
    return yield* this.afficherTexteSansFond();
  }

  // affiche_texte_sans_fond (0x60B4) : le texte SI en couleur 33h (VGA) ou 0Fh, sans fond ; la
  // couleur est rétablie ensuite (le mot DS:3750, encre et fond), le fond redevient opaque.
  *afficherTexteSansFond() {
    const d = this.donnees;
    d.texteTransparent = 1;
    const couleur = d.mot(0x3750);
    d.couleurTexte = d.mot(MODE_VIDEO) === MODE_VGA ? COULEUR_SANS_FOND.vga : COULEUR_SANS_FOND.autre;
    yield* this.appeler(QUEST.affiche_texte_si);
    d.ecrireMot(0x3750, couleur);
    d.texteTransparent = 0;
  }

  // coord_caracteres (0x6091) : code mort. AX = mot SI+4 / 8, BX = mot SI+2 / 8.
  coordCaracteres() {
    const d = this.donnees;
    const m = this.machine;
    m.ax = d.mot(m.si + 4) >> 3;
    m.bx = d.mot(m.si + 2) >> 3;
  }

  // ligne_ecran (0x3174) : BX += AX × 320 ; DX:AX reçoit le produit (mul).
  ligneEcran() {
    const m = this.machine;
    const produit = m.ax * LARGEUR_ECRAN;
    m.ax = produit & 0xffff;
    m.dx = produit >>> 16;
    m.bx = (m.bx + m.ax) & 0xffff;
  }

  // ---- Outils de mise au point : nombres en hexadécimal (affiche_registres).

  // affiche_hexa (0x4571) : DX en 4 chiffres hexadécimaux, à la position courante du texte.
  *afficherHexa() {
    const d = this.donnees;
    const m = this.machine;
    d.ecrireMot(NOMBRE_AFFICHE, m.dx);
    m.ax = (m.ax & 0xff00) | (m.dx >> 8);
    this.compter(3);
    yield* this.appeler(QUEST.chiffre_hexa_haut);
    m.ax = d.mot(NOMBRE_AFFICHE);
    m.ax = (m.ax & 0xff00) | (m.ax >> 8);
    this.compter(3);
    yield* this.appeler(QUEST.chiffre_hexa_bas);
    m.ax = d.mot(NOMBRE_AFFICHE);
    this.compter(2);
    yield* this.appeler(QUEST.chiffre_hexa_haut);
    m.ax = d.mot(NOMBRE_AFFICHE);
    this.compter(2);
    yield* this.appeler(QUEST.chiffre_hexa_bas);
    this.compter(1);
  }

  // chiffre_hexa_bas (0x458F) et chiffre_hexa_haut (0x4595) : le chiffre du quartet bas ou haut de AL.
  *chiffreHexaBas() {
    this.machine.ax &= 0xff0f;
    this.compter(2);
    yield* this.appeler(QUEST.chiffre_hexa);
    this.compter(1);
  }

  *chiffreHexaHaut() {
    const m = this.machine;
    m.ax = (m.ax & 0xff00) | ((m.ax & 0xf0) >> 4);
    this.compter(6);
    yield* this.appeler(QUEST.chiffre_hexa);
    this.compter(1);
  }

  // chiffre_hexa (0x45A3) : le chiffre AL (0 à 15), par affiche_caractere.
  *chiffreHexa() {
    const m = this.machine;
    m.bx = CHIFFRES_HEXA;
    m.ax = (m.ax & 0xff00) | this.donnees.octet(CHIFFRES_HEXA + (m.ax & 0xff));
    yield* this.appeler(QUEST.affiche_caractere);
  }
}
