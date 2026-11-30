import { StyleSheet, View } from 'react-native';
import { FlecheManoeuvre } from './FlecheManoeuvre';
import { ORANGE_BADGE, TAILLE_BADGE, TAILLE_MINIATURE } from '../navigation/petitesFleches';

/**
 * LA PETITE FLECHE ACTIVE, AVEC SON BADGE ORANGE — document « Flèches FINAL v2 », decembre.
 *
 *   << PETITE FLECHE ACTIVE (bas du bandeau · avec badge orange) → Miniature de la prochaine
 *   manoeuvre · Meme direction que la grande fleche. >>
 *
 * ELLE PREND LE MEME `type` QUE LA GRANDE, et c'est tout l'interet : la direction n'est pas
 * recopiee, elle vient de la meme manoeuvre. Deux sources pour une meme fleche finissent par
 * differer — c'est exactement ce qui est arrive aux deux horloges du clignotement, et la
 * reparation du 28 novembre a consiste a n'en garder qu'une. Meme raisonnement ici : un seul
 * `type`, donc jamais deux directions contradictoires dans le meme bandeau.
 *
 * LE BADGE EST POSE EN HAUT A DROITE, hors du trace. La fleche occupe le carre de vingt-deux
 * points ; le badge en deborde d'un point sur deux cotes, pour ne rien masquer de la pointe.
 * C'est la pointe qui porte l'information de direction — un badge qui la recouvre signale une
 * manoeuvre dont on ne lit plus le sens.
 *
 * ELLE NE PORTE PAS SON PROPRE CLIGNOTEMENT. L'animation est appliquee par le bandeau, a la
 * valeur partagee de `useClignotementPartage`, exactement comme pour la grande fleche. Si ce
 * composant lancait sa propre boucle, nous recreerions la seconde horloge que nous venons de
 * supprimer.
 */
export function PetiteFlecheActive({ type }: { type: number }) {
  return (
    <View style={styles.cadre}>
      <FlecheManoeuvre type={type} size={TAILLE_MINIATURE} couleur="#FFFFFF" />
      <View style={styles.badge} />
    </View>
  );
}

const styles = StyleSheet.create({
  cadre: { width: TAILLE_MINIATURE, height: TAILLE_MINIATURE },
  badge: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: TAILLE_BADGE,
    height: TAILLE_BADGE,
    borderRadius: TAILLE_BADGE / 2,
    backgroundColor: ORANGE_BADGE,
  },
});
