import { StyleSheet, Text, View } from 'react-native';
import { COULEURS_CADRE, NOMBRE_ETOILES } from './degradeDore';

/**
 * ================================================================================
 * LES TROIS ETOILES DU PROFIL VIP — MAQUETTE DE LA PAGE 6, 29 NOVEMBRE
 * ================================================================================
 *
 * La fiche VIP de sa maquette empile cinq choses sous la photo, dans cet ordre : le badge
 * << ★ VIP ★ >> pose sur le bas du cadre, PUIS UNE RANGEE DE TROIS ETOILES DOREES, puis le nom,
 * puis << Membre VIP >>, puis les points.
 *
 * CETTE RANGEE MANQUAIT. Les specifications ecrites de la page 6 ne la mentionnent pas — elles
 * nomment le cadre, l'epaisseur, le halo, le badge, le fond et l'animation — et c'est l'image,
 * agrandie, qui la montre. C'est la raison pour laquelle il a renvoye la page en demandant
 * << ce design exactement >> : le tableau ne dit pas tout ce que le dessin contient.
 *
 * TROIS, ET PAS UN NOMBRE QUI VARIE. Ce ne sont pas des etoiles de notation — la fiche porte
 * deja ses points juste en dessous. Ce sont trois marques fixes, comme les galons d'un rang.
 * Les faire dependre d'un score les rendrait parfois vides, et une rangee d'etoiles eteintes
 * sous un badge VIP dirait exactement le contraire de ce que la fiche annonce.
 */
export function EtoilesVip() {
  return (
    <View style={styles.rangee}>
      {Array.from({ length: NOMBRE_ETOILES }, (_, i) => (
        <Text key={i} style={styles.etoile} allowFontScaling={false}>
          ★
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rangee: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginTop: 8,
  },
  /* L'OR LE PLUS CLAIR DU CADRE, et non le fonce : ces etoiles sont petites et posees sur le
   * fond dore sombre de la carte. Prises dans le #C8880E du cadre, elles s'y confondraient. */
  etoile: { color: COULEURS_CADRE[0], fontSize: 13, lineHeight: 15 },
});
