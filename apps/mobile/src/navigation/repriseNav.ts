import { aReprendre } from './notificationNav';
import { readJson, storage, StorageKeys, writeJson } from '../store/storage';

/**
 * REPRENDRE LE GUIDAGE LA OU IL EN ETAIT, si Android a ferme l'application entre-temps.
 *
 * La destination est ecrite au depart et l'heure rafraichie en roulant. A la reouverture, un guidage
 * vu vivant il y a moins de trente minutes reprend de lui-meme ; plus vieux, c'est un autre voyage.
 */
export const SIGNE_DE_VIE_MS = 60_000;

export type GuidageEnCours<D> = { destination: D; mode: string; vuLe: number };

export function noterGuidage<D>(destination: D, mode: string): void {
  writeJson(StorageKeys.guidageEnCours, { destination, mode, vuLe: Date.now() } satisfies GuidageEnCours<D>);
}

export function oublierGuidage(): void {
  storage.delete(StorageKeys.guidageEnCours);
}

export function lireGuidage<D extends { lat: number; lon: number }>(): GuidageEnCours<D> | null {
  const g = readJson<GuidageEnCours<D> | null>(StorageKeys.guidageEnCours, null);
  if (!g || !Number.isFinite(g.destination?.lat) || !Number.isFinite(g.destination?.lon)) return null;
  return aReprendre(g.vuLe, Date.now()) ? g : null;
}
