// Événements scriptés de fouille de QUEST.EXE : ce que trouve un héros qui fouille une pièce dont
// la quête a prévu quelque chose (un coffre, un objet, un piège). La table evenements_fouille
// donne une routine par numéro d'événement ; fouille_tresor et fouille_portes l'appellent avec
// DI = la fiche du héros. Règles : original/notes/03-regles.md, « Événements scriptés ».
//
// Plusieurs routines partagent leur fin : de l'or puis un message, une potion curative puis de l'or,
// un message puis apres_sortie (redessin, quête finie ?). Certaines remettent leur événement dans
// la table des zones pour qu'une autre fouille le retrouve (coffres à porter, bouclier, clés).

import { Module, QUEST } from './module.js';
import { Fiche, ARTEFACT, OCTET, definirVariables } from './donnees.js';

definirVariables({
  coffresRamasses: [0x3fbe, OCTET],
  clesAgrain: [0x3fe8, OCTET],
});

const EVENEMENT_PAR_ZONE = 0x4b70;
const PORTES_FOUILLEES = 0x4b9b;
const HEROS_COURANT = 0x3fca;
const MONSTRE_ATTAQUE_HEROS = 0x6eef;     // dans redessin_plateau : le monstre DI attaque le héros courant
const FIN_FOUILLE = 0x6eaa;
const POSITIONS_COFFRES = { magnus: 0x44d9, course: 0x44df };   // (x, y) des coffres à porter, par rang
const GARGOUILLE = 0x4d54;                // monstre 1 de la quête
const OBJET_PORTE = 0x40;                 // fiche +0x0F : un objet de quête porté
const BOUCLIER_ACHETE = 0x01;             // fiche +0x0F bit 1 : le bouclier
const LANCE_ACHETEE = 0x40;               // fiche +0x0E : la lance
const OR_DE_LA_MINE = 0x20 | 0x10;
const TRONE = 0x5e;
const ENCHANTEUR = 3;

// Événements remis en place après la fouille : octet de la table, et valeur.
const REMISE = {
  magnus: [EVENEMENT_PAR_ZONE + 0x23, 7],
  course: [EVENEMENT_PAR_ZONE + 0x19, 0x0d],
  bouclier: [EVENEMENT_PAR_ZONE + 0x29, 0x0e],
  clesAgrain: [EVENEMENT_PAR_ZONE + 0x25, 0x18],
};

export class EvenementsFouille extends Module {
  fiche(adresse) { return new Fiche(this.donnees, adresse); }
  get adresseFiche() { return this.donnees.adresseFicheCourante; }

  // ---- Fins communes

  messagePuisSortie(message) { return this.sauter(QUEST.message_puis_sortie, { si: message }); }

  // loc_6F58 : DX pièces d'or, le message, puis apres_sortie.
  *orPuisMessage(pieces, message) {
    yield* this.appeler(QUEST.ajoute_or, { dx: pieces, si: message });
    yield* this.appeler(QUEST.affiche_message, { bx: message, si: message });
    return this.sauter(QUEST.apres_sortie);
  }

  // potion_or_message (0x6F48) : une potion curative (premier emplacement libre, sinon le second),
  // puis de l'or et le message. La fiche est celle que l'appelant a laissée dans DI.
  *potionPuisOr(adresseFiche, pieces, message) {
    this.donnerCurative(adresseFiche);
    return yield* this.orPuisMessage(pieces, message);
  }

  donnerCurative(adresseFiche) {
    const fiche = this.fiche(adresseFiche);
    fiche.potions |= fiche.porte('potions', 0x04) ? 0x08 : 0x04;
  }

  // loc_6F8B : le héros courant meurt ; l'écran est refait.
  *mourir() {
    const d = this.donnees;
    d.ecrireOctet(HEROS_COURANT, d.personnageCourant);
    yield* this.appeler(QUEST.mort_heros, { si: this.adresseFiche });
    yield* this.appeler(QUEST.efface_ecran_tampon);
    yield* this.appeler(QUEST.fond_vers_tampon);
    yield* this.appeler(QUEST.affiche_nom_portrait);
    return this.sauter(QUEST.init_sprites_icones);
  }

  // ---- Coffres d'or et de potions

  *coffrePotion50(di) { return yield* this.potionPuisOr(di, 50, 0x9a); }
  *armoire(di) { return yield* this.potionPuisOr(di, 30, 0x9e); }
  *coffreKarlen() { return yield* this.orPuisMessage(200, 0xc2); }
  *coffre200() { return yield* this.orPuisMessage(200, 0xf2); }
  *coffre200b() { return yield* this.orPuisMessage(200, 0x228); }
  *coffre250() { return yield* this.orPuisMessage(250, 0x246); }
  *coffre300() { return yield* this.orPuisMessage(300, 0x22a); }
  *coffre350() { return yield* this.orPuisMessage(350, 0x244); }
  *trone500() { return yield* this.orPuisMessage(500, 0x248); }
  // Bogue de l'original : 400 pièces, mais le message annonce 200.
  *coffre400() { return yield* this.orPuisMessage(400, 0x23a); }
  *coffrePotion100(di) { return yield* this.potionPuisOrB(di, 100, 0x22e); }

  // potion_or_message_b (0x713A) : même chose que potion_or_message, autre exemplaire du code.
  *potionPuisOrB(di, pieces, message) {
    this.donnerCurative(di);
    return yield* this.orPuisMessage(pieces, message);
  }

  *coffrePotion(di) {
    this.donnerCurative(di);
    yield* this.afficherMessage(0x24a);
    return this.sauter(QUEST.apres_sortie);
  }

  // 4 : 100 pièces, et la flèche si le piège n'a pas été trouvé : la zone 37 doit avoir été fouillée
  // (portes_fouillees). Le test lit un mot : il faut FFh pour la zone 37 et 00h pour la zone 38.
  *coffre100() {
    const d = this.donnees;
    yield* this.appeler(QUEST.ajoute_or, { dx: 100 });
    if (d.mot(PORTES_FOUILLEES + 0x25) !== 0xff) {
      yield* this.appeler(QUEST.message_puis_sortie, { si: 0x98 });
      const fiche = this.fiche(this.adresseFiche);
      if (fiche.pointsCorps === 1) return yield* this.mourir();
      fiche.pointsCorps -= 1;
    }
    return this.messagePuisSortie(0xa4);
  }

  // Fouille sans rien, ou une fléchette si les pièges de la zone 39 n'ont pas été cherchés.
  *fouilleVide() {
    const d = this.donnees;
    if (d.octet(PORTES_FOUILLEES + 0x27) === 0xff) {
      yield* this.afficherMessage(0x4c);
      return undefined;
    }
    yield* this.appeler(QUEST.son_piege);
    yield* this.appeler(QUEST.message_puis_sortie, { si: 0x98 });
    const fiche = this.fiche(this.adresseFiche);
    if (fiche.pointsCorps === 1) return yield* this.mourir();
    fiche.pointsCorps -= 1;
    return undefined;
  }

  // Coffre piégé : une flèche, 1 point de corps ; la zone 33 est marquée cherchée.
  *coffreFleche() {
    const d = this.donnees;
    d.ecrireOctet(PORTES_FOUILLEES + 0x21, 0xff);
    const fiche = this.fiche(this.adresseFiche);
    fiche.pointsCorps -= 1;
    yield* this.afficherMessage(0x230);
    yield* this.appeler(QUEST.apres_sortie);
    if (this.fiche(this.adresseFiche).pointsCorps === 0) return yield* this.mourir();
    return undefined;
  }

  *coffreDesarme() {
    this.donnees.ecrireOctet(EVENEMENT_PAR_ZONE + 0x21, 0xff);
    yield* this.afficherMessage(0x96);
    return this.sauter(QUEST.apres_sortie);
  }

  coffreDesarme2() { return this.messagePuisSortie(0x96); }
  coffrePiege() { return this.messagePuisSortie(0xe8); }

  // ---- Objets

  // Une lance, sauf pour l'enchanteur (rien, sans message).
  lance() {
    if (this.donnees.personnageCourant === ENCHANTEUR) return undefined;
    this.fiche(this.adresseFiche).equipement |= LANCE_ACHETEE;
    return this.messagePuisSortie(0xa6);
  }

  talisman() {
    const fiche = this.fiche(this.adresseFiche);
    fiche.artefacts |= ARTEFACT.talismanSavoir;
    fiche.pointsEsprit += 2;
    return this.messagePuisSortie(0xba);
  }

  armureBorin() {
    this.fiche(this.adresseFiche).artefacts |= ARTEFACT.armureBorin;
    return this.messagePuisSortie(0xc0);
  }

  *baguette() {
    this.fiche(this.adresseFiche).artefacts |= ARTEFACT.baguetteRappel;
    return yield* this.orPuisMessage(150, 0xca);
  }

  *lameEsprit() {
    this.fiche(this.adresseFiche).artefacts |= ARTEFACT.lameEsprit;
    yield* this.afficherMessage(0xf0);
    return undefined;
  }

  // 14 : un bouclier, mais pas pour l'enchanteur, qui laisse l'événement pour un autre héros.
  bouclier() {
    const d = this.donnees;
    if (d.personnageCourant === ENCHANTEUR) {
      d.ecrireOctet(...REMISE.bouclier);
      return this.messagePuisSortie(0xe4);
    }
    this.fiche(this.adresseFiche).objetsQuete |= BOUCLIER_ACHETE;
    return this.messagePuisSortie(0xe4);
  }

  // 30 : l'or de la mine, 5000 pièces ; le héros ne peut plus attaquer ni se défendre.
  orMine() {
    const d = this.donnees;
    d.ecrireOctet(0x3fc0, 0);
    const fiche = this.fiche(this.adresseFiche);
    fiche.or += 5000;
    fiche.objetsQuete |= OR_DE_LA_MINE;
    return this.messagePuisSortie(0xda);
  }

  // ---- Objets de quête à porter (un seul à la fois, +0x0F bit 0x40)

  // 7 : un des 3 coffres du prince Magnus (250 pièces). Tant qu'il en reste, l'événement est remis.
  *coffreMagnus() {
    const d = this.donnees;
    if (d.coffresRamasses !== 3) d.ecrireOctet(...REMISE.magnus);
    const fiche = this.fiche(this.adresseFiche);
    if (fiche.porte('objetsQuete', OBJET_PORTE)) return this.sauter(FIN_FOUILLE, { di: fiche.adresse });
    yield* this.ramasserCoffre(POSITIONS_COFFRES.magnus);
    fiche.objetsQuete |= OBJET_PORTE;
    fiche.or += 250;
    return this.messagePuisSortie(0xaa);
  }

  // 13 : un des 2 coffres de la course (100 pièces).
  *coffreCourse() {
    const d = this.donnees;
    if (d.coffresRamasses !== 1) d.ecrireOctet(...REMISE.course);
    const fiche = this.fiche(this.adresseFiche);
    if (fiche.porte('objetsQuete', OBJET_PORTE)) return this.sauter(QUEST.apres_sortie, { si: 0xd2 });
    yield* this.ramasserCoffre(POSITIONS_COFFRES.course);
    fiche.objetsQuete |= OBJET_PORTE;
    return yield* this.orPuisMessage(100, 0xd0);
  }

  // Le coffre de rang coffresRamasses disparaît du plateau.
  *ramasserCoffre(positions) {
    const d = this.donnees;
    const rang = d.coffresRamasses;
    d.coffresRamasses += 1;
    yield* this.appeler(QUEST.adresse_case, { cx: d.mot(positions + ((2 * rang) & 0xff)) });
    d.ecrireOctet(this.machine.bx + 0x400, 0);
  }

  // Les clés d'Agrain : une par héros (100 pièces), quatre en tout ; l'événement est remis tant
  // qu'il en reste.
  *clesAgrain() {
    const d = this.donnees;
    const fiche = this.fiche(this.adresseFiche);
    if (fiche.porte('objetsQuete', OBJET_PORTE)) {
      yield* this.afficherMessage(0x238);
      return undefined;
    }
    yield* this.appeler(QUEST.ajoute_or, { dx: 100 });
    fiche.objetsQuete |= OBJET_PORTE;
    yield* this.afficherMessage(0x236);
    yield* this.appeler(QUEST.apres_sortie);
    d.clesAgrain += 1;
    if (d.clesAgrain !== 4) d.ecrireOctet(...REMISE.clesAgrain);
    return undefined;
  }

  // ---- Monstres et passages

  // La gargouille s'anime et attaque le héros.
  *gargouille() {
    const d = this.donnees;
    d.ecrireOctet(GARGOUILLE + 6, d.octet(GARGOUILLE + 6) | 0x01);
    yield* this.afficherMessage(0xe6);
    return this.sauter(MONSTRE_ATTAQUE_HEROS, { di: GARGOUILLE });
  }

  // 8 : la clé de Melar ; le trône glisse et ouvre un passage. Le trône va en (20, 4), ou en (20, 2)
  // si un héros est en (20, 4) ; si les deux sont occupés, il disparaît. Seules les 4 premières
  // fiches sont regardées.
  *cleMelar() {
    const d = this.donnees;
    yield* this.appeler(QUEST.message_puis_sortie, { si: 0xb6 });
    d.ecrireOctet(0x58d1, 0);
    const occupe = (caseMurs) => [0, 1, 2, 3].some((n) => d.mot(0x4663 + 26 * n + 4) === caseMurs);
    let trone = 0x56eb;
    if (occupe(trone)) {
      trone = 0x56b7;
      if (occupe(trone)) trone = null;
    }
    if (trone !== null) d.ecrireOctet(trone + 0x200, TRONE);
    d.ecrireOctet(0x56d2, 0x1c);
    yield* this.appeler(QUEST.revele_derriere_porte, { bx: 0x56d2 });
    return this.sauter(FIN_FOUILLE);
  }
}

export const EVENEMENTS_FOUILLE = [
  [0x6f0c, 'evt_coffre_desarme_2', 'coffreDesarme2'], [0x6f12, 'fouille_vide', 'fouilleVide'],
  [0x6f38, 'evt_coffre_potion_50', 'coffrePotion50'], [0x6f40, 'evt_armoire', 'armoire'],
  [0x6f63, 'evt_coffre_100', 'coffre100'], [0x6fa4, 'evt_lance', 'lance'],
  [0x6fba, 'evt_coffre_magnus', 'coffreMagnus'], [0x6ffa, 'evt_cle_melar', 'cleMelar'],
  [0x7043, 'evt_talisman', 'talisman'], [0x7055, 'evt_armure_borin', 'armureBorin'],
  [0x7063, 'evt_coffre_karlen', 'coffreKarlen'], [0x706c, 'evt_coffre_course', 'coffreCourse'],
  [0x70ad, 'evt_or_mine', 'orMine'], [0x70c9, 'evt_coffre_200', 'coffre200'],
  [0x70d2, 'prend_lame_esprit', 'lameEsprit'], [0x70e1, 'evt_coffre_200_b', 'coffre200b'],
  [0x70ea, 'evt_coffre_250', 'coffre250'], [0x70f3, 'evt_coffre_300', 'coffre300'],
  [0x70fc, 'evt_coffre_350', 'coffre350'], [0x7105, 'evt_trone_500', 'trone500'],
  [0x710e, 'evt_coffre_400', 'coffre400'], [0x7117, 'evt_coffre_potion_100', 'coffrePotion100'],
  [0x7120, 'coffre_potion', 'coffrePotion'], [0x713a, 'potion_or_message_b', 'potionPuisOrB'],
  [0x7156, 'coffre_fleche', 'coffreFleche'], [0x7179, 'coffre_desarme', 'coffreDesarme'],
  [0x7187, 'cles_agrain', 'clesAgrain'], [0x71c0, 'evt_baguette', 'baguette'],
  [0x71d1, 'evt_bouclier', 'bouclier'], [0x71f1, 'evt_coffre_piege', 'coffrePiege'],
  [0x71f7, 'coffre_gargouille', 'gargouille'],
];

