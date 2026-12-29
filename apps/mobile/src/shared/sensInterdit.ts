// ---------------------------------------------------------------------------
// FICHIER RECOPIE - NE PAS MODIFIER ICI.
// La source est packages/shared/src/. Recopie par build-apk.ps1.
// ---------------------------------------------------------------------------
import { bearing, haversine } from './geo';

/**
 * LE SENS INTERDIT — document « Boutons voiture / a pied + Sens interdit », decembre 2026.
 *
 *   << Une route barree bloque la rue dans les deux sens ; un sens interdit bloque un seul
 *   sens. >>
 *
 * CE N'EST PAS UN QUATORZIEME `ReportKind`, et c'est voulu : un signalement est un POINT qui
 * expire ou se vote ; ceci est un TRONCON oriente, permanent, qui pese sur le calcul des
 * voitures. Le melanger aux autres aurait oblige chaque regle existante a le traiter a part —
 * << ne modifier le comportement de Route barree en rien >>.
 *
 * LES REGLES SONT ICI, sans base ni reseau, parce que le serveur et le telephone en ont besoin
 * tous les deux : l'un pour ne plus envoyer personne dans la rue, l'autre pour savoir si le
 * trajet en cours y passe encore.
 */

/** Longitude d'abord, comme partout sur la carte. */
export type PointSens = [number, number];

/** Utilisateurs necessaires pour activer. UN SEUL depuis le 29 decembre — document << Recalcul
 * fiable >> : << le sens interdit est actif des 1 seul signalement >>. C'etait deux. */
export const CONFIRMATIONS_SENS = 1;
/** Utilisateurs differents repondant « Non, plus la » necessaires pour lever. */
export const LEVEES_SENS = 2;
/** << Refuser si la precision GPS est superieure a 30 m >>. */
export const PRECISION_SENS_MAX_M = 30;
/** << Sur le meme troncon ou a moins de 30 m, et directions a moins de 45 degres >>. */
export const MEME_SENS_M = 30;
export const MEME_SENS_DEG = 45;
/** Distance a laquelle on demande « toujours la ? ». */
export const QUESTION_SENS_M = 150;
/** << Par exemple 10 par heure >>, par appareil. */
export const SENS_PAR_HEURE = 10;

/** Un trace a plus de douze metres du troncon est sur une autre chaussee. */
export const SUR_LE_TRONCON_M = 12;
/** Suivre le troncon sur moins que cela, c'est le traverser a un carrefour, pas l'emprunter. */
const EMPRUNTE_MIN_M = 15;

/** Un sens interdit actif, tel que le serveur le rend. */
export type SensInterdit = {
  id: string;
  /** Le troncon, ORIENTE dans le sens interdit aux voitures : l'entree interdite est `trace[0]`. */
  trace: PointSens[];
  rue: string | null;
  confirmations: number;
  activeLe: string;
};

/** Ecart entre deux directions, de 0 a 180 degres. */
export function ecartCap(a: number, b: number): number {
  return Math.abs((((a - b) % 360) + 540) % 360 - 180);
}

/** << S'il touche "Inverser", c'est cette direction + 180 degres. >> */
export function capInterdit(cap: number, inverse: boolean): number {
  return (((cap + (inverse ? 180 : 0)) % 360) + 360) % 360;
}

export function longueurM(trace: readonly PointSens[]): number {
  let l = 0;
  for (let i = 1; i < trace.length; i++) l += haversine(trace[i - 1]![1], trace[i - 1]![0], trace[i]![1], trace[i]![0]);
  return l;
}

export type ProjectionLigne = { point: PointSens; distanceM: number; avanceM: number; cap: number };

/** Projection d'un point sur une ligne : le point, sa distance, son avance, la direction locale. */
export function projeterSurLigne(
  p: PointSens,
  ligne: readonly PointSens[],
): ProjectionLigne | null {
  const kx = 111_320 * Math.cos((p[1] * Math.PI) / 180);
  const ky = 110_540;
  let meilleur: ProjectionLigne | null = null;
  let avant = 0;
  for (let i = 1; i < ligne.length; i++) {
    const a = ligne[i - 1]!;
    const b = ligne[i]!;
    const dx = (b[0] - a[0]) * kx;
    const dy = (b[1] - a[1]) * ky;
    const l = Math.hypot(dx, dy);
    if (l === 0) continue;
    const ax = (p[0] - a[0]) * kx;
    const ay = (p[1] - a[1]) * ky;
    const t = Math.max(0, Math.min(1, (ax * dx + ay * dy) / (l * l)));
    const d = Math.hypot(ax - t * dx, ay - t * dy);
    if (!meilleur || d < meilleur.distanceM) {
      meilleur = {
        point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
        distanceM: d,
        avanceM: avant + t * l,
        cap: bearing(a[1], a[0], b[1], b[0]),
      };
    }
    avant += l;
  }
  return meilleur;
}

/** Le point situe a `m` metres du debut de la ligne. */
export function pointSurLigne(ligne: readonly PointSens[], m: number): PointSens | null {
  if (ligne.length === 0) return null;
  let reste = Math.max(0, m);
  for (let i = 1; i < ligne.length; i++) {
    const a = ligne[i - 1]!;
    const b = ligne[i]!;
    const l = haversine(a[1], a[0], b[1], b[0]);
    if (l > 0 && reste <= l) return [a[0] + ((b[0] - a[0]) * reste) / l, a[1] + ((b[1] - a[1]) * reste) / l];
    reste -= l;
  }
  return ligne[ligne.length - 1]!;
}

/**
 * L'ENTREE INTERDITE, a quelques metres dans la rue : c'est le point donne a Valhalla.
 *
 * VERIFIE LE 27 DECEMBRE SUR SIX RUES a double sens : exclure ce point-la ferme le sens qui
 * entre par ici, et laisse arriver par l'autre bout quand la destination est dans la rue.
 * Exclure le milieu fermerait les deux. Le document pensait la chose impossible ; elle l'est
 * pour une rue qu'on TRAVERSE, pas pour une rue ou l'on va.
 */
export function entreeInterdite(trace: readonly PointSens[]): PointSens | null {
  return pointSurLigne(trace, Math.min(6, longueurM(trace) / 4));
}

/**
 * Ce trajet emprunte-t-il ce troncon DANS LE SENS INTERDIT ?
 *
 * Rend la distance depuis le depart du trajet ou il y entre, ou `null`. Le troncon est parcouru
 * de cinq en cinq metres : a chaque repere, le trajet doit passer a cote ET dans la meme
 * direction, a quarante-cinq degres pres. Un trajet qui le croise, le longe sur la chaussee
 * voisine ou le remonte dans le sens permis n'en remplit jamais assez.
 */
export function entreeDansLeSensInterdit(
  trajet: readonly PointSens[],
  troncon: readonly PointSens[],
): number | null {
  const longueur = longueurM(troncon);
  if (longueur === 0 || trajet.length < 2) return null;
  /* On n'examine que les morceaux du trajet voisins du troncon : un Alger-Oran a huit mille
   * points, et une rue cinq. */
  const marge = 0.0006;
  let [ouest, sud, est, nord] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of troncon) {
    ouest = Math.min(ouest, x - marge);
    est = Math.max(est, x + marge);
    sud = Math.min(sud, y - marge);
    nord = Math.max(nord, y + marge);
  }
  const voisin = (a: PointSens, b: PointSens) =>
    Math.max(a[0], b[0]) >= ouest && Math.min(a[0], b[0]) <= est && Math.max(a[1], b[1]) >= sud && Math.min(a[1], b[1]) <= nord;
  /* PRESQUE TOUJOURS, LE TRAJET NE PASSE PAS LA : on le sait en comparant des nombres, sans
   * mesurer une seule distance. */
  if (!trajet.some((b, i) => i > 0 && voisin(trajet[i - 1]!, b))) return null;
  const morceaux: { ligne: PointSens[]; depuisM: number }[] = [];
  let avance = 0;
  let courant: { ligne: PointSens[]; depuisM: number } | null = null;
  for (let i = 1; i < trajet.length; i++) {
    const a = trajet[i - 1]!;
    const b = trajet[i]!;
    if (voisin(a, b)) {
      if (!courant) {
        courant = { ligne: [a], depuisM: avance };
        morceaux.push(courant);
      }
      courant.ligne.push(b);
    } else {
      courant = null;
    }
    avance += haversine(a[1], a[0], b[1], b[0]);
  }

  const n = Math.max(2, Math.min(80, Math.ceil(longueur / 5)));
  const minimum = Math.min(EMPRUNTE_MIN_M, longueur / 2);
  for (const m of morceaux) {
    let suivis = 0;
    let entree: number | null = null;
    for (let k = 0; k < n; k++) {
      const repere = pointSurLigne(troncon, ((k + 0.5) * longueur) / n)!;
      const ici = projeterSurLigne(repere, troncon)!;
      const la = projeterMemeSens(repere, m.ligne, ici.cap);
      if (la === null) continue;
      suivis++;
      entree = entree === null ? la : Math.min(entree, la);
    }
    if (entree !== null && (suivis * longueur) / n >= minimum) return m.depuisM + entree;
  }
  return null;
}

/**
 * Avance, le long de `ligne`, de l'endroit ou elle passe a cote de `p` DANS CETTE DIRECTION.
 *
 * Chaque segment est examine, et pas seulement le plus proche : un trajet qui remonte la rue
 * dans le sens permis puis la redescend dans l'autre passe deux fois au meme point, et c'est le
 * second passage qui compte.
 */
function projeterMemeSens(p: PointSens, ligne: readonly PointSens[], cap: number): number | null {
  const kx = 111_320 * Math.cos((p[1] * Math.PI) / 180);
  let avant = 0;
  for (let i = 1; i < ligne.length; i++) {
    const a = ligne[i - 1]!;
    const b = ligne[i]!;
    const dx = (b[0] - a[0]) * kx;
    const dy = (b[1] - a[1]) * 110_540;
    const l = Math.hypot(dx, dy);
    if (l === 0) continue;
    const ax = (p[0] - a[0]) * kx;
    const ay = (p[1] - a[1]) * 110_540;
    const leLong = (ax * dx + ay * dy) / l;
    /* A COTE DU SEGMENT, PAS AU-DELA DE SON BOUT : un trajet qui tourne a dix metres de l'entree
     * n'a pas emprunte les douze metres suivants. Trois metres de jeu pour les coudes. */
    const aCote = leLong >= -3 && leLong <= l + 3;
    const ecart = Math.abs(ax * dy - ay * dx) / l;
    if (aCote && ecart <= SUR_LE_TRONCON_M && ecartCap(bearing(a[1], a[0], b[1], b[0]), cap) < MEME_SENS_DEG) {
      return avant + Math.max(0, Math.min(l, leLong));
    }
    avant += l;
  }
  return null;
}
