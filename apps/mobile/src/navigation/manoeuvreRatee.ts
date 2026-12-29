/**
 * LA REGLE DU VIRAGE RATE EST PARTIE DANS horsTrajet.ts LE 29 DECEMBRE.
 *
 * Elle vivait ici depuis le 8 novembre : << dix metres au-dela de la manoeuvre, et hors du trace >>.
 * Un seul point GPS suffisait. Rejouee au simulateur sur des sorties SUIVIES a 100 km/h avec un
 * recepteur ordinaire, elle recalculait a tort une fois sur huit : c'est le << petit recalcul,
 * visible >> que le client demande de supprimer.
 */

/** Types Valhalla qui designent une BRETELLE ou une SORTIE : l'annonce n'est pas la meme. */
export const EST_SORTIE = new Set([17, 18, 19, 20, 21]);
