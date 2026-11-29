import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text } from 'react-native';
import { COULEURS_CADRE } from './degradeDore';

/**
 * LE BADGE DU PROFIL VIP — correction 4 du 28 novembre.
 *
 *   << Badge VIP : texte '★ VIP ★' centre sous l'avatar, fond degrade or, texte noir, coins
 *   arrondis. >>
 *
 * LE TEXTE EST NOIR, ET C'EST SON MOT. Sur un aplat dore, du blanc se lit mal — l'or est une
 * couleur claire, et deux couleurs claires l'une sur l'autre donnent un badge qu'on devine au
 * lieu de le lire. C'est aussi ce qui le distingue du badge VIP des FICHES de lieu, qui est
 * dore sur fond sombre : celui-ci marque une personne, celui-la un commerce.
 *
 * LE DEGRADE EST DROIT, pas tournant : il reprend les trois ors du cadre, mais un badge qui
 * tourne a cote d'un cadre qui tourne ferait deux mouvements concurrents sur quatre centimetres
 * carres. Le document ne demande d'ailleurs l'animation que pour le cadre.
 */
export function BadgeVipProfil({ libelle = '★ VIP ★' }: { libelle?: string }) {
  return (
    <LinearGradient
      colors={[...COULEURS_CADRE]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.badge}
    >
      <Text style={styles.texte} numberOfLines={1} allowFontScaling={false}>
        {libelle}
      </Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  badge: {
    /* IL CHEVAUCHE LE BAS DU CADRE, IL N'EST PAS POSE DESSOUS — maquette de la page 6, lue a
     * l'agrandissement le 29 novembre. Le badge y mord sur l'anneau dore, ce qui le rattache a
     * la photo au lieu d'en faire une etiquette flottante. La marge est donc NEGATIVE, et le
     * `zIndex` le fait passer par-dessus l'anneau qui tourne. */
    marginTop: -12,
    zIndex: 2,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: 'center',
  },
  texte: {
    color: '#000000',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
});
