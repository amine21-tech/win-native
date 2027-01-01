import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COULEUR_AFFICHE, SYMBOLE_AFFICHE } from '../navigation/affichesIncident';
import type { Route } from '../navigation/routing';
import { voiePrincipale } from '../navigation/voiePrincipale';
import { formatDistance, formatDuration } from '../shared';

/* Couleurs de la maquette, figees : les fonds qu'elles accompagnent le sont. */
const VERT = '#0F5C2E';
const ENCRE = '#23282C';
const GRIS = '#5A646C';

/**
 * L'AFFICHE D'AVANT DEPART — document « 11 corrections navigation », 7.5 et 8, ecran 1 : << l'affiche
 * sur l'itineraire concerne, avec le trajet conseille et le choix d'y aller quand meme >>.
 *
 * Elle ne remplace les cartes habituelles que lorsqu'un des trajets est vraiment concerne.
 */
export function AfficheDepart({
  routes,
  selectedIndex,
  onSelect,
}: {
  routes: Route[];
  selectedIndex: number;
  onSelect: (index: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const concerne = routes.find((r) => r.incident);
  const incident = concerne?.incident;
  if (!incident) return null;
  const { raison, distanceM, depuisMin, retardS } = incident;
  const couleur = COULEUR_AFFICHE[raison];
  const unAutre = routes.some((r) => !r.incident);
  const detail = [
    distanceM === undefined
      ? ''
      : t('incident.duDepart', { distance: formatDistance(distanceM, i18n.language === 'en' ? 'en' : 'fr') }),
    depuisMin === undefined
      ? ''
      : depuisMin < 1
        ? t('incident.instant')
        : t('incident.ilYa', { duree: formatDuration(depuisMin * 60) }),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.tout}>
      <View style={[styles.lisere, { backgroundColor: couleur }]}>
        <View style={styles.carte}>
          <View style={[styles.pastille, { backgroundColor: couleur }]}>
            <Text allowFontScaling={false} style={styles.symbole}>
              {SYMBOLE_AFFICHE[raison]}
            </Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.titre}>{t(`incident.${unAutre ? 'titre' : 'titreSeul'}_${raison}`)}</Text>
            {detail ? <Text style={styles.detail}>{detail}</Text> : null}
          </View>
          <View style={styles.etiquette}>
            <Text style={[styles.etiquetteTexte, { color: couleur }]} numberOfLines={1}>
              {raison === 'flood' ? t('incident.danger') : `+${formatDuration(retardS)}`}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.cartes}>
        {routes.map((r, i) => {
          const choisie = i === selectedIndex;
          const quoi = r.incident?.raison;
          const aVerifier = r.surface?.aVerifier === true;
          const via = voiePrincipale(r.maneuvers).nom;
          const suite = quoi
            ? t(quoi === 'flood' ? 'incident.sousLeau' : 'incident.quandMeme')
            : aVerifier
              ? `⚠ ${t('surface.aVerifier')}`
              : t(`incident.evite_${raison}`);
          return (
            <Pressable
              key={i}
              onPress={() => onSelect(i)}
              accessibilityRole="button"
              accessibilityState={{ selected: choisie }}
              style={[
                styles.choix,
                quoi === 'flood' ? styles.choixEau : null,
                choisie ? { borderWidth: 3, padding: 8, borderColor: quoi ? COULEUR_AFFICHE[quoi] : VERT } : null,
                choisie && !quoi ? styles.choixVert : null,
              ]}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.surtitre, { color: quoi ? COULEUR_AFFICHE[quoi] : VERT }]}
              >
                {quoi
                  ? t(`incident.avec_${quoi}`)
                  : i === 0
                    ? `★ ${t('trip.conseille')}`.toLocaleUpperCase()
                    : t('trip.carteAlt', { n: i })}
              </Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.duree}>
                {formatDuration(r.durationS)}
              </Text>
              <Text numberOfLines={3} style={styles.via}>
                {/* Sous l'eau, la maquette ne dit que le danger. */}
                {[quoi !== 'flood' && via ? t('trip.via', { nom: via }) : '', suite].filter(Boolean).join(' · ')}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tout: { gap: 10, marginTop: 10 },
  lisere: {
    borderRadius: 18,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  carte: {
    marginLeft: 7,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 13,
    paddingHorizontal: 12,
  },
  pastille: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  symbole: { fontSize: 23, lineHeight: 30 },
  flex: { flex: 1, minWidth: 0 },
  titre: { color: ENCRE, fontSize: 15.5, lineHeight: 19.5, fontWeight: '800' as const },
  detail: { color: GRIS, fontSize: 12, lineHeight: 16, marginTop: 2 },
  etiquette: { backgroundColor: '#F3F5F7', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4 },
  etiquetteTexte: { fontSize: 11.5, fontWeight: '800' as const },
  cartes: { flexDirection: 'row', gap: 8 },
  choix: { flex: 1, minWidth: 0, borderWidth: 2, borderColor: '#CAD0D6', borderRadius: 15, backgroundColor: '#FFFFFF', padding: 9 },
  choixVert: { backgroundColor: '#F2F8F4' },
  choixEau: { borderColor: '#9CB7DD', backgroundColor: '#F4F7FC' },
  surtitre: { fontSize: 11, lineHeight: 15, fontWeight: '800' as const },
  duree: { color: ENCRE, fontSize: 20, lineHeight: 25, fontWeight: '800' as const },
  via: { color: GRIS, fontSize: 11.5, lineHeight: 15 },
});
