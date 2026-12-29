// ---------------------------------------------------------------------------
// FICHIER RECOPIE - NE PAS MODIFIER ICI.
// La source est packages/shared/src/. Recopie par build-apk.ps1.
// ---------------------------------------------------------------------------
/**
 * ROUTES DE TERRE — document « Recalcul + routes de terre », decembre 2026, point 2.
 *
 *   << On ne supprime aucun trajet. On change seulement l'ordre et on ajoute un avertissement. Le
 *   conducteur reste libre de le choisir. >>
 */

/** << Un trajet est "a verifier" si cette longueur depasse 300 m (constante reglable). >> */
export const SEUIL_DOUTEUX_M = 300;
/** << Seuil et distance reglables : NB_COMMERCES_MIN = 3, DIST_COMMERCE_M = 60. >> */
export const NB_COMMERCES_MIN = 3;
export const DIST_COMMERCE_M = 60;
/** << Annoncer a voix haute, une seule fois, environ 500 m avant le troncon. >> */
export const ANNONCE_DOUTEUX_M = 500;

export type Surface = {
  /** Longueur cumulee des troncons douteux. */
  douteuxM: number;
  aVerifier: boolean;
  /** Ou ils sont, en metres depuis le depart : [debut, fin]. */
  troncons: [number, number][];
};

/**
 * << Les trajets sans partie douteuse d'abord, puis les trajets "a verifier" en dernier, meme
 * s'ils sont plus rapides. >> Dans chaque groupe, << du plus rapide au plus lent >> : document
 * << Recalcul fiable >>, 29 decembre.
 *
 * L'ORDRE DU MOTEUR NE CHANGE QUE S'IL Y A UN TRAJET DOUTEUX PARMI D'AUTRES. En ville, << la regle ne
 * s'applique pas du tout >> ; et si tous sont douteux, << ordre normal, sans inventer de detour >>.
 */
export function rangerParSurface<T extends { surface?: Surface | undefined }>(
  trajets: readonly T[],
  duree: (t: T) => number,
): T[] {
  const surs = trajets.filter((t) => !t.surface?.aVerifier);
  if (surs.length === 0 || surs.length === trajets.length) return [...trajets];
  const parDuree = (l: T[]) => l.sort((a, b) => duree(a) - duree(b));
  return [...parDuree(surs), ...parDuree(trajets.filter((t) => t.surface?.aVerifier))];
}
