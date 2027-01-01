import { api } from '../api/client';
import type { ProfilItineraire } from '../store/session';
import { decodePolyline, type Surface } from '../shared';

export type RouteMode = 'auto' | 'pedestrian';

type RawManeuver = {
  type: number;
  instruction: string;
  verbal_pre_transition_instruction?: string;
  street_names?: string[];
  time: number;
  length: number;
  begin_shape_index: number;
  lanes?: RawLane[];
  /** Valhalla marque d'un drapeau les manoeuvres qui se font sur un grand axe. */
  highway?: boolean;
  roundabout_exit_count?: number;
};

type RawLane = { directions: number; valid?: number; active?: number };

type RawTrip = {
  legs: { maneuvers: RawManeuver[]; shape: string }[];
  summary: { time: number; length: number };
};

type RawRouteResponse = {
  trip: RawTrip;
  surface?: Surface;
  incident?: Route['incident'];
  blocageIgnore?: boolean;
  alternates?: { trip: RawTrip; incident?: Route['incident']; surface?: Surface }[];
};

/* LES MASQUES DE VOIES VIVENT DANS voies.ts, un module sans aucune dependance : les scripts
 * de verification ont besoin de leurs valeurs, et importer ce fichier-ci leur ferait charger le
 * client HTTP puis React Native, que Node ne sait pas lire. */
export { LANE, type Lane } from './voies';
/* Et importe aussi, parce qu'un re-export ne met rien dans la portee locale : `Maneuver.lanes`
 * se sert du type juste en dessous. */
import type { Lane } from './voies';


export type Maneuver = {
  type: number;
  /** Instruction telle que renvoyee par Valhalla — fiable en fr/en, retombe sur l'anglais sinon. */
  instructionFrEn: string;
  /** Langue dans laquelle `instructionFrEn` a ete redigee. L'itineraire est calcule dans la
   * langue active AU MOMENT du calcul : si l'utilisateur change de langue ensuite, ce texte
   * reste dans l'ancienne, et il ne faut plus s'en servir (voir localizedInstruction). */
  narration: 'fr' | 'en';
  streetName: string;
  distanceM: number;
  durationS: number;
  /** Coordonnee [lon, lat] a laquelle la manoeuvre doit etre annoncee/executee. */
  point: [number, number];
  /** Index dans `geometry` ou commence cette manoeuvre — sert a detecter qu'elle est
   * franchie par avancement sur le trace, pas seulement par proximite au point exact
   * (voir locateOnRoute : un virage serre fait parfois passer le GPS a plus de 30 m
   * du point de manoeuvre sans jamais s'en rapprocher davantage). */
  shapeIndex: number;
  /** Voies a prendre a cette manoeuvre, de gauche a droite. Vide quand la donnee n'existe pas. */
  lanes: Lane[];
  /**
   * Cette manoeuvre se fait-elle sur une AUTOROUTE ou une voie rapide ?
   *
   * Valhalla pose ce drapeau sur les manoeuvres d'un grand axe — `motorway` et `trunk` au sens
   * d'OpenStreetMap, avec leurs bretelles. C'est la seule information de classe de route qu'il
   * nous donne, et elle suffit : le client limite le guidage de voie a ces routes-la.
   */
  surAutoroute: boolean;
  /**
   * Rang de la sortie a prendre dans un rond-point, quand Valhalla le connait.
   *
   * << Sortez du rond-point >> ne dit pas LAQUELLE, et c'est pourtant la seule chose qu'on a
   * besoin de savoir. Le francais le tire du texte de Valhalla ; la voix tamazight, faite
   * d'enregistrements, a besoin du nombre pour choisir le bon clip.
   */
  sortieRondPoint: number | null;
  /** Distance depuis le depart, le long du trace, a laquelle commence cette manoeuvre.
   * Permet d'afficher « dans 250 m » en distance REELLEMENT parcourue plutot qu'a vol
   * d'oiseau, et de faire descendre la distance restante en continu. */
  startM: number;
};

export type Route = {
  distanceM: number;
  durationS: number;
  geometry: [number, number][];
  maneuvers: Maneuver[];
  /** Distance cumulee depuis le depart pour chaque point du trace (meme longueur que
   * `geometry`). Calculee une fois a la reception de l'itineraire : elle transforme le
   * calcul de la distance restante, a chaque seconde, en deux soustractions. */
  cumulativeM: number[];
  /**
   * Ce trajet traverse un bouchon ou un accident signale — << des le depart >>. Son retard estime
   * est DEJA dans `durationS` : c'est la duree qu'on affiche, trente-quatre minutes et non
   * vingt-six. Absent partout ailleurs.
   */
  incident?: {
    raison: 'jam' | 'crash' | 'flood';
    ids: string[];
    zones: { lat: number; lon: number }[];
    retardS: number;
    /** << A 18 km du depart · il y a 6 min >>. Absents d'un serveur plus ancien. */
    distanceM?: number;
    depuisMin?: number;
  };
  /** Partie peut-etre non goudronnee. Absente quand on ne l'a pas demandee, ou pas su. */
  surface?: Surface;
  /** Aucun autre chemin : << route barree signalee sur le trajet >>. */
  blocageIgnore?: boolean;
  /** Le trace tel que recu, pour demander sa surface sans le recoder. */
  forme: string;
};

/** Longueur planaire d'un segment, en metres. A l'echelle d'un troncon de route,
 * l'ecart avec la formule spherique est de l'ordre du centimetre. */
function segmentLengthM(a: [number, number], b: [number, number]): number {
  const cos = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  const dx = (b[0] - a[0]) * 111_320 * cos;
  const dy = (b[1] - a[1]) * 110_540;
  return Math.hypot(dx, dy);
}

function cumulate(geometry: [number, number][]): number[] {
  const cum = new Array<number>(geometry.length);
  cum[0] = 0;
  for (let i = 1; i < geometry.length; i++) {
    cum[i] = cum[i - 1]! + segmentLengthM(geometry[i - 1]!, geometry[i]!);
  }
  return cum;
}

function normalize(trip: RawTrip, narration: 'fr' | 'en'): Route {
  const leg = trip.legs[0]!;
  const geometry = decodePolyline(leg.shape);
  const cumulativeM = cumulate(geometry);
  const maneuvers: Maneuver[] = leg.maneuvers.map((m) => ({
    type: m.type,
    instructionFrEn: m.instruction,
    narration,
    streetName: m.street_names?.[0] ?? '',
    distanceM: m.length * 1000,
    durationS: m.time,
    point: geometry[m.begin_shape_index] ?? geometry[0]!,
    shapeIndex: m.begin_shape_index,
    startM: cumulativeM[m.begin_shape_index] ?? 0,
    lanes: (m.lanes ?? []).map((lane) => ({
      directions: lane.directions,
      valid: lane.valid ?? 0,
      active: lane.active ?? 0,
    })),
    /* ABSENT VAUT FAUX : sur les versions de Valhalla qui ne posent pas ce drapeau, le
     * guidage de voie ne s'affiche simplement pas. C'est le bon defaut — mieux vaut ne rien
     * montrer que le montrer sur une rue a voie unique, ou il n'a aucun sens. */
    surAutoroute: m.highway === true,
    sortieRondPoint: m.roundabout_exit_count ?? null,
  }));
  return {
    distanceM: trip.summary.length * 1000,
    durationS: trip.summary.time,
    geometry,
    maneuvers,
    cumulativeM,
    forme: leg.shape,
  };
}

/**
 * Calcule un itineraire (passe-plat vers Valhalla, deja utilise par WIN — voir
 * apps/api/src/routes/routing.ts). Valhalla ne sait produire de narration
 * qu'en fr-FR/en-US : le francais et l'anglais utilisent directement son
 * texte, l'arabe et le darija reconstruisent la phrase eux-memes (voir
 * instructions.ts) a partir du type de manoeuvre et du nom de rue.
 */
export async function fetchRoute(opts: {
  from: { lat: number; lon: number };
  to: { lat: number; lon: number };
  mode: RouteMode;
  narrationLanguage: 'fr-FR' | 'en-US';
  alternates?: number;
  /** Cap du vehicule au depart : evite qu'un recalcul ne commence par un demi-tour. */
  heading?: number;
  /** Profil choisi par le conducteur : le plus court, avec ou sans autoroute (store/session). */
  prefs?: { profil: ProfilItineraire };
  /** Recalcul en roulant : attente courte et une reprise, plutot qu'une longue attente. */
  quick?: boolean;
  /** Barrages et routes coupees signales par les utilisateurs, a contourner. */
  avoid?: { lat: number; lon: number }[];
  /**
   * Ce calcul contourne-t-il une route bloquee CONFIRMEE ? (point 12 du client, 28 octobre.)
   *
   * Le serveur applique alors une hierarchie stricte — nationale d'abord, autoroute si elle
   * s'y prete, et jamais de piste ni de chemin secondaire. Ce n'est pas une preference de
   * confort : la route normale n'est plus praticable, et le detour doit etre une route qu'une
   * berline passe.
   */
  blocage?: boolean;
  /** Zones d'incident deja evitees pendant ce trajet (document de decembre 2026). */
  zones?: { lat: number; lon: number }[];
  /** << Des le depart >> : proposer un trajet qui evite un bouchon ou un accident signale. */
  avecIncidents?: boolean;
  /** Mesurer la partie non goudronnee, et ranger ces trajets en dernier. */
  avecSurface?: boolean;
  /** Par ou passer, sans s'arreter : l'alternatif que le conducteur vient de choisir. */
  passages?: { lat: number; lon: number }[];
}): Promise<{ primary: Route; alternates: Route[] }> {
  const data = await api<RawRouteResponse>('/routing/route', {
    /* UNE ECHEANCE PLUS COURTE QUE LE FILET GENERAL, parce qu'un conducteur attend.
     *
     * Le serveur s'accorde cinq secondes pour un recalcul presse et douze pour un calcul
     * complet ; on lui laisse quelques secondes de plus pour qu'il reponde LUI-MEME quand il
     * le peut — sa reponse dit pourquoi, la notre ne dit que << pas de reponse >>. Au-dela,
     * l'attente n'a plus d'objet : le vehicule a deja parcouru plusieurs centaines de metres
     * et le trajet calcule partirait d'un endroit qu'on a quitte. */
    timeoutMs: opts.quick ? 9_000 : 16_000,
    method: 'POST',
    body: {
      from: opts.from,
      to: opts.to,
      mode: opts.mode,
      language: opts.narrationLanguage,
      alternates: opts.alternates ?? 2,
      heading: opts.heading,
      /**
       * ON ENVOIE LE PROFIL, ET AUSSI L'ANCIEN BOOLEEN - point 5A du 21 novembre.
       *
       * Les deux, parce que l'application et le serveur ne sont pas mis a jour au meme moment :
       * un telephone a jour peut interroger un serveur qui ne connait pas encore `profil`, et il
       * doit alors obtenir un itineraire raisonnable plutot qu'une erreur. Le booleen lui dit
       * << avec >> ou << sans >> autoroute ; << le plus court >> se traduit par << avec >>, parce
       * qu'il accepte l'autoroute quand elle raccourcit. Le serveur a jour, lui, ignore le
       * booleen des que le profil est la (voir profilDe cote API).
       */
      profil: opts.prefs?.profil ?? 'court',
      autoroute: (opts.prefs?.profil ?? 'court') !== 'sansAutoroute',
      quick: opts.quick ?? false,
      avoid: opts.avoid ?? [],
      blocage: opts.blocage ?? false,
      zones: opts.zones ?? [],
      avecIncidents: opts.avecIncidents ?? false,
      /* L'application sait dessiner les affiches : le serveur lui marque tous les trajets concernes. */
      affiches: opts.avecIncidents ?? false,
      passages: opts.passages ?? [],
      avecSurface: opts.avecSurface ?? false,
    },
  });
  const narration = opts.narrationLanguage === 'en-US' ? 'en' : 'fr';
  const lire = (brut: { trip: RawTrip; incident?: Route['incident']; surface?: Surface }): Route => {
    const r = normalize(brut.trip, narration);
    if (brut.surface) r.surface = brut.surface;
    return brut.incident ? { ...r, durationS: r.durationS + brut.incident.retardS, incident: brut.incident } : r;
  };
  const primary = lire(data);
  if (data.blocageIgnore) primary.blocageIgnore = true;
  return {
    primary,
    alternates: (data.alternates ?? []).map(lire),
  };
}

/** Ce qui coupe, desormais, le reste de ce trajet : routes barrees et sens interdits confirmes. */
export function lireBlocages(forme: string, segment: number): Promise<{ blocages: string[]; sens: string[] }> {
  return api('/routing/blocages', { method: 'POST', body: { forme, segment } });
}

/** La surface d'un trajet deja calcule, pour la navigation. `null` si le serveur ne sait pas. */
export async function lireSurface(forme: string): Promise<Surface | null> {
  const { surface } = await api<{ surface?: Surface }>('/routing/surface', { method: 'POST', body: { forme } });
  return surface ?? null;
}

export type Detour =
  /** Pas de detour (`sansDetour`), ou serveur trop charge pour le chercher : on informe, sans plus. */
  | { type: 'info'; raison: 'jam' | 'crash' | 'flood'; ids: string[]; distanceM: number | null; sansDetour: boolean }
  /** La recherche est faite et aucun detour ne vaut la peine : elle ne se refait pas. */
  | { type: 'vu'; ids: string[] }
  | {
      type: 'detour';
      raison: 'jam' | 'crash' | 'flood';
      ids: string[];
      zones: { lat: number; lon: number }[];
      gainS: number;
      ecartS: number;
      annulable: boolean;
      route: Route;
    };

/**
 * Y a-t-il un incident confirme devant, et un detour qui vaille la peine ? `null` quand il n'y a
 * rien a faire — le cas ordinaire. Un serveur pas encore mis a jour repond 404 : l'appelant le
 * prend pour une absence de reseau, et rien ne change.
 */
export async function demanderDetour(opts: {
  from: { lat: number; lon: number };
  to: { lat: number; lon: number };
  narrationLanguage: 'fr-FR' | 'en-US';
  heading?: number;
  prefs: { profil: ProfilItineraire };
  trace: [number, number][];
  tempsRestantS: number;
  zones: { lat: number; lon: number }[];
  ignores: string[];
}): Promise<Detour | null> {
  const { prefs, narrationLanguage, ...reste } = opts;
  const r = await api<{
    prudence?: boolean;
    sansDetour?: boolean;
    occupe?: boolean;
    vus?: string[];
    distanceM?: number;
    raison?: 'jam' | 'crash' | 'flood';
    ids?: string[];
    zones?: { lat: number; lon: number }[];
    gainS?: number;
    ecartS?: number;
    annulable?: boolean;
    trip?: RawTrip;
  }>('/routing/incidents', {
    method: 'POST',
    timeoutMs: 16_000,
    body: {
      ...reste,
      mode: 'auto',
      language: narrationLanguage,
      profil: prefs.profil,
      autoroute: prefs.profil !== 'sansAutoroute',
    },
  });
  if (r.vus) return { type: 'vu', ids: r.vus };
  if (r.sansDetour || r.prudence || r.occupe) {
    return {
      type: 'info',
      raison: r.raison ?? 'flood',
      ids: r.ids ?? [],
      distanceM: r.distanceM ?? null,
      sansDetour: r.occupe !== true,
    };
  }
  if (!r.trip || !r.raison) return null;
  return {
    type: 'detour',
    raison: r.raison,
    ids: r.ids ?? [],
    zones: r.zones ?? [],
    gainS: r.gainS ?? 0,
    ecartS: r.ecartS ?? 0,
    annulable: r.annulable === true,
    route: normalize(r.trip, narrationLanguage === 'en-US' ? 'en' : 'fr'),
  };
}

/* La geometrie du trace vit dans son propre fichier pour pouvoir etre eprouvee hors de
 * l'application : l'importer d'ici tirait le client HTTP et, derriere lui, React Native.
 * Re-exportee telle quelle — rien ne change pour ceux qui l'utilisent. */
export { locateOnRoute, pointOnRoute, traveledMeters } from './traceGeometrie';
export type { RouteLocation, TraceMesurable } from './traceGeometrie';
