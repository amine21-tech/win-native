/**
 * QUAND LE VIRAGE EST-IL PRIS ? — document « Symboles et flèches », décembre 2026, point 2.2.
 *
 *   « Le conducteur s'est engagé quand il a ATTEINT le point du virage PUIS commence à s'en
 *   éloigner. »
 *
 * ================================================================================
 * LE DEFAUT QUE CE FICHIER REPARE, ET COMMENT IL A ETE TROUVE
 * ================================================================================
 *
 * LE CLIENT L'A VU AU VOLANT : << les fleches jaunes disparaissent avant le virage >>. Elles
 * devaient clignoter jusqu'a l'engagement ; elles s'eteignaient quelques metres avant.
 *
 * LE VERROU DU CLIGNOTEMENT N'Y ETAIT POUR RIEN. haloFleche.ts tient exactement la regle
 * demandee — une fois allume, il reste allume tant que la MANOEUVRE ne change pas. C'est la
 * manoeuvre qui changeait trop tot.
 *
 * `useNavigationSession` avancait l'index des la proximite du point :
 *
 *     const closeToPoint = haversine(position, next.point) < 30;
 *
 * Trente metres AVANT le virage, la manoeuvre suivante devenait la manoeuvre courante. Le
 * panneau affichait deja la direction d'apres, la grande fleche reprenait sa couleur blanche,
 * et le clignotement s'arretait — le conducteur abordait son virage sans fleche. A cinquante
 * kilometres par heure, cela fait deux secondes d'aveugle a l'instant precis ou l'on a le plus
 * besoin de voir.
 *
 * C'EST LE TROISIEME POINT DE SA LISTE DES INTERRUPTIONS A SUPPRIMER, mot pour mot : << Arret
 * trop tot, quand la distance devient petite (ex. < 20 m) alors que le virage n'est pas encore
 * pris. >> Chez nous c'etait trente.
 *
 * ================================================================================
 * POURQUOI DEUX TEMPS, ET NON UN SEUIL PLUS PETIT
 * ================================================================================
 *
 * Baisser trente a cinq aurait deplace le probleme sans le resoudre : sur un virage serre le
 * GPS ne repasse parfois jamais aussi pres du point theorique, et la manoeuvre ne serait plus
 * jamais franchie. C'est d'ailleurs pour cela que la proximite existait — elle rattrapait les
 * cas que l'avancee sur le trace ne voyait pas.
 *
 * LA REPONSE DU DOCUMENT GARDE LES DEUX QUALITES : on exige d'abord d'etre ARRIVE au point
 * (vingt-cinq metres), puis de s'en ELOIGNER (dix metres de plus que le plus pres qu'on a ete).
 * Le premier temps dit qu'on y est, le second qu'on en sort. Entre les deux, on est dans le
 * virage — et c'est la, precisement, que les fleches doivent clignoter.
 *
 * LA DISTANCE MINIMALE EST GARDEE, ET NON LA DERNIERE : un GPS qui recule d'un metre entre
 * deux mesures ne doit pas compter comme un eloignement. On ne compare qu'au plus pres qu'on
 * ait jamais ete de ce virage-ci.
 *
 * ================================================================================
 * CE FICHIER N'IMPORTE RIEN
 * ================================================================================
 *
 * Ni react, ni react-native, ni le reste de l'application : la regle se rejoue dans un
 * terminal avec une suite de distances ecrite a la main, ce qui est la seule facon d'eprouver
 * un calcul qui depend du GPS. C'est le meme montage que voixDzRegles.ts et haloFleche.ts.
 */

/** « il a atteint le point du virage » — vingt-cinq mètres, valeur du document. */
export const ENGAGEMENT_ATTEINT_M = 25;

/** « puis commence à s'en éloigner » — dix mètres de plus que le plus près atteint. */
export const ENGAGEMENT_ELOIGNEMENT_M = 10;

/**
 * Ce qu'on retient d'un virage en cours d'approche.
 *
 * `index` nomme LA manoeuvre suivie : sans lui, la distance minimale d'un virage servirait a
 * juger le suivant, et le premier point du virage d'apres passerait pour un eloignement.
 */
export type EtatEngagement = {
  readonly index: number;
  readonly distMin: number;
};

export const ENGAGEMENT_NEUF: EtatEngagement = {
  index: -1,
  distMin: Number.POSITIVE_INFINITY,
};

/**
 * La mémoire du virage, une mesure plus tard.
 *
 * Un changement de manoeuvre remet la distance minimale a l'infini : on recommence a compter
 * pour le nouveau virage, et rien de l'ancien ne deteint sur lui.
 */
export function prochainEtatEngagement(
  precedent: EtatEngagement,
  index: number,
  distanceM: number,
): EtatEngagement {
  if (!Number.isFinite(distanceM)) return precedent.index === index ? precedent : { index, distMin: Number.POSITIVE_INFINITY };
  if (precedent.index !== index) return { index, distMin: distanceM };
  return distanceM < precedent.distMin ? { index, distMin: distanceM } : precedent;
}

/**
 * Le virage est-il pris ?
 *
 * Les deux conditions du document, et dans cet ordre : etre ARRIVE (la distance minimale est
 * passee sous le seuil) puis s'ELOIGNER (la distance du moment depasse ce minimum de dix
 * metres). Tant que l'une manque, on est encore dans le virage.
 */
export function virageEngage(etat: EtatEngagement, distanceM: number): boolean {
  if (!Number.isFinite(distanceM)) return false;
  if (etat.distMin > ENGAGEMENT_ATTEINT_M) return false;
  return distanceM > etat.distMin + ENGAGEMENT_ELOIGNEMENT_M;
}
