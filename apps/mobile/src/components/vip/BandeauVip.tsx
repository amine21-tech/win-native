import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import { palette, spacing } from '../../theme';

/**
 * ================================================================================
 * LE BANDEAU D'EN-TETE DE LA FICHE PARTENAIRE — CORRECTIF AADOU, CORRECTION 3
 * ================================================================================
 *
 *   << Ajouter — Bandeau header gradient : #7A4D00 → #F0B429 avec label '★ WIN VIP' >>
 *
 * IL PREND LA PLACE DU TRAIT JAUNE, ET CE N'EST PAS UNE COINCIDENCE. Sa correction demande
 * dans la meme page de supprimer << le separateur horizontal jaune (View de hauteur 3dp,
 * couleur #F0B429) >> et d'ajouter ce bandeau. Les deux lignes se suivent dans son tableau, et
 * sa capture montre pourquoi : le trait jaune flottait entre la poignee et le badge, sans
 * toucher les bords, a cote d'une carte qui portait deja une bordure doree complete. Il
 * repetait une information sans la porter.
 *
 * CE TRAIT ETAIT LE LISERE DORE ANIME, demande le 19 novembre (<< amelioration 1 >>) et
 * retravaille au point B du correctif v2. Il n'a pas ete supprime par erreur ni par
 * simplification : c'est lui, exactement — trois points de haut, #F0B429 — qu'il designe. Le
 * composant LisereDore.tsx reste en place et continue de servir en tete des resultats de
 * recherche, ou rien ne fait double emploi avec lui.
 *
 * ================================================================================
 * IL VA D'UN BORD A L'AUTRE, ET IL FAUT L'Y FORCER
 * ================================================================================
 *
 * La fiche porte seize points de marge interne a gauche et a droite. Un enfant ordinaire s'y
 * trouve donc rentre de seize points de chaque cote — c'est precisement ce qui donnait au
 * lisere son air de trait pose au milieu de rien. Un BANDEAU D'EN-TETE, lui, touche les bords :
 * d'ou les marges negatives, qui annulent celles du parent au lieu de les contourner.
 *
 * L'ETOILE EST UN CARACTERE, PAS UNE IMAGE, et le libelle n'est pas traduit : << WIN VIP >>
 * s'ecrit de la meme facon dans les cinq langues de l'application, et c'est un nom.
 */

/** Hauteur du bandeau. Assez pour porter le libelle sans ecraser la fiche. */
export const HAUTEUR_BANDEAU_VIP = 34;

export function BandeauVip() {
  return (
    <View style={styles.cadre}>
      <LinearGradient
        /* LE DEGRADE VA DU BRUN D'OR AU DORE CLAIR, DE GAUCHE A DROITE — l'ordre de son
         * document et celui de sa maquette. Le libelle est pose sur la moitie sombre, ou le
         * blanc se lit ; sur la moitie claire il aurait fallu le passer en brun, et un libelle
         * qui change de couleur au milieu d'un mot ne se lit plus du tout. */
        colors={[palette.light.gold700, palette.light.gold300]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.fond}
      >
        <Text style={styles.libelle} numberOfLines={1} allowFontScaling={false}>
          ★  WIN VIP
        </Text>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  /* LES MARGES NEGATIVES ANNULENT LE `paddingHorizontal` DE LA FICHE : seize points a gauche,
   * seize a droite. Sans elles le bandeau serait un rectangle flottant, c'est-a-dire le defaut
   * meme qu'il vient corriger. */
  cadre: {
    marginHorizontal: -spacing.lg,
    marginBottom: spacing.sm,
  },
  fond: {
    height: HAUTEUR_BANDEAU_VIP,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  /* BLANC ET GRAS. Le fond est sombre a gauche, ou le libelle commence ; c'est la seule
   * couleur qui tienne sur toute la longueur du degrade si le texte venait a s'allonger. */
  libelle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800' as const,
    letterSpacing: 1,
  },
});
