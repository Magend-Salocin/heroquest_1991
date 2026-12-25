// Combat de QUEST.EXE : dés de chaque camp, attaque d'un héros, attaque d'un monstre.
// Règles : original/notes/03-regles.md, « Attaque du héros » et « Monstres ».
//
// Déroulé d'une attaque, dans les deux sens :
//   1. chaque camp lance ses dés ; l'attaquant compte les crânes, le défenseur ses boucliers ;
//   2. les dés s'affichent : côté héros à gauche, côté monstre à droite ;
//   3. plus de crânes que de boucliers : le monstre meurt (il n'a pas de points de corps),
//      ou le héros perd la différence en points de corps ;
//   4. gros plan du combat, puis message.

import { Module, QUEST, MESSAGE, SEGMENT } from './module.js';
import { BOUTON } from './messages.js';
import { Fiche, TABLES, ARTEFACT, OBJET_QUETE, POTION, ARMURE, EFFET_SORT, IMAGE_MONSTRE, OCTET, definirVariables } from './donnees.js';

definirVariables({
  attaqueADistance: [0x3fb7, OCTET],      // 1 : arme lancée ou tirée
  desAttaqueHeros: [0x3fb8, OCTET],
  desDefenseHeros: [0x3fb9, OCTET],
  desAttaqueMonstre: [0x3fba, OCTET],
  desDefenseMonstre: [0x3fbb, OCTET],
  cranes: [0x3fd2, OCTET],                // crânes du dernier combat
  boucliers: [0x3fd3, OCTET],             // boucliers du dernier combat
  personnageAttaque: [0x3fbc, OCTET],     // numéro du personnage que le monstre attaque
  combatMonstreEnCours: [0x3fb6, OCTET],
  attaqueRepetee: [0x3fb3, OCTET],        // bit 1 : seconde attaque du poison d'orc déjà faite
  secondeAttaqueFaite: [0x0e0e, OCTET],   // 1 après la seconde attaque du poison d'orc (remis à 0 à chaque tour)
});

export const FACE = { crane: 0, bouclierBlanc: 1, bouclierNoir: 2 };

// Affichage des dés (affiche_des) : image du dé, et colonne de chaque camp (position à l'écran
// y × 320 + x de la première icône, puis décalage horizontal entre deux icônes).
const ICONE_DE = { crane: 0x6120, bouclier: 0x6220 };
const COLONNE = {
  heros: { position: 90 * 320 + 96, pas: -16 },
  monstre: { position: 90 * 320 + 200, pas: 16 },
};

// Type du Sorcier-Roi dans types_monstres : 11 ou 12 jusqu'à la quête 14 du code, 26 ensuite.
const QUETE_SORCIER_ROI_26 = 15;

// Mode attaque (icône 1 enfoncée).
const SIR_RAGNAR = 4;
const ICONE_ATTAQUE_ETAT = 0x4289;        // état de l'icône d'attaque (icones_panneau, icône 1, +6)
const ICONE_ENFONCEE = 0x1c;
const VISEE_ANNULEE = 0x3fb1;             // remis à 0 ici, jamais posé ailleurs : son test est mort
const ZONE_ANNULER = 0x4337;              // icône d'annulation, (224, 180)-(240, 196)
const DESIGNE_CASE_SANS_CLIC = 0x0cf9;    // designe_case après la lecture des commandes
const COMMANDE = { boutonGauche: 0x10, boutonDroit: 0x20 };
const PORTEE = { permise: 0, horsDeVue: 1, horsDePortee: 0xfc, arbaleteAuContact: 0xfd, murOuVueCoupee: 0xfe };
// Arme en main (fiche +0x11) : bits 1 et 2 épées (les diagonales permises), 0x10 arbalète,
// 0x20 hache à main, 0x40 lance (portée longue et diagonales).
const ARME = { diagonales: [0x01, 0x02, 0x40], arbalete: 0x10, aDistance: 0x10 | 0x20 | 0x40 };
const MUR = { haut: 0x80, gauche: 0x40 };
const MAX_DES_AFFICHES = 7;
const TAILLE_DE = 16;
const MESSAGE_ATTAQUE = { horsDePortee: 0x22, pasTirerDIci: 0x28 };
const MONSTRE_REVEILLE = 0x01;
const QUETE_EXTENSION = 0x0f;
const ARTEFACTS_D_ATTAQUE = ARTEFACT.poisonOrc | ARTEFACT.lameEsprit;

// Gros plan du combat.
const ARMES_LANCEES = [0x20, 0x40];       // hache à main, lance (+0x11 et +0x0E)
const SEQUENCES_HEROS = 0xa381;           // 7 octets par type de héros
const SEQUENCE_ARME_LANCEE = 0xa3a4;
const SEQUENCES_HEROS_TOUCHE = 0xa3ac;    // un mot par type de héros
const SEQUENCES_HEROS_MORT = 0xa3d9;
const SEQUENCES_MONSTRE = { attaque: 0xa1c9, touche: 0xa1d9, tue: 0xa1e9, toucheDistance: 0xa1f9, tueDistance: 0xa209 };
const MONSTRE_COMBAT_ECRAN = 0xa1b7;      // position du monstre par classe
const POSES_MEN = { position: 0xa0fd, taille: 0xa13b, ecran: 0xa179 };
const IMAGES_PERSONNAGES = 0x4f38;
const SPRITES = 0x4bc6;
const TAILLE_SPRITE = 0x17;
const SEGMENT_MONSTRES = 0x5e29;
const POSITION_ARME_LANCEE = 0x8ee6;
const IMAGE_ARME_LANCEE = 0x2f20;
const TYPE_HEROS_X2 = 0x37e9;             // mot temporaire (erreur_fichier) : type du héros × 2
const ATTENTE_IMAGE = 0x37f7;             // mot temporaire : attente avant l'image suivante
const SEQUENCE_MONSTRE = 0x37ed;          // mot temporaire (ligne_carte) : image suivante du monstre
const SEQUENCE_HEROS = 0x37f1;            // mot temporaire : pose suivante du héros
const PROCHAIN_PAS = 0x3fcc;
const FIN_SEQUENCE = 0xff;
const IMAGE_INCHANGEE = 0x7d;
const DECALE_PROJECTILE = 0xfe;
const DECALAGE_PROJECTILE = 0x4f8;        // 4 rangées plus haut, 8 points à gauche

// Classe d'un monstre dans le gros plan : son image (0 à 7), sauf 9 (classe 1) et les autres (7).
function classeCombat(image) {
  if (image <= 7) return image;
  return image === 9 ? 1 : 7;
}

export class Combat extends Module {
  // ---- Mode attaque

  // affiche_des (0x0BE6) : AL dés (7 au plus) de l'icône BX (16 × 16, ODDS&SOD), le premier en BP,
  // les suivants décalés de DX. (afficherDes, plus bas, est l'appel de cette routine.)
  *dessinerDes(nombre, icone, position, pas) {
    const m = this.machine;
    if (nombre === 0) return;
    let restants = Math.min(nombre, MAX_DES_AFFICHES);
    for (; restants > 0; restants--) {
      yield* this.copierImage(SEGMENT.odds, icone, position, TAILLE_DE, TAILLE_DE);
      position = (position + pas) & 0xffff;
      m.bx = icone;
      m.dx = pas;
      m.bp = position;
    }
    m.cx = 0;
  }

  // portee_attaque (0x0A3E) : le héros DI peut-il frapper la cible ? AL = 0 si oui ; FCh hors de
  // portée ; FDh arbalète au contact ; FEh mur entre les deux, ou ligne de vue coupée pour une
  // arme à distance. Seul le mur (bits 0x40 et 0x80) bloque au contact : une porte fermée, non.
  porteeAttaque(fiche) {
    const d = this.donnees;
    const m = this.machine;
    d.carteSimplifiee = 0;
    d.ligneLibre = 0;
    const cible = d.adresseCible;
    const ecart = (a, b) => { const v = (a - b) & 0xff; return v > 0x80 ? (-v) & 0xff : v; };
    const heros = d.mot(fiche + 1);
    const visee = d.mot(cible + 1);
    const arme = d.octet(fiche + 0x11);
    const dx = ecart(heros & 0xff, visee & 0xff);
    const dy = ecart(heros >> 8, visee >> 8);
    let resultat;
    if (dx > 1 || dy > 1) {
      if (!(arme & ARME.aDistance)) return this.rendre(PORTEE.horsDePortee);
      d.attaqueADistance = 1;
      this.jeu.ligneDeVue.tirLigneLibre();
      if (d.resultatVise !== 1) return this.rendre(PORTEE.permise);
      d.attaqueADistance = 0;
      return this.rendre(PORTEE.murOuVueCoupee);
    }
    if (dy + dx === 2) {
      resultat = ARME.diagonales.includes(arme) ? PORTEE.permise : PORTEE.horsDePortee;
    } else {
      const caseMurs = d.mot(fiche + 4);
      let mur;
      if ((heros & 0xff) > (visee & 0xff)) mur = d.octet(caseMurs) & MUR.gauche;
      else if ((heros & 0xff) < (visee & 0xff)) mur = d.octet(caseMurs + 1) & MUR.gauche;
      else if ((heros >> 8) > (visee >> 8)) mur = d.octet(caseMurs) & MUR.haut;
      else mur = d.octet(caseMurs + 26) & MUR.haut;
      if (mur) return this.rendre(PORTEE.murOuVueCoupee);
      resultat = PORTEE.permise;
    }
    if (arme & ARME.arbalete) resultat = PORTEE.arbaleteAuContact;
    return this.rendre(resultat);
  }

  rendre(al) {
    this.machine.ax = (this.machine.ax & 0xff00) | al;
  }

  // mode_attaque (0x0833) : icône d'attaque enfoncée. Ni Sir Ragnar ni un héros qui porte l'or de
  // la mine. La carte s'ouvre ; le joueur clique sur un monstre, ou annule (bouton droit, icône
  // d'annulation). Puis la portée de l'arme décide : attaque, ou un message et fin de l'action.
  // Un monstre pas encore réveillé est toujours « HORS DE PORTEE ». Dans les quêtes de l'extension,
  // si ce monstre a d'autres drapeaux (endormi, tempête...), le héros perd en plus son arme en
  // main, son poison d'orc et sa lame de l'esprit (voir bogues-reecriture.md).
  *modeAttaque() {
    const d = this.donnees;
    const m = this.machine;
    if (d.personnageCourant === SIR_RAGNAR) return undefined;
    if (d.octet(ICONE_ATTAQUE_ETAT) !== ICONE_ENFONCEE) return undefined;
    m.di = d.adresseFicheCourante;
    if (d.ficheCourante.porte('objetsQuete', OBJET_QUETE.orDeLaMine)) return undefined;
    yield* this.appeler(QUEST.son_clic);
    d.ecrireOctet(VISEE_ANNULEE, 0);
    d.monstreDesigne = 0;
    d.carteCible = 1;
    yield* this.appeler(QUEST.plateau_ciblage);
    for (;;) {
      yield* this.appeler(QUEST.attend_trame);
      yield* this.appeler(QUEST.curseur_memorise);
      yield* this.appeler(QUEST.clic_attaque);
      yield* this.appeler(QUEST.curseur_dessine);
      yield* this.appeler(QUEST.affiche_tampon);
      yield* this.appeler(QUEST.curseur_efface);
      if (d.commandes & COMMANDE.boutonDroit) return this.sauter(QUEST.fin_action);
      m.si = ZONE_ANNULER;
      if (d.commandes & COMMANDE.boutonGauche) yield* this.appeler(QUEST.zone_sous_curseur);
      if (m.bx === 2) return this.sauter(QUEST.fin_action);
      if (d.cibleValidee === 0) continue;
      if (d.cibleValidee === 0xff) return this.sauter(QUEST.fin_action);

      yield* this.appeler(QUEST.calcule_attaque_heros);
      yield* this.appeler(QUEST.portee_attaque);
      d.resultatVise = m.ax & 0xff;
      m.si = d.adresseCible;
      if (d.octet(VISEE_ANNULEE) === 0) break;
      d.cibleValidee = 0;
    }

    const monstre = d.adresseCible;
    if (!(d.octet(monstre + 6) & MONSTRE_REVEILLE)) {
      if (d.numeroQuete >= QUETE_EXTENSION && (d.octet(monstre + 6) & 0xbf)) this.lacherArmes(m);
      return yield* this.messageAttaque(MESSAGE_ATTAQUE.horsDePortee);
    }
    const portee = d.resultatVise;
    if (portee === PORTEE.permise) return this.sauter(QUEST.attaque_heros);
    if (portee === PORTEE.horsDeVue) return this.sauter(QUEST.fin_action);
    if (portee === PORTEE.arbaleteAuContact || portee === PORTEE.murOuVueCoupee) {
      return yield* this.messageAttaque(MESSAGE_ATTAQUE.pasTirerDIci);
    }
    return yield* this.messageAttaque(MESSAGE_ATTAQUE.horsDePortee);
  }

  // Le héros perd son arme en main (retirée aussi de l'équipement) et ses artefacts d'attaque.
  // Bogue de l'original : les bits en service (+0x12) sont inversés (xor 0x18) au lieu d'être
  // effacés : avec un seul des deux artefacts en service, l'autre passe en service.
  lacherArmes(m) {
    const fiche = this.donnees.ficheCourante;
    m.di = fiche.adresse;
    if (fiche.armeEnMain !== 0) {
      fiche.equipement ^= fiche.armeEnMain;
      fiche.armeEnMain = 0;
    }
    const enService = fiche.artefactsEnService & ARTEFACTS_D_ATTAQUE;
    if (enService !== 0) {
      fiche.artefacts ^= enService;
      fiche.artefactsEnService ^= ARTEFACTS_D_ATTAQUE;
    }
  }

  *messageAttaque(message) {
    const d = this.donnees;
    d.sansSprites = 1;
    yield* this.appeler(QUEST.affiche_message, { si: message, bx: message });
    d.sansSprites = 0;
    return this.sauter(QUEST.fin_action);
  }

  // clic_attaque (0x0C98) : au clic gauche sur un monstre, la cible est validée une fois le
  // bouton relâché ; sans clic, le nom de ce qui est sous le curseur s'affiche (designe_case).
  *clicAttaque() {
    const d = this.donnees;
    if (!(d.commandes & COMMANDE.boutonGauche)) return this.sauter(DESIGNE_CASE_SANS_CLIC);
    if (d.monstreDesigne === 0) return undefined;
    yield* this.appeler(QUEST.attend_relache_boutons);
    d.cibleValidee = 1;
    return undefined;
  }

  // ---- Gros plan du combat

  // animation_combat (0x1F14) : gros plan d'un héros qui frappe. Une arme lancée (hache à main,
  // lance) quitte l'inventaire et c'est elle qu'on voit voler ; sinon les poses du héros selon son
  // type. Le monstre réagit selon sa classe d'image et selon qu'il meurt ou non.
  *animationCombat() {
    const d = this.donnees;
    const m = this.machine;
    const fiche = new Fiche(d, d.adresseAttaquant);
    m.di = fiche.adresse;
    let sequenceHeros;
    if (d.attaqueADistance) {
      for (const arme of ARMES_LANCEES) {
        if (fiche.armeEnMain & arme) { fiche.armeEnMain ^= arme; fiche.equipement ^= arme; }
      }
      sequenceHeros = SEQUENCE_ARME_LANCEE;
    } else {
      d.ecrireMot(TYPE_HEROS_X2, 2 * fiche.type);
      sequenceHeros = SEQUENCES_HEROS + 7 * fiche.type;
    }
    const monstre = d.adresseCible;
    m.si = monstre;
    const classe = 2 * classeCombat(d.octet(monstre + 8));
    let sequenceMonstre;
    if (d.octet(monstre + 7) !== 0) {
      d.pasEnFile = 3;
      d.prochainPas = QUEST.son_monstre_touche;
      sequenceMonstre = d.mot((d.attaqueADistance ? SEQUENCES_MONSTRE.toucheDistance : SEQUENCES_MONSTRE.touche) + classe);
    } else {
      sequenceMonstre = d.mot(SEQUENCES_MONSTRE.tue + classe);
      d.prochainPas = QUEST.son_monstre_tue;
      d.pasEnFile = 6;
      if (d.attaqueADistance) sequenceMonstre = d.mot(SEQUENCES_MONSTRE.tueDistance + classe);
    }
    const positionMonstre = d.mot(MONSTRE_COMBAT_ECRAN + classe);
    d.attaqueADistance = 0;
    return yield* this.grosPlanCombat(sequenceMonstre, sequenceHeros, positionMonstre);
  }

  // animation_attaque_monstre (0x20BB) : gros plan d'un monstre qui frappe le héros attaqué ; le héros
  // est touché, ou meurt s'il n'a plus de points de corps. Bogue de l'original : le son (touché ou
  // tué) dépend des drapeaux du monstre (+6), toujours non nuls pour un monstre qui attaque, et non
  // du héros : c'est toujours le son du coup.
  *animationAttaqueMonstre() {
    const d = this.donnees;
    const m = this.machine;
    const fiche = new Fiche(d, d.adresseAttaquant);
    d.ecrireMot(TYPE_HEROS_X2, 2 * fiche.type);
    const sequences = fiche.pointsCorps !== 0 ? SEQUENCES_HEROS_TOUCHE : SEQUENCES_HEROS_MORT;
    const sequenceHeros = d.mot(sequences + 2 * fiche.type);
    const monstre = d.adresseCible;
    m.si = monstre;
    const classe = 2 * classeCombat(d.octet(monstre + 8));
    const sequenceMonstre = d.mot(SEQUENCES_MONSTRE.attaque + classe);
    m.di = SEQUENCES_MONSTRE.attaque;
    const positionMonstre = d.mot(MONSTRE_COMBAT_ECRAN + classe);
    d.pasEnFile = 4;
    d.prochainPas = QUEST.son_monstre_tue;
    if (d.octet(monstre + 6) !== 0) {
      d.pasEnFile = 3;
      d.prochainPas = QUEST.son_monstre_touche;
    }
    return yield* this.grosPlanCombat(sequenceMonstre, sequenceHeros, positionMonstre);
  }

  // gros_plan_combat (0x1FBF) : joue les deux séquences d'images en même temps, une image toutes les
  // 50 unités d'attente (500 la première). Le monstre est dessiné d'après images_personnages, le
  // héros d'après les poses de MEN.VGA (ou l'arme lancée, d'ODDS&SOD). Dans une séquence, 7Dh garde
  // l'image, FEh décale le projectile, FFh termine (la dernière image reste). Le son part après
  // pas_en_file images.
  *grosPlanCombat(sequenceMonstre, sequenceHeros, positionMonstre) {
    const d = this.donnees;
    const m = this.machine;
    d.ecrireMot(ATTENTE_IMAGE, 500);
    d.ecrireMot(SEQUENCE_MONSTRE, sequenceMonstre);
    d.ecrireMot(SEQUENCE_HEROS, sequenceHeros);
    yield* this.appeler(QUEST.init_sprites_icones, { cx: sequenceMonstre, dx: sequenceHeros, bx: positionMonstre });
    const heros = SPRITES;
    const adversaire = SPRITES + TAILLE_SPRITE;
    d.ecrireMot(adversaire + 0x10, positionMonstre);
    d.ecrireMot(adversaire + 8, d.mot(SEGMENT_MONSTRES));
    let segmentHeros = d.mot(SEGMENT.annexe);
    if (d.mot(SEQUENCE_HEROS) === SEQUENCE_ARME_LANCEE) {
      d.ecrireMot(heros + 0x10, POSITION_ARME_LANCEE);
      d.ecrireOctet(heros + 6, 16);
      d.ecrireOctet(heros + 7, 16);
      d.ecrireMot(heros + 0x0c, IMAGE_ARME_LANCEE);
      segmentHeros = d.mot(SEGMENT.odds);
    }
    d.ecrireMot(heros + 8, segmentHeros);
    m.ax = segmentHeros;

    for (;;) {
      yield* this.appeler(QUEST.restaure_tampon_combat);
      yield* this.imageMonstre(adversaire);
      yield* this.imageHeros(heros);
      yield* this.appeler(QUEST.affiche_valeurs_fiche);
      yield* this.appeler(QUEST.affiche_tampon);
      d.pasEnFile = d.pasEnFile - 1;
      if (d.pasEnFile === 0) yield* this.appeler(d.prochainPas, { bx: PROCHAIN_PAS });
      yield* this.appeler(QUEST.temporise, { cx: d.mot(ATTENTE_IMAGE) });
      d.ecrireMot(ATTENTE_IMAGE, 50);
      if (this.sequenceFinie(SEQUENCE_MONSTRE) && this.sequenceFinie(SEQUENCE_HEROS)) break;
    }
    d.pasEnFile = 0;
    d.prochainPas = 0;
    return undefined;
  }

  sequenceFinie(variable) {
    this.machine.bx = this.donnees.mot(variable);
    return this.donnees.octet(this.machine.bx) === FIN_SEQUENCE;
  }

  // Image suivante du monstre : FFh redessine la dernière, 7Dh ne dessine rien.
  *imageMonstre(sprite) {
    const d = this.donnees;
    const m = this.machine;
    m.si = sprite;
    const adresse = d.mot(SEQUENCE_MONSTRE);
    m.di = adresse;
    const image = d.octet(adresse);
    m.bx = (m.bx & 0xff00) | image;
    if (image !== FIN_SEQUENCE) {
      d.ecrireMot(SEQUENCE_MONSTRE, adresse + 1);
      if (image === IMAGE_INCHANGEE) return;
      m.bx = 4 * image;
      d.ecrireMot(sprite + 6, d.mot(IMAGES_PERSONNAGES + 4 * image));
      d.ecrireMot(sprite + 0x0c, d.mot(IMAGES_PERSONNAGES + 4 * image + 2));
      m.ax = d.mot(IMAGES_PERSONNAGES + 4 * image + 2);
    }
    yield* this.appeler(QUEST.dessine_sprite, { si: sprite });
  }

  // Pose suivante du héros : FFh garde la dernière pose (relue juste avant), 7Dh ne dessine rien,
  // FEh décale le projectile vers la gauche et un peu plus haut.
  *imageHeros(sprite) {
    const d = this.donnees;
    const m = this.machine;
    const adresse = d.mot(SEQUENCE_HEROS);
    m.di = adresse;
    m.si = sprite;
    let pose = d.octet(adresse);
    if (pose === FIN_SEQUENCE) pose = d.octet(adresse - 1);
    else d.ecrireMot(SEQUENCE_HEROS, adresse + 1);
    m.bx = (m.bx & 0xff00) | pose;
    if (pose === IMAGE_INCHANGEE) return;
    if (pose === DECALE_PROJECTILE) {
      d.ecrireMot(sprite + 0x10, d.mot(sprite + 0x10) - DECALAGE_PROJECTILE);
    } else {
      m.bx = 2 * pose;
      d.ecrireMot(sprite + 6, d.mot(POSES_MEN.taille + 2 * pose));
      d.ecrireMot(sprite + 0x10, d.mot(POSES_MEN.ecran + 2 * pose));
      d.ecrireMot(sprite + 0x0c, d.mot(POSES_MEN.position + 2 * pose));
      m.ax = d.mot(POSES_MEN.position + 2 * pose);
    }
    yield* this.appeler(QUEST.dessine_sprite, { si: sprite });
  }

  // ---- Dés

  // Face d'un dé de combat (de_combat, 0x21B7) : 3 crânes, 2 boucliers blancs, 1 bouclier noir.
  lancerDe() {
    return this.donnees.octet(TABLES.facesDe + this.jeu.hasard.de6());
  }

  // Lance des dés et compte les crânes (compte_cranes, 0x5D8C).
  // Le compteur de dés est un octet décrémenté avant le test : 0 dé en lance 256.
  compterCranes(des) {
    let cranes = 0;
    for (let n = 0; n < (des || 256); n++) if (this.lancerDe() === FACE.crane) cranes++;
    return cranes & 0xff;
  }

  // Dés du monstre visé (calcule_des_monstre, 0x0B28), lus dans types_monstres.
  calculerDesMonstre() {
    const d = this.donnees;
    const type = TABLES.typesMonstres + ((5 * d.cible.type) & 0xff);   // calcul sur un octet, comme l'original
    d.desAttaqueMonstre = d.octet(type + 1);
    d.desDefenseMonstre = d.octet(type + 2);
  }

  // Dés d'attaque du héros courant (calcule_attaque_heros, 0x214D).
  calculerAttaqueHeros() {
    const d = this.donnees;
    const fiche = d.ficheCourante;
    d.desAttaqueHeros = fiche.desAttaque;

    // Une arme en main : la table des armes donne ses dés, ou 0 pour garder ceux de la fiche.
    // Les artefacts ne sont alors pas regardés.
    const arme = numeroBit(fiche.armeEnMain);
    if (arme !== null) {
      const des = d.octet(TABLES.desArmes + 6 - arme) & 3;
      if (des !== 0) d.desAttaqueHeros = des + 1;
      return;
    }
    if (fiche.porte('artefactsEnService', ARTEFACT.poisonOrc)) {
      d.attaqueADistance = 0;
      d.desAttaqueHeros = 2;
      return;
    }
    if (fiche.porte('artefactsEnService', ARTEFACT.lameEsprit)) {
      d.attaqueADistance = 0;
      const image = d.cible.image;
      const mortVivant = image === IMAGE_MONSTRE.squelette || image === IMAGE_MONSTRE.zombi || image === IMAGE_MONSTRE.momie;
      d.desAttaqueHeros = mortVivant ? 4 : 3;
    }
  }

  // Bonus du héros juste avant l'attaque (bonus_attaque_heros, 0x0B44).
  appliquerBonusAttaque() {
    const d = this.donnees;
    const fiche = d.ficheCourante;
    if (this.cibleEstSorcierRoi() && !fiche.porte('artefactsEnService', ARTEFACT.lameEsprit)) {
      d.desAttaqueHeros = 0;
      return;
    }
    let des = d.desAttaqueHeros;
    if (fiche.porte('potionsActives', POTION.force)) {
      des += 2;
      fiche.retire('potionsActives', POTION.force);
    }
    if (fiche.porte('effetsSorts', EFFET_SORT.courage)) {
      fiche.retire('effetsSorts', EFFET_SORT.courage);
      des += 2;
    }
    d.desAttaqueHeros = des;
  }

  // Dés de défense du héros attaqué (calcule_defense_heros, 0x0B8B).
  calculerDefenseHeros() {
    const d = this.donnees;
    const fiche = d.ficheCourante;
    if (fiche.porte('objetsQuete', OBJET_QUETE.orDeLaMine)) {
      d.desDefenseHeros = 0;
      return;
    }
    let des = fiche.desDefense;
    if (fiche.porte('artefactsEnService', ARTEFACT.armureBorin)) des = 4;
    else if (fiche.porte('armures', ARMURE.armureDePlates)) des = 4;
    else if (fiche.porte('armures', ARMURE.cotteDeMailles)) des = 3;
    if (fiche.porte('armures', ARMURE.bouclier)) des += 1;
    if (fiche.porte('armures', ARMURE.casque)) des += 1;
    if (fiche.porte('potionsActives', POTION.tenacite)) {
      des += 2;
      fiche.retire('potionsActives', POTION.tenacite);
      fiche.retire('potions', POTION.tenacite);
    }
    if (fiche.porte('effetsSorts', EFFET_SORT.peauDePierre)) {
      fiche.retire('effetsSorts', EFFET_SORT.peauDePierre);
      des += 2;
    }
    d.desDefenseHeros = des;
  }

  cibleEstSorcierRoi() {
    const type = this.donnees.cible.type;
    if (this.donnees.numeroQuete >= QUETE_SORCIER_ROI_26) return type === 26;
    return type === 11 || type === 12;
  }

  // ---- Attaque d'un héros (attaque_heros, 0x0936)
  // Atteinte par un saut depuis mode_attaque, quand le joueur a choisi un monstre à portée.
  // Se termine par un saut vers fin_action.

  *attaqueHeros() {
    const d = this.donnees;
    yield* this.appeler(QUEST.fin_deplacement);
    d.adresseAttaquant = d.adresseFicheCourante;

    for (;;) {
      yield* this.appeler(QUEST.charge_men);
      this.appliquerBonusAttaque();
      this.calculerDesMonstre();

      d.cranes = d.desAttaqueHeros ? this.compterCranes(d.desAttaqueHeros) : 0;
      d.boucliers = this.compterBoucliersMonstre(d.desDefenseMonstre);
      yield* this.afficherDes(d.boucliers, ICONE_DE.bouclier, COLONNE.monstre);
      yield* this.afficherDes(d.cranes, ICONE_DE.crane, COLONNE.heros);
      yield* this.appeler(QUEST.sauve_tampon);

      if (d.cranes > d.boucliers) d.cible.vivant = 0;
      yield* this.appeler(QUEST.animation_combat);
      yield* this.appeler(QUEST.sauve_tampon);
      if (d.cible.vivant === 0) yield* this.appeler(QUEST.retire_monstre, { si: d.adresseCible });

      this.calculerDesMonstre();
      yield* this.afficherMessage(d.cranes > d.boucliers ? MESSAGE.ennemiMort : MESSAGE.ennemiSurvecu);

      if (!this.secondeAttaquePossible()) break;
      yield* this.afficherMessage(MESSAGE.attaquerANouveau);
      if (d.choixMenu === BOUTON.non || d.choixMenu === BOUTON.boutonDroit) break;
      d.attaqueRepetee |= 1;
      d.secondeAttaqueFaite = 1;
    }

    d.ficheCourante.retire('potionsActives', POTION.heroique);
    yield* this.appeler(QUEST.pause_150);
    yield* this.appeler(QUEST.charge_maps);
    return this.sauter(QUEST.fin_action);
  }

  // Boucliers noirs du monstre. Le compteur de dés est un mot décrémenté avant le test (loop) :
  // 0 dé en lance 65 536.
  compterBoucliersMonstre(des) {
    let boucliers = 0;
    for (let n = 0; n < (des || 0x10000); n++) if (this.lancerDe() === FACE.bouclierNoir) boucliers++;
    return boucliers & 0xff;
  }

  // Poison d'orc : un orc qui survit peut être attaqué une seconde fois, une fois par tour.
  secondeAttaquePossible() {
    const d = this.donnees;
    return d.cible.image === IMAGE_MONSTRE.orc
      && d.cible.vivant !== 0
      && d.secondeAttaqueFaite === 0
      && d.ficheCourante.porte('artefactsEnService', ARTEFACT.poisonOrc)
      && (d.attaqueRepetee & 1) === 0;
  }

  // ---- Attaque d'un monstre (combat_monstre, 0x1D8F)
  // Le monstre visé (cible) frappe le héros adresseAttaquant, numéro personnageAttaque.

  *combatMonstre() {
    const d = this.donnees;
    d.combatMonstreEnCours = 1;
    const ficheCourante = d.adresseFicheCourante;
    const personnageCourant = d.mot(0x3fa7);       // le mot entier, comme le push d'origine
    d.personnageCourant = d.personnageAttaque;
    d.adresseFicheCourante = d.adresseAttaquant;

    yield* this.appeler(QUEST.charge_men);
    this.calculerDefenseHeros();
    this.calculerDesMonstre();
    yield* this.attaqueContreHeros();

    d.combatMonstreEnCours = 0;
    d.ecrireMot(0x3fa7, personnageCourant);
    d.adresseFicheCourante = ficheCourante;
    yield* this.appeler(QUEST.charge_maps);       // même code que la fin d'origine, recopié en ligne
  }

  // attaque_contre_heros (0x1E90). Le héros compte comme boucliers toutes les faces sauf le
  // bouclier blanc (4 faces sur 6, au lieu des boucliers blancs du jeu de plateau).
  *attaqueContreHeros() {
    const d = this.donnees;
    let boucliers = 0;
    for (let n = 0; n < d.desDefenseHeros; n++) if (this.lancerDe() !== FACE.bouclierBlanc) boucliers++;
    d.boucliers = boucliers & 0xff;
    d.cranes = this.compterCranes(d.desAttaqueMonstre);
    yield* this.afficherDes(d.cranes, ICONE_DE.crane, COLONNE.monstre);
    yield* this.afficherDes(d.boucliers, ICONE_DE.bouclier, COLONNE.heros);
    yield* this.appeler(QUEST.sauve_tampon);

    const heros = d.attaquant;
    d.herosCourant = heros.type;
    if (d.cranes > d.boucliers) {
      const blessures = d.cranes - d.boucliers;
      heros.pointsCorps = blessures >= heros.pointsCorps ? 0 : heros.pointsCorps - blessures;
    }
    yield* this.appeler(QUEST.animation_attaque_monstre);

    if (d.attaquant.pointsCorps === 0) {
      // Saut d'origine vers mort_heros, qui revient ensuite à combat_monstre : c'est un appel.
      yield* this.appeler(QUEST.mort_heros, { si: d.adresseAttaquant });
      return;
    }
    yield* this.afficherMessage(MESSAGE.vousAvezSurvecu);
  }

  // Affiche un résultat de dés (affiche_des, 0x0BE6) : au plus 7 icônes.
  *afficherDes(valeur, icone, colonne) {
    yield* this.appeler(QUEST.affiche_des, { al: valeur, bx: icone, bp: colonne.position, dx: colonne.pas });
  }

  // perd_arme_lancee (0x0B09), code mort (seule fin_tir, jamais atteinte, l'appelle) : l'arme lancée
  // quitte la fiche DI si attaque_a_distance a le bit 20h, qui ne vaut jamais que 0 ou 1.
  perdArmeLancee(fiche) {
    const d = this.donnees;
    if (!(d.attaqueADistance & 0x20)) return;
    const arme = d.octet(fiche + 0x11);
    this.machine.ax = (this.machine.ax & 0xff00) | arme;
    d.ecrireOctet(fiche + 0x0e, d.octet(fiche + 0x0e) ^ arme);
    d.ecrireOctet(fiche + 0x11, 0);
  }
}

// Numéro du premier bit posé (0 à 6), ou null : la fiche n'a qu'une arme en main.
function numeroBit(octet) {
  for (let bit = 0; bit < 7; bit++) if (octet & (1 << bit)) return bit;
  return null;
}
