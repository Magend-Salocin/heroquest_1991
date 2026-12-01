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

