import { MMKV } from 'react-native-mmkv';

/**
 * Stockage local, successeur des onze cles localStorage de la version web
 * (win_uid, win_favs, win_hist, win_alerts, win_myContrib, win_absent_votes,
 * win_dz_unlocked, win_tn_unlocked, winConsentAccepted, winConsentDate,
 * win_install_dismissed).
 *
 * MMKV est synchrone : un favori se lit sans await, donc sans clignotement a
 * l'ouverture de l'ecran.
 */
export const storage = new MMKV({ id: 'win' });

export const StorageKeys = {
  deviceId: 'deviceId',
  deviceToken: 'deviceToken',
  adminToken: 'adminToken',
  language: 'language',
  consentAcceptedAt: 'consentAcceptedAt',
  /** Le texte accepte : il a change avec le journal de trajet, et se relit donc une fois. */
  consentVersion: 'consentVersion',
  /** Affiches deja montrees : << au plus une notification par signalement et par conducteur >>. */
  affichesVues: 'affichesVues',
  /** Le guidage en cours, pour le reprendre si Android a ferme l'application. */
  guidageEnCours: 'guidageEnCours',
  favorites: 'favorites',
  history: 'history',
  voiceEnabled: 'voiceEnabled',
  /** Identifiant de la voix de synthese choisie a la main, absent = meilleure disponible. */
  voiceId: 'voiceId',
  unlockedCountries: 'unlockedCountries',
  /** Preferences d'itineraire : peages, pistes, grands axes. */
  routePrefs: 'routePrefs',
  /** Droit d'enregistrer des lieux, retenu pour que l'interface soit juste hors ligne. */
  contributor: 'contributor',
  /** Alertes de proximite aux signalements : « NON, garder » / « OUI, desactiver » (point 17). */
  approachAlerts: 'approachAlerts',
  /** Derniere reponse connue de /alertes-officielles, pour les ouvertures hors ligne. */
  alertesOfficielles: 'alertesOfficielles',
} as const;

export function readJson<T>(key: string, fallback: T): T {
  const raw = storage.getString(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  storage.set(key, JSON.stringify(value));
}
