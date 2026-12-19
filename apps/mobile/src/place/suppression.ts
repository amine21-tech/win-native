import type { TFunction } from 'i18next';
import { api, ApiError } from '../api/client';

/**
 * SUPPRESSION D'UNE ADRESSE AVEC CODE A 4 CHIFFRES — point 3 du document de decembre 2026.
 *
 * Le code n'est ecrit nulle part dans l'application : on envoie ce que la personne a tape, et
 * c'est le serveur qui compare (variable DELETE_CODE, 0000 au depart). Un mauvais code ne
 * supprime rien ; cinq mauvais codes en quinze minutes bloquent les essais.
 */
export async function supprimerAdresse(placeId: string, code: string): Promise<void> {
  await api(`/places/${placeId}/mine`, { method: 'DELETE', body: { code } });
}

/**
 * Message a afficher dans la boite quand le serveur refuse le code, ou `null` si l'erreur n'a
 * rien a voir avec le code (reseau, fiche deja supprimee...) : l'appelant la traite alors comme
 * avant.
 */
export function messageErreurCode(e: unknown, t: TFunction): string | null {
  if (!(e instanceof ApiError)) return null;
  if (e.status === 429 || e.code === 'trop_d_essais') return t('place.deleteCodeBlocked');
  if (e.status === 403 && e.code === 'code_incorrect') {
    const restants = (e.details as { essaisRestants?: number } | undefined)?.essaisRestants;
    return typeof restants === 'number'
      ? t('place.deleteCodeWrong', { count: restants })
      : t('place.deleteCodeWrongShort');
  }
  return null;
}
