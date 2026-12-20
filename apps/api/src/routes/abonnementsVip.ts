import { sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { DISTANCE_MAX_VIP_M } from '@win/shared';
import { db } from '../db/client.js';
import { HttpError, parse } from '../lib/http.js';
import { lireTarifs } from './tarifs.js';

/**
 * SOUSCRIPTION WIN VIP — ecrans 4 a 8 du document « Emploi et VIP » (decembre 2026).
 *
 *   << Le commercant enregistre son etablissement SUR PLACE (moins de 15 m), paie l'annee par
 *   BaridiMob, virement ou justificatif, et sa fiche reste invisible tant que WIN n'a pas
 *   verifie le paiement. >>
 *
 * CE QUE CE FICHIER PROTEGE, ET DE QUOI.
 *
 * Deux garanties sont ecrites ici, et nulle part ailleurs : le MONTANT et la PRESENCE.
 *
 * Le montant ne vient jamais du telephone — il est lu dans la table des tarifs a la seconde ou
 * la demande arrive, et grave dans la ligne. Un appareil modifie qui annoncerait cinq cents
 * dinars verrait sa demande enregistree a cinq mille.
 *
 * La presence est mesuree PAR POSTGIS, entre la position envoyee par le telephone et celle de
 * la fiche, et refusee au-dela de quinze metres. L'ecran grise deja son bouton — mais un ecran
 * grise n'est qu'une politesse : ce qui empeche d'enregistrer le commerce du voisin depuis son
 * salon, c'est ce refus-ci.
 *
 * CE QU'IL NE FAIT PAS : il n'encaisse rien et ne verifie aucun paiement. Il garde la
 * DECLARATION du commercant — moyen et reference — et la decision de WIN, exactement comme la
 * route des annonces d'emploi le fait depuis octobre.
 */

const souscriptionInput = z.object({
  placeId: z.string().uuid(),
  /* Les trois memes mots que pour les annonces d'emploi (routes/jobs.ts), et pour la meme
   * raison : deux vocabulaires pour le meme paiement finiraient par diverger dans l'espace
   * d'administration, ou les deux files sont relues par la meme personne. */
  moyenPaiement: z.enum(['baridimob', 'virement', 'email']),
  reference: z.string().trim().min(2).max(120).optional(),
  /* La position du telephone AU MOMENT DE LA DEMANDE. Elle n'est pas facultative : c'est elle
   * qu'on mesure, et une demande sans position serait une demande sans preuve de presence. */
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});

export type AbonnementVip = {
  id: string;
  placeId: string;
  nomLieu: string;
  montantDa: number;
  moyenPaiement: string;
  reference: string | null;
  statut: 'en_attente' | 'actif' | 'refuse';
  debutLe: string | null;
  finLe: string | null;
  motif: string | null;
  createdAt: string;
};

/** Les colonnes rendues au commercant comme a l'administrateur : une seule liste, une seule forme. */
const colonnes = sql`
  a.id, a.place_id AS "placeId", p.name AS "nomLieu",
  a.montant_da AS "montantDa", a.moyen_paiement AS "moyenPaiement", a.reference,
  a.statut, a.debut_le AS "debutLe", a.fin_le AS "finLe", a.motif,
  a.distance_m AS "distanceM", a.created_at AS "createdAt"
`;

const routes: FastifyPluginAsync = async (app) => {
  /**
   * SOUSCRIRE — ecrans 4 et 5.
   *
   * La fiche existe deja : elle vient d'etre enregistree par le formulaire habituel, qui n'a pas
   * ete touche. On ne refait donc pas un deuxieme formulaire de creation — on attache un
   * abonnement a une fiche, ce qui laisse intact tout ce qui marche (photos, video, doublons,
   * points de contributeur).
   */
  app.post('/vip/abonnements', { preHandler: [app.requireDevice] }, async (req, reply) => {
    const input = parse(souscriptionInput, req.body);
    const deviceId = req.deviceId!;

    /* LA FICHE DOIT ETRE LA SIENNE, et la condition est DANS la requete.
     *
     * `created_by = ${deviceId}` pose en SQL et non dans un test en amont : entre une lecture
     * et une ecriture separees, deux appels simultanes peuvent se glisser l'un dans l'autre.
     * C'est la regle que suit deja PATCH /places/:id/mine, pour la meme raison. */
    const lieux = (await db.execute(sql`
      SELECT p.id, p.name, p.is_partner AS "isPartner", p.status,
             ST_Distance(
               p.geom,
               ST_SetSRID(ST_MakePoint(${input.lon}, ${input.lat}), 4326)::geography
             ) AS "distanceM"
      FROM places p
      WHERE p.id = ${input.placeId}
        AND p.created_by = ${deviceId}
        AND p.deleted_at IS NULL
      LIMIT 1
    `)) as unknown as {
      id: string;
      name: string;
      isPartner: boolean;
      status: string;
      distanceM: number;
    }[];

    const lieu = lieux[0];
    if (!lieu) {
      throw new HttpError(
        404,
        'fiche_introuvable',
        "Cette fiche n'existe pas, ou n'a pas ete enregistree depuis cet appareil.",
      );
    }

    if (lieu.isPartner) {
      throw new HttpError(409, 'deja_vip', 'Cette fiche est deja une fiche WIN VIP.');
    }

    /* LA REGLE DES QUINZE METRES, MESUREE ICI.
     *
     * La distance est arrondie au metre avant d'etre comparee : PostGIS rend des flottants, et
     * 15.0000000003 m refuse pour trois dix-milliardiemes de metre serait un refus que personne
     * ne peut comprendre ni corriger en avançant d'un pas. */
    const distanceM = Math.round(lieu.distanceM);
    if (distanceM > DISTANCE_MAX_VIP_M) {
      throw new HttpError(
        422,
        'trop_loin',
        `Vous etes a ${distanceM} m de cette adresse. Il faut etre a moins de ${DISTANCE_MAX_VIP_M} m pour l'enregistrer.`,
        { distanceM, maxM: DISTANCE_MAX_VIP_M },
      );
    }

    /* LE MONTANT EST LU MAINTENANT, ET GRAVE. Le telephone n'en envoie aucun ; il affiche celui
     * de /tarifs, qu'il a pu lire il y a dix minutes. Entre les deux, l'administrateur a pu le
     * changer : c'est celui d'ici qui fait foi, et c'est aussi celui qui sera affiche a l'ecran
     * d'attente, de sorte que le commercant voie le montant qu'on lui reclame vraiment. */
    const tarifs = await lireTarifs();
    const montantDa = tarifs.vip_annee;

    const cree = await db.transaction(async (tx) => {
      const rows = (await tx.execute(sql`
        INSERT INTO abonnements_vip
          (place_id, device_id, montant_da, moyen_paiement, reference, distance_m)
        VALUES
          (${input.placeId}, ${deviceId}, ${montantDa}, ${input.moyenPaiement},
           ${input.reference ?? null}, ${distanceM})
        /* L'index unique partiel garde une seule demande en attente par fiche : un double appui
         * sur « Envoyer pour validation » ne cree pas deux demandes pour un seul paiement. On
         * rend alors la demande existante plutot qu'une erreur — du point de vue du commercant,
         * son envoi a bien eu lieu, et c'est la verite. */
        ON CONFLICT (place_id) WHERE statut = 'en_attente' DO NOTHING
        RETURNING id
      `)) as unknown as { id: string }[];

      /* LA FICHE DEVIENT INVISIBLE AUX AUTRES — promesse de l'ecran 6.
       *
       * Les deux requetes de recherche ne rendent que `status = 'published'` : ce seul mot
       * suffit, sans toucher une ligne du moteur de recherche. Son auteur continue de la voir
       * dans « mes enregistrements », qui ne filtre pas sur le statut. */
      await tx.execute(sql`
        UPDATE places SET status = 'en_attente_vip', updated_at = now()
        WHERE id = ${input.placeId} AND created_by = ${deviceId} AND status = 'published'
      `);

      await tx.execute(sql`
        INSERT INTO moderation_log (entity_type, entity_id, action, after, device_id)
        VALUES ('place', ${input.placeId}, 'vip_souscription',
                ${JSON.stringify({ montantDa, moyenPaiement: input.moyenPaiement, distanceM })}::jsonb,
                ${deviceId})
      `);

      /* RIEN N'A ETE INSERE : une demande en attente existait deja pour cette fiche. On rend la
       * sienne plutot que `null` — l'ecran d'attente a besoin d'un identifiant, et du point de
       * vue du commercant sa demande EST enregistree. */
      if (rows[0]?.id) return rows[0].id;
      const deja = (await tx.execute(sql`
        SELECT id FROM abonnements_vip
         WHERE place_id = ${input.placeId} AND statut = 'en_attente'
         LIMIT 1
      `)) as unknown as { id: string }[];
      return deja[0]?.id ?? null;
    });

    return reply.code(201).send({
      id: cree,
      statut: 'en_attente' as const,
      montantDa,
      distanceM,
      nomLieu: lieu.name,
    });
  });

  /**
   * L'ETAT DE MA DEMANDE — ecran 6.
   *
   * Le dernier abonnement de cet appareil, quel que soit son etat : l'ecran d'attente doit
   * pouvoir annoncer aussi bien << en attente >> que << active >> ou << refusee >>. Un ecran qui
   * ne saurait dire que l'attente laisserait le commercant sans nouvelle le jour de la decision.
   */
  app.get('/vip/abonnements/mien', { preHandler: [app.requireDevice] }, async (req) => {
    const rows = (await db.execute(sql`
      SELECT ${colonnes}
      FROM abonnements_vip a
      JOIN places p ON p.id = a.place_id
      WHERE a.device_id = ${req.deviceId!}
      ORDER BY a.created_at DESC
      LIMIT 1
    `)) as unknown as AbonnementVip[];
    return { abonnement: rows[0] ?? null };
  });

  /* ------------------------------------------------------------------ */
  /* LA FILE « A VALIDER » — ecrans 7 et 8, cote serveur.                 */
  /*                                                                      */
  /* Les routes sont ici des maintenant, et l'ecran d'administration vient */
  /* avec la tranche suivante. C'est l'ordre le moins risque : sans elles, */
  /* une demande envoyee depuis le telephone n'aurait aucun moyen d'etre   */
  /* validee, et la file se remplirait de commercants qui attendent une    */
  /* reponse que personne ne peut donner.                                  */
  /* ------------------------------------------------------------------ */

  app.get('/admin/vip/abonnements', { preHandler: [app.requireAdmin] }, async (req) => {
    const statut = (req.query as { statut?: string }).statut ?? 'en_attente';
    if (!['en_attente', 'actif', 'refuse'].includes(statut)) {
      throw new HttpError(400, 'etat_invalide', 'Etat attendu : en_attente, actif ou refuse.');
    }
    const rows = (await db.execute(sql`
      SELECT ${colonnes}, p.city AS "ville", p.phone_mobile AS "telephone"
      FROM abonnements_vip a
      JOIN places p ON p.id = a.place_id
      WHERE a.statut = ${statut}
      ORDER BY a.created_at DESC
      LIMIT 200
    `)) as unknown as AbonnementVip[];
    return { items: rows };
  });

  /**
   * VALIDER — la fiche devient VIP pour un an, et redevient visible.
   *
   * LES DATES SONT POSEES PAR LE SERVEUR, a partir du jour de la validation et non de celui de
   * la demande : un commercant dont le paiement met trois jours a etre verifie ne doit pas
   * perdre trois jours d'abonnement.
   */
  app.post<{ Params: { id: string } }>(
    '/admin/vip/abonnements/:id/valider',
    { preHandler: [app.requireAdmin] },
    async (req) => {
      const par = req.admin!.id;
      const fait = await db.transaction(async (tx) => {
        const rows = (await tx.execute(sql`
          UPDATE abonnements_vip
             SET statut = 'actif',
                 debut_le = CURRENT_DATE,
                 fin_le = CURRENT_DATE + INTERVAL '1 year',
                 valide_par = ${par},
                 valide_le = now(),
                 motif = NULL
           WHERE id = ${req.params.id} AND statut = 'en_attente'
          RETURNING place_id AS "placeId"
        `)) as unknown as { placeId: string }[];
        const placeId = rows[0]?.placeId;
        if (!placeId) return null;

        await tx.execute(sql`
          UPDATE places
             SET is_partner = true, status = 'published', updated_at = now()
           WHERE id = ${placeId}
        `);
        await tx.execute(sql`
          INSERT INTO moderation_log (entity_type, entity_id, action, admin_id)
          VALUES ('place', ${placeId}, 'vip_validation', ${par})
        `);
        return placeId;
      });

      if (!fait) {
        throw new HttpError(
          404,
          'demande_introuvable',
          "Cette demande n'existe pas, ou elle a deja ete traitee.",
        );
      }
      return { statut: 'actif' as const, placeId: fait };
    },
  );

  /**
   * REFUSER — et la fiche REDEVIENT UNE FICHE ORDINAIRE, visible.
   *
   * C'est le point le plus important de cette route. Un refus porte sur un PAIEMENT, pas sur
   * l'etablissement : le commerce existe, l'adresse est juste, quelqu'un s'est deplace pour
   * l'enregistrer. La laisser invisible reviendrait a punir la carte d'un paiement non verifie,
   * et a perdre une adresse que personne ne reviendrait saisir.
   */
  app.post<{ Params: { id: string } }>(
    '/admin/vip/abonnements/:id/refuser',
    { preHandler: [app.requireAdmin] },
    async (req) => {
      const motif = parse(z.object({ motif: z.string().trim().max(400).optional() }), req.body ?? {});
      const par = req.admin!.id;

      const fait = await db.transaction(async (tx) => {
        const rows = (await tx.execute(sql`
          UPDATE abonnements_vip
             SET statut = 'refuse', valide_par = ${par}, valide_le = now(), motif = ${motif.motif ?? null}
           WHERE id = ${req.params.id} AND statut = 'en_attente'
          RETURNING place_id AS "placeId"
        `)) as unknown as { placeId: string }[];
        const placeId = rows[0]?.placeId;
        if (!placeId) return null;

        await tx.execute(sql`
          UPDATE places SET status = 'published', updated_at = now()
           WHERE id = ${placeId} AND status = 'en_attente_vip'
        `);
        await tx.execute(sql`
          INSERT INTO moderation_log (entity_type, entity_id, action, admin_id, after)
          VALUES ('place', ${placeId}, 'vip_refus', ${par},
                  ${JSON.stringify({ motif: motif.motif ?? null })}::jsonb)
        `);
        return placeId;
      });

      if (!fait) {
        throw new HttpError(
          404,
          'demande_introuvable',
          "Cette demande n'existe pas, ou elle a deja ete traitee.",
        );
      }
      return { statut: 'refuse' as const, placeId: fait };
    },
  );
};

export default routes;
