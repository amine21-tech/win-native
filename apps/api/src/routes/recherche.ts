import { sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import {
  CATEGORY_SEARCH_TERM,
  dansLaRubrique,
  distancesInput,
  estNomPrecis,
  haversine,
  MAX_CANDIDATS,
  motsDuNom,
  PALIERS_NORMAL_KM,
  PALIERS_VIP_KM,
  parPaliers,
  RAYON_MAX_KM,
  rechercheQuery,
  rubriqueDemandee,
  RUBRIQUES,
  sansRayon,
} from '@win/shared';
import { db } from '../db/client.js';
import { distancesRouteM } from '../lib/distanceRoute.js';
import { parse } from '../lib/http.js';
import { fetchLegacyAddresses, mergeLegacyAddresses, type SearchedPlace } from '../lib/legacyAddresses.js';
import { chercherLieux, estVip, lieuxParIds, oterLesRetirees } from './places.js';

/**
 * LA RECHERCHE DES ADRESSES WIN, POUR LE CLAVIER, LA VOIX ET LES RUBRIQUES — document
 * << Recherche et rayons >>. La regle est dans packages/shared/src/recherche.ts.
 *
 * Ce qui est rendu dit laquelle des trois sortes de recherche a eu lieu :
 *   `nom`       B : le lieu nomme, ou qu'il soit, en tete (`nomPrecis`), avec sa distance ;
 *   `rubrique`  C : les VIP puis les normales, par paliers, chacune avec `plusLoin` ;
 *   `texte`     A : la recherche d'avant, inchangee — la carte repondra de son cote.
 */
type Point = { lat: number; lon: number };
type Lieu = Omit<SearchedPlace, 'distanceM'> & { distanceM: number };
type Mode = 'auto' | 'pedestrian';

/** Prefiltre large de la base : le nom y est cherche en sous-chaine, puis relu mot a mot. */
const PREFILTRE = MAX_CANDIDATS * 3;

async function candidats(cle: string, ici: Point): Promise<SearchedPlace[]> {
  const rubrique = RUBRIQUES[cle]!;
  const position = sql`ST_SetSRID(ST_MakePoint(${ici.lon}, ${ici.lat}), 4326)::geography`;
  const criteres = motsDuNom(cle).map(
    (m) => sql`win_normalize(p.name || ' ' || COALESCE(p.enseigne, '')) LIKE '%' || win_normalize(${m}) || '%'`,
  );
  if (!rubrique.parNom && rubrique.cats.length) {
    criteres.push(sql`p.category IN (${sql.join(rubrique.cats.map((c) => sql`${c}`), sql`, `)})`);
  }
  /* L'ancien serveur, celui du site, est interroge EN MEME TEMPS : ses fiches sont des adresses
   * normales, sans categorie, reconnues a leur nom. */
  const [rows, legacy] = await Promise.all([
    db.execute(sql`
      SELECT * FROM (
        SELECT x.*, row_number() OVER (PARTITION BY x.vip ORDER BY x.d) AS rang
          FROM (SELECT p.id, p.name, p.enseigne, p.category, ${estVip} AS vip, ST_Distance(p.geom, ${position}) AS d
                  FROM places p
                 WHERE p.deleted_at IS NULL
                   AND p.status = 'published'
                   AND ST_DWithin(p.geom, ${position}, ${RAYON_MAX_KM * 1000}::double precision)
                   AND (${sql.join(criteres, sql` OR `)})) x
      ) y WHERE y.rang <= ${PREFILTRE}::int ORDER BY y.d
    `),
    fetchLegacyAddresses(CATEGORY_SEARCH_TERM[cle] ?? rubrique.mots[0]!, ici).then(oterLesRetirees),
  ]);
  const vus = (rows as unknown as { id: string; name: string; enseigne: string | null; category: string; vip: boolean }[])
    .filter((l) => dansLaRubrique(l, cle));
  const retenus = [...vus.filter((l) => l.vip).slice(0, MAX_CANDIDATS), ...vus.filter((l) => !l.vip).slice(0, MAX_CANDIDATS)];
  return mergeLegacyAddresses(
    await lieuxParIds(retenus.map((l) => l.id)),
    legacy.filter((l) => dansLaRubrique(l, cle) && haversine(ici.lat, ici.lon, l.lat, l.lon) <= RAYON_MAX_KM * 1000),
  );
}

/**
 * UNE QUESTION AU MOTEUR DE ROUTES, RAREMENT DEUX. On ne mesure d'abord que le PREMIER palier, les
 * deux groupes ensemble ; le reste n'est demande que pour un groupe qui s'est trouve vide.
 */
async function parRubrique(cle: string, ici: Point, mode: Mode) {
  const tous = (await candidats(cle, ici))
    .map((l) => ({ l, vol: haversine(ici.lat, ici.lon, l.lat, l.lon) }))
    .sort((a, b) => a.vol - b.vol);
  const mesures = new Map<string, Lieu>();
  const mesurer = async (liste: { l: SearchedPlace }[]) => {
    if (liste.length === 0) return;
    const m = await distancesRouteM(ici, liste.map((x) => x.l), mode);
    liste.forEach((x, i) => mesures.set(x.l.id, { ...x.l, distanceM: m[i]! }));
  };
  const groupes = [
    { paliers: PALIERS_VIP_KM as readonly number[], lieux: tous.filter((x) => x.l.isPartner).slice(0, MAX_CANDIDATS) },
    { paliers: PALIERS_NORMAL_KM as readonly number[], lieux: tous.filter((x) => !x.l.isPartner).slice(0, MAX_CANDIDATS) },
  ].map((g) => ({
    ...g,
    /* Aucune route n'est plus courte que la ligne droite : au-dela a vol d'oiseau, inutile de mesurer. */
    proches: g.lieux.filter((x) => x.vol <= g.paliers[0]! * 1000),
    rendu: (n: number) => parPaliers(g.lieux.flatMap((x) => mesures.get(x.l.id) ?? []), g.paliers.slice(0, n)),
  }));
  await mesurer(groupes.flatMap((g) => g.proches));
  await mesurer(groupes.filter((g) => g.rendu(1).length === 0).flatMap((g) => g.lieux.filter((x) => !g.proches.includes(x))));
  return groupes.flatMap((g) => g.rendu(g.paliers.length));
}

const routes: FastifyPluginAsync = async (app) => {
  app.get('/recherche', async (req) => {
    const { q, categorie, lat, lon, mode, limit } = parse(rechercheQuery, req.query);
    const ici = lat !== undefined && lon !== undefined ? { lat, lon } : null;
    const demandee = categorie ? { key: categorie, extraText: '' } : rubriqueDemandee(q);
    const cle = demandee?.key.toLowerCase() ?? '';
    const aRayon = ici !== null && RUBRIQUES[cle] !== undefined && !sansRayon(cle);

    if (aRayon && !demandee!.extraText) return { cas: 'rubrique', items: await parRubrique(cle, ici, mode) };
    if (!q) return { cas: 'texte', items: [] };

    const lieux = await chercherLieux({ q, lat, lon, limit: MAX_CANDIDATS });
    const nommes = lieux.filter((l) => estNomPrecis(q, l));
    if (nommes.length > 0) {
      const m = ici ? await distancesRouteM(ici, nommes, mode) : null;
      const tete = nommes
        .map((l, i) => ({ ...l, distanceM: m ? m[i]! : null, nomPrecis: true }))
        .sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0));
      return { cas: 'nom', items: [...tete, ...lieux.filter((l) => !nommes.includes(l))].slice(0, limit) };
    }
    if (aRayon) return { cas: 'rubrique', items: await parRubrique(cle, ici, mode) };
    return { cas: 'texte', items: lieux.slice(0, limit) };
  });

  /** Les lieux de la carte (OpenStreetMap) se classent a la meme distance que les notres. */
  app.post('/recherche/distances', async (req) => {
    const { lat, lon, mode, points } = parse(distancesInput, req.body);
    return { distancesM: await distancesRouteM({ lat, lon }, points, mode) };
  });
};

export default routes;
