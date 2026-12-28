import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Route } from '../navigation/routing';
import { formatDistance, formatDuration } from '../shared';

/* Couleurs de la maquette, FIGEES comme la feuille blanche qui les porte. */
const VERT = '#0F5C2E';
const ORANGE = '#E8801A';

/**
 * ON CHOISIT UN TRAJET « A VERIFIER » — document de decembre 2026, point 2, ecran 2.
 *
 * ELLE NE S'OUVRE QUE S'IL EXISTE UN TRAJET GOUDRONNE A PROPOSER. Sinon elle poserait une question
 * a une seule reponse : l'avertissement reste alors sur la carte, et c'est tout.
 */
export function FeuilleRouteDeTerre({
  trajet,
  goudronne,
  onGoudronne,
  onYAller,
  onFermer,
}: {
  trajet: Route | null;
  /** Le meilleur trajet sans partie douteuse. */
  goudronne: Route | null;
  onGoudronne: () => void;
  onYAller: () => void;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const douteux = trajet?.surface?.douteuxM ?? 0;
  const ecartS = trajet && goudronne ? goudronne.durationS - trajet.durationS : 0;
  return (
    <Modal visible={trajet !== null} transparent animationType="slide" onRequestClose={onFermer}>
      <Pressable style={styles.voile} onPress={onFermer} />
      <View style={[styles.feuille, { paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.poignee} />
        <View style={styles.carte}>
          <View style={styles.pastille}>
            <Text style={styles.pastilleTexte}>⚠ {t('surface.aVerifier')}</Text>
          </View>
          <Text style={styles.duree}>{formatDuration(trajet?.durationS ?? 0)}</Text>
        </View>
        <Text style={styles.texte}>
          <Text style={styles.gras}>{t('surface.attention')} </Text>
          {t('surface.explication', { distance: formatDistance(arrondi(douteux)) })}{' '}
          {/* << +9 min >> n'a de sens que si le goudron est plus long ; sinon il est simplement mieux. */}
          <Text style={styles.gras}>
            {ecartS >= 60 ? t('surface.goudronExiste', { duree: formatDuration(ecartS) }) : t('surface.goudronAussiRapide')}
          </Text>
        </Text>
        <View style={styles.boutons}>
          <Pressable onPress={onGoudronne} accessibilityRole="button" style={[styles.bouton, styles.contour]}>
            <Text style={[styles.boutonTexte, { color: VERT }]} numberOfLines={1} adjustsFontSizeToFit>
              {t('surface.goudronne')}
            </Text>
          </Pressable>
          <Pressable onPress={onYAller} accessibilityRole="button" style={[styles.bouton, { backgroundColor: ORANGE }]}>
            <Text style={[styles.boutonTexte, { color: '#FFFFFF' }]} numberOfLines={1} adjustsFontSizeToFit>
              {t('surface.yAller')}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/** << Environ 800 m >> : a la centaine de metres, la mesure n'est pas plus precise que cela. */
export const arrondi = (m: number) => Math.max(100, Math.round(m / 100) * 100);

const styles = StyleSheet.create({
  voile: { flex: 1, backgroundColor: 'rgba(21,32,28,0.45)' },
  feuille: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    marginTop: -26,
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: 14,
  },
  poignee: { alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: '#D8DCDE' },
  carte: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 3,
    borderColor: VERT,
    borderRadius: 18,
    backgroundColor: '#F2F8F4',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  pastille: { backgroundColor: '#FFE0BF', borderRadius: 14, paddingHorizontal: 11, paddingVertical: 5 },
  pastilleTexte: { color: '#6B3B00', fontSize: 13, fontWeight: '800' as const },
  duree: { color: '#1B1F23', fontSize: 23, fontWeight: '800' as const },
  texte: { color: '#33404A', fontSize: 14.5, lineHeight: 21 },
  gras: { fontWeight: '800' as const },
  boutons: { flexDirection: 'row', gap: 10 },
  bouton: { flex: 1, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  contour: { borderWidth: 2, borderColor: VERT, backgroundColor: '#FFFFFF' },
  boutonTexte: { fontSize: 14.5, fontWeight: '800' as const },
});
