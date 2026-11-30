import { StyleSheet, View } from 'react-native';
import { COULEURS_CADRE, EPAISSEUR_COIN, TAILLE_COIN } from './degradeDore';
import { spacing } from '../../theme';

/**
 * LES DEUX EQUERRES DOREES DE LA CARTE VIP — maquette 2 du 1er decembre.
 *
 *   << Coins deco : L-shapes dores (#F0B429) aux angles haut-gauche et bas-droit. >>
 *
 * DEUX ANGLES ET NON QUATRE, ET C'EST SON DESSIN QUI LE DIT. Sa maquette ne porte d'equerre
 * qu'en haut a gauche et en bas a droite — une diagonale. Quatre equerres feraient un second
 * cadre a l'interieur du premier ; deux font une marque, et la marque est le propos.
 *
 * ELLES SONT POSEES DANS LA MARGE INTERIEURE de la carte, a `spacing.sm` du cadre. Collees au
 * cadre elles l'epaissiraient par endroits ; trop loin, elles flotteraient au milieu du texte.
 *
 * `pointerEvents="none"` : la carte entiere est un `Pressable` qui arrete la propagation, et
 * deux decorations ne doivent pas intercepter l'appui a sa place.
 */
export function CoinsDecoVip() {
  return (
    <>
      <View pointerEvents="none" style={[styles.coin, styles.hautGauche]} />
      <View pointerEvents="none" style={[styles.coin, styles.basDroit]} />
    </>
  );
}

const styles = StyleSheet.create({
  coin: {
    position: 'absolute',
    width: TAILLE_COIN,
    height: TAILLE_COIN,
    borderColor: COULEURS_CADRE[0],
  },
  /* L'EQUERRE EST FAITE DE DEUX BORDURES SUR QUATRE. Un carre dont seuls le haut et la gauche
   * sont traces EST un L — inutile de dessiner deux rectangles pour cela. */
  hautGauche: {
    top: spacing.sm,
    left: spacing.sm,
    borderTopWidth: EPAISSEUR_COIN,
    borderLeftWidth: EPAISSEUR_COIN,
  },
  basDroit: {
    bottom: spacing.sm,
    right: spacing.sm,
    borderBottomWidth: EPAISSEUR_COIN,
    borderRightWidth: EPAISSEUR_COIN,
  },
});
