import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { palette } from '../theme';

/**
 * LA PASTILLE « ★ VIP » — document « Trois points », point 2, decembre 2026.
 *
 *   << Badge « ★ VIP » : pastille entierement arrondie, degrade dore horizontal de #7A4D00
 *   (gauche) a #F0B429 (droite), texte « ★ VIP » blanc, gras, un peu plus petit que
 *   « Emploi » ; marges interieures d'environ 8 dp (cotes) et 4 dp (haut/bas). >>
 *
 * UN SEUL COMPOSANT POUR LES DEUX ENDROITS, et c'est la raison d'etre de ce fichier. La
 * maquette montre la meme pastille sur le bouton de l'accueil ET dans l'en-tete vert de la
 * page qu'il ouvre ; le document le dit en toutes lettres : << meme presentation dans l'en-tete
 * vert >>. Deux copies auraient diverge a la premiere retouche — c'est deja arrive au mot
 * « Emploi » lui-meme, qui est reste « Emploi ★ VIP » sur l'accueil pendant que la page
 * s'appelait « Emploi & VIP ».
 *
 * LES COULEURS SONT CELLES DE LA PALETTE, pas des copies. `gold700` vaut exactement #7A4D00 et
 * `gold300` exactement #F0B429, les deux valeurs du document. Les recopier ici en dur aurait
 * fige dans un composant ce que le theme porte deja, et ouvert l'ecart habituel : une retouche
 * de la palette que cette pastille seule n'aurait pas suivie.
 *
 * ELLE NE SUIT PAS LE THEME CLAIR/SOMBRE, et c'est voulu : c'est une MARQUE. Du blanc sur un
 * degrade dore se lit sur les deux fonds, et une marque qui change de couleur la nuit n'est
 * plus une marque. Le fond est le sien, pas celui de l'ecran.
 */
export function BadgeVip({ taille = 11 }: { taille?: number }) {
  const { t } = useTranslation();
  return (
    <LinearGradient
      colors={[palette.light.gold700, palette.light.gold300]}
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={styles.pastille}
    >
      <Text style={[styles.texte, { fontSize: taille }]} numberOfLines={1}>
        {t('jobs.vipChip')}
      </Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  pastille: {
    /* « Entierement arrondie » : un rayon plus grand que la moitie de la hauteur, quelle que
       soit la taille du texte — c'est ce que fait `999` et c'est ce que le document ecrit. */
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texte: { color: '#FFFFFF', fontWeight: '800' },
});
