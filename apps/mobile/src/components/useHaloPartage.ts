import { useEffect } from 'react';
import { Animated, Easing } from 'react-native';
import { HALO_MS } from '../navigation/haloFleche';

/**
 * ================================================================================
 * L'HORLOGE UNIQUE DU HALO — << animation synchronisee >>
 * ================================================================================
 *
 *   << Grande fleche + petite fleche ACTIVE (badge orange) → dorees + halo ensemble
 *   (animation synchronisee) >>
 *
 * C'EST LE MEME MONTAGE QUE useClignotementPartage, ET POUR LA MEME RAISON. Une
 * `Animated.Value` par composant donne une horloge par composant ; tant que les deux naissent
 * a la meme image elles sont en phase, et le defaut reste invisible. Mais la miniature active
 * APPARAIT et DISPARAIT avec la zone de declenchement — c'est sa definition meme — donc elle
 * nait a une image quelconque, au milieu du cycle de la grande. Deux anneaux qui pulsent a
 * contretemps dans le meme bandeau se disputent le regard exactement quand il faut le poser
 * sur la route.
 *
 * Une seule valeur, declaree au niveau du MODULE : il n'y a plus de phase a accorder, il n'y a
 * plus qu'une phase.
 *
 * POURQUOI UNE HORLOGE DE PLUS, ET NON CELLE DU CLIGNOTEMENT. Les deux n'ont ni la meme duree
 * — 1300 ms contre 500 — ni la meme forme : le clignotement fait l'aller-retour (`sequence` de
 * deux `timing`), le halo RECOMMENCE a zero a chaque cycle, parce qu'une onde qui part ne
 * revient pas en arriere. La rangee de voies, elle, continue de lire l'horloge du
 * clignotement : son document ne parle pas d'elle.
 *
 * `Easing.out` ET NON `inOut` : l'onde avance vite puis s'etale, comme une onde reelle. Avec
 * `inOut` elle demarrerait lentement, ce qui donne un halo qui hesite au lieu d'un halo qui
 * jaillit.
 *
 * `useNativeDriver: true` : l'opacite et l'echelle vivent toutes deux dans la couche graphique.
 * C'est ce qui permet a l'anneau de rester regulier pendant que la carte se redessine et que
 * le GPS arrive — c'est-a-dire precisement ce que son document reproche a AlphaAnimation.
 */

/** L'unique valeur animee du halo : zero au debut du cycle, un a la fin. */
const valeur = new Animated.Value(0);

let boucle: Animated.CompositeAnimation | null = null;
let abonnes = 0;

/**
 * Rend l'avancement partage du halo, de 0 a 1. A appeler SANS CONDITION, avant tout `return`
 * du composant : c'est un hook, et React compte les hooks. Le 20 novembre, un hook appele
 * conditionnellement a demonte l'arbre entier en pleine navigation — ecran noir au volant.
 */
export function useHaloPartage(): Animated.Value {
  useEffect(() => {
    abonnes += 1;
    if (abonnes === 1) {
      boucle = Animated.loop(
        Animated.timing(valeur, {
          toValue: 1,
          duration: HALO_MS,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        /* `resetBeforeIteration` est vrai par defaut, ce qui est bien ce qu'on veut :
         * << animator.repeatMode = ObjectAnimator.RESTART >>. */
      );
      boucle.start();
    }
    return () => {
      abonnes -= 1;
      if (abonnes === 0) {
        boucle?.stop();
        boucle = null;
        /* REMISE AU DEBUT DU CYCLE EN PARTANT. Une valeur laissee en fin de course ferait
         * apparaitre le prochain anneau deja efface et deja grand, le temps que la boucle
         * reprenne — une onde a l'envers. */
        valeur.setValue(0);
      }
    };
  }, []);

  return valeur;
}
