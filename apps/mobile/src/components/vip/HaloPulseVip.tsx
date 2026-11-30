import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { HALO_ANNEAUX, HALO_COULEUR, PULSE_MIN, PULSE_MS } from './degradeDore';
import { radius } from '../../theme';

/**
 * LE HALO DORE QUI RESPIRE AUTOUR DE LA CARTE VIP — maquette 2 du 1er decembre.
 *
 *   << Halo flash : box-shadow 14px + 30px + 55px — animation pulse 2.5s ease-in-out. >>
 *
 * TROIS ANNEAUX ET NON UNE OMBRE, ET C'EST LA CORRECTION REELLE : Android ignore `shadowColor`
 * et `shadowRadius`. Le halo ecrit le 29 novembre n'a donc jamais ete rendu sur son telephone —
 * voir degradeDore.ts, qui porte le diagnostic complet. Trois bordures concentriques de plus en
 * plus pales font, elles, exactement ce qu'on attend d'une lueur, sur les deux systemes.
 *
 * ILS SONT TRANSPARENTS AU CENTRE. Un enfant est toujours dessine PAR-DESSUS le fond de son
 * parent : un halo plein teindrait la carte entiere en or. Chaque anneau n'est donc qu'une
 * bordure, sans fond — le contenu de la carte reste intact dessous.
 *
 * UNE SEULE VALEUR ANIMEE POUR LES TROIS, pour la meme raison que les deux fleches de
 * navigation : trois lueurs qui respireraient chacune a son rythme feraient trois halos au lieu
 * d'un. C'est la lecon du 28 novembre, et elle vaut partout.
 *
 * `pointerEvents="none"` SUR CHAQUE ANNEAU : ils debordent de la carte et passeraient sinon
 * par-dessus le fond cliquable qui ferme le panneau. Un halo n'attrape pas les doigts.
 */
export function HaloPulseVip() {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: PULSE_MIN,
          duration: PULSE_MS / 2,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: PULSE_MS / 2,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    boucle.start();
    return () => boucle.stop();
  }, [pulse]);

  return (
    <>
      {HALO_ANNEAUX.map((ecart, i) => (
        <Animated.View
          key={ecart}
          pointerEvents="none"
          style={[
            styles.anneau,
            {
              top: -ecart,
              right: -ecart,
              bottom: -ecart,
              left: -ecart,
              borderRadius: radius.lg + ecart,
              /* LE PLUS PROCHE EST LE PLUS FRANC. Une lueur s'eteint en s'eloignant de sa
               * source : trois anneaux d'egale intensite donneraient une cible, pas un halo. */
              opacity: Animated.multiply(pulse, 0.5 / (i + 1)),
            },
          ]}
        />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  anneau: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: HALO_COULEUR,
    backgroundColor: 'transparent',
  },
});
