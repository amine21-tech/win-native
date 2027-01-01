import type { FastifyPluginAsync } from 'fastify';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  debutDuTrajet,
  entreeDansLeSensInterdit,
  haversine,
  INONDATION_PROCHE_M,
  jugerDetour,
  latitude,
  longitude,
  NEARBY_RADIUS_M,
  raisonPrincipale,
  rangerParSurface,
  retardS,
  type Incident,
  type PointSens,
  type Surface,
} from '@win/shared';
import { env } from '../env.js';
import { HttpError, parse } from '../lib/http.js';
import { blocagesActifs, contournerLesBlocages, empruntEncore } from '../lib/blocagesValhalla.js';
import {
  blocagesDeLaZone,
  blocagesSurTrajet,
  contournerDepuisLaRue,
  sansLesBouts,
  type BlocageRoute,
  type Localiser,
} from '../lib/pontBlocages.js';
import { db } from '../db/client.js';
import { actifsPresDuTrajet, contournerLesSensInterdits, sensInterditsActifs } from '../lib/sensInterdits.js';
import { decoderPolyline6, traceDeLaReponse } from '../lib/blocagesTrace.js';
import { incidentsActifs, incidentsSurTrajet, inondationsSurTrace, passeEncoreDessus, zoneAEviter } from '../lib/incidents.js';
import { aretesDuTrajet, mesurerSurface, surfaceActive, type Arete } from '../lib/surface.js';
import { lireTuile } from '../lib/tuilesOsm.js';
import { cleDetour, FilePleine, fileValhalla, Memoire } from '../lib/fileValhalla.js';
import {
  optionsAuto,
  optionsBlocage,
  optionsPieton,
  profilDe,
  type ProfilItineraire,
} from '../lib/profilsItineraire.js';

const routeRequest = z.object({
  from: z.object({ lat: latitude, lon: longitude }),
  to: z.object({ lat: latitude, lon: longitude }),
  mode: z.enum(['auto', 'pedestrian']).default('auto'),
  alternates: z.number().int().min(0).max(2).default(2),
  language: z.string().default('fr-FR'),
  /**
   * Cap du vehicule au depart, en degres. Transmis a Valhalla avec une tolerance : le moteur
   * part alors dans le sens ou l'on roule deja. Sans lui, un recalcul apres une sortie manquee
   * propose volontiers un demi-tour immediat pour rejoindre le trace abandonne — exactement ce
   * qu'un conducteur ne fera pas.
   */
  heading: z.number().min(0).max(360).optional(),

  /**
   * Passer par l'autoroute, ou l'eviter. Remplace les trois preferences precedentes
   * (peage, piste, grands axes) — voir RoutePrefs dans l'application.
   *
   * `default(true)` fait aussi office de compatibilite : une version plus ancienne de
   * l'application envoie encore les trois anciens champs, que ce schema ignore. Elle obtient
   * alors un itineraire par l'autoroute, c'est-a-dire ce que son reglage par defaut donnait
   * deja.
   */
  autoroute: z.boolean().default(true),

  /**
   * LE PROFIL D'ITINERAIRE — trois choix, et « le plus court » par defaut (point 5A, 21 nov.).
   *
   * CE QUE LE CLIENT A CONSTATE : << sur un trajet vers l'aeroport d'Alger, le GPS affichait
   * 10-11 km alors que le conducteur etait a 2 km. Cause : use_highways trop eleve -> Valhalla
   * evite les secondaires meme si plus courtes. >> Le diagnostic est juste : a `use_highways: 1`
   * le moteur va chercher un grand axe, et en Alger cela veut dire faire le tour.
   *
   * POURQUOI UN CHAMP NOUVEAU PLUTOT QU'UN TROISIEME SENS DONNE A `autoroute`. Le booleen ne
   * sait dire que oui ou non ; << le plus court >> n'est ni l'un ni l'autre — il accepte
   * l'autoroute quand elle raccourcit vraiment. Un booleen a trois valeurs n'existe pas, et le
   * surcharger (true = autoroute, false = sans, absent = court) aurait fait dependre le
   * comportement de l'ABSENCE d'un champ : indiscernable d'une requete mal formee.
   *
   * ET SURTOUT, `optional()` SANS DEFAUT, POUR NE RIEN CASSER. Une application deja installee
   * n'envoie que `autoroute` : elle obtient alors EXACTEMENT ce qu'elle obtenait avant, parce
   * que le profil est deduit de ce booleen (voir `profilDe`). Le nouveau defaut ne s'applique
   * qu'aux applications qui connaissent ce champ et le disent. Un defaut cote serveur aurait,
   * lui, change l'itineraire de tous les telephones deja en service sans prevenir personne.
   */
  profil: z.enum(['court', 'autoroute', 'sansAutoroute']).optional(),

  /**
   * Recalcul en roulant : le conducteur attend, la voiture avance. On raccourcit l'attente et
   * on reessaie une fois plutot que de rendre une erreur au bout de douze secondes — au-dela,
   * la reponse arriverait de toute facon trop tard pour la prochaine intersection.
   */
  quick: z.boolean().default(false),

  /**
   * Points a EVITER : les signalements « route barree / coupee » encore actifs que
   * l'application connait deja (point 5F). Sans eux, le recalcul propose a nouveau la route
   * barree que le conducteur vient justement de signaler.
   *
   * Plafonne a vingt : Valhalla refuse une liste trop longue, et vingt barrages sur un meme
   * trajet releveraient de toute facon de l'evenement exceptionnel.
   */
  avoid: z.array(z.object({ lat: latitude, lon: longitude })).max(20).default([]),

  /**
   * Ce calcul contourne-t-il une ROUTE BLOQUEE confirmee ? (point 12 du client, 28 octobre.)
   *
   * Il ne s'agit pas d'une preference de confort mais d'une contrainte : la route normale n'est
   * plus praticable, et le detour propose doit etre une route qu'une berline passe. Le client
   * demande une hierarchie explicite — Nationale d'abord, autoroute si elle s'y prete, chemin
   * de wilaya a defaut, et JAMAIS une piste ni un chemin secondaire. Voir `costingOptions`.
   *
   * `default(false)` : un recalcul ordinaire (sortie manquee, embouteillage) garde les reglages
   * habituels, et une application plus ancienne continue de fonctionner a l'identique.
   */
  blocage: z.boolean().default(false),

  /**
   * Zones a contourner : les incidents deja evites pendant ce trajet. Sans elles, un simple
   * recalcul de sortie manquee ramenerait la voiture dans le bouchon qu'on vient de lui epargner.
   */
  zones: z.array(z.object({ lat: latitude, lon: longitude })).max(10).default([]),

  /**
   * << Des le depart : si le trajet le plus court traverse un bouchon ou un accident signale, WIN
   * propose directement le trajet qui l'evite. >> Demande par l'apercu seul : une application plus
   * ancienne, qui ne sait pas afficher les deux cartes, recoit exactement la reponse d'hier.
   */
  avecIncidents: z.boolean().default(false),

  /**
   * Mesurer la partie peut-etre non goudronnee de chaque trajet, et ranger ces trajets-la en
   * dernier. Demande par les ecrans ou l'on CHOISIT ; un recalcul en roulant ne l'attend pas.
   */
  avecSurface: z.boolean().default(false),
  /**
   * LES AFFICHES D'AVANT DEPART — document « 11 corrections », 7.5 et 8. L'application qui les dessine
   * le dit : les trajets concernes lui reviennent TOUS marques, sans limite de distance, et la route
   * inondee avec eux, en dernier. Une application plus ancienne garde la reponse qu'elle sait lire.
   */
  affiches: z.boolean().default(false),
  /**
   * Par ou passer — correction 9 : << un nouveau calcul depuis la position actuelle, en passant par le
   * point de separation de l'alternatif choisi, pour que le trajet suive bien l'alternatif >>.
   */
  passages: z.array(z.object({ lat: latitude, lon: longitude })).max(3).default([]),
});

type RouteInput = z.infer<typeof routeRequest>;

/** Demande de la navigation en cours : << verifier chaque navigation >>. */
const incidentsRequest = routeRequest.extend({
  /** Le trajet DEVANT le conducteur, longitude d'abord. */
  trace: z.array(z.tuple([longitude, latitude])).min(2).max(5000),
  tempsRestantS: z.number().min(0),
  /** << Annuler remet l'ancien trajet, et l'incident est ignore pour cette navigation. >> */
  ignores: z.array(z.string().uuid()).max(200).default([]),
});

/**
 * Reglages de cout transmis a Valhalla.
 *
 * LES VALEURS ELLES-MEMES ONT DEMENAGE dans `lib/profilsItineraire.ts`, et ce n'est pas un
 * rangement : ce sont des nombres qui decident de la route que prend une voiture, et un 1 laisse
 * a la place d'un 0,5 ne provoque aucune erreur — il se voit en kilometres inutiles, chez un
 * conducteur qui n'a aucun moyen de savoir que le reglage est en cause. Isoles dans un module
 * qui n'importe ni Fastify ni la configuration, les trois profils s'eprouvent par
 * `verifier-profils-itineraire.ts` sans serveur et sans moteur. Il ne reste ici que le CHOIX du
 * profil, qui est la seule chose propre a cette requete.
 */
function costingOptions(input: {
  mode: 'auto' | 'pedestrian';
  autoroute: boolean;
  profil?: ProfilItineraire;
  blocage?: boolean;
}) {
  if (input.mode === 'pedestrian') return { pedestrian: optionsPieton() };
  const profil = profilDe(input);
  return { auto: input.blocage ? optionsBlocage(profil) : optionsAuto(profil) };
}

/**
 * Zone couverte par le moteur europeen, quand il existe (VALHALLA_EU_URL).
 *
 * Un moteur Valhalla ne connait que les routes de ses propres tuiles. Plutot que de tout
 * reconstruire dans un seul graphe geant — ce qui met le service algerien en jeu a chaque
 * mise a jour — on laisse le moteur historique (Algerie, Tunisie) intact et on interroge un
 * SECOND moteur pour l'Europe. Aucun itineraire ne traverse la Mediterranee en voiture : il
 * n'y a donc rien a perdre a les separer.
 */
const EU_BOUNDS = { minLat: 41, maxLat: 71, minLon: -10, maxLon: 32 };

function inEurope(p: { lat: number; lon: number }): boolean {
  return (
    p.lat >= EU_BOUNDS.minLat &&
    p.lat <= EU_BOUNDS.maxLat &&
    p.lon >= EU_BOUNDS.minLon &&
    p.lon <= EU_BOUNDS.maxLon
  );
}

/**
 * Moteur a interroger pour ce trajet : l'europeen quand il est configure ET que les DEUX
 * points y sont, le moteur historique sinon. Les deux points, parce qu'un trajet dont une
 * extremite est hors zone ne peut de toute facon pas etre calcule par ce moteur-la.
 */
export function valhallaFor(from: { lat: number; lon: number }, to: { lat: number; lon: number }): string {
  if (env.VALHALLA_EU_URL && inEurope(from) && inEurope(to)) return env.VALHALLA_EU_URL;
  return env.VALHALLA_URL;
}

/**
 * Passe-plat vers Valhalla.
 *
 * Le conteneur ecoute sur 127.0.0.1:8002 et n'est pas joignable depuis un
 * telephone. Plutot que de l'ouvrir sur l'exterieur, l'API l'expose derriere
 * son propre controle de debit. Valhalla lui-meme reste inchange.
 */
const lireBase = async (q: Parameters<typeof db.execute>[0]) => (await db.execute(q)) as unknown as unknown[];

/** La boucle des routes barrees cherche avec une ligne WKT ; nos regles lisent des points. */
const pointsDuWkt = (wkt: string): PointSens[] =>
  wkt.slice(wkt.indexOf('(') + 1, -1).split(',').map((p) => p.split(' ').map(Number) as PointSens);

const trajetDe = (reponse: unknown): PointSens[] => traceDeLaReponse(reponse).map(([lon, lat]) => [lon, lat]);
const dureeDe = (reponse: unknown): number =>
  (reponse as { trip?: { summary?: { time?: number } } } | null)?.trip?.summary?.time ?? Infinity;

type Trajet = { trip?: unknown; surface?: Surface | undefined; incident?: unknown };
const formesDe = (t: Trajet): string[] =>
  ((t.trip as { legs?: { shape?: string }[] } | undefined)?.legs ?? []).flatMap((l) => (typeof l.shape === 'string' ? [l.shape] : []));

/** Valhalla refuse plus de dix kilometres de perimetre a eviter, toutes zones confondues : une zone
 * en fait mille deux cents. Au-dela de huit, il rejetterait la requete entiere. */
const ZONES_MAX = 8;

/** Valhalla en accepte cinquante, dans son reglage d'usine. */
const EXCLUS_MAX = 50;

const localiserAvec =
  (moteur: string): Localiser =>
  async (p) => {
    const r = await fetch(`${moteur}/locate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ locations: [{ lat: p.lat, lon: p.lon, radius: 40 }], costing: 'auto', verbose: true }),
      signal: AbortSignal.timeout(2_000),
    });
    return r.ok ? r.json() : null;
  };

/** Au-dela, on affiche les trajets sans avis plutot que de faire attendre. */
const SURFACE_MAX_MS = 3_500;

/**
 * La surface d'un trajet, ou `undefined` si l'on n'a pas su — moteur muet, tuile absente, trop
 * lent. L'absence d'avis n'est jamais un avertissement.
 */
async function surfaceDe(forme: string | undefined, moteur: string, limiteMs = SURFACE_MAX_MS): Promise<Surface | undefined> {
  if (!forme || !surfaceActive()) return undefined;
  const aretes = async (corps: Record<string, unknown>): Promise<Arete[] | null> => {
    const r = await fetch(`${moteur}/trace_attributes`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ...corps,
        costing: 'auto',
        shape_match: 'edge_walk',
        filters: {
          action: 'include',
          attributes: ['names', 'length', 'road_class', 'use', 'unpaved', 'density', 'begin_shape_index', 'end_shape_index'].map((a) => `edge.${a}`),
        },
      }),
      signal: AbortSignal.timeout(limiteMs),
    });
    return r.ok ? (((await r.json()) as { edges?: Arete[] }).edges ?? null) : null;
  };
  const mesure = mesurerSurface({
    forme,
    aretes: (f) => aretesDuTrajet(f, aretes),
    tuile: lireTuile,
    lieuxWin: async (chemins) => {
      const wkt = `SRID=4326;MULTILINESTRING(${chemins.map((c) => `(${c.map(([x, y]) => `${x} ${y}`).join(',')})`).join(',')})`;
      const lignes = (await lireBase(sql`
        SELECT ST_X(p.geom::geometry) AS lon, ST_Y(p.geom::geometry) AS lat FROM places p
         WHERE p.deleted_at IS NULL AND ST_DWithin(p.geom, ST_GeogFromText(${wkt}), 60)
           AND p.status = 'published'
           /* << Les habitations restent exclues >> : une adresse ajoutee sous << autre >> est le plus
            * souvent une maison. Toutes les autres categories comptent, VIP ou non. */
           AND p.category NOT IN ('autre', 'immobilier') LIMIT 500
      `)) as { lon: number; lat: number }[];
      return lignes.map((l) => [l.lon, l.lat] as PointSens);
    },
  }).catch(() => null);
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  const trop = new Promise<null>((r) => (minuteur = setTimeout(() => r(null), limiteMs)));
  try {
    return (await Promise.race([mesure, trop])) ?? undefined;
  } finally {
    clearTimeout(minuteur);
  }
}

/** << Delai maximal de 5 secondes par calcul >>, pour un detour : le conducteur, lui, roule deja. */
const DETOUR_MAX_MS = 5_000;
const detours = new Memoire<Record<string, unknown> | null>();

const routes: FastifyPluginAsync = async (app) => {
  /** << Chaque calcul ecrit une ligne de journal : demande, nombre de blocages, duree. >> */
  const noter = (debutMs: number, input: RouteInput, blocages: number, issue: string) =>
    app.log.info(
      {
        de: [input.from.lat.toFixed(4), input.from.lon.toFixed(4)].join(','),
        vers: [input.to.lat.toFixed(4), input.to.lon.toFixed(4)].join(','),
        mode: input.mode,
        blocages,
        issue,
        ms: Date.now() - debutMs,
      },
      'itineraire',
    );

  /**
   * UN ITINERAIRE, AVEC TOUT CE QUE WIN SAIT : routes barrees, inondations, sens interdits.
   *
   * C'etait le corps de la route `/routing/route` ; il en est sorti le 28 decembre pour servir
   * aussi aux detours d'incident, qui doivent respecter exactement les memes regles.
   *
   * `obligatoires` : combien des DERNIERES zones doivent vraiment etre evitees. Si le moteur n'y
   * arrive pas, on rend `null` au lieu de se rabattre sur un trajet qui les traverse. C'est ce que veut un DETOUR ; un recalcul ordinaire,
   * lui, prefere un trajet imparfait a pas de trajet.
   */
  const calculer = async (
    input: RouteInput,
    obligatoires = 0,
    /** `eau` : laisser passer par la route inondee, pour la montrer << deconseillee >>. `delaiMs` : un
     * detour de confort n'attend pas comme un depart, et cede sa place dans la file. */
    options: { eau?: boolean; delaiMs?: number } = {},
  ): Promise<Record<string, unknown> | null> => {
      const debutMs = Date.now();
      const auto = input.mode === 'auto';
      const moteur = valhallaFor(input.from, input.to);
      const localiser: Localiser = localiserAvec(moteur);

      /* REGLE 2 : << EXCLURE LES BLOCAGES AVANT LE CALCUL >>. Le trajet principal ET ses alternatifs
       * les evitent donc du premier coup. Une base muette rend une liste vide, et le filet plus
       * bas fait ce qu'il peut : << jamais de panne >>. */
      const blocs: BlocageRoute[] =
        auto && blocagesActifs()
          ? await blocagesDeLaZone(lireBase, localiser, input.from, input.to).catch((err: unknown) => {
              app.log.error({ err }, 'blocages de la zone illisibles');
              return [];
            })
          : [];
      /* LE TELEPHONE ENVOIE ENCORE LES SIENS, au point ou ils ont ete signales. Ceux que le serveur
       * connait partent accroches a leur route ; les renvoyer aussi a leur place brute fermerait
       * la rue d'a cote. */
      const avoid = auto
        ? input.avoid.filter((a) => !blocs.some((b) => haversine(a.lat, a.lon, b.lat, b.lon) < 5))
        : [];
      const aExclure = [
        ...blocs.map((b) => ({ lat: b.latTrace, lon: b.lonTrace })),
        ...avoid.map((a) => ({ lat: a.lat, lon: a.lon })),
      ].slice(0, EXCLUS_MAX);

      const zones = input.mode === 'auto' ? input.zones.slice(-ZONES_MAX).map((z) => zoneAEviter(z, [input.from, input.to])) : [];
      if (obligatoires > 0 && zones.slice(-obligatoires).some((z) => z === null)) return null;
      const carres = zones.filter((z): z is PointSens[] => z !== null);

      const payload = {
        locations: [
          {
            lat: input.from.lat,
            lon: input.from.lon,
            ...(input.heading !== undefined
              ? // 45 deg de part et d'autre : assez large pour un GPS imprecis a l'arret, assez
                // etroit pour exclure le sens oppose.
                { heading: Math.round(input.heading), heading_tolerance: 45 }
              : {}),
          },
          /* `through` : on y passe sans s'arreter ni faire demi-tour, et le trajet reste d'un seul tenant. */
          ...input.passages.map((p) => ({ lat: p.lat, lon: p.lon, type: 'through' })),
          { lat: input.to.lat, lon: input.to.lon },
        ],
        costing: input.mode,
        costing_options: costingOptions(input),
        alternates: input.alternates,
        /**
         * Voies a prendre aux bifurcations (point 4 du client). Valhalla ne les renvoie que si
         * on les demande — et seulement a partir de sa version 3.6. Sur un moteur plus ancien,
         * l'option est ignoree et la reponse est exactement celle d'avant : l'application
         * n'affiche alors simplement aucune fleche de voie.
         */
        turn_lanes: true,
        /**
         * LES ROUTES BARREES PAR VOTE NE S'APPLIQUENT PLUS AU PIETON — point 5B du 21 novembre.
         *
         * << Ne concerne QUE le costing 'auto' (voiture). Le costing 'pedestrian' n'est PAS
         * affecte. [...] NE PAS appliquer applyReportedClosures() quand costing = 'pedestrian'. >>
         *
         * ET C'EST JUSTE, SUR LE FOND : un barrage de police, une route coupee a la circulation
         * ou un chantier se traversent a pied. Faire faire au marcheur le detour calcule pour une
         * voiture, c'est lui faire contourner a pied un obstacle qu'il franchit en trois pas — et
         * `exclude_locations` est une exclusion DURE chez Valhalla : elle ne rallonge pas le
         * trajet, elle peut le rendre introuvable et renvoyer << aucun itineraire >> a quelqu'un
         * qui voulait traverser la rue.
         */
        ...(aExclure.length > 0 ? { exclude_locations: aExclure } : {}),
        ...(carres.length > 0 ? { exclude_polygons: carres } : {}),
        directions_options: { units: 'kilometers', language: input.language },
      };

      /**
       * DEUX SECONDES ET DEMIE POUR UN RECALCUL EN ROULANT — point G du correctif v2 :
       * << Duree max du recalcul : 2 a 2,5 secondes. >> C'etait cinq.
       *
       * UNE ECHEANCE PLUS COURTE NE REND PAS VALHALLA PLUS RAPIDE : elle decide a partir de
       * quand sa reponse ne vaut plus la peine d'etre attendue. Et c'est la le fond de la
       * demande. A 110 km/h, cinq secondes font cent cinquante metres : l'itineraire qui arrive
       * part d'un endroit que le vehicule a quitte depuis longtemps, et il faudra le refaire.
       * Abandonner a 2,5 s pour repartir de la position reelle donne une reponse juste plus vite
       * qu'attendre une reponse perimee.
       *
       * LA REPRISE UNIQUE CI-DESSOUS RESTE, et le pire cas passe donc de dix secondes a cinq.
       * Le telephone, lui, patiente neuf secondes (voir mobile/navigation/routing.ts) : il laisse
       * toujours au serveur le temps de repondre LUI-MEME, parce que sa reponse dit pourquoi
       * quand la notre ne dirait que << pas de reponse >>.
       */
      const timeoutMs = options.delaiMs ?? (input.quick ? 2_500 : 12_000);

      const ask = (body: unknown): Promise<Response> =>
        fileValhalla.passer(
          () =>
            fetch(`${moteur}/route`, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(body),
              signal: AbortSignal.timeout(timeoutMs),
            }),
          options.delaiMs === undefined,
        );

      let response: Response;
      try {
        response = await ask(payload);
        // Une seule reprise, et seulement en recalcul : le reseau algerien a des trous d'une
        // seconde ou deux. Au-dela d'un essai de plus, mieux vaut rendre la main — le conducteur
        // a deja depasse l'intersection.
        if (!response.ok && input.quick && response.status >= 500) response = await ask(payload);
      } catch (error) {
        if (error instanceof FilePleine && options.delaiMs !== undefined) throw error;
        throw new HttpError(
          503,
          'routage_indisponible',
          "Le service d'itineraire ne repond pas.",
          { cause: (error as Error).message },
        );
      }

      /* Un point a eviter que Valhalla n'arrive pas a rattacher a une route fait echouer TOUT
       * le calcul. Un signalement pose a cote de la chaussee, ou sur une route que le moteur ne
       * connait pas, priverait alors le conducteur d'itineraire — c'est pire que de lui en
       * donner un qui passe par la route barree. On refait donc le calcul sans les evitements. */
      /* `evitementsAbandonnes` EST NEUF, ET IL REPARE UN DEFAUT DE MON PROPRE BRANCHEMENT.
       * Quand ce repli a servi, les points du telephone sont de ceux que Valhalla ne sait pas
       * rattacher a une route. La recherche de barrages sur le trace, juste apres, les
       * remettait dans `exclude_locations` : le moteur refusait donc chaque tentative, et
       * l'itineraire repartait marque << aucun detour possible >> alors qu'un detour existait.
       * Un point illisible du telephone aurait ainsi desarme le contournement entier. */
      let zonesAbandonnees = false;
      if (!response.ok && carres.length > 0) {
        /* UN MOTEUR EN PANNE N'EST PAS << AUCUN DETOUR POSSIBLE >> : on ne l'ecrit pas a l'ecran. */
        if (obligatoires > 0 && response.status >= 500) {
          throw new HttpError(503, 'routage_indisponible', "Le service d'itineraire ne repond pas.");
        }
        if (obligatoires > 0) return null;
        const { exclude_polygons: _zones, ...sansZones } = payload as Record<string, unknown>;
        try {
          response = await ask(sansZones);
          zonesAbandonnees = response.ok;
        } catch {
          // La reponse en echec d'origine est gardee : le message plus bas reste le bon.
        }
      }

      let evitementsAbandonnes = false;
      if (!response.ok && blocs.length > 0) {
        /* REGLE NEUVE : ON SE TROUVE PEUT-ETRE DANS LA RUE BARREE. Le moteur la ferme tout entiere et
         * repond << aucun chemin >> a qui vient de la signaler. On en ressort par le bout libre. */
        const evite = { ...(payload as Record<string, unknown>) };
        const sortie = await contournerDepuisLaRue({
          from: input.from,
          to: input.to,
          blocages: blocs,
          localiser,
          relier: async (a, b, eviter) => {
            const { exclude_locations: _x, ...libre } = evite;
            const r = await ask({
              ...(eviter ? evite : libre),
              locations: [a, b].map(([lon, lat]) => ({ lat, lon })),
              alternates: 0,
            });
            return r.ok ? trajetDe(await r.json()) : null;
          },
          relire: async (forme) => {
            const r = await fetch(`${moteur}/trace_route`, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                encoded_polyline: forme,
                shape_match: 'walk_or_snap',
                costing: 'auto',
                costing_options: payload.costing_options,
                turn_lanes: true,
                directions_options: payload.directions_options,
              }),
              signal: AbortSignal.timeout(timeoutMs),
            });
            return r.ok ? r.json() : null;
          },
        }).catch(() => null);
        if (sortie) {
          noter(debutMs, input, blocs.length, 'sortie de la rue barree');
          return { ...sortie, blocagesAppliques: aExclure.length, blocagesEvites: blocs.map((b) => b.id), blocageIgnore: false };
        }
      }
      if (!response.ok && aExclure.length > 0) {
        const { exclude_locations: _dropped, ...withoutAvoid } = payload as Record<string, unknown>;
        try {
          response = await ask(withoutAvoid);
          evitementsAbandonnes = response.ok;
        } catch {
          // On garde la reponse en echec d'origine : le message rendu plus bas reste le bon.
        }
      }

      if (!response.ok) {
        throw new HttpError(
          response.status === 400 ? 400 : 502,
          'routage_echec',
          "Aucun itineraire n'a pu etre calcule entre ces deux points.",
        );
      }

      const premiere: unknown = await response.json();

      /* ================================================================================
       * LE SERVEUR CHERCHE LUI-MEME LES ROUTES BARREES SUR LE TRACE — 15 DECEMBRE
       * ================================================================================
       *
       * Document << Routes barrees et Valhalla >>, etape 3 : << S'il existe deja un endpoint qui
       * appelle Valhalla : remplacer UNIQUEMENT l'appel a Valhalla par routeAvecBlocages(corps,
       * pool), garder le reste inchange. >> C'est litteralement ce qui est fait ici : tout ce
       * qui precede — les reprises, l'echeance courte du recalcul, le repli sans evitements —
       * n'a pas bouge d'une ligne, et le premier itineraire est deja calcule.
       *
       * CE QUE CELA REPARE. Les points a eviter venaient du TELEPHONE, qui ne connait que les
       * signalements d'un rayon de cinq kilometres autour du conducteur. Sur Tizi Ouzou ->
       * Draa El Mizan, six routes barrees existent dans le corridor, la plus proche a neuf
       * kilometres du depart : l'application en envoyait zero, et le trajet passait dessus.
       * Mesure faite sur la base reelle le 15 decembre.
       *
       * `input.avoid` N'EST PAS REMPLACE MAIS COMPLETE. Ce que le telephone sait reste vrai — il
       * connait le barrage que le conducteur vient a l'instant de signaler, avant meme que le
       * serveur l'ait compte. Les deux listes partent ensemble dans `exclude_locations`.
       *
       * LE PIETON EST EPARGNE, comme pour `input.avoid` quelques lignes plus haut et pour la
       * meme raison (point 5B du 21 novembre) : un barrage se franchit a pied, et une exclusion
       * dure peut rendre le trajet introuvable a quelqu'un qui voulait traverser la rue. */
      /* La derniere requete acceptee : les sens interdits, plus bas, repartent d'elle pour ne pas
       * perdre les detours que les routes barrees viennent d'obtenir. */
      let dernierCorps = payload as Record<string, unknown>;
      const gardees: unknown[] = zonesAbandonnees ? [] : carres;
      const demander = async (corps: Record<string, unknown>): Promise<unknown> => {
        /* LES ZONES D'INCIDENT RESTENT DANS CHAQUE NOUVELLE TENTATIVE. Les detours qui suivent
         * posent leurs propres carres a la place des notres ; on les remet a cote. */
        const siens = ((corps['exclude_polygons'] as unknown[] | undefined) ?? []).filter((p) => !gardees.includes(p));
        const tous = [...gardees, ...siens];
        const { exclude_polygons: _remplaces, exclude_locations, ...autres } = corps;
        const points = (exclude_locations as unknown[] | undefined)?.slice(0, EXCLUS_MAX);
        const reste = points?.length ? { ...autres, exclude_locations: points } : autres;
        const r = await ask(tous.length > 0 ? { ...reste, exclude_polygons: tous } : reste);
        if (!r.ok) return null;
        return (await r.json()) as unknown;
      };
      if (evitementsAbandonnes) {
        const { exclude_locations: _illisibles, ...sans } = dernierCorps;
        dernierCorps = sans;
      }

      const resultat = await contournerLesBlocages({
        premiere,
        corps: payload as Record<string, unknown>,
        dejaExclus: evitementsAbandonnes ? [] : avoid,
        dejaDemandes: evitementsAbandonnes ? [] : blocs,
        actif: blocagesActifs() && auto,
        appeler: async (corps) => {
          const r = await demander(corps);
          if (r) dernierCorps = corps;
          return r;
        },
        chercher: (wkt) => blocagesSurTrajet(lireBase, localiser, pointsDuWkt(wkt)),
      });
      /* << Trajet principal ET toutes les alternatives >> : un alternatif qui emprunterait encore
       * une route barree n'est pas propose. */
      if (blocs.length > 0) {
        const rep = resultat.reponse as { alternates?: unknown[] };
        const libres = rep.alternates?.filter((a) => !blocs.some((b) => empruntEncore(b, sansLesBouts(trajetDe(a), 12) ?? [])));
        if (libres && libres.length !== rep.alternates!.length) {
          (resultat as { reponse: unknown }).reponse = { ...rep, alternates: libres };
        }
      }

      /* DEUX CHAMPS AJOUTES A LA REPONSE, ET AUCUN RETIRE. Une application deja installee ne les
       * lit pas et ne s'en porte pas plus mal ; celle d'apres pourra afficher << route barree
       * signalee sur le trajet >> quand aucun detour n'existe. C'est le `blocage_ignore: true`
       * du document, en camelCase comme le reste de cette API. */
      /* LES INONDATIONS CONFIRMEES — document de decembre 2026, point 1 : << le troncon inonde est
       * exclu du calcul, comme une route barree >>. La meme boucle, donc, avec une autre question.
       * Elle part du trajet deja contourne et garde ses exclusions. */
      const inondation = await contournerLesBlocages({
        premiere: resultat.reponse,
        corps: dernierCorps,
        dejaExclus: (dernierCorps['exclude_locations'] as { lat: number; lon: number }[] | undefined) ?? [],
        actif: incidentsActifs() && input.mode === 'auto' && !options.eau,
        appeler: async (corps) => {
          const r = await demander(corps);
          if (r) dernierCorps = corps;
          return r;
        },
        chercher: (wkt) => inondationsSurTrace(lireBase, pointsDuWkt(wkt)),
      });

      /* LES SENS INTERDITS, ENSUITE ET A PART — document de decembre 2026, paragraphe 8. Rien
       * de ce qui precede ne change : on part du trajet deja contourne. << Voiture seulement :
       * ces regles ne s'appliquent jamais aux calculs d'itineraire a pied. >> */
      const sens = await contournerLesSensInterdits({
        reponse: inondation.reponse,
        corps: dernierCorps,
        actif: sensInterditsActifs() && input.mode === 'auto',
        appeler: demander,
        chercher: (trajet) => actifsPresDuTrajet(async (q) => (await db.execute(q)) as unknown as unknown[], trajet),
      });
      noter(debutMs, input, aExclure.length, resultat.ignore ? 'AUCUN DETOUR' : 'ok');
      const deplus = {
        /** << Chaque reponse contient blocages_appliques >> : combien ont ete envoyes au moteur. */
        ...(auto ? { blocagesAppliques: evitementsAbandonnes ? 0 : aExclure.length } : {}),
        ...(resultat.evites.length > 0 || resultat.ignore
          ? { blocagesEvites: resultat.evites, blocageIgnore: resultat.ignore }
          : {}),
        ...(inondation.evites.length > 0 || inondation.ignore
          ? { inondationsEvitees: inondation.evites, inondationIgnoree: inondation.ignore }
          : {}),
        ...(sens.evites.length > 0 || sens.ignore
          ? { sensInterditsEvites: sens.evites, sensInterditIgnore: sens.ignore }
          : {}),
      };
      return { ...(sens.reponse as Record<string, unknown>), ...deplus };
  };

  /**
   * Un trajet qui evite ces incidents, ou `null` s'il n'y en a pas de raisonnable. Le resultat est
   * RELU : un moteur a qui l'on interdit un carre peut encore froler l'incident par la rue d'a cote.
   */
  const detour = async (input: RouteInput, incidents: Incident[], delaiMs?: number): Promise<Record<string, unknown> | null> => {
    const aEviter = incidents.slice(0, ZONES_MAX);
    const r = await calculer(
      { ...input, alternates: 0, avecIncidents: false, zones: [...input.zones, ...aEviter].slice(-ZONES_MAX) },
      aEviter.length,
      delaiMs === undefined ? {} : { delaiMs },
    );
    return r && !passeEncoreDessus(trajetDe(r), incidents) ? r : null;
  };

  app.post(
    '/routing/route',
    { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } },
    async (req) => {
      const input = parse(routeRequest, req.body);
      return ranger(input, await avecDepart(input));
    },
  );

  /** << Ajouter les champs douteux_m et a_verifier, puis trier. >> */
  const ranger = async (input: RouteInput, reponse: Record<string, unknown>): Promise<Record<string, unknown>> => {
    if (!input.avecSurface || input.mode !== 'auto') return reponse;
    const { trip, alternates, ...reste } = reponse;
    const trajets: Trajet[] = [{ trip }, ...((alternates as Trajet[] | undefined) ?? [])];
    const moteur = valhallaFor(input.from, input.to);
    const mesures = await Promise.all(trajets.map((t) => surfaceDe(formesDe(t)[0], moteur)));
    /* LA ROUTE INONDEE RESTE EN DERNIER, quoi que dise sa surface ou sa duree : correction 7.5. */
    const sousLEau = (t: Trajet) => (t.incident as { raison?: string } | undefined)?.raison === 'flood';
    const juges = trajets.map((t, i) => (mesures[i] ? { ...t, surface: mesures[i] } : t));
    /* Le retard d'un bouchon compte dans la duree : c'est elle qu'on affiche. */
    const [premier, ...autres] = rangerParSurface(
      juges.filter((t) => !sousLEau(t)),
      (t) => dureeDe(t) + ((t.incident as { retardS?: number } | undefined)?.retardS ?? 0),
    );
    return { ...reste, ...premier, alternates: [...autres, ...juges.filter(sousLEau)] };
  };

  /** Ce que l'affiche d'un trajet doit savoir : quoi, ou, depuis quand, et le temps en plus. */
  const affiche = (incidents: Incident[]) => {
    const raison = raisonPrincipale(incidents);
    const premier = incidents.find((i) => i.kind === raison)!;
    return {
      raison,
      ids: incidents.map((i) => i.id),
      zones: incidents.map((i) => ({ lat: i.lat, lon: i.lon })),
      retardS: retardS(incidents),
      distanceM: Math.round(premier.avanceM),
      depuisMin: premier.depuisMin ?? 0,
    };
  };

  /**
   * AVANT DE PARTIR — document « 11 corrections », 7.5 : << ici, pas de limite a 3 km : tout signalement
   * actif sur le trace compte, meme loin du depart >>, sur chacun des itineraires proposes.
   *
   * JAMAIS DE PANNE : une etape qui echoue laisse la reponse telle qu'elle etait.
   */
  const marquerDepart = async (input: RouteInput, reponse: Record<string, unknown>): Promise<Record<string, unknown>> => {
    try {
      const { trip, alternates, ...reste } = reponse;
      let trajets: Trajet[] = await Promise.all(
        [{ trip }, ...((alternates as Trajet[] | undefined) ?? [])].map(async (t: Trajet) => {
          const incidents = await incidentsSurTrajet(lireBase, trajetDe(t), ['jam', 'crash']);
          return incidents.length > 0 ? { ...t, incident: affiche(incidents) } : t;
        }),
      );
      const total = (t: Trajet) => dureeDe(t) + ((t.incident as { retardS?: number } | undefined)?.retardS ?? 0);

      /* LE PREMIER EST CONCERNE : un trajet qui l'evite, s'il fait vraiment gagner du temps. */
      const premier = trajets[0]!;
      if (premier.incident) {
        const incidents = await incidentsSurTrajet(lireBase, trajetDe(premier), ['jam', 'crash']);
        const mieux = await detour(input, incidents).catch(() => null);
        if (
          mieux &&
          jugerDetour(dureeDe(premier), retardS(incidents), dureeDe(mieux)).vaut &&
          !(await surfaceDe(formesDe(mieux)[0], valhallaFor(input.from, input.to)))?.aVerifier
        ) {
          trajets = [{ trip: mieux['trip'] }, premier, ...trajets.slice(1)];
        } else {
          /* Un alternatif deja propose peut etre devenu le plus rapide : il passe devant. */
          trajets = [...trajets].sort((a, b) => total(a) - total(b));
        }
      }

      /* LA ROUTE INONDEE : tout a deja ete calcule pour l'eviter. On la montre, en dernier. */
      let eau: Trajet[] = [];
      if (Array.isArray(reste['inondationsEvitees']) && reste['inondationsEvitees'].length > 0) {
        const directe = await calculer({ ...input, alternates: 0, zones: [] }, 0, { eau: true }).catch(() => null);
        const inondees = directe ? await incidentsSurTrajet(lireBase, trajetDe(directe), ['flood']) : [];
        if (directe && inondees.length > 0) eau = [{ trip: directe['trip'], incident: affiche(inondees) }];
      }
      const gardes = [...trajets.slice(0, 3 - eau.length), ...eau];
      return { ...reste, ...gardes[0], alternates: gardes.slice(1) };
    } catch {
      return reponse;
    }
  };

  /** << Des le depart >> : le trajet conseille d'abord, puis le plus court avec son incident. */
  const avecDepart = async (input: RouteInput): Promise<Record<string, unknown>> => {
      const reponse = (await calculer(input))!;
      if (!input.avecIncidents || input.mode !== 'auto' || !incidentsActifs()) return reponse;
      if (input.affiches) return marquerDepart(input, reponse);
      /* JAMAIS DE PANNE : une base muette ou un detour introuvable laisse la reponse d'hier. */
      try {
        const fenetre = debutDuTrajet(trajetDe(reponse), NEARBY_RADIUS_M);
        const incidents = await incidentsSurTrajet(lireBase, fenetre, ['jam', 'crash']);
        if (incidents.length === 0) return reponse;
        const mieux = await detour(input, incidents);
        const retard = retardS(incidents);
        if (!mieux || !jugerDetour(dureeDe(reponse), retard, dureeDe(mieux)).vaut) return reponse;
        /* UN CHEMIN DE TERRE N'EST PAS UN DETOUR << RAISONNABLE >> pour eviter un bouchon. */
        if ((await surfaceDe(formesDe(mieux)[0], valhallaFor(input.from, input.to)))?.aVerifier) return reponse;
        /* DEUX CARTES : le conseille d'abord, puis le trajet le plus court avec son bouchon. */
        return {
          ...mieux,
          alternates: [{ trip: reponse['trip'], incident: { raison: raisonPrincipale(incidents), ids: incidents.map((i) => i.id), zones: incidents.map((i) => ({ lat: i.lat, lon: i.lon })), retardS: retard } }],
        };
      } catch {
        return reponse;
      }
  };

  /**
   * << GET /api/admin/test-route : renvoie l'itineraire et la liste des blocages appliques, pour
   * tester sans l'application. >> Reserve a l'administration.
   */
  app.get('/admin/test-route', { preHandler: [app.requireAdmin] }, async (req) => {
    const point = z
      .string()
      .transform((s) => s.split(',').map(Number))
      .pipe(z.tuple([latitude, longitude]))
      .transform(([lat, lon]) => ({ lat, lon }));
    const { from, to, mode } = parse(
      z.object({ from: point, to: point, mode: z.enum(['auto', 'pedestrian']).default('auto') }),
      req.query,
    );
    const input = parse(routeRequest, { from, to, mode, profil: 'court' });
    const { trip, alternates, ...reste } = (await calculer(input))!;
    const localiser = localiserAvec(valhallaFor(from, to));
    const blocages = mode === 'auto' ? await blocagesDeLaZone(lireBase, localiser, from, to) : [];
    return {
      ...reste,
      trajets: [{ trip }, ...((alternates as Trajet[] | undefined) ?? [])].map((x) => ({
        km: (x.trip as { summary?: { length?: number } }).summary?.length,
        minutes: Math.round(dureeDe(x) / 60),
        traverse: blocages.filter((b) => empruntEncore(b, trajetDe(x))).map((b) => b.id),
      })),
      blocages: blocages.map((b) => ({ id: b.id, signale: [b.lat, b.lon], surLaRoute: [b.latTrace, b.lonTrace], accroche: b.accroche })),
    };
  });

  /**
   * LE FILET DES NAVIGATIONS EN COURS — regle 4. Le telephone envoie le trajet qui lui reste, le
   * serveur dit ce qui le coupe desormais : routes barrees et sens interdits. Rien n'est calcule
   * ici ; s'il y a quelque chose, le telephone demande un nouveau trajet.
   */
  app.post('/routing/blocages', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req) => {
    const { forme, segment } = parse(
      z.object({ forme: z.string().min(2).max(600_000), segment: z.number().int().min(0).default(0) }),
      req.body,
    );
    /* La forme telle que le telephone l'a recue, et le segment ou il en est : ce qui est derriere
     * ne le concerne plus. */
    const trace = decoderPolyline6(forme).slice(segment).map(([x, y]) => [x, y] as PointSens);
    if (trace.length < 2) return { blocages: [], sens: [] };
    const [lon, lat] = trace[0]!;
    const localiser = localiserAvec(valhallaFor({ lat, lon }, { lat, lon }));
    const blocages = blocagesActifs() ? await blocagesSurTrajet(lireBase, localiser, trace) : [];
    const sens = sensInterditsActifs() ? await actifsPresDuTrajet(lireBase, trace) : [];
    return {
      blocages: blocages.map((b) => b.id),
      sens: sens.filter((s) => entreeDansLeSensInterdit(trace, s.trace) !== null).map((s) => s.id),
    };
  });

  /**
   * LA PORTE DU SITE WEB — regle 1 : << un seul point d'entree, impossible a contourner >>.
   *
   * Les pages web parlent directement a Valhalla, par l'adresse publique `/valhalla/route`. Nginx
   * dirige desormais cette adresse ici (deploy/nginx-valhalla-ferme.sh). Elles envoient et
   * recoivent exactement ce qu'elles echangeaient : seules les exclusions s'ajoutent, et rien pour
   * un pieton. Aucune page n'a donc a changer.
   */
  app.post('/valhalla/route', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (req, reply) => {
    const corps = parse(
      z.object({ locations: z.array(z.object({ lat: latitude, lon: longitude }).passthrough()).min(2).max(20), costing: z.string().max(30) }).passthrough(),
      req.body,
    );
    const [de, vers] = [corps.locations[0]!, corps.locations[corps.locations.length - 1]!];
    const moteur = valhallaFor(de, vers);
    let exclus: unknown[] = Array.isArray(corps['exclude_locations']) ? (corps['exclude_locations'] as unknown[]) : [];
    if (corps.costing === 'auto' && blocagesActifs()) {
      const blocs = await blocagesDeLaZone(lireBase, localiserAvec(moteur), de, vers).catch(() => []);
      exclus = [...blocs.map((b) => ({ lat: b.latTrace, lon: b.lonTrace })), ...exclus].slice(0, EXCLUS_MAX);
    }
    const ask = (b: unknown) =>
      fetch(`${moteur}/route`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(b),
        signal: AbortSignal.timeout(12_000),
      });
    try {
      let r = await ask(exclus.length > 0 ? { ...corps, exclude_locations: exclus } : corps);
      if (!r.ok && exclus.length > 0) r = await ask(corps);
      return reply.code(r.status).type('application/json').send(await r.text());
    } catch {
      throw new HttpError(503, 'routage_indisponible', "Le service d'itineraire ne repond pas.");
    }
  });

  /** La surface du trajet en cours, demandee a part : un recalcul en roulant ne l'attend pas. */
  app.post('/routing/surface', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req) => {
    const { forme } = parse(z.object({ forme: z.string().min(2).max(600_000) }), req.body);
    const debut = decoderPolyline6(forme)[0];
    if (!debut) return {};
    const ici = { lat: debut[1], lon: debut[0] };
    const surface = await surfaceDe(forme, valhallaFor(ici, ici), 8_000);
    return surface ? { surface } : {};
  });

  /**
   * << VERIFIER CHAQUE NAVIGATION >> — document de decembre 2026, point 1, paragraphe 3.2.
   *
   * C'EST LE TELEPHONE QUI DEMANDE, et non le serveur qui surveille : il n'y a pas de liste des
   * navigations en cours ici, et le recalcul << Route barree >> marche deja ainsi. Le telephone
   * recoit les signalements en direct, voit qu'il y en a un devant lui, et pose la question.
   *
   * TROIS REPONSES : rien a faire (objet vide) ; un detour a appliquer ; ou, pour une inondation
   * toute proche sans autre chemin, << soyez prudent >>.
   */
  app.post(
    '/routing/incidents',
    { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (req) => {
      const input = parse(incidentsRequest, req.body);
      if (input.mode !== 'auto' || !incidentsActifs()) return {};
      const fenetre = debutDuTrajet(input.trace, NEARBY_RADIUS_M);
      const incidents = (await incidentsSurTrajet(lireBase, fenetre)).filter((i) => !input.ignores.includes(i.id));
      if (incidents.length === 0) return {};

      const inondation = incidents.find((i) => i.kind === 'flood');
      const raison = raisonPrincipale(incidents);
      const ids = incidents.map((i) => i.id);
      /* La distance se compte jusqu'a celui dont on parle, et non jusqu'au premier de la liste. */
      const info = { raison, ids, distanceM: Math.round(incidents.find((i) => i.kind === raison)!.avanceM) };
      let mieux: Record<string, unknown> | null;
      try {
        mieux = await detours.lire(
          cleDetour({
            from: input.from,
            to: input.to,
            heading: input.heading,
            signalements: ids,
            reglages: [input.language, profilDe(input), input.avoid, input.zones],
          }),
          async () => {
            const trouve = await detour(input, incidents, DETOUR_MAX_MS);
            if (!trouve || inondation) return trouve;
            /* LA SURFACE SE RETIENT AVEC LE DETOUR : mesuree a chaque demande, elle envoyait mille requetes
             * au moteur pour mille conducteurs devant le meme bouchon.
             * Un confort ne justifie pas une piste. */
            const s = await surfaceDe(formesDe(trouve)[0], valhallaFor(input.from, input.to), 2_500);
            return { ...trouve, douteux: s?.aVerifier === true };
          },
        );
      } catch (error) {
        /* << Si la file est pleine, l'application garde le trajet actuel et affiche seulement
         * l'information : jamais de panne. >> */
        if (error instanceof FilePleine) return { ...info, occupe: true };
        throw error;
      }
      if (!mieux) {
        /* << S'il n'existe aucun trajet de contournement : aucun recalcul, message une seule fois. >>
         * `prudence` est ce que lit une application plus ancienne. */
        return { ...info, sansDetour: true, ...(inondation && inondation.avanceM <= INONDATION_PROCHE_M ? { prudence: true, ids: [inondation.id] } : {}) };
      }
      const { gainS, vaut } = jugerDetour(input.tempsRestantS, retardS(incidents), dureeDe(mieux));
      /* `vus` : la recherche est faite, et rien ne vaut la peine. Elle ne se refera pas. */
      if (!inondation && !vaut) return { vus: ids };
      if (!inondation && mieux['douteux']) return { vus: ids };
      return {
        raison: raisonPrincipale(incidents),
        ids: incidents.map((i) => i.id),
        zones: incidents.map((i) => ({ lat: i.lat, lon: i.lon })),
        gainS: Math.round(gainS),
        /** << Avec le temps en plus >> : le detour compare au trajet, sans retard estime. */
        ecartS: Math.round(dureeDe(mieux) - input.tempsRestantS),
        distanceM: info.distanceM,
        annulable: !inondation,
        trip: mieux['trip'],
      };
    },
  );

  /**
   * Limite de vitesse reglementaire du troncon le plus proche, quand OpenStreetMap la connait.
   *
   * Valhalla la conserve dans ses tuiles (`edge_info.speed_limit`, en km/h ; `0` = non
   * renseignee). L'application interroge cette route rarement — au plus une fois toutes les
   * vingt secondes et apres 250 m parcourus — et se rabat sinon sur le type de route lu dans
   * les tuiles deja affichees. Aucune limite inventee : `null` quand on ne sait pas.
   */
  app.get('/routing/speed-limit', {
    config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
  }, async (req) => {
    const { lat, lon } = parse(
      z.object({ lat: latitude, lon: longitude }),
      { lat: Number((req.query as Record<string, string>).lat), lon: Number((req.query as Record<string, string>).lon) },
    );

    try {
      const response = await fetch(`${valhallaFor({ lat, lon }, { lat, lon })}/locate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ locations: [{ lat, lon }], costing: 'auto', verbose: true }),
        signal: AbortSignal.timeout(6_000),
      });
      if (!response.ok) return { limitKmh: null };

      const data = (await response.json()) as
        | { edges?: { edge_info?: { speed_limit?: number } }[] }[]
        | undefined;
      const limit = data?.[0]?.edges?.[0]?.edge_info?.speed_limit ?? 0;
      return { limitKmh: limit > 0 ? limit : null };
    } catch {
      // Moteur injoignable ou trop lent : pas de limite plutot qu'une erreur. Ce n'est qu'un
      // affichage d'appoint, il ne doit jamais gener la navigation.
      return { limitKmh: null };
    }
  });
};

export default routes;
