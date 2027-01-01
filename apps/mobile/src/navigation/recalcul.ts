/**
 * QUI A LE DROIT DE CHANGER LE TRAJET ? — document « 11 corrections navigation », correction 2.
 *
 *   << Une seule fonction decide de tout recalcul : demanderRecalcul(raison). Tous les anciens
 *   declencheurs passent par elle. Seulement 6 raisons acceptees. Toute autre demande est refusee et
 *   inscrite dans le journal. >>
 *
 * LA REGLE EST ICI, SANS REACT, SANS RESEAU : verifier-recalcul.ts y rejoue les boucles de recalculs que
 * le client a vues sur certains telephones. Le guidage (useNavigationSession) ne fait qu'obeir.
 */
export const RAISONS = ['SORTIE_RATEE', 'BLOCAGE_CONFIRME', 'BOUCHON', 'ACCIDENT', 'INONDATION', 'CHOIX_CONDUCTEUR'] as const;
export type Raison = (typeof RAISONS)[number];

/** << Apres un recalcul, aucun autre pendant 15 secondes. >> */
export const ANTI_BOUCLE_MS = 15_000;
/** << Si 2 recalculs ont lieu en moins de 60 secondes, ne plus recalculer sur la position... >> */
export const DEUX_RECALCULS_MS = 60_000;
/** << ...tant que la progression n'est pas stable (3 positions d'affilee sur le trace). >> */
export const POSITIONS_STABLES = 3;
/** Un calcul qui a ECHOUE n'a rien change a l'ecran : sans reseau, on redemande plus tot. */
export const APRES_ECHEC_MS = 6_000;

export type Issue = 'accepte' | 'refuse_raison' | 'refuse_en_cours' | 'refuse_delai' | 'refuse_boucle';

export type Garde = {
  /** Debut du calcul en cours, ou `null`. */
  enCours: number | null;
  dernierMs: number;
  echecMs: number;
  /** Les recalculs reussis de la derniere minute. */
  recents: readonly number[];
  /** Deux recalculs coup sur coup : la position ne decide plus de rien avant d'etre stable. */
  bloque: boolean;
  stables: number;
};
export const GARDE_NEUVE: Garde = { enCours: null, dernierMs: -Infinity, echecMs: -Infinity, recents: [], bloque: false, stables: 0 };

const estRaison = (r: string): r is Raison => (RAISONS as readonly string[]).includes(r);

/** Que repondrait-on a cette demande ? Ne change rien : sert aussi a ne pas interroger pour rien. */
export function juger(g: Garde, raison: string, t: number): Issue {
  if (!estRaison(raison)) return 'refuse_raison';
  /* LE CONDUCTEUR A CHOISI : ni delai, ni boucle, ni calcul en cours ne passent avant lui. */
  if (raison === 'CHOIX_CONDUCTEUR') return 'accepte';
  if (g.enCours !== null) return 'refuse_en_cours';
  if (t - g.dernierMs < ANTI_BOUCLE_MS || t - g.echecMs < APRES_ECHEC_MS) return 'refuse_delai';
  /* La minute ecoulee rend aussi la main : un conducteur qui ne revient jamais sur le trace ne doit pas
   * rester devant un trajet mort. */
  if (raison === 'SORTIE_RATEE' && g.bloque && g.recents.some((x) => t - x < DEUX_RECALCULS_MS)) return 'refuse_boucle';
  return 'accepte';
}

export const commencer = (g: Garde, t: number): Garde => ({ ...g, enCours: t });

/** Le calcul est revenu. Un echec ne compte pas comme un recalcul : le trajet n'a pas bouge. */
export function terminer(g: Garde, reussi: boolean, t: number): Garde {
  if (!reussi) return { ...g, enCours: null, echecMs: t };
  const recents = [...g.recents.filter((x) => t - x < DEUX_RECALCULS_MS), t];
  return { enCours: null, dernierMs: t, echecMs: -Infinity, recents, bloque: recents.length >= 2, stables: 0 };
}

/** Une position de plus : sur le trace, ou non. Trois d'affilee rendent la main a la position. */
export function positionVue(g: Garde, surLeTrace: boolean): Garde {
  if (!g.bloque) return g;
  const stables = surLeTrace ? g.stables + 1 : 0;
  return stables >= POSITIONS_STABLES ? { ...g, bloque: false, stables: 0, recents: [] } : { ...g, stables };
}

/* ------------------------------------------------------------------------- */
/* Le journal                                                                 */
/* ------------------------------------------------------------------------- */

/** << Date et heure, raison, position, distance au trace, precision GPS, vitesse, progression, duree
 * du calcul, modele du telephone, version de l'application, type de reseau. >> */
export type Ligne = {
  le: string;
  raison: string;
  issue: Issue;
  lat: number;
  lon: number;
  distanceM: number | null;
  precisionM: number | null;
  vitesseKmh: number | null;
  progressionM: number | null;
  calculMs: number | null;
  /** Combien de fois de suite la meme demande a ete refusee. */
  fois: number;
};
export const LIGNES_MAX = 300;
const MEME_REFUS_MS = 15_000;

/**
 * UNE LIGNE PAR DEMANDE, mais pas une par seconde : hors du trace pendant les quinze secondes de
 * l'anti-boucle, chaque position redemande la meme chose. La ligne compte alors les fois.
 */
export function inscrire(journal: readonly Ligne[], ligne: Ligne): Ligne[] {
  const d = journal[journal.length - 1];
  if (
    d &&
    ligne.issue !== 'accepte' &&
    d.issue === ligne.issue &&
    d.raison === ligne.raison &&
    Date.parse(ligne.le) - Date.parse(d.le) < MEME_REFUS_MS
  ) {
    return [...journal.slice(0, -1), { ...d, fois: d.fois + 1 }];
  }
  return [...journal, ligne].slice(-LIGNES_MAX);
}
