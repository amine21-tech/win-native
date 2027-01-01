import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api, ApiError } from '../api/client';
import { boundingBox, type Place, type PlaceCategory } from '../shared';
import { imageLieu } from './placeIcons';

/** Ce que rend `GET /adresses-win` : le strict necessaire pour poser un symbole. */
type Adresse = { id: string; nom: string; categorie: PlaceCategory | null; vip: boolean; lat: number; lon: number };

/** La zone regardee, arrondie vers l'exterieur, et si l'on est assez pres pour les adresses ordinaires. */
export type ZoneCarte = { bbox: [number, number, number, number]; proche: boolean };

const depuisLieu = (p: Place): Adresse => ({
  id: p.id,
  nom: p.enseigne || p.name,
  categorie: p.category ?? null,
  vip: p.isPartner,
  lat: p.lat,
  lon: p.lon,
});

async function adressesDeLaZone({ bbox, proche }: ZoneCarte): Promise<Adresse[]> {
  try {
    const { features } = await api<{
      features: { properties: { id: string; nom: string; categorie: PlaceCategory | null; vip: boolean }; geometry: { coordinates: [number, number] } }[];
    }>('/adresses-win', { query: { bbox: bbox.join(), zoom: proche ? '15' : '13' } });
    return features.map(({ properties, geometry }) => ({ ...properties, lon: geometry.coordinates[0], lat: geometry.coordinates[1] }));
  } catch (e) {
    /* Un serveur pas encore mis a jour ne connait pas cette route : l'ancienne rend la meme chose. */
    if (!(e instanceof ApiError) || e.status !== 404) throw e;
    const { items } = await api<{ items: Place[] }>('/places/in-bounds', {
      query: { bbox: bbox.join(), ...(proche ? {} : { partners: '1' }) },
    });
    return items.map(depuisLieu);
  }
}

/**
 * Les adresses WIN de la carte : celles de la zone regardee, et les partenaires VIP autour du
 * conducteur, qui restent la en navigation.
 *
 * La zone est ARRONDIE au centieme de degre, soit environ un kilometre : sans cet arrondi, chaque
 * glissement de la carte declencherait un appel. Le resultat precedent reste affiche entre-temps.
 */
/**
 * RAYON VIP PAR DEFAUT, si le serveur ne repond pas. Le serveur fait foi — voir /config.
 *
 * Vingt kilometres est la valeur validee par le client ; elle n'est ecrite ici que pour que
 * la carte reste utilisable quand la configuration n'a pas pu etre lue, pas comme reglage.
 */
const RAYON_VIP_DEFAUT_KM = 20;

export function usePoiLayer(position: { lat: number; lon: number } | null, zone: ZoneCarte | null, enabled: boolean) {
  const key = position ? `${position.lat.toFixed(2)},${position.lon.toFixed(2)}` : null;

  /* LE RAYON VIP VIENT DU SERVEUR — point A du 18 novembre : << ce parametre DOIT etre
   * modifiable depuis le serveur sans mise a jour de l'app >>.
   *
   * Lu une fois par heure et garde : un reglage qui change deux fois par an n'a pas besoin
   * d'etre redemande a chaque deplacement. En cas d'echec, la valeur par defaut prend le
   * relais — une carte sans VIP serait pire qu'une carte avec un rayon approximatif. */
  const { data: config } = useQuery({
    queryKey: ['config'],
    staleTime: 60 * 60_000,
    queryFn: () => api<{ vipRadiusKm: number }>('/config'),
  });
  const rayonVipM = (config?.vipRadiusKm ?? RAYON_VIP_DEFAUT_KM) * 1000;

  const { data } = useQuery({
    queryKey: ['poi', zone?.bbox.join(), zone?.proche],
    enabled: enabled && zone !== null,
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
    queryFn: () => adressesDeLaZone(zone!),
  });

  /* LES PARTENAIRES VIP, SUR UN RAYON BIEN PLUS LARGE, et dans leur propre requete.
   *
   * POURQUOI DEUX APPELS ET NON UN SEUL PLUS LARGE. Les deux rayons n'ont rien a voir :
   * charger vingt kilometres de boulangeries remplirait la carte d'une ville entiere et
   * couterait des centaines de points inutiles a chaque deplacement. Les VIP, eux, sont
   * rares — et c'est sur autoroute, loin de tout, qu'ils servent le plus. */
  const { data: vip } = useQuery({
    queryKey: ['poi-vip', key, rayonVipM],
    /* LES PARTENAIRES RESTENT CHARGES PENDANT LE GUIDAGE, contrairement aux lieux ordinaires.
     *
     * CE DEFAUT A ETE TROUVE LE 18 NOVEMBRE en reprenant la synthese exigence par exigence.
     * La couche entiere etait coupee en navigation — `usePoiLayer(position, !navigating)` —
     * et le rayon VIP n'avait donc aucun effet LA OU LE CLIENT LE JUSTIFIE : << 10 km trop
     * court sur autoroute >>. On travaillait sur un reglage invisible dans sa propre
     * situation de reference.
     *
     * LES LIEUX ORDINAIRES RESTENT COUPES, et c'est une decision qui tient : une carte de
     * navigation couverte de boulangeries cache la route. Un partenaire, lui, est rare — il
     * y en a quelques-uns dans vingt kilometres, et c'est precisement en roulant qu'ils
     * servent. */
    enabled: position !== null,
    staleTime: 5 * 60_000,
    queryFn: () => {
      const [west, south, east, north] = boundingBox(position!.lat, position!.lon, rayonVipM);
      return api<{ items: Place[] }>('/places/in-bounds', {
        query: { bbox: `${west},${south},${east},${north}`, partners: '1' },
      });
    },
  });

  return useMemo(() => {
    /* LES DEUX LISTES SE RECOUVRENT : deux fois le meme point doublerait son symbole et fausserait
     * les appuis. On deduplique par identifiant. */
    const fusion = new Map<string, Adresse>();
    for (const a of enabled ? (data ?? []) : []) fusion.set(a.id, a);
    /* LES PARTENAIRES NE SONT PAS SOUMIS A `enabled` : voir la note de leur requete. */
    for (const place of vip?.items ?? []) fusion.set(place.id, depuisLieu(place));
    const adresses = [...fusion.values()];
    const collection = (items: Adresse[]): GeoJSON.FeatureCollection => ({
      type: 'FeatureCollection',
      features: items.map((a) => ({
        type: 'Feature',
        id: a.id,
        /* LE NOM DE L'IMAGE, et non l'emoji : voir imageLieu. */
        properties: { id: a.id, name: a.nom, picto: imageLieu(a.categorie, a.nom, a.vip), partner: a.vip },
        geometry: { type: 'Point', coordinates: [a.lon, a.lat] },
      })),
    });
    /* DEUX SOURCES : les ordinaires se regroupent en pastilles, un partenaire VIP jamais. */
    return {
      adresses,
      ordinaires: collection(adresses.filter((a) => !a.vip)),
      vip: collection(adresses.filter((a) => a.vip)),
    };
  }, [data, vip, enabled]);
}
