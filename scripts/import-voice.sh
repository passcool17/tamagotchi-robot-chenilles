#!/usr/bin/env bash
# Copies recorded voice lines from the Voix drop folder into the game and rewrites the manifest.
# Usage: scripts/import-voice.sh [source-folder]   (default ../tamagotchi-robot-chenilles-voice)
set -euo pipefail
SRC="${1:-../tamagotchi-robot-chenilles-voice}"
cd "$(dirname "$0")/.."
for lang in fr en; do
  mkdir -p "assets/voice/$lang"
  if [ -d "$SRC/$lang" ]; then cp -n "$SRC/$lang"/*.mp3 "assets/voice/$lang/" 2>/dev/null || true; fi
done
python3 - <<'PY'
import json, os
keys = ['hello','happy','eat','full','charge_start','charge_full','low_battery','tired','play','bored','hungry',
        'surprised','curious','sad','annoyed','sleepy','wake','drive','bump']
m = {}
for lang in ('fr', 'en'):
    d = f'assets/voice/{lang}'
    have = sorted(f[:-4] for f in os.listdir(d) if f.endswith('.mp3')) if os.path.isdir(d) else []
    m[lang] = [k for k in keys if k in have]
    extra = [k for k in have if k not in keys]
    missing = [k for k in keys if k not in have]
    print(f'{lang}: {len(m[lang])}/19 present' + (f', missing: {" ".join(missing)}' if missing else '') + (f', unknown files: {" ".join(extra)}' if extra else ''))
json.dump(m, open('assets/voice/manifest.json', 'w'), indent=1)
PY
