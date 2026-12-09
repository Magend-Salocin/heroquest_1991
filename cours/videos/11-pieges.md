# Vidéo 11 : les pièges

Leçon : [11-pieges.md](../11-pieges.md) · Cartouche : `LEÇON 11 · LES PIÈGES` · Durée : 86 s

Message : un programme de 1991 pouvait écrire dans son propre code. Et un tirage dont on ignore le résultat change quand même toute la suite de la partie.

## Plan 1 · 0:00 à 0:10 · Accroche

- **Image** : un couloir, un pion qui avance. Une case piégée invisible.
- **Mouvement** : le pion arrive sur la case ; l'animation du pas se termine ; alors seulement la case s'ouvre en fosse jaune. Bandeau de message, et le compteur de points de corps du héros perd 1.
- **Texte** : message du jeu : « LE SOL S'EFFONDRE SOUS VOS PIEDS ».
- **Voix** : « Un héros marche sur un piège. Il ne se déclenche pas quand le héros entre sur la case, mais à la fin de son pas. »

## Plan 2 · 0:10 à 0:24 · Notion : le bon moment

- **Image** : une frise du temps, trois pistes : « pas du héros », « piegeEnCours », « boucle du tour ».
- **Mouvement** : pendant le pas, un drapeau se pose sur la piste du milieu. Le sprite se déplace. Quand il est au repos, la boucle du tour lit le drapeau et applique le piège. Les quatre pièges défilent en cartes : fosse cachée, fosse connue, lance, chute de pierre.
- **Texte** : « noter maintenant, appliquer plus tard ».
- **Voix** : « Le déplacement se contente de noter le piège. La boucle du tour l'applique quand l'animation est finie. Fosse, lance, chute de pierre : chacun a ses dés. »

## Plan 3 · 0:24 à 0:36 · Code

- **Image** : `*piegeDes` ([pieges.js](../../web/jeu/lisible/pieges.js)), la branche de la fosse connue. Un dé de combat à droite.
- **Mouvement** : le dé roule : crâne. La ligne `trappeTient` s'allume. Second essai : bouclier, la ligne `blesser` s'allume.
- **Texte** : « crâne : la trappe tient ».
- **Voix** : « Sur une fosse connue, un dé de combat décide : un crâne, et la trappe tient. Sinon, le héros tombe. »

## Plan 4 · 0:36 à 0:52 · Visualisation : le code qui s'écrit lui-même

- **Image** : badge `1991`. Une bande de mémoire « segment de code », avec des instructions en VT323. L'une d'elles : `mov bx, 0000`.
- **Mouvement** : par paliers, une flèche d'écriture part d'une instruction plus haut et remplace `0000` par une adresse en bleu froid. Le pointeur d'exécution descend, arrive sur l'instruction, charge l'adresse dans `BX`. L'éboulis se pose sur le plateau à cette adresse.
- **Texte** : « le programme modifie son propre code ».
- **Voix** : « Pour se souvenir de l'endroit où poser l'éboulis, le code de 1991 n'utilise pas de variable. Il écrit l'adresse dans son propre code, à la place d'une valeur dans une instruction placée plus loin. Le code lisible fait la même chose, pour que la mémoire reste identique. »

## Plan 5 · 0:52 à 1:02 · Machine de 1991 et d'aujourd'hui

- **Image** : à gauche, un 8086 avec une seule mémoire, code et données mêlés. À droite, un processeur moderne : caches séparés, un cadenas sur le code.
- **Mouvement** : à gauche, l'écriture dans le code passe. À droite, elle rebondit sur le cadenas.
- **Texte** : « 1991 : une variable économisée » / « aujourd'hui : interdit ».
- **Voix** : « Sur un 8086, rien n'empêchait un programme d'écrire dans son code : on économisait une variable. Aujourd'hui, les processeurs et les systèmes l'interdisent, pour la vitesse et la sécurité. »

## Plan 6 · 1:02 à 1:18 · Bogue

- **Image** : trois dés de combat, le compteur de points du héros, et deux colonnes de dés futurs, « avec » et « sans ».
- **Mouvement** : les trois dés roulent : trois crânes. Le héros perd 1, comme il perdrait 1 avec zéro crâne. Glitch, tampon « bogue d'origine ». Puis les deux colonnes de dés futurs, identiques au départ, divergent dès le premier tirage suivant.
- **Texte** : « 3 dés lancés, résultat ignoré ».
- **Voix** : « Quand le rocher tombe, trois dés sont lancés, mais leur résultat n'est pas lu : le héros perd toujours un point. Ces dés font quand même avancer le générateur : tous les dés suivants de la partie changent. Et l'éboulis n'est posé que si le héros meurt. »

## Plan 7 · 1:18 à 1:26 · Défi

- **Image** : deux parcours identiques côte à côte, avec et sans l'appel `compterCranes(3)`.
- **Texte** : « Défi : les dés invisibles, avec essai.mjs. »
- **Voix** : « À vous : jouez deux fois le même parcours, avec et sans ces trois dés, et comparez les dés du tour suivant. »
