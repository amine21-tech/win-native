import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ReportKind } from '../shared';
import { menuEmoji, REPORT_BADGE, SECTIONS_MENU } from '../reports/kinds';
import { SACS_POUBELLE } from '../map/pictos';
import {
  ECART_INTERNE,
  ECART_RANGEES,
  GOUTTIERE,
  HAUTEUR_MIN_TUILE,
  LARGEUR_TUILE_PCT,
  LIGNE_SOUS,
  MARGE_SECTION,
  PADDING_TUILE_V,
  TAILLE_EMOJI,
  TAILLE_LIBELLE,
  TAILLE_SECTION,
  TAILLE_SOUS,
} from '../reports/tailleMenu';
import { signalementAutorise } from '../navigation/signalementBlocage';
import { bordureCarteMenu } from '../map/signalisation';
import { RadarIcon } from './RadarIcon';
import { PanneauSensInterdit } from './SensInterdit';
import { storage } from '../store/storage';
import { useSession } from '../store/session';
import { radius, spacing, typography, type Palette } from '../theme';

type Props = {
  visible: boolean;
  onClose: () => void;
  onPick: (kind: ReportKind) => void;
  /** << Sens interdit >> n'est pas un type de signalement : voir shared/sensInterdit.ts. */
  onSensInterdit: () => void;
  colors: Palette;
  /** Guidage en cours : la condition des 20 m ne applique seulement alors. */
  enNavigation: boolean;
  /** Metres deja parcourus dans le segment courant, ou null si inconnu. */
  avanceSegmentM: number | null;
};

/* Fond et bordure des cartes, repris de la maquette du client.
 *
 * Les contours de couleur vive ont disparu. J'avais teinte chaque carte selon sa famille, en
 * pensant qu'au volant la couleur se lit plus vite que le mot ; le client a tranche autrement,
 * et sa maquette se defend mieux que mon raisonnement : onze cartes de quatre couleurs
 * differentes forment un damier ou plus rien ne ressort. Des cartes neutres, et la couleur
 * reservee a ce qui la merite vraiment — les trois ecussons du barrage, le badge << Nouveau >>.
 */
/* LES VALEURS DU 8 NOVEMBRE : fond #FCFFFB, bordure #1A8A65 sur 2 points.
 *
 * Elles etaient en gris neutre (#F7F8F9 / #E4E6E8, 1 point). Le changement ne contredit pas la
 * decision rappelee ci-dessus : ce qui avait ete refuse, ce sont onze bordures de couleurs
 * DIFFERENTES, une par famille, qui faisaient un damier. Ici, les douze cartes partagent la
 * MEME bordure verte — c'est l'inverse d'un damier, c'est une serie. */
const FOND_CARTE = '#FCFFFB';
const BORDURE_CARTE = '#1A8A65';
const EPAISSEUR_CARTE = 2;
/** Teinte de l'appui : la bordure verte est trop sombre pour servir de fond presse. */
const FOND_CARTE_PRESSE = '#E8F3ED';

/**
 * TEXTE DES CARTES — fixe, parce que LEUR FOND L'EST.
 *
 * `FOND_CARTE` est une constante : les cartes restent claires dans les deux themes. Leur texte,
 * lui, prenait `colors.text`, qui devient CLAIR en mode nuit — le libelle disparaissait alors
 * sur un fond blanc. Le client l'a constate, capture a l'appui : « en mode nuit, ce n'est pas
 * bien affiché ».
 *
 * La regle est generale et vaut au-dela de cet ecran : la couleur d'un texte suit le fond SUR
 * LEQUEL IL EST POSE, pas le theme de l'application. Des qu'un fond est fige, son texte doit
 * l'etre aussi.
 */
const TEXTE_CARTE = '#15201C';
const TEXTE_CARTE_DOUX = '#5E6B64';

/* Vert WIN, epaisseur et marges : les trois valeurs sont celles du client, au point pres.
 *
 * Sans bordure, le panneau collait aux quatre bords de l'ecran et ressemblait a n'importe quel
 * panneau d'Android. Detache de quelques points, cercle de vert, il redevient UN OBJET DE WIN
 * pose sur la carte — c'est exactement ce que dit la maquette, et la raison qu'elle en donne. */
const VERT_WIN = '#1A6B45';
const BORDURE_PANNEAU = 2.5;
const MARGE_PANNEAU = 14;
/* L'ECART ENTRE DEUX TUILES ET LEUR LARGEUR VIENNENT DE reports/tailleMenu.ts, comme les
 * hauteurs : ce sont les deux termes d'une inegalite — trois largeurs plus deux ecarts contre
 * la largeur de la grille — et une inegalite se verifie, elle ne se regle pas a l'oeil. */

/** Rouge des cartes qui pesent sur les itineraires, comme << Route barree >>. */
const ROUGE_SENS = '#D32F2F';
/** << Il ne s'affiche que les 3 premieres fois, ou jusqu'a ce qu'il ait signale un sens interdit. >> */
const AIDE_SENS_FOIS = 3;
const CLE_AIDE_SENS = 'sensInterditAide';

/** Menu de signalement : grille 2 colonnes, heritee de `.alert-menu`/`.am-grid` en v83. */
export function ReportMenu({ visible, onClose, onPick, onSensInterdit, colors, enNavigation, avanceSegmentM }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  /* LE CHOIX DE LA FORCE A DISPARU — demande d'arsanne, 9 novembre : << un barrage, ca reste un
   * barrage >>.
   *
   * IL Y AVAIT TROIS ECUSSONS DANS LA CARTE — POLICE, GEND., ARMEE — et il fallait en choisir un
   * avant de signaler. Cela partait d'une bonne idee, du 27 octobre : un conducteur algerien ne
   * lit pas << barrage >> de la meme facon selon qui le tient.
   *
   * MAIS CELA DEMANDE AU TEMOIN DE SAVOIR, et au volant il ne sait pas toujours. On aperçoit un
   * barrage a deux cents metres ; distinguer un uniforme de gendarme d'un uniforme de policier a
   * cette distance, en roulant, est une precision qu'on n'a pas. Exiger le choix, c'est obtenir
   * une reponse au hasard — et une information fausse est pire qu'une information absente.
   *
   * Le conducteur suivant decouvrira de qui il s'agit en arrivant, ce qui lui coute zero seconde.
   */
  /* L'etat des alertes de proximite vit ICI parce que c'est ici qu'on le cherche : le menu des
   * signalements est le seul endroit de l'application qui parle d'eux. La colonne de droite
   * reste a dix boutons — c'est une decision prise et tenue. */
  const alertesActives = useSession((s) => s.approachAlertsEnabled);
  const setAlertes = useSession((s) => s.setApproachAlerts);

  const [aideSens, setAideSens] = useState(false);
  useEffect(() => {
    if (!visible) return;
    const vues = storage.getNumber(CLE_AIDE_SENS) ?? 0;
    setAideSens(vues < AIDE_SENS_FOIS);
    if (vues < AIDE_SENS_FOIS) storage.set(CLE_AIDE_SENS, vues + 1);
  }, [visible]);
  const signalerSens = () => {
    storage.set(CLE_AIDE_SENS, AIDE_SENS_FOIS);
    onSensInterdit();
  };

  const choisir = (kind: ReportKind) => {
    onPick(kind);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.card,
            { backgroundColor: colors.surface, marginBottom: MARGE_PANNEAU + insets.bottom },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.poignee} />

          {/* La croix remplace le bouton « Annuler » du bas. Elle est a sa place habituelle —
              en haut a droite — donc la ou le pouce la cherche, et elle rend au panneau la
              hauteur que prenait un bouton entier pour ne rien faire d'autre que fermer. */}
          <Pressable
            onPress={onClose}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('addPlace.cancel')}
            style={({ pressed }) => [
              styles.fermer,
              { backgroundColor: pressed ? FOND_CARTE_PRESSE : FOND_CARTE },
            ]}
          >
            {/* Meme raison : la pastille de fermeture est claire dans les deux themes. */}
            <Text style={[styles.fermerGlyphe, { color: TEXTE_CARTE_DOUX }]}>✕</Text>
          </Pressable>

          <Text style={[typography.heading, styles.titre, { color: colors.text }]}>{t('report.menuTitle')}</Text>
          <Text style={[typography.caption, styles.sousTitre, { color: colors.textMuted }]}>
            {t('report.menuSub')}
          </Text>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* TROIS SECTIONS TITREES — maquette du 13 novembre.
                Douze cartes d'affilee se lisent en les parcourant toutes ; au volant, on cherche
                << accident >> en passant devant le radar, le trou et l'inondation. Les titres
                coupent la lecture en trois listes courtes, et la question qu'on se pose en
                signalant — circulation, route, ou autour ? — trouve sa reponse avant qu'on ait
                lu une seule case.

                LES DOUZE TYPES SONT TOUS LA : la maquette n'en montre que sept, et c'est sa
                SELECTION qu'on ecarte, pas son rangement. Voir SECTIONS_MENU. */}
            {SECTIONS_MENU.map((section) => (
              <View key={section.cle}>
                <Text style={[styles.sectionTitre, { color: colors.textMuted }]}>
                  {t(`report.section.${section.cle}`)}
                </Text>
                <View style={styles.grid}>
                  {section.types.map((kind) => {
                  /* LE BADGE VIENT D'UNE TABLE, plus de la famille. La maquette du panneau
                   * en pose un second sur Route barree — << MIS A JOUR >>, meme pastille doree —
                   * et une famille de teinte ne pouvait pas porter deux libelles. Voir
                   * REPORT_BADGE dans reports/kinds.ts. */
                  const badge = REPORT_BADGE[kind];

                  /* LES SIGNALEMENTS QUI DETOURNENT ATTENDENT VINGT METRES — point C du
                   * 18 novembre. A l'instant ou l'on franchit une intersection, l'application
                   * ne sait pas encore laquelle des routes on a prise : un appui attacherait
                   * le blocage au mauvais tronçon, et fermerait une route ouverte pour tout
                   * le monde. Voir navigation/signalementBlocage.ts. */
                  const autorise = signalementAutorise(kind, enNavigation, avanceSegmentM);
                  /* LES DECHETS SONT UNE CARTE COMME LES AUTRES — correction d'arsanne, vue a
                   * l'ecran le 9 novembre.
                   *
                   * ELLES ONT PRIS TOUTE LA LARGEUR PENDANT UNE VERSION. Les documents du 8 et du
                   * 9 novembre le demandent tous deux, au mot pres : << DERNIER, seul sur sa ligne
                   * = pleine largeur >>. Le raisonnement se defendait sur le papier — un type qui
                   * vient d'arriver se remarque d'autant plus qu'il ne partage sa ligne avec rien.
                   *
                   * A L'USAGE, CELA NE MARCHE PAS. Le menu est une grille de onze cartes
                   * identiques ; la douzieme, large et seule en bas, ne se lit plus comme un type
                   * de signalement mais comme un bouton d'une autre nature — a cote de la ligne
                   * << Alertes actives >>, qui est justement un bouton d'une autre nature. arsanne
                   * l'a vu sur son telephone et demande la meme carte que les autres, en face
                   * d'Incendie.
                   *
                   * Le badge << Nouveau >> reste : il ne change pas la forme de la carte, et c'est
                   * lui, pas la largeur, qui dit que le type est recent.
                   *
                   * ELLE TOMBE NATURELLEMENT EN FACE D'INCENDIE : elle est derniere dans
                   * REPORT_MENU_ORDER, qui en compte douze, donc elle occupe la seconde colonne de
                   * la sixieme rangee. Il n'y a rien a forcer. */
                  return (
                    <Pressable
                      key={kind}
                      onPress={() => (autorise ? choisir(kind) : undefined)}
                      disabled={!autorise}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: !autorise }}
                      accessibilityLabel={t(`report.${kind}`)}
                      style={({ pressed }) => [
                        styles.item,
                        {
                          backgroundColor: pressed ? FOND_CARTE_PRESSE : FOND_CARTE,
                          /* LA BORDURE EST VERTE, SAUF SUR LA CARTE QUI DETOURNE. C'est ce
                           * que dessinent les deux maquettes du panneau ; voir bordureCarteMenu
                           * pour ce que la correction C7 voulait vraiment dire. Le fond, lui, ne
                           * bouge pas : douze fonds de couleur feraient le damier que le client
                           * avait refuse le 31 octobre. */
                          borderColor: bordureCarteMenu(kind),
                        },
                        /* GRISEE, PAS CACHEE. La carte reste a sa place : si elle
                         * disparaissait, le conducteur la chercherait, et la grille entiere
                         * se reorganiserait sous ses yeux au milieu d'un carrefour. */
                        autorise ? null : styles.indisponible,
                      ]}
                    >
                      {badge ? (
                        <View style={styles.badge}>
                          <Text style={styles.badgeText}>{t(`report.badge_${badge}`)}</Text>
                        </View>
                      ) : null}

                      {kind === 'radar' ? (
                        // Un dessin plutot qu'un emoji : voir RadarIcon.
                        <RadarIcon size={26} />
                      ) : kind === 'waste' ? (
                        <Image source={SACS_POUBELLE} style={styles.sacs} resizeMode="contain" />
                      ) : (
                        <Text style={styles.emoji}>{menuEmoji(kind)}</Text>
                      )}

                      {/* Couleurs figees, comme le fond de la carte : voir TEXTE_CARTE. */}
                      <Text style={[styles.itemLabel, { color: TEXTE_CARTE }]} numberOfLines={1}>
                        {t(`report.${kind}`)}
                      </Text>
                      <Text style={[styles.itemSub, { color: TEXTE_CARTE_DOUX }]} numberOfLines={2}>
                        {t(`report.sub_${kind}`)}
                      </Text>
                    </Pressable>
                  );
                  })}
                </View>
              </View>
            ))}

            {/* LA TREIZIEME CARTE — document « Sens interdit », decembre 2026 : << en dernier, apres
                la section ENVIRONNEMENT, centre au milieu de sa ligne. Les 12 carres actuels ne
                bougent pas. >> Elle est donc hors de SECTIONS_MENU, et le panneau defile sur les
                petits ecrans, ce que le document prevoit. */}
            <View style={styles.rangeeSens}>
              <Pressable
                onPress={signalerSens}
                accessibilityRole="button"
                accessibilityLabel={t('sens.tuile')}
                style={({ pressed }) => [
                  styles.item,
                  { backgroundColor: pressed ? FOND_CARTE_PRESSE : FOND_CARTE, borderColor: ROUGE_SENS },
                ]}
              >
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{t('report.badge_nouveau')}</Text>
                </View>
                <PanneauSensInterdit cote={28} />
                <Text style={[styles.itemLabel, { color: TEXTE_CARTE }]} numberOfLines={1}>
                  {t('sens.tuile')}
                </Text>
                <Text style={[styles.itemSub, { color: TEXTE_CARTE_DOUX }]} numberOfLines={2}>
                  {t('sens.tuileSous')}
                </Text>
              </Pressable>
            </View>
            {aideSens ? (
              <View style={styles.aideSens}>
                <Text style={styles.aideSensTitre}>{t('sens.commentTitre')}</Text>
                <Text style={styles.aideSensTexte}>{t('sens.comment')}</Text>
              </View>
            ) : null}

            {/* ETAT DES ALERTES DE PROXIMITE, et le chemin du retour (point 17).
                La carte d'alerte permet de les couper d'un appui, en roulant. Sans cette
                ligne, rien ne permettrait de les RALLUMER : un reglage qu'on ne peut que
                desactiver est un piege, pas un reglage. */}
            <Pressable
              onPress={() => setAlertes(!alertesActives)}
              accessibilityRole="switch"
              accessibilityState={{ checked: alertesActives }}
              style={({ pressed }) => [
                styles.alertes,
                { backgroundColor: pressed ? FOND_CARTE_PRESSE : FOND_CARTE, borderColor: BORDURE_CARTE },
              ]}
            >
              <View
                style={[
                  styles.alertesPoint,
                  { backgroundColor: alertesActives ? '#2BA84A' : TEXTE_CARTE_DOUX },
                ]}
              />
              <Text style={[styles.alertesTexte, { color: TEXTE_CARTE }]} numberOfLines={1}>
                {alertesActives ? t('approach.alertsOn') : t('approach.alertsOff')}
              </Text>
              <Text style={[styles.alertesAction, { color: TEXTE_CARTE_DOUX }]} numberOfLines={1}>
                {alertesActives ? t('approach.disableQuestion') : t('approach.reenable')}
              </Text>
            </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  rangeeSens: { alignItems: 'center', marginTop: 2 },
  aideSens: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: ROUGE_SENS,
    borderRadius: radius.md,
    backgroundColor: '#FFF5F4',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.xs,
  },
  aideSensTitre: { color: '#4A1210', fontSize: 12, fontWeight: '800' as const },
  aideSensTexte: { color: '#4A1210', fontSize: 11.5, lineHeight: 16, marginTop: 2 },
  alertes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: EPAISSEUR_CARTE,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.sm,
  },
  alertesPoint: { width: 8, height: 8, borderRadius: 4 },
  alertesTexte: { fontSize: 13, fontWeight: '800' as const },
  alertesAction: { flex: 1, fontSize: 11, textAlign: 'right' },

  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(21,32,28,0.45)',
    justifyContent: 'flex-end',
  },
  card: {
    // Detache des bords : le panneau redevient une carte posee sur la carte.
    marginHorizontal: MARGE_PANNEAU,
    borderRadius: radius.lg,
    borderWidth: BORDURE_PANNEAU,
    borderColor: VERT_WIN,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    maxHeight: '86%',
  },
  poignee: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D8DCDE',
    marginBottom: spacing.md,
  },
  /* ================================================================================
   * TROIS COLONNES, ET PLUS DEUX — CORRECTION 5 DU 28 NOVEMBRE
   * ================================================================================
   *
   *   << Actuellement : grille 2 colonnes -> scroll obligatoire (CIRCULATION masque). Solution :
   *   passer a 3 colonnes. Toutes les categories et tous les items doivent etre visibles SANS
   *   SCROLL sur un ecran de 6 pouces standard. >>
   *
   * CE QUE LA TROISIEME COLONNE FAIT GAGNER, EN LIGNES. Douze tuiles reparties en trois
   * sections : a deux colonnes cela faisait six rangees, a trois cinq, et le rangement
   * 3 / 6 / 3 du correctif Aadou en fait QUATRE — toutes pleines. Voir SECTIONS_MENU pour le
   * detail des deux cartes deplacees, et reports/tailleMenu.ts pour l'addition.
   *
   * `justifyContent` PASSE DE `space-between` A `flex-start`, ET CE N'EST PAS UN DETAIL. Avec
   * `space-between`, une rangee incomplete — et il y en a deux : CIRCULATION et ENVIRONNEMENT
   * n'ont que deux tuiles — colle ses deux tuiles aux bords opposes, avec un trou au milieu.
   * A deux colonnes cela ne se voyait pas : une rangee de deux etait une rangee pleine. */
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: GOUTTIERE,
    justifyContent: 'flex-start',
  },
  /* LE TITRE DE SECTION : petit, espace, dans le gris du theme — il range, il ne se lit pas.
   * En majuscules comme la maquette : a cette taille, c'est ce qui le distingue d'un libelle de
   * carte sans avoir a le grossir. */
  sectionTitre: {
    ...typography.caption,
    fontSize: TAILLE_SECTION,
    fontWeight: '800' as const,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: MARGE_SECTION,
  },
  item: {
    /* TROIS FOIS 31 % FONT 93 %, ET LES DEUX GOUTTIERES DE HUIT PRENNENT LE RESTE. Un tiers
     * tout rond (33,33 %) ne laisserait rien entre les tuiles et la troisieme passerait a la
     * ligne des que la gouttiere existe — c'est la faute classique de ce reglage, et
     * `grilleTientEnLargeur` est l'addition qui l'interdit. */
    width: `${LARGEUR_TUILE_PCT}%` as `${number}%`,
    /* << tuile min-height: 76dp >>. Un plancher, pas une hauteur : la tuile a deux lignes de
     * texte reste ce qu'elle est, celle qui n'en a qu'une cesse d'etre plus basse que sa
     * voisine. */
    minHeight: HAUTEUR_MIN_TUILE,
    justifyContent: 'center',
    borderWidth: EPAISSEUR_CARTE,
    // 16 points a deux colonnes, 13 a trois : le rayon doit suivre la largeur, sinon une petite
    // tuile n'a plus de cotes droits du tout.
    borderRadius: 13,
    /* LES MARGES ET LES INTERLIGNES VIENNENT DE reports/tailleMenu.ts — consigne du
     * 29 novembre : << tu minimises la taille pour qu'elles soient toutes affichees >>.
     * Elles y sont avec l'addition qui prouve que le panneau tient sans scroll. */
    paddingVertical: PADDING_TUILE_V,
    paddingHorizontal: 4,
    marginBottom: ECART_RANGEES,
    alignItems: 'center',
    gap: ECART_INTERNE,
  },
  /* << icone ~24dp, texte ~8sp >> : l'icone garde sa taille — c'est elle qu'on reconnait d'un
   * coup d'oeil, et la retrecir couterait plus que les quelques points gagnes. Ce sont les deux
   * lignes de texte qui maigrissent. */
  emoji: { fontSize: TAILLE_EMOJI },
  sacs: { width: TAILLE_EMOJI * 1.15, height: TAILLE_EMOJI * 1.3 },
  itemLabel: { fontSize: TAILLE_LIBELLE, fontWeight: '800' as const, marginTop: 0 },
  itemSub: { fontSize: TAILLE_SOUS, textAlign: 'center', lineHeight: LIGNE_SOUS },
  /* Le badge deborde du coin : pose a l'interieur, il se confondrait avec le contenu ; a cheval
   * sur le bord, il se lit comme une etiquette collee. */
  badge: {
    position: 'absolute',
    top: -7,
    right: -3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    /* L'OR, et non le vert (8 novembre : << badge NOUVEAU dore >>, fond #D4A017, texte
     * blanc). Le vert etait celui de l'interface : le badge se fondait dans le panneau qu'il
     * etait justement cense faire remarquer. L'or ne sert qu'a cela dans l'application — il
     * entoure les marqueurs et cerne la fleche — et il n'apparait nulle part ailleurs dans ce
     * menu. */
    backgroundColor: '#D4A017',
    elevation: 3,
  },
  badgeText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' as const },
  /* L'opacite du document : << alpha = 0.4f >>. Assez pale pour qu'on voie qu'elle ne repond
   * pas, assez lisible pour qu'on sache ce qu'elle est. */
  indisponible: { opacity: 0.4 },
  // Le titre s'arrete avant la croix : sinon un libelle long passerait dessous.
  titre: { paddingRight: 40 },
  sousTitre: { paddingRight: 40, marginBottom: spacing.md },
  fermer: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.md,
    zIndex: 5,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fermerGlyphe: { fontSize: 15, lineHeight: 17, fontWeight: '700' as const },
});
