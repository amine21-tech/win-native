import type { PlaceCategory } from '../shared';

/**
 * LES ADRESSES WIN SUR LA CARTE — document « 11 corrections », correction 6. Regles pures.
 *
 *   << Adresses affichees a partir du zoom 15 (VIP a partir du zoom 13), symbole seul ; nom affiche a
 *   partir du zoom 16. En zone dense, regrouper les symboles trop proches. >>
 */
export const ZOOM_ADRESSES = 15;
export const ZOOM_VIP = 13;
export const ZOOM_NOMS = 16;
/** Deux ronds de 27 points se touchent en dessous de cet ecart. */
export const RAYON_GROUPE = 30;
/** Au-dela de ce zoom, sept metres se voient : plus rien n'est regroupe. */
export const ZOOM_GROUPE_MAX = 17;

/** << Un lieu deja dessine par OpenStreetMap au meme endroit (moins de 20 m, meme categorie). >> */
export const DOUBLON_M = 20;

/** Nos categories, dans le vocabulaire du fond de carte (`class` de la couche `poi`). */
const CLASSES_OSM: Partial<Record<PlaceCategory, string[]>> = {
  pharmacie: ['pharmacy'],
  hopital: ['hospital'],
  clinique: ['hospital', 'doctors'],
  medecin: ['doctors', 'dentist'],
  ecole: ['school', 'kindergarten'],
  universite: ['college'],
  mosquee: ['place_of_worship'],
  administration: ['town_hall', 'office', 'police', 'fire_station'],
  banque: ['bank', 'atm'],
  poste: ['post'],
  commerce: ['shop', 'grocery', 'bakery', 'butcher', 'clothing_store', 'hairdresser', 'laundry', 'furniture', 'gift'],
  restaurant: ['restaurant', 'fast_food', 'bar', 'beer'],
  cafe: ['cafe', 'ice_cream'],
  hotel: ['lodging'],
  station_service: ['fuel'],
  parking: ['parking'],
  garage: ['car'],
  transport: ['bus', 'rail', 'railway', 'airport'],
  sport: ['stadium', 'pitch', 'sports_centre', 'swimming'],
};

export type AdresseCarte = { lat: number; lon: number; categorie: PlaceCategory | null };

/** Le filtre d'origine d'une couche de lieux du fond, moins ce qu'une adresse WIN dit deja. */
export function sansDoublons(filtre: unknown, adresses: readonly AdresseCarte[]): unknown {
  const parClasses = new Map<string, { classes: string[]; points: [number, number][] }>();
  for (const a of adresses) {
    const classes = a.categorie ? CLASSES_OSM[a.categorie] : undefined;
    if (!classes) continue;
    const cle = classes.join();
    const groupe = parClasses.get(cle) ?? { classes, points: [] };
    groupe.points.push([a.lon, a.lat]);
    parClasses.set(cle, groupe);
  }
  if (parClasses.size === 0) return filtre;
  const doublons = [...parClasses.values()].map(({ classes, points }) => [
    'all',
    ['match', ['get', 'class'], classes, true, false],
    ['<', ['distance', { type: 'MultiPoint', coordinates: points }], DOUBLON_M],
  ]);
  return ['all', filtre, ['!', ['any', ...doublons]]];
}
