import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COULEUR_AFFICHE, SYMBOLE_AFFICHE } from '../navigation/affichesIncident';
import type { AnnonceIncident } from '../navigation/useIncidentsTrajet';
import { ANNULABLE_MS, BANDEAU_MS, formatDistance, formatDuration } from '../shared';

/**
 * L'AFFICHE COMPACTE PENDANT LA CONDUITE — document « 11 corrections navigation », correction 8.
 *
 *   << Pendant la conduite, l'affiche tient sur une seule ligne (icone, texte court, petit bouton),
 *   soit environ 8 a 10 % de la hauteur de l'ecran, placee sous la barre verte du virage, jamais
 *   dessus. >>
 *
 * FOND PLEIN quand le trajet a change, CARTE BLANCHE A LISERE quand on informe seulement. Le nouveau
 * trajet est deja applique quand elle s'affiche : ne rien toucher, c'est l'accepter.
 */
export function BandeauIncident({
  annonce,
  haut,
  onAnnuler,
  onFermer,
}: {
  annonce: AnnonceIncident;
  haut: number;
  onAnnuler: () => void;
  onFermer: () => void;
}) {
  const { t, i18n } = useTranslation();
  const annulable = annonce.type === 'detour' && annonce.annulable;
  useEffect(() => {
    const m = setTimeout(onFermer, annulable ? ANNULABLE_MS : BANDEAU_MS);
    return () => clearTimeout(m);
  }, [annonce, annulable, onFermer]);

  const raison = annonce.type === 'barree' ? 'block' : annonce.raison;
  const couleur = COULEUR_AFFICHE[raison];
  const pleine = annonce.type !== 'info';
  const texte =
    annonce.type === 'barree'
      ? t('incident.barree')
      : annonce.type === 'detour'
        ? t(`incident.bandeau_${annonce.raison}`, { duree: formatDuration(Math.max(60, annonce.gainS)) })
        : annonce.distanceM === null
          ? t(`incident.proche_${annonce.raison}`)
          : t(`incident.${annonce.sansDetour ? 'sans' : 'info'}_${annonce.raison}`, {
              distance: formatDistance(annonce.distanceM, i18n.language === 'en' ? 'en' : 'fr'),
            });

  return (
    <View style={[styles.cadre, { top: haut, backgroundColor: couleur }]} accessibilityRole="alert">
      <View style={[styles.ligne, pleine ? null : styles.blanche]}>
        <Text allowFontScaling={false} style={styles.symbole}>
          {SYMBOLE_AFFICHE[raison]}
        </Text>
        <Text style={[styles.texte, { color: pleine ? '#FFFFFF' : '#23282C' }]} numberOfLines={2} maxFontSizeMultiplier={1.15}>
          {texte}
        </Text>
        {/* << Annuler >> pour un bouchon ou un accident ; << OK >> pour le reste, qui ne s'annule pas. */}
        {pleine ? (
          <Pressable onPress={annulable ? onAnnuler : onFermer} accessibilityRole="button" hitSlop={10} style={styles.bouton}>
            <Text style={[styles.boutonTexte, { color: couleur }]} numberOfLines={1} maxFontSizeMultiplier={1.1}>
              {annulable ? t('incident.annuler') : 'OK'}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cadre: {
    position: 'absolute',
    left: 10,
    right: 10,
    borderRadius: 16,
    zIndex: 21,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 16,
  },
  /* Le lisere : la carte blanche laisse voir six points de couleur a sa gauche. */
  blanche: { marginLeft: 6, backgroundColor: '#FFFFFF' },
  symbole: { fontSize: 22, lineHeight: 28 },
  texte: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 18, fontWeight: '800' as const },
  bouton: { backgroundColor: '#FFFFFF', borderRadius: 15, height: 32, paddingHorizontal: 13, justifyContent: 'center' },
  boutonTexte: { fontSize: 13.5, fontWeight: '800' as const },
});
