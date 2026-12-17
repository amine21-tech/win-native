import { sql } from 'drizzle-orm';
import { blocageConfirme, exclutLesItineraires, phaseBlocage, type ReportKind } from '@win/shared';
import { degageSql, temoinsColumn } from './blocagesSql.js';
import {
  allegerTrace,
  ligneWkt,
  MAX_EXCLUS,
  MAX_PASSES,
  petitPolygone,
  RAYON_TRACE_M,
  traceDeLaReponse,
} from './blocagesTrace.js';

/**
 * ================================================================================
 * FAIRE TENIR COMPTE A VALHALLA DES ROUTES BARREES — document « Routes barrées et Valhalla »
 * ================================================================================
 *
 *   << Cible : App -> serveur WIN -> (1) calcul normal (2) le serveur cherche les routes barrees
 *   confirmees situees sur ce trace (3) s'il y en a, nouvel appel Valhalla avec
 *   exclude_locations -> itineraire qui les contourne. >>
 *
 * POURQUOI << CALCUL D'ABORD, VERIFICATION ENSUITE >> ET NON L'INVERSE. C'est la phrase du
 * document, et elle est juste : on n'exclut que les barrages REELLEMENT sur le chemin. Exclure
 * d'avance tous les barrages de la wilaya ferait une liste que Valhalla refuse, et surtout
 * ferait payer a chaque conducteur le detour de barrages qui ne le concernent pas. Le second
 * appel n'existe que lorsqu'il y a vraiment un barrage devant.
 *
 * ================================================================================
 * NE RIEN CASSER : LES QUATRE PORTES DE SORTIE
 * ================================================================================
 *
 * Ce module est traverse par TOUS les calculs d'itineraire, y compris les recalculs en roulant.
 * Une faute ici ne priverait pas d'une fonction : elle priverait d'itineraire. Quatre sorties
 * rendent donc l'itineraire NORMAL plutot qu'une erreur, et elles sont dans le document :
 *
 *   1. L'interrupteur est eteint    -> premiere reponse, telle quelle.
 *   2. La base ou Valhalla echoue   -> premiere reponse, telle quelle (<< jamais de panne >>).
 *   3. Aucun autre chemin possible  -> premiere reponse, marquee `blocageIgnore`.
 *   4. Le trace est illisible       -> premiere reponse, telle quelle.
 *
 * LE PIETON N'EST PAS CONCERNE, et cette porte-la est anterieure au document : point 5B du
 * 21 novembre, << ne concerne QUE le costing 'auto' >>. Un barrage, un chantier, une route
 * coupee a la circulation se franchissent a pied. La route qui appelle ce module s'en charge.
 *
 * ================================================================================
 * L'INTERRUPTEUR, ET POURQUOI SON DEFAUT EST INVERSE PAR RAPPORT AU DOCUMENT
 * ================================================================================
 *
 * Le document ecrit : << Interrupteur : variable d'environnement WIN_BLOCAGES_ON=1. A 0 ou
 * absente, le comportement est exactement l'ancien. >> Ici, ABSENTE VEUT DIRE ALLUME, et seul un
 * `0` explicite eteint. C'est le seul ecart au document, il est assume, et le voici :
 *
 * L'INTENTION DE L'INTERRUPTEUR EST LE RETOUR EN ARRIERE, et elle est entierement servie par
 * `WIN_BLOCAGES_ON=0` : une ligne dans le `.env`, un redemarrage, et le serveur se comporte
 * comme avant. Ce que le defaut << eteint >> ajoute, ce n'est pas de la securite — c'est le
 * risque que la correction soit livree sans etre allumee. Le deploiement de cette API se fait a
 * la main, fichier par fichier, et le `.env` du serveur n'est pas dans le depot : une variable
 * oubliee la-bas, et le client testerait une version ou rien n'a change, apres avoir signale
 * que rien ne changeait. C'est exactement l'histoire de la photo d'arrivee, qui existait depuis
 * << Fleches v2 >> et qu'on ne voyait jamais.
 */

/** L'interrupteur du document. `0` eteint ; toute autre valeur, ou l'absence, laisse allume. */
export function blocagesActifs(env: NodeJS.ProcessEnv = process.env): boolean {
  return env['WIN_BLOCAGES_ON'] !== '0';
}

/**
 * UN BARRAGE RETENU — ET DEUX POINTS, PAS UN.
 *
 * `lat`/`lon` est le point SIGNALE, celui que la carte affiche et que le conducteur a depose.
 * `latTrace`/`lonTrace` est sa PROJECTION sur le trace : le point de la route le plus proche.
 *
 * ================================================================================
 * C'EST LA PROJECTION QU'ON DONNE A VALHALLA, ET VOICI LA MESURE QUI L'IMPOSE
 * ================================================================================
 *
 * Le 17 decembre, sur le serveur en production, Tizi Ouzou -> Draa El Mizan :
 *
 *   en excluant les POINTS SIGNALES : 41,1 km, et les deux barrages restent a 12,5 m et 13,7 m
 *                                     du trace rendu. L'itineraire passe dessus.
 *   en excluant leurs PROJECTIONS   : 45,9 km, et les deux barrages sont a 1,9 km du trace.
 *
 * POURQUOI. Un signalement est depose depuis la voiture : son point tombe a une dizaine de
 * metres de l'axe de la chaussee. `exclude_locations` rattache ce point a l'arete la plus
 * proche — une contre-allee, un trottoir, le sens oppose — et la route que l'itineraire emprunte
 * reste ouverte. La projection, elle, est par construction SUR cette arete-la.
 *
 * ET C'EST POURQUOI LE PREMIER ESSAI MENTAIT. Le serveur annoncait `blocagesEvites: [deux ids]`
 * et `blocageIgnore: false` sur un itineraire qui passait droit sur les deux barrages. Un
 * resultat faux annonce comme bon : pire qu'une panne, parce que rien ne le signale.
 */
export type BlocageSurTrace = {
  readonly id: string;
  readonly lat: number;
  readonly lon: number;
  readonly latTrace: number;
  readonly lonTrace: number;
  readonly kind: ReportKind;
};

type LigneBase = {
  id: string;
  kind: ReportKind;
  lat: number;
  lon: number;
  latTrace: number;
  lonTrace: number;
  temoins: number | null;
  bloqueLe: string | null;
  praticableOui: number | null;
};

/**
 * LES ROUTES BARREES CONFIRMEES QUI SONT SUR CE TRACE.
 *
 * ================================================================================
 * LA DECISION N'EST PAS PRISE EN SQL, ET C'EST VOLONTAIRE
 * ================================================================================
 *
 * La vue du document tranche en SQL (<< AND (SELECT COUNT(DISTINCT v.user_id) ...) >= 2 >>). Ici
 * la requete RAMENE les elements du jugement — temoins, date de confirmation, reponses
 * << praticable >> — et le jugement lui-meme est rendu par `blocageConfirme` et `phaseBlocage`,
 * en TypeScript. Ce sont les MEMES fonctions que celles dont depend la carte et celles que
 * l'application applique de son cote.
 *
 * CE QUE LA VUE DU DOCUMENT AURAIT CASSE. Elle exclut tout blocage a deux temoins, point. Or
 * depuis le point H du correctif v2 un blocage confirme traverse trois etats : `bloque`,
 * `probation` (provisoirement rouvert au bout de 7 ou 30 jours, pour que deux conducteurs
 * puissent repondre << praticable ? >>) et `degage`. Un blocage en PROBATION doit rester
 * ROUTABLE : c'est la condition meme pour que quelqu'un y repasse et reponde. En l'excluant,
 * plus personne n'y passe, plus personne ne repond, et la route reste coupee pour toujours —
 * la phase 2 serait morte sans qu'aucun test ne le montre, puisque rien n'aurait change a
 * l'ecran. C'est la raison d'etre de `exclutLesItineraires`, et elle est respectee ici.
 *
 * `LIMIT 50` : le plafond de Valhalla. Au-dela, la liste serait refusee de toute facon.
 */
export async function chercherBlocagesSurTrace(
  wkt: string,
  rayonM: number = RAYON_TRACE_M,
): Promise<BlocageSurTrace[]> {
  /* ================================================================================
   * LA BASE EST IMPORTEE ICI, A L'APPEL, ET NON EN TETE DE FICHIER
   * ================================================================================
   *
   * `db/client.js` VALIDE LA CONFIGURATION DES SON CHARGEMENT : sans DATABASE_URL, JWT_SECRET et
   * PUBLIC_BASE_URL, il refuse de se charger — ce qui est juste pour un serveur qui demarre, et
   * fatal pour un verificateur. Importe en tete, il rendait `contournerLesBlocages` impossible a
   * rejouer dans un terminal : le script mourait sur << Configuration invalide >> avant d'avoir
   * teste la moindre regle.
   *
   * CE N'EST PAS UN CONTOURNEMENT, C'EST LA REGLE DE CE DEPOT. Une regle qu'on ne peut eprouver
   * qu'en deployant n'est pas eprouvee ; c'est ce qui est ecrit dans shared/probation.ts, et
   * c'est ce qui vaut ici. Le seul endroit de ce module qui a besoin d'une base, c'est cette
   * fonction-ci — et elle n'est jamais appelee par le verificateur, qui injecte la sienne.
   *
   * LE COUT EST NUL EN PRODUCTION : l'import est mis en cache par Node des le premier appel. */
  const { db } = await import('../db/client.js');
  const lignes = (await db.execute(sql`
    SELECT r.id,
           r.kind,
           ST_Y(r.geom::geometry) AS lat,
           ST_X(r.geom::geometry) AS lon,
           /* LA PROJECTION DU BARRAGE SUR LE TRACE — c'est elle qu'on exclura, et non le point
            * signale : voir la mesure du 17 decembre en tete de BlocageSurTrace. PostGIS la
            * calcule en geometrie plane, ce qui est exact a cette echelle (vingt-cinq metres). */
           ST_Y(ST_ClosestPoint(ST_GeogFromText(${wkt})::geometry, r.geom::geometry)) AS "latTrace",
           ST_X(ST_ClosestPoint(ST_GeogFromText(${wkt})::geometry, r.geom::geometry)) AS "lonTrace",
           ${temoinsColumn} AS "temoins",
           r.bloque_le AS "bloqueLe",
           CASE WHEN r.bloque_le IS NULL THEN 0 ELSE
             (SELECT count(*)::int FROM report_praticable p
               WHERE p.report_id = r.id AND p.praticable AND p.created_at > r.bloque_le)
           END AS "praticableOui"
      FROM reports r
     WHERE r.status = 'active'
       AND r.kind IN ('block', 'works')
       AND (r.expires_at IS NULL OR r.expires_at > now())
       AND NOT ${degageSql}
       AND ST_DWithin(r.geom, ST_GeogFromText(${wkt}), ${rayonM})
     LIMIT 50
  `)) as unknown as LigneBase[];

  return lignes
    .filter(
      (l) =>
        blocageConfirme(l.temoins) &&
        exclutLesItineraires(
          phaseBlocage({
            bloqueLe: l.bloqueLe,
            oui: l.praticableOui ?? 0,
          }),
        ),
    )
    .map((l) => ({
      id: l.id,
      lat: Number(l.lat),
      lon: Number(l.lon),
      latTrace: Number(l.latTrace),
      lonTrace: Number(l.lonTrace),
      kind: l.kind,
    }));
}

/** Ce que la route doit savoir du resultat, en plus de la reponse Valhalla elle-meme. */
export type ResultatBlocages = {
  /** La reponse a rendre au telephone. */
  readonly reponse: unknown;
  /** Les barrages que le trace rendu contourne. */
  readonly evites: readonly string[];
  /** Un barrage est sur le trace et AUCUN detour n'existe : l'itineraire passe dessus. */
  readonly ignore: boolean;
};

/**
 * LA BOUCLE : calculer, chercher, exclure, VERIFIER, recommencer.
 *
 * `appeler` et `chercher` sont INJECTES. Ce n'est pas de la souplesse pour la souplesse : c'est
 * ce qui permet au verificateur de rejouer chaque situation — detour simple, detour en deux
 * passes, barrage que Valhalla refuse de lacher, interrupteur eteint, aucun chemin, base en
 * panne, erreur Valhalla — avec un faux Valhalla et une fausse base, dans un terminal.
 *
 * ================================================================================
 * << VERIFIER >> EST NOUVEAU, ET C'EST CE QUI MANQUAIT LE 15 DECEMBRE
 * ================================================================================
 *
 * La premiere version s'arretait des qu'une passe ne trouvait plus de barrage NOUVEAU. Or
 * lorsque Valhalla rend un trace qui passe encore sur le barrage qu'on vient de lui demander
 * d'eviter, la passe suivante retrouve le MEME — donc << rien de nouveau >> — donc la boucle
 * s'arretait en declarant l'itineraire propre. C'est exactement ce qui s'est produit en
 * production : deux barrages annonces evites, et un trajet qui passait a douze metres d'eux.
 *
 * MAINTENANT UN BARRAGE QUI REVIENT FAIT MONTER D'UN CRAN plutot que terminer la boucle :
 *
 *   1er cran — on exclut sa PROJECTION sur le trace (`exclude_locations`) ;
 *   2e cran  — on pose un petit carre de dix metres autour (`exclude_polygons`), qui retire
 *              toutes les aretes qui le traversent, dans les deux sens ;
 *   plus rien — on rend l'itineraire normal en le marquant `blocageIgnore`.
 *
 * ET LE TRACE RENDU EST TOUJOURS CELUI QU'UNE RECHERCHE A VALIDE : la boucle ne sort par le haut
 * que lorsqu'une recherche faite APRES le dernier calcul ne trouve plus rien. Cela coute une
 * requete de plus quand il y a un barrage, et aucune quand il n'y en a pas.
 */
export async function contournerLesBlocages(args: {
  readonly premiere: unknown;
  readonly corps: Record<string, unknown>;
  readonly dejaExclus: readonly { lat: number; lon: number }[];
  readonly actif: boolean;
  readonly appeler: (corps: Record<string, unknown>) => Promise<unknown>;
  readonly chercher: (wkt: string) => Promise<BlocageSurTrace[]>;
}): Promise<ResultatBlocages> {
  const sansRien = { reponse: args.premiere, evites: [], ignore: false } as const;
  if (!args.actif) return sansRien;

  /** Les barrages qu'on demande a Valhalla d'eviter, et a quel cran on en est pour chacun. */
  const exclus = new Map<string, { b: BlocageSurTrace; polygone: boolean }>();
  const ids = () => [...exclus.keys()];
  let meilleure = args.premiere;

  try {
    for (let calculs = 0; ; ) {
      const wkt = ligneWkt(allegerTrace(traceDeLaReponse(meilleure)));
      if (!wkt) break;

      const trouves = await args.chercher(wkt);
      /* LA SEULE SORTIE PAR LE HAUT : plus aucun barrage sur le trace qu'on s'apprete a rendre. */
      if (trouves.length === 0) break;

      if (calculs >= MAX_PASSES) {
        return { reponse: meilleure, evites: ids(), ignore: true };
      }

      let progres = false;
      for (const b of trouves) {
        const deja = exclus.get(b.id);
        if (!deja) {
          if (exclus.size < MAX_EXCLUS) {
            exclus.set(b.id, { b, polygone: false });
            progres = true;
          }
        } else if (!deja.polygone) {
          /* IL EST REVENU SUR LE TRACE MALGRE L'EXCLUSION DE SON POINT : on passe au carre. */
          exclus.set(b.id, { b: deja.b, polygone: true });
          progres = true;
        }
        /* deja au polygone et toujours la : on ne sait plus rien tenter pour celui-ci. */
      }
      /* AUCUN CRAN A MONTER veut dire qu'un barrage resiste a tout ce qu'on sait faire. On rend
       * le trace en l'annoncant pour ce qu'il est, plutot que de tourner trois fois pour rien. */
      if (!progres) return { reponse: meilleure, evites: ids(), ignore: true };

      const points = [...exclus.values()].filter((e) => !e.polygone);
      const carres = [...exclus.values()].filter((e) => e.polygone);
      const tentative = await args.appeler({
        ...args.corps,
        exclude_locations: [
          ...args.dejaExclus.map((p) => ({ lat: p.lat, lon: p.lon })),
          ...points.map((e) => ({ lat: e.b.latTrace, lon: e.b.lonTrace })),
        ],
        ...(carres.length > 0
          ? {
              exclude_polygons: carres.map((e) =>
                petitPolygone([e.b.lonTrace, e.b.latTrace]).map(([lon, lat]) => [lon, lat]),
              ),
            }
          : {}),
      });
      calculs += 1;

      /* << Pas d'autre chemin : si le blocage rend tout itineraire impossible, on renvoie
       * l'itineraire normal avec blocage_ignore: true. >> On rend la PREMIERE reponse et non la
       * derniere bonne : c'est celle qui part de la position reelle du conducteur, et c'est
       * elle qu'il aurait eue sans cette fonction. */
      if (!(tentative as { trip?: unknown } | null)?.trip) {
        return { reponse: args.premiere, evites: ids(), ignore: true };
      }
      meilleure = tentative;
    }
  } catch {
    /* << Jamais de panne : si la base ou Valhalla echoue pendant la verification, l'itineraire
     * normal est renvoye. >> Rien n'est relance, rien n'est signale au telephone : il recoit
     * l'itineraire qu'il aurait recu hier. */
    return sansRien;
  }

  return { reponse: meilleure, evites: ids(), ignore: false };
}
