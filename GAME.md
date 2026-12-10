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

## État (v1.0.4)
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
| Bruitages et bips de secours | synthétisés en WebAudio, aucune réplique de film | MIT (ce dépôt) |
| Voix enregistrées (38 mp3, 19 clés × FR/EN), v1.0.3 | bot Voix, ElevenLabs (forfait Starter payé de PassCool_17, période 27 nov. – 27 déc. 2026), modèle `eleven_v4`, voix de bibliothèque « Julien - Dynamic, Cheerful and Bright » (`papd083UqIoSWdSkh3fG`, voix fictive, aucun clonage), chaîne robot ffmpeg (voir `/workspace/games/tamagotchi-robot-chenilles-voice/SOURCE.md`) | conditions ElevenLabs du forfait au moment de la génération ; crédit « voix : ElevenLabs » |

## Voix enregistrées (v1.0.4)
- Lecteur : `src/voice.js`. Fichiers : `assets/voice/<lang>/<key>.mp3` (lang = `fr` ou `en`). `assets/voice/manifest.json` liste les fichiers présents ; un fichier absent n'est jamais demandé (pas de 404). Absent ou en erreur → bips synthétisés (`src/audio.js`).
- Règles : rien avant le premier geste ; une seule voix à la fois, la dernière gagne ; respecte le bouton son ; délai de 8 s pour `drive`, 3 s pour `bump`, 6 s pour `curious`.
- Clés (19) et événement : `hello` premier geste · `eat` Nourrir réussi · `full` Nourrir refusé (plein) · `play` Jouer réussi · `tired` Jouer refusé (batterie) · `charge_start` Recharger · `wake` Débrancher · `charge_full` batterie pleine toute seule · `surprised` toucher le robot · `curious` toucher le sol · `low_battery` besoin d'énergie ou rouler refusé · `hungry` besoin de bouffe · `bored` besoin de plaisir · `happy` `sad` `annoyed` `sleepy` bouton Humeur (aperçu) · `drive` début de roulement · `bump` mur.
- Déposer les fichiers : mettre le dossier de Voix (`/workspace/games/tamagotchi-robot-chenilles-voice/{fr,en}/<key>.mp3`), puis
```bash
scripts/import-voice.sh
```
  Le script copie les mp3, réécrit le manifeste et dit ce qui manque. Ensuite monter la version (src/main.js, sw.js) et publier.
- État v1.0.3 : 19/19 fichiers par langue importés (`scripts/import-voice.sh`, 788 Ko au total). Lus par WebAudio (`decodeAudioData`). Service worker : les mp3 ne sont pas précachés ; il les met en cache à la première lecture (secours hors ligne ensuite), pour ne pas alourdir le premier chargement.
- Mesures ffmpeg : durée 0,89–2,35 s, niveau -16,4 à -16,7 LUFS, crêtes -5,6 à -1,8 dBFS, mono 44,1 kHz 96 kbps, aucun doublon. Voix signale sad, wake, surprised, annoyed comme les plus faibles (à juger à l'oreille).

### v1.0.4 — corrections QA v1.0.3
- Priorités de voix : réactions (hello, eat, full, play, tired, charge_*, wake, surprised, curious, humeurs, refus de rouler) > ambiance (drive, bump) > besoins (low_battery, hungry, bored). Une ligne plus faible ne coupe jamais une plus forte : l'ambiance est sautée, un besoin attend la fin (voix + bulle ensemble). À priorité égale, la dernière gagne.
- Le canal est réservé dès la demande (pendant le chargement du mp3), donc `drive` ne remplace plus `curious` pendant ses 20 ms de chargement.
- Toucher le sol : la ligne `drive` est sautée pour ce déplacement (drapeau `floorTapMove`).
- Jouer refusé : `tired` n'est plus coupé par le besoin `low_battery` ; le besoin attend et la bulle reste celle du refus.
- Jauges à 360 px de large (portrait) : la valeur passe à côté de la barre, le nom a toute la largeur à côté de l'icône.
- Humeur « calme » : pas de clé de voix, silence voulu.

## Prochaines idées
- Nom final choisi par Pascal (titre de travail : Tracky).
- Simuler le radar LD2410C (veille / réveil) comme Elon Man v2.3.
- Ajuster les répliques faibles (sad, wake, surprised, annoyed) si Pascal le demande.
- Mini-jeu de balle jouable, station de recharge où il va tout seul.
- Brancher le cerveau PC (passerelle) comme Elon Man.
