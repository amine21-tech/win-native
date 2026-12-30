import { DETOUR_ROUTE, haversine, RAYON_MAX_KM } from '@win/shared';
import { valhallaFor } from '../routes/routing.js';

/**
 * LA DISTANCE PAR LA ROUTE, POUR TOUTE UNE LISTE — document << Recherche et rayons >>.
 *
 * Une seule question au moteur de routes (`/sources_to_targets`) pour cinquante lieux au plus.
 *
 * << SI VALHALLA NE REPOND PAS : repli a vol d'oiseau x 1,3 (jamais d'ecran vide, jamais de panne). >>
 * Le repli vaut aussi, lieu par lieu, pour celui que le moteur ne sait pas atteindre, et pour ceux
 * qui sont au-dela de cent kilometres : le moteur refuserait la liste ENTIERE a cause d'un seul point
 * trop lointain.
 */
type Point = { lat: number; lon: number };

const DELAI_MS = 2_500;
/** Muet une fois, on ne l'attend plus pendant ce temps : la recherche se refait a chaque frappe. */
const SILENCE_MS = 20_000;
let muetJusqua = 0;

export function distanceEstimeeM(a: Point, b: Point): number {
  return haversine(a.lat, a.lon, b.lat, b.lon) * DETOUR_ROUTE;
}

export async function distancesRouteM(
  depuis: Point,
  points: readonly Point[],
  mode: 'auto' | 'pedestrian',
  maintenant = Date.now(),
): Promise<number[]> {
  const sortie = points.map((p) => distanceEstimeeM(depuis, p));
  if (maintenant < muetJusqua) return sortie;

  const parMoteur = new Map<string, number[]>();
  points.forEach((p, i) => {
    if (haversine(depuis.lat, depuis.lon, p.lat, p.lon) > RAYON_MAX_KM * 1000) return;
    const moteur = valhallaFor(depuis, p);
    parMoteur.set(moteur, [...(parMoteur.get(moteur) ?? []), i]);
  });

  await Promise.all(
    [...parMoteur].map(async ([moteur, indices]) => {
      try {
        const res = await fetch(`${moteur}/sources_to_targets`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            sources: [{ lat: depuis.lat, lon: depuis.lon }],
            targets: indices.map((i) => ({ lat: points[i]!.lat, lon: points[i]!.lon })),
            costing: mode,
            units: 'kilometers',
          }),
          signal: AbortSignal.timeout(DELAI_MS),
        });
        if (!res.ok) return;
        const corps = (await res.json()) as { sources_to_targets?: { distance?: number | null; to_index?: number }[][] };
        for (const [rang, c] of (corps.sources_to_targets?.[0] ?? []).entries()) {
          const i = indices[c.to_index ?? rang];
          if (i !== undefined && typeof c.distance === 'number' && Number.isFinite(c.distance)) sortie[i] = c.distance * 1000;
        }
      } catch {
        muetJusqua = maintenant + SILENCE_MS;
      }
    }),
  );
  return sortie;
}
