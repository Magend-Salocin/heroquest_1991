// Boîtes de message de QUEST.EXE : un parchemin qui s'ouvre entre deux barres (rouleaux), le
// texte, puis des boutons qui s'éclairent sous le curseur ; le parchemin se referme après le clic.
// Écran : original/notes/02-ecrans.md.

import { Module, QUEST, SEGMENT } from './module.js';
import { OCTET, MOT, definirVariables } from './donnees.js';

definirVariables({
  rouleauHaut: [0xad20, MOT],
  rouleauBas: [0xad22, MOT],
  boiteX: [0xad24, MOT],                 // coin du parchemin, barres comprises (pixels)
  boiteY: [0xad26, MOT],
  boiteLargeur: [0xad28, MOT],           // pixels
  boiteHauteur: [0xad2a, MOT],           // lignes
  pasOuverture: [0xad2c, OCTET],         // étapes de 4 pixels pour ouvrir ou fermer
  boiteEcran: [0xad2d, MOT],             // position à l'écran du coin (boiteX, boiteY)
  texteLigne: [0xad2f, OCTET],           // ligne du texte, en pixels
  texteColonne: [0xad30, OCTET],         // colonne du texte, en caractères de 8 pixels
  texteEcran: [0xad31, MOT],
  boiteOctetsLargeur: [0xad33, MOT],     // largeur × 16, octets de 16 lignes
  lignesFond: [0xad35, OCTET],           // lignes de tuiles du fond (8 pixels)
  colonnesFond: [0xad36, OCTET],         // colonnes de tuiles du fond, paire
  boutonsMessage: [0xad37, MOT],
  texteMessage: [0xad39, MOT],
  messageAttendChoix: [0xad3b, OCTET],
  longueurSousCurseur: [0xad3c, MOT],
  curseurY: [0x3995, MOT],
  ecranRouleau: [0x37f3, MOT],
});

const TEXTES = 0x5fc1;                   // table des textes chargée (décalages depuis son début)
const FIN_TABLE = 0xffff;
const TAILLE_BOUTON = 6;
const COULEUR = { texte: 0x11, eclaire: 0x26, eclaireTandy: 0x0c };
const MODE_TANDY = 4;
const MODE_VIDEO = 0x3190;
const COMMANDE = { clic: 0x10, boutonDroit: 0x20 };
const CHOIX = { aucun: 0xff, annule: 0xfe };
const SEGMENT_COPIE_FOND = 0x5e35;
// Tuiles du fond (ODDS&SOD, 8 × 8) : bord gauche, milieu, bord droit.
const FOND = { gauche: 0x58a0, milieu: 0x58e0, droite: 0x5920, taille: 8 };
// Barre d'un rouleau (ODDS&SOD, 16 × 16) : bout gauche, milieu, bout droit.
const ROULEAU = { gauche: 0x55a0, milieu: 0x56a0, droite: 0x57a0, taille: 16 };
const PAS_ROULEAU = 4;
const LIGNE_TUILES = 8 * 320;
const RECOPIE_LIGNES = 0x6273;           // dans restaure_rect_es : recopie depuis le segment DS
const TEXTE_BRIEFING = 4;

export class BoiteMessage extends Module {
  // affiche_message (0x88ED) : boîte du texte BX (décalage dans la table des textes). En tête du
  // texte : colonne, ligne (en caractères), largeur, hauteur ; puis les boutons, 6 octets chacun
  // jusqu'à FFFFh, puis le texte. Le bouton choisi est rendu dans choix_menu (FEh : bouton droit).
  *afficherMessage(numero) {
    const d = this.donnees;
    const m = this.machine;
    const couleur = d.mot(0x3750);
    const zones = d.adresseZonesActives;
    d.texteTransparent = 1;
    d.choixMenu = CHOIX.aucun;
    d.messageAttendChoix = 0;
    const entete = (d.mot((numero + TEXTES) & 0xffff) + TEXTES) & 0xffff;
    d.boutonsMessage = (entete + 4) & 0xffff;
    // Le texte suit la fin de la table des boutons, cherchée de mot en mot depuis l'en-tête.
    let fin = 0;
    while (d.mot((entete + fin) & 0xffff) !== FIN_TABLE) {
      fin = (fin + 2) & 0xffff;
      // L'original tournerait sans fin (numéro de message faux) ; ici, on le dit.
      if (fin === 0) throw new Error(`message ${numero.toString(16)} sans fin de boutons`);
    }
    d.texteMessage = (fin + entete + 2) & 0xffff;
    this.mesurerBoite(entete);

    this.ligneEcran(d.boiteY, d.boiteX);
    d.boiteEcran = m.bx;
    if (d.sansSprites !== 1) {
      yield* this.appeler(QUEST.dessine_sprites);
      yield* this.appeler(QUEST.affiche_valeurs_fiche);
    }
    yield* this.appeler(QUEST.sauve_tampon);
    const produit = d.boiteLargeur * 16;
    m.ax = produit & 0xffff;
    m.dx = produit >>> 16;
    d.boiteOctetsLargeur = m.ax;
    this.ligneEcran(d.texteLigne, (d.texteColonne << 3) & 0xff);
    d.texteEcran = m.bx;

    yield* this.appeler(QUEST.dessine_boite_message);
    yield* this.deroulerRouleaux(-PAS_ROULEAU);
    d.rouleauBas = (d.rouleauBas - PAS_ROULEAU) & 0xffff;
    d.rouleauHaut = (d.rouleauHaut + PAS_ROULEAU) & 0xffff;

    d.messageAttendChoix = 1;
    do {
      yield* this.appeler(QUEST.curseur_memorise);
      yield* this.appeler(QUEST.dessine_boite_message);
      yield* this.appeler(QUEST.dessine_boutons);
      yield* this.appeler(QUEST.curseur_dessine);
      yield* this.appeler(QUEST.affiche_tampon);
      yield* this.appeler(QUEST.curseur_efface);
      yield* this.appeler(QUEST.lit_commandes);
    } while (d.choixMenu === CHOIX.aucun);
    yield* this.appeler(QUEST.son_clic);
    yield* this.appeler(QUEST.attend_relache_boutons);
    d.messageAttendChoix = 0;
    yield* this.deroulerRouleaux(PAS_ROULEAU);

    d.adresseZonesActives = zones;
    d.ecrireMot(0x3750, couleur);
    d.texteTransparent = 0;
    d.vueARefaire = 1;
    return this.sauter(QUEST.affiche_tampon);
  }

  // Dimensions de la boîte d'après l'en-tête du texte. Les barres ne sont posées qu'en octet bas :
  // l'octet haut garde la valeur du message précédent (sans effet, la boîte tient dans l'écran).
  mesurerBoite(entete) {
    const d = this.donnees;
    const [colonne, ligne, largeur, hauteur] = [0, 1, 2, 3].map((i) => d.octet((entete + i) & 0xffff));
    d.texteColonne = colonne;
    const lignes = (hauteur - 2) & 0xff;
    d.lignesFond = lignes;
    d.pasOuverture = (lignes + 1) & 0xff;
    d.texteLigne = (ligne << 3) & 0xff;
    const bas = ((ligne << 3) + (lignes << 2)) & 0xff;
    d.ecrireOctet(0xad22, bas);
    d.ecrireOctet(0xad20, bas - 0x10);
    d.boiteHauteur = (((hauteur + 4) & 0xff) << 3) & 0xffff;
    const colonnes = (largeur + (largeur & 1)) & 0xff;
    d.colonnesFond = (colonnes + 2) & 0xff;
    d.boiteLargeur = ((colonnes + 7) & 0xff) << 3;
    d.boiteX = ((colonne - 3) & 0xff) << 3;
    d.boiteY = ((ligne - 2) & 0xff) << 3;
  }

  // Ouverture (pas négatif : la barre du haut monte, celle du bas descend) ou fermeture.
  *deroulerRouleaux(pas) {
    const d = this.donnees;
    const m = this.machine;
    let etapes = d.pasOuverture || 0x10000;
    while (etapes > 0) {
      m.cx = etapes;
      yield* this.appeler(QUEST.dessine_boite_message);
      yield* this.appeler(QUEST.restaure_boite);
      d.rouleauHaut = (d.rouleauHaut + pas) & 0xffff;
      d.rouleauBas = (d.rouleauBas - pas) & 0xffff;
      etapes--;
    }
    m.cx = 0;
  }

  // ligne_ecran : BX = x + y × 320 ; AX et DX gardent le produit (mul).
  ligneEcran(y, x) {
    const m = this.machine;
    const produit = y * 320;
    m.ax = produit & 0xffff;
    m.dx = produit >>> 16;
    m.bx = (x + produit) & 0xffff;
  }

  // dessine_boite_message (0x8A70) : le fond en tuiles, le texte, les boutons et les deux barres ;
  // hors des barres, le fond d'avant la boîte est remis. Affiché tout de suite, sauf pendant
  // l'attente du choix (le curseur est d'abord posé).
  *dessinerBoiteMessage() {
    const d = this.donnees;
    const m = this.machine;
    d.erreurFichier = (d.texteEcran - 8) & 0xffff;
    let lignes = d.lignesFond;
    do {
      d.positionTuileCarte = d.erreurFichier;
      yield* this.copierImage(SEGMENT.odds, FOND.gauche, d.erreurFichier, FOND.taille, FOND.taille);
      d.positionTuileCarte = (d.positionTuileCarte + FOND.taille) & 0xffff;
      let colonnes = (d.colonnesFond - 2) & 0xffff;
      do {
        yield* this.copierImage(SEGMENT.odds, FOND.milieu, d.positionTuileCarte, FOND.taille, FOND.taille);
        d.positionTuileCarte = (d.positionTuileCarte + FOND.taille) & 0xffff;
        colonnes = (colonnes - 1) & 0xffff;
      } while (colonnes !== 0);
      yield* this.copierImage(SEGMENT.odds, FOND.droite, d.positionTuileCarte, FOND.taille, FOND.taille);
      d.erreurFichier = (d.erreurFichier + LIGNE_TUILES) & 0xffff;
      lignes = (lignes - 1) & 0xffff;
      m.cx = lignes;
    } while (lignes !== 0);

    d.couleurTexte = COULEUR.texte;
    yield* this.appeler(QUEST.affiche_texte, { bp: d.texteMessage });
    yield* this.appeler(QUEST.dessine_boutons);
    yield* this.appeler(QUEST.dessine_rouleau, { ax: d.rouleauHaut });
    yield* this.appeler(QUEST.dessine_rouleau, { ax: d.rouleauBas });

    // Au-dessus de la barre du haut.
    const haut = d.texteLigne;
    m.cx = haut;
    m.bx = d.rouleauHaut;
    if (d.rouleauHaut > haut) {
      m.di = (d.texteEcran - 0x10) & 0xffff;
      m.si = d.boiteOctetsLargeur;
      yield* this.appeler(QUEST.restaure_lignes, { cx: (d.rouleauHaut - haut) & 0xffff });
    }
    // Sous la barre du bas.
    const bas = (haut + (d.lignesFond << 3)) & 0xffff;
    m.cx = bas;
    m.dx = (d.lignesFond << 3) & 0xffff;
    m.ax = (d.rouleauBas + 0x10) & 0xffff;
    if (bas > m.ax) {
      m.cx = (bas - m.ax) & 0xffff;
      this.ligneEcran(m.ax, d.boiteX);
      m.di = m.bx;
      yield* this.appeler(QUEST.restaure_lignes);
    }
    if (d.messageAttendChoix !== 0) return;
    return this.sauter(QUEST.affiche_tampon);
  }

  // restaure_boite (0x8B7D) : remet le fond sur toute la hauteur de la boîte.
  *restaurerBoite() {
    const d = this.donnees;
    return yield* this.restaurerLignes(d.boiteHauteur, d.boiteEcran);
  }

  // restaure_lignes (0x8B85) : remet CX lignes du fond sauvé à partir de DI, sur la largeur de la
  // boîte.
  *restaurerLignes(lignes = this.machine.cx, position = this.machine.di) {
    const m = this.machine;
    m.cx = lignes;
    m.di = position;
    m.bp = this.donnees.boiteLargeur >> 1;
    m.ds = this.donnees.mot(SEGMENT_COPIE_FOND);
    return this.sauter(RECOPIE_LIGNES);
  }

  // dessine_rouleau (0x8B95) : une barre du parchemin à la ligne AX.
  *dessinerRouleau(ligne) {
    const d = this.donnees;
    this.ligneEcran(ligne, d.boiteX);
    d.ecranRouleau = this.machine.bx;
    yield* this.copierImage(SEGMENT.odds, ROULEAU.gauche, d.ecranRouleau, ROULEAU.taille, ROULEAU.taille);
    let milieux = d.colonnesFond >> 1 || 0x10000;
    while (milieux > 0) {
      d.ecranRouleau = (d.ecranRouleau + ROULEAU.taille) & 0xffff;
      yield* this.copierImage(SEGMENT.odds, ROULEAU.milieu, d.ecranRouleau, ROULEAU.taille, ROULEAU.taille);
      milieux--;
    }
    this.machine.cx = 0;
    d.ecranRouleau = (d.ecranRouleau + ROULEAU.taille) & 0xffff;
    yield* this.copierImage(SEGMENT.odds, ROULEAU.droite, d.ecranRouleau, ROULEAU.taille, ROULEAU.taille);
  }

  // dessine_boutons (0x8870) : chaque bouton, son rang dans DS:37E9.
  *dessinerBoutons() {
    const d = this.donnees;
    const premier = d.boutonsMessage;
    d.erreurFichier = 0;
    do {
      yield* this.appeler(QUEST.dessine_bouton, { bx: d.boutonsMessage });
      d.boutonsMessage = (d.boutonsMessage + TAILLE_BOUTON) & 0xffff;
      this.machine.bx = d.boutonsMessage;
      d.erreurFichier = (d.erreurFichier + 1) & 0xffff;
    } while (d.mot(d.boutonsMessage) !== FIN_TABLE);
    d.boutonsMessage = premier;
  }

  // dessine_bouton (0x8898) : le bouton BX (colonne, ligne, texte) ; pendant l'attente, éclairé
  // sous le curseur, et un clic dessus donne son rang ; le bouton droit répond FEh partout.
  *dessinerBouton(bouton) {
    const d = this.donnees;
    d.couleurTexte = COULEUR.texte;
    const texte = (d.mot((bouton + 2) & 0xffff) + TEXTES) & 0xffff;
    d.ecrireOctet(texte + 2, d.octet(bouton));
    d.ecrireOctet(texte + 1, d.octet((bouton + 1) & 0xffff));
    this.machine.bp = texte;
    if (d.messageAttendChoix !== 0) {
      if (d.commandes & COMMANDE.boutonDroit) d.choixMenu = CHOIX.annule;
      else if (this.texteSousCurseur(texte)) {
        this.eclairer();
        if (d.commandes & COMMANDE.clic) d.choixMenu = d.erreurFichier & 0xff;
      }
    }
    return this.sauter(QUEST.affiche_texte);
  }

  eclairer() {
    const d = this.donnees;
    d.couleurTexte = d.mot(MODE_VIDEO) === MODE_TANDY ? COULEUR.eclaireTandy : COULEUR.eclaire;
  }

  // attente_briefing (0x8827) : « JE COMPRENDS MENTOR », éclairé sous le curseur. Un clic dessus
  // et le bouton droit avancent chacun choix_menu de 1.
  *attenteBriefing() {
    const d = this.donnees;
    const m = this.machine;
    m.bx = TEXTE_BRIEFING;
    const texte = (d.mot(TEXTE_BRIEFING + TEXTES) + TEXTES) & 0xffff;
    m.si = texte;
    m.bp = texte;
    d.couleurTexte = COULEUR.texte;
    if (this.texteSousCurseur(texte)) {
      this.eclairer();
      if (d.commandes & COMMANDE.clic) d.choixMenu = (d.choixMenu + 1) & 0xff;
    }
    if (d.commandes & COMMANDE.boutonDroit) d.choixMenu = (d.choixMenu + 1) & 0xff;
    return this.sauter(QUEST.affiche_texte);
  }

  // texte_sous_curseur (0x5D9F) : le curseur est-il sur le texte BP (ligne et colonne aux octets 1
  // et 2, en caractères) ? Rend aussi ZF, que les appelants testent.
  texteSousCurseur(texte) {
    const d = this.donnees;
    const m = this.machine;
    m.si = (this.longueurTexte(texte) - 3) & 0xffff;
    d.longueurSousCurseur = m.si;
    m.ax = d.curseurX >> 3;
    const colonne = m.ax & 0xff;
    const debut = d.octet((texte + 2) & 0xffff);
    m.cx = (m.cx & 0xff00) | debut;
    if (colonne >= debut) {
      const fin = (debut + (d.longueurSousCurseur & 0xff)) & 0xff;
      m.cx = (m.cx & 0xff00) | fin;
      if (colonne < fin) {
        m.ax = d.curseurY >> 3;
        if ((m.ax & 0xff) === d.octet((texte + 1) & 0xffff)) { m.zf = 1; return true; }
      }
    }
    m.ax = (m.ax & 0xff00) | 1;
    m.zf = 0;
    return false;
  }

  // longueur_texte (0x449A) : SI = position du 0 final du texte BP (en partant de 1).
  longueurTexte(texte) {
    const d = this.donnees;
    let si = 1;
    while (d.octet((texte + si) & 0xffff) !== 0) {
      si = (si + 1) & 0xffff;
      if (si === 1) throw new Error(`texte ${texte.toString(16)} sans fin`);
    }
    this.machine.si = si;
    return si;
  }
}
