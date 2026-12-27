import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import { env, isProduction } from './env.js';
import { passerFinAnneeVip } from './lib/finAnneeVip.js';
import { PERIODE_PASSE_MS, passerLesRelances } from './lib/relanceAnnonces.js';
import auth from './plugins/auth.js';
import errors from './plugins/errors.js';
import realtime from './realtime/index.js';
import adminRoutes from './routes/admin.js';
import contributionRoutes from './routes/contributions.js';
import adminStatsRoutes from './routes/adminStats.js';
import jobRoutes from './routes/jobs.js';
import alerteRoutes from './routes/alertesOfficielles.js';
import contributorCodeRoutes from './routes/contributorCodes.js';
import deviceRoutes from './routes/devices.js';
import geocodeRoutes from './routes/geocode.js';
import healthRoutes from './routes/health.js';
import partnerRoutes from './routes/partners.js';
import paymentRoutes from './routes/payments.js';
import placeRoutes from './routes/places.js';
import photoRoutes from './routes/photos.js';
import videoRoutes from './routes/videos.js';
import reportRoutes from './routes/reports.js';
import routingRoutes from './routes/routing.js';
import sensInterditRoutes from './routes/sensInterdits.js';
import unlockRoutes from './routes/unlocks.js';
import tarifRoutes from './routes/tarifs.js';
import abonnementVipRoutes from './routes/abonnementsVip.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      ...(isProduction
        ? {}
        : { transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss' } } }),
    },
    trustProxy: true,
    // Doit rester au-dessus de UPLOAD_MAX_BYTES (8 Mo par defaut) : ce plafond s'applique AVANT
    // le parsing multipart, donc une valeur plus basse rejette une photo de telephone pourtant
    // sous la limite annoncee — silencieusement du point de vue de l'app (voir formulaire
    // d'ajout de lieu, qui semblait "ne rien faire" a l'enregistrement).
    /* MONTE AVEC LA VIDEO (24 Mo par defaut) depuis le 24 novembre. Le commentaire ci-dessus
     * garde toute sa valeur : ce plafond s'applique AVANT le parsing multipart, donc une
     * valeur trop basse rejette un fichier pourtant sous la limite annoncee, et sans rien dire
     * du point de vue de l'application. Les deux megaoctets de rabiot couvrent les entetes
     * multipart et les champs du formulaire, qui comptent dans ce total. */
    bodyLimit: Math.max(env.UPLOAD_MAX_BYTES, env.VIDEO_MAX_BYTES) + 2 * 1024 * 1024,
  });

  await app.register(errors);

  await app.register(cors, {
    origin: env.CORS_ORIGINS === '*' ? true : env.CORS_ORIGINS.split(',').map((o) => o.trim()),
    credentials: true,
  });

  await app.register(rateLimit, {
    global: true,
    max: 600,
    timeWindow: '1 minute',
    // La cle est l'appareil quand il est identifie, sinon l'adresse IP : en
    // Algerie, beaucoup d'utilisateurs partagent la meme sortie operateur.
    keyGenerator: (req) => req.deviceId ?? req.ip,
  });

  /* LE PLAFOND GENERAL EST CELUI DE LA VIDEO, LE PLUS HAUT DES DEUX — et ce n'est pas un
   * relachement de la limite des photos : chaque route repasse la sienne a `req.file()`, qui
   * l'emporte sur celle-ci. routes/photos.ts borne donc toujours a `UPLOAD_MAX_BYTES`. Laisser
   * ici la valeur des photos aurait coupe toutes les videos avant meme d'atteindre leur
   * route. */
  await app.register(multipart, {
    limits: { fileSize: Math.max(env.UPLOAD_MAX_BYTES, env.VIDEO_MAX_BYTES), files: 1 },
  });

  await app.register(auth);
  await app.register(realtime);

  const uploadDir = resolve(env.UPLOAD_DIR);
  await mkdir(uploadDir, { recursive: true });
  await app.register(fastifyStatic, {
    root: uploadDir,
    prefix: '/uploads/',
    maxAge: '30d',
    immutable: true,
  });

  await app.register(healthRoutes);
  await app.register(deviceRoutes);
  await app.register(placeRoutes);
  await app.register(reportRoutes);
  await app.register(sensInterditRoutes);
  await app.register(contributionRoutes);
  await app.register(contributorCodeRoutes);
  await app.register(partnerRoutes);
  await app.register(photoRoutes);
  await app.register(videoRoutes);
  await app.register(routingRoutes);
  await app.register(geocodeRoutes);
  await app.register(adminRoutes);
  await app.register(adminStatsRoutes);
  await app.register(jobRoutes);
  await app.register(alerteRoutes);
  await app.register(paymentRoutes);
  await app.register(unlockRoutes);
  await app.register(tarifRoutes);
  await app.register(abonnementVipRoutes);

  /* ------------------------------------------------- LA PASSE DE RELANCE DES ANNONCES
   *
   * Demande du 11 decembre : prevenir l'employeur vingt-quatre heures avant la fin de son
   * annonce. C'est la SEULE tache periodique de cette API, et le commentaire de
   * lib/relanceAnnonces.ts dit pourquoi elle ne pouvait pas etre evitee : personne ne lit
   * l'annonce a l'instant ou il faut ecrire.
   *
   * `unref()` EST INDISPENSABLE : sans lui, Node garde le processus vivant pour ce minuteur et
   * `app.close()` ne rend jamais la main — le conteneur ne s'arreterait qu'au bout du delai de
   * grace de Docker, soit dix secondes ajoutees a chaque redeploiement.
   *
   * LA PREMIERE PASSE EST DIFFEREE D'UNE MINUTE. Au demarrage, la base vient d'etre jointe et
   * les migrations peuvent encore tourner ; une relance lancee dans la meme seconde pourrait
   * interroger une colonne qui n'existe pas encore.
   *
   * ELLE N'EST PAS ENREGISTREE EN DEVELOPPEMENT NI EN TEST. `tsx watch` recree l'application a
   * chaque sauvegarde de fichier, et chaque exemplaire ajouterait son minuteur : on finirait
   * par relancer les memes employeurs plusieurs fois depuis un poste de travail branche sur la
   * base de production. */
  /* ------------------------------------------- LA PASSE DE FIN D'ANNEE DES ABONNEMENTS VIP
   *
   * Section 7 du document « Emploi et VIP » : rappel sept jours avant la fin, rappel la veille,
   * puis declassement en adresse normale. Elle partage le minuteur de la relance des annonces —
   * meme periode, meme raison d'exister, et un seul minuteur a arreter proprement.
   *
   * LES DEUX SONT LANCEES SANS S'ATTENDRE, et c'est deliberé : une boite SMTP qui bloque sur
   * les annonces ne doit pas retarder le declassement des fiches VIP, lequel n'a besoin
   * d'aucun courriel pour etre juste. */
  const passer = () => {
    void passerLesRelances(app.log);
    void passerFinAnneeVip(app.log);
  };

  if (isProduction) {
    const demarrer = setTimeout(() => {
      passer();
      const periodique = setInterval(passer, PERIODE_PASSE_MS);
      periodique.unref();
      app.addHook('onClose', async () => clearInterval(periodique));
    }, 60_000);
    demarrer.unref();
    app.addHook('onClose', async () => clearTimeout(demarrer));
  }

  return app;
}
