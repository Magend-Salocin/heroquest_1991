// Écrans hors du plateau de QUEST.EXE : armurerie, cartes des éléments, menus en liste.
// Écrans : original/notes/02-ecrans.md.

import { Module, QUEST, SEGMENT } from './module.js';
import { OCTET, MOT, definirVariables } from './donnees.js';

definirVariables({
  menuLignes: [0xabba, OCTET],
  menuCouleur: [0xabbb, OCTET],
  menuCouleurChoisie: [0xabbc, OCTET],
  menuListe: [0xabbd, MOT],
  herosSelectionne: [0x409e, OCTET],
  longueurSaisie: [0xab79, OCTET],
  colonneSaisie: [0xab64, OCTET],
  lettreSaisie: [0xab68, OCTET],
  sourisXZones: [0x47e7, MOT],
  sourisYZones: [0x47e9, MOT],
  fichierSegment: [0x3901, MOT],
  fichierOffset: [0x3903, MOT],
  fichierTaille: [0x3905, MOT],
  fichierNom: [0x3907, MOT],
  langue: [0x3194, OCTET],
});

const SEGMENT_SHOPSP = 0x5e25;
const TEXTES = 0x5fc1;
const MARQUE_ACHAT = { image: 0x5c00, taille: 32 };   // SHOPSP
const POSITIONS_ACHATS = 0xad03;         // positions des marques : 7 bits de +0x0E, 4 de +0x0F, puis le bit 7
const POSITION_BIT_7 = 0xad19;
const ZONES_ARMURERIE = 0xaaa4;
const NOMS_OBJETS = 0xac99;              // nom de l'objet de chaque zone (2 à 24)
const BANDEAU = { position: 0x4690, largeur: 0x90, hauteur: 8, texte: 0xac97 };   // (144, 56)
const ZONE_OBJET = { premiere: 2, derniere: 0x18 };
const ELEMENTS_SORTS = 0xac13;
// Cartes des éléments (image annexe, 48 × 64) : air, eau, feu, terre.
const CARTES_ELEMENTS = [[0x0000, 0x3238], [0x0c00, 0x32c8], [0x1800, 0x9638], [0x2400, 0x96c8]];
const CARTE = { largeur: 48, hauteur: 64 };
const LIGNES_MENU = 0xab88;              // adresse du texte de chaque ligne (25 au plus)
const LIGNES_MAX = 25;
const MODE_VIDEO = 0x3190;
const MODE_TANDY = 4;
const COULEUR_TANDY = 0x0c;
const CLIC = 0x10;
const CHOIX = { fin: 0xff };
const ECRAN_HEROS = 0x771c;              // boucle_heros, où reviennent les boutons de l'écran
const ZONES_HEROS = 0xaa22;              // 4 portraits, 4 boutons, flèche de retour
const SAUTS_HEROS = 0xaa6c;              // action de chaque zone
const ZONE_RETOUR = 0x12;
const PREMIER_BOUTON = 0x0a;             // zones des boutons (en jeu, plume, renouveler, disquette)
const AUCUN_HEROS = 0xff;
const BOUTON_DROIT = 0x20;
// Images de l'écran des héros : titre et marque « en jeu » (annexe), portraits (SHOPSP, 48 × 64,
// un jeu normal et un jeu sélectionné), boutons (annexe, 32 × 48).
const TITRE_HEROS = { image: 0x7a40, position: 0xd510, largeur: 32, hauteur: 16 };
const MARQUE_EN_JEU = { image: 0x7800, position: 0x20a8, largeur: 48, hauteur: 12 };
const PORTRAITS = { image: 0xb000, imageChoisie: 0x8000, position: 0x3228, largeur: 48, hauteur: 64, pas: 0xc00, ecart: 0x40 };
const PORTRAIT_CHOISI = 0x37f1;          // mot temporaire : image du portrait sélectionné
// Armurerie : titre (annexe), les 4 héros (ODDS&SOD, 32 × 45), les 12 objets (SHOPSP, 32 × 32, 3
// rangées de 4), le héros et son or ; table de sauts DS:ACB3 par zone ; bits et prix par zone (DS:AC13).
// Menu titre : logo (annexe, 224 × 68) et trois icônes (annexe, 48 × 64) : plateau, héros, armurerie.
const LOGO = { image: 0x7c40, position: 0x0a30, largeur: 0xe0, hauteur: 0x44 };
const ICONES_TITRE = [[0x3000, 0x75ac], [0x3c00, 0x7608], [0x4800, 0x7664]];
const ICONE_TITRE = { largeur: 48, hauteur: 64 };
const CURSEUR_TITRE = 0x2c20;
const ZONES_MENU_TITRE = 0xaa00;
const SAUTS_MENU_TITRE = 0xaa1a;
const QUITTER = 0x40;
// Choix de la quête : fichiers (noms en DS), menus en liste de EQUESTS.BIN (chargé en DS:0000,
// deux pages par langue, adresses en DS:0000 + 4 × langue).
const FICHIERS_QUETE = {
  odds: { vga: 0x5e59, ega: 0x5ef5 }, questb: { vga: 0xace1, ega: 0xacec },
  bordered: { vga: 0x5e9b, ega: 0x5f37 }, equests: 0xacf7,
};
const FICHIER_MAPS = { vga: 0x5e66, ega: 0x5f02 };
const FICHIER_MEN = { vga: 0x5ecb, ega: 0x5f67 };
const SOLS_ZONES = 0xa543;               // dalle de sol par zone
const CASES_SOL_COMBAT = [8, 12];        // cases de la fenêtre où le gros plan pose le sol
const INDEX_CASE_COURANTE = 0x3f93;
const SEGMENT_TAMPON = 0x1463;           // relatif au chargement
const SEGMENT_DONNEES = 0x97c;
const SEGMENT_ECRAN = 0x5e23;
const MESSAGE_DISQUETTE_2 = 0x250;
const MESSAGE_DISQUETTE_3 = 0x252;
const ECRAN_MENUS = {
  sauts: 0x3f2a, vga: 0x529b, ega: 0x53a6,
  fichiers: {
    vga: { fond: 0x5e9b, decompresses: [{ nom: 0x5e85, message: MESSAGE_DISQUETTE_2, vers: 0x5e25 }, { nom: 0x5e90, message: MESSAGE_DISQUETTE_2, vers: 0x5e27 }] },
    ega: { fond: 0x5f37, decompresses: [{ nom: 0x5f21, message: MESSAGE_DISQUETTE_2, vers: 0x5e25 }, { nom: 0x5f2c, message: MESSAGE_DISQUETTE_2, vers: 0x5e27 }] },
  },
};                                       // BORDERED, SHOPSP (vers seg_shopsp), SHOPMP (vers seg_annexe)
const ECRAN_PLATEAU = {
  sauts: 0x3f34, vga: 0x54ba, ega: 0x55c5,
  fichiers: {
    vga: { fond: 0x5e37, decompresses: [{ nom: 0x5e66, message: MESSAGE_DISQUETTE_3, vers: 0x5e27 }, { nom: 0x5e4d, message: MESSAGE_DISQUETTE_3, vers: 0x5e25 }] },
    ega: { fond: 0x5ed3, decompresses: [{ nom: 0x5f02, message: MESSAGE_DISQUETTE_3, vers: 0x5e27 }, { nom: 0x5ee9, message: MESSAGE_DISQUETTE_3, vers: 0x5e25 }] },
  },
};                                       // BOOK, MAPS (vers seg_annexe), SPRITES (vers seg_shopsp)
const MESSAGE_AUCUN_HEROS = 6;
const CORPS_HEROS = [0x4669, 0x4683, 0x469d, 0x46b7];   // +6 de chaque fiche
const PAGE_MENU = 0x37f7;                // mot temporaire : 4 × langue
const CHOIX_QUETE = { pageSuivante: 0x0e, retour: 0x0f, pagePrecedente: 0x0a, retourPage2: 0x0b, decalagePage2: 0x0e };
const BOUCLE_MENU_TITRE = 0x732a;
const BOUCLE_ARMURERIE = 0x807c;
const RETOUR_MENU = 0x732a;              // boucle du menu titre
const ATTENTE_ARMURERIE = 0x8185;        // cible de la table : rien de cliqué
const ACHAT = 0x81b3;
const CHOIX_HEROS_ARMURERIE = [0x81fd, 0x820f, 0x8221, 0x8233];
const SAUTS_ARMURERIE = 0xacb3;
const ACHATS = 0xac13;                   // par zone : bits (+0x0E, +0x0F), puis prix
const FICHE_HEROS_COURANT = 0x4637;      // ici, le numéro du héros (0 à 3) ; ailleurs, l'adresse de sa fiche
const IMAGE_CURSEUR = 0x47f1;
const CURSEUR_ARMURERIE = 0x2e20;
const TITRE_ARMURERIE = { image: 0x7a40, position: 0xd4c8, largeur: 32, hauteur: 16 };
const HEROS_ARMURERIE = { image: 0, pasImage: 0x5a0, position: 0xcb0, ecart: 0x40, largeur: 32, hauteur: 0x2d };
const OBJETS_ARMURERIE = { image: 0, pasImage: 0x400, position: 0x5308, ecart: 0x28, ligne: 0x3200, largeur: 32, hauteur: 32 };
const TEXTES_ARMURERIE = { heros: 0xac83, nom: 0xac93, or: 0xac87, finOr: 0xac8f, pieces: 0x152 };
const NOMS_TYPES = 0x434b;
const MESSAGE_DEJA_POSSEDE = 0;
const MESSAGE_TROP_CHER = 2;
const BOUTONS_HEROS = { image: 0x6000, position: 0x9148, largeur: 32, hauteur: 48, pas: 0x600, ecart: 0x30, nombre: 4 };
const COMMANDES_JOUEURS = 0x3195;        // type de commandes (souris, clavier...) de chaque joueur
const HEROS_EN_JEU = 0x44a0;
const CORPS_DEPART = 0x4394;
const ESPRIT_DEPART = 0xad1b;
const NOMS_HEROS = 0x45d7;
const NOM_SAISI = 0xabfa;
const LONGUEUR_NOM = 15;
const HEROS_NAIN = 1;                    // reçoit la trousse à outils (+0x0E bit 7)
const MESSAGE_RENOUVELE = 8;
// Cadre d'une boîte de texte (image annexe, 16 × 16).
const CADRE = { hautGauche: 0xb7c0, haut: 0xbbc0, hautDroit: 0xb8c0, gauche: 0xbec0, droit: 0xbcc0, basGauche: 0xbac0, bas: 0xbdc0, basDroit: 0xb9c0, taille: 16 };
const LIGNE_CADRE = 16 * 320;
const TEXTE_EMPLACEMENTS = 0x172;       // message dont les 8 boutons reçoivent les noms des emplacements
const MESSAGE_EMPLACEMENTS = 0x12;
const NOMS_EMPLACEMENTS = { taille: 0x88, nom: 0x11, nombre: 8, ecart: 3 };   // annexe : 8 noms par type de héros
const FICHES_EMPLACEMENTS = { debut: 0x220, parHeros: 0xd0, taille: 0x1a };
const CHOIX_RETOUR = 8;
const CHOIX_ANNULE = 0xfe;
const MESSAGE_SAUVEGARDE = 0x0c;         // SAUVEGARDER, CHARGER, ANNULER
const MESSAGE_DISQUETTE_DONNEES = 0x0e;
const MESSAGE_ERREUR_DISQUETTE = 0x18;
const CHOIX_SAUVEGARDE = { sauver: 0, charger: 1, annuler: 2 };
const NOM_QUEST_SAV = 0x5fb3;
const TAILLE_QUEST_SAV = 0x560;
const HANDLE_TEMPORAIRE = 0x37eb;        // position_tuile_carte, servant ici à garder le handle DOS
const ADRESSES_FICHES = 0x4341;
const NOM_SAUVE = 0x10;                  // nom gardé dans QUEST.SAV : 16 octets
const TAILLE_FICHE = 0x1a;
const FICHIER_SHOPMP = { vga: 0x5e90, ega: 0x5f2c };
const DOS = { ouvre: 0x3d, ferme: 0x3e, lit: 0x3f };
// Saisie d'un nom : clavier à l'écran (y de 80 à 89, colonnes de 8 pixels depuis x = 48 ; la
// colonne 27 efface), textes du cadre, de la saisie, de la lettre survolée et du bouton de fin.
const SAISIE = {
  zones: 0xab6d, cadre: 0xab2e, clavier: 0xab36, texte: 0xabf4, lettre: 0xab62, bouton: 0xab58,
  lettres: 0xab3c, yHaut: 0x50, yBas: 0x59, premiereColonne: 6, efface: 0x1b, longueur: 16, blanc: 0x5f,
};
const COULEUR_SAISIE = { cadreEga: 0x0e, cadreTandy: 0x07, bouton: 0x11, boutonSurvole: 0x26, boutonTandy: 0x0c };
const MODE_EGA = 6;
const MODE_VGA = 8;

export class Ecrans extends Module {
  // armurerie_survol (0x8245) : efface le bandeau (144, 56) et y écrit le nom de l'objet sous le
  // curseur.
  *survolArmurerie() {
    const d = this.donnees;
    const m = this.machine;
    yield* this.appeler(QUEST.restaure_rect_es, { cx: BANDEAU.hauteur, di: BANDEAU.position, bp: BANDEAU.largeur });
    yield* this.appeler(QUEST.affiche_texte, { bp: BANDEAU.texte });
    yield* this.appeler(QUEST.zone_sous_curseur, { si: ZONES_ARMURERIE });
    if (m.bx < ZONE_OBJET.premiere || m.bx > ZONE_OBJET.derniere) return;
    m.si = d.mot((m.bx + NOMS_OBJETS) & 0xffff);
    return this.sauter(QUEST.affiche_chaine_sans_fond);
  }

  // marque_achats (0x8270) : la marque sur chaque objet déjà acheté par la fiche DI (+0x0E bits 0
  // à 6, +0x0F bits 0 à 3, puis +0x0E bit 7).
  *marquerAchats(fiche) {
    const d = this.donnees;
    const m = this.machine;
    m.di = fiche;
    yield* this.marquerBits(d.octet(fiche + 0x0e), 7, POSITIONS_ACHATS);
    m.di = fiche;
    yield* this.marquerBits(d.octet(fiche + 0x0f), 4, m.bx);
    m.di = fiche;
    if (!(d.octet(fiche + 0x0e) & 0x80)) return;
    yield* this.copierImage(SEGMENT_SHOPSP, MARQUE_ACHAT.image, d.mot(POSITION_BIT_7), MARQUE_ACHAT.taille, MARQUE_ACHAT.taille);
  }

  // marque_bits (0x82B1) : pour chacun des CX bits de AL, la marque à la position du mot BX.
  *marquerBits(bits, nombre, positions) {
    const d = this.donnees;
    const m = this.machine;
    let n = nombre || 0x10000;
    while (n > 0) {
      const pose = bits & 1;
      bits >>= 1;
      if (pose) {
        yield* this.copierImage(SEGMENT_SHOPSP, MARQUE_ACHAT.image, d.mot(positions), MARQUE_ACHAT.taille, MARQUE_ACHAT.taille);
      }
      positions = (positions + 2) & 0xffff;
      n--;
    }
    m.ax = (m.ax & 0xff00) | bits;
    m.bx = positions;
    m.cx = 0;
  }

  // dessine_elements (0x82E0) : le fond, puis la carte de chaque élément encore libre.
  *dessinerElements() {
    const d = this.donnees;
    yield* this.appeler(QUEST.fond_vers_tampon);
    for (const [numero, [image, position]] of CARTES_ELEMENTS.entries()) {
      if (d.octet(ELEMENTS_SORTS + numero) !== 0) continue;
      yield* this.copierImage(SEGMENT.annexe, image, position, CARTE.largeur, CARTE.hauteur);
    }
  }

  // menu_liste (0x8379) : menu de lignes de texte (SI : +6 couleur, +8 nombre de lignes, +9 couleur
  // de la ligne sous le curseur, +0x0A les textes). Rend dans choix_menu le numéro (à partir de 1)
  // de la ligne choisie. Bogues : une fois une ligne survolée, le numéro reste, et un clic hors des
  // lignes la choisit ; après la ligne survolée, les suivantes comparent leur ligne à ce numéro.
  *menuListe(menu) {
    const d = this.donnees;
    const m = this.machine;
    d.menuListe = menu;
    d.menuLignes = d.octet(menu + 8);
    d.choixMenu = 0;
    d.menuCouleur = d.octet(menu + 6);
    const choisie = d.mot(MODE_VIDEO) === MODE_TANDY ? COULEUR_TANDY : d.octet(menu + 9);
    m.ax = (m.ax & 0xff00) | choisie;
    d.menuCouleurChoisie = choisie;
    for (let i = 0; i < LIGNES_MAX; i++) d.ecrireMot(LIGNES_MENU + 2 * i, 0xffff);
    m.es = (m.L + 0x97c) & 0xffff;
    yield* this.appeler(QUEST.efface_boite, { si: menu, di: LIGNES_MENU + 2 * LIGNES_MAX, cx: 0, ax: 0xffff });
    m.si = menu;

    let texte = (menu + 0x0a) & 0xffff;
    let ligne = LIGNES_MENU;
    for (let n = d.menuLignes || 0x10000; n > 0; n--) {
      d.ecrireMot(ligne, texte);
      yield* this.appeler(QUEST.affiche_texte, { bp: texte, di: ligne, cx: n });
      texte = (m.bp + 1) & 0xffff;
      ligne = (ligne + 2) & 0xffff;
    }
    m.bp = texte;
    m.di = ligne;
    m.cx = 0;
    yield* this.appeler(QUEST.sauve_tampon);

    do {
      yield* this.appeler(QUEST.curseur_dessine);
      yield* this.appeler(QUEST.affiche_tampon);
      yield* this.appeler(QUEST.curseur_efface);
      yield* this.appeler(QUEST.lit_commandes);
      yield* this.dessinerLignesMenu();
    } while (!(d.commandes & CLIC) || d.choixMenu === 0);
    return this.sauter(QUEST.son_clic);
  }

  // Les lignes du menu, celle sous le curseur dans sa couleur ; la comparaison se fait sur AL.
  *dessinerLignesMenu() {
    const d = this.donnees;
    const m = this.machine;
    let al = (d.curseurY >> 3) & 0xff;
    let ah = (d.curseurY >> 11) & 0xff;
    m.si = d.menuListe;
    let ligne = LIGNES_MENU;
    const total = d.menuLignes || 0x10000;
    for (let n = total; n > 0; n--) {
      const texte = d.mot(ligne);
      ah = d.menuCouleur;
      if (al === d.octet((texte + 1) & 0xffff)) {
        ah = d.menuCouleurChoisie;
        al = (d.menuLignes - (n & 0xff) + 1) & 0xff;
        d.choixMenu = al;
      }
      d.couleurTexte = ah;
      const sauves = { ax: (ah << 8) | al, bx: m.bx, cx: n & 0xffff, dx: m.dx, di: ligne, si: m.si, es: m.es, ds: m.ds };
      yield* this.appeler(QUEST.affiche_texte, { bp: texte, ax: sauves.ax, cx: sauves.cx, di: ligne });
      Object.assign(m, sauves);
      m.bp = texte;
      ligne = (ligne + 2) & 0xffff;
    }
    m.di = ligne;
    m.cx = 0;
  }

  // choisit_heros_1 à 4 (0x7887, 0x7895, 0x78A3, 0x78B1) : sélectionne le héros n et passe au type
  // de commandes de son joueur.
  choisirHeros(numero) {
    const d = this.donnees;
    d.herosSelectionne = numero;
    const commandes = d.octet(COMMANDES_JOUEURS + numero);
    this.machine.ax = (this.machine.ax & 0xff00) | commandes;
    d.commandeType = commandes;
    return this.sauter(ECRAN_HEROS);
  }

  // heros_en_jeu (0x78BF) : met le héros sélectionné en jeu, ou l'en retire.
  herosEnJeu() {
    const d = this.donnees;
    const numero = d.herosSelectionne;
    this.machine.bx = numero;
    d.ecrireOctet(HEROS_EN_JEU + numero, d.octet(HEROS_EN_JEU + numero) ^ 0xff);
    return this.sauter(ECRAN_HEROS);
  }

  // heros_renouvele (0x78CD) : le héros sélectionné repart de zéro (corps et esprit de départ, ni
  // or ni équipement ; le nain garde sa trousse à outils), « LE PERSONNAGE A ETE RENOUVELE ».
  *herosRenouvele() {
    const d = this.donnees;
    const m = this.machine;
    const numero = d.herosSelectionne;
    this.compter(2);
    yield* this.appeler(QUEST.fiche_personnage, { al: numero });
    const fiche = m.si;
    m.bx = numero;
    m.ax = d.mot(CORPS_DEPART + numero);
    d.ecrireOctet(fiche + 6, m.ax);
    m.ax = (m.ax & 0xff00) | d.octet(ESPRIT_DEPART + numero);
    d.ecrireOctet(fiche + 7, m.ax);
    for (const champ of [0x0e, 0x0f, 0x0d]) d.ecrireOctet(fiche + champ, 0);
    d.ecrireMot(fiche + 9, 0);
    for (const champ of [0x11, 0x12, 0x13]) d.ecrireOctet(fiche + champ, 0);
    d.ecrireOctet(fiche + 0x19, numero);
    this.compter(16);
    if (d.herosSelectionne === HEROS_NAIN) {
      d.ecrireOctet(fiche + 0x0e, d.octet(fiche + 0x0e) | 0x80);
      this.compter(1);
    } else {
      yield* this.sautPris();
    }
    this.compter(2);
    yield* this.appeler(QUEST.affiche_message, { bx: MESSAGE_RENOUVELE });
    this.compter(1);
    return this.sauter(ECRAN_HEROS);
  }

  // heros_nomme (0x791B) : saisie du nom (15 caractères), puis le héros est mis en jeu.
  *herosNomme() {
    const d = this.donnees;
    const m = this.machine;
    const transparent = d.mot(0x3759);
    d.texteTransparent = 0;
    this.compter(3);
    yield* this.appeler(QUEST.saisie_texte);
    d.ecrireMot(0x3759, transparent);
    const numero = d.herosSelectionne;
    const nom = d.mot(NOMS_HEROS + 2 * numero);
    for (let i = 0; i < LONGUEUR_NOM; i++) d.ecrireOctet(nom + i, d.octet(NOM_SAISI + i));
    m.es = (m.L + 0x97c) & 0xffff;
    m.si = NOM_SAISI + LONGUEUR_NOM;
    m.di = (nom + LONGUEUR_NOM) & 0xffff;
    m.cx = 0;
    m.bx = numero;
    d.ecrireOctet(HEROS_EN_JEU + numero, 0xff);
    this.compter(16 + LONGUEUR_NOM);       // dont rep movsb
    return this.sauter(ECRAN_HEROS);
  }

  // dessine_cadre (0x7BFA) : cadre de la boîte de texte SI (ligne, colonne en caractères ; +2 et +4 :
  // hauteur et largeur, arrondies au double caractère), à 16 pixels autour du texte.
  *dessinerCadre(boite) {
    const d = this.donnees;
    const m = this.machine;
    const y = (((d.octet(boite) << 3) & 0xff) - 0x10) & 0xffff;
    const x = (((d.octet(boite + 1) << 3) & 0xff) | (y & 0xff00)) - 0x10 & 0xffff;
    this.jeu.boiteMessage.ligneEcran(y, x);
    d.erreurFichier = m.bx;
    d.positionTuileCarte = ((d.mot(boite + 2) + 2) & 0xffff) >> 1;
    d.ligneCarte = ((d.mot(boite + 4) + 2) & 0xffff) >> 1;
    d.colonneCarte = (d.ligneCarte * 16 + 0x10) & 0xffff;
    const tuile = (image, position) => this.copierImage(SEGMENT.annexe, image, position, CADRE.taille, CADRE.taille);
    const avancer = (pas) => { d.erreurFichier = (d.erreurFichier + pas) & 0xffff; };

    yield* tuile(CADRE.hautGauche, d.erreurFichier);
    const coin = d.erreurFichier;
    for (let n = d.ligneCarte || 0x10000; n > 0; n--) {
      avancer(CADRE.taille);
      yield* tuile(CADRE.haut, d.erreurFichier);
    }
    avancer(CADRE.taille);
    yield* tuile(CADRE.hautDroit, d.erreurFichier);
    d.erreurFichier = coin;
    avancer(LIGNE_CADRE);
    for (let n = d.positionTuileCarte || 0x10000; n > 0; n--) {
      const ligne = d.erreurFichier;
      yield* tuile(CADRE.gauche, ligne);
      yield* tuile(CADRE.droit, (ligne + d.colonneCarte) & 0xffff);
      d.erreurFichier = ligne;
      avancer(LIGNE_CADRE);
    }
    yield* tuile(CADRE.basGauche, d.erreurFichier);
    for (let n = d.ligneCarte || 0x10000; n > 0; n--) {
      avancer(CADRE.taille);
      yield* tuile(CADRE.bas, d.erreurFichier);
    }
    avancer(CADRE.taille);
    yield* tuile(CADRE.basDroit, d.erreurFichier);
  }

  // sauvegarde_menu (0x7954) : sauver le héros sélectionné dans QUEST.SAV, ou l'y reprendre. Le
  // fichier entier est lu dans l'image annexe ; s'il manque ou se lit mal à la sauvegarde, il est
  // recréé (sauve_quest_sav). Le joueur choisit l'emplacement (liste_emplacements), nom et fiche
  // sont copiés, et le fichier réécrit (en boucle tant que l'écriture échoue). L'image annexe est
  // ensuite rechargée (SHOPMP), puis retour à l'écran des héros.
  *sauvegardeMenu() {
    const d = this.donnees;
    const m = this.machine;
    this.compter(1);
    yield* this.appeler(QUEST.attend_relache);
    this.compter(2);
    yield* this.appeler(QUEST.affiche_message, { bx: MESSAGE_SAUVEGARDE });
    const choix = d.choixMenu;
    this.compter(2);
    if (choix === CHOIX_ANNULE) {
      this.compter(1);
      return this.sauter(ECRAN_HEROS);
    }
    yield* this.sautPris();
    this.compter(2);
    if (choix === CHOIX_SAUVEGARDE.annuler) {
      this.compter(1);
      return this.sauter(ECRAN_HEROS);
    }
    yield* this.sautPris();
    this.compter(2);
    if (choix === CHOIX_SAUVEGARDE.charger) {
      this.compter(1);
      yield* this.sautPris();
      yield* this.chargerHeros();
    } else {
      yield* this.sautPris();
      yield* this.sauverHeros();
    }
    return yield* this.rechargerShopmp();
  }

  // Sauvegarde : QUEST.SAV lu (ou recréé), l'emplacement choisi, puis l'écriture.
  *sauverHeros() {
    const d = this.donnees;
    const m = this.machine;
    this.compter(2);
    yield* this.appeler(QUEST.affiche_message, { bx: MESSAGE_DISQUETTE_DONNEES });
    this.compter(1);
    yield* this.appeler(QUEST.clavier_retire);
    let lu = (yield* this.lireQuestSav(false)) === null;
    for (;;) {
      if (!lu) {
        yield* this.sautPris();
        this.compter(1);
        yield* this.appeler(QUEST.sauve_quest_sav);
        this.compter(1);
        yield* this.sautPris();
      }
      lu = false;
      this.compter(1);
      yield* this.appeler(QUEST.clavier_installe);
      this.compter(1);
      yield* this.appeler(QUEST.liste_emplacements);
      this.compter(2);
      if (d.choixMenu === CHOIX_RETOUR) {
        this.compter(1);
        yield* this.sautPris();
        return;
      }
      yield* this.sautPris();
      break;
    }
    // Le nom (DS) puis la fiche du héros vers l'emplacement : DI le nom, SI la fiche (rendus par
    // liste_emplacements).
    const rang = 2 * d.herosSelectionne;
    m.bx = rang;
    const fiche = m.si;
    m.es = d.mot(SEGMENT.annexe);
    this.copierOctets(d.mot(NOMS_HEROS + rang), m.ds, m.di, m.es, NOM_SAUVE);
    m.di = fiche;
    this.copierOctets(d.mot(ADRESSES_FICHES + rang), m.ds, m.di, m.es, TAILLE_FICHE);
    this.compter(15 + NOM_SAUVE + TAILLE_FICHE);
    for (;;) {
      d.fichierNom = NOM_QUEST_SAV;
      d.fichierOffset = 0;
      d.fichierTaille = TAILLE_QUEST_SAV;
      m.ax = d.mot(SEGMENT.annexe);
      d.fichierSegment = m.ax;
      this.compter(6);
      yield* this.appeler(QUEST.sauve_fichier);
      this.compter(2);
      if (d.erreurFichier === 0) {
        this.compter(1);
        yield* this.sautPris();
        return;
      }
      yield* this.sautPris();
      this.compter(2);
      yield* this.appeler(QUEST.affiche_message, { bx: MESSAGE_ERREUR_DISQUETTE });
      this.compter(1);
      yield* this.sautPris();
    }
  }

  // Chargement : QUEST.SAV lu, l'emplacement choisi, puis son nom et sa fiche vers le héros.
  // Erreur de lecture : « IL Y A UNE ERREUR DE DISQUETTE ».
  *chargerHeros() {
    const d = this.donnees;
    const m = this.machine;
    this.compter(2);
    yield* this.appeler(QUEST.affiche_message, { bx: MESSAGE_DISQUETTE_DONNEES });
    this.compter(1);
    yield* this.appeler(QUEST.clavier_retire);
    const echec = yield* this.lireQuestSav(true);
    if (echec !== null) {
      if (echec !== 'fermeture') yield* this.sautPris();     // la fermeture ratée tombe sur le message
      this.compter(1);
      yield* this.appeler(QUEST.clavier_installe);
      this.compter(2);
      yield* this.appeler(QUEST.affiche_message, { bx: MESSAGE_ERREUR_DISQUETTE });
      this.compter(1);
      yield* this.sautPris();
      return;
    }
    yield* this.sautPris();
    this.compter(1);
    yield* this.appeler(QUEST.clavier_installe);
    this.compter(1);
    yield* this.appeler(QUEST.liste_emplacements);
    this.compter(2);
    if (d.choixMenu === CHOIX_RETOUR) {
      this.compter(1);
      yield* this.sautPris();
      return;
    }
    yield* this.sautPris();
    const rang = 2 * d.herosSelectionne;
    m.bx = rang;
    const fiche = m.si;
    const annexe = d.mot(SEGMENT.annexe);
    m.es = (m.L + SEGMENT_DONNEES) & 0xffff;
    m.si = m.di;
    m.di = d.mot(NOMS_HEROS + rang);
    this.copierOctets(m.si, annexe, m.di, m.es, NOM_SAUVE);
    m.si = fiche;
    m.di = d.mot(ADRESSES_FICHES + rang);
    this.copierOctets(m.si, annexe, m.di, m.es, TAILLE_FICHE);
    this.compter(28 + NOM_SAUVE + TAILLE_FICHE);
  }

  // QUEST.SAV lu en entier dans l'image annexe par DOS (handle gardé en DS:37EB). Rend null, ou
  // l'étape qui a échoué ('ouverture', 'lecture', 'fermeture') ; les sauts qui suivent le dernier
  // test restent à l'appelant. Les deux copies du code ne testent pas l'ouverture de la même façon.
  *lireQuestSav(chargement) {
    const d = this.donnees;
    const m = this.machine;
    m.dx = NOM_QUEST_SAV;
    m.ax = DOS.ouvre << 8;
    this.compter(4);
    yield* this.interrompre(0x21);
    this.compter(1);
    if (m.cf) {
      if (!chargement) this.compter(1);       // sauvegarde : jae non pris, puis jmp
      return 'ouverture';
    }
    if (!chargement) yield* this.sautPris();
    d.ecrireMot(HANDLE_TEMPORAIRE, m.ax);
    m.bx = m.ax;
    m.cx = 0xffff;
    m.dx = 0;
    const ds = m.ds;
    m.ds = d.mot(SEGMENT.annexe);
    m.ax = DOS.lit << 8 | (m.ax & 0xff);
    this.compter(11);
    yield* this.interrompre(0x21);
    m.ds = ds;
    this.compter(2);
    if (m.cf) return 'lecture';
    m.bx = d.mot(HANDLE_TEMPORAIRE);
    m.ax = (DOS.ferme << 8) | (m.ax & 0xff);
    this.compter(3);
    yield* this.interrompre(0x21);
    this.compter(1);
    return m.cf ? 'fermeture' : null;
  }

  // n octets de seg:source vers es:destination (rep movsb) ; SI et DI avancés, CX à 0.
  copierOctets(source, segmentSource, destination, segmentDestination, n) {
    const m = this.machine;
    for (let i = 0; i < n; i++) m.wb(segmentDestination, (destination + i) & 0xffff, m.rb(segmentSource, (source + i) & 0xffff));
    m.si = (source + n) & 0xffff;
    m.di = (destination + n) & 0xffff;
    m.cx = 0;
  }

  // Fin de sauvegarde_menu : SHOPMP rechargé dans l'image annexe, puis l'écran des héros.
  *rechargerShopmp() {
    const d = this.donnees;
    const vga = d.mot(MODE_VIDEO) === MODE_VGA;
    this.compter(2);
    if (!vga) yield* this.sautPris();
    const tampon = (this.machine.L + SEGMENT_TAMPON) & 0xffff;
    yield* this.chargerCompte(vga ? FICHIER_SHOPMP.vga : FICHIER_SHOPMP.ega, tampon, MESSAGE_DISQUETTE_2, { decompresserVers: d.mot(SEGMENT.annexe) });
    this.compter(1);
    return this.sauter(ECRAN_HEROS);
  }

  // liste_emplacements (0x7B7A) : les 8 emplacements de QUEST.SAV pour le type du héros
  // sélectionné, en boutons d'un message. Rend DI le nom et SI la fiche de l'emplacement choisi
  // (DI seul, au début des noms, pour le retour ou le bouton droit).
  *listeEmplacements() {
    const d = this.donnees;
    const m = this.machine;
    const numero = d.herosSelectionne;
    const noms = numero * NOMS_EMPLACEMENTS.taille;
    let boutons = (d.mot(TEXTE_EMPLACEMENTS + TEXTES) + TEXTES + 3) & 0xffff;
    const annexe = d.mot(SEGMENT.annexe) * 16;
    let source = noms;
    for (let n = 0; n < NOMS_EMPLACEMENTS.nombre; n++) {
      for (let i = 0; i < NOMS_EMPLACEMENTS.nom; i++) {
        d.ecrireOctet(boutons + i, m.mem[annexe + ((source + i) & 0xffff)]);
      }
      source += NOMS_EMPLACEMENTS.nom;
      boutons = (boutons + NOMS_EMPLACEMENTS.nom + NOMS_EMPLACEMENTS.ecart) & 0xffff;
    }
    m.ax = noms;
    m.dx = 0;
    m.cx = 0;
    m.si = (noms + NOMS_EMPLACEMENTS.taille) & 0xffff;
    m.di = boutons;
    m.es = (m.L + 0x97c) & 0xffff;
    yield* this.appeler(QUEST.affiche_message, { bx: MESSAGE_EMPLACEMENTS });
    m.di = noms;
    const choix = d.choixMenu;
    if (choix === CHOIX_RETOUR || choix === CHOIX_ANNULE) return;
    m.di = (noms + choix * NOMS_EMPLACEMENTS.nom) & 0xffff;
    m.si = (FICHES_EMPLACEMENTS.debut + numero * FICHES_EMPLACEMENTS.parHeros + choix * FICHES_EMPLACEMENTS.taille) & 0xffff;
    m.ax = choix * FICHES_EMPLACEMENTS.taille;
    m.cx = FICHES_EMPLACEMENTS.taille;
    m.dx = 0;
  }

  // saisie_fin (0x7F4F) : zone de fin de la saisie : le texte DS:ABFA s'arrête après BX + 1
  // caractères, choix_menu = FFh.
  *saisieFin() {
    const d = this.donnees;
    const m = this.machine;
    m.si = NOM_SAISI;
    m.bx = (m.bx + 1) & 0xffff;
    d.ecrireOctet((m.bx + NOM_SAISI) & 0xffff, 0);
    d.choixMenu = 0xff;
    yield* this.appeler(QUEST.attend_relache_boutons);
    yield* this.appeler(QUEST.son_clic);
  }

  // saisie_texte (0x7D86) : saisie d'un nom (16 caractères au plus, en DS:ABFA) au clavier à
  // l'écran. Un clic sur une lettre l'ajoute, sur la colonne 27 efface la dernière ; la lettre sous
  // le curseur s'affiche à part. La saisie finit par la zone de fin (saisie_fin, via clic_tour).
  *saisieTexte() {
    const d = this.donnees;
    const m = this.machine;
    const mode = d.mot(MODE_VIDEO);
    const couleurCadre = (adresse) => {
      if (mode === MODE_EGA) d.ecrireOctet(adresse, COULEUR_SAISIE.cadreEga);
      if (mode === MODE_TANDY) d.ecrireOctet(adresse, COULEUR_SAISIE.cadreTandy);
    };
    d.choixMenu = 0;
    d.longueurSaisie = 0;
    d.adresseZonesActives = SAISIE.zones;
    for (let i = 0; i < SAISIE.longueur; i++) d.ecrireOctet(NOM_SAISI + i, 0);
    m.es = (m.L + 0x97c) & 0xffff;
    m.ax &= 0xff00;
    m.di = NOM_SAISI + SAISIE.longueur;
    m.cx = 0;
    couleurCadre(SAISIE.cadre + 7);
    yield* this.appeler(QUEST.dessine_cadre, { si: SAISIE.cadre });
    yield* this.appeler(QUEST.efface_boite, { si: SAISIE.cadre });
    couleurCadre(SAISIE.clavier + 2);
    yield* this.appeler(QUEST.affiche_texte, { bp: SAISIE.clavier });
    couleurCadre(SAISIE.texte + 2);
    yield* this.appeler(QUEST.affiche_texte, { bp: SAISIE.texte });
    yield* this.appeler(QUEST.sauve_tampon);

    let etape = 'affiche';
    for (;;) {
      if (etape === 'lire') {
        yield* this.appeler(QUEST.lit_commandes);
        yield* this.appeler(QUEST.curseur_memorise);
        if (d.sourisYZones < SAISIE.yHaut || d.sourisYZones > SAISIE.yBas) {
          yield* this.appeler(QUEST.clic_tour);
          if (d.choixMenu === CHOIX.fin) return this.sauter(QUEST.son_clic);
          etape = 'affiche';
          continue;
        }
        const x = d.sourisXZones >> 3;
        d.colonneSaisie = x;
        const colonne = (x - SAISIE.premiereColonne) & 0xff;
        m.bx = (x & 0xff00) | colonne;
        d.choixMenu = colonne;
        if (colonne > SAISIE.efface) { etape = 'affiche'; continue; }
        let lettre = d.octet((m.bx + SAISIE.lettres) & 0xffff);
        m.ax = (m.ax & 0xff00) | lettre;
        d.lettreSaisie = lettre;
        etape = 'survol';
        if (d.commandes & CLIC) {
          let rang = d.longueurSaisie;
          m.bx = rang;
          if (d.choixMenu === SAISIE.efface) {
            if (rang !== 0) {
              d.longueurSaisie = d.longueurSaisie - 1;
              rang--;
              lettre = SAISIE.blanc;
              etape = 'ecrire';
            }
          } else if (rang < SAISIE.longueur) {
            d.longueurSaisie = d.longueurSaisie + 1;
            etape = 'ecrire';
          }
          if (etape === 'ecrire') {
            m.bx = rang & 0xffff;
            m.ax = (m.ax & 0xff00) | lettre;
            d.ecrireOctet((rang + NOM_SAISI) & 0xffff, lettre);
            yield* this.appeler(QUEST.son_clic);
            yield* this.appeler(QUEST.attend_relache_boutons);
            if (mode === MODE_TANDY) d.ecrireOctet(SAISIE.texte + 2, COULEUR_SAISIE.cadreTandy);
            yield* this.appeler(QUEST.affiche_texte, { bp: SAISIE.texte });
            yield* this.appeler(QUEST.sauve_tampon);
            etape = 'survol';
          }
        }
      }
      if (etape === 'survol') {
        if (mode !== MODE_VGA) {
          d.ecrireOctet(SAISIE.lettre + 9, COULEUR_SAISIE.cadreEga);
          d.ecrireOctet(SAISIE.lettre + 5, COULEUR_SAISIE.cadreEga);
          if (mode === MODE_TANDY) {
            d.ecrireOctet(SAISIE.lettre + 9, COULEUR_SAISIE.cadreTandy);
            d.ecrireOctet(SAISIE.lettre + 5, COULEUR_SAISIE.cadreTandy);
            d.ecrireOctet(SAISIE.lettre + 4, COULEUR_SAISIE.boutonTandy);
          }
        }
        yield* this.appeler(QUEST.affiche_texte, { bp: SAISIE.lettre });
        d.choixMenu = (d.choixMenu + 1) & 0xff;
      }
      // Le bouton de fin, éclairé sous le curseur ; la lettre survolée effacée au tour suivant.
      const x = d.sourisXZones;
      const y = d.sourisYZones;
      m.dx = x;
      let couleur = COULEUR_SAISIE.bouton;
      const z = SAISIE.zones;
      if (x >= d.mot(z) && x <= d.mot(z + 2) && y >= d.mot(z + 4) && y <= d.mot(z + 6)) {
        couleur = mode === MODE_TANDY ? COULEUR_SAISIE.boutonTandy : COULEUR_SAISIE.boutonSurvole;
      }
      m.ax = (m.ax & 0xff00) | couleur;
      m.si = z;
      if (mode !== MODE_VGA) d.ecrireOctet(SAISIE.bouton + 2, COULEUR_SAISIE.cadreEga);
      d.ecrireOctet(SAISIE.bouton + 1, couleur);
      if (mode === MODE_TANDY) d.ecrireOctet(SAISIE.bouton + 2, COULEUR_SAISIE.cadreTandy);
      yield* this.appeler(QUEST.affiche_texte, { bp: SAISIE.bouton });
      yield* this.appeler(QUEST.curseur_dessine);
      yield* this.appeler(QUEST.affiche_tampon);
      yield* this.appeler(QUEST.curseur_efface);
      etape = 'lire';
      if (d.choixMenu === 0 || d.choixMenu > SAISIE.efface + 1) continue;
      d.choixMenu = d.choixMenu - 1;
      yield* this.appeler(QUEST.affiche_texte, { bp: SAISIE.clavier });
      d.choixMenu = 0;
    }
  }

  // ecran_heros (0x7717) et boucle_heros (0x771C) : les quatre portraits (marqués s'ils sont en jeu,
  // le sélectionné en couleur), les boutons s'il y a un héros sélectionné, puis l'attente d'un clic.
  // Sans héros sélectionné, seuls les portraits et la flèche de retour répondent ; le bouton droit
  // vaut la flèche. Chaque zone saute à son action (table DS:AA6C), qui revient ici.
  *ecranHeros(depuisDebut) {
    const d = this.donnees;
    const m = this.machine;
    // Le compte suit les blocs du code généré (12 : préparation et appel de copie_image ; 1 : pop ds),
    // avec un retour à la machine à chaque saut pris : l'attente du clic peut durer longtemps.
    const copier = function* (segment, image, position, largeur, hauteur, avant = 12) {
      this.compter(avant);
      yield* this.copierImage(segment, image, position, largeur, hauteur);
    }.bind(this);
    if (depuisDebut) {
      d.herosSelectionne = AUCUN_HEROS;
      this.compter(1);
    }
    this.compter(1);
    yield* this.appeler(QUEST.fond_vers_tampon);
    yield* copier(SEGMENT.annexe, TITRE_HEROS.image, TITRE_HEROS.position, TITRE_HEROS.largeur, TITRE_HEROS.hauteur);
    d.erreurFichier = 0;
    d.positionTuileCarte = MARQUE_EN_JEU.position;
    d.ligneCarte = PORTRAITS.image;
    d.colonneCarte = PORTRAITS.position;
    d.ecrireMot(PORTRAIT_CHOISI, PORTRAITS.imageChoisie);
    this.compter(6);
    for (;;) {
      const numero = d.erreurFichier;
      m.bx = numero;
      this.compter(3);
      if (d.octet((numero + HEROS_EN_JEU) & 0xffff) !== 0) {
        yield* copier(SEGMENT.annexe, MARQUE_EN_JEU.image, d.positionTuileCarte, MARQUE_EN_JEU.largeur, MARQUE_EN_JEU.hauteur);
        this.compter(1);
      } else {
        yield* this.sautPris();
      }
      this.compter(3);
      if ((d.erreurFichier & 0xff) === d.herosSelectionne) {
        yield* this.sautPris();
        yield* copier(SEGMENT_SHOPSP, d.mot(PORTRAIT_CHOISI), d.colonneCarte, PORTRAITS.largeur, PORTRAITS.hauteur);
        this.compter(1);
      } else {
        yield* copier(SEGMENT_SHOPSP, d.ligneCarte, d.colonneCarte, PORTRAITS.largeur, PORTRAITS.hauteur);
        this.compter(2);
        yield* this.sautPris();
      }
      d.erreurFichier = (d.erreurFichier + 1) & 0xffff;
      d.positionTuileCarte = (d.positionTuileCarte + PORTRAITS.ecart) & 0xffff;
      d.ligneCarte = (d.ligneCarte + PORTRAITS.pas) & 0xffff;
      d.colonneCarte = (d.colonneCarte + PORTRAITS.ecart) & 0xffff;
      d.ecrireMot(PORTRAIT_CHOISI, (d.mot(PORTRAIT_CHOISI) + PORTRAITS.pas) & 0xffff);
      this.compter(7);
      if (d.erreurFichier === 4) break;
      this.compter(1);
      yield* this.sautPris();
    }
    yield* this.sautPris();
    this.compter(2);
    if (d.herosSelectionne <= 3) {
      d.erreurFichier = BOUTONS_HEROS.image;
      d.positionTuileCarte = BOUTONS_HEROS.position;
      this.compter(3);
      for (let n = BOUTONS_HEROS.nombre; ; ) {
        yield* copier(SEGMENT.annexe, d.erreurFichier, d.positionTuileCarte, BOUTONS_HEROS.largeur, BOUTONS_HEROS.hauteur, 13);
        d.erreurFichier = (d.erreurFichier + BOUTONS_HEROS.pas) & 0xffff;
        d.positionTuileCarte = (d.positionTuileCarte + BOUTONS_HEROS.ecart) & 0xffff;
        n--;
        m.cx = n;
        this.compter(5);
        if (n === 0) break;
        yield* this.sautPris();
      }
    } else {
      yield* this.sautPris();
    }
    this.compter(1);
    yield* this.appeler(QUEST.sauve_tampon);

    let zone;
    for (;;) {
      for (const routine of [QUEST.curseur_memorise, QUEST.curseur_dessine, QUEST.affiche_tampon, QUEST.curseur_efface, QUEST.lit_commandes]) {
        this.compter(1);
        yield* this.appeler(routine);
      }
      this.compter(2);
      if (d.commandes & BOUTON_DROIT) {
        this.compter(1);
        yield* this.sautPris();
        zone = ZONE_RETOUR;
        this.compter(1);
        break;
      }
      yield* this.sautPris();
      this.compter(2);
      yield* this.appeler(QUEST.zone_cliquee, { si: ZONES_HEROS });
      zone = m.bx;
      // Chaque test est un bloc de 2 ; un saut pris rend la main à la machine.
      this.compter(2);
      if (zone > ZONE_RETOUR) { yield* this.sautPris(); continue; }
      this.compter(2);
      if (zone < 2) { yield* this.sautPris(); continue; }
      this.compter(2);
      if (d.herosSelectionne < 4) { yield* this.sautPris(); break; }
      this.compter(2);
      if (zone < PREMIER_BOUTON) { yield* this.sautPris(); break; }
      this.compter(2);
      if (zone === ZONE_RETOUR) { yield* this.sautPris(); break; }
      this.compter(1);
      yield* this.sautPris();
    }
    m.bx = zone;
    this.compter(1);
    yield* this.appeler(QUEST.attend_relache_boutons);
    this.compter(1);
    yield* this.appeler(QUEST.son_clic);
    m.bx = (zone + SAUTS_HEROS) & 0xffff;
    this.compter(2);
    return this.sauter(d.mot(m.bx));
  }

  // armurerie (0x8070) et boucle_armurerie (0x807C) : achat d'objets. Le héros dont on fait les
  // achats est choisi par son portrait ; un objet déjà possédé ou trop cher est refusé par un
  // message. Le bouton droit et la flèche ramènent au menu titre.
  *armurerie(depuisDebut) {
    const d = this.donnees;
    const m = this.machine;
    if (depuisDebut) {
      d.ecrireMot(FICHE_HEROS_COURANT, 0);
      d.ecrireMot(IMAGE_CURSEUR, CURSEUR_ARMURERIE);
    }
    for (;;) {
      yield* this.dessinerArmurerie();
      for (;;) {
        yield* this.appeler(QUEST.curseur_memorise);
        yield* this.appeler(QUEST.curseur_dessine);
        yield* this.appeler(QUEST.affiche_tampon);
        yield* this.appeler(QUEST.curseur_efface);
        yield* this.appeler(QUEST.lit_commandes);
        if (d.commandes & BOUTON_DROIT) return yield* this.quitterArmurerie();
        yield* this.appeler(QUEST.armurerie_survol);
        yield* this.appeler(QUEST.zone_cliquee, { si: ZONES_ARMURERIE });
        m.dx = m.bx;
        const cible = d.mot((m.bx + SAUTS_ARMURERIE) & 0xffff);
        if (cible === ATTENTE_ARMURERIE) continue;
        if (cible === ACHAT) { yield* this.acheterObjet(m.dx); break; }
        const heros = CHOIX_HEROS_ARMURERIE.indexOf(cible);
        if (heros >= 0) { yield* this.choisirHerosArmurerie(heros); break; }
        return this.sauter(cible);
      }
    }
  }

  // Sortie par le bouton droit : son du clic, puis la boucle du menu titre.
  *quitterArmurerie() {
    yield* this.appeler(QUEST.son_clic);
    return RETOUR_MENU;
  }

  *dessinerArmurerie() {
    const d = this.donnees;
    const m = this.machine;
    yield* this.appeler(QUEST.fond_vers_tampon);
    yield* this.copierImage(SEGMENT.annexe, TITRE_ARMURERIE.image, TITRE_ARMURERIE.position, TITRE_ARMURERIE.largeur, TITRE_ARMURERIE.hauteur);
    d.erreurFichier = 0;
    d.ligneCarte = HEROS_ARMURERIE.image;
    d.colonneCarte = HEROS_ARMURERIE.position;
    do {
      yield* this.copierImage(SEGMENT.odds, d.ligneCarte, d.colonneCarte, HEROS_ARMURERIE.largeur, HEROS_ARMURERIE.hauteur);
      d.erreurFichier = (d.erreurFichier + 1) & 0xffff;
      d.ligneCarte = (d.ligneCarte + HEROS_ARMURERIE.pasImage) & 0xffff;
      d.colonneCarte = (d.colonneCarte + HEROS_ARMURERIE.ecart) & 0xffff;
    } while (d.erreurFichier !== 4);
    d.erreurFichier = OBJETS_ARMURERIE.image;
    d.positionTuileCarte = OBJETS_ARMURERIE.position;
    for (let rangee = 3; rangee > 0; rangee--) {
      const debut = d.positionTuileCarte;
      for (let n = 4; n > 0; n--) {
        yield* this.copierImage(SEGMENT_SHOPSP, d.erreurFichier, d.positionTuileCarte, OBJETS_ARMURERIE.largeur, OBJETS_ARMURERIE.hauteur);
        d.erreurFichier = (d.erreurFichier + OBJETS_ARMURERIE.pasImage) & 0xffff;
        d.positionTuileCarte = (d.positionTuileCarte + OBJETS_ARMURERIE.ecart) & 0xffff;
      }
      d.positionTuileCarte = (debut + OBJETS_ARMURERIE.ligne) & 0xffff;
    }
    m.cx = 0;
    yield* this.appeler(QUEST.affiche_texte, { bp: TEXTES_ARMURERIE.heros });
    const rang = (d.mot(FICHE_HEROS_COURANT) << 1) & 0xffff;
    yield* this.appeler(QUEST.affiche_texte_sans_fond, { bx: rang, si: d.mot((rang + NOMS_TYPES) & 0xffff) });
    yield* this.appeler(QUEST.affiche_texte, { bp: TEXTES_ARMURERIE.nom });
    yield* this.appeler(QUEST.affiche_texte_sans_fond, { bx: rang, si: d.mot((rang + NOMS_HEROS) & 0xffff) });
    const fiche = this.jeu.monstres.fichePersonnage(d.mot(FICHE_HEROS_COURANT) & 0xff);
    m.si = fiche;
    yield* this.appeler(QUEST.affiche_or_fiche, { di: fiche, bp: TEXTES_ARMURERIE.or });
    yield* this.appeler(QUEST.affiche_texte, { bp: TEXTES_ARMURERIE.finOr });
    yield* this.appeler(QUEST.affiche_chaine_sans_fond, { si: TEXTES_ARMURERIE.pieces });
    yield* this.appeler(QUEST.marque_achats, { di: fiche });
    yield* this.appeler(QUEST.sauve_tampon);
    yield* this.appeler(QUEST.attend_relache_boutons);
  }

  // achete_objet (0x81B3) : l'objet de la zone DX, refusé s'il est déjà possédé ou si son prix
  // dépasse l'or ; sinon payé et ajouté (bits +0x0E et +0x0F de la fiche).
  *acheterObjet(zone) {
    const d = this.donnees;
    const m = this.machine;
    m.bx = (zone + zone) & 0xffff;
    const bits = d.mot((m.bx + ACHATS) & 0xffff);
    const prix = d.mot((m.bx + ACHATS + 2) & 0xffff);
    m.cx = bits;
    m.bp = prix;
    const fiche = this.jeu.monstres.fichePersonnage(d.mot(FICHE_HEROS_COURANT) & 0xff);
    m.si = fiche;
    let message = null;
    if ((d.octet(fiche + 0x0e) & bits & 0xff) || (d.octet(fiche + 0x0f) & (bits >> 8))) message = MESSAGE_DEJA_POSSEDE;
    else if (prix > d.mot(fiche + 9)) message = MESSAGE_TROP_CHER;
    if (message !== null) {
      yield* this.appeler(QUEST.affiche_message, { bx: message });
      yield* this.appeler(QUEST.attend_relache_boutons);
      return;
    }
    d.ecrireMot(fiche + 9, d.mot(fiche + 9) - prix);
    m.dx = zone | bits;
    d.ecrireMot(fiche + 0x0e, d.mot(fiche + 0x0e) | bits);
    yield* this.appeler(QUEST.son_clic);
    yield* this.appeler(QUEST.attend_relache_boutons);
  }

  // Portrait de l'armurerie : achats pour le héros n, aux commandes de son joueur.
  *choisirHerosArmurerie(numero) {
    const d = this.donnees;
    d.ecrireMot(FICHE_HEROS_COURANT, numero);
    const commandes = d.octet(COMMANDES_JOUEURS + numero);
    this.machine.ax = (this.machine.ax & 0xff00) | commandes;
    d.commandeType = commandes;
    yield* this.appeler(QUEST.son_clic);
  }

  // menu_titre (0x7310) et boucle_menu_titre (0x732A) : le logo et les trois icônes (plateau,
  // héros, armurerie), aux commandes du premier joueur. Un clic sur une icône saute à son écran
  // (table DS:AA1A), qui revient ici ; la commande « quitter » (bit 40h) rend la main.
  *menuTitre(depuisDebut) {
    const d = this.donnees;
    const m = this.machine;
    if (depuisDebut) {
      const commandes = d.octet(COMMANDES_JOUEURS);
      m.ax = (m.ax & 0xff00) | commandes;
      d.commandeType = commandes;
      d.ecrireMot(IMAGE_CURSEUR, CURSEUR_TITRE);
      d.pasEnCours = 0;
      yield* this.appeler(QUEST.efface_tampon);
      yield* this.appeler(QUEST.affiche_tampon);
      yield* this.appeler(QUEST.charge_ecran_menus);
    }
    yield* this.appeler(QUEST.fond_vers_tampon);
    const commandes = d.octet(COMMANDES_JOUEURS);
    m.ax = (m.ax & 0xff00) | commandes;
    d.commandeType = commandes;
    d.ecrireMot(IMAGE_CURSEUR, CURSEUR_TITRE);
    yield* this.copierImage(SEGMENT.annexe, LOGO.image, LOGO.position, LOGO.largeur, LOGO.hauteur);
    for (const [image, position] of ICONES_TITRE) {
      yield* this.copierImage(SEGMENT.annexe, image, position, ICONE_TITRE.largeur, ICONE_TITRE.hauteur);
    }
    d.sansSprites = 1;
    yield* this.appeler(QUEST.sauve_tampon);
    for (;;) {
      yield* this.appeler(QUEST.curseur_memorise);
      yield* this.appeler(QUEST.curseur_dessine);
      yield* this.appeler(QUEST.affiche_tampon);
      yield* this.appeler(QUEST.curseur_efface);
      yield* this.appeler(QUEST.lit_commandes);
      if (d.commandes & QUITTER) return;
      yield* this.appeler(QUEST.zone_cliquee, { si: ZONES_MENU_TITRE });
      if (m.bx > 6 || m.bx < 2) continue;
      yield* this.appeler(QUEST.attend_relache_boutons);
      yield* this.appeler(QUEST.son_clic);
      return this.sauter(d.mot((m.bx + SAUTS_MENU_TITRE) & 0xffff));
    }
  }

  // choix_quete (0x73ED) : il faut au moins un héros en jeu et vivant (un héros sans points de corps
  // est retiré du jeu). Sorts attribués, images du plateau chargées, puis le menu des quêtes, sur
  // deux pages ; « retour » recharge le fond du menu titre.
  *choixQuete() {
    const d = this.donnees;
    const m = this.machine;
    let enJeu = 0;
    for (let n = 0; n < 4; n++) {
      if (d.octet(CORPS_HEROS[n]) === 0) d.ecrireOctet(HEROS_EN_JEU + n, 0);
      else enJeu = (enJeu + d.octet(HEROS_EN_JEU + n)) & 0xff;
    }
    m.bx = HEROS_EN_JEU;
    m.ax = (m.ax & 0xff00) | enJeu;
    if (enJeu === 0) {
      yield* this.appeler(QUEST.affiche_message, { bx: MESSAGE_AUCUN_HEROS });
      return this.sauter(BOUCLE_MENU_TITRE);
    }
    yield* this.appeler(QUEST.attribue_sorts);
    const commandes = d.octet(COMMANDES_JOUEURS);
    m.ax = (m.ax & 0xff00) | commandes;
    d.commandeType = commandes;
    d.sansSprites = 1;
    yield* this.appeler(QUEST.efface_tampon);
    yield* this.appeler(QUEST.affiche_tampon);
    const vga = d.mot(MODE_VIDEO) === MODE_VGA;
    const tampon = (m.L + 0x1463) & 0xffff;
    yield* this.chargerFichier(vga ? FICHIERS_QUETE.odds.vga : FICHIERS_QUETE.odds.ega, tampon, MESSAGE_DISQUETTE_3);
    m.es = d.mot(SEGMENT.odds);
    m.ds = tampon;
    yield* this.appeler(QUEST.lz_decompresse, { si: 0, di: 0, cx: 0xffff, ax: tampon });
    m.ds = (m.L + 0x97c) & 0xffff;
    yield* this.chargerFichier(vga ? FICHIERS_QUETE.questb.vga : FICHIERS_QUETE.questb.ega, d.mot(SEGMENT_ECRAN), MESSAGE_DISQUETTE_3);
    d.ecrireMot(FICHE_HEROS_COURANT, 0);

    let quete;
    for (;;) {
      yield* this.appeler(QUEST.fond_vers_tampon);
      d.sansSprites = 1;
      yield* this.chargerFichier(FICHIERS_QUETE.equests, (m.L + 0x97c) & 0xffff, MESSAGE_DISQUETTE_2, true);
      const page = (d.langue << 2) & 0xffff;
      m.bx = page;
      d.ecrireMot(PAGE_MENU, page);
      quete = yield* this.menuQuetes(d.mot(page));
      if (quete === CHOIX_QUETE.retour) break;
      if (quete !== CHOIX_QUETE.pageSuivante) return yield* this.lancerQuete(quete);
      yield* this.appeler(QUEST.fond_vers_tampon);
      m.bx = d.mot(PAGE_MENU);
      quete = yield* this.menuQuetes(d.mot((m.bx + 2) & 0xffff));
      if (quete === CHOIX_QUETE.pagePrecedente) continue;
      if (quete === CHOIX_QUETE.retourPage2) break;
      return yield* this.lancerQuete((quete + CHOIX_QUETE.decalagePage2) & 0xff);
    }
    yield* this.chargerFichier(vga ? FICHIERS_QUETE.bordered.vga : FICHIERS_QUETE.bordered.ega, d.mot(SEGMENT_ECRAN), MESSAGE_DISQUETTE_3);
    return this.sauter(BOUCLE_MENU_TITRE);
  }

  // Une page du menu des quêtes ; rend le numéro de la ligne choisie, à partir de 0.
  *menuQuetes(menu) {
    const d = this.donnees;
    const m = this.machine;
    m.si = menu;
    const mode = d.mot(MODE_VIDEO);
    if (mode === MODE_EGA) d.ecrireOctet(menu + 7, COULEUR_SAISIE.cadreEga);
    if (mode === MODE_TANDY) d.ecrireOctet(menu + 7, COULEUR_SAISIE.cadreTandy);
    yield* this.appeler(QUEST.menu_liste, { si: menu });
    const choix = (d.choixMenu - 1) & 0xff;
    m.ax = (m.ax & 0xff00) | choix;
    return choix;
  }

  *lancerQuete(numero) {
    const d = this.donnees;
    const m = this.machine;
    m.ax = (m.ax & 0xff00) | numero;
    d.numeroQuete = numero;
    yield* this.appeler(QUEST.efface_tampon);
    yield* this.appeler(QUEST.affiche_tampon);
    return QUEST.lance_quete;
  }

  // Charge un fichier du jeu (fichier_ouvre, fichier_lit) dans un segment ; en cas d'erreur, le
  // message de la disquette à introduire, puis un nouvel essai. Le clavier est retiré pendant
  // l'accès au disque. tailleAvantTest : EQUESTS.BIN note la taille lue avant de tester l'erreur.
  *chargerFichier(nom, segment, message, tailleAvantTest = false) {
    const d = this.donnees;
    const m = this.machine;
    d.fichierNom = nom;
    d.fichierOffset = 0;
    m.ax = segment;
    d.fichierSegment = segment;
    for (;;) {
      d.erreurFichier = 0;
      yield* this.appeler(QUEST.clavier_retire);
      yield* this.appeler(QUEST.fichier_ouvre);
      if (d.erreurFichier === 0) {
        yield* this.appeler(QUEST.fichier_lit);
        if (tailleAvantTest) d.fichierTaille = m.ax;
        if (d.erreurFichier === 0) {
          if (!tailleAvantTest) d.fichierTaille = m.ax;
          yield* this.appeler(QUEST.clavier_installe);
          return;
        }
      }
      yield* this.appeler(QUEST.clavier_installe);
      yield* this.appeler(QUEST.affiche_message, { bx: message });
      yield* this.appeler(QUEST.clavier_retire);
    }
  }

  // charge_ecran_menus (0x5292) et charge_ecran_plateau (0x54B1) : les fichiers d'un écran, selon
  // le mode vidéo (table de sauts ; une version VGA, une version EGA et Tandy, identiques aux noms
  // près). Le fond (BORDERED ou BOOK) reste compressé dans seg_ecran ; les deux autres sont
  // décompressés, dans seg_shopsp et dans l'image annexe.
  *chargerEcranMenus() { return yield* this.chargerEcran(ECRAN_MENUS); }

  *chargerEcranPlateau() { return yield* this.chargerEcran(ECRAN_PLATEAU); }

  *chargerEcran(ecran) {
    const d = this.donnees;
    const m = this.machine;
    m.bx = (ecran.sauts + d.mot(MODE_VIDEO)) & 0xffff;
    const version = d.mot(m.bx);
    this.compter(3);
    const fichiers = version === ecran.vga ? ecran.fichiers.vga : version === ecran.ega ? ecran.fichiers.ega : null;
    if (!fichiers) return this.sauter(version);
    yield* this.sautPris();
    const tampon = (m.L + SEGMENT_TAMPON) & 0xffff;
    yield* this.chargerCompte(fichiers.fond, d.mot(SEGMENT_ECRAN), MESSAGE_DISQUETTE_2, { tailleAvantTest: true });
    for (const { nom, message, vers } of fichiers.decompresses) {
      yield* this.chargerCompte(nom, tampon, message, { decompresserVers: d.mot(vers) });
    }
    this.compter(1);
    return undefined;
  }

  // charge_maps (0x6956) : après le gros plan d'un combat, MAPS.VGA (ou .EGA) est relu et
  // décompressé dans l'image annexe.
  *chargerMaps() {
    const vga = this.donnees.mot(MODE_VIDEO) === MODE_VGA;
    this.compter(2);
    if (!vga) yield* this.sautPris();
    yield* this.chargerVersAnnexe(vga ? FICHIER_MAPS.vga : FICHIER_MAPS.ega);
    this.compter(1);
  }

  // charge_men (0x5C80) : avant le gros plan d'un combat, le curseur ordinaire, MEN.VGA (ou .EGA,
  // les héros en combat) dans l'image annexe, puis le fond du gros plan : l'écran de fond dans le
  // tampon, deux dalles du sol de la zone du héros qui joue (cases 8 et 12 de la fenêtre), son nom,
  // son portrait et les icônes de sa fiche.
  *chargerMen() {
    const d = this.donnees;
    const m = this.machine;
    d.ecrireMot(IMAGE_CURSEUR, CURSEUR_TITRE);
    const vga = d.mot(MODE_VIDEO) === MODE_VGA;
    this.compter(3);
    if (vga) yield* this.sautPris();
    yield* this.chargerVersAnnexe(vga ? FICHIER_MEN.vga : FICHIER_MEN.ega);
    if (!vga) {
      this.compter(1);
      yield* this.sautPris();
    }
    this.compter(1);
    yield* this.appeler(QUEST.fond_vers_tampon);
    const fiche = d.mot(FICHE_HEROS_COURANT);
    m.di = fiche;
    m.bx = 2 * d.octet(fiche + 3);
    const sol = d.mot(SOLS_ZONES + m.bx);
    m.dx = sol;
    d.ecrireOctet(INDEX_CASE_COURANTE, CASES_SOL_COMBAT[0]);
    this.compter(8);
    yield* this.appeler(QUEST.copie_sol);
    d.ecrireOctet(INDEX_CASE_COURANTE, CASES_SOL_COMBAT[1]);
    this.compter(3);
    yield* this.appeler(QUEST.copie_sol, { dx: sol });
    this.compter(1);
    yield* this.appeler(QUEST.affiche_nom_portrait);
    this.compter(1);
    yield* this.appeler(QUEST.dessine_icones_fiche);
    this.compter(1);
  }

  *chargerVersAnnexe(nom) {
    const d = this.donnees;
    const tampon = (this.machine.L + SEGMENT_TAMPON) & 0xffff;
    yield* this.chargerCompte(nom, tampon, MESSAGE_DISQUETTE_3, { decompresserVers: d.mot(SEGMENT.annexe) });
  }

  // Lit le fichier `nom` dans `segment`, en redemandant la disquette (message) tant qu'il manque ou
  // ne se lit pas ; puis, si demandé, le décompresse du tampon vers le segment `decompresserVers`.
  // La boucle de chargerFichier, comptée instruction par instruction comme dans les routines de
  // chargement. tailleAvantTest : fichier_taille est posée avant le test de l'erreur de lecture.
  *chargerCompte(nom, segment, message, { tailleAvantTest = false, decompresserVers = null } = {}) {
    const d = this.donnees;
    const m = this.machine;
    d.fichierNom = nom;
    d.fichierOffset = 0;
    m.ax = segment;
    d.fichierSegment = segment;
    this.compter(4);
    for (;;) {
      d.erreurFichier = 0;
      this.compter(2);
      yield* this.appeler(QUEST.clavier_retire);
      this.compter(1);
      yield* this.appeler(QUEST.fichier_ouvre);
      this.compter(2);
      if (d.erreurFichier === 0) {
        this.compter(1);
        yield* this.sautPris();
        this.compter(1);
        yield* this.appeler(QUEST.fichier_lit);
        if (tailleAvantTest) d.fichierTaille = m.ax;
        this.compter(tailleAvantTest ? 3 : 2);
        if (d.erreurFichier === 0) break;
      }
      yield* this.sautPris();
      this.compter(1);
      yield* this.appeler(QUEST.clavier_installe);
      this.compter(2);
      yield* this.appeler(QUEST.affiche_message, { bx: message });
      this.compter(1);
      yield* this.appeler(QUEST.clavier_retire);
      this.compter(1);
      yield* this.sautPris();
    }
    if (!tailleAvantTest) d.fichierTaille = m.ax;
    this.compter(tailleAvantTest ? 1 : 2);
    yield* this.appeler(QUEST.clavier_installe);
    if (decompresserVers === null) return;
    const tampon = (m.L + SEGMENT_TAMPON) & 0xffff;
    m.es = decompresserVers;
    m.ds = tampon;
    this.compter(8);
    yield* this.appeler(QUEST.lz_decompresse, { ax: tampon, si: 0, di: 0, cx: 0xffff });
    m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
    this.compter(4);
  }

  // affiche_texte_tampon (0x1D89) : code mort. Le texte SI (affiche_texte_si), puis le tampon à
  // l'écran.
  *afficherTexteTampon() {
    yield* this.appeler(QUEST.affiche_texte_si);
    return this.sauter(QUEST.affiche_tampon);
  }
}
