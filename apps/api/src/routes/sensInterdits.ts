import type { FastifyPluginAsync } from 'fastify';
import {
  capInterdit,
  entreeInterdite,
  inverserSensInput,
  PRECISION_SENS_MAX_M,
  reponseSensInput,
  SENS_PAR_HEURE,
  signalerSensInput,
  zoneSensQuery,
  type SensInterdit,
} from '@win/shared';
import { db } from '../db/client.js';
import { badRequest, conflict, HttpError, notFound, parse } from '../lib/http.js';
import {
  actifsDansLaZone,
  annuler,
  deposesDepuisUneHeure,
  lever,
  repondre,
  signaler,
  trouverTroncon,
  type Executer,
  type ResultatSignalement,
  type Troncon,
} from '../lib/sensInterdits.js';
import { valhallaFor } from './routing.js';

const surLaBase: Executer = async (q) => (await db.execute(q)) as unknown as unknown[];
const enTransaction = <T>(f: (ex: Executer) => Promise<T>): Promise<T> =>
  db.transaction((tx) => f(async (q) => (await tx.execute(q)) as unknown as unknown[]));

/** La rue, demandee a Valhalla : << si la position n'est pas proche d'une route, refuser >>. */
async function rueIci(ou: { lat: number; lon: number }, cap: number): Promise<Troncon> {
  let reponse: unknown;
  try {
    const r = await fetch(`${valhallaFor(ou, ou)}/locate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ locations: [{ lat: ou.lat, lon: ou.lon, radius: 30 }], costing: 'auto', verbose: true }),
      signal: AbortSignal.timeout(6_000),
    });
    if (!r.ok) throw new Error(String(r.status));
    reponse = await r.json();
  } catch {
    throw new HttpError(503, 'routage_indisponible', 'La carte des rues ne repond pas. Reessayez dans un instant.');
  }
  const { troncon, dejaConnu } = trouverTroncon(reponse, ou, cap);
  if (dejaConnu) throw conflict('sens_deja_connu', 'Winway connait deja ce sens unique.');
  if (!troncon) throw badRequest('hors_route', 'Aucune rue connue a cet endroit dans cette direction.');
  return troncon;
}

/**
 * SENS INTERDITS — document de decembre 2026, paragraphe 10. Les regles sont dans
 * lib/sensInterdits.ts ; il n'y a ici que les refus, les transactions et la diffusion.
 */
const routes: FastifyPluginAsync = async (app) => {
  const diffuserActif = (sens: SensInterdit) => {
    const [lon, lat] = entreeInterdite(sens.trace)!;
    app.broadcastAround(lat, lon, { type: 'sens:actif', sens });
  };
  const diffuserLeve = (sensId: string, ou: { lat: number; lon: number }) =>
    app.broadcastAround(ou.lat, ou.lon, { type: 'sens:leve', sensId });

  const repondreAuTelephone = (r: ResultatSignalement) => {
    if (r.nouveau && r.sens) diffuserActif(r.sens);
    return { id: r.id, confirmations: r.confirmations, requis: r.requis, rue: r.rue, actif: r.sens !== null };
  };

  app.post('/signalements/sens-interdit', { preHandler: [app.requireDevice] }, async (req, reply) => {
    const input = parse(signalerSensInput, req.body);
    if (input.precision > PRECISION_SENS_MAX_M) {
      throw badRequest('gps_imprecis', 'La position GPS est trop imprecise pour savoir dans quelle rue vous etes.');
    }
    const deviceId = req.deviceId!;
    if ((await deposesDepuisUneHeure(surLaBase, deviceId)) >= SENS_PAR_HEURE) {
      throw new HttpError(429, 'trop_de_signalements', 'Trop de sens interdits signales. Reessayez dans une heure.');
    }
    const troncon = await rueIci(input, capInterdit(input.cap, input.inverse));
    const r = await enTransaction((ex) => signaler(ex, { ...input, deviceId, troncon }));
    return reply.code(201).send(repondreAuTelephone(r));
  });

  /** << Mauvais sens ? Inverser >>. L'ancien signalement disparait, le nouveau le remplace. */
  app.patch<{ Params: { id: string } }>(
    '/signalements/sens-interdit/:id',
    { preHandler: [app.requireDevice] },
    async (req) => {
      const { inverse } = parse(inverserSensInput, req.body);
      const deviceId = req.deviceId!;
      const { leve, ou, r } = await enTransaction(async (ex) => {
        const a = await annuler(ex, req.params.id, deviceId);
        if (!a) throw notFound("Ce signalement ne peut plus etre modifie.");
        /* LA RUE EST CHERCHEE AVANT D'ECRIRE LE NOUVEAU : si ce sens-la n'existe pas, l'erreur
         * defait la transaction, et le premier signalement est rendu intact. */
        const troncon = await rueIci(a.avant, capInterdit(a.avant.cap, inverse));
        return { leve: a.leve, ou: a.avant, r: await signaler(ex, { ...a.avant, inverse, deviceId, troncon }) };
      });
      if (leve) diffuserLeve(leve, ou);
      return repondreAuTelephone(r);
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/signalements/sens-interdit/:id',
    { preHandler: [app.requireDevice] },
    async (req) => {
      const a = await enTransaction((ex) => annuler(ex, req.params.id, req.deviceId!));
      if (!a) throw notFound("Ce signalement ne peut plus etre annule.");
      if (a.leve) diffuserLeve(a.leve, a.avant);
      return { ok: true };
    },
  );

  app.get('/sens-interdits', async (req) => {
    const { bbox } = parse(zoneSensQuery, req.query);
    return { items: await actifsDansLaZone(surLaBase, bbox) };
  });

  app.post<{ Params: { id: string } }>(
    '/sens-interdits/:id/reponse',
    { preHandler: [app.requireDevice] },
    async (req) => {
      const { toujoursLa } = parse(reponseSensInput, req.body);
      const r = await enTransaction((ex) => repondre(ex, req.params.id, req.deviceId!, toujoursLa));
      if (!r) throw notFound("Ce sens interdit n'est plus signale.");
      const [lon, lat] = entreeInterdite(r.sens.trace)!;
      if (r.leve) diffuserLeve(r.sens.id, { lat, lon });
      return { ok: true, leve: r.leve };
    },
  );

  /** << L'administrateur peut aussi lever un sens interdit. >> */
  app.delete<{ Params: { id: string } }>('/sens-interdits/:id', { preHandler: [app.requireAdmin] }, async (req) => {
    const sens = await lever(surLaBase, req.params.id);
    if (!sens) throw notFound("Ce sens interdit n'est plus signale.");
    const [lon, lat] = entreeInterdite(sens.trace)!;
    diffuserLeve(sens.id, { lat, lon });
    return { ok: true };
  });
};

export default routes;
