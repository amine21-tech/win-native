import { Marker } from '@maplibre/maplibre-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ecartDuree } from '../navigation/ecartDuree';
import { formatDuration } from '../shared';

/* Couleurs relevees sur les maquettes de la correction 9, et figees avec leurs fonds. */
export const BLEU_DISCRET = '#81A5D7';
export const BLEU_ENSEMBLE = '#317BDC';
export const BLEU_CHOISI = '#1C5FB8';
export const ORANGE_DOUTEUX = '#E78019';
export const GRIS_ACTUEL = '#B4BEC8';
const VERT = '#0F5C2E';
const ENCRE = '#23282C';
const GRIS = '#5A646C';
const BORD = '#CAD0D6';

/** « +4 min » en bleu, « ⚠ +2 min » en orange, posee au bord du trait de l'alternatif. */
export function PastilleAlternatif({
  id,
  point,
  ecartS,
  aVerifier,
  choisi,
  onPress,
}: {
  id: string;
  point: [number, number];
  ecartS: number;
  aVerifier: boolean;
  choisi: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const texte = `${aVerifier ? '⚠ ' : ''}${ecartDuree(ecartS) ?? t('trip.sameDuration')}`;
  return (
    <Marker id={id} lngLat={point} anchor="top" onPress={onPress}>
      {/* La marge transparente agrandit la zone d'appui sans grossir la pastille. */}
      <View style={styles.zonePastille} accessible accessibilityLabel={texte}>
        <View style={[styles.pastille, { borderColor: aVerifier ? ORANGE_DOUTEUX : choisi ? BLEU_CHOISI : BLEU_DISCRET }]}>
          <Text allowFontScaling={false} numberOfLines={1} style={[styles.pastilleTexte, { color: aVerifier ? '#7A3E00' : BLEU_CHOISI }]}>
            {texte}
          </Text>
        </View>
      </View>
    </Marker>
  );
}

/** << ALTERNATIF 1 · 24 min · +4 min plus long >>, et deux petits boutons, Non et Oui. */
export function BandeauOuiNon({
  rang,
  durationS,
  ecartS,
  occupe,
  onNon,
  onOui,
}: {
  rang: number;
  durationS: number;
  ecartS: number;
  occupe: boolean;
  onNon: () => void;
  onOui: () => void;
}) {
  const { t } = useTranslation();
  const ecart = ecartDuree(ecartS);
  return (
    <View style={[styles.carte, styles.ligne]}>
      <View style={styles.flex}>
        <Text style={styles.titre} numberOfLines={1}>
          {t('nav.alternatifN', { n: rang })}
        </Text>
        <Text style={styles.valeur} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {formatDuration(durationS)} · {ecart ?? t('trip.sameDuration')}
          {ecart ? <Text style={styles.suite}> {t(ecartS > 0 ? 'nav.plusLong' : 'nav.plusCourt')}</Text> : null}
        </Text>
      </View>
      <Pressable onPress={onNon} accessibilityRole="button" hitSlop={6} style={[styles.bouton, styles.non]}>
        <Text style={[styles.boutonTexte, { color: ENCRE }]} numberOfLines={1}>
          {t('nav.altNon')}
        </Text>
      </Pressable>
      <Pressable
        onPress={onOui}
        disabled={occupe}
        accessibilityRole="button"
        hitSlop={6}
        style={[styles.bouton, { backgroundColor: VERT, opacity: occupe ? 0.6 : 1 }]}
      >
        <Text style={[styles.boutonTexte, { color: '#FFFFFF' }]} numberOfLines={1}>
          {occupe ? '…' : t('nav.altOui')}
        </Text>
      </Pressable>
    </View>
  );
}

/** << Autres trajets possibles >> : le petit bandeau de la vue d'ensemble, ouvert par le carre. */
export function BandeauAutresTrajets({
  actuelS,
  arrivee,
  autres,
  fermeA,
  onChoisir,
  onFermer,
}: {
  actuelS: number;
  /** « 10:58 ». */
  arrivee: string;
  autres: { rang: number; durationS: number; ecartS: number; aVerifier: boolean }[];
  /** L'instant ou il se referme seul. */
  fermeA: number;
  onChoisir: (rang: number) => void;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const [reste, setReste] = useState(() => Math.ceil((fermeA - Date.now()) / 1000));
  useEffect(() => {
    const lire = () => setReste(Math.max(0, Math.ceil((fermeA - Date.now()) / 1000)));
    lire();
    const m = setInterval(lire, 500);
    return () => clearInterval(m);
  }, [fermeA]);
  return (
    <View style={styles.carte}>
      <View style={styles.entete}>
        <Text style={styles.enteteTexte} numberOfLines={1}>
          {t('nav.autresTrajets')}
        </Text>
        <Pressable onPress={onFermer} accessibilityRole="button" accessibilityLabel={t('trip.close')} style={styles.croix}>
          <Text style={styles.croixTexte}>✕</Text>
        </Pressable>
      </View>
      <View style={styles.cartes}>
        <Pressable onPress={onFermer} accessibilityRole="button" style={[styles.choix, styles.actuel]}>
          <Text style={[styles.surtitre, { color: VERT }]} numberOfLines={1} adjustsFontSizeToFit>
            {t('nav.altActuel')} ✓
          </Text>
          <Text style={styles.duree} numberOfLines={1} adjustsFontSizeToFit>
            {formatDuration(actuelS)}
          </Text>
          <Text style={styles.detail} numberOfLines={1} adjustsFontSizeToFit>
            {t('nav.arriveeA', { heure: arrivee })}
          </Text>
        </Pressable>
        {autres.map((a) => (
          <Pressable
            key={a.rang}
            onPress={() => onChoisir(a.rang)}
            accessibilityRole="button"
            style={[styles.choix, a.aVerifier ? styles.douteux : null]}
          >
            <Text
              style={[styles.surtitre, { color: a.aVerifier ? ORANGE_DOUTEUX : '#1F6FD0' }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {t('nav.alternN', { n: a.rang })}
            </Text>
            <Text style={styles.duree} numberOfLines={1} adjustsFontSizeToFit>
              {formatDuration(a.durationS)}
            </Text>
            <Text style={styles.detail} numberOfLines={1} adjustsFontSizeToFit>
              {a.aVerifier ? `⚠ ${t('surface.aVerifier')}` : (ecartDuree(a.ecartS) ?? t('trip.sameDuration'))}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.pied} numberOfLines={1} adjustsFontSizeToFit>
        {t('nav.altFerme', { s: reste })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  carte: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 9,
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
  },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  titre: { color: BLEU_CHOISI, fontSize: 11, lineHeight: 15, fontWeight: '800' as const },
  valeur: { color: ENCRE, fontSize: 16, lineHeight: 21, fontWeight: '800' as const },
  suite: { color: GRIS, fontSize: 12, fontWeight: '600' as const },
  bouton: { minWidth: 52, height: 38, borderRadius: 19, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  non: { borderWidth: 2, borderColor: BORD, backgroundColor: '#FFFFFF' },
  boutonTexte: { fontSize: 14, fontWeight: '800' as const },

  entete: { flexDirection: 'row', alignItems: 'center', minHeight: 30 },
  enteteTexte: { flex: 1, color: GRIS, fontSize: 12, fontWeight: '800' as const },
  croix: { width: 44, height: 40, marginVertical: -6, marginRight: -8, alignItems: 'center', justifyContent: 'center' },
  croixTexte: { color: GRIS, fontSize: 17, fontWeight: '700' as const },
  cartes: { flexDirection: 'row', gap: 7 },
  choix: { flex: 1, minWidth: 0, borderWidth: 2, borderColor: BORD, borderRadius: 13, paddingHorizontal: 9, paddingVertical: 7, backgroundColor: '#FFFFFF' },
  actuel: { borderWidth: 3, paddingHorizontal: 8, paddingVertical: 6, borderColor: VERT, backgroundColor: '#F2F8F4' },
  douteux: { borderColor: '#F1C594', backgroundColor: '#FFF8EE' },
  surtitre: { fontSize: 10.5, lineHeight: 14, fontWeight: '800' as const },
  duree: { color: ENCRE, fontSize: 17.5, lineHeight: 23, fontWeight: '800' as const },
  detail: { color: GRIS, fontSize: 11, lineHeight: 15 },
  pied: { color: '#8A929A', fontSize: 11, lineHeight: 15, textAlign: 'center', marginTop: 6 },

  zonePastille: { paddingHorizontal: 10, paddingVertical: 9 },
  pastille: {
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 3,
    elevation: 3,
  },
  pastilleTexte: { fontSize: 12.5, lineHeight: 17, fontWeight: '800' as const },
});
