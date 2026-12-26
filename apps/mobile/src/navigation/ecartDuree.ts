import { formatDuration } from '../shared/geo';

/**
 * L'ecart de duree entre deux trajets, tel que la carte, les bulles et le panneau l'ecrivent :
 * « +18 min », « +1 h 05 ». `null` quand il s'arrondit a zero : l'appelant dit alors « Meme
 * duree » dans sa langue.
 *
 * Il y avait trois copies de cette ligne dans l'ecran de carte, et le document en demande deux
 * de plus. Une seule fonction, pour que la bulle et la carte du bas ne se contredisent jamais.
 */
export function ecartDuree(secondes: number): string | null {
  const minutes = Math.round(secondes / 60);
  if (minutes === 0) return null;
  return `${minutes > 0 ? '+' : '-'}${formatDuration(Math.abs(minutes) * 60)}`;
}

/**
 * L'ecart sur la bulle, ou la place manque : « +7 », et l'unite se lit dans la duree d'a cote
 * (« 1 h 01 · +7 »). Au-dela d'une heure le nombre seul tromperait : « +1 h 05 ».
 */
export function ecartCourt(secondes: number): string {
  const minutes = Math.round(secondes / 60);
  if (Math.abs(minutes) >= 60) return ecartDuree(secondes)!;
  return `${minutes < 0 ? '-' : '+'}${Math.abs(minutes)}`;
}
