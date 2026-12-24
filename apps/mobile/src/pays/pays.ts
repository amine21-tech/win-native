/* LE FICHIER, ET NON LE BARIL. `../shared` reexporte tout le module partage : l'importer tire
 * la recherche, les signalements et leurs dependances, zod compris. Les verificateurs tournent
 * sur la machine de compilation AVANT que les dependances du telephone y soient installees —
 * celui de cette regle passait ici et echouait la-bas sur « Cannot find module 'zod' ».
 * `geo.ts` n'importe rien, et c'est tout ce dont on a besoin. */
import { countryFromCoords } from '../shared/geo';
import { dansLePays, kmDansLePays, KM_MIN_DANS_LE_PAYS, type Contour, type PointLonLat } from './frontieres';

/**
 * QUI DECIDE DU PAYS D'UN LIEU — une seule fonction, et par ordre de fiabilite.
 *
 *   << Supprimer toute detection de la Tunisie par rectangle, partout dans le code (panneau,
 *   acces payant, filtres de recherche). Une seule fonction decide, utilisee partout. Meme
 *   regle pour la recherche de lieux : une adresse d'Annaba reste classee << Algerie >>. Ne
 *   pas deduire le pays d'un rectangle de coordonnees. >>
 *
 * TROIS SOURCES, ET ELLES NE SE VALENT PAS.
 *
 *   1. LE PAYS DECLARE PAR LE GEOCODEUR. Photon et Nominatim lisent OpenStreetMap, dont la
 *      frontiere algero-tunisienne est tracee au metre. Quand ce code arrive, il n'y a rien a
 *      deviner : Annaba est declaree « dz » par la source elle-meme. C'est la meilleure
 *      reponse possible, et elle etait deja sur le telephone — jetee a l'entree faute d'etre
 *      declaree dans le type de la reponse.
 *
 *   2. LE CONTOUR EMBARQUE, quand un point n'a pas de pays declare : un appui long sur la
 *      carte, la position du conducteur. Voir frontieres.ts.
 *
 *   3. LES RECTANGLES HISTORIQUES, en dernier recours seulement. Ce sont eux qui declaraient
 *      Annaba tunisienne ; ils restent la parce que rendre `null` serait pire — un lieu sans
 *      pays du tout ferait disparaitre son etiquette et sa photo — mais plus rien ne les
 *      consulte tant qu'une source plus sure repond.
 */
export type CodePays = 'DZ' | 'TN' | 'FR';

const CONNUS: readonly string[] = ['DZ', 'TN', 'FR'];

/** Le code ISO porte par un lieu, s'il est de ceux que WIN dessert. */
function codeDeclare(lieu: { countryCode?: string }): CodePays | null {
  const code = (lieu.countryCode || '').toUpperCase();
  return CONNUS.includes(code) ? (code as CodePays) : null;
}

/**
 * Pays d'un lieu issu d'une recherche, d'une fiche ou de la carte.
 *
 * `contour` est la table des contours embarques, vide tant qu'ils ne sont pas charges : la
 * fonction se comporte alors exactement comme avant pour les points sans pays declare, ce qui
 * est le repli que le document demande — << en cas de doute ou d'erreur de la verification,
 * ne pas bloquer >>.
 */
export function paysDuLieu(
  lieu: { countryCode?: string; lat: number; lon: number },
  contour?: Partial<Record<CodePays, Contour>>,
): CodePays | null {
  const declare = codeDeclare(lieu);
  if (declare) return declare;
  if (contour) {
    for (const code of CONNUS as CodePays[]) {
      const c = contour[code];
      if (c && c.length > 0 && dansLePays(lieu.lon, lieu.lat, c)) return code;
    }
  }
  return countryFromCoords(lieu.lat, lieu.lon);
}

/**
 * Faut-il demander l'abonnement Tunisie pour ce trajet ?
 *
 *   << Le panneau Tunisie (200 DA par an) ne s'affiche que si la navigation se passe
 *   reellement en Tunisie : la destination est dans la vraie Tunisie, ou une partie
 *   significative du trajet (plus de 1 km) est dans la vraie Tunisie. [...] En cas de doute ou
 *   d'erreur de la verification (polygone absent, erreur technique), ne pas bloquer : laisser
 *   naviguer. >>
 *
 * LE DOUTE PROFITE AU CONDUCTEUR, ET C'EST ECRIT DANS LA FORME MEME DE CETTE FONCTION : elle
 * ne rend `true` que sur une raison positive. Toute panne — contour absent, trace vide, erreur
 * de calcul — passe par le `catch` et rend `false`, c'est-a-dire : on laisse rouler. Un
 * conducteur bloque a tort au bord de la route est un defaut bien plus grave qu'un trajet
 * tunisien offert par accident.
 */
export function accesTunisieRequis(
  destination: { countryCode?: string; lat: number; lon: number },
  trace: PointLonLat[],
  dejaPaye: boolean,
  distanceM: (aLat: number, aLon: number, bLat: number, bLon: number) => number,
  contour?: Partial<Record<CodePays, Contour>>,
): boolean {
  if (dejaPaye) return false;
  try {
    if (paysDuLieu(destination, contour) === 'TN') return true;
    /* LE TRAJET QUI TRAVERSE SANS S'ARRETER. Sans contour embarque, cette moitie de la regle
     * ne peut pas repondre : on ne bloque pas plutot que de deviner. */
    const tn = contour?.TN;
    if (!tn || tn.length === 0 || trace.length < 2) return false;
    return kmDansLePays(trace, tn, distanceM) > KM_MIN_DANS_LE_PAYS;
  } catch {
    return false;
  }
}
