# GAME.md — Tracky (titre de travail, repo `tamagotchi-robot-chenilles`)

## Concept
Tamagotchi d'un petit robot à chenilles aux yeux jumelles. On le nourrit (boulons), on le recharge (station d'accueil), on joue (balle) et on le fait rouler dans sa pièce. Il réagit avec ses plaques-sourcils, ses objectifs (diaphragme qui s'ouvre, tubes qui zooment, volets-paupières), sa tête qui penche, ses bras et une voix robot synthétisée. Look original (pas une copie du film) : coque orange, visière graphite, objectifs turquoise, oreilles radar, chevron PC17 sur le torse, grille de haut-parleur qui s'allume quand il parle.

Objectif : figer look, expressions, voix et réactions avant l'impression du robot de 33 cm (Elon Man v3 dedans).

## Contrôles
- **Pad (bas à gauche)** : direction à l'écran. Haut = il s'éloigne, bas = il vient vers toi, gauche/droite = il tourne sur place (chenilles en sens inverse) puis roule. Si la direction est juste derrière lui, il recule au lieu de faire demi-tour. Arrêté, il se retourne vers toi après 1,2 s.
- **Toucher le sol** : il roule jusqu'à l'endroit touché.
- **Toucher le robot** : surprise.
- **Boutons** : Nourrir, Recharger/Débrancher, Jouer, Humeur (fait défiler les 7 émotions pour les regarder, puis retour automatique).
- Clavier : flèches / WASD / ZQSD pour rouler, 1-4 pour les boutons, M = son. Manette : stick gauche.
- Son : actif après le premier toucher. Bouton son en haut à droite (mémorisé).

## État (v1.0.0)
- 3 besoins (bouffe, énergie, plaisir) qui baissent avec le temps, rattrapage hors ligne plafonné (8 h, jamais sous 12). Rouler coûte de l'énergie ; sous 4 il refuse de rouler.
- 7 émotions : calme, content, triste, curieux, endormi, agacé, surpris.
- Gestes des bras : saluer, applaudir, manger, hausser les épaules.
- Sauvegarde : `localStorage` clés `trk.save.v1` et `trk.prefs.v1`.
- Portrait 412x915 et paysage 915x412 (la caméra suit le robot seulement s'il sort de la zone visible).
- Le rendu en biais (vue de côté, vue de dos) est un truc 2D (prismes projetés), pas un moteur 3D.

## Ressources
| Ressource | Source | Licence |
|---|---|---|
| Phaser 3.90.0 | phaser.io | MIT |
| touch-controls 1.0.2 | `/workspace/shared/touch-controls/` (maison) | interne |
| Rubik, Chakra Petch, JetBrains Mono | Google Fonts | SIL OFL 1.1 (`fonts/OFL-ChakraPetch-JetBrainsMono.txt`) |
| Robot, pièce, icônes | dessinés en code (Phaser Graphics, SVG, PIL) | MIT (ce dépôt) |
| Voix et bruitages | synthétisés en WebAudio, aucune réplique de film | MIT (ce dépôt) |

## Prochaines idées
- Nom final choisi par Pascal (titre de travail : Tracky).
- Simuler le radar LD2410C (veille / réveil) comme Elon Man v2.3.
- Vraies voix enregistrées (Voix) à partir des textes français finaux.
- Mini-jeu de balle jouable, station de recharge où il va tout seul.
- Brancher le cerveau PC (passerelle) comme Elon Man.
