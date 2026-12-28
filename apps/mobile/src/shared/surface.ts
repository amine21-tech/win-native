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
 * s'ils sont plus rapides. >> S'ils sont TOUS douteux, l'ordre ne change pas : << on garde l'ordre
 * normal, sans inventer de detour >>. L'ordre du moteur est conserve dans chaque groupe.
 */
export function rangerParSurface<T extends { surface?: Surface | undefined }>(trajets: readonly T[]): T[] {
  return [...trajets.filter((t) => !t.surface?.aVerifier), ...trajets.filter((t) => t.surface?.aVerifier)];
}
