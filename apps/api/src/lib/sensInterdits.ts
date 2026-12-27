import { sql, type SQL } from 'drizzle-orm';
import {
  CONFIRMATIONS_SENS,
  ecartCap,
  entreeDansLeSensInterdit,
  entreeInterdite,
  haversine,
  LEVEES_SENS,
  longueurM,
  MEME_SENS_DEG,
  MEME_SENS_M,
  pointSurLigne,
  projeterSurLigne,
  SUR_LE_TRONCON_M,
  type PointSens,
  type SensInterdit,
} from '@win/shared';
import { decoderPolyline6, ligneWkt, petitPolygone, traceDeLaReponse, allegerTrace, MAX_PASSES } from './blocagesTrace.js';

/**
 * LE SENS INTERDIT COTE SERVEUR — document de decembre 2026, paragraphes 6 a 9.
 *
 * LA BASE EST INJECTEE (`Executer`), comme `appeler` et `chercher` dans blocagesValhalla : c'est
 * ce qui permet au verificateur de rejouer chaque regle sur une vraie base PostGIS jetable, sans
 * serveur et sans toucher a la production.
 */
export type Executer = (requete: SQL) => Promise<unknown[]>;

/** Interrupteur de retour en arriere, comme WIN_BLOCAGES_ON : seul un `0` explicite eteint. */
export function sensInterditsActifs(env: NodeJS.ProcessEnv = process.env): boolean {
  return env['WIN_SENS_INTERDITS_ON'] !== '0';
}

/* ------------------------------------------------------------------------- */
/* Retrouver la rue                                                           */
/* ------------------------------------------------------------------------- */

export type Troncon = { trace: PointSens[]; cap: number; wayId: number | null; rue: string | null };

/** Un troncon plus long est coupe autour du signalement : Valhalla en a d'un kilometre a la
 * campagne, et on n'a constate le panneau qu'ici. */
const TRONCON_MAX_M = 400;

type AreteLocate = {
  correlated_lat?: number;
  correlated_lon?: number;
  edge?: { forward?: boolean };
  edge_info?: { way_id?: number; names?: string[]; shape?: string };
};

/**
 * La rue ou l'on se trouve, ORIENTEE dans le sens interdit.
 *
 * `/locate` rend une arete PAR SENS de circulation : un troncon a double sens y figure deux fois.
 * On retient la plus proche dont la direction est celle qu'on declare interdite. S'il n'y en a
 * pas alors qu'une arete existe dans l'autre sens, c'est qu'OpenStreetMap connait deja ce sens
 * unique — et les itineraires le respectent deja : `dejaConnu`.
 *
 * TOUT EST RECALCULE DEPUIS LA FORME, et non lu dans `heading` ou `distance` : ces champs-la
 * n'existent que dans les versions recentes du moteur.
 */
export function trouverTroncon(
  reponse: unknown,
  ou: { lat: number; lon: number },
  capInterdit: number,
): { troncon: Troncon | null; dejaConnu: boolean } {
  const aretes = ((reponse as { edges?: AreteLocate[] | null }[] | null)?.[0]?.edges ?? []) as AreteLocate[];
  let meilleur: { t: Troncon; d: number } | null = null;
  let autreSens: number | null = null;
  for (const a of aretes) {
    if (typeof a.edge_info?.shape !== 'string' || typeof a.correlated_lat !== 'number' || typeof a.correlated_lon !== 'number') continue;
    const forme = decoderPolyline6(a.edge_info.shape).map(([lon, lat]) => [lon, lat] as PointSens);
    if (forme.length < 2) continue;
    if (a.edge?.forward === false) forme.reverse();
    const d = haversine(ou.lat, ou.lon, a.correlated_lat, a.correlated_lon);
    if (d > MEME_SENS_M) continue;
    const ici = projeterSurLigne([a.correlated_lon, a.correlated_lat], forme);
    if (!ici) continue;
    if (ecartCap(ici.cap, capInterdit) < MEME_SENS_DEG) {
      if (!meilleur || d < meilleur.d) {
        meilleur = {
          d,
          t: {
            trace: couper(forme, ici.avanceM),
            cap: ici.cap,
            wayId: a.edge_info.way_id ?? null,
            rue: a.edge_info.names?.[0]?.trim() || null,
          },
        };
      }
    } else if (ecartCap(ici.cap, capInterdit) > 180 - MEME_SENS_DEG) {
      autreSens = Math.min(autreSens ?? Infinity, d);
    }
  }
  /* DANS UNE RUE DEJA A SENS UNIQUE, la plus proche des aretes alignees est celle d'a cote : on
   * l'accuserait a tort. Si l'autre sens est nettement plus pres, c'est la bonne rue. */
  if (autreSens !== null && (!meilleur || autreSens < meilleur.d - 1)) return { troncon: null, dejaConnu: true };
  return { troncon: meilleur?.t ?? null, dejaConnu: false };
}

function couper(forme: PointSens[], autourM: number): PointSens[] {
  const total = longueurM(forme);
  if (total <= TRONCON_MAX_M) return forme;
  const debut = Math.max(0, Math.min(total - TRONCON_MAX_M, autourM - TRONCON_MAX_M / 2));
  const fin = debut + TRONCON_MAX_M;
  const garde: PointSens[] = [pointSurLigne(forme, debut)!];
  let l = 0;
  for (let i = 1; i < forme.length; i++) {
    l += longueurM([forme[i - 1]!, forme[i]!]);
    if (l > debut && l < fin) garde.push(forme[i]!);
  }
  garde.push(pointSurLigne(forme, fin)!);
  return garde;
}

/* ------------------------------------------------------------------------- */
/* Signaler, activer, annuler                                                 */
/* ------------------------------------------------------------------------- */

const pointSql = (p: { lat: number; lon: number }) =>
  sql`ST_SetSRID(ST_MakePoint(${p.lon}::double precision, ${p.lat}::double precision), 4326)::geography`;

/** Meme direction, a quarante-cinq degres pres : la meme arithmetique que `ecartCap`. */
const memeCap = (colonne: SQL, cap: number | SQL) =>
  sql`abs(mod((${colonne} - ${cap} + 900)::numeric, 360) - 180) < ${MEME_SENS_DEG}`;

type LigneSens = {
  id: string;
  geojson: string;
  rue: string | null;
  confirmations: number;
  activeLe: string;
  statut: 'actif' | 'leve';
  cap: number;
  compteDepuis: string;
};

const colonnesSens = sql`
  s.id, ST_AsGeoJSON(s.troncon::geometry, 7) AS geojson, s.rue, s.confirmations,
  s.active_le::text AS "activeLe", s.statut, s.interdit_cap_deg AS cap, s.compte_depuis::text AS "compteDepuis"
`;

function versSens(l: LigneSens): SensInterdit {
  return {
    id: l.id,
    trace: (JSON.parse(l.geojson) as { coordinates: PointSens[] }).coordinates,
    rue: l.rue,
    confirmations: Number(l.confirmations),
    activeLe: l.activeLe,
  };
}

/** Le sens interdit deja connu a cet endroit et dans cette direction, actif de preference. */
async function dejaLa(ex: Executer, ou: { lat: number; lon: number }, cap: number): Promise<LigneSens | null> {
  const lignes = (await ex(sql`
    SELECT ${colonnesSens} FROM sens_interdits s
     WHERE ST_DWithin(s.troncon, ${pointSql(ou)}, ${MEME_SENS_M})
       AND ${memeCap(sql`s.interdit_cap_deg`, cap)}
     ORDER BY (s.statut = 'actif') DESC, ST_Distance(s.troncon, ${pointSql(ou)})
     LIMIT 1
  `)) as LigneSens[];
  return lignes[0] ?? null;
}

/** Combien de personnes DIFFERENTES l'ont signale depuis cette date. */
async function compter(ex: Executer, troncon: SQL, cap: number, depuis: string): Promise<number> {
  const lignes = (await ex(sql`
    SELECT count(DISTINCT x.device_id)::int AS n FROM signalements_sens_interdit x
     WHERE ST_DWithin(x.position, ${troncon}, ${MEME_SENS_M})
       AND ${memeCap(sql`x.interdit_cap_deg`, cap)}
       AND x.cree_le > ${depuis}::timestamptz
  `)) as { n: number }[];
  return Number(lignes[0]?.n ?? 0);
}

const tronconWkt = (t: PointSens[]) => sql`ST_GeogFromText(${ligneWkt(t)})`;

export type ResultatSignalement = {
  id: string;
  confirmations: number;
  requis: number;
  rue: string | null;
  /** Rempli quand le sens interdit est actif. */
  sens: SensInterdit | null;
  /** Vrai si CE signalement vient de l'activer : c'est ce qui declenche la diffusion. */
  nouveau: boolean;
};

/**
 * Enregistre un signalement, et active le sens interdit au deuxieme utilisateur different.
 *
 * A LANCER DANS UNE TRANSACTION. Le verrou des la premiere ligne met deux signalements
 * simultanes l'un derriere l'autre : sans lui, chacun compterait un seul temoin, ou les deux
 * creeraient la meme ligne.
 */
export async function signaler(
  ex: Executer,
  s: {
    deviceId: string;
    mode: 'pieton' | 'voiture';
    lat: number;
    lon: number;
    precision: number;
    cap: number;
    inverse: boolean;
    troncon: Troncon;
  },
): Promise<ResultatSignalement> {
  await ex(sql`SELECT pg_advisory_xact_lock(27122026)`);
  /* UN MEME UTILISATEUR NE COMPTE QU'UNE FOIS : son signalement precedent du meme sens est
   * remplace. Le compte est de toute facon fait sur les appareils distincts ; ceci evite que la
   * table grossisse de doublons. */
  await ex(sql`
    DELETE FROM signalements_sens_interdit x
     WHERE x.device_id = ${s.deviceId}
       AND ST_DWithin(x.position, ${tronconWkt(s.troncon.trace)}, ${MEME_SENS_M})
       AND ${memeCap(sql`x.interdit_cap_deg`, s.troncon.cap)}
  `);
  const [ligne] = (await ex(sql`
    INSERT INTO signalements_sens_interdit
      (device_id, mode, position, precision_m, cap_deg, inverse, interdit_cap_deg, troncon, way_id, rue)
    VALUES (${s.deviceId}, ${s.mode}, ${pointSql(s)}, ${s.precision}, ${s.cap}, ${s.inverse},
            ${s.troncon.cap}, ${tronconWkt(s.troncon.trace)}, ${s.troncon.wayId}, ${s.troncon.rue})
    RETURNING id
  `)) as { id: string }[];
  const base = { id: ligne!.id, requis: CONFIRMATIONS_SENS, rue: s.troncon.rue };

  const connu = await dejaLa(ex, s, s.troncon.cap);
  if (connu?.statut === 'actif') {
    const trace = versSens(connu).trace;
    const n = Math.max(Number(connu.confirmations), await compter(ex, tronconWkt(trace), connu.cap, connu.compteDepuis));
    await ex(sql`UPDATE sens_interdits SET confirmations = ${n} WHERE id = ${connu.id}`);
    return { ...base, confirmations: n, sens: { ...versSens(connu), confirmations: n }, nouveau: false };
  }

  const trace = connu ? versSens(connu).trace : s.troncon.trace;
  const n = await compter(ex, tronconWkt(trace), connu?.cap ?? s.troncon.cap, connu?.compteDepuis ?? '-infinity');
  if (n < CONFIRMATIONS_SENS) return { ...base, confirmations: n, sens: null, nouveau: false };

  const [active] = (await ex(
    connu
      ? /* << Ou la reactiver si elle avait ete levee >>. Les reponses d'avant ne valent plus. */
        sql`UPDATE sens_interdits s SET statut = 'actif', active_le = now(), leve_le = NULL, confirmations = ${n}
             WHERE s.id = ${connu.id} RETURNING ${colonnesSens}`
      : sql`INSERT INTO sens_interdits AS s (troncon, interdit_cap_deg, way_id, rue, confirmations)
             VALUES (${tronconWkt(trace)}, ${s.troncon.cap}, ${s.troncon.wayId}, ${s.troncon.rue}, ${n})
             RETURNING ${colonnesSens}`,
  )) as LigneSens[];
  if (connu) await ex(sql`DELETE FROM sens_interdit_reponses WHERE sens_interdit_id = ${connu.id}`);
  return { ...base, confirmations: n, sens: versSens(active!), nouveau: true };
}

/** << Annuler >> et << Inverser >> ne valent que sur l'instant : ensuite, c'est « plus la ». */
const CORRECTION_MIN = 15;

/**
 * Retire son propre signalement. Rend ce qu'il etait, et le sens interdit qui tombe avec lui
 * quand il ne reste plus deux personnes pour l'affirmer.
 */
export async function annuler(
  ex: Executer,
  id: string,
  deviceId: string,
): Promise<{ avant: { lat: number; lon: number; mode: 'pieton' | 'voiture'; precision: number; cap: number }; leve: string | null } | null> {
  await ex(sql`SELECT pg_advisory_xact_lock(27122026)`);
  const [avant] = (await ex(sql`
    DELETE FROM signalements_sens_interdit x
     WHERE x.id = ${id} AND x.device_id = ${deviceId}
       AND x.cree_le > now() - make_interval(mins => ${CORRECTION_MIN})
    RETURNING ST_Y(x.position::geometry) AS lat, ST_X(x.position::geometry) AS lon, x.mode,
              x.precision_m AS precision, x.cap_deg AS cap, x.interdit_cap_deg AS interdit
  `)) as { lat: number; lon: number; mode: 'pieton' | 'voiture'; precision: number; cap: number; interdit: number }[];
  if (!avant) return null;
  const connu = await dejaLa(ex, avant, avant.interdit);
  let leve: string | null = null;
  if (connu?.statut === 'actif') {
    const reste = await compter(ex, tronconWkt(versSens(connu).trace), connu.cap, connu.compteDepuis);
    if (reste < CONFIRMATIONS_SENS) {
      /* La date de compte ne bouge pas : le signalement restant garde sa valeur. */
      await ex(sql`UPDATE sens_interdits SET statut = 'leve', leve_le = now() WHERE id = ${connu.id}`);
      leve = connu.id;
    } else {
      await ex(sql`UPDATE sens_interdits SET confirmations = ${reste} WHERE id = ${connu.id}`);
    }
  }
  return { avant, leve };
}

/** Signalements deposes par cet appareil depuis une heure. */
export async function deposesDepuisUneHeure(ex: Executer, deviceId: string): Promise<number> {
  const [l] = (await ex(sql`
    SELECT count(*)::int AS n FROM signalements_sens_interdit
     WHERE device_id = ${deviceId} AND cree_le > now() - interval '1 hour'
  `)) as { n: number }[];
  return Number(l?.n ?? 0);
}

/**
 * << Sens interdit ici : est-il toujours la ? >> Deux « Non, plus la » de deux personnes
 * differentes le levent ; « Oui » ne change rien, sinon la reponse de celui qui se ravise.
 * Rend `null` si ce sens interdit n'est plus actif.
 */
export async function repondre(
  ex: Executer,
  id: string,
  deviceId: string,
  toujoursLa: boolean,
): Promise<{ leve: boolean; sens: SensInterdit } | null> {
  await ex(sql`SELECT pg_advisory_xact_lock(27122026)`);
  const [l] = (await ex(sql`
    SELECT ${colonnesSens} FROM sens_interdits s WHERE s.id = ${id} AND s.statut = 'actif'
  `)) as LigneSens[];
  if (!l) return null;
  await ex(sql`
    INSERT INTO sens_interdit_reponses (sens_interdit_id, device_id, toujours_la)
    VALUES (${id}, ${deviceId}, ${toujoursLa})
    ON CONFLICT (sens_interdit_id, device_id) DO UPDATE SET toujours_la = EXCLUDED.toujours_la, cree_le = now()
  `);
  const [c] = (await ex(sql`
    SELECT count(*)::int AS n FROM sens_interdit_reponses WHERE sens_interdit_id = ${id} AND NOT toujours_la
  `)) as { n: number }[];
  const leve = Number(c?.n ?? 0) >= LEVEES_SENS;
  if (leve) await lever(ex, id);
  return { leve, sens: versSens(l) };
}

/** Leve un sens interdit, par deux « plus la » ou par l'administrateur. */
export async function lever(ex: Executer, id: string): Promise<SensInterdit | null> {
  const [l] = (await ex(sql`
    UPDATE sens_interdits s SET statut = 'leve', leve_le = now(), compte_depuis = now()
     WHERE s.id = ${id} AND s.statut = 'actif' RETURNING ${colonnesSens}
  `)) as LigneSens[];
  return l ? versSens(l) : null;
}

/* ------------------------------------------------------------------------- */
/* Lire : la carte, et le trajet                                              */
/* ------------------------------------------------------------------------- */

export async function actifsDansLaZone(ex: Executer, [ouest, sud, est, nord]: number[]): Promise<SensInterdit[]> {
  const lignes = (await ex(sql`
    SELECT ${colonnesSens} FROM sens_interdits s
     WHERE s.statut = 'actif'
       AND s.troncon && ST_MakeEnvelope(${ouest}::double precision, ${sud}::double precision,
                                        ${est}::double precision, ${nord}::double precision, 4326)::geography
     LIMIT 500
  `)) as LigneSens[];
  return lignes.map(versSens);
}

export async function actifsPresDuTrajet(ex: Executer, trajet: readonly PointSens[]): Promise<SensInterdit[]> {
  /* Le trace allege sert a CHERCHER, d'ou la marge ; le trace entier sert a JUGER. */
  const wkt = ligneWkt(allegerTrace(trajet));
  if (!wkt) return [];
  const lignes = (await ex(sql`
    SELECT ${colonnesSens} FROM sens_interdits s
     WHERE s.statut = 'actif' AND ST_DWithin(s.troncon, ST_GeogFromText(${wkt}), ${SUR_LE_TRONCON_M * 5})
     LIMIT 100
  `)) as LigneSens[];
  return lignes.map(versSens);
}

const trajetDe = (reponse: unknown) => traceDeLaReponse(reponse).map(([lon, lat]) => [lon, lat] as PointSens);

export type ResultatSens = { reponse: unknown; evites: string[]; ignore: boolean };

/**
 * NE PLUS ENVOYER DE VOITURE DANS LE SENS INTERDIT — paragraphe 8 du document.
 *
 *   << Calculer le trajet normalement. Regarder s'il traverse ce troncon dans le sens interdit.
 *   Si oui, recalculer en ajoutant ce troncon aux exclusions. Au plus 3 fois. >>
 *
 * ELLE PASSE APRES LES ROUTES BARREES, sans y toucher : `corps` est la derniere requete que
 * celles-ci ont acceptee, avec leurs propres exclusions, qui sont donc conservees.
 *
 * LES CRANS. Un point a l'ENTREE interdite d'abord — il laisse arriver par l'autre bout quand on
 * va dans la rue. S'il ne suffit pas, un petit carre au meme endroit, qui ferme la rue entiere.
 *
 * JAMAIS DE PANNE : base muette, moteur muet ou aucun autre chemin, le trajet recu est rendu.
 */
export async function contournerLesSensInterdits(args: {
  readonly reponse: unknown;
  readonly corps: Record<string, unknown>;
  readonly actif: boolean;
  readonly appeler: (corps: Record<string, unknown>) => Promise<unknown>;
  readonly chercher: (trajet: PointSens[]) => Promise<SensInterdit[]>;
}): Promise<ResultatSens> {
  const rien: ResultatSens = { reponse: args.reponse, evites: [], ignore: false };
  if (!args.actif) return rien;
  const exclus = new Map<string, { entree: PointSens; carre: boolean }>();
  let reponse = args.reponse;
  try {
    for (let passe = 0; ; passe++) {
      const trajet = trajetDe(reponse);
      const pris = (await args.chercher(trajet)).filter((s) => entreeDansLeSensInterdit(trajet, s.trace) !== null);
      if (pris.length === 0) {
        return { reponse: await sansAlternatifsInterdits(reponse, args.chercher), evites: [...exclus.keys()], ignore: false };
      }
      let progres = false;
      for (const s of pris) {
        const deja = exclus.get(s.id);
        const entree = entreeInterdite(s.trace);
        if (!entree || deja?.carre) continue;
        exclus.set(s.id, { entree, carre: deja !== undefined });
        progres = true;
      }
      if (passe >= MAX_PASSES || !progres) return { reponse: args.reponse, evites: [], ignore: true };
      const e = [...exclus.values()];
      const avant = args.corps as { exclude_locations?: unknown[]; exclude_polygons?: unknown[] };
      const suivante = await args.appeler({
        ...args.corps,
        exclude_locations: [
          ...(avant.exclude_locations ?? []),
          ...e.filter((x) => !x.carre).map((x) => ({ lat: x.entree[1], lon: x.entree[0] })),
        ],
        ...(avant.exclude_polygons || e.some((x) => x.carre)
          ? { exclude_polygons: [...(avant.exclude_polygons ?? []), ...e.filter((x) => x.carre).map((x) => petitPolygone(x.entree, 3))] }
          : {}),
      });
      if (!(suivante as { trip?: unknown } | null)?.trip) return { reponse: args.reponse, evites: [], ignore: true };
      reponse = suivante;
    }
  } catch {
    return rien;
  }
}

/** Un trajet alternatif propose sur la carte ne doit pas y entrer non plus : il est retire. */
async function sansAlternatifsInterdits(
  reponse: unknown,
  chercher: (trajet: PointSens[]) => Promise<SensInterdit[]>,
): Promise<unknown> {
  const autres = (reponse as { alternates?: { trip?: unknown }[] }).alternates;
  if (!autres?.length) return reponse;
  const gardes: unknown[] = [];
  for (const a of autres) {
    const trajet = trajetDe(a);
    const pris = (await chercher(trajet)).some((s) => entreeDansLeSensInterdit(trajet, s.trace) !== null);
    if (!pris) gardes.push(a);
  }
  return gardes.length === autres.length ? reponse : { ...(reponse as object), alternates: gardes };
}
