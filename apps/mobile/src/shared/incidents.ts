// ---------------------------------------------------------------------------
// FICHIER RECOPIE - NE PAS MODIFIER ICI.
// La source est packages/shared/src/. Recopie par build-apk.ps1.
// ---------------------------------------------------------------------------
import { haversine } from './geo';
import type { PointSens } from './sensInterdit';

/**
 * BOUCHON, ACCIDENT, INONDATION — document « Recalcul + routes de terre », decembre 2026, point 1.
 *
 *   << Quand l'une d'elles se trouve sur le trajet du conducteur, WIN previent et recalcule pour
 *   l'eviter. Seulement ces 3 signalisations. >>
 *
 * LES REGLES ET LES CHIFFRES SONT ICI, sans base ni reseau : le serveur decide avec, le telephone
 * s'en sert pour ne pas l'interroger pour rien, et le verificateur les rejoue.
 */
export const KINDS_INCIDENT = ['jam', 'crash', 'flood'] as const;
export type KindIncident = (typeof KINDS_INCIDENT)[number];
export const estIncident = (kind: string): kind is KindIncident => (KINDS_INCIDENT as readonly string[]).includes(kind);

/** << Seulement s'il a ete signale par 2 utilisateurs differents. >> */
export const CONFIRMATIONS_INCIDENT = 2;
/** << A moins de 50 m du trace. >> */
export const INCIDENT_SUR_TRACE_M = 50;
/** Demi-largeur de la zone evitee : << rayon: 150 >>. */
export const ZONE_INCIDENT_M = 150;
/** Retard estime, en secondes — << constantes reglables au debut >>. */
export const RETARD_INCIDENT_S: Record<KindIncident, number> = { jam: 480, crash: 600, flood: 0 };
/** << MIN_GAIN_SEC = 180, reglable, et au moins 10 % du temps restant. >> */
export const GAIN_MIN_S = 180;
export const GAIN_MIN_PART = 0.1;
/** << Au maximum un changement automatique toutes les 2 minutes. >> */
export const ENTRE_CHANGEMENTS_MS = 120_000;
/** << En plus toutes les 30 secondes pendant la navigation. >> */
export const VERIFICATION_INCIDENTS_MS = 30_000;
/** << Visible 10 secondes. >> */
export const ANNULABLE_MS = 10_000;
/** << Tres proche (moins de 100 m) >> : on previent, faute de pouvoir detourner. */
export const INONDATION_PROCHE_M = 100;

/**
 * LE PERIMETRE — document « 11 corrections », 7.1 : << moins de 3 km devant le conducteur, sur son
 * trajet ; 5 km sur autoroute et voie rapide >>. C'est la que l'incident s'annonce, et la seulement
 * qu'un detour se cherche.
 */
export const PERIMETRE_KM = 3;
export const PERIMETRE_AUTOROUTE_KM = 5;
export const perimetreM = (surVoieRapide: boolean): number => (surVoieRapide ? PERIMETRE_AUTOROUTE_KM : PERIMETRE_KM) * 1_000;
/** << Bandeau affiche environ 8 secondes (10 secondes quand il porte le bouton Annuler). >> */
export const BANDEAU_MS = 8_000;

export type Incident = {
  id: string;
  kind: KindIncident;
  /** Le point du TRAJET le plus proche du signalement : c'est lui qu'on evite. */
  lat: number;
  lon: number;
  /** Distance depuis le debut du trajet examine. */
  avanceM: number;
  /** << Il y a 6 min. >> Absent d'un serveur plus ancien. */
  depuisMin?: number;
};

/**
 * Le retard total. DEUX SIGNALEMENTS DU MEME BOUCHON NE FONT PAS SEIZE MINUTES : a moins de trois
 * cents metres l'un de l'autre sur le trajet, c'est le meme, compte une fois. L'esquisse du
 * document les additionnait, et un bouchon tres signale aurait paru deux fois plus long.
 */
export function retardS(incidents: readonly Incident[]): number {
  let total = 0;
  for (const kind of KINDS_INCIDENT) {
    let dernier = -Infinity;
    for (const i of incidents.filter((x) => x.kind === kind).sort((a, b) => a.avanceM - b.avanceM)) {
      if (i.avanceM - dernier > 2 * ZONE_INCIDENT_M) total += RETARD_INCIDENT_S[kind];
      dernier = i.avanceM;
    }
  }
  return total;
}

/** << Le gain est l'ecart >>, et vaut-il la peine de changer de route ? */
export function jugerDetour(tempsRestantS: number, retard: number, dureeDetourS: number): { gainS: number; vaut: boolean } {
  const gainS = tempsRestantS + retard - dureeDetourS;
  return { gainS, vaut: gainS >= GAIN_MIN_S && gainS >= GAIN_MIN_PART * tempsRestantS };
}

/** Ce qu'on annonce : l'inondation d'abord, puis le premier rencontre. */
export function raisonPrincipale(incidents: readonly Incident[]): KindIncident {
  if (incidents.some((i) => i.kind === 'flood')) return 'flood';
  return [...incidents].sort((a, b) => a.avanceM - b.avanceM)[0]!.kind;
}

/** Les `m` premiers metres d'un trajet : la fenetre ou l'on cherche. */
export function debutDuTrajet(trajet: readonly PointSens[], m: number): PointSens[] {
  const garde: PointSens[] = trajet.length ? [trajet[0]!] : [];
  let l = 0;
  for (let i = 1; i < trajet.length; i++) {
    const a = trajet[i - 1]!;
    const b = trajet[i]!;
    const d = haversine(a[1], a[0], b[1], b[0]);
    if (l + d >= m) {
      const t = d === 0 ? 0 : (m - l) / d;
      garde.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      return garde;
    }
    l += d;
    garde.push(b);
  }
  return garde;
}
