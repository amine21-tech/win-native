import {
  DIST_COMMERCE_M,
  haversine,
  NB_COMMERCES_MIN,
  projeterSurLigne,
  SEUIL_DOUTEUX_M,
  type PointSens,
  type Surface,
} from '@win/shared';
import { decoderPolyline6 } from './blocagesTrace.js';
import { tuileDe, type Environnement } from './tuilesOsm.js';

/** Interrupteur de retour en arriere : seul un `0` explicite eteint. */
export function surfaceActive(env: NodeJS.ProcessEnv = process.env): boolean {
  return env['WIN_SURFACE_ON'] !== '0';
}

/** Marge autour de la route pour choisir les tuiles : le centre du village peut etre a cote. */
const MARGE_TUILES_M = 500;
/** << Pour un troncon court, compter les commerces sur la route continue. >> */
const ROUTE_CONTINUE_M = 300;
/** Deux morceaux douteux separes de moins que cela n'en font qu'un, a l'oreille comme a l'oeil. */
const RECOLLER_M = 80;
/** Au-dela, on renonce : autant de tuiles pour un seul trajet n'est plus une verification. */
const TUILES_MAX = 150;

/** Ce que Valhalla sait de chaque troncon du trajet. */
export type Arete = {
  names?: string[];
  road_class?: string;
  use?: string;
  unpaved?: boolean;
  /** Densite du reseau de rues autour, de 0 a 15, calculee par Valhalla. */
  density?: number;
  length: number;
  begin_shape_index: number;
  end_shape_index: number;
};

/**
 * CETTE ROUTE A-T-ELLE UN NUMERO ? << Les autoroutes, RN, CW ont une reference ; les chemins de
 * terre n'en ont pas. >> Valhalla range la reference parmi les noms : « N 12 », « CW 5 », « A1 »,
 * « RN24 », « W 128 », et les memes en arabe. Des capitales seulement avant le chiffre, sans quoi
 * « Rue 12 » ou « Rue du 1er Novembre » passerait pour une nationale.
 */
export function estNumerotee(noms: readonly string[] | undefined): boolean {
  return (noms ?? []).some((n) => /^\s*[\p{Lu}\p{Lo}]{1,3}[\s.-]?[\p{Lu}\p{Lo}]{0,2}[\s.-]?\d{1,4}\s?[\p{Lu}\p{Lo}]{0,2}\s*$/u.test(n));
}

/** << Autoroutes et nationales jamais douteuses >> : les nationales algeriennes sont `trunk` ou `primary`. */
const GRANDES = new Set(['motorway', 'trunk', 'primary']);
/** Une bretelle, un rond-point, un bac ne sont pas des chemins. */
const USAGES_ROUTE = new Set(['road', 'track', 'service_road', 'other', 'residential', 'living_street', 'driveway', 'alley']);

/**
 * A PARTIR D'ICI, C'EST UNE VILLE. Les zones baties manquent sur la carte d'Algerie, et le centre
 * d'une ville ne dit rien de ses faubourgs ; le nombre de rues autour, si. Mesure du 29 decembre sur
 * quarante-quatre trajets : les troncons marques a tort en ville — Oran, Blida, Boumerdes,
 * Constantine — avaient une densite de 5 a 15 ; ceux de campagne, de 0 a 3.
 */
const DENSITE_VILLE = 5;

type Avis = 'sure' | 'piste' | 'a_regarder';

export function avisSurArete(a: Arete): Avis {
  /* << Si une categorie OSM indique clairement une piste ou un revetement non goudronne, le troncon
   * est douteux meme s'il est borde de batiments. >> */
  if (a.use === 'track' || a.unpaved === true) return 'piste';
  if (GRANDES.has(a.road_class ?? '') || estNumerotee(a.names)) return 'sure';
  /* << En ville, la regle ne s'applique pas du tout. >> */
  if ((a.density ?? 0) >= DENSITE_VILLE) return 'sure';
  return USAGES_ROUTE.has(a.use ?? 'road') ? 'a_regarder' : 'sure';
}

const M_LAT = 110_540;
const mLon = (lat: number) => 111_320 * Math.cos((lat * Math.PI) / 180);

function dansLePolygone(p: PointSens, anneau: readonly PointSens[]): boolean {
  let dedans = false;
  for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
    const [xi, yi] = anneau[i]!;
    const [xj, yj] = anneau[j]!;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

/** << Hors agglomeration : le troncon n'est dans aucune zone batie, ville ou village. >> */
export function enAgglomeration(route: readonly PointSens[], env: Environnement): boolean {
  const milieu = route[Math.floor(route.length / 2)]!;
  return (
    env.bourgs.some((b) => haversine(b.ou[1], b.ou[0], milieu[1], milieu[0]) <= b.rayonM) ||
    env.habite.some((z) => dansLePolygone(milieu, z))
  );
}

/** Combien de commerces et de lieux de service au bord de cette route ? */
export function commercesAuBord(route: readonly PointSens[], env: Environnement): number {
  const lat = route[0]![1];
  const [dx, dy] = [DIST_COMMERCE_M / mLon(lat), DIST_COMMERCE_M / M_LAT];
  const xs = route.map((p) => p[0]);
  const ys = route.map((p) => p[1]);
  const [o, e, s, n] = [Math.min(...xs) - dx, Math.max(...xs) + dx, Math.min(...ys) - dy, Math.max(...ys) + dy];
  /* Une tuile deborde sur sa voisine : le meme commerce peut etre lu deux fois. */
  const vus = new Set<string>();
  for (const p of env.commerces) {
    if (p[0] < o || p[0] > e || p[1] < s || p[1] > n) continue;
    if ((projeterSurLigne(p, route)?.distanceM ?? Infinity) <= DIST_COMMERCE_M) vus.add(`${p[0].toFixed(5)},${p[1].toFixed(5)}`);
  }
  return vus.size;
}

type Examinee = { a: Arete; avis: Avis; debutM: number; finM: number; route: PointSens[] };

/**
 * LA ROUTE CONTINUE AUTOUR D'UN TRONCON COURT : ses voisins de meme nom ou de meme type, jusqu'a
 * trois cents metres. << Sinon une route bordee de commerces serait jugee vide par erreur >> — entre
 * deux ruelles, un troncon fait parfois quinze metres.
 */
export function routeContinue(toutes: readonly Examinee[], x: Examinee): PointSens[] {
  const memeRoute = (y: Examinee | undefined): y is Examinee =>
    y !== undefined &&
    y.avis === 'a_regarder' &&
    y.route.length >= 2 &&
    (x.a.names?.some((n) => y.a.names?.includes(n)) || y.a.road_class === x.a.road_class);
  const i = toutes.indexOf(x);
  let [g, d] = [i, i];
  const longueur = () => toutes[d]!.finM - toutes[g]!.debutM;
  while (longueur() < ROUTE_CONTINUE_M) {
    const avant = memeRoute(toutes[g - 1]);
    const apres = memeRoute(toutes[d + 1]);
    if (!avant && !apres) break;
    if (avant) g--;
    if (apres && longueur() < ROUTE_CONTINUE_M) d++;
  }
  return toutes.slice(g, d + 1).flatMap((y) => y.route);
}

/** Valhalla refuse de relire plus de deux cents kilometres d'un coup, dans son reglage d'usine. */
const MORCEAU_MAX_M = 150_000;

/**
 * Les troncons d'un trajet, demandes en une fois puis, si le moteur refuse la longueur, par
 * morceaux. `demander` recoit soit la polyline entiere, soit une liste de points.
 */
export async function aretesDuTrajet(
  forme: string,
  demander: (corps: Record<string, unknown>) => Promise<Arete[] | null>,
): Promise<Arete[] | null> {
  const entier = await demander({ encoded_polyline: forme });
  if (entier) return entier;
  const points = decoderPolyline6(forme);
  const coupes = [0];
  let l = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    l += Math.hypot((b[0] - a[0]) * mLon(a[1]), (b[1] - a[1]) * M_LAT);
    if (l >= MORCEAU_MAX_M) {
      coupes.push(i);
      l = 0;
    }
  }
  if (coupes.length === 1) return null;
  if (coupes[coupes.length - 1] !== points.length - 1) coupes.push(points.length - 1);
  const tout: Arete[] = [];
  for (let k = 1; k < coupes.length; k++) {
    const [d, f] = [coupes[k - 1]!, coupes[k]!];
    const morceau = await demander({ shape: points.slice(d, f + 1).map(([lon, lat]) => ({ lat, lon })) });
    if (!morceau) return null;
    for (const a of morceau) tout.push({ ...a, begin_shape_index: a.begin_shape_index + d, end_shape_index: a.end_shape_index + d });
  }
  return tout;
}

/**
 * La partie douteuse d'un trajet, ou `null` si l'on n'a pas pu le savoir.
 *
 * `null` N'EST PAS << TOUT VA BIEN >> : c'est l'absence de reponse, et l'appelant n'affiche alors
 * rien. Un avertissement invente parce qu'une tuile manquait ferait douter de tous les autres.
 */
export async function mesurerSurface(args: {
  /** Le trajet, en polyline a six decimales. */
  forme: string;
  /** Valhalla `/trace_attributes`. */
  aretes: (forme: string) => Promise<Arete[] | null>;
  tuile: (x: number, y: number) => Promise<Environnement | null>;
  /** Lieux enregistres par la communaute WIN pres de ces troncons. */
  lieuxWin: (routes: PointSens[][]) => Promise<PointSens[]>;
}): Promise<Surface | null> {
  const aretes = await args.aretes(args.forme);
  if (!aretes) return null;
  const points = decoderPolyline6(args.forme).map(([x, y]) => [x, y] as PointSens);
  let avance = 0;
  const examinees = aretes.map((a) => {
    const debutM = avance;
    avance += a.length * 1000;
    return { a, avis: avisSurArete(a), debutM, finM: avance, route: points.slice(a.begin_shape_index, a.end_shape_index + 1) };
  });

  const aRegarder = examinees.filter((x) => x.avis === 'a_regarder' && x.route.length >= 2);
  /* RIEN NE PEUT DEPASSER LE SEUIL : inutile de telecharger quoi que ce soit. C'est le cas de
   * presque tous les trajets par la nationale. */
  const longueur = (l: typeof examinees) => l.reduce((s, x) => s + x.finM - x.debutM, 0);
  const pistes = examinees.filter((x) => x.avis === 'piste');
  let vides: typeof examinees = [];
  if (longueur(aRegarder) + longueur(pistes) > SEUIL_DOUTEUX_M) {
    /* La marge peut deborder sur la tuile voisine. */
    const cles = new Map<string, [number, number]>();
    for (const x of aRegarder) {
      for (const [lon, lat] of x.route) {
        const [dx, dy] = [MARGE_TUILES_M / mLon(lat), MARGE_TUILES_M / M_LAT];
        for (const p of [[lon - dx, lat - dy], [lon + dx, lat - dy], [lon - dx, lat + dy], [lon + dx, lat + dy]] as PointSens[]) {
          const t = tuileDe(p);
          cles.set(t.join('/'), t);
        }
      }
    }
    if (cles.size > TUILES_MAX) return null;
    const [lues, win] = await Promise.all([
      Promise.all([...cles.values()].map(([x, y]) => args.tuile(x, y))),
      args.lieuxWin(aRegarder.map((x) => x.route)),
    ]);
    if (lues.some((t) => t === null)) return null;
    const env: Environnement = { commerces: [...win], habite: [], bourgs: [] };
    for (const t of lues as Environnement[]) {
      for (const p of t.commerces) env.commerces.push(p);
      for (const z of t.habite) env.habite.push(z);
      for (const b of t.bourgs) env.bourgs.push(b);
    }
    vides = aRegarder.filter(
      (x) => !enAgglomeration(x.route, env) && commercesAuBord(routeContinue(examinees, x), env) < NB_COMMERCES_MIN,
    );
  }

  const troncons: [number, number][] = [];
  const douteuses = [...pistes, ...vides].sort((a, b) => a.debutM - b.debutM);
  for (const x of douteuses) {
    const dernier = troncons[troncons.length - 1];
    if (dernier && x.debutM - dernier[1] <= RECOLLER_M) dernier[1] = x.finM;
    else troncons.push([x.debutM, x.finM]);
  }
  const douteuxM = Math.round(longueur(douteuses));
  return {
    douteuxM,
    aVerifier: douteuxM > SEUIL_DOUTEUX_M,
    troncons: troncons.map(([a, b]) => [Math.round(a), Math.round(b)]),
  };
}
