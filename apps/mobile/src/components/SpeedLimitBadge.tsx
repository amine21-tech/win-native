import { memo, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';
import type { FixListener } from '../navigation/useLiveLocation';
import { RAYON_PASTILLE, TAILLE_PASTILLE } from '../navigation/tailleColonne';

/**
 * Pastille de limite de vitesse reglementaire — transcription de `.limit-badge` (v83, v79 #7) :
 * disque blanc, gros anneau rouge, chiffre noir, « km/h » dessous. Elle clignote des que le
 * vehicule depasse la limite.
 *
 * Elle s'abonne elle-meme au flux de position, comme le compteur de vitesse : une variation de
 * vitesse ne doit re-rendre que cette pastille, jamais l'ecran de carte entier.
 */

const RED = '#C8102E';
/** Tolerance avant de signaler un depassement : le GPS surestime souvent de quelques km/h, et
 * une pastille qui clignote a 51 km/h en ville finit par etre ignoree. */
const OVER_TOLERANCE_KMH = 5;

type Props = {
  /** Limite en km/h, ou `null` quand elle est inconnue — la pastille disparait alors. */
  limitKmh: number | null;
  subscribe: (listener: FixListener) => () => void;
  /** Placement : `top` OU `bottom`. Sous le compteur de vitesse dans les deux cas. */
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  /** Posee par une colonne plutot que par ses propres coordonnees — voir SpeedBadge, meme
   * propriete, meme raison : absente, rien ne change. */
  enColonne?: boolean;
};

export const SpeedLimitBadge = memo(function SpeedLimitBadge({
  limitKmh,
  subscribe,
  top,
  bottom,
  left,
  right,
  enColonne,
}: Props) {
  const [over, setOver] = useState(false);
  const overRef = useRef(false);
  const limitRef = useRef(limitKmh);
  limitRef.current = limitKmh;
  const flash = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    return subscribe((fix) => {
      const limit = limitRef.current;
      const next = limit != null && fix.speedMps * 3.6 > limit + OVER_TOLERANCE_KMH;
      if (overRef.current === next) return;
      overRef.current = next;
      setOver(next);
    });
  }, [subscribe]);

  useEffect(() => {
    if (!over) {
      flash.stopAnimation();
      flash.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(flash, { toValue: 1, duration: 350, useNativeDriver: true }),
        Animated.timing(flash, { toValue: 0, duration: 350, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [over, flash]);

  if (limitKmh == null) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.badge,
        enColonne
          ? styles.enColonne
          : [right != null ? { right } : { left: left ?? 16 }, top != null ? { top } : { bottom }],
        // Le clignotement joue sur l'echelle et non sur la couleur : une animation de couleur
        // ne peut pas utiliser le moteur natif, et ferait travailler le fil JavaScript en pleine
        // navigation — exactement le fil qu'il faut menager.
        { transform: [{ scale: flash.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }] },
      ]}
    >
      <Text style={styles.value}>{limitKmh}</Text>
      <Text style={styles.unit}>km/h</Text>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    /* 50 -> 58 : la colonne entiere est a une seule taille depuis le 29 novembre.
     * Elle GRANDIT, elle ne retrecit pas : le chiffre reste au moins aussi lisible. */
    width: TAILLE_PASTILLE,
    height: TAILLE_PASTILLE,
    borderRadius: RAYON_PASTILLE,
    borderWidth: 5,
    borderColor: RED,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  /* Voir SpeedBadge : on annule le `absolute` pose juste au-dessus, pour que la colonne
   * decide de l'ecart au lieu de le deviner. */
  enColonne: { position: 'relative' as const },
  value: { fontSize: 19, fontWeight: '800', color: '#141816', lineHeight: 21 },
  unit: { fontSize: 7, fontWeight: '700', color: '#6B7570', marginTop: 1, letterSpacing: 0.2 },
});
