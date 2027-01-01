import { formatDistance, formatDuration } from '../shared/geo';

/** Un pas assez large pour que la notification ne se reecrive pas a chaque metre. */
export function distanceArrondie(m: number): number {
  const pas = m >= 1_000 ? 100 : m >= 300 ? 50 : 10;
  return Math.max(0, Math.round(m / pas) * pas);
}

/** Ce que montre la notification : la prochaine direction, puis l'arrivee et le prochain signalement. */
export function texteNotification(p: {
  fleche: string;
  distanceM: number;
  consigne: string;
  resteM: number;
  resteS: number;
  maintenant: Date;
  /** « Arrivee ». */
  motArrivee: string;
  /** « 🚗 Bouchon », et sa distance devant nous. */
  signalement: { texte: string; distanceM: number } | null;
}): { title: string; body: string } {
  const a = new Date(p.maintenant.getTime() + p.resteS * 1000);
  const arrivee = `${String(a.getHours()).padStart(2, '0')}:${String(a.getMinutes()).padStart(2, '0')}`;
  const lignes = [`${p.motArrivee} ${arrivee} · ${formatDuration(p.resteS)} · ${formatDistance(distanceArrondie(p.resteM))}`];
  if (p.signalement) lignes.push(`${p.signalement.texte} · ${formatDistance(distanceArrondie(p.signalement.distanceM))}`);
  return { title: `${p.fleche} ${formatDistance(distanceArrondie(p.distanceM))} · ${p.consigne}`, body: lignes.join('\n') };
}

/**
 * UN GUIDAGE VU VIVANT IL Y A MOINS DE TRENTE MINUTES REPREND DE LUI-MEME quand Android a ferme
 * l'application entre-temps ; plus vieux, c'est un autre voyage. Voir repriseNav.ts.
 */
export const REPRISE_MAX_MS = 30 * 60_000;
export const aReprendre = (vuLe: number, maintenant: number): boolean =>
  maintenant - vuLe >= 0 && maintenant - vuLe <= REPRISE_MAX_MS;
