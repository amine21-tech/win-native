/**
 * LES COULEURS ET LES SYMBOLES DES AFFICHES — document « 11 corrections navigation », correction 8.
 *
 *   << Couleurs : bouchon orange, accident rouge, inondation bleu, route barree et chemin sans issue
 *   gris fonce. >> Relevees au pixel sur les maquettes, et figees : elles ne suivent pas le theme.
 */
export type RaisonAffiche = 'jam' | 'crash' | 'flood' | 'block';

export const COULEUR_AFFICHE: Record<RaisonAffiche, string> = {
  jam: '#E78019',
  crash: '#D32F2F',
  flood: '#1C5FB8',
  block: '#23282C',
};

export const SYMBOLE_AFFICHE: Record<RaisonAffiche, string> = { jam: '🚗', crash: '💥', flood: '🌊', block: '⛔' };
