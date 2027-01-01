/**
 * A-T-ON VRAIMENT QUITTE LE TRAJET ? — document << Recalcul fiable, priorite, sorties >>, point 3.
 *
 *   << A la sortie d'une autoroute, le conducteur suit bien le trajet, mais l'application fait un
 *   petit recalcul, visible. Un recalcul ne doit avoir lieu que lorsqu'on a vraiment rate une
 *   sortie ou un embranchement. >>
 *
 * CE QUI LE PROVOQUAIT : une regle declenchait sur UN SEUL point GPS, des que la manoeuvre etait
 * depassee de dix metres et que ce point tombait a plus de vingt metres du trace. Dans la courbe
 * d'une bretelle, a 100 km/h, cela arrivait une sortie sur huit.
 *
 * TOUT EST ICI, SANS REACT : verifier-hors-trajet.ts y rejoue des centaines de sorties prises et
 * ratees, avec du bruit. C'est la seule facon de regler des seuils sans rouler.
 */
import { bearing, haversine } from '../shared/geo';

export type Trace = {
  geometry: readonly (readonly [number, number])[];
  cumulativeM: readonly number[];
  maneuvers: readonly { type: number; shapeIndex: number }[];
};
export type Mesure = {
  lat: number;
  lon: number;
  precisionM: number;
  vitesseMs: number;
  /** Cap au sol, ou `null` a l'arret : le recepteur en invente un. */
  capDeg: number | null;
  /** Heure de la mesure, en millisecondes. */
  t: number;
};

export const MIN_SEUIL_M = 20;
export const MAX_SEUIL_M = 60;
/** << Precision GPS mauvaise (plus de 50 m) : ne jamais declencher sur ce point. >> */
export const PRECISION_MAX_M = 50;
/** << N points consecutifs : 3, et 5 dans la zone d'une manoeuvre. >> */
export const POINTS_HORS = 3;
export const POINTS_HORS_ZONE = 5;
/** << Dans les 150 m autour du point de manoeuvre. >> */
export const ZONE_MANOEUVRE_M = 150;
/** << La partie devant la derniere position rattachee (environ 300 m). >> */
const FENETRE_AVANT_M = 300;
/** Un peu derriere : le bruit peut avoir rattache la position precedente trop loin. */
const FENETRE_ARRIERE_M = 20;
const CAP_OK_DEG = 45;
/** << Coupe ou frole lui-meme (a moins de 15 m) alors que la distance entre les deux passages depasse
 * 50 m. Memoriser ces zones (croisement plus ou moins 120 m). >> — document « 11 corrections », 1.3. */
const CROISEMENT_M = 15;
const ENTRE_PASSAGES_M = 50;
const ZONE_CROISEMENT_M = 120;
/** Part du chemin roule que la projection doit avoir fait pour dire que << la progression avance >>. */
const PART_AVANCE = 0.5;

/**
 * LE VRAI RATE, dans la zone. Le seuil double du document laisse jusqu'a quatre-vingt-quatre metres
 * d'ecart a 100 km/h : seul, il ferait attendre une dizaine de secondes a qui a rate sa sortie,
 * alors que le meme document en demande moins de cinq. On regarde donc aussi si l'ecart SE CREUSE :
 * quatre points de suite au-dela du seuil simple, de plus en plus loin. Le bruit du GPS va et
 * vient ; une voiture qui continue tout droit s'eloigne sans cesse.
 */
export const POINTS_RATE = 4;
const CREUSEMENT_M = 15;
const DEPASSEMENT_M = 20;
const POINTS_LENTS = 6;
const CREUSEMENT_LENT_M = 8;
const CAP_AILLEURS_DEG = 25;

/** Bretelles, sorties, fourches, insertions, dans la numerotation de Valhalla. */
const TYPES_ZONE = new Set([17, 18, 19, 20, 21, 22, 23, 24, 25, 37, 38]);
/**
 * TOUT CE QU'ON PEUT RATER : les memes, plus les virages, les demi-tours et les ronds-points, qui
 * se disent << virage manque >> depuis le 8 novembre. << Continuez tout droit >> (8) n'y est pas :
 * le depasser, c'est suivre le trajet.
 */
export const RATABLES = new Set([...TYPES_ZONE, 9, 10, 11, 12, 13, 14, 15, 16, 26, 27]);

export type Suivi = {
  /** Avance de la derniere position rattachee, en metres ; `null` avant la premiere. */
  avanceM: number | null;
  t: number;
  /** Ecarts des points hors trace, a la suite. */
  ecarts: readonly number[];
  /** Points de suite a contresens du trajet. */
  aRebours: number;
  /** Ou tombait la mesure precedente, rattachee ou non : << tant que la progression avance >>. */
  projeteM: number | null;
  tProjete: number;
};
export const SUIVI_NEUF: Suivi = { avanceM: null, t: 0, ecarts: [], aRebours: 0, projeteM: null, tProjete: 0 };
/** Distance au trace et avance de la derniere mesure : ce que le journal de trajet note. */
export type Releve = { distanceM: number; avanceM: number };

export type Verdict =
  | { etat: 'sur' }
  /** Hors du trace, mais pas encore assez longtemps pour l'affirmer. */
  | { etat: 'doute' }
  | { etat: 'hors' }
  | { etat: 'demi-tour' }
  /** << Vraiment rate >> : `manoeuvre` est son rang dans le trajet. */
  | { etat: 'rate'; manoeuvre: number };

export function seuilM(precisionM: number, vitesseMs: number, dansZone: boolean): number {
  const s = Math.min(MAX_SEUIL_M, Math.max(MIN_SEUIL_M, 2 * precisionM, 1.5 * vitesseMs));
  return dansZone ? 2 * s : s;
}

const ecartCap = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

type Projection = { avanceM: number; distanceM: number; cap: number };

function projeter(m: { lat: number; lon: number }, trace: Trace, deM: number, aM: number): Projection | null {
  const kx = 111_320 * Math.cos((m.lat * Math.PI) / 180);
  const ky = 110_540;
  let mieux: Projection | null = null;
  for (let i = 1; i < trace.geometry.length; i++) {
    const debut = trace.cumulativeM[i - 1]!;
    const fin = trace.cumulativeM[i]!;
    if (fin < deM) continue;
    if (debut > aM) break;
    const [a, b] = [trace.geometry[i - 1]!, trace.geometry[i]!];
    const dx = (b[0] - a[0]) * kx;
    const dy = (b[1] - a[1]) * ky;
    const l2 = dx * dx + dy * dy;
    if (l2 === 0) continue;
    const px = (m.lon - a[0]) * kx;
    const py = (m.lat - a[1]) * ky;
    const t = Math.max(0, Math.min(1, (px * dx + py * dy) / l2));
    const d = Math.hypot(px - t * dx, py - t * dy);
    if (!mieux || d < mieux.distanceM) {
      mieux = { distanceM: d, avanceM: debut + t * (fin - debut), cap: bearing(a[1], a[0], b[1], b[0]) };
    }
  }
  return mieux;
}

/* ------------------------------------------------------------------------- */
/* Ou le trajet se croise lui-meme                                            */
/* ------------------------------------------------------------------------- */

const croisements = new WeakMap<object, readonly (readonly [number, number])[]>();

/**
 * Les endroits ou deux morceaux du trajet sont au meme endroit sur la carte : un pont au-dessus d'une
 * bretelle, une boucle. Calcules une fois par trajet, a la premiere mesure, puis gardes.
 *
 * LA CARTE EST DECOUPEE EN CASES DE QUINZE METRES : comparer chaque point a tous les autres ferait des
 * centaines de millions d'operations sur un Alger-Oran ; ici chacun ne regarde que ses voisins.
 */
export function zonesDeCroisement(trace: Trace): readonly (readonly [number, number])[] {
  const connues = croisements.get(trace.geometry);
  if (connues) return connues;
  const ky = 110_540;
  const kx = 111_320 * Math.cos(((trace.geometry[0]?.[1] ?? 0) * Math.PI) / 180);
  const cases = new Map<string, { x: number; y: number; m: number }[]>();
  const zones: [number, number][] = [];
  const noter = (m: number) => {
    const [de, a] = [m - ZONE_CROISEMENT_M, m + ZONE_CROISEMENT_M];
    zones.push([de, a]);
  };
  for (let i = 1; i < trace.geometry.length; i++) {
    const [a, b] = [trace.geometry[i - 1]!, trace.geometry[i]!];
    const [debut, fin] = [trace.cumulativeM[i - 1]!, trace.cumulativeM[i]!];
    const n = Math.max(1, Math.ceil((fin - debut) / 10));
    for (let k = 0; k < n; k++) {
      const x = (a[0] + ((b[0] - a[0]) * k) / n) * kx;
      const y = (a[1] + ((b[1] - a[1]) * k) / n) * ky;
      const m = debut + ((fin - debut) * k) / n;
      const [cx, cy] = [Math.floor(x / CROISEMENT_M), Math.floor(y / CROISEMENT_M)];
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (const q of cases.get(`${cx + dx}/${cy + dy}`) ?? []) {
            if (m - q.m > ENTRE_PASSAGES_M && Math.hypot(x - q.x, y - q.y) < CROISEMENT_M) {
              noter(q.m);
              noter(m);
            }
          }
        }
      }
      const cle = `${cx}/${cy}`;
      const la = cases.get(cle);
      if (la) la.push({ x, y, m });
      else cases.set(cle, [{ x, y, m }]);
    }
  }
  zones.sort((u, v) => u[0] - v[0]);
  const reunies: [number, number][] = [];
  for (const z of zones) {
    const d = reunies[reunies.length - 1];
    if (d && z[0] <= d[1]) d[1] = Math.max(d[1], z[1]);
    else reunies.push(z);
  }
  croisements.set(trace.geometry, reunies);
  return reunies;
}

/**
 * Est-on autour d'une sortie, et quelle est la derniere manoeuvre depassee ? La seconde se lit sur la
 * projection du moment : la position rattachee, elle, n'avance plus des que l'on doute, et resterait
 * quelques metres AVANT le virage que l'on vient de manquer.
 */
function zone(trace: Trace, avanceM: number, projeteM: number): { dedans: boolean; passee: number | null } {
  let dedans = false;
  let passee: number | null = null;
  const devant = Math.max(avanceM, projeteM) + 5;
  trace.maneuvers.forEach((m, i) => {
    const ou = trace.cumulativeM[m.shapeIndex] ?? 0;
    if (TYPES_ZONE.has(m.type) && Math.abs(ou - avanceM) <= ZONE_MANOEUVRE_M) dedans = true;
    if (RATABLES.has(m.type) && ou <= devant && devant - ou <= 2 * ZONE_MANOEUVRE_M) passee = i;
  });
  return { dedans, passee };
}

/** Une mesure de plus. Rend le nouvel etat, et ce qu'on peut en conclure. */
export function suivre(avant: Suivi, m: Mesure, trace: Trace): { suivi: Suivi; verdict: Verdict; releve?: Releve } {
  /* GPS trop incertain : on ne decide rien, ni dans un sens ni dans l'autre. */
  if (m.precisionM > PRECISION_MAX_M) return { suivi: avant, verdict: { etat: avant.ecarts.length ? 'doute' : 'sur' } };

  const secondes = Math.max(0, Math.min(60, (m.t - avant.t) / 1000));
  const parcouru = m.vitesseMs * secondes;
  const fenetre = (avantM: number) =>
    avant.avanceM === null
      ? projeter(m, trace, 0, Infinity)
      : projeter(m, trace, avant.avanceM - FENETRE_ARRIERE_M, avant.avanceM + avantM);
  /* DEUX FENETRES, LA PLUS ETROITE D'ABORD : ce que la voiture a pu parcourir depuis la derniere
   * mesure. Une bretelle en boucle repasse a trente metres d'elle-meme moins de trois cents metres
   * plus loin ; la grande fenetre seule y faisait sauter la position, une fois sur deux au
   * simulateur. Elle ne sert que si la petite ne trouve rien — apres un tunnel, par exemple. */
  const proche = fenetre(2 * parcouru + 60);
  const p =
    proche && proche.distanceM <= Math.max(MIN_SEUIL_M, 2 * m.precisionM)
      ? proche
      : fenetre(Math.max(FENETRE_AVANT_M, 1.5 * parcouru + 100));
  if (!p) return { suivi: avant, verdict: { etat: 'sur' } };

  const releve: Releve = { distanceM: p.distanceM, avanceM: p.avanceM };
  const { dedans, passee } = zone(trace, avant.avanceM ?? p.avanceM, p.avanceM);
  const seuil = seuilM(m.precisionM, m.vitesseMs, dedans);
  const ecartDuCap = m.capDeg === null ? null : ecartCap(m.capDeg, p.cap);
  const capOk = ecartDuCap !== null && ecartDuCap < CAP_OK_DEG;

  /* DEMI-TOUR : sur le trace, mais a contresens, trois points de suite. */
  const aRebours = ecartDuCap !== null && ecartDuCap > 135 && m.vitesseMs > 1.5 && p.distanceM <= seuil ? avant.aRebours + 1 : 0;
  if (aRebours >= POINTS_HORS) return { suivi: SUIVI_NEUF, verdict: { etat: 'demi-tour' }, releve };

  const simple = Math.min(MAX_SEUIL_M, Math.max(MIN_SEUIL_M, 2 * m.precisionM));
  const surLeTrajet = p.distanceM <= seuil || (capOk && p.distanceM <= 2 * seuil);
  /* A L'ARRET, au fond d'un parking, la meme position repetee ne prouve rien : sans cela, on
   * recalculerait toutes les six secondes tant que la voiture ne bouge pas. */
  const dernier = avant.ecarts[avant.ecarts.length - 1];
  const immobile = m.vitesseMs < 1 && dernier !== undefined && Math.abs(p.distanceM - dernier) < 1;
  const ecarts = p.distanceM > simple ? (immobile ? avant.ecarts : [...avant.ecarts, p.distanceM]) : [];
  const ici = { projeteM: p.avanceM, tProjete: m.t };

  /* LE TRAJET SE CROISE ICI : << suivre seulement la progression, ne jamais declencher tant qu'elle
   * avance >>. Avancer, c'est avoir fait sur le trace une bonne part du chemin roule : qui continue
   * tout droit voit sa projection ralentir puis s'arreter, et redevient jugeable. */
  const roule = m.vitesseMs * Math.max(0, Math.min(10, (m.t - avant.tProjete) / 1000));
  if (
    avant.projeteM !== null &&
    p.distanceM <= 2 * seuil &&
    p.avanceM - avant.projeteM > 0 &&
    p.avanceM - avant.projeteM >= PART_AVANCE * roule &&
    zonesDeCroisement(trace).some(([de, a]) => p.avanceM >= de && p.avanceM <= a)
  ) {
    const avanceM = ecarts.length === 0 ? p.avanceM : (avant.avanceM ?? p.avanceM);
    return {
      suivi: { avanceM, t: ecarts.length === 0 ? m.t : avant.t, ecarts, aRebours: 0, ...ici },
      verdict: { etat: 'sur' },
      releve,
    };
  }

  if (passee !== null) {
    /* La route tourne et la voiture non : trois points suffisent alors, au lieu de quatre. */
    const combien = ecartDuCap !== null && ecartDuCap > CAP_AILLEURS_DEG ? POINTS_RATE - 1 : POINTS_RATE;
    const derniers = ecarts.slice(-combien);
    const seCreuse =
      derniers.length === combien &&
      derniers.every((e, i) => i === 0 || e > derniers[i - 1]! - 3) &&
      derniers[combien - 1]! - derniers[0]! >= CREUSEMENT_M;
    /* Deux routes qui se quittent sous un angle tres faible : l'ecart grandit lentement, mais six
     * points de suite hors du trace ne sont plus du bruit. */
    const sEternise = ecarts.length >= POINTS_LENTS && ecarts[ecarts.length - 1]! - ecarts[0]! >= CREUSEMENT_LENT_M;
    const manoeuvre = trace.maneuvers[passee];
    const point = manoeuvre && trace.geometry[manoeuvre.shapeIndex];
    if (
      point &&
      (seCreuse || sEternise) &&
      haversine(m.lat, m.lon, point[1], point[0]) >= DEPASSEMENT_M
    ) {
      return { suivi: SUIVI_NEUF, verdict: { etat: 'rate', manoeuvre: passee }, releve };
    }
  }

  if (surLeTrajet) {
    /* LA POSITION RATTACHEE N'AVANCE PAS TANT QU'ON DOUTE : sinon elle glisserait le long de la
     * branche que la voiture n'a pas prise. */
    const avanceM = ecarts.length === 0 ? p.avanceM : (avant.avanceM ?? p.avanceM);
    return { suivi: { avanceM, t: ecarts.length === 0 ? m.t : avant.t, ecarts, aRebours, ...ici }, verdict: { etat: 'sur' }, releve };
  }
  const horsSeuil = ecarts.filter((e) => e > seuil).length;
  const suivi: Suivi = { avanceM: avant.avanceM ?? p.avanceM, t: avant.t || m.t, ecarts, aRebours, ...ici };
  if (horsSeuil >= (dedans ? POINTS_HORS_ZONE : POINTS_HORS)) {
    /* Hors du trajet juste apres une manoeuvre : c'est elle qui a ete manquee. */
    return { suivi: SUIVI_NEUF, verdict: passee === null ? { etat: 'hors' } : { etat: 'rate', manoeuvre: passee }, releve };
  }
  return { suivi, verdict: { etat: 'doute' }, releve };
}

/* ------------------------------------------------------------------------- */
/* Un recalcul qui ne change rien ne se voit pas                              */
/* ------------------------------------------------------------------------- */

/** << Si les 300 premiers metres sont les memes (a 15 m pres). >> */
export const MEME_DEBUT_M = 300;
export const MEME_ECART_M = 15;

/** Le nouveau trajet commence-t-il comme l'ancien, la ou l'on se trouve ? */
export function memeDebut(nouveau: Trace, ancien: Trace): boolean {
  const total = nouveau.cumulativeM[nouveau.cumulativeM.length - 1] ?? 0;
  const jusque = Math.min(MEME_DEBUT_M, total);
  if (jusque === 0 || ancien.geometry.length < 2) return false;
  let avant = -Infinity;
  for (let i = 1; i < nouveau.geometry.length; i++) {
    const [a, b] = [nouveau.geometry[i - 1]!, nouveau.geometry[i]!];
    const [d, f] = [nouveau.cumulativeM[i - 1]!, nouveau.cumulativeM[i]!];
    if (d > jusque) break;
    /* Tous les vingt metres, et non a chaque point du trace : une ligne droite n'en a que deux. */
    const n = Math.max(1, Math.ceil((f - d) / 20));
    for (let k = 0; k <= n; k++) {
      if (d + ((f - d) * k) / n > jusque) break;
      const p = projeter({ lon: a[0] + ((b[0] - a[0]) * k) / n, lat: a[1] + ((b[1] - a[1]) * k) / n }, ancien, 0, Infinity);
      /* Meme route ET MEME SENS : le demi-tour suit aussi l'ancien trace, a l'envers. */
      if (!p || p.distanceM > MEME_ECART_M || p.avanceM < avant - 25) return false;
      avant = Math.max(avant, p.avanceM);
    }
  }
  return true;
}
