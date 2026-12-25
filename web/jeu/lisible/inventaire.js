// Inventaire de QUEST.EXE : liste des objets d'une page, et ce que fait un clic sur un objet.
// Règles : original/notes/03-regles.md, « Objets » ; écran : original/notes/02-ecrans.md, « Inventaire ».
//
// La fiche d'un héros range ses objets en champs de bits : ce qu'il possède (+0x0D artefacts,
// +0x0E et +0x0F armes et armures, +0x10 potions, +0x0B et +0x0C sorts) et ce qu'il a en service
// (+0x11 arme en main, +0x12 artefacts, +0x13 armures portées, +0x17 potions bues, +0x16 sort).
// Une page de l'inventaire liste jusqu'à 12 objets : pour chaque bit posé, le numéro de l'objet × 2,
// avec le bit 0x80 s'il est en service (cadre autour de l'image).
//
// Au clic sur un objet, la table objets_champs donne le champ de la fiche concerné et la valeur
// de l'objet dans ce champ ; la règle dépend du champ (utiliserObjet).

import { Module, QUEST, SEGMENT } from './module.js';
import { ARTEFACT, ARMURE, POTION, OCTET, definirVariables } from './donnees.js';

definirVariables({
  modeInventaire: [0xad67, OCTET],      // 0 catégories, 1 armes et armures, 2 potions, 3 artefacts, 5 sorts
  iconeAttaque: [0x4289, OCTET],        // état de l'icône d'attaque du panneau : 0Bh allumée
  iconeAttaqueVisible: [0x428a, OCTET],
  objetChoisi: [0x3faf, OCTET],
});

const LISTE_OBJETS = 0xad6a;            // 12 mots : numéro d'objet × 2 (bit 0x80 : en service), FFFFh vide
const TAILLE_LISTE = 12;
const CASE_VIDE = 0xffff;
const EN_SERVICE = 0x80;
const OBJETS_CHAMPS = 0xae0e;           // 2 octets par objet : champ de la fiche, valeur dans ce champ
const ARMES_PERSONNAGE_4 = 0xae56;      // par numéro de bit : arme permise au personnage 4 (non nul)
const MESSAGES_POTIONS = 0xae62;        // par numéro de bit : message affiché quand on boit la potion
const CORPS_DEPART = 0x4394;            // points de corps de départ, par personnage
const COIN_ZONE = 0x3fe0;               // x, y du coin de la zone vue (origine des cases vues)
const ORDRE_CASES_VUE = 0x49d6;         // décalages des cases vues depuis le coin de la zone
const CASES_EAU_BENITE = 30;            // l'eau bénite regarde les 30 premières cases vues
const TEXTES = 0x5fc1;                  // table des offsets des messages
const MESSAGE_NOMBRE_MORTS = 0x1ae;     // chaîne « 1 UNDEAD ENEMIES » : le chiffre y est écrit
const ETAT_ACTION = 0x3f9b;
const ACTION_FAITE = 0x08;
const ICONE_ALLUMEE = 0x0b;
const SIR_RAGNAR = 4;
const IMAGES_MORTS_VIVANTS = [4, 5, 6];  // squelette, zombi, momie
const PREMIER_OCCUPANT_NON_MONSTRE = 0x30;

// Champs de la fiche, par décalage.
const CHAMP = { artefactsEnService: 0x12, armeEnMain: 0x11, armures: 0x13, sortChoisi: 0x16, potionsActives: 0x17 };
const HACHE_ARMES = 0x08;               // bit de la hache d'armes dans +0x11
const TROUSSE_OUTILS = 0x80;            // bit de la trousse à outils dans +0x11

// Écran de l'inventaire.
const MODE = { categories: 0, armes: 1, potions: 2, artefacts: 3, sorts: 5 };
const FICHIER = {                         // pointeurs vers les noms de fichiers
  wizback: { vga: 0x5ea8, ega: 0x5f44 },
  invent: { vga: 0x5eb4, ega: 0x5f50 },
  spellit: { vga: 0x5ebf, ega: 0x5f5b },
  book: { vga: 0x5e37, ega: 0x5ed3 },
  maps: { vga: 0x5e66, ega: 0x5f02 },
};
const MESSAGE_DISQUETTE = { 2: 0x0250, 3: 0x0252 };   // INTRODUISEZ VOTRE HEROQUEST DISQUETTE 2 ou 3
const IMAGES_SORTS = { vga: 0x4680, ega: 0x2340 };    // place des images des sorts dans l'image annexe
const FICHIER_SEGMENT = 0x3901;
const FICHIER_OFFSET = 0x3903;
const FICHIER_TAILLE = 0x3905;
const FICHIER_NOM = 0x3907;
const SEGMENT_ECRAN = 0x5e23;           // seg_ecran : l'écran de fond
const SEGMENT_TAMPON = 0x1463;          // tampon de l'écran, relatif au chargement
const SEGMENT_DONNEES = 0x097c;         // segment de données, relatif au chargement
const MODE_VIDEO = 0x3190;
const MODE_VIDEO_VGA = 8;
const MODE_VIDEO_6 = 6;
const MODE_VIDEO_4 = 4;
const TEXTE_TRANSPARENT = 0x3759;
const SANS_SPRITES = 0x3fe9;
const ETAT_ICONE_DROITE = 0x42e9;       // icones_panneau, icône 9 (pas vers la droite), +6
const BOUTON_DROIT = 0x20;
const ZONES_CATEGORIES = 0xad82;        // 3 cartes, puis la sortie (zone 8)
const ZONES_SORTIE_INVENTAIRE = 0xad9a;
const ZONE_SORTIE_OBJETS = 0xae04;      // la sortie seule, 13e zone de zones_objets
const ZONE_SORTIE = 0x1a;               // rendu de zone_cliquee pour la sortie dans zones_objets
const CARTES_CATEGORIES = [[0x1780, 0x5088], [0x2f00, 0x50d0], [0x0000, 0x5040]];   // image, position (y × 320 + x)
const IMAGE_SORTIE_ALLUMEE = 0x4020;
const FIN_LISTE_OBJETS = 0xad68;        // mot juste avant liste_objets : aussi la base de la lecture par zone
const NOMS_OBJETS = 0x44fe;             // objets : 4 octets par objet, d'abord le nom
const BANDEAU_VIDE = 0xad40;
const NUMERO_PREMIER_SORT = 0x30;
const ZONES_OBJETS = 0xada4;            // 12 cases (x, y, puis 4 octets), 2 rangées de 6
const IMAGES_OBJETS = 0x4500;           // image de chaque objet dans l'image annexe, par numéro × 2
const IMAGE_CADRE = 0xa280;             // cadre d'un objet en service
const IMAGE_SORTIE = 0x3420;            // icône de sortie, dans ODDS&SOD
const POSITION_SORTIE = 0xe228;         // (296, 180)
const OBJET_DESSINE = 0x37e9;           // mot temporaire (erreur_fichier, réutilisé)
const POSITION_BANDEAU = 0x37f3;        // mot temporaire (saisie_chiffres_lus, réutilisé)
const BANDEAU = { x: 32, y: 169, gauche: 0xc680, milieu: 0xc7c0, droite: 0xc900, milieux: 14 };

// Génie.
const SORT_GENIE = 6;
const SORT_GENIE_REVELE = 13;
const MESSAGE_GENIE = 0x007c;           // ORDONNEZ AU GENIE DE
const BOUTON_GENIE = { reveler: 0, attaquer: 1, annuler: 2 };

// Trousse à outils.
const VOISINES = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]];   // la case du héros, puis haut, droite, bas, gauche
const VOISINES_TABLE = 0x4399;          // la même table dans les données (2 octets par case)
const VOISINES_RESTANTES = 0x37f7;      // compteur de la boucle, en mémoire
const LARGEUR_PLATEAU = 26;
const HAUTEUR_PLATEAU = 19;
const NAIN = 1;
const FACE_CRANE = 0;
const DECALAGE_OCCUPANTS = 0x400;       // grille des occupants - grille des zones
// Occupants des pièges : 31h à 33h fosses, 34h et 35h rochers, 36h lances. Le code teste aussi 37h,
// que piege_case ne rend jamais.
const PIEGE = { premier: 0x31, dernier: 0x36, rocher: 0x34, rocherB: 0x35, lances: 0x36 };
const MESSAGE_TROUSSE = {
  aucunPiege: 0x0048,                   // IL N'Y A PAS DE PIEGES SUR LESQUELS VOUS POUVEZ UTILISER V...
  desarme: 0x0044,
  rocherDegage: 0x0046,                 // VOUS DEGAGEZ LE ROCHER QUI BOUCHE LE PASSAGE
  lancesEvitees: 0x0032,                // ... PIEGE A LANCES PAR MEGARDE MAIS VOUS AVEZ DE LA CHANCE
  fosse: 0x010e,                        // ... VOUS TOMBEZ DANS LA FOSSE
  rocherSurLaTete: 0x0036,              // UN ROCHER TOMBE DU TOIT SUR LA TETE DU BARBARE..., + 2 × personnage
  lances: 0x0030,                       // ... PIEGE A LANCES PAR MEGARDE ET PERDEZ 1 POINT DE CORPS
};

const MESSAGE = {
  personnageNePeutPas: 0x002a,          // VOTRE PERSONNAGE / NE PEUT PAS UTILISER CELA
  bouclierEtHache: 0x002c,              // VOUS NE POUVEZ PAS UTILISER UN / BOUCLIER AVEC LA HACHE D'ARMES
  fluideRanime: 0x0082,                 // LE FLUIDE VOUS RANIME
  eauBeniteATue: 0x0084,                // VOTRE EAU BENITE / A TUE1 UNDEAD ENEMIES
  eauBeniteGaspillee: 0x0086,           // VOUS AVEZ GASPILLE / VOTRE EAU BENITE, PAS DE / MORTS VIVANTS DANS LA PIECE
  potionDejaBue: 0x0090,                // VOUS AVEZ TOUJOURS CETTE / POTION DANS LE SANG
};

// Numéro du premier bit posé (numero_bit, 0x45AB) : 0 à 7, ou 0 si aucun.
export function numeroBit(octet) {
  for (let bit = 0; bit < 8; bit++) if (octet & (1 << bit)) return bit;
  return 0;
}

export class Inventaire extends Module {
  // ---- Liste des objets d'une page

  // Pour chacun des `nombre` bits de `bits`, du plus faible au plus fort, range le numéro
  // d'objet courant dans la liste (liste_bits, 0x9652). Le numéro avance de 2 à chaque bit.
  // Rend la place libre suivante et le numéro suivant.
  listerBits(bits, nombre, numero, place) {
    const d = this.donnees;
    let n = nombre;
    do {
      if (bits & 1) { d.ecrireMot(place, numero); place = (place + 2) & 0xffff; }
      bits >>= 1;
      numero = (numero + 2) & 0xffff;
      n = (n - 1) & 0xffff;
    } while (n !== 0);
    return { place, numero, bits };
  }

  // Marque comme en service (bit 0x80) l'entrée de la liste qui vaut `numero` (marque_objet,
  // 0x9670). Rend la position atteinte dans la liste et le compteur de la recherche, que
  // marque_en_service reprend par erreur comme le sien (voir marquerEnService).
  marquerObjet(numero) {
    const d = this.donnees;
    let place = LISTE_OBJETS;
    let reste = TAILLE_LISTE;
    do {
      if (d.mot(place) === numero) {
        d.ecrireMot(place, d.mot(place) | EN_SERVICE);
        return { place, reste };
      }
      place += 2;
      reste -= 1;
    } while (reste !== 0);
    return { place, reste: 0 };
  }

  // Pour chaque bit de `bits` (objets en service), marque l'objet correspondant de la liste
  // (marque_en_service, 0x9661). Le numéro d'objet avance de 2 à chaque bit.
  // Bogue de l'original : marque_objet se sert du même registre de compteur (CX) et le laisse
  // à sa valeur à elle. Après un objet trouvé à la place k de la liste, il ne reste que 11 - k
  // tours ; après un objet absent de la liste, le compteur repart de 0, soit 65 535 tours de plus.
  marquerEnService(bits, nombre, numero, place) {
    let n = nombre;
    do {
      const marque = bits & 1;
      bits >>= 1;
      if (marque) ({ place, reste: n } = this.marquerObjet(numero));
      numero = (numero + 2) & 0xffff;
      n = (n - 1) & 0xffff;
    } while (n !== 0);
    return { place, numero, bits };
  }

  // ---- Utiliser un objet (utilise_objet, 0x92C8)
  // Atteinte par un saut depuis la page d'objets, BX = zone cliquée (2 à 24, la case × 2).
  // Se termine par un saut : page_objets (liste refaite), boucle_objets, choix_sort, ou la
  // trousse à outils ; ou par un ret (armure sans valeur), qui sort de l'inventaire.

  *utiliserObjet(zone) {
    const d = this.donnees;
    const entree = d.mot(LISTE_OBJETS + zone - 2);
    if (entree === CASE_VIDE) return this.sauter(QUEST.boucle_objets);
    const regle = OBJETS_CHAMPS + (entree & 0x7f);
    const champ = d.octet(regle);
    const valeur = d.octet(regle + 1);
    const fiche = d.ficheCourante;
    const registres = { di: fiche.adresse };

    switch (champ) {
      case CHAMP.potionsActives: return yield* this.boirePotion(fiche, valeur);
      case CHAMP.armeEnMain: return yield* this.choisirArme(fiche, valeur);
      case CHAMP.armures: return yield* this.choisirArmure(fiche, valeur);
      case CHAMP.artefactsEnService: return this.choisirArtefact(fiche, valeur);
      case CHAMP.sortChoisi:
        return this.sauter(QUEST.choix_sort, { ...registres, ax: (d.octet(fiche.adresse + champ) << 8) | valeur });
      default:                                   // aucun objet de la table : jamais pris
        d.ecrireOctet(fiche.adresse + champ, valeur);
        return this.sauter(QUEST.page_objets);
    }
  }

  // choix_arme_mort (0x93B1) : code mort entre choix_arme et choix_artefact, qu'aucun saut
  // n'atteint. Met l'arme DL en main (+0x11), ne garde que les 3 bits bas de +0x14, puis refait
  // la page d'objets.
  *choisirArmeMort(fiche, arme) {
    const d = this.donnees;
    d.ecrireOctet(fiche + 0x11, arme);
    d.ecrireOctet(fiche + 0x14, d.octet(fiche + 0x14) & 7);
    return this.sauter(QUEST.page_objets);
  }

  // Armures (+0x13) : une pièce se porte ou s'enlève. La cotte de mailles et l'armure de plates
  // remplacent les autres armures de corps et retirent l'armure de Borin. Le bouclier est refusé
  // avec la hache d'armes en main. Sir Ragnar ne porte rien.
  // Une valeur nulle ferait sortir par ret, sans redessiner le plateau ; objets_champs n'en
  // contient pas : ce chemin n'est jamais pris.
  *choisirArmure(fiche, valeur) {
    const d = this.donnees;
    if (valeur === 0) return undefined;
    if (d.personnageCourant === SIR_RAGNAR) return yield* this.refuser(MESSAGE.personnageNePeutPas);
    if (fiche.armures & valeur) {
      fiche.armures ^= valeur;
    } else if (valeur & (ARMURE.armureDePlates | ARMURE.cotteDeMailles)) {
      this.porterArmureDeCorps(fiche, valeur);
    } else if ((valeur & ARMURE.bouclier) && (fiche.armeEnMain & HACHE_ARMES)) {
      return yield* this.refuser(MESSAGE.bouclierEtHache);
    } else {
      fiche.armures |= valeur;
    }
    return this.sauter(QUEST.page_objets);
  }

  porterArmureDeCorps(fiche, valeur) {
    fiche.armures = (fiche.armures & (ARMURE.bouclier | ARMURE.casque)) | valeur;
    fiche.artefactsEnService &= ~ARTEFACT.armureBorin & 0x1f;
  }

  // Armes (+0x11) : une seule en main ; recliquer la lâche, ce qui efface aussi les artefacts en
  // service (+0x12, écrit avec +0x11 d'un seul mot). Prendre une arme pose le poison d'orc et la
  // lame de l'esprit. La hache d'armes enlève le bouclier ; la trousse à outils désarme un piège.
  // Sir Ragnar n'a que les armes de sa table.
  *choisirArme(fiche, valeur) {
    const d = this.donnees;
    if (d.personnageCourant === SIR_RAGNAR && d.octet(ARMES_PERSONNAGE_4 + numeroBit(valeur)) === 0) {
      return yield* this.refuser(MESSAGE.personnageNePeutPas);
    }
    if (valeur === fiche.armeEnMain) {
      d.ecrireMot(fiche.adresse + CHAMP.armeEnMain, 0);
      return this.sauter(QUEST.page_objets);
    }
    fiche.armeEnMain = valeur;
    fiche.artefactsEnService &= 0x07;
    if (valeur & TROUSSE_OUTILS) return this.sauter(QUEST.trousse_outils, { di: fiche.adresse });
    if ((valeur & HACHE_ARMES) && (fiche.armures & ARMURE.bouclier)) {
      fiche.armures &= ~ARMURE.bouclier & 0xff;
      return yield* this.refuser(MESSAGE.bouclierEtHache);
    }
    return this.sauter(QUEST.page_objets);
  }

  // Artefacts (+0x12). La baguette de rappel et le talisman du savoir agissent seuls : le clic ne
  // fait rien. Les autres se prennent ou se posent. Le poison d'orc et la lame de l'esprit
  // s'excluent et lâchent l'arme en main ; l'armure de Borin enlève la cotte et les plates.
  choisirArtefact(fiche, valeur) {
    if (valeur & (ARTEFACT.baguetteRappel | ARTEFACT.talismanSavoir)) return this.sauter(QUEST.page_objets);
    if (fiche.artefactsEnService & valeur) {
      fiche.artefactsEnService ^= valeur;
    } else if (!(valeur & ARTEFACT.armureBorin)) {
      fiche.artefactsEnService = (fiche.artefactsEnService & 0x07) | valeur;
      fiche.armeEnMain = 0;
    } else {
      fiche.artefactsEnService |= valeur;
      fiche.armures &= ARMURE.bouclier | ARMURE.casque;
    }
    return this.sauter(QUEST.page_objets);
  }

  // Potions (+0x17 en cours, +0x10 possédées). Les curatives soignent tout de suite, l'eau bénite
  // agit sur la pièce ; les autres restent en cours jusqu'à ce que leur effet serve. On ne boit
  // pas une potion dont l'effet dure encore.
  *boirePotion(fiche, valeur) {
    const d = this.donnees;
    if ((valeur & ~POTION.eauBenite & 0xff) === 0) return yield* this.verserEauBenite();
    if ((valeur & 0xfb) === 0 || (valeur & 0xf7) === 0) return yield* this.boireCurative(fiche, valeur);
    if (fiche.potionsActives & valeur) return yield* this.refuser(MESSAGE.potionDejaBue);

    fiche.potionsActives |= valeur;
    fiche.potions ^= valeur;
    // Potion héroïque : l'icône d'attaque se rallume, et l'effet est consommé aussitôt.
    // Bogue de l'original : l'action faite est inversée (xor), pas effacée : boire la potion avant
    // d'avoir agi marque l'action comme faite.
    if (valeur === POTION.heroique && d.iconeAttaque !== ICONE_ALLUMEE) {
      d.iconeAttaque = ICONE_ALLUMEE;
      d.iconeAttaqueVisible = 1;
      d.ecrireOctet(ETAT_ACTION, d.octet(ETAT_ACTION) ^ ACTION_FAITE);
      fiche.potionsActives ^= POTION.heroique;
    }
    const message = d.mot(MESSAGES_POTIONS + 2 * numeroBit(valeur));
    yield* this.afficherMessage(message);
    return this.sauter(QUEST.page_objets);
  }

  // Potion curative : +4 points de corps, sans dépasser ceux du départ. Les deux emplacements de
  // curative (bits 4 et 8) se distinguent ; le code efface aussi toutes les autres potions en
  // cours (+0x17 ne garde que le bit de la curative, qui n'y est jamais posé).
  *boireCurative(fiche, valeur) {
    const d = this.donnees;
    const maximum = d.octet(CORPS_DEPART + d.personnageCourant);
    const points = (fiche.pointsCorps + 4) & 0xff;
    fiche.pointsCorps = points < maximum ? points : maximum;
    const emplacement = valeur & 4 ? 4 : 8;
    fiche.potions ^= emplacement;
    fiche.potionsActives &= emplacement;
    yield* this.afficherMessage(MESSAGE.fluideRanime);
    return this.sauter(QUEST.page_objets);
  }

  // Eau bénite : tue les squelettes, zombis et momies sur les 30 premières cases vues de la zone
  // du héros, et affiche leur nombre (un chiffre écrit dans le message : 10 morts donneraient
  // « : »). Le compte se fait dans choixMenu.
  *verserEauBenite() {
    const d = this.donnees;
    yield* this.appeler(QUEST.adresse_case, { cx: d.mot(COIN_ZONE) });
    const coin = this.machine.bx;
    d.choixMenu = 0;
    const zoneHeros = d.ficheCourante.zone;
    for (let n = 0; n < CASES_EAU_BENITE; n++) {
      const caseVue = (coin + d.octet(ORDRE_CASES_VUE + n)) & 0xffff;
      if ((d.octet(caseVue) & 0x3f) === zoneHeros) yield* this.appeler(QUEST.eau_benite_case, { bx: caseVue });
    }
    let message = MESSAGE.eauBeniteGaspillee;
    if (d.choixMenu !== 0) {
      const texte = (d.mot(TEXTES + MESSAGE_NOMBRE_MORTS) + TEXTES) & 0xffff;
      d.ecrireOctet(texte, d.choixMenu + 0x30);
      message = MESSAGE.eauBeniteATue;
    }
    yield* this.afficherMessage(message);
    const fiche = d.ficheCourante;
    fiche.potionsActives |= POTION.eauBenite;
    fiche.potions ^= POTION.eauBenite;
    yield* this.appeler(QUEST.affiche_et_pause);
    return this.sauter(QUEST.page_objets);
  }

  // Une case de l'eau bénite (eau_benite_case, 0x94F7) : un mort-vivant (image 4, 5 ou 6) y est
  // tué et compté. Se termine par un saut vers retire_monstre.
  *eauBeniteCase(caseZones) {
    const d = this.donnees;
    const occupant = d.octet(caseZones + 0x400);
    if (occupant === 0 || occupant >= PREMIER_OCCUPANT_NON_MONSTRE) return undefined;
    yield* this.appeler(QUEST.adresse_monstre, { al: occupant });
    const monstre = this.machine.bx;
    if (!IMAGES_MORTS_VIVANTS.includes(d.octet(monstre + 8))) return undefined;
    d.choixMenu = (d.choixMenu + 1) & 0xff;
    return this.sauter(QUEST.retire_monstre, { si: monstre });
  }

  *refuser(message) {
    yield* this.afficherMessage(message);
    return this.sauter(QUEST.page_objets);
  }

  // ---- Écran de l'inventaire

  // inventaire_sorts (0x8C20) : ouvre l'inventaire (rien pour Sir Ragnar). Charge le fond (WIZBACK)
  // et les images des objets (INVENT, décompressées dans l'image annexe) ; pour choisir un sort
  // (mode 5, depuis action_sort), aussi les images des sorts (SPELLIT). Puis la page des catégories,
  // ou directement la page des sorts.
  *inventaireSorts() {
    const d = this.donnees;
    if (d.personnageCourant === SIR_RAGNAR) return undefined;
    yield* this.chargerFichier(FICHIER.wizback, d.mot(SEGMENT_ECRAN), MESSAGE_DISQUETTE[3]);
    yield* this.chargerFichier(FICHIER.invent, this.segmentTampon(), MESSAGE_DISQUETTE[3]);
    yield* this.decompresserVersAnnexe(0);
    if (d.modeInventaire === MODE.sorts) {
      yield* this.chargerFichier(FICHIER.spellit, this.segmentTampon(), MESSAGE_DISQUETTE[3]);
      yield* this.decompresserVersAnnexe(this.enVga() ? IMAGES_SORTS.vga : IMAGES_SORTS.ega);
    }
    d.ecrireOctet(TEXTE_TRANSPARENT, 0);
    d.sansSprites = 1;
    return yield* this.pageCategories();
  }

  // page_categories (0x8E67) : les trois cartes (armes et armures, potions, artefacts) et l'icône de
  // sortie, allumée sous le curseur. Un clic sur une carte ouvre sa page ; la sortie ou le bouton
  // droit ferme l'inventaire.
  *pageCategories() {
    const d = this.donnees;
    const m = this.machine;
    yield* this.appeler(QUEST.fond_vers_tampon);
    if (d.modeInventaire === MODE.sorts) return yield* this.pageSorts();
    for (const [image, position] of CARTES_CATEGORIES) yield* this.copierImage(SEGMENT.annexe, image, position, 64, 94);
    yield* this.appeler(QUEST.sauve_tampon);
    for (;;) {
      yield* this.appeler(QUEST.curseur_memorise);
      yield* this.dessinerSortie(ZONES_SORTIE_INVENTAIRE);
      yield* this.afficherCurseur();
      if (d.commandes & BOUTON_DROIT) return this.sauter(QUEST.ferme_inventaire);
      yield* this.appeler(QUEST.zone_cliquee, { si: ZONES_CATEGORIES });
      const zone = m.bx;
      if (zone > 8 || zone < 2) continue;
      yield* this.appeler(QUEST.attend_relache_boutons);
      m.bx = zone;
      const mode = { 2: MODE.armes, 4: MODE.potions, 6: MODE.artefacts }[zone];
      if (mode === undefined) return this.sauter(QUEST.ferme_inventaire);
      d.modeInventaire = mode;
      return this.sauter(QUEST.page_objets);
    }
  }

  // L'icône de sortie (296, 180), allumée quand le curseur est sur la zone de sortie.
  *dessinerSortie(zonesSortie) {
    yield* this.appeler(QUEST.zone_sous_curseur, { si: zonesSortie });
    const image = this.machine.bx === 2 ? IMAGE_SORTIE_ALLUMEE : IMAGE_SORTIE;
    yield* this.copierImage(SEGMENT.odds, image, POSITION_SORTIE, 16, 16);
  }

  *afficherCurseur() {
    yield* this.appeler(QUEST.curseur_dessine);
    yield* this.appeler(QUEST.affiche_tampon);
    yield* this.appeler(QUEST.curseur_efface);
    yield* this.appeler(QUEST.lit_commandes);
  }

  // page_objets (0x90E7) : la liste des objets de la catégorie (mode_inventaire), d'après les
  // champs de bits de la fiche : ce que le héros possède, puis le cadre sur ce qu'il a en service.
  *pageObjets() {
    const d = this.donnees;
    const m = this.machine;
    this.viderListe();
    m.di = d.adresseFicheCourante;
    m.si = LISTE_OBJETS;
    const fiche = d.adresseFicheCourante;
    const champ = (decalage) => d.octet(fiche + decalage);
    if (d.modeInventaire === MODE.armes) {
      const armes = champ(0x0e) | (champ(0x0f) & 0x80);     // le bit 7 de +0x0F : 8e arme
      yield* this.listerEtMarquer(armes, 8, 0x18, champ(CHAMP.armeEnMain));
      m.si = d.mot(FIN_LISTE_OBJETS);
      m.di = fiche;
      yield* this.listerEtMarquer(champ(0x0f), 4, 0x28, champ(CHAMP.armures), false);
    } else if (d.modeInventaire === MODE.potions) {
      yield* this.listerEtMarquer(champ(0x10), 7, 0x00, champ(CHAMP.potionsActives));
    } else if (d.modeInventaire === MODE.artefacts) {
      yield* this.listerEtMarquer(champ(0x0d), 5, 0x0e, champ(CHAMP.artefactsEnService));
    }
    return yield* this.dessinerPage();
  }

  // Range les objets possédés (liste_bits, numéros à partir de `premier`), puis encadre ceux qui
  // sont en service (marque_en_service). La place libre qui suit est notée (sauf pour les armures).
  *listerEtMarquer(possedes, nombre, premier, enService, noterFin = true) {
    const d = this.donnees;
    yield* this.appeler(QUEST.liste_bits, { al: possedes, cx: nombre, bx: premier });
    if (noterFin) d.ecrireMot(FIN_LISTE_OBJETS, this.machine.si);
    this.machine.si = premier;
    this.machine.cx = nombre;
    this.machine.ax = (this.machine.ax & 0xff00) | enService;
    if (enService !== 0) yield* this.appeler(QUEST.marque_en_service);
  }

  // Page des sorts (mode 5) : les sorts connus, +0x0B puis +0x0C, numérotés à partir de 0x30.
  *pageSorts() {
    const d = this.donnees;
    const fiche = d.adresseFicheCourante;
    this.viderListe();
    yield* this.appeler(QUEST.liste_bits, { al: d.octet(fiche + 0x0b), cx: 6, di: fiche, si: LISTE_OBJETS, bx: NUMERO_PREMIER_SORT });
    yield* this.appeler(QUEST.liste_bits, { al: d.octet(fiche + 0x0c), cx: 6, di: fiche });
    return yield* this.dessinerPage();
  }

  viderListe() {
    const d = this.donnees;
    this.machine.es = this.machine.ds;
    for (let place = 0; place < TAILLE_LISTE; place++) d.ecrireMot(LISTE_OBJETS + 2 * place, CASE_VIDE);
    this.machine.ax = CASE_VIDE;
    this.machine.cx = 0;
  }

  *dessinerPage() {
    yield* this.appeler(QUEST.dessine_objets);
    yield* this.appeler(QUEST.sauve_tampon);
    return yield* this.boucleObjets();
  }

  // boucle_objets (0x91E2) : le nom de l'objet sous le curseur dans le bandeau ; un clic sur un objet
  // l'utilise (utilise_objet) ; la sortie revient aux catégories, ou ferme l'inventaire des sorts ;
  // le bouton droit ferme l'inventaire.
  *boucleObjets() {
    const d = this.donnees;
    const m = this.machine;
    for (;;) {
      yield* this.appeler(QUEST.curseur_memorise);
      yield* this.dessinerSortie(ZONE_SORTIE_OBJETS);
      this.couleursBandeau();
      yield* this.appeler(QUEST.affiche_texte, { bp: BANDEAU_VIDE });
      if (d.mot(LISTE_OBJETS) !== CASE_VIDE) {
        yield* this.appeler(QUEST.zone_sous_curseur, { si: ZONES_OBJETS });
        const zone = m.bx;
        if (zone >= 2 && zone <= 2 * TAILLE_LISTE) {
          const objet = d.mot(FIN_LISTE_OBJETS + zone);
          m.si = objet;
          if (objet !== CASE_VIDE) {
            const nom = d.mot(NOMS_OBJETS + ((2 * (objet & 0x7f)) & 0xffff));
            yield* this.appeler(QUEST.affiche_chaine, { si: nom });
          }
        }
      }
      yield* this.afficherCurseur();
      if (d.commandes & BOUTON_DROIT) return this.sauter(QUEST.ferme_inventaire);
      yield* this.appeler(QUEST.zone_cliquee, { si: ZONES_OBJETS });
      const zone = m.bx;
      if (zone > ZONE_SORTIE || zone < 2) continue;
      if (zone !== ZONE_SORTIE) return this.sauter(QUEST.utilise_objet);
      yield* this.appeler(QUEST.attend_relache_boutons);
      m.bx = zone;
      if (d.modeInventaire === MODE.sorts) return this.sauter(QUEST.ferme_inventaire);
      return this.sauter(QUEST.page_categories);
    }
  }

  // Couleurs du bandeau selon la carte graphique (bandeau_vide : +4 encre, +5 fond).
  couleursBandeau() {
    const d = this.donnees;
    const mode = d.mot(MODE_VIDEO);
    if (mode === MODE_VIDEO_6) d.ecrireMot(BANDEAU_VIDE + 4, 0x030f);
    if (mode === MODE_VIDEO_4) d.ecrireOctet(BANDEAU_VIDE + 4, 0x0f);
    if (mode === MODE_VIDEO_4) d.ecrireOctet(BANDEAU_VIDE + 5, 0x0c);
  }

  // ferme_inventaire (0x8F5D) : efface l'écran, recharge le fond du plateau (BOOK) et les images de
  // la carte (MAPS), puis fin de l'action. sans_sprites est remis comme avant (un mot).
  *fermeInventaire() {
    const d = this.donnees;
    d.modeInventaire = MODE.categories;
    d.ecrireOctet(TEXTE_TRANSPARENT, 1);
    yield* this.appeler(QUEST.efface_tampon);
    yield* this.appeler(QUEST.affiche_tampon);
    d.ecrireOctet(ETAT_ICONE_DROITE, 0x0b);
    const sansSprites = d.mot(SANS_SPRITES);
    d.sansSprites = 1;
    yield* this.chargerFichier(FICHIER.book, d.mot(SEGMENT_ECRAN), MESSAGE_DISQUETTE[2], true);
    yield* this.chargerFichier(FICHIER.maps, this.segmentTampon(), MESSAGE_DISQUETTE[3]);
    yield* this.decompresserVersAnnexe(0);
    yield* this.appeler(QUEST.fond_vers_tampon);
    d.ecrireMot(SANS_SPRITES, sansSprites);
    return this.sauter(QUEST.fin_action);
  }

  // ---- Chargement des images

  enVga() { return this.donnees.mot(MODE_VIDEO) === MODE_VIDEO_VGA; }
  segmentTampon() { return (this.machine.L + SEGMENT_TAMPON) & 0xffff; }

  // Charge un fichier (version VGA ou EGA) au début du segment donné. En cas d'erreur, « INTRODUISEZ
  // VOTRE HEROQUEST DISQUETTE n » et nouvel essai, sans fin. Le clavier du jeu est retiré pendant
  // l'accès au disque. Le chargement de BOOK note la taille lue avant de tester l'erreur.
  *chargerFichier(fichier, segment, messageDisquette, tailleAvantTest = false) {
    const d = this.donnees;
    const m = this.machine;
    d.ecrireMot(FICHIER_NOM, this.enVga() ? fichier.vga : fichier.ega);
    d.ecrireMot(FICHIER_OFFSET, 0);
    d.ecrireMot(FICHIER_SEGMENT, segment);
    for (;;) {
      d.erreurFichier = 0;
      yield* this.appeler(QUEST.clavier_retire);
      yield* this.appeler(QUEST.fichier_ouvre);
      if (d.erreurFichier === 0) {
        yield* this.appeler(QUEST.fichier_lit);
        if (tailleAvantTest) d.ecrireMot(FICHIER_TAILLE, m.ax);
        if (d.erreurFichier === 0) {
          if (!tailleAvantTest) d.ecrireMot(FICHIER_TAILLE, m.ax);
          yield* this.appeler(QUEST.clavier_installe);
          return;
        }
      }
      yield* this.appeler(QUEST.clavier_installe);
      yield* this.afficherMessage(messageDisquette);
      yield* this.appeler(QUEST.clavier_retire);
    }
  }

  // Décompresse le fichier chargé dans le tampon vers l'image annexe (seg_annexe:offset).
  *decompresserVersAnnexe(offset) {
    const m = this.machine;
    m.es = this.donnees.mot(SEGMENT.annexe);
    m.ds = this.segmentTampon();
    yield* this.appeler(QUEST.lz_decompresse, { si: 0, di: offset, cx: 0xffff });
    m.ds = (m.L + SEGMENT_DONNEES) & 0xffff;
  }

  // dessine_objets (0x9527) : le fond, l'icône de sortie, le bandeau de texte, puis l'image de
  // chaque objet de la page dans sa case (32 × 32), avec un cadre si l'objet est en service.
  *dessinerObjets() {
    const d = this.donnees;
    yield* this.appeler(QUEST.fond_vers_tampon);
    yield* this.copierImage(SEGMENT.odds, IMAGE_SORTIE, POSITION_SORTIE, 16, 16);
    yield* this.appeler(QUEST.barre_texte);
    for (let place = 0; place < TAILLE_LISTE; place++) {
      const objet = d.mot(LISTE_OBJETS + 2 * place);
      if (objet === CASE_VIDE) continue;
      const zone = ZONES_OBJETS + 8 * place;
      yield* this.appeler(QUEST.ligne_ecran, { bx: d.mot(zone), ax: d.mot(zone + 2) });
      const position = this.machine.bx;
      d.ecrireMot(OBJET_DESSINE, objet);
      const image = d.mot(IMAGES_OBJETS + ((2 * (objet & 0x7f)) & 0xffff));
      yield* this.copierImage(SEGMENT.annexe, image, position, 32, 32);
      if (objet >= EN_SERVICE) yield* this.copierImage(SEGMENT.annexe, IMAGE_CADRE, position, 32, 32);
    }
    this.machine.cx = 0;
    this.machine.si = LISTE_OBJETS + 2 * TAILLE_LISTE;
    this.machine.di = ZONES_OBJETS + 8 * TAILLE_LISTE;
  }

  // barre_texte (0x95D6) : le bandeau du nom des objets en (32, 169), 16 morceaux de 16 × 20 :
  // le bord gauche, 14 fois le milieu, le bord droit.
  *barreTexte() {
    const d = this.donnees;
    yield* this.appeler(QUEST.ligne_ecran, { ax: BANDEAU.y, bx: BANDEAU.x });
    d.ecrireMot(POSITION_BANDEAU, this.machine.bx);
    yield* this.copierImage(SEGMENT.annexe, BANDEAU.gauche, d.mot(POSITION_BANDEAU), 16, 20);
    for (let n = 0; n < BANDEAU.milieux; n++) {
      d.ecrireMot(POSITION_BANDEAU, d.mot(POSITION_BANDEAU) + 16);
      this.machine.cx = BANDEAU.milieux - n;
      yield* this.copierImage(SEGMENT.annexe, BANDEAU.milieu, d.mot(POSITION_BANDEAU), 16, 20);
    }
    this.machine.cx = 0;
    d.ecrireMot(POSITION_BANDEAU, d.mot(POSITION_BANDEAU) + 16);
    yield* this.copierImage(SEGMENT.annexe, BANDEAU.droite, d.mot(POSITION_BANDEAU), 16, 20);
  }

  // ---- Choix d'un sort

  // choix_sort (0x9685) : le sort cliqué (AL) devient le sort choisi de la fiche DI, puis
  // l'inventaire se ferme ; action_sort demande ensuite la cible. Le génie ouvre d'abord son menu.
  *choisirSort(adresseFiche, sort) {
    const d = this.donnees;
    d.ecrireOctet(adresseFiche + CHAMP.sortChoisi, sort);
    d.objetChoisi = 1;
    if (sort !== SORT_GENIE) return this.sauter(QUEST.ferme_inventaire);
    return yield* this.menuGenie(adresseFiche);
  }

  // menu_genie (0x9696) : « ORDONNEZ AU GENIE DE » révéler la pièce (bouton 0, sort 13), attaquer
  // (bouton 1, le sort 6 reste choisi) ou annuler (bouton 2). Bogue de l'original : l'annulation
  // teste choix_menu = 2 et choix_menu = FEh à la fois, ce qui n'arrive jamais ; annuler, ou le
  // bouton droit, révèle la pièce.
  *menuGenie(adresseFiche) {
    const d = this.donnees;
    yield* this.afficherMessage(MESSAGE_GENIE);
    if (d.choixMenu === BOUTON_GENIE.attaquer) return this.sauter(QUEST.ferme_inventaire);
    this.machine.di = d.adresseFicheCourante;
    d.ecrireOctet(d.adresseFicheCourante + CHAMP.sortChoisi, SORT_GENIE_REVELE);
    return this.sauter(QUEST.ferme_inventaire);
  }

  // ---- Trousse à outils

  // trousse_outils (0x96CB) : désarme le premier piège trouvé sur la case du héros, puis au-dessus,
  // à droite, au-dessous et à gauche, dans sa zone. Le piège est effacé dans tous les cas. Le nain
  // réussit toujours ; les autres ratent sur un crâne et perdent 1 point de corps (fosse, rocher sur
  // la tête, lances), ou meurent s'ils n'en avaient qu'un. Bogue de l'original : à 0 point de
  // corps, le compteur passe à 255 et le héros survit.
  *trousseOutils(adresseFiche) {
    const d = this.donnees;
    const m = this.machine;
    yield* this.appeler(QUEST.adresse_case_perso, { di: adresseFiche });
    const fiche = m.di;
    const zone = d.octet(fiche + 3);
    m.dx = (m.dx & 0xff00) | zone;
    let voisine = 0;
    let piege = 0;
    for (d.ecrireMot(VOISINES_RESTANTES, VOISINES.length); ; ) {
      const [dx, dy] = VOISINES[voisine];
      const x = (d.octet(fiche + 1) + dx) & 0xff;
      const y = (d.octet(fiche + 2) + dy) & 0xff;
      m.si = VOISINES_TABLE + 2 * voisine;
      if (x < LARGEUR_PLATEAU && y < HAUTEUR_PLATEAU) {
        m.cx = (y << 8) | x;
        yield* this.appeler(QUEST.piege_case);
        piege = m.ax & 0xff;
        if (piege !== 0) break;
      }
      voisine++;
      d.ecrireMot(VOISINES_RESTANTES, d.mot(VOISINES_RESTANTES) - 1);
      if (d.mot(VOISINES_RESTANTES) === 0) {
        return yield* this.messageTrousse(MESSAGE_TROUSSE.aucunPiege);
      }
    }
    const registrePiege = m.ax;
    m.bx = registrePiege;
    if (d.personnageCourant !== NAIN) {
      yield* this.appeler(QUEST.de_combat);
      const face = m.bx & 0xff;
      m.ax = (m.ax & 0xff00) | face;
      m.bx = registrePiege;
      if (face === FACE_CRANE) return yield* this.rateTrousse(fiche, piege);
    }
    let message = MESSAGE_TROUSSE.desarme;
    if (piege === PIEGE.rocher || piege === PIEGE.rocherB) message = MESSAGE_TROUSSE.rocherDegage;
    if (piege === PIEGE.lances) message = MESSAGE_TROUSSE.lancesEvitees;
    return yield* this.messageTrousse(message);
  }

  *messageTrousse(message) {
    yield* this.appeler(QUEST.affiche_message, { si: message, bx: message });
    return this.sauter(QUEST.page_objets);
  }

  *rateTrousse(fiche, piege) {
    const d = this.donnees;
    let message = MESSAGE_TROUSSE.fosse;
    if (piege === PIEGE.rocher || piege === PIEGE.rocherB) {
      message = MESSAGE_TROUSSE.rocherSurLaTete + 2 * d.personnageCourant;
      this.machine.ax = (2 * d.personnageCourant) & 0xff;
    } else if (piege === PIEGE.lances) {
      message = MESSAGE_TROUSSE.lances;
    }
    d.ecrireOctet(fiche + 6, d.octet(fiche + 6) - 1);
    yield* this.appeler(QUEST.affiche_message, { si: message, bx: message });
    this.machine.di = fiche;
    if (d.octet(fiche + 6) !== 0) return this.sauter(QUEST.page_objets);
    d.herosVise = d.personnageCourant;
    yield* this.appeler(QUEST.mort_heros, { al: d.personnageCourant });
    return this.sauter(QUEST.ferme_inventaire);
  }

  // piege_case (0x979A) : si la case (CL, CH) est dans la zone DL et porte un piège (occupants 31h
  // à 36h), le piège est effacé et rendu dans AL ; sinon AL = 0. BX : la case (grille des zones).
  *piegeCase() {
    const d = this.donnees;
    const m = this.machine;
    const dx = m.dx;
    yield* this.appeler(QUEST.adresse_case);
    m.dx = dx;
    const caseZones = m.bx;
    let piege = 0;
    if ((m.ax & 0xff) === (dx & 0xff)) {
      const occupant = d.octet(caseZones + DECALAGE_OCCUPANTS);
      if (occupant >= PIEGE.premier && occupant <= PIEGE.dernier) {
        d.ecrireOctet(caseZones + DECALAGE_OCCUPANTS, 0);
        piege = occupant;
      }
    }
    m.ax = (m.ax & 0xff00) | piege;
    m.bx = caseZones;
    return undefined;
  }
}
