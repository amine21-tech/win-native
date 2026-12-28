import { memo, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Maneuver } from '../navigation/routing';
import { arriveeAtteinte } from '../navigation/arrivee';
import { BoutonLangueNav } from './BoutonLangueNav';
import { COINS_PASTILLE, TAILLE_PASTILLE } from '../navigation/tailleColonne';
import { LaneGuidance } from './LaneGuidance';
import { PanneauDirection } from './PanneauDirection';
import { RecalcToast } from './RecalcToast';
import type { FixListener } from '../navigation/useLiveLocation';
import { useAggloVitesse } from '../navigation/useAggloVitesse';
import { formatDistance, formatDuration, type Language } from '../shared';
import { SpeedBadge } from './SpeedBadge';
import { SpeedLimitBadge } from './SpeedLimitBadge';
import { radius, spacing, typography, type Palette } from '../theme';
import { formatClock24, useClock } from '../utils/clock';

/** Ecart entre les cartes flottantes et le bord de l'ecran, en paysage. */
const CARD_MARGIN = spacing.sm;
/**
 * Ecart entre le bas du bandeau et le HAUT de la colonne de gauche — 6 points, la valeur du
 * document du 22 novembre (<< android:layout_marginTop="6dp" >>, point 2).
 *
 * IL VALAIT 48, ET LA RAISON ECRITE ICI ETAIT FAUSSE. Le commentaire de la veille disait que
 * la languette << puis >> pendait SOUS le bandeau et qu'il fallait 36 points pour la laisser
 * passer. Verification faite : `bannerHeight` est mesure par le `onLayout` du Pressable QUI
 * CONTIENT PanneauDirection, et `styles.suivante` — la languette — est une simple rangee dans
 * le flux de ce composant, sans position absolue. La languette est donc DEJA COMPTEE dans
 * `bannerHeight`. Les 48 points ne protegeaient de rien : ils ne faisaient que descendre la
 * colonne de quarante points dans la carte.
 *
 * C'EST POURQUOI JE L'ECRIS ICI PLUTOT QUE DE CORRIGER LE CHIFFRE EN SILENCE. Une valeur
 * justifiee par une mesure qui n'existe pas est plus dangereuse qu'une valeur sans
 * commentaire : elle decourage de la verifier.
 */
const BADGE_GAP = 6;

/**
 * LARGEUR DE LA COLONNE DE GAUCHE EN PORTRAIT, en points — relance v3, 25 novembre.
 *
 * La colonne ne se donne pas de largeur : elle prend celle de son plus large enfant et centre
 * les autres. Ce chiffre n'est donc pas une contrainte posee sur elle, c'est LA MESURE de son
 * plus large enfant, ecrite a l'endroit ou quelque chose doit s'en ecarter — aujourd'hui le
 * seul message d'echec d'itineraire.
 *
 * IL VALAIT 64, ET C'ETAIT JUSTE TANT QUE TOUT ETAIT CARRE : le compteur de vitesse, 58 points,
 * etait l'element le plus large. Les deux boutons de langue de la relance v3 ont fait 104
 * points pendant trois jours — dix-huit points de police pour que << Tamazight >> se lise en
 * roulant en demandaient quatre-vingt-onze de large —, et le message d'echec serait passe
 * PAR-DESSUS eux sans ce calcul.
 *
 * ILS SONT REDEVENUS CARRES LE 28 NOVEMBRE (72 x 72, correction 3), et le plus large de la
 * colonne redevient donc le bouton de langue, a soixante-douze. Le nombre est garde ICI plutot
 * que recopie du fichier voisin pour une raison simple : il mesure la COLONNE, pas un bouton.
 * Qu'un element grossisse demain, et c'est cette ligne qu'il faudra relire — le controle de
 * scripts/verifier-chevauchements.py la compare aux largeurs reelles des deux fichiers, et
 * echoue si l'une d'elles depasse.
 */
/* LA LARGEUR DE LA COLONNE SUIT LA TAILLE DES PASTILLES, elle ne la decide pas. Elle valait 72
 * tant que les boutons de langue faisaient 72 ; ils font maintenant 58 comme tout le reste, et
 * la colonne rend quatorze points a la carte. */
const LARGEUR_COLONNE = TAILLE_PASTILLE;



type Props = {
  active: boolean;
  nextManeuver: Maneuver | null;
  /** Manoeuvre suivant celle qui est annoncee : « puis a droite ». Deux virages rapproches
   * se preparent ensemble — savoir qu'on tourne encore juste apres change la file qu'on
   * choisit, et c'est pour cela que toutes les cartes de navigation l'affichent. */
  followingManeuver: Maneuver | null;
  /** Distance restante JUSQU'A la prochaine manoeuvre, mesuree le long de la route et non a
   * vol d'oiseau : sur une route en courbe, la distance directe annoncait le virage trop tot. */
  distanceToNextManeuverM: number | null;
  /** Flux de position interpole : le compteur de vitesse s'y abonne lui-meme, pour qu'une
   * variation de vitesse ne re-rende pas tout le bandeau. */
  subscribeFix: (listener: FixListener) => () => void;
  remaining: { distanceM: number; durationS: number } | null;
  recalculating: boolean;
  /** Le recalcul depasse trois secondes (point 15.A). */
  recalculLent?: boolean;
  /** Aucun itineraire n'a pu etre calcule (point 15.A). */
  erreurItineraire?: boolean;
  lang: Language;
  onEnd: () => void;
  /** Ouvre la liste complete des etapes. Le geste attendu sur une carte de navigation est
   * de toucher le bandeau d'instruction — pas de chercher un bouton de plus. */
  onShowSteps: () => void;
  /** Vue d'ensemble façon Google Maps : dezoome sur tout le trajet restant (voir overviewBtn en
   * v83). Reste affiche en permanence, contrairement a "Recentrer" qui n'apparait que quand la
   * camera a quitte le suivi automatique. */
  onOverview: () => void;
  /** Les autres trajets sont en cours de calcul (point 1, document « Trois points ») : le
   * bouton de la vue d'ensemble porte alors l'attente, la ou le doigt vient d'appuyer. */
  altEnCours?: boolean;
  /** L'alternatif touche, qui attend sa confirmation : le document interdit de changer de route
   * sur un seul appui quand le vehicule roule. `null` = rien de choisi. */
  trajetChoisi?: {
    rang: number;
    durationS: number;
    distanceM: number;
    /** « +18 min », ou « Meme duree ». */
    ecart: string;
    /** « Via … », absent quand la route n'a pas de nom. */
    via: string | null;
    /** << Une partie du trajet peut ne pas etre goudronnee >>. */
    avis?: string | null;
  } | null;
  /** Confirme le changement de trajet, sans quitter le guidage. */
  onPrendreTrajet?: () => void;
  /** Renonce : la vue d'ensemble reste ouverte, le trajet suivi ne change pas. */
  onAnnulerTrajet?: () => void;
  onRecenter: () => void;
  /** Retour a la fiche du lieu SANS couper le guidage (bouton « Retour » du cadre du bas en
   * v86). Le conducteur veut revoir l'adresse, le telephone du commerce, sa promotion — pas
   * arreter son trajet pour cela. */
  onBack: () => void;
  /** Limite reglementaire du troncon, affichee sous le compteur de vitesse. `null` = inconnue,
   * la pastille disparait alors (voir useSpeedLimit). */
  limitKmh: number | null;
  /** La limite REELLEMENT taguee dans OpenStreetMap, ou `null`. Elle n'est pas affichee : elle
   *  est le niveau 1 de la cascade du 28 novembre. Voir useSpeedLimit et grandAxe. */
  limiteTagueeKmh: number | null;
  /**
   * CE QUE LA CARTE DIT DU TRONCON SOUS LE VEHICULE — correctif Fleches.
   *
   * Ces deux proprietes ne sont PAS affichees : elles decident a quelle distance les deux
   * fleches commencent a clignoter, et elles sortent de la meme lecture que `limitKmh` (voir
   * useSpeedLimit). `agglomeration` corrige la nationale taguee 100 km/h en pleine ville
   * (bug 1), `classeRoute` la sortie d'autoroute sans limite taguee (bug 3).
   */
  agglomeration: boolean;
  classeRoute: string | null;
  /**
   * LA PASTILLE D'ALERTE REDUITE, DEJA CONSTRUITE — point 2 du 22 novembre.
   *
   * ELLE ARRIVE EN BLOC PLUTOT QU'EN DONNEES, et c'est volontaire. Pour la fabriquer ici il
   * faudrait recevoir le signalement en vue, sa distance, le reglage des alertes et la
   * fonction qui le bascule : quatre proprietes de plus, dont aucune ne regarde la
   * navigation. L'ecran d'accueil les a toutes sous la main — il tient deja le composant qui
   * dessine la barre. Il nous passe donc le rendu, et la colonne ne decide que du placement.
   *
   * `undefined` est le cas normal : il n'y a presque jamais de signalement en vue, et les
   * autres elements remontent d'eux-memes (voir la note de la colonne).
   */
  pastilleAlerte?: React.ReactNode;
  /**
   * ================================================================================
   * LE PANNEAU PHOTO DE L'ARRIVEE — document « Flèches v2 », page 3
   * ================================================================================
   *
   * << Panneau photo en overlay : largeur pleine, hauteur ~160dp, EN HAUT DU BANDEAU
   * navigation. >> Il est donc rendu comme PREMIER ENFANT du bandeau, au-dessus de la ligne
   * d'heure, et sa hauteur entre dans `bannerHeight` : la colonne des dix boutons et le trace
   * descendent d'eux-memes, sans qu'un seul nombre soit ecrit ici.
   *
   * C'EST UN RENDU QU'ON NOUS PASSE, comme `pastilleAlerte` et pour la meme raison : savoir
   * QUAND l'afficher demande la position courante, la destination finale et ses photos, c'est-
   * a-dire trois choses que l'ecran de carte tient et que ce composant n'a pas. Lui n'en
   * decide que la place.
   *
   * `undefined` EST LE CAS NORMAL : il n'y a de panneau que dans les cinquante derniers
   * metres, et seulement si une photo du lieu existe.
   */
  photoArrivee?: React.ReactNode;
  /** Hauteurs reelles du bandeau (bas du bandeau, depuis le haut de l'ecran) et du cadre du bas
   * (0 quand il est ferme). L'ecran de carte en a besoin pour caler la colonne des dix boutons
   * ENTRE les deux : le dernier bouton chevauchait « Fin » (point 20 du client). */
  onLayoutBounds: (bounds: { bannerBottom: number; bottomBarHeight: number }) => void;
  /* Le guidage vocal ne se regle plus depuis cet ecran : la colonne des dix boutons de
   * l'accueil — dont celui du son — reste affichee pendant tout le trajet. */
  /** Ouvre la recherche SANS quitter le guidage (le detour). Elle n'etait joignable qu'a la
   * voix : un conducteur qui prefere taper — ou dont l'assistant ne comprend pas dans le bruit
   * — n'avait aucun moyen de chercher une station-service en route. */
  onSearch: () => void;
  /** Fausse quand la vue d'ensemble est ouverte ou que le conducteur a manuellement deplace la
   * carte — determine si "Recentrer" doit s'afficher. */
  following: boolean;
  colors: Palette;
  topInset: number;
  bottomInset: number;
  /** Telephone en paysage, sur un support de voiture : la consigne et le cadre du bas
   * deviennent une colonne a gauche, comme sur les cartes de navigation courantes, et la
   * largeur revient a la carte. En portrait, rien ne change. */
  landscape: boolean;
  /** Largeur de cette colonne, en points. La meme valeur fixe la marge gauche de la camera :
   * le vehicule est ainsi centre dans la carte VISIBLE, pas derriere la colonne. */
  cardWidth: number;
  leftInset: number;
  rightInset: number;
};

export const NavigationOverlay = memo(function NavigationOverlay({
  active,
  nextManeuver,
  followingManeuver,
  distanceToNextManeuverM,
  subscribeFix,
  remaining,
  recalculating,
  recalculLent,
  erreurItineraire,
  lang,
  onEnd,
  onShowSteps,
  onOverview,
  altEnCours = false,
  trajetChoisi = null,
  onPrendreTrajet,
  onAnnulerTrajet,
  onRecenter,
  onBack,
  limitKmh,
  limiteTagueeKmh,
  agglomeration,
  classeRoute,
  pastilleAlerte,
  photoArrivee,
  onLayoutBounds,
  onSearch,
  following,
  colors,
  topInset,
  bottomInset,
  landscape,
  cardWidth,
  leftInset,
  rightInset,
}: Props) {
  const { t } = useTranslation();
  const now = useClock();
  /** Hauteur reelle du bandeau, mesuree : la languette « puis » doit s'accrocher juste en
   * dessous, et cette hauteur varie avec la longueur du nom de rue (une ou deux lignes). */
  const [bannerHeight, setBannerHeight] = useState(0);
  /** Cadre du bas ouvert ou ferme (point 21 : comme sur le site, une petite croix le ferme et
   * un bouton en bas a droite le rouvre). Il degage la carte quand on veut regarder autour. */
  const [bottomOpen, setBottomOpen] = useState(true);
  const [bottomBarHeight, setBottomBarHeight] = useState(0);

  /* L'AGGLOMERATION DEDUITE DE LA VITESSE REELLE — proposition du client du 27 novembre.
   *
   * Elle est calculee ICI, et non dans l'ecran de carte, pour une raison de rendu : le crochet
   * s'abonne au flux de position et ne change d'etat que lorsque le booleen bascule, c'est-a-
   * dire quelques fois par trajet. Le remonter d'un cran ferait re-dessiner la carte entiere.
   *
   * ELLE NE REMPLACE PAS `agglomeration`, qui lit le bati : les deux arrivent ensemble jusqu'a
   * `seuilClignotementM`, qui les interroge dans l'ordre du client. Voir grandAxe.ts. */
  const aggloVitesse = useAggloVitesse(subscribeFix, active);

  // Transmis a l'ecran de carte a chaque changement : c'est lui qui place la colonne de boutons.
  useEffect(() => {
    onLayoutBounds({
      /* LA CONSIGNE EST DANS LE BANDEAU depuis le 1er novembre : sa hauteur est donc comprise
       * dans `bannerHeight`, et il n'y a plus de second cadre a compter. On mesurait les deux
       * separement tant qu'il y en avait deux. */
      bannerBottom: (landscape ? topInset + CARD_MARGIN : 0) + bannerHeight + spacing.sm,
      bottomBarHeight: bottomOpen ? bottomBarHeight : 0,
    });
  }, [bannerHeight, bottomBarHeight, bottomOpen, landscape, topInset, onLayoutBounds]);

  if (!active) return null;

  /* LA REPONSE VIENT DE navigation/arrivee.ts DEPUIS LE 14 DECEMBRE, et non plus de ce
   * fichier-ci. Elle etait ecrite ici (`!nextManeuver`) et nulle part ailleurs ; la carte
   * photo doit maintenant la connaitre aussi, et deux copies d'une meme regle finissent
   * toujours par diverger. Le calcul n'a pas change d'un caractere. */
  const arrived = arriveeAtteinte(nextManeuver);
  const distanceToUpcoming = nextManeuver ? distanceToNextManeuverM : null;

  const eta = remaining ? new Date(Date.now() + remaining.durationS * 1000) : null;

  /* Distance qui SEPARE la manoeuvre en cours de la suivante, et non la distance a la
   * suivante. C'est elle qui dit si les deux virages s'enchainent : deux manoeuvres a trente
   * metres l'une de l'autre doivent etre annoncees ensemble, meme si la premiere est encore
   * loin devant. */
  const ecartSuivanteM =
    nextManeuver && followingManeuver ? followingManeuver.startM - nextManeuver.startM : null;
  /** Haut du bandeau : colle au bord en portrait (il passe sous la barre d'etat), flottant
   * en paysage. La languette « puis » s'accroche dessous dans les deux cas. */
  const bannerTop = landscape ? topInset + CARD_MARGIN : 0;

  return (
    <>
      <Pressable
        onPress={onShowSteps}
        accessibilityRole="button"
        accessibilityLabel={t('nav.steps')}
        onLayout={(e) => setBannerHeight(e.nativeEvent.layout.height)}
        style={[
          landscape ? styles.topBannerLandscape : styles.topBanner,
          /* LE BANDEAU NE CHANGE PLUS DE COULEUR pendant un recalcul (option C du client,
             28 octobre). Il passait en orange et la consigne disparaissait : le conducteur
             n'avait plus rien a l'ecran pendant les deux secondes du calcul, au moment precis
             ou il en a le plus besoin. Une pastille se pose desormais par-dessus, sans rien
             effacer — voir RecalcToast. */
          { backgroundColor: colors.accentDark },
          landscape
            ? { top: bannerTop, left: leftInset + CARD_MARGIN, width: cardWidth }
            : { paddingTop: topInset + spacing.md },
        ]}
      >
        {/* LE PANNEAU PHOTO DE L'ARRIVEE, EN TETE DU BANDEAU — « Flèches v2 », page 3.

            Il est AU-DESSUS de la ligne d'heure, comme sa maquette le montre, et au-dessus
            parce qu'il ne dure que cinquante metres : ce qui apparait et disparait ne doit pas
            faire sauter ce qui est toujours la. L'heure et la consigne gardent donc leur ordre
            du 1er novembre, et c'est le panneau qui pousse le bandeau vers le bas. */}
        {photoArrivee}

        {/* L'HEURE ET L'ARRIVEE EN TETE, LA CONSIGNE DESSOUS — ordre demande le 1er novembre.

            La consigne etait en premier, ce qui parait logique : c'est elle qui compte au
            volant. Le client demande l'inverse apres essai, et son ordre se defend mieux que
            le mien. La ligne d'heure est MINCE et toujours a la meme place ; la consigne, elle,
            change de hauteur a chaque manoeuvre — une, deux, parfois trois lignes, plus la
            languette << puis >> quand deux virages s'enchainent.

            Mettre ce qui bouge AU-DESSUS de ce qui ne bouge pas fait sauter la ligne d'heure a
            chaque virage. En la posant en tete, elle reste ou l'oeil l'a laissee, et c'est la
            consigne qui grandit vers le bas, du cote de la carte, ou il y a la place. */}
        {/* UN FILET, PAS UN CADRE. L'heure et l'arrivee se lisent autrement que la consigne :
            un trait d'un demi-point separe les deux lectures sans refaire deux objets. */}
        <View style={styles.clockRow}>
          <Text style={styles.clockItem}>🕐 {formatClock24(now)}</Text>
          {remaining ? (
            <Text style={[styles.clockItem, styles.clockRight]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {formatDistance(remaining.distanceM)}
              {eta ? ` · ${t('nav.etaLong')} ${formatClock24(eta)}` : ''}
            </Text>
          ) : null}
        </View>

        {/* LA CONSIGNE EST REVENUE DANS CE BANDEAU — correction du 1er novembre.

            Elle en etait partie le 29 (point 16.A, en bas de l'ecran), puis la correction P1
            du 31 l'avait remontee en haut mais dans SON PROPRE CADRE, pose sous celui-ci. Le
            client a essaye au volant : deux cadres verts l'un sous l'autre mangeaient le tiers
            superieur de la carte, c'est-a-dire la portion qu'on regarde en conduisant.

            Elle est donc ICI, dans le meme cadre que l'horloge, la distance restante et
            l'heure d'arrivee — << integre au cadre du haut, il ne doit pas etre separe >>.
            PanneauDirection ne porte plus ni position ni couleur : il prend celles du bandeau,
            ce qui est toute la difference entre etre dedans et etre pose dessus. */}
        <PanneauDirection
          maneuver={nextManeuver}
          suivante={followingManeuver}
          distanceM={distanceToUpcoming}
          ecartSuivanteM={ecartSuivanteM}
          lang={lang}
          arrived={arrived}
          /* << VOUS ETES ARRIVE >> NE DOIT PARAITRE QU'UNE FOIS — maquette de decembre.
           *
           * Elle met la phrase et le bouton << Terminer >> DANS LA CARTE PHOTO. Ce panneau-ci
           * l'ecrit deja, vingt points dessous et dans le meme cadre vert : sans ce drapeau,
           * le conducteur arrive lirait deux fois la meme nouvelle, l'une sous l'autre.
           *
           * LA CARTE N'EST PAS TOUJOURS LA — il n'y a de photo que pour une adresse WIN dont
           * un utilisateur a envoye une image. Quand elle manque, `photoArrivee` vaut
           * `undefined` et ce panneau reprend la phrase, exactement comme avant decembre.
           *
           * LA FORME REDUITE NE FAIT PAS DE TROU : elle n'apparait que si une manoeuvre est
           * annoncee dans les trente metres, et tant qu'il reste une manoeuvre on n'est pas
           * arrive. `arrived` et `reduite` ne peuvent donc pas etre vrais ensemble. */
          arriveeAilleurs={photoArrivee != null}
          /* LE SEUIL DEPEND DE LA LIMITE REGLEMENTAIRE — point 6 du 22 novembre : 50 m en
           * agglomeration, 500 m ailleurs, 50 m aussi quand elle est inconnue (point E du
           * correctif v2). C'est le meme chiffre que la pastille rouge de la colonne de gauche
           * affiche deja ; il ne servait qu'a etre lu.
           *
           * ET C'EST TOUT CE QUE LA FLECHE RECOIT POUR SON CLIGNOTEMENT. Elle prenait aussi le
           * nom de la voie et le drapeau d'autoroute, pour ne clignoter que sur grand axe : ce
           * filtre faisait qu'une destination sur deux ne clignotait pas du tout, parce que la
           * plupart des voies algeriennes n'ont pas de nom dans OpenStreetMap. Le point E du
           * correctif v2 demande que TOUTES les directions clignotent.
           *
           * ET LA RANGEE DE VOIES A PERDU LE SIEN AU CORRECTIF FLECHES : elle le gardait, ce
           * qui faisait que la petite fleche n'apparaissait pas la ou la grande clignotait
           * (bug 2). Les deux recoivent desormais les memes trois valeurs, et le meme calcul
           * les lit. */
          limiteKmh={limitKmh}
          limiteTagueeKmh={limiteTagueeKmh}
          agglomeration={agglomeration}
          aggloVitesse={aggloVitesse}
          classeRoute={classeRoute}
        />

        {/* Heure d'arrivee estimee et distance restante, EN HAUT comme EN BAS : le client les
            veut lisibles sans avoir a baisser les yeux vers le cadre du bas, qui peut etre
            masque. L'horloge courante reste affichee en permanence (chantier #22). */}
        {/* LES VOIES, DANS LE BANDEAU (point 5 du client, 27 octobre). Elles etaient accrochees
            juste en dessous, dans leur propre carte : au volant, cela faisait un second objet a
            regarder, et la consigne se trouvait separee des fleches qui la montrent. Elles
            n'apparaissent qu'a cinq cents metres d'une bifurcation, et seulement la ou
            OpenStreetMap connait les marquages au sol. */}
        {!arrived && !recalculating ? (
          <LaneGuidance
            lanes={nextManeuver?.lanes ?? []}
            /* LE TYPE DE MANOEUVRE SUFFIT quand le marquage au sol manque, ce qui est le cas
             * presque partout en Algerie. Voir la note de LaneGuidance. */
            typeManoeuvre={nextManeuver?.type ?? null}
            distanceM={distanceToUpcoming}
            /* LE MEME SEUIL QUE LA GRANDE FLECHE, ET LES MEMES ARGUMENTS POUR LE CALCULER :
             * les deux rangees doivent apparaitre et clignoter ensemble (correctif Fleches,
             * << meme fonction, meme instant >>).
             *
             * `surAutoroute` et `nomVoie` ne sont plus transmis : ils ne servaient qu'au
             * filtre de grand axe, qui est ce que le bug 2 demandait de retirer. Le type de
             * manoeuvre, lui, reste — c'est lui qui dessine la fleche. */
            limiteKmh={limitKmh}
            limiteTagueeKmh={limiteTagueeKmh}
            agglomeration={agglomeration}
            aggloVitesse={aggloVitesse}
            classeRoute={classeRoute}
          />
        ) : null}

        {/* ECHEC DU CALCUL (point 15.A). Il n'etait affiche NULLE PART : l'application
            renoncait en silence, la pastille disparaissait, et le conducteur restait avec
            l'ancien trace sans savoir qu'il ne menait plus nulle part. Rouge, parce que c'est
            le seul cas des trois ou il y a vraiment quelque chose a faire. */}
        {/* IL COMMENCE APRES LA COLONNE EN PORTRAIT, et c'est une consequence directe du
            point 2 : la colonne est remontee a six points sous le bandeau, la ou ce message
            commence. A gauche, il passait derriere la pastille d'alerte et le compteur — le
            message d'erreur est justement celui qu'il ne faut pas masquer. En paysage il n'y
            a pas de colonne a cet endroit : il garde toute la largeur. */}
        {erreurItineraire && !recalculating ? (
          <View
            style={[
              styles.echec,
              { top: bannerHeight + spacing.sm },
              landscape ? null : { left: spacing.md + LARGEUR_COLONNE + 4 },
            ]}
            pointerEvents="none"
          >
            <Text style={styles.echecTexte} numberOfLines={2}>
              {t('nav.noRoute')}
            </Text>
          </View>
        ) : null}

        {/* Poignee discrete : sans elle, rien n'indique que le bandeau s'ouvre. */}
        <View style={styles.grip} />
      </Pressable>


      {/* LA PASTILLE DE RECALCUL, EN BAS DE L'ECRAN (correctif du 8 novembre).
          Elle etait accrochee sous le bandeau de consigne ; le document la veut en bas, sur une
          carte visible a 100 %. Elle sort donc du bandeau — elle etait son enfant, en position
          absolue — pour devenir un element de l'ecran, pose au-dessus du cadre du bas quand
          celui-ci est ouvert. `pointerEvents="none"` : elle ne prend aucun geste, un conducteur
          doit pouvoir faire glisser la carte pendant le calcul. */}
      <RecalcToast
        visible={recalculating}
        lent={recalculLent}
        bottom={(bottomOpen ? bottomBarHeight : 0) + bottomInset + spacing.md}
      />

      {/* Compteur de vitesse et limite reglementaire, EN HAUT A GAUCHE et l'un sous l'autre,
          comme sur le site (`.speed-badge` puis `.limit-badge`). Ils etaient en bas, et un
          second compteur etait dessine par l'ecran de carte : d'ou la pastille en double.
          Ici, un seul endroit les affiche, et ils descendent juste sous le bandeau — dont la
          hauteur est MESUREE, pour ne jamais le chevaucher quelle que soit la consigne. */}
      {landscape ? (
        <>
          <SpeedBadge
            subscribe={subscribeFix}
            colors={colors}
            bottom={bottomInset + spacing.md}
            right={rightInset + spacing.md}
          />
          <SpeedLimitBadge
            limitKmh={limitKmh}
            subscribe={subscribeFix}
            bottom={bottomInset + spacing.md + 66}
            right={rightInset + spacing.md + 4}
          />
        </>
      ) : (
        /**
         * LA COLONNE DE GAUCHE EST DEVENUE UNE VRAIE COLONNE — point 3 du 21 novembre.
         *
         * CE QUE DEMANDE LE DOCUMENT : << colonne gauche propre — cadre vert / 8dp / bouton /
         * 8dp / 0 km/h / 8dp / 50 >>, parce qu'un bouton y chevauchait le compteur.
         *
         * CE QU'IL Y AVAIT ICI, ET POURQUOI C'ETAIT LE VRAI DEFAUT. Les trois elements etaient
         * poses un par un, chacun a une distance CALCULEE A LA MAIN depuis le bandeau : 48,
         * puis 48 + 66, puis 48 + 66 + 62. Ces nombres ne disaient pas << huit points d'ecart >>,
         * ils disaient << huit points PLUS la hauteur de la pastille d'au-dessus >>, et ils ne
         * valaient donc que tant que personne ne touchait a cette hauteur. Changer un rayon,
         * une bordure, une taille de police, et deux pastilles se superposaient sans qu'aucun
         * fichier ne l'annonce — c'est exactement l'accident que le client a photographie.
         *
         * MAINTENANT, LE CHEVAUCHEMENT EST IMPOSSIBLE, et pas seulement repare : les elements
         * sont dans une colonne qui les empile elle-meme, a huit points les uns des autres.
         * Plus personne n'a besoin de connaitre la hauteur du voisin. Et un element ABSENT —
         * la limite reglementaire est inconnue sur la plupart des routes algeriennes, le
         * compteur se tait avant le premier point GPS — ne laisse plus un trou au milieu de la
         * colonne : les autres remontent.
         *
         * L'ORDRE EST CELUI DU DOCUMENT DU 22 NOVEMBRE — point 5, << ORDRE FINAL >> :
         *
         *   1. pastille d'alerte (26)   premiere, 6 points sous le cadre vert
         *   2. vitesse actuelle
         *   3. limitation
         *   4. vue d'ensemble
         *   5. bouton de langue (44)    DERNIER
         *
         * LE BOUTON DE LANGUE ETAIT EN TETE LA VEILLE, et c'est le meme client qui l'avait
         * demande ainsi — le schema du point 3 du 21 novembre le montrait juste sous le cadre
         * vert. Il explique son changement d'avis au point 5 : le bouton le plus gros de la
         * colonne, celui qui porte un mot, n'a pas a etre le plus haut. En bas il tombe sous
         * le pouce, et la pastille d'alerte — qui ne fait que 26 points — prend la place ou
         * elle ne touche plus le cadre vert.
         *
         * LES TAILLES, ELLES, NE SUIVENT PAS LE DOCUMENT, ET C'EST ASSUME. Il ecrit << 34dp >>
         * pour la vitesse, la limitation et la vue d'ensemble ; les nôtres font 58, 50 et 48.
         * Ce sont les tailles essayees au volant depuis le 17 novembre : nos pastilles portent
         * DEUX lignes (le nombre et << km/h >>), la ou une vignette Android de 34 points n'en
         * porte qu'une. Les reduire rendrait le chiffre illisible a la vitesse ou l'on en a
         * besoin. C'est a signaler a M. Mansour, pas a trancher seul.
         */
        <View
          style={[styles.colonneGauche, { top: bannerTop + bannerHeight + BADGE_GAP, left: spacing.md }]}
          pointerEvents="box-none"
        >
          {/* LA PASTILLE D'ALERTE, PREMIERE — point 2. Elle n'est pas construite ici : l'ecran
              d'accueil la fabrique et nous la passe deja faite, parce que c'est lui qui tient
              le signalement en vue et le reglage des alertes. La colonne, elle, n'a besoin de
              savoir qu'une chose : ou elle se place. */}
          {pastilleAlerte}
          <SpeedBadge subscribe={subscribeFix} colors={colors} enColonne />
          <SpeedLimitBadge limitKmh={limitKmh} subscribe={subscribeFix} enColonne />
          {/* Vue d'ensemble du trajet, sous les deux pastilles, comme sur le site. */}
          <Pressable
            onPress={onOverview}
            accessibilityRole="button"
            accessibilityLabel={t('nav.overview')}
            style={[styles.overviewBtn, { backgroundColor: colors.surface, borderColor: colors.goldDeep }]}
          >
            {/* L'ATTENTE S'AFFICHE SUR LE BOUTON QU'ON VIENT D'APPUYER — << afficher un petit
                indicateur de chargement >>. C'est le seul endroit ou le conducteur la cherchera :
                il a appuye la, et il regarde encore la. Une banniere en haut de l'ecran aurait
                demande de lever les yeux pour apprendre qu'on travaille. */}
            {altEnCours ? (
              <ActivityIndicator size="small" color={colors.accentDark} />
            ) : (
              <Text style={{ fontSize: 17, color: colors.accentDark }}>⛶</Text>
            )}
          </Pressable>
          {/* Raccourci tamazight / derija, et appui long pour couper la voix — point 6 du 21,
              DERNIER depuis le point 5 du 22. */}
          <BoutonLangueNav colors={colors} />
        </View>
      )}

      {/* Il n'y a plus de colonne de boutons propre a cet ecran : la colonne des DIX boutons
          de l'accueil reste desormais affichee pendant tout le trajet (demande du client), et
          une seconde colonne aurait fait doublon — c'est d'ailleurs ce doublon qui tronquait
          l'affichage. Les commandes du trajet vivent dans le cadre du bas ci-dessous. */}

      {/* Cadre du bas, dans la disposition des cartes de navigation courantes : arreter a
          gauche, le temps restant en gros au centre, les etapes a droite. La duree est ce
          qu'on regarde le plus souvent — elle est donc au centre et en grand, et la distance
          l'accompagne sur la meme ligne que l'heure d'arrivee, plus discretement. */}
      {/* LE PANNEAU « TRAJET CHOISI » — document « Deux points », ecran 2.
       *
       *   << un appui sur un alternatif le met en evidence et affiche en bas le panneau "TRAJET
       *   CHOISI" (duree, distance, ecart, "Via …", heure d'arrivee) avec deux boutons :
       *   "Annuler" et "Prendre ce trajet" : le changement n'a lieu qu'apres cet appui. >>
       *
       * IL PREND LA PLACE DU CADRE DU BAS au lieu de se poser dessus, comme sur la maquette : le
       * cadre affiche la duree du trajet SUIVI, et deux durees l'une sous l'autre feraient lire
       * la mauvaise. Il revient des qu'on a repondu. */}
      {trajetChoisi && onPrendreTrajet ? (
        <View
          style={[
            landscape ? styles.bottomBarLandscape : styles.bottomBar,
            styles.panneauChoix,
            { backgroundColor: colors.surface },
            landscape
              ? { left: leftInset + CARD_MARGIN, width: cardWidth, bottom: bottomInset + CARD_MARGIN }
              : { paddingBottom: bottomInset + spacing.md },
          ]}
        >
          <Text style={styles.choixTitre} numberOfLines={1} adjustsFontSizeToFit>
            {t('nav.trajetChoisi', { n: trajetChoisi.rang })}
          </Text>
          <View style={styles.choixLigne}>
            <Text style={[styles.choixValeur, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatDuration(trajetChoisi.durationS)} · {formatDistance(trajetChoisi.distanceM)}
            </Text>
            <Text style={styles.choixEcart} numberOfLines={1}>
              {trajetChoisi.ecart}
            </Text>
          </View>
          <Text style={[styles.choixDetail, { color: colors.textMuted }]} numberOfLines={2}>
            {trajetChoisi.via ? `${trajetChoisi.via} · ` : ''}
            {t('nav.etaLong')} {formatClock24(new Date(now.getTime() + trajetChoisi.durationS * 1000))}
          </Text>
          {trajetChoisi.avis ? <Text style={styles.choixAvis}>⚠ {trajetChoisi.avis}</Text> : null}
          <View style={styles.choixBoutons}>
            <Pressable
              onPress={onAnnulerTrajet}
              accessibilityRole="button"
              style={[styles.choixBouton, styles.choixAnnuler, { borderColor: colors.border }]}
            >
              <Text style={[styles.choixBoutonTexte, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>
                {t('nav.annulerTrajet')}
              </Text>
            </Pressable>
            <Pressable
              onPress={onPrendreTrajet}
              accessibilityRole="button"
              style={[styles.choixBouton, styles.choixPrendre]}
            >
              <Text style={[styles.choixBoutonTexte, { color: '#FFFFFF' }]} numberOfLines={1} adjustsFontSizeToFit>
                {t('nav.prendreTrajet')}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* « Recentrer » flottant (point 12) : des que la carte a ete deplacee ou zoomee a la
          main, il reste a l'ecran — meme cadre du bas ferme — pour revenir a tout moment au
          suivi du vehicule. Il se place au-dessus du cadre, jamais dessus. */}
      {!following && !trajetChoisi ? (
        // Rangee pleine largeur et `pointerEvents="box-none"` : c'est la seule facon de CENTRER
        // un element en position absolue. Un `alignSelf: 'center'` seul le laissait colle a
        // gauche, par-dessus les pastilles de vitesse.
        <View
          pointerEvents="box-none"
          style={[styles.resumeRow, { bottom: (bottomOpen ? bottomBarHeight : bottomInset) + spacing.md }]}
        >
          <Pressable
            onPress={onRecenter}
            accessibilityRole="button"
            accessibilityLabel={t('nav.recenter')}
            style={[styles.resumePill, { backgroundColor: colors.accent }]}
          >
            <Text style={[styles.resumeText, { color: colors.accentText }]}>🎯 {t('nav.recenter')}</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Cadre ferme : un petit bouton en bas a droite le rouvre, comme `#navBottomReopenBtn`. */}
      {!bottomOpen && !trajetChoisi ? (
        <Pressable
          onPress={() => setBottomOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t('nav.showPanel')}
          style={[
            styles.reopenPill,
            { bottom: bottomInset + spacing.md, backgroundColor: colors.surface, borderColor: colors.goldDeep },
          ]}
        >
          <Text style={{ fontSize: 16, color: colors.accentDark, fontWeight: '800' }}>⌃</Text>
        </Pressable>
      ) : null}

      {bottomOpen && !trajetChoisi ? (
      <View
        onLayout={(e) => setBottomBarHeight(Math.round(e.nativeEvent.layout.height))}
        style={[
          landscape ? styles.bottomBarLandscape : styles.bottomBar,
          { backgroundColor: colors.surface },
          landscape
            ? { left: leftInset + CARD_MARGIN, width: cardWidth, bottom: bottomInset + CARD_MARGIN }
            : { paddingBottom: bottomInset + spacing.md },
        ]}
        pointerEvents="box-none"
      >
        {/* Meme contenu que le cadre du bas de la version web (`#navBottom`) : duree et
            distance restantes a gauche, puis retour, recherche, recentrer, et « Fin ». Il n'y
            avait ici qu'une croix et une icone d'etapes. */}
        <View style={styles.bottomRow} pointerEvents="box-none">
        <Pressable
          onPress={onShowSteps}
          accessibilityRole="button"
          accessibilityLabel={t('nav.steps')}
          style={styles.bottomRemain}
        >
          {/* Trois lignes courtes plutot qu'une longue tronquee (« 491 km · arriv... ») :
              distance en grand, duree, puis heure d'arrivee — l'ordre du site. */}
          {remaining ? (
            <>
              <Text style={[styles.bigDuration, { color: colors.accentDark }]} numberOfLines={1} adjustsFontSizeToFit>
                {formatDistance(remaining.distanceM)}
              </Text>
              <Text style={[styles.bottomSub, { color: colors.textMuted }]} numberOfLines={1}>
                {formatDuration(remaining.durationS)}
              </Text>
            </>
          ) : (
            <Text style={[styles.bottomSub, { color: colors.textMuted }]}>{t('nav.recalculating')}</Text>
          )}
        </Pressable>

        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t('nav.back')}
          style={[styles.bottomRound, { backgroundColor: colors.surfaceAlt }]}
        >
          <Text style={{ fontSize: 17, color: colors.text }}>↩</Text>
        </Pressable>

        <Pressable
          onPress={onSearch}
          accessibilityRole="button"
          accessibilityLabel={t('map.searchPlaceholder')}
          style={[styles.bottomRound, { backgroundColor: colors.surfaceAlt }]}
        >
          <Text style={{ fontSize: 17, color: colors.text }}>🔍</Text>
        </Pressable>

        {/* « Recentrer » reste TOUJOURS la, actif ou non : le client l'a trouve absent, et un
            bouton qui apparait et disparait donne l'impression d'un defaut. Quand la camera
            suit deja, il remet simplement le suivi — geste sans effet visible, mais sans
            surprise non plus. Il est mis en avant des que la carte a ete deplacee a la main. */}
        <Pressable
          onPress={onRecenter}
          accessibilityRole="button"
          accessibilityLabel={t('nav.recenter')}
          style={[
            styles.bottomRound,
            { backgroundColor: following ? colors.surfaceAlt : colors.accent },
          ]}
        >
          <Text style={{ fontSize: 18, color: following ? colors.text : colors.accentText }}>🎯</Text>
        </Pressable>

        <Pressable
          onPress={onEnd}
          accessibilityRole="button"
          accessibilityLabel={t('nav.stop')}
          style={[styles.stopBtn, { backgroundColor: colors.danger }]}
        >
          <Text style={styles.stopLabel}>⏹ {t('nav.end')}</Text>
        </Pressable>
        </View>

        {/* L'heure d'arrivee prend une LIGNE ENTIERE sous les boutons.
            Elle etait jusqu'ici la troisieme ligne de la colonne de gauche, large d'une
            centaine de points une fois les quatre boutons places : « Arrivee estimee 17… »,
            tronquee, comme le client l'a photographiee. Aucune reduction de police ne reglait
            cela pour toutes les langues — l'arabe est plus long encore. Sur sa propre ligne,
            elle tient en entier quelle que soit la langue, et le cadre grandit de quinze
            points, ce que sa hauteur mesuree repercute au reste de l'ecran. */}
        {/* Derniere ligne : heure d'arrivee au centre, et la croix de fermeture a DROITE, DANS
            le cadre (point 1 du client).
            Elle etait jusqu'ici a cheval sur le bord superieur, dans l'angle haut droit — c'est
            exactement la que descend la colonne des dix boutons. Deux zones tactiles s'y
            touchaient : viser le dernier bouton fermait le cadre une fois sur deux. En bas a
            droite, elle n'a plus de voisine, et sa zone tactile fait les 48 points reglementaires
            la ou elle n'en faisait que 30. */}
        <View style={styles.bottomFoot}>
          {remaining && eta ? (
            <Text
              style={[styles.bottomEta, { color: colors.accentDark }]}
              numberOfLines={1}
              accessibilityLabel={`${t('nav.etaLong')} ${formatClock24(eta)}`}
            >
              🏁 {t('nav.etaLong')} {formatClock24(eta)}
            </Text>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          <Pressable
            onPress={() => setBottomOpen(false)}
            accessibilityRole="button"
            accessibilityLabel={t('nav.hidePanel')}
            hitSlop={8}
            style={[styles.closeBtn, { backgroundColor: colors.surfaceAlt }]}
          >
            <Text style={[styles.closeGlyph, { color: colors.text }]}>✕</Text>
          </Pressable>
        </View>
      </View>
      ) : null}
    </>
  );
});

const styles = StyleSheet.create({
  echec: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    backgroundColor: '#C0392B',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  echecTexte: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' as const, textAlign: 'center' },

  topBanner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  /* Les styles de la consigne — fleche, instruction, ecusson de route, languette « puis » —
   * ont suivi la consigne dans PanneauDirection. Les laisser ici aurait fait croire que ce
   * bandeau l'affiche encore. */
  clockRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    /* LE FILET EST PASSE DESSOUS avec l'horloge : il separe les deux lectures, et il doit
     * rester ENTRE elles. Laisse au-dessus, il aurait dessine un trait sous le bord du
     * bandeau, c'est-a-dire nulle part. */
    marginBottom: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.25)',
  },
  clockItem: { color: 'rgba(255,255,255,0.92)', fontSize: 12.5, fontWeight: '700' as const },
  // « 491 km · Arrivee estimee 16:25 » : la ligne la plus longue du bandeau. Elle se reduit
  // legerement plutot que d'etre coupee par des points de suspension.
  clockRight: { flexShrink: 1, textAlign: 'right', marginLeft: spacing.md },
  grip: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    marginTop: spacing.sm,
    marginBottom: -spacing.sm,
    backgroundColor: 'rgba(255,255,255,0.32)',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
  },
  // Variantes paysage : cartes flottantes a gauche, coins arrondis de tous cotes.
  topBannerLandscape: {
    position: 'absolute',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    borderRadius: radius.lg,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  bottomBarLandscape: {
    position: 'absolute',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  // Cinq elements sur une ligne : les pastilles rapetissent et l'ecart est constant, pour
  // qu'aucune ne touche sa voisine meme sur un ecran de 360 points (regle generale du client :
  // jamais de contact entre deux elements).
  bottomRound: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.sm,
  },
  stopBtn: {
    height: 40,
    borderRadius: 20,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.sm,
  },
  stopLabel: { color: '#fff', fontSize: 13.5, fontWeight: '800' as const },
  bottomEta: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '800' as const,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    marginTop: 6,
  },
  /** Ligne du bas : l'heure d'arrivee occupe la largeur restante, la croix se range a droite. */
  bottomFoot: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  closeBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.lg,
  },
  closeGlyph: { fontSize: 16, fontWeight: '800' as const, lineHeight: 18 },
  reopenPill: {
    position: 'absolute',
    right: spacing.md,
    width: 52,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  /* Au-dessus de la colonne des dix boutons, dont le bas descend plus que ce panneau ne monte. */
  panneauChoix: { elevation: 16, zIndex: 16 },
  choixTitre: { color: '#4F7FB8', fontSize: 11.5, fontWeight: '800' as const, letterSpacing: 0.4 },
  choixLigne: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  choixValeur: { flex: 1, fontSize: 25, lineHeight: 31, fontWeight: '800' as const },
  choixEcart: { color: '#B4771E', fontSize: 14, fontWeight: '800' as const },
  choixDetail: { fontSize: 12.5, marginTop: 1 },
  choixAvis: { color: '#C96A10', fontSize: 12, lineHeight: 16, fontWeight: '700' as const, marginTop: 4 },
  choixBoutons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  choixBouton: {
    height: 48,
    borderRadius: 24,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choixAnnuler: { flex: 4, borderWidth: 2 },
  choixPrendre: { flex: 7, backgroundColor: '#0F5C2E' },
  choixBoutonTexte: { fontSize: 15, fontWeight: '800' as const },
  resumeRow: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  resumePill: {
    paddingHorizontal: spacing.lg,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  resumeText: { fontSize: 14, fontWeight: '800' as const },
  /**
   * LA COLONNE DE GAUCHE EN PORTRAIT : un seul cadre absolu, et quatre enfants dans le flux.
   *
   * `gap: 8` est la valeur exacte du document, et c'est maintenant le SEUL endroit ou l'ecart
   * entre deux elements de cette colonne est ecrit. `alignItems: 'center'` remplace les
   * decalages de 4 et 5 points qui recentraient a la main des pastilles de largeurs
   * differentes (58, 50, 48) — un calcul de plus qui ne survivait pas a un changement de
   * taille. La colonne n'a pas de largeur imposee : elle prend celle de son plus large enfant.
   */
  colonneGauche: { position: 'absolute', alignItems: 'center', gap: 8 },
  overviewBtn: {
    /* 48 -> 58, et des coins de 10 : toute la colonne a une seule taille depuis la capture
     * du 29 novembre. Voir navigation/tailleColonne.ts. */
    width: TAILLE_PASTILLE,
    height: TAILLE_PASTILLE,
    borderRadius: COINS_PASTILLE,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  bottomRow: { flexDirection: 'row', alignItems: 'center' },
  bottomRemain: { flexShrink: 1, minWidth: 92, gap: 1 },
  bigDuration: { fontSize: 21, fontWeight: '800' as const, lineHeight: 25 },
  bottomSub: { fontSize: 13, fontWeight: '600' as const, fontVariant: ['tabular-nums'] },
});
