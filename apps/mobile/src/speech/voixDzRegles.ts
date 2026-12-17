import type { CleVoix } from './voixKabRegles';

/**
 * ================================================================================
 * LA REGLE DE LA VOIX DERIJA : QUELLES PHRASES SONT ENREGISTREES, ET CE QU'ON EN FAIT
 * ================================================================================
 *
 * CE FICHIER N'IMPORTE NI react-native NI AUCUN `require` D'IMAGE OU DE SON, et ce n'est pas un
 * hasard de rangement : c'est ce qui permet au verificateur de l'eprouver avec `npx tsx`, sans
 * telephone et sans empaqueteur. La table des `require` vit a cote, dans voixDz.ts, ou elle ne
 * peut plus rien decider.
 *
 * LA MEME SEPARATION QU'EN TAMAZIGHT, pour la meme raison : un verificateur qui chargerait la
 * table tomberait sur un fichier .wav que Node ne sait pas lire, et s'arreterait avant d'avoir
 * rien prouve.
 *
 * ================================================================================
 * QUATRE-VINGTS SUR QUATRE-VINGT-DOUZE
 * ================================================================================
 *
 * Le locuteur a livre quatre-vingts prises le 7 decembre. Les douze qui restent — deux paliers
 * de distance et dix signalements — sont NOMMEES ci-dessous plutot que simplement absentes, et
 * c'est tout l'interet : une cle oubliee par erreur se distingue alors d'une cle qu'on sait
 * manquante. Le verificateur refuse qu'une cle soit dans l'une sans etre dans l'autre.
 */
export const CLES_DERIJA = [
  'accident', 'aeroport', 'approcheDestination', 'arretBus',
  'arrivee', 'aucunItineraire', 'banque', 'barrage',
  'bienvenue', 'bretelleDroite', 'bretelleGauche', 'd100m',
  'd10km', 'd1km', 'd200m', 'd2km',
  'd300m', 'd400m', 'd500m', 'd50m',
  'd5km', 'd600m', 'd700m', 'd800m',
  'demiTour', 'destinationDroite', 'destinationGauche', 'destinationToutDroit',
  'dosDane', 'gpsFaible', 'gpsPerdu', 'gpsRetrouve',
  'hopital', 'horsLigne', 'hotel', 'incendie',
  'inondation', 'internetPerdu', 'itineraireRecalcule', 'mosquee',
  'navigationDemarree', 'nouvelItineraire', 'objet', 'parking',
  'pharmacie', 'police', 'pont', 'protectionCivile',
  'radar', 'ralentissez', 'recalculEnCours', 'repriseItineraire',
  'restaurant', 'resterDroite', 'resterGauche', 'rondPoint',
  'routeBloquee', 'sortie1', 'sortie2', 'sortie3',
  'sortie4', 'sortieAutoroute', 'sortieManquee', 'stationService',
  'supermarche', 'tournerDroite', 'tournerFranchementDroite', 'tournerFranchementGauche',
  'tournerGauche', 'toutDroit', 'travaux', 'tunnelEntree',
  'tunnelSortie', 'virageDangereux', 'zoneScolaire',
] as const;

/**
 * Les douze phrases QU'ON SAIT ne pas avoir, listees pour le locuteur dans
 * docs/voix-derija-phrases-manquantes.pdf.
 *
 * ELLES NE SONT PLUS DITES DU TOUT depuis le 8 decembre. La veille, la synthese arabe prenait
 * le relais — Android sait lire l'arabe, et se taire semblait couter plus cher que parler une
 * langue moins familiere. Le client a entendu le melange au volant et tranche l'inverse, comme
 * il l'avait fait pour le tamazight le 7 novembre : une voix humaine qui devient robot en cours
 * de route s'entend comme un defaut de l'application. Voir la branche derija de voice.ts.
 */
export const CLES_DERIJA_MANQUANTES = [
  'adresseIntrouvable', 'attention', 'bouchon', 'bretelle',
  'ditesDestination', 'ferryEntree', 'ferrySortie', 'insertion',
  'navigationArretee', 'plusieursResultats', 'ralentir', 'recherche',
  'routeBloqueeRecalcul', 'serrerDroite', 'serrerGauche', 'trou',
  'vousVoulezDire',
] as const;

/**
 * Toutes ces cles ont-elles un enregistrement derija ?
 *
 * C'EST LA QUESTION QUI DECIDE DE TOUT : clips ou synthese. Une annonce n'est jouee en derija
 * que si CHACUN de ses morceaux existe. << Dans sept cents metres, tournez a droite >> compte
 * deux morceaux ; `d700m` manque, donc la phrase entiere passe a la synthese, plutot que de
 * coller une voix de robot a une voix humaine au milieu d'une phrase. La jointure s'entend, et
 * ce qu'on entend d'abord c'est le defaut, pas la consigne.
 *
 * UNE LISTE VIDE REND `false` : rien a jouer n'est pas un enregistrement complet, et laisser
 * passer le cas ferait jouer le silence a la place d'une annonce.
 */
const ENREGISTREES: ReadonlySet<string> = new Set(CLES_DERIJA);

export function clipsComplets(cles: readonly CleVoix[]): boolean {
  return cles.length > 0 && cles.every((c) => ENREGISTREES.has(c));
}

/**
 * ================================================================================
 * << ON VA LES UTILISER COMME CA DIRECTEMENT >> — 17 DECEMBRE
 * ================================================================================
 *
 * Le client a tranche apres avoir lu le diagnostic : les signalisations doivent parler
 * MAINTENANT, sans attendre `attention.wav`. L'annonce perd son mot d'ouverture et garde tout
 * le reste — << dans trois cents metres, barrage >> au lieu du silence.
 *
 * CE N'EST PAS UN RENONCEMENT A LA REGLE DU 8 DECEMBRE. Ce qui etait interdit ce jour-la, c'est
 * qu'une voix humaine devienne robot en cours de phrase ; ici la locutrice dit chaque morceau
 * d'un bout a l'autre et aucune synthese ne vient boucher le trou. On ne remplace pas le mot
 * manquant : on dit ce qui existe.
 *
 * LA CRAINTE DU 7 NOVEMBRE RESTE HONOREE, ET C'EST ELLE QUI FIXE LA LIMITE. << Attention >>
 * ouvrait l'annonce pour que le clip du type n'arrive pas seul et ne se confonde pas avec le nom
 * d'un lieu qu'on cherche — c'est le meme mot enregistre deux fois dans deux contextes. On ne le
 * retire donc QUE s'il reste au moins deux morceaux derriere lui : une distance, puis le type.
 * << Dans trois cents metres, barrage >> ne ressemble a aucun resultat de recherche ; << barrage >>
 * tout seul, si. Une annonce privee de sa distance se tait comme avant.
 *
 * ELLE SE REPARE TOUTE SEULE. Le jour ou `attention` passe de CLES_DERIJA_MANQUANTES a
 * CLES_DERIJA, le premier test rend vrai et la phrase entiere revient, sans qu'on retouche ni ce
 * fichier ni voice.ts. Il n'y a rien a se rappeler de defaire.
 */
export const OUVERTURE_FACULTATIVE: CleVoix = 'attention';
export const MORCEAUX_MIN_SANS_OUVERTURE = 2;

export function clipsAJouer(cles: readonly CleVoix[]): CleVoix[] | null {
  if (clipsComplets(cles)) return [...cles];
  if (cles[0] !== OUVERTURE_FACULTATIVE) return null;
  const reste = cles.slice(1);
  if (reste.length < MORCEAUX_MIN_SANS_OUVERTURE) return null;
  return clipsComplets(reste) ? reste : null;
}

