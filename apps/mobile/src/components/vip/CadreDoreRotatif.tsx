import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import {
  EPAISSEUR_CADRE,
  ESPACE_INTERIEUR,
  HALO_COULEUR,
  HALO_RAYON,
  segmentsCadre,
  TOUR_MS,
} from './degradeDore';

type Props = {
  /** Diametre total du cadre, halo non compris. */
  taille: number;
  /** Ce qui est encadre : la photo de profil, ou l'icone a defaut. */
  children: React.ReactNode;
};

/**
 * ================================================================================
 * LE CADRE DORE TOURNANT DU PROFIL VIP — CORRECTION 4 DU 28 NOVEMBRE
 * ================================================================================
 *
 *   << Le profil VIP se distingue du profil standard par un cadre dore degrade, un badge et un
 *   halo lumineux. [...] Degrade conic-gradient or rotatif [...] le conic-gradient tourne
 *   lentement en continu (rotation animee 8 secondes/tour). >>
 *
 * CE QUI TOURNE, ET CE QUI NE TOURNE PAS. L'anneau tourne ; la photo, non. Les deux sont donc
 * des vues separees et superposees, et la photo est posee PAR-DESSUS l'anneau en position
 * absolue. Les mettre l'une dans l'autre ferait tourner le visage avec le cadre — ce qui se
 * remarque en une seconde et donne le tournis.
 *
 * `useNativeDriver: true` EST INDISPENSABLE ICI, pas une optimisation. Une rotation continue de
 * huit secondes qui repasse par le pont JavaScript a chaque image saccade des que la carte se
 * redessine, et ce panneau s'ouvre par-dessus une carte vivante. Avec le pilote natif,
 * l'animation vit dans la couche graphique et ne depend plus de ce que fait l'application.
 *
 * LE DEGRADE LUI-MEME EST AILLEURS : voir degradeDore.ts, qui n'importe rien et se verifie sans
 * telephone. Ce fichier ne fait que le dessiner et le faire tourner.
 */
export function CadreDoreRotatif({ taille, children }: Props) {
  const tour = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const boucle = Animated.loop(
      Animated.timing(tour, {
        toValue: 1,
        duration: TOUR_MS,
        /* LINEAIRE, ET SURTOUT PAS `ease` : une rotation en boucle qui accelere et ralentit a
         * chaque tour se voit comme un a-coup au moment ou elle se reboucle. */
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    boucle.start();
    return () => boucle.stop();
  }, [tour]);

  const rotation = tour.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const arcs = segmentsCadre(taille, EPAISSEUR_CADRE);
  const interieur = EPAISSEUR_CADRE + ESPACE_INTERIEUR;
  const diametreInterieur = taille - interieur * 2;

  return (
    /* LE HALO EST SUR LA VUE EXTERIEURE, et non sur l'anneau : porte par une vue qui tourne, il
     * tournerait avec elle, et une ombre qui tourne autour d'un visage est exactement l'effet
     * que personne ne demande. `elevation` est le chemin Android, `shadow*` le chemin iOS :
     * les deux sont declares parce que les deux existent. */
    <View
      style={[
        styles.halo,
        {
          width: taille,
          height: taille,
          borderRadius: taille / 2,
          shadowColor: HALO_COULEUR,
          shadowRadius: HALO_RAYON,
        },
      ]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: rotation }] }]}>
        <Svg width={taille} height={taille}>
          {arcs.map((arc, i) => (
            <Path
              key={i}
              d={arc.chemin}
              stroke={arc.couleur}
              strokeWidth={EPAISSEUR_CADRE}
              /* `round` ferme proprement les extremites de chaque arc : en `butt`, les coupes
               * droites laissent voir une facette a chaque jointure. */
              strokeLinecap="round"
              fill="none"
            />
          ))}
        </Svg>
      </Animated.View>

      {/* << avec 2dp d'espace blanc interieur >> : c'est ce `backgroundColor` qui le dessine,
          en laissant depasser l'anneau de deux points tout autour de la photo. */}
      <View
        style={[
          styles.interieur,
          {
            top: interieur,
            left: interieur,
            width: diametreInterieur,
            height: diametreInterieur,
            borderRadius: diametreInterieur / 2,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  halo: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.9,
    shadowOffset: { width: 0, height: 0 },
    elevation: 16,
  },
  interieur: {
    position: 'absolute',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
