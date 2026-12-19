import { existsSync } from 'node:fs';
import { z } from 'zod';

// En developpement, un fichier .env a la racine du paquet est charge
// automatiquement. En production, les variables viennent de l'environnement
// du conteneur — jamais d'un fichier committe par erreur.
if (existsSync('.env')) {
  try {
    process.loadEnvFile('.env');
  } catch {
    /* Node < 21.7 : on continue avec l'environnement tel quel */
  }
}

/**
 * Toute la configuration passe par ici et est validee au demarrage.
 *
 * L'ancien backend lisait ses variables depuis l'environnement PM2, fige par
 * `pm2 save`. Un `pm2 delete` suivi d'un `pm2 start` sans variables les
 * perdait en silence. Ici, une variable manquante arrete le serveur avec un
 * message explicite plutot que de le laisser demarrer a moitie configure.
 */
/**
 * UNE VARIABLE LAISSEE VIDE VAUT ABSENTE.
 *
 * Docker Compose remplace `${TRUC:-}` par une chaine VIDE quand la variable n'est pas definie,
 * et non par rien du tout : l'API recoit alors `TRUC=''`. Or une chaine vide n'est pas
 * `undefined` — `z.string().url().optional()` la refuse, la configuration est declaree
 * invalide, et le serveur s'arrete au demarrage.
 *
 * Le piege etait latent : il ne s'est jamais declenche parce que le serveur de production
 * definit toutes ces variables. Il se serait declenche a la premiere installation ailleurs, ou
 * a la premiere qu'on laisse vide — ce qui est precisement l'usage prevu pour PHOTON_URL.
 */
const urlFacultative = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().url().optional(),
);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().default('0.0.0.0'),

  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url().default('redis://127.0.0.1:6379'),

  /** Secret de signature des jetons appareil et administrateur. */
  JWT_SECRET: z.string().min(32, 'JWT_SECRET doit faire au moins 32 caracteres'),

  /** Base publique servie au client pour construire les URL de photos. */
  PUBLIC_BASE_URL: z.string().url(),

  /** Dossier de stockage des photos (avant bascule vers un stockage objet). */
  UPLOAD_DIR: z.string().default('./data/uploads'),
  UPLOAD_MAX_BYTES: z.coerce.number().int().default(8 * 1024 * 1024),

  /**
   * POIDS MAXIMUM D'UNE VIDEO DE PRESENTATION — document du 24 novembre, priorite 2.
   *
   * SEPAREE DE `UPLOAD_MAX_BYTES`, ET PAS PAR GOUT DU DETAIL. Trente secondes filmees par un
   * telephone recent pesent entre cinq et vingt megaoctets selon la definition : la limite des
   * photos refuserait une video sur deux. Elever `UPLOAD_MAX_BYTES` a 24 Mo reglerait le
   * probleme et en ouvrirait un autre — des photos de 24 Mo entreraient par la meme porte,
   * alors qu'aucune photo de fiche n'a de raison de peser cela.
   *
   * 24 Mo : trente secondes en 1080p a debit moyen, avec de la marge. Au-dela, c'est une video
   * qui n'a pas ete bornee a trente secondes, ou une definition que le telephone du lecteur ne
   * saura de toute facon pas charger sur un reseau algerien.
   */
  VIDEO_MAX_BYTES: z.coerce.number().int().default(24 * 1024 * 1024),

  /**
   * Moteur de recherche d'adresses local, quand il existe (voir deploy/photon-local.sh).
   *
   * Vide par defaut : on interroge alors le service public photon.komoot.io, qui repond en
   * trois a quinze secondes. Renseigne, toutes les recherches deviennent locales. Le service
   * public reste branche en secours, parce que l'index local date de juillet 2025 et ne
   * connait pas ce qui a ete cartographie depuis.
   */
  PHOTON_URL: urlFacultative,

  /** Base Valhalla. Le conteneur existant reste inchange. */
  VALHALLA_URL: z.string().url().default('http://127.0.0.1:8002'),

  /**
   * Second moteur Valhalla, dedie a l'Europe (France). Facultatif : sans lui, tout passe par
   * le moteur historique, exactement comme avant. Voir routes/routing.ts.
   */
  VALHALLA_EU_URL: urlFacultative,

  /**
   * Code du service VIP (ajout d'un lieu comme partenaire VIP). Modifiable sur le serveur sans
   * republier l'application : il suffit de changer la variable et de redemarrer l'API.
   */
  VIP_CODE: z.string().min(4).default('0000'),

  /**
   * RAYON D'AFFICHAGE DES ADRESSES VIP, en kilometres — point A du 18 novembre.
   *
   * << 20 km valide. 30 km trop large en ville, 10 km trop court sur autoroute. Ce parametre
   * DOIT etre modifiable depuis le serveur sans mise a jour de l'app. >>
   *
   * C'EST LA RAISON D'ETRE DE CETTE VARIABLE, et de la route /config qui la sert : un
   * partenaire VIP paie pour etre vu, et le bon rayon ne se trouve pas au bureau. Le changer
   * doit couter un redemarrage de l'API, pas une version sur le Play Store.
   *
   * LES LIEUX ORDINAIRES GARDENT LEUR RAYON de trois kilometres (voir usePoiLayer) : charger
   * vingt kilometres de boulangeries remplirait la carte d'une ville entiere.
   */
  VIP_RADIUS_KM: z.coerce.number().min(1).max(200).default(20),

  /**
   * Ancien backend du site (« …/api »), interroge en plus de cette base par la recherche de
   * lieux : voir lib/legacyAddresses.ts. Facultatif — sans lui, la recherche ne rend que les
   * lieux de cette base, comme avant.
   */
  LEGACY_API_URL: z.string().url().optional(),

  /**
   * Code remis aux CONTRIBUTEURS, les seuls autorises a enregistrer des lieux.
   *
   * Distinct du code VIP : celui-ci ouvre le droit d'ecrire sur la carte, celui-la designe un
   * partenaire commercial. Un contributeur n'est pas un partenaire, et inversement.
   *
   * Comme VIP_CODE, il se change sur le serveur sans republier l'application — mais changer le
   * code retire le droit a TOUT LE MONDE : pour n'en retirer qu'un, on repasse `is_contributor`
   * a faux sur son appareil.
   */
  CONTRIBUTOR_CODE: z.string().min(4).default('0000'),

  /**
   * CODE DE SUPPRESSION D'UNE ADRESSE (VIP ou normale) — point 3 du document de decembre 2026.
   *
   * Quatre chiffres, 0000 au depart. Le serveur seul le connait : l'application envoie ce que
   * la personne a tape, et c'est ici qu'on compare. Il se change sur le serveur sans republier
   * l'application — conseille des la mise en service, 0000 etant le premier code qu'on essaie.
   */
  DELETE_CODE: z.string().regex(/^[0-9]{4}$/).default('0000'),

  /**
   * BOITE D'ENVOI DES COURRIELS — relance des annonces d'emploi, 11 decembre.
   *
   * Forme attendue : `smtps://utilisateur:motdepasse@smtp.exemple.com:465`, ou `smtp://...:587`
   * pour une liaison qui passe en TLS apres connexion. Le mot de passe est dans l'URL, donc
   * cette variable ne va JAMAIS dans le depot : uniquement dans le `.env` du serveur, au meme
   * titre que DATABASE_URL.
   *
   * FACULTATIVE, ET C'EST VOULU. Sans elle, l'API demarre normalement et toute l'application
   * fonctionne ; seule la relance ne part pas, et elle le dit dans le journal sans marquer
   * aucune annonce comme prevenue. La rendre obligatoire aurait fait tomber la carte et la
   * navigation le jour ou la boite n'existe pas encore.
   */
  SMTP_URL: urlFacultative,

  /** Expediteur affiche, par exemple `WIN <noreply@win-dz.com>`. Du domaine de la boite. */
  MAIL_FROM: z.string().default(''),

  /**
   * Adresse a laquelle l'employeur repond pour renouveler. Vide : on repond a l'expediteur.
   *
   * ELLE N'EST PAS DECORATIVE : la relance se termine par << c'est a vous de renouveler >>, et
   * un employeur qui repond a une adresse `noreply` ne renouvelle rien.
   */
  MAIL_REPONDRE_A: z.string().default(''),

  /** Origines autorisees, separees par des virgules. `*` en developpement. */
  CORS_ORIGINS: z.string().default('*'),

  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((i) => `  - ${i.path.join('.')} : ${i.message}`)
    .join('\n');
  console.error(`Configuration invalide, le serveur ne peut pas demarrer :\n${details}`);
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;

export const isProduction = env.NODE_ENV === 'production';
