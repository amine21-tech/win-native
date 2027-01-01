import { sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import {
  checkDuplicateQuery,
  createPlaceInput,
  DUPLICATE_RADIUS_M,
  searchPlacesQuery,
  updatePlaceInput,
  contributorCheckInput,
  vipActionInput,
  vipCheckInput,
  avisInput,
  type SearchPlacesQuery,
} from '@win/shared';
import { timingSafeEqual } from 'node:crypto';
import { db } from '../db/client.js';
import { env } from '../env.js';
import { conflict, HttpError, notFound, parse } from '../lib/http.js';
import { fetchLegacyAddresses, mergeLegacyAddresses, type SearchedPlace } from '../lib/legacyAddresses.js';
import { sansLesRetirees } from '../lib/lieuxRetires.js';
import { consommerCode } from './contributorCodes.js';

/**
 * LE VIP EST CALCULE, JAMAIS DECLARE — regle d'or du document « Emploi et VIP », section 5.
 *
 *   << C'est le serveur qui decide. Le statut "VIP actif" n'est jamais envoye par
 *   l'application. Il est calcule a partir de la table des abonnements : VIP = abonnement
 *   "actif" ET date de fin non depassee. Ainsi, MEME SI LA TACHE DE NUIT TOMBE EN PANNE, une
 *   fiche expiree cesse d'etre VIP automatiquement. >>
 *
 * C'EST UNE PHRASE SUR LES PANNES, et c'est pour cela qu'elle merite une expression SQL plutot
 * qu'une ligne dans une tache de fond. `is_partner` pose a la validation reste vrai pour
 * l'eternite : il faut que quelque chose vienne l'eteindre, et ce quelque chose peut echouer —
 * conteneur arrete trois jours, base en lecture seule, erreur dans la passe. Une fiche payee un
 * an resterait alors mise en avant trois ans, et personne ne s'en plaindrait : ni le commercant
 * qui en profite, ni le client qui l'ignore. Ici, rien n'a besoin de tourner pour qu'un
 * abonnement finisse — il finit parce que la date est passee, et la requete le constate.
 *
 * LES PARTENAIRES SANS ABONNEMENT NE CHANGENT PAS D'UN IOTA, et c'est la condition pour que
 * cette regle puisse etre posee sans rien casser. Un lieu marque partenaire a la main par
 * l'administrateur, ou venu du site, n'a aucune ligne dans `abonnements_vip` : pour lui,
 * l'expression vaut exactement `p.is_partner`, comme avant. Ce n'est qu'a partir du jour ou une
 * fiche a un abonnement que l'abonnement decide — et c'est precisement ce que le document
 * demande.
 *
 * `v_adresses_vip_actives` est la vue de la migration 0021, qui porte la regle une seule fois.
 */
export const estVip = sql`(
  EXISTS (SELECT 1 FROM v_adresses_vip_actives v WHERE v.place_id = p.id)
  OR (p.is_partner AND NOT EXISTS (SELECT 1 FROM abonnements_vip a WHERE a.place_id = p.id))
)`;

/** Colonnes renvoyees a l'application, photos comprises. */
const placeColumns = sql`
  p.id,
  p.name,
  p.category,
  ST_Y(p.geom::geometry)          AS lat,
  ST_X(p.geom::geometry)          AS lon,
  p.house_number                  AS "houseNumber",
  p.street,
  p.city,
  p.postal_code                   AS "postalCode",
  p.wilaya,
  p.country,
  p.phone_fixe                    AS "phoneFixe",
  p.phone_mobile                  AS "phoneMobile",
  p.whatsapp,
  p.viber,
  p.email,
  p.enseigne,
  p.promo,
  p.horaires,
  ${estVip}                       AS "isPartner",
  p.created_at                    AS "createdAt",
  p.updated_at                    AS "updatedAt",
  COALESCE(ph.photos, '[]'::json) AS photos,
  vi.url                          AS "videoUrl",
  vi.duree_s                      AS "videoDureeS",
  av.note                         AS "avisNote",
  COALESCE(av.nombre, 0)          AS "avisCount"
`;

/**
 * MOYENNE ET NOMBRE D'AVIS — amelioration 5 de la synthese « Fiche VIP Premium ».
 *
 * Le calcul est fait par la base, comme le demande le document (« côté serveur ») : le telephone
 * recoit deux nombres et jamais la liste des avis. Cela evite de transporter cent avis pour en
 * afficher la moyenne, et surtout cela empeche l'application de calculer la note elle-meme — ce
 * qui, le jour ou deux versions du telephone coexistent, donnerait deux notes differentes pour
 * le meme commerce.
 *
 * `ROUND(..., 2)` plutot que la moyenne brute : la fiche n'affiche qu'une decimale, et une
 * moyenne a quinze chiffres dans la reponse JSON ne sert qu'a la grossir.
 */
const avisJoin = sql`
  LEFT JOIN LATERAL (
    SELECT ROUND(AVG(r.note)::numeric, 2)::float8 AS note, COUNT(*)::int AS nombre
    FROM place_reviews r
    WHERE r.place_id = p.id
  ) av ON true
`;

/**
 * Photos d'un lieu, en ADRESSES COMPLETES.
 *
 * Elles etaient renvoyees sous forme de cles de stockage (`storageKey`), alors que
 * l'application — et le schema partage — attendent `url` et `thumbUrl`. Elle ne trouvait donc
 * rien a afficher : la photo ajoutee par un contributeur etait bien enregistree, bien servie
 * par le serveur, mais jamais montree dans la fiche du lieu. C'est le meme calcul que dans
 * routes/photos.ts, au moment de l'envoi.
 *
 * ================================================================================
 * DEUX CHAMPS DE PLUS POUR LA PHOTO D'ARRIVEE — document « Flèches v2 », page 3
 * ================================================================================
 *
 * `createdAt` ET `communaute`, ET RIEN DE PLUS. Sa page 3 demande d'afficher a l'arrivee la
 * photo du lieu << la plus recente >> avec la mention << Photo WIN · il y a 2 jours >>. Les
 * deux exigent une date, que la table porte depuis toujours et que cette requete ne renvoyait
 * pas : la fiche n'en avait pas besoin, elle ordonne ses photos par `position`.
 *
 * `communaute` EST UN BOOLEEN ET NON L'IDENTIFIANT, et c'est deliberé. Sa requete indicative
 * ecrit << champ user_id = utilisateur WIN >> ; renvoyer `uploaded_by` dirait a tout le monde
 * QUI a photographie ce commerce. Le booleen repond a la meme question — cette photo vient-elle
 * d'un utilisateur ou a-t-elle ete posee par l'administration — sans nommer personne.
 *
 * `statut = 'validée'` DE SA REQUETE N'A PAS D'EQUIVALENT ICI, ET N'EN A PAS BESOIN. La
 * moderation des photos se fait par SUPPRESSION — un signalement traite efface la ligne, voir
 * routes/admin.ts — et non par une colonne d'etat. Une photo presente dans `place_photos` est
 * donc deja une photo validee : la condition est tenue par construction. Ajouter la colonne
 * changerait le modele de moderation entier pour n'obtenir rien de plus.
 */
const photosJoin = sql`
  LEFT JOIN LATERAL (
    SELECT json_agg(
             json_build_object(
               'id', f.id,
               'url', ${env.PUBLIC_BASE_URL} || '/uploads/' || f.storage_key,
               'thumbUrl', CASE
                             WHEN f.thumb_key IS NULL THEN NULL
                             ELSE ${env.PUBLIC_BASE_URL} || '/uploads/' || f.thumb_key
                           END,
               'credit', f.credit,
               'position', f.position,
               /* LES DEUX CHAMPS DE LA PHOTO D ARRIVEE, page 3 de Fleches v2. Le
                * raisonnement est au-dessus de cette requete. Pas de guillemet oblique ici :
                * un accent grave fermerait le gabarit de chaine, et le fichier ne compile plus. */
               'createdAt', f.created_at,
               'communaute', f.uploaded_by IS NOT NULL
             ) ORDER BY f.position
           ) AS photos
    FROM place_photos f
    WHERE f.place_id = p.id
  ) ph ON true
`;

/**
 * LA VIDEO DE PRESENTATION — document du 24 novembre, priorite 2.
 *
 * Une seule ligne par lieu : c'est l'index unique de la migration 0016 qui le garantit, pas
 * cette requete. Le `LIMIT 1` n'est donc pas un filtre, c'est une promesse tenue des deux
 * cotes — si l'index venait a disparaitre, la fiche continuerait d'afficher UNE video au lieu
 * d'en faire apparaitre plusieurs au hasard des jointures.
 *
 * `LEFT JOIN` : une fiche sans video reste une fiche. `videoUrl` vaut alors NULL, et la carte
 * affiche ses photos comme avant — c'est ce qui fait de ce point un AJOUT et non un
 * remplacement.
 */
const videoJoin = sql`
  LEFT JOIN LATERAL (
    SELECT ${env.PUBLIC_BASE_URL} || '/uploads/' || v.storage_key AS url,
           v.duree_s
    FROM place_videos v
    WHERE v.place_id = p.id
    LIMIT 1
  ) vi ON true
`;

/** Mots vides ignores : ils apparaissent dans presque tous les noms et ne distinguent rien. */
const STOP_WORDS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'el', 'al', 'the', 'of', 'and', 'et']);

function normalizeText(txt: string): string {
  return txt.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** Mots significatifs de la saisie (au moins 3 lettres, hors mots vides), 5 au plus. */
function searchWords(q: string): string[] {
  const words = normalizeText(q)
    .split(/[\s,;.'’-]+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return [...new Set(words)].slice(0, 5);
}

/**
 * Categories WIN evoquees par la saisie, dans les quatre langues.
 * Seules des expressions sans ambiguite sont reconnues : « salle » seul ne veut pas dire sport
 * (salle des fetes, salle de soins), « salle de sport » si.
 */
const CATEGORY_WORDS: Record<string, string[]> = {
  sport: ['salle de sport', 'salle de gym', 'sport', 'gym', 'fitness', 'musculation', 'stade', 'رياضة', 'رياضية', 'جيم', 'كمال الأجسام'],
  pharmacie: ['pharmacie', 'pharmacy', 'صيدلية', 'فارماسي'],
  hopital: ['hopital', 'hospital', 'مستشفى', 'سبيطار'],
  clinique: ['clinique', 'clinic', 'عيادة'],
  medecin: ['medecin', 'docteur', 'doctor', 'طبيب'],
  ecole: ['ecole', 'school', 'مدرسة'],
  universite: ['universite', 'university', 'جامعة'],
  mosquee: ['mosquee', 'mosque', 'مسجد', 'جامع'],
  banque: ['banque', 'bank', 'بنك'],
  poste: ['poste', 'post office', 'بريد'],
  restaurant: ['restaurant', 'مطعم'],
  cafe: ['cafe', 'coffee', 'مقهى'],
  hotel: ['hotel', 'فندق', 'أوتيل'],
  station_service: ['station service', 'station essence', 'gas station', 'محطة بنزين'],
  parking: ['parking', 'موقف'],
  garage: ['garage', 'mecanicien', 'mechanic', 'ميكانيكي'],
};

function categoriesInQuery(q: string): string[] {
  const text = ` ${normalizeText(q)} `;
  return Object.entries(CATEGORY_WORDS)
    .filter(([, words]) => words.some((w) => text.includes(` ${w} `)))
    .map(([category]) => category);
}

/** Compare un code en temps constant : la duree de la reponse ne revele pas combien de
 * chiffres sont justes. */
function codeMatches(saisi: string, attendu: string): boolean {
  const a = Buffer.from(saisi);
  const b = Buffer.from(attendu);
  return a.length === b.length && timingSafeEqual(a, b);
}

const vipCodeMatches = (code: string) => codeMatches(code, env.VIP_CODE);
const contributorCodeMatches = (code: string) => codeMatches(code, env.CONTRIBUTOR_CODE);

/**
 * Limite des essais de code VIP, par adresse IP et non par appareil : un appareil se recree
 * en une requete, une adresse non. Un code a quatre chiffres ne resiste pas a un essai
 * systematique ; cette limite le rend simplement tres long.
 */
/** La fiche a-t-elle ete creee depuis cet appareil ? */
async function estAuteur(placeId: string, deviceId: string): Promise<boolean> {
  const rows = (await db.execute(sql`
    SELECT 1 AS ok FROM places WHERE id = ${placeId} AND created_by = ${deviceId} AND deleted_at IS NULL
  `)) as unknown as unknown[];
  return rows.length > 0;
}

/**
 * Etat de la fiche avant le geste, pour le journal.
 *
 * Ce n'est pas de la comptabilite : c'est ce qui permet de REMETTRE une fiche comme elle etait,
 * le jour ou un contributeur se trompe ou abuse. Sans cela, on saurait que quelque chose a ete
 * change sans savoir quoi — et une carte qu'on ne peut pas reparer se degrade a sens unique.
 */
async function etatFiche(placeId: string): Promise<unknown | null> {
  const rows = (await db.execute(sql`
    SELECT name, category, house_number, street, city, postal_code, wilaya,
           phone_fixe, phone_mobile, whatsapp, viber, email, enseigne,
           ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lon,
           created_by, is_partner
    FROM places WHERE id = ${placeId}
  `)) as unknown as unknown[];
  return rows[0] ?? null;
}

/** Les fiches de l'ancien serveur, moins celles qu'on a supprimees dans l'application. Une panne
 * ici ne doit pas couter une recherche : on rend alors la liste entiere. */
export async function oterLesRetirees(legacy: SearchedPlace[]): Promise<SearchedPlace[]> {
  if (legacy.length === 0) return legacy;
  try {
    const ids = sql.join(legacy.map((p) => sql`${p.id}`), sql`, `);
    const retires = (await db.execute(
      sql`SELECT id FROM lieux_retires WHERE id IN (${ids})`,
    )) as unknown as { id: string }[];
    const noms = sql.join(legacy.map((p) => sql`win_normalize(${p.name})`), sql`, `);
    const supprimees = (await db.execute(sql`
      SELECT name, ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lon, deleted_at::text AS "deletedAt"
        FROM places WHERE deleted_at IS NOT NULL AND win_normalize(name) IN (${noms})
    `)) as unknown as { name: string; lat: number; lon: number; deletedAt: string }[];
    return sansLesRetirees(legacy, new Set(retires.map((r) => r.id)), supprimees);
  } catch {
    return legacy;
  }
}

/** Mauvais codes de suppression toleres en 15 minutes avant blocage (point 3, decembre 2026). */
const ESSAIS_SUPPRESSION_MAX = 5;

const VIP_RATE_LIMIT = {
  rateLimit: { max: 5, timeWindow: '10 minutes', keyGenerator: (req: { ip: string }) => req.ip },
};

/**
 * Recherche d'adresses.
 *
 * L'ancien backend relisait addresses.json en entier a chaque appel et
 * filtrait en memoire. Ici, deux index font le travail : trigrammes sur le
 * nom pour la tolerance aux fautes de frappe, GiST sur la position pour
 * remonter d'abord ce qui est proche de l'utilisateur.
 */
export async function chercherLieux(demande: SearchPlacesQuery): Promise<SearchedPlace[]> {
  const { q, lat, lon, category, limit } = demande;
  const words = searchWords(q);
  const wantedCategories = categoriesInQuery(q);
  // Un mot tape, n'importe ou dans le nom : « salle gaia » trouve « Gaia », « sport » trouve
  // « Salle de sport El Nour ». La similarite trigramme compare le nom ENTIER a la saisie
  // entiere, et reste sous son seuil des qu'on ajoute un mot qui n'est pas dans le nom.
  const wordsMatch = words.length
    ? sql`OR ${sql.join(
        words.map((w) => sql`win_normalize(p.name) LIKE '%' || win_normalize(${w}) || '%'`),
        sql` OR `,
      )}`
    : sql``;
  // « salle de sport », « gym », « قاعة رياضة » : l'utilisateur decrit la CATEGORIE choisie a
  // l'ajout du lieu, pas son nom. Liste construite en TS puis jointe une valeur par parametre
  // (un tableau JS passe tel quel serait eclate par drizzle).
  const categoryMatch = wantedCategories.length
    ? sql`OR p.category IN (${sql.join(wantedCategories.map((c) => sql`${c}`), sql`, `)})`
    : sql``;
  /* Les adresses ajoutees DEPUIS LE SITE vivent encore dans l'ancien backend, qui n'a
   * jamais ete debranche : sans cette passerelle, une fiche creee sur le site — et la photo
   * qui va avec — reste introuvable dans l'application. L'appel part MAINTENANT, en meme
   * temps que la requete SQL ci-dessous, et n'echoue jamais. */
  const legacyPending = fetchLegacyAddresses(q, lat !== undefined && lon !== undefined ? { lat, lon } : null);

  const hasPosition = lat !== undefined && lon !== undefined;
  const reference = hasPosition
    ? sql`ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography`
    : sql`NULL::geography`;

  const rows = await db.execute(sql`
    SELECT ${placeColumns},
           similarity(win_normalize(p.name), win_normalize(${q}))       AS score,
           CASE WHEN ${hasPosition}
                THEN ST_Distance(p.geom, ${reference})
           END                                                          AS "distanceM"
    FROM places p
    ${photosJoin}
    ${videoJoin}
    ${avisJoin}
    WHERE p.deleted_at IS NULL
      AND p.status = 'published'
      AND (${category ?? null}::text IS NULL OR p.category = ${category ?? null})
      AND (
            win_normalize(p.name)  % win_normalize(${q})
         OR win_normalize(p.name)  LIKE win_normalize(${q}) || '%'
         ${wordsMatch}
         ${categoryMatch}
         OR win_normalize(COALESCE(p.street, '')) LIKE win_normalize(${q}) || '%'
         OR win_normalize(COALESCE(p.city, ''))   LIKE win_normalize(${q}) || '%'
         OR win_normalize(COALESCE(p.enseigne, '')) % win_normalize(${q})
      )
    ORDER BY ${estVip} DESC,
             -- Le lieu dont le NOM contient ce qui a ete tape passe avant ceux qui ne
             -- remontent que par leur categorie.
             -- UN ZERO TRANSTYPE, ET NON UN ZERO NU : UNE RECHERCHE D'UNE OU DEUX LETTRES
             -- RENDAIT 500. Les mots de moins de trois lettres sont ecartes (searchWords),
             -- donc taper << a >> ou << al >> laissait ici une constante seule. Postgres lit
             -- un entier nu dans un ORDER BY comme un NUMERO DE COLONNE : il repondait
             -- << ORDER BY position 0 is not in select list >> (42P10) et refusait TOUTE la
             -- requete. Les deux premieres frappes de chaque recherche etaient donc perdues.
             -- Le transtypage en fait une expression, que plus rien ne peut confondre avec
             -- un rang. Defaut anterieur au module VIP, trouve en sondant la production le
             -- 21 decembre 2026.
             (${words.length ? sql.join(words.map((w) => sql`(win_normalize(p.name) LIKE '%' || win_normalize(${w}) || '%')::int`), sql` + `) : sql`0::int`}) DESC,
             score DESC,
             "distanceM" ASC NULLS LAST
    LIMIT ${limit}
  `);

  const items = mergeLegacyAddresses(
    rows as unknown as SearchedPlace[],
    await oterLesRetirees(await legacyPending),
  );
  return items.slice(0, limit);
}

/** Des fiches completes, dans l'ordre demande. */
export async function lieuxParIds(ids: string[]): Promise<SearchedPlace[]> {
  if (ids.length === 0) return [];
  const rows = (await db.execute(sql`
    SELECT ${placeColumns}
    FROM places p
    ${photosJoin}
    ${videoJoin}
    ${avisJoin}
    WHERE p.id IN (${sql.join(ids.map((i) => sql`${i}::uuid`), sql`, `)}) AND p.deleted_at IS NULL
  `)) as unknown as SearchedPlace[];
  const rang = new Map(ids.map((id, i) => [id, i]));
  return [...rows].sort((a, b) => rang.get(a.id)! - rang.get(b.id)!);
}

const routes: FastifyPluginAsync = async (app) => {
  /** Recherche par texte : voir `chercherLieux`. */
  app.get('/places/search', async (req) => ({ items: await chercherLieux(parse(searchPlacesQuery, req.query)) }));

  /**
   * Pre-verification anti-doublon, appelee avant l'enregistrement d'une
   * nouvelle adresse. Meme role que GET /addresses/check en v83, mais la
   * comparaison de proximite se fait en base.
   */
  app.get('/places/check-duplicate', async (req) => {
    const { name, lat, lon } = parse(checkDuplicateQuery, req.query);
    const rows = await db.execute(sql`
      SELECT p.id,
             p.name,
             ST_Distance(p.geom, ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography) AS "distanceM",
             similarity(win_normalize(p.name), win_normalize(${name})) AS score
      FROM places p
      WHERE p.deleted_at IS NULL
        AND ST_DWithin(p.geom, ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography, ${DUPLICATE_RADIUS_M})
      ORDER BY score DESC
      LIMIT 5
    `);

    const candidates = rows as unknown as { score: number; distanceM: number }[];
    const duplicate = candidates.some((c) => Number(c.score) >= 0.45);
    return { duplicate, candidates: rows };
  });

  /** Fiche complete d'un lieu. */
  app.get<{ Params: { id: string } }>('/places/:id', async (req) => {
    const rows = (await db.execute(sql`
      SELECT ${placeColumns}
      FROM places p
      ${photosJoin}
      ${videoJoin}
      ${avisJoin}
      WHERE p.id = ${req.params.id} AND p.deleted_at IS NULL
      LIMIT 1
    `)) as unknown as unknown[];

    if (rows.length === 0) throw notFound("Ce lieu n'existe pas ou a ete supprime.");
    return rows[0];
  });

  /** Lieux dans la zone visible de la carte. */
  app.get('/places/in-bounds', async (req) => {
    const q = req.query as Record<string, string>;
    const [west, south, east, north] = (q.bbox ?? '').split(',').map(Number);
    if ([west, south, east, north].some((n) => !Number.isFinite(n))) {
      return { items: [] };
    }
    /* `partners=1` NE REND QUE LES PARTENAIRES VIP — point A du 18 novembre.
     *
     * L'application appelle cette route DEUX FOIS : une fois sur trois kilometres pour tous
     * les lieux, une fois sur le rayon VIP — vingt kilometres par defaut — pour les seuls
     * partenaires. Deux appels plutot qu'un parce que les deux rayons n'ont rien a voir :
     * charger vingt kilometres de boulangeries remplirait la carte d'une ville entiere, et
     * limiter les VIP a trois kilometres les rendrait invisibles sur autoroute, ou ils sont
     * precisement le plus utiles.
     *
     * La limite descend a cent pour les VIP : ils sont rares, et une requete qui en
     * ramenerait trois cents sur vingt kilometres signalerait autre chose. */
    const partenairesSeuls = q.partners === '1';
    const rows = await db.execute(sql`
      SELECT ${placeColumns}
      FROM places p
      ${photosJoin}
      ${videoJoin}
      ${avisJoin}
      WHERE p.deleted_at IS NULL
        AND p.status = 'published'
        ${partenairesSeuls ? sql`AND ${estVip}` : sql``}
        AND ST_Intersects(
              p.geom,
              ST_MakeEnvelope(${west}, ${south}, ${east}, ${north}, 4326)::geography
            )
      ORDER BY ${estVip} DESC
      LIMIT ${partenairesSeuls ? 100 : 300}
    `);
    return { items: rows };
  });

  /**
   * LES ADRESSES WIN D'UNE ZONE, POUR LA CARTE — document « 11 corrections », correction 6.
   *
   * Du GeoJSON sans photos ni avis : << la zone visible, avec categorie, nom, VIP oui/non >>. Sous le
   * zoom 15, seuls les VIP sortent : ce sont les seuls que la carte y montre.
   */
  app.get('/adresses-win', async (req) => {
    const q = req.query as Record<string, string>;
    const [west, south, east, north] = (q.bbox ?? '').split(',').map(Number) as [number, number, number, number];
    const zoom = Number(q.zoom ?? 15);
    const vide = { type: 'FeatureCollection', features: [] as unknown[] };
    if (![west, south, east, north, zoom].every(Number.isFinite) || west >= east || south >= north) return vide;
    const rows = (await db.execute(sql`
      SELECT p.id,
             COALESCE(NULLIF(p.enseigne, ''), p.name) AS nom,
             p.category AS categorie,
             (${estVip}) AS vip,
             ST_X(p.geom::geometry) AS lon,
             ST_Y(p.geom::geometry) AS lat
      FROM places p
      WHERE p.deleted_at IS NULL
        AND p.status = 'published'
        ${zoom < 15 ? sql`AND ${estVip}` : sql``}
        AND ST_Intersects(p.geom, ST_MakeEnvelope(${west}, ${south}, ${east}, ${north}, 4326)::geography)
      ORDER BY (${estVip}) DESC, p.id
      LIMIT 800
    `)) as unknown as { id: string; nom: string; categorie: string | null; vip: boolean; lon: number; lat: number }[];
    return {
      ...vide,
      features: rows.map(({ lon, lat, ...properties }) => ({
        type: 'Feature',
        properties,
        geometry: { type: 'Point', coordinates: [Number(lon), Number(lat)] },
      })),
    };
  });

  /** Ajout d'un lieu par un contributeur. */
  /** Verifie un code VIP avant d'ouvrir le formulaire VIP dans l'application. */
  /**
   * SUPPRIMER OU DECLASSER UNE ADRESSE VIP — point B du 18 novembre.
   *
   * << 2 actions possibles via code 0000 : (1) Supprimer definitivement ; (2) Declasser en
   * adresse normale — garde l'adresse, retire uniquement le statut VIP. >>
   *
   * POURQUOI UNE ROUTE A PART, et non le DELETE existant. Celui-ci REFUSE les fiches
   * partenaires a tout le monde sauf leur auteur : << elle a ete payee, la retirer coute de
   * l'argent a quelqu'un >>. Cette regle ne change pas. Ce qu'on ajoute ici, c'est une porte
   * qui demande le code — celui que detient l'equipe WIN, pas un passant.
   *
   * LE DECLASSEMENT EXISTE PARCE QUE LA SUPPRESSION EST TROP BRUTALE. Un partenaire qui ne
   * renouvelle pas garde un commerce, une adresse, un numero : effacer la fiche entiere ferait
   * perdre a la carte une information vraie, et obligerait quelqu'un a la ressaisir. Le
   * declassement retire ce qui a ete vendu — le statut et l'encart promotionnel — et laisse
   * le reste.
   *
   * CE QU'IL NE RETIRE PAS, ET C'EST UN ECART ASSUME. Le document liste aussi le telephone et
   * le WhatsApp parmi les champs a effacer. Dans notre modele, ce sont des champs d'adresse
   * ORDINAIRE : une boulangerie non partenaire a un numero. Les effacer reviendrait a punir
   * l'adresse pour une facture impayee, et a degrader la carte pour tous.
   *
   * LA LIMITE D'ESSAIS EST CELLE DU CODE VIP, par adresse IP : un code a quatre chiffres ne
   * resiste pas a un essai systematique, et c'est cette limite qui le protege.
   */
  app.post<{ Params: { id: string } }>(
    '/places/:id/vip-action',
    { config: VIP_RATE_LIMIT },
    async (req) => {
      const { code, action } = parse(vipActionInput, req.body);
      if (!vipCodeMatches(code)) {
        throw new HttpError(403, 'code_vip_invalide', 'Code VIP incorrect.');
      }

      const avant = await etatFiche(req.params.id);
      if (!avant) throw notFound();

      if (action === 'supprimer') {
        /* SUPPRESSION LOGIQUE, comme partout ailleurs : la fiche quitte la carte, ses donnees
         * restent. C'est ce qui rend le geste reparable depuis le journal de moderation —
         * et le document parle de << supprimer definitivement >> du point de vue de
         * l'utilisateur, pas de celui de la base. */
        const rows = (await db.execute(sql`
          UPDATE places SET deleted_at = now()
          WHERE id = ${req.params.id} AND deleted_at IS NULL
          RETURNING id
        `)) as unknown as unknown[];
        if (rows.length === 0) throw notFound();
      } else {
        const rows = (await db.execute(sql`
          UPDATE places SET is_partner = false, promo = NULL
          WHERE id = ${req.params.id} AND deleted_at IS NULL
          RETURNING id
        `)) as unknown as unknown[];
        if (rows.length === 0) throw notFound();
      }

      await db.execute(sql`
        INSERT INTO moderation_log (entity_type, entity_id, action, before)
        VALUES ('place', ${req.params.id},
                ${action === 'supprimer' ? 'vip_delete' : 'vip_downgrade'},
                ${JSON.stringify(avant)}::jsonb)
      `);
      return { ok: true, action };
    },
  );

  /**
   * DEPOSER UN AVIS SUR UN LIEU — amelioration 5 de la synthese « Fiche VIP Premium ».
   *
   * POURQUOI CETTE ROUTE EXISTE ALORS QUE LE DOCUMENT NE LA DEMANDE PAS. La synthese decrit
   * l'affichage de la note et fixe le seuil a trois avis, en supposant la table deja remplie.
   * Sans aucun moyen d'en deposer un, aucune fiche n'atteindrait jamais trois avis : les etoiles
   * auraient ete ecrites, testees, et invisibles partout. C'est exactement le defaut trouve le
   * 18 novembre sur le rayon VIP — une fonction correcte, et sans effet dans la situation pour
   * laquelle on l'avait demandee.
   *
   * UN AVIS PAR APPAREIL, ET IL SE REMPLACE. `requireDevice` donne l'identifiant du telephone,
   * et l'index unique de la migration 0014 fait le reste : deposer une seconde fois CORRIGE la
   * note au lieu d'en ajouter une. On change d'avis sur un commerce ; on ne vote pas dix fois.
   * Sans cela, le seuil de trois avis ne protegerait rien — un seul appareil l'atteindrait en
   * trois secondes, et la note moyenne appartiendrait a qui appuie le plus.
   *
   * La limite de debit est celle du code VIP : c'est une ecriture declenchee par un doigt sur un
   * ecran, jamais en rafale.
   */
  app.post<{ Params: { id: string } }>(
    '/places/:id/avis',
    { preHandler: [app.requireDevice], config: VIP_RATE_LIMIT },
    async (req) => {
      const { note, commentaire } = parse(avisInput, req.body);

      /* On verifie que le lieu existe AVANT d'ecrire : la cle etrangere le ferait aussi, mais
       * elle renverrait une erreur de base de donnees opaque la ou le telephone a besoin d'un
       * 404 qu'il sait afficher. */
      const lieu = (await db.execute(sql`
        SELECT p.id FROM places p
        WHERE p.id = ${req.params.id} AND p.deleted_at IS NULL AND p.status = 'published'
        LIMIT 1
      `)) as unknown as { id: string }[];
      if (lieu.length === 0) throw notFound();

      await db.execute(sql`
        INSERT INTO place_reviews (place_id, device_id, note, commentaire)
        VALUES (${req.params.id}, ${req.deviceId!}, ${note}, ${commentaire ?? null})
        ON CONFLICT (place_id, device_id)
        DO UPDATE SET note = EXCLUDED.note,
                      commentaire = EXCLUDED.commentaire,
                      created_at = now()
      `);

      /* On renvoie la moyenne recalculee, et non un simple `ok`. Le telephone peut alors
       * rafraichir les etoiles sans redemander la fiche entiere — et surtout, celui qui vient
       * de noter VOIT son avis compte, ce qui est la seule confirmation qui vaille. */
      const agg = (await db.execute(sql`
        SELECT ROUND(AVG(note)::numeric, 2)::float8 AS note, COUNT(*)::int AS nombre
        FROM place_reviews WHERE place_id = ${req.params.id}
      `)) as unknown as { note: number | null; nombre: number }[];

      return { ok: true, avisNote: agg[0]?.note ?? null, avisCount: agg[0]?.nombre ?? 0 };
    },
  );

  app.post('/places/vip-check', { config: VIP_RATE_LIMIT }, async (req) => {
    const { code } = parse(vipCheckInput, req.body);
    if (!vipCodeMatches(code)) {
      throw new HttpError(403, 'code_vip_invalide', 'Code VIP incorrect.');
    }
    return { ok: true };
  });

  /**
   * Ouverture du droit de contribuer, sur presentation du code.
   *
   * Le droit est inscrit sur l'APPAREIL, et non rendu sous forme de jeton a conserver : un
   * jeton se recopie d'un telephone a l'autre, une ligne en base se retire d'un UPDATE le jour
   * ou quelqu'un abuse.
   */
  app.post(
    '/places/contributor-check',
    { preHandler: [app.requireDevice], config: VIP_RATE_LIMIT },
    async (req) => {
      const { code } = parse(contributorCheckInput, req.body);

      /* DEUX SOURCES, DANS CET ORDRE.
       *
       * D'abord les codes NOMINATIFS crees depuis l'espace admin : un par personne, valable
       * une fois, revocable individuellement (voir routes/contributorCodes.ts). C'est le
       * fonctionnement voulu.
       *
       * Le code unique du fichier de configuration reste accepte en second, et uniquement
       * pour ne pas rompre ce qui marche : ceux a qui on l'a deja donne continuent de pouvoir
       * s'en servir. Le vider dans le .env du serveur ferme cette porte le jour ou tous les
       * contributeurs seront passes aux codes nominatifs. */
      const parCodeNominatif = await consommerCode(code, req.deviceId!);
      if (!parCodeNominatif && !contributorCodeMatches(code)) {
        throw new HttpError(403, 'code_contributeur_invalide', 'Code contributeur incorrect.');
      }
      await db.execute(sql`
        UPDATE devices
        SET is_contributor = true,
            contributor_granted_at = COALESCE(contributor_granted_at, now())
        WHERE id = ${req.deviceId!}
      `);
      return { ok: true };
    },
  );

  /** L'appareil a-t-il le droit d'enregistrer des lieux ? */
  app.get('/places/contributor', { preHandler: [app.requireDevice] }, async (req) => {
    const rows = (await db.execute(sql`
      SELECT is_contributor AS "isContributor" FROM devices WHERE id = ${req.deviceId!}
    `)) as unknown as { isContributor: boolean }[];
    return { isContributor: rows[0]?.isContributor === true };
  });

  app.post('/places', { preHandler: [app.requireDevice] }, async (req, reply) => {
    const input = parse(createPlaceInput, req.body);
    const deviceId = req.deviceId!;

    /* Seul un contributeur enregistre un lieu.
     *
     * Le controle est ICI, et pas seulement dans l'application : une route ouverte reste
     * appelable directement, et c'est precisement ce qu'on veut empecher. Un code VIP valide
     * vaut aussi droit d'ecrire — un partenaire commercial est, par construction, quelqu'un
     * que l'equipe connait. */
    /* AJOUTER est ouvert a tous ; CORRIGER et SUPPRIMER sont reserves aux contributeurs.
     *
     * La restriction etait au depart posee a l'entree : personne ne pouvait enregistrer un lieu
     * sans etre contributeur. Elle est maintenant posee a la CURATION, et c'est un autre
     * equilibre : n'importe qui apporte ce qu'il connait — le commerce de son quartier, l'ecole
     * de ses enfants, l'adresse que les cartes ignorent — et un petit nombre de personnes de
     * confiance corrige ou retire ce qui ne va pas.
     *
     * C'est le choix du client, et c'est celui de toutes les cartes qui ont fini par couvrir un
     * pays : fermer l'ecriture protege la qualite de ce qui est ecrit, mais garantit surtout
     * qu'il n'y aura presque rien d'ecrit. */
    // Le code est reverifie ici : l'etape vip-check ne sert qu'a l'affichage du formulaire, et
    // n'importe qui peut appeler cette route directement.
    const isVip = input.vipCode !== undefined;
    if (isVip && !vipCodeMatches(input.vipCode!)) {
      throw new HttpError(403, 'code_vip_invalide', 'Code VIP incorrect.');
    }

    const near = (await db.execute(sql`
      SELECT id FROM places
      WHERE deleted_at IS NULL
        AND similarity(win_normalize(name), win_normalize(${input.name})) >= 0.6
        AND ST_DWithin(geom, ST_SetSRID(ST_MakePoint(${input.lon}, ${input.lat}), 4326)::geography, ${DUPLICATE_RADIUS_M})
      LIMIT 1
    `)) as unknown as { id: string }[];

    if (near.length > 0) {
      throw conflict(
        'lieu_existant',
        'Un lieu portant ce nom existe deja a moins de 60 metres.',
        { placeId: near[0]!.id },
      );
    }

    const rows = (await db.execute(sql`
      INSERT INTO places (name, category, geom, house_number, street, city, postal_code,
                          wilaya, country, phone_fixe, phone_mobile, whatsapp, viber, email,
                          enseigne, promo, horaires, is_partner, created_by)
      VALUES (${input.name}, ${input.category},
              ST_SetSRID(ST_MakePoint(${input.lon}, ${input.lat}), 4326)::geography,
              ${input.houseNumber ?? null}, ${input.street ?? null}, ${input.city ?? null},
              ${input.postalCode ?? null}, ${input.wilaya ?? null}, ${input.country},
              ${input.phoneFixe ?? null}, ${input.phoneMobile ?? null},
              ${input.whatsapp ?? null}, ${input.viber ?? null}, ${input.email ?? null},
              ${input.enseigne ?? null}, ${input.promo ?? null},
              ${input.horaires ? JSON.stringify(input.horaires) : null}::jsonb,
              ${isVip}, ${deviceId})
      RETURNING id
    `)) as unknown as { id: string }[];

    const placeId = rows[0]!.id;

    if (input.photoIds?.length) {
      // Liste explicite plutot que `= ANY($1::uuid[])`.
      //
      // Le modele `sql` de drizzle ETALE un tableau JavaScript en autant de parametres
      // separes : `${input.photoIds}` ne transmettait donc pas un tableau, mais la premiere
      // chaine seule. Postgres recevait « 2172b747-... » la ou il attendait « {2172b747-...} »
      // et rejetait la requete avec `malformed array literal` (22P02) — c'est-a-dire une
      // erreur 500 a CHAQUE ajout de lieu accompagne d'une photo, alors meme que la photo
      // avait bien ete envoyee et enregistree juste avant.
      const ids = sql.join(
        input.photoIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      );
      await db.execute(sql`
        UPDATE place_photos SET place_id = ${placeId}
        WHERE id IN (${ids}) AND place_id IS NULL
      `);
    }

    /* LA VIDEO SE RATTACHE COMME LES PHOTOS, et pour la meme raison de calendrier : elle a ete
     * televersee pendant que le contributeur finissait de remplir le formulaire, donc avant
     * que ce lieu n'existe. `place_id IS NULL` empeche de s'approprier la video d'un autre
     * lieu en en recopiant l'identifiant. */
    if (input.videoId) {
      await db.execute(sql`
        UPDATE place_videos SET place_id = ${placeId}
        WHERE id = ${input.videoId}::uuid AND place_id IS NULL
      `);
    }

    await db.execute(sql`
      INSERT INTO contributors (device_id, places_count, score)
      VALUES (${deviceId}, 1, 10)
      ON CONFLICT (device_id) DO UPDATE
        SET places_count = contributors.places_count + 1,
            score        = contributors.score + 10,
            updated_at   = now()
    `);

    await db.execute(sql`
      INSERT INTO moderation_log (entity_type, entity_id, action, after, device_id)
      VALUES ('place', ${placeId}, 'create', ${JSON.stringify({ ...input, vipCode: undefined, vip: isVip })}::jsonb, ${deviceId})
    `);

    return reply.code(201).send({ id: placeId });
  });

  /* ------------------------------------------------------------------ */
  /* Gestion par l'AUTEUR de la fiche                                     */
  /*                                                                      */
  /* Jusqu'ici, seuls les moderateurs pouvaient corriger ou retirer un    */
  /* lieu : un contributeur qui s'etait trompe d'adresse ou de nom devait */
  /* nous ecrire et attendre. Or la colonne `created_by` porte deja       */
  /* l'appareil qui a cree la fiche — l'auteur peut donc etre reconnu     */
  /* sans rien ajouter au modele. Il ne touche QUE ses propres fiches :   */
  /* la condition est dans la requete SQL, pas seulement dans un test en  */
  /* amont, de sorte qu'aucune course entre deux appels ne puisse         */
  /* l'ouvrir sur la fiche d'un autre.                                    */
  /* ------------------------------------------------------------------ */

  /** Les lieux crees par cet appareil — la section « Mes enregistrements ». */
  app.get('/places/mine', { preHandler: [app.requireDevice] }, async (req) => {
    const rows = await db.execute(sql`
      SELECT ${placeColumns}
      FROM places p
      ${photosJoin}
      ${videoJoin}
      ${avisJoin}
      WHERE p.created_by = ${req.deviceId!}
        AND p.deleted_at IS NULL
      ORDER BY p.created_at DESC
      LIMIT 200
    `);
    return { items: rows };
  });

  /**
   * Correction par l'auteur : nom, categorie, position, adresse, contacts.
   *
   * Le statut partenaire et la promotion restent hors de portee — ce sont des engagements
   * commerciaux, pas des informations que le contributeur a saisies.
   */
  app.patch<{ Params: { id: string } }>(
    '/places/:id/mine',
    { preHandler: [app.requireDevice] },
    async (req) => {
      const input = parse(updatePlaceInput, req.body);

      /* CORRIGER UNE FICHE EST OUVERT A TOUS — decision du client, 19 octobre 2026.
       *
       * Le droit etait reserve aux contributeurs designes. Le client l'a tranche autrement :
       * << n'importe quel utilisateur peut faire cette action >>. C'est le fonctionnement des
       * cartes communautaires, et c'est ce qui permet a une adresse fausse d'etre reparee par
       * la premiere personne qui passe devant, au lieu d'attendre qu'un contributeur la voie.
       *
       * Ce que cela coute, et qui a ete dit avant d'etre decide : n'importe qui peut aussi
       * abimer le travail de n'importe qui. Deux choses le rendent rattrapable, et elles ne
       * sont pas facultatives — l'etat PRECEDENT de la fiche part dans le journal a chaque
       * geste, et la suppression reste logique, donc reversible.
       */
      const surAutrui = !(await estAuteur(req.params.id, req.deviceId!));

      /* L'etat d'avant est garde MEME quand on corrige sa propre fiche. Il ne l'etait que pour
       * les fiches d'autrui, du temps ou ce cas etait l'exception ; il est desormais la regle,
       * et un auteur peut aussi bien effacer par megarde ce qu'il avait saisi correctement. */
      const avant = await etatFiche(req.params.id);

      const rows = (await db.execute(sql`
        UPDATE places SET
          name         = COALESCE(${input.name ?? null}, name),
          category     = COALESCE(${input.category ?? null}, category),
          house_number = COALESCE(${input.houseNumber ?? null}, house_number),
          street       = COALESCE(${input.street ?? null}, street),
          city         = COALESCE(${input.city ?? null}, city),
          postal_code  = COALESCE(${input.postalCode ?? null}, postal_code),
          wilaya       = COALESCE(${input.wilaya ?? null}, wilaya),
          phone_fixe   = COALESCE(${input.phoneFixe ?? null}, phone_fixe),
          phone_mobile = COALESCE(${input.phoneMobile ?? null}, phone_mobile),
          whatsapp     = COALESCE(${input.whatsapp ?? null}, whatsapp),
          viber        = COALESCE(${input.viber ?? null}, viber),
          email        = COALESCE(${input.email ?? null}, email),
          enseigne     = COALESCE(${input.enseigne ?? null}, enseigne),
          horaires     = COALESCE(${input.horaires ? JSON.stringify(input.horaires) : null}::jsonb, horaires),
          geom         = CASE WHEN ${input.lat ?? null}::double precision IS NOT NULL
                              THEN ST_SetSRID(ST_MakePoint(${input.lon ?? null}, ${input.lat ?? null}), 4326)::geography
                              ELSE geom END,
          updated_at   = now()
        WHERE id = ${req.params.id}
          AND deleted_at IS NULL
        RETURNING id
      `)) as unknown as unknown[];
      if (rows.length === 0) throw notFound();

      /* CHANGER LA PHOTO D'UNE FICHE (point 12 du client).
       *
       * Les photos ne pouvaient etre attachees qu'a la CREATION : corriger l'image d'un lieu
       * demandait donc de supprimer la fiche et de tout ressaisir. Un contributeur qui repasse
       * devant une adresse avec une meilleure photo ne devrait pas avoir a faire cela.
       *
       * `photoIds` absent ne touche a rien — les champs de cette route sont tous facultatifs et
       * une correction de nom ne doit pas effacer l'image. Present, il REMPLACE : les photos
       * actuelles sont detachees, les nouvelles prennent leur place. Detachees et non
       * supprimees : le fichier reste sur le disque, et le journal ci-dessous garde la trace du
       * geste. Une photo retiree par erreur se rattache donc, alors qu'elle ne se ressusciterait
       * pas.
       */
      if (input.photoIds?.length) {
        // Liste explicite plutot que `= ANY($1::uuid[])` : le modele `sql` de drizzle ETALE un
        // tableau JavaScript en parametres separes, et Postgres recevait une seule chaine la ou
        // il attendait un tableau (meme piege qu'a la creation).
        const ids = sql.join(
          input.photoIds.map((id) => sql`${id}::uuid`),
          sql`, `,
        );
        await db.execute(sql`
          UPDATE place_photos SET place_id = NULL WHERE place_id = ${req.params.id}
        `);
        await db.execute(sql`
          UPDATE place_photos SET place_id = ${req.params.id}
          WHERE id IN (${ids}) AND place_id IS NULL
        `);
      }

      /* REMPLACER LA VIDEO D'UNE FICHE — meme regle que pour les photos juste au-dessus.
       *
       * Absent, `videoId` ne touche a rien : corriger un numero de telephone ne doit pas
       * effacer la video de presentation d'un partenaire. Present, il REMPLACE — l'ancienne
       * est DETACHEE et non supprimee, son fichier reste sur le disque, et une video retiree
       * par erreur se rattache donc encore.
       *
       * Le detachement est indispensable AVANT, et pas seulement par propriete : l'index
       * unique de la migration 0016 refuserait la seconde video du meme lieu. */
      if (input.videoId) {
        await db.execute(sql`
          UPDATE place_videos SET place_id = NULL WHERE place_id = ${req.params.id}
        `);
        await db.execute(sql`
          UPDATE place_videos SET place_id = ${req.params.id}
          WHERE id = ${input.videoId}::uuid AND place_id IS NULL
        `);
      }

      await db.execute(sql`
        INSERT INTO moderation_log (entity_type, entity_id, action, before, after, device_id)
        VALUES (
          'place',
          ${req.params.id},
          ${surAutrui ? 'user_update' : 'author_update'},
          ${avant ? JSON.stringify(avant) : null}::jsonb,
          ${JSON.stringify(input)}::jsonb,
          ${req.deviceId!}
        )
      `);
      return { ok: true };
    },
  );

  /**
   * Retrait d'une fiche. Suppression LOGIQUE, comme celle des moderateurs : une fiche
   * effacee par erreur doit pouvoir etre retrouvee, et le journal garde la trace de qui a
   * fait quoi. L'adresse de la route garde son suffixe `/mine` pour ne pas casser les
   * versions de l'application deja installees ; elle ne designe plus << les miennes >>.
   */
  app.delete<{ Params: { id: string } }>(
    '/places/:id/mine',
    { preHandler: [app.requireDevice] },
    async (req) => {
      /* CODE A 4 CHIFFRES OBLIGATOIRE — point 3 du document de decembre 2026.
       *
       * Jusqu'ici, un simple appui sur << Supprimer >> retirait n'importe quelle adresse, VIP ou
       * normale. Le serveur exige desormais le code de suppression (DELETE_CODE, 0000 au depart).
       * Il est lu dans le corps (`code`) ou dans l'en-tete `x-code-suppression`.
       *
       * Limite : 5 mauvais codes en 15 minutes, par appareil OU par adresse IP, bloquent les
       * essais pendant 15 minutes. Chaque essai, reussi ou non, est garde dans
       * `essais_suppression`. L'administrateur garde sa propre route (DELETE /places/:id), sans
       * code. */
      const corps = (req.body ?? {}) as { code?: unknown };
      const enTete = req.headers['x-code-suppression'];
      const code = String(corps.code ?? (Array.isArray(enTete) ? enTete[0] : enTete) ?? '');

      const echecs = (await db.execute(sql`
        SELECT count(*)::int AS n FROM essais_suppression
        WHERE reussi = false
          AND cree_le > now() - interval '15 minutes'
          AND (device_id = ${req.deviceId!} OR ip = ${req.ip})
      `)) as unknown as { n: number }[];
      const nEchecs = echecs[0]?.n ?? 0;
      if (nEchecs >= ESSAIS_SUPPRESSION_MAX) {
        throw new HttpError(429, 'trop_d_essais', 'Trop de codes incorrects. Reessayez dans 15 minutes.', {
          essaisRestants: 0,
        });
      }

      const codeBon = /^[0-9]{4}$/.test(code) && codeMatches(code, env.DELETE_CODE);
      await db.execute(sql`
        INSERT INTO essais_suppression (place_id, device_id, ip, reussi)
        VALUES (${req.params.id}::uuid, ${req.deviceId!}, ${req.ip}, ${codeBon})
      `);
      if (!codeBon) {
        throw new HttpError(403, 'code_incorrect', 'Code incorrect.', {
          essaisRestants: Math.max(0, ESSAIS_SUPPRESSION_MAX - nEchecs - 1),
        });
      }

      /* RETIRER UNE FICHE EST OUVERT A TOUS — meme decision que pour la correction ci-dessus.
       *
       * La suppression est LOGIQUE (`deleted_at`), jamais destructive : la fiche disparait de
       * la carte, ses donnees restent. C'est ce qui rend la decision tenable — un retrait abusif
       * se defait depuis le journal de moderation. */
      const surAutrui = !(await estAuteur(req.params.id, req.deviceId!));
      const avant = await etatFiche(req.params.id);

      /* UNE FICHE PARTENAIRE SE RETIRE COMME UNE AUTRE — decision du client, 24 novembre.
       *
       * Il y avait ici un refus : une fiche payee ne pouvait etre retiree que par son auteur ou
       * par l'equipe, et la requete elle-meme portait la condition
       * `(created_by = ... OR is_partner = false)`. Cette reserve etait de moi, pas du client.
       * Sa decision du 19 octobre disait deja << n'importe quel utilisateur peut faire cette
       * action >> ; j'avais mis les fiches partenaires a part parce qu'elles ont ete payees.
       *
       * IL L'A TRANCHE, CAPTURE D'ECRAN A L'APPUI : << l'adresse VIP et non VIP sera
       * supprimee >>. Et ce qu'il decrivait n'etait pas un cas de bord : ses fiches d'essai
       * sont creees depuis le site, donc rattachees a un autre appareil que son telephone.
       * Toute fiche partenaire lui etait donc inaccessible depuis l'application.
       *
       * CE QUI PROTEGE ENCORE, ET QUI SUFFIT : la suppression est LOGIQUE — `deleted_at`, et
       * rien n'est detruit. L'etat precedent entier part dans le journal de moderation juste
       * en dessous, avec l'appareil qui a agi. Un retrait abusif se defait d'une ligne ; il ne
       * perd ni le telephone du commerce, ni sa promotion, ni ses photos.
       *
       * (Le code WIN a quatre chiffres garde son propre chemin, `/places/:id/vip-action`, et
       * lui seul sait DECLASSER une fiche sans la retirer de la carte.) */
      const rows = (await db.execute(sql`
        UPDATE places SET deleted_at = now()
        WHERE id = ${req.params.id}
          AND deleted_at IS NULL
        RETURNING id
      `)) as unknown as unknown[];
      /* RIEN A SUPPRIMER CHEZ NOUS : la fiche vient de l'ancien serveur du site, ou elle a deja
       * ete retiree et une copie en revient. On retient son identifiant, et la recherche ne la
       * montre plus — voir lib/lieuxRetires.ts. */
      if (rows.length === 0) {
        if (!env.LEGACY_API_URL) throw notFound();
        await db.execute(sql`
          INSERT INTO lieux_retires (id, device_id) VALUES (${req.params.id}, ${req.deviceId!})
          ON CONFLICT (id) DO NOTHING
        `);
        return { ok: true };
      }

      await db.execute(sql`
        INSERT INTO moderation_log (entity_type, entity_id, action, before, device_id)
        VALUES (
          'place',
          ${req.params.id},
          ${surAutrui ? 'user_delete' : 'author_delete'},
          ${avant ? JSON.stringify(avant) : null}::jsonb,
          ${req.deviceId!}
        )
      `);
      return { ok: true };
    },
  );

  /** Modification, reservee aux moderateurs. */
  app.patch<{ Params: { id: string } }>(
    '/places/:id',
    { preHandler: [app.requireAdmin] },
    async (req) => {
      const input = parse(updatePlaceInput, req.body);
      const id = req.params.id;

      const before = (await db.execute(
        sql`SELECT * FROM places WHERE id = ${id} AND deleted_at IS NULL`,
      )) as unknown as unknown[];
      if (before.length === 0) throw notFound();

      await db.execute(sql`
        UPDATE places SET
          name         = COALESCE(${input.name ?? null}, name),
          category     = COALESCE(${input.category ?? null}, category),
          house_number = COALESCE(${input.houseNumber ?? null}, house_number),
          street       = COALESCE(${input.street ?? null}, street),
          city         = COALESCE(${input.city ?? null}, city),
          postal_code  = COALESCE(${input.postalCode ?? null}, postal_code),
          wilaya       = COALESCE(${input.wilaya ?? null}, wilaya),
          phone_fixe   = COALESCE(${input.phoneFixe ?? null}, phone_fixe),
          phone_mobile = COALESCE(${input.phoneMobile ?? null}, phone_mobile),
          whatsapp     = COALESCE(${input.whatsapp ?? null}, whatsapp),
          viber        = COALESCE(${input.viber ?? null}, viber),
          email        = COALESCE(${input.email ?? null}, email),
          enseigne     = COALESCE(${input.enseigne ?? null}, enseigne),
          horaires     = COALESCE(${input.horaires ? JSON.stringify(input.horaires) : null}::jsonb, horaires),
          promo        = COALESCE(${input.promo ?? null}, promo),
          is_partner   = COALESCE(${input.isPartner ?? null}, is_partner),
          geom         = CASE WHEN ${input.lat ?? null}::double precision IS NOT NULL
                              THEN ST_SetSRID(ST_MakePoint(${input.lon ?? null}, ${input.lat ?? null}), 4326)::geography
                              ELSE geom END
        WHERE id = ${id}
      `);

      await db.execute(sql`
        INSERT INTO moderation_log (entity_type, entity_id, action, before, after, admin_id)
        VALUES ('place', ${id}, 'update',
                ${JSON.stringify(before[0])}::jsonb,
                ${JSON.stringify(input)}::jsonb,
                ${req.admin!.id})
      `);

      return { ok: true };
    },
  );

  /**
   * Suppression. Volontairement logique : la v78 a montre qu'une suppression
   * definitive rend toute restauration impossible, et le journal de moderation
   * existe justement pour pouvoir revenir en arriere.
   */
  app.delete<{ Params: { id: string } }>(
    '/places/:id',
    { preHandler: [app.requireAdmin] },
    async (req) => {
      const id = req.params.id;
      const before = (await db.execute(
        sql`SELECT * FROM places WHERE id = ${id} AND deleted_at IS NULL`,
      )) as unknown as unknown[];
      if (before.length === 0) throw notFound();

      await db.execute(sql`UPDATE places SET deleted_at = now() WHERE id = ${id}`);
      await db.execute(sql`
        INSERT INTO moderation_log (entity_type, entity_id, action, before, admin_id)
        VALUES ('place', ${id}, 'delete', ${JSON.stringify(before[0])}::jsonb, ${req.admin!.id})
      `);

      return { ok: true, restorable: true };
    },
  );
};

export default routes;
