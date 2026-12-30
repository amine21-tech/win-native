import { millisecondesDepuisServeur } from '../shared/dates';

/**
 * << Ne rien afficher si le signalement est expire. >> — document << Notifications >>, 30 decembre.
 *
 * Un signalement SANS date de fin est permanent (radar, dos d'ane, barrage, route barree) : il reste
 * jusqu'a deux << Non, plus la >>, quel que soit son age. Une date illisible vaut une absence de
 * date : mieux vaut un symbole de trop qu'une alerte perdue.
 *
 * Rend LA MEME LISTE quand rien n'a expire : la carte ne se redessine pas pour rien.
 */
export function sansLesExpires<T extends { expiresAt?: string | null }>(liste: T[], maintenant: number): T[] {
  const encore = liste.filter((r) => {
    const fin = millisecondesDepuisServeur(r.expiresAt);
    return fin === null || fin > maintenant;
  });
  return encore.length === liste.length ? liste : encore;
}
