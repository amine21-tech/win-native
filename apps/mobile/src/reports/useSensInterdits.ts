import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { api } from '../api/client';
import type { SensInterdit } from '../shared';

type Zone = [number, number, number, number];
type Reponse = { items: SensInterdit[] };

/** Autour de soi : de quoi couvrir la ville, et les quelques kilometres devant la voiture. */
const AUTOUR_DEG = 0.06;

/**
 * LES SENS INTERDITS ACTIFS — autour du conducteur ET dans la partie de carte qu'il regarde.
 *
 * DEUX ZONES, parce que ce sont deux besoins. Celle du conducteur sert a savoir si SON trajet
 * est concerne ; celle de l'ecran sert a les voir en explorant une autre ville. Les cles sont
 * arrondies, sinon chaque point GPS et chaque glissement relancerait une requete.
 *
 * UN SERVEUR PAS ENCORE MIS A JOUR repond 404 : la liste est alors vide, et rien d'autre ne
 * change dans l'application.
 */
export function useSensInterdits(position: { lat: number; lon: number } | null, vue: Zone | null) {
  const client = useQueryClient();
  const ici = position
    ? ([position.lon - AUTOUR_DEG, position.lat - AUTOUR_DEG, position.lon + AUTOUR_DEG, position.lat + AUTOUR_DEG].map(
        (v) => Number(v.toFixed(2)),
      ) as Zone)
    : null;
  const lire = (zone: Zone) => () => api<Reponse>('/sens-interdits', { query: { bbox: zone.join(',') } });
  const options = { staleTime: 5 * 60_000, retry: 1 } as const;
  const autour = useQuery({ ...options, queryKey: ['sens', 'ici', ici], enabled: ici !== null, queryFn: lire(ici!) });
  const ecran = useQuery({ ...options, queryKey: ['sens', 'vue', vue], enabled: vue !== null, queryFn: lire(vue!) });

  const sens = useMemo(() => {
    const tous = new Map<string, SensInterdit>();
    for (const s of [...(ecran.data?.items ?? []), ...(autour.data?.items ?? [])]) tous.set(s.id, s);
    return [...tous.values()];
  }, [autour.data, ecran.data]);

  /** << Mis a jour en direct quand un sens interdit est active ou leve. >> */
  const corriger = useCallback(
    (f: (items: SensInterdit[]) => SensInterdit[]) =>
      client.setQueriesData<Reponse>({ queryKey: ['sens'] }, (r) => (r ? { items: f(r.items) } : r)),
    [client],
  );
  const ajouter = useCallback(
    (s: SensInterdit) => corriger((items) => [s, ...items.filter((x) => x.id !== s.id)]),
    [corriger],
  );
  const oter = useCallback((id: string) => corriger((items) => items.filter((x) => x.id !== id)), [corriger]);

  return { sens, ajouter, oter };
}
