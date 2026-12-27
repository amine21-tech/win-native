import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActivityIndicator, Alert, Animated, Easing, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  BADGE_GARE,
  egsaForAirport,
  isAirport,
  isTrainStation,
  LIEN_AEROPORT,
  LIEN_GARE,
  REBOND_MS,
  REBOND_PX,
  SNTF_URL,
} from '../reports/transport';
import type { Route, RouteMode } from '../navigation/routing';
import type { GeocodedResult } from '../search/geocode';
import { formatDistance } from '../shared';
import { useAdminSession } from '../store/admin';
import { lookupPlacePhoto, photoSource } from '../place/placePhoto';
import { localPhotoUri } from '../place/photoCache';
import { useMyPlaceIds, useRefreshMyPlaces } from '../place/useMyPlaces';
import { ManagePlaceSheet } from './ManagePlaceSheet';
import { MyPlaceSheet } from './MyPlaceSheet';
import { ReportPhotoSheet } from './ReportPhotoSheet';
import { ApiError } from '../api/client';
import { clearSearchCache } from '../search/usePlaceSearch';
import { ConfirmDeleteSheet } from './ConfirmDeleteSheet';
import { messageErreurCode, supprimerAdresse } from '../place/suppression';
import { GererFiche } from './GererFiche';
import { usePlaces } from '../store/places';
import { fonts, radius, spacing, typography, vip, type Palette } from '../theme';
import { AdminEditPlaceSheet } from './AdminEditPlaceSheet';
import { CorrectionSheet } from './CorrectionSheet';
import { VipActionSheet } from './VipActionSheet';
import { AvisVip } from './vip/AvisVip';
import { BadgeVipShimmer } from './vip/BadgeVipShimmer';
import { CarouselPhotos } from './vip/CarouselPhotos';
import { HorairesVip } from './vip/HorairesVip';
import { BandeauVip } from './vip/BandeauVip';
import { HALO_ALPHA_PARTENAIRE, HALO_COULEUR_PARTENAIRE } from './vip/degradeDore';
import { HaloPulseVip } from './vip/HaloPulseVip';
import { aDesHoraires } from '../place/horaires';
import { TripCard } from './TripCard';
import { WinPlaceActions, WinPlaceCard } from './WinPlaceCard';

export type SelectedPlace = GeocodedResult & { distanceM?: number };

/**
 * Rayon des deux coins hauts de la fiche. Trente points, valeur de la maquette du 27 octobre.
 *
 * IL EST NOMME DEPUIS LE CORRECTIF AADOU parce qu'une seconde chose le lit : les anneaux du
 * halo dore, qui doivent epouser la courbe de la fiche. Un halo au rayon different de celui de
 * la carte qu'il entoure se decolle aux quatre coins, et c'est precisement la que l'oeil le
 * regarde. Deux copies d'un meme nombre finissent par differer.
 */
const RAYON_FICHE = 30;

/**
 * Referme la fiche APRES avoir laisse un panneau enfant disparaitre.
 *
 * LE DEFAUT QU'ELLE CORRIGE. `onDeleted` faisait `setMyEditOpen(false)` puis `onClose()` dans
 * le meme gestionnaire. React groupe les deux : la fiche parente renvoyait null et emportait le
 * `<Modal>` enfant, qui n'avait JAMAIS eu un seul rendu avec `visible={false}`. Android, lui,
 * avait ouvert sa fenetre native : elle restait a l'ecran, vide, par-dessus l'application, qui
 * se figeait puis se fermait. C'est le plantage rapporte a la suppression d'un lieu.
 *
 * Laisser passer l'animation de fermeture suffit : le Modal recoit son rendu ferme, se retire
 * proprement, et la fiche disparait ensuite. Trois cents millisecondes, la duree de la
 * glissade de React Native ; on ne la voit pas, et elle evite d'arracher une fenetre ouverte.
 */
const FERMETURE_MODAL_MS = 320;

function refermerApresModal(fermer: () => void) {
  setTimeout(fermer, FERMETURE_MODAL_MS);
}

type Props = {
  place: SelectedPlace | null;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onClose: () => void;
  colors: Palette;
  hasUserPosition: boolean;
  /** Declenche une mesure GPS quand la position manque (voir le bloc « sans position »). */
  onRequestPosition?: () => void;
  routes: Route[];
  routesLoading: boolean;
  routesError: boolean;
  routeMode: RouteMode;
  onRouteModeChange: (mode: RouteMode) => void;
  selectedRouteIndex: number;
  onSelectRoute: (index: number) => void;
  onStartNavigation: () => void;
  /** Hauteur reelle de la fiche : la carte cadre les trajets dans ce qui reste visible. */
  onHauteur?: (hauteur: number) => void;
  /** Le serveur a confirme la suppression : l'ecran le dit, au lieu de fermer sans un mot. */
  onSupprime?: () => void;
  /** La fiche vient d'etre reduite, ou rouverte : l'ecran degage alors le haut de la carte. */
  onReduite?: (reduite: boolean) => void;
};

/**
 * Photo d'illustration d'un lieu deja reference (ville, village, site emblematique), quand la
 * fiche n'a pas de photo de contributeur. Voir src/place/placePhoto.ts pour la regle exacte :
 * liste verifiee a la main d'abord, article Wikipedia ensuite, et rien du tout pour un commerce.
 */
function usePlacePhoto(place: SelectedPlace | null): string | null {
  const [photo, setPhoto] = useState<string | null>(null);

  useEffect(() => {
    setPhoto(null);
    if (!place || place.photoUrl || (place.photos?.length ?? 0) > 0) return;
    let cancelled = false;
    void (async () => {
      const found = await lookupPlacePhoto(place);
      if (cancelled || !found) return;
      /* DEUX VOIES, et c'est deliberé.
       *
       * On telecharge l'image nous-memes quand c'est possible : Wikimedia refuse les requetes
       * sans agent declare, et rien ne garantit que le composant natif transmette les en-tetes
       * de la source. Mais `downloadAsync` appartient a la partie depreciee d'expo-file-system
       * et peut tout simplement ne pas exister dans la compilation — c'est ce qui s'est produit,
       * et la fiche se retrouvait sans photo alors que l'adresse etait trouvee.
       *
       * Faute de telechargement, on affiche donc l'adresse distante telle quelle : les en-tetes
       * y sont jointes par `photoSource`, et si le composant les transmet, l'image s'affiche.
       * Deux chances valent mieux qu'une seule. */
      const local = await localPhotoUri(found);
      if (!cancelled) setPhoto(local ?? found);
    })();
    return () => {
      cancelled = true;
    };
  }, [place]);

  return photo;
}

export function PlaceSheet({
  place,
  isFavorite,
  onToggleFavorite,
  onClose,
  colors,
  hasUserPosition,
  onRequestPosition,
  routes,
  routesLoading,
  routesError,
  routeMode,
  onRouteModeChange,
  selectedRouteIndex,
  onSelectRoute,
  onStartNavigation,
  onHauteur,
  onReduite,
  onSupprime,
}: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const wikiPhoto = usePlacePhoto(place);
  const gallery = place?.photos?.length ? place.photos.map((p) => p.url) : place?.photoUrl ? [place.photoUrl] : [];
  const [mainPhoto, setMainPhoto] = usePhotoSelection(gallery, wikiPhoto);
  /* Trois etats explicites pour la photo, et non « ca marche ou rien ».
   *
   * Le client a decrit le symptome exactement : un cadre gris vide a la premiere recherche,
   * plus de cadre du tout a la seconde. Un cadre vide et silencieux ne dit rien a personne —
   * ni a l'utilisateur, ni au developpeur. Desormais : pendant le chargement, le cadre porte
   * un indicateur ; en cas d'echec, il disparait entierement plutot que de rester vide ; le
   * bandeau de credit n'apparait qu'une fois l'image reellement affichee. */
  const [photoState, setPhotoState] = useState<'loading' | 'ok' | 'failed'>('loading');
  useEffect(() => setPhotoState('loading'), [mainPhoto]);
  /* Changer de lieu referme le panneau de gestion. Sans cela, fermer la fiche en le laissant
   * ouvert le faisait reapparaitre sur le lieu SUIVANT — et les trois actions auraient alors
   * porte sur une fiche que l'utilisateur n'avait pas choisie. */
  useEffect(() => setManageOpen(false), [place?.placeId]);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [adminEditOpen, setAdminEditOpen] = useState(false);
  const adminToken = useAdminSession((s) => s.token);
  /* Ce lieu a-t-il ete enregistre depuis CET appareil ? Le serveur en est seul juge — il garde
   * l'appareil createur — et c'est ce qui ouvre « Modifier » et « Supprimer ». */
  const myPlaceIds = useMyPlaceIds();
  const refreshMyPlaces = useRefreshMyPlaces();
  const oublierLieu = usePlaces((s) => s.oublierLieu);
  const [myEditOpen, setMyEditOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [photoReportOpen, setPhotoReportOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  /** Refus du code de suppression, affiche dans la boite (point 3, decembre 2026). */
  const [erreurCode, setErreurCode] = useState<string | null>(null);
  /* LA PORTE DU CODE VIP — point B du 18 novembre. Elle remplace le mur : voir la note de
   * `expliquerDroit` et le composant VipActionSheet.
   *
   * ELLE ETAIT DECLAREE TRENTE LIGNES PLUS BAS, c'est-a-dire APRES le `return null` qui suit.
   * C'est la cause de l'ecran noir du 19 novembre, et elle est invisible a la lecture : la
   * ligne est parfaitement ordinaire, et rien ne la relie au `return` qui la condamne.
   *
   * Tant qu'aucun lieu n'est choisi, la fiche execute les hooks ci-dessus et sort. Des qu'on
   * en ouvre un, elle en execute UN DE PLUS. React les compte, constate qu'il en est venu plus
   * qu'au rendu precedent, et leve « Rendered more hooks than during the previous render ».
   * Personne ne rattrapait l'exception : elle demontait l'arbre entier, et l'utilisateur
   * voyait un ecran noir sans un mot — exactement au moment d'ouvrir un lieu cherche.
   *
   * verifier-hooks.py relit desormais tout le projet pour qu'aucun hook ne repasse sous un
   * retour anticipe. */
  const [vipActionOpen, setVipActionOpen] = useState(false);
  /* LA FICHE REDUITE — document « Deux points », ecran 1. Sa maquette montre la carte sur les
   * deux tiers de l'ecran et, dessous, seulement les trois cartes et « C'est parti ». La fiche
   * complete en couvre jusqu'a soixante-douze pour cent : les traces y seraient, mais dans une
   * bande trop mince pour leurs bulles. Elle reste le defaut, rien n'en est retire ; un bouton
   * la replie pour regarder les trajets, et la rouvre. */
  const [reduiteVoulue, setReduite] = useState(false);
  useEffect(() => setReduite(false), [place]);
  const reductible = hasUserPosition && routes.length > 1;
  const reduite = reductible && reduiteVoulue;
  const ficheReduite = place !== null && reduite;
  useEffect(() => onReduite?.(ficheReduite), [ficheReduite, onReduite]);
  if (!place) return null;

  const isContributed = place.source === 'win';
  const isMine = !!place.placeId && myPlaceIds.has(place.placeId);
  /* CORRIGER ET RETIRER SONT OUVERTS A TOUS — decision du client, 19 octobre 2026.
   *
   * Il y avait ici `isMine || isContributor` : seul l'auteur de la fiche, ou un contributeur
   * designe, pouvait agir. Le client l'a tranche autrement, apres que le risque lui a ete
   * expose : n'importe quel utilisateur peut corriger ou retirer n'importe quelle adresse.
   * C'est le fonctionnement des cartes communautaires — une adresse fausse est reparee par la
   * premiere personne qui passe devant, au lieu d'attendre qu'un contributeur la voie.
   *
   * Il reste une seule condition, et ce n'est pas un droit : la fiche doit exister CHEZ NOUS.
   * Un resultat brut d'OpenStreetMap n'a rien a modifier ni a retirer de notre cote.
   *
   * Le serveur decide, ceci n'est que l'affichage — et il garde l'etat precedent de chaque
   * fiche pour que tout geste se repare. */
  const peutGerer = Boolean(place.placeId);

  /* PLUS AUCUNE EXCEPTION : UNE FICHE PARTENAIRE SE SUPPRIME COMME UNE AUTRE — 24 novembre.
   *
   * Il y avait ici `peutGerer && (isMine || !place.isPartner)`. Une fiche payee ne pouvait etre
   * retiree que par son auteur ou par l'equipe, et le serveur refusait de la meme facon. Cette
   * reserve etait de moi, pas du client : sa decision du 19 octobre disait deja << n'importe
   * quel utilisateur peut faire cette action >>, et j'avais mis les fiches partenaires a part
   * parce qu'elles ont ete payees.
   *
   * IL L'A TRANCHE LE 24 NOVEMBRE, capture d'ecran a l'appui : << l'adresse VIP et non VIP sera
   * supprimee >>. Ce qui se passait pour lui : il appuyait sur Supprimer, une alerte lui
   * repondait que le retrait passait par l'equipe, et rien ne se supprimait. Sur son propre
   * telephone, avec ses propres fiches d'essai — creees depuis le site, donc rattachees a un
   * autre appareil que le sien.
   *
   * CE QUI PROTEGE ENCORE, ET QUI N'A PAS BOUGE : la suppression reste LOGIQUE cote serveur
   * (`deleted_at`), l'etat precedent de la fiche part dans le journal de moderation a chaque
   * geste, et la boite de confirmation nomme la fiche. Un retrait abusif se defait ; il ne
   * detruit rien. */
  const peutSupprimer = peutGerer;
  /**
   * FICHE COMPACTE pour une adresse enregistree par un utilisateur WIN (point 12 du client).
   *
   * Elle ne remplace pas la fiche generale, elle vient a cote — voir WinPlaceCard pour ce qui
   * justifie les deux. Depuis le 26 decembre elle porte le meme bloc de trajet que l'autre.
   *
   * Les fiches PARTENAIRES restent sur la fiche generale, bien qu'elles viennent aussi de chez
   * nous : elles portent un telephone, un WhatsApp, une promotion — tout ce pour quoi elles ont
   * ete payees, et que resumer reviendrait a retirer.
   */
  const compacte = isContributed && !place.isPartner && Boolean(place.placeId);
  /* Seules les photos de contributeurs se signalent : une illustration Wikimedia ne nous
   * appartient pas, et il n'y a rien a moderer chez nous la concernant. */
  const currentPhotoId = place.photos?.find((ph) => ph.url === mainPhoto)?.id ?? null;

  /* La confirmation est obligatoire et le dit clairement : la suppression efface la photo, les
   * coordonnees et tout ce qui est rattache au lieu, sans retour possible cote utilisateur. */
  /* GERER UNE FICHE PARTENAIRE PAR LE CODE WIN — point B du 18 novembre, chemin deplace.
   *
   * Il y avait ici une alerte << fiche partenaire >> qui refusait la suppression et proposait,
   * en troisieme choix, d'ouvrir la gestion par code. La suppression n'est plus refusee : cette
   * alerte n'a plus d'objet, et la gestion par code devient une ligne a elle, visible dans
   * << Gerer cette fiche >> sur les seules fiches partenaires. Elle mene aux deux actions que
   * la suppression ordinaire ne fait pas : declasser, ou supprimer definitivement. */
  const ouvrirGestionVip = () => setVipActionOpen(true);

  const askDelete = () => setDeleteOpen(true);

  /**
   * Retire la fiche, puis le lieu de ce telephone.
   *
   * << ERREUR SURVENUE >> SUR UNE ADRESSE ANCIENNE (point 3B du client, 27 octobre). Supprimer
   * une adresse deja retiree du serveur rendait un 404, que l'ecran affichait comme une panne.
   * Or, du point de vue de l'utilisateur, une adresse qui n'existe plus EST supprimee : lui
   * annoncer une erreur pour cela n'a aucun sens.
   *
   * Le client demandait d'ignorer toutes les erreurs du serveur. Je ne le fais pas : une vraie
   * panne — reseau coupe, serveur indisponible — laisserait la fiche visible par tous les
   * autres utilisateurs alors qu'on lui aurait dit qu'elle etait supprimee. Seul le cas
   * << elle n'est deja plus la >> est traite en succes ; le reste se dit.
   */
  const confirmerSuppression = (code?: string) => {
    const placeId = place.placeId;
    if (!placeId) return;
    setDeleting(true);
    setErreurCode(null);
    /* Le code a 4 chiffres part au serveur, qui seul le verifie. Un refus laisse la boite
     * ouverte avec le message et les essais restants : rien n'est supprime. */
    let refusCode = false;
    void supprimerAdresse(placeId, code ?? '')
      .catch((e: unknown) => {
        const message = messageErreurCode(e, t);
        if (message) {
          refusCode = true;
          setErreurCode(message);
          return;
        }
        const dejaPartie = e instanceof ApiError && (e.status === 404 || e.status === 410);
        if (!dejaPartie) throw e;
      })
      .then(() => {
        if (refusCode) return;
        clearSearchCache();
        /* Le lieu doit aussi quitter l'historique et les favoris DU TELEPHONE : la barre
         * de recherche les affiche, et sans cela la fiche supprimee reparaissait des
         * qu'on retapait son nom. */
        oublierLieu(place.lat, place.lon);
        refreshMyPlaces();
        setDeleteOpen(false);
        onClose();
        onSupprime?.();
      })
      .catch(() => {
        setDeleteOpen(false);
        Alert.alert(t('errors.unknown'));
      })
      .finally(() => setDeleting(false));
  };

  const canOrder = !!place.whatsapp && place.isPartner;

  const call = (n: string) => void Linking.openURL(`tel:${n.replace(/\s+/g, '')}`);
  /* Viber attend le numero SANS le plus ni les espaces : `viber://chat?number=213550...`.
   * Un numero recopie tel quel ouvrirait une conversation vide. */
  const viber = (n: string) => {
    const propre = n.replace(/[^\d]/g, '');
    void Linking.openURL(`viber://chat?number=${propre}`).catch(() => call(n));
  };

  const whatsapp = (n: string, text?: string) =>
    void Linking.openURL(`https://wa.me/${n.replace(/[^0-9]/g, '')}${text ? `?text=${encodeURIComponent(text)}` : ''}`);
  const email = (addr: string) => void Linking.openURL(`mailto:${addr}`);

  /* LA CROIX ET LE COEUR NE DOIVENT JAMAIS SE TOUCHER.
   *
   * La croix flotte en haut a droite de la fiche ; le coeur, lui, est au bout de la ligne du
   * nom. Quand la fiche s'ouvre sur une photo, un badge de partenaire ou l'encadre de gestion,
   * cette ligne commence assez bas et les deux se croisent de loin. Sans rien de tout cela,
   * elle commence a vingt-neuf points du haut — la croix en occupe quarante-huit — et les deux
   * boutons se chevauchaient, au point qu'aucun des deux n'etait sur a toucher.
   *
   * On reserve donc la bande de la croix quand rien d'autre ne la reserve. La mesure est dans
   * `styles.sousLaCroix`, et elle ne s'applique qu'a ce cas-la : ailleurs, elle creerait un
   * blanc au-dessus de la photo. */
  const blocPhoto = Boolean(mainPhoto && photoState !== 'failed');
  const entetePleine = compacte
    ? blocPhoto || peutGerer
    : Boolean(adminToken && place.source === 'win') || place.isPartner || blocPhoto;

  /* LE DERNIER BOUTON PASSAIT SOUS LA BARRE DE NAVIGATION D'ANDROID.
   *
   * La fiche est collee au bas de l'ecran (`bottom: 0`), et le bas de l'ecran n'appartient pas
   * a l'application : c'est la barre du systeme, trois boutons ou un trait de geste, entre
   * vingt-quatre et quarante-huit points selon le telephone. Sa marge basse etait une valeur
   * fixe qui ignorait cette bande. Resultat vu par le client : << Gerer cette fiche >> affiche,
   * mais coupe — present a l'ecran et impossible a lire.
   *
   * La marge se calcule donc a partir de ce que le telephone declare lui-meme. */
  return (
    <View
      onLayout={(e) => onHauteur?.(Math.round(e.nativeEvent.layout.height))}
      style={[
        styles.sheet,
        { backgroundColor: colors.surface, paddingBottom: insets.bottom + spacing.lg },
        /* LA BORDURE DOREE DE LA CARTE VIP — point B du correctif v2 : << Bordure doree
         * complete autour de la carte (strokeColor #F0B429, les 4 cotes). >>
         *
         * SEULES LES FICHES PARTENAIRES L'ONT, et c'est tout le propos du point B : le client
         * ecrit que la carte VIP << ressemble a une fiche ordinaire >>. Une fiche ordinaire ne
         * doit donc surtout pas en recevoir une.
         *
         * ELLE EST AJOUTEE A LA FEUILLE, SANS RIEN LUI RETIRER : le rayon de trente points et
         * le fond qui suit le theme restent ceux de sa maquette du 27 octobre. La bordure
         * repousse le contenu de deux points vers l'interieur, ce qui est exactement ce qu'une
         * bordure doit faire — et ce que les cent quarante points de marge laterale absorbent
         * sans qu'une ligne se deplace. */
        /* TROIS POINTS DEPUIS LE CORRECTIF AADOU — << 0 0 0 3px #F0B429 >>. Voir
         * `vip.cardStroke` pour la raison du point supplementaire. */
        place.isPartner
          ? { borderWidth: vip.cardStroke, borderColor: colors.gold300 }
          : null,
      ]}
    >
      {/* LA SECONDE MOITIE DE SA DEMANDE : << + glow rgba(240,180,41,0.6) >>. Trois anneaux et
          non une ombre portee, parce qu'Android ignore `shadowColor` et `shadowRadius` — c'est
          le diagnostic du 1er decembre, pose sur la carte VIP du profil et verifie depuis. */}
      {/* L'OR DE SA PAGE 4, ET NON CELUI DE LA CARTE DE PROFIL. << glow rgba(240,180,41,0.6) >>
          est exactement #F0B429 a 0,6 - le meme or que la bordure de trois points que la meme
          ligne demande, ce qui est coherent : une lueur est le prolongement de son trait. Le
          profil garde son #C8880E, qui vient d'une autre maquette. */}
      {place.isPartner ? (
        <HaloPulseVip
          rayon={RAYON_FICHE}
          collerEnBas
          couleur={HALO_COULEUR_PARTENAIRE}
          alpha={HALO_ALPHA_PARTENAIRE}
        />
      ) : null}
      <View style={[styles.grip, { backgroundColor: colors.border }]} />
      {/* LE BANDEAU D'EN-TETE DORE A REMPLACE LE LISERE — correctif Aadou, correction 3.
          Hors du defilement, d'un bord a l'autre : il marque la fiche et ne remonte pas avec le
          texte, comme le lisere avant lui. Les fiches ordinaires n'en ont pas, et c'est tout
          l'interet : la difference se voit avant d'avoir lu un mot. */}
      {place.isPartner ? <BandeauVip /> : null}
      {reductible ? (
        <Pressable
          onPress={() => setReduite((v) => !v)}
          accessibilityRole="button"
          hitSlop={6}
          style={[styles.replier, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
        >
          <Text style={[styles.replierTexte, { color: colors.text }]} numberOfLines={1}>
            {reduite ? `⌃  ${t('trip.ficheComplete')}` : `🗺️  ${t('trip.voirCarte')}`}
          </Text>
        </Pressable>
      ) : null}
      {reduite ? (
        <TripCard
          reduite
          routes={routes}
          selectedIndex={selectedRouteIndex}
          onSelect={onSelectRoute}
          loading={routesLoading}
          error={routesError}
          mode={routeMode}
          onModeChange={onRouteModeChange}
          onStart={onStartNavigation}
          colors={colors}
        />
      ) : (
      <>
      {/* `flexShrink` EST INDISPENSABLE, et son absence est un piege connu de React Native :
          il vaut zero par defaut, la liste garde alors la hauteur de son contenu, et les
          boutons epingles en dessous sont simplement pousses hors du cadre. C'est exactement
          ce qui arrivait au panneau de la Qibla. Avec lui, la liste accepte de rapetisser et
          rend la place aux actions. */}
      <ScrollView
        style={styles.defilant}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={entetePleine ? undefined : styles.sousLaCroix}
      >
        {compacte ? (
          <WinPlaceCard
            place={place}
            colors={colors}
            photo={mainPhoto}
            photoState={photoState}
            onPhotoLoad={() => setPhotoState('ok')}
            onPhotoError={() => setPhotoState('failed')}
            isFavorite={isFavorite}
            onToggleFavorite={onToggleFavorite}
            peutGerer={peutGerer}
            onEdit={() => setMyEditOpen(true)}
            trajet={
              hasUserPosition ? (
                <TripCard
                  sansDepart
                  routes={routes}
                  selectedIndex={selectedRouteIndex}
                  onSelect={onSelectRoute}
                  loading={routesLoading}
                  error={routesError}
                  mode={routeMode}
                  onModeChange={onRouteModeChange}
                  onStart={onStartNavigation}
                  colors={colors}
                />
              ) : null
            }
          />
        ) : (
        <>
        {/* Encadre dore, en tete de fiche — le bouton de gestion admin de v83 etait un lien
            discret tout en bas, facile a manquer (doc "22 chantiers" #17). Reserve aux fiches
            WIN (source='win') : rien a gerer sur un resultat OpenStreetMap brut. */}
        {adminToken && place.source === 'win' ? (
          <Pressable
            onPress={() => setAdminEditOpen(true)}
            style={[styles.adminPanel, { backgroundColor: colors.gold + '1f', borderColor: colors.goldDeep }]}
          >
            <Text style={[styles.adminPanelText, { color: colors.alert }]}>🔧 {t('admin.manageThisPlace')}</Text>
          </Pressable>
        ) : null}

        {/* LE BADGE A BRILLANCE remplace le texte dore statique — amelioration 3. La synthese
            le compare dans son tableau : << I texte statique >> contre << Badge dore shimmer >>.
            C'est le meme libelle traduit, dans un badge qui capte la lumiere. */}
        {place.isPartner ? (
          <View style={styles.badgeVipLigne}>
            <BadgeVipShimmer libelle={`⭐  ${t('place.partner')}`} />
          </View>
        ) : null}

        {/* Une photo trouvee mais impossible a charger le DIT, au lieu de disparaitre sans
            laisser de trace. C'est ce que le client demandait — jamais de cadre vide
            silencieux — et c'est aussi notre seul moyen de distinguer, depuis un telephone,
            une adresse introuvable d'une image refusee. */}
        {mainPhoto && photoState === 'failed' ? (
          <Text style={[typography.caption, styles.photoFailed, { color: colors.textMuted }]}>
            📷 {t('place.photoUnavailable')}
          </Text>
        ) : null}

        {/* LE CAROUSEL, RESERVE AUX FICHES PARTENAIRES — amelioration 2. Le tableau comparatif
            de la synthese est explicite : << 1 vignette >> pour une fiche standard, << Carousel
            3 photos >> pour une fiche VIP.
            
            Le signalement de photo (le drapeau ⚑) n'est pas repris ici : il vise une photo
            precise, et il faudrait suivre la page affichee pour savoir laquelle. Sur une fiche
            partenaire les photos sont celles du commerce lui-meme, et << Gerer cette fiche >> —
            ouvert a tout le monde, plus bas — mene au meme signalement. */}
        {place.isPartner && (gallery.length > 0 || place.videoUrl) ? (
          /* LES MINIATURES CLIQUABLES A DROITE — point B du correctif v2 : << Carrousel : 1
             video (slide principale) + 3 photos en miniatures cliquables a droite, 4 dots de
             navigation en bas. >>
             Les dots existent depuis le 19 novembre et comptent les photos reelles ; les
             miniatures sont venues ensuite, et elles tiennent dans la meme zone sans rien
             repousser, puisque le carousel mesure sa largeur au lieu de la supposer.
             LA VIDEO EST ARRIVEE LE 24 NOVEMBRE (priorite 2), et elle est la diapositive
             PRINCIPALE, comme les deux documents le demandaient. La condition d'affichage a
             donc change avec elle : une fiche partenaire qui n'a QU'UNE VIDEO ouvrait un vide
             a cet endroit, parce qu'on ne comptait que les photos. */
          <CarouselPhotos
            photos={gallery}
            video={place.videoUrl}
            colors={colors}
            credit={t('place.photoByWin')}
            vignettes="droite"
            pastilleDoree
          />
        ) : mainPhoto && photoState !== 'failed' ? (
          <View style={[styles.photoBox, { backgroundColor: colors.surfaceAlt }]}>
            {/* `key` lie l'image a son adresse : changer de lieu detruit et recree la vue au
                lieu de la reutiliser avec l'etat de la recherche precedente. */}
            <Image
              key={mainPhoto}
              source={photoSource(mainPhoto)}
              style={styles.photo}
              resizeMode="cover"
              onLoad={() => setPhotoState('ok')}
              onError={() => setPhotoState('failed')}
            />
            {photoState === 'loading' ? (
              <View style={[StyleSheet.absoluteFill, styles.photoLoading]}>
                <ActivityIndicator color={colors.accent} />
              </View>
            ) : null}
            {/* Bandeau pose SUR l'image, comme sur le site : une photo de contributeur doit se
                reconnaitre immediatement comme telle, sans avoir a chercher la mention plus bas.
                Une illustration Wikimedia, elle, porte sa mention de credit. Il n'apparait
                qu'une fois l'image affichee — annoncer « © Wikimedia » sur un cadre vide etait
                precisement ce qui rendait le defaut incomprehensible. */}
            {photoState === 'ok' ? (
              <Text style={styles.photoTag}>
                {gallery.includes(mainPhoto) ? t('place.photoByWin') : '© Wikimedia'}
              </Text>
            ) : null}

            {/* Discret, en haut a droite de l'image : une photo juste ne doit pas etre encombree
                d'un bouton, mais une photo fausse doit pouvoir se signaler sans chercher. */}
            {photoState === 'ok' && currentPhotoId ? (
              <Pressable
                onPress={() => setPhotoReportOpen(true)}
                hitSlop={10}
                accessibilityLabel={t('place.reportPhoto')}
                style={styles.photoFlag}
              >
                <Text style={styles.photoFlagText}>⚑</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {gallery.length > 1 ? (
          <View style={styles.gallery}>
            {gallery.slice(0, 3).map((url) => (
              <Pressable
                key={url}
                onPress={() => setMainPhoto(url)}
                style={[styles.thumb, { borderColor: url === mainPhoto ? colors.goldDeep : 'transparent' }]}
              >
                <Image source={photoSource(url)} style={styles.thumbImage} resizeMode="cover" />
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={styles.nameRow}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
            {place.name}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isFavorite ? t('place.favoriteRemove') : t('place.favoriteAdd')}
            onPress={onToggleFavorite}
            style={[styles.favBtn, { backgroundColor: colors.surfaceAlt }]}
          >
            <Text style={{ fontSize: 18, color: isFavorite ? colors.danger : colors.textMuted }}>
              {isFavorite ? '♥' : '♡'}
            </Text>
          </Pressable>
        </View>

        <Text style={[typography.body, styles.address, { color: colors.textMuted }]}>
          {place.distanceM != null ? `${formatDistance(place.distanceM)} (${t('place.distanceAirline')}) · ` : ''}
          {place.displayName}
        </Text>

        {!hasUserPosition ? (
          /* Pourquoi il n'y a ni distance, ni duree, ni bouton : le dire vaut mieux que de
             laisser un blanc a la place du bloc de trajet. Le client a vu une fiche muette et
             en a conclu qu'elle etait vide. */
          <View style={[styles.sansPosition, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}>
            <Text style={[typography.caption, { color: colors.textMuted, textAlign: 'center' }]}>
              {t('place.needPosition')}
            </Text>
            {onRequestPosition ? (
              <Pressable
                onPress={onRequestPosition}
                style={[styles.sansPositionBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={{ color: colors.accentText, fontWeight: '800' }}>
                  📍 {t('place.enableLocation')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {hasUserPosition ? (
          <TripCard
            routes={routes}
            selectedIndex={selectedRouteIndex}
            onSelect={onSelectRoute}
            loading={routesLoading}
            error={routesError}
            mode={routeMode}
            onModeChange={onRouteModeChange}
            onStart={onStartNavigation}
            colors={colors}
          />
        ) : null}

        {isContributed ? (
          <Text style={[styles.contribTag, { color: colors.alert, backgroundColor: colors.gold + '22' }]}>
            {place.isPartner ? `⭐ ${t('place.addedByWinVip')}` : t('place.addedByWin')}
          </Text>
        ) : null}

        {/* HORAIRES EN TEMPS REEL — amelioration 4. Reserve aux fiches partenaires, comme le
            dit le tableau comparatif : << — >> pour une fiche standard. Le cadre n'apparait
            pas du tout si aucun horaire n'a ete saisi : un bloc vide intitule << Horaires >>
            est pire que pas de bloc, il se lit comme une panne. */}
        {place.isPartner && aDesHoraires(place.horaires) ? (
          <HorairesVip horaires={place.horaires!} colors={colors} />
        ) : null}

        {/* ETOILES ET AVIS — amelioration 5. Le composant decide lui-meme de s'afficher ou
            non : fiche partenaire, et trois avis au minimum pour montrer une note. */}
        <AvisVip
          placeId={place.placeId}
          estPartenaire={Boolean(place.isPartner)}
          categorie={place.category}
          note={place.avisNote}
          nombre={place.avisCount}
          colors={colors}
        />

        {isAirport(place) ? (
          <TransportLink
            emoji="✈️"
            title={t('transport.flightTitle')}
            sub={t('transport.flightSubExact', { org: egsaForAirport(place.lat, place.lon).nom })}
            url={egsaForAirport(place.lat, place.lon).url}
            variante="aeroport"
          />
        ) : isTrainStation(place) ? (
          <TransportLink
            emoji="🚆"
            title={t('transport.trainTitle')}
            sub={t('transport.trainSub')}
            url={SNTF_URL}
            variante="gare"
          />
        ) : null}

        <View style={styles.contactRow}>
          {place.phoneMobile || place.phoneFixe ? (
            <ContactButton
              label={t('place.call')}
              color={colors.accent}
              onPress={() => call((place.phoneMobile || place.phoneFixe)!)}
            />
          ) : null}
          {place.whatsapp ? (
            <ContactButton label={t('place.whatsapp')} color="#25D366" onPress={() => whatsapp(place.whatsapp!)} />
          ) : null}
          {/* VIBER, a sa couleur de marque (demande du 2 novembre). Le lien `viber://chat`
              ouvre l'application si elle est installee ; sinon Android ne trouve personne pour
              le gerer et ne fait rien — d'ou le repli sur un appel ordinaire, qui marche
              toujours puisque c'est un numero de telephone. */}
          {place.viber ? (
            <ContactButton label={t('place.viber')} color="#7360F2" onPress={() => viber(place.viber!)} />
          ) : null}
          {place.email ? (
            <ContactButton label={t('place.email')} color="#5B8DEF" onPress={() => email(place.email!)} />
          ) : null}
          {canOrder ? (
            <ContactButton
              label={t('place.order')}
              color={colors.gold}
              textColor="#5A4500"
              onPress={() => whatsapp(place.whatsapp!, `Bonjour, je voudrais commander chez ${place.name}`)}
            />
          ) : null}
        </View>

        {place.promo ? (
          <View style={[styles.promo, { backgroundColor: colors.gold + '1f', borderColor: colors.goldDeep }]}>
            <Text style={[typography.caption, { color: colors.alert }]}>{place.promo}</Text>
          </View>
        ) : null}

        {/* « GERER CETTE FICHE » — maquette du client.
         *
         * Les trois gestes etaient disperses : deux petits boutons cote a cote pour l'auteur, et
         * un lien gris perdu en bas de page pour le signalement. Rassembles sous un titre, avec
         * chacun sa pastille et UNE LIGNE QUI DIT CE QU'IL FAIT, ils deviennent lisibles d'un
         * coup d'oeil — c'est ce que demande la maquette, et c'est surtout ce qui evite de
         * supprimer une fiche en croyant la corriger.
         *
         * Le signalement s'adresse a tout le monde ; modifier et supprimer n'apparaissent qu'a
         * l'auteur de la fiche (ou a un contributeur a qui on en a donne la main). Rien de tout
         * cela ne s'affiche sur un resultat OpenStreetMap, qu'on ne peut ni corriger ni retirer
         * d'ici. */}
        {place.placeId ? (
          /* LES TROIS GESTES, DANS LA FICHE — maquette du client. Ils etaient derriere un
             bouton qui ouvrait une seconde feuille ; un geste cache derriere un appui n'est pas
             prudent, il est introuvable. La feuille subsiste pour l'affichage COMPACT pendant
             la navigation, et les deux partagent le meme composant : les ecrire deux fois
             aurait garanti qu'ils divergent au premier changement de formulation. */
          <GererFiche
            peutGerer={peutGerer}
            peutSupprimer={peutSupprimer}
            estLaMienne={isMine}
            suppressionEnCours={deleting}
            onReport={() => setCorrectionOpen(true)}
            onEdit={() => setMyEditOpen(true)}
            onDelete={askDelete}
            onVip={place.isPartner && place.placeId ? ouvrirGestionVip : undefined}
            colors={colors}
          />
        ) : (
          <Pressable onPress={() => setCorrectionOpen(true)} style={styles.reportIssue}>
            <Text style={[typography.caption, { color: colors.textMuted }]}>{t('place.reportIssue')}</Text>
          </Pressable>
        )}
        </>
        )}
      </ScrollView>

      {/* Hors du defilement : voir WinPlaceActions. Les deux gestes de la fiche restent sous
          le pouce quelle que soit la longueur du nom, de l'adresse ou la hauteur de l'ecran. */}
      {compacte ? (
        <WinPlaceActions
          colors={colors}
          hasUserPosition={hasUserPosition}
          onRequestPosition={onRequestPosition}
          onStart={onStartNavigation}
          onManage={() => setManageOpen(true)}
        />
      ) : null}
      </>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="close"
        onPress={onClose}
        style={[styles.closeBtn, { backgroundColor: colors.surfaceAlt }]}
      >
        <Text style={{ color: colors.textMuted, fontSize: 16 }}>✕</Text>
      </Pressable>

      {/* Les trois actions dans leur propre panneau (point K). Le bouton qui l'ouvre est
          visible par tous ; a l'interieur, corriger et retirer restent soumis au droit. */}
      <ManagePlaceSheet
        visible={manageOpen}
        onClose={() => setManageOpen(false)}
        nom={place.name}
        adresse={place.displayName}
        contribuee={isContributed}
        peutGerer={peutGerer}
        peutSupprimer={peutSupprimer}
        estLaMienne={isMine}
        onReport={() => {
          setManageOpen(false);
          setCorrectionOpen(true);
        }}
        onEdit={() => {
          setManageOpen(false);
          setMyEditOpen(true);
        }}
        onDelete={() => {
          // Le panneau se referme AVANT la demande de confirmation : on ne revient pas sur un
          // menu de gestion apres avoir supprime ce qu'il gerait.
          setManageOpen(false);
          askDelete();
        }}
        onVip={place.isPartner && place.placeId ? ouvrirGestionVip : undefined}
        suppressionEnCours={deleting}
        colors={colors}
      />

      {/* Confirmation de suppression — boite compacte et centree, point 14 du 28 octobre. Elle
          montre CE QU'ON SUPPRIME, ce que la boite du systeme ne permettait pas. */}
      {/* LA CONFIRMATION DIT QUE LA FICHE EST PAYEE — c'est ce qui reste de la protection
          levee le 24 novembre. Un mot de plus a lire, pas un appui de plus a faire. */}
      <ConfirmDeleteSheet
        visible={deleteOpen}
        titre={place.isPartner ? t('place.deletePartnerQuestion') : undefined}
        nom={place.name}
        busy={deleting}
        avecCode
        erreur={erreurCode}
        onCancel={() => {
          setDeleteOpen(false);
          setErreurCode(null);
        }}
        onConfirm={confirmerSuppression}
      />

      <CorrectionSheet
        visible={correctionOpen}
        onClose={() => setCorrectionOpen(false)}
        placeId={place.placeId}
        lat={place.lat}
        lon={place.lon}
        colors={colors}
      />

      <ReportPhotoSheet
        visible={photoReportOpen}
        photoId={currentPhotoId}
        onClose={() => setPhotoReportOpen(false)}
        onSent={() => setPhotoReportOpen(false)}
        colors={colors}
      />

      <VipActionSheet
        visible={vipActionOpen}
        placeId={place.placeId ?? null}
        placeName={place.name}
        colors={colors}
        onClose={() => setVipActionOpen(false)}
        onFait={() => {
          setVipActionOpen(false);
          /* MEME GESTE POUR LES DEUX ACTIONS, deux raisons differentes. Declassee, la fiche
           * reste mais a change : on la referme pour que l'ecran la recharge sans son statut.
           * Supprimee, il n'y a plus rien a montrer.
           *
           * `oublierLieu` est le meme oubli que dans la suppression directe : sans lui, la
           * fiche retiree reapparait depuis l'historique du telephone des qu'on retape son
           * nom. */
          oublierLieu(place.lat, place.lon);
          refreshMyPlaces();
          refermerApresModal(onClose);
        }}
      />

      <MyPlaceSheet
        photoUrl={mainPhoto}
        visible={myEditOpen}
        place={
          peutGerer && place.placeId
            ? {
                id: place.placeId,
                name: place.name,
                category: place.category,
                lat: place.lat,
                lon: place.lon,
                houseNumber: place.houseNumber,
                street: place.street,
                city: place.city,
                postalCode: place.postalCode,
                /* LES CONTACTS SUIVENT LA FICHE jusqu'au formulaire de correction : sans eux,
                 * les champs s'ouvriraient vides et le premier enregistrement effacerait le
                 * telephone du commerce. */
                phoneMobile: place.phoneMobile,
                whatsapp: place.whatsapp,
                viber: place.viber,
                email: place.email,
              }
            : null
        }
        onClose={() => setMyEditOpen(false)}
        onSaved={() => {
          setMyEditOpen(false);
          refreshMyPlaces();
          refermerApresModal(onClose);
        }}
        onDeleted={() => {
          setMyEditOpen(false);
          // Meme oubli que dans la suppression directe : sans lui, la fiche retiree
          // reapparait depuis l'historique du telephone des qu'on retape son nom.
          oublierLieu(place.lat, place.lon);
          refreshMyPlaces();
          refermerApresModal(onClose);
          onSupprime?.();
        }}
        colors={colors}
      />

      {adminToken ? (
        <AdminEditPlaceSheet
          visible={adminEditOpen}
          placeId={place.placeId ?? null}
          adminToken={adminToken}
          onClose={() => setAdminEditOpen(false)}
          onSaved={() => {
            setAdminEditOpen(false);
            refermerApresModal(onClose);
          }}
        />
      ) : null}
    </View>
  );
}

/** Photo affichee en grand : la premiere du tableau par defaut, ou la photo Wikipedia si aucune. */
function usePhotoSelection(gallery: string[], wikiPhoto: string | null): [string | null, (u: string) => void] {
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => setSelected(null), [gallery.join('|')]);
  return [selected ?? gallery[0] ?? wikiPhoto, setSelected];
}

/**
 * LE FLASH CONTINU DU LIEN OFFICIEL — point F du correctif v2.
 *
 *   << Le lien SNTF / Aeroport en bas de fiche est statique -> peu visible quand l'utilisateur
 *   defile. Les utilisateurs ratent ce lien vers le site officiel alors qu'ils cherchent des
 *   horaires. [...] Amplitude douce : opacite 100% -> 40% -> 100% sur ~1,5 secondes en boucle.
 *   Le flash doit etre visible pendant toute la consultation de la fiche. >>
 *
 * LES DEUX VALEURS SONT CELLES DE SON XML : `android:duration="750"` avec
 * `repeatMode="reverse"` et `repeatCount="infinite"`, de 1,0 a 0,4 — soit 1,5 seconde par
 * aller-retour, exactement ce que sa phrase annonce.
 *
 * POURQUOI CE RYTHME N'EST PAS CELUI DE LA FLECHE DE NAVIGATION (500 ms, 1,0 a 0,2), ET
 * POURQUOI C'EST BIEN. Ce ne sont pas deux clignotements qui se font face : l'un est une ALERTE
 * au volant, qui doit attraper le regard en moins d'une seconde ; celui-ci est une INVITATION
 * sur une fiche qu'on lit a l'arret. Un battement rapide et profond y serait du harcelement.
 */
const FLASH_MS = 750;
const FLASH_MIN = 0.4;

/** Carte de lien externe (horaires vols/trains) — v83 ne fait, lui non plus, que renvoyer vers le site officiel. */
function TransportLink({
  emoji,
  title,
  sub,
  url,
  variante,
}: {
  emoji: string;
  title: string;
  sub: string;
  url: string;
  /** Gare ou aeroport : deux palettes, pour qu'on les reconnaisse sans lire. Maquette 3. */
  variante: 'gare' | 'aeroport';
}) {
  /* UN `useRef` ET NON UN `useState` : la valeur animee ne doit pas provoquer de rendu — c'est
   * le pilote natif qui la lit. Et les hooks sont au tout debut du composant, avant tout
   * retour conditionnel : c'est la regle qui a coute un ecran noir le 20 novembre. */
  const flash = useRef(new Animated.Value(1)).current;
  /* LE REBOND DE LA FLECHE — << fleche rebond 1.5s >>, maquette 3 du 1er decembre. Une seconde
   * valeur et non la meme : le flash respire sur 1,5 s aller-retour, le rebond sur 1,5 s AUSSI,
   * mais l'un porte une opacite et l'autre une translation. Les confondre ferait disparaitre la
   * fleche au moment ou elle avance. */
  const rebond = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(flash, {
          toValue: FLASH_MIN,
          duration: FLASH_MS,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(flash, {
          toValue: 1,
          duration: FLASH_MS,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    boucle.start();
    /* << pas de duree limite >> : la boucle ne s'arrete qu'au demontage de la fiche. Sans ce
     * nettoyage, une animation continuerait a tourner sur un composant disparu. */
    return () => boucle.stop();
  }, [flash]);

  useEffect(() => {
    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(rebond, {
          toValue: REBOND_PX,
          duration: REBOND_MS / 2,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(rebond, {
          toValue: 0,
          duration: REBOND_MS / 2,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    boucle.start();
    return () => boucle.stop();
  }, [rebond]);

  const p = variante === 'gare' ? LIEN_GARE : LIEN_AEROPORT;

  return (
    <Pressable onPress={() => void Linking.openURL(url)} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      {/* LE HALO EST UNE BORDURE, PAS UNE OMBRE — Android n'en dessine pas de colorees. Le
          degrade et la bordure sont donc portes par le `LinearGradient` lui-meme. */}
      <LinearGradient
        colors={[...p.degrade]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.transportLink, { borderColor: p.bordure }]}
      >
        {/* L'OPACITE EST POSEE SUR LE CONTENU, PAS SUR LA CARTE. Le `Pressable` calcule deja la
            sienne a l'appui : deux opacites sur le meme noeud se disputeraient, et le creux du
            flash avalerait le retour tactile. Le fond, lui, reste franc — c'est le texte et la
            fleche qui respirent. */}
        <Animated.View style={[styles.transportContenu, { opacity: flash }]}>
          <View style={[styles.transportTuile, { backgroundColor: p.tuile, borderColor: p.bordure }]}>
            <Text style={{ fontSize: 20 }}>{emoji}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[typography.caption, { color: p.titre, fontWeight: '700' as const }]}>{title}</Text>
            <Text style={[typography.caption, { color: p.sous }]}>{sub}</Text>
          </View>
          <Animated.Text
            style={{ color: p.chevron, fontWeight: '800' as const, fontSize: 18, transform: [{ translateX: rebond }] }}
          >
            ›
          </Animated.Text>
        </Animated.View>

        {/* LE BADGE DORE, SUR LA GARE SEULEMENT — << petit badge dore anime 'SNTF' en haut-droit
            du bouton gare >>. L'aeroport n'en a pas : sa maquette n'en montre pas, et il n'y a
            d'ailleurs pas UN site aeroportuaire mais trois autorites EGSA selon la region.

            IL N'A PAS D'ANIMATION PROPRE : pose a l'interieur du degrade, il herite du flash de
            la carte. Lui en donner une seconde ferait deux battements sur un meme bouton. */}
        {variante === 'gare' ? (
          <View style={styles.transportBadge}>
            <Text style={styles.transportBadgeTexte} allowFontScaling={false}>
              {BADGE_GARE}
            </Text>
          </View>
        ) : null}
      </LinearGradient>
    </Pressable>
  );
}

function ContactButton({
  label,
  color,
  textColor = '#fff',
  onPress,
}: {
  label: string;
  color: string;
  textColor?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.cbtn, { backgroundColor: color, opacity: pressed ? 0.85 : 1 }]}
    >
      <Text style={[typography.caption, { color: textColor, fontWeight: '700' as const }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    /* 30 points, valeur de la maquette du 27 octobre. Le fond, lui, SUIT LE THEME et ne
     * devient pas blanc comme le montre la maquette : celle-ci est dessinee de jour, et une
     * feuille blanche en pleine nuit eblouit un conducteur — c'est precisement la raison
     * d'etre du mode nuit. Les deux cartes metriques, elles, portent bien les fonds pleins
     * demandes. */
    borderTopLeftRadius: RAYON_FICHE,
    borderTopRightRadius: RAYON_FICHE,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    // La marge basse est calculee au rendu : elle depend de la barre du systeme (voir le
    // commentaire dans le composant). Elle n'a donc pas sa place ici.
    maxHeight: '72%',
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -6 },
  },
  sansPosition: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
    gap: spacing.sm,
    alignItems: 'center',
  },
  sansPositionBtn: { borderRadius: radius.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  /* A GAUCHE, et jamais plus large que la place que laisse la croix flottante de droite. */
  replier: {
    alignSelf: 'flex-start',
    maxWidth: '82%',
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    marginBottom: spacing.sm,
  },
  replierTexte: { fontSize: 12.5, fontWeight: '700' as const },
  grip: { width: 42, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: spacing.md },
  /* De quoi passer SOUS la croix : elle s'arrete a quarante-huit points du haut de la fiche,
   * le contenu en commencait vingt-neuf. Vingt-six de plus mettent le coeur a six points
   * au-dessous d'elle — assez pour que l'oeil comme le pouce les separent. */
  sousLaCroix: { paddingTop: 26 },
  defilant: { flexShrink: 1 },
  /* Le badge a brillance porte son fond dore lui-meme (c'est un degrade, pas une couleur) :
   * cette ligne ne lui donne donc que la marge basse que portait l'ancien texte. */
  badgeVipLigne: { marginBottom: spacing.sm },
  badge: {
    ...typography.caption,
    alignSelf: 'flex-start',
    fontWeight: '700' as const,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radius.pill,
    marginBottom: spacing.sm,
  },
  photoBox: {
    width: '100%',
    height: 180,
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  photo: { width: '100%', height: '100%' },
  photoFlag: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.42)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoFlagText: { color: '#fff', fontSize: 14, lineHeight: 16 },
  photoTag: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    backgroundColor: 'rgba(10,88,64,0.82)',
    color: '#fff',
    fontSize: 11.5,
    fontWeight: '700' as const,
  },
  gallery: { flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.md },
  thumb: { flex: 1, height: 52, borderRadius: radius.sm, overflow: 'hidden', borderWidth: 2 },
  photoLoading: { alignItems: 'center', justifyContent: 'center' },
  photoFailed: { textAlign: 'center', paddingVertical: spacing.sm },
  ownerRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  ownerBtn: { flex: 1, borderWidth: 1.5, borderRadius: radius.md, paddingVertical: spacing.sm, alignItems: 'center' },
  thumbImage: { width: '100%', height: '100%' },
  nameRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  name: { ...typography.destinationName, flex: 1, fontFamily: fonts.destinationName },
  favBtn: { width: 38, height: 38, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  address: { marginTop: spacing.xs },
  contribTag: {
    ...typography.caption,
    alignSelf: 'flex-start',
    fontWeight: '700' as const,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    marginTop: spacing.xs,
  },
  /* La rangee a demenage d'un cran : c'est `transportContenu` qui porte maintenant la mise en
   * ligne, parce que c'est lui qui clignote. La carte garde son fond, sa bordure et sa marge. */
  transportContenu: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  transportLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    /* DEUX POINTS ET NON UN ET DEMI : c'est la bordure qui fait le halo, puisque Android ne
     * dessine pas d'ombre coloree. Sa couleur vient de la variante — bleu pour la gare, cyan
     * pour l'aeroport (maquette 3 du 1er decembre). */
    borderWidth: 2,
    padding: spacing.sm,
    marginTop: spacing.sm,
    overflow: 'visible',
  },
  /* LA TUILE DE L'ICONE, a gauche du titre : sa maquette y pose un carre arrondi plus clair que
   * le fond, qui detache l'emoji du degrade au lieu de le laisser flotter dessus. */
  transportTuile: {
    width: 38,
    height: 38,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /* LE BADGE DORE DE LA GARE, en haut a droite. Il MORD sur le bord superieur de la carte,
   * comme le badge VIP mord sur le cadre de l'avatar : c'est ce qui le rattache au bouton au
   * lieu d'en faire une etiquette posee a cote. */
  transportBadge: {
    position: 'absolute',
    top: -7,
    right: spacing.sm,
    backgroundColor: '#F0B429',
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  transportBadgeTexte: { color: '#3A2800', fontSize: 9, fontWeight: '900', letterSpacing: 0.6 },
  contactRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, flexWrap: 'wrap' },
  cbtn: {
    flexGrow: 1,
    minWidth: 90,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promo: {
    marginTop: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.md,
  },
  reportIssue: { alignItems: 'center', marginTop: spacing.lg, paddingVertical: spacing.sm },
  adminPanel: {
    borderWidth: 1.5,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  adminPanelText: { fontWeight: '800' as const, fontSize: 13.5 },
  // Marge franche autour de la croix : le client a releve deux icones collees en haut a droite
  // de cette fiche. Elle est desormais decalee du bord et plus large que son pictogramme, donc
  // impossible a confondre — ou a toucher — avec un element voisin.
  closeBtn: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.lg + spacing.xs,
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
