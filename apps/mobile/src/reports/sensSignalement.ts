import { bearing, haversine } from '../shared/geo';
import type { PointSens } from '../shared/sensInterdit';

/**
 * DANS QUELLE DIRECTION MARCHE CELUI QUI SIGNALE ? — << un seul appui pour signaler [...] aucune
 * question a poser >>. Toute la justesse du sens interdit tient a cette reponse.
 *
 * TROIS SOURCES, DE LA PLUS SURE A LA MOINS SURE :
 *
 *   1. l'itineraire suivi, << plus fiable que le cap GPS >>, si l'on est bien dessus ;
 *   2. les derniers pas : la ligne entre l'endroit ou l'on etait douze metres plus tot et ici ;
 *   3. le cap du GPS, qui n'existe qu'au-dela d'un pas rapide.
 *
 * LA DEUXIEME N'EST PAS DANS LE DOCUMENT, et sans elle un pieton sans itineraire n'aurait souvent
 * AUCUNE direction : le recepteur n'en donne pas en dessous de cinq kilometres a l'heure.
 *
 * `null` quand rien ne le dit : on demande alors d'avancer de quelques metres. Deviner fermerait
 * la rue dans le mauvais sens a tout le monde.
 */
export function directionSuivie(args: {
  position: { lat: number; lon: number };
  trajet: readonly PointSens[] | null;
  /** Segment du trajet ou l'on se trouve, et distance a celui-ci. */
  surTrajet: { segment: number; distanceM: number } | null;
  derniersPas: readonly { lat: number; lon: number; t: number }[];
  maintenant: number;
  capGps: number | null;
}): number | null {
  const { position: p, trajet, surTrajet } = args;
  if (trajet && surTrajet && surTrajet.distanceM <= 25) {
    const cap = capDuTrajet(trajet, surTrajet.segment);
    if (cap !== null) return cap;
  }
  for (let i = args.derniersPas.length - 1; i >= 0; i--) {
    const q = args.derniersPas[i]!;
    if (args.maintenant - q.t > 60_000) break;
    if (haversine(q.lat, q.lon, p.lat, p.lon) >= 12) return bearing(q.lat, q.lon, p.lat, p.lon);
  }
  return args.capGps;
}

/** Le segment courant, ou le suivant s'il est trop court pour avoir une direction. */
function capDuTrajet(trajet: readonly PointSens[], segment: number): number | null {
  for (let i = Math.max(0, segment); i < trajet.length - 1; i++) {
    const a = trajet[i]!;
    const b = trajet[i + 1]!;
    if (haversine(a[1], a[0], b[1], b[0]) >= 2) return bearing(a[1], a[0], b[1], b[0]);
  }
  return null;
}
