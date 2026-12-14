import { Marker } from '@maplibre/maplibre-react-native';
import { Image, StyleSheet, View } from 'react-native';
import { palette } from '../theme';
import type { PlacePhoto } from '../shared';

/**
 * ================================================================================
 * LE PIN DE DESTINATION PORTE LA PHOTO — document « Photo à l'arrivée », décembre 2026
 * ================================================================================
 *
 *   << Le pin de destination devient un pin avec miniature de la photo (rond borde d'or).
 *   Sans photo : pin vert actuel. >>
 *
 * UN `Marker` ET NON UNE COUCHE DE LA CARTE, et c'est la seule façon d'obtenir le rond. Le
 * pin vert actuel est un `icon-image` : MapLibre dessine une image telle quelle, il ne sait
 * ni la decouper en cercle ni lui poser une bordure. Un `Marker` est une vue React posee sur
 * la carte — on y met ce qu'on mettrait n'importe ou ailleurs dans l'application.
 *
 * IL EST ANCRE PAR SA POINTE (`anchor: "bottom"`), comme l'epingle qu'il remplace : c'est le
 * bas du dessin qui touche la destination, pas son centre. Un rond centre sur le point
 * paraitrait decale d'une vingtaine de metres au zoom de l'arrivee.
 *
 * `thumbUrl` SUFFIT ICI, contrairement au grand panneau : la vignette fait quarante-huit
 * points de cote, soit exactement ce pour quoi le serveur l'a taillee. Elle descend dix fois
 * plus vite que la photo pleine, ce qui compte quand elle doit etre la AVANT l'arrivee.
 */
export function PinPhotoDestination({
  lat,
  lon,
  photo,
}: {
  lat: number;
  lon: number;
  photo: PlacePhoto;
}) {
  return (
    <Marker id="destination-photo" lngLat={[lon, lat]} anchor="bottom">
      <View style={styles.ensemble}>
        <View style={styles.anneau}>
          <Image
            source={{ uri: photo.thumbUrl ?? photo.url }}
            style={styles.photo}
            resizeMode="cover"
          />
        </View>
        {/* LA POINTE : un carre tourne de quarante-cinq degres, dont seule la moitie basse
            depasse de l'anneau. Un triangle en SVG aurait demande une dependance de plus
            pour douze points de dessin. */}
        <View style={styles.pointe} />
      </View>
    </Marker>
  );
}

const OR = palette.light.gold300;

const styles = StyleSheet.create({
  ensemble: { alignItems: 'center' },
  /* L'ANNEAU D'OR FAIT TROIS POINTS, comme la bordure de la fiche partenaire (`vip.cardStroke`)
   * et pour la meme raison : sur une carte chargee, deux points se perdent dans le decor. */
  anneau: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 3,
    borderColor: OR,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: { width: '100%', height: '100%' },
  pointe: {
    width: 12,
    height: 12,
    backgroundColor: OR,
    transform: [{ rotate: '45deg' }],
    marginTop: -7,
  },
});
