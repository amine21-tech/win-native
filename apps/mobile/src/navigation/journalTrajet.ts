import Constants from 'expo-constants';
import * as Network from 'expo-network';
import { Platform } from 'react-native';
import { api, ApiError } from '../api/client';
import { readJson, storage, writeJson } from '../store/storage';
import { inscrire, type Ligne } from './recalcul';

/**
 * LE JOURNAL DE TRAJET — document « 11 corrections navigation », 2.3.
 *
 *   << Conserver ce journal sur le telephone et l'envoyer au serveur OVH a la fin du trajet, pour
 *   comparer deux telephones dans la meme voiture. >>
 *
 * IL NE CONTIENT QUE LES DEMANDES DE RECALCUL, jamais le trajet lui-meme ni la destination. Il part sans
 * nom ni numero de telephone ; le texte de consentement le dit.
 */
const CLE = 'journalTrajet';
const CLE_ATTENTE = 'journalTrajetAttente';
/** Trajets non envoyes gardes au plus : un telephone sans reseau n'accumule pas sans fin. */
const ATTENTE_MAX = 5;

type Envoi = { trajet: string; modele: string; systeme: string; version: string; reseau: string; lignes: Ligne[] };

export const noter = (ligne: Ligne): void => writeJson(CLE, inscrire(readJson<Ligne[]>(CLE, []), ligne));

/** La duree n'est connue qu'au retour du calcul : on complete la derniere demande acceptee. */
export function noterDuree(le: string, calculMs: number): void {
  writeJson(
    CLE,
    readJson<Ligne[]>(CLE, []).map((l) => (l.le === le ? { ...l, calculMs } : l)),
  );
}

const modele = (): string => {
  const c = Platform.constants as { Brand?: string; Model?: string };
  return [c.Brand, c.Model].filter(Boolean).join(' ') || 'inconnu';
};

let envoiEnCours = false;

/** A la fin du trajet, et au demarrage du suivant pour ce qui n'avait pas pu partir. Ne leve jamais. */
export async function envoyerJournal(): Promise<void> {
  const lignes = readJson<Ligne[]>(CLE, []);
  let attente = readJson<Envoi[]>(CLE_ATTENTE, []);
  if (lignes.length > 0) {
    const reseau = await Network.getNetworkStateAsync()
      .then((r) => String(r.type ?? 'INCONNU'))
      .catch(() => 'INCONNU');
    attente = [
      ...attente,
      {
        trajet: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
        modele: modele(),
        systeme: `${Platform.OS} ${Platform.Version}`,
        version: Constants.expoConfig?.version ?? '?',
        reseau,
        lignes,
      },
    ].slice(-ATTENTE_MAX);
    writeJson(CLE_ATTENTE, attente);
    storage.delete(CLE);
  }
  if (envoiEnCours || attente.length === 0) return;
  envoiEnCours = true;
  try {
    for (const envoi of attente) {
      try {
        await api('/journal-trajet', { method: 'POST', body: envoi });
      } catch (e) {
        /* Serveur pas encore a jour (404) ou pas de reseau : on le garde. Un journal que le serveur
         * REFUSE ne passera jamais : on le jette plutot que de le renvoyer a chaque trajet. */
        if (!(e instanceof ApiError) || e.status === 0 || e.status === 404 || e.status === 429 || e.status >= 500) return;
      }
      writeJson(CLE_ATTENTE, readJson<Envoi[]>(CLE_ATTENTE, []).filter((x) => x.trajet !== envoi.trajet));
    }
  } finally {
    envoiEnCours = false;
  }
}
