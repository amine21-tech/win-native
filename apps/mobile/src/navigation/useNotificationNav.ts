import { setAudioModeAsync } from 'expo-audio';
import * as Notifications from 'expo-notifications';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

/**
 * LES DIRECTIONS QUAND ON QUITTE L'APPLICATION — demande du 1er janvier : << la navigation doit
 * marcher en background, il reste a m'afficher les directions que je vais prendre >>.
 *
 * Le service de localisation garde l'application en vie et a sa propre notification, mais son texte
 * est fige : Android refuse de la reecrire depuis l'arriere-plan. Celle-ci est donc une seconde
 * notification, silencieuse, reecrite sur place a chaque changement. Un appui ramene a la carte.
 */
const IDENTIFIANT = 'guidage';
const CANAL = 'guidage';

/* Dans la demi-seconde qui suit la sortie, Android croit l'application encore a l'ecran et jette toute
 * notification sans repondant : elle n'apparaissait qu'au changement de distance suivant. */
Notifications.setNotificationHandler({
  handleNotification: async () => {
    const montrer = AppState.currentState !== 'active';
    return { shouldShowBanner: montrer, shouldShowList: montrer, shouldPlaySound: false, shouldSetBadge: false };
  },
});

const ignorer = (p: Promise<unknown>) => void p.catch(() => undefined);

/** A appeler en demarrant : Android 13 et suivants cachent toute notification non autorisee. */
export async function autoriserNotifications(nomDuCanal: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(CANAL, {
      name: nomDuCanal,
      importance: Notifications.AndroidImportance.DEFAULT,
      /* Elle se reecrit souvent : ni son, ni vibration. C'est la voix qui parle. */
      sound: null,
      enableVibrate: false,
      showBadge: false,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
    const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
    if (!granted && canAskAgain) await Notifications.requestPermissionsAsync();
  } catch {
    /* Sans notification, le guidage et la voix continuent. */
  }
}

export function useNotificationNav(actif: boolean, texte: { title: string; body: string } | null): void {
  const [arriere, setArriere] = useState(AppState.currentState === 'background');
  useEffect(() => {
    const abonnement = AppState.addEventListener('change', (etat) => setArriere(etat === 'background'));
    return () => abonnement.remove();
  }, []);

  /* Les consignes enregistrees se taisaient des qu'on quittait l'ecran. Seulement pendant le guidage :
   * le lecteur de Coran garde, lui, son comportement. */
  useEffect(() => {
    if (!actif) return;
    ignorer(setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true }));
    return () => ignorer(setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false }));
  }, [actif]);

  const montree = useRef('');
  const title = actif && arriere ? (texte?.title ?? '') : '';
  const body = actif && arriere ? (texte?.body ?? '') : '';
  useEffect(() => {
    if (title === '') {
      montree.current = '';
      ignorer(Notifications.dismissNotificationAsync(IDENTIFIANT));
      return;
    }
    const cle = `${title}\n${body}`;
    if (montree.current === cle) return;
    montree.current = cle;
    ignorer(
      Notifications.scheduleNotificationAsync({
        identifier: IDENTIFIANT,
        content: { title, body, sticky: true, autoDismiss: false, color: '#1E4E4E' },
        trigger: { channelId: CANAL },
      }),
    );
  }, [title, body]);
}
