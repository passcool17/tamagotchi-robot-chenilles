// strings.js — every player-facing text. English written first (skill anglais-puis-francais),
// French second with the SAME keys (Québec, tutoiement). Default language: French; ?lang=en for English.
// Working title "Tracky" until Pascal picks the robot's name.
export const EN = {
  title: 'Tracky',
  tagline: 'Tracked robot pet · v{v}',
  age: 'Day {d}',
  food: 'Food', energy: 'Energy', fun: 'Fun',
  btnFeed: 'Feed', btnCharge: 'Charge', btnStop: 'Unplug', btnPlay: 'Play', btnMood: 'Mood',
  padLabel: 'Drive pad: push to roll',
  padHint: 'Drive',
  muteOn: 'Sound on', muteOff: 'Sound off',
  langSwitch: 'Français',
  hello: 'Beep! Tap me, or push the pad to drive.',
  feedOk: 'Crunch! Fresh bolts.',
  playOk: 'Ball game! Again, again!',
  chargeOn: 'Plugged in… recharging.',
  chargeOff: 'Fully awake!',
  chargeFull: 'Battery full. Ready to roll!',
  refuseFull: 'No thanks, my hopper is full.',
  refuseTired: 'Battery too low to play…',
  refuseCharging: 'Shh… I am charging.',
  refuseDrive: 'Battery too low to drive. Charge me!',
  refuseUnknown: 'Unknown command.',
  poke: 'Hey! That tickles my sensors.',
  needFood: 'My hopper is empty…',
  needEnergy: 'Battery low… so tired…',
  needFun: 'Bored. Bored. Bored.',
  moodPreview: 'Mood preview: {m} (tap again)',
  moodAuto: 'Mood back to automatic.',
  mood_neutral: 'calm', mood_happy: 'happy', mood_sad: 'sad', mood_curious: 'curious',
  mood_sleepy: 'sleepy', mood_annoyed: 'annoyed', mood_surprised: 'surprised',
  drive_forward: 'Rolling forward', drive_reverse: 'Backing up', drive_turn: 'Turning on the spot',
  drive_bump: 'Bump! Wall.', drive_stop: 'Parked',
  rotate: 'Best in portrait',
  loading: 'Booting…',
};
export const FR = {
  title: 'Tracky',
  tagline: 'Robot à chenilles · v{v}',
  age: 'Jour {d}',
  food: 'Bouffe', energy: 'Énergie', fun: 'Plaisir',
  btnFeed: 'Nourrir', btnCharge: 'Recharger', btnStop: 'Débrancher', btnPlay: 'Jouer', btnMood: 'Humeur',
  padLabel: 'Pad de conduite : pousse pour rouler',
  padHint: 'Conduire',
  muteOn: 'Son activé', muteOff: 'Son coupé',
  langSwitch: 'English',
  hello: 'Bip! Touche-moi ou pousse le pad pour rouler.',
  feedOk: 'Crounche! Des boulons frais.',
  playOk: 'La balle! Encore, encore!',
  chargeOn: 'Branché… je recharge.',
  chargeOff: 'Bien réveillé!',
  chargeFull: 'Batterie pleine. Prêt à rouler!',
  refuseFull: 'Non merci, ma trémie est pleine.',
  refuseTired: 'Pas assez de batterie pour jouer…',
  refuseCharging: 'Chut… je recharge.',
  refuseDrive: 'Batterie trop faible pour rouler. Recharge-moi!',
  refuseUnknown: 'Commande inconnue.',
  poke: 'Hé! Ça chatouille mes capteurs.',
  needFood: 'Ma trémie est vide…',
  needEnergy: 'Batterie faible… tellement fatigué…',
  needFun: 'Je m’ennuie. Je m’ennuie.',
  moodPreview: 'Aperçu d’humeur : {m} (touche encore)',
  moodAuto: 'Humeur de retour en automatique.',
  mood_neutral: 'calme', mood_happy: 'content', mood_sad: 'triste', mood_curious: 'curieux',
  mood_sleepy: 'endormi', mood_annoyed: 'agacé', mood_surprised: 'surpris',
  drive_forward: 'Il avance', drive_reverse: 'Il recule', drive_turn: 'Il tourne sur place',
  drive_bump: 'Boum! Le mur.', drive_stop: 'Stationné',
  rotate: 'Mieux en portrait',
  loading: 'Démarrage…',
};
export const LANGS = { en: EN, fr: FR };

export function getLang(search = (typeof location !== 'undefined' ? location.search : '')) {
  return new URLSearchParams(search).get('lang') === 'en' ? 'en' : 'fr';
}

export function t(key, vars = {}, lang = getLang()) {
  const s = (LANGS[lang] || FR)[key] ?? EN[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}
