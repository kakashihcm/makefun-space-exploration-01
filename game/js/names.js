// Procedural names for systems, planets, stations and wonders.
// Everything is drawn from seeded syllable tables so a seed always charts the same galaxy.

const ONSETS = ['Ka', 'Ve', 'Tho', 'Mi', 'Sa', 'Or', 'Lu', 'Na', 'Ze', 'Ith', 'Ara', 'Bel', 'Cor', 'Dra', 'Eos', 'Fen', 'Gal', 'Hal', 'Io', 'Juno', 'Kel', 'Lyr', 'Mor', 'Nix', 'Ond', 'Pyr', 'Rho', 'Sol', 'Tar', 'Ulm', 'Ves', 'Wyn', 'Xan', 'Yor', 'Zel'];
const MIDDLES = ['a', 'e', 'i', 'o', 'u', 'ae', 'ia', 'or', 'an', 'en', 'il', 'ur'];
const ENDINGS = [' Prime', ' Minor', ' Reach', ' Deep', 'fall', 'gard', 'heim', 'is', 'os', 'une', 'ara', 'eth', 'ion', 'ova', 'wick', 'spire', ''];
const STATION_WORDS = ['Port', 'Harbour', 'Anchorage', 'Relay', 'Depot', 'Haven', 'Crossing', 'Lantern'];
const WONDER_NAMES = [
  'The Glass Leviathan',
  'The Singing Reef',
  'The Hollow Crown',
  'The Verdigris Moon',
  'The Choir of Comets',
  'The Sunken Observatory',
  'The First Lighthouse',
];
const WONDER_NOTES = [
  'a crystal whale a kilometre long, still singing in radio',
  'coral towers that harmonise with the solar wind',
  'a ring-world fragment, empty, turning in silence',
  'a copper moon oxidised green by ancient oceans',
  'forty comets locked in one slow, perfect orbit',
  'a drowned telescope still tracking a dead star',
  'the beacon every lost surveyor steers by',
];

export function makeName(rng) {
  const onset = ONSETS[Math.floor(rng() * ONSETS.length)];
  const middle = MIDDLES[Math.floor(rng() * MIDDLES.length)];
  const ending = ENDINGS[Math.floor(rng() * ENDINGS.length)];
  return onset + middle + ending;
}

export function makeStationName(rng) {
  const word = STATION_WORDS[Math.floor(rng() * STATION_WORDS.length)];
  return word + ' ' + makeName(rng).split(' ')[0];
}

export function wonderName(index) {
  return WONDER_NAMES[index % WONDER_NAMES.length];
}

export function wonderNote(index) {
  return WONDER_NOTES[index % WONDER_NOTES.length];
}
