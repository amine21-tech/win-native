import { api, ApiError } from '../api/client';
import { DETOUR_ROUTE, haversine, PALIERS_NORMAL_KM, PALIERS_VIP_KM, parPaliers, type Place } from '../shared';
import type { Coords } from './geocode';

/**
 * LES ADRESSES WIN, PAR LE POINT D'ENTREE UNIQUE DU SERVEUR — document << Recherche et rayons >>.
 * Le clavier, la voix et les rubriques passent tous par ici.
 */
export type ModeRecherche = 'auto' | 'pedestrian';
export type FicheWin = Place & { distanceM?: number | null; plusLoin?: boolean; nomPrecis?: boolean };
export type ReponseWin = { cas: 'nom' | 'rubrique' | 'texte'; items: FicheWin[] };

export async function demanderWin(
  q: string,
  categorie: string | undefined,
  here: Coords | null,
  mode: ModeRecherche,
): Promise<ReponseWin> {
  const lieu = { lat: here?.lat, lon: here?.lon };
  try {
    return await api<ReponseWin>('/recherche', { query: { q, categorie, ...lieu, mode, limit: 15 } });
  } catch (e) {
    /* UN SERVEUR PAS ENCORE MIS A JOUR ne connait pas cette route. On retombe sur l'ancienne, et la
     * meme regle s'applique ici, a vol d'oiseau x 1,3 : << jamais d'ecran vide >>. */
    if (!(e instanceof ApiError) || e.status !== 404) throw e;
    const { items } = await api<{ items: FicheWin[] }>('/places/search', { query: { q, ...lieu, limit: categorie ? 50 : 15 } });
    if (!categorie || !here) return { cas: 'texte', items };
    const mesures = items.map((l) => ({ ...l, distanceM: haversine(here.lat, here.lon, l.lat, l.lon) * DETOUR_ROUTE }));
    return {
      cas: 'rubrique',
      items: [
        ...parPaliers(mesures.filter((l) => l.isPartner), PALIERS_VIP_KM),
        ...parPaliers(mesures.filter((l) => !l.isPartner), PALIERS_NORMAL_KM),
      ],
    };
  }
}

/** Les lieux de la carte, mesures par la route eux aussi : une liste ne melange pas deux distances. */
export async function parLaRoute<T extends { lat: number; lon: number }>(
  lieux: T[],
  here: Coords,
  mode: ModeRecherche,
): Promise<(T & { distanceM: number; parRoute: true })[]> {
  let m: number[] = [];
  if (lieux.length > 0) {
    try {
      const points = lieux.slice(0, 50).map((l) => ({ lat: l.lat, lon: l.lon }));
      m = (await api<{ distancesM: number[] }>('/recherche/distances', { method: 'POST', body: { ...here, mode, points }, timeoutMs: 4_000 })).distancesM;
    } catch {
      /* Le repli est en dessous : l'estimation, lieu par lieu. */
    }
  }
  return lieux
    .map((l, i) => ({ ...l, distanceM: m[i] ?? haversine(here.lat, here.lon, l.lat, l.lon) * DETOUR_ROUTE, parRoute: true as const }))
    .sort((a, b) => a.distanceM - b.distanceM);
}
