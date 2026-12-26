/**
 * LE TABLEAU DE REGLAGE DES TRACES, dans les vues ou l'on compare des trajets — document
 * « Itineraires alternatifs », decembre 2026 :
 *
 *   << Ces valeurs sont des constantes faciles a modifier (un tableau de reglage), pour les
 *   ajuster sur un vrai telephone en plein soleil. >>
 *
 * C'est donc ICI, et nulle part ailleurs, qu'on les change. Entre deux paliers la carte
 * interpole ; en dessous du premier et au-dessus du dernier, elle garde la valeur du bord.
 *
 * TROIS ESSAIS POUR EN ARRIVER LA. Les paliers de la conduite donnaient un ou deux points de
 * loin : << trop discret >>. Le document suivant demandait douze et neuf points fixes : sur une
 * route de montagne, << traces et bulles ecrasent la carte >>. Ceux-ci tiennent le milieu.
 * La conduite, elle, garde ses propres paliers : voir ROUTE_WIDTH dans app/index.tsx.
 */
export const REGLAGE_TRACES = [
  { zoom: 8, principal: 4, alternatif: 3, pointSens: 1 },
  { zoom: 10, principal: 6, alternatif: 4, pointSens: 1.5 },
  { zoom: 13, principal: 10, alternatif: 6, pointSens: 2.4 },
] as const;

/** Contour blanc << tres fin : 1 dp de chaque cote >>. */
export const CONTOUR_TRACE = 1;

/** Expression MapLibre qui suit le zoom d'apres le tableau, epaissie du contour si demande. */
export function selonZoom(quoi: 'principal' | 'alternatif' | 'pointSens', contour = 0) {
  return ['interpolate', ['linear'], ['zoom'], ...REGLAGE_TRACES.flatMap((p) => [p.zoom, p[quoi] + 2 * contour])];
}
