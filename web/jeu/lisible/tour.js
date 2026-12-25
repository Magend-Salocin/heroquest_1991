// Tour d'un personnage dans QUEST.EXE : préparation, réveil, lancer de déplacement, puis la
// boucle qui lit les commandes et redessine le plateau jusqu'à la fin du tour.
// Règles : original/notes/03-regles.md, « Tour d'un personnage » et « Panneau d'icônes ».
//
// La partie (routine partie, 0x0246) appelle tourPersonnage pour les 5 fiches, dans l'ordre, puis
// fait jouer Morcar. Une fiche vide (+0 = 0) ne joue pas.
//
// Le tour :
//   1. remise à zéro : portes passées, dés de déplacement, attaque répétée, pas en file ;
//   2. tempête (+0x18 bit 4) : le personnage passe ce tour, sauf s'il est aussi endormi ;
//   3. endormi (+0x18 bit 2) : un dé ; sur un 6 il se réveille et joue, sinon son tour s'arrête ;
//   4. lancer des dés de déplacement (tirage_deplacement), puis la boucle : une image par passage.
//
// Un passage de la boucle : lire un clic (commandesTour), le bouton droit termine le tour, jouer
// un pas automatique, les événements et les pièges, animer et dessiner les sprites et les
// icônes, afficher l'image, les événements de quête, la fin de quête. Le tour s'arrête quand
// finDuTour est posé (icône fin du tour, mort, piège...).

import { Module, QUEST, MESSAGE, SEGMENT } from './module.js';
import { ARTEFACT, EFFET_SORT, OCTET, MOT, definirVariables } from './donnees.js';

definirVariables({
  commandeType: [0x3193, OCTET],          // 0 souris, 1 clavier, 2 joystick : celle du joueur qui joue
  baguetteDeRappel: [0x402c, OCTET],      // 1 si le héros a la baguette de rappel (lue au début du tour)
  vueARefaire: [0x3f97, OCTET],           // posé quand le plateau change : la vue est redessinée
  adresseZonesActives: [0x4635, MOT],     // table des zones cliquables en cours (zones_panneau pendant un tour)
});

// Bits de commandes (lit_commandes).
const COMMANDE = { boutonGauche: 0x10, boutonDroit: 0x20, quitter: 0x40 };

// Une zone cliquable : x1, x2, y1, y2 (mots), puis la routine appelée ; 10 octets, fin = FFFFh.
const TAILLE_ZONE = 10;
const FIN_DES_ZONES = 0xffff;
const SPRITE_EN_MOUVEMENT = 2;            // premier octet d'un sprite pendant l'animation d'un pas

// Panneau d'icônes (icones_panneau) : 12 icônes de 12 octets ; +6 état, +7 à redessiner.
const ICONES_PANNEAU = 0x4277;
const TAILLE_ICONE = 12;
const FICHE_ELFE = 0x4697;                // l'elfe et l'enchanteur ont l'icône des sorts
const DECALAGE_IMAGE = { grisee: 0x1800, enfoncee: 0x0c00 };
const BOUTON_GAUCHE = 0x10;
const SEGMENT_SOURCE = 0x374e;
const SEGMENT_TAMPON = 0x1463;
const NOMBRE_ICONES = 12;
const ICONE_DE_ZONE = 0x41f3;             // icône de chaque zone de zones_panneau
export const ICONE = {
  finDuTour: 0, attaque: 1, inventaire: 2, regarder: 3, fouillePortes: 4, ouvrirPorte: 5,
  gauche: 6, haut: 7, bas: 8, droite: 9, fouilleTresor: 10, sorts: 11,
};
export const ETAT_ICONE = { grisee: 0x01, normale: 0x0b, enfoncee: 0x1c, sorts: 0xfe, cachee: 0xff };
// Fiches sans sorts : barbare, nain, Sir Ragnar (5e personnage).
const FICHES_SANS_SORTS = [0x467d, 0x4663, 0x46cb];
const SIR_RAGNAR = 4;
const ETAT_ACTION_A_AGI = 0x02;
const ETAT_ACTION_FAITE = 0x08;
const ICONES_DE_RAGNAR_CACHEES = [ICONE.attaque, ICONE.inventaire, ICONE.fouilleTresor, ICONE.fouillePortes, ICONE.ouvrirPorte, ICONE.sorts];
const MONSTRES = 0x4d4a;
const NOMBRE_MONSTRES = 32;
const TAILLE_MONSTRE = 10;

// Retour au menu (étiquette dans partie, 0x02CD) quand le joueur quitte la quête.
const QUITTE_LA_QUETE = 0x02cd;

export class Tour extends Module {
  // ---- tour_personnage (0x0349)
  // Entrée : AH type de commande, AL numéro du personnage (0 à 4), BX sa fiche, DX son sprite.

  *tourPersonnage(numero, adresseFiche, adresseSprite, commandeType) {
    const d = this.donnees;
    d.commandeType = commandeType;
    d.adresseSpriteCourant = adresseSprite;
    d.adresseFicheCourante = adresseFiche;
    d.caseApresPorte = 0xffff;
    d.caseAvantPorte = 0xffff;
    d.baguetteDeRappel = d.ficheCourante.porte('artefacts', ARTEFACT.baguetteRappel) ? 1 : 0;
    d.personnageCourant = numero;
    if (d.ficheCourante.present === 0) return;

    d.directionPas = 0xff;
    d.attaqueRepetee = 0;
    d.pasEnFile = 0;
    d.dernierePorte = 0;
    d.desDeplacement = 0;
    d.secondeAttaqueFaite = 0;
    yield* this.appeler(QUEST.icones_init);
    yield* this.appeler(QUEST.fond_vers_tampon);
    yield* this.appeler(QUEST.affiche_nom_portrait);
    yield* this.appeler(QUEST.redessine_vue);
    yield* this.appeler(QUEST.des_deplacement_tour);
    yield* this.appeler(QUEST.icones_actives);
    yield* this.appeler(QUEST.dessine_icones);

    const fiche = d.ficheCourante;
    if (fiche.porte('effetsSorts', EFFET_SORT.tempete)) {
      fiche.retire('effetsSorts', EFFET_SORT.tempete);
      if (!fiche.porte('effetsSorts', EFFET_SORT.endormi)) return;   // la tempête fait passer ce tour
    }
    if (fiche.porte('effetsSorts', EFFET_SORT.endormi)) {
      const reveille = yield* this.tenterReveil();
      if (!reveille) return;
    }

    yield* this.appeler(QUEST.icones_actives);
    yield* this.appeler(QUEST.dessine_icones);
    yield* this.appeler(QUEST.sauve_tampon);
    yield* this.appeler(QUEST.tirage_deplacement);
    yield* this.appeler(QUEST.icones_init);
    yield* this.appeler(QUEST.fleches_deplacement);
    yield* this.appeler(QUEST.dessine_icones_fiche);
    yield* this.appeler(QUEST.dessine_icones);
    yield* this.appeler(QUEST.sauve_tampon);

    for (;;) {
      yield* this.passageDeLaBoucle();
      if (d.finDuTour !== 0) return;
      // Le test d'origine compare l'octet entier à 0x40 (cmp), pas le seul bit 0x40 :
      // quitter n'est vu que si aucun autre bit de commande n'est posé.
      if (d.commandes === COMMANDE.quitter) return this.sauter(QUITTE_LA_QUETE);
    }
  }

  // Un héros endormi lance un dé comme pour son déplacement (tirage_deplacement avec 1 dé) :
  // sur un 6 il se réveille. Le nombre de dés du tour est gardé pendant ce lancer (le mot entier,
  // comme le push d'origine).
  *tenterReveil() {
    const d = this.donnees;
    yield* this.appeler(QUEST.sauve_tampon);
    const desDuTour = d.mot(0x3fc4);
    d.desDeplacement = 1;
    yield* this.appeler(QUEST.tirage_deplacement);
    d.ecrireMot(0x3fc4, desDuTour);
    if (d.deplacementRestant !== 6) return false;

    d.ficheCourante.retire('effetsSorts', EFFET_SORT.endormi);
    yield* this.afficherMessage(MESSAGE.reveilSommeilProfond);
    yield* this.appeler(QUEST.redessine_plateau);
    return true;
  }

  *passageDeLaBoucle() {
    const d = this.donnees;
    yield* this.appeler(QUEST.curseur_memorise);
    yield* this.appeler(QUEST.commandes_tour);
    d.directionPas = 0xff;
    if (d.commandes & COMMANDE.boutonDroit) yield* this.appeler(QUEST.fin_tour);
    yield* this.appeler(QUEST.pas_automatique);
    yield* this.appeler(QUEST.evenements_et_piege);
    yield* this.appeler(QUEST.ordre_trace_heros);
    yield* this.appeler(QUEST.ordonne_sprites);
    yield* this.appeler(QUEST.anime_sprites);
    yield* this.appeler(QUEST.dessine_icones);
    yield* this.appeler(QUEST.dessine_sprites);
    yield* this.appeler(QUEST.fleches_deplacement);
    yield* this.appeler(QUEST.icones_selon_situation);
    yield* this.appeler(QUEST.survol_icones);
    yield* this.appeler(QUEST.affiche_valeurs_fiche);
    yield* this.appeler(QUEST.curseur_dessine);
    if (d.finDuTour === 0) yield* this.appeler(QUEST.affiche_tampon);
    yield* this.appeler(QUEST.curseur_efface);
    yield* this.appeler(QUEST.restaure_tampon);
    yield* this.appeler(QUEST.evenements_quete);
    yield* this.appeler(QUEST.fin_quete);
    if (d.vueARefaire !== 0) yield* this.appeler(QUEST.redessine_vue);
  }

  // ---- commandes_tour (0x6413) et clic_tour (0x6441)
  // Rien pendant un piège ou des pas en file. Pendant un pas lancé à la flèche, on attend la fin
  // de son animation. Sinon, un clic gauche lance la routine de la zone cliquée.

  *commandesTour() {
    const d = this.donnees;
    if (d.piegeEnCours !== 0 || d.pasEnFile !== 0) return;
    this.machine.ax = (this.machine.ax & 0xff00) | d.pasEnCours;   // AL, comme l'original
    if (d.pasEnCours !== 0) {
      if (d.octet(d.adresseSpriteCourant) === SPRITE_EN_MOUVEMENT) return;
      if (d.directionPas !== 0xff) return;
      d.pasEnCours = 0;
    }
    return yield* this.clicTour();
  }

  // Clic gauche : attend le relâchement, puis la routine de la zone sous le curseur, par un saut,
  // avec DI = fiche courante et SI = sprite courant. Hors des zones : clic sur le plateau.
  *clicTour() {
    const d = this.donnees;
    if ((d.commandes & COMMANDE.boutonGauche) === 0) return;
    yield* this.appeler(QUEST.attend_clic);
    const zone = this.zoneSousLeCurseur();
    this.rendreZone(zone);
    if (zone.adresse === null) return this.sauter(QUEST.clic_plateau);
    const routine = d.mot(zone.adresse + 8);
    return this.sauter(routine, { bx: zone.adresse + 8, di: d.adresseFicheCourante, si: d.adresseSpriteCourant });
  }

  // ---- Panneau d'icônes

  etatIcone(icone) { return this.donnees.octet(ICONES_PANNEAU + TAILLE_ICONE * icone + 6); }

  poserIcone(icone, etat, aRedessiner = true) {
    const d = this.donnees;
    const adresse = ICONES_PANNEAU + TAILLE_ICONE * icone;
    if (etat !== undefined) d.ecrireOctet(adresse + 6, etat);
    if (aRedessiner) d.ecrireOctet(adresse + 7, 1);
  }

  sansSorts() { return FICHES_SANS_SORTS.includes(this.donnees.adresseFicheCourante); }

  // icones_etat (0x5AB1) : CX icônes à partir de DI passent à l'état AL, à redessiner.
  // Boucle loop : CX = 0 en ferait 65 536.
  iconesEtat(adresse, nombre, etat) {
    const d = this.donnees;
    let reste = nombre === 0 ? 0x10000 : nombre;
    for (; reste > 0; reste--) {
      d.ecrireOctet(adresse + 7, 1);
      d.ecrireOctet(adresse + 6, etat);
      adresse = (adresse + TAILLE_ICONE) & 0xffff;
    }
    this.machine.di = adresse;
    this.machine.cx = 0;
  }

  // fleches_grisees (0x5A72) : code mort. Les 4 flèches de déplacement grisées.
  flechesGrisees() {
    this.iconesEtat(ICONES_PANNEAU + ICONE.gauche * TAILLE_ICONE, 4, ETAT_ICONE.grisee);
    this.machine.ax = (this.machine.ax & 0xff00) | ETAT_ICONE.grisee;
  }

  // icones_actives (0x5A7D) : toutes les icônes grisées (état 1) pendant l'animation du début du
  // tour. L'icône des sorts est d'abord marquée FEh, ou cachée (FFh) pour un héros sans sorts,
  // mais la boucle repasse ensuite sur les 12 icônes : seul le « à redessiner » en reste.
  iconesActives() {
    const d = this.donnees;
    d.etatIconeSorts = this.sansSorts() ? ETAT_ICONE.cachee : ETAT_ICONE.sorts;
    this.iconesEtat(ICONES_PANNEAU, NOMBRE_ICONES, ETAT_ICONE.grisee);
    this.machine.ax = (this.machine.ax & 0xff00) | ETAT_ICONE.grisee;
  }

  // icones_init (0x5ABE) : les icônes à l'état normal (0Bh), sauf celle des sorts pour un héros
  // sans sorts, puis l'état selon la situation (icones_selon_situation).
  iconesInit() {
    const nombre = NOMBRE_ICONES - (this.sansSorts() ? 1 : 0);
    this.iconesEtat(ICONES_PANNEAU, nombre, ETAT_ICONE.normale);
    this.machine.ax = (this.machine.ax & 0xff00) | ETAT_ICONE.normale;
    this.iconesSelonSituation();
  }

  // icones_selon_situation (0x5AE4) : après une action, les fouilles et l'attaque sont grisées
  // (l'attaque redevient normale tant que l'action n'est pas faite : potion héroïque), et les
  // sorts aussi sauf avec la baguette de rappel. Avant toute action, les fouilles sont grisées si
  // un monstre éveillé (drapeaux non nuls) est dans la zone du héros. Sir Ragnar n'a que les
  // déplacements, regarder et la fin du tour.
  iconesSelonSituation() {
    const d = this.donnees;
    const m = this.machine;
    for (const icone of [ICONE.fouillePortes, ICONE.fouilleTresor, ICONE.sorts, ICONE.ouvrirPorte, ICONE.attaque]) {
      this.poserIcone(icone);
    }
    if (d.etatAction & ETAT_ACTION_A_AGI) {
      this.poserIcone(ICONE.fouillePortes, ETAT_ICONE.grisee, false);
      this.poserIcone(ICONE.fouilleTresor, ETAT_ICONE.grisee, false);
      if (d.etatIconeSorts !== ETAT_ICONE.cachee) {
        if (d.baguetteDeRappel !== 1) d.etatIconeSorts = ETAT_ICONE.grisee;
        this.poserIcone(ICONE.attaque, ETAT_ICONE.grisee, false);
      }
      m.di = d.adresseFicheCourante;
      if (!(d.etatAction & ETAT_ACTION_FAITE)) this.poserIcone(ICONE.attaque, ETAT_ICONE.normale, false);
    } else {
      this.poserIcone(ICONE.fouillePortes, ETAT_ICONE.normale, false);
      this.poserIcone(ICONE.fouilleTresor, ETAT_ICONE.normale, false);
      for (let n = 0; n < NOMBRE_MONSTRES; n++) {
        const monstre = MONSTRES + TAILLE_MONSTRE * n;
        if (d.octet(monstre + 3) !== d.zoneHeros || d.octet(monstre + 6) === 0) continue;
        this.poserIcone(ICONE.fouillePortes, ETAT_ICONE.grisee, false);
        this.poserIcone(ICONE.fouilleTresor, ETAT_ICONE.grisee, false);
      }
      m.bx = (MONSTRES + TAILLE_MONSTRE * NOMBRE_MONSTRES) & 0xffff;
      m.cx = 0;
      m.ax = (m.ax & 0xff00) | d.zoneHeros;
    }
    if (d.personnageCourant === SIR_RAGNAR) {
      for (const icone of ICONES_DE_RAGNAR_CACHEES) this.poserIcone(icone, ETAT_ICONE.cachee, false);
    }
  }

  // survol_icones (0x6464) : l'icône sous le curseur s'enfonce (1Ch) si elle est à l'état normal ;
  // l'icône enfoncée auparavant revient à l'état normal. Rien n'est relâché hors des zones.
  survolIcones() {
    const d = this.donnees;
    const m = this.machine;
    const zone = this.zoneSousLeCurseur();
    this.rendreZone(zone);
    if (d.mot(zone.fin) === FIN_DES_ZONES) {
      this.relacherIcones();
      return;
    }
    this.relacherIcones();
    const icone = d.octet(ICONE_DE_ZONE + (zone.rang & 0xff));
    const adresse = ICONES_PANNEAU + TAILLE_ICONE * icone;
    m.bx = ICONE_DE_ZONE;
    m.ax = (TAILLE_ICONE * icone) & 0xffff;
    m.dx = (m.dx & 0xff00) | TAILLE_ICONE;
    m.si = adresse;
    if (d.octet(adresse + 6) === ETAT_ICONE.normale) this.poserIcone(icone, ETAT_ICONE.enfoncee);
  }

  // relache_icones (0x648C) : la première icône enfoncée revient à l'état normal.
  relacherIcones() {
    const m = this.machine;
    for (let icone = 0; icone < NOMBRE_ICONES; icone++) {
      if (this.etatIcone(icone) === ETAT_ICONE.enfoncee) {
        this.poserIcone(icone, ETAT_ICONE.normale);
        m.si = ICONES_PANNEAU + TAILLE_ICONE * icone;
        m.cx = NOMBRE_ICONES - icone;
        return;
      }
    }
    m.si = ICONES_PANNEAU + TAILLE_ICONE * NOMBRE_ICONES;
    m.cx = 0;
  }

  // ---- Zones rectangulaires (x1, y1, x2, y2), table close par FFFFh

  // zone_cliquee (0x4F05) : si le bouton gauche est enfoncé, attend le clic, puis BX = 2 × (rang
  // + 1) de la zone sous le curseur. BX = 0 sans clic ; BX inchangé pendant un pas.
  *zoneCliquee() {
    const d = this.donnees;
    const m = this.machine;
    this.compter(2);
    if (d.pasEnCours === 2) {
      this.compter(1);
      return undefined;
    }
    yield* this.sautPris();
    m.bx = 0;
    this.compter(3);
    if (!(d.commandes & BOUTON_GAUCHE)) {
      this.compter(1);
      return undefined;
    }
    yield* this.sautPris();
    this.compter(1);
    yield* this.appeler(QUEST.attend_clic);
    yield* this.zoneSousCurseur(m.si);
    return undefined;
  }

  // zone_sous_curseur (0x4F1A) : BX = 2 × (rang + 1) de la zone de la table SI qui contient le
  // curseur ; sans zone, le rang de la fin de table (aucun 0 pour dire « rien »).
  // Compté bloc par bloc (2 par test), avec un retour à la machine à chaque saut pris, comme le
  // code généré : elle tourne dans chaque attente d'un clic.
  *zoneSousCurseur(table) {
    const d = this.donnees;
    const m = this.machine;
    const x = d.sourisX;
    const y = d.sourisY;
    m.dx = x;
    m.bp = y;
    m.si = table;
    m.bx = 2;
    this.compter(3);
    for (;;) {
      this.compter(2);
      if (d.mot(m.si) === FIN_DES_ZONES) break;
      yield* this.sautPris();
      const dedans = yield* this.dansZone(x, y, m.si);
      if (dedans) break;
      m.si = (m.si + 8) & 0xffff;
      m.bx = (m.bx + 2) & 0xffff;
      this.compter(3);
      yield* this.sautPris();
    }
    this.compter(1);
    return undefined;
  }

  // Les quatre bornes de la zone, une par bloc ; un test raté saute à la zone suivante.
  *dansZone(x, y, zone) {
    const d = this.donnees;
    const tests = [() => x >= d.mot(zone), () => y >= d.mot(zone + 2), () => x <= d.mot(zone + 4), () => y <= d.mot(zone + 6)];
    for (const test of tests) {
      this.compter(2);
      if (!test()) {
        yield* this.sautPris();
        return false;
      }
    }
    return true;
  }

  // dessine_icones (0x5234) : les icônes du panneau selon leur état (grisée : image décalée de
  // 1800h, enfoncée : de 0C00h), sauf les cachées ; la 12e (sorts) pour l'elfe et l'enchanteur.
  *dessinerIcones() {
    const d = this.donnees;
    const m = this.machine;
    const nombre = d.adresseFicheCourante >= FICHE_ELFE ? NOMBRE_ICONES : NOMBRE_ICONES - 1;
    for (let n = 0; n < nombre; n++) {
      const icone = ICONES_PANNEAU + TAILLE_ICONE * n;
      const etat = d.octet(icone + 6);
      if (etat === ETAT_ICONE.cachee) continue;
      let image = d.mot(icone + 0x0a);
      if (etat === ETAT_ICONE.grisee) image += DECALAGE_IMAGE.grisee;
      if (etat === ETAT_ICONE.enfoncee) image += DECALAGE_IMAGE.enfoncee;
      const segment = d.mot(SEGMENT.odds);
      d.ecrireMot(SEGMENT_SOURCE, segment);
      m.es = (m.L + SEGMENT_TAMPON) & 0xffff;
      const ds = m.ds;
      yield* this.appeler(QUEST.copie_image, {
        ax: (segment & 0xff00) | etat, dx: image & 0xffff, si: image & 0xffff, di: d.mot(icone + 8),
        bp: d.octet(icone + 4), cx: d.octet(icone + 5),
      });
      m.ds = ds;
      d.ecrireOctet(icone + 7, 0);
    }
    m.si = ICONES_PANNEAU + TAILLE_ICONE * nombre;
    m.cx = 0;
  }

  // ---- zone_panneau (0x64A7)
  // Cherche, dans la table des zones actives, la première zone qui contient le curseur.
  // Rend son adresse (null si aucune : l'adresse est alors celle de la fin de table) et son rang.

  zoneSousLeCurseur() {
    const d = this.donnees;
    const x = d.sourisX;
    const y = d.sourisY;
    let adresse = d.adresseZonesActives;
    let rang = 0;
    while (d.mot(adresse) !== FIN_DES_ZONES) {
      const dedans = x >= d.mot(adresse) && x <= d.mot(adresse + 2) && y >= d.mot(adresse + 4) && y <= d.mot(adresse + 6);
      if (dedans) return { adresse, fin: adresse, rang, trouvee: true };
      adresse += TAILLE_ZONE;
      rang++;
    }
    return { adresse: null, fin: adresse, rang, trouvee: false };
  }

  // Registres rendus par zone_panneau : SI la zone (ou la fin de table), AX son rang,
  // DX et BP la position du curseur, CF posé si une zone est trouvée.
  rendreZone(zone) {
    const m = this.machine;
    m.si = zone.fin;
    m.ax = zone.rang & 0xffff;
    m.dx = this.donnees.sourisX;
    m.bp = this.donnees.sourisY;
    m.cf = zone.trouvee ? 1 : 0;
  }

  // ---- fin_tour (0x0756)
  // Icône fin du tour, ou bouton droit. Sans effet pendant des pas en file ou un piège.
  // Une traversée de la roche lancée ce tour (+0x18 bit 0x80) devient active (bit 0x20).

  *finTour() {
    const d = this.donnees;
    if (d.pasEnFile !== 0 || d.piegeEnCours !== 0) return;
    const fiche = d.ficheCourante;
    fiche.retire('effetsSorts', EFFET_SORT.traverseeRoche);
    if (fiche.porte('effetsSorts', EFFET_SORT.traverseeRocheLancee)) {
      fiche.effetsSorts |= EFFET_SORT.traverseeRoche;
      fiche.retire('effetsSorts', EFFET_SORT.traverseeRocheLancee);
    }
    yield* this.appeler(QUEST.son_clic);
    d.finDuTour = 1;
  }
}
