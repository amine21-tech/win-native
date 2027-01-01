import { sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { DISTANCE_MAX_VIP_M } from '@win/shared';
import { db } from '../db/client.js';
import { env } from '../env.js';
import { HttpError, parse } from '../lib/http.js';
import { lireTarifs } from './tarifs.js';
import { RAPPEL_PREMIER_J } from '../lib/finAnneeVip.js';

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
  /* LA PRECISION ANNONCEE PAR LE TELEPHONE, en metres — section 6 du document.
   *
   *   << Le telephone envoie sa position ET SA PRECISION ; si la precision GPS est mauvaise
   *   (plus de 20 m), demander de reessayer a l'air libre. >>
   *
   * Facultative, et c'est deliberé : les versions deja installees ne l'envoient pas, et un
   * champ obligatoire ferait echouer leur souscription avec une erreur de validation que
   * personne ne saurait lire. Absente, la demande passe — la distance, elle, est toujours
   * mesuree par le serveur. */
  precisionM: z.number().min(0).max(10_000).optional(),
});

/**
 * AU-DELA, LA POSITION NE PROUVE PLUS RIEN — valeur du document, section 6.
 *
 * Huit metres mesures avec une precision de cinquante ne sont pas huit metres : c'est un nombre
 * qui pourrait aussi bien en valoir soixante. Accepter une telle mesure reviendrait a tenir la
 * regle des quinze metres pour respectee sur la foi d'un chiffre que le telephone lui-meme
 * annonce comme incertain.
 */
export const PRECISION_GPS_MAX_M = 20;

export type AbonnementVip = {
  id: string;
  placeId: string;
  nomLieu: string;
  /** Les trois suivants ne sont rendus qu'a l'administrateur, pour decider sans ouvrir la base. */
  ville?: string | null;
  telephone?: string | null;
  courriel?: string | null;
  photoUrl?: string | null;
  distanceM?: number | null;
  precisionM?: number | null;
  source?: string | null;
  montantDa: number;
  moyenPaiement: string;
  reference: string | null;
  statut: 'en_attente' | 'actif' | 'refuse' | 'expire';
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

    /* RENOUVELER DOIT ETRE POSSIBLE, ET C'EST TOUT L'OBJET DE CE BLOC — section 7.
     *
     *   << Renouvellement : nouveau paiement puis validation par l'administrateur. La nouvelle
     *   fin = fin actuelle + 1 an (si encore active) ou aujourd'hui + 1 an (si expiree). >>
     *
     * La tranche 2 refusait toute fiche deja partenaire, sans distinguer. Le refus etait juste
     * pour une fiche qui vient d'etre validee — payer deux fois le meme mois n'a pas de sens —
     * mais il rendait AUSSI le renouvellement impossible : au douzieme mois, le commercant qui
     * veut rester VIP recevait << cette fiche est deja une fiche WIN VIP >> et n'avait aucun
     * moyen de payer. Sa fiche serait tombee en adresse normale sans qu'il puisse l'eviter.
     *
     * LA FENETRE EST CELLE DU PREMIER RAPPEL, et ce n'est pas un hasard : le courriel de J-7
     * dit << renouvelez >>, donc a J-7 l'application doit l'accepter. Un seul nombre pour les
     * deux, lu dans lib/finAnneeVip.ts, de sorte qu'ils ne puissent pas diverger — un rappel
     * qui invite a faire ce que le serveur refuse est pire que pas de rappel du tout.
     *
     * LE PARTENAIRE SANS ABONNEMENT RESTE REFUSE. Une fiche marquee partenaire a la main par
     * l'administrateur n'a rien a renouveler ici : elle ne porte aucun abonnement, et en
     * ouvrir un par cette route donnerait a un paiement de client la main sur une decision de
     * l'equipe. Celui-la passe par WIN, comme avant. */
    const encore = (await db.execute(sql`
      SELECT fin_le AS "finLe"
        FROM abonnements_vip
       WHERE place_id = ${input.placeId}
         AND statut = 'actif'
         AND fin_le > CURRENT_DATE + ${RAPPEL_PREMIER_J}
       LIMIT 1
    `)) as unknown as { finLe: string }[];

    if (encore[0]) {
      throw new HttpError(
        409,
        'deja_vip',
        `Cette fiche est Winway VIP jusqu'au ${encore[0].finLe}. Le renouvellement s'ouvre ${RAPPEL_PREMIER_J} jours avant cette date.`,
        { finLe: encore[0].finLe, joursAvant: RAPPEL_PREMIER_J },
      );
    }

    const abonnementsPasses = (await db.execute(sql`
      SELECT 1 FROM abonnements_vip WHERE place_id = ${input.placeId} LIMIT 1
    `)) as unknown as unknown[];

    if (lieu.isPartner && abonnementsPasses.length === 0) {
      throw new HttpError(
        409,
        'deja_vip',
        'Cette fiche est deja une fiche Winway VIP. Contactez Winway pour son abonnement.',
      );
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

    /* UNE POSITION TROP INCERTAINE EST REFUSEE AVANT TOUT LE RESTE DE LA MESURE.
     *
     * Le controle vient APRES celui des quinze metres, et l'ordre compte : quelqu'un qui est
     * a deux cents metres doit s'entendre dire qu'il est trop loin, pas que son GPS est
     * mauvais. Celui-ci ne parle qu'a qui est, en apparence, au bon endroit. */
    if (input.precisionM != null && input.precisionM > PRECISION_GPS_MAX_M) {
      throw new HttpError(
        422,
        'gps_imprecis',
        `Votre position est connue a ${Math.round(input.precisionM)} m pres. Sortez a l'air libre et reessayez.`,
        { precisionM: Math.round(input.precisionM), maxM: PRECISION_GPS_MAX_M },
      );
    }

    /* UNE REFERENCE DE PAIEMENT NE SERT QU'UNE FOIS — section 6.
     *
     * Un reçu BaridiMob se photographie et se transmet. Sans ce refus, le meme numero vaut
     * autant d'abonnements qu'on en declare, et l'administrateur qui valide n'a aucun moyen de
     * s'en apercevoir : il voit une reference plausible, il valide.
     *
     * LE TEST EST ICI *ET* DANS LA BASE, et ce n'est pas une redite. L'index unique est ce qui
     * tient vraiment — deux envois simultanes se glisseraient entre cette lecture et
     * l'insertion. Ce test-ci ne sert qu'a rendre une phrase comprehensible plutot qu'une
     * erreur de contrainte, et la comparaison y est la MEME que celle de l'index : minuscules,
     * sans espaces ni ponctuation, parce que << BM 12345 >> et << bm12345 >> sont le meme reçu. */
    if (input.reference) {
      const deja = (await db.execute(sql`
        SELECT 1 FROM abonnements_vip
         WHERE reference IS NOT NULL
           AND lower(regexp_replace(reference, '[^a-zA-Z0-9]', '', 'g'))
             = lower(regexp_replace(${input.reference}, '[^a-zA-Z0-9]', '', 'g'))
         LIMIT 1
      `)) as unknown as unknown[];
      if (deja.length > 0) {
        throw new HttpError(
          409,
          'reference_deja_utilisee',
          'Cette reference de paiement a deja ete declaree pour une autre fiche.',
        );
      }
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
          (place_id, device_id, montant_da, moyen_paiement, reference, distance_m,
           precision_gps_m, source)
        VALUES
          (${input.placeId}, ${deviceId}, ${montantDa}, ${input.moyenPaiement},
           ${input.reference ?? null}, ${distanceM}, ${input.precisionM ?? null},
           /* Cette route est celle du CHEMIN B de son tableau 4 — le client, devant son
            * etablissement. Le chemin A, le demarchage par un salarie muni du code d'acces,
            * ecrira 'salarie' dans la meme colonne le jour ou il sera branche. */
           'client')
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
    if (!['en_attente', 'actif', 'refuse', 'expire'].includes(statut)) {
      throw new HttpError(
        400,
        'etat_invalide',
        'Etat attendu : en_attente, actif, refuse ou expire.',
      );
    }
    const rows = (await db.execute(sql`
      SELECT ${colonnes},
             p.city AS "ville", p.phone_mobile AS "telephone", p.email AS "courriel",
             a.precision_gps_m AS "precisionM", a.source,
             /* LA PHOTO DE LA FICHE — << file "A valider" avec photo, reference de paiement,
              * distance mesuree >> (section 11 du document).
              *
              * Elle n'est pas decorative : c'est elle qui dit si la fiche vaut une mise en
              * avant doree. Une devanture floue, une photo prise d'une voiture ou l'image
              * d'un autre commerce sont des motifs de refus que seul l'oeil voit — et les
              * refuser APRES validation obligerait a retirer un abonnement deja paye.
              *
              * LA PREMIERE DANS L'ORDRE D'AFFICHAGE : c'est celle qui ouvre le carrousel,
              * donc celle que verront les clients. (Pas d'accent grave dans ce commentaire :
              * il est A L'INTERIEUR du gabarit SQL, et le premier backtick le refermerait.)
              * La vignette plutot que l'originale — une
              * file de vingt demandes chargerait vingt photos pleines sur un telephone. */
             (SELECT COALESCE(${env.PUBLIC_BASE_URL} || '/uploads/' || f.thumb_key,
                              ${env.PUBLIC_BASE_URL} || '/uploads/' || f.storage_key)
                FROM place_photos f
               WHERE f.place_id = a.place_id
               ORDER BY f.position
               LIMIT 1) AS "photoUrl"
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
        /* DE QUELLE FICHE PARLE-T-ON. On la lit d'abord, verrouillee, parce que le
         * renouvellement ci-dessous doit cloturer l'abonnement en cours de CETTE fiche avant
         * d'en ouvrir un autre — et qu'entre les deux, rien ne doit s'intercaler. */
        const attente = (await tx.execute(sql`
          SELECT place_id AS "placeId" FROM abonnements_vip
           WHERE id = ${req.params.id} AND statut = 'en_attente'
           FOR UPDATE
        `)) as unknown as { placeId: string }[];
        const placeId = attente[0]?.placeId;
        if (!placeId) return null;

        /* LE RENOUVELLEMENT NE FAIT PERDRE AUCUN JOUR PAYE — section 7 du document.
         *
         *   << La nouvelle fin = fin actuelle + 1 an (si encore active) ou aujourd'hui + 1 an
         *   (si expiree). L'ancien abonnement est clos a la validation (un seul abonnement
         *   actif par adresse). >>
         *
         * Un commercant prudent renouvelle une semaine avant l'echeance. Repartir de
         * `CURRENT_DATE` lui ferait perdre cette semaine — il paierait un an pour trois cent
         * cinquante-huit jours, et la seule facon d'etre servi entierement serait d'attendre le
         * dernier jour. On repart donc de la fin en cours quand elle est encore devant nous.
         *
         * L'ANCIEN PASSE A 'expire' DANS LA MEME TRANSACTION : sans cela, deux lignes 'actif'
         * coexisteraient pour une adresse, et la vue de la regle d'or en rendrait deux. */
        const anciens = (await tx.execute(sql`
          UPDATE abonnements_vip
             SET statut = 'expire'
           WHERE place_id = ${placeId} AND statut = 'actif'
          RETURNING fin_le AS "finLe"
        `)) as unknown as { finLe: string | null }[];
        const finEnCours = anciens
          .map((a) => a.finLe)
          .filter((f): f is string => !!f)
          .sort()
          .at(-1);
        const depart =
          finEnCours && new Date(finEnCours) > new Date() ? sql`${finEnCours}::date` : sql`CURRENT_DATE`;

        const rows = (await tx.execute(sql`
          UPDATE abonnements_vip
             SET statut = 'actif',
                 debut_le = CURRENT_DATE,
                 fin_le = ${depart} + INTERVAL '1 year',
                 valide_par = ${par},
                 valide_le = now(),
                 motif = NULL
           WHERE id = ${req.params.id} AND statut = 'en_attente'
          RETURNING place_id AS "placeId"
        `)) as unknown as { placeId: string }[];
        if (!rows[0]?.placeId) return null;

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
