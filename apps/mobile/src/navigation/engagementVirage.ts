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

/**
 * ================================================================================
 * LE DOCUMENT DE DECEMBRE 2026 DONNE TROIS CRITERES, ET NOUS N'EN AVIONS QU'UN
 * ================================================================================
 *
 * << Engagement = le conducteur a atteint le point du virage puis s'en eloigne, OU son cap a
 * change d'au moins 35 degres au niveau du virage. Cela couvre les virages, les intersections
 * "tout droit" et les bretelles de sortie. >> Plus, dans son tableau des cas particuliers :
 * << Virage manque (le conducteur continue) : arret apres 150 m d'eloignement sans etre passe
 * au point, puis recalcul normal. >>
 *
 * CE QUI MANQUAIT, ET CE QUE CHAQUE CRITERE RATTRAPE.
 *
 * LE CAP rattrape le virage ou le GPS ne passe jamais pres du point theorique. Sur un
 * carrefour large, une bretelle, ou simplement avec quinze metres de derive en ville, la
 * distance minimale reste au-dessus du seuil et la geometrie seule ne conclut jamais. Le cap,
 * lui, ne ment pas : on a tourne ou on n'a pas tourne.
 *
 * L'ABANDON rattrape le virage manque. Sans lui, un conducteur qui passe tout droit garde ses
 * fleches jaunes clignotantes sur une manoeuvre qu'il ne prendra plus, jusqu'au recalcul.
 *
 * DEUX GARDE-FOUS, ET ILS NE SONT PAS DECORATIFS. Le cap ne compte QUE si l'on est deja entre
 * dans le rayon du point (sans quoi un virage pris deux rues plus tot ferait franchir la
 * manoeuvre) et QUE si le vehicule roule : a l'arret, le cap rendu par Android est du bruit —
 * c'est ecrit dans useLiveLocation.ts, << un telephone pose donne un cap aleatoire >>.
 */

/** « il a atteint le point du virage » — trente-cinq mètres, valeur du document de décembre. */
export const ENGAGEMENT_ATTEINT_M = 35;

/** « puis commence à s'en éloigner » — douze mètres de plus que le plus près atteint. */
export const ENGAGEMENT_ELOIGNEMENT_M = 12;

/** « son cap a changé d'au moins 35° au niveau du virage ». */
export const ENGAGEMENT_CAP_DEG = 35;

/** « arrêt après 150 m d'éloignement sans être passé au point » — le virage est manqué. */
export const ENGAGEMENT_ABANDON_M = 150;

/**
 * En deçà, le cap d'Android n'est pas une donnée.
 *
 * Valeur du document (`loc.speed > 1.5f`), et elle rejoint celle de useLiveLocation.ts : à
 * l'arrêt, un cap change de quatre-vingts degrés d'une mesure à l'autre sans que la voiture
 * ait bougé. Sans ce garde-fou, s'arrêter au feu juste avant le carrefour éteindrait les
 * flèches — c'est précisément le cas que le document veut voir continuer à clignoter.
 */
export const ENGAGEMENT_VITESSE_MIN_MPS = 1.5;

/** L'écart entre deux caps, en degrés, toujours entre 0 et 180. */
export function ecartCap(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/**
 * Ce qu'on retient d'un virage en cours d'approche.
 *
 * `index` nomme LA manoeuvre suivie : sans lui, la distance minimale d'un virage servirait a
 * juger le suivant, et le premier point du virage d'apres passerait pour un eloignement.
 */
export type EtatEngagement = {
  readonly index: number;
  readonly distMin: number;
  /**
   * Le cap tenu en APPROCHANT ce virage, et non celui du debut de la manoeuvre.
   *
   * Il est rafraichi tant qu'on est LOIN du point, puis fige des qu'on entre dans le rayon :
   * la comparaison mesure alors le virage lui-meme, et rien d'autre. Un cap releve deux
   * kilometres plus tot aurait deja tourne avec la route.
   *
   * `NaN` quand aucun cap fiable n'a ete vu avant d'entrer dans le rayon — le critere du cap
   * est alors simplement inactif pour ce virage, et les deux autres suffisent.
   */
  readonly capEntree: number;
};

export const ENGAGEMENT_NEUF: EtatEngagement = {
  index: -1,
  distMin: Number.POSITIVE_INFINITY,
  capEntree: Number.NaN,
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
  capDeg?: number | null,
): EtatEngagement {
  const loin = distanceM > ENGAGEMENT_ATTEINT_M;
  const cap = typeof capDeg === 'number' && Number.isFinite(capDeg) ? capDeg : Number.NaN;

  if (!Number.isFinite(distanceM)) {
    return precedent.index === index
      ? precedent
      : { index, distMin: Number.POSITIVE_INFINITY, capEntree: Number.NaN };
  }
  /* Nouveau virage : on repart de zero. Le cap n'est retenu que si l'on est encore loin du
     point — pris a cinq metres du carrefour, il serait deja celui du virage en cours. */
  if (precedent.index !== index) {
    return { index, distMin: distanceM, capEntree: loin ? cap : Number.NaN };
  }
  /* Tant qu'on approche, le cap d'approche est le plus recent. Une fois dans le rayon, il est
     fige : c'est la reference a laquelle on compare le virage. */
  const capEntree = loin && Number.isFinite(cap) ? cap : precedent.capEntree;
  const distMin = Math.min(precedent.distMin, distanceM);
  if (distMin === precedent.distMin && capEntree === precedent.capEntree) return precedent;
  return { index, distMin, capEntree };
}

/**
 * Le virage est-il pris ?
 *
 * Les deux conditions du document, et dans cet ordre : etre ARRIVE (la distance minimale est
 * passee sous le seuil) puis s'ELOIGNER (la distance du moment depasse ce minimum de dix
 * metres). Tant que l'une manque, on est encore dans le virage.
 */
export function virageEngage(
  etat: EtatEngagement,
  distanceM: number,
  mouvement?: { capDeg?: number | null; vitesseMps?: number | null },
): boolean {
  if (!Number.isFinite(distanceM)) return false;

  /* JAMAIS ARRIVE AU POINT : le seul denouement possible est le virage MANQUE. Cent cinquante
     metres d'eloignement, et la manoeuvre est abandonnee plutot que de clignoter indefiniment
     sur un virage que le conducteur ne prendra plus. */
  if (etat.distMin > ENGAGEMENT_ATTEINT_M) {
    if (!Number.isFinite(etat.distMin)) return false;
    return distanceM > etat.distMin + ENGAGEMENT_ABANDON_M;
  }

  /* ARRIVE PUIS ELOIGNE — le critere d'origine, inchange. */
  if (distanceM > etat.distMin + ENGAGEMENT_ELOIGNEMENT_M) return true;

  /* LE CAP A CHANGE AU NIVEAU DU VIRAGE. Deuxieme critere du document, et il ne sert que
     DANS le rayon : le `return` ci-dessus garantit qu'on y est entre. */
  if (!Number.isFinite(etat.capEntree)) return false;
  const cap = mouvement?.capDeg;
  const vitesse = mouvement?.vitesseMps;
  if (typeof cap !== 'number' || !Number.isFinite(cap)) return false;
  if (typeof vitesse !== 'number' || !(vitesse >= ENGAGEMENT_VITESSE_MIN_MPS)) return false;
  return ecartCap(etat.capEntree, cap) >= ENGAGEMENT_CAP_DEG;
}
