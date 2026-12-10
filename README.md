# Tracky — tamagotchi robot à chenilles (titre de travail)

Petit robot de compagnie à chenilles, **inspiré** des robots à chenilles du cinéma des années 80 mais avec son propre look (coque orange PC17, visière graphite, yeux jumelles turquoise, oreilles radar). Sert à figer le look, les expressions, la voix et les réactions avant l'impression d'un robot de 33 cm (électronique Elon Man v3 : ESP32-S3, OLED, radar LD2410C, MAX98357A + HP 3 W ; 2 servos MG996R 360° pour les chenilles).

- Jouer : https://passcool17.github.io/tamagotchi-robot-chenilles/ (français) · `?lang=en` pour l'anglais
- Version en ligne : v1.0.3 (voix enregistrées FR/EN branchées, 19 répliques par langue ; bips synthétisés en secours).
- Moteur : Phaser 3.90.0 (copié dans `vendor/`, pas de CDN), JavaScript modules, aucun build.
- Pad : module partagé `/workspace/shared/touch-controls/` v1.0.2, copié dans `vendor/touch-controls/`.

## Lancer en local

```bash
python3 -m http.server 8080
```

Puis ouvrir http://localhost:8080/. Tests : `npm test` (Node 20+, aucune dépendance).

## Fichiers

| Fichier | Rôle |
|---|---|
| `src/logic.js` | besoins bouffe / énergie / plaisir (pur, testé) |
| `src/emotion.js` | choix d'émotion et pose (sourcils, iris, paupières, tête, bras) (pur, testé) |
| `src/drive.js` | conduite char d'assaut des 2 chenilles (pur, testé) |
| `src/robot.js` | dessin du robot (Phaser Graphics, aucune image) |
| `src/scene.js` | scène Phaser : pièce, boucle, réactions |
| `src/ui.js` | jauges, boutons, pad, bulle de texte (DOM) |
| `src/audio.js` | voix robot et bruitages synthétisés (WebAudio) |
| `src/strings.js` | tous les textes, anglais puis français, mêmes clés |
| `src/voice.js` | voix enregistrées `assets/voice/<lang>/<key>.mp3` + repli bips (manifeste) |
| `scripts/import-voice.sh` | copie les voix de Voix et réécrit le manifeste |
| `sw.js` | service worker versionné `trk-<version>` |

Licence : MIT (code). Voir GAME.md pour les ressources.
