import { haversine } from '../shared';

/**
 * Aeroports algeriens -> autorite EGSA dont ils dependent, pour le lien
 * "Horaires vols" de la fiche lieu. Repris de EGSA_AIRPORTS/EGSA_ORGS en v83 :
 * aucune donnee de vol reelle n'existe (v83 ne fait que renvoyer vers le site
 * officiel de l'autorite competente), donc rien a interroger, juste a lier.
 */
export const EGSA_ORGS = {
  alger: { nom: 'EGSA Alger', url: 'https://aeroports-egsa-alger.dz/' },
  oran: { nom: 'EGSA Oran', url: 'https://egsa-oran.dz/index.php/programmes-des-vols/' },
  constantine: { nom: 'EGSA Constantine', url: 'https://egsa-constantine.dz/programme_vols.php' },
} as const;

type EgsaRegion = keyof typeof EGSA_ORGS;

const EGSA_AIRPORTS: { org: EgsaRegion; lat: number; lon: number }[] = [
  { org: 'alger', lat: 36.691, lon: 3.215 },
  { org: 'alger', lat: 36.712, lon: 5.07 },
  { org: 'alger', lat: 36.213, lon: 1.332 },
  { org: 'alger', lat: 33.512, lon: 6.777 },
  { org: 'alger', lat: 32.384, lon: 3.794 },
  { org: 'alger', lat: 31.673, lon: 6.14 },
  { org: 'alger', lat: 28.052, lon: 9.643 },
  { org: 'alger', lat: 24.293, lon: 9.452 },
  { org: 'alger', lat: 22.811, lon: 5.451 },
  { org: 'alger', lat: 35.325, lon: 4.206 },
  { org: 'alger', lat: 30.571, lon: 2.859 },
  { org: 'alger', lat: 32.93, lon: 3.311 },
  { org: 'alger', lat: 26.723, lon: 8.622 },
  { org: 'alger', lat: 19.567, lon: 5.74 },
  { org: 'alger', lat: 27.251, lon: 2.512 },
  { org: 'alger', lat: 33.764, lon: 2.928 },
  { org: 'alger', lat: 31.917, lon: 5.413 },
  { org: 'alger', lat: 33.068, lon: 6.089 },
  { org: 'oran', lat: 35.624, lon: -0.621 },
  { org: 'oran', lat: 35.017, lon: -1.45 },
  { org: 'oran', lat: 35.341, lon: 1.463 },
  { org: 'oran', lat: 33.535, lon: -0.242 },
  { org: 'oran', lat: 31.646, lon: -2.27 },
  { org: 'oran', lat: 35.208, lon: 0.147 },
  { org: 'oran', lat: 27.838, lon: -0.187 },
  { org: 'oran', lat: 27.7, lon: -8.167 },
  { org: 'oran', lat: 33.722, lon: 1.093 },
  { org: 'oran', lat: 29.237, lon: 0.276 },
  { org: 'oran', lat: 21.375, lon: 0.928 },
  { org: 'constantine', lat: 36.276, lon: 6.62 },
  { org: 'constantine', lat: 36.822, lon: 7.809 },
  { org: 'constantine', lat: 35.752, lon: 6.309 },
  { org: 'constantine', lat: 36.178, lon: 5.324 },
  { org: 'constantine', lat: 36.795, lon: 5.874 },
  { org: 'constantine', lat: 35.432, lon: 8.121 },
  { org: 'constantine', lat: 34.793, lon: 5.739 },
];

/** Region par defaut selon la position quand l'aeroport n'est pas dans la table (nouveau, piste privee...). */
function egsaByRegion(lat: number, lon: number): EgsaRegion {
  if (lon < -0.3) return 'oran';
  if (lon > 5.6 && lat > 33.5) return 'constantine';
  return 'alger';
}

/** Autorite EGSA dont depend un aeroport, par position (30 km : large, deux aeroports ne sont jamais si proches). */
export function egsaForAirport(lat: number, lon: number): (typeof EGSA_ORGS)[EgsaRegion] {
  let best: EgsaRegion | null = null;
  let bestDistanceM = 30_000;
  for (const airport of EGSA_AIRPORTS) {
    const d = haversine(lat, lon, airport.lat, airport.lon);
    if (d < bestDistanceM) {
      bestDistanceM = d;
      best = airport.org;
    }
  }
  return EGSA_ORGS[best ?? egsaByRegion(lat, lon)];
}

export function isAirport(info: { osmKey?: string; osmValue?: string; type?: string; name?: string }): boolean {
  const key = (info.osmKey ?? '').toLowerCase();
  const value = (info.osmValue ?? '').toLowerCase();
  const type = (info.type ?? '').toLowerCase();
  if (key === 'aeroway' && (value === 'aerodrome' || value === 'terminal')) return true;
  if (value === 'airport' || type === 'aerodrome') return true;
  return /a[ée]roport|airport|مطار|aerodrome/i.test(info.name ?? '');
}

/**
 * Ce lieu est-il un point d'arret du reseau ferroviaire ? C'est lui qui fait apparaitre le lien
 * « Horaires des trains SNTF » dans la fiche, comme le lien EGSA pour un aeroport.
 *
 * La HALTE compte autant que la gare : sur les lignes de banlieue algeriennes, la plupart des
 * arrets sont des `railway=halt`, et leur fiche n'offrait aucun lien vers les horaires.
 */
export function isTrainStation(info: { osmKey?: string; osmValue?: string; type?: string }): boolean {
  return info.osmKey === 'railway' && (info.osmValue === 'station' || info.osmValue === 'halt');
}

export const SNTF_URL = 'https://www.sntf.dz';

/**
 * ================================================================================
 * LES DEUX LIENS OFFICIELS, DISTINGUES L'UN DE L'AUTRE — maquette 3 du 1er decembre
 * ================================================================================
 *
 *   << Fiche Gare : Lien 'Horaires SNTF' -> site SNTF · fond bleu degrade · bordure bleue halo >>
 *   << Fiche Aeroport : Lien 'Vols & Horaires — Site officiel' · fond vert sombre · bordure
 *   cyan halo >>
 *   << Badge SNTF : Petit badge dore anime 'SNTF' en haut-droit du bouton gare >>
 *
 * LES DEUX LIENS ETAIENT IDENTIQUES, ET C'EST LE DEFAUT REEL. Le meme bleu pale #DBE8FB servait
 * a la gare et a l'aeroport : deux destinations differentes, deux sites differents, une seule
 * apparence. Sa maquette les separe par la couleur — le bleu du rail, le vert de l'aerien —
 * et c'est la seule facon de les reconnaitre sans lire.
 *
 * CE QUI N'EST PAS TOUCHE : LE FLASH. L'animation d'opacite (750 ms, 1,0 -> 0,4) est le point F
 * du correctif v2, qu'il a valide. Son nouveau document demande en plus << box-shadow pulse
 * 2.3s + fleche rebond 1.5s >>. Le rebond de la fleche est AJOUTE ; la pulsation de l'ombre ne
 * l'est pas, et pour une raison technique : Android ignore `shadowColor` et `shadowRadius`, donc
 * une ombre doree pulsee n'y produit rien — c'est exactement ce qui a fait disparaitre le halo
 * de sa carte VIP. Le halo est donc rendu par une BORDURE coloree, qu'Android dessine.
 *
 * LES FONDS PASSENT DU CLAIR AU SOMBRE, ET C'EST UN CHOIX DE SA MAQUETTE. Un fond sombre tient
 * sur les deux themes de l'application ; le bleu pale, lui, ne se detachait du fond blanc de la
 * fiche de jour que par sa bordure. Les textes deviennent clairs en consequence.
 */

/** Le lien de la fiche GARE : le bleu du rail. */
export const LIEN_GARE = {
  degrade: ['#1B3C6E', '#2A5EA8'] as const,
  bordure: '#4D8FE0',
  tuile: '#2A5EA8',
  titre: '#FFFFFF',
  sous: '#BBD3F0',
  chevron: '#9CC6F2',
} as const;

/** Le lien de la fiche AEROPORT : le vert sombre et le cyan de sa maquette. */
export const LIEN_AEROPORT = {
  degrade: ['#0C2E24', '#15543F'] as const,
  bordure: '#2FD4C0',
  tuile: '#15543F',
  titre: '#FFFFFF',
  sous: '#A9D8CE',
  chevron: '#6FE3D1',
} as const;

/**
 * Le rebond de la fleche — << fleche rebond 1.5s >>.
 *
 * QUATRE POINTS, ET PAS DAVANTAGE. La fleche indique une sortie vers un site : son rebond doit
 * se remarquer du coin de l'oeil sans devenir un mouvement qu'on regarde. Au-dela, elle se
 * decollerait du bord de la carte et donnerait l'impression de se detacher.
 */
export const REBOND_MS = 1500;
export const REBOND_PX = 4;

/** Le libelle du badge dore de la fiche gare. */
export const BADGE_GARE = 'SNTF';
