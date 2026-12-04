import { StyleSheet, View } from 'react-native';
import { FlecheManoeuvre } from './FlecheManoeuvre';
import { HaloFleche } from './HaloFleche';
import { ORANGE_BADGE, TAILLE_BADGE, TAILLE_MINIATURE } from '../navigation/petitesFleches';
import { HALO_RAYON_MINI, HALO_TRAIT_MINI, OR_FLECHE } from '../navigation/haloFleche';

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
 * ================================================================================
 * ELLE EST DOREE ET ELLE PORTE SON ANNEAU — CORRECTIF AADOU, CORRECTION 1
 * ================================================================================
 *
 *   << Grande fleche + petite fleche ACTIVE (badge orange) → dorees + halo ensemble
 *   (animation synchronisee) >>
 *
 * ELLE NE S'AFFICHE QUE DANS LA ZONE DE DECLENCHEMENT — c'est le bandeau qui en decide, et ce
 * n'a pas change. Comme elle n'existe QUE la, sa couleur doree et son anneau n'ont pas de
 * condition a porter : hors de la zone, il n'y a pas de miniature active du tout. C'est
 * l'inverse de la grande fleche, qui reste affichee en permanence et doit donc savoir
 * redevenir blanche.
 *
 * L'ANNEAU EST UN CADRE ARRONDI ET NON UN CERCLE, comme sur sa maquette de la page 1 : un
 * cercle autour d'un carre de vingt-deux points laisse quatre coins vides et parait flotter.
 *
 * ELLE NE PORTE PAS SA PROPRE HORLOGE. L'anneau lit `useHaloPartage`, la valeur unique du
 * module, exactement comme celui de la grande fleche. Si ce composant lancait sa propre
 * boucle, nous recreerions la seconde horloge que la correction du 28 novembre a supprimee —
 * et les deux anneaux pulseraient en alternance.
 */
export function PetiteFlecheActive({ type }: { type: number }) {
  return (
    <View style={styles.cadre}>
      <HaloFleche taille={TAILLE_MINIATURE} rayon={HALO_RAYON_MINI} trait={HALO_TRAIT_MINI} />
      <FlecheManoeuvre type={type} size={TAILLE_MINIATURE} couleur={OR_FLECHE} />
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
