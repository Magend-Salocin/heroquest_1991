// Tour de Morcar dans QUEST.EXE : chaque monstre réveillé cherche un chemin vers un personnage de
// sa zone, avance, puis attaque.
// Règles : original/notes/03-regles.md, « Monstres ».
//
// Le chemin (monstre_vise) avance d'une case à la fois vers le personnage visé : d'abord sur un
// axe (y si l'écart en x est plus petit, x sinon) ; quand c'est impossible (aligné, ou case
// occupée), sur l'autre ; puis il revient au premier. Il s'arrête sur la case du personnage
// (attaque possible) ou quand aucun des deux pas n'est possible (bloqué). Chaque pas est rangé
// dans chemin_monstre, puis monstre_avance le joue à l'écran.

import { Module, QUEST } from './module.js';
import { TABLES, OCTET, MOT, definirVariables } from './donnees.js';

definirVariables({
  longueurChemin: [0x3fa9, OCTET],
  prochainPasMonstre: [0x40ca, MOT],      // place du prochain pas dans chemin_monstre
  sensX: [0x3fa3, OCTET],                 // 1, FFh ou 0 : sens du personnage visé en x
  sensY: [0x3fa4, OCTET],
  cibleValidee: [0x3f9d, OCTET],
  sansSprites: [0x3fe9, OCTET],
  pasBrume: [0x3fe6, OCTET],
});

const ADRESSES_MONSTRES = 0x4d08;
const CHEMIN_MONSTRE = 0x40a2;
const POSITION_CHEMIN = 0x3f9f;           // x, y de la case atteinte par le chemin (trace_erreur, réutilisé)
const ADRESSES_FICHES = 0x4341;
const PERSONNAGE_VISE = 0x3fbc;           // type du personnage visé, utilisé comme numéro de fiche
const GRILLE_ZONES = 0x546f;
const GRILLE_OCCUPANTS = 0x586f;
const CIRCUIT_BRUME = 0x4657;             // 6 routines de pas de la brume de la mort
const POSITION_CURSEUR_CARTE = 0x47f1;
const NOMBRE_MONSTRES = 32;
const TAILLE_MONSTRE = 10;
const QUETE_BRUME = 0x10;                 // 17e quête, LES COULOIRS SILENCIEUX
const DRAPEAU = { reveille: 0x01, passeSonTour: 0x02, endormi: 0x04, enReserve: 0x80 };
const RESULTAT = { attaque: 0, bloque: 2 };
const X = 1;
const Y = 2;
// Segments du circuit de la brume : champ modifié, sens, fin du segment (position, mot x | y << 8).
const SEGMENTS_BRUME = [
  [X, -1, (x) => x === 0],
  [Y, -1, (y) => y === 0],
  [X, +1, (x, xy) => xy >= 24],
  [X, -1, (x) => x === 0],
  [Y, +1, (y) => y >= 18],
  [X, +1, (x) => x === 24],
];
const MESSAGE_BRUME = 0x232;
const DECALAGE_OCCUPANTS = 0x400;         // grille des occupants - grille des zones
const MORTS_MONSTRES = 0x4809;            // types_monstres +3 : routine de mort, 5 octets par type
const TEXTES = 0x5fc1;
const CHAINE_PRIME = 0x1b0;               // chiffre des dizaines de la prime dans le message 0xE0
const MESSAGE_MORT = { ulag: 0xa8, prime: 0xe0, poisonOrc: 0xea, etoileOuest: 0xec };
const ARTEFACT_POISON_ORC = 0x08;
const ESCALIER = 0x5932;                  // grille des occupants, case (13, 7)
const VUE_A_REFAIRE = 0x3f97;
const FIN_DU_JEU = 0x3fe7;
const ATTENTE_PAS = 0x1f4;

export class Monstres extends Module {
  // ---- Petites routines

  // fiche_personnage (0x5D7F) : adresse de la fiche du personnage n (AX = 2n sur un octet).
  fichePersonnage(numero) {
    this.machine.ax = (2 * numero) & 0xff;
    return this.donnees.mot(ADRESSES_FICHES + this.machine.ax);
  }

  // index_case (0x607E) : index de la case (x, y) ; AX = début de la rangée.
  indexCase(x, y) { return this.jeu.ligneDeVue.indexCase(x, y); }

  // adresse_monstre (0x0E40) : AL = numéro du monstre (1 à 32), BX = son enregistrement.
  adresseMonstre(numero) {
    const m = this.machine;
    m.ax = (2 * (numero - 1)) & 0xff;
    m.bx = this.donnees.mot(ADRESSES_MONSTRES + m.ax);
  }

  // case_libre (0x248B) : la case (x, y) est-elle libre pour le monstre ? 0 libre, 1 un personnage,
  // 2 un occupant, 3 une autre zone que celle du monstre.
  // Le personnage visé est sauté. Bogue de l'original : seules les fiches 0 à 3 sont regardées ;
  // Sir Ragnar (fiche 4) ne bloque jamais un monstre.
  caseLibre(x, y, adresseMonstre) {
    const d = this.donnees;
    const m = this.machine;
    for (let n = 0; n < 4; n++) {
      m.cx = (m.cx & 0x00ff) | (n << 8);
      if (d.octet(PERSONNAGE_VISE) === n) continue;
      m.si = this.fichePersonnage(n);
      if (d.octet(m.si) !== 0 && d.mot(m.si + 1) === ((y << 8) | x)) { m.ax = 1; return 1; }
    }
    m.cx = (m.cx & 0x00ff) | (4 << 8);
    const index = this.indexCase(x, y);
    m.bx = (index + GRILLE_OCCUPANTS) & 0xffff;
    let resultat;
    if (d.octet(m.bx) !== 0) resultat = 2;
    else resultat = (d.octet(index + GRILLE_ZONES) & 0x3f) === d.octet(adresseMonstre + 3) ? 0 : 3;
    m.ax = (m.ax & 0xff00) | resultat;
    return resultat;
  }

  // case_cible (0x2478) : FFh si (x, y) est la case du personnage visé, sinon case_libre.
  caseCible(x, y, adresseMonstre) {
    const d = this.donnees;
    this.machine.si = this.fichePersonnage(d.octet(PERSONNAGE_VISE));
    const fiche = this.machine.si;
    if (d.octet(fiche) !== 0 && d.mot(fiche + 1) === ((y << 8) | x)) {
      this.machine.ax = (this.machine.ax & 0xff00) | 0xff;
      return 0xff;
    }
    return this.caseLibre(x, y, adresseMonstre);
  }

  // pas_chemin (0x245D) : range le pas (dx, dy) et la case atteinte, compte le pas.
  // Bogue de l'original : l'appelant teste ensuite la retenue pour arrêter un chemin trop long,
  // mais elle vient de l'addition sur le pointeur du chemin, qui ne déborde jamais : le
  // déplacement du monstre ne limite pas son chemin. La retenue est rendue telle quelle.
  pasChemin(dx, dy, x, y) {
    const d = this.donnees;
    d.ecrireMot(POSITION_CHEMIN, (y << 8) | x);
    const place = d.prochainPasMonstre;
    d.ecrireOctet(place, dx);
    d.ecrireOctet(place + 1, dy);
    const suivante = place + 2;
    d.prochainPasMonstre = suivante;
    d.longueurChemin += 1;
    d.deplacementRestant -= 1;
    this.machine.bx = place;
    return suivante > 0xffff;              // retenue
  }

  // ---- monstre_vise (0x22C3) : chemin du monstre vers le personnage (fiche).
  // resultatVise : 0 attaque possible, 2 bloqué (1 : chemin trop long, jamais atteint).

  *monstreVise(fiche, adresseMonstre) {
    const d = this.donnees;
    d.resultatVise = 0;
    if (d.octet(fiche) === 0) return this.finVise(RESULTAT.bloque);
    if (d.octet(fiche + 3) !== d.octet(adresseMonstre + 3)) return this.finVise(RESULTAT.bloque);
    if (d.octet(fiche + 0x18) & 0x01) return this.finVise(RESULTAT.bloque);   // voile de brume

    const viseX = d.octet(fiche + 1);
    const viseY = d.octet(fiche + 2);
    yield* this.appeler(QUEST.dessine_carte, { dx: (viseY << 8) | viseX, di: adresseMonstre, si: fiche });
    yield* this.appeler(QUEST.marque_case, { di: adresseMonstre });
    yield* this.appeler(QUEST.affiche_tampon);
    yield* this.appeler(QUEST.temporise, { cx: ATTENTE_PAS });
    this.machine.di = adresseMonstre;

    d.traceX = viseX;
    d.traceY = viseY;
    d.prochainPasMonstre = CHEMIN_MONSTRE;
    const index = this.indexCase(viseX, viseY);
    if ((d.octet(index + GRILLE_ZONES) & 0x3f) !== d.octet(adresseMonstre + 3)) return this.finVise(RESULTAT.bloque);

    const ecart = (vise, depart) => {
      const difference = (vise - depart) & 0xff;
      if (difference === 0) return { ecart: 0, sens: 0 };
      return difference < 0x80 ? { ecart: difference, sens: 1 } : { ecart: (-difference) & 0xff, sens: 0xff };
    };
    const enX = ecart(viseX, d.octet(adresseMonstre + 1));
    const enY = ecart(viseY, d.octet(adresseMonstre + 2));
    d.traceDx = enX.ecart;
    d.sensX = enX.sens;
    d.traceDy = enY.ecart;
    d.sensY = enY.sens;
    d.ecrireMot(POSITION_CHEMIN, d.mot(adresseMonstre + 1));
    d.longueurChemin = 0;
    d.deplacementRestant = d.octet(TABLES.typesMonstres + ((5 * d.octet(adresseMonstre + 9)) & 0xff));

    // Un pas sur un axe : rend 'attaque', 'pas' (fait), ou 'impossible' (aligné, sens nul, case prise).
    const essayer = (axe) => {
      const position = d.mot(POSITION_CHEMIN);
      let x = position & 0xff;
      let y = position >> 8;
      const sens = axe === 'x' ? d.sensX : d.sensY;
      if (axe === 'x' ? d.traceX === x : d.traceY === y) return 'impossible';
      if (sens === 0) return 'impossible';
      if (axe === 'x') x = (x + sens) & 0xff; else y = (y + sens) & 0xff;
      const resultat = this.caseCible(x, y, adresseMonstre);
      if (resultat === 0xff) return 'attaque';
      if (resultat !== 0) return 'impossible';
      const retenue = axe === 'x' ? this.pasChemin(sens, 0, x, y) : this.pasChemin(0, sens, x, y);
      return retenue ? 'trop long' : 'pas';
    };

    const [premier, second] = enX.ecart < enY.ecart ? ['y', 'x'] : ['x', 'y'];
    for (;;) {
      let resultat = essayer(premier);
      if (resultat === 'impossible') {
        resultat = essayer(second);
        if (resultat === 'impossible') return this.finVise(RESULTAT.bloque);
      }
      if (resultat === 'attaque') return this.finVise(RESULTAT.attaque);
      if (resultat === 'trop long') return this.finVise(1);
    }
  }

  finVise(resultat) {
    this.donnees.resultatVise = resultat;
    return undefined;
  }

  // ---- monstre_avance (0x24CE) : le monstre joue son chemin case par case, puis attaque le
  // personnage visé (combat_monstre). Se termine par un saut vers plateau_ciblage.

  *avancerMonstre(adresseMonstre) {
    const d = this.donnees;
    d.adresseCible = adresseMonstre;
    const longueur = d.longueurChemin;
    d.prochainPasMonstre = CHEMIN_MONSTRE;
    for (let n = 0; n < longueur; n++) {
      const avant = this.indexCase(d.octet(adresseMonstre + 1), d.octet(adresseMonstre + 2));
      const occupant = d.octet(GRILLE_OCCUPANTS + avant);
      d.ecrireOctet(GRILLE_OCCUPANTS + avant, 0);
      const pas = d.prochainPasMonstre;
      const x = (d.octet(adresseMonstre + 1) + d.octet(pas)) & 0xff;
      const y = (d.octet(adresseMonstre + 2) + d.octet(pas + 1)) & 0xff;
      d.ecrireOctet(adresseMonstre + 1, x);
      d.ecrireOctet(adresseMonstre + 2, y);
      d.prochainPasMonstre = pas + 2;
      const apres = this.indexCase(x, y);
      d.ecrireOctet(GRILLE_OCCUPANTS + apres, occupant);
      d.ecrireMot(adresseMonstre + 4, (apres + GRILLE_ZONES) & 0xffff);
      yield* this.appeler(QUEST.dessine_carte, { bx: (apres + GRILLE_ZONES) & 0xffff, cx: occupant, dx: (y << 8) | x, di: adresseMonstre });
      yield* this.appeler(QUEST.marque_case, { di: adresseMonstre });
      yield* this.appeler(QUEST.affiche_tampon);
      yield* this.appeler(QUEST.temporise, { cx: ATTENTE_PAS });
    }
    for (let n = 0x32; n > 0; n--) yield* this.appeler(QUEST.attend_retour_vertical, { cx: n });
    yield* this.appeler(QUEST.combat_monstre, { cx: 0, di: adresseMonstre });
    return this.sauter(QUEST.plateau_ciblage);
  }

  // ---- tour_monstre (0x2217) : le tour d'un monstre (DI).

  *tourMonstre(adresseMonstre) {
    const d = this.donnees;
    const etat = d.octet(adresseMonstre);
    if (etat === 0 || (etat & DRAPEAU.enReserve)) return undefined;
    const drapeaux = () => d.octet(adresseMonstre + 6);
    if (d.numeroQuete === QUETE_BRUME && !(drapeaux() & DRAPEAU.reveille)) return yield* this.tourBrume(adresseMonstre);
    if (!(drapeaux() & DRAPEAU.reveille)) return undefined;

    yield* this.appeler(QUEST.dessine_carte, { di: adresseMonstre });
    yield* this.appeler(QUEST.affiche_tampon);
    this.machine.di = adresseMonstre;
    if (drapeaux() & DRAPEAU.endormi) {
      if (this.jeu.hasard.de6() !== 5) return undefined;               // il ne se réveille que sur un 6
      d.ecrireOctet(adresseMonstre + 6, drapeaux() & ~DRAPEAU.endormi);
    }
    if (drapeaux() & DRAPEAU.passeSonTour) {
      d.ecrireOctet(adresseMonstre + 6, drapeaux() & ~DRAPEAU.passeSonTour);
      return undefined;
    }

    // Le premier personnage atteignable, dans l'ordre des fiches, est attaqué. Le numéro visé est
    // le type du personnage (+0x19), qui suit l'ordre des fiches.
    for (let n = 0; n < 5; n++) {
      const fiche = TABLES.fichesPersonnages + 26 * n;
      d.adresseAttaquant = fiche;
      d.ecrireOctet(PERSONNAGE_VISE, d.octet(fiche + 0x19));
      yield* this.monstreVise(fiche, adresseMonstre);
      if (d.resultatVise === RESULTAT.attaque || d.resultatVise === 3) {
        this.machine.di = adresseMonstre;
        return yield* this.avancerMonstre(adresseMonstre);
      }
    }
    return undefined;
  }

  // Quête 17 : un monstre en réserve, non réveillé, est la brume de la mort : 6 pas sur son circuit.
  *tourBrume(adresseMonstre) {
    const d = this.donnees;
    if (!(d.octet(adresseMonstre + 6) & DRAPEAU.enReserve)) return undefined;
    for (let n = 6; n > 0; n--) {
      const routine = d.mot(CIRCUIT_BRUME + ((2 * d.pasBrume) & 0xff));
      yield* this.appeler(routine, { di: adresseMonstre, cx: n });
      yield* this.appeler(QUEST.dessine_carte, { di: adresseMonstre });
      yield* this.appeler(QUEST.marque_case, { di: adresseMonstre });
      yield* this.appeler(QUEST.brume_de_mort, { di: adresseMonstre });
      yield* this.appeler(QUEST.temporise, { cx: 0x96 });
    }
    yield* this.appeler(QUEST.dessine_carte);
    return undefined;
  }

  // Circuit de la brume (circuit_brume, 6 routines de 0x2BE2 à 0x2C26) : un pas dans la direction
  // pas_brume, et la direction suivante au bout du segment. Le circuit fait gauche jusqu'à x = 0,
  // haut jusqu'à y = 0, droite jusqu'à x = 24, gauche jusqu'à x = 0, bas jusqu'à y = 18, droite
  // jusqu'à x = 24. Le 3e segment compare x et y ensemble (un mot) à 24 : y valant 0 à ce moment,
  // cela revient à x = 24.
  pasBrume(direction, adresseMonstre) {
    const d = this.donnees;
    const [champ, sens, finSegment] = SEGMENTS_BRUME[direction];
    const position = (d.octet(adresseMonstre + champ) + sens) & 0xff;
    d.ecrireOctet(adresseMonstre + champ, position);
    if (finSegment(position, d.mot(adresseMonstre + 1))) d.pasBrume = (direction + 1) % SEGMENTS_BRUME.length;
  }

  // brume_de_mort (0x2C36) : le premier héros (fiches 0 à 3) sur la case de la brume perd 1 point
  // de corps (« L'AIR GLACIAL DE LA BRUME DE LA MORT VOUS FAIT DU MAL »), ou meurt s'il n'en a
  // qu'un ; les autres héros de la case sont épargnés. Sans victime, l'écran est seulement affiché.
  // Comme case_libre, Sir Ragnar (fiche 4) n'est pas regardé.
  *brumeDeMort(adresseMonstre) {
    const d = this.donnees;
    for (let n = 0; n < 4; n++) {
      const fiche = this.fichePersonnage(n);
      this.machine.si = fiche;
      if (d.octet(fiche) === 0) continue;
      if (d.octet(fiche + 1) !== d.octet(adresseMonstre + 1) || d.octet(fiche + 2) !== d.octet(adresseMonstre + 2)) continue;
      if (d.octet(fiche + 6) <= 1) {
        d.herosVise = n;                             // heros_courant, lu par mort_heros
        yield* this.appeler(QUEST.mort_heros, { ax: (this.machine.ax & 0xff00) | n });
        return undefined;
      }
      d.ecrireOctet(fiche + 6, d.octet(fiche + 6) - 1);
      yield* this.appeler(QUEST.affiche_message, { ax: (this.machine.ax & 0xff00) | n, bx: MESSAGE_BRUME });
      return undefined;
    }
    return this.sauter(QUEST.affiche_tampon, { ax: (this.machine.ax & 0xff00) | 4 });
  }

  // ---- Morts des monstres

  // retire_monstre (0x2120) : le monstre SI est tué : effacé de sa case et de la liste, puis la
  // routine de mort de son type (types_monstres +3), s'il en a une : primes, objet lâché, escalier
  // qui apparaît, fin du jeu.
  *retirerMonstre(adresseMonstre) {
    const d = this.donnees;
    const m = this.machine;
    d.ecrireOctet(adresseMonstre + 7, d.octet(adresseMonstre + 7) & 0x0f);
    d.ecrireOctet(adresseMonstre, 0);
    d.ecrireOctet(adresseMonstre + 6, 0);
    d.ecrireOctet(d.mot(adresseMonstre + 4) + DECALAGE_OCCUPANTS, 0);
    const entree = (5 * d.octet(adresseMonstre + 9)) & 0xff;
    m.bx = entree;
    const routineDeMort = d.mot(MORTS_MONSTRES + entree);
    if (routineDeMort === 0) return undefined;
    return this.sauter(routineDeMort, { bx: MORTS_MONSTRES + entree });
  }

  // prime_ulag (0x0C20) : « L'EMPEREUR OFFRE 200 PIECES D'OR A L'ASSASSIN D'ULAG », mais le tueur
  // n'en reçoit que 100 (bogue de l'original).
  *primeUlag() {
    yield* this.appeler(QUEST.affiche_message, { bx: MESSAGE_MORT.ulag });
    return this.sauter(QUEST.ajoute_or, { dx: 100 });
  }

  // mort_balur (0x0C2C) : chacun des quatre héros reçoit 150 pièces ; le tueur est retenu
  // (evenement_b) pour la fin de la quête.
  *mortBalur() {
    const d = this.donnees;
    const m = this.machine;
    d.evenementB = d.personnageCourant;
    const ah = m.ax & 0xff00;
    for (let n = 0; n < 4; n++) {
      m.si = this.fichePersonnage(n);
      yield* this.appeler(QUEST.ajoute_or_di, { di: m.si, dx: 150 });
    }
    m.ax = ah | 4;
    return undefined;
  }

  // Primes de 10, 20 et 30 pièces (prime_10 0x0C4A, prime_monstre 0x0C52, prime_30 0x0C7B) au
  // tueur : « VOUS RECEVEZ UNE PRIME DE 20 PIECE D'OR », dont le chiffre des dizaines est écrit
  // dans le texte du message.
  *prime(pieces) {
    const d = this.donnees;
    const chiffre = 0x30 + pieces / 10;
    const texte = (d.mot(TEXTES + CHAINE_PRIME) + TEXTES) & 0xffff;
    d.ecrireOctet(texte, chiffre);
    yield* this.appeler(QUEST.affiche_message, { ax: (this.machine.ax & 0xff00) | chiffre, si: texte, dx: pieces, bx: MESSAGE_MORT.prime });
    return this.sauter(QUEST.ajoute_or, { dx: pieces });
  }

  // mort_chaos_poison (0x0C6F) : prime de 30 pièces, et le tueur reçoit le poison de l'orc
  // (artefact) : « LE GUERRIER DU CHAOS LACHE LE POISON DE L'ORC ».
  *mortChaosPoison() {
    const d = this.donnees;
    yield* this.appeler(QUEST.prime_30);
    const fiche = this.machine.di;
    d.ecrireOctet(fiche + 0x0d, d.octet(fiche + 0x0d) | ARTEFACT_POISON_ORC);
    yield* this.appeler(QUEST.affiche_message, { si: MESSAGE_MORT.poisonOrc, bx: MESSAGE_MORT.poisonOrc });
    return this.sauter(QUEST.affiche_et_pause);
  }

  // etoile_ouest (0x0C82) : 200 pièces au tueur, « LE ZOMBI LACHE L'ETOILE DE L'OUEST ».
  *etoileOuest() {
    yield* this.appeler(QUEST.ajoute_or, { dx: 200 });
    yield* this.appeler(QUEST.affiche_message, { bx: MESSAGE_MORT.etoileOuest });
    return undefined;
  }

  // mort_ouvre_escalier (0x2BB8) : l'escalier (2 × 2 cases, codes 0x38 à 0x3B) apparaît en
  // (14, 7)-(15, 8) dans la grille des occupants, les cases (13, 7) et (13, 8) sont vidées, et la
  // vue est à refaire.
  mortOuvreEscalier() {
    const d = this.donnees;
    d.ecrireOctet(ESCALIER, 0);
    d.ecrireOctet(ESCALIER + 26, 0);
    d.ecrireOctet(ESCALIER + 1, 0x38);
    d.ecrireOctet(ESCALIER + 27, 0x39);
    d.ecrireOctet(ESCALIER + 2, 0x3a);
    d.ecrireOctet(ESCALIER + 28, 0x3b);
    d.ecrireOctet(VUE_A_REFAIRE, 1);
  }

  // mort_sorcier_final (0x2BDC) : le dernier sorcier tué, le jeu est fini (écran final).
  mortSorcierFinal() { this.donnees.ecrireOctet(FIN_DU_JEU, 1); }

  // ---- tour_morcar (0x21C1) : les 32 monstres, avec un test de fin de quête après chacun.

  *tourMorcar() {
    const d = this.donnees;
    yield* this.appeler(QUEST.plateau_ciblage);
    for (let n = 0; n < NOMBRE_MONSTRES; n++) {
      yield* this.appeler(QUEST.tour_monstre, { di: TABLES.monstres + TAILLE_MONSTRE * n });
      yield* this.appeler(QUEST.quete_continue, { di: TABLES.monstres + TAILLE_MONSTRE * n, cx: NOMBRE_MONSTRES - n });
      if ((this.machine.ax & 0xff) === 0) return undefined;
    }
    yield* this.appeler(QUEST.temporise, { cx: 0x12c });
    yield* this.appeler(QUEST.quete_continue);
    if ((this.machine.ax & 0xff) === 0) return undefined;
    d.cibleValidee = 0;
    d.sansSprites = 0;
    d.ecrireMot(POSITION_CURSEUR_CARTE, 0x2c20);
    for (let n = 0; n < 5; n++) {                    // le voile de brume ne dure qu'un tour
      const effets = TABLES.fichesPersonnages + 26 * n + 0x18;
      d.ecrireOctet(effets, d.octet(effets) & 0xfe);
    }
    return undefined;
  }
}

