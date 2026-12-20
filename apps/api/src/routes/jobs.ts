import { sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { db } from '../db/client.js';
import { env } from '../env.js';
import {
  DUREES,
  DUREES_EMPLOI,
  FORMULES,
  FORMULES_EMPLOI,
  uuid,
  type DureeEmploi,
  type FormuleEmploi,
} from '@win/shared';
import { HttpError, notFound, parse } from '../lib/http.js';
import { passerLesRelances } from '../lib/relanceAnnonces.js';
import { lireTarifs, tarifAnnonce } from './tarifs.js';

/**
 * MODULE EMPLOI — offres geolocalisees (point 11 du client, 27 octobre).
 *
 * Un employeur publie une annonce payante ; les conducteurs voient celles qui sont dans un
 * rayon de cinquante kilometres autour d'eux et contactent directement. Le paiement se fait
 * hors de l'application, et un administrateur active l'annonce apres avoir constate le
 * versement — meme mecanique que le deblocage de la Tunisie, pour la meme raison : aucun
 * fournisseur de paiement en ligne n'est encore raccorde.
 */

/** Cinquante kilometres, valeur du client. Une annonce au-dela ne concerne plus le conducteur. */
const RAYON_M = 50_000;

/**
 * Bornes du curseur du chercheur, en metres. Valeurs du document : de 1 a 2000 km.
 *
 * LA BORNE HAUTE N'EST PAS DECORATIVE : deux mille kilometres couvrent l'Algerie entiere, et
 * au-dela la requete n'a plus de sens geographique — autant la refuser que de la laisser
 * balayer la planete.
 */
const RAYON_CHERCHEUR_MIN_M = 1_000;
const RAYON_CHERCHEUR_MAX_M = 2_000_000;

/** Duree de visibilite d'une annonce activee, en jours. */
const DUREE_JOURS = 30;

/**
 * LES DOUZE SECTEURS DU CLIENT (doc 196 v2.0, 29 octobre).
 *
 * Sa liste compte treize lignes, mais la premiere est << Tous >> : c'est le filtre par defaut
 * de l'ecran, pas un secteur. Douze, donc.
 *
 * << bureaux >> disparait : il n'existe pas chez lui, et aucun des douze ne le recouvre
 * exactement. Les annonces deposees sous ce secteur basculent vers << services >> (voir la
 * migration 0008) — un poste de bureau est un service, la ou le ranger sous l'industrie ou le
 * commerce serait franchement faux.
 *
 * L'ordre suit celui de sa maquette : c'est celui dans lequel les chips defilent a l'ecran.
 */
const SECTEURS = [
  'btp',
  'commerce',
  'transport',
  'restauration',
  'agriculture',
  'sante',
  'informatique',
  'industrie',
  'securite',
  'artisanat',
  'education',
  'services',
] as const;

const creationInput = z.object({
  sector: z.enum(SECTEURS),
  title: z.string().trim().min(3).max(120),
  company: z.string().trim().max(120).optional(),
  /* CDI / CDD / Interim / Saisonnier (doc 196, 5.2). << mission >> reste accepte : des
   * annonces le portent deja, et le refuser ferait echouer leur relecture. */
  contract: z.enum(['cdi', 'cdd', 'interim', 'saisonnier', 'mission']).default('cdi'),
  salary: z.string().trim().max(60).optional(),
  description: z.string().trim().max(2_000).optional(),
  /* Le telephone est le SEUL contact obligatoire : une annonce sans numero ne sert a personne,
   * un employeur sans Viber reste joignable. */
  phone: z.string().trim().min(6).max(30),
  whatsapp: z.string().trim().max(30).optional(),
  viber: z.string().trim().max(30).optional(),
  email: z.string().trim().email().max(160).optional(),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  wilaya: z.string().trim().max(60).optional(),
  /* L'ADRESSE DU LIEU DE TRAVAIL (demande du 10 novembre). Les quatre champs sont facultatifs
   * ICI, et c'est volontaire : des annonces existent deja sans adresse, et les exiger ferait
   * echouer leur relecture. C'est le formulaire qui reclame la ville a la saisie.
   *
   * `lat`/`lon` restent obligatoires : l'application geocode l'adresse AVANT d'appeler cette
   * route, et retombe sur la position du telephone si le geocodeur ne trouve rien. Le serveur
   * recoit donc toujours une position utilisable, et n'a pas a dependre d'un service externe
   * pour enregistrer une annonce payee. */
  /* RENOUVELLEMENT — << et c'est a lui de renouveler >> (11 decembre).
   *
   * Renouveler, c'est DEPOSER A NOUVEAU : nouveau versement, donc nouveau passage par la
   * verification de l'administrateur. On ne prolonge pas l'annonce expiree, et ce n'est pas
   * une subtilite — prolonger reviendrait a offrir des jours que personne n'a encaisses.
   *
   * Ce champ ne fait donc que GARDER LE LIEN vers l'annonce precedente, pour que l'espace
   * admin puisse reconnaitre un habitue au lieu de comparer des titres a la main. */
  renouvelleDe: z.string().uuid().optional(),
  houseNumber: z.string().trim().max(20).optional(),
  street: z.string().trim().max(160).optional(),
  city: z.string().trim().max(80).optional(),
  postcode: z.string().trim().max(10).optional(),
  /* JUSQU'A DEUX PHOTOS, facultatives — << plus une photo, deux photos en option >>.
   *
   * FACULTATIVES, parce que le module est PAYANT : refuser une annonce parce que l'employeur
   * n'a pas de photo sous la main, c'est refuser son argent et son offre. Beaucoup d'annonces
   * algeriennes sont redigees depuis un bureau, loin du chantier.
   *
   * Les identifiants viennent de POST /photos, qui a deja recu et traite les images. */
  /* CINQ PHOTOS AU PLUS — point C du correctif v2 (<< jusqu'a 5 photos par annonce >>), contre
   * deux depuis le 10 novembre. Le plafond reste indispensable : sans lui, une annonce pourrait
   * revendiquer mille photos deja telechargees et faire de sa carte un telechargement sans fin
   * pour chaque chercheur qui la croise. */
  photoIds: z.array(uuid).max(5).optional(),
  /* FORMULE ET DUREE : ce que l'employeur achete (doc 196, 5.1). Le RAYON n'est pas ici —
   * c'est une consequence de la formule, calculee par la base (colonne generee, migration
   * 0009), jamais une donnee qu'on transmet et qui pourrait diverger. */
  formule: z.enum(FORMULES as unknown as [FormuleEmploi, ...FormuleEmploi[]]).default('essentiel'),
  duree: z.enum(DUREES as unknown as [DureeEmploi, ...DureeEmploi[]]).default('mois'),
  paymentMethod: z.enum(['baridimob', 'virement', 'email']).optional(),
  paymentRef: z.string().trim().max(80).optional(),
});

const routes: FastifyPluginAsync = async (app) => {
  /**
   * Les offres autour de moi.
   *
   * LE TRI SE FAIT EN BASE, PAS SUR LE TELEPHONE. PostGIS sait ordonner par distance en se
   * servant de l'index geographique ; rapatrier toutes les annonces du pays pour les trier
   * ensuite ferait passer des centaines de lignes sur une connexion mobile pour n'en afficher
   * que quelques-unes.
   *
   * La distance est renvoyee avec chaque offre : l'ecran l'affiche, et la recalculer cote
   * telephone donnerait un chiffre legerement different de celui qui a servi au tri.
   */
  app.get('/jobs', async (req) => {
    /* LE RAYON DU CHERCHEUR, borne et retombant sur la valeur d'avant. Un parametre absent,
     * vide ou absurde ne doit pas vider la liste : il rend les cinquante kilometres
     * historiques. */
    const rayonDemandeKm = Number((req.query as Record<string, string>).radiusKm);
    const rayonChercheurM = Number.isFinite(rayonDemandeKm)
      ? Math.min(RAYON_CHERCHEUR_MAX_M, Math.max(RAYON_CHERCHEUR_MIN_M, rayonDemandeKm * 1000))
      : RAYON_M;

    const q = req.query as { lat?: string; lon?: string; sector?: string };
    const lat = Number(q.lat);
    const lon = Number(q.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      throw new HttpError(400, 'position_requise', 'Latitude et longitude sont necessaires.');
    }
    if (q.sector && !(SECTEURS as readonly string[]).includes(q.sector)) {
      throw new HttpError(400, 'secteur_invalide', `Secteur attendu : ${SECTEURS.join(', ')}.`);
    }

    const moi = sql`ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography`;
    const filtreSecteur = q.sector ? sql`AND sector = ${q.sector}` : sql``;

    const rows = await db.execute(sql`
      SELECT id, sector, title, company, contract, salary, description,
             phone, whatsapp, viber, email, wilaya,
             house_number AS "houseNumber", street, city, postcode,
             /* LES PHOTOS EN UN SEUL ALLER, dans l'ordre choisi par l'employeur.
              *
              * Une sous-requete plutot qu'une jointure : une jointure multiplierait chaque
              * annonce par son nombre de photos, et il faudrait ensuite les recoller en
              * JavaScript : pour un gain nul, puisqu'il y en a deux au plus.
              *
              * COALESCE rend un tableau VIDE et non NULL quand il n'y en a aucune :
              * l'application peut alors boucler dessus sans se demander s'il existe. */
             COALESCE((
               SELECT json_agg(json_build_object(
                        'url', ${env.PUBLIC_BASE_URL + '/uploads/'} || ph.storage_key,
                        'thumbUrl', ${env.PUBLIC_BASE_URL + '/uploads/'} || ph.thumb_key
                      ) ORDER BY ph.position)
               FROM place_photos ph
               WHERE ph.job_offer_id = job_offers.id
             ), '[]'::json) AS photos,
             ST_Y(geom::geometry) AS lat,
             ST_X(geom::geometry) AS lon,
             ROUND(ST_Distance(geom, ${moi}))::int AS "distanceM",
             created_at AS "createdAt",
             expires_at AS "expiresAt"
      FROM job_offers
      WHERE status = 'active'
        AND (expires_at IS NULL OR expires_at > now())
        /* LA PORTEE EST CELLE DE L'ANNONCE, PAS CELLE DU CHERCHEUR. Une offre Premium
         * publiee a Oran doit apparaitre a Annaba ; une offre Essentiel publiee dans la rue
         * d'a cote ne doit pas sortir de ses cinquante kilometres. Le chercheur, lui, ne
         * regle rien — il ne sait meme pas que des formules existent.
         *
         * Une portee NULLE est l'Algerie entiere : aucune condition geographique du tout.
         * C'est pour cela que le test est ecrit dans cet ordre, et non comme une distance
         * infinie — une distance infinie reste une comparaison, et PostGIS la calculerait. */
        AND (portee_m IS NULL OR ST_DWithin(geom, ${moi}, portee_m))
        /* ET LE RAYON QUE LE CHERCHEUR S'EST FIXE — point E.3 du 18 novembre.
         *
         * LES DEUX CONDITIONS SE COMPOSENT, ELLES NE SE REMPLACENT PAS, et la distinction
         * compte parce qu'elle touche a ce qui a ete paye. portee_m est la PERMISSION de
         * l'annonce : jusqu'ou l'employeur a achete le droit d'etre vu. Le curseur est la
         * PREFERENCE du chercheur : jusqu'ou il accepte d'aller travailler. Une annonce doit
         * passer les deux — l'employeur ne peut pas s'imposer a qui ne veut pas bouger, et le
         * chercheur ne peut pas voir plus loin que ce qui lui est destine.
         *
         * LA VALEUR PAR DEFAUT NE CHANGE RIEN A L'EXISTANT : cinquante kilometres, soit
         * exactement RAYON_M, le rayon fixe d'avant. Un chercheur qui ne touche pas au curseur
         * voit donc la meme chose qu'hier. */
        AND ST_DWithin(geom, ${moi}, ${rayonChercheurM})
        ${filtreSecteur}
      /* LE PREMIUM PASSE DEVANT, c'est ce qu'il achete (<< Top liste >>). A l'interieur de
       * chaque groupe, la distance reprend ses droits : entre deux annonces Premium, la plus
       * proche d'abord. */
      ORDER BY (formule = 'premium') DESC, ST_Distance(geom, ${moi})
      LIMIT 100
    `);
    /* `radiusM` reste le rayon de reference affiche a l'ecran (<< offres dans un rayon de
     * 50 km >>). Il ne decrit plus a lui seul ce qui est renvoye, puisque les formules
     * superieures portent plus loin — mais c'est bien la promesse faite au chercheur. */
    /* ON REND LE RAYON REELLEMENT APPLIQUE, et non la constante : c'est lui que l'ecran
     * affiche (<< aucune offre dans un rayon de N km >>), et afficher autre chose que ce
     * qu'on a cherche serait un mensonge difficile a reperer. */
    return { items: rows, radiusM: rayonChercheurM };
  });

  /**
   * Publier une annonce. Elle n'est PAS visible avant d'avoir ete payee et activee.
   *
   * On le dit dans la reponse plutot que de laisser l'employeur le decouvrir : il vient de
   * remplir huit champs, il doit savoir immediatement ce qui lui reste a faire et combien.
   */
  app.post('/jobs', { preHandler: [app.requireDevice] }, async (req, reply) => {
    const input = parse(creationInput, req.body);

    /* LE MONTANT EST DECIDE ICI, PAR LE SERVEUR — point 10 du document de decembre 2026 :
     * << le serveur lit toujours le montant dans ces reglages : l'application ne l'envoie
     * jamais, donc personne ne peut payer moins >>. Le formulaire n'a d'ailleurs aucun champ
     * de prix : il n'y en a jamais eu, et il ne doit jamais y en avoir.
     *
     * Les deux anciennes formules gardent le prix de leur table : elles ne sont plus en vente
     * depuis le correctif v2, et les trois tarifs modifiables ne parlent que de la standard. */
    const tarifs = await lireTarifs();
    const montantDa =
      input.formule === 'standard'
        ? tarifAnnonce(tarifs, input.duree)
        : FORMULES_EMPLOI[input.formule][input.duree];

    const rows = (await db.execute(sql`
      INSERT INTO job_offers (
        sector, title, company, contract, salary, description,
        phone, whatsapp, viber, email, wilaya, geom,
        house_number, street, city, postcode,
        formule, duree, payment_method, payment_ref, created_by, renouvelee_de,
        montant_da
      ) VALUES (
        ${input.sector}, ${input.title}, ${input.company ?? null}, ${input.contract},
        ${input.salary ?? null}, ${input.description ?? null},
        ${input.phone}, ${input.whatsapp ?? null}, ${input.viber ?? null}, ${input.email ?? null},
        ${input.wilaya ?? null},
        ST_SetSRID(ST_MakePoint(${input.lon}, ${input.lat}), 4326)::geography,
        ${input.houseNumber ?? null}, ${input.street ?? null},
        ${input.city ?? null}, ${input.postcode ?? null},
        ${input.formule}, ${input.duree},
        ${input.paymentMethod ?? null}, ${input.paymentRef ?? null}, ${req.deviceId!},
        ${input.renouvelleDe ?? null},
        ${montantDa}
      )
      RETURNING id
    `)) as unknown as { id: string }[];

    /**
     * LES PHOTOS SONT RATTACHEES APRES, et leur echec n'annule pas l'annonce.
     *
     * L'employeur vient de remplir douze champs et de s'engager a payer. Perdre tout cela parce
     * qu'une photo n'a pas pu etre reliee serait hors de proportion : l'annonce vaut sans
     * photo, la photo ne vaut rien sans l'annonce. Meme raisonnement que pour les fiches de
     * lieux (routes/places.ts).
     *
     * `position` suit l'ORDRE D'ENVOI, pour que la premiere photo choisie reste la premiere
     * affichee — c'est celle que l'employeur a jugee la plus parlante.
     *
     * ON NE RATTACHE QUE DES PHOTOS ORPHELINES ET LES SIENNES : sans ces deux conditions, un
     * identifiant devine permettrait de s'approprier la photo d'un autre, ou de la deplacer
     * d'une fiche de lieu vers une annonce.
     */
    if (input.photoIds?.length) {
      const offre = rows[0]!.id;
      await db.execute(sql`
        UPDATE place_photos AS p
        SET job_offer_id = ${offre},
            position = v.rang
        FROM (VALUES ${sql.join(
          input.photoIds.map((id, i) => sql`(${id}::uuid, ${i}::int)`),
          sql`, `,
        )}) AS v(id, rang)
        WHERE p.id = v.id
          AND p.place_id IS NULL
          AND p.job_offer_id IS NULL
          AND p.uploaded_by = ${req.deviceId!}
      `);
    }

    /* LE PRIX ANNONCE EST CELUI DE LA FORMULE CHOISIE, pas un tarif unique. L'employeur vient
     * de remplir douze champs : lui dire << 1 500 DA >> quand il a choisi Premium a 5 000 est
     * la facon la plus sure de ne jamais le revoir. */
    return reply.code(201).send({
      id: rows[0]!.id,
      status: 'pending',
      formule: input.formule,
      duree: input.duree,
      /* LE PRIX RENDU EST CELUI QUI VIENT D'ETRE GRAVE DANS L'ANNONCE, et non une relecture
       * du tarif : entre les deux, l'administrateur pourrait l'avoir change, et l'employeur
       * verrait alors a l'ecran un montant different de celui qu'il doit verser. */
      priceDa: montantDa,
      durationDays: DUREES_EMPLOI[input.duree],
    });
  });

  /** Mes annonces : un employeur doit pouvoir suivre ce qu'il a publie et son etat. */
  app.get('/jobs/mine', { preHandler: [app.requireDevice] }, async (req) => {
    const rows = await db.execute(sql`
      SELECT id, sector, title, status, formule, duree, montant_da AS "montantDa",
             created_at AS "createdAt", expires_at AS "expiresAt"
      FROM job_offers
      WHERE created_by = ${req.deviceId!}
      ORDER BY created_at DESC
      LIMIT 50
    `);
    return { items: rows };
  });

  /* ----------------------------------------------------------------- administration */

  /** Annonces en attente de verification du paiement. */
  app.get('/admin/jobs', { preHandler: [app.requireAdmin] }, async (req) => {
    /* `suspended` entre dans la liste le 11 decembre : sans lui, l'espace admin pourrait
     * masquer une annonce et ne plus jamais la retrouver pour la remettre en ligne. */
    const statut = (req.query as { status?: string }).status ?? 'pending';
    if (!['pending', 'active', 'rejected', 'suspended'].includes(statut)) {
      throw new HttpError(
        400,
        'etat_invalide',
        'Etat attendu : pending, active, rejected ou suspended.',
      );
    }
    const rows = await db.execute(sql`
      SELECT j.id, j.sector, j.title, j.company, j.phone, j.wilaya, j.status,
             j.formule, j.duree, j.montant_da AS "montantDa",
             j.payment_method AS "paymentMethod", j.payment_ref AS "paymentRef",
             j.created_at AS "createdAt", j.expires_at AS "expiresAt",
             j.email, j.suspended_at AS "suspendedAt", j.suspended_motif AS "suspendedMotif",
             j.relance_envoyee_at AS "relanceEnvoyeeAt",
             a.display_name AS "activatedByName"
      FROM job_offers j
      LEFT JOIN admins a ON a.id = j.activated_by
      WHERE j.status = ${statut}
      ORDER BY j.created_at DESC
      LIMIT 200
    `);
    return { items: rows };
  });

  /**
   * Activer une annonce dont le paiement est constate.
   *
   * C'EST ICI QUE LES TRENTE JOURS COMMENCENT, et non a la creation : une annonce payee trois
   * jours apres avoir ete redigee ne doit pas etre amputee de ces trois jours. L'employeur paie
   * trente jours de visibilite, il les obtient.
   */
  app.post<{ Params: { id: string } }>(
    '/admin/jobs/:id/activate',
    { preHandler: [app.requireAdmin] },
    async (req) => {
      /* LA DUREE EST CELLE QUI A ETE ACHETEE, lue dans l'annonce elle-meme (doc 196 : sept
       * jours a la semaine, trente au mois). Elle est calculee EN BASE, dans la meme requete
       * que la mise a jour : la lire d'abord puis ecrire ensuite laisserait, entre les deux,
       * la place a une modification de la formule — et une annonce payee a la semaine pourrait
       * recevoir trente jours. */
      const rows = (await db.execute(sql`
        UPDATE job_offers
        SET status = 'active',
            activated_by = ${req.admin!.id},
            activated_at = now(),
            expires_at = now() + (
              CASE duree WHEN 'semaine' THEN ${DUREES_EMPLOI.semaine} ELSE ${DUREES_EMPLOI.mois} END
              || ' days'
            )::interval
        WHERE id = ${req.params.id} AND status = 'pending'
        RETURNING id, formule, duree, expires_at AS "expiresAt"
      `)) as unknown as { id: string; expiresAt: string }[];
      if (rows.length === 0) throw notFound();
      return rows[0];
    },
  );

  /** Refuser une annonce : le versement n'est jamais arrive, ou l'annonce est irrecevable. */
  app.post<{ Params: { id: string } }>(
    '/admin/jobs/:id/reject',
    { preHandler: [app.requireAdmin] },
    async (req) => {
      const rows = (await db.execute(sql`
        UPDATE job_offers
        SET status = 'rejected', activated_by = ${req.admin!.id}, activated_at = now()
        WHERE id = ${req.params.id} AND status = 'pending'
        RETURNING id
      `)) as unknown as { id: string }[];
      if (rows.length === 0) throw notFound();
      return { ok: true };
    },
  );

  /* ------------------------------------------------- desactiver, remettre, supprimer
   *
   * Demande d'arsanne du 11 decembre : << on va ajouter un espace dans administrateur pour
   * que l'administrateur puisse desactiver une annonce >> ... << et dans l'espace admin, on
   * va donner la main a l'administrateur pour supprimer une annonce >>.
   *
   * DEUX GESTES DISTINCTS, ET LA DISTINCTION EST TOUT L'INTERET. Desactiver est REVERSIBLE :
   * l'annonce quitte l'ecran, l'administrateur peut la remettre. Supprimer est DEFINITIF :
   * la ligne et ses photos partent. Un espace d'administration qui ne proposerait que la
   * suppression obligerait a detruire pour verifier un doute. */

  /**
   * Masquer une annonce active. Reversible.
   *
   * ELLE N'EST PAS PROLONGEE PENDANT CE TEMPS : `expires_at` n'est pas touche. L'employeur a
   * achete des jours de calendrier, et rendre le temps masque a une annonce qu'on vient de
   * masquer pour un motif serait un cadeau fait a l'envers.
   */
  app.post<{ Params: { id: string }; Body: { motif?: string } }>(
    '/admin/jobs/:id/suspend',
    { preHandler: [app.requireAdmin] },
    async (req) => {
      const motif = (req.body?.motif ?? '').trim().slice(0, 500) || null;
      const rows = (await db.execute(sql`
        UPDATE job_offers
        SET status = 'suspended',
            suspended_at = now(),
            suspended_by = ${req.admin!.id},
            suspended_motif = ${motif}
        WHERE id = ${req.params.id} AND status = 'active'
        RETURNING id
      `)) as unknown as { id: string }[];
      if (rows.length === 0) throw notFound();
      await db.execute(sql`
        INSERT INTO moderation_log (entity_type, entity_id, action, admin_id, after)
        VALUES ('job_offer', ${req.params.id}, 'suspend', ${req.admin!.id},
                ${JSON.stringify({ motif })}::jsonb)
      `);
      return { ok: true };
    },
  );

  /**
   * Remettre en ligne une annonce masquee.
   *
   * ON NE REND PAS LE TEMPS, mais on ne retient pas non plus une annonce dont l'echeance est
   * passee pendant la suspension : elle redevient `active` et la requete publique, qui
   * compare `expires_at` a l'heure courante, ne la servira pas. C'est le comportement juste —
   * remettre en ligne n'est pas renouveler.
   */
  app.post<{ Params: { id: string } }>(
    '/admin/jobs/:id/restore',
    { preHandler: [app.requireAdmin] },
    async (req) => {
      const rows = (await db.execute(sql`
        UPDATE job_offers
        SET status = 'active', suspended_at = NULL, suspended_by = NULL, suspended_motif = NULL
        WHERE id = ${req.params.id} AND status = 'suspended'
        RETURNING id, expires_at AS "expiresAt"
      `)) as unknown as { id: string; expiresAt: string | null }[];
      if (rows.length === 0) throw notFound();
      await db.execute(sql`
        INSERT INTO moderation_log (entity_type, entity_id, action, admin_id)
        VALUES ('job_offer', ${req.params.id}, 'restore', ${req.admin!.id})
      `);
      return { ok: true, expiresAt: rows[0]?.expiresAt ?? null };
    },
  );

  /**
   * Supprimer une annonce, DEFINITIVEMENT.
   *
   * LE JOURNAL EST ECRIT AVANT LA SUPPRESSION, et l'ordre n'est pas un detail : apres le
   * DELETE la ligne n'existe plus, et il n'y aurait plus rien a recopier. Le journal garde
   * donc le titre, l'enseigne et le telephone — de quoi repondre a un employeur qui
   * telephonerait pour demander ou est passee son annonce payee.
   *
   * `place_photos` part avec elle par la cascade declaree en migration 0013. C'est voulu : une
   * photo de chantier sans son annonce n'est plus rattachee a rien et resterait sur le disque
   * sans que personne ne sache a quoi elle servait.
   *
   * AUCUNE RESTAURATION N'EST OFFERTE, contrairement a la suppression d'un lieu. Un lieu
   * supprime par erreur se recree a l'identique depuis le journal ; une annonce, non : elle
   * porte un paiement, une duree deja entamee et des photos envoyees par l'employeur. La
   * desactivation existe precisement pour ne pas avoir a supprimer en cas de doute.
   */
  app.delete<{ Params: { id: string } }>(
    '/admin/jobs/:id',
    { preHandler: [app.requireAdmin] },
    async (req) => {
      const avant = (await db.execute(sql`
        SELECT id, sector, title, company, phone, email, wilaya, status, formule, duree,
               created_at AS "createdAt", expires_at AS "expiresAt"
        FROM job_offers WHERE id = ${req.params.id}
      `)) as unknown as Record<string, unknown>[];
      if (avant.length === 0) throw notFound();

      await db.execute(sql`
        INSERT INTO moderation_log (entity_type, entity_id, action, admin_id, before)
        VALUES ('job_offer', ${req.params.id}, 'delete', ${req.admin!.id},
                ${JSON.stringify(avant[0] ?? {})}::jsonb)
      `);
      await db.execute(sql`DELETE FROM job_offers WHERE id = ${req.params.id}`);
      return { ok: true };
    },
  );

  /**
   * Forcer une passe de relance, depuis l'espace admin.
   *
   * LA PASSE TOURNE DEJA TOUTE SEULE toutes les quinze minutes (voir app.ts). Cette route ne
   * la remplace pas : elle permet de la declencher a la demande apres avoir renseigne la boite
   * d'envoi, et surtout de LIRE CE QU'ELLE TROUVE — combien d'annonces ont ete prevenues, et
   * combien ne pouvaient pas l'etre faute d'adresse de courriel.
   */
  app.post('/admin/jobs/relances', { preHandler: [app.requireAdmin] }, async (req) => {
    return passerLesRelances(req.log);
  });
};

export default routes;
