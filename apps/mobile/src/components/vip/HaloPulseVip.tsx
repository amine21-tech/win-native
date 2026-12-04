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
 *
 * ================================================================================
 * IL SERT AUSSI LA FICHE PARTENAIRE — CORRECTIF AADOU, CORRECTION 3
 * ================================================================================
 *
 *   << Ajouter — box-shadow / elevation doree : 0 0 0 3px #F0B429 + glow rgba(240,180,41,0.6) >>
 *
 * SA PREMIERE MOITIE EST LA BORDURE (`vip.cardStroke`, trois points) ; sa seconde est ce halo.
 * Le meme mecanisme sert donc deux objets, et il ne fallait surtout pas en ecrire un second :
 * deux lueurs dorees ecrites separement finissent par respirer a deux rythmes differents dans
 * la meme application.
 *
 * MAIS LA FICHE EST COLLEE AU BAS ET AUX COTES DE L'ECRAN, et une lueur n'a nulle part ou
 * aller de ces trois cotes-la : ce qui deborde d'un bord d'ecran n'est pas rogne, il est
 * simplement hors de vue. C'est au-DESSUS que le halo se voit, sur la carte, et c'est
 * exactement l'endroit que sa page 4 designe de sa fleche. D'ou `collerEnBas`, qui ramene le
 * bas des anneaux au ras de la fiche plutot que de les envoyer sous l'ecran.
 */
export function HaloPulseVip({
  /** Rayon des coins de la carte entouree. La carte de profil a celui du theme. */
  rayon = radius.lg,
  /** Ramene le bas des anneaux au ras du parent, pour une feuille posee sur le bord bas. */
  collerEnBas = false,
  /**
   * L'or de la lueur. Par defaut celui de la carte de PROFIL (#C8880E, maquette du 1er
   * decembre) ; la fiche partenaire passe le sien, que son propre document chiffre autrement.
   * Voir HALO_COULEUR_PARTENAIRE dans degradeDore.ts.
   */
  couleur = HALO_COULEUR,
  /** L'opacite du premier anneau. La fiche partenaire demande 0,6 ; le profil n'en chiffre pas. */
  alpha = 0.5,
}: {
  rayon?: number;
  collerEnBas?: boolean;
  couleur?: string;
  alpha?: number;
} = {}) {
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
              bottom: collerEnBas ? 0 : -ecart,
              left: -ecart,
              borderRadius: rayon + ecart,
              borderColor: couleur,
              /* LE PLUS PROCHE EST LE PLUS FRANC. Une lueur s'eteint en s'eloignant de sa
               * source : trois anneaux d'egale intensite donneraient une cible, pas un halo. */
              opacity: Animated.multiply(pulse, alpha / (i + 1)),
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
    /* LA COULEUR EST ICI POUR LE CAS OU LA PROPRIETE NE SERAIT PAS PASSEE, et elle est
     * surchargee juste au-dessus par `couleur`. Une feuille de style sans couleur de bordure
     * dessinerait du noir si la propriete venait a manquer. */
    borderColor: HALO_COULEUR,
    backgroundColor: 'transparent',
  },
});
