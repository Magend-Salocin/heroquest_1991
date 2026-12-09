# Vidéo 3 : le combat

Leçon : [03-combat.md](../03-combat.md) · Cartouche : `LEÇON 03 · LE COMBAT` · Durée : 96 s

Message : huit informations tiennent dans un octet, les règles des monstres sont des données, et un peu de probabilités montre que le jeu PC est plus clément que le jeu de plateau.

## Plan 1 · 0:00 à 0:10 · Accroche

- **Image** : extrait de plateau, le pion B (barbare) face à un monstre carré rouge, « orc ».
- **Mouvement** : trois dés d'attaque roulent sous le barbare : crâne, crâne, bouclier blanc. Deux dés de défense sous l'orc : bouclier noir, crâne. Les crânes du barbare et le bouclier noir s'allument. « 2 > 1 » : l'orc s'efface.
- **Texte** : « 2 crânes > 1 bouclier noir ».
- **Voix** : « Le héros compte ses crânes, le monstre ses boucliers noirs. Plus de crânes que de boucliers : le monstre meurt. »

## Plan 2 · 0:10 à 0:22 · Notion : les champs de bits

- **Image** : une fiche de héros en bande de 26 octets. Zoom sur un octet, `armures`, avec quatre étiquettes : bouclier 0x01, casque 0x02, cotte de mailles 0x04, armure de plates 0x08.
- **Mouvement** : les bits du bouclier et du casque s'allument : valeur `0x03`.
- **Texte** : « 1 octet = 8 oui/non ».
- **Voix** : « Toute la fiche d'un héros tient en vingt-six octets. Ses armures en occupent un seul : un bit par pièce. »

## Plan 3 · 0:22 à 0:36 · Code

- **Image** : `ARMURE` et la classe `Fiche` ([donnees.js](../../web/jeu/lisible/donnees.js)), puis `calculerDefenseHeros` ([combat.js](../../web/jeu/lisible/combat.js)). À droite, l'octet `armures`.
- **Mouvement** : `porte` s'allume : un masque 0x02 glisse sous l'octet, `&` laisse passer le bit du casque. `retire` : le masque s'inverse (`~`), le bit s'éteint. Puis dans `calculerDefenseHeros`, les lignes s'allument dans l'ordre, et un compteur de dés monte : 4 (plates), 5 (bouclier), 6 (casque).
- **Texte** : `&`, `|`, `~` en étiquettes au moment où ils jouent.
- **Voix** : « Un et logique lit un bit, un ou le pose, la négation l'efface. L'armure de plates donne un plancher de quatre dés, le bouclier et le casque s'ajoutent par-dessus. »

## Plan 4 · 0:36 à 0:50 · Visualisation : les règles dans une table

- **Image** : une table de 5 octets par type de monstre. Lignes « orc : 3 attaque, 2 défense », « gargouille : 4, 4 ».
- **Mouvement** : `5 × type` pointe la ligne de l'orc ; les deux octets glissent vers deux jauges de dés. On remplace le 2 de défense par un 4 dans la table : les jauges suivent, le code n'a pas bougé (il reste gris).
- **Texte** : « changer la table, pas le code ».
- **Voix** : « Les dés des monstres ne sont pas écrits dans le code. Ils sont lus dans une table. Pour rééquilibrer un monstre, on change un octet. »

## Plan 5 · 0:50 à 1:04 · Visualisation : ce que ça donne

- **Image** : quatre barres horizontales.
- **Mouvement** : les barres se remplissent l'une après l'autre : barbare contre orc 74,9 % ; enchanteur (un dé) contre orc 34,6 % ; barbare contre gargouille 62,7 % ; orc contre un héros à deux dés de défense 37,4 %. Une barre fantôme en pointillés monte à 62,6 % à côté de la dernière.
- **Texte** : « 37,4 % au lieu de 62,6 % ».
- **Voix** : « Les monstres se défendent mal, les héros bien : ils comptent comme bouclier tout ce qui n'est pas un bouclier blanc. S'ils ne comptaient que les boucliers blancs, l'orc les toucherait presque deux fois plus souvent. »

## Plan 6 · 1:04 à 1:16 · Machine de 1991

- **Image** : badge `1991`. Une disquette schématique, « 720 Ko ». Le fichier de sauvegarde en bande : 32 personnages × (17 + 26) octets.
- **Mouvement** : par paliers, les 32 blocs se remplissent ; le total s'affiche.
- **Texte** : « 1 376 octets ».
- **Voix** : « Trente-deux personnages tiennent en mille trois cent soixante-seize octets. Un octet par oui ou non aurait été un gaspillage. Et les opérations sur les bits sont parmi les plus rapides du 8086. »

## Plan 7 · 1:16 à 1:30 · Bogue

- **Image** : registre `CX` affiché `0000`, au-dessus des dés de défense d'un monstre.
- **Mouvement** : `−1` : `CX` passe à `FFFF`. Glitch, tampon « bogue d'origine ». Un mur de dés se remplit très vite, compteur « 65 536 ». Le nombre de boucliers, environ 11 000, passe dans un octet : `& 0xff`, il retombe à un nombre quelconque.
- **Texte** : « 0 dé → 65 536 dés ».
- **Voix** : « Un monstre sans dé de défense en lancerait soixante-cinq mille cinq cent trente-six, et le total de boucliers, rangé dans un octet, deviendrait un nombre au hasard. Aucun monstre du jeu n'a zéro dé : le cas reste théorique. »

## Plan 8 · 1:30 à 1:36 · Défi

- **Image** : signature `probabiliteDeTuer(desAttaque, desDefense)`.
- **Texte** : « Défi : retrouver 74,9 % en simulant un million de combats. »
- **Voix** : « À vous : simulez un million de combats, et retrouvez ces pourcentages. »
