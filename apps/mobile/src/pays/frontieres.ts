/**
 * LA FRONTIERE, ET NON LE RECTANGLE QUI L'APPROCHE.
 *
 * Correctif « Acces Tunisie » de decembre. Le defaut tenait en une ligne, dans
 * `shared/geo.ts` :
 *
 *   if (lat > 30 && lat < 37.6 && lon > 7.5 && lon < 11.8 && ...) return 'TN';
 *
 * Annaba est a 36,90 nord et 7,77 est. Les deux intervalles la contiennent, et l'exception du
 * coin sud-ouest ne vaut qu'en dessous de 34 degres : l'application declarait donc tunisienne
 * une ville algerienne, et reclamait 200 DA pour un trajet qui ne quitte pas l'Algerie. El
 * Tarf, El Kala, Souk Ahras et Tebessa tombaient de meme. Constantine passait, non parce que
 * la regle la reconnaissait, mais parce qu'elle est assez loin a l'ouest.
 *
 * LA TUNISIE S'AVANCE VERS L'OUEST JUSQU'A ENVIRON 7,5 DEGRES, mais pas a toutes les
 * latitudes : la frontiere descend en biais, et le nord-est algerien se glisse dessous. Aucun
 * rectangle ne suit cette ligne — il la remplace par ses quatre cotes, et ce qui depasse est
 * pris a l'un des deux pays.
 *
 * CE FICHIER NE SUPPRIME PAS LE RECTANGLE : IL LE REMET A SA PLACE. Un rectangle est un
 * excellent PRE-FILTRE — quatre comparaisons ecartent d'un coup tout un continent — et une
 * mauvaise DECISION. Les boites englobantes ci-dessous servent donc a ecarter vite, jamais a
 * conclure : quand le point tombe dedans, c'est le contour qui tranche.
 */

/** Un point du contour, dans l'ordre GeoJSON : longitude d'abord, latitude ensuite. */
export type PointLonLat = [number, number];

/** Un anneau ferme : contour exterieur d'un morceau de pays, ou bord d'un trou. */
export type Anneau = PointLonLat[];

/**
 * Un morceau de pays : son contour, ses trous, et la boite qui l'englobe.
 *
 * UN PAYS EST RAREMENT D'UN SEUL TENANT. La Tunisie continentale, Djerba, les Kerkennah : le
 * meme pays, trois contours. Un test ecrit pour un seul polygone aurait declare Djerba
 * etrangere a la Tunisie — et un conducteur qui s'y rend n'aurait pas eu a payer, ce qui est
 * l'erreur inverse de celle qu'on corrige, mais une erreur quand meme.
 */
export type Morceau = {
  exterieur: Anneau;
  trous: Anneau[];
  /** [ouest, sud, est, nord] — calculee une fois au chargement, jamais a chaque appel. */
  boite: [number, number, number, number];
};

/** Les morceaux d'un pays, prets a interroger. */
export type Contour = Morceau[];

/** Boite englobante d'un anneau. */
function boiteDe(anneau: Anneau): [number, number, number, number] {
  let ouest = Infinity;
  let sud = Infinity;
  let est = -Infinity;
  let nord = -Infinity;
  for (const [lon, lat] of anneau) {
    if (lon < ouest) ouest = lon;
    if (lon > est) est = lon;
    if (lat < sud) sud = lat;
    if (lat > nord) nord = lat;
  }
  return [ouest, sud, est, nord];
}

/**
 * Prepare un contour a partir de la geometrie GeoJSON d'un pays.
 *
 * Accepte un `Polygon` comme un `MultiPolygon` : c'est la meme chose a un niveau
 * d'emboitement pres, et le fichier source peut rendre l'un ou l'autre selon le pays.
 */
export function prepareContour(geometry: {
  type: string;
  coordinates: unknown;
}): Contour {
  const groupes =
    geometry.type === 'MultiPolygon'
      ? (geometry.coordinates as Anneau[][])
      : [geometry.coordinates as Anneau[]];
  const morceaux: Contour = [];
  for (const anneaux of groupes) {
    const exterieur = anneaux[0];
    if (!exterieur || exterieur.length < 4) continue;
    morceaux.push({ exterieur, trous: anneaux.slice(1), boite: boiteDe(exterieur) });
  }
  return morceaux;
}

/**
 * Le point est-il a l'interieur de cet anneau ?
 *
 * Lancer de rayon : on tire une demi-droite horizontale vers l'est et on compte les cotes
 * franchis. Un nombre impair veut dire dedans. L'algorithme est exact pour un polygone
 * quelconque, et ne demande ni trigonometrie ni racine carree — ce qui compte, puisqu'il sera
 * appele des milliers de fois pour un seul trajet.
 */
function dansAnneau(lon: number, lat: number, anneau: Anneau): boolean {
  let dedans = false;
  for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i, i += 1) {
    const a = anneau[i];
    const b = anneau[j];
    if (!a || !b) continue;
    const [aLon, aLat] = a;
    const [bLon, bLat] = b;
    if (
      aLat > lat !== bLat > lat &&
      lon < ((bLon - aLon) * (lat - aLat)) / (bLat - aLat) + aLon
    ) {
      dedans = !dedans;
    }
  }
  return dedans;
}

/** Le point est-il dans ce morceau de pays, trous exclus ? */
function dansMorceau(lon: number, lat: number, m: Morceau): boolean {
  const [ouest, sud, est, nord] = m.boite;
  /* LE RECTANGLE SERT ICI, ET SEULEMENT ICI : ecarter vite ce qui est manifestement loin.
   *
   * CETTE LIGNE NE CHANGE AUCUNE REPONSE, ET AUCUN CONTROLE NE PEUT DONC LA DEFENDRE. Le
   * lancer de rayon qui suit ecarte les memes points, simplement en parcourant tout le
   * contour : la supprimer laisse le script entierement vert, et le test de mutation l'a
   * confirme. Ce qu'elle change est le TEMPS — quelques milliers de sommets parcourus pour
   * chacun des milliers de points d'un trajet, au moment ou le conducteur attend que la
   * navigation demarre. Elle est gardee pour cela, et pas pour la justesse. */
  if (lon < ouest || lon > est || lat < sud || lat > nord) return false;
  if (!dansAnneau(lon, lat, m.exterieur)) return false;
  for (const trou of m.trous) if (dansAnneau(lon, lat, trou)) return false;
  return true;
}

/** Le point est-il dans ce pays ? */
export function dansLePays(lon: number, lat: number, contour: Contour): boolean {
  for (const m of contour) if (dansMorceau(lon, lat, m)) return true;
  return false;
}

/**
 * Pas d'echantillonnage le long du trajet, en metres.
 *
 * Deux cents metres, comme le document l'ecrit — mais SON CODE NE LE FAIT PAS. Le programme
 * qu'il propose teste le MILIEU de chaque segment et compte le segment entier du cote ou ce
 * milieu tombe, alors que son propre commentaire annonce un echantillonnage tous les deux
 * cents metres. Sur une route de montagne, ou les segments font dix metres, les deux reviennent
 * au meme ; sur une ligne droite d'autoroute, un segment peut faire deux kilometres, et le
 * mettre en entier du cote de son milieu fait franchir ou manquer le seuil d'un kilometre a
 * lui tout seul — precisement le long de la frontiere, la ou la question se pose.
 *
 * On suit donc le commentaire du document plutot que son code : les longs segments sont
 * decoupes, les courts sont testes une fois.
 */
export const PAS_ECHANTILLON_M = 200;

/** Seuil du document : en deca, on considere que le trajet ne va pas dans ce pays. */
export const KM_MIN_DANS_LE_PAYS = 1;

/**
 * Longueur du trajet situee dans ce pays, en kilometres.
 *
 * `trace` est la geometrie du trajet, en [longitude, latitude] — l'ordre de MapLibre et de
 * GeoJSON, celui qui circule deja partout dans l'application.
 */
export function kmDansLePays(
  trace: PointLonLat[],
  contour: Contour,
  distanceM: (aLat: number, aLon: number, bLat: number, bLon: number) => number,
): number {
  if (contour.length === 0) return 0;
  let metres = 0;
  for (let i = 0; i + 1 < trace.length; i += 1) {
    const a = trace[i];
    const b = trace[i + 1];
    if (!a || !b) continue;
    const longueur = distanceM(a[1], a[0], b[1], b[0]);
    if (longueur === 0) continue;
    /* Un segment court compte pour lui-meme ; un long est decoupe en morceaux de deux cents
     * metres, chacun juge sur son propre milieu. */
    const morceaux = Math.max(1, Math.ceil(longueur / PAS_ECHANTILLON_M));
    const pas = longueur / morceaux;
    for (let k = 0; k < morceaux; k += 1) {
      const t = (k + 0.5) / morceaux;
      const lon = a[0] + (b[0] - a[0]) * t;
      const lat = a[1] + (b[1] - a[1]) * t;
      if (dansLePays(lon, lat, contour)) metres += pas;
    }
  }
  return metres / 1000;
}
