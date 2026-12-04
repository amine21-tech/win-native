import { Animated, StyleSheet } from 'react-native';
import {
  HALO_ECHELLE_DEBUT,
  HALO_ECHELLE_FIN,
  HALO_OPACITE_DEBUT,
  HALO_OPACITE_FIN,
  HALO_TRAIT,
  OR_FLECHE,
} from '../navigation/haloFleche';
import { useHaloPartage } from './useHaloPartage';

/**
 * L'ANNEAU DORE PULSANT, POSE AUTOUR D'UNE FLECHE — correctif Aadou, correction 1.
 *
 * Il ne contient pas la fleche : il se pose A COTE d'elle, en position absolue, et c'est le
 * parent qui empile les deux. C'est ce qui lui permet de deborder sans deplacer quoi que ce
 * soit — un anneau qui envelopperait la fleche obligerait a reserver la place de sa taille
 * MAXIMALE, donc a ecarter le texte en permanence pour une onde qui ne passe qu'un tiers du
 * temps.
 *
 * ANDROID NE ROGNE PAS LES ENFANTS ABSOLUS QUI DEBORDENT, c'est verifie dans l'application :
 * le badge du menu de signalement sort de sa tuile (`top: -7, right: -3`) et celui de la fiche
 * de lieu de sa carte (`top: -6, right: -6`). Les deux se voient a l'ecran.
 *
 * `pointerEvents="none"` : le bandeau entier est deja non tactile, mais un anneau qui
 * s'etendrait au-dessus d'un bouton le rendrait inoperant la ou il passe. On ne compte pas sur
 * le parent pour une chose aussi facile a garantir ici.
 */
export function HaloFleche({
  taille,
  rayon,
  trait = HALO_TRAIT,
}: {
  /** Le cote du carre qu'occupe la fleche. L'anneau en part, et grandit autour. */
  taille: number;
  /** Rayon des coins : la moitie de la taille pour un cercle, moins pour un cadre arrondi. */
  rayon: number;
  trait?: number;
}) {
  const avance = useHaloPartage();

  /* LES DEUX INTERPOLATIONS LISENT LA MEME VALEUR, donc l'anneau ne peut pas etre grand et
   * opaque a contretemps de lui-meme. */
  const opacity = avance.interpolate({
    inputRange: [0, 1],
    outputRange: [HALO_OPACITE_DEBUT, HALO_OPACITE_FIN],
  });
  const scale = avance.interpolate({
    inputRange: [0, 1],
    outputRange: [HALO_ECHELLE_DEBUT, HALO_ECHELLE_FIN],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.anneau,
        {
          width: taille,
          height: taille,
          borderRadius: rayon,
          borderWidth: trait,
          opacity,
          transform: [{ scale }],
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  anneau: {
    position: 'absolute',
    /* POSE SUR LA FLECHE, PAS A COTE : le parent mesure exactement `taille`, l'anneau aussi,
     * et il part donc du coin haut-gauche pour la recouvrir pile. C'est de ce carre-la que
     * l'echelle le fait grandir, par son centre. Sans ces deux zeros, React Native le placerait
     * a sa position << statique >> — celle qu'il aurait eue dans le flux — et l'anneau
     * apparaitrait decale d'une fleche vers le bas des que le parent a un autre enfant. */
    top: 0,
    left: 0,
    borderColor: OR_FLECHE,
    /* EVIDE, ET C'EST TOUT LE PROPOS : un disque dore derriere une fleche doree efface la
     * fleche. Voir l'en-tete de navigation/haloFleche.ts. */
    backgroundColor: 'transparent',
  },
});
