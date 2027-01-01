import {
  Camera,
  GeoJSONSource,
  Images,
  Layer,
  Map,
  type CameraRef,
  type MapRef,
  type GeoJSONSourceRef,
} from '@maplibre/maplibre-react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useKeepAwake } from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as Location from 'expo-location';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Pressable,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { avanceDansSegmentM } from '../src/navigation/signalementBlocage';
import { bearing as geoBearing, blocageEnVigueur, bloqueLaRoute, entreeDansLeSensInterdit, estIncident, formatDistance, formatDuration, haversine, NEARBY_RADIUS_M, perimetreM, PRECISION_SENS_MAX_M, type Language, type Place, type PlacePhoto, type Report, type ReportKind, type SensInterdit, type Surface } from '../src/shared';
import { api, ApiError } from '../src/api/client';
import { AddPlaceSheet } from '../src/components/AddPlaceSheet';
import { SectionSure } from '../src/components/SectionSure';
import { AssistantPanel } from '../src/components/AssistantPanel';
import { CategoryChips } from '../src/components/CategoryChips';
import { JobsSheet } from '../src/components/JobsSheet';
import { VipPresentationSheet } from '../src/components/VipPresentationSheet';
import { VipPaiementSheet, type DemandeVip } from '../src/components/VipPaiementSheet';
import { VipAttenteSheet, RENOUVELLEMENT_OUVERT_J, joursAvant } from '../src/components/VipAttenteSheet';
import { useAbonnementVip } from '../src/vip/useAbonnementVip';
import { PublishJobSheet } from '../src/components/PublishJobSheet';
import { ConsentGate } from '../src/components/ConsentGate';
import { Header } from '../src/components/Header';
import { NavigationOverlay } from '../src/components/NavigationOverlay';
import { useLocalSearchParams } from 'expo-router';
import {
  paliersDuTrace,
  QUEUE_COMETE_M,
  rgba,
  type BandeTrafic as BandeTraficPartagee,
} from '../src/navigation/degradeTrace';
import { portionDuTrace, portionsTrafic, resteAParcourir, tronconsQueue } from '../src/navigation/comete';
import { ecarterDoublons } from '../src/navigation/alternatives';
import { placerBulles, pointsDeSens, tracePlusProche, type Cadre, type Marges } from '../src/navigation/bulles';
import { decouper } from '../src/navigation/troncons';
import { CONTOUR_TRACE, selonZoom } from '../src/navigation/reglageTraces';
import { ecartCourt, ecartDuree } from '../src/navigation/ecartDuree';
import { useBlocagesTrajet } from '../src/navigation/useBlocagesTrajet';
import { useIncidentsTrajet, type AnnonceIncident } from '../src/navigation/useIncidentsTrajet';
import { COULEUR_AFFICHE } from '../src/navigation/affichesIncident';
import { encoreDevant, preparerAlternatifs, suitAlternatif, vuDIci, type Alternatif } from '../src/navigation/alternatifsNav';
import { localizedInstruction, maneuverArrow, phraseRouteBarree } from '../src/navigation/instructions';
import { texteNotification } from '../src/navigation/notificationNav';
import { autoriserNotifications, useNotificationNav } from '../src/navigation/useNotificationNav';
import { lireGuidage, noterGuidage, oublierGuidage, SIGNE_DE_VIE_MS } from '../src/navigation/repriseNav';
import { stopNavigationService } from '../src/navigation/navigationService';
import { toutesLes } from '../src/utils/minuterie';
import {
  BandeauAutresTrajets,
  BandeauOuiNon,
  BLEU_CHOISI,
  BLEU_DISCRET,
  BLEU_ENSEMBLE,
  GRIS_ACTUEL,
  ORANGE_DOUTEUX,
  PastilleAlternatif,
} from '../src/components/AlternatifsNav';
import { useRouteDeTerre } from '../src/navigation/useRouteDeTerre';
import { BandeauIncident } from '../src/components/BandeauIncident';
import { arrondi, FeuilleRouteDeTerre } from '../src/components/FeuilleRouteDeTerre';
import { BulleTrajet } from '../src/components/BulleTrajet';
import { PlaceSheet, type SelectedPlace } from '../src/components/PlaceSheet';
import { ProfilePanel } from '../src/components/ProfilePanel';
import { QiblaPanel } from '../src/components/QiblaPanel';
import { QuranMiniBar } from '../src/components/QuranMiniBar';
import { useQuranPlayer } from '../src/quran/player';
import { ReportMenu } from '../src/components/ReportMenu';
import { ReportVoteCard } from '../src/components/ReportVoteCard';
import {
  FeuilleSensSignale,
  FicheSensInterdit,
  IMAGE_SENS_INTERDIT,
  type SignalementEnCours,
} from '../src/components/SensInterdit';
import { directionSuivie } from '../src/reports/sensSignalement';
import { sansLesExpires } from '../src/reports/expiration';
import { useSensInterdits } from '../src/reports/useSensInterdits';
import { useAdminSession } from '../src/store/admin';
import { SearchBar } from '../src/components/SearchBar';
import { SearchResults } from '../src/components/SearchResults';
import { OverlayCommemoratif } from '../src/alertes/OverlayCommemoratif';
import { alerteAvecFenetre, alertesHorsFenetre } from '../src/alertes/overlayCommemoratifRegles';
import { SeasonalBanner } from '../src/components/SeasonalBanner';
import { useAlertesOfficielles } from '../src/alertes/useAlertesOfficielles';
import { SosPanel } from '../src/components/SosPanel';
import { StepsSheet } from '../src/components/StepsSheet';
import { Toast } from '../src/components/Toast';
import { VoicePanel } from '../src/components/VoicePanel';
import { TripSummary, type Trip } from '../src/components/TripSummary';
import { useRealtime } from '../src/hooks/useRealtime';
import { NavArrow, TAILLE_HALO } from '../src/components/NavArrow';
import { TunisiaUnlockSheet } from '../src/components/TunisiaUnlockSheet';
import { accesTunisieRequis, paysDuLieu } from '../src/pays/pays';
import { useTunisiaUnlock } from '../src/unlock/useTunisiaUnlock';
import { LocateIcon } from '../src/components/LocateIcon';
import { NavDestinationPicker } from '../src/components/NavDestinationPicker';
import { DetourSheet } from '../src/components/DetourSheet';
import { NavSearchMenu } from '../src/components/NavSearchMenu';
import { MeMarker } from '../src/map/MeMarker';
import { NavMarker } from '../src/map/NavMarker';
import { COUNTRY_VIEWS, INITIAL_VIEW_STATE, MAP_STYLES, REPORT_COLORS, type CountryView } from '../src/map/style';
import { COUCHES_LIEUX, useMapStyle } from '../src/map/useMapStyle';
import {
  ajouterPosition,
  metresParcourus,
  type PositionDatee,
} from '../src/reports/preuvePassage';
import { useTuilesHorsLigne } from '../src/map/useTuilesHorsLigne';
import { usePoiLayer, type ZoneCarte } from '../src/map/usePoiLayer';
import { RAYON_GROUPE, sansDoublons, ZOOM_ADRESSES, ZOOM_GROUPE_MAX, ZOOM_NOMS, ZOOM_VIP } from '../src/map/adressesWin';
import { REPORT_EMOJI } from '../src/reports/kinds';
import { emojiForPlace } from '../src/map/placeIcons';
import { photoDuLieuALArrivee } from '../src/place/photoArrivee';
import {
  carteReduiteParManoeuvre,
  doitPrechargerPhoto,
  photosDuLieuALArrivee,
} from '../src/place/photoArrivee';
import { arriveeAtteinte } from '../src/navigation/arrivee';
import { usePhotoArrivee } from '../src/place/usePhotoArrivee';
import { PhotoArrivee } from '../src/components/PhotoArrivee';
import { PinPhotoDestination } from '../src/components/PinPhotoDestination';
import { useAssistant } from '../src/assistant/useAssistant';
import { durationInWords } from '../src/assistant/commands';
import { formatClock24, useAutoScheme } from '../src/utils/clock';
import { BANDEAU_INFO_M, BandeauInfoSignalement } from '../src/components/BandeauInfoSignalement';
import { PositionSheet } from '../src/components/PositionSheet';
import { bordureSignalisation, marqueurSignalisation, SIGNALISATION } from '../src/map/signalisation';
import { MARQUEURS_SIGNALISATION, PICTOS_LIEUX, PICTOS_SIGNALISATION } from '../src/map/pictos';
import { majProjections, projeterSurTrace, type TableProjection } from '../src/navigation/alerteApproche';
import { PulseSignalements, RECENT_MS } from '../src/map/PulseSignalements';
import { useApproachAlerts } from '../src/navigation/useApproachAlerts';
import { useLiveLocation } from '../src/navigation/useLiveLocation';
import { hasVoiceFor, speakGuidance } from '../src/speech/voice';
import { useSpokenLanguage } from '../src/speech/useSpokenLanguage';
import { useNavigationSession } from '../src/navigation/useNavigationSession';
import { useSmoothCamera, type SnappedPoint } from '../src/navigation/useSmoothCamera';
import { useSpeedLimit } from '../src/navigation/useSpeedLimit';
import { useRoutePreview } from '../src/navigation/useRoutePreview';
import {
  fetchRoute,
  locateOnRoute,
  pointOnRoute,
  traveledMeters,
  type Route,
  type RouteMode,
} from '../src/navigation/routing';
import type { LiveFix } from '../src/navigation/useLiveLocation';
import type { GeocodedResult } from '../src/search/geocode';
import { usePlaceSearch } from '../src/search/usePlaceSearch';
import { useVoiceSearch } from '../src/search/useVoiceSearch';
import { usePlaces, type Bookmark } from '../src/store/places';
import { useSession } from '../src/store/session';
import { HIT_SIZE, palette, radius, spacing, typography } from '../src/theme';

type Position = { lat: number; lon: number };

/** Hauteur visuelle du bandeau de marque (Header), sous l'encoche/la barre de statut.
 *
 * 92 depuis que les langues occupent leur propre ligne (cinq au lieu de quatre). La colonne de
 * boutons se recalcule a partir de cette valeur : sur un grand telephone elle avait de la marge
 * et les boutons gardent leur taille pleine ; sur un ecran court ils etaient deja a leur
 * plancher de 38 points, que ces 28 points de plus ne franchissent pas. */
/* 102 et non 92 : les dix points d'espace demandes sous la rangee des langues (point 4 du
 * client, « trop colle a la barre de recherche »).
 *
 * C'EST ICI, ET NULLE PART AILLEURS, QUE CET ESPACE SE REGLE. L'en-tete et la barre de
 * recherche sont deux blocs independants : cette constante pose la barre a distance fixe du
 * haut de l'ecran, sans tenir compte de la hauteur reelle de l'en-tete. Grandir l'en-tete ne
 * pousse donc rien.
 *
 * Une premiere tentative avait change les DEUX — une marge basse de dix points dans Header.tsx
 * et cette constante de dix points — et les deux se sont exactement annules : l'ecart visible
 * n'avait pas bouge d'un pixel. La marge a ete retiree ; seule cette valeur compte. */
/* 106 ET NON 102 DEPUIS LE 24 NOVEMBRE : les boutons Derija et Tamazirt portent desormais une
 * SECONDE LIGNE (nom phonetique au-dessus, ecriture native en dessous — point 4). La rangee des
 * langues grandit donc, et comme elle DESCEND — l'en-tete est ancre en haut —, ces points se
 * prendraient sur l'espace que le client avait demande au-dessus de la barre de recherche.
 * Sans cette correction, le bandeau des langues revenait se coller a la barre : exactement le
 * defaut qu'il avait fait corriger.
 *
 * QUATRE POINTS, ET PAS DOUZE, ET C'EST LA COLONNE DE DIX BOUTONS QUI L'A IMPOSE. Elle se
 * calcule sur ce qui reste sous l'en-tete : a 114, elle debordait de huit points sur un Android
 * de 640 — verifier-colonne-fab.py le dit, chiffres a l'appui. La seconde ligne a donc ete
 * serree a sa place (hauteur de ligne fixe, marge interieure des pastilles ramenee de six a
 * trois, voir Header.tsx) jusqu'a ne couter que quatre points. Les dix boutons restent dix.
 *
 * TROIS ET NON QUATRE, pour la meme raison, poussee d'un cran : a 106 la colonne tombait
 * EXACTEMENT a zero point de marge sur le petit Android, et une hauteur de ligne qui varie
 * d'un demi-point d'un telephone a l'autre suffirait alors a faire sortir le dixieme bouton de
 * l'ecran. Le point manquant est pris sur l'air sous les langues — dix devient neuf, ce qui ne
 * se voit pas — plutot que sur un bouton, ce qui se verrait. */
const HEADER_HEIGHT = 105;

/* Couleurs du trace, reprises de `routeColors()` en v83.
 *
 * Le vert WIN ne convient QUE de jour. La nuit, le site bascule sur un turquoise lumineux :
 * sur le fond sombre, un vert fonce disparait purement et simplement — c'est ce que le client
 * decrit en disant qu'il ne voit pas le trace vert pendant un trajet. La palette de
 * l'application, elle, garde le meme accent jour et nuit (c'est le choix de la v83 pour les
 * boutons), d'ou l'oubli : le trace ne suit pas cette regle, il a la sienne.
 *
 * Le liseré suit le meme sort : blanc de jour, vert tres sombre la nuit.
 */
/* `casing` est la BORDURE demandee par le client (point 2) : un liseré plus sombre que le
 * trace, pose dessous et plus large de quelques points. C'est ce qui donne au trace son relief
 * et l'empeche de se confondre avec une route du fond de meme teinte. Le liseré clair (`halo`)
 * reste en-dessous des deux : lui seul detache l'itineraire des nationales algeriennes, peintes
 * en orange et en beige dans ce style. */
/* DEPUIS LE 25 DECEMBRE, `main` DE JOUR VAUT #0F5C2E (document « Deux points », voir plus bas).
 * Ce qui suit est l'histoire des valeurs precedentes.
 *
 * `main` DE JOUR EST REPASSE A #0D6E4F le 8 novembre, et l'aller-retour merite d'etre note.
 *
 * Il valait #0D6E4F a l'origine, puis #0B5B2C depuis le 27 octobre — c'etait alors << le vert
 * que le client donne dans ses maquettes >>, et aussi celui des boutons et des cartes
 * metriques. Son correctif visuel du 8 novembre redonne #0D6E4F pour le TRACE, en toutes
 * lettres et avec le code couleur.
 *
 * On ne change que le trace. Le vert de l'interface — boutons, bandeaux, cartes — reste a
 * #0B5B2C : le document ne parle que du trace, et aligner tout le reste sur une couleur qu'il
 * ne mentionne pas serait decider a sa place.
 *
 * ================================================================================
 * `parcouru` EST LA MEME COULEUR QUE LE TRACE — ARBITRAGE D'ARSANNE, 29 NOVEMBRE
 * ================================================================================
 *
 * Il valait #B4E6D2 le jour, un vert CLAIR distinct, valeur du document du 8 novembre : la
 * portion parcourue se distinguait alors par sa TEINTE. Le Correctif Final du 28 novembre decrit
 * l'effet comete autrement, et c'est la version retenue — une seule couleur pour tout le trace,
 * dont seule l'OPACITE descend :
 *
 *     stop(0f, rgba(26, 92, 55, 0))  ...  stop(1f, rgba(26, 92, 55, 255))
 *
 * Les trois valeurs alpha de son code portent la MEME couleur. La traine derriere le vehicule
 * prend donc le vert du trace et s'efface jusqu'a disparaitre, au lieu de changer de teinte.
 *
 * CE QU'ON NE REPREND PAS : LE #1A5C37 DE SON CODE. Le choix a ete pose a arsanne le 29
 * novembre, et il garde le vert en place — #0D6E4F le jour, le turquoise la nuit. La raison est
 * la meme que celle deja ecrite ici : #1A5C37 est un vert sombre, dessine pour une maquette de
 * jour, et sur le fond de carte de nuit il disparaitrait. Le mecanisme du document est applique ;
 * sa valeur hexadecimale, non — et c'est dit au client.
 *
 * LA CLE RESTE NOMMEE `parcouru` meme si elle vaut `main`. Elle nomme une INTENTION — la couleur
 * de ce qui est derriere nous — et c'est elle qu'il faudra changer si cette decision se
 * retourne une troisieme fois. Un seul appelant la lit : le `line-gradient` du trace. */
/**
 * Secondes de vue d'ensemble avant que la camera ne revienne seule sur la voiture.
 *
 * Dix depuis le document « 11 corrections » : << le bandeau se ferme seul apres environ 10 secondes >>.
 */
const RETOUR_CAMERA_MS = 10_000;

/* Sans police declaree, aucun nom n'est dessine : celle de MapLibre est absente du serveur de tuiles. */
const ETIQUETTE_LIEU = {
  'text-field': ['get', 'name'] as unknown as string,
  'text-font': ['Noto Sans Bold'],
  'text-size': 11,
  'text-offset': [0, 1.5] as [number, number],
  'text-anchor': 'top' as const,
  'text-max-width': 9,
};

const ROUTE_COLORS = {
  /* DEPUIS LE 26 DECEMBRE LE BLEU EST PLUS CLAIR, #6F95C4 — document « Itineraires alternatifs ».
   * Le trace a maigri en meme temps, et ne se dessine plus que la ou il s'ecarte du vert.
   *
   * LE BLEU ACIER DES ALTERNATIFS, #4F7FB8 — document « Deux points », page 2 :
   *
   *   << Trajets alternatifs : bleu acier #4F7FB8, 9 dp, contour blanc 13 dp. Bien visibles,
   *   mais moins epais et moins sombres que le principal. Avant : traces a peine visibles. >>
   *
   * IL A FALLU TROIS TEINTES POUR ARRIVER LA, et chacune disait pourquoi la precedente ne
   * marchait pas. Le gris #9AA89F se lisait comme une route du fond de carte. Le vert pale
   * #7FA38D, de la meme famille que le trace suivi, se lisait comme une VARIANTE du trajet en
   * cours — deux verts cote a cote, le conducteur ne sait plus lequel il suit. Le bleu tranche
   * sans crier : c'est une autre proposition, et on voit d'un coup d'oeil laquelle est la
   * sienne.
   *
   * LE TRACE SUIVI PASSE A #0F5C2E, et je reviens sur un ecart que j'avais assume. L'ancien
   * document ecrivait ce meme #0F5C2E en ajoutant << meme style qu'aujourd'hui >> : deux
   * moities contradictoires, et j'avais garde le #0D6E4F en place. Celui-ci tranche sans
   * ambiguite — << Regle (remplace l'ancien style, TROP DISCRET) >> — alors le chiffre
   * l'emporte cette fois. */
  day: { main: '#0F5C2E', casing: '#063B2A', halo: '#FFFFFF', alt: '#6F95C4', parcouru: '#0F5C2E' },
  /* LA NUIT GARDE SES PROPRES TEINTES, et ce n'est pas un oubli du document : il decrit une
   * maquette de jour, et une couleur choisie sur fond clair ne tient pas sur fond sombre. Le
   * vert vif et le bleu eclairci sont les equivalents nocturnes du vert fonce et du bleu
   * acier — c'est la regle posee en octobre, quand un noir ecrit en dur avait fait disparaitre
   * le libelle d'un bouton en mode nuit sans que personne ne le voie avant le terrain. */
  night: { main: '#2EE6A6', casing: '#0B6B4E', halo: '#06251C', alt: '#7FB0E8', parcouru: '#2EE6A6' },
} as const;

/* Epaisseur des traces, selon le zoom.
 *
 * Une largeur fixe ne peut pas convenir aux deux usages : 13 points conviennent en navigation,
 * au zoom 17, mais donnent un gros boudin illisible quand on prend du recul pour comparer les
 * itineraires — c'est ce que le client a releve, capture de Waze a l'appui. Les cartes de
 * navigation courantes font donc varier l'epaisseur avec le zoom ; ces quatre paliers
 * reproduisent leur progression.
 *
 * Les cinq paliers sont ceux du client, mesures sur son telephone apres trois essais :
 * 1,5 au zoom 7 (pays entier), 2,5 au zoom 10 (itineraire complet), 6 au zoom 13 (approche
 * d'une ville), 9 au zoom 15 (navigation courante) et 13 au zoom 18 (rue).
 *
 * Ces valeurs ont baisse deux fois. La premiere demande disait « trace trop fin » et visait la
 * navigation ; la deuxieme « trop epais en zoom arriere » et visait la vue d'ensemble ; la
 * troisieme a reduit encore la navigation elle-meme, de 18 a 13 — soit deux millimetres de
 * moins sur l'ecran. Rien ne remplace l'oeil de quelqu'un qui conduit avec, et c'est pour cela
 * que ces nombres viennent de lui et non d'une regle.
 *
 * Les autres couches en derivent : la bordure sombre et le lisere clair encadrent le trace sans
 * le noyer, l'alternative reste plus fine que lui, et la portion deja parcourue a exactement sa
 * largeur — sinon le changement de couleur se verrait comme un ressaut.
 */
type LineWidth = NonNullable<React.ComponentProps<typeof Layer>['paint']> extends infer P
  ? P extends { 'line-width'?: infer W }
    ? W
    : never
  : never;

/* Les epaisseurs des vues ou l'on compare des trajets sont dans src/navigation/reglageTraces.ts,
 * le tableau que le client veut pouvoir ajuster. En conduite, ce sont les paliers ci-dessous,
 * regles au volant, et ils ne bougent pas. */
/** Un alternatif qui suivrait le vert de bout en bout n'a rien en propre : on n'envoie pas a la
 * carte une ligne sans aucun point. */
const aDessiner = (f: GeoJSON.Feature) =>
  f.geometry.type !== 'MultiLineString' || f.geometry.coordinates.length > 0;

/** Hauteur de carte libre sous laquelle aucune bulle ne serait lisible. */
const CARTE_MIN_BULLES = 70;

/** Bas de l'ecran reserve au panneau « Trajet choisi », mesure sur sa composition. */
const PANNEAU_CHOIX_H = 150;

function ROUTE_WIDTH(widths: [number, number, number, number, number]): LineWidth {
  return ['interpolate', ['linear'], ['zoom'], 7, widths[0], 10, widths[1], 13, widths[2], 15, widths[3], 18, widths[4]];
}

/* ------------------------------------------------------------------------- */
/* La traine de comete                                                        */
/* ------------------------------------------------------------------------- */

/**
 * LONGUEUR DE LA TRAINE, EN METRES.
 *
 * Le client demande deux choses a la fois, en citant deux applications : Google Maps, ou la
 * part parcourue reste << gris marque, tres lisible >>, et Waze, qui << efface progressivement >>.
 * Quatre cents metres concilient les deux, et ce n'est pas un compromis mou : au zoom de
 * conduite on voit environ deux cents metres derriere soi, donc toute la portion visible est
 * encore franchement grise, avec un affaiblissement qui donne le sens de la marche ; des qu'on
 * prend du recul pour embrasser le trajet, ces quatre cents metres ne pesent plus rien et tout
 * le parcours accompli se lit d'un trait gris continu.
 */
const TRAINE_M = 400;

/** Largeur, en fraction du trajet, du passage du gris au vert. Juste assez pour que la coupure
 * ne soit pas un escalier de pixels, jamais assez pour qu'on voie un degrade a cet endroit. */
const COUPURE = 0.0008;

type LineGradient = NonNullable<React.ComponentProps<typeof Layer>['paint']> extends infer P
  ? P extends { 'line-gradient'?: infer G }
    ? G
    : never
  : never;

/**
 * LE TRACE NE SE COUPE PLUS EN DEUX : IL SE TEINTE.
 *
 * Jusqu'ici, la portion parcourue et la portion restante etaient deux lignes distinctes,
 * recoupees a chaque point GPS. Cela marchait, mais cela voulait dire reconstruire et renvoyer
 * a la carte TOUTE la geometrie du trajet une fois par seconde — plusieurs milliers de points
 * sur un Alger-Oran. C'est precisement le genre de travail qui produit les saccades que le
 * client releve au point 10.
 *
 * `line-gradient` fait la meme chose sans toucher a la geometrie : on envoie le trace UNE fois,
 * et chaque seconde on ne met a jour qu'une poignee de nombres disant ou en est le vehicule le
 * long de la ligne. La carte, elle, n'a plus rien a recharger.
 *
 * Les trois couches de l'itineraire — le lisere clair, la bordure sombre et le trace lui-meme —
 * recoivent le MEME degrade. Sans cela, la traine s'effacerait en laissant derriere elle un
 * lisere blanc intact, c'est-a-dire le fantome du chemin parcouru.
 */
function degradeDeProgression(
  arriereLoin: string,
  arriereProche: string,
  avant: string,
  fait: number,
  traine: number,
): LineGradient {
  const paliers: (number | string)[] = [];
  let dernier = -1;
  const poser = (position: number, couleur: string) => {
    const x = Math.min(1, Math.max(0, position));
    // Les paliers d'une interpolation doivent croitre STRICTEMENT : aux deux extremites du
    // trajet, plusieurs d'entre eux retombent sur la meme valeur et il faut les ecarter.
    if (x <= dernier) return;
    dernier = x;
    paliers.push(x, couleur);
  };

  poser(0, fait <= 0 ? avant : arriereLoin);
  if (fait > 0) {
    poser(fait - traine, arriereLoin);
    poser(fait, arriereProche);
    poser(fait + COUPURE, avant);
  }
  poser(1, avant);

  return ['interpolate', ['linear'], ['line-progress'], ...paliers] as LineGradient;
}

/**
 * Degrade du trace PRINCIPAL : progression ET trafic, en une seule passe.
 *
 * POURQUOI UNE SEULE FONCTION PLUTOT QUE DEUX COUCHES SUPERPOSEES. MapLibre ne sait pas melanger
 * deux `line-gradient` sur la meme ligne, et poser une seconde ligne par-dessus ferait un
 * bourrelet a chaque raccord. On compose donc les deux informations dans le meme degrade : la
 * couleur d'un point est celle de son bouchon s'il y en a un, sinon celle de sa progression.
 *
 * LA METHODE : on ne balaie pas la ligne, on ne calcule que les POINTS DE RUPTURE — le vehicule,
 * et les deux bords de chaque bande de trafic. Entre deux ruptures la couleur ne change pas, et
 * MapLibre interpole. Une dizaine de paliers suffit donc a decrire un trajet de 300 km.
 *
 * Les paliers d'une interpolation doivent croitre STRICTEMENT : `poser` ecarte tout palier qui
 * ne progresse pas, sans quoi MapLibre rejette la couche ENTIERE et le trace disparait.
 */
function degradeTrace(
  parcouru: string,
  avant: string,
  fait: number,
  bandes: BandeTrafic[],
  longueurM: number,
): LineGradient {
  /* Le calcul des paliers vit dans src/navigation/degradeTrace.ts, HORS de cet ecran, pour
   * pouvoir etre eprouve sans telephone : voir scripts/verifier-degrade.ts, qui verifie sur
   * treize cas limites qu'aucun palier ne cesse de croitre. Un seul palier fautif fait rejeter
   * la couche entiere par MapLibre et le trace disparait en silence. */
  const paliers = paliersDuTrace(parcouru, avant, fait, bandes, (c, o) => rgba(c, o), longueurM, true);
  return ['interpolate', ['linear'], ['line-progress'], ...paliers] as LineGradient;
}

/* ------------------------------------------------------------------------- */
/* Queue de comete amincie — document << Effet comète >>, decembre 2026        */
/* ------------------------------------------------------------------------- */

/* LE CALCUL EST PARTI DANS src/navigation/comete.ts, le 20 decembre.
 *
 * Il vivait ici, et ne pouvait donc etre eprouve qu'en roulant. C'est pourtant lui qui decide
 * de ce qu'on voit a l'ecran pendant toute la navigation. Isole, il se verifie en une seconde
 * sur un ordinateur : voir scripts/verifier-queue-comete.ts, qui appelle les vraies fonctions
 * au lieu d'en refaire l'arithmetique. Seule reste ici l'epaisseur, qui parle a MapLibre. */

/** Epaisseur selon le zoom, multipliee par la propriete `f` de chaque tronçon. */
function ROUTE_WIDTH_QUEUE(widths: [number, number, number, number, number]): LineWidth {
  const f = ['get', 'f'];
  return [
    'interpolate', ['linear'], ['zoom'],
    7, ['*', widths[0], f],
    10, ['*', widths[1], f],
    13, ['*', widths[2], f],
    15, ['*', widths[3], f],
    18, ['*', widths[4], f],
  ] as unknown as LineWidth;
}

/** Point du trace situe a `metres` du depart, mesure LE LONG de la route et non a vol
 * d'oiseau. Sert a poser l'etiquette au milieu de ce qui reste a parcourir. */
function pointAtDistance(route: Route, metres: number): [number, number] | null {
  const { cumulativeM, geometry } = route;
  if (geometry.length < 2) return null;
  const total = cumulativeM[cumulativeM.length - 1] ?? 0;
  const cible = Math.max(0, Math.min(metres, total));
  let i = 1;
  while (i < cumulativeM.length - 1 && cumulativeM[i]! < cible) i += 1;
  const avant = cumulativeM[i - 1]!;
  const apres = cumulativeM[i]!;
  const t = apres === avant ? 0 : (cible - avant) / (apres - avant);
  const a = geometry[i - 1]!;
  const b = geometry[i]!;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/**
 * Opacite de la portion DEJA PARCOURUE — 25 %, valeur donnee par le client le 27 octobre.
 *
 * CE QUI CHANGE, ET POURQUOI C'EST MIEUX. La traine passait du gris `#b9c4bf` de v83 a une
 * teinte de plus en plus claire : trois couleurs et deux paliers pour chacune des trois
 * couches. Le resultat etait joli a l'arret et trompeur en roulant — le client a vu « le trace
 * transparent au depart de certains trajets, puis qui redevient vert », parce que le palier
 * clair s'etendait sur la portion deja faite avant meme d'avoir roule.
 *
 * Sa regle est plus simple et plus juste : LA MEME COULEUR, a un quart d'opacite derriere, a
 * fond devant. Le chemin parcouru reste reconnaissable comme etant le trajet — ce que le gris
 * ne disait pas — et il n'y a plus qu'une valeur a comprendre.
 */
/**
 * OPACITE DE LA PORTION DEJA PARCOURUE — pour le HALO et la BORDURE, pas pour le trace.
 *
 * ELLE A FAIT UN ALLER-RETOUR, ET IL FAUT DIRE POURQUOI. Elle valait 0,25 : le trace
 * s'affichait en deux teintes, vert pale derriere le vehicule, vert franc devant. Le client
 * l'a refusee le 1er novembre — << la couleur sera verte, je ne veux pas de degradement >> —
 * parce qu'a 25 % le vert ne se distinguait plus d'une route ordinaire et que le trace
 * semblait COUPE au niveau du vehicule.
 *
 * Son document du 3 novembre demande l'effet COMETE : plein devant, fondu derriere. Ce n'est
 * pas un retour en arriere, et la nuance est tout le sujet. Ses deux reproches etaient
 * << le degrade apparait aussi DEVANT la fleche >> et << la route jaune transparait sous la
 * ligne verte >>. L'ancienne version faisait les deux ; la comete n'en fait aucun : devant
 * elle est opaque a cent pour cent, et derriere elle s'efface au lieu de palir.
 *
 * Le trace principal ne se sert donc plus de cette constante — il a sa propre courbe, dans
 * degradeTrace.ts. Elle reste a 1 pour le halo et la bordure, qui n'ont jamais eu de queue de
 * comete : les faire palir derriere le vehicule dessinerait un second degrade sous le premier.
 */
const OPACITE_PARCOURU = 1;

/**
 * COLORATION DU TRAFIC SUR LE TRACE (point 6 du client, 27 octobre).
 *
 * Les signalements s'affichaient sur la carte, mais le TRACE restait vert de bout en bout :
 * rien ne disait qu'on allait traverser un bouchon dans huit kilometres. Or c'est au moment de
 * choisir entre deux itineraires que l'information compte, pas quand on est dedans.
 *
 * Trois sources seulement, et ce sont celles du client : le bouchon passe en orange, l'accident
 * et la route bloquee en rouge. Les autres signalements — radar, dos d'ane, nid-de-poule — ne
 * teintent rien : ils ne ralentissent pas la circulation, et colorier le trajet pour chacun
 * d'eux le rendrait illisible.
 */
const COULEUR_TRAFIC: Record<string, string> = {
  jam: COULEUR_AFFICHE.jam,
  crash: COULEUR_AFFICHE.crash,
  flood: COULEUR_AFFICHE.flood,
  block: '#C0392B',
};

/**
 * Longueur teintee de part et d'autre d'un signalement.
 *
 * Un signalement est un POINT, un bouchon est une LONGUEUR. Teinter le seul point donnerait un
 * trait de quelques pixels, invisible a l'echelle d'un trajet ; cent cinquante metres de chaque
 * cote donnent une bande qu'on repere en regardant l'ensemble du parcours, ce qui est
 * exactement l'usage.
 */
const DEMI_BANDE_TRAFIC_M = 150;

/** Ecart maximal entre un signalement et le trace pour qu'il concerne notre trajet. */
const TRAFIC_SUR_LA_ROUTE_M = 35;

/* Le type vient du module qui porte le calcul, pour qu'une modification de l'un oblige a
 * regarder l'autre. */
type BandeTrafic = BandeTraficPartagee;

/* L'epingle de destination, dessinee par le moteur de la carte.
 *
 * Elle etait jusqu'ici un emoji pose dans un `text-field`. Or le serveur de tuiles ne sert que
 * Noto Sans, qui ne contient aucun emoji : le pictogramme n'etait donc JAMAIS dessine, et il ne
 * restait qu'une pastille verte. Le client demande « une epingle, comme Google Maps / Waze » :
 * une image de style ne depend d'aucune police et s'affiche a coup sur.
 * Voir scripts/make-destination-pin.py. */
const MAP_IMAGES = {
  'destination-pin': require('../assets/map/destination-pin.png'),
  'sens-interdit': IMAGE_SENS_INTERDIT,
  'fleche-interdite': require('../assets/map/fleche-interdite.png'),
  'attention-terre': require('../assets/map/attention-terre.png'),
  /* LES PICTOGRAMMES DE SIGNALISATION (correction C1 du 31 octobre) vivent maintenant dans
   * src/map/pictos.ts : la carte d'alerte d'approche montre le MEME marqueur depuis le
   * 2 novembre, et deux tableaux d'images auraient fini par diverger. Les cles de style
   * gardent leur prefixe `sig-`, que la carte attend. */
  ...Object.fromEntries(
    Object.entries(PICTOS_SIGNALISATION).map(([kind, image]) => [`sig-${kind}`, image]),
  ),
  /* LES MARQUEURS COMPLETS (maquette du 13 novembre) : pastille pale, anneau de categorie et
   * emoji en couleur, cuits en une seule image. La carte ne compose plus le marqueur — voir
   * scripts/make-report-markers.py. Les pictogrammes blancs `sig-` restent au-dessus : la carte
   * d'alerte d'approche les pose, elle, sur un disque colore. */
  ...Object.fromEntries(
    Object.entries(MARQUEURS_SIGNALISATION).map(([kind, image]) => [`marker-${kind}`, image]),
  ),
  /* LES PICTOGRAMMES DE LIEU (14 novembre). Ils etaient poses en `text-field` et ne
   * s'affichaient jamais — meme panne que les signalements le 31 octobre. Voir
   * scripts/make-place-glyphs.py. */
  ...Object.fromEntries(
    Object.entries(PICTOS_LIEUX).map(([categorie, image]) => [`lieu-${categorie}`, image]),
  ),
};

/** Distance restante en dessous de laquelle on considere le trajet termine. */
const ARRIVAL_RADIUS_M = 50;

/* Calage du vehicule sur la route.
 *
 * Le seuil etait fixe a 25 m. Or un recepteur de telephone annonce lui-meme sa marge d'erreur,
 * et elle depasse souvent 30 m en ville, entre les immeubles, ou dans les premieres secondes
 * apres le depart. Au-dela de 25 m, le point cessait donc d'etre plaque sur la route et
 * affichait la mesure brute : le conducteur se voyait a cote de la voie qu'il suivait.
 *
 * Le seuil suit desormais la PRECISION ANNONCEE : tant que l'ecart au trace reste dans la marge
 * d'erreur du recepteur, rien ne prouve qu'on a quitte la route — la route est meme l'hypothese
 * la plus probable.
 *
 * Les deux bornes viennent d'Organic Maps : `Route::MoveIterator` projette la position dans un
 * rectangle de `max(matchingThreshold, horizontalAccuracy)`, ou le seuil vaut 50 m pour une
 * voiture (routing_settings.cpp). Notre plancher passe donc de 30 a 50 m — c'est la valeur que
 * six millions d'utilisateurs eprouvent chaque jour. Le plafond de 120 m, lui, nous est propre :
 * Organic Maps n'en a pas, mais sans lui une mesure annoncee a 300 m pres collerait le vehicule
 * sur une route qu'il n'emprunte peut-etre pas. */
const SNAP_RADIUS_MIN_M = 50;
const SNAP_RADIUS_MAX_M = 120;
/** Diametre du marqueur de navigation, en points. 40 est la valeur donnee par le client le
 * 27 octobre (« fleche position : taille 40dp ») ; il etait a 46. */
const NAV_PUCK_SIZE = 40;

/**
 * Nombre de signalements projetes sur le trace par tour de boucle.
 *
 * HUIT, parce qu'un balayage de la geometrie d'un long trajet coute une dizaine de
 * millisecondes : huit font environ soixante-dix millisecondes, soit quatre images perdues au
 * pire. En deca, la convergence traine ; au-dela, on retrouve le gel qu'on cherche a eviter.
 */
const LOT_PROJECTION = 8;

/**
 * PLUS RIEN NE S'EFFACE AU PASSAGE — point 3 du 24 novembre.
 *
 * Il y avait ici une constante, `DEPASSEMENT_EFFACEMENT_M = 20`, et un filtre de couche qui
 * retirait de la carte tout signalement depasse de plus de vingt metres. C'etait le point C6
 * du 11 novembre, mot pour mot : << l'icone disparait 20 m APRES le passage du conducteur >>.
 *
 * LE CLIENT EST REVENU SUR CETTE CONSIGNE LE 24 NOVEMBRE, apres l'avoir vue au volant. Ce
 * qu'il a constate : << tous les symboles concernant les signalisations ont disparu sur la
 * route >>. Il croyait a une regression, et c'etait sa propre regle qui s'appliquait — chaque
 * symbole croise pendant un trajet guide s'effacait derriere lui, de sorte qu'au bout de
 * vingt kilometres la carte n'en portait plus aucun.
 *
 * ET SA REGLE D'AUJOURD'HUI NE PEUT PAS COHABITER AVEC CELLE-LA : << au bout de deux
 * notifications, si on choisit "disparu" par deux utilisateurs differents, le symbole
 * disparait >>. Un symbole a donc UNE SEULE facon de quitter la carte — deux conducteurs qui
 * disent qu'il n'est plus la — plus l'expiration des types temporaires, qui vient du serveur.
 * Avoir conduit devant n'en est plus une.
 *
 * CE QUE CELA CHANGE A L'ECRAN, ET QUI EST DEFENDABLE : on voit desormais derriere soi ce
 * qu'on vient de croiser. La carte montre une REGION, pas seulement la route devant ; et un
 * conducteur qui regarde en arriere pour verifier ce qu'il a vu le trouve encore la.
 *
 * (`positionsSurTrace` reste, et sert toujours : c'est elle qui dit << bouchon dans 300 m >>
 * et qui declenche le recalcul sur blocage. Elle ne commande simplement plus l'affichage.)
 */

/** Colonne de boutons : nombre de boutons, et place occupee en haut par le bandeau de marque,
 * la barre de recherche et la rangee de categories. Sert a calculer une taille de bouton qui
 * tient TOUJOURS dans la hauteur restante — sans ce calcul, la colonne debordait et les
 * derniers boutons (profil, Qibla) sortaient de l'ecran sur les telephones courts. */
const FAB_COUNT = 10;
/**
 * Ecart MINIMAL entre deux boutons de la colonne (point 3 du client, 23 octobre).
 *
 * « Trop petits, trop rapprochés » : la mesure lui donne raison, et sur les deux points a la
 * fois. L'ancien calcul reservait spacing.md (12) pour l'ecart au moment de choisir la taille,
 * puis laissait l'ecart retomber jusqu'a 4 une fois la taille fixee — le pire des deux mondes,
 * des boutons rapetisses pour un espace qui n'etait finalement pas pris.
 *
 * Reserver exactement ce qu'on garantira donne, sur un telephone de 6,1 pouces, des boutons de
 * 41 points au lieu de 37, ET un ecart de 8 au lieu de 4. Voir scripts/verifier-colonne-fab.py,
 * qui refait le calcul sur cinq hauteurs d'ecran reelles.
 */
const ECART_FAB_MIN = 8;
/** Le bouton de signalement est plus gros que les autres (styles.fabPrimary). */
const FAB_PRIMARY_RATIO = 64 / HIT_SIZE;
const FAB_TOP_RESERVE = HIT_SIZE + 56;

function toBookmark(place: SelectedPlace): Bookmark {
  return { name: place.name, addr: place.displayName, lat: place.lat, lon: place.lon };
}

/**
 * ================================================================================
 * LA DESTINATION DU GUIDAGE, CONSTRUITE DEPUIS UN LIEU — « Flèches v2 », page 3
 * ================================================================================
 *
 * TROIS ENDROITS LA CONSTRUISAIENT, CHACUN A SA MAIN : le depart, le detour choisi dans la
 * recherche, et l'appui long sur la carte. Les trois ecrivaient les trois memes champs. Le
 * quatrieme — la photo de l'arrivee — aurait ete oublie dans l'un des trois, et le panneau
 * aurait fonctionne depuis la fiche mais pas depuis un detour, sans que rien ne le signale.
 * C'est exactement le defaut que la fusion de la fiche raconte deja pour `viber` et pour la
 * video. Une seule fonction, donc, et les trois appels y passent.
 *
 * L'APPUI LONG SUR LA CARTE N'Y PASSE PAS, et c'est juste : un point pose au doigt sur la
 * carte n'est pas un lieu, il n'a ni nom ni photo. Il garde son epingle neutre.
 */
function destinationNavDepuis(lieu: GeocodedResult): Position & {
  emoji: string;
  photos: PlacePhoto[];
  photo: PlacePhoto | null;
  nom: string;
  sousTitre: string | null;
  vip: boolean;
} {
  /* LA LISTE ENTIERE, ET LA PREMIERE A PART. Depuis decembre l'arrivee laisse glisser d'une
   * photo a l'autre ; `photo` reste pour tout ce qui n'en veut qu'une — le pin de la carte,
   * et le verrou qui demande seulement S'IL Y EN A une. */
  const photos = photosDuLieuALArrivee(lieu.photos);
  return {
    lat: lieu.lat,
    lon: lieu.lon,
    emoji: emojiForPlace(lieu),
    photos,
    photo: photos[0] ?? null,
    nom: lieu.name,
    sousTitre: lieu.city ?? null,
    /* << adresses normales WIN et adresses VIP WIN, meme logique >> : la pastille or ne change
     * rien a l'affichage de la carte photo, elle dit seulement de quelle adresse il s'agit. */
    vip: lieu.isPartner === true,
  };
}

export default function MapScreen() {
  // L'ecran ne doit jamais s'eteindre pendant l'usage de la carte/navigation —
  // demande client repetee (chantier #13), jamais portee depuis le web ou le
  // Wake Lock du navigateur ne couvrait que l'onglet, pas l'app installee.
  useKeepAwake();

  const { t, i18n } = useTranslation();
  const consentAccepted = useSession((s) => s.consentAccepted);
  const themeOverride = useSession((s) => s.themeOverride);
  const toggleNightMode = useSession((s) => s.toggleNightMode);
  const voiceGuidanceEnabled = useSession((s) => s.voiceGuidanceEnabled);
  const toggleVoiceGuidance = useSession((s) => s.toggleVoiceGuidance);
  /* Alertes de proximite aux signalements (point 17) : distinctes du guidage vocal, qui lui
   * coupe TOUTE la voix, consignes de conduite comprises. */
  const approachAlertsEnabled = useSession((s) => s.approachAlertsEnabled);
  const setApproachAlerts = useSession((s) => s.setApproachAlerts);
  const autoScheme = useAutoScheme(themeOverride === 'auto');
  const scheme = themeOverride === 'auto' ? autoScheme : themeOverride;
  const colors = palette[scheme === 'dark' ? 'dark' : 'light'];
  const routeColors = ROUTE_COLORS[scheme === 'dark' ? 'night' : 'day'];
  /** Carte de nuit : les marqueurs de signalisation prennent alors leur variante claire. */
  const nuit = scheme === 'dark';
  const insets = useSafeAreaInsets();
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  /** Taille REELLE de la zone de carte, mesuree a l'affichage. La marge de la camera et la
   * position du marqueur de navigation en derivent toutes les deux : calculees depuis la
   * meme mesure, elles coincident par construction. Partir de `useWindowDimensions` aurait
   * suffi a les decaler de quelques points sur les telephones ou la carte passe sous la
   * barre de navigation d'Android — soit exactement un vehicule dessine a cote de la route. */
  const mapRef = useRef<MapRef | null>(null);
  const [mapSize, setMapSize] = useState<{ w: number; h: number } | null>(null);
  /* Hauteur reelle du bloc du haut (barre de recherche + puces de categories, et la liste de
   * resultats quand elle est ouverte). Le bandeau saisonnier se posait jusqu'ici a une hauteur
   * CALCULEE — barre + marge — qui ne tenait pas compte des puces : il chevauchait la barre de
   * recherche, alors que sur le site il respire nettement en dessous. On mesure donc plutot que
   * de supposer : la mesure suit toutes les langues et toutes les tailles de police. */
  const [topBlockH, setTopBlockH] = useState(0);
  const mapW = mapSize?.w ?? windowWidth;
  const mapH = mapSize?.h ?? windowHeight;
  /** Paysage : seulement possible pendant la navigation (voir le verrou d'orientation). */
  const landscape = mapW > mapH;
  /** Largeur de la colonne de consignes en paysage. 40 % de l'ecran, plafonnee : au-dela, la
   * carte n'aurait plus assez de place a droite pour montrer la route devant soi. */
  const navCardWidth = landscape ? Math.min(380, Math.round(mapW * 0.4)) : 0;
  const cameraRef = useRef<CameraRef>(null);

  // Taille des boutons de la colonne, calculee a partir de la hauteur reellement disponible
  // plutot que figee : sur un ecran court, ils retrecissent (jamais sous 38 pt, la limite de
  // confort tactile) au lieu de deborder hors de l'ecran.
  const baseFabSize = useMemo(() => {
    const available =
      windowHeight - (insets.top + HEADER_HEIGHT + FAB_TOP_RESERVE) - (insets.bottom + spacing.xl);
    const gaps = (FAB_COUNT - 1) * ECART_FAB_MIN;
    const raw = (available - gaps) / (FAB_COUNT - 1 + FAB_PRIMARY_RATIO);
    /* Plancher a 32 points, et non 38 : c'est ce qui manquait pour que la colonne TIENNE.
     *
     * Mesure sur les tailles d'ecran reelles, avec dix boutons : sur un telephone de 667
     * points de haut, la colonne depassait son budget de 93 points ; sur un 640, de 120. Le
     * premier bouton — le micro de l'assistant — remontait donc dans la rangee des rubriques,
     * exactement comme le client l'a vu. Ce n'etait pas un defaut d'affichage mais un calcul
     * qui ne pouvait pas aboutir : le plancher de 38 interdisait la seule issue.
     *
     * A 32, les memes ecrans tiennent avec trois points de marge. Et rien ne change sur un
     * telephone courant : des qu'il y a la place, la taille remonte d'elle-meme jusqu'aux 52
     * points de confort — mesure a 49 sur un Galaxy ordinaire, 52 sur un grand. Le compromis
     * ne coute donc rien a ceux qui n'en ont pas besoin. */
    return Math.max(30, Math.min(HIT_SIZE, Math.floor(raw)));
  }, [windowHeight, insets.top, insets.bottom]);

  /**
   * ECART ENTRE LES BOUTONS, CALCULE — ET NON FIXE A DOUZE POINTS.
   *
   * La colonne est ancree en bas et grandit vers le HAUT. Les boutons, eux, ne descendent
   * jamais sous un plancher de confort tactile (38 points) : des que l'ecran est court, la
   * colonne depasse donc le budget de hauteur qu'on lui avait calcule et son premier bouton —
   * le micro de l'assistant — monte dans la rangee des rubriques. C'est le defaut que le
   * client a releve, et ce n'est pas un hasard d'affichage : c'etait arithmetique.
   *
   * On resserre donc l'ECART avant de toucher a la taille des boutons. Douze points entre dix
   * boutons font cent-huit points de hauteur ; les ramener a quatre en rend soixante-douze,
   * soit bien plus que ce qui manquait. Et un ecart plus serre se remarque infiniment moins
   * qu'un bouton qui chevauche autre chose.
   */
  const baseFabGap = useMemo(() => {
    const available =
      windowHeight - (insets.top + HEADER_HEIGHT + FAB_TOP_RESERVE) - (insets.bottom + spacing.xl);
    const hauteurBoutons = baseFabSize * (FAB_COUNT - 1 + FAB_PRIMARY_RATIO);
    const reste = available - hauteurBoutons;
    return Math.max(ECART_FAB_MIN, Math.min(spacing.md, Math.floor(reste / (FAB_COUNT - 1))));
  }, [windowHeight, insets.top, insets.bottom, baseFabSize]);

  const [liveReports, setLiveReports] = useState<Report[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<SelectedPlace | null>(null);
  /** Fiche du lieu rouverte pendant le guidage, via « Retour » du cadre du bas. */
  /* Acces a la Tunisie : 200 DA, acces a vie, debloque par appareil apres verification du
   * paiement par un administrateur (voir apps/api/src/routes/unlocks.ts). */
  const tunisia = useTunisiaUnlock();
  const [tnSheetOpen, setTnSheetOpen] = useState(false);
  /** Le panneau de paiement a deja ete presente pendant ce tour du drapeau. */
  const tnPromptedRef = useRef(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [reportMenuOpen, setReportMenuOpen] = useState(false);
  const [votingReport, setVotingReport] = useState<Report | null>(null);
  const [voteMessage, setVoteMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [sosOpen, setSosOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [qiblaOpen, setQiblaOpen] = useState(false);
  /* Module Emploi : la liste des offres, et le formulaire de publication. Deux etats separes
   * parce que l'employeur revient a la liste apres avoir publie, et non a la carte. */
  const [jobsOpen, setJobsOpen] = useState(false);
  /* PRESENTATION WIN VIP — ecran 3 du document de decembre 2026. Comme le formulaire de
   * publication, elle FERME la liste avant de s'ouvrir : deux Modal empilees sur Android ne
   * s'affichent pas toujours dans le bon ordre, et l'on ne lit pas les annonces pendant qu'on
   * regarde ce que coute une adresse VIP. */
  const [vipOpen, setVipOpen] = useState(false);

  /* L'ABONNEMENT DE CET APPAREIL, LU DES L'ACCUEIL — et c'est ce qui transforme la carte doree
   * en rappel.
   *
   * Sans cela, un commercant deja VIP qui appuie sur la carte doree retombe sur la page de
   * presentation : << 5000 DA par an, voici les avantages >>, comme s'il n'avait rien paye. Ce
   * qu'il vient chercher, c'est l'etat de SA fiche et la date de fin. La requete est legere et
   * ne se rafraichit toute seule que tant qu'une demande attend une reponse. */
  const { abonnement: monAbonnement } = useAbonnementVip();
  /* LE PARCOURS DE SOUSCRIPTION, ECRANS 4 A 6.
   *
   * Trois etats et non un seul, parce que les trois ecrans s'enchainent sans retour en arriere
   * possible : on enregistre (le formulaire habituel, en mode VIP), on paie, on attend. Chacun
   * ferme le precedent — deux Modal empilees sur Android ne s'affichent pas toujours dans le bon
   * ordre, et c'est la regle que suit deja tout ce module. */
  const [vipFormOpen, setVipFormOpen] = useState(false);
  const [vipDemande, setVipDemande] = useState<DemandeVip | null>(null);
  const [vipAttenteOpen, setVipAttenteOpen] = useState(false);
  const [publishJobOpen, setPublishJobOpen] = useState(false);
  /* Arret de la recitation, pilote depuis l'exterieur du panneau : le lecteur ne depend plus
   * d'aucun ecran (voir src/quran/player.ts). */
  const arreterCoran = useQuranPlayer((s) => s.arreter);
  const [addPlaceCoords, setAddPlaceCoords] = useState<Position | null>(null);
  /** Point dont on partage les coordonnees, choisi par un appui long (point 19). */
  const [partagePosition, setPartagePosition] = useState<Position | null>(null);
  // Declare avant tout le reste : la cadence du GPS en depend (1 Hz en navigation contre
  // une mesure toutes les 3 s au repos), donc la source de position aussi.
  const [navigating, setNavigating] = useState(false);

  /* Pendant le guidage, la colonne tient ENTRE le bas du bandeau de consigne et le haut du
   * cadre du bas, dont les hauteurs reelles sont remontees par NavigationOverlay. Elle etait
   * calee sur le bas de l'ecran : le dernier bouton (Qibla) recouvrait « Fin » (point 20 du
   * client). Les boutons retrecissent juste ce qu'il faut pour tenir, jamais sous 28 points,
   * et l'ecart entre eux passe a 8 points — comme ajusterColonneFab sur le site. */
  const [navBounds, setNavBounds] = useState({ bannerBottom: 0, bottomBarHeight: 0 });
  const onNavLayoutBounds = useCallback((b: { bannerBottom: number; bottomBarHeight: number }) => {
    setNavBounds((prev) =>
      prev.bannerBottom === b.bannerBottom && prev.bottomBarHeight === b.bottomBarHeight ? prev : b,
    );
  }, []);
  // Cadre ferme : le bouton qui le rouvre occupe le coin bas droit (36 points de haut, a 12 du
  // bord). La colonne remonte donc au-dessus de lui, sinon son dernier bouton le recouvrait.
  const navColumnBottom =
    navBounds.bottomBarHeight > 0
      ? navBounds.bottomBarHeight + spacing.md
      : insets.bottom + spacing.md + 36 + spacing.md;
  const navFabGap = spacing.sm;
  const navAvailable = mapH - (navBounds.bannerBottom + spacing.md) - navColumnBottom;
  const navFabSize = Math.max(
    28,
    Math.min(
      Math.round(baseFabSize * 0.78),
      Math.floor((navAvailable - (FAB_COUNT - 1) * navFabGap) / (FAB_COUNT - 1 + FAB_PRIMARY_RATIO)),
    ),
  );
  const fabSize = navigating ? navFabSize : baseFabSize;
  const fabPrimarySize = Math.round(fabSize * FAB_PRIMARY_RATIO);

  /**
   * Orientation : portrait partout, SAUF pendant la navigation.
   *
   * Sur un support de voiture, le telephone est souvent pose en paysage. L'ecran de
   * navigation sait s'y adapter ; l'ecran d'accueil, avec sa colonne de dix boutons, non —
   * elle demande environ 490 points de haut, un ecran en paysage en offre autour de 400.
   * `DEFAULT` suit le reglage « rotation automatique » du telephone : s'il est desactive,
   * l'ecran reste comme il est, ce qui est le comportement attendu.
   */
  useEffect(() => {
    const lock = navigating
      ? ScreenOrientation.OrientationLock.DEFAULT
      : ScreenOrientation.OrientationLock.PORTRAIT_UP;
    ScreenOrientation.lockAsync(lock).catch(() => {
      /* orientation non pilotable sur cet appareil : on garde celle du systeme */
    });
  }, [navigating]);

  /* ------------------------------------------------------------------ */
  /* Position                                                            */
  /* ------------------------------------------------------------------ */

  // `position` est cadence a 1 Hz en navigation : il alimente les traitements (manoeuvres,
  // requetes, alertes de proximite). Le mouvement fluide de la carte, lui, passe par
  // `subscribe`, qui ne provoque aucun rendu. Voir useLiveLocation.
  /* Textes de la notification permanente affichee pendant le guidage. Android l'impose pour
   * continuer a fournir des positions ecran eteint : elle sert aussi de raccourci de retour.
   * Memorises, sinon leur identite changerait a chaque rendu et relancerait le service. */
  const serviceLabels = useMemo(
    () => ({ title: t('nav.serviceTitle'), body: t('nav.serviceBody') }),
    [t],
  );
  const { position, permissionDenied, subscribe: subscribeFix, getFix } = useLiveLocation(
    navigating,
    serviceLabels,
  );

  /**
   * LA TRACE DE LA DERNIERE MINUTE — point H du correctif v2, phase 1.
   *
   * << Condition : chaque utilisateur a depasse le segment de 10 m (preuve qu'il l'a vecu). >>
   * Cette reference garde les dernieres positions du telephone, et elle seule permet de
   * repondre a la question : ce conducteur a-t-il ROULE ici, ou bien signale-t-il de loin ?
   *
   * UNE REFERENCE ET NON UN ETAT, parce que rien a l'ecran n'en depend : la reecrire dans un
   * etat redessinerait la carte a chaque mesure GPS, soit une fois par seconde en roulant.
   * C'est la meme raison que pour `liveReportsRef`, juste en dessous.
   */
  const traceRef = useRef<PositionDatee[]>([]);
  useEffect(() => {
    if (!position) return;
    traceRef.current = ajouterPosition(traceRef.current, {
      lat: position.lat,
      lon: position.lon,
      t: Date.now(),
    });
  }, [position]);

  /** Cap au sol : utile pour un radar/barrage (sens de circulation), pas critique — on ne
   * bloque jamais l'envoi d'un signalement en son absence (GPS interieur, telephone pose). */
  const currentHeading = useCallback(() => getFix()?.heading ?? undefined, [getFix]);
  const currentSpeedMps = useCallback(() => getFix()?.speedMps ?? 0, [getFix]);
  /** Precision annoncee par le GPS : elle ouvre la tolerance de suivi d'itineraire. */
  const currentAccuracyM = useCallback(() => getFix()?.accuracyM ?? 0, [getFix]);

  const lang = (i18n.language as Language) ?? 'fr';

  /* LES ALERTES OFFICIELLES, demandees une seule fois par ouverture et seulement une fois
   * l'ecran de consentement passe — le cahier des charges du 1er novembre l'exige, et une
   * banniere par-dessus un texte qu'on est en train de lire ne serait lue ni l'une ni
   * l'autre. Elles ne reviennent jamais en cours d'utilisation. */
  const alertesOfficielles = useAlertesOfficielles(consentAccepted);

  /* ================================================================================
   * LA FENETRE DES JOURNEES DE MEMOIRE - synthese du client du 8 decembre, section B
   * ================================================================================
   *
   *   << Affichage 10 secondes a l'ouverture le jour J + bouton Continuer. >>
   *
   * UNE SEULE FOIS PAR LANCEMENT. `fenetreFermee` n'est jamais remise a false : une fois la
   * fenetre refermee - par le bouton, par le voile, ou par les dix secondes - elle ne revient
   * qu'au prochain demarrage de l'application, exactement comme le demande << a l'ouverture >>.
   * Sans cet etat, l'ecran se redessinant a chaque point GPS, elle se rouvrirait en roulant.
   *
   * LA JOURNEE SORT DE LA BANNIERE PENDANT LES DIX SECONDES, ET Y REVIENT APRES — arsanne,
   * 8 decembre au soir, apres essai sur le telephone : << la premiere image elle est bien,
   * mais la deuxieme on doit la recadrer >>. Les DEUX presentations sont voulues. La fenetre
   * annonce la journee a l'ouverture ; la carte verte la garde a portee de regard ensuite,
   * comme les neuf autres fetes. Ce qu'il fallait corriger etait le CADRAGE de la seconde,
   * pas son existence.
   *
   * On eprouve donc `alerteCommemorative` — << la fenetre est-elle encore ouverte >> — et non
   * `alerteFenetre`. Les deux ne different que par leur duree de vie, et le typecheck ne peut
   * rien en dire : les deux sont des `Alerte | null`. Les montrer ENSEMBLE, a dix centimetres
   * d'ecart, serait la seule faute ici.
   *
   * Et elle seule sort de la banniere. Un 1er novembre ou un
   * incendie serait declare, la carte de l'incendie continue de tourner sous la barre de
   * recherche : montrer la meme journee a deux endroits a dix centimetres d'ecart serait pire
   * que de ne la montrer qu'une fois. Les neuf fetes sans photo d'archive, elles, ne passent
   * jamais par la fenetre et gardent la banniere d'hier, au pixel pres. */
  const alerteFenetre = alerteAvecFenetre(alertesOfficielles);
  const [fenetreFermee, setFenetreFermee] = useState(false);
  /* `fermerFenetre` EST MEMORISEE, et ce n'est pas du confort. Le composant l'a en dependance
   * de l'effet qui tient les dix secondes ; une fonction recreee a chaque rendu relancerait
   * l'effet - donc le minuteur ET la barre d'or - a chaque point GPS, c'est-a-dire une fois
   * par seconde. La fenetre ne se fermerait jamais. */
  const fermerFenetre = useCallback(() => setFenetreFermee(true), []);
  const alerteCommemorative = fenetreFermee ? null : alerteFenetre;
  const alertesBanniere = alerteCommemorative
    ? alertesHorsFenetre(alertesOfficielles)
    : alertesOfficielles;
  const places = usePlaces();
  const [routeMode, setRouteMode] = useState<RouteMode>('auto');
  /** Le milieu de la carte regardee : une rubrique ouverte sans GPS cherche autour de lui. */
  const centreCarteRef = useRef<Position | null>(null);
  const search = usePlaceSearch(position, lang, routeMode, centreCarteRef);

  /** Lieux WIN affiches en fond de carte, sans avoir a chercher (loadPOIs en v83). Ils
   * disparaissent pendant la navigation : au volant, la carte doit montrer la route, pas la
   * liste des commerces du quartier. */
  /** La zone regardee, pour les adresses WIN : chargee a partir du zoom ou l'on montre les VIP. */
  const [zoneLieux, setZoneLieux] = useState<ZoneCarte | null>(null);
  const lieuxWin = usePoiLayer(position, zoneLieux, !navigating);
  const poiRef = useRef<GeoJSONSourceRef>(null);

  /* ------------------------------------------------------------------ */
  /* Itineraire : apercu dans la fiche du lieu, puis navigation guidee    */
  /* ------------------------------------------------------------------ */

  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  /**
   * ================================================================================
   * LA DESTINATION PORTE SA PHOTO — document « Flèches v2 », page 3
   * ================================================================================
   *
   * ELLE NE PORTAIT QUE LA POSITION ET UN PICTOGRAMME, et c'est ce qui manquait pour cette
   * page. La fiche du lieu est REFERMEE des le depart (`closeSheet` dans startNavigation) :
   * `selectedPlace` ne survit donc pas au trajet, et avec lui disparaissaient les photos. Au
   * moment d'arriver, l'application ne savait plus de quel commerce il s'agissait.
   *
   * LA PHOTO EST CHOISIE AU DEPART, UNE FOIS, et non a l'arrivee : a cinquante metres du but
   * le reseau algerien n'est pas garanti, et une requete a cet instant donnerait un panneau
   * qui apparait parfois. Choisir au depart la rend certaine — et `Image` de React Native met
   * en cache le fichier des le premier affichage.
   */
  type DestinationNav = Position & {
    emoji: string;
    /** Les photos de la communaute, la meilleure en premier : voir place/photoArrivee.ts. */
    photos?: PlacePhoto[];
    /** La premiere d'entre elles, ou `null` — le pin de la carte n'en porte qu'une. */
    photo?: PlacePhoto | null;
    /** Adresse VIP WIN : la pastille or de la carte photo. */
    vip?: boolean;
    /** Le nom du lieu, pour la legende du panneau. */
    nom?: string | null;
    /** La ville — << Cafereria · Draa El Mizan >> sur sa maquette. */
    sousTitre?: string | null;
  };
  const [navDestination, setNavDestination] = useState<DestinationNav | null>(null);
  /** Point vise par un appui long PENDANT le guidage, en attente de confirmation. */
  const [detourPoint, setDetourPoint] = useState<Position | null>(null);
  /* L'enregistrement de lieux est reserve aux contributeurs : pour les autres, l'appui long
   * hors navigation ne fait rien, et rien a l'ecran ne laisse deviner qu'il existe. */
  /* Destination d'origine, mise de cote le temps d'un detour.
   *
   * Sans elle, se derouter vers une station-service ferait perdre le trajet : il faudrait
   * rechercher sa destination finale et tout relancer. Elle est conservee jusqu'a ce que
   * l'utilisateur reprenne sa route ou arrete le guidage. */
  const [originalDestination, setOriginalDestination] = useState<(Position & { emoji: string }) | null>(null);
  const [navInitialRoute, setNavInitialRoute] = useState<Route | null>(null);
  // Vue d'ensemble / recentrer (v83: overviewBtn + navRecenterBtn) : vraie tant que la camera
  // suit la position et le cap du conducteur ; fausse des que la vue d'ensemble est ouverte, le
  // temps que "Recentrer" reprenne la main.
  const [followMode, setFollowMode] = useState(true);
  /* Cap du vehicule, lu au moment du rendu plutot que conserve dans un etat : le flux de
   * positions tourne a soixante images par seconde et en faire un etat declencherait autant de
   * rendus de tout l'ecran. Ce rendu-ci, lui, a deja lieu a chaque point GPS — `position` en est
   * un etat — et la fleche de deviation n'a pas besoin d'etre plus rapide que cela. */
  const capVehicule = getFix()?.heading ?? null;
  /** Bilan affiche a l'arrivee. */
  const [tripSummary, setTripSummary] = useState<Trip | null>(null);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [voicePanelOpen, setVoicePanelOpen] = useState(false);
  /** Champ de recherche ouvert PENDANT le guidage (bouton loupe de la colonne). */
  const [navSearchOpen, setNavSearchOpen] = useState(false);
  // Le petit menu « Nouvel itineraire / Continuer » que la loupe ouvre d'abord.
  const [navSearchMenuOpen, setNavSearchMenuOpen] = useState(false);
  /** Heure de depart et duree annoncee, retenues pour ce bilan. Une reference plutot qu'un
   * etat : ces valeurs ne changent rien a l'affichage tant que le trajet dure. */
  const tripStartRef = useRef<{ at: number; estimateS: number; distanceM: number } | null>(null);

  useEffect(() => setSelectedRouteIndex(0), [selectedPlace, routeMode]);
  useEffect(() => {
    if (navigating) setFollowMode(true);
  }, [navigating]);

  /**
   * ================================================================================
   * LA PHOTO DU LIEU A L'ARRIVEE — document « Flèches v2 », page 3
   * ================================================================================
   *
   * A VOL D'OISEAU, ET NON LE LONG DE L'ITINERAIRE, parce que sa fiche technique l'ecrit :
   * << <= 50 m de la destination finale (calcule avec distanceBetween) >>. Les deux nombres
   * divergent dans le dernier virage — le trace peut annoncer quatre-vingts metres quand on
   * est a cinquante du but — et le second est aussi le plus robuste : il ne depend ni d'un
   * recalcul en cours, ni de la projection sur le trace.
   *
   * LA DISTANCE A LA DESTINATION FINALE, ET NON A LA PROCHAINE MANOEUVRE. La seconde retombe
   * a zero a chaque virage : le panneau apparaitrait a chaque carrefour du trajet.
   */
  const distanceDestinationM =
    navigating && navDestination && position
      ? haversine(position.lat, position.lon, navDestination.lat, navDestination.lon)
      : null;
  const montrerPhotoArrivee = usePhotoArrivee({
    navigation: navigating,
    aUnePhoto: (navDestination?.photos?.length ?? 0) > 0,
    distanceM: distanceDestinationM,
  });

  /* ================================================================================
   * << ON PRECHARGE LA PHOTO A 500 M DE LA DESTINATION >>
   * ================================================================================
   *
   * SANS CE TEMPS D'AVANCE, LA CARTE S'OUVRIRAIT SUR UN CADRE GRIS. Son document l'interdit :
   * << Si la photo n'est pas chargee a 100 m, on n'affiche rien (pas de cadre vide). >> Quatre
   * cents metres separent le prechargement de l'affichage — une demi-minute a cinquante
   * kilometres par heure, largement de quoi faire descendre une image.
   *
   * UNE SEULE FOIS PAR DESTINATION, et c'est tout l'objet de `prechargeeRef` : l'effet se
   * rejoue a chaque mesure GPS, soit une fois par seconde, et sans cette memoire on
   * redemanderait la meme image cinq cents fois. L'URL sert de cle : changer de destination
   * relance le prechargement, revenir sur la meme ne le relance pas. */
  const prechargeeRef = useRef<string | null>(null);
  useEffect(() => {
    const url = navDestination?.photo?.url;
    if (!url || !navigating) return;
    if (!doitPrechargerPhoto(distanceDestinationM)) return;
    if (prechargeeRef.current === url) return;
    prechargeeRef.current = url;
    /* L'ECHEC EST AVALE EXPRES : hors ligne, `prefetch` rejette, et il n'y a rien a faire de
     * cette erreur — la carte ne s'ouvrira simplement pas, ce que son document prevoit. */
    void Image.prefetch(url).catch(() => {});
  }, [navDestination?.photo?.url, navigating, distanceDestinationM]);


  const previewDestination = !navigating && selectedPlace ? { lat: selectedPlace.lat, lon: selectedPlace.lon } : null;
  const preview = useRoutePreview(position, previewDestination, routeMode, lang);
  /* LES TROIS TRAJETS, MOINS CEUX QUI N'EN SONT PAS — point 1 du document « Trois points ».
   *
   * Le client a photographie l'ecran : trois cartes annoncant toutes << 16 min · Via RN 41 >>,
   * et trois traces poses exactement l'un sur l'autre. Valhalla avait bien renvoye deux
   * variantes, mais elles reprenaient la meme nationale a un echangeur pres — ce qui arrive
   * sans cesse en Algerie, ou une vallee n'a souvent qu'une route.
   *
   * L'ECART SE MESURE CONTRE LE TRAJET CHOISI, pas contre le premier de la liste : quand le
   * conducteur retient un alternatif, c'est LUI que les autres doivent eviter de recopier.
   * Le choisi reste donc toujours en tete, et le filtre s'applique au reste. */
  const previewRoutes = useMemo(() => {
    if (!preview.data) return [];
    const { primary, alternates } = preview.data;
    return [primary, ...ecarterDoublons(primary, alternates)];
  }, [preview.data]);

  /* L'ORDRE NE CHANGE PAS, ET C'EST VOULU. Ecarter un doublon RACCOURCIT la liste ; la
   * reordonner pour mettre le trajet choisi en tete l'aurait aussi DECALEE, et
   * `selectedRouteIndex` designe cette liste a cinq endroits — le trace vert, l'ecart de duree
   * des bulles, les trois cartes du bas et le trajet que lance << C'est parti >>. Le conducteur
   * aurait vu un itineraire en vert et demarre l'autre.
   *
   * Reste le cas ou la liste raccourcit sous un choix deja fait : le rang retenu n'existe plus,
   * et << C'est parti >> n'aurait plus rien a lancer. On revient alors au plus rapide. */
  useEffect(() => {
    if (previewRoutes.length > 0 && selectedRouteIndex >= previewRoutes.length) {
      setSelectedRouteIndex(0);
    }
  }, [previewRoutes.length, selectedRouteIndex]);

  /**
   * Routes coupees a contourner lors d'un recalcul (point 5F du client).
   *
   * Seuls les barrages et les routes inondees sont transmis : ce sont les deux signalements qui
   * EMPECHENT reellement de passer. Un bouchon, lui, se traverse — l'eviter enverrait le
   * conducteur faire vingt kilometres pour economiser cinq minutes.
   *
   * Lu au moment du recalcul plutot que surveille en continu : un signalement qui arrive
   * pendant le trajet ne doit pas, a lui seul, relancer le calcul de tout l'itineraire.
   */
  const liveReportsRef = useRef(liveReports);
  liveReportsRef.current = liveReports;

  /**
   * UN SEUL TEMOIN NE DETOURNE PERSONNE (point 12 du client, 28 octobre).
   *
   * C'est le changement le plus important de ce point. Jusqu'ici, un unique signalement
   * << route bloquee >> excluait le segment de tous les calculs : un seul appareil, parfois une
   * fausse manoeuvre, et une nationale etait coupee pour tous les conducteurs qui passaient par
   * la. Le client demande deux temoins independants pour CONFIRMER, et c'est la bonne regle —
   * le detour coute cher, et celui qu'on detourne a tort ne decouvre jamais son erreur.
   *
   * Entre-temps le signalement n'est pas perdu pour autant : il est EN ATTENTE, affiche sur la
   * carte des le premier temoin, simplement sans effet sur les itineraires.
   *
   * L'INONDATION EST PARTIE D'ICI LE 28 DECEMBRE. Elle etait evitee des le premier temoin ; le
   * document « Recalcul » demande deux temoins pour elle aussi, et << un seul signalement ne
   * declenche rien >>. C'est le serveur qui l'ecarte maintenant, de TOUS les trajets en voiture —
   * voir inondationsSurTrace dans l'API.
   */
  /* UN SEGMENT EN REOUVERTURE PROVISOIRE NE DETOURNE PLUS PERSONNE — point H, phase 2.
   *
   * << Apres 7 jours (travaux) ou 30 jours (chemin sans issue) -> segment provisoirement
   * rouvert. >> C'est la condition meme de la suite : il faut que les itineraires y repassent
   * pour que deux conducteurs l'empruntent et repondent a la question. Tant que le blocage est
   * en phase << bloque >>, rien ne change par rapport au 28 octobre.
   *
   * LE SIGNALEMENT RESTE AFFICHE SUR LA CARTE pendant la probation, et c'est voulu : le
   * conducteur voit le symbole << route barree >>, il decide, et c'est a lui qu'on demandera si
   * elle etait praticable. Le faire disparaitre d'un coup aurait donne une route rendue a la
   * circulation sans que personne l'ait verifiee. */
  /** Bouchons, accidents et inondations evites pendant ce trajet, et ceux que le conducteur a
   * choisi de traverser. Vides a la fin du guidage. */
  const zonesIncidentsRef = useRef<{ lat: number; lon: number }[]>([]);
  const incidentsIgnoresRef = useRef<Set<string>>(new Set());

  const avoidPoints = useCallback(() => {
    const retenus = liveReportsRef.current.filter(
      (r) =>
        bloqueLaRoute(r.kind) &&
        blocageEnVigueur({ temoins: r.temoins, bloqueLe: r.bloqueLe, oui: r.praticableOui }),
    );
    return {
      points: retenus.slice(0, 20).map((r) => ({ lat: r.lat, lon: r.lon })),
      blocage: retenus.some((r) => bloqueLaRoute(r.kind)),
      zones: zonesIncidentsRef.current,
    };
  }, []);

  /* ============================================================================================
   * LES ALTERNATIFS PENDANT LA NAVIGATION — point 1 du document « Trois points », decembre 2026.
   *
   *   << Pendant la navigation, le bouton de la colonne de gauche ("vue d'ensemble", icone
   *   cadre, qui dezoome pour voir tout l'itineraire) doit aussi afficher les autres trajets
   *   possibles, avec leur duree et leur distance. >>
   *
   *   << Les alternatives doivent etre valables a partir de la position actuelle : les trajets
   *   calcules au depart ne le sont plus apres quelques kilometres. A l'appui sur le bouton
   *   "vue d'ensemble", recalculer les alternatives depuis la position actuelle vers l'arrivee
   *   (une requete, quelques secondes), afficher un petit indicateur de chargement, et garder
   *   le trajet suivi tel quel. >>
   *
   * POURQUOI ON NE GARDE PAS CEUX DU DEPART. Ils ont ete calcules depuis le point de depart ;
   * trente kilometres plus loin ils commencent par un demi-tour vers une bifurcation deja
   * passee. Les afficher serait pire que de ne rien afficher : le conducteur verrait un choix
   * qui le ramene en arriere, et il ne le verrait qu'en zoomant.
   *
   * CES TRAJETS SONT CALCULES DEPUIS LA POSITION COURANTE, ce qui a une consequence heureuse :
   * leur duree et leur distance SONT deja celles qui restent. Aucune projection a faire, aucune
   * somme de troncons — la valeur affichee est celle que le serveur vient de rendre.
   * ========================================================================================== */
  const [altNav, setAltNav] = useState<Route[]>([]);
  const [altNavEnCours, setAltNavEnCours] = useState(false);
  /** RANG de l'alternatif mis en evidence par un appui, en attente de « Oui ». */
  const [altNavChoisi, setAltNavChoisi] = useState<number | null>(null);
  /** Les autres trajets du calcul de depart : ce sont eux qu'on propose en roulant. */
  const [altsDepart, setAltsDepart] = useState<Route[]>([]);
  /** Le petit bandeau « Autres trajets possibles », ouvert par le carre de gauche et par lui seul. */
  const [vueAlts, setVueAlts] = useState(false);
  const [altsFermeA, setAltsFermeA] = useState(0);
  /** L'alternatif « A verifier » dont la mise en garde est ouverte. */
  const [terreNav, setTerreNav] = useState<number | null>(null);
  /** Ce qui restait du trajet suivi a l'ouverture de la vue d'ensemble : la base du cadrage. */
  const [altNavReste, setAltNavReste] = useState<[number, number][]>([]);
  /** Hauteur reelle de la fiche du lieu, qui recouvre le bas de la carte avant le depart. */
  const [hauteurFiche, setHauteurFiche] = useState(0);
  /** Fiche reduite pour regarder les trajets : les puces de rubriques s'effacent le temps de la
   * comparaison, elles prenaient a la carte la moitie de ce que la fiche venait de rendre. */
  const [ficheReduite, setFicheReduite] = useState(false);

  const nav = useNavigationSession({
    active: navigating,
    position,
    destination: navDestination,
    mode: routeMode,
    lang,
    initialRoute: navInitialRoute,
    getSpeedMps: currentSpeedMps,
    getHeading: currentHeading,
    getAccuracyM: currentAccuracyM,
    getAvoidPoints: avoidPoints,
  });
  /* << Si une manoeuvre est annoncee dans les 30 m, la carte photo se reduit a une
   * miniature. >> `nextManeuver` absent veut dire qu'il n'y a plus de virage — et non un
   * virage a zero metre, qui retrecirait la carte pour toujours. */
  const photoArriveeReduite = carteReduiteParManoeuvre(
    nav.nextManeuver ? nav.distanceToNextManeuverM : null,
  );
  /* ================================================================================
   * << VOUS ETES ARRIVE >> DANS LA CARTE PHOTO — SA DECISION DU 14 DECEMBRE
   * ================================================================================
   *
   * LA MEME REPONSE QUE LE BANDEAU, PRISE AU MEME ENDROIT. `navigation/arrivee.ts` la donne
   * aux deux ; NavigationOverlay l'ecrivait chez lui, et une seconde copie ici aurait fini par
   * dire autre chose. La carte et le panneau doivent annoncer l'arrivee a la meme seconde,
   * puisque c'est maintenant la carte qui parle et le panneau qui se tait.
   *
   * ELLE N'EST PAS LIEE AU SEUIL DES CENT METRES : la carte s'ouvre a cent metres, la phrase
   * ne vient qu'au bout. Entre les deux, on lit la photo pour reconnaitre la facade. */
  const arriveeAtteinteCarte = arriveeAtteinte(nav.nextManeuver);

  /* ------------------------------------------------------------------ */
  /* Camera de conduite                                                  */
  /* ------------------------------------------------------------------ */

  /** Marge haute qui place le vehicule dans le bas de l'ecran : on voit la route devant
   * soi, pas derriere. Elle tient compte du bandeau d'instruction, qui occupe le haut. */
  /** Marges de la camera en navigation. Portrait : le vehicule dans le bas de l'ecran.
   * Paysage : a droite de la colonne de consignes, un peu sous le milieu. */
  const navPadding = useMemo(
    () =>
      landscape
        ? { top: Math.round(mapH * 0.22), left: navCardWidth + insets.left + spacing.sm * 2 }
        : { top: Math.round(mapH * 0.32) + insets.top, left: 0 },
    [landscape, mapH, navCardWidth, insets.top, insets.left],
  );

  /**
   * Calage de la camera sur l'itineraire (voir useSmoothCamera). Tant que la position est a
   * moins de SNAP_RADIUS_M du trace, la camera vise le point de la route le plus proche :
   * le marqueur fixe au centre est donc pose sur la ligne. Au-dela, c'est un vrai ecart —
   * sortie manquee, parking — et on montre la position telle qu'elle est.
   */
  const navRouteRef = useRef<Route | null>(null);
  navRouteRef.current = nav.route;
  const snapHintRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    snapHintRef.current = undefined;
  }, [nav.route]);

  const snapToRoute = useCallback((fix: LiveFix): SnappedPoint | null => {
    const route = navRouteRef.current;
    if (!route || route.geometry.length < 2) return null;
    const located = locateOnRoute([fix.lon, fix.lat], route.geometry, snapHintRef.current);
    snapHintRef.current = located.segmentIndex;
    const tolerance = Math.min(SNAP_RADIUS_MAX_M, Math.max(SNAP_RADIUS_MIN_M, fix.accuracyM));
    if (located.distanceM > tolerance) return null;
    const [lon, lat] = pointOnRoute(route, located);
    const i = Math.min(located.segmentIndex, route.geometry.length - 2);
    const a = route.geometry[i]!;
    const b = route.geometry[i + 1]!;
    return { lat, lon, bearing: geoBearing(a[1], a[0], b[1], b[0]) };
  }, []);

  useSmoothCamera({
    cameraRef,
    subscribe: subscribeFix,
    active: navigating && followMode,
    zoom: 17.5,
    pitch: 55,
    padding: navPadding,
    snap: snapToRoute,
  });

  /* ------------------------------------------------------------------ */
  /* Signalements : chargement initial puis mises a jour temps reel      */
  /* ------------------------------------------------------------------ */

  const { data, isLoading } = useQuery({
    // La cle est arrondie a deux decimales, soit environ un kilometre :
    // sans cela, chaque rafraichissement GPS relancerait une requete.
    queryKey: ['reports', position?.lat.toFixed(2), position?.lon.toFixed(2)],
    enabled: position !== null,
    queryFn: () =>
      api<{ items: Report[] }>('/reports/nearby', {
        query: { lat: position!.lat, lon: position!.lon, radius: NEARBY_RADIUS_M },
      }),
  });

  useEffect(() => {
    if (data?.items) setLiveReports(sansLesExpires(data.items, Date.now()));
  }, [data]);
  /* LE SERVEUR NE REND JAMAIS UN SIGNALEMENT EXPIRE, mais il peut expirer PENDANT qu'on roule : il
   * restait alors sur la carte, et s'annoncait encore, jusqu'au chargement suivant. */
  useEffect(() => {
    const m = setInterval(() => setLiveReports((l) => sansLesExpires(l, Date.now())), 30_000);
    return () => clearInterval(m);
  }, []);

  /* LES SENS INTERDITS — document de decembre 2026. Charges autour du conducteur et dans la partie
   * de carte qu'il regarde, puis tenus a jour en direct. */
  const [vueSens, setVueSens] = useState<[number, number, number, number] | null>(null);
  const { sens: sensInterdits, ajouter: ajouterSens, oter: oterSens } = useSensInterdits(position, vueSens);

  /* << QU'AUCUN CACHE NE GARDE UN ITINERAIRE CALCULE AVANT LE BLOCAGE >> — regle 1. L'apercu est
   * garde une minute : il est refait des qu'un blocage apparait, ou qu'on en leve un. */
  const cacheRequetes = useQueryClient();
  const oublierApercu = (kind: ReportKind) => {
    if (kind === 'block' || kind === 'flood') void cacheRequetes.invalidateQueries({ queryKey: ['route-preview'] });
  };

  useRealtime(position, {
    // Sans filtre, un signalement deja charge (le sien, ou recu apres une reconnexion) apparaissait
    // deux fois : deux points superposes et deux alertes vocales.
    onNew: (report) => {
      setLiveReports((current) => [report, ...current.filter((r) => r.id !== report.id)]);
      oublierApercu(report.kind);
    },
    onUpdated: (report) => {
      setLiveReports((current) => current.map((r) => (r.id === report.id ? report : r)));
      oublierApercu(report.kind);
    },
    onRemoved: (reportId) => {
      setLiveReports((current) => current.filter((r) => r.id !== reportId));
      oublierApercu('block');
    },
    onSensActif: (s) => {
      ajouterSens(s);
      oublierApercu('block');
    },
    onSensLeve: (id) => {
      oterSens(id);
      oublierApercu('block');
    },
  });

  /* Distance deja parcourue sur l'itineraire. Elle sert a mesurer ce qui reste jusqu'a un
   * signalement LE LONG DE LA ROUTE — la seule mesure qui corresponde a ce que la voix annonce
   * (<< dans 100 metres >> veut dire cent metres de conduite, pas a vol d'oiseau). */
  const avanceSurTraceM = useMemo(
    () => (nav.route && nav.progress ? traveledMeters(nav.route, nav.progress) : 0),
    [nav.route, nav.progress],
  );

  /* BOUCHON, ACCIDENT, INONDATION DEVANT — document de decembre 2026, point 1. */
  /** Autoroute ou voie rapide sous le vehicule : le perimetre y passe de trois a cinq kilometres. */
  const voieRapideRef = useRef(false);
  const incidents = useIncidentsTrajet({
    actif: navigating && routeMode === 'auto',
    position,
    destination: navDestination,
    route: nav.route,
    avanceM: avanceSurTraceM,
    tempsRestantS: nav.remaining?.durationS ?? null,
    reports: liveReports,
    lang,
    getHeading: currentHeading,
    zones: zonesIncidentsRef,
    ignores: incidentsIgnoresRef,
    surVoieRapide: () => voieRapideRef.current,
    possible: nav.recalculPossible,
    appliquer: (raison, route, enChemin) =>
      position !== null && nav.demanderRecalcul(raison, position, { pret: route, enChemin }),
  });
  /* ROUTES DE TERRE — document de decembre 2026, point 2 : on previent, on ne recalcule pas. */
  const surfaceNav = useRouteDeTerre({
    actif: navigating && routeMode === 'auto',
    route: nav.route,
    avanceM: avanceSurTraceM,
    lang,
    onAnnonce: (m) => setToast(t('surface.annonce', { distance: formatDistance(arrondi(m)) })),
  });

  /** La portion evitee, a la couleur de sa cause : orange, rouge ou bleu. Le temps du bandeau. */
  const portionEviteeGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    const a = incidents.annonce;
    if (a?.type !== 'detour') return { type: 'FeatureCollection', features: [] };
    return {
      type: 'FeatureCollection',
      features: decouper([a.ancien.geometry, a.nouveau.geometry])
        .propres(0, [1])
        .map((coordinates) => ({
          type: 'Feature' as const,
          properties: { couleur: COULEUR_AFFICHE[a.raison] },
          geometry: { type: 'LineString' as const, coordinates },
        })),
    };
  }, [incidents.annonce]);

  /**
   * POSITION DE CHAQUE SIGNALEMENT LE LONG DU TRACE, en metres depuis le depart.
   *
   * A QUOI CELA SERT — correctif du 8 novembre, point 6 : << l'icone disparait automatiquement
   * apres que le conducteur l'a depassee >>. La facon evidente de le faire serait de
   * reconstruire les donnees de la couche a chaque point GPS en y posant un drapeau
   * << depasse >>. Ce serait reenvoyer a la carte la liste entiere des signalements une fois par
   * seconde, c'est-a-dire refaire la faute qui produisait les saccades d'octobre et qu'on a
   * corrigee en passant le trace en `line-gradient`.
   *
   * On pose donc sur chaque point sa POSITION FIXE sur le trace, et c'est le FILTRE de la
   * couche — un seul nombre — qui bouge avec le vehicule.
   *
   * LE CACHE N'EST PAS UNE OPTIMISATION PREMATUREE, il repare un defaut mesure. Projeter un
   * signalement balaie toute la geometrie du trajet ; sur un Alger-Oran de huit mille points,
   * soixante signalements prennent 546 ms sur un ordinateur de bureau, donc une a trois
   * secondes sur un telephone. Et cela recommencait a chaque notification temps reel. Les
   * positions ne changeant jamais, seuls les signalements NOUVEAUX sont projetes — voir
   * majProjections.
   *
   * LA CLE DU CACHE EST L'OBJET ITINERAIRE LUI-MEME. Des positions calculees sur un autre trace
   * donneraient des distances fausses, donc des icones qui s'effacent avant d'avoir ete
   * depassees. Un nouvel itineraire est un nouvel objet : la comparaison par identite suffit, et
   * elle ne peut pas se tromper dans le sens dangereux.
   */
  const cacheProjections = useRef<{ cle: Route | null; table: TableProjection | null }>({
    cle: null,
    table: null,
  });
  const [positionsSurTrace, setPositionsSurTrace] = useState<TableProjection | null>(null);

  /**
   * LE CALCUL EST ETALE SUR PLUSIEURS TOURS, PAR LOTS DE HUIT.
   *
   * Un `useMemo` aurait tout calcule pendant le rendu, donc en bloquant l'ecran : 570 ms
   * mesurees pour soixante signalements sur un Alger-Oran, une a trois secondes sur un
   * telephone. Ce n'est pas tolerable la ou cela tombe — au depart de la navigation, et APRES
   * CHAQUE RECALCUL. Depuis le 8 novembre un virage manque en declenche un : l'ecran se figerait
   * a la seconde ou le conducteur cherche ce qu'il doit faire.
   *
   * Huit projections par tour, soit environ 70 ms de travail puis la main rendue a l'affichage.
   * Les signalements pas encore projetes restent AFFICHES — c'est le bon sens de la degradation.
   */
  useEffect(() => {
    const trace = navigating ? nav.route : null;
    if (!trace) {
      cacheProjections.current = { cle: null, table: null };
      setPositionsSurTrace(null);
      return;
    }
    /* UN NOUVEL ITINERAIRE JETTE LE CACHE. Des positions calculees sur un autre trace donneraient
     * des distances fausses, donc des icones effacees avant d'avoir ete depassees. Un nouvel
     * itineraire est un nouvel objet : la comparaison par identite suffit. */
    let base = cacheProjections.current.cle === trace ? cacheProjections.current.table : null;
    let minuteur: ReturnType<typeof setTimeout> | null = null;
    let annule = false;

    const tour = () => {
      if (annule) return;
      const { table, restants } = majProjections(trace, liveReports, base, LOT_PROJECTION);
      base = table;
      cacheProjections.current = { cle: trace, table };
      setPositionsSurTrace(table);
      // Il en reste : on rend la main a l'affichage et on reprend au tour suivant.
      if (restants > 0) minuteur = setTimeout(tour, 0);
    };
    tour();

    return () => {
      annule = true;
      if (minuteur) clearTimeout(minuteur);
    };
  }, [navigating, nav.route, liveReports]);

  /**
   * Y A-T-IL UN SIGNALEMENT RECENT A FAIRE PULSER ?
   *
   * L'anneau qui pulse demande un rendu dix fois par seconde (voir PulseSignalements). Le
   * laisser tourner en permanence userait la batterie pour rien : la plupart du temps, aucun
   * signalement des environs n'a moins de dix minutes. Le minuteur ne demarre donc que s'il y a
   * quelque chose a animer.
   *
   * CETTE VALEUR PEUT RESTER VRAIE UN PEU TROP LONGTEMPS — elle n'est recalculee que quand la
   * liste change, et l'age, lui, avance tout seul. C'est le bon sens de l'imprecision : le
   * minuteur tourne quelques minutes de trop, tandis que le FILTRE de la couche, lui, est exact
   * a la seconde et cesse d'afficher l'anneau pile a dix minutes. L'inverse — un anneau qui
   * devrait pulser et ne pulse pas — serait un defaut visible.
   */
  const aUnSignalementRecent = useMemo(
    () => liveReports.some((r) => Date.now() - (Date.parse(r.createdAt) || 0) < RECENT_MS),
    [liveReports],
  );

  /**
   * LE SIGNALEMENT A VENIR LE PLUS PROCHE, DANS LES 500 METRES — point 6 du 9 novembre.
   *
   * << Alerte dans la barre d'info (ex : 'Bouchon dans 300m') lorsqu'on est a moins de 500m. >>
   *
   * ON SE SERT DES POSITIONS DEJA CALCULEES. `positionsSurTrace` donne, pour chaque
   * signalement, sa distance depuis le depart du trajet ; la soustraction donne ce qui reste. Il
   * n'y a donc rien de nouveau a mesurer, ce qui compte ici : ce calcul tourne a chaque point
   * GPS, et une projection par signalement y coutait une seconde (voir majProjections).
   *
   * MESURE LE LONG DE LA ROUTE, et non a vol d'oiseau. C'est la seule distance qui corresponde a
   * ce que le texte annonce : << dans 300 m >> veut dire trois cents metres de conduite.
   */
  const infoSignalement = useMemo(() => {
    if (!navigating || !positionsSurTrace) return null;
    let meilleur: { report: Report; distanceM: number } | null = null;
    for (const r of liveReports) {
      const place = positionsSurTrace.get(r.id);
      if (!place) continue; // il n'est pas sur notre route
      const reste = place.distanceDepuisDepart - avanceSurTraceM;
      // Derriere nous, ou encore trop loin pour qu'on puisse en faire quelque chose.
      if (reste <= 0 || reste > BANDEAU_INFO_M) continue;
      if (meilleur === null || reste < meilleur.distanceM) meilleur = { report: r, distanceM: reste };
    }
    return meilleur;
  }, [navigating, positionsSurTrace, liveReports, avanceSurTraceM]);

  /**
   * << Un bouchon, un accident ou une inondation devient visible quand il est a moins de 3 km devant le
   * conducteur, sur son trajet (5 km sur autoroute et voie rapide) >> — document « 11 corrections », 7.1.
   *
   * UNE CHAINE, et non une liste : elle ne change qu'au moment ou l'un d'eux entre dans le perimetre,
   * et la carte n'est donc pas reconstruite a chaque position.
   */
  const horsPerimetre = useMemo(() => {
    if (!navigating || !positionsSurTrace) return '';
    const limite = avanceSurTraceM + perimetreM(voieRapideRef.current);
    return liveReports
      .filter((r) => estIncident(r.kind) && (positionsSurTrace.get(r.id)?.distanceDepuisDepart ?? 0) > limite)
      .map((r) => r.id)
      .join();
  }, [navigating, positionsSurTrace, liveReports, avanceSurTraceM]);
  const reportsVisibles = useMemo(() => {
    if (horsPerimetre === '') return liveReports;
    const loin = new Set(horsPerimetre.split(','));
    return liveReports.filter((r) => !loin.has(r.id));
  }, [liveReports, horsPerimetre]);

  /** Les signalements passent a la carte sous forme de GeoJSON. */
  const reportsGeoJson = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: reportsVisibles.map((report) => ({
        type: 'Feature',
        id: report.id,
        properties: {
          id: report.id,
          kind: report.kind,
          /* La couleur suit le THEME de la carte : variante sombre sur fond clair, claire sur
           * fond sombre. Voir la note en tete de src/map/signalisation.ts. */
          color: (SIGNALISATION[report.kind] ?? SIGNALISATION.crash)[nuit ? 'nuit' : 'jour'],
          /* LA BORDURE DIT LA CATEGORIE (C6 du 11 novembre) : rouge si la route est barree,
           * orange s'il faut ralentir, bleu pour une information, vert pour une gene. Le
           * disque, lui, garde la couleur du TYPE — voir la note de signalisation.ts. */
          bordure: bordureSignalisation(report.kind),
          /* LE NOM DE L'IMAGE DU MARQUEUR. Elle porte deja sa pastille, son anneau de
           * categorie et son emoji : la carte n'a plus rien a composer. */
          marqueur: marqueurSignalisation(report.kind),
          /* DEUX LIGNES SOUS LE MARQUEUR, comme la maquette : le nom du type, puis le badge.
           * Le client les veut « lisibles d'un coup d'oeil » en conduisant — c'est ce qui
           * permet de reconnaitre un signalement sans s'arreter dessus. */
          libelle: `${t(`report.${report.kind}`)}
${t(`report.badge_${report.kind}`)}`,
          /* DATE DE CREATION EN MILLISECONDES, pour l'anneau qui pulse (point 6 : << pulsation
           * si signalement recent >>). C'est le FILTRE de la couche qui la compare a l'heure
           * courante : un signalement cesse de pulser au bout de dix minutes sans qu'on
           * reconstruise cette liste. Voir PulseSignalements. */
          creeA: Date.parse(report.createdAt) || 0,
          /* LA POSITION SUR LE TRACE A QUITTE CETTE LISTE — point 3 du 24 novembre. Elle ne
           * servait qu'au filtre d'effacement, qui n'existe plus ; et elle y coutait cher. Elle
           * changeait a chaque releve GPS, ce qui remettait `positionsSurTrace` dans les
           * dependances de ce calcul : la liste entiere des marqueurs se reconstruisait donc
           * une fois par seconde en roulant. Elle ne se reconstruit plus que quand les
           * signalements changent vraiment. */
        },
        geometry: { type: 'Point', coordinates: [report.lon, report.lat] },
      })),
    }),
    [reportsVisibles, nuit, t],
  );

  /** Marqueur de destination : celle choisie dans la fiche du lieu, ou celle en cours
   * de navigation (la fiche est fermee des le depart, le pin doit rester affiche).
   * Porte un pictogramme de categorie plutot qu'un simple point (chantier navigation). */
  /* << Le pin de destination devient un pin avec miniature de la photo >> — et il remplace
   * l'epingle verte au lieu de s'y ajouter, sinon on verrait les deux l'une sur l'autre. La
   * condition est calculee une fois et sert aux deux endroits : ici pour vider la source
   * GeoJSON, plus bas pour poser le `Marker`. Voir components/PinPhotoDestination.tsx. */
  const pinPhoto = navigating && navDestination?.photo ? navDestination.photo : null;

  const destinationGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    if (navigating) {
      if (!navDestination || navDestination.photo) return { type: 'FeatureCollection', features: [] };
      return {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { emoji: navDestination.emoji },
            geometry: { type: 'Point', coordinates: [navDestination.lon, navDestination.lat] },
          },
        ],
      };
    }
    if (!selectedPlace) return { type: 'FeatureCollection', features: [] };
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { emoji: emojiForPlace(selectedPlace) },
          geometry: { type: 'Point', coordinates: [selectedPlace.lon, selectedPlace.lat] },
        },
      ],
    };
  }, [navigating, navDestination, selectedPlace]);

  /** Trace(s) affiches sur la carte : itineraire(s) d'apercu avant depart, puis
   * uniquement l'itineraire suivi une fois la navigation demarree. */
  /* LES ALTERNATIFS DU DEPART, tant que leur bifurcation est devant — correction 9. Prepares une fois
   * par trajet suivi ; seule la distance parcourue, ensuite, en fait disparaitre. */
  const altsPrepares = useMemo(
    () => (navigating && nav.route ? preparerAlternatifs(nav.route, altsDepart) : []),
    [navigating, nav.route, altsDepart],
  );
  /* Passe les bifurcations du depart, le carre interroge le serveur comme avant : ces trajets-la ne
   * vivent que le temps de la vue d'ensemble. */
  const altsFrais = useMemo(
    () => (navigating && !followMode && nav.route && altNav.length > 0 ? preparerAlternatifs(nav.route, altNav) : []),
    [navigating, followMode, nav.route, altNav],
  );
  const rangsDevant = encoreDevant(altsPrepares, avanceSurTraceM).map((a) => a.rang).join();
  const rangsFrais = encoreDevant(altsFrais, avanceSurTraceM).map((a) => a.rang).join();
  const altsVisibles = useMemo<Alternatif[]>(() => {
    const garder = (l: Alternatif[], rangs: string) => l.filter((a) => rangs.split(',').includes(String(a.rang)));
    return rangsDevant !== '' ? garder(altsPrepares, rangsDevant) : garder(altsFrais, rangsFrais);
  }, [altsPrepares, altsFrais, rangsDevant, rangsFrais]);
  const altChoisi = altsVisibles.find((a) => a.rang === altNavChoisi) ?? null;
  /* LE RETOUR SUR LA VOITURE REFERME LA VUE D'ENSEMBLE. Une reponse arrivee trop tard est jetee. */
  useEffect(() => {
    if (!followMode) return;
    setVueAlts(false);
    if (altNav.length > 0) setAltNav([]);
  }, [followMode, altNav]);
  /** Vrai la ou l'on compare des trajets : c'est la que valent les epaisseurs et les bulles du
   * document « Deux points ». */
  const vueChoix = navigating ? vueAlts && altsVisibles.length > 0 : previewRoutes.length > 0;

  /* CE QUI RESTE DE CARTE VISIBLE. Les traces se calent dedans, et les bulles s'y posent : les
   * deux lisent ces marges-ci, sinon une bulle serait calculee pour un cadrage qui n'a pas lieu. */
  const cadreChoix = useMemo<Cadre>(() => {
    /* Bords au-dela desquels quelque chose recouvre la carte : bandeau, fiche, boutons. */
    const haut = navigating
      ? landscape
        ? 16
        : Math.max(96, navBounds.bannerBottom)
      : insets.top + HEADER_HEIGHT + (topBlockH || HIT_SIZE) + spacing.sm;
    const bas = navigating
      ? landscape
        ? 16
        : Math.max(navBounds.bottomBarHeight, PANNEAU_CHOIX_H + insets.bottom) + spacing.sm
      : hauteurFiche + spacing.sm;
    const gauche = navigating ? (landscape ? navCardWidth + spacing.lg : 80) : spacing.sm;
    const droite = 68;
    /* Un peu d'air entre ces bords et les traces, pour qu'une bulle tienne dehors. Une fiche tres
     * haute laisserait des marges plus grandes que la carte, et `fitBounds` ne saurait rien en
     * faire : on garde toujours soixante points de trace, quitte a passer sous la recherche. */
    const air = Math.max(6, Math.min(44, (mapH - haut - bas) * 0.18));
    const bottom = bas + air;
    const top = Math.max(insets.top + spacing.md, Math.min(haut + air, mapH - bottom - 60));
    return {
      largeur: mapW,
      hauteur: mapH,
      marges: { top, bottom, left: gauche + (navigating ? spacing.sm : 40), right: droite + spacing.sm },
      zone: { minX: gauche, maxX: mapW - droite, minY: haut, maxY: mapH - bas },
    };
  }, [
    navigating,
    landscape,
    navCardWidth,
    navBounds.bannerBottom,
    navBounds.bottomBarHeight,
    insets.top,
    insets.bottom,
    topBlockH,
    hauteurFiche,
    mapW,
    mapH,
  ]);

  const tracesChoix = useMemo<[number, number][][]>(() => {
    if (!vueChoix) return [];
    if (!navigating) return previewRoutes.map((r) => r.geometry);
    return [altNavReste];
  }, [vueChoix, navigating, previewRoutes, altNavReste]);

  /* Ce que chaque trajet a en propre : le trace bleu n'est dessine que la, et les bulles s'y
   * posent. Calcule une fois a l'arrivee des trajets. */
  const decoupe = useMemo(() => decouper(tracesChoix), [tracesChoix]);
  /** Rang, dans `tracesChoix`, du trace vert : le suivi, ou celui qu'on vient de choisir. */
  const rangVert = navigating ? 0 : selectedRouteIndex;

  /* LES BULLES SONT LA DES QU'IL Y A DE LA CARTE A VOIR. Fiche ouverte en entier, il ne reste
   * rien entre la recherche et elle : une bulle y serait coincee sous la barre, illisible, comme
   * l'etiquette << 52 min 56 km >> de la capture du 26 decembre. Entre les deux, quand la place
   * est mince, elles se reduisent a la duree.
   *
   * Leur place ne depend pas du trajet choisi : une bulle qui sauterait sous le doigt au moment
   * ou l'on appuie dessus serait illisible. */
  const placement = useMemo(() => {
    const rangs = tracesChoix.map((_, i) => i);
    /* En navigation, les trajets portent leur petite pastille : voir PastilleAlternatif. */
    const visible = !navigating && cadreChoix.zone.maxY - cadreChoix.zone.minY >= CARTE_MIN_BULLES;
    return placerBulles(visible ? tracesChoix : [], rangs.map((i) => decoupe.propres(i, rangs)), cadreChoix);
  }, [navigating, tracesChoix, decoupe, cadreChoix]);
  /** Vrai quand on a dezoome bien au-dela du cadrage : les bulles se toucheraient. */
  const [vueLointaine, setVueLointaine] = useState(false);
  useEffect(() => setVueLointaine(false), [placement]);

  /** Les points blancs du trace vert, celui qui est suivi ou choisi. */
  const pointsSensGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    const vert = tracesChoix[rangVert];
    return {
      type: 'FeatureCollection',
      features: pointsDeSens(vert ?? []).map((coordinates) => ({
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'Point' as const, coordinates },
      })),
    };
  }, [tracesChoix, rangVert]);

  /** Les parties douteuses des trajets a l'ecran, et l'entree de chacune. */
  const terreGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    const trajets: { route: Route; surface: Surface | undefined }[] = navigating
      ? [
          ...(nav.route && surfaceNav ? [{ route: nav.route, surface: surfaceNav }] : []),
          ...(vueAlts ? altsVisibles.map(({ route }) => ({ route, surface: route.surface })) : []),
        ]
      : previewRoutes.map((route) => ({ route, surface: route.surface }));
    return {
      type: 'FeatureCollection',
      features: trajets.flatMap(({ route, surface }) =>
        surface?.aVerifier
          ? surface.troncons.flatMap(([debut, fin]): GeoJSON.Feature[] => {
              const points = portionDuTrace(route, debut, fin);
              if (points.length < 2) return [];
              return [
                { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: points } },
                { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: points[0]! } },
              ];
            })
          : [],
      ),
    };
  }, [navigating, nav.route, surfaceNav, vueAlts, altsVisibles, previewRoutes]);

  const routeLinesGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    if (navigating) {
      if (!nav.route) return { type: 'FeatureCollection', features: [] };
      /* CE QUI RESTE A PARCOURIR, ET RIEN D'AUTRE — 20 decembre.
       *
       * Le trace etait pose ENTIER, et la frontiere entre le parcouru et le restant se faisait
       * par la couleur, calculee le long de la ligne. Cette couleur-la est tombee : la capture
       * du client montre un ecran ou le trace n'existe plus du tout devant la fleche, parce que
       * MapLibre a refuse l'expression et retire la couche entiere, en silence.
       *
       * Decouper la geometrie rend la question sans objet. Ce qui est derriere n'est plus dans
       * la source, donc aucune couleur n'a besoin de l'effacer, et le trace se dessine en vert
       * foncé uni — ce que le client demande : << de façon continue, quel que soit l'endroit,
       * la direction que l'on prenne >>. La comete occupe seule l'arriere.
       *
       * Le cout est celui qu'on avait fui en octobre : la geometrie repart a la carte a chaque
       * point GPS. Il se mesure aujourd'hui autrement — la queue de comete, elle, est deja
       * recalculee a chaque point, et personne n'a vu de ralentissement. */
      /* LES ALTERNATIFS ONT LEUR PROPRE SOURCE (altsGeoJson) : le trace suivi n'est jamais refait pour
       * eux, et une couche fautive ne l'emporterait pas. */
      return {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { kind: 'primary', suivi: true, estompe: false },
            geometry: { type: 'LineString', coordinates: resteAParcourir(nav.route, avanceSurTraceM) },
          } as GeoJSON.Feature,
        ].filter(aDessiner),
      };
    }
    if (!previewRoutes.length) return { type: 'FeatureCollection', features: [] };
    return {
      type: 'FeatureCollection',
      features: previewRoutes.map((r, i): GeoJSON.Feature => {
        const isPrimary = i === selectedRouteIndex;
        return {
          type: 'Feature',
          /* `routeIndex` EST CE QUI REND LE TRACE CLIQUABLE : l'appui sur la carte rend la
           * feature touchee, et c'est ce rang qui dit lequel des trois trajets vient d'etre
           * choisi. Sans lui, il faudrait rapprocher une geometrie d'une liste — comparer des
           * milliers de points pour retrouver ce que la carte savait deja. */
          properties: {
            kind: isPrimary ? 'primary' : 'alt',
            routeIndex: i,
            /* Rien n'est estompe tant que le plus rapide est retenu : les alternatifs doivent
             * d'abord se voir. Ils palissent quand on en a choisi un autre. */
            estompe: !isPrimary && selectedRouteIndex !== 0,
            couleur: r.incident ? COULEUR_AFFICHE[r.incident.raison] : '',
          },
          geometry: isPrimary
            ? { type: 'LineString', coordinates: r.geometry }
            : { type: 'MultiLineString', coordinates: decoupe.propres(i, [rangVert]) },
        };
      }).filter(aDessiner),
    };
  }, [navigating, nav.route, avanceSurTraceM, previewRoutes, selectedRouteIndex, decoupe, rangVert]);

  /** Les alternatifs en navigation : ce qu'ils ont en propre, devant le conducteur. */
  const altsGeoJson = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: altsVisibles.map((a) => ({
        type: 'Feature' as const,
        properties: {
          rang: a.rang,
          douteux: a.route.surface?.aVerifier === true,
          choisi: a.rang === altNavChoisi,
          couleur: a.rang === altNavChoisi ? BLEU_CHOISI : vueAlts ? BLEU_ENSEMBLE : BLEU_DISCRET,
        },
        geometry: { type: 'MultiLineString' as const, coordinates: a.morceaux },
      })),
    }),
    [altsVisibles, altNavChoisi, vueAlts],
  );

  /**
   * Part du trajet deja parcourue, de 0 a 1 — la seule chose qui bouge pendant le guidage.
   *
   * C'est elle qui place la limite entre le gris et le vert sur le trace, et elle ne coute
   * qu'une division : la distance parcourue le long de la route est deja calculee par la
   * session de navigation, la longueur totale est le dernier element du tableau de distances
   * cumulees, prepare une seule fois a la reception de l'itineraire.
   */
  /**
   * Longueur totale du trajet, en metres.
   *
   * La queue de comete fait CENT CINQUANTE METRES depuis le document de decembre, et une
   * distance ne se convertit en `line-progress` que rapportee a cette longueur. Elle est le
   * dernier element des distances cumulees — aucun calcul, une lecture.
   */
  const longueurTrace = useMemo(() => {
    const cumul = nav.route?.cumulativeM;
    return cumul?.[cumul.length - 1] ?? 0;
  }, [nav.route]);

  const avanceFraction = useMemo(() => {
    if (!navigating || !nav.route || !nav.progress) return 0;
    const cumul = nav.route.cumulativeM;
    const total = cumul[cumul.length - 1] ?? 0;
    if (total <= 0) return 0;
    return Math.min(1, Math.max(0, traveledMeters(nav.route, nav.progress) / total));
  }, [navigating, nav.route, nav.progress]);

  /* Queue de comete amincie (point 2, decembre 2026) : 150 m derriere la fleche, recalcules a
   * chaque position — la meme que celle qui coupe le trace, pour qu'il n'y ait ni trou ni
   * chevauchement au niveau du vehicule. Vide hors guidage et en fin de navigation. */
  const queueCometeGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    if (!navigating || !nav.route) return { type: 'FeatureCollection', features: [] };
    return {
      type: 'FeatureCollection',
      features: tronconsQueue(nav.route, avanceSurTraceM).map((t) => ({
        type: 'Feature' as const,
        properties: { o: t.o, f: t.f, bout: t.bout },
        geometry: { type: 'LineString' as const, coordinates: t.points },
      })),
    };
  }, [navigating, nav.route, avanceSurTraceM]);

  /**
   * Bandes de trafic a teinter sur le trace (point 6 du client, 27 octobre).
   *
   * Chaque signalement qui ralentit — bouchon, accident, route bloquee — est projete sur
   * l'itineraire et devient une bande de trois cents metres, exprimee en fraction du trajet.
   * Ceux qui sont a plus de trente-cinq metres du trace ne nous concernent pas : une route
   * parallele a son propre bouchon.
   *
   * CE CALCUL NE SE REFAIT PAS A CHAQUE SECONDE. Il ne depend que du trace et de la liste des
   * signalements, qui ne bougent pas entre deux points GPS — alors que la projection parcourt
   * toute la geometrie, plusieurs milliers de points sur un Alger-Oran. La position du vehicule
   * n'entre volontairement pas dans les dependances.
   *
   * La mise a jour << en temps reel >> demandee vient d'elle-meme : `liveReports` change quand un
   * signalement expire ou est confirme, et ce memo se recalcule alors.
   */
  const bandesTrafic = useMemo<BandeTrafic[]>(() => {
    const route = nav.route;
    if (!navigating || !route) return [];
    const cumul = route.cumulativeM;
    const total = cumul[cumul.length - 1] ?? 0;
    if (total <= 0) return [];

    const bandes: BandeTrafic[] = [];
    for (const r of reportsVisibles) {
      const couleur = COULEUR_TRAFIC[r.kind];
      if (!couleur) continue;
      const projection = locateOnRoute([r.lon, r.lat], route.geometry);
      if (projection.distanceM > TRAFIC_SUR_LA_ROUTE_M) continue;
      const metres = traveledMeters(route, projection);
      bandes.push({
        debut: Math.max(0, (metres - DEMI_BANDE_TRAFIC_M) / total),
        fin: Math.min(1, (metres + DEMI_BANDE_TRAFIC_M) / total),
        couleur,
      });
    }
    // Triees : `degradeTrace` emet ses paliers dans l'ordre croissant, et deux bandes qui se
    // chevauchent doivent etre rencontrees de gauche a droite.
    return bandes.sort((a, b) => a.debut - b.debut);
  }, [navigating, nav.route, reportsVisibles]);

  /* LES BOUCHONS, DESSINES ET NON PLUS TEINTES — 20 decembre.
   *
   * Ils vivaient dans le degrade du trace, qui vient d'etre retire : sans ce relogement ils
   * disparaissaient avec lui. Ce sont maintenant de courtes portions posees PAR-DESSUS le vert,
   * par le meme mecanisme que la comete — celui qui, lui, s'affiche sur le telephone du client.
   * Une portion fautive ne retire plus que sa propre couleur, jamais le trace. */
  const traficGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    if (!navigating || !nav.route) return { type: 'FeatureCollection', features: [] };
    return {
      type: 'FeatureCollection',
      features: portionsTrafic(nav.route, bandesTrafic, avanceSurTraceM).map((p) => ({
        type: 'Feature' as const,
        properties: { couleur: p.couleur },
        geometry: { type: 'LineString' as const, coordinates: p.points },
      })),
    };
  }, [navigating, nav.route, bandesTrafic, avanceSurTraceM]);

  /** Longueur de la traine, ramenee a une fraction du trajet : quatre cents metres ne
   * representent pas la meme chose sur cinq kilometres et sur quatre cents. */
  const traineFraction = useMemo(() => {
    const cumul = nav.route?.cumulativeM;
    const total = cumul?.[cumul.length - 1] ?? 0;
    return total > 0 ? Math.min(1, TRAINE_M / total) : 1;
  }, [nav.route]);

  /**
   * Pastilles de duree, posees a mi-parcours de chaque trace.
   *
   * Elles etaient jusqu'ici ecrites LE LONG de la ligne (`symbol-placement: line-center`) :
   * le texte epousait la courbe de la route, se retrouvait a l'envers dans un lacet et
   * illisible des que le trace tournait — c'est ce que le client a releve. Une source de
   * POINTS distincte permet un texte toujours horizontal, comme la pastille « 12 min » de
   * Google Maps, sans rien changer au calcul des libelles eux-memes.
   */
  const routeLabelsGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    /* EN GUIDAGE, L'ETIQUETTE SE POSE AU MILIEU DE CE QUI RESTE.
     *
     * Le client dezoome en cours de route pour embrasser le trajet entier, et le trace ne
     * disait alors plus rien : il fallait revenir au cadre du bas pour savoir ou l'on en
     * etait. L'etiquette reprend les deux valeurs qui comptent a cet instant — le temps et la
     * distance qui RESTENT, jamais ceux du depart — et suit la progression.
     *
     * Elle se calculait autrefois a partir du trace deja recoupe ; celui-ci ne l'etant plus,
     * on cherche directement le point situe a mi-chemin de ce qui reste. C'est le meme endroit,
     * pour une fraction du travail. */
    /* DES QU'ON COMPARE DES TRAJETS, CE SONT LES BULLES QUI PARLENT. L'etiquette ne reste que pour
     * la vue d'ensemble d'un trajet sans alternatif, comme avant. */
    if (navigating && !vueChoix) {
      const route = nav.route;
      if (!route || !nav.remaining) return { type: 'FeatureCollection', features: [] };
      const cumul = route.cumulativeM;
      const total = cumul[cumul.length - 1] ?? 0;
      const faite = nav.progress ? traveledMeters(route, nav.progress) : 0;
      const at = pointAtDistance(route, (faite + total) / 2);
      if (!at) return { type: 'FeatureCollection', features: [] };
      return {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {
              label: `${formatDuration(nav.remaining.durationS)} · ${formatDistance(nav.remaining.distanceM)}`,
            },
            geometry: { type: 'Point', coordinates: at },
          },
        ],
      };
    }

    return { type: 'FeatureCollection', features: [] };
  }, [vueChoix, navigating, nav.route, nav.progress, nav.remaining]);

  /**
   * « Ma position ».
   *
   * Le bouton ne faisait RIEN quand la position n'etait pas encore connue — pas de
   * mouvement, pas de message, rien. Or c'est precisement le moment ou on appuie dessus :
   * au demarrage, en interieur, apres un tunnel. L'utilisateur en conclut, a juste titre,
   * que le bouton est casse.
   *
   * Trois cas, tous dits :
   *  - position connue : on y va ;
   *  - autorisation refusee : on l'explique, car aucune attente ne la resoudra ;
   *  - pas encore de point : on en demande un DANS L'INSTANT plutot que d'attendre la
   *    prochaine mesure du suivi continu, qui peut etre a trois secondes.
   */
  const recenter = useCallback(async () => {
    // Pendant le guidage, ce bouton est le « recentrer » de la colonne (point 6 du client) :
    // il rend la camera au suivi du vehicule. Un simple deplacement de camera, comme a
    // l'accueil, aurait ete aussitot contredit par le suivi — ou pire, l'aurait laisse coupe.
    if (navigating) {
      setFollowMode(true);
      return;
    }
    const known = getFix() ?? position;
    if (known) {
      cameraRef.current?.easeTo({ center: [known.lon, known.lat], zoom: 15, duration: 700 });
      return;
    }

    if (permissionDenied) {
      setToast(t('map.locationDenied'));
      return;
    }

    setToast(t('map.locating'));
    try {
      const one = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      cameraRef.current?.easeTo({
        center: [one.coords.longitude, one.coords.latitude],
        zoom: 15,
        duration: 700,
      });
    } catch {
      setToast(t('map.locationUnavailable'));
    }
  }, [position, getFix, permissionDenied, t, navigating]);

  /**
   * Demande au serveur les autres trajets possibles, DEPUIS LA POSITION COURANTE.
   *
   *   << recalculer les alternatives depuis la position actuelle vers l'arrivee (une requete,
   *   quelques secondes), afficher un petit indicateur de chargement, et garder le trajet suivi
   *   tel quel. >>
   *
   * LE TRAJET SUIVI N'EST PAS TOUCHE, et c'est la phrase la plus importante du paragraphe. Ce
   * calcul-ci ne passe donc PAS par la session de navigation : `applyRoute` remettrait a zero
   * l'index de manoeuvre, la distance parcourue et ce qui a deja ete annonce — le guidage
   * repartirait de zero au milieu du trajet, pour une vue que le conducteur ne regarde que
   * quelques secondes. Le principal rendu ici est volontairement jete : il ne sert qu'a mesurer
   * les autres.
   *
   * `alternates: 2` est ce que le document demande, et la route serveur l'accepte depuis
   * l'origine (`alternates` borne de 0 a 2 dans /routing/route) : il n'y a rien a deployer.
   *
   * L'ECHEC NE DIT RIEN. Un creux de reseau sur une route de montagne est l'ordinaire du
   * terrain ; la vue d'ensemble garde alors son seul trace, ce qu'elle faisait hier encore.
   * Une banniere d'erreur, elle, ferait croire a une panne du guidage — qui, lui, continue.
   */
  const demanderAlternatives = useCallback(async () => {
    const suivi = nav.route;
    if (!suivi || !navDestination || !position) return;
    setAltNavChoisi(null);
    setAltNavEnCours(true);
    try {
      const { primary, alternates } = await fetchRoute({
        from: { lat: position.lat, lon: position.lon },
        to: { lat: navDestination.lat, lon: navDestination.lon },
        mode: routeMode,
        narrationLanguage: lang === 'en' ? 'en-US' : 'fr-FR',
        alternates: 2,
        avecSurface: routeMode === 'auto',
        heading: currentHeading() ?? undefined,
      });
      /* LA COMPARAISON SE FAIT CONTRE CE QUI RESTE, et non contre le trajet entier : le trajet
       * suivi porte encore sa geometrie depuis le depart, tandis que les alternatifs partent
       * d'ici. Les mesurer contre le trace complet ferait passer pour « different » un
       * alternatif qui reprend la meme route — il ne partage, par construction, que la fin. */
      const reste = resteAParcourir(suivi, avanceSurTraceM);
      const vrais = ecarterDoublons(
        { ...suivi, geometry: reste, durationS: nav.remaining?.durationS ?? suivi.durationS },
        /* Le principal en fait partie depuis que le serveur range les trajets : un goudronne peut
         * etre passe devant. S'il est le trajet suivi, le filtre l'ecarte comme doublon. */
        [primary, ...alternates],
      );
      setAltNav(vrais);
    } catch {
      setAltNav([]);
    } finally {
      setAltNavEnCours(false);
    }
  }, [
    nav.route,
    nav.remaining?.durationS,
    navDestination,
    position,
    routeMode,
    lang,
    currentHeading,
    avanceSurTraceM,
  ]);

  /**
   * « OUI » : LE CHANGEMENT, UNE FOIS CONFIRME — document « 11 corrections », correction 9.
   *
   *   << Au moment du "Oui", demander un nouveau calcul depuis la position actuelle, en passant par le
   *   point de separation de l'alternatif choisi, pour que le trajet suive bien l'alternatif. Un seul
   *   calcul par appui, jamais en arriere-plan. >>
   *
   * SANS RESEAU, ou si la reponse ne suit pas l'alternatif, c'est le trace deja connu qui s'applique :
   * le conducteur a choisi, il doit avoir ce qu'il a vu.
   */
  const ouSuisJeRef = useRef({ position, avanceM: avanceSurTraceM, route: nav.route });
  ouSuisJeRef.current = { position, avanceM: avanceSurTraceM, route: nav.route };
  const prendreAlternatif = useCallback(
    async (a: Alternatif) => {
      const depart = ouSuisJeRef.current;
      if (!depart.position || !navDestination) return;
      setTerreNav(null);
      setAltNavEnCours(true);
      let nouveau: Route | null = null;
      try {
        const evitement = avoidPoints();
        const { primary } = await fetchRoute({
          from: { lat: depart.position.lat, lon: depart.position.lon },
          to: { lat: navDestination.lat, lon: navDestination.lon },
          mode: routeMode,
          narrationLanguage: lang === 'en' ? 'en-US' : 'fr-FR',
          alternates: 0,
          quick: true,
          heading: currentHeading() ?? undefined,
          prefs: useSession.getState().routePrefs,
          avoid: evitement.points,
          blocage: evitement.blocage,
          zones: evitement.zones,
          passages: a.passages,
        });
        if (suitAlternatif(primary, a)) nouveau = primary;
      } catch {
        /* Le trace deja connu fera l'affaire, juste dessous. */
      }
      setAltNavEnCours(false);
      const ici = ouSuisJeRef.current;
      if (!ici.position || ici.route !== depart.route) return;
      setAltNavChoisi(null);
      /* Le temps de repondre, la bifurcation est passee : un demi-tour ne serait pas ce qu'il a choisi. */
      if (ici.avanceM > a.separationM) {
        setToast(t('nav.altTropTard'));
        setFollowMode(true);
        return;
      }
      nav.demanderRecalcul('CHOIX_CONDUCTEUR', ici.position, {
        pret: nouveau ?? vuDIci(a, depart.route!, ici.avanceM, nav.remaining?.durationS ?? depart.route!.durationS),
        enChemin: true,
      });
      const ecart = ecartDuree(a.ecartS);
      setToast(ecart ? t('nav.altChange', { ecart }) : t('nav.altChangeMeme'));
      setAltNav([]);
      setFollowMode(true);
    },
    [nav, navDestination, routeMode, lang, currentHeading, avoidPoints, t],
  );

  /**
   * UN APPUI SUR UN ALTERNATIF, son trait, sa pastille ou sa carte. Rien ne change encore : on montre, et
   * on demande. << Trajet "A verifier" : l'appui ouvre la mise en garde existante, inchangee. >>
   */
  const suiviGoudronne = surfaceNav?.aVerifier !== true;
  const toucherAlternatif = useCallback(
    (rang: number) => {
      const a = altsVisibles.find((x) => x.rang === rang);
      if (!a || altNavEnCours) return;
      if (a.route.surface?.aVerifier && suiviGoudronne) setTerreNav(rang);
      else setAltNavChoisi(rang);
    },
    [altsVisibles, altNavEnCours, suiviGoudronne],
  );

  /**
   * Cale la camera sur un ou plusieurs traces, en entier.
   *
   *   << Cadrage : la carte se cale pour montrer tous les trajets en entier (fitBounds avec
   *   marge pour la bulle du haut et la feuille du bas). >>
   *
   * ELLE PREND UNE LISTE, et c'est tout l'interet : la vue d'ensemble s'ouvre sur le seul
   * trajet suivi — les alternatifs ne sont pas encore arrives — puis se recale sur l'ensemble
   * quand ils arrivent. Deux cadrages pour un appui, parce que la reponse du serveur n'est pas
   * instantanee et que la camera ne doit pas l'attendre.
   *
   * Les marges hautes et basses sont celles d'avant, et le document les redemande dans les
   * memes termes : la bulle du haut et le cadre du bas mangent l'ecran, et un trajet cale au
   * pixel pres disparaitrait dessous.
   */
  const cadrerTraces = useCallback(
    (traces: [number, number][][], marges?: Marges) => {
      let west = Infinity;
      let south = Infinity;
      let east = -Infinity;
      let north = -Infinity;
      for (const trace of traces) {
        for (const [lon, lat] of trace) {
          if (lon < west) west = lon;
          if (lon > east) east = lon;
          if (lat < south) south = lat;
          if (lat > north) north = lat;
        }
      }
      if (position) {
        west = Math.min(west, position.lon);
        east = Math.max(east, position.lon);
        south = Math.min(south, position.lat);
        north = Math.max(north, position.lat);
      }
      if (!Number.isFinite(west) || !Number.isFinite(south)) return;
      cameraRef.current?.fitBounds([west, south, east, north], {
        // En paysage, la colonne de consignes couvre la gauche : le trajet doit tenir a droite.
        padding: marges ?? (landscape
          ? { top: 40, bottom: 40, left: navCardWidth + 40, right: 80 }
          : { top: 120, bottom: 160, left: 60, right: 60 }),
        pitch: 0,
        /* NORD EN HAUT dans les vues de choix : les bulles sont placees pour ce cadrage-la. La vue
         * d'ensemble ordinaire, sans marges imposees, garde l'orientation qu'elle avait. */
        ...(marges ? { bearing: 0 } : {}),
        duration: 600,
      });
    },
    [position, landscape, navCardWidth],
  );

  /* LE CADRAGE SE REFAIT QUAND LES ALTERNATIFS ARRIVENT. Sans cela, un contournement qui sort
   * de la vue resterait hors champ : le conducteur verrait une ligne pale filer hors de l'ecran
   * et devrait dezoomer a la main pour savoir ou elle va. On ne recadre PAS si la camera est
   * revenue sur la voiture entre-temps — le conducteur a repris la main, et la lui arracher
   * serait pire que de mal cadrer. */
  /* UNE FOIS PAR REPONSE. `cadrerTraces` change a chaque position GPS : sans cette memoire,
   * l'effet repartait chaque seconde et arrachait la carte au doigt qui l'ecartait. */
  const cadrageFait = useRef<Alternatif[] | null>(null);
  useEffect(() => {
    if (!vueChoix || !navigating || !nav.route || cadrageFait.current === altsVisibles) return;
    cadrageFait.current = altsVisibles;
    cadrerTraces([resteAParcourir(nav.route, avanceSurTraceM), ...altsVisibles.flatMap((a) => a.morceaux)], cadreChoix.marges);
  }, [vueChoix, navigating, nav.route, altsVisibles, avanceSurTraceM, cadrerTraces, cadreChoix]);

  /* AVANT LE DEPART, LA CARTE SE CALE AUSSI — << la carte se cale pour montrer tous les trajets
   * en entier >>. Elle restait au zoom 15 sur la destination, et les traces etaient hors de
   * l'ecran. Un cadrage par destination, par mode et par hauteur de fiche : une nouvelle
   * position GPS recalcule l'apercu, et ne doit pas reprendre la carte a celui qui la deplace. */
  const cadrageApercu = useRef('');
  useEffect(() => {
    if (!selectedPlace) {
      cadrageApercu.current = '';
      return;
    }
    if (navigating || previewRoutes.length === 0 || hauteurFiche === 0) return;
    const place = [hauteurFiche, Math.round(cadreChoix.marges.top)];
    const cle = [selectedPlace.lat, selectedPlace.lon, routeMode, previewRoutes.length, ...place].join('/');
    if (cadrageApercu.current === cle) return;
    cadrageApercu.current = cle;
    cadrerTraces(previewRoutes.map((r) => r.geometry), cadreChoix.marges);
  }, [selectedPlace, navigating, previewRoutes, hauteurFiche, routeMode, cadreChoix, cadrerTraces]);

  /**
   * LE RETOUR AUTOMATIQUE SUR LA VOITURE — point 1 du document « Trois points ».
   *
   *   << Retour : un nouvel appui sur le bouton (ou apres quelques secondes sans toucher)
   *   ramene la camera sur la voiture, comme aujourd'hui. Les alternatives disparaissent. >>
   *
   * IL NE VAUT QUE POUR LES ALTERNATIFS, et c'est une limite volontaire. La carte deplacee a la
   * main, elle, reste ou le conducteur l'a mise jusqu'a ce qu'il appuie sur « Recentrer » :
   * c'est le comportement regle en novembre, et une camera qui se remettrait seule en place
   * sous le doigt rendrait la carte impossible a lire.
   *
   * LE MEME MINUTEUR REFERME « Non / Oui » : << le bandeau se ferme seul apres environ 10 secondes >>. Il
   * repart a chaque appui, et attend tant qu'une reponse est en route ou qu'une mise en garde est lue.
   */
  const choixOuvert = navigating && (altChoisi !== null || vueChoix);
  useEffect(() => {
    if (!choixOuvert || altNavEnCours || terreNav !== null) return;
    setAltsFermeA(Date.now() + RETOUR_CAMERA_MS);
    const minuteur = setTimeout(() => {
      setAltNavChoisi(null);
      if (vueAlts) setFollowMode(true);
    }, RETOUR_CAMERA_MS);
    return () => clearTimeout(minuteur);
  }, [choixOuvert, altNavChoisi, altNavEnCours, terreNav, vueAlts]);

  /** "Vue d'ensemble" pendant la navigation : dezoome et aplatit la camera pour montrer tout le
   * trajet restant, exactement comme overviewBtn en v83. */
  const showRouteOverview = useCallback(() => {
    const geometry = nav.route?.geometry;
    if (!geometry || geometry.length < 2) return;
    /* UN DEUXIEME APPUI REFERME — << un nouvel appui sur le bouton ramene la camera sur la
     * voiture, comme aujourd'hui. Les alternatives disparaissent. >> Le bouton est donc une
     * bascule, et non un aller simple vers une vue dont il faudrait ressortir par un autre
     * bouton. `followMode` dit exactement cela : vraie tant que la camera suit le conducteur,
     * fausse des que la vue d'ensemble est ouverte. */
    if (!followMode) {
      setAltNav([]);
      setAltNavChoisi(null);
      setFollowMode(true);
      return;
    }
    /* LE RECALCUL PART, LA CAMERA N'ATTEND PAS. Le dezoom doit se faire tout de suite : c'est
     * lui que le conducteur a demande en appuyant, et il le demande souvent pour une seule
     * raison — voir ou il en est. Les alternatives arrivent une ou deux secondes plus tard et
     * se posent sous un trace deja cadre. */
    setAltNavReste(resteAParcourir(nav.route!, avanceSurTraceM));
    setVueAlts(true);
    cadrageFait.current = null;
    /* Ceux du depart sont deja la tant que leur bifurcation est devant ; sinon on les demande. */
    if (rangsDevant === '') void demanderAlternatives();
    setFollowMode(false);
    cadrerTraces([geometry]);
  }, [nav.route, followMode, rangsDevant, avanceSurTraceM, demanderAlternatives, cadrerTraces]);

  /** Boutons + / - de la carte, comme sur le site. Le niveau courant est demande a la carte
   * plutot que suivi dans un etat : le zoom change aussi aux pincements, et un etat local
   * finirait par mentir. */
  const zoomBy = useCallback((delta: number) => {
    void mapRef.current?.getZoom().then((zoom) => {
      cameraRef.current?.zoomTo(Math.min(20, Math.max(2, zoom + delta)), { duration: 220 });
    });
  }, []);

  /* LE RETOUR SUR LA VOITURE EFFACE LES ALTERNATIFS, par ce bouton comme par l'autre : ils
   * n'ont de sens que dans la vue d'ensemble, et un trace estompe laisse en place sous la
   * fleche, au zoom 17, ne serait plus qu'une deuxieme route peinte a cote de la vraie. */
  const resumeFollow = useCallback(() => {
    setAltNav([]);
    setAltNavChoisi(null);
    setFollowMode(true);
  }, []);

  /** Le conducteur (ou son passager) deplace la carte a la main pendant la navigation :
   * le suivi s'interrompt, sinon la camera, repositionnee trente fois par seconde, ramenerait
   * la vue sous le doigt et la carte serait litteralement impossible a bouger. Le bouton
   * "Recentrer" apparait alors, comme apres une vue d'ensemble. */
  const onRegionWillChange = useCallback(
    (event: { nativeEvent: { userInteraction?: boolean } }) => {
      if (navigating && event.nativeEvent.userInteraction) setFollowMode(false);
    },
    [navigating],
  );

  /* ------------------------------------------------------------------ */
  /* Signalements : creation et vote                                     */
  /* ------------------------------------------------------------------ */

  const createReport = useMutation({
    mutationFn: (kind: ReportKind) =>
      api<Report>('/reports', {
        method: 'POST',
        body: {
          kind,
          lat: position!.lat,
          lon: position!.lon,
          heading: currentHeading(),
          /* LA PREUVE DU PASSAGE VOYAGE AVEC TOUS LES SIGNALEMENTS, et non seulement avec les
           * routes barrees : le serveur ne s'en sert aujourd'hui que pour compter les temoins
           * d'un blocage (point H), mais la mesure ne coute rien, et un champ qu'on n'envoie
           * qu'a certains types est un champ qu'on oublie d'envoyer le jour ou un type de plus
           * en a besoin. */
          parcourusM: metresParcourus(traceRef.current, Date.now()),
        },
      }),
    onSuccess: () => setToast(t('report.sent')),
    onError: () => setToast(t('errors.network')),
  });

  const voteReport = useMutation({
    mutationFn: ({ id, vote }: { id: string; vote: 'confirm' | 'absent' }) =>
      api<{ removed: boolean }>(`/reports/${id}/vote`, { method: 'POST', body: { vote } }),
    onSuccess: (result) => {
      setVoteMessage(result.removed ? t('report.removedThanks') : t('report.voteRecorded'));
      setTimeout(() => setVotingReport(null), 1800);
    },
    onError: (error) => {
      const alreadyVoted = error instanceof ApiError && error.status === 409;
      setVoteMessage(alreadyVoted ? t('report.alreadyVoted') : t('errors.network'));
      setTimeout(() => setVotingReport(null), 1800);
    },
  });

  const openReportMenu = useCallback(() => setReportMenuOpen(true), []);

  const submitReport = useCallback(
    (kind: ReportKind) => {
      setReportMenuOpen(false);
      if (!position) {
        setToast(t('map.locationDenied'));
        return;
      }
      createReport.mutate(kind);
    },
    [position, createReport, t],
  );

  const onReportsPress = useCallback(
    (event: { nativeEvent: { features?: GeoJSON.Feature[] } }) => {
      const feature = event.nativeEvent.features?.[0];
      const id = (feature?.properties as { id?: string } | undefined)?.id;
      const report = liveReports.find((r) => r.id === id);
      if (!report) return;
      setVoteMessage(null);
      setVotingReport(report);
    },
    [liveReports],
  );

  const closeVoteCard = useCallback(() => {
    setVotingReport(null);
    setVoteMessage(null);
  }, []);

  /**
   * Annonce vocale a l'approche d'un danger pendant la navigation, et ouverture de la carte
   * « Toujours la ? » (checkBumpApproach + showAlertConfirm en v83). Elle se referme seule au
   * bout de 6 s : au volant, on ne doit jamais avoir a fermer quoi que ce soit pour continuer.
   */
  const approachTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /**
   * LE SIGNALEMENT DONT ON S'APPROCHE N'EST PLUS RETENU DANS UN ETAT.
   *
   * Il l'etait pour alimenter la carte d'alerte, retiree le 16 novembre : un etat, un minuteur
   * de six secondes pour la refermer, et un rappel qui les tenait a jour. Tout cela ne servait
   * qu'a elle. La barre d'info, qui la remplace, se nourrit de `infoSignalement`, lequel est
   * calcule a partir des positions deja projetees sur le trace — sans rien a retenir.
   *
   * Le hook d'alerte garde son rappel `onApproach` : c'est lui qui declenche la VOIX a 150 m,
   * et il n'a plus rien a faire cote affichage.
   */

  useEffect(() => () => {
    if (approachTimerRef.current) clearTimeout(approachTimerRef.current);
  }, []);

  useApproachAlerts({
    /* ALERTE MEME SANS GUIDAGE (point 13 du client, 28 octobre). Elle etait liee a
     * `navigating` : sur un trajet connu, celui qu'on fait tous les jours, personne ne lance
     * d'itineraire — et c'est precisement la qu'on connait les dos-d'ane par coeur SAUF ceux
     * qu'un autre vient de signaler. Le test terrain du 28 octobre a montre le trou : un
     * dos-d'ane signale, repasse dans l'autre sens, aucune alerte.
     *
     * Aucun filtre de direction n'a jamais existe, ni ici ni cote serveur : un signalement est
     * un point GPS qui appartient a la ROUTE, pas a un sens de circulation. Il ne manquait que
     * de laisser l'alerte tourner hors navigation.
     *
     * COUPEE A LA RACINE quand le conducteur a repondu « OUI, desactiver » sur la carte
     * d'alerte (point 17). Couper seulement l'AFFICHAGE laisserait la voix parler dans le
     * vide — c'est precisement ce qu'il vient de demander qu'on arrete. */
    active: approachAlertsEnabled,
    position,
    reports: liveReports,
    lang,
    route: navigating ? nav.route : null,
    traveledM: avanceSurTraceM,
    /* Plus rien a afficher au passage du palier : la voix du hook suffit, et la barre d'info
     * se met a jour toute seule. Voir la note de l'etat retire, plus haut. */
    onApproach: () => {},
  });

  /**
   * ROUTE BLOQUEE OU BARRAGE CONFIRME SUR NOTRE TRAJET : recalcul silencieux.
   *
   * LE BARRAGE S'EST AJOUTE le 14 novembre : la liste des types qui bloquent vit desormais
   * dans `bloqueLaRoute` (shared/constants.ts), avec la raison de chaque inclusion.
   *
   * POURQUOI UNE SURVEILLANCE A PART. Tous les autres recalculs naissent d'un constat sur le
   * vehicule : il s'est ecarte, il a rate une sortie. Celui-ci nait d'une information venue des
   * AUTRES, pendant que le conducteur suit parfaitement son itineraire. Aucune des
   * surveillances existantes ne peut donc le voir — c'est ce que montre le test terrain du
   * 28 octobre entre Tizi Ouzou et Draa El Mizan : route barree sur l'autoroute, et la
   * navigation continuait tout droit.
   *
   * TROIS CONDITIONS, ET CHACUNE ECARTE UN FAUX DECLENCHEMENT :
   *
   *   - CONFIRME par deux temoins. Un seul signalement laisse le trajet intact ; sinon un
   *     appareil isole detournerait tout le monde.
   *   - SUR notre trace, a moins de 35 m. `projeterSurTrace` s'en charge : un blocage sur la
   *     route parallele ne nous concerne pas.
   *   - DEVANT nous. Un blocage qu'on a deja passe ne justifie aucun detour, et declencherait
   *     un recalcul en boucle a chaque mesure GPS.
   *
   * Chaque blocage ne declenche qu'UN recalcul : `blocagesTraitesRef` le retient. Sans cela, le
   * meme signalement relancerait le calcul a chaque seconde — et le nouveau trajet, qui
   * contourne deja ce blocage, le garderait pourtant dans la liste des signalements proches.
   */
  /* LE JUGEMENT EST PASSE AU SERVEUR LE 29 DECEMBRE — voir useBlocagesTrajet. Ici, on demande le
   * nouveau trajet et on dit pourquoi : << reutiliser l'ecran de nouveau trajet deja en place >>.
   * Le recalcul etait muet depuis le 11 novembre ; ce document-ci le veut visible. */
  const [barree, setBarree] = useState<'detour' | 'sans' | null>(null);
  const attenteBarreeRef = useRef<Route | null>(null);
  useBlocagesTrajet({
    actif: navigating && routeMode === 'auto',
    route: nav.route,
    avanceM: avanceSurTraceM,
    segment: nav.progress?.segmentIndex ?? 0,
    reports: liveReports,
    onCoupe: ({ blocages, sens }, route) => {
      if (!position) return false;
      const nouveaux = sens.filter((id) => !sensTraitesRef.current.has(id));
      if (blocages.length === 0 && nouveaux.length === 0) return true;
      if (!nav.recalculerPourBlocage(position)) return false;
      /* << Route barree >> se dit quand le nouveau trajet est la ; un sens interdit ne se dit jamais. */
      if (blocages.length > 0) attenteBarreeRef.current = route;
      for (const id of nouveaux) sensTraitesRef.current.add(id);
      return true;
    },
  });
  useEffect(() => {
    if (!navigating || !nav.route) {
      attenteBarreeRef.current = null;
      setBarree(null);
      return;
    }
    if (!attenteBarreeRef.current || attenteBarreeRef.current === nav.route) return;
    attenteBarreeRef.current = null;
    /* ON N'ANNONCE UN DETOUR QUE S'IL Y EN A UN. */
    setBarree(nav.route.blocageIgnore ? 'sans' : 'detour');
  }, [navigating, nav.route]);
  const fermerBarree = useCallback(() => setBarree(null), []);
  const annonceBarree = useMemo<AnnonceIncident>(
    () =>
      barree === 'sans'
        ? { type: 'info', raison: 'block', distanceM: null, sansDetour: true }
        : { type: 'barree' },
    [barree],
  );
  /* << Route barree signalee sur votre trajet. Nouveau trajet calcule. >> Sans enregistrement, le
   * kabyle et la derija se taisent. */
  const langueVoix = useSpokenLanguage(lang);
  useEffect(() => {
    if (barree === 'detour' && voiceGuidanceEnabled) speakGuidance(phraseRouteBarree(langueVoix), langueVoix, undefined, lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [barree]);

  /* ================================================================================
   * SENS INTERDIT — signaler, voir, confirmer, eviter
   * ================================================================================ */

  const [signalementSens, setSignalementSens] = useState<SignalementEnCours | null>(null);
  const [ficheSens, setFicheSens] = useState<SensInterdit | null>(null);
  const adminToken = useAdminSession((s) => s.token);

  /** << Annuler >> touche avant la reponse du serveur : on annulera des qu'on aura l'identifiant. */
  const annulerDesRecuRef = useRef(false);

  type RecuSens = NonNullable<SignalementEnCours['recu']>;
  const erreurSens = useCallback(
    (e: unknown) => {
      const cle = {
        gps_imprecis: 'sens.gpsImprecis',
        hors_route: 'sens.horsRoute',
        sens_deja_connu: 'sens.dejaConnu',
        trop_de_signalements: 'sens.trop',
      }[e instanceof ApiError ? e.code : ''];
      setToast(t(cle ?? 'errors.network'));
    },
    [t],
  );
  const envoyerSens = useMutation({
    mutationFn: (body: { mode: 'pieton' | 'voiture'; lat: number; lon: number; precision: number; cap: number }) =>
      api<RecuSens>('/signalements/sens-interdit', { method: 'POST', body }),
    /* La feuille a pu etre fermee pendant l'envoi : le signalement est parti, on ne la rouvre pas. */
    onSuccess: (recu) => {
      if (annulerDesRecuRef.current) annulerSens.mutate(recu.id);
      else setSignalementSens((s) => (s ? { ...s, recu } : s));
    },
    onError: (e) => {
      setSignalementSens(null);
      erreurSens(e);
    },
  });
  const inverserSens = useMutation({
    mutationFn: ({ id, inverse }: { id: string; inverse: boolean }) =>
      api<RecuSens>(`/signalements/sens-interdit/${id}`, { method: 'PATCH', body: { inverse } }),
    onSuccess: (recu, { inverse }) => setSignalementSens((s) => (s ? { ...s, recu, inverse } : s)),
    onError: erreurSens,
  });
  const annulerSens = useMutation({
    mutationFn: (id: string) => api(`/signalements/sens-interdit/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setSignalementSens(null);
      setToast(t('sens.annule'));
    },
    onError: () => setToast(t('errors.network')),
  });
  const repondreSens = useMutation({
    mutationFn: ({ id, toujoursLa }: { id: string; toujoursLa: boolean }) =>
      api<{ leve: boolean }>(`/sens-interdits/${id}/reponse`, { method: 'POST', body: { toujoursLa } }),
    onSuccess: ({ leve }, { id }) => {
      if (leve) oterSens(id);
      setToast(t(leve ? 'sens.leve' : 'sens.reponseMerci'));
    },
    onError: () => setToast(t('errors.network')),
  });
  const leverSens = useMutation({
    mutationFn: (id: string) => api(`/sens-interdits/${id}`, { method: 'DELETE', adminToken: adminToken ?? undefined }),
    onSuccess: (_r, id) => {
      oterSens(id);
      setToast(t('sens.leve'));
    },
    onError: () => setToast(t('errors.network')),
  });

  /** << Un seul appui pour signaler. >> La direction vient de la marche, jamais d'une question. */
  const signalerSensInterdit = () => {
    setReportMenuOpen(false);
    const fix = getFix();
    if (!position || !fix) {
      setToast(t('map.locationDenied'));
      return;
    }
    if (fix.accuracyM > PRECISION_SENS_MAX_M) {
      setToast(t('sens.gpsImprecis'));
      return;
    }
    const cap = directionSuivie({
      position: fix,
      trajet: navigating ? (nav.route?.geometry ?? null) : null,
      surTrajet: nav.progress ? { segment: nav.progress.segmentIndex, distanceM: nav.progress.distanceM } : null,
      derniersPas: traceRef.current,
      maintenant: Date.now(),
      capGps: fix.heading,
    });
    if (cap === null) {
      setToast(t('sens.avancez'));
      return;
    }
    /* A PIED OU EN VOITURE : le mode du guidage le dit ; sans guidage, la vitesse. */
    const mode = navigating ? (routeMode === 'pedestrian' ? 'pieton' : 'voiture') : fix.speedMps < 2.5 ? 'pieton' : 'voiture';
    annulerDesRecuRef.current = false;
    setSignalementSens({ mode, inverse: false, recu: null });
    envoyerSens.mutate({ mode, lat: fix.lat, lon: fix.lon, precision: fix.accuracyM, cap });
  };

  /* AUCUNE QUESTION NE S'OUVRE PLUS TOUTE SEULE — document << Notifications >>, 30 decembre.
   * << En ville, il y a beaucoup de sens interdits : une alerte a chaque fois est contraignante. >>
   * On demande << Toujours la ? >> a celui qui touche le panneau, et a personne d'autre. */
  /* Leve pendant qu'on le regarde : la fiche n'a plus d'objet. */
  useEffect(() => {
    if (ficheSens && !sensInterdits.some((s) => s.id === ficheSens.id)) setFicheSens(null);
  }, [sensInterdits, ficheSens]);

  /* LE TRAJET EN COURS Y PASSE-T-IL ENCORE ? << Voiture seulement. >> Le serveur l'evite pour tout
   * nouveau calcul ; ceci ne sert qu'a un sens interdit active PENDANT le trajet. */
  const entreesSens = useMemo(
    () =>
      navigating && routeMode === 'auto' && nav.route
        ? sensInterdits
            .map((s) => ({ id: s.id, m: entreeDansLeSensInterdit(nav.route!.geometry, s.trace) }))
            .filter((e): e is { id: string; m: number } => e.m !== null)
        : [],
    [navigating, routeMode, nav.route, sensInterdits],
  );
  /** Sens interdits deja traites pendant ce trajet : un recalcul chacun, jamais de boucle. */
  const sensTraitesRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!navigating || !nav.route) {
      sensTraitesRef.current.clear();
      return;
    }
    /* EN SILENCE — ni bandeau, ni voix : document « 11 corrections », 7.3. */
    const devant = entreesSens.find((e) => e.m > avanceSurTraceM && !sensTraitesRef.current.has(e.id));
    if (!devant || !position) return;
    /* Refuse par l'anti-boucle : la position suivante le redemandera. */
    if (nav.recalculPossible('BLOCAGE_CONFIRME') && nav.recalculerPourBlocage(position)) sensTraitesRef.current.add(devant.id);
  }, [navigating, nav.route, nav.recalculerPourBlocage, nav.recalculPossible, entreesSens, avanceSurTraceM, position]);

  /** Le panneau a l'entree interdite, et la rue orientee pour ses fleches. */
  const sensGeoJson = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: sensInterdits.flatMap((s): GeoJSON.Feature[] => [
        { type: 'Feature', properties: { id: s.id }, geometry: { type: 'LineString', coordinates: s.trace } },
        { type: 'Feature', properties: { id: s.id }, geometry: { type: 'Point', coordinates: s.trace[0]! } },
      ]),
    }),
    [sensInterdits],
  );
  const onSensPress = useCallback(
    (event: { nativeEvent: { features?: GeoJSON.Feature[] } }) => {
      const id = (event.nativeEvent.features?.[0]?.properties as { id?: string } | undefined)?.id;
      const s = sensInterdits.find((x) => x.id === id);
      if (s) setFicheSens(s);
    },
    [sensInterdits],
  );

  /** Appui sur un lieu du fond de carte : ouvre sa fiche, comme un resultat de recherche. */
  /**
   * APPUI SUR UN TRACE — point 1 du document « Trois points ».
   *
   *   << Choisir : appui sur le trace d'un alternatif (zone de toucher large, environ 30 px de
   *   chaque cote de la ligne), sur sa bulle ou sur sa carte en bas. >>
   *
   *   << Avant le depart : le choix est immediat ; "C'est parti" lance le trajet choisi. >>
   *   << En navigation : pour eviter un changement par erreur en roulant, un appui sur un
   *   alternatif le met en evidence et affiche en bas le panneau "TRAJET CHOISI". >>
   *
   * DEUX GESTES IDENTIQUES, DEUX CONSEQUENCES DIFFERENTES, et c'est le document qui le veut
   * ainsi : a l'arret on choisit, au volant on propose. Un doigt qui derape sur l'ecran a
   * cent-vingt ne doit pas changer de route.
   *
   * LES TRENTE POINTS NE SONT PAS DANS CE CODE mais dans `hitbox`, sur la source : c'est
   * MapLibre qui elargit la zone de toucher autour de la ligne.
   *
   * MAIS IL NE DIT PAS LEQUEL EST LE PLUS PROCHE, contrairement a ce qui etait ecrit ici. Il
   * rend les traces dans l'ordre du DESSIN, le vert d'abord puisqu'il est au-dessus : un doigt
   * pose sur le bleu, a vingt points du vert, touchait le vert et il ne se passait rien. << Si
   * plusieurs traces sont touches, prendre le plus proche du doigt >> — c'est fait ici.
   */
  /**
   * CHOISIR UN TRAJET AVANT LE DEPART — par sa carte, sa bulle ou son trace. << A la selection,
   * afficher l'ecran 2 >> quand il est a verifier ET qu'un trajet goudronne existe.
   */
  const [terreOuverte, setTerreOuverte] = useState(false);
  const rangGoudronne = previewRoutes.findIndex((r) => !r.surface?.aVerifier && !r.incident);
  const choisirTrajet = useCallback(
    (i: number) => {
      setSelectedRouteIndex(i);
      setTerreOuverte(previewRoutes[i]?.surface?.aVerifier === true && rangGoudronne >= 0);
    },
    [previewRoutes, rangGoudronne],
  );

  const onTracePress = useCallback(
    (event: { nativeEvent: { lngLat?: [number, number]; features?: GeoJSON.Feature[] } }) => {
      const touches = new Set<number>();
      for (const f of event.nativeEvent.features ?? []) {
        const p = f.properties as { routeIndex?: number } | null;
        if (!navigating && typeof p?.routeIndex === 'number') touches.add(p.routeIndex);
      }
      const rangs = [...touches];
      const rang =
        event.nativeEvent.lngLat && rangs.length > 1
          ? tracePlusProche(event.nativeEvent.lngLat, tracesChoix, rangs)
          : rangs[0];
      if (rang === undefined) return;
      choisirTrajet(rang);
    },
    [navigating, tracesChoix, choisirTrajet],
  );

  /* LES BULLES, UNE PAR TRAJET : la duree, l'ecart pour un alternatif, et la distance. La place
   * est calculee une fois (`placement`) ; seuls les chiffres du trajet suivi avancent. */
  const bulles = (() => {
    const chiffres = (r: { durationS: number; distanceM: number }, referenceS: number | null) => {
      const duree = formatDuration(r.durationS);
      return {
        duree,
        titre: referenceS === null ? duree : `${duree} · ${ecartCourt(r.durationS - referenceS)}`,
        distance: formatDistance(r.distanceM),
      };
    };
    if (placement.places.length === 0) return [];
    if (!navigating) {
      return previewRoutes.map((r, i) => ({
        id: `bulle-apercu-${i}`,
        /* L'ecart se compte toujours depuis le plus rapide, comme sur les cartes du bas. */
        ...chiffres(r, i === 0 ? null : previewRoutes[0]!.durationS),
        principale: i === selectedRouteIndex,
        estompee: i !== selectedRouteIndex && selectedRouteIndex !== 0,
        onPress: () => choisirTrajet(i),
      }));
    }
    return [];
  })();

  /** Un doigt entre deux alternatifs prend le plus proche, et non le premier dessine. */
  const onAltPress = useCallback(
    (event: { nativeEvent: { lngLat?: [number, number]; features?: GeoJSON.Feature[] } }) => {
      const rangs = [
        ...new Set((event.nativeEvent.features ?? []).map((f) => (f.properties as { rang?: number } | null)?.rang)),
      ].filter((r): r is number => typeof r === 'number');
      const doigt = event.nativeEvent.lngLat;
      const traces = altsVisibles.map((a) => a.morceaux.flat());
      const proche =
        doigt && rangs.length > 1
          ? tracePlusProche(doigt, traces, rangs.map((r) => altsVisibles.findIndex((a) => a.rang === r)).filter((i) => i >= 0))
          : undefined;
      const rang = proche === undefined ? rangs[0] : altsVisibles[proche]?.rang;
      if (rang !== undefined) toucherAlternatif(rang);
    },
    [altsVisibles, toucherAlternatif],
  );
  const resteS = nav.remaining?.durationS ?? 0;
  const altTerre = altsVisibles.find((a) => a.rang === terreNav) ?? null;

  const onPoiPress = useCallback(
    (event: { nativeEvent: { features?: GeoJSON.Feature[] } }) => {
      const feature = event.nativeEvent.features?.[0];
      const props = feature?.properties as { id?: string; name?: string; cluster_id?: number } | undefined;
      const geometry = feature?.geometry;
      /* UNE PASTILLE : << un appui ou un zoom les separe >>. */
      if (props?.cluster_id !== undefined && geometry?.type === 'Point') {
        const center = geometry.coordinates as [number, number];
        const ouvrir = (zoom: number) => cameraRef.current?.easeTo({ center, zoom, duration: 500 });
        poiRef.current?.getClusterExpansionZoom(props.cluster_id).then(
          (z) => ouvrir(Math.max(z, ZOOM_ADRESSES) + 0.3),
          () => ouvrir(ZOOM_GROUPE_MAX + 1),
        );
        return;
      }
      if (!props?.id || !geometry || geometry.type !== 'Point') return;
      const [lon, lat] = geometry.coordinates as [number, number];
      setSelectedPlace({
        name: props.name ?? '',
        displayName: props.name ?? '',
        lat,
        lon,
        source: 'win',
        placeId: props.id,
        distanceM: position ? haversine(position.lat, position.lon, lat, lon) : undefined,
      });
    },
    [position],
  );

  /* Un lieu WIN ouvert depuis la carte n'arrive qu'avec son nom et sa position : c'est tout ce
   * que porte le calque. Sa fiche s'ouvrait donc SANS la photo prise lors de l'ajout, ni les
   * telephones. On charge la fiche complete, puis on la fusionne — seulement si l'utilisateur
   * regarde toujours ce lieu-la quand la reponse arrive. */
  const detailsPlaceId =
    selectedPlace?.source === 'win' && selectedPlace.placeId && selectedPlace.photos === undefined
      ? selectedPlace.placeId
      : null;
  useEffect(() => {
    if (!detailsPlaceId) return;
    let cancelled = false;
    api<Place>(`/places/${detailsPlaceId}`)
      .then((p) => {
        if (cancelled) return;
        setSelectedPlace((cur) =>
          cur && cur.placeId === detailsPlaceId
            ? {
                ...cur,
                name: p.name || cur.name,
                category: p.category,
                photoUrl: p.photos[0]?.url ?? null,
                /* PASSEES TELLES QUELLES. Cette recopie perdait `id` — donc le signalement
                 * d'une photo incorrecte ne savait plus laquelle — et `position`. C'est le
                 * meme defaut que `viber` et la video juste dessous, en plus discret parce
                 * qu'il ne supprimait pas un champ : il en oubliait un. */
                photos: p.photos,
                isPartner: p.isPartner,
                phoneFixe: p.phoneFixe,
                phoneMobile: p.phoneMobile,
                whatsapp: p.whatsapp,
                /* VIBER MANQUAIT A CETTE FUSION, et personne ne s'en apercevait tant que
                 * rien ne le lisait : la fiche ouverte depuis la CARTE perdait le numero
                 * Viber que la meme fiche ouverte depuis la recherche affichait. Le
                 * formulaire de correction le lit maintenant — il aurait ouvert un champ
                 * vide, et l'enregistrement aurait efface le numero. */
                viber: p.viber,
                /* LA VIDEO ARRIVE AUSSI PAR LA CARTE — meme lecon que viber juste au-dessus :
                 * un champ oublie dans cette fusion donne la meme fiche avec et sans sa video
                 * selon qu'on l'ouvre depuis la recherche ou depuis la carte, et personne ne
                 * s'en apercoit tant que rien ne le lit. */
                videoUrl: p.videoUrl,
                email: p.email,
                promo: p.promo,
              }
            : cur,
        );
      })
      .catch(() => {
        // Fiche partielle plutot que rien : le nom, la position et l'itineraire restent utiles.
      });
    return () => {
      cancelled = true;
    };
  }, [detailsPlaceId]);

  /**
   * Appui long sur la carte — DEUX gestes differents selon l'etat du guidage.
   *
   * Hors navigation, il ouvre le formulaire d'enregistrement d'un lieu (openAddPoint en v83).
   * Pendant le guidage, ce formulaire n'a aucun sens : on ne saisit pas un nom et une photo au
   * volant, et il masquait l'instruction en cours. Le meme geste propose alors de SE DEROUTER
   * vers le point touche — ce commerce ou cette avenue que l'on vient d'apercevoir.
   *
   * C'est la logique de `triggerAddPoint` en v83, qui teste `nav-active` sur le corps du
   * document ; ici l'etat `navigating` joue le meme role.
   */
  const onMapLongPress = useCallback(
    (event: { nativeEvent: { lngLat: [number, number] } }) => {
      const [lon, lat] = event.nativeEvent.lngLat;
      if (navigating) setDetourPoint({ lat, lon });
      /* HORS NAVIGATION, L'APPUI LONG OUVRE LE PARTAGE DE POSITION (point 19 du client).
       *
       * Il ouvrait directement le formulaire d'ajout — un droit ouvert a tout le monde par une
       * decision explicite, et le seul chemin d'ajout depuis la carte. Le point 19 reclame le
       * meme geste pour partager des coordonnees.
       *
       * Plutot que de choisir, le panneau porte les deux : il repond d'abord a << ou est-ce ? >>
       * et garde l'ajout a un appui de plus. Personne ne perd son chemin, et le geste reste
       * unique. */
      else setPartagePosition({ lat, lon });
    },
    [navigating],
  );

  /** << Nouvelle destination : effacer entierement l'ancienne navigation >> — document « 11 corrections »,
   * 2.4. La session efface le trace et ses calculs ; voici ce que cet ecran en retenait. */
  const oublierTrajet = useCallback(() => {
    zonesIncidentsRef.current = [];
    incidentsIgnoresRef.current.clear();
    setAltsDepart([]);
    setAltNav([]);
    setAltNavChoisi(null);
    setTerreNav(null);
  }, []);

  /** Deviation confirmee : la destination change, l'ancienne est mise de cote. */
  const confirmDetour = useCallback(
    (nom: string | null) => {
      if (!detourPoint) return;
      // La destination d'origine n'est memorisee qu'au PREMIER detour : s'arreter deux fois en
      // chemin ne doit pas faire oublier ou l'on allait.
      setOriginalDestination((actuelle) => actuelle ?? navDestination);
      oublierTrajet();
      setNavDestination({ ...detourPoint, emoji: '📍' });
      // Pas d'itineraire pre-calcule : la session en demande un depuis l'endroit exact ou l'on
      // se trouve, comme pour un detour choisi dans la recherche.
      setNavInitialRoute(null);
      setDetourPoint(null);
      setToast(nom ? `${t('nav.detourDone')} ${nom}` : t('nav.detourDone'));
    },
    [detourPoint, navDestination, t],
  );

  /** Retour a la destination initiale, apres un detour. */
  const resumeOriginalRoute = useCallback(() => {
    if (!originalDestination) return;
    oublierTrajet();
    setNavDestination(originalDestination);
    setNavInitialRoute(null);
    setOriginalDestination(null);
  }, [originalDestination]);

  // Au demarrage du guidage vocal, et a chaque changement de langue : si le telephone n'a
  // aucune voix pour la langue de l'application, on le dit, avec l'endroit ou l'ajouter. Sinon
  // l'utilisateur entend la langue du telephone et croit que WIN ignore son choix.
  useEffect(() => {
    if (!navigating || !voiceGuidanceEnabled) return;
    let cancelled = false;
    void hasVoiceFor(lang).then((ok) => {
      if (!cancelled && ok === false) setToast(t('voice.fallbackFrench'));
    });
    return () => {
      cancelled = true;
    };
  }, [navigating, voiceGuidanceEnabled, lang, t]);

  const queryClient = useQueryClient();
  const onPlaceSaved = useCallback(() => {
    setAddPlaceCoords(null);
    /* << Rafraichir apres chaque nouvel enregistrement >> : la carte garde ses adresses cinq minutes. */
    for (const queryKey of [['poi'], ['poi-vip']]) void queryClient.invalidateQueries({ queryKey });
    setToast(t('addPlace.success'));
  }, [t, queryClient]);

  /* ------------------------------------------------------------------ */
  /* Recherche : selection d'un resultat, ouverture de la fiche du lieu   */
  /* ------------------------------------------------------------------ */

  const openPlace = useCallback(
    (raw: GeocodedResult) => {
      /* Mesuree par la route dans la liste, elle reste la meme sur la fiche. */
      const distanceM = raw.parRoute
        ? raw.distanceM
        : position
          ? haversine(position.lat, position.lon, raw.lat, raw.lon)
          : undefined;
      const place: SelectedPlace = { ...raw, distanceM };
      setSelectedPlace(place);
      setSearchFocused(false);
      setResultsOpen(false);
      search.setQuery(place.name);
      Keyboard.dismiss();
      places.addToHistory(toBookmark(place));
      cameraRef.current?.easeTo({ center: [place.lon, place.lat], zoom: 15, duration: 800 });
    },
    [position, search, places],
  );

  const openBookmark = useCallback(
    (b: Bookmark) => {
      openPlace({ name: b.name, displayName: b.addr, lat: b.lat, lon: b.lon, source: 'nominatim' });
    },
    [openPlace],
  );

  /* ------------------------------------------------------------------ */
  /* Ouverture demandee par un autre ecran (espace admin -> une remarque) */
  /* ------------------------------------------------------------------ */

  /**
   * L'espace admin renvoie ici avec le lieu vise par une remarque, pour qu'on puisse le
   * corriger sans le rechercher a la main.
   *
   * Le garde-fou n'est pas une precaution de style : les parametres de route RESTENT en place
   * apres consommation, et cet effet se declenche a chaque rendu suivant — au moindre
   * deplacement de la carte. Sans la memoire de ce qui a deja ete ouvert, la fiche se
   * reouvrirait indefiniment et la camera se recentrerait sous les doigts de l'utilisateur.
   */
  const params = useLocalSearchParams<{ lieu?: string; lat?: string; lon?: string; nom?: string }>();
  const demandeTraitee = useRef<string | null>(null);

  useEffect(() => {
    const lieu = typeof params.lieu === 'string' ? params.lieu : '';
    const lat = Number(params.lat);
    const lon = Number(params.lon);
    const signature = `${lieu}|${params.lat ?? ''}|${params.lon ?? ''}`;
    if (signature === '||' || demandeTraitee.current === signature) return;

    /* Une remarque peut porter un lieu SANS position, ou une position sans lieu. Sans l'une ni
     * l'autre il n'y a rien a montrer, et on ne touche a rien. */
    const aUnePosition = Number.isFinite(lat) && Number.isFinite(lon);
    if (!lieu && !aUnePosition) return;

    demandeTraitee.current = signature;
    const nom = typeof params.nom === 'string' && params.nom ? params.nom : t('admin.correctionNoPlace');
    openPlace({
      name: nom,
      displayName: nom,
      lat: aUnePosition ? lat : 0,
      lon: aUnePosition ? lon : 0,
      /* `source: 'win'` avec un placeId : c'est ce couple qui fait charger la fiche complete
       * et apparaitre << Gerer cette fiche >> (voir PlaceSheet, peutGerer). */
      source: lieu ? 'win' : 'nominatim',
      ...(lieu ? { placeId: lieu } : {}),
    });
  }, [params.lieu, params.lat, params.lon, params.nom, openPlace, t]);

  const closeSheet = useCallback(() => {
    setSelectedPlace(null);
    search.setQuery('');
  }, [search]);

  const startNavigation = useCallback(() => {
    if (!selectedPlace) return;
    // Guidage vers la Tunisie : reserve aux appareils qui ont debloque l'acces. Le lieu reste
    // consultable (fiche, distance, apercu) — seul le guidage est payant, comme sur le site.
    //
    // LE PAYS VIENT DE LA SOURCE, PLUS D'UN RECTANGLE. `countryFromCoords` declarait Annaba
    // tunisienne — 36,90 nord et 7,77 est tombent dans ses bornes — et reclamait donc 200 DA
    // pour un trajet qui ne quitte pas l'Algerie. El Tarf, El Kala, Souk Ahras et Tebessa
    // tombaient de meme. Voir src/pays/pays.ts.
    const chosen = previewRoutes[selectedRouteIndex] ?? null;
    if (accesTunisieRequis(selectedPlace, chosen?.geometry ?? [], tunisia.unlocked, haversine)) {
      setTnSheetOpen(true);
      return;
    }
    /* QUI PART << AVEC BOUCHON >> L'A CHOISI : on ne le detournera pas trente secondes plus tard.
     * Qui part sur le conseille garde la zone en memoire : un recalcul ne l'y ramenera pas. */
    incidentsIgnoresRef.current = new Set(chosen?.incident?.ids ?? []);
    zonesIncidentsRef.current = previewRoutes
      .filter((r) => r !== chosen && r.incident && !r.incident.ids.some((id) => incidentsIgnoresRef.current.has(id)))
      .flatMap((r) => r.incident!.zones)
      .slice(0, 8);
    /* Les autres trajets du depart restent proposes en route. Jamais celui qui passe sous l'eau. */
    setAltsDepart(previewRoutes.filter((r) => r !== chosen && r.incident?.raison !== 'flood'));
    setNavDestination(destinationNavDepuis(selectedPlace));
    setNavInitialRoute(chosen);
    // La duree ANNONCEE au depart est retenue ici, pas relue a l'arrivee : un recalcul en
    // cours de route la modifie, et comparer l'arrivee a une estimation revisee en chemin
    // ne mesurerait plus rien.
    tripStartRef.current = chosen
      ? { at: Date.now(), estimateS: chosen.durationS, distanceM: chosen.distanceM }
      : { at: Date.now(), estimateS: 0, distanceM: 0 };
    setTripSummary(null);
    void autoriserNotifications(t('nav.canalGuidage'));
    setNavigating(true);
    closeSheet();
  }, [selectedPlace, previewRoutes, selectedRouteIndex, closeSheet, tunisia.unlocked, t]);

  /* ---------------- le guidage survit a l'application ---------------- */

  /* Ecrit au depart, a chaque changement de destination, puis chaque minute ; efface a la fin. */
  const repriseLueRef = useRef(false);
  const reprisRef = useRef(false);
  useEffect(() => {
    if (!navigating || !navDestination) {
      /* Au tout premier rendu, rien n'a encore ete repris : ne pas effacer ce qu'on va lire. */
      if (repriseLueRef.current) oublierGuidage();
      return;
    }
    const noter = () => noterGuidage(navDestination, routeMode);
    if (reprisRef.current) reprisRef.current = false;
    else noter();
    return toutesLes(SIGNE_DE_VIE_MS, noter);
  }, [navigating, navDestination, routeMode]);
  useEffect(() => {
    const g = lireGuidage<DestinationNav>();
    repriseLueRef.current = true;
    if (!g) {
      oublierGuidage();
      /* Android peut avoir garde le service d'un guidage dont le processus a disparu. */
      void stopNavigationService();
      return;
    }
    /* EFFACE AVANT DE REPRENDRE, et reinscrit au bout d'une minute : si c'est ce guidage qui a fait
     * planter l'application, elle ne replantera pas a chaque ouverture. */
    oublierGuidage();
    reprisRef.current = true;
    setRouteMode(g.mode as RouteMode);
    setNavDestination(g.destination);
    /* Pas de trajet pret : la session en demande un depuis l'endroit ou l'on se trouve. */
    setNavInitialRoute(null);
    setNavigating(true);
    setToast(t('nav.reprise'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Le prochain signalement devant nous, pour la notification. */
  const signalementDevant = useMemo(() => {
    if (!navigating || !positionsSurTrace) return null;
    let proche: { kind: ReportKind; distanceM: number } | null = null;
    for (const r of liveReports) {
      const d = (positionsSurTrace.get(r.id)?.distanceDepuisDepart ?? -1) - avanceSurTraceM;
      if (d > 0 && d <= perimetreM(voieRapideRef.current) && (!proche || d < proche.distanceM)) proche = { kind: r.kind, distanceM: d };
    }
    return proche;
  }, [navigating, positionsSurTrace, liveReports, avanceSurTraceM]);
  const manoeuvre = nav.nextManeuver ?? nav.currentManeuver;
  useNotificationNav(
    navigating,
    nav.route && nav.remaining && manoeuvre
      ? texteNotification({
          fleche: maneuverArrow(manoeuvre.type),
          distanceM: nav.distanceToNextManeuverM ?? nav.remaining.distanceM,
          consigne: localizedInstruction(manoeuvre, lang),
          resteM: nav.remaining.distanceM,
          resteS: nav.remaining.durationS,
          maintenant: new Date(),
          motArrivee: t('nav.etaLong'),
          signalement: signalementDevant
            ? { texte: `${REPORT_EMOJI[signalementDevant.kind]} ${t(`report.${signalementDevant.kind}`)}`, distanceM: signalementDevant.distanceM }
            : null,
        })
      : null,
  );

  const stopNavigation = useCallback(() => {
    setAltsDepart([]);
    setTerreNav(null);
    setStepsOpen(false);
    setNavSearchOpen(false);
    setNavSearchMenuOpen(false);
    setDetourPoint(null);
    setOriginalDestination(null);
    setNavigating(false);
    setNavDestination(null);
    setNavInitialRoute(null);
    setAltNav([]);
    setAltNavChoisi(null);
    zonesIncidentsRef.current = [];
    incidentsIgnoresRef.current.clear();
    // Fin de trajet : la carte revient a plat, nord en haut. Sans cela elle reste inclinee et
    // tournee dans la derniere direction suivie, ce qui n'a plus aucun sens une fois arrete.
    cameraRef.current?.setStop({ bearing: 0, pitch: 0, duration: 400 });
    setMapBearing(0);
  }, []);

  /**
   * Quitter le guidage par la fleche du cadre du bas : meme effet que le bouton rouge « Fin »,
   * plus la fiche du lieu refermee et la recherche videe, pour retrouver reellement l'ecran de
   * depart et non la carte encore chargee de la derniere destination.
   */
  const exitNavigationToHome = useCallback(() => {
    stopNavigation();
    closeSheet();
  }, [stopNavigation, closeSheet]);

  /**
   * Arrivee : plus aucune manoeuvre devant, et moins de cinquante metres a parcourir. Les
   * deux conditions sont necessaires — un itineraire tres court n'a qu'une manoeuvre, et
   * conclure sur ce seul critere ferait afficher le bilan au moment du depart.
   */
  useEffect(() => {
    if (!navigating || !nav.route) return;
    if (nav.nextManeuver) return;
    const remainingM = nav.remaining?.distanceM ?? Infinity;
    if (remainingM > ARRIVAL_RADIUS_M) return;

    const start = tripStartRef.current;
    setTripSummary({
      distanceM: start?.distanceM || nav.route.distanceM,
      durationS: start ? Math.round((Date.now() - start.at) / 1000) : 0,
      estimateS: start?.estimateS ?? 0,
    });
    tripStartRef.current = null;
    stopNavigation();
  }, [navigating, nav.route, nav.nextManeuver, nav.remaining, stopNavigation]);

  // Decouple de la longueur du texte : sans ca, choisir un resultat remplit la
  // barre avec son nom (pour l'afficher), ce qui rouvrirait aussitot la liste.
  const [resultsOpen, setResultsOpen] = useState(false);
  const showBookmarks = searchFocused && search.query.trim().length < 2;
  const resultsVisible = resultsOpen && (showBookmarks || search.query.trim().length >= 2);

  /** Referme le panneau de recherche (recents, favoris ou resultats) et le clavier. La saisie,
   * elle, est conservee : toucher de nouveau la barre rouvre les memes resultats. */
  const closeSearchPanel = useCallback(() => {
    setSearchFocused(false);
    setResultsOpen(false);
    Keyboard.dismiss();
  }, []);

  // Clavier ferme (touche retour d'Android) alors que rien n'a ete tape : les recents n'ont plus
  // de raison de rester affiches, ils masquaient la carte sans que rien ne permette de les
  // fermer. Avec une vraie recherche en cours, la liste reste : l'utilisateur la parcourt.
  const queryIsEmptyRef = useRef(true);
  queryIsEmptyRef.current = search.query.trim().length < 2;
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidHide', () => {
      if (queryIsEmptyRef.current) {
        setSearchFocused(false);
        setResultsOpen(false);
      }
    });
    return () => sub.remove();
  }, []);

  /* ------------------------------------------------------------------ */
  /* SOS : raccourcis depanneuse/mecanicien, partage de position         */
  /* ------------------------------------------------------------------ */

  const runCategoryShortcut = useCallback(
    (dataQ: string, label: string) => {
      setSosOpen(false);
      search.searchCategory(dataQ, label);
      setSearchFocused(false);
      setResultsOpen(true);
    },
    [search],
  );

  /* ------------------------------------------------------------------ */
  /* Bascule Algerie / Tunisie (bouton drapeau, chantier #20 position 9) */
  /* ------------------------------------------------------------------ */

  const [mapCountry, setMapCountry] = useState<CountryView>('DZ');

  /* ------------------------------------------------------------------ */
  /* Boussole : remise du nord en haut                                   */
  /* ------------------------------------------------------------------ */

  /** Orientation courante de la carte, en degres. La carte se tourne a deux doigts
   * (`touchRotate`), et il n'existait aucun moyen de revenir au nord — une carte restee de
   * travers est desorientante, et l'utilisateur ne sait pas forcement ce qu'il a fait. */
  const [mapBearing, setMapBearing] = useState(0);

  const onRegionDidChange = useCallback(
    (event: { nativeEvent: { bearing?: number; zoom?: number; bounds?: [number, number, number, number] } }) => {
      /* DEZOOMER REDUIT LES BULLES : << en vue tres lointaine, n'afficher que la duree >>. Un
       * niveau et demi de recul divise les distances a l'ecran par trois. `vueChoix` est fausse
       * en conduite suivie : la camera image par image ne passe donc jamais ici. */
      const zoom = event.nativeEvent.zoom;
      if (vueChoix && zoom !== undefined) setVueLointaine(zoom < placement.zoom - 1.5);
      // Pendant la navigation, la camera est posee trente fois par seconde par
      // useSmoothCamera : chacun de ces deplacements declenche cet evenement. Y repondre par
      // un changement d'etat re-rendrait tout l'ecran trente fois par seconde et annulerait
      // exactement le travail de fluidite. La boussole n'est de toute facon pas affichee alors.
      if (navigating) return;
      /* La zone regardee, pour ses sens interdits. Arrondie au centieme de degre vers l'exterieur :
       * un petit glissement ne change pas la cle, donc pas de nouvelle requete. */
      const b = event.nativeEvent.bounds;
      if (b) centreCarteRef.current = { lat: (b[1] + b[3]) / 2, lon: (b[0] + b[2]) / 2 };
      if (b && zoom !== undefined) {
        const [o, s, e, n] = [Math.floor(b[0] * 100), Math.floor(b[1] * 100), Math.ceil(b[2] * 100), Math.ceil(b[3] * 100)];
        const z: [number, number, number, number] = [o / 100, s / 100, e / 100, n / 100];
        if (zoom >= 12) setVueSens((p) => (p && p.every((v, i) => v === z[i]) ? p : z));
        /* Un demi-zoom d'avance : les symboles sont la quand on arrive. */
        if (zoom >= ZOOM_VIP - 0.5) {
          const proche = zoom >= ZOOM_ADRESSES - 0.5;
          setZoneLieux((p) => (p && p.proche === proche && p.bbox.every((v, i) => v === z[i]) ? p : { bbox: z, proche }));
        }
      }
      const bearing = event.nativeEvent.bearing ?? 0;
      // On ne re-rend que si l'orientation a REELLEMENT change : une carte immobile emet
      // encore des evenements (fin d'inertie, ajustements du moteur natif).
      setMapBearing((previous) => (Math.abs(previous - bearing) < 0.5 ? previous : bearing));
    },
    [navigating, vueChoix, placement],
  );

  const resetNorth = useCallback(() => {
    cameraRef.current?.setStop({ bearing: 0, pitch: 0, duration: 350 });
    setMapBearing(0);
  }, []);

  /** Au-dela, la carte est visiblement de travers. En dessous, afficher la boussole serait
   * du bruit : une rotation d'un degre ne se voit pas. */
  const mapRotated = Math.abs(((mapBearing + 540) % 360) - 180) > 2;

  const toggleCountryView = useCallback(() => {
    // Algerie -> Tunisie -> France -> Algerie.
    let next: CountryView = mapCountry === 'DZ' ? 'TN' : mapCountry === 'TN' ? 'FR' : 'DZ';
    // Tunisie non debloquee : le premier appui presente le panneau de paiement ; le suivant
    // passe a la France. Sans cette seconde etape, un client qui ne paie pas resterait bloque
    // sur l'Algerie, sans jamais pouvoir atteindre la France.
    if (next === 'TN' && !tunisia.unlocked) {
      if (!tnPromptedRef.current) {
        tnPromptedRef.current = true;
        setTnSheetOpen(true);
        return;
      }
      next = 'FR';
    }
    if (next === 'DZ') tnPromptedRef.current = false;
    const view = COUNTRY_VIEWS[next];
    setMapCountry(next);
    // Vue d'ensemble du pays vise : la Tunisie est desormais routable au meme titre que
    // l'Algerie (graphe Valhalla reconstruit avec les deux jeux de donnees).
    cameraRef.current?.flyTo({ center: view.center, zoom: view.zoom, duration: 1200 });
  }, [mapCountry, tunisia.unlocked]);

  const sharePosition = useCallback(() => {
    setSosOpen(false);
    if (!position) {
      setToast(t('sos.positionUnavailable'));
      return;
    }
    const lat = position.lat.toFixed(5);
    const lon = position.lon.toFixed(5);
    const label = t('sos.shareTitle');
    const url = `https://win-app.dz/?lat=${lat}&lon=${lon}&nom=${encodeURIComponent(label)}`;
    void Share.share({ message: `${label} — ${t('sos.shareIntro')} ${url}`, url });
  }, [position, t]);

  /* ------------------------------------------------------------------ */
  /* Dictee vocale de la barre de recherche (micBtn en v83)              */
  /* ------------------------------------------------------------------ */

  const voice = useVoiceSearch({
    lang,
    /* LA LISTE SE CONSTRUIT PENDANT QU'ON PARLE, ELLE N'ATTEND PAS LA FIN DE LA PHRASE.
     *
     * La recherche partait deja sur chaque bout de phrase entendu — mais le panneau de
     * resultats, lui, ne s'ouvrait qu'au relachement du micro. L'utilisateur parlait donc
     * devant un ecran vide, puis attendait encore une fois sa phrase terminee, alors que la
     * reponse etait souvent deja arrivee. Il voit desormais la liste se remplir a mesure, et
     * au moment ou il relache, elle est la. C'est la latence RESSENTIE que demande le client,
     * et c'est la seule qu'il puisse constater. */
    onPartial: (text) => {
      search.setQuery(text);
      setResultsOpen(true);
    },
    onFinal: (text) => {
      search.setQuery(text);
      setSearchFocused(false);
      setResultsOpen(true);
    },
    onUnavailable: () => setToast(t('map.micUnavailable')),
  });

  /* ------------------------------------------------------------------ */
  /* Assistant vocal a commandes (assistBtn en v83)                      */
  /* ------------------------------------------------------------------ */

  /** Reponse a « combien de temps reste-t-il ? ». Elle part de `nav.remaining`, c'est-a-dire
   * de ce que le conducteur LIT deja dans le cadre du bas : jamais un second calcul, qui
   * pourrait diverger de l'affichage (meme regle qu'en v83). */
  const assistantEta = useCallback(() => {
    if (!navigating || !nav.remaining) return t('assistant.noNavigation');
    const arrival = new Date(Date.now() + nav.remaining.durationS * 1000);
    return t('assistant.etaAnswer', {
      duration: durationInWords(nav.remaining.durationS, lang),
      clock: formatClock24(arrival),
    });
  }, [navigating, nav.remaining, t, lang]);

  const assistant = useAssistant({
    lang,
    onCategory: (categoryKey, label) => {
      search.searchCategory(categoryKey, label);
      setSearchFocused(false);
      setResultsOpen(true);
    },
    onSearchText: (text) => {
      search.setQuery(text);
      setSearchFocused(false);
      setResultsOpen(true);
    },
    onStopNavigation: stopNavigation,
    onLocate: () => void recenter(),
    etaAnswer: assistantEta,
    onUnavailable: () => setToast(t('map.micUnavailable')),
  });

  /** Choix d'un resultat SANS quitter le guidage : la destination change, l'itineraire est
   * recalcule depuis la position actuelle, et le trajet reprend. C'est le detour de v83
   * (showDetourSheet) : couper la navigation pour chercher une station-service, puis tout
   * relancer a la main, etait le geste le plus penible de l'application. */
  const takeDetour = useCallback(
    (raw: GeocodedResult) => {
      /* LE DETOUR PORTE SA PHOTO LUI AUSSI : une station-service choisie en route est une
       * destination comme une autre, et sa page 3 ecrit << Fonctionne pour TOUTES les
       * adresses >>. */
      oublierTrajet();
      setNavDestination(destinationNavDepuis(raw));
      // Pas d'itineraire pre-calcule : la session en demande un nouveau depuis l'endroit
      // exact ou l'on se trouve.
      setNavInitialRoute(null);
      setResultsOpen(false);
      setNavSearchOpen(false);
      search.setQuery('');
      Keyboard.dismiss();
      places.addToHistory({ name: raw.name, addr: raw.displayName, lat: raw.lat, lon: raw.lon });
    },
    [search, places],
  );

  /* ------------------------------------------------------------------ */

  /* Limite reglementaire du troncon en cours, lue sous le vehicule. En suivi, le vehicule est
   * au point focal de la camera ; carte deplacee a la main, on lit sous le centre de l'ecran. */
  /* TROIS VALEURS D'UNE SEULE LECTURE DE LA CARTE — correctif Fleches. La pastille rouge
   * n'affiche que la premiere ; les deux autres disent aux fleches a quelle distance
   * clignoter. Les calculer ailleurs aurait voulu dire interroger la carte deux fois. */
  const {
    limiteKmh: speedLimit,
    limiteTagueeKmh,
    agglomeration,
    classeRoute,
  } = useSpeedLimit({
    active: navigating,
    mapRef,
    here: position,
    vehiclePoint: useCallback(
      (): [number, number] =>
        followMode
          ? [(mapW + navPadding.left) / 2, (mapH + navPadding.top) / 2]
          : [mapW / 2, mapH / 2],
      [followMode, mapW, mapH, navPadding.left, navPadding.top],
    ),
  });

  voieRapideRef.current = classeRoute === 'motorway' || classeRoute === 'trunk';

  /* `routeAnchorId` : couche sous laquelle l'itineraire se glisse, pour que les panneaux et les
   * numeros de route (A1, RN5, nom de wilaya) restent lisibles PAR-DESSUS le trace — point 3 du
   * client, « critique sur autoroutes algeriennes ». Voir useMapStyle : elle est trouvee en
   * lisant le style, les deux fonds d'OpenFreeMap n'ayant pas les memes noms de couches. */
  const { mapStyle, routeAnchorId } = useMapStyle(scheme === 'dark' ? MAP_STYLES.night : MAP_STYLES.day);

  /* LE MODE HORS LIGNE AUTOMATIQUE — point I du correctif v2 : << 0 bouton, 0 action
   * utilisateur >>. Cette ligne est tout ce que l'ecran en sait. Le crochet ne rend rien,
   * n'affiche rien, et ne fait quelque chose que si le telephone se trouve en Wi-Fi et que le
   * pays n'est pas deja dans sa base.
   *
   * C'EST LE STYLE DE JOUR QUI EST PASSE, MEME LA NUIT, ET C'EST VOULU : les deux fonds
   * d'OpenFreeMap partagent la meme source de tuiles, donc un seul paquet sert aux deux. Passer
   * le style courant ferait croire a deux paquets a telecharger a celui qui change de theme. */
  useTuilesHorsLigne(MAP_STYLES.day);

  /* Colonne des dix boutons. Elle etait ecrite dans la branche « accueil » du rendu, donc
   * absente pendant le guidage — le client a constate qu'il ne restait que le bouton du son.
   * Elle est desormais rendue dans les deux etats, et elle retrecit pendant le trajet pour
   * laisser la place au bandeau de consigne et au cadre du bas (comme ajusterColonneFab en v86). */
  // Ordre EXACT donne par le client (chantier #20), repris de la colonne de v83, de haut en
  // bas : assistant vocal, SOS, partager, mode nuit, signalement, voix du guidage, ma
  // position, profil, drapeau, Qibla.
  const fabColumn = (
      <View
        style={[
          styles.column,
          navigating
            ? { bottom: navColumnBottom, gap: navFabGap }
            : { bottom: insets.bottom + spacing.xl, gap: baseFabGap },
        ]}
      >
        {isLoading ? <ActivityIndicator color={colors.accent} /> : null}

        {/* Assistant vocal : « pharmacie de garde », « combien de temps pour arriver »,
            « emmene-moi a Blida ». Distinct du micro de la barre de recherche, qui ne fait
            que dicter du texte — ici l'application comprend et agit. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('assistant.title')}
          onPress={() => void assistant.start()}
          style={({ pressed }) => [
            styles.fab,
            { width: fabSize, height: fabSize, borderRadius: fabSize / 2 },
            {
              backgroundColor: assistant.listening ? colors.accent : colors.surface,
              borderColor: colors.goldDeep,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Text style={[styles.fabGlyph, { fontSize: 20 }]}>🎙️</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('sos.title')}
          onPress={() => setSosOpen(true)}
          style={({ pressed }) => [
            styles.fab,
            { width: fabSize, height: fabSize, borderRadius: fabSize / 2 },
            { backgroundColor: colors.danger, borderColor: colors.danger, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Text style={styles.sosGlyph}>SOS</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('map.share')}
          onPress={sharePosition}
          style={({ pressed }) => [
            styles.fab,
            { width: fabSize, height: fabSize, borderRadius: fabSize / 2 },
            { backgroundColor: colors.surface, borderColor: colors.goldDeep, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text style={[styles.fabGlyph, { color: colors.accent, fontSize: 20 }]}>🔗</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('map.nightMode')}
          onPress={toggleNightMode}
          style={({ pressed }) => [
            styles.fab,
            { width: fabSize, height: fabSize, borderRadius: fabSize / 2 },
            { backgroundColor: colors.surface, borderColor: colors.goldDeep, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          {/* Lune sur fond clair, soleil sur fond sombre — c'est-a-dire le pictogramme de ce
              vers quoi on bascule, exactement comme `iconMoon`/`iconSun` en v83. */}
          <Text style={[styles.fabGlyph, { color: colors.accent, fontSize: 20 }]}>{/* L'icone montre le mode ACTUEL — soleil le jour, lune la nuit — et non celui vers
              lequel on bascule : l'inverse etait lu comme une erreur. */}
          {scheme === 'dark' ? '🌙' : '☀️'}</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('report.add')}
          onPress={openReportMenu}
          style={({ pressed }) => [
            styles.fab,
            styles.fabPrimary,
            { width: fabPrimarySize, height: fabPrimarySize, borderRadius: fabPrimarySize / 2 },
            // Rouge, comme `#alertBtn` en v83 (background:#c8102e) : c'est le seul bouton
            // d'alerte de la colonne, il ne doit pas se confondre avec le vert de l'interface.
            { backgroundColor: colors.danger, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Text style={[styles.fabGlyph, { color: '#fff' }]}>⚠</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('map.voiceGuidance')}
          accessibilityHint={t('voice.title')}
          onPress={toggleVoiceGuidance}
          onLongPress={() => setVoicePanelOpen(true)}
          style={({ pressed }) => [
            styles.fab,
            { width: fabSize, height: fabSize, borderRadius: fabSize / 2 },
            { backgroundColor: colors.surface, borderColor: colors.goldDeep, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text style={[styles.fabGlyph, { color: colors.accent, fontSize: 20 }]}>{voiceGuidanceEnabled ? '🔊' : '🔇'}</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('map.locateMe')}
          onPress={() => void recenter()}
          style={({ pressed }) => [
            styles.fab,
            { width: fabSize, height: fabSize, borderRadius: fabSize / 2 },
            {
              backgroundColor: colors.surface,
              borderColor: colors.goldDeep,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <LocateIcon size={22} color={colors.accent} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.title')}
          onPress={() => setProfileOpen(true)}
          style={({ pressed }) => [
            styles.fab,
            { width: fabSize, height: fabSize, borderRadius: fabSize / 2 },
            { backgroundColor: colors.surface, borderColor: colors.goldDeep, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text style={[styles.fabGlyph, { fontSize: 18 }]}>👤</Text>
        </Pressable>

        {/* Le drapeau montre le pays AFFICHE a l'ecran, comme le bouton jour/nuit montre le mode
            actuel. Il montrait le pays suivant : sur la carte de Tunisie on voyait 🇫🇷, ce qui
            se lisait comme une erreur. Un appui passe au pays suivant : Algerie -> Tunisie ->
            France -> Algerie. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={mapCountry === 'DZ' ? t('map.viewTunisia') : mapCountry === 'TN' ? t('map.viewFrance') : t('map.viewAlgeria')}
          onPress={toggleCountryView}
          style={({ pressed }) => [
            styles.fab,
            { width: fabSize, height: fabSize, borderRadius: fabSize / 2 },
            { backgroundColor: colors.surface, borderColor: colors.goldDeep, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text style={[styles.fabGlyph, { fontSize: 20 }]}>{mapCountry === 'DZ' ? '🇩🇿' : mapCountry === 'TN' ? '🇹🇳' : '🇫🇷'}</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('qibla.title')}
          onPress={() => setQiblaOpen(true)}
          style={({ pressed }) => [
            styles.fab,
            { width: fabSize, height: fabSize, borderRadius: fabSize / 2 },
            { backgroundColor: colors.surface, borderColor: colors.goldDeep, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          {/* Libelle texte « Qibla », comme `.qibla-lbl` en v83 — pas d'emoji Kaaba : le site
              affiche le mot, et les deux doivent coincider. */}
          {/* Le mot s'affichait « Qibl » puis « a » a la ligne (point 2 du client) : la
              colonne retrecit le bouton sur les petits ecrans, et onze points ne tenaient
              plus. `adjustsFontSizeToFit` reduit le corps juste ce qu'il faut plutot que de
              couper, et `numberOfLines` interdit le retour a la ligne qui produisait la
              coupure. Le mot reste donc entier a toutes les tailles de bouton. */}
          <Text
            style={[styles.qiblaLabel, { color: colors.accentDark }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            Qibla
          </Text>
        </Pressable>
      </View>
  );


  return (
    <View
      style={styles.root}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setMapSize((prev) => (prev && prev.w === width && prev.h === height ? prev : { w: width, h: height }));
      }}
    >
      <Map
        // La reference sert a lire le type de route sous le vehicule (voir useSpeedLimit) :
        // les tuiles sont deja a l'ecran, cette lecture ne coute aucune requete reseau.
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyle}
        logo={false}
        attribution
        attributionPosition={{ bottom: 8, right: 8 }}
        touchRotate
        touchPitch
        // Toucher la carte en dehors de la recherche la referme, comme sur les cartes courantes :
        // les recents restaient sinon a l'ecran et cachaient la carte.
        onPress={closeSearchPanel}
        onLongPress={onMapLongPress}
        onRegionWillChange={onRegionWillChange}
        onRegionDidChange={onRegionDidChange}
      >
        {/* Camera VOLONTAIREMENT sans `trackUserLocation` ni propriete de suivi : en
            navigation elle est pilotee image par image par useSmoothCamera, a partir d'une
            position deja lissee et prolongee entre deux mesures GPS. Le mode natif "course"
            suivait, lui, les mesures brutes — une par seconde — d'ou une carte qui avancait
            par bonds et une rotation qui tressautait des que le cap GPS bruitait. Les deux
            ne peuvent pas coexister : l'animation native et la notre se disputeraient la
            camera a chaque image. */}
        <Camera ref={cameraRef} initialViewState={INITIAL_VIEW_STATE} />

        <Images images={MAP_IMAGES} />

        {/* La cle force un remontage quand l'ancrage change — c'est-a-dire une seule fois, au
            moment ou le style corrige arrive. Sans elle, les couches d'itineraire resteraient
            posees la ou elles ont ete creees : au-dessus des panneaux, qu'on vient justement
            de degager. */}
        {/* `lineMetrics` : la carte mesure la position de chaque pixel LE LONG de la ligne,
            ce qui est la condition pour y peindre un degrade. Il n'est demande que pendant le
            guidage — c'est un calcul de plus a l'arrivee du trace, inutile sur un apercu.
            La cle porte donc aussi ce mode : passer de l'apercu au guidage refait les couches
            proprement plutot que de changer leur nature en place. */}
        {/* QUEUE DE COMETE AMINCIE — document de decembre 2026, point 2. Montee AVANT le trace
            pour passer dessous, et sous les symboles et la fleche (meme ancrage). Bordure puis
            ligne ; les tronçons interieurs ont un bout plat pour ne pas se superposer, le
            dernier un bout arrondi. */}
        {navigating ? (
          <GeoJSONSource
            key={`queue-${routeAnchorId ?? 'dessus'}`}
            id="route-queue"
            data={queueCometeGeoJson}
          >
            <Layer
              id="route-queue-casing"
              type="line"
              source="route-queue"
              beforeId={routeAnchorId}
              filter={['!=', ['get', 'bout'], true]}
              layout={{ 'line-cap': 'butt', 'line-join': 'round' }}
              paint={{
                'line-color': routeColors.casing,
                'line-opacity': ['get', 'o'],
                'line-width': ROUTE_WIDTH_QUEUE([2.5, 4, 8.5, 12, 16.5]),
              }}
            />
            <Layer
              id="route-queue-casing-bout"
              type="line"
              source="route-queue"
              beforeId={routeAnchorId}
              filter={['==', ['get', 'bout'], true]}
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': routeColors.casing,
                'line-opacity': ['get', 'o'],
                'line-width': ROUTE_WIDTH_QUEUE([2.5, 4, 8.5, 12, 16.5]),
              }}
            />
            <Layer
              id="route-queue-ligne"
              type="line"
              source="route-queue"
              beforeId={routeAnchorId}
              filter={['!=', ['get', 'bout'], true]}
              layout={{ 'line-cap': 'butt', 'line-join': 'round' }}
              paint={{
                'line-color': routeColors.parcouru,
                'line-opacity': ['get', 'o'],
                'line-width': ROUTE_WIDTH_QUEUE([1.5, 2.5, 6, 9, 13]),
              }}
            />
            <Layer
              id="route-queue-ligne-bout"
              type="line"
              source="route-queue"
              beforeId={routeAnchorId}
              filter={['==', ['get', 'bout'], true]}
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': routeColors.parcouru,
                'line-opacity': ['get', 'o'],
                'line-width': ROUTE_WIDTH_QUEUE([1.5, 2.5, 6, 9, 13]),
              }}
            />
          </GeoJSONSource>
        ) : null}

        <GeoJSONSource
          key={`${routeAnchorId ?? 'dessus'}-${navigating ? 'guidage' : 'apercu'}`}
          id="route"
          data={routeLinesGeoJson}
          lineMetrics={navigating}
          onPress={onTracePress}
          /* LES TRENTE POINTS DE CHAQUE COTE DE LA LIGNE, demandes par le document : un trace
             fait quelques points de large, et personne ne pose le doigt a trois points pres —
             surtout pas en roulant. */
          hitbox={{ top: 30, right: 30, bottom: 30, left: 30 }}
        >
          {/* Couleurs choisies ici une fois pour les quatre couches ci-dessous. */}
          {/* Alternative(s) estompee(s) sous le trace choisi — memes codes que l'apercu Google Maps.
              Traits epaissis (doc 110 #2) : trop fins auparavant, surtout dezoome sur un long trajet. */}
          {/* LE CONTOUR BLANC DES ALTERNATIFS — un point de chaque cote. Le trace suivi avait
              deja le sien (`route-halo`, plus bas) ; les alternatifs n'en avaient aucun, et
              c'est une bonne part du << a peine visibles >> que le client releve : un trait de
              couleur pose a meme un fond beige ou orange n'a pas de bord, donc pas de forme.
              Monte AVANT `route-alt` pour passer dessous. */}
          <Layer
            id="route-alt-halo"
            type="line"
            source="route"
            beforeId={routeAnchorId}
            filter={['==', ['get', 'kind'], 'alt']}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{
              'line-color': routeColors.halo,
              'line-width': selonZoom('alternatif', CONTOUR_TRACE) as unknown as LineWidth,
              'line-opacity': ['case', ['==', ['get', 'estompe'], true], 0.55, 1] as unknown as number,
            }}
          />
          <Layer
            id="route-alt"
            type="line"
            source="route"
            beforeId={routeAnchorId}
            filter={['==', ['get', 'kind'], 'alt']}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{
              /* Le trajet concerne prend la couleur de sa cause la ou il quitte le conseille. */
              'line-color': ['case', ['!=', ['coalesce', ['get', 'couleur'], ''], ''], ['get', 'couleur'], routeColors.alt] as unknown as string,
              'line-width': selonZoom('alternatif') as unknown as LineWidth,
              /* `== true` ET NON `['get', 'estompe']` SEUL. Sur un trace qui ne porterait pas la
                 propriete, `get` rend `null`, et une condition nulle fait refuser l'expression a
                 MapLibre, qui retire LA COUCHE ENTIERE en silence — c'est ce qui avait efface le
                 trace vert en decembre. La comparaison, elle, rend `false`, et la couche tient. */
              'line-opacity': ['case', ['==', ['get', 'estompe'], true], 0.55, 1] as unknown as number,
            }}
          />
          {/* Liseré clair sous TOUT l'itineraire (parcouru comme restant). Sans lui, le trace
              vert se confond avec les routes du fond des qu'elles sont orange ou beiges — ce
              qui est le cas de toutes les nationales algeriennes dans ce style. C'est la
              technique cartographique habituelle, et la raison pour laquelle un itineraire
              reste lisible sur n'importe quel fond. */}
          <Layer
            id="route-halo"
            type="line"
            source="route"
            beforeId={routeAnchorId}
            filter={['!=', ['get', 'kind'], 'alt']}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{
              /* COULEUR UNIE, PLUS AUCUN DEGRADE — 20 decembre. La source ne porte plus que
                 ce qui reste a parcourir : il n'y a donc rien a effacer derriere le vehicule,
                 et une expression refusee ne peut plus emporter le trace entier. */
              'line-color': routeColors.halo,
              'line-width': vueChoix ? (selonZoom('principal', CONTOUR_TRACE) as unknown as LineWidth) : ROUTE_WIDTH([3.5, 5.5, 11, 15, 20]),
              'line-opacity': 0.95,
            }}
          />
          {/* Bordure sombre demandee par le client (point 2) : quatre points de plus que le
              trace, dans une teinte plus foncee. C'est elle qui donne l'arete nette des cartes
              de navigation courantes — le trace cesse d'etre un ruban pose sur la carte pour
              devenir un objet avec un bord. */}
          <Layer
            id="route-casing"
            type="line"
            source="route"
            beforeId={routeAnchorId}
            filter={['!=', ['get', 'kind'], 'alt']}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{
              /* COULEUR UNIE, PLUS AUCUN DEGRADE — 20 decembre. La source ne porte plus que
                 ce qui reste a parcourir : il n'y a donc rien a effacer derriere le vehicule,
                 et une expression refusee ne peut plus emporter le trace entier. */
              'line-color': altChoisi ? GRIS_ACTUEL : routeColors.casing,
              /* Dans la vue de choix le document ne veut qu'un contour BLANC : la bordure sombre se
                 cache alors exactement sous le trace. */
              'line-width': vueChoix ? (selonZoom('principal') as unknown as LineWidth) : ROUTE_WIDTH([2.5, 4, 8.5, 12, 16.5]),
            }}
          />
          {/* LA TRAINE DE COMETE (point 13 du client), OPACIFIEE le 23 octobre.
              La traine descendait jusqu'a 8 % d'opacite : le chemin parcouru devenait une
              fenetre sur le fond de carte, et la nationale jaune d'OpenStreetMap reparaissait
              dessous. Le client l'a vu comme « la ligne jaune transparait sous la ligne verte ».
              Les trois couches gardent leur degrade — il reste DERRIERE le vehicule, jamais
              devant — mais ne descendent plus sous 30 %, et le trace a venir est pleinement
              opaque. On garde donc l'effet sans le trou.
              Devant le vehicule, le vert vif de la route a parcourir ; derriere, le gris de
              v83 qui s'affaiblit puis s'efface sur quatre cents metres. Ce n'est plus une
              seconde ligne posee par-dessus mais la MEME ligne, teintee selon l'avancement :
              il n'y a donc ni raccord ni bourrelet a l'endroit du vehicule. */}
          <Layer
            id="route-primary"
            type="line"
            source="route"
            beforeId={routeAnchorId}
            filter={['==', ['get', 'kind'], 'primary']}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{
              /* COULEUR UNIE, PLUS AUCUN DEGRADE — 20 decembre. La source ne porte plus que
                 ce qui reste a parcourir : il n'y a donc rien a effacer derriere le vehicule,
                 et une expression refusee ne peut plus emporter le trace entier. */
              /* << Le trajet touche passe en bleu epais, l'actuel passe en gris. >> */
              'line-color': altChoisi ? GRIS_ACTUEL : routeColors.main,
              'line-width': vueChoix ? (selonZoom('principal') as unknown as LineWidth) : ROUTE_WIDTH([1.5, 2.5, 6, 9, 13]),
            }}
          />
        </GeoJSONSource>

        {/* LES ALTERNATIFS EN NAVIGATION — correction 9 : << en traits fins et clairs (bleu clair ; orange
            pointille pour un trajet "A verifier") >>. Deux couches pour les pointilles : MapLibre ne sait
            pas les faire dependre de la donnee. */}
        {navigating ? (
          <GeoJSONSource
            key={`alts-nav-${routeAnchorId ?? 'dessus'}`}
            id="alts-nav"
            data={altsGeoJson}
            onPress={onAltPress}
            hitbox={{ top: 30, right: 30, bottom: 30, left: 30 }}
          >
            <Layer
              id="alts-nav-contour"
              type="line"
              source="alts-nav"
              beforeId={routeAnchorId}
              filter={['!=', ['get', 'douteux'], true]}
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{ 'line-color': '#FFFFFF', 'line-width': ['case', ['==', ['get', 'choisi'], true], 13, vueAlts ? 9 : 7] as unknown as number, 'line-opacity': 0.9 }}
            />
            <Layer
              id="alts-nav-trait"
              type="line"
              source="alts-nav"
              beforeId={routeAnchorId}
              filter={['!=', ['get', 'douteux'], true]}
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{ 'line-color': ['get', 'couleur'] as unknown as string, 'line-width': ['case', ['==', ['get', 'choisi'], true], 9, vueAlts ? 6 : 4.5] as unknown as number }}
            />
            <Layer
              id="alts-nav-douteux"
              type="line"
              source="alts-nav"
              beforeId={routeAnchorId}
              filter={['==', ['get', 'douteux'], true]}
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{ 'line-color': ORANGE_DOUTEUX, 'line-width': vueAlts ? 6 : 4.5, 'line-dasharray': [0.4, 1.9] }}
            />
          </GeoJSONSource>
        ) : null}

        {/* LES BOUCHONS, PAR-DESSUS LE TRACE — 20 decembre. Montes APRES la source du trace
            pour passer au-dessus de lui, et sous les symboles et la fleche (meme ancrage).
            Meme epaisseur que le trace : la couleur remplace le vert, elle ne le double pas. */}
        {navigating ? (
          <GeoJSONSource
            key={`trafic-${routeAnchorId ?? 'dessus'}`}
            id="route-trafic"
            data={traficGeoJson}
          >
            <Layer
              id="route-trafic-ligne"
              type="line"
              source="route-trafic"
              beforeId={routeAnchorId}
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': ['get', 'couleur'] as unknown as string,
                'line-width': vueChoix ? (selonZoom('principal') as unknown as LineWidth) : ROUTE_WIDTH([1.5, 2.5, 6, 9, 13]),
              }}
            />
          </GeoJSONSource>
        ) : null}

        {/* LA PORTION QU'ON VIENT D'EVITER, en pointilles, tant que le bandeau est la. */}
        <GeoJSONSource key={`evitee-${routeAnchorId ?? 'dessus'}`} id="portion-evitee" data={portionEviteeGeoJson}>
          <Layer
            id="portion-evitee-ligne"
            type="line"
            source="portion-evitee"
            beforeId={routeAnchorId}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': ['get', 'couleur'] as unknown as string, 'line-width': 6, 'line-opacity': 0.75, 'line-dasharray': [0.1, 1.8] }}
          />
        </GeoJSONSource>

        {/* LA PARTIE PEUT-ETRE NON GOUDRONNEE, en orange — maquette du point 2 : des pointilles, et
            un « ! » a l'entree. Visible quand on choisit et quand on roule. */}
        <GeoJSONSource key={`terre-${routeAnchorId ?? 'dessus'}`} id="route-terre" data={terreGeoJson}>
          <Layer
            id="route-terre-ligne"
            type="line"
            source="route-terre"
            beforeId={routeAnchorId}
            filter={['==', ['geometry-type'], 'LineString']}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': '#E8801A', 'line-width': 5, 'line-dasharray': [0.1, 1.8] }}
          />
          <Layer
            id="route-terre-signe"
            type="symbol"
            source="route-terre"
            filter={['==', ['geometry-type'], 'Point']}
            layout={{ 'icon-image': 'attention-terre', 'icon-allow-overlap': true, 'icon-ignore-placement': true }}
          />
        </GeoJSONSource>

        {/* LES POINTS BLANCS DU TRACE PRINCIPAL — << points blancs espaces le long du trace >>.
            Des cercles et non un caractere « • » : une couche de texte depend des polices du
            serveur de tuiles, et disparait en silence quand il en manque une. */}
        <GeoJSONSource key={`sens-${routeAnchorId ?? 'dessus'}`} id="route-sens" data={pointsSensGeoJson}>
          <Layer
            id="route-sens-points"
            type="circle"
            source="route-sens"
            beforeId={routeAnchorId}
            paint={{ 'circle-radius': selonZoom('pointSens') as unknown as number, 'circle-color': routeColors.halo }}
          />
        </GeoJSONSource>

        {/* Duree et distance de chaque trace, en pastilles horizontales a mi-parcours.
            Deux reglages portent la lisibilite : un texte toujours droit, et un halo clair
            large qui detache les chiffres du fond de carte comme le ferait une etiquette.
            `maxzoom` les reserve a la vue d'ensemble : en navigation, au zoom 17, elles
            n'apporteraient rien et masqueraient la route — le client les demande justement
            pour le moment ou l'on prend du recul. */}
        <GeoJSONSource
          id="route-labels"
          data={routeLabelsGeoJson}
          onPress={onTracePress}
          hitbox={{ top: 16, right: 16, bottom: 16, left: 16 }}
        >
          <Layer
            id="route-label"
            type="symbol"
            source="route-labels"
            maxzoom={14.5}
            layout={{
              'text-field': ['get', 'label'],
              // SANS CETTE LIGNE, AUCUNE ETIQUETTE N'APPARAIT. Faute de police precisee,
              // MapLibre demande « Open Sans Regular » au serveur de tuiles, qui ne la sert
              // pas (404 verifie sur tiles.openfreemap.org) : la couche entiere reste vide,
              // en silence. Le style de fond n'utilise que les trois variantes de Noto Sans.
              'text-font': ['Noto Sans Bold'],
              'text-size': 13,
              'text-allow-overlap': true,
              'text-ignore-placement': true,
              'text-padding': 4,
            }}
            paint={{
              'text-color': colors.accentDark,
              'text-halo-color': colors.surface,
              'text-halo-width': 2.6,
              'text-halo-blur': 0.2,
            }}
          />
        </GeoJSONSource>

        {/* Fond de carte : les lieux WIN alentour. Places AVANT les signalements et la
            destination, donc dessous — un radar ou une alerte ne doit jamais passer derriere
            le pictogramme d'une boulangerie. Le nom n'apparait qu'en zoom rapproche, sinon la
            carte devient illisible. */}
        {/* << Ne pas dupliquer un lieu deja dessine par OpenStreetMap au meme endroit : afficher l'adresse
            WIN seulement. >> Ces couches existent deja dans le fond ; on n'en change que le filtre. */}
        {typeof mapStyle === 'object'
          ? COUCHES_LIEUX.map((id) => {
              const couche = mapStyle.layers.find((l) => l.id === id);
              if (!couche || !('filter' in couche) || !('source' in couche)) return null;
              return (
                <Layer
                  key={id}
                  id={id}
                  type="symbol"
                  source={couche.source as string}
                  source-layer="poi"
                  filter={sansDoublons(couche.filter, lieuxWin.adresses) as never}
                />
              );
            })
          : null}
        {/* LES ADRESSES ORDINAIRES : symbole au zoom 15, nom au zoom 16, pastille quand ils se touchent. */}
        <GeoJSONSource
          ref={poiRef}
          id="poi"
          data={lieuxWin.ordinaires}
          onPress={onPoiPress}
          hitbox={{ top: 12, right: 12, bottom: 12, left: 12 }}
          cluster
          clusterRadius={RAYON_GROUPE}
          clusterMinPoints={2}
          clusterMaxZoom={ZOOM_GROUPE_MAX}
        >
          <Layer
            id="poi-groupe"
            type="circle"
            source="poi"
            minzoom={ZOOM_ADRESSES}
            filter={['has', 'point_count']}
            paint={{ 'circle-radius': 17, 'circle-color': '#1C5FB8', 'circle-stroke-width': 3, 'circle-stroke-color': '#FFFFFF' }}
          />
          <Layer
            id="poi-groupe-nombre"
            type="symbol"
            source="poi"
            minzoom={ZOOM_ADRESSES}
            filter={['has', 'point_count']}
            layout={{
              'text-field': ['to-string', ['get', 'point_count']],
              'text-font': ['Noto Sans Bold'],
              'text-size': 14,
              'text-allow-overlap': true,
            }}
            paint={{ 'text-color': '#FFFFFF' }}
          />
          <Layer
            id="poi-icon"
            type="symbol"
            source="poi"
            minzoom={ZOOM_ADRESSES}
            filter={['!', ['has', 'point_count']]}
            layout={{
              /* UNE IMAGE, PAS UN EMOJI EN TEXTE : voir imageLieu. */
              'icon-image': ['get', 'picto'],
              'icon-size': 1,
              /* Toute adresse validee se montre : ce sont les pastilles qui desencombrent. */
              'icon-allow-overlap': true,
            }}
          />
          <Layer
            id="poi-label"
            type="symbol"
            source="poi"
            minzoom={ZOOM_NOMS}
            filter={['!', ['has', 'point_count']]}
            layout={ETIQUETTE_LIEU}
            paint={{ 'text-color': colors.text, 'text-halo-color': colors.surface, 'text-halo-width': 1.6 }}
          />
        </GeoJSONSource>

        {/* LES PARTENAIRES VIP : << meme symbole avec un lisere dore >>, des le zoom 13, jamais regroupes.
            Le halo et l'etoile sont dans l'image, comme sur la maquette. */}
        <GeoJSONSource
          id="poi-vip"
          data={lieuxWin.vip}
          onPress={onPoiPress}
          hitbox={{ top: 12, right: 12, bottom: 12, left: 12 }}
        >
          <Layer
            id="poi-vip-icon"
            type="symbol"
            source="poi-vip"
            minzoom={ZOOM_VIP}
            layout={{ 'icon-image': ['get', 'picto'], 'icon-size': 1, 'icon-allow-overlap': true }}
          />
          <Layer
            id="poi-vip-label"
            type="symbol"
            source="poi-vip"
            minzoom={ZOOM_NOMS}
            layout={ETIQUETTE_LIEU}
            paint={{ 'text-color': colors.text, 'text-halo-color': colors.surface, 'text-halo-width': 1.6 }}
          />
        </GeoJSONSource>

        {/* SENS INTERDITS CONFIRMES, POUR TOUS — maquette 4 bis. Les fleches et la rue des le zoom
            15 ; en dessous, le panneau seul, << pour ne pas surcharger la carte >>. */}
        <GeoJSONSource
          id="sens-interdits"
          data={sensGeoJson}
          onPress={onSensPress}
          hitbox={{ top: 14, right: 14, bottom: 14, left: 14 }}
        >
          <Layer
            id="sens-rue"
            type="line"
            source="sens-interdits"
            minzoom={15}
            filter={['==', ['geometry-type'], 'LineString']}
            layout={{ 'line-cap': 'round' }}
            paint={{ 'line-color': '#D32F2F', 'line-width': 4, 'line-opacity': 0.3 }}
          />
          <Layer
            id="sens-fleches"
            type="symbol"
            source="sens-interdits"
            minzoom={15}
            filter={['==', ['geometry-type'], 'LineString']}
            layout={{
              'symbol-placement': 'line',
              'symbol-spacing': 46,
              'icon-image': 'fleche-interdite',
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
            }}
          />
          <Layer
            id="sens-panneau"
            type="symbol"
            source="sens-interdits"
            minzoom={12}
            filter={['==', ['geometry-type'], 'Point']}
            layout={{
              'icon-image': 'sens-interdit',
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
            }}
          />
        </GeoJSONSource>

        <GeoJSONSource
          id="reports"
          data={reportsGeoJson}
          onPress={onReportsPress}
          hitbox={{ top: 16, right: 16, bottom: 16, left: 16 }}
        >
          {/* L'ANNEAU QUI PULSE AUTOUR D'UN SIGNALEMENT RECENT (point 6 du 8 novembre). Pose
              AVANT le marqueur, donc dessous : une onde qui passerait par-dessus le
              pictogramme le masquerait a chaque battement. Voir PulseSignalements pour la
              raison du composant separe — l'animation re-rend dix fois par seconde, et elle ne
              doit pas re-rendre cet ecran. */}
          <PulseSignalements source="reports" actif={aUnSignalementRecent} />

          {/* LE MARQUEUR EST UNE SEULE IMAGE depuis la maquette du 13 novembre : pastille
              pale, anneau de la couleur de la CATEGORIE, emoji en couleur au milieu — le meme
              que dans le menu de signalement.

              IL ETAIT COMPOSE PAR LA CARTE en trois couches : un cercle de la couleur du type,
              un anneau par-dessus, un pictogramme blanc par-dessus encore. La maquette demande
              un emoji, et un emoji ne se compose pas ici — la police servie avec les tuiles
              n'en contient aucun, c'est la lecon du 31 octobre. Il est donc dessine a l'avance :
              voir scripts/make-report-markers.py. */}
          {/* AUCUN FILTRE : un symbole reste affiche tant que deux conducteurs n'ont pas dit
              qu'il n'est plus la (point 3 du 24 novembre). Voir la note en tete de fichier. */}
          <Layer
            id="reports-marker"
            type="symbol"
            source="reports"
            layout={{
              'icon-image': ['get', 'marqueur'],
              /* Les images sont cuites a 34 points, en 1x/2x/3x : aucune mise a l'echelle. */
              'icon-size': 1,
              /* `allow-overlap` : deux signalements voisins doivent tous deux rester visibles.
                 Les laisser se masquer ferait disparaitre un danger parce qu'un autre est a
                 cote — exactement l'endroit ou il y en a le plus. */
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
            }}
          />

          {/* LE LIBELLE, SOUS LE MARQUEUR. Le client le veut lisible en conduisant : nom du
              type en haut, badge en dessous. Il peut, LUI, s'effacer quand deux marqueurs se
              chevauchent — c'est du texte, et deux libelles superposes ne se lisent ni l'un ni
              l'autre. Le marqueur, lui, reste. */}
          <Layer
            id="reports-label"
            type="symbol"
            source="reports"
            layout={{
              'text-field': ['get', 'libelle'],
              /* SANS CETTE LIGNE, LE LIBELLE N'EST JAMAIS DESSINE.
               *
               * MapLibre demande au serveur de tuiles les glyphes de la police nommee ici.
               * Quand `text-font` n'est pas declare, il reclame sa valeur par defaut — << Open
               * Sans Regular, Arial Unicode MS Regular >> — que notre serveur ne sert pas : la
               * requete echoue et la couche entiere reste vide, sans la moindre erreur visible.
               *
               * LA LECON AVAIT DEJA ETE APPRISE DEUX FOIS dans ce fichier, sur l'etiquette de
               * duree et sur le nom des lieux, qui portent toutes deux la meme ligne. Celle-ci
               * est passee au travers — c'est pour cela que le controle porte desormais sur la
               * REGLE (verifier-style-carte.ts) et non sur les couches une par une. */
              'text-font': ['Noto Sans Regular'],
              'text-size': 10.5,
              'text-anchor': 'top',
              'text-offset': [0, 1.5],
              'text-line-height': 1.25,
              'text-max-width': 9,
              'text-optional': true,
            }}
            paint={{
              'text-color': ['get', 'color'],
              /* Le halo blanc n'est pas un effet : sans lui, un texte colore pose sur une route
                 de la meme teinte devient illisible — et c'est precisement sur les routes que
                 ces marqueurs se trouvent. */
              'text-halo-color': colors.surface,
              'text-halo-width': 1.6,
            }}
          />
        </GeoJSONSource>

        <GeoJSONSource id="destination" data={destinationGeoJson}>
          <Layer
            id="destination-halo"
            type="circle"
            source="destination"
            paint={{ 'circle-radius': 18, 'circle-color': colors.accent, 'circle-opacity': 0.2 }}
          />
          {/* Badge colore : le pictogramme de categorie (voir map/placeIcons.ts) remplace le
              point plein, pour reconnaitre le type de lieu d'un coup d'oeil sur la carte. */}
          {/* L'epingle, posee par sa POINTE sur la destination (`icon-anchor: bottom`) : c'est
              le point qui compte, pas le centre du dessin. Elle remplace la pastille et son
              emoji — ce dernier n'etait jamais dessine, faute d'emoji dans la police du
              serveur de tuiles, et il ne restait qu'un rond vert sans signification. */}
          <Layer
            id="destination-pin"
            type="symbol"
            source="destination"
            layout={{
              'icon-image': 'destination-pin',
              'icon-anchor': 'bottom',
              'icon-size': 1,
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
            }}
          />
        </GeoJSONSource>
        {/* La clef porte le cote et la taille : le marqueur natif mesure sa vue une fois. */}
        {bulles.map((bulle, i) => (
          <BulleTrajet
            key={`${bulle.id}-${placement.places[i]!.cote}-${placement.compacte || vueLointaine}`}
            {...bulle}
            {...placement.places[i]!}
            compacte={placement.compacte || vueLointaine}
          />
        ))}
        {navigating
          ? altsVisibles.map((a) => (
              <PastilleAlternatif
                key={`pastille-${a.rang}-${a.pastille[0]}-${a.pastille[1]}-${a.rang === altNavChoisi}`}
                id={`pastille-alt-${a.rang}`}
                point={a.pastille}
                ecartS={a.ecartS}
                aVerifier={a.route.surface?.aVerifier === true}
                choisi={a.rang === altNavChoisi}
                onPress={() => toucherAlternatif(a.rang)}
              />
            ))
          : null}
        {pinPhoto && navDestination ? (
          <PinPhotoDestination
            lat={navDestination.lat}
            lon={navDestination.lon}
            photo={pinPhoto}
          />
        ) : null}
        {/* Le point « Vous etes ici » — celui du site, dessine par la carte elle-meme (voir
            MeMarker). Place EN DERNIER : les calques s'empilent dans l'ordre, et le point doit
            passer au-dessus du trace, des lieux et des signalements.
            En navigation suivie il cede la place au marqueur fixe dessine hors carte, au point
            focal de la camera : sinon on aurait deux marqueurs, dont un decale de la route.
            L'etiquette disparait des le demarrage du guidage, comme en v83. */}
        {position && !navigating ? (
          <MeMarker lat={position.lat} lon={position.lon} labelLang={lang} />
        ) : null}
        {/* Guidage en cours, mais camera laissee de cote : la fleche revient sur la carte, a la
            position reelle et tournee dans le sens du deplacement. C'est le cas de la deviation,
            ou l'on deplace la carte du doigt pour designer un point — voir NavMarker. */}
        {position && navigating && !followMode ? (
          <NavMarker
            lat={position.lat}
            lon={position.lon}
            heading={capVehicule}
            night={scheme === 'dark'}
          />
        ) : null}
      </Map>

      {/* Sous la barre de recherche (HIT_SIZE de haut), jamais par-dessus — elle la cachait
          entierement auparavant, meme hauteur de depart que les deux. */}
      <SeasonalBanner
        top={insets.top + HEADER_HEIGHT + (topBlockH || HIT_SIZE) + spacing.lg}
        // Degage la colonne de boutons : sa marge droite + son bouton le plus large + un ecart.
        right={spacing.lg + fabPrimarySize + spacing.md}
        // La position ne CACHE plus rien : elle sert uniquement a ajouter la ligne
        // « Vous etes dans une zone concernee ». Ce qui s'affiche vient du serveur.
        position={position}
        alertes={alertesBanniere}
        lang={lang}
      />

      {/* Elle est posee APRES la banniere et non dedans : c'est un Modal, donc une fenetre
          native au-dessus de tout l'ecran, et sa place dans l'arbre ne change rien a ce
          qu'on voit. La mettre ici la met a cote de ce qu'elle remplace, pour qui relira. */}
      <OverlayCommemoratif
        alerte={alerteCommemorative}
        lang={lang}
        onFermer={fermerFenetre}
      />

      {/* Boussole : n'apparait QUE lorsque la carte est tournee, et la remet au nord. Cote
          gauche, pour ne pas s'ajouter a la colonne de droite qui est deja pleine. */}
      {!navigating && mapRotated ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('map.resetNorth')}
          onPress={resetNorth}
          style={({ pressed }) => [
            styles.compassBtn,
            {
              top: insets.top + HEADER_HEIGHT + HIT_SIZE + spacing.xxl * 2,
              backgroundColor: colors.surface,
              borderColor: colors.goldDeep,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          {/* L'aiguille suit l'orientation de la carte, comme sur les cartes courantes :
              elle montre ou est le nord, pas une direction fixe. */}
          <Text style={[styles.compassGlyph, { transform: [{ rotate: `${-mapBearing}deg` }] }]}>🧭</Text>
        </Pressable>
      ) : null}

      {/* Cadre du bas, cote gauche : les boutons + et - de la carte, absents de la version
          Android alors que le site les affiche. Masques pendant le guidage, ou le bandeau de
          consignes et la barre du bas occupent deja l'ecran. */}
      {!navigating ? (
        <View style={[styles.zoomBox, { bottom: insets.bottom + spacing.xxl, backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('map.zoomIn')}
            onPress={() => zoomBy(1)}
            style={({ pressed }) => [styles.zoomBtn, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Text style={[styles.zoomGlyph, { color: colors.text }]}>+</Text>
          </Pressable>
          <View style={[styles.zoomDivider, { backgroundColor: colors.border }]} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('map.zoomOut')}
            onPress={() => zoomBy(-1)}
            style={({ pressed }) => [styles.zoomBtn, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Text style={[styles.zoomGlyph, { color: colors.text }]}>−</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Marqueur du vehicule, FIXE a l'ecran : c'est la carte qui bouge dessous, et la
          camera vise le point de la route. Sa position reproduit le point focal de MapLibre
          avec une marge haute P : le centre de la zone restante, soit (hauteur + P) / 2. */}
      {navigating && followMode ? (
        <View
          pointerEvents="none"
          style={[
            styles.navPuck,
            {
              left: (mapW + navPadding.left) / 2 - TAILLE_HALO / 2,
              top: (mapH + navPadding.top) / 2 - TAILLE_HALO / 2,
            },
          ]}
        >
          {/* OR LE JOUR, VERTE LA NUIT — correctif du 8 novembre. Elle prenait la couleur du
              trace ; posee SUR ce trace, elle s'y confondait. Le halo, lui, fait 112 points de
              bout en bout : c'est pourquoi le centrage se fait sur TAILLE_HALO et non sur la
              taille de la fleche, sinon le halo serait decale d'un demi-anneau. */}
          <NavArrow size={NAV_PUCK_SIZE} night={scheme === 'dark'} />
        </View>
      ) : null}

      {navigating ? (
        <>
        <NavigationOverlay
          active={navigating}
          nextManeuver={nav.nextManeuver}
          followingManeuver={nav.followingManeuver}
          distanceToNextManeuverM={nav.distanceToNextManeuverM}
          subscribeFix={subscribeFix}
          remaining={nav.remaining}
          recalculating={nav.recalculating}
          recalculLent={nav.recalculLent}
          erreurItineraire={nav.error}
          lang={lang}
          onEnd={stopNavigation}
          onShowSteps={() => setStepsOpen(true)}
          onOverview={showRouteOverview}
          altEnCours={altNavEnCours}
          panneau={
            altChoisi ? (
              <BandeauOuiNon
                rang={altChoisi.rang}
                durationS={resteS + altChoisi.ecartS}
                ecartS={altChoisi.ecartS}
                occupe={altNavEnCours}
                onNon={() => setAltNavChoisi(null)}
                onOui={() => void prendreAlternatif(altChoisi)}
              />
            ) : vueChoix && nav.remaining ? (
              <BandeauAutresTrajets
                actuelS={resteS}
                arrivee={formatClock24(new Date(Date.now() + resteS * 1000))}
                autres={altsVisibles.map((a) => ({
                  rang: a.rang,
                  durationS: resteS + a.ecartS,
                  ecartS: a.ecartS,
                  aVerifier: a.route.surface?.aVerifier === true,
                }))}
                fermeA={altsFermeA}
                onChoisir={toucherAlternatif}
                onFermer={resumeFollow}
              />
            ) : null
          }
          onRecenter={resumeFollow}
          // La fleche quitte le guidage et ramene a l'ecran de depart, comme « Fin » : elle
          // ouvrait jusqu'ici la fiche du lieu, qui est fermee pendant le guidage — donc rien
          // ne se passait a l'ecran, ce que le client a signale.
          onBack={exitNavigationToHome}
          onLayoutBounds={onNavLayoutBounds}
          limitKmh={speedLimit}
          limiteTagueeKmh={limiteTagueeKmh}
          agglomeration={agglomeration}
          classeRoute={classeRoute}
          /* LA PASTILLE D'ALERTE REDUITE ENTRE DANS LA COLONNE — point 2 du 22 novembre.
           *
           * Elle se posait toute seule a `spacing.md`, huit points sous le bandeau, et faisait
           * trente-huit points de haut : elle finissait donc six points PLUS BAS que le haut
           * de la colonne, sur le compteur de vitesse. C'est le chevauchement que le client a
           * photographie. Aucun des deux fichiers ne pouvait le voir — chacun calculait sa
           * position sans connaitre l'autre.
           *
           * CE N'EST PAS UN SECOND COMPOSANT : c'est le MEME, en mode `'pastille'`. Il lit le
           * meme signalement et le meme reglage, et son appui appelle le meme `onBasculer`.
           * L'instance plus bas, elle, passe en mode `'barre'` pendant le trajet pour ne pas
           * dessiner la pastille deux fois. */
          pastilleAlerte={
            <BandeauInfoSignalement
              report={infoSignalement?.report ?? null}
              distanceM={infoSignalement?.distanceM ?? 0}
              mode="pastille"
              actif={approachAlertsEnabled}
              onBasculer={(on) => {
                setApproachAlerts(on);
                setToast(t(on ? 'approach.alertsOn' : 'approach.alertsOff'));
              }}
            />
          }
          /* LA PHOTO DU LIEU A L'ARRIVEE — « Flèches v2 », page 3.
           *
           * << Si aucune photo : comportement actuel inchange — marqueur drapeau standard. >>
           * C'est ce que dit `undefined` ici : le bandeau ne rend rien de plus, et l'arrivee
           * est exactement celle d'avant ce document. */
          photoArrivee={
            montrerPhotoArrivee && navDestination?.photos?.length ? (
              <PhotoArrivee
                photos={navDestination.photos}
                nom={navDestination.nom ?? ''}
                sousTitre={navDestination.sousTitre ?? null}
                maintenant={Date.now()}
                vip={navDestination.vip === true}
                reduite={photoArriveeReduite}
                arrivee={arriveeAtteinteCarte}
                /* << Terminer >> FAIT EXACTEMENT CE QUE FAIT << Fin >> : le meme appel, et non
                 * une seconde facon de couper le guidage. */
                onTerminer={stopNavigation}
              />
            ) : undefined
          }
          onSearch={() => setNavSearchMenuOpen(true)}
          following={followMode}
          colors={colors}
          topInset={insets.top}
          bottomInset={insets.bottom}
          landscape={landscape}
          cardWidth={navCardWidth}
          leftInset={insets.left}
          rightInset={insets.right}
        />
        {/* Le compteur de vitesse et la limite reglementaire sont desormais dessines par
            NavigationOverlay, en haut a gauche : ils l'etaient ici ET la-bas, d'ou la pastille
            en double signalee par le client. */}

        {/* Detour : la recherche reste accessible en cours de route (via l'assistant vocal ou
            la liste ci-dessous). Choisir un resultat ne coupe pas le guidage — il change de
            destination et recalcule depuis l'endroit exact ou l'on se trouve. La liste se pose
            SOUS le bandeau d'instruction, qui ne doit jamais etre masque. */}
        {/* « Ou voulez-vous aller ? » (point 16) : grille de douze rubriques et champ de
            recherche, comme sur le site. Choisir un lieu declenche un detour sans couper le
            guidage. */}
        {/* La loupe ouvre ce menu, et non plus la recherche directement : au volant, un appui
            malheureux masquait l'instruction en cours derriere un panneau plein ecran. */}
        <DetourSheet
          visible={detourPoint !== null}
          point={detourPoint}
          lang={lang}
          onCancel={() => setDetourPoint(null)}
          onConfirm={confirmDetour}
          colors={colors}
        />

        <NavSearchMenu
          visible={navSearchMenuOpen}
          onContinue={() => setNavSearchMenuOpen(false)}
          onNewRoute={() => {
            setNavSearchMenuOpen(false);
            search.setQuery('');
            setResultsOpen(true);
            setNavSearchOpen(true);
          }}
          onResumeOriginal={
            originalDestination
              ? () => {
                  setNavSearchMenuOpen(false);
                  resumeOriginalRoute();
                }
              : undefined
          }
          colors={colors}
        />

        <NavDestinationPicker
          visible={navSearchOpen}
          onClose={() => {
            setNavSearchOpen(false);
            setResultsOpen(false);
            search.setQuery('');
            Keyboard.dismiss();
          }}
          query={search.query}
          onChangeQuery={(text) => {
            search.setQuery(text);
            setResultsOpen(true);
          }}
          onCategory={(dataQ, label) => {
            search.searchCategory(dataQ, label);
            setResultsOpen(true);
          }}
          loading={search.loading}
          results={search.results}
          onSelectResult={takeDetour}
          /* LES MEMES RAPPELS QUE LE MICRO DE LA CARTE (C2 du 11 novembre). Le micro du
             panneau etait un bouton inerte ; il partage desormais la dictee de l'ecran. */
          listening={voice.listening}
          onMicPress={voice.appuyer}
          colors={colors}
        />

        {/* En ligne, sous le bandeau : seulement les resultats demandes a l'ASSISTANT VOCAL en
            cours de route. La recherche tapee passe par le panneau « Ou voulez-vous aller ? »
            ci-dessous. */}
        {!navSearchOpen && resultsVisible ? (
          <View
            style={[
              styles.navResults,
              landscape
                ? { top: insets.top + spacing.sm, left: navCardWidth + insets.left + spacing.lg, right: insets.right + 70 }
                : { top: insets.top + 150 },
            ]}
          >
            <Pressable
              onPress={() => {
                setResultsOpen(false);
                setNavSearchOpen(false);
                Keyboard.dismiss();
                search.setQuery('');
              }}
              accessibilityLabel={t('assistant.close')}
              style={[styles.navResultsClose, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12.5 }}>✕</Text>
            </Pressable>
            <SectionSure nom="Resultats de recherche">
            <SearchResults
              visible
              loading={search.loading}
              showBookmarks={false}
                  results={search.results}
              rienDeProche={search.rienDeProche}
              favorites={places.favorites}
              history={places.history}
              onSelectResult={takeDetour}
              onSelectBookmark={(b) =>
                takeDetour({ name: b.name, displayName: b.addr, lat: b.lat, lon: b.lon, source: 'nominatim' })
              }
              onRemoveHistory={places.removeFromHistory}
              onClearHistory={places.clearHistory}
              colors={colors}
            />
            </SectionSure>
          </View>
        ) : null}
        </>
      ) : (
        <>
      <Header colors={colors} top={insets.top} />

      {/* Barre de recherche + resultats, en haut */}
      <View
        style={[styles.top, { top: insets.top + HEADER_HEIGHT }]}
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height);
          setTopBlockH((prev) => (prev === h ? prev : h));
        }}
      >
        <SearchBar
          value={search.query}
          onChangeText={(text) => {
            search.setQuery(text);
            setResultsOpen(true);
          }}
          onFocus={() => {
            setSearchFocused(true);
            setResultsOpen(true);
          }}
          onClear={() => {
            search.setQuery('');
            setSearchFocused(true);
            setResultsOpen(true);
          }}
          placeholder={voice.listening ? t('map.listening') : t('map.searchPlaceholder')}
          colors={colors}
          listening={voice.listening}
          onMicPress={voice.appuyer}
        />
        {/* LA LISTE DE RESULTATS NE PEUT PLUS EMPORTER LA CARTE.
            Le 19 novembre, une recherche a rendu l'ecran entierement noir : une exception
            pendant ce rendu-la demontait l'arbre entier. Enveloppee, elle devient un cadre
            rouge qui NOMME la panne, pendant que la carte, la position et le reste de
            l'ecran continuent de fonctionner. */}
        <SectionSure nom="Resultats de recherche">
          <SearchResults
            visible={resultsVisible}
            loading={search.loading}
            showBookmarks={showBookmarks}
            results={search.results}
            favorites={places.favorites}
            history={places.history}
            onSelectResult={openPlace}
            onSelectBookmark={openBookmark}
            onRemoveHistory={places.removeFromHistory}
            onClearHistory={places.clearHistory}
            /* La croix du client (C7) : elle referme le panneau ET rend le clavier, ce que
               `closeSearchPanel` faisait deja — il ne manquait qu'un endroit ou appuyer. */
            onClose={closeSearchPanel}
            rienDeProche={search.rienDeProche}
            onProposer={
              position
                ? () => {
                    closeSearchPanel();
                    setAddPlaceCoords(position);
                  }
                : undefined
            }
            colors={colors}
          />
        </SectionSure>
        {!resultsVisible && !(ficheReduite && !navigating) ? (
          <CategoryChips
            colors={colors}
            onPick={(dataQ, label) => {
              search.searchCategory(dataQ, label);
              setSearchFocused(false);
              setResultsOpen(true);
            }}
            /* L'EMPLOI N'EST PAS UNE CATEGORIE DE LIEUX, et c'est pour cela qu'il est passe a
               part. Les autres rubriques lancent une recherche d'adresses ; celle-ci ouvre un
               module entier, avec ses propres offres, ses filtres et son formulaire. La placer
               dans la meme rangee est ce que demande le client — c'est la que les gens
               regardent — mais elle ne peut pas emprunter le meme chemin. */
            onEmploi={() => setJobsOpen(true)}
          />
        ) : null}
        {!resultsVisible && permissionDenied ? (
          <View style={[styles.pill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.pillText, { color: colors.text }]}>{t('map.locationDenied')}</Text>
          </View>
        ) : !resultsVisible && liveReports.length > 0 ? (
          <View style={[styles.pill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.pillText, { color: colors.text }]}>
              {t('map.reportsNearby', { count: liveReports.length })}
            </Text>
          </View>
        ) : null}
      </View>

        </>
      )}

      {/* La colonne est rendue APRES le ternaire, donc visible a l'accueil comme en trajet :
          c'est une seule vue en position absolue, pas deux. En paysage pendant le guidage,
          elle laisserait moins de place a la carte que de confort gagne — la hauteur ne
          suffit pas pour dix boutons — et le cadre du bas porte alors les commandes. */}
      {navigating && landscape ? null : fabColumn}

      {/* PARTAGE DE POSITION (point 19) : appui long sur la carte, hors navigation. */}
      <PositionSheet
        coords={partagePosition}
        lang={lang}
        onClose={() => setPartagePosition(null)}
        onAjouter={(c) => setAddPlaceCoords(c)}
        onToast={setToast}
      />

      {/* CARTE D'ALERTE COMPACTE (point 17). Elle ne remplace pas la feuille de vote : elle
          remplace le fait de l'IMPOSER a l'approche. */}
      {/* SOUS LA BANDE DE DIRECTION, entre les pastilles de vitesse et la colonne de boutons
          (demande du 1er novembre). Elle etait en bas a gauche, ou elle recouvrait le bouton
          « Recentrer » et mordait sur le cadre de progression depuis que la consigne de
          conduite est remontee dans le bandeau.

          Hors navigation il n'y a pas de bandeau : on repart alors du bas de l'en-tete, pour
          que la carte ne se colle pas a la barre d'etat. */}
      {/* LA BARRE D'INFO, SEUL INDICATEUR DE SIGNALEMENT DEPUIS LE 16 NOVEMBRE.

          Une CARTE d'alerte la remplacait a 150 m : un bloc avec deux boutons, haut comme un
          tiers de l'ecran. arsanne l'a essayee au volant et l'a refusee — elle disait la meme
          chose que cette barre en occupant dix fois la place, a l'instant precis ou il faut
          voir la route. La barre accompagne donc maintenant le signalement de cinq cents
          metres jusqu'au passage, sa distance descendant au fur et a mesure.

          Elle ne parle toujours pas : la voix garde son unique annonce a 150 m, decision prise
          au volant le 2 novembre et inchangee. */}
      <BandeauInfoSignalement
        report={infoSignalement?.report ?? null}
        distanceM={infoSignalement?.distanceM ?? 0}
        top={
          (navBounds.bannerBottom > 0
            ? navBounds.bannerBottom
            : insets.top + HEADER_HEIGHT + (topBlockH || HIT_SIZE)) + spacing.sm
        }
        left={spacing.md + 72}
        right={spacing.lg + fabPrimarySize + spacing.md}
        /* EN MODE REDUIT, LA PASTILLE S'ALIGNE SUR LE COMPTEUR DE VITESSE — demande d'arsanne
         * du 17 novembre : << ca devienne un icone reduit au-dessus de 0 km/h >>. Le compteur
         * est pose a `spacing.md` par NavigationOverlay ; la pastille prend la meme marge, et
         * sa hauteur la place juste au-dessus de lui. */
        leftReduit={spacing.md}
        /* PENDANT LE TRAJET, LA PASTILLE N'EST PLUS DESSINEE ICI mais dans la colonne de
         * navigation (point 2 du 22 novembre, voir `pastilleAlerte` plus haut). Cette instance
         * garde la BARRE, qui reste large et en haut.
         *
         * HORS TRAJET, ELLE GARDE LES DEUX : la colonne de navigation n'existe pas, et une
         * pastille qu'on ne dessine plus serait un reglage coupe sans aucune trace a l'ecran —
         * exactement ce que l'etat reduit existe pour eviter depuis le 17 novembre. */
        mode={navigating ? 'barre' : 'tout'}
        /* UN SEUL REGLAGE, AFFICHE A DEUX ENDROITS. Cet interrupteur et la ligne << Alertes
         * actives >> du panneau de signalement lisent et ecrivent `approachAlertsEnabled` :
         * il n'y a pas deux etats a tenir d'accord, donc rien qui puisse se desynchroniser. */
        actif={approachAlertsEnabled}
        /* IL COUPE A LA RACINE, pas seulement l'affichage : ce meme reglage active le hook de
         * la VOIX. Couper l'un sans l'autre laisserait parler une alerte qu'on vient de faire
         * taire a l'ecran — exactement ce que le conducteur demande d'arreter. */
        onBasculer={(on) => {
          setApproachAlerts(on);
          setToast(t(on ? 'approach.alertsOn' : 'approach.alertsOff'));
        }}
      />


      {votingReport ? (
        /* En navigation, le bandeau d'instruction occupe le haut de l'ecran : la carte de vote
           se pose dessous plutot que par-dessus la consigne de conduite. */
        /* Plus d'enveloppe positionnee : depuis la maquette du 27 octobre, cette carte est une
           feuille basse — un Modal — qui se place elle-meme. La caler en haut de l'ecran n'a
           plus de sens, et les reglages paysage qui l'accompagnaient non plus. */
        <ReportVoteCard
          report={votingReport}
          pending={voteReport.isPending}
          message={voteMessage}
          distanceM={position ? haversine(position.lat, position.lon, votingReport.lat, votingReport.lon) : null}
          onConfirm={() => voteReport.mutate({ id: votingReport.id, vote: 'confirm' })}
          onAbsent={() => voteReport.mutate({ id: votingReport.id, vote: 'absent' })}
          onClose={closeVoteCard}
          colors={colors}
        />
      ) : null}

      <FeuilleRouteDeTerre
        trajet={terreOuverte && !navigating && selectedPlace ? (previewRoutes[selectedRouteIndex] ?? null) : null}
        goudronne={previewRoutes[rangGoudronne] ?? null}
        onGoudronne={() => choisirTrajet(rangGoudronne)}
        onYAller={() => {
          setTerreOuverte(false);
          startNavigation();
        }}
        onFermer={() => setTerreOuverte(false)}
      />
      {/* LA MEME MISE EN GARDE, INCHANGEE, pour un alternatif touche en roulant. */}
      <FeuilleRouteDeTerre
        trajet={altTerre && navigating ? { ...altTerre.route, durationS: resteS + altTerre.ecartS } : null}
        goudronne={nav.route ? { ...nav.route, durationS: resteS } : null}
        onGoudronne={() => setTerreNav(null)}
        onYAller={() => {
          if (altTerre) void prendreAlternatif(altTerre);
        }}
        onFermer={() => setTerreNav(null)}
      />

      {/* LES ECRANS DU SENS INTERDIT — voir components/SensInterdit.tsx. */}
      {barree && !incidents.annonce ? (
        <BandeauIncident
          annonce={annonceBarree}
          haut={(navBounds.bannerBottom || insets.top) + spacing.sm}
          onAnnuler={fermerBarree}
          onFermer={fermerBarree}
        />
      ) : null}
      {incidents.annonce ? (
        <BandeauIncident
          annonce={incidents.annonce}
          haut={(navBounds.bannerBottom || insets.top) + spacing.sm}
          onAnnuler={incidents.annuler}
          onFermer={incidents.fermer}
        />
      ) : null}
      <FeuilleSensSignale
        signalement={signalementSens}
        occupe={inverserSens.isPending || annulerSens.isPending}
        onInverser={() => {
          const r = signalementSens?.recu;
          if (r) inverserSens.mutate({ id: r.id, inverse: !signalementSens.inverse });
        }}
        onAnnuler={() => {
          if (signalementSens?.recu) annulerSens.mutate(signalementSens.recu.id);
          else {
            annulerDesRecuRef.current = true;
            setSignalementSens(null);
          }
        }}
        onTerminer={() => setSignalementSens(null)}
      />
      <FicheSensInterdit
        sens={ficheSens}
        onReponse={(toujoursLa) => {
          if (ficheSens) repondreSens.mutate({ id: ficheSens.id, toujoursLa });
          setFicheSens(null);
        }}
        onFermer={() => setFicheSens(null)}
        onLever={
          adminToken
            ? () => {
                if (ficheSens) leverSens.mutate(ficheSens.id);
                setFicheSens(null);
              }
            : undefined
        }
      />

      {/* MODULE EMPLOI (point 11 du client, 27 octobre). */}
      <JobsSheet
        visible={jobsOpen}
        onClose={() => setJobsOpen(false)}
        position={position}
        /* La liste se FERME avant que le formulaire ne s'ouvre, et se rouvre apres. Empiler
           deux Modal d'Android l'un sur l'autre est une source connue d'ennuis — la seconde
           fenetre n'apparait pas toujours au-dessus de la premiere — et l'on n'a rien a y
           gagner : on ne consulte pas la liste pendant qu'on redige son annonce. */
        onPublish={() => {
          setJobsOpen(false);
          setPublishJobOpen(true);
        }}
        onVip={() => {
          setJobsOpen(false);
          /* QUI A DEJA UN DOSSIER VA A SON DOSSIER. Un refus, lui, ramene a la presentation :
           * apres un refus la souscription est a refaire, et c'est par la qu'elle commence. */
          if (monAbonnement && monAbonnement.statut !== 'refuse') setVipAttenteOpen(true);
          else setVipOpen(true);
        }}
        onNavigate={(offre) => {
          /* « Itineraire » conduit a la fiche du lieu de l'offre, pas directement au guidage :
             le conducteur y retrouve la duree, le choix voiture/pied et le bouton de depart,
             comme pour n'importe quelle destination. Une offre d'emploi n'a pas a inventer un
             second chemin vers la navigation. */
          setJobsOpen(false);
          openPlace({
            name: offre.title,
            displayName: offre.company ?? offre.title,
            lat: offre.lat,
            lon: offre.lon,
            source: 'nominatim',
          });
        }}
      />
      <VipPresentationSheet
        visible={vipOpen}
        /* « Commencer l'enregistrement » ouvre le formulaire sur place. La presentation se ferme :
           le commercant a lu ce qu'il achete, il passe a l'acte. */
        onCommencer={() => {
          setVipOpen(false);
          setVipFormOpen(true);
        }}
        /* On revient a la page Emploi & VIP, d'ou l'on vient : la fleche de retour doit ramener
         * la ou le doigt a appuye, et non sur la carte. */
        onClose={() => {
          setVipOpen(false);
          setJobsOpen(true);
        }}
        colors={colors}
      />
      <PublishJobSheet
        visible={publishJobOpen}
        /* On revient d'ou l'on vient : fermer le formulaire ramene a la liste des offres, et
           non a la carte. L'employeur qui vient de publier veut verifier son annonce. */
        onClose={() => {
          setPublishJobOpen(false);
          setJobsOpen(true);
        }}
        position={position}
      />

      <ReportMenu
        visible={reportMenuOpen}
        onClose={() => setReportMenuOpen(false)}
        onPick={submitReport}
        onSensInterdit={signalerSensInterdit}
        colors={colors}
        /* LA CONDITION DES 20 M (point C du 18 novembre). La longueur du segment vient de
         * la manoeuvre en cours, ce qui en reste vient du suivi : la difference est ce que
         * le conducteur a deja parcouru depuis la derniere intersection. */
        enNavigation={navigating}
        avanceSegmentM={avanceDansSegmentM(nav.currentManeuver?.distanceM, nav.distanceToNextManeuverM)}
      />
      <SosPanel
        visible={sosOpen}
        onClose={() => setSosOpen(false)}
        onTowing={() => runCategoryShortcut('car repair', t('categories.items.towing'))}
        onMechanic={() => runCategoryShortcut('car repair workshop', t('categories.items.mechanic'))}
        onSharePosition={sharePosition}
        position={position}
        colors={colors}
      />
      <ProfilePanel
        visible={profileOpen}
        onClose={() => setProfileOpen(false)}
        colors={colors}
        position={position}
        // Choisir un lieu dans « Mes enregistrements » ouvre sa fiche, d'ou l'on peut le
        // corriger ou le retirer — c'est le chemin que le client demandait.
        onOpenPlace={(p) =>
          // `placeId` est indispensable : c'est lui qui fait reconnaitre la fiche comme
          // etant la notre, et qui ouvre « Modifier » et « Supprimer ».
          openPlace({ name: p.name, displayName: p.name, lat: p.lat, lon: p.lon, source: 'win', placeId: p.id })
        }
      />
      {/* LA CROIX FERME, LE CHEVRON REDUIT.
          Fermer arrete la recitation : un son qui continuerait sans rien a l'ecran pour le
          commander serait impossible a couper. Reduire la laisse jouer et la confie a la barre
          ci-dessous, qui porte alors la pause et la croix. */}
      <QiblaPanel
        visible={qiblaOpen}
        onClose={() => {
          setQiblaOpen(false);
          arreterCoran();
        }}
        onReduce={() => setQiblaOpen(false)}
        position={position}
        colors={colors}
      />

      {/* La Qibla reduite. Elle ne s'affiche que si une recitation tourne ET que le panneau
          est ferme — sinon elle doublerait les commandes deja presentes dedans.
          Pendant le guidage, elle remonte au-dessus du cadre du bas, comme la colonne. */}
      {!qiblaOpen ? (
        <QuranMiniBar
          bottom={
            navigating
              ? navColumnBottom
              : insets.bottom + spacing.xl
          }
          onOuvrir={() => setQiblaOpen(true)}
        />
      ) : null}
      {/* ECRAN 4 — LE FORMULAIRE, EN MODE SOUSCRIPTION VIP.
          C'est le MEME composant que l'enregistrement ordinaire, monte une seconde fois avec
          `vipPayant` : les champs, les photos, la video et le refus des doublons sont ceux qui
          fonctionnent depuis octobre. Il s'ouvre sur la position du commercant — la regle des
          quinze metres n'a de sens que mesuree depuis la ou il se tient. */}
      <AddPlaceSheet
        coords={vipFormOpen ? position : null}
        onClose={() => setVipFormOpen(false)}
        onSaved={onPlaceSaved}
        colors={colors}
        userFix={position ? { lat: position.lat, lon: position.lon, accuracyM: currentAccuracyM() } : null}
        vipPayant
        onVipSouscrire={(infos) => {
          setVipFormOpen(false);
          setVipDemande(infos);
        }}
      />

      {/* ECRAN 5 — LE PAIEMENT. */}
      <VipPaiementSheet
        demande={vipDemande}
        onClose={() => setVipDemande(null)}
        onEnvoye={() => {
          setVipDemande(null);
          setVipAttenteOpen(true);
        }}
        colors={colors}
      />

      {/* ECRAN 6 — L'ATTENTE. */}
      <VipAttenteSheet
        visible={vipAttenteOpen}
        onClose={() => setVipAttenteOpen(false)}
        colors={colors}
        /* RENOUVELER, C'EST REPASSER PAR LE PAIEMENT, avec la meme fiche et la position du
         * moment : le serveur remesure les quinze metres comme pour une premiere souscription,
         * et ajoute l'annee a la date de fin en cours — les jours restants ne sont pas perdus.
         *
         * LE BOUTON N'EXISTE QUE SI LES TROIS CONDITIONS SONT REUNIES : une fiche connue, une
         * echeance proche ou passee, et une position. Sans position, l'ecran explique qu'il
         * faut etre devant l'etablissement plutot que de proposer un bouton qui echouerait. */
        onRenouveler={
          monAbonnement &&
          position &&
          (monAbonnement.statut === 'expire' ||
            (monAbonnement.statut === 'actif' &&
              (joursAvant(monAbonnement.finLe) ?? 999) <= RENOUVELLEMENT_OUVERT_J))
            ? () => {
                setVipAttenteOpen(false);
                setVipDemande({
                  placeId: monAbonnement.placeId,
                  nom: monAbonnement.nomLieu,
                  lat: position.lat,
                  lon: position.lon,
                  precisionM: currentAccuracyM(),
                });
              }
            : undefined
        }
      />

      <AddPlaceSheet
        coords={addPlaceCoords}
        onClose={() => setAddPlaceCoords(null)}
        onSaved={onPlaceSaved}
        colors={colors}
        // La precision annoncee par le GPS sert a refuser un releve « ici » pris sur une
        // position du reseau mobile — l'origine du bureau de poste enregistre a 1 364 km.
        userFix={position ? { lat: position.lat, lon: position.lon, accuracyM: currentAccuracyM() } : null}
      />
      <AssistantPanel
        visible={assistant.open}
        listening={assistant.listening}
        status={assistant.status}
        heard={assistant.heard}
        onClose={assistant.close}
        colors={colors}
      />
      <StepsSheet
        visible={stepsOpen && navigating}
        route={nav.route}
        currentIndex={nav.maneuverIndex}
        lang={lang}
        onClose={() => setStepsOpen(false)}
        colors={colors}
      />
      <TripSummary trip={tripSummary} onClose={() => setTripSummary(null)} colors={colors} />
      <VoicePanel
        visible={voicePanelOpen}
        lang={lang}
        onClose={() => setVoicePanelOpen(false)}
        colors={colors}
      />
      <Toast message={toast} onHide={() => setToast(null)} />
      <TunisiaUnlockSheet
        visible={tnSheetOpen}
        onClose={() => setTnSheetOpen(false)}
        info={tunisia.info}
        loading={tunisia.loading}
        onRequest={tunisia.requestUnlock}
        onRefresh={() => void tunisia.refresh()}
        colors={colors}
      />

      {!navigating ? (
        /* MEME RAISON POUR LA FICHE. C'est l'autre moitie du geste << chercher un lieu >> :
           on tape, puis on ouvre. Une fiche qui echoue doit laisser la carte debout. */
        <SectionSure nom="Fiche du lieu" style={styles.erreurFiche}>
        <PlaceSheet
          place={selectedPlace}
          isFavorite={selectedPlace ? places.isFavorite(toBookmark(selectedPlace)) : false}
          onToggleFavorite={() => selectedPlace && places.toggleFavorite(toBookmark(selectedPlace))}
          onClose={closeSheet}
          colors={colors}
          hasUserPosition={!!position}
          /* Sans position, la fiche propose desormais de la demander plutot que de se taire.
             `getFix` reclame une mesure ponctuelle — et la permission si elle n'a jamais ete
             accordee, ce qui est le cas le plus frequent. */
          onRequestPosition={() => void getFix()}
          routes={previewRoutes}
          routesLoading={preview.isLoading && !navigating}
          // Un trajet EN COURS ne doit jamais afficher « Itineraire indisponible » : le client
          // a vu ce bandeau apparaitre alors qu'il roulait, trace affiche et 563 km restants.
          // C'est l'apercu d'itineraire qui echouait en arriere-plan, pas le trajet.
          routesError={preview.isError && !navigating}
          routeMode={routeMode}
          onRouteModeChange={setRouteMode}
          selectedRouteIndex={selectedRouteIndex}
          onSelectRoute={choisirTrajet}
          onStartNavigation={startNavigation}
          onHauteur={setHauteurFiche}
          onReduite={setFicheReduite}
          onSupprime={() => setToast(t('place.deleted'))}
        />
        </SectionSure>
      ) : null}
      <ConsentGate colors={colors} />
    </View>
  );
}

const styles = StyleSheet.create({
  /* LE CADRE D'ERREUR DE LA FICHE PREND LA PLACE DE LA FICHE : en bas, pas en haut.
   * Sans cela il se posait par-dessus le logo et la barre des langues, et le message — la
   * seule chose qui rende la panne rapportable — etait illisible. */
  erreurFiche: { position: 'absolute', left: 12, right: 12, bottom: 24 },
  root: { flex: 1 },
  top: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    gap: spacing.sm,
  },
  compassBtn: {
    position: 'absolute',
    left: spacing.lg,
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  compassGlyph: { fontSize: 21, lineHeight: 25 },
  // Fleche bleue sur pastille blanche, comme sur les cartes de navigation courantes. La
  // camera tourne avec la route : la fleche pointe donc toujours vers le haut.
  // Meme forme que sur le site : deux carres blancs empiles, coins arrondis, fin lisere.
  zoomBox: {
    position: 'absolute',
    left: spacing.lg,
    width: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    overflow: 'hidden',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  zoomBtn: { height: 44, alignItems: 'center', justifyContent: 'center' },
  zoomDivider: { height: 1 },
  zoomGlyph: { fontSize: 22, fontWeight: '600' as const, lineHeight: 26 },

  navPuck: {
    position: 'absolute',
    /* LA BOITE FAIT LA TAILLE DU HALO, PAS CELLE DE LA FLECHE. Les trois anneaux du 8 novembre
     * montent a 56 points de rayon, soit 112 de bout en bout, autour d'une fleche de 40. Tant
     * que la boite faisait 40, Android rognait les anneaux au bord de la vue : il n'en restait
     * qu'un carre de halo. */
    width: TAILLE_HALO,
    height: TAILLE_HALO,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  navResults: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    gap: spacing.sm,
  },
  // La liste de detour se ferme a la main, contrairement aux panneaux qui se referment seuls :
  // ici l'utilisateur est peut-etre en train de comparer deux stations-service, et rien ne doit
  // la lui retirer sous les yeux.
  navResultsClose: {
    alignSelf: 'flex-end',
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  voteCardWrap: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    alignItems: 'center',
  },
  pill: {
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: '100%',
  },
  pillText: { ...typography.caption, textAlign: 'center' },
  column: {
    position: 'absolute',
    right: spacing.lg,
    gap: spacing.md,
    alignItems: 'center',
  },
  // Pastilles RONDES et ombre diffuse, comme sur les cartes de navigation courantes. Le
  // filet dore de WIN est conserve mais affine (2,5 -> 1,5) : il signe encore l'application
  // sans lui donner l'air d'une rangee de cadres. Le rayon est pose en ligne, a partir de la
  // taille calculee — un rayon fixe ne resterait rond que sur un seul gabarit d'ecran.
  fab: {
    width: HIT_SIZE,
    height: HIT_SIZE,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  fabPrimary: { width: 64, height: 64, borderWidth: 0 },
  fabGlyph: { fontSize: 24, lineHeight: 28 },
  sosGlyph: { fontSize: 12, lineHeight: 14, fontWeight: '800' as const, color: '#fff', letterSpacing: 0.5 },
  qiblaLabel: { fontSize: 11, lineHeight: 13, fontWeight: '800' as const, letterSpacing: 0.2 },
});
