import { Marker } from '@maplibre/maplibre-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { BULLE_HAUTEUR, BULLE_LARGEUR, PASTILLE_DEPASSE, POINTE_HAUTEUR } from '../navigation/bulles';

/* Les couleurs du document « Deux points », page 2. FIGEES : la bulle porte son propre fond, et
 * son texte doit rester lisible dessus de jour comme de nuit. */
const VERT = '#0F5C2E';
const BLEU = '#4F7FB8';
const BLEU_NUIT = '#17365C';
const OR = '#D4A017';
const OR_CLAIR = '#FFE7A8';
const BRUN = '#6B4400';

type Props = {
  id: string;
  point: [number, number];
  duree: string;
  distance: string;
  /** « ★ LE PLUS RAPIDE », ou l'ecart : « +18 min ». Absente sur une bulle estompee. */
  pastille: string | null;
  /** Le trajet suivi ou choisi : bulle verte. Les autres sont blanches, bordees de bleu. */
  principale: boolean;
  estompee: boolean;
  onPress: () => void;
};

/**
 * LA BULLE D'UN TRAJET — document « Deux points », decembre 2026.
 *
 *   << Toutes de meme taille (environ 104 x 46 dp), coins arrondis 16 dp, ombre legere, petite
 *   pointe qui touche le trace. Texte sur deux lignes, jamais a plat sur la carte. >>
 *
 * UN `Marker`, comme la photo de destination : une couche de texte MapLibre ne sait dessiner ni
 * pastille, ni ombre, ni pointe. L'appui passe par `onPress` du marqueur et non par un
 * `Pressable` : c'est la carte qui recoit le doigt et qui cherche le marqueur dessous.
 *
 * LA TAILLE EST FIXE ET LES POLICES NE GROSSISSENT PAS avec le reglage du telephone. Le
 * placement sans chevauchement (voir navigation/bulles.ts) est calcule sur cette taille-la : une
 * bulle qui grandirait toute seule recouvrirait sa voisine.
 */
export function BulleTrajet({ id, point, duree, distance, pastille, principale, estompee, onPress }: Props) {
  return (
    <Marker id={id} lngLat={point} anchor="bottom" onPress={onPress}>
      <View
        style={[styles.ensemble, estompee && { opacity: 0.55 }]}
        accessible
        accessibilityLabel={[duree, distance, pastille].filter(Boolean).join(', ')}
      >
        <View style={[styles.pointe, { borderTopColor: principale ? VERT : BLEU }]} />
        <View style={[styles.corps, principale ? styles.corpsPrincipal : styles.corpsAutre]}>
          <Text allowFontScaling={false} numberOfLines={1} style={[styles.duree, { color: principale ? '#FFFFFF' : BLEU_NUIT }]}>
            {duree}
          </Text>
          <Text allowFontScaling={false} numberOfLines={1} style={[styles.distance, { color: principale ? '#FFFFFF' : BLEU_NUIT }]}>
            {distance}
          </Text>
        </View>
        {pastille ? (
          <View style={[styles.pastille, { backgroundColor: principale ? OR : OR_CLAIR }]}>
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[styles.pastilleTexte, { color: principale ? '#FFFFFF' : BRUN }]}
            >
              {pastille}
            </Text>
          </View>
        ) : null}
      </View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  ensemble: {
    width: BULLE_LARGEUR,
    height: PASTILLE_DEPASSE + BULLE_HAUTEUR + POINTE_HAUTEUR,
    alignItems: 'center',
  },
  corps: {
    position: 'absolute',
    top: PASTILLE_DEPASSE,
    width: BULLE_LARGEUR,
    height: BULLE_HAUTEUR,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  corpsPrincipal: { backgroundColor: VERT },
  corpsAutre: { backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: BLEU },
  duree: { fontSize: 16, lineHeight: 19, fontWeight: '800' as const },
  distance: { fontSize: 11.5, lineHeight: 14, fontWeight: '600' as const },
  /* La pointe : un triangle fait de bordures, comme partout en React Native. */
  pointe: {
    position: 'absolute',
    bottom: 0,
    borderLeftWidth: 7,
    borderRightWidth: 7,
    borderTopWidth: POINTE_HAUTEUR + 1,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  pastille: {
    position: 'absolute',
    top: 0,
    maxWidth: BULLE_LARGEUR,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    paddingHorizontal: 6,
    justifyContent: 'center',
    elevation: 4,
  },
  pastilleTexte: { fontSize: 9, lineHeight: 12, fontWeight: '800' as const },
});
