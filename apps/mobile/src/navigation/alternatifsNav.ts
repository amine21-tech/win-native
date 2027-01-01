import { portionDuTrace, type Point } from './comete';
import type { Route } from './routing';
import { locateOnRoute, traveledMeters } from './traceGeometrie';
import { decouper } from './troncons';

/**
 * LES TRAJETS ALTERNATIFS PENDANT LA NAVIGATION — document « 11 corrections », correction 9.
 *
 *   << Les alternatifs viennent du calcul du depart. Un trait n'est affiche que devant le conducteur :
 *   il disparait une fois depasse l'endroit ou il se separe du trajet actuel. >>
 *
 * Ils sont donc calcules UNE fois par trajet suivi, et non a chaque position : seule la distance
 * parcourue dit ensuite lesquels sont encore devant.
 */

/** << Au maximum 2 alternatifs sur la carte. >> */
export const ALTERNATIFS_MAX = 2;
/** La marge sous laquelle il est trop tard pour prendre la bifurcation. */
export const MARGE_SEPARATION_M = 30;
/** Un point du nouveau trajet plus loin que cela du passage demande : il ne suit pas l'alternatif. */
const SUR_LE_PASSAGE_M = 60;
/** La separation doit se trouver SUR le trajet suivi, et non au debut d'un alternatif perime. */
const SUR_LE_SUIVI_M = 40;
const PASTILLE_M = 160;

export type Alternatif = {
  /** Son rang, « ALTERNATIF 1 » : il ne change pas quand l'autre disparait. */
  rang: number;
  route: Route;
  /** Ou il quitte le trajet suivi, le long de celui-ci. */
  separationM: number;
  /** Le meme endroit, le long de l'alternatif. */
  separationAltM: number;
  /** Temps de plus (ou de moins) que le trajet suivi, a partir de la separation. */
  ecartS: number;
  /** Ce qu'il a en propre : la seule partie dessinee. */
  morceaux: Point[][];
  /** Ou se pose sa pastille « +4 min ». */
  pastille: Point;
  /** Par ou le nouveau calcul doit passer pour bien suivre cet alternatif. */
  passages: { lat: number; lon: number }[];
};

const total = (r: Route) => r.cumulativeM[r.cumulativeM.length - 1] ?? 0;
const ici = (r: Route, p: Point) => {
  const ou = locateOnRoute(p, r.geometry);
  return { ...ou, m: traveledMeters(r, ou) };
};

/** Temps mis depuis le depart du trajet pour arriver a `m` metres, d'apres ses manoeuvres. */
export function tempsJusqua(route: Route, m: number): number {
  let t = 0;
  for (let i = 0; i < route.maneuvers.length; i++) {
    const man = route.maneuvers[i]!;
    const fin = route.maneuvers[i + 1]?.startM ?? total(route);
    if (m >= fin) {
      t += man.durationS;
      continue;
    }
    if (m > man.startM && fin > man.startM) t += (man.durationS * (m - man.startM)) / (fin - man.startM);
    break;
  }
  return t;
}

const passage = ([lon, lat]: Point) => ({ lat, lon });

export function preparerAlternatifs(suivi: Route, candidats: readonly Route[]): Alternatif[] {
  const prets: Alternatif[] = [];
  candidats.forEach((route, i) => {
    if (route.geometry.length < 2 || suivi.geometry.length < 2) return;
    const morceaux = decouper([suivi.geometry, route.geometry]).propres(1, [0]);
    /* Apres une sortie ratee, l'alternatif commence derriere nous, sur une route qu'on ne suit plus :
     * son premier morceau n'est pas une bifurcation. On prend la premiere qui parte du trajet suivi. */
    const debut = morceaux.findIndex((m) => ici(suivi, m[0]!).distanceM <= SUR_LE_SUIVI_M);
    if (debut < 0) return;
    const propres = morceaux.slice(debut);
    const premier = propres[0]!;
    const separationM = ici(suivi, premier[0]!).m;
    const separationAltM = ici(route, premier[0]!).m;
    const finPremier = ici(route, premier[premier.length - 1]!).m;
    const longueur = Math.max(0, finPremier - separationAltM);
    const a = (m: number) => portionDuTrace(route, separationAltM, separationAltM + m).at(-1) ?? premier[0]!;
    const proche = a(Math.min(100, longueur / 3));
    const milieu = a(longueur / 2);
    prets.push({
      rang: i + 1,
      route,
      separationM,
      separationAltM,
      ecartS:
        route.durationS - tempsJusqua(route, separationAltM) - (suivi.durationS - tempsJusqua(suivi, separationM)),
      morceaux: propres,
      pastille: a(Math.min(PASTILLE_M, longueur / 2)),
      passages: [passage(proche), passage(milieu)],
    });
  });
  return prets;
}

/** Ceux dont la bifurcation est encore devant. */
export const encoreDevant = (alternatifs: readonly Alternatif[], avanceM: number): Alternatif[] =>
  alternatifs.filter((a) => a.separationM > avanceM + MARGE_SEPARATION_M).slice(0, ALTERNATIFS_MAX);

/** Le nouveau trajet suit-il vraiment l'alternatif ? Un serveur plus ancien ignore les passages. */
export const suitAlternatif = (route: Route, a: Alternatif): boolean =>
  a.passages.every((p) => locateOnRoute([p.lon, p.lat], route.geometry).distanceM <= SUR_LE_PASSAGE_M);

/**
 * L'alternatif tel qu'on le prendrait D'ICI : le trajet suivi jusqu'a la bifurcation, puis lui. C'est
 * ce que la vue d'ensemble cadre et ce que les cartes chiffrent.
 */
export function vuDIci(a: Alternatif, suivi: Route, avanceM: number, resteS: number): Route {
  const avant = portionDuTrace(suivi, avanceM, a.separationM);
  const apres = portionDuTrace(a.route, a.separationAltM, total(a.route));
  const geometry = [...avant, ...apres];
  const decalage = Math.max(0, a.separationM - avanceM) - a.separationAltM;
  const cumulativeM = [
    ...avant.map((_, i) => (avant.length > 1 ? ((a.separationM - avanceM) * i) / (avant.length - 1) : 0)),
    ...apres.map((_, i) => a.separationM - avanceM + (apres.length > 1 ? ((total(a.route) - a.separationAltM) * i) / (apres.length - 1) : 0)),
  ];
  const surface = a.route.surface && {
    ...a.route.surface,
    troncons: a.route.surface.troncons
      .filter(([, fin]) => fin > a.separationAltM)
      .map(([d, f]): [number, number] => [Math.max(0, d + decalage), f + decalage]),
  };
  return {
    ...a.route,
    geometry,
    cumulativeM,
    durationS: Math.max(0, resteS + a.ecartS),
    distanceM: Math.max(0, a.separationM - avanceM) + total(a.route) - a.separationAltM,
    ...(surface ? { surface } : {}),
  };
}
