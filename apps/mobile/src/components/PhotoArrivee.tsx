import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { ARRIVEE_PHOTO_HAUTEUR, agePhoto } from '../place/photoArrivee';
import { palette, radius, spacing } from '../theme';
import type { PlacePhoto } from '../shared';

/**
 * ================================================================================
 * LE PANNEAU PHOTO DE L'ARRIVEE — « Flèches v2 » page 3, puis « Photo à l'arrivée »
 * ================================================================================
 *
 *   << Affichage : panneau photo en overlay : largeur pleine, hauteur ~160dp, en haut du
 *   bandeau navigation. >> Sa maquette montre dessous : << Cafereria · Draa El Mizan >> puis
 *   << Photo WIN · il y a 2 jours >>.
 *
 *   << Les autres sont visibles en glissant la photo (points sous l'image). La meilleure
 *   s'affiche en premier. >> << pastille or "VIP" si adresse VIP >> << Si une manoeuvre est
 *   annoncee dans les 30 m, la carte photo se reduit a une miniature. >>
 *   (document « Photo a l'arrivee », decembre 2026)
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
 * ================================================================================
 * << VOUS ETES ARRIVE >> ET << TERMINER >> SONT DANS LA CARTE — TRANCHE LE 14 DECEMBRE
 * ================================================================================
 *
 *   << Sa maquette remet "Vous etes arrive" et un bouton "Terminer" dans la carte. Je garde
 *   le meme design de la demande. >>
 *
 * CE PARAGRAPHE DISAIT LE CONTRAIRE HIER, ET IL FAUT SAVOIR POURQUOI. La carte avait ete
 * livree sans ces deux elements, parce que l'application les affiche DEJA : PanneauDirection
 * ecrit << Vous etes arrive >> vingt points dessous, dans le meme cadre vert, et le bouton
 * rouge du bandeau du bas — celui que sa propre maquette garde, marque << Fin >> — termine la
 * navigation. Les reecrire les montrait deux fois, l'un sous l'autre. La question lui a ete
 * posee ; il a repondu que la maquette fait loi.
 *
 * LE DOUBLON EST DONC SUPPRIME DE L'AUTRE COTE, et non ici : quand cette carte est a l'ecran,
 * PanneauDirection se tait a l'arrivee (`arriveeAilleurs`). La phrase reste donc unique, et
 * c'est la carte qui la porte — comme sur sa maquette. Sans photo, rien ne change : le panneau
 * reprend la phrase, exactement comme avant decembre.
 *
 * LE BOUTON DU BAS N'EST PAS RETIRE POUR AUTANT. Sa maquette le garde, et deux sorties valent
 * mieux qu'une au volant : celle qui tombe sous le pouce et celle qu'on vient de lire.
 */
export function PhotoArrivee({
  photos,
  nom,
  sousTitre,
  maintenant,
  vip = false,
  reduite = false,
  arrivee = false,
  onTerminer,
}: {
  /** Les photos de la communaute, LA MEILLEURE EN PREMIER — voir place/photoArrivee.ts. */
  photos: readonly PlacePhoto[];
  /** Le nom du lieu — << Cafereria >> sur sa maquette. */
  nom: string;
  /** La ville, ou ce qui la remplace — << Draa El Mizan >>. Vide quand on ne la connait pas. */
  sousTitre: string | null;
  /** L'instant de reference pour l'age de la photo, en millisecondes. */
  maintenant: number;
  /** Adresse VIP : << pastille or "VIP" >>. */
  vip?: boolean;
  /** Une manoeuvre est annoncee dans les trente metres : la carte cede la place. */
  reduite?: boolean;
  /**
   * EST-ON ARRIVE ? La reponse vient de navigation/arrivee.ts, par l'ecran de carte — c'est la
   * MEME que celle du bandeau, et pas une seconde regle ecrite ici.
   *
   * ELLE N'EST PAS << LA CARTE EST AFFICHEE >>, et la nuance est tout le sujet : la carte
   * s'ouvre a CENT metres, l'arrivee se prononce quand il ne reste plus de manoeuvre a prendre.
   * Entre les deux il y a les derniers metres, ou la photo sert justement a reconnaitre la
   * facade — et ou annoncer l'arrivee serait faux.
   */
  arrivee?: boolean;
  /** Ce que fait << Terminer >> : la meme chose que le bouton rouge du bas, le meme appel. */
  onTerminer?: () => void;
}) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);

  const premiere = photos[0];
  if (!premiere) return null;

  /* L'AGE SUIT LA PHOTO AFFICHEE, et non la premiere de la liste : en glissant sur la
   * deuxieme photo, << il y a 2 jours >> doit parler de celle qu'on regarde. */
  const courante = photos[Math.min(page, photos.length - 1)] ?? premiere;
  const age = agePhoto(courante.createdAt, maintenant);

  /* LA MENTION, EN DEUX MORCEAUX : << Photo WIN >> toujours, l'age seulement s'il est connu.
   * Un serveur qui n'a pas encore le deploiement de cette page ne renvoie pas de date, et une
   * date inventee serait pire qu'une absence. Voir place/photoArrivee.ts. */
  const mention = age
    ? `${t('nav.photoWin')} · ${t(`nav.photoAge_${age.unite}`, { count: age.valeur })}`
    : t('nav.photoWin');

  /* ================================================================================
   * LA FORME REDUITE : << la fleche et la voix ne sont pas genees >>
   * ================================================================================
   *
   * Un dernier virage a prendre vaut mieux qu'une belle facade. La carte ne disparait pas —
   * le conducteur saurait moins ou il va — elle se range sur une seule ligne : la vignette,
   * le nom, et rien d'autre. Ni carousel, ni points, ni mention : tout ce qui demande a etre
   * LU s'en va, tout ce qui se reconnait d'un coup d'oeil reste. */
  if (reduite) {
    return (
      <View style={styles.cadreReduit}>
        <Image
          source={{ uri: courante.thumbUrl ?? courante.url }}
          style={styles.vignette}
          resizeMode="cover"
          accessible
          accessibilityLabel={nom}
        />
        <Text style={styles.nomReduit} numberOfLines={1}>
          {nom}
        </Text>
        {vip ? <Text style={styles.pastilleVipReduite}>{t('place.vipBadge')}</Text> : null}
      </View>
    );
  }

  return (
    <View style={styles.cadre}>
      {/* LA ZONE DE L'IMAGE EST UN BLOC A ELLE, ET CE N'EST PAS UN ENVELOPPAGE DE CONFORT.
          La legende et les points sont poses en absolu sur le BAS de leur parent. Tant que la
          carte ne contenait que la photo, ce parent etait la carte entiere et tout tombait
          juste. Le bouton << Terminer >> s'ajoute SOUS la photo : sans ce bloc, la legende
          descendrait se coller au bas du bouton, et les points iraient se poser dessus. */}
      <View style={styles.zonePhoto}>
        {/* `thumbUrl` N'EST PAS UTILISE ICI, ET C'EST VOULU : la vignette est taillee pour le
            carousel de la fiche, soit quelques dizaines de points. Etiree sur toute la largeur
            d'un telephone, elle serait floue — et une photo floue a l'arrivee ne dit plus de
            quel commerce il s'agit, qui est la seule raison de l'afficher.
            LA FORME REDUITE, ELLE, S'EN SERT : a soixante-quatre points de large, la vignette
            est nette et descend dix fois plus vite. */}
        {photos.length === 1 ? (
          <Image
            source={{ uri: premiere.url }}
            style={[styles.photo, { width }]}
            resizeMode="cover"
            accessible
            accessibilityLabel={nom}
          />
        ) : (
          /* LE GLISSEMENT : une page par photo, et l'index retenu a la fin du mouvement — non
           * pendant, qui ferait sauter les points au moindre frottement du doigt. */
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
              const suivante = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
              setPage(Math.max(0, Math.min(suivante, photos.length - 1)));
            }}
          >
            {photos.map((p) => (
              <Image
                key={p.id}
                source={{ uri: p.url }}
                style={[styles.photo, { width }]}
                resizeMode="cover"
                accessible
                accessibilityLabel={nom}
              />
            ))}
          </ScrollView>
        )}

        {/* << pastille or "VIP" si adresse VIP >> — en haut a droite, comme sa maquette. */}
        {vip ? (
          <View style={styles.coinVip}>
            <Text style={styles.pastilleVip}>{t('place.vipBadge')}</Text>
          </View>
        ) : null}

        <View style={styles.legende}>
          {/* << ■ Vous etes arrive(e) ! >> EN TETE DE LA LEGENDE, comme sa maquette : la phrase
              d'abord, le nom du lieu ensuite, la mention de la photo en dernier. L'ordre compte —
              on apprend qu'on est arrive, PUIS ou l'on est.

              LE MEME LIBELLE QUE LE PANNEAU, et non un second texte : `nav.arrived` existe dans
              les cinq langues depuis le premier jour de la navigation. Ecrire ici une variante
              donnerait deux phrases d'arrivee a traduire, et un jour deux phrases differentes. */}
          {arrivee ? (
            <Text style={styles.arrivee} numberOfLines={1}>
              🏁  {t('nav.arrived')}
            </Text>
          ) : null}
          <Text style={styles.nom} numberOfLines={1}>
            {sousTitre ? `${nom} · ${sousTitre}` : nom}
          </Text>
          <Text style={styles.mention} numberOfLines={1}>
            {mention}
          </Text>
      </View>

      {/* << points sous l'image >> — seulement s'il y a plusieurs photos : un point unique ne
          dirait rien a personne et ferait croire a un bouton. */}
      {photos.length > 1 ? (
        <View style={styles.points} pointerEvents="none">
          {photos.map((p, i) => (
            <View key={p.id} style={[styles.point, i === page ? styles.pointActif : null]} />
          ))}
        </View>
      ) : null}
      </View>

      {/* ================================================================================
          << TERMINER >> — LE BOUTON DE SA MAQUETTE, SOUS LA PHOTO
          ================================================================================

          IL EST DANS LE FLUX ET NON POSE SUR L'IMAGE, pour deux raisons. La photo sert a
          reconnaitre la facade : un bouton pose dessus en cache le quart. Et un bouton qui
          flotte au-dessus d'un carousel qui glisse se declenche au doigt qui faisait glisser.

          IL N'APPARAIT QU'A L'ARRIVEE, et le cadre grandit de sa hauteur a ce moment-la. Le
          bandeau mesure sa propre hauteur par `onLayout` et la remonte a l'ecran de carte : la
          colonne des dix boutons et le trace descendent donc tout seuls, sans qu'aucun nombre
          soit ecrit ici. C'est la meme mecanique que la carte elle-meme.

          LE MEME ROUGE QUE << Fin >>, ET LE MEME APPEL. Deux boutons qui coupent la navigation
          doivent se reconnaitre au premier coup d'oeil ; une seconde couleur ferait croire a
          une seconde action. `trip.close` est deja traduit dans les cinq langues — c'est le
          << Terminer >> du resume de trajet, le meme mot pour la meme fin. */}
      {arrivee && onTerminer ? (
        <View style={styles.rangeeTerminer}>
          <Pressable
            onPress={onTerminer}
            accessibilityRole="button"
            accessibilityLabel={t('trip.close')}
            style={styles.boutonTerminer}
          >
            <Text style={styles.libelleTerminer}>⏹  {t('trip.close')}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/* L'OR EST CELUI DU THEME (gold300, #F0B429), ET NON UN CODE RECOPIE DEPUIS SON XML : c'est
 * exactement la meme teinte, mais ecrite une seule fois pour toute l'application. Le blanc
 * aussi : la carte est posee sur le bandeau vert, ou le texte est toujours blanc. */
const OR = palette.light.gold300;
const BLANC = palette.light.accentText;
/** Le rouge de << Fin >>, pour << Terminer >> : la meme action, donc la meme couleur. */
const ROUGE = palette.light.danger;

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
  photo: { height: ARRIVEE_PHOTO_HAUTEUR, backgroundColor: 'rgba(0,0,0,0.25)' },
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
  /** Le bloc de l'image : il borne les enfants poses en absolu. Aucune dimension propre — il
   *  fait la hauteur de la photo, qui est la seule chose qu'il contienne. */
  zonePhoto: { position: 'relative' },
  nom: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' as const },
  /** << Vous etes arrive >> : la plus grosse ligne de la legende, au-dessus du nom du lieu. */
  arrivee: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' as const, marginBottom: 2 },
  mention: { color: 'rgba(255,255,255,0.85)', fontSize: 11, marginTop: 1 },
  coinVip: { position: 'absolute', top: spacing.sm, right: spacing.sm },
  /* L'OR DE LA PASTILLE EST CELUI DE SA MAQUETTE (#F0B429), sur texte sombre : sur une photo
   * quelconque, un or clair et un texte noir se lisent dans tous les cas. */
  pastilleVip: {
    backgroundColor: OR,
    color: '#222222',
    fontSize: 10,
    fontWeight: '800' as const,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  points: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 46,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 5,
  },
  point: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  pointActif: { backgroundColor: '#FFFFFF' },
  /* LA RANGEE REND AU BOUTON LES MARGES QUE LA CARTE A RETIREES. La carte annule le padding du
   * bandeau pour que la photo aille d'un bord a l'autre ; un bouton colle aux deux bords se
   * lirait comme une barre, et non comme un bouton. */
  rangeeTerminer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  /* LE ROUGE DE << Fin >>, RELEVE DANS LE THEME ET NON RECOPIE : `danger`, la meme teinte que le
   * bouton du bandeau du bas, de jour comme de nuit. */
  boutonTerminer: {
    backgroundColor: ROUGE,
    borderRadius: radius.md,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  libelleTerminer: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' as const },
  /* LA FORME REDUITE GARDE LES MARGES DU BANDEAU, elle : une seule ligne alignee sur le reste
   * du texte, et non une bande pleine largeur qui redeviendrait un second cadre. */
  cadreReduit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  vignette: {
    width: 64,
    height: 48,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  nomReduit: { flex: 1, color: BLANC, fontSize: 13, fontWeight: '700' as const },
  pastilleVipReduite: {
    backgroundColor: OR,
    color: '#222222',
    fontSize: 10,
    fontWeight: '800' as const,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
});
