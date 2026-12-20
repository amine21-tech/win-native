import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, spacing } from '../theme';

type Props = {
  /** La carte doree : ouvre la presentation WIN VIP (ecran 3 du document). */
  onVip: () => void;
};

/**
 * LES DEUX CARTES EN TETE DU MODULE EMPLOI — ecran 2 du document de decembre 2026.
 *
 *   << Page Emploi & VIP : deux cartes en haut (Emploi vert, VIP dore), puis les annonces
 *   d'emploi visibles en dessous, avec « Publier une offre ». >>
 *
 * POURQUOI ELLES SONT POSEES DANS L'ECRAN EXISTANT, ET NON DANS UN ECRAN DE PLUS.
 *
 * La maquette montre une page unique : les deux cartes, puis la liste des annonces, puis le
 * bouton de publication. Cette liste, ses filtres, son curseur de rayon et son bouton existent
 * deja et fonctionnent. Creer une page intermediaire aurait donc duplique l'une des deux — ou
 * ajoute un ecran que le client devrait traverser pour atteindre ce qu'il atteignait d'un
 * doigt. On ajoute donc la bande des deux cartes EN HAUT de l'ecran Emploi, ce qui donne
 * exactement la page dessinee, sans rien deplacer de ce qui marche.
 *
 * LA CARTE EMPLOI N'EST PAS UN BOUTON, et c'est voulu : les annonces sont juste dessous, dans
 * la meme page. Un bouton qui ne mene nulle part parce qu'on y est deja est une promesse vide.
 * Elle indique ou l'on se trouve ; la doree, elle, ouvre l'autre parcours.
 *
 * LES COULEURS SONT FIGEES, comme dans tout le module Emploi : c'est la regle posee le
 * 26 octobre apres un ecran devenu illisible en mode nuit. La couleur d'un texte suit le fond
 * SUR LEQUEL IL EST POSE, et ce fond-ci est blanc de jour comme de nuit.
 */

const VERT = '#0B5B2C';
/** Le dore du document (3 bis), deja utilise par le bouton de publication du module. */
const OR = '#D4A017';
/** Le creme du document (3 bis) : << fond creme (#FFF6DC) >>. */
const CREME = '#FFF6DC';
const OR_SOMBRE = '#8A6A10';
const FOND = '#FFFFFF';
const TEXTE_DOUX = '#5E6B64';

export function CartesEmploiVip({ onVip }: Props) {
  const { t } = useTranslation();

  return (
    <View style={styles.rangee}>
      <View style={[styles.carte, { backgroundColor: FOND, borderColor: VERT }]}>
        <Text style={styles.icone}>💼</Text>
        <Text style={[styles.titre, { color: VERT }]}>{t('emploiVip.carteEmploiTitre')}</Text>
        <Text style={styles.sous}>{t('emploiVip.carteEmploiSous')}</Text>
      </View>

      <Pressable
        onPress={onVip}
        accessibilityRole="button"
        accessibilityLabel={t('emploiVip.carteVipTitre')}
        style={({ pressed }) => [
          styles.carte,
          { backgroundColor: CREME, borderColor: OR, opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <Text style={styles.icone}>★</Text>
        <Text style={[styles.titre, { color: OR_SOMBRE }]}>{t('emploiVip.carteVipTitre')}</Text>
        <Text style={styles.sous}>{t('emploiVip.carteVipSous')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  rangee: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  carte: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: radius.sm,
    padding: spacing.sm,
    minHeight: 84,
  },
  icone: { fontSize: 17, marginBottom: 2 },
  titre: { fontSize: 14, fontWeight: '800' },
  sous: { fontSize: 11, color: TEXTE_DOUX, marginTop: 1 },
});
