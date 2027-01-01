import { apres } from '../utils/minuterie';
import { speakGuidance, stopSpeaking } from '../speech/voice';
import { clipDistance, clipManoeuvre, type CleVoix } from '../speech/voixKab';
import { memeDebut, suivre, SUIVI_NEUF, type Releve, type Suivi } from './horsTrajet';
import { envoyerJournal, noter, noterDuree } from './journalTrajet';
import { commencer, GARDE_NEUVE, juger, positionVue, terminer, type Garde, type Raison } from './recalcul';
import { EST_SORTIE } from './manoeuvreRatee';
import {
  phraseItineraireQuitte,
  phraseItineraireRecalcule,
} from './instructions';
import { useSpokenLanguage } from '../speech/useSpokenLanguage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { localizedInstruction, lowerFirst, spokenDistance } from './instructions';
import {
  fetchRoute,
  locateOnRoute,
  traveledMeters,
  type Maneuver,
  type Route,
  type RouteLocation,
  type RouteMode,
} from './routing';
import {
  ENGAGEMENT_NEUF,
  prochainEtatEngagement,
  virageEngage,
  type EtatEngagement,
} from './engagementVirage';
import { bearing, haversine, pointAu, type Language } from '../shared';
import { useSession } from '../store/session';

type Coords = { lat: number; lon: number };

/* A-T-ON QUITTE LE TRAJET ? La reponse vit dans horsTrajet.ts depuis le 29 decembre, hors de React :
 * elle est faite de seuils, et des seuils se reglent au simulateur, pas a la relecture. */
/* L'ANTI-BOUCLE ET LES SIX RAISONS VIVENT DANS recalcul.ts : tout changement de trajet passe par
 * `demanderRecalcul`, plus bas, et par rien d'autre. */

/** Au-dela, la pastille de recalcul est forcement bloquee : voir le `useEffect` qui s'en sert. */
const PLAFOND_RECALCUL_MS = 25_000;

/**
 * Au-dela, un recalcul est ANORMALEMENT lent et on le dit (point 15.A du client).
 *
 * Trois secondes, sa valeur. Un recalcul Valhalla prend moins de deux secondes, meme sur une
 * 3G algerienne : au-dela, ce n'est presque jamais le calcul, c'est le reseau. En deca,
 * l'attente est normale et l'annoncer ferait douter sans raison.
 */
const RECALCUL_LENT_MS = 3_000;


/**
 * PRE-CALCUL ANTICIPATIF (point 10C du client, 27 octobre).
 *
 * A un kilometre d'une sortie, on calcule DEJA l'itineraire qu'il faudrait si on la ratait, et
 * on le garde de cote. Si elle est effectivement ratee, on l'affiche sans aucun appel reseau —
 * c'est ce qui fait passer le recalcul de deux ou trois secondes a l'affichage immediat que le
 * client demande.
 *
 * D'OU PART CET ITINERAIRE, PUISQUE LE CONDUCTEUR N'A PAS ENCORE RATE SA SORTIE ? D'un point
 * DEVINE : celui de la sortie, prolonge de trois cents metres dans le sens de la voie rapide.
 * C'est exactement la ou l'on se trouve quand on vient de passer devant sans la prendre, et
 * Valhalla raccrochera ce point a la route reelle.
 *
 * La devinette n'est pas un pari : l'itineraire du cache est affiche TOUT DE SUITE, puis un
 * calcul exact depuis la position reelle part en arriere-plan et le remplace des qu'il arrive.
 * Le conducteur voit une reponse immediate, et elle se corrige d'elle-meme en une seconde.
 */
const PRECALCUL_DISTANCE_M = 1_000;
/** Longueur dont on prolonge la voie rapide au-dela de la sortie, pour deviner le point de repli. */
const PRECALCUL_DEPASSEMENT_M = 300;

/** Distances d'annonce, exprimees en SECONDES de trajet puis bornees : a 120 km/h une
 * consigne donnee a 200 m arrive trop tard pour changer de file, et en ville la meme
 * consigne a 800 m ferait tourner au mauvais carrefour. Ce sont les deux temps de v83
 * (« dans 400 metres, tournez a droite », puis « tournez a droite »). */
const PRE_ANNOUNCE_S = 18;
const PRE_ANNOUNCE_MIN_M = 200;
const PRE_ANNOUNCE_MAX_M = 800;
const FINAL_ANNOUNCE_S = 4;
const FINAL_ANNOUNCE_MIN_M = 60;
const FINAL_ANNOUNCE_MAX_M = 180;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/**
 * Etat vivant d'une navigation guidee : calcule l'itineraire au demarrage, avance de
 * manoeuvre en manoeuvre au fil de la position GPS, annonce vocalement chaque manoeuvre
 * a venir — une premiere fois a distance, une seconde au moment d'agir — et recalcule
 * automatiquement des qu'un ecart soutenu au trace est detecte.
 *
 * La progression est suivie EN CONTINU le long du trace, pas de manoeuvre en manoeuvre :
 * la distance restante et l'heure d'arrivee descendent seconde apres seconde, au lieu de
 * rester figees puis de sauter d'un coup au passage d'un carrefour.
 */
export function useNavigationSession(params: {
  active: boolean;
  position: Coords | null;
  destination: Coords | null;
  mode: RouteMode;
  lang: Language;
  /** Itineraire deja calcule (apercu choisi dans la fiche du lieu) : evite un
   * appel reseau redondant pile au moment ou l'utilisateur demarre. */
  initialRoute?: Route | null;
  /** Acces a la vitesse instantanee, en m/s, sans passer par un rendu React : elle sert
   * a decider QUAND annoncer une manoeuvre. Voir useLiveLocation. */
  getSpeedMps?: () => number;
  /** Cap au sol courant, en degres, ou `undefined` a l'arret. Transmis au moteur d'itineraire
   * lors d'un recalcul pour qu'il reparte dans le sens de la marche. */
  getHeading?: () => number | undefined;
  /** Precision annoncee par le GPS, en metres. Elle ouvre la tolerance de suivi : voir
   * DEVIATION_BANDS. Sans elle, on retombe sur le seuil lie a la vitesse. */
  getAccuracyM?: () => number;
  /**
   * Barrages et routes coupees signales par les utilisateurs, a contourner au recalcul
   * (point 5F du client). Lu par une fonction et non par une propriete : la liste change a
   * chaque signalement recu en temps reel, et le guidage ne doit pas repartir de zero pour
   * autant.
   */
  getAvoidPoints?: () => {
    points: { lat: number; lon: number }[];
    /** Au moins un de ces points est une route bloquee CONFIRMEE (point 12 du client). */
    blocage: boolean;
    /** Bouchons et accidents deja evites : un recalcul ne doit pas y ramener. */
    zones: { lat: number; lon: number }[];
  };
}) {
  const {
    active,
    position,
    destination,
    mode,
    lang,
    initialRoute,
    getSpeedMps,
    getHeading,
    getAccuracyM,
    getAvoidPoints,
  } = params;
  const [route, setRoute] = useState<Route | null>(null);
  const [maneuverIndex, setManeuverIndex] = useState(0);
  const [traveledM, setTraveledM] = useState(0);
  /** Projection de la position sur le trace. Publiee parce que la carte en a besoin pour
   * couper l'itineraire en deux : la part deja parcourue et celle qui reste. */
  const [progress, setProgress] = useState<RouteLocation | null>(null);
  const [recalculating, setRecalculating] = useState(false);

  /**
   * PLAFOND DE SECURITE : la pastille ne peut PAS rester levee plus de vingt-cinq secondes.
   *
   * POURQUOI UNE SECONDE BARRIERE alors que la premiere suffit. `loadRoute` rabaisse l'etat
   * dans un `finally`, et depuis le 14 novembre l'appel reseau a une echeance, donc ce
   * `finally` finit toujours par s'executer. Ce garde-fou ne sert a rien — tant que la premiere
   * barriere tient.
   *
   * CE QUE COUTE SA DEFAILLANCE justifie pourtant de doubler. Cet etat ne fait pas qu'afficher
   * une pastille : il MASQUE le guidage de voie et le message d'echec. Reste-t-il leve, et
   * l'application devient un ecran mort qui affiche << Recalcul en cours >> jusqu'a ce qu'on la
   * tue — au volant, sur la route. C'est exactement ce qu'arsanne a vu le 14 novembre.
   *
   * VINGT-CINQ SECONDES, parce que l'echeance la plus longue d'un calcul en vaut seize : ce
   * plafond ne peut donc se declencher QUE si quelque chose d'autre a casse. Il ne raccourcit
   * aucune attente legitime, il interdit seulement l'attente infinie.
   */
  useEffect(() => {
    if (!recalculating) return;
    return apres(PLAFOND_RECALCUL_MS, () => setRecalculating(false));
  }, [recalculating]);
  /**
   * Le recalcul dure-t-il ANORMALEMENT longtemps ? (point 15.A du client : trois secondes.)
   *
   * Separe de `recalculating` parce qu'il ne dit pas la meme chose. Le premier dit << je
   * travaille >>, ce qui rassure ; celui-ci dit << ca ne devrait pas prendre si longtemps >>,
   * ce qui informe. Les confondre obligerait a choisir entre inquieter tout de suite et ne
   * jamais rien dire.
   *
   * Trois secondes, valeur du client : en deca, l'attente est normale et l'annoncer ferait
   * douter sans raison. Au-dela, c'est presque toujours le reseau — un recalcul Valhalla prend
   * moins de deux secondes, meme sur une 3G algerienne.
   */
  const [recalculLent, setRecalculLent] = useState(false);
  const [error, setError] = useState(false);

  const routeRef = useRef<Route | null>(null);
  const maneuverIndexRef = useRef(0);
  /** Le virage en cours d'approche et le plus pres qu'on en ait ete — voir engagementVirage.ts. */
  const engagementRef = useRef<EtatEngagement>(ENGAGEMENT_NEUF);
  /** Index du segment ou l'on se trouvait a la mesure precedente : point de depart de la
   * recherche suivante (voir locateOnRoute). */
  const segmentHintRef = useRef<number | undefined>(undefined);
  /** La pastille de lenteur a ete montree pendant un calcul discret : il faudra l'eteindre. */
  const lenteurDite = useRef(false);
  /** Ce que horsTrajet sait du suivi : derniere position rattachee, ecarts a la suite. */
  const suiviRef = useRef<Suivi>(SUIVI_NEUF);
  /** La manoeuvre dont on a deja dit qu'elle etait ratee. */
  const rateeDiteRef = useRef<Route['maneuvers'][number] | null>(null);
  /** Qui a le droit de recalculer maintenant — voir recalcul.ts. */
  const gardeRef = useRef<Garde>(GARDE_NEUVE);
  /** Chaque calcul prend un numero ; une reponse dont le numero est passe ne touche plus a rien. */
  const numeroRef = useRef(0);
  /** Distance au trace et progression de la derniere mesure, pour le journal. */
  const releveRef = useRef<Releve | null>(null);
  const positionRef = useRef(position);
  positionRef.current = position;
  /* L'annonce de sortie ratee est prononcee depuis le suivi, qui tourne hors du rendu React.
   * Elle a donc besoin de la langue parlee et du reglage de voix par REFERENCE : les lire
   * directement figerait les valeurs du premier rendu pour toute la navigation. */
  const direManoeuvreRateeRef = useRef<(sortie: boolean) => void>(() => {});

  /**
   * Itineraire de repli prepare a l'avance, et la sortie pour laquelle il l'a ete.
   *
   * `pour` est l'index de forme de la manoeuvre visee : il identifie la sortie sans ambiguite
   * et permet de jeter le cache des qu'on en vise une autre. `enCours` empeche de relancer le
   * meme calcul a chaque mesure GPS pendant tout le kilometre d'approche.
   */
  const repliRef = useRef<{ pour: number | null; route: Route | null; enCours: boolean }>({
    pour: null,
    route: null,
    enCours: false,
  });
  /* Le suivi tourne hors du rendu React : il appelle le pre-calcul par reference, sinon il
   * figerait la version construite au premier rendu, avec sa destination d'alors. */
  const preparerRepliRef = useRef<(depart: Coords, pour: number) => Promise<void>>(async () => {});
  const initialRouteRef = useRef<Route | null>(null);
  const getSpeedRef = useRef(getSpeedMps);
  const getHeadingRef = useRef(getHeading);
  getHeadingRef.current = getHeading;
  /* Preferences du conducteur, lues par une reference : `loadRoute` ne doit pas etre
   * recree — donc le guidage relance — parce qu'une case a ete cochee. */
  const prefsRef = useRef(useSession.getState().routePrefs);
  prefsRef.current = useSession((s) => s.routePrefs);
  const getAvoidRef = useRef(getAvoidPoints);
  getAvoidRef.current = getAvoidPoints;
  /* Vitesse et precision sont lues par reference DANS l'effet de suivi. C'est volontaire : cet
   * effet ne doit se declencher qu'a l'arrivee d'une position, jamais a un simple rendu. S'il
   * figurait dans ses dependances, un rendu de plus — un changement de theme, une pastille qui
   * se met a jour — compterait un second point d'ecart pour la MEME mesure GPS, et le recalcul
   * partirait deux fois plus vite que prevu. */
  const getAccuracyRef = useRef(getAccuracyM);
  getAccuracyRef.current = getAccuracyM;
  getSpeedRef.current = getSpeedMps;
  useEffect(() => {
    initialRouteRef.current = initialRoute ?? null;
  }, [initialRoute]);

  /** Etape d'annonce deja franchie pour la manoeuvre a venir : 0 = rien dit,
   * 1 = annonce a distance, 2 = annonce finale. Remis a zero a chaque manoeuvre. */
  const announcedForRef = useRef({ index: -1, stage: 0 });
  /** La consigne de depart n'a ete donnee qu'une fois pour cet itineraire. */
  const departureSaidRef = useRef(false);

  /**
   * `memeDebut` : ce trajet commence exactement comme celui qu'il remplace. Le conducteur ne doit
   * alors rien voir ni entendre — ni la consigne de depart redite, ni le prochain virage annonce
   * une deuxieme fois.
   *
   * `enChemin` : ce trajet a commence ailleurs, et l'on s'y trouve deja au milieu — le trajet remis par
   * « Annuler », un alternatif du depart. Il se reprend la ou l'on est : sans cela la voix redisait
   * << dirigez-vous vers le nord >> a quarante kilometres du point de depart.
   */
  const applyRoute = useCallback((next: Route | null, memeDebut = false, enChemin = false) => {
    const annonce = announcedForRef.current;
    const deja = memeDebut && annonce.index === maneuverIndexRef.current + 1 ? annonce.stage : 0;
    setRoute(next);
    setManeuverIndex(0);
    setTraveledM(0);
    setProgress(null);
    segmentHintRef.current = undefined;
    suiviRef.current = SUIVI_NEUF;
    announcedForRef.current = memeDebut ? { index: 1, stage: deja } : { index: -1, stage: 0 };
    departureSaidRef.current = memeDebut || enChemin;
    /* TOUT DE SUITE, et non au rendu suivant : une position recue entre les deux se mesurait contre
     * l'ancien trace, et pouvait redemander un recalcul que l'on venait de faire. */
    routeRef.current = next;
    maneuverIndexRef.current = 0;
    engagementRef.current = ENGAGEMENT_NEUF;
    const ici = positionRef.current;
    if (!enChemin || !next || !ici) return;
    const ou = locateOnRoute([ici.lon, ici.lat], next.geometry);
    const index = Math.max(0, next.maneuvers.findLastIndex((m) => m.shapeIndex <= ou.segmentIndex));
    segmentHintRef.current = ou.segmentIndex;
    maneuverIndexRef.current = index;
    setManeuverIndex(index);
    setTraveledM(traveledMeters(next, ou));
    setProgress(ou);
  }, []);

  /** `premier` : le calcul de depart. Les recalculs en roulant, eux, sont presses — voir
   * l'option `quick`, qui raccourcit l'attente et reessaie une fois. */
  const loadRoute = useCallback(
    /**
     * `silencieux` : calculer sans RIEN montrer — correction C3 du 11 novembre.
     *
     * Le recalcul proactif, celui que declenche une route barree confirmee par deux temoins,
     * doit se faire << en arriere-plan, aucune notification UI >>. Il ne touche donc pas a
     * `recalculating`, qui est l'etat dont vit la pastille a l'ecran.
     *
     * L'ETAT N'EST PAS SEULEMENT UN AFFICHAGE : `recalculating` masque aussi le guidage de voie
     * et fait place a la pastille dans le bandeau. Le laisser monter pour un calcul silencieux
     * ferait donc clignoter le bandeau sans explication — ce qui est precisement le contraire
     * de << discretement >>.
     */
    async (
      from: Coords,
      premier = false,
      allure: 'visible' | 'discret' | 'muet' = 'visible',
      ancien: Route | null = routeRef.current,
    ): Promise<boolean> => {
      if (!destination) return false;
      const numero = ++numeroRef.current;
      const perime = () => numero !== numeroRef.current;
      /* TROIS ALLURES. `visible` : le depart, et une manoeuvre vraiment ratee — le conducteur attend
       * une explication. `muet` : un blocage confirme devant ; son bandeau le dira. `discret` : on
       * semble avoir quitte le trajet, sans en etre sur. << Comparer le nouveau trajet a l'ancien. Si
       * les 300 premiers metres sont les memes, remplacer le trajet sans bandeau ni voix. >> */
      const silencieux = allure !== 'visible';
      const evitement = getAvoidRef.current?.() ?? { points: [], blocage: false, zones: [] };
      if (!silencieux) {
        setRecalculating(true);
        setRecalculLent(false);
      }
      /* Le minuteur arme l'avertissement, il n'interrompt RIEN. Couper le calcul a trois
       * secondes ferait echouer un recalcul qui allait aboutir a la quatrieme — et le
       * conducteur, lui, roule toujours. On previent, on n'abandonne pas. */
      /* L'AVERTISSEMENT DE LENTEUR N'EST PAS ARME EN MODE SILENCIEUX : il n'a de sens que si
       * quelque chose est affiche. Prevenir que << la connexion est lente >> au sujet d'un
       * calcul dont le conducteur ignore l'existence ne lui apprendrait rien et l'inquieterait. */
      const lenteur =
        allure === 'muet'
          ? null
          : setTimeout(() => {
              lenteurDite.current = true;
              setRecalculating(true);
              setRecalculLent(true);
            }, RECALCUL_LENT_MS);
      try {
        const { primary } = await fetchRoute({
          from,
          to: destination,
          mode,
          narrationLanguage: lang === 'en' ? 'en-US' : 'fr-FR',
          alternates: 0,
          // Le cap n'est transmis qu'en mouvement : a l'arret, le GPS en renvoie un aleatoire,
          // et contraindre le depart dans une direction inventee donnerait un trajet absurde.
          heading: getHeadingRef.current?.() ?? undefined,
          // Un recalcul en route doit respecter les memes preferences que le trajet d'origine,
          // sinon un detour ramenerait le conducteur sur une piste qu'il a demande d'eviter.
          prefs: prefsRef.current,
          quick: !premier,
          // Contourner ce que les utilisateurs ont signale comme coupe. Sans cela, le recalcul
          // declenche par un barrage renvoie droit sur ce meme barrage.
          avoid: evitement.points,
          /* Un contournement de route bloquee n'est pas un recalcul ordinaire : il exige la
           * nationale et refuse les pistes (point 12 du client, 28 octobre). */
          blocage: evitement.blocage,
          zones: evitement.zones,
        });
        /* UNE AUTRE DESTINATION, OU LE CHOIX DU CONDUCTEUR, EST PASSE ENTRE-TEMPS : cette reponse parle
         * d'un trajet qui n'existe plus. Elle le ramenait sur l'ancien. */
        if (perime()) return false;
        setError(false);
        const pareil = !premier && ancien !== null && memeDebut(primary, ancien);
        applyRoute(primary, pareil);
        /* CONFIRMATION VOCALE D'UN RECALCUL REUSSI (point 15.A). Jamais au premier calcul : la
         * consigne de conduite suit immediatement et dit deja que le guidage a pris. Apres un
         * recalcul, en revanche, rien ne parlait — le conducteur voyait le trace changer sans
         * savoir si le calcul avait abouti. */
        if (!premier && !pareil && allure === 'discret') {
          /* Le trajet change vraiment : la pastille le dit apres coup, et tient ses deux secondes. */
          setRecalculating(true);
          setTimeout(() => setRecalculating(false), 60);
        }
        if (!premier && !pareil && voiceRef.current) {
          /* << A chaque recalcul, la cause est annoncee. >> Une manoeuvre ratee s'est deja dite avant le
           * calcul ; un trajet quitte sans qu'on en soit sur se dit ici, une fois la reponse connue. Un
           * blocage (`muet`) a son propre bandeau et sa propre phrase. */
          if (allure === 'visible') {
            speakGuidance(
              phraseItineraireRecalcule(spokenLangRef.current),
              spokenLangRef.current,
              ['itineraireRecalcule'],
              langueAppRef.current,
            );
          } else if (allure === 'discret') {
            speakGuidance(
              phraseItineraireQuitte(spokenLangRef.current),
              spokenLangRef.current,
              ['itineraireRecalcule'],
              langueAppRef.current,
            );
          }
        }
        return true;
      } catch {
        if (!perime()) setError(true);
        return false;
      } finally {
        if (lenteur) clearTimeout(lenteur);
        if (perime()) return false;
        setRecalculLent(false);
        if (allure === 'visible') setRecalculating(false);
        else if (lenteurDite.current) setRecalculating(false);
        lenteurDite.current = false;
      }
    },
    [destination, mode, lang, applyRoute],
  );

  /**
   * LA SEULE PORTE PAR LAQUELLE LE TRAJET CHANGE EN ROULANT — document « 11 corrections », 2.2.
   *
   * Deux facons de changer : calculer depuis ici (`allure`), ou appliquer un trajet deja calcule
   * (`pret`) — le detour que le serveur a trouve, l'alternatif que le conducteur a choisi. Rend `false`
   * quand la demande est refusee ; l'appelant la reposera s'il y a lieu. Chaque demande s'ecrit.
   */
  const demanderRecalcul = useCallback(
    (
      raison: Raison,
      ou: Coords,
      quoi: {
        allure?: 'visible' | 'discret' | 'muet';
        ancien?: Route | null;
        pret?: Route;
        /** `pret` part d'ailleurs, et l'on s'y trouve deja : voir applyRoute. */
        enChemin?: boolean;
        /** Un trajet de repli est deja a l'ecran : meme sans reseau, le trajet a change. */
        dejaChange?: boolean;
      } = {},
    ): boolean => {
      const t = Date.now();
      const issue = juger(gardeRef.current, raison, t);
      const le = new Date(t).toISOString();
      noter({
        le,
        raison,
        issue,
        lat: Number(ou.lat.toFixed(5)),
        lon: Number(ou.lon.toFixed(5)),
        distanceM: releveRef.current ? Math.round(releveRef.current.distanceM) : null,
        precisionM: Math.round(getAccuracyRef.current?.() ?? 0),
        vitesseKmh: Math.round((getSpeedRef.current?.() ?? 0) * 3.6),
        progressionM: releveRef.current ? Math.round(releveRef.current.avanceM) : null,
        calculMs: quoi.pret ? 0 : null,
        fois: 1,
      });
      if (issue !== 'accepte') return false;

      const ancien = quoi.ancien === undefined ? routeRef.current : quoi.ancien;
      if (quoi.pret) {
        /* Un calcul encore en route ne doit pas revenir par-dessus. */
        numeroRef.current += 1;
        setRecalculating(false);
        setRecalculLent(false);
        setError(false);
        applyRoute(quoi.pret, !quoi.enChemin && ancien !== null && memeDebut(quoi.pret, ancien), quoi.enChemin);
        gardeRef.current = terminer(gardeRef.current, true, t);
        return true;
      }
      gardeRef.current = commencer(gardeRef.current, t);
      const numero = numeroRef.current + 1;
      void loadRoute(ou, false, quoi.allure ?? 'visible', ancien).then((reussi) => {
        if (numero !== numeroRef.current) return;
        gardeRef.current = terminer(gardeRef.current, reussi || quoi.dejaChange === true, Date.now());
        noterDuree(le, Date.now() - t);
      });
      return true;
    },
    [loadRoute, applyRoute],
  );
  const demanderRecalculRef = useRef(demanderRecalcul);
  demanderRecalculRef.current = demanderRecalcul;

  /** La demande passerait-elle ? Evite de faire calculer au serveur un detour qu'on refusera. */
  const recalculPossible = useCallback((raison: Raison) => juger(gardeRef.current, raison, Date.now()) === 'accepte', []);

  /**
   * Prepare l'itineraire de repli d'une sortie, en silence (point 10C du client).
   *
   * Rien n'est affiche, aucun indicateur de recalcul ne s'allume : le conducteur ne doit pas
   * voir l'application douter d'une sortie qu'il n'a pas encore ratee. Un echec est ignore —
   * si le repli n'est pas pret au moment du besoin, on retombe simplement sur le recalcul
   * ordinaire, qui fonctionnait deja.
   */
  const preparerRepli = useCallback(
    async (depart: Coords, pour: number) => {
      if (!destination) return;
      const evitement = getAvoidRef.current?.() ?? { points: [], blocage: false, zones: [] };
      repliRef.current = { pour, route: null, enCours: true };
      try {
        const { primary } = await fetchRoute({
          from: depart,
          to: destination,
          mode,
          narrationLanguage: lang === 'en' ? 'en-US' : 'fr-FR',
          alternates: 0,
          prefs: prefsRef.current,
          quick: true,
          avoid: evitement.points,
          blocage: evitement.blocage,
          zones: evitement.zones,
        });
        // La sortie visee a pu changer pendant l'appel : on ne garde le resultat que s'il
        // concerne toujours celle qu'on surveille.
        if (repliRef.current.pour === pour) repliRef.current = { pour, route: primary, enCours: false };
      } catch {
        repliRef.current = { pour, route: null, enCours: false };
      }
    },
    [destination, mode, lang],
  );
  preparerRepliRef.current = preparerRepli;

  // Changement de langue PENDANT le trajet : les consignes basculent tout de suite grace aux
  // phrases locales (localizedInstruction). Le trajet, lui, NE SE RECALCULE PLUS : ce n'est pas
  // l'une des six raisons du document « 11 corrections ».
  /** Langue des annonces vocales : celle de l'application, ou le francais si le telephone n'a
   * pas la voix correspondante. Le TEXTE affiche, lui, reste toujours dans la langue choisie. */
  const spokenLang = useSpokenLanguage(lang);

  /* Refs plutot que dependances : `loadRoute` est memorisee, et la recreer a chaque bascule du
   * guidage vocal relancerait les effets qui en dependent — en pleine navigation. */
  const spokenLangRef = useRef(spokenLang);
  spokenLangRef.current = spokenLang;
  /* ET LA LANGUE CHOISIE, SANS REPLI — les enregistrements derija n'ont pas besoin d'une voix
   * installee pour etre joues, et c'est elle que speakGuidance interroge pour eux. */
  const langueAppRef = useRef(lang);
  langueAppRef.current = lang;
  /* Le reglage de voix est lu plus bas dans ce fichier : la ref est declaree ici, remplie
   * la-bas, et lue plus tard encore — au retour d'un appel reseau, donc apres le rendu. */
  const voiceRef = useRef(false);

  // Demarrage / arret de la session, et RE-demarrage si la destination change en cours de route
  // (ex. l'utilisateur cherche une autre categorie via l'assistant vocal pendant la navigation
  // et choisit un nouveau lieu) — cle sur les coordonnees plutot que sur `active` seul, sinon un
  // changement de destination alors qu'on navigue deja (active reste `true`) ne se voyait jamais.
  // Volontairement PAS sur `position` : un seul calcul par destination, pas a chaque frappe GPS.
  useEffect(() => {
    /* << NOUVELLE DESTINATION : effacer entierement l'ancienne navigation >> — trace, progression,
     * repli prepare, calcul en cours, delais. Un calcul encore en route perd son numero ici. */
    numeroRef.current += 1;
    gardeRef.current = GARDE_NEUVE;
    releveRef.current = null;
    rateeDiteRef.current = null;
    repliRef.current = { pour: null, route: null, enCours: false };
    setRecalculating(false);
    setRecalculLent(false);
    setError(false);
    if (routeRef.current) stopSpeaking();
    if (active && position && destination) {
      if (initialRouteRef.current) {
        applyRoute(initialRouteRef.current);
        initialRouteRef.current = null;
      } else {
        applyRoute(null);
        void loadRoute(position, true);
      }
    }
    if (!active) {
      applyRoute(null);
      stopSpeaking();
      void envoyerJournal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, destination?.lat, destination?.lon]);

  useEffect(() => {
    routeRef.current = route;
  }, [route]);
  useEffect(() => {
    maneuverIndexRef.current = maneuverIndex;
  }, [maneuverIndex]);

  // Avancement de manoeuvre, progression continue et detection de deviation, a chaque
  // nouvelle position GPS.
  useEffect(() => {
    if (!active || !position) return;
    const currentRoute = routeRef.current;
    if (!currentRoute) return;
    const here: [number, number] = [position.lon, position.lat];

    const located = locateOnRoute(here, currentRoute.geometry, segmentHintRef.current);
    segmentHintRef.current = located.segmentIndex;
    const traveled = traveledMeters(currentRoute, located);
    setTraveledM(traveled);
    setProgress(located);

    /* UNE MANOEUVRE EST FRANCHIE QUAND LE VIRAGE EST PRIS, et non quand on s'en approche.
     *
     * Deux chemins, et ils ne se recouvrent pas. Le premier est la regle du document de
     * decembre : on ATTEINT le point du virage, puis on s'en ELOIGNE (engagementVirage.ts,
     * qui porte le defaut qu'elle repare — les fleches s'eteignaient trente metres trop
     * tot). Le second est l'avancee sur le trace, qui reste indispensable dans un virage
     * serre ou le GPS ne repasse parfois jamais pres du point theorique.
     *
     * LA BOUCLE GERE LE CAS, RARE, ou une mise a jour GPS saute plusieurs manoeuvres tres
     * rapprochees d'un coup. En avancant, on repart d'une memoire vierge : le plus pres
     * qu'on ait ete du virage qu'on vient de prendre ne doit rien dire du suivant. */
    /* LE CAP ET LA VITESSE DU MOMENT, lus ici et nulle part ailleurs dans cet effet.
     *
     * Le document de decembre fait du CAP le deuxieme critere d'engagement — << ou son cap a
     * change d'au moins 35 degres au niveau du virage >> — et la VITESSE son garde-fou : a
     * l'arret, le cap rendu par Android est du bruit, et s'arreter au feu juste avant le
     * carrefour doit laisser les fleches clignoter. */
    const speedMps = getSpeedRef.current?.() ?? 0;
    const capDeg = getHeadingRef.current?.() ?? null;
    const mouvement = { capDeg, vitesseMps: speedMps };

    let idx = maneuverIndexRef.current;
    let engagement = engagementRef.current;
    while (true) {
      const next = currentRoute.maneuvers[idx + 1];
      if (!next) break;
      const distanceAuPoint = haversine(position.lat, position.lon, next.point[1], next.point[0]);
      engagement = prochainEtatEngagement(engagement, idx + 1, distanceAuPoint, capDeg);
      const passedByProgress = located.segmentIndex >= next.shapeIndex;
      if (!virageEngage(engagement, distanceAuPoint, mouvement) && !passedByProgress) break;
      idx += 1;
      engagement = ENGAGEMENT_NEUF;
    }
    engagementRef.current = engagement;
    if (idx !== maneuverIndexRef.current) setManeuverIndex(idx);

    /* A UN KILOMETRE D'UNE SORTIE, on prepare deja l'itineraire du cas ou elle serait ratee
     * (point 10C). Le point de depart devine est celui de la sortie prolonge de trois cents
     * metres dans le sens de la voie rapide — la ou l'on se trouve quand on vient de passer
     * devant sans la prendre. */
    const manoeuvreSuivante = currentRoute.maneuvers[idx + 1];
    if (manoeuvreSuivante && EST_SORTIE.has(manoeuvreSuivante.type)) {
      const marque = manoeuvreSuivante.shapeIndex;
      const restantJusquA = (currentRoute.cumulativeM[marque] ?? 0) - traveled;
      const dejaPret = repliRef.current.pour === marque;
      if (restantJusquA > 0 && restantJusquA <= PRECALCUL_DISTANCE_M && !dejaPret) {
        const forme = currentRoute.geometry;
        const avant = forme[Math.max(0, marque - 2)];
        const sortie = forme[marque];
        if (avant && sortie) {
          // Le cap de la VOIE RAPIDE, pris juste avant la sortie : c'est la direction qu'on
          // garde si on ne la prend pas.
          const cap = bearing(avant[1], avant[0], sortie[1], sortie[0]);
          const repli = pointAu(sortie[1], sortie[0], cap, PRECALCUL_DEPASSEMENT_M);
          void preparerRepliRef.current(repli, marque);
        }
      }
    } else if (repliRef.current.pour !== null && !repliRef.current.enCours) {
      // Plus aucune sortie en vue : le repli prepare n'a plus d'objet.
      repliRef.current = { pour: null, route: null, enCours: false };
    }

    /* A-T-ON QUITTE LE TRAJET ? — document << Recalcul fiable >>, point 3 : jamais sur un seul point. */
    const now = Date.now();
    const { suivi, verdict, releve } = suivre(
      suiviRef.current,
      {
        lat: position.lat,
        lon: position.lon,
        precisionM: getAccuracyRef.current?.() ?? 0,
        vitesseMs: speedMps,
        capDeg,
        t: now,
      },
      currentRoute,
    );
    releveRef.current = releve ?? releveRef.current;
    if (verdict.etat === 'sur' || verdict.etat === 'doute') {
      suiviRef.current = suivi;
      gardeRef.current = positionVue(gardeRef.current, verdict.etat === 'sur' && suivi.ecarts.length === 0);
      return;
    }
    gardeRef.current = positionVue(gardeRef.current, false);
    if (!recalculPossible('SORTIE_RATEE')) {
      /* Refusee, et ecrite au journal. Trop tot : on garde ce que l'on sait, le point suivant conclura.
       * Boucle : on repart d'un suivi neuf, qui retrouvera le trace ou qu'on y revienne. */
      demanderRecalculRef.current('SORTIE_RATEE', position);
      if (juger(gardeRef.current, 'SORTIE_RATEE', now) === 'refuse_boucle') suiviRef.current = suivi;
      return;
    }
    suiviRef.current = suivi;

    if (verdict.etat !== 'rate') {
      demanderRecalculRef.current('SORTIE_RATEE', position, { allure: 'discret', ancien: currentRoute });
      return;
    }
    /* VRAIMENT RATE : on le DIT tout de suite, parce qu'un conducteur qui vient de rater sa sortie
     * cherche deja ce qu'il doit faire. Le texte differe selon le cas — dire << sortie manquee >> a
     * une fourche enverrait chercher une bretelle qui n'existe pas. */
    const manquee = currentRoute.maneuvers[verdict.manoeuvre]!;
    /* Une seule fois par manoeuvre : sans reseau, le meme rate se constate plusieurs fois. */
    if (rateeDiteRef.current !== manquee) direManoeuvreRateeRef.current(EST_SORTIE.has(manquee.type));
    rateeDiteRef.current = manquee;
    /* LE REPLI PREPARE S'AFFICHE TOUT DE SUITE, sans appel reseau — c'est tout l'objet du
     * pre-calcul. Il part d'un point DEVINE, a quelques dizaines de metres pres : on lance donc
     * aussitot le calcul exact depuis la position reelle. S'il commence pareil, il le remplace
     * sans un mot. */
    const repli = repliRef.current;
    let ancien: Route = currentRoute;
    let dejaChange = false;
    if (repli.pour === manquee.shapeIndex && repli.route) {
      applyRoute(repli.route);
      ancien = repli.route;
      dejaChange = true;
      repliRef.current = { pour: null, route: null, enCours: false };
    }
    demanderRecalculRef.current('SORTIE_RATEE', position, { allure: 'visible', ancien, dejaChange });
  }, [position, active, applyRoute, recalculPossible]);

  const currentManeuver: Maneuver | null = route?.maneuvers[maneuverIndex] ?? null;
  const nextManeuver: Maneuver | null = route?.maneuvers[maneuverIndex + 1] ?? null;
  /** Manoeuvre d'APRES la prochaine : « puis a droite ». Annoncee sur les cartes de
   * navigation courantes parce que deux virages rapproches se preparent ensemble — savoir
   * qu'on tourne encore juste apres change la file qu'on choisit. */
  const followingManeuver: Maneuver | null = route?.maneuvers[maneuverIndex + 2] ?? null;

  /** Distance qui reste a parcourir, sur la route, jusqu'a la prochaine manoeuvre. C'est
   * elle qu'affiche le bandeau (« dans 250 m ») : la distance a vol d'oiseau utilisee
   * auparavant annoncait un virage trop tot des que la route faisait un coude. */
  const distanceToNextManeuverM = useMemo(() => {
    if (!nextManeuver) return null;
    return Math.max(0, nextManeuver.startM - traveledM);
  }, [nextManeuver, traveledM]);

  const voiceGuidanceEnabled = useSession((s) => s.voiceGuidanceEnabled);
  voiceRef.current = voiceGuidanceEnabled;

  // Annonce vocale de la manoeuvre A VENIR, en deux temps : une premiere fois assez tot
  // pour se rabattre, une seconde au moment d'agir. Chaque etape ne parle qu'une fois —
  // et elle est marquee comme dite meme quand le son est coupe, pour que reactiver le son
  // en cours de trajet ne declenche pas une rafale de consignes deja passees.
  /* La phrase de sortie ratee, tenue a jour pour le suivi (point 10B). Couper la voix de
   * guidage la coupe aussi : c'est un choix explicite du conducteur, et une sortie manquee ne
   * justifie pas de passer outre — l'ecran, lui, affiche deja le recalcul. */
  direManoeuvreRateeRef.current = (sortie: boolean) => {
    if (!voiceGuidanceEnabled) return;
    /* EN KABYLE, LA VOIX NE DIT QUE DES ENREGISTREMENTS : sans cle de clip, `speakGuidance`
     * se tait. Le conducteur kabyle voyait l'application recalculer sans un mot.
     *
     * LA SORTIE MANQUEE A MAINTENANT SON PROPRE CLIP (second envoi du 16 novembre). On enchaine
     * donc deux clips — ce qui s'est passe, puis ce que l'application fait — la ou il fallait
     * se contenter de << recalcul en cours >>, qui disait la consequence sans la cause.
     *
     * LE VIRAGE MANQUE, LUI, N'EN A PAS, et on ne lui prete pas celui de la sortie : rater un
     * virage en ville et rater une sortie d'autoroute ne coutent pas la meme chose, et le
     * second clip ferait croire a un detour de plusieurs kilometres. */
    speakGuidance(
      phraseItineraireQuitte(spokenLang),
      spokenLang,
      sortie ? ['sortieManquee', 'recalculEnCours'] : ['recalculEnCours'],
      lang,
    );
  };

  useEffect(() => {
    if (!active || !route) return;

    // Consigne de depart, donnee une seule fois des que l'itineraire est pret. Sans elle,
    // un trajet qui commence par dix kilometres de ligne droite demarre dans le silence :
    // le conducteur n'a aucune confirmation que le guidage a bien pris.
    if (!departureSaidRef.current) {
      departureSaidRef.current = true;
      const first = route.maneuvers[0];
      if (first && voiceGuidanceEnabled) {
        speakGuidance(
          localizedInstruction(first, spokenLang),
          spokenLang,
          ((c) => (c ? [c] : undefined))(clipManoeuvre(first.type, first.sortieRondPoint)),
          lang,
        );
        return;
      }
    }

    if (!nextManeuver || distanceToNextManeuverM == null) return;

    const speedMps = getSpeedRef.current?.() ?? 0;
    const preM = clamp(speedMps * PRE_ANNOUNCE_S, PRE_ANNOUNCE_MIN_M, PRE_ANNOUNCE_MAX_M);
    const finalM = clamp(speedMps * FINAL_ANNOUNCE_S, FINAL_ANNOUNCE_MIN_M, FINAL_ANNOUNCE_MAX_M);

    const target = maneuverIndex + 1;
    const state = announcedForRef.current;
    if (state.index !== target) announcedForRef.current = { index: target, stage: 0 };
    const stage = announcedForRef.current.stage;

    const instruction = localizedInstruction(nextManeuver, spokenLang);
    /* LE CLIP TAMAZIGHT DE LA MANOEUVRE. Absent pour les manoeuvres qui n'ont pas ete
     * enregistrees — on laisse alors `clips` vide et la synthese francaise prend le relais. */
    const cleManoeuvre = clipManoeuvre(nextManeuver.type, nextManeuver.sortieRondPoint);

    let phrase: string | null = null;
    let clips: CleVoix[] | undefined;
    if (distanceToNextManeuverM <= finalM && stage < 2) {
      announcedForRef.current = { index: target, stage: 2 };
      phrase = instruction;
      clips = cleManoeuvre ? [cleManoeuvre] : undefined;
    } else if (distanceToNextManeuverM <= preM && stage < 1) {
      announcedForRef.current = { index: target, stage: 1 };
      // « Dans 300 metres, tournez a droite » — arrondi parle, comme en v83.
      phrase = `${spokenDistance(distanceToNextManeuverM, spokenLang)}, ${lowerFirst(instruction)}`;
      /* DEUX CLIPS A LA SUITE, et les DEUX doivent exister. Dire << dans 300 metres >> en
       * kabyle puis rien du tout laisserait le conducteur sans la consigne — la partie qui
       * compte. Il manque l'un des deux : tout passe en francais. */
      const cleDistance = clipDistance(distanceToNextManeuverM);
      clips = cleDistance && cleManoeuvre ? [cleDistance, cleManoeuvre] : undefined;
    }

    if (!phrase || !voiceGuidanceEnabled) return;
    speakGuidance(phrase, spokenLang, clips, lang);
  }, [active, route, nextManeuver, distanceToNextManeuverM, maneuverIndex, spokenLang, lang, voiceGuidanceEnabled]);

  /**
   * Distance et duree restantes, calculees a partir de la progression reelle sur le trace.
   * La duree combine le temps restant sur la manoeuvre en cours (au prorata de ce qui en
   * reste) et le temps de toutes les suivantes : l'heure d'arrivee descend donc en continu.
   */
  const remaining = useMemo(() => {
    if (!route) return null;
    // Longueur mesuree sur le trace, et non le total renvoye par Valhalla : `traveledM` et
    // `startM` sont calcules sur cette meme geometrie, et melanger les deux sources ferait
    // terminer le decompte a quelques dizaines de metres de zero.
    const total = route.cumulativeM[route.cumulativeM.length - 1] ?? route.distanceM;
    const distanceM = Math.max(0, total - traveledM);

    const current = route.maneuvers[maneuverIndex];
    let durationS = 0;
    for (let i = maneuverIndex + 1; i < route.maneuvers.length; i++) {
      durationS += route.maneuvers[i]!.durationS;
    }
    if (current) {
      const start = current.startM;
      const end = route.maneuvers[maneuverIndex + 1]?.startM ?? total;
      const span = end - start;
      const done = span > 0 ? clamp((traveledM - start) / span, 0, 1) : 1;
      durationS += current.durationS * (1 - done);
    }
    return { distanceM, durationS };
  }, [route, maneuverIndex, traveledM]);

  /**
   * ROUTE BLOQUEE CONFIRMEE DEVANT NOUS : on le dit, et on recalcule (point 12 du client).
   *
   * POURQUOI UNE ENTREE SEPAREE PLUTOT QUE LE RECALCUL ORDINAIRE. Les autres recalculs partent
   * d'un constat sur le vehicule : il s'est ecarte du trace, il a rate une sortie. Celui-ci
   * part d'une information venue des AUTRES, alors que le conducteur suit parfaitement son
   * itineraire. Rien dans sa conduite ne le declenche, donc aucune des surveillances
   * existantes ne peut le voir.
   *
   * ET SURTOUT, IL SE DIT A VOIX HAUTE. Un recalcul silencieux qui rallonge le trajet de vingt
   * kilometres est incomprehensible : le conducteur voit l'heure d'arrivee sauter sans savoir
   * pourquoi, et il soupconne l'application de s'etre trompee. << Route bloquee. Recalcul en
   * cours. >> est exactement ce qu'il faut entendre, et c'est la phrase que demande le client.
   *
   * L'annonce passe AVANT l'appel reseau, pas apres : elle doit sortir pendant que le calcul
   * tourne, sinon elle arrive deux secondes plus tard, une fois le nouveau trajet affiche.
   */
  const recalculerPourBlocage = useCallback(
    (from: Coords): boolean => {
      /**
       * IL NE DIT PLUS RIEN — correction C3 du 11 novembre, et c'est un renversement.
       *
       * CE QU'IL FAISAIT, ET POURQUOI. Depuis le 28 octobre il annoncait << Route bloquee.
       * Recalcul en cours. >> Le raisonnement etait bon : un recalcul silencieux qui rallonge
       * le trajet de vingt kilometres est incomprehensible — le conducteur voit l'heure
       * d'arrivee sauter sans savoir pourquoi et soupconne l'application.
       *
       * CE QUE LE DOCUMENT DEMANDE : << recalcul PROACTIF, silencieux, sans banniere >>, et il
       * le repete — << pas de banniere, pas de popup, pas de son. Le trace se met a jour
       * discretement en arriere-plan. >>
       *
       * CE QUI FAIT PENCHER EN SA FAVEUR, maintenant que les deux ont ete essayes au volant :
       * ce recalcul-ci arrive alors que le conducteur suit parfaitement sa route, souvent
       * plusieurs kilometres avant l'obstacle. L'annonce le fait chercher des yeux un barrage
       * qui n'est pas encore visible. Le recalcul CLASSIQUE, lui, garde sa banniere (C4) :
       * celui-la suit une erreur du conducteur, et il attend une explication.
       */
      return demanderRecalcul('BLOCAGE_CONFIRME', from, { allure: 'muet' });
    },
    [demanderRecalcul],
  );

  return {
    route,
    /** La seule porte par laquelle le trajet change en roulant : six raisons, et rien d'autre. */
    demanderRecalcul,
    recalculPossible,
    maneuverIndex,
    currentManeuver,
    nextManeuver,
    followingManeuver,
    distanceToNextManeuverM,
    remaining,
    progress,
    recalculating,
    recalculLent,
    recalculerPourBlocage,
    error,
  };
}
