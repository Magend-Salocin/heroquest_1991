// Mise en place d'une quête de QUEST.EXE : le fichier QUESTn.BIN donne le plateau, les départs des
// héros, les événements par zone, le texte du briefing, les monstres et les meubles ; puis le
// briefing attend « JE COMPRENDS MENTOR », et la pioche des trésors est mélangée.
// Règles : original/notes/03-regles.md ; fichier : docs/FORMATS.md.

import { Module, QUEST } from './module.js';

const TEXTE_BRIEFING = { adresse: 0x0a0e, mots: 0x200 };
const ETAT_TOUR = { adresse: 0x3f93, octets: 0x10e };     // variables du tour et de la quête, remises à 0
const DRAPEAUX_ZONES = { adresse: 0x53c6, nombre: 0x2b, pas: 4 };
const FICHES = { adresse: 0x4663, taille: 26, mots: 0x34 };
const FICHES_AVANT_QUETE = 0xa98f;       // copie des fiches et de heros_en_jeu, rendue si la quête échoue
const HEROS_EN_JEU = 0x44a0;
const FICHIERS_QUETES = 0xa3fc;
const QUETE_EXTENSION = 0x0f;          // 16e quête du jeu : la première de l'extension
const OR_DE_LA_MINE = 0x20;            // +0x0F : l'or de la mine de la 10e quête
const SEGMENT_QUETE = 0x5e31;
const MESSAGE_DISQUETTE_2 = 0x250;
// Contenu de QUESTn.BIN : grille des zones (0x400 octets), puis 0x4B0 octets copiés en DS:0000
// (départs des héros, 3 octets chacun...), événements par zone en 0x40C, et en 0x462 l'en-tête :
// texte du briefing, monstres, occupants (adresse relative, taille ou nombre).
const GRILLE_ZONES = 0x546f;
const GRILLE_OCCUPANTS = { adresse: 0x586f, mots: 0x100 };
const DEBUT_DONNEES = { source: 0x400, mots: 0x258 };
const EVENEMENTS = { source: 0x40c, destination: 0x4b70, mots: 0x2b };
const ENTETE_QUETE = 0x462;
const MONSTRES = { adresse: 0x4d4a, taille: 10, nombre: 0x20 };
const FICHE_RAGNAR = 0x46cb;
const QUETE_RAGNAR = 1;
const MONSTRE_SANS_CASE = 0x15;
const QUETE_SANS_EQUIPEMENT = 5;
const EQUIPEMENT_CONFISQUE = 0x4a9f;
const QUETE_SANS_SORTS_FEU = 7;
const SORTS_GARDES = 0x38;
const FICHES_SORTS = [0x4697, 0x46b1];   // elfe, enchanteur
const PIOCHE = { adresse: 0x463b, cartes: 0x19, fin: 0xff };
const BRASSAGE = 0x6fc;                  // les octets lus pour mélanger (DS:0DF8 et suivants, × 2)
const QUETES_EVENEMENT_B = [7, 6];
const COULEUR_BRIEFING = 0x11;
// Instructions de l'original par tour de boucle, comptées en plus (voir Module.compter).
const INSTRUCTIONS = { occupant: 22, heros: 30, monstre: 4, monstrePose: 24, carte: 5, hasard: 17, debutMelange: 5, passe: 5, octet: 5, echange: 4, finMelange: 7 };

export class Quete extends Module {
  // lance_quete (0x84F0), atteinte par un saut depuis choix_quete. Bogue : la remise à zéro des
  // monstres s'arrête un octet trop tôt (0x13F octets au lieu de 0x140) ; sans effet, la copie des
  // monstres de la quête les recouvre.
  *lancerQuete() {
    const d = this.donnees;
    const m = this.machine;
    const data = (m.L + 0x97c) & 0xffff;
    m.es = data;
    for (let i = 0; i < TEXTE_BRIEFING.mots; i++) d.ecrireMot(TEXTE_BRIEFING.adresse + 2 * i, 0);
    for (let i = 0; i < ETAT_TOUR.octets; i++) d.ecrireOctet(ETAT_TOUR.adresse + i, 0);
    for (let i = 0; i < DRAPEAUX_ZONES.nombre; i++) d.ecrireOctet(DRAPEAUX_ZONES.adresse + DRAPEAUX_ZONES.pas * i, 0);
    for (let i = 0; i < 2 * FICHES.mots; i++) d.ecrireOctet(FICHES_AVANT_QUETE + i, d.octet(FICHES.adresse + i));
    for (let i = 0; i < 4; i++) d.ecrireOctet(FICHES_AVANT_QUETE + 2 * FICHES.mots + i, d.octet(HEROS_EN_JEU + i));

    this.compter(TEXTE_BRIEFING.mots + ETAT_TOUR.octets + 3 * DRAPEAUX_ZONES.nombre + FICHES.mots + 2);
    yield* this.appeler(QUEST.mot_table_octets, { al: 2 * d.numeroQuete, bx: FICHIERS_QUETES });
    d.sansSprites = 1;
    const quete = d.mot(SEGMENT_QUETE);
    yield* this.jeu.ecrans.chargerFichier(m.dx, quete, MESSAGE_DISQUETTE_2, true);
    yield* this.appeler(QUEST.efface_tampon);
    this.copier(quete, 0, GRILLE_ZONES, 2 * 0x200);
    this.copier(quete, DEBUT_DONNEES.source, 0, 2 * DEBUT_DONNEES.mots);
    for (let i = 0; i < GRILLE_OCCUPANTS.mots; i++) d.ecrireMot(GRILLE_OCCUPANTS.adresse + 2 * i, 0);
    this.compter(0x200 + DEBUT_DONNEES.mots + GRILLE_OCCUPANTS.mots);
    this.placerHeros();
    this.copier(quete, EVENEMENTS.source, EVENEMENTS.destination, 2 * EVENEMENTS.mots);
    const lireQuete = (offset) => m.mem[quete * 16 + (offset & 0xffff)] | (m.mem[quete * 16 + ((offset + 1) & 0xffff)] << 8);
    this.copier(quete, ENTETE_QUETE + lireQuete(ENTETE_QUETE), TEXTE_BRIEFING.adresse, lireQuete(ENTETE_QUETE + 2));
    this.compter(EVENEMENTS.mots + lireQuete(ENTETE_QUETE + 2));

    const registres = ['ax', 'bx', 'cx', 'dx', 'di', 'si', 'bp', 'es'].map((r) => m[r]);
    yield* this.appeler(QUEST.fond_vers_tampon);
    d.texteTransparent = 1;
    d.couleurTexte = COULEUR_BRIEFING;
    yield* this.appeler(QUEST.affiche_texte, { bp: TEXTE_BRIEFING.adresse });
    yield* this.appeler(QUEST.affiche_tampon);
    yield* this.appeler(QUEST.sauve_tampon);
    ['ax', 'bx', 'cx', 'dx', 'di', 'si', 'bp', 'es'].forEach((r, i) => { m[r] = registres[i]; });
    m.ds = data;

    for (let i = 0; i < MONSTRES.taille * MONSTRES.nombre - 1; i++) d.ecrireOctet(MONSTRES.adresse + i, 0);
    this.copier(quete, ENTETE_QUETE + lireQuete(ENTETE_QUETE + 4), MONSTRES.adresse, lireQuete(ENTETE_QUETE + 6));
    this.compter(MONSTRES.taille * MONSTRES.nombre - 1 + lireQuete(ENTETE_QUETE + 6));
    // Occupants (meubles, pièges...) : x, y, code ; leur nombre est un octet.
    let occupant = (ENTETE_QUETE + lireQuete(ENTETE_QUETE + 8)) & 0xffff;
    for (let n = m.mem[quete * 16 + ENTETE_QUETE + 0x0a] || 0x10000; n > 0; n--) {
      const position = lireQuete(occupant);
      const index = this.indexCase(position);
      d.ecrireOctet(GRILLE_OCCUPANTS.adresse + index, m.mem[quete * 16 + ((occupant + 2) & 0xffff)]);
      occupant = (occupant + 3) & 0xffff;
      this.compter(INSTRUCTIONS.occupant);
    }
    m.ds = data;

    // Sir Ragnar n'est sur le plateau que dans la 1re quête (à délivrer).
    d.ecrireOctet(FICHE_RAGNAR, 0);
    if (d.numeroQuete === QUETE_RAGNAR) {
      d.ecrireMot(FICHE_RAGNAR + 1, 6);
      d.ecrireOctet(FICHE_RAGNAR + 2, 1);
      d.ecrireOctet(FICHE_RAGNAR + 6, 2);
      d.ecrireOctet(FICHE_RAGNAR + 8, 0x50);
    }
    do {
      d.choixMenu = 0;
      yield* this.appeler(QUEST.curseur_memorise);
      yield* this.appeler(QUEST.attente_briefing);
      yield* this.appeler(QUEST.curseur_dessine);
      yield* this.appeler(QUEST.affiche_tampon);
      yield* this.appeler(QUEST.curseur_efface);
      yield* this.appeler(QUEST.lit_commandes);
    } while (d.choixMenu === 0);
    yield* this.appeler(QUEST.efface_tampon);
    yield* this.appeler(QUEST.affiche_tampon);
    this.placerMonstres();
    this.reglesDeQuete();
    for (let carte = 0; carte < PIOCHE.cartes; carte++) d.ecrireOctet(PIOCHE.adresse + carte, carte);
    this.compter(INSTRUCTIONS.carte * PIOCHE.cartes);
    d.ecrireOctet(PIOCHE.adresse + PIOCHE.cartes, PIOCHE.fin);
    m.bx = ((PIOCHE.adresse + PIOCHE.cartes) & 0xff00) | 0xff;
    m.ax = (m.ax & 0xff00) | PIOCHE.cartes;
    this.melangerTresors();
  }

  // Copie d'octets du segment de la quête vers DS.
  copier(segment, source, destination, octets) {
    const m = this.machine;
    for (let i = 0; i < octets; i++) this.donnees.ecrireOctet((destination + i) & 0xffff, m.mem[segment * 16 + ((source + i) & 0xffff)]);
  }

  // index_case : BX = DX = index de la case (DL, DH) ; AX = début de la rangée.
  indexCase(position) {
    const m = this.machine;
    const index = this.jeu.ligneDeVue.indexCase(position & 0xff, position >> 8);
    m.dx = index;
    m.bx = index;
    return index;
  }

  // Les quatre héros : en jeu ou absents de la quête (heros_absents, un bit chacun), case de départ
  // (DS:0000, 3 octets chacun : x, y, direction), compteurs de la quête remis à zéro. heros_en_jeu
  // est vidé (sa copie est dans fiches_avant_quete).
  placerHeros() {
    const d = this.donnees;
    const m = this.machine;
    let bit = 1;
    let depart = 0;
    for (let numero = 0; numero < 4; numero++) {
      const fiche = this.jeu.monstres.fichePersonnage(numero);
      const enJeu = d.octet(HEROS_EN_JEU + numero);
      d.ecrireOctet(fiche, enJeu);
      if (enJeu === 0) {
        d.herosAbsents = d.herosAbsents | bit;
        d.etatQuete = d.herosAbsents;
      }
      bit = (bit << 1) & 0xff;
      d.ecrireOctet(HEROS_EN_JEU + numero, 0);
      d.ecrireMot(fiche + 1, d.mot(depart));
      d.ecrireOctet(fiche + 8, d.octet(depart + 2));
      depart += 3;
      for (const champ of [0x10, 0x16, 0x17, 0x18]) d.ecrireOctet(fiche + champ, 0);
      d.ecrireOctet(fiche + 0x0f, d.octet(fiche + 0x0f) & 0x8f);
      m.si = fiche;
      this.compter(INSTRUCTIONS.heros);
    }
    m.bx = (HEROS_EN_JEU + 4) & 0xffff;
    m.di = depart;
    m.cx = bit;
    m.ax = 4;
  }

  // Chaque monstre posé (sauf le code 15h) reçoit sa zone, l'adresse de sa case dans la grille des
  // zones, et son numéro (1 à 32) dans la grille des occupants.
  placerMonstres() {
    const d = this.donnees;
    for (let numero = 1; numero <= MONSTRES.nombre; numero++) {
      const monstre = MONSTRES.adresse + MONSTRES.taille * (numero - 1);
      this.compter(INSTRUCTIONS.monstre);
      if (d.octet(monstre) === 0 || d.octet(monstre + 8) === MONSTRE_SANS_CASE) continue;
      this.compter(INSTRUCTIONS.monstrePose);
      const caseZones = (this.indexCase(d.mot(monstre + 1)) + GRILLE_ZONES) & 0xffff;
      d.ecrireOctet(monstre + 3, d.octet(caseZones) & 0x3f);
      d.ecrireMot(monstre + 4, caseZones);
      d.ecrireOctet(caseZones + 0x400, numero);
      this.machine.bx = caseZones;
    }
  }

  // Quête 5 : l'équipement des héros (+0x0B à +0x0F) est confisqué. Quête 7 : l'elfe et
  // l'enchanteur ne gardent que certains sorts (+0x0C & 38h).
  reglesDeQuete() {
    const d = this.donnees;
    if (d.numeroQuete === QUETE_SANS_EQUIPEMENT) {
      for (let n = 0; n < 4; n++) {
        const equipement = FICHES.adresse + FICHES.taille * n + 0x0b;
        for (let i = 0; i < 5; i++) {
          d.ecrireOctet(EQUIPEMENT_CONFISQUE + 5 * n + i, d.octet(equipement + i));
          d.ecrireOctet(equipement + i, 0);
        }
      }
    }
    if (d.numeroQuete === QUETE_SANS_SORTS_FEU) {
      for (const fiche of FICHES_SORTS) d.ecrireOctet(fiche + 0x0c, d.octet(fiche + 0x0c) & SORTS_GARDES);
    }
  }

  // melange_tresors (0x87DD) : mélange des 25 cartes trésor. Un tirage de 1 à 255 donne le nombre
  // de passes et le point de départ dans une suite d'octets de DS (pris pour du hasard) ; à chaque
  // octet dont un bit autre que 3 est posé, deux cartes voisines sont échangées. Puis carte_tresor
  // pointe la fin de la pioche (DS:4654), et les quêtes 6 et 7 arment leur événement B.
  melangerTresors() {
    const d = this.donnees;
    const m = this.machine;
    const passes = this.jeu.hasard.tirer(m.bx & 0xff);
    m.ax = ((passes - 1) << 8) | passes;
    this.compter(INSTRUCTIONS.hasard + INSTRUCTIONS.debutMelange);
    let octet = (2 * (BRASSAGE + passes)) & 0xffff;
    for (let n = passes || 0x10000; n > 0; n--) {
      let carte = PIOCHE.adresse;
      this.compter(INSTRUCTIONS.passe);
      for (let k = 0; k < PIOCHE.cartes - 1; k++) {
        octet = (octet + 1) & 0xffff;
        this.compter(INSTRUCTIONS.octet);
        if (d.octet(octet) & 0xf7) {
          this.compter(INSTRUCTIONS.echange);
          const a = d.octet(carte);
          d.ecrireOctet(carte, d.octet(carte + 1));
          d.ecrireOctet(carte + 1, a);
        }
        carte++;
      }
      m.si = carte;
    }
    m.bx = octet;
    m.cx = 0;
    this.compter(INSTRUCTIONS.finMelange);
    d.carteTresor = PIOCHE.adresse + PIOCHE.cartes;
    if (QUETES_EVENEMENT_B.includes(d.numeroQuete)) d.evenementB = 0xff;
  }

  // mot_table (0x60DB) : DX = mot d'indice AL de la table BX (BX avancé de 2 × AL).
  // retire_or_mine (0x112A) : code mort. Avant l'extension (quêtes 1 à 15 du jeu), retire l'or de
  // la mine de la fiche DI.
  retirerOrMine(fiche) {
    const d = this.donnees;
    if (d.numeroQuete >= QUETE_EXTENSION) return;
    const equipement = d.octet(fiche + 0x0f);
    if (equipement & OR_DE_LA_MINE) d.ecrireOctet(fiche + 0x0f, equipement & ~OR_DE_LA_MINE);
  }

  motTable(indice, table) {
    return this.motTableOctets((2 * indice) & 0xff, table);
  }

  // mot_table_octets (0x60DD) : DX = mot à l'offset AL de la table BX (BX avancé de AL).
  motTableOctets(decalage, table) {
    const m = this.machine;
    m.ax = decalage & 0xff;
    m.bx = (table + m.ax) & 0xffff;
    m.dx = this.donnees.mot(m.bx);
    return m.dx;
  }
}
