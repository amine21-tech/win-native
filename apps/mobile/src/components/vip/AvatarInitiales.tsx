import { StyleSheet, Text } from 'react-native';
import { COULEURS_CADRE } from './degradeDore';
import { initialesDe } from './initiales';

/**
 * L'AVATAR EN TEXTE, A LA PLACE DE L'EMOJI — maquette 2 du 1er decembre.
 *
 *   << Avatar : Initiales texte (AM) sur fond sombre — plus propre que l'emoji tournant. >>
 *
 * SA PLAINTE PORTE SUR L'EMOJI, ET ELLE EST JUSTE. Le cadre dore tournait autour d'un 👤, un
 * glyphe dont le dessin change d'un Android a l'autre — gris plat ici, bleu arrondi la. C'est
 * le meme raisonnement qui avait fait remplacer les fleches de navigation par des traces le 29
 * octobre : ce qui doit etre reconnu ne peut pas dependre de la police du telephone.
 *
 * LA REGLE EST DANS initiales.ts, SANS REACT, et c'est la qu'il faut lire pourquoi aucun nom
 * n'existe aujourd'hui dans WIN et ce qui s'affiche a la place.
 */
export function AvatarInitiales({ nom }: { nom?: string | null }) {
  return (
    <Text style={styles.texte} allowFontScaling={false} numberOfLines={1}>
      {initialesDe(nom)}
    </Text>
  );
}

const styles = StyleSheet.create({
  /* L'OR LE PLUS CLAIR, comme les trois etoiles : ces lettres sont posees sur le fond sombre du
   * rond, a l'interieur de l'anneau dore. Prises dans l'or fonce du cadre elles s'y
   * confondraient — c'est la meme raison qu'au 29 novembre pour les etoiles. */
  texte: {
    color: COULEURS_CADRE[0],
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
});
