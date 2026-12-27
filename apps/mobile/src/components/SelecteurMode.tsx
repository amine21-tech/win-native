import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import type { RouteMode } from '../navigation/routing';
import { IconeModePieton, IconeModeVoiture } from './IconesTransport';

/* Les couleurs du document, FIGEES : le conteneur est creme de jour comme de nuit, ses textes
 * suivent donc ce fond-la et non le theme. */
const CREME = '#F2EFE6';
const VERT = '#0F5C2E';
const NOIR = '#1B1F23';
const DUREE_MS = 200;

const MARGE = 6;
const PASTILLE_MAX = 60;

/**
 * « EN VOITURE / A PIED » — document de decembre 2026, point 1 : une pastille ronde brillante, en
 * relief, pour chaque mode, et le fond vert qui GLISSE vers le mode touche.
 *
 *   << La logique des modes ne change pas, seul l'aspect change. >> Le composant ne fait donc que
 *   rappeler `onChange`, exactement comme les deux boutons d'avant.
 *
 * LES PROPORTIONS SONT CELLES DU DOCUMENT, A L'ECHELLE DE LA PLACE. Il donne soixante points de
 * pastille et seize de texte pour des boutons de cent soixante-seize points de large. Dans la
 * fiche, sur un telephone de 360, un bouton n'en a que cent trente : a taille pleine, « En
 * voiture » n'aurait plus tenu a cote de sa pastille. Tout se reduit donc ensemble — sur un
 * ecran large, ce sont les valeurs du document.
 */
export function SelecteurMode({ mode, onChange }: { mode: RouteMode; onChange: (m: RouteMode) => void }) {
  const { t } = useTranslation();
  const [largeur, setLargeur] = useState(0);
  const bouton = Math.max(0, (largeur - 3 * MARGE) / 2);
  const echelle = Math.min(1, Math.max(0.7, bouton / 172));
  const pastille = Math.round(PASTILLE_MAX * echelle);
  const hauteur = pastille + 12;

  const aPied = mode === 'pedestrian';
  const glisse = useRef(new Animated.Value(aPied ? 1 : 0)).current;
  useEffect(() => {
    const a = Animated.timing(glisse, { toValue: aPied ? 1 : 0, duration: DUREE_MS, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [aPied, glisse]);

  const choisi = { auto: glisse.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), pedestrian: glisse } as const;

  return (
    <View style={styles.conteneur} onLayout={(e) => setLargeur(e.nativeEvent.layout.width)}>
      <Animated.View
        style={[
          styles.fond,
          {
            width: bouton,
            height: hauteur,
            transform: [
              { translateX: glisse.interpolate({ inputRange: [0, 1], outputRange: [0, bouton + MARGE] }) },
            ],
          },
        ]}
      />
      {(['auto', 'pedestrian'] as const).map((m) => (
        <Pressable
          key={m}
          onPress={() => onChange(m)}
          accessibilityRole="button"
          accessibilityState={{ selected: mode === m }}
          style={[styles.bouton, { height: hauteur }]}
        >
          <Pastille cote={pastille} choisi={choisi[m]} pieton={m === 'pedestrian'} />
          {/* Deux textes superposes : c'est le fondu de l'un vers l'autre qui fait changer la
              couleur avec le fond, et non d'un coup. */}
          <View style={styles.zoneTexte}>
            {[NOIR, '#FFFFFF'].map((couleur, blanc) => (
              <Animated.Text
                key={couleur}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                importantForAccessibility={blanc ? 'no' : 'auto'}
                style={[
                  styles.texte,
                  { color: couleur, fontSize: Math.round(16 * Math.max(0.88, echelle)) },
                  blanc
                    ? { opacity: choisi[m], position: 'absolute', left: 0, right: 0 }
                    : { opacity: Animated.subtract(1, choisi[m]) },
                ]}
              >
                {t(m === 'auto' ? 'trip.byCar' : 'trip.onFoot')}
              </Animated.Text>
            ))}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

/** La pastille en relief : creme quand le mode n'est pas choisi, verte cernee de blanc sinon. */
function Pastille({ cote, choisi, pieton }: { cote: number; choisi: Animated.AnimatedInterpolation<number>; pieton: boolean }) {
  const dessin = (couleur: string) =>
    pieton ? (
      <IconeModePieton hauteur={cote * 0.6} color={couleur} />
    ) : (
      <IconeModeVoiture largeur={cote * 0.63} color={couleur} />
    );
  const rond = { width: cote, height: cote, borderRadius: cote / 2 };
  return (
    <View style={[styles.ombre, rond]}>
      <Face rond={rond} couleurs={['#FFFFFF', '#E3E0D2']}>
        {dessin(VERT)}
      </Face>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: choisi }]}>
        <Face rond={rond} couleurs={['#3DBA74', '#0B4A26']} contour>
          {dessin('#FFFFFF')}
        </Face>
      </Animated.View>
    </View>
  );
}

function Face({
  rond,
  couleurs,
  contour = false,
  children,
}: {
  rond: { width: number; height: number; borderRadius: number };
  couleurs: readonly [string, string];
  contour?: boolean;
  children: React.ReactNode;
}) {
  return (
    <LinearGradient colors={couleurs} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.face, rond]}>
      {/* LE RELIEF : un reflet blanc en haut, un leger ombrage en bas. Deux bandes en fondu, que
          le rond decoupe — Android n'a pas d'ombre interieure. */}
      <LinearGradient
        colors={['rgba(255,255,255,0.55)', 'rgba(255,255,255,0)']}
        style={[styles.bande, { top: 0, height: rond.height * 0.16 }]}
      />
      <LinearGradient
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.2)']}
        style={[styles.bande, { bottom: 0, height: rond.height * 0.18 }]}
      />
      {children}
      {contour ? <View style={[StyleSheet.absoluteFill, styles.contour, { borderRadius: rond.borderRadius }]} /> : null}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  conteneur: {
    flexDirection: 'row',
    gap: MARGE,
    padding: MARGE,
    borderRadius: 32,
    backgroundColor: CREME,
    marginTop: 12,
  },
  fond: { position: 'absolute', left: MARGE, top: MARGE, borderRadius: 28, backgroundColor: VERT },
  bouton: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, paddingLeft: 6, paddingRight: 6 },
  zoneTexte: { flex: 1, minWidth: 0 },
  texte: { fontWeight: '800' as const },
  ombre: {
    backgroundColor: '#FFFFFF',
    elevation: 5,
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 4 },
  },
  face: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  bande: { position: 'absolute', left: 0, right: 0 },
  contour: { borderWidth: 2.5, borderColor: '#FFFFFF' },
});
