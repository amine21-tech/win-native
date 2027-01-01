import { sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { latitude, longitude } from '@win/shared';
import { db } from '../db/client.js';
import { parse } from '../lib/http.js';

const nombre = z.number().finite().nullable();
const envoi = z.object({
  trajet: z.string().min(8).max(40),
  modele: z.string().max(80),
  systeme: z.string().max(40),
  version: z.string().max(20),
  reseau: z.string().max(20),
  lignes: z
    .array(
      z.object({
        le: z.string().datetime(),
        raison: z.string().max(40),
        issue: z.string().max(40),
        lat: latitude,
        lon: longitude,
        distanceM: nombre,
        precisionM: nombre,
        vitesseKmh: nombre,
        progressionM: nombre,
        calculMs: nombre,
        fois: z.number().int().min(1),
      }),
    )
    .min(1)
    .max(300),
});

const GARDE_JOURS = 90;

/**
 * LE JOURNAL DE TRAJET — document « 11 corrections navigation », 2.3. Le telephone l'envoie a la fin
 * du trajet. L'appareil qui l'envoie n'est volontairement PAS retenu.
 */
const routes: FastifyPluginAsync = async (app) => {
  app.post('/journal-trajet', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const j = parse(envoi, req.body);
    /* Un envoi repete — la reponse s'est perdue dans un tunnel — ne cree pas une seconde ligne. */
    await db.execute(sql`
      INSERT INTO journal_trajets (trajet, modele, systeme, version, reseau, lignes)
      VALUES (${j.trajet}, ${j.modele}, ${j.systeme}, ${j.version}, ${j.reseau}, ${JSON.stringify(j.lignes)}::text::jsonb)
      ON CONFLICT (trajet) DO NOTHING
    `);
    await db.execute(sql`DELETE FROM journal_trajets WHERE recu_le < now() - make_interval(days => ${GARDE_JOURS}::int)`);
    return reply.code(201).send({ ok: true });
  });

  /** << Comparer deux telephones dans la meme voiture. >> */
  app.get('/admin/journal-trajets', { preHandler: [app.requireAdmin] }, async (req) => {
    const { limite } = parse(z.object({ limite: z.coerce.number().int().min(1).max(200).default(50) }), req.query);
    return {
      trajets: await db.execute(sql`
        SELECT trajet, recu_le, modele, systeme, version, reseau, lignes
          FROM journal_trajets ORDER BY recu_le DESC LIMIT ${limite}
      `),
    };
  });
};

export default routes;
