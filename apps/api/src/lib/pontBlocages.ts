import { sql } from 'drizzle-orm';
import { blocageEnVigueur, haversine, longueurM, pointSurLigne, projeterSurLigne, type PointSens } from '@win/shared';
import { degageSql, ouiSql, temoinsColumn } from './blocagesSql.js';
import { allegerTrace, decoderPolyline6, ligneWkt } from './blocagesTrace.js';
import { empruntEncore, type BlocageSurTrace } from './blocagesValhalla.js';
import type { Executer } from './sensInterdits.js';

/**
 * LE PONT ENTRE LES SIGNALEMENTS ET VALHALLA — document << Recalcul fiable >>, 29 decembre.
 *
 *   << Exclure les blocages AVANT le calcul. Ainsi le trajet principal et toutes les alternatives
 *   les evitent. On garde la verification apres calcul comme filet de securite. >>
 *
 * La boucle de verification reste dans blocagesValhalla.ts. Ici : quels blocages partent avec la
 * premiere demande, comment chacun est accroche a sa route, et comment repartir quand on se
 * trouve soi-meme dans la rue barree.
 */

/** << marge = 10 km [...] LIMIT 40 >>. */
const MARGE_DEG = 0.1;
const BLOCAGES_MAX = 40;

export type BlocageRoute = BlocageSurTrace & { accroche: boolean };

type Ligne = {
  id: string;
  lat: number;
  lon: number;
  latRoute: number | null;
  lonRoute: number | null;
  capRoute: number | null;
  heading: number | null;
  temoins: number | null;
  bloqueLe: string | null;
  oui: number | null;
};

const colonnes = sql`
  r.id, ST_Y(r.geom::geometry) AS lat, ST_X(r.geom::geometry) AS lon,
  r.lat_route AS "latRoute", r.lon_route AS "lonRoute", r.cap_route AS "capRoute", r.heading,
  ${temoinsColumn} AS temoins, r.bloque_le::text AS "bloqueLe",
  CASE WHEN r.bloque_le IS NULL THEN 0 ELSE ${ouiSql} END AS oui
`;
const actifs = sql`
  r.kind = 'block' AND r.status = 'active' AND (r.expires_at IS NULL OR r.expires_at > now()) AND NOT ${degageSql}
`;

/** Interroge Valhalla `/locate` autour d'un point. `null` si le moteur ne repond pas. */
export type Localiser = (p: { lat: number; lon: number }) => Promise<unknown>;

type Arete = {
  correlated_lat?: number;
  correlated_lon?: number;
  edge_info?: { way_id?: number; shape?: string };
};

/** Un signalement porte un cap : a distance presque egale, la rue dans ce sens l'emporte. */
const BONUS_CAP_M = 12;
/** On ne s'accroche pas au bout d'une rue : a un carrefour, le moteur fermerait les quatre. */
const LOIN_DU_BOUT_M = 8;
/** Au-dela, ce n'est plus la route qu'on a signalee. */
const ACCROCHE_MAX_M = 60;

export type Accroche = { lat: number; lon: number; cap: number; wayId: number | null; forme: PointSens[] };

/**
 * << ACCROCHER CHAQUE BLOCAGE A LA ROUTE. Prendre la route la plus proche : memoriser son point. >>
 */
export function choisirRoute(reponse: unknown, p: { lat: number; lon: number }, cap: number | null): Accroche | null {
  const aretes = ((reponse as { edges?: Arete[] | null }[] | null)?.[0]?.edges ?? []) as Arete[];
  let meilleure: { note: number; a: Accroche } | null = null;
  for (const e of aretes) {
    if (typeof e.edge_info?.shape !== 'string') continue;
    const forme = decoderPolyline6(e.edge_info.shape).map(([x, y]) => [x, y] as PointSens);
    const ici = projeterSurLigne([p.lon, p.lat], forme);
    if (!ici || ici.distanceM > ACCROCHE_MAX_M) continue;
    const aligne = cap !== null && Math.abs(((((ici.cap - cap) % 180) + 270) % 180) - 90) < 35;
    const note = ici.distanceM - (aligne ? BONUS_CAP_M : 0);
    if (meilleure && meilleure.note <= note) continue;
    const total = longueurM(forme);
    const bord = Math.min(LOIN_DU_BOUT_M, total / 3);
    const point = pointSurLigne(forme, Math.max(bord, Math.min(total - bord, ici.avanceM)))!;
    const la = projeterSurLigne(point, forme)!;
    meilleure = { note, a: { lat: point[1], lon: point[0], cap: la.cap, wayId: e.edge_info.way_id ?? null, forme } };
  }
  return meilleure?.a ?? null;
}

/**
 * Accroche et memorise, une fois par signalement. Au premier calcul qui en a besoin : les
 * blocages deja en base le sont donc aussi, sans reprise a lancer a la main.
 */
async function accrocher(ex: Executer, localiser: Localiser, l: Ligne): Promise<BlocageRoute> {
  const nu = { id: l.id, lat: Number(l.lat), lon: Number(l.lon), kind: 'block' as const };
  if (l.latRoute !== null && l.lonRoute !== null) {
    return { ...nu, latTrace: Number(l.latRoute), lonTrace: Number(l.lonRoute), cap: l.capRoute, accroche: true };
  }
  const reponse = await localiser(nu).catch(() => null);
  const a = reponse ? choisirRoute(reponse, nu, l.heading) : null;
  if (!a) return { ...nu, latTrace: nu.lat, lonTrace: nu.lon, cap: null, accroche: false };
  await ex(sql`
    UPDATE reports SET lat_route = ${a.lat}, lon_route = ${a.lon}, cap_route = ${a.cap}, osm_way_id = ${a.wayId}
     WHERE id = ${l.id}
  `);
  return { ...nu, latTrace: a.lat, lonTrace: a.lon, cap: a.cap, accroche: true };
}

/** L'un apres l'autre : une fois memorises, plus aucun ne demande de travail. */
async function accrocherTous(ex: Executer, localiser: Localiser, lignes: Ligne[]): Promise<BlocageRoute[]> {
  const tous: BlocageRoute[] = [];
  for (const l of lignes) tous.push(await accrocher(ex, localiser, l));
  return tous;
}

const enVigueur = (l: Ligne) => blocageEnVigueur({ temoins: l.temoins, bloqueLe: l.bloqueLe, oui: l.oui });

/** Les blocages en vigueur entre ces deux points, les plus proches de la ligne droite d'abord. */
export async function blocagesDeLaZone(
  ex: Executer,
  localiser: Localiser,
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
): Promise<BlocageRoute[]> {
  const ligne = sql`ST_SetSRID(ST_MakeLine(
    ST_MakePoint(${from.lon}::double precision, ${from.lat}::double precision),
    ST_MakePoint(${to.lon}::double precision, ${to.lat}::double precision)), 4326)`;
  const lignes = (await ex(sql`
    SELECT ${colonnes} FROM reports r
     WHERE ${actifs}
       AND r.geom && ST_Expand(${ligne}, ${MARGE_DEG}::double precision)::geography
     ORDER BY ST_Distance(r.geom::geometry, ${ligne})
     LIMIT 200
  `)) as Ligne[];
  return accrocherTous(ex, localiser, lignes.filter(enVigueur).slice(0, BLOCAGES_MAX));
}

/** Les blocages en vigueur que ce trajet emprunte vraiment : le filet, et les navigations en cours. */
export async function blocagesSurTrajet(
  ex: Executer,
  localiser: Localiser,
  trajet: readonly PointSens[],
): Promise<BlocageRoute[]> {
  /* Un trajet qui PART de la barriere, ou qui y mene, ne la franchit pas. */
  const milieu = sansLesBouts(trajet, DEVANT_M);
  const wkt = milieu && ligneWkt(allegerTrace(milieu));
  if (!milieu || !wkt) return [];
  const lignes = (await ex(sql`
    SELECT ${colonnes} FROM reports r
     WHERE ${actifs} AND ST_DWithin(r.geom, ST_GeogFromText(${wkt}), ${ACCROCHE_MAX_M})
     LIMIT 100
  `)) as Ligne[];
  const tous = await accrocherTous(ex, localiser, lignes.filter(enVigueur));
  return tous.filter((b) => empruntEncore(b, milieu));
}

/* ------------------------------------------------------------------------- */
/* Partir, ou arriver, dans la rue barree                                     */
/* ------------------------------------------------------------------------- */

/** A cette distance de la rue, on est dedans. */
const DANS_LA_RUE_M = 30;
/** A cette distance de la barriere, on ne sait pas de quel cote on se trouve. */
const DEVANT_M = 12;

/**
 * SI JE SUIS DANS LA RUE BARREE, PAR OU EN SORTIR ? Rend les bouts de la rue qu'on peut rejoindre
 * sans franchir la barriere, le plus proche d'abord.
 *
 * Valhalla ferme une rue ENTIERE, d'un carrefour a l'autre : a celui qui s'y trouve, il repond
 * << aucun chemin >>. C'est la situation de quiconque vient de signaler, et jusqu'au 29 decembre
 * on lui rendait alors l'itineraire d'origine, a travers la barriere.
 */
export function sorties(moi: { lat: number; lon: number }, rue: Accroche): PointSens[] {
  const ici = projeterSurLigne([moi.lon, moi.lat], rue.forme);
  const barriere = projeterSurLigne([rue.lon, rue.lat], rue.forme);
  if (!ici || !barriere || ici.distanceM > DANS_LA_RUE_M) return [];
  const debut = { bout: rue.forme[0]!, m: ici.avanceM };
  const fin = { bout: rue.forme[rue.forme.length - 1]!, m: longueurM(rue.forme) - ici.avanceM };
  const ecart = ici.avanceM - barriere.avanceM;
  if (ecart < -DEVANT_M) return [debut.bout];
  if (ecart > DEVANT_M) return [fin.bout];
  return [debut, fin].sort((a, b) => a.m - b.m).map((x) => x.bout);
}

/** La ligne, moins `m` metres a chaque bout ; `null` s'il n'en reste rien. */
export function sansLesBouts(ligne: readonly PointSens[], m: number): PointSens[] | null {
  const total = longueurM(ligne);
  if (total <= 2 * m) return null;
  const garde: PointSens[] = [pointSurLigne(ligne, m)!];
  let l = 0;
  for (let i = 1; i < ligne.length; i++) {
    l += longueurM([ligne[i - 1]!, ligne[i]!]);
    if (l > m && l < total - m) garde.push(ligne[i]!);
  }
  garde.push(pointSurLigne(ligne, total - m)!);
  return garde;
}

/** Colle deux formes qui se touchent en une seule. */
export function coller(morceaux: readonly PointSens[][]): PointSens[] {
  const tout: PointSens[] = [];
  for (const m of morceaux) {
    for (const p of m) {
      const d = tout[tout.length - 1];
      if (!d || d[0] !== p[0] || d[1] !== p[1]) tout.push(p);
    }
  }
  return tout;
}

export function encoderPolyline6(points: readonly PointSens[]): string {
  let s = '';
  let la = 0;
  let lo = 0;
  const un = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    while (n >= 0x20) {
      s += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
      n >>= 5;
    }
    s += String.fromCharCode(n + 63);
  };
  for (const [x, y] of points) {
    const a = Math.round(y * 1e6);
    const b = Math.round(x * 1e6);
    un(a - la);
    un(b - lo);
    la = a;
    lo = b;
  }
  return s;
}

/**
 * Le trajet qui ressort de la rue barree, puis contourne. `null` si l'on n'y est pas, ou s'il n'y
 * a vraiment pas d'autre chemin.
 *
 * TROIS MORCEAUX AU PLUS, puis UNE relecture par le moteur (`/trace_route`) : c'est elle qui ecrit
 * des consignes justes d'un bout a l'autre, au lieu de deux itineraires mis bout a bout.
 */
export async function contournerDepuisLaRue(args: {
  from: { lat: number; lon: number };
  to: { lat: number; lon: number };
  blocages: readonly BlocageRoute[];
  localiser: Localiser;
  /** Itineraire simple entre deux points, en evitant ou non les blocages. */
  relier: (a: PointSens, b: PointSens, eviter: boolean) => Promise<PointSens[] | null>;
  relire: (forme: string) => Promise<unknown>;
}): Promise<{ trip: unknown } | null> {
  const rueDe = async (p: { lat: number; lon: number }): Promise<PointSens[]> => {
    const proches = args.blocages
      .map((b) => ({ b, d: haversine(p.lat, p.lon, b.latTrace, b.lonTrace) }))
      .filter((x) => x.d < 1_500)
      .sort((x, y) => x.d - y.d)
      .slice(0, 3);
    for (const { b } of proches) {
      const reponse = await args.localiser({ lat: b.latTrace, lon: b.lonTrace }).catch(() => null);
      const rue = reponse ? choisirRoute(reponse, { lat: b.latTrace, lon: b.lonTrace }, b.cap ?? null) : null;
      const s = rue ? sorties(p, { ...rue, lat: b.latTrace, lon: b.lonTrace }) : [];
      if (s.length > 0) return s;
    }
    return [];
  };
  const [departs, arrivees] = [await rueDe(args.from), await rueDe(args.to)];
  if (departs.length === 0 && arrivees.length === 0) return null;
  const de: PointSens = [args.from.lon, args.from.lat];
  const vers: PointSens = [args.to.lon, args.to.lat];
  /* LES DOUZE PREMIERS ET DERNIERS METRES NE COMPTENT PAS : qui part de la barriere, ou s'y rend, la
   * touche sans la franchir. */
  const franchit = (forme: PointSens[]) => {
    const milieu = sansLesBouts(forme, DEVANT_M);
    return milieu !== null && args.blocages.some((b) => empruntEncore(b, milieu));
  };

  /* La barriere n'est peut-etre pas entre les deux : c'est la rue entiere que le moteur ferme. */
  const direct = await args.relier(de, vers, false);
  if (direct && !franchit(direct)) {
    const r = (await args.relire(encoderPolyline6(direct))) as { trip?: unknown } | null;
    if (r?.trip) return { trip: r.trip };
  }
  for (const d of departs.length ? departs : [null]) {
    for (const a of arrivees.length ? arrivees : [null]) {
      const morceaux: PointSens[][] = [];
      for (const [x, y, eviter] of [
        ...(d ? [[de, d, false] as const] : []),
        [d ?? de, a ?? vers, true] as const,
        ...(a ? [[a, vers, false] as const] : []),
      ]) {
        const m = await args.relier(x, y, eviter);
        /* Le court trajet jusqu'au bout de la rue ne doit pas lui-meme passer la barriere. */
        if (!m || franchit(m)) break;
        morceaux.push(m);
      }
      if (morceaux.length !== 1 + (d ? 1 : 0) + (a ? 1 : 0)) continue;
      const r = (await args.relire(encoderPolyline6(coller(morceaux)))) as { trip?: unknown } | null;
      if (r?.trip) return { trip: r.trip };
    }
  }
  return null;
}
