# Vidéo 13 : les événements de quête

Leçon : [13-evenements.md](../13-evenements.md) · Cartouche : `LEÇON 13 · LES ÉVÉNEMENTS DE QUÊTE` · Durée : 82 s

Message : un drapeau dans un octet relie deux parties du code qui ne se connaissent pas. Et une routine rend parfois plus que sa valeur de retour.

## Plan 1 · 0:00 à 0:10 · Accroche

- **Image** : un pion entre dans une pièce ; un autre pion, « Sir Ragnar », y attend.
- **Mouvement** : à l'entrée du héros, un drapeau se lève discrètement en haut de l'écran. Une image plus tard, bandeau de message ; tous les carrés rouges de la carte frémissent.
- **Texte** : « Sir Ragnar trouvé : l'alarme ».
- **Voix** : « Certaines quêtes ont des moments prévus : un prisonnier retrouvé déclenche l'alarme, l'or d'une mine se révèle faux. Comment le jeu s'en souvient-il ? »

## Plan 2 · 0:10 à 0:24 · Notion : un drapeau

- **Image** : l'octet `evenementA`. Le bit 7 étiqueté « message à afficher », les 7 autres « valeur : le héros ». À gauche, un émetteur (« entrée dans la pièce ») ; à droite, un récepteur (« boucle du tour »).
- **Mouvement** : l'émetteur pose `valeur | 0x80`. Le récepteur, à chaque image, regarde le bit 7 : éteint, rien ; allumé, il affiche le message et l'éteint. Les deux ne se touchent jamais, seul l'octet est entre eux.
- **Texte** : « 0x80 : à afficher ».
- **Voix** : « Celui qui pose le drapeau et celui qui affiche le message ne se connaissent pas. Ils partagent un octet. Le bit du haut dit : message à afficher. Les sept autres gardent l'information utile. »

## Plan 3 · 0:24 à 0:36 · Code

- **Image** : le `case QUETE.ragnar` d'`evenementsQuete` ([evenements.js](../../web/jeu/lisible/evenements.js)). L'octet à droite.
- **Mouvement** : `< 0x80` : sortie. Puis `^= 0x80` : le bit 7 bascule, le message part.
- **Texte** : aucun.
- **Voix** : « À chaque passage de la boucle du tour, le jeu regarde le drapeau de la quête en cours. Moins de 0x80 : rien à faire. Sinon, on efface le bit, et on affiche. »

## Plan 4 · 0:36 à 0:48 · Visualisation : la quête continue ?

- **Image** : l'octet `etatQuete`, quatre bits utiles, un par héros. Quatre pions au-dessus.
- **Mouvement** : un héros sort par l'escalier, son bit s'allume ; un autre meurt, son bit s'allume aussi. Les quatre bits allumés : `0x0F`, « fin ». Dans la 2e quête, une condition supplémentaire apparaît : Sir Ragnar encore en jeu, la quête continue.
- **Texte** : « 0x0F : tous sortis ou morts ».
- **Voix** : « Un bit par héros sorti ou mort. Quand les quatre sont posés, la quête est finie. Sauf dans la deuxième, tant que Sir Ragnar doit encore être escorté. »

## Plan 5 · 0:48 à 0:58 · Machine de 1991

- **Image** : badge `1991`. Le registre `AL` et la lampe `ZF`, à la sortie d'une routine.
- **Mouvement** : par paliers, `ret` : `AL` porte la réponse ; `ZF` garde le résultat de la dernière comparaison. Un appelant lit `AL`, un autre lit `ZF`.
- **Texte** : « deux réponses à la sortie ».
- **Voix** : « Une routine rend son résultat dans AL. Mais après le retour, les indicateurs gardent aussi la dernière comparaison. Un appelant peut s'en servir directement, à condition qu'elle dise bien ce qu'il croit. »

## Plan 6 · 0:58 à 1:14 · Bogue

- **Image** : deux appelants de `quete_continue`. Celui de gauche lit `AL = 0`, « finie ». Celui de droite lit `ZF = 0`.
- **Mouvement** : tous les héros éliminés, hors de la 2e quête. La dernière comparaison est « quête = 1 ? » : faux, `ZF = 0`. L'appelant de droite croit que la quête continue. Le bandeau « LES JOUEURS SONT TOUS ELIMINES » s'apprête à apparaître, puis se dissout. Glitch, tampon « bogue d'origine ». En incrustation : la sortie de `lisible.mjs 100`, huit routines en braise sur le même octet.
- **Texte** : « le message n'est jamais affiché ».
- **Voix** : « À la fin d'une attaque ou d'un sort, l'appelant teste l'indicateur au lieu de AL. La dernière comparaison ne parle pas des héros, mais du numéro de quête : le message de fin n'est jamais affiché. Le contrôle d'ensemble l'a révélé : huit routines divergeaient sur le même octet. »

## Plan 7 · 1:14 à 1:22 · Défi

- **Image** : un objet `drapeaux` et deux fonctions, `declencher(nom, valeur)` et `traiter()`.
- **Texte** : « Défi : un système d'événements à drapeaux. »
- **Voix** : « À vous : écrivez un petit système d'événements à drapeaux. Pourquoi garder la valeur dans les sept autres bits ? »
