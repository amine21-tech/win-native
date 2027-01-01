import { sql } from 'drizzle-orm';
import {
  CONFIRMATIONS_INCIDENT,
  haversine,
  INCIDENT_SUR_TRACE_M,
  KINDS_INCIDENT,
  projeterSurLigne,
  RAYON_TEMOIN_M,
  ZONE_INCIDENT_M,
  type Incident,
  type KindIncident,
  type PointSens,
} from '@win/shared';
import { ligneWkt, petitPolygone, RAYON_TRACE_M } from './blocagesTrace.js';
import type { BlocageSurTrace } from './blocagesValhalla.js';
import type { Executer } from './sensInterdits.js';

/** Interrupteur de retour en arriere : seul un `0` explicite eteint. */
export function incidentsActifs(env: NodeJS.ProcessEnv = process.env): boolean {
  return env['WIN_INCIDENTS_ON'] !== '0';
}

/**
 * COMBIEN DE PERSONNES DIFFERENTES L'ONT SIGNALE. Trois facons de le dire, une seule voix par
 * appareil : l'avoir depose, l'avoir confirme (un second signalement a moins de quarante metres
 * EST un vote, voir routes/reports.ts), ou en avoir depose un du meme type juste a cote.
 *
 * CE N'EST PAS `temoinsColumn` : celle-la est celle de la route barree, avec sa preuve de passage,
 * et << le recalcul existant pour "Route barree" reste tel quel >>.
 */
const temoinsIncident = sql`
  (SELECT count(DISTINCT x.d) FROM (
     SELECT r.created_by AS d
     UNION ALL SELECT v.device_id FROM report_votes v WHERE v.report_id = r.id AND v.vote = 'confirm'
     UNION ALL SELECT r2.created_by FROM reports r2
                WHERE r2.kind = r.kind AND r2.status = 'active'
                  AND (r2.expires_at IS NULL OR r2.expires_at > now())
                  AND ST_DWithin(r2.geom, r.geom, ${RAYON_TEMOIN_M})
   ) x)
`;

/** Les incidents CONFIRMES sur ce trajet, ranges dans l'ordre ou on les rencontre. */
export async function incidentsSurTrajet(
  ex: Executer,
  trajet: readonly PointSens[],
  kinds: readonly KindIncident[] = KINDS_INCIDENT,
  rayonM: number = INCIDENT_SUR_TRACE_M,
): Promise<Incident[]> {
  const wkt = ligneWkt(trajet);
  if (!wkt) return [];
  const lignes = (await ex(sql`
    SELECT r.id, r.kind, ST_Y(r.geom::geometry) AS lat, ST_X(r.geom::geometry) AS lon,
           (EXTRACT(EPOCH FROM now() - r.created_at) / 60)::double precision AS depuis
      FROM reports r
     WHERE r.status = 'active'
       AND r.kind IN (${sql.join(kinds.map((k) => sql`${k}`), sql`, `)})
       AND (r.expires_at IS NULL OR r.expires_at > now())
       AND ST_DWithin(r.geom, ST_GeogFromText(${wkt}), ${rayonM})
       AND ${temoinsIncident} >= ${CONFIRMATIONS_INCIDENT}
     LIMIT 30
  `)) as { id: string; kind: KindIncident; lat: number; lon: number; depuis: number }[];
  return lignes
    .map((l) => surLeTrajet(l, trajet))
    .sort((a, b) => a.avanceM - b.avanceM);
}

/** Le point du trajet a la hauteur du signalement : exclure le signalement lui-meme, depose a dix
 * metres de l'axe, viserait la contre-allee — la mesure du 17 decembre sur les routes barrees. */
function surLeTrajet(
  l: { id: string; kind: KindIncident; lat: number; lon: number; depuis: number },
  trajet: readonly PointSens[],
): Incident {
  const p = projeterSurLigne([l.lon, l.lat], trajet)!;
  return { id: l.id, kind: l.kind, lat: p.point[1], lon: p.point[0], avanceM: p.avanceM, depuisMin: Math.max(0, Math.round(l.depuis)) };
}

/** Les inondations, sous la forme que `contournerLesBlocages` attend : << comme une route barree >>. */
export async function inondationsSurTrace(ex: Executer, trajet: readonly PointSens[]): Promise<BlocageSurTrace[]> {
  return (await incidentsSurTrajet(ex, trajet, ['flood'], RAYON_TRACE_M)).map((i) => ({
    id: i.id,
    lat: i.lat,
    lon: i.lon,
    latTrace: i.lat,
    lonTrace: i.lon,
    kind: 'flood',
  }));
}

/**
 * Le carre a eviter autour d'un incident.
 *
 * IL SE RESSERRE PRES DU DEPART ET DE L'ARRIVEE : un carre qui contiendrait la voiture ne lui
 * laisserait aucune rue ou commencer. `null` quand il n'y a plus la place d'en tracer un.
 */
export function zoneAEviter(
  p: { lat: number; lon: number },
  bouts: readonly { lat: number; lon: number }[],
): PointSens[] | null {
  /* La diagonale du carre, et non son cote : un bout peut etre dans un coin. */
  const proche = Math.min(...bouts.map((b) => haversine(b.lat, b.lon, p.lat, p.lon)));
  const demi = Math.min(ZONE_INCIDENT_M, (proche - 15) / Math.SQRT2);
  if (demi < 12) return null;
  return petitPolygone([p.lon, p.lat], demi).map(([x, y]) => [x, y] as PointSens);
}

/** Le detour passe-t-il encore sur l'un d'eux ? Un moteur peut rendre une route qui y revient. */
export function passeEncoreDessus(detour: readonly PointSens[], incidents: readonly Incident[]): boolean {
  return incidents.some((i) => (projeterSurLigne([i.lon, i.lat], detour)?.distanceM ?? Infinity) <= RAYON_TRACE_M);
}
