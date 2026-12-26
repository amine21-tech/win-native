import { Marker } from '@maplibre/maplibre-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { BULLE, BULLE_COMPACTE, POINTE, POINTE_COIN, SENS, type Cote } from '../navigation/bulles';

/* Les couleurs du document « Itineraires alternatifs ». FIGEES : la bulle porte son propre fond,
 * et son texte doit rester lisible dessus de jour comme de nuit. */
const VERT = '#0F5C2E';
const BLEU = '#6F95C4';
const BLEU_NUIT = '#17365C';

type Props = {
  id: string;
  point: [number, number];
  /** Cote du trace ou se tient la bulle ; la pointe est a l'oppose, sur le trace. */
  cote: Cote;
  /** « 54 min », ou « 1 h 01 · +7 » pour un alternatif. */
  titre: string;
  /** La duree sans l'ecart, seule affichee quand la place manque. */
  duree: string;
  distance: string;
  compacte: boolean;
  /** Le trajet suivi ou choisi : bulle verte. Les autres sont blanches, bordees de bleu. */
  principale: boolean;
  estompee: boolean;
  onPress: () => void;
};

/* Le point de la vue qui se pose sur le trace : toujours celui de la pointe. */
const ANCRE = {
  haut: 'bottom',
  bas: 'top',
  gauche: 'right',
  droite: 'left',
  'haut-gauche': 'bottom-right',
  'haut-droite': 'bottom-left',
  'bas-gauche': 'top-right',
  'bas-droite': 'top-left',
} as const;

/**
 * LA BULLE D'UN TRAJET : petite, a cote du trace, la pointe dessus.
 *
 * UN `Marker`, comme la photo de destination : une couche de texte MapLibre ne sait dessiner ni
 * ombre, ni pointe. L'appui passe par `onPress` du marqueur et non par un `Pressable` : c'est la
 * carte qui recoit le doigt et qui cherche le marqueur dessous.
 *
 * LA TAILLE EST FIXE ET LES POLICES NE GROSSISSENT PAS avec le reglage du telephone : le
 * placement (navigation/bulles.ts) est calcule sur cette taille-la. Un texte trop long se serre
 * au lieu d'elargir la bulle.
 */
export function BulleTrajet({ id, point, cote, titre, duree, distance, compacte, principale, estompee, onPress }: Props) {
  const { largeur, hauteur } = compacte ? BULLE_COMPACTE : BULLE;
  const [sx, sy] = SENS[cote];
  const coin = sx !== 0 && sy !== 0;
  const saillie = coin ? POINTE_COIN : POINTE;
  const texte = { color: principale ? '#FFFFFF' : BLEU_NUIT };
  return (
    <Marker id={id} lngLat={point} anchor={ANCRE[cote]} onPress={onPress}>
      <View
        style={[
          { width: largeur + (sx === 0 ? 0 : saillie), height: hauteur + (sy === 0 ? 0 : saillie) },
          estompee && { opacity: 0.55 },
        ]}
        accessible
        accessibilityLabel={`${titre}, ${distance}`}
      >
        {/* LA POINTE : un petit carre glisse sous le corps, dont seul un coin depasse. De face il
            est tourne d'un huitieme de tour ; en coin, il est droit et son angle suffit. */}
        <View
          style={[
            styles.pointe,
            { backgroundColor: principale ? VERT : BLEU },
            coin ? styles.pointeCoin : styles.pointeFace,
            sx === 0 && { left: largeur / 2 - COTE_POINTE / 2 },
            sy === 0 && { top: hauteur / 2 - COTE_POINTE / 2 },
            sx < 0 && { right: coin ? 0 : RETRAIT },
            sx > 0 && { left: coin ? 0 : RETRAIT },
            sy < 0 && { bottom: coin ? 0 : RETRAIT },
            sy > 0 && { top: coin ? 0 : RETRAIT },
          ]}
        />
        <View
          style={[
            styles.corps,
            { width: largeur, height: hauteur },
            compacte && { borderRadius: 9 },
            sy > 0 && { top: saillie },
            sx > 0 && { left: saillie },
            principale ? { backgroundColor: VERT } : { backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: BLEU },
          ]}
        >
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.duree, texte]}>
            {compacte ? duree : titre}
          </Text>
          {compacte ? null : (
            <Text allowFontScaling={false} numberOfLines={1} style={[styles.distance, texte]}>
              {distance}
            </Text>
          )}
        </View>
      </View>
    </Marker>
  );
}

const COTE_POINTE = 9;
/* La diagonale du carre depasse son cote de (racine de 2 - 1) / 2 : c'est ce retrait qui met le
 * coin exactement au bord de la vue, donc sur le trace. */
const RETRAIT = (COTE_POINTE * (Math.SQRT2 - 1)) / 2;

const styles = StyleSheet.create({
  corps: {
    position: 'absolute',
    top: 0,
    left: 0,
    borderRadius: 12,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  pointe: { position: 'absolute' },
  pointeFace: { width: COTE_POINTE, height: COTE_POINTE, transform: [{ rotate: '45deg' }] },
  pointeCoin: { width: 10, height: 10 },
  duree: { fontSize: 13, lineHeight: 16, fontWeight: '800' as const },
  distance: { fontSize: 10, lineHeight: 12, fontWeight: '600' as const },
});
