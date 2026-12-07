import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, Text, View } from 'react-native';
import { ARRIVEE_PHOTO_HAUTEUR, agePhoto } from '../place/photoArrivee';
import { radius, spacing } from '../theme';
import type { PlacePhoto } from '../shared';

/**
 * ================================================================================
 * LE PANNEAU PHOTO DE L'ARRIVEE — document « Flèches v2 », page 3
 * ================================================================================
 *
 *   << Affichage : panneau photo en overlay : largeur pleine, hauteur ~160dp, en haut du
 *   bandeau navigation. >> Sa maquette montre dessous : << Cafereria · Draa El Mizan >> puis
 *   << Photo WIN · il y a 2 jours >>.
 *
 * IL EST DANS LE BANDEAU ET NON POSE DESSUS, et ce n'est pas une liberte prise avec sa phrase
 * — c'est sa phrase meme : << en haut du bandeau navigation >>. Un panneau flottant par-dessus
 * recreerait le SECOND CADRE VERT que le client a fait retirer le 1er novembre, en disant
 * qu'il << gene toute la navigation >> : deux cadres l'un sous l'autre, c'est deux fois le
 * meme objet, et le regard doit choisir lequel lire. Ici il n'y a qu'un cadre, qui s'allonge
 * vers le bas le temps de l'arrivee.
 *
 * SA HAUTEUR EST COMPTEE AUTOMATIQUEMENT. Le bandeau mesure sa propre hauteur par `onLayout`
 * et la remonte a l'ecran de carte, qui en deduit ou poser la colonne de boutons et le trace.
 * Etre DANS le bandeau suffit donc a ce que tout le reste descende de cent soixante points —
 * un panneau flottant aurait recouvert la colonne, qui est le defaut du 22 novembre.
 *
 * << Vous etes arrive(e) ! >> N'EST PAS ECRIT ICI, et pourtant sa maquette le montre : c'est
 * PanneauDirection qui l'affiche deja, juste dessous, des que la derniere manoeuvre est
 * passee. L'ecrire une seconde fois le mettrait deux fois dans le meme cadre.
 */
export function PhotoArrivee({
  photo,
  nom,
  sousTitre,
  maintenant,
}: {
  photo: PlacePhoto;
  /** Le nom du lieu — << Cafereria >> sur sa maquette. */
  nom: string;
  /** La ville, ou ce qui la remplace — << Draa El Mizan >>. Vide quand on ne la connait pas. */
  sousTitre: string | null;
  /** L'instant de reference pour l'age de la photo, en millisecondes. */
  maintenant: number;
}) {
  const { t } = useTranslation();
  const age = agePhoto(photo.createdAt, maintenant);

  /* LA MENTION, EN DEUX MORCEAUX : << Photo WIN >> toujours, l'age seulement s'il est connu.
   * Un serveur qui n'a pas encore le deploiement de cette page ne renvoie pas de date, et une
   * date inventee serait pire qu'une absence. Voir place/photoArrivee.ts. */
  const mention = age
    ? `${t('nav.photoWin')} · ${t(`nav.photoAge_${age.unite}`, { count: age.valeur })}`
    : t('nav.photoWin');

  return (
    <View style={styles.cadre}>
      {/* `thumbUrl` N'EST PAS UTILISE ICI, ET C'EST VOULU : la vignette est taillee pour le
          carousel de la fiche, soit quelques dizaines de points. Etiree sur toute la largeur
          d'un telephone, elle serait floue — et une photo floue a l'arrivee ne dit plus de
          quel commerce il s'agit, qui est la seule raison de l'afficher. */}
      <Image
        source={{ uri: photo.url }}
        style={styles.photo}
        resizeMode="cover"
        accessible
        accessibilityLabel={nom}
      />
      <View style={styles.legende}>
        <Text style={styles.nom} numberOfLines={1}>
          {sousTitre ? `${nom} · ${sousTitre}` : nom}
        </Text>
        <Text style={styles.mention} numberOfLines={1}>
          {mention}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  /* LES MARGES NEGATIVES ANNULENT LE PADDING DU BANDEAU : << largeur pleine >> veut dire d'un
   * bord de l'ecran a l'autre, et le bandeau ecarte ses enfants de `spacing.lg`. Sans elles,
   * la photo serait en retrait de seize points de chaque cote. */
  cadre: {
    marginHorizontal: -spacing.lg,
    marginBottom: spacing.md,
    overflow: 'hidden',
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  /* CENT SOIXANTE POINTS, SA VALEUR, ET UN RECADRAGE PLUTOT QU'UN RAPPORT : la hauteur du
   * bandeau ne doit pas dependre de la forme de la photo trouvee. `cover` rogne, il ne
   * deforme pas — un visage ecrase serait plus choquant qu'un bord coupe. */
  photo: { width: '100%', height: ARRIVEE_PHOTO_HAUTEUR, backgroundColor: 'rgba(0,0,0,0.25)' },
  /* LA LEGENDE EST POSEE SUR LE BAS DE LA PHOTO, dans un voile noir : elle tient dans les cent
   * soixante points au lieu de s'ajouter a eux, et le texte reste lisible sur une photo claire
   * comme sur une photo sombre. */
  legende: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  nom: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' as const },
  mention: { color: 'rgba(255,255,255,0.85)', fontSize: 11, marginTop: 1 },
});
