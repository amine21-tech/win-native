/**
 * Eprouve la DESACTIVATION, la SUPPRESSION et la RELANCE des annonces d'emploi.
 *
 * << On va ajouter un espace dans administrateur pour que l'administrateur puisse desactiver
 *    une annonce. Et l'annonce sera automatiquement disparue apres la periode. Quand un
 *    utilisateur cree une annonce d'une duree de 7 jours, 24 heures avant le 7e jour, il va
 *    envoyer un email vers le client. Et c'est a lui de renouveler. Et dans l'espace admin, on
 *    va donner la main a l'administrateur pour supprimer une annonce. >> (11 decembre)
 *
 * =============================================================================================
 * POURQUOI CE SCRIPT, ET CE QU'IL CHERCHE A ATTRAPER
 * =============================================================================================
 *
 * Aucun des defauts possibles ici ne provoque d'erreur. Tous se voient uniquement chez le
 * client, trop tard :
 *
 * LE DOUBLE ENVOI. La passe repasse toutes les quinze minutes et la fenetre fait vingt-quatre
 * heures : elle rencontre la meme annonce quatre-vingt-seize fois. Si la selection et le
 * marquage sont deux requetes separees, l'employeur recoit quatre-vingt-seize courriels
 * identiques, et c'est lui qui le decouvre. Ce script exige donc que la selection SOIT
 * l'ecriture : un seul UPDATE ... RETURNING, avec la condition `relance_envoyee_at IS NULL` a
 * l'interieur.
 *
 * LE MARQUAGE SANS ENVOI. L'inverse est aussi grave et plus silencieux : marquer une annonce
 * comme relancee alors que la boite d'envoi n'est pas configuree la condamne au silence pour
 * toujours — la passe suivante ne la reprendra jamais. On exige donc que l'absence de
 * configuration precede toute ecriture, et qu'un envoi refuse RENDE la ligne.
 *
 * LA SUSPENSION QUI PROLONGE. Masquer une annonce en repoussant `expires_at` offrirait a
 * l'annonceur des jours que personne n'a encaisses. On exige que les routes de suspension et de
 * remise en ligne ne touchent jamais a cette colonne.
 *
 * LA SUPPRESSION SANS TRACE. Apres le DELETE il n'y a plus rien a recopier : si le journal est
 * ecrit apres, il est vide. On exige l'ordre journal-puis-suppression.
 *
 * L'ETAT INTROUVABLE. Un espace admin qui sait masquer mais ne sait pas lister ce qu'il a
 * masque fait de la suspension un aller sans retour. On exige que `suspended` soit un etat
 * acceptable a la lecture.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-annonces-admin-relance.ts
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  — ${detail}` : ''}`);
  if (!ok) fautes++;
}

const lire = (...bouts: string[]) =>
  readFileSync(resolve(process.cwd(), 'apps', 'api', ...bouts), 'utf8');

const lireMobile = (...bouts: string[]) =>
  readFileSync(resolve(process.cwd(), 'apps', 'mobile', ...bouts), 'utf8');

/* LES COMMENTAIRES SONT RETIRES AVANT TOUTE RECHERCHE, et c'est la precaution qui fait la
 * difference entre eprouver du code et eprouver de la prose. Les fichiers de ce depot
 * expliquent longuement ce qu'ils font : une regle cherchee dans le texte brut serait
 * satisfaite par le commentaire qui la decrit, et resterait verte apres la suppression du code
 * qu'elle decrit. */
function sansCommentaires(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*(\/\/|--).*$/gm, ' ');
}

const JOBS = sansCommentaires(lire('src', 'routes', 'jobs.ts'));
const RELANCE = sansCommentaires(lire('src', 'lib', 'relanceAnnonces.ts'));
const COURRIEL = sansCommentaires(lire('src', 'lib', 'courriel.ts'));
const APP = sansCommentaires(lire('src', 'app.ts'));
const ENV = sansCommentaires(lire('src', 'env.ts'));
const SQL = sansCommentaires(lire('db', 'migrations', '0017_annonces_desactivation_relance.sql'));

/**
 * LA REQUETE DE RECLAMATION, ISOLEE DU RESTE DU FICHIER.
 *
 * ELLE EST ISOLEE PARCE QUE LE CONTRAIRE A LAISSE PASSER UN DEFAUT REEL. Les conditions de la
 * reclamation — annonce active, jamais relancee, pas encore expiree, adresse presente — sont
 * les MEMES que celles du comptage des annonces sans adresse, juste au-dessus. Cherchees dans
 * le fichier entier, elles etaient donc satisfaites par le COMPTAGE, qui n'envoie rien : la
 * mutation qui retirait `expires_at > now()` de la reclamation laissait le verificateur vert,
 * et l'application aurait ecrit a des employeurs dont l'annonce etait deja partie.
 *
 * Une regle cherchee dans tout un fichier ne prouve pas qu'elle s'applique a l'endroit qui
 * compte. Elle prouve seulement que le fichier en parle.
 */
function reclamation(): string {
  const i = RELANCE.indexOf('SET relance_envoyee_at = now()');
  if (i < 0) return '';
  const fin = RELANCE.indexOf('RETURNING', i);
  return RELANCE.slice(i, fin < 0 ? RELANCE.length : fin);
}

/** Le corps d'une route, de son chemin jusqu'a la fermeture du bloc suivant. */
function routeDe(chemin: string): string {
  const i = JOBS.indexOf(`'${chemin}'`);
  if (i < 0) return '';
  const fin = JOBS.indexOf('\n  );', i);
  return JOBS.slice(i, fin < 0 ? JOBS.length : fin);
}

const FORMULAIRE = sansCommentaires(lireMobile('src', 'components', 'PublishJobSheet.tsx'));
const ECRAN_ADMIN = sansCommentaires(lireMobile('app', 'admin.tsx'));

/** Le composant des annonces d'emploi de l'ecran admin, isole du reste du fichier. */
function ecranEmploi(): string {
  const i = ECRAN_ADMIN.indexOf('function JobOffers');
  if (i < 0) return '';
  const fin = ECRAN_ADMIN.indexOf('\ntype Correction', i);
  return ECRAN_ADMIN.slice(i, fin < 0 ? ECRAN_ADMIN.length : fin);
}
const LANGUES = ['fr', 'en', 'ar', 'dz', 'kab'] as const;

/** La route qui CREE une annonce, isolee du reste du fichier. */
function creation(): string {
  const i = JOBS.indexOf("app.post('/jobs'");
  if (i < 0) return '';
  const fin = JOBS.indexOf("app.get('/jobs/mine'", i);
  return JOBS.slice(i, fin < 0 ? JOBS.length : fin);
}

/** La liste publique, celle que lisent les chercheurs d'emploi. */
function listePublique(): string {
  const i = JOBS.indexOf("app.get('/jobs'");
  if (i < 0) return '';
  const fin = JOBS.indexOf("app.post('/jobs'", i);
  return JOBS.slice(i, fin < 0 ? JOBS.length : fin);
}

/* ------------------------------------------------------------------ */
console.log("\nRIEN N'EST VISIBLE TANT QUE LE PAIEMENT N'EST PAS VALIDE");

/* LA PROTECTION CONTRE LES ENREGISTREMENTS GRATUITS — regle nommee par le client le
 * 21 decembre 2026 :
 *
 *   << Rien n'est visible en VIP, ni aucune annonce d'emploi, tant que l'administrateur n'a pas
 *   valide le paiement. C'est la protection contre les enregistrements gratuits, et dans le cas
 *   normal ils seront publies. >>
 *
 * CE QUE CE BLOC GARDE EXISTE DEJA : il ne change rien, il empeche de le defaire. C'est la
 * seule regle du module Emploi dont la violation ne se voit NULLE PART — ni erreur, ni ecran
 * different, ni journal. Une annonce creee << active >> s'afficherait exactement comme une
 * annonce payee ; personne ne remarquerait rien, sinon que plus personne ne paie. Et le jour ou
 * on s'en apercevrait, les annonces gratuites seraient deja en ligne et il faudrait choisir
 * entre les retirer et laisser passer.
 *
 * TROIS FACONS DE LA DEFAIRE SANS LE VOULOIR, et c'est pourquoi il y a trois controles :
 *   — nommer `status` dans l'INSERT (une colonne de plus dans une liste de vingt-trois) ;
 *   — elargir le filtre de la liste publique en ajoutant << ou en attente >> pour depanner un
 *     annonceur presse ;
 *   — retirer `AND status = 'pending'` de la validation, ce qui permettrait de reactiver une
 *     annonce refusee ou expiree sans nouveau paiement. */
verifier(
  "la base cree une annonce EN ATTENTE, et c'est elle qui le decide",
  /status\s+text NOT NULL DEFAULT 'pending'/.test(
    sansCommentaires(lire('db', 'migrations', '0006_job_offers.sql')),
  ),
  'un defaut en base tient meme si une route oublie la colonne',
);
verifier(
  "et la route de creation n'ecrit PAS ce champ",
  creation().length > 0 && !/status/.test(creation().slice(0, creation().indexOf('RETURNING id'))),
  "une colonne de plus dans l'INSERT suffirait a publier sans payer",
);
verifier(
  "la creation ne prononce jamais le mot « active »",
  creation().length > 0 && !/'active'/.test(creation()),
  'ni par une formule particuliere, ni par un renouvellement',
);
verifier(
  "la liste publique ne montre que les annonces actives",
  /WHERE status = 'active'/.test(listePublique()),
  "c'est la seule route que lisent les chercheurs d'emploi",
);
verifier(
  "elle ne montre pas non plus celles qui attendent",
  listePublique().length > 0 && !/'pending'/.test(listePublique()),
  "<< ou en attente >>, ajoute pour depanner un annonceur presse, ouvrirait la porte a tous",
);
verifier(
  "seule la validation publie, et seulement ce qui attend",
  /* `\s+` et non `,\n\s*` : `lire` rend le fichier tel quel, et le depot est en CRLF. */
  /SET status = 'active',\s+activated_by = \$\{req\.admin!\.id\},[\s\S]{0,600}?AND status = 'pending'/.test(
    routeDe('/admin/jobs/:id/activate'),
  ),
  'sans cette condition, une annonce refusee se rallumerait sans nouveau paiement',
);
verifier(
  "la duree payee ne commence qu'a la publication",
  /expires_at = now\(\) \+ \(/.test(routeDe('/admin/jobs/:id/activate')) &&
    !/expires_at/.test(creation()),
  'les jours passes a attendre une validation ne sont pas des jours de visibilite',
);
verifier(
  "l'employeur n'est pas laisse croire que son annonce est en ligne",
  !/onPublished/.test(FORMULAIRE),
  "une annonce qui vient d'etre envoyee n'apparait dans aucune liste : il n'y a rien a rafraichir",
);
/* LA MEME REGLE POUR LE VIP, CHERCHEE DANS LA ROUTE DU VIP. Le client a nomme les deux dans la
 * meme phrase ; les garder dans deux fichiers que rien ne relie, c'est accepter qu'un jour l'un
 * des deux parte seul. */
{
  const VIP = sansCommentaires(lire('src', 'routes', 'abonnementsVip.ts'));
  /* CHERCHER << en_attente_vip >> DANS TOUT LE FICHIER NE PROUVAIT RIEN — vu par mutation.
   *
   * La chaine y figure DEUX fois : la souscription qui la pose, et la validation qui l'exige.
   * Un controle qui se contente de la trouver reste donc vert quand la souscription publie
   * directement — la seconde occurrence suffit a le satisfaire. C'est le meme defaut que celui
   * trouve en tranche 2, et il se reconnait a ceci : un controle qui cherche un motif present
   * a plusieurs endroits ne dit rien de l'endroit qui compte. Les deux moities sont donc
   * ancrees separement, chacune sur SON verbe. */
  verifier(
    'la souscription met la fiche hors de la carte',
    /UPDATE places SET status = 'en_attente_vip', updated_at = now\(\)/.test(VIP),
    'enregistree, payee, mais invisible tant que le versement n a pas ete verifie',
  );
  verifier(
    'et seule la validation la rend visible, pour ce qui attendait',
    /SET is_partner = true, status = 'published'/.test(VIP) &&
      /WHERE id = \$\{placeId\} AND status = 'en_attente_vip'/.test(VIP),
    'la meme phrase du client vaut pour le VIP et pour les annonces',
  );
}

/* ------------------------------------------------------------------ */
console.log("\nLES QUATRE GESTES DE L ADMINISTRATEUR EXISTENT");

verifier('desactiver', routeDe('/admin/jobs/:id/suspend').length > 0);
verifier('remettre en ligne', routeDe('/admin/jobs/:id/restore').length > 0);
verifier('supprimer', /app\.delete<[^>]*>\(\s*'\/admin\/jobs\/:id'/.test(JOBS));
verifier('forcer une passe de relance', routeDe('/admin/jobs/relances').length > 0);

verifier(
  'les quatre passent par requireAdmin',
  ['/admin/jobs/:id/suspend', '/admin/jobs/:id/restore', '/admin/jobs/relances'].every((c) =>
    routeDe(c).includes('app.requireAdmin'),
  ) && /app\.delete<[^>]*>\(\s*'\/admin\/jobs\/:id',\s*\{\s*preHandler:\s*\[app\.requireAdmin\]/.test(JOBS),
  'un seul oubli ouvrirait la suppression a tout appareil',
);

/* ------------------------------------------------------------------ */
console.log("\nLA SUSPENSION MASQUE SANS PROLONGER");

verifier(
  "suspend ne touche pas a l'echeance",
  !routeDe('/admin/jobs/:id/suspend').includes('expires_at ='),
  "l'employeur a paye des jours de calendrier, pas des jours d'affichage",
);
verifier(
  'restore ne touche pas a l echeance',
  !routeDe('/admin/jobs/:id/restore').includes('expires_at ='),
  'remettre en ligne n est pas renouveler',
);
verifier(
  "suspend n'agit que sur une annonce ACTIVE",
  /status\s*=\s*'suspended'[\s\S]*WHERE id = \$\{req\.params\.id\} AND status = 'active'/.test(
    routeDe('/admin/jobs/:id/suspend'),
  ),
  'sans cela, une annonce refusee ou en attente deviendrait suspendue',
);
verifier(
  "restore n'agit que sur une annonce SUSPENDUE",
  routeDe('/admin/jobs/:id/restore').includes("AND status = 'suspended'"),
);
verifier(
  'les deux gestes laissent une trace dans le journal',
  routeDe('/admin/jobs/:id/suspend').includes('moderation_log') &&
    routeDe('/admin/jobs/:id/restore').includes('moderation_log'),
);

/* ------------------------------------------------------------------ */
console.log("\nLA SUPPRESSION GARDE UNE TRACE, ET DANS LE BON ORDRE");

/* ELLE SE TROUVE PAR SON VERBE, ET NON PAR SON CHEMIN. `/admin/jobs/:id` est le prefixe
 * exact de `/admin/jobs/:id/suspend` : chercher le chemin rendrait le corps de la suspension,
 * et ce script aurait valide l'ordre journal-puis-suppression dans une route qui ne supprime
 * rien. Premiere version de ce fichier : quatre lignes rouges, par ce seul detail. */
const iEffacer = JOBS.search(/app\.delete<[^>]*>\(/);
const EFFACER = iEffacer < 0 ? '' : JOBS.slice(iEffacer, JOBS.indexOf('\n  );', iEffacer));
const posJournal = EFFACER.indexOf('INSERT INTO moderation_log');
const posDelete = EFFACER.indexOf('DELETE FROM job_offers');
verifier('le journal est ecrit', posJournal > 0);
verifier('la ligne est bien supprimee', posDelete > 0);
verifier(
  'le journal est ecrit AVANT la suppression',
  posJournal > 0 && posDelete > 0 && posJournal < posDelete,
  "apres le DELETE il n'y a plus rien a recopier",
);
verifier(
  "l'etat d'avant est releve dans le journal",
  /INSERT INTO moderation_log[\s\S]{0,200}before/.test(EFFACER) && EFFACER.includes('avant[0]'),
  'de quoi repondre a un employeur qui reclame son annonce payee',
);

/* ------------------------------------------------------------------ */
console.log("\nLE QUATRIEME ETAT EST LISIBLE DEPUIS L ESPACE ADMIN");

verifier(
  "'suspended' est un etat accepte a la lecture",
  /\['pending', 'active', 'rejected', 'suspended'\]\.includes\(statut\)/.test(JOBS),
  'sinon on masque une annonce sans pouvoir la retrouver',
);
verifier(
  'la liste admin rend la date de suspension et le motif',
  JOBS.includes('suspended_at AS "suspendedAt"') && JOBS.includes('suspended_motif'),
);
verifier(
  'la liste admin rend la date de relance',
  JOBS.includes('relance_envoyee_at AS "relanceEnvoyeeAt"'),
  "l'administrateur doit pouvoir dire si le client a ete prevenu",
);

/* ------------------------------------------------------------------ */
console.log("\nLA RELANCE NE PEUT PAS PARTIR DEUX FOIS");

verifier(
  'la selection EST l ecriture : un seul UPDATE ... RETURNING',
  /UPDATE job_offers\s+SET relance_envoyee_at = now\(\)[\s\S]*RETURNING/.test(RELANCE),
  'selectionner puis marquer laisserait la fenetre du double envoi',
);
verifier(
  "la condition 'jamais relancee' est DANS cette requete",
  /UPDATE job_offers\s+SET relance_envoyee_at = now\(\)[\s\S]*relance_envoyee_at IS NULL[\s\S]*RETURNING/.test(
    RELANCE,
  ),
);
verifier(
  'les lignes sont verrouillees pendant la reclamation',
  reclamation().includes('FOR UPDATE SKIP LOCKED'),
  'deux instances de l API derriere le meme Postgres doubleraient sinon le compte',
);
verifier(
  'la passe est bornee',
  /LIMIT \d+/.test(reclamation()),
  'une passe sans borne tiendrait la connexion SMTP pendant une heure',
);

/* ------------------------------------------------------------------ */
console.log("\nON NE MARQUE JAMAIS COMME PREVENU QUI N A RIEN RECU");

const iConfig = RELANCE.indexOf('courrielConfigure()');
const iUpdate = RELANCE.indexOf('SET relance_envoyee_at = now()');
verifier(
  'le defaut de configuration est constate AVANT toute ecriture',
  iConfig > 0 && iUpdate > 0 && iConfig < iUpdate,
  'marquer sans boite d envoi condamnerait ces annonces au silence definitif',
);
verifier(
  'sans configuration, la passe rend configure: false et zero envoi',
  /return \{ configure: false, envoyes: 0/.test(RELANCE),
);
verifier(
  'un envoi refuse REND la ligne',
  /SET relance_envoyee_at = NULL WHERE id = /.test(RELANCE),
  'le marquage precede l envoi : c est le prix a payer, et il se paie ici',
);
verifier(
  'l envoi leve en cas d echec',
  /throw new Error\([\s\S]*aucun courriel ne peut partir/.test(COURRIEL),
  'un envoi muet serait compte comme reussi',
);
verifier(
  'les annonces sans adresse de courriel sont COMPTEES, pas ignorees',
  /sansAdresse/.test(RELANCE) && /email IS NULL OR email = ''/.test(RELANCE),
  'le courriel de contact est facultatif depuis 2006 : le silence serait trompeur',
);
verifier(
  "on n'ecrit qu'a qui a donne une adresse",
  /AND email IS NOT NULL AND email <> ''/.test(reclamation()),
);

/* ------------------------------------------------------------------ */
console.log("\nLA FENETRE EST CELLE DU CLIENT, ET L EXPIRATION RESTE UNE DATE");

verifier(
  'vingt-quatre heures',
  /FENETRE_RELANCE_H = 24/.test(RELANCE),
  '<< avant le 7e jour de 24 heures >>',
);
verifier(
  'la fenetre se lit comme un intervalle avant l echeance',
  /expires_at <= now\(\) \+ \$\{fenetre\}::interval/.test(reclamation()),
);
verifier(
  'une annonce deja expiree n est pas relancee',
  /expires_at > now\(\)/.test(reclamation()),
  'prevenir apres coup serait pire que se taire',
);
verifier(
  'seules les annonces ACTIVES sont relancees',
  /status = 'active'/.test(reclamation()) && /relance_envoyee_at IS NULL/.test(reclamation()),
  "une annonce suspendue ou refusee n'a pas d'echeance a annoncer",
);
verifier(
  "L EXPIRATION N EST PAS DEVENUE UNE TACHE DE FOND",
  JOBS.includes("AND (expires_at IS NULL OR expires_at > now())") &&
    !/DELETE FROM job_offers\s+WHERE expires_at/.test(RELANCE),
  'elle etait deja juste en 0006 : la relance ne doit pas la remplacer',
);

/* ------------------------------------------------------------------ */
console.log("\nLA PASSE TOURNE TOUTE SEULE, SANS RETENIR LE CONTENEUR");

/* LE MINUTEUR EST PARTAGE DEPUIS LE 21 DECEMBRE. Il appelle `passer()`, qui lance la relance
 * des annonces ET la fin d'annee des abonnements VIP. Les controles qui suivent cherchent donc
 * `passer`, et verifient d'abord que cette fonction appelle bien la relance : sans cela, ils
 * resteraient verts devant un minuteur qui ne relance plus rien. */
verifier(
  'la fonction du minuteur lance bien la relance des annonces',
  /* `\s+` et non `\n\s*` : ce fichier lit app.ts tel quel, et le depot est en CRLF. */
  /const passer = \(\) => \{\s+void passerLesRelances\(app\.log\);/.test(APP),
);
verifier('un minuteur periodique est pose', /setInterval\(passer, PERIODE_PASSE_MS\)/.test(APP));
verifier(
  'il ne retient pas le processus',
  /periodique\.unref\(\)/.test(APP) && /demarrer\.unref\(\)/.test(APP),
  'sans unref, app.close() ne rend jamais la main et chaque redeploiement coute dix secondes',
);
verifier(
  'il est arrete a la fermeture',
  /clearInterval\(periodique\)/.test(APP) && /clearTimeout\(demarrer\)/.test(APP),
);
verifier(
  "il n'existe qu'en production",
  /if \(isProduction\) \{[\s\S]*passer\(\);/.test(APP),
  'tsx watch recree l application a chaque sauvegarde, et chaque exemplaire relancerait',
);
verifier(
  'la premiere passe est differee',
  /setTimeout\([\s\S]*passer\(\);[\s\S]*60_000\)/.test(APP),
  'les migrations peuvent encore tourner a la seconde du demarrage',
);

/* ------------------------------------------------------------------ */
console.log("\nAUCUN IDENTIFIANT DANS LE DEPOT, QUI EST PUBLIC");

verifier(
  'la boite d envoi vient de l environnement',
  /SMTP_URL: urlFacultative/.test(ENV),
);
verifier(
  'elle est FACULTATIVE : sans elle, l API demarre',
  !/SMTP_URL: z\.string\(\)\.url\(\)(?!\.optional)/.test(ENV),
  'la rendre obligatoire ferait tomber la carte le jour ou la boite n existe pas encore',
);
verifier(
  'aucun mot de passe ni serveur en dur dans le module d envoi',
  !/smtp\.(gmail|office365|ovh|yandex)/i.test(COURRIEL) && !/pass:\s*'/.test(COURRIEL),
);
verifier(
  "l'adresse de reponse est distincte de l expediteur",
  /MAIL_REPONDRE_A/.test(ENV) && /replyTo:/.test(COURRIEL),
  'un employeur qui repond a une adresse noreply ne renouvelle rien',
);

/* ------------------------------------------------------------------ */
console.log("\nLA MIGRATION DIT LA MEME CHOSE QUE LE CODE");

verifier(
  "'suspended' entre dans la contrainte d etat",
  /CHECK \(status IN \('pending', 'active', 'rejected', 'suspended'\)\)/.test(SQL),
);
verifier(
  'la suspension est un ETAT, et non un drapeau a cote',
  !/visible\s+boolean/.test(SQL),
  'deux sources de verite pour << cette annonce est-elle servie ? >> divergent toujours',
);
verifier(
  'la relance est une DATE, et non un booleen',
  /relance_envoyee_at timestamptz/.test(SQL) && !/relance_envoyee\s+boolean/.test(SQL),
  'la date repond en plus a la seule question qu on se posera : quand est-elle partie',
);
verifier(
  'un index porte exactement la question de la passe',
  /job_offers_a_relancer_idx[\s\S]*WHERE status = 'active' AND relance_envoyee_at IS NULL/.test(SQL),
  'sans lui la passe relirait la table entiere quatre-vingt-seize fois par jour',
);
verifier(
  'les annonces suspendues sont retrouvables par index',
  /job_offers_suspendues_idx/.test(SQL),
);
verifier(
  'le renouvellement est un nouveau depot, pas une prolongation',
  /renouvelee_de uuid/.test(SQL) && /renouvelleDe: z\.string\(\)\.uuid\(\)\.optional\(\)/.test(JOBS),
);

/* ------------------------------------------------------------------ */
console.log("\nSANS ADRESSE, PAS DE RELANCE : LE FORMULAIRE L EXIGE, L API NON");

verifier(
  'le formulaire refuse une annonce sans adresse de courriel',
  /needEmail/.test(FORMULAIRE) && /test\(email\.trim\(\)\)/.test(FORMULAIRE),
  'une annonce sans adresse ne peut pas etre prevenue, et son auteur ne le sait pas',
);
verifier(
  'le champ est marque obligatoire a l ecran',
  /label="Email"[\s\S]{0,300}obligatoire/.test(FORMULAIRE),
  "refuser un champ qui n'affiche pas qu'il est requis se lit comme une panne",
);
verifier(
  "l'adresse part toujours, sans repli sur undefined",
  /email: email\.trim\(\),/.test(FORMULAIRE) && !/email: email\.trim\(\) \|\| undefined/.test(FORMULAIRE),
);
verifier(
  "L'API, ELLE, RESTE PERMISSIVE",
  /email: z\.string\(\)\.trim\(\)\.email\(\)\.max\(160\)\.optional\(\)/.test(JOBS),
  'exiger le champ cote serveur empecherait de publier depuis la v178, et de relire les anciennes annonces',
);
verifier(
  'le message existe dans les cinq langues',
  LANGUES.every((l) => {
    const j = JSON.parse(lireMobile('src', 'i18n', 'locales', `${l}.json`)) as {
      jobs?: Record<string, string>;
    };
    return typeof j.jobs?.needEmail === 'string' && j.jobs.needEmail.length > 3;
  }),
  'un message absent sort en francais au milieu d un ecran kabyle',
);
verifier(
  "aucune langue ne recopie le francais",
  new Set(
    LANGUES.map(
      (l) =>
        (JSON.parse(lireMobile('src', 'i18n', 'locales', `${l}.json`)) as {
          jobs: Record<string, string>;
        }).jobs.needEmail,
    ),
  ).size === LANGUES.length,
  'une traduction oubliee se voit ici, et nulle part ailleurs',
);

/* ------------------------------------------------------------------ */
console.log("\nL ESPACE ADMIN DE L APPLICATION SAIT MASQUER, REMETTRE ET SUPPRIMER");

verifier(
  'les trois etats ont leur onglet',
  /VUES_JOBS = \['pending', 'active', 'suspended'\] as const/.test(ECRAN_ADMIN),
  "sans l'onglet, une annonce masquee ne se retrouve plus pour etre remise en ligne",
);
verifier(
  'chaque onglet a son libelle et sa liste vide',
  /ETIQUETTE_VUE: Record<VueJobs, string>/.test(ECRAN_ADMIN) &&
    /VIDE_VUE: Record<VueJobs, string>/.test(ECRAN_ADMIN),
  'un etat ajoute sans libelle ne compile plus : c est le typage qui tient la regle',
);
verifier(
  'masquer n est propose que sur une annonce PUBLIEE',
  /o\.status === 'active' \? \([\s\S]{0,400}'suspend'/.test(ecranEmploi()),
);
verifier(
  'remettre en ligne n est propose que sur une annonce MASQUEE',
  /o\.status === 'suspended' \? \([\s\S]{0,400}'restore'/.test(ecranEmploi()),
);
verifier(
  'supprimer passe par une confirmation',
  /Alert\.alert\(t\('admin\.jobsDeleteTitle'\)/.test(ecranEmploi()),
  'la seule action de cet ecran qui ne se defait pas',
);
verifier(
  "le titre de l'annonce est dans la question",
  /t\('admin\.jobsDeleteBody', \{ title: o\.title \}\)/.test(ecranEmploi()),
  'une liste d annonces se ressemble : sans le nom, on en supprime une autre',
);
verifier(
  "supprimer n'est PAS offert sur une annonce en attente",
  /o\.status === 'active' \|\| o\.status === 'suspended' \? \([\s\S]{0,300}supprimer\(o\)/.test(
    ecranEmploi(),
  ),
  '<< Refuser >> dit la meme chose en gardant la ligne et sa trace',
);
verifier(
  "l'annonce qu'on ne peut pas prevenir est signalee",
  /jobsNoEmail/.test(ecranEmploi()) && /!o\.email \?/.test(ecranEmploi()),
  "c'est le seul cas de cet ecran qui demande une action de l'administrateur",
);
verifier(
  'la date de relance COMMANDE son affichage',
  /\) : o\.relanceEnvoyeeAt \? \(/.test(ecranEmploi()) && /jobsWarned/.test(ecranEmploi()),
  /* ON EPROUVE LA CONDITION, ET NON LA PRESENCE DU NOM. Premiere version de cette regle :
   * `/relanceEnvoyeeAt/.test(...)`. Remplacer la condition par `false` la laissait VERTE,
   * parce que le nom survit dans l'appel qui met la date en forme juste en dessous. C'est la
   * deuxieme fois dans ce fichier qu'une regle prouve que le code PARLE d'une chose au lieu de
   * prouver qu'il la FAIT — la premiere etait `expires_at > now()` dans la reclamation. */
  'pour repondre a << mon annonce a disparu sans qu on me previenne >>',
);

const CLES_ADMIN = [
  'jobsSuspended',
  'jobsNoneSuspended',
  'jobsSuspend',
  'jobsRestore',
  'jobsDelete',
  'jobsDeleteTitle',
  'jobsDeleteBody',
  'jobsSuspendedSince',
  'jobsWarned',
  'jobsNoEmail',
];
const admin = (l: string) =>
  (JSON.parse(lireMobile('src', 'i18n', 'locales', `${l}.json`)) as {
    admin: Record<string, string>;
  }).admin;

verifier(
  `les ${CLES_ADMIN.length} libelles existent dans les cinq langues`,
  LANGUES.every((l) => CLES_ADMIN.every((c) => typeof admin(l)[c] === 'string' && admin(l)[c]!.length > 1)),
);
verifier(
  'aucun libelle ne recopie le francais',
  CLES_ADMIN.every((c) => LANGUES.filter((l) => l !== 'fr').every((l) => admin(l)[c] !== admin('fr')[c])),
  'une traduction oubliee sort en francais au milieu d un ecran arabe',
);

/* ------------------------------------------------------------------ */
console.log(
  fautes === 0
    ? '\nTOUT EST VERT — desactiver, supprimer, et prevenir vingt-quatre heures avant.\n'
    : `\n${fautes} POINT(S) A REPRENDRE.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
