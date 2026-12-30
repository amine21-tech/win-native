/**
 * Eprouve la TRANCHE 3 du module « Emploi & VIP » — la file « A valider » et la fin d'annee.
 *
 * CE QUE LE DOCUMENT DEMANDE (sections 5, 6, 7 et 11, decembre 2026) :
 *
 *   << Regle d'or : c'est le serveur qui decide. Le statut "VIP actif" n'est jamais envoye par
 *   l'application. Il est calcule a partir de la table des abonnements : VIP = abonnement
 *   "actif" ET date de fin non depassee. Ainsi, MEME SI LA TACHE DE NUIT TOMBE EN PANNE, une
 *   fiche expiree cesse d'etre VIP automatiquement. >>
 *
 *   << 7 jours avant la fin : rappel. 1 jour avant : deuxieme rappel. Apres la date de fin :
 *   declassement automatique, la fiche reste sur la carte comme adresse normale, les donnees
 *   sont conservees. >>
 *
 *   << Renouvellement : la nouvelle fin = fin actuelle + 1 an (si encore active) ou aujourd'hui
 *   + 1 an (si expiree). L'ancien abonnement est clos a la validation. >>
 *
 *   << Reference de paiement unique : une meme reference ne peut servir qu'une fois. >>
 *
 *   << Ecran administrateur : file "A valider" avec photo, reference de paiement, distance
 *   mesuree, boutons Valider / Refuser (motif). >>
 *
 * CE QUE CE SCRIPT CHERCHE, ET POURQUOI AUCUN DE CES DEFAUTS NE SE VOIT.
 *
 * LE PREMIER EST LE PLUS COUTEUX : un abonnement qui ne finit jamais. Un drapeau pose a la
 * validation reste vrai pour l'eternite ; il faut que quelque chose vienne l'eteindre, et ce
 * quelque chose peut echouer. Une fiche payee un an resterait mise en avant trois ans, et
 * personne ne s'en plaindrait — ni le commercant qui en profite, ni le client qui l'ignore.
 *
 * LE DEUXIEME EST LE PLUS CRUEL : un renouvellement qui fait perdre les jours deja payes, ou
 * pire, un renouvellement IMPOSSIBLE — la tranche 2 refusait toute fiche deja partenaire, donc
 * au douzieme mois le commercant n'avait aucun moyen de rester VIP.
 *
 * LE TROISIEME EST LE PLUS SILENCIEUX : six cent soixante-douze courriels. La passe repasse
 * tous les quarts d'heure ; sans marquage dans la requete elle-meme, elle ecrit a chaque tour.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-fin-annee-vip.ts
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  — ${detail}` : ''}`);
  if (!ok) fautes++;
}

const RACINE = resolve(__dirname, '../../..');
/* CRLF : une ancre multi-lignes ecrite en \n ne trouverait rien, et un controle qui ne lit
 * rien passe au vert sans avoir rien prouve. */
const lire = (chemin: string) => readFileSync(resolve(RACINE, chemin), 'utf8').replace(/\r\n/g, '\n');
const sansCommentaires = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');

const migration = lire('apps/api/db/migrations/0021_vip_fin_annee.sql');
const route = lire('apps/api/src/routes/abonnementsVip.ts');
const places = lire('apps/api/src/routes/places.ts');
const passe = lire('apps/api/src/lib/finAnneeVip.ts');
const app = lire('apps/api/src/app.ts');
const admin = lire('apps/mobile/app/admin.tsx');
const attente = lire('apps/mobile/src/components/VipAttenteSheet.tsx');
const accueil = lire('apps/mobile/app/index.tsx');
const paiement = lire('apps/mobile/src/components/VipPaiementSheet.tsx');

/* Les nombres du document, ecrits ici en toutes lettres : les recopier du code ne prouverait
 * rien, cela les repeterait. */
const SEPT = 7;
const UN = 1;
const VINGT = 20;

/* ------------------------------------------------------------------ 1 */
console.log("\nLA REGLE D'OR : LE VIP EST CALCULE, JAMAIS DECLARE");

verifier(
  'la vue porte la regle, une seule fois',
  /CREATE OR REPLACE VIEW v_adresses_vip_actives AS\s*\n\s*SELECT place_id, fin_le\s*\n\s*FROM abonnements_vip\s*\n\s*WHERE statut = 'actif'\s*\n\s*AND fin_le > CURRENT_DATE;/.test(
    migration,
  ),
);
verifier(
  'la recherche lit la vue, et non le drapeau',
  /const estVip = sql`\(\s*\n\s*EXISTS \(SELECT 1 FROM v_adresses_vip_actives v WHERE v\.place_id = p\.id\)/.test(
    places,
  ),
);
verifier(
  'un partenaire SANS abonnement ne change pas',
  /OR \(p\.is_partner AND NOT EXISTS \(SELECT 1 FROM abonnements_vip a WHERE a\.place_id = p\.id\)\)/.test(
    places,
  ),
  "c'est ce qui permet de poser la regle sans toucher aux fiches d'aujourd'hui",
);
{
  /* LA REGLE DOIT ETRE PARTOUT OU LE DRAPEAU ETAIT. Un seul endroit oublie — l'ordre de la
   * carte, par exemple — et une fiche expiree continue de passer devant les autres. */
  const nu = sansCommentaires(places);
  verifier(
    'le drapeau ne decide plus nulle part dans la recherche',
    !/p\.is_partner DESC/.test(nu) && !/AND p\.is_partner = true/.test(nu),
    'ni dans un tri, ni dans un filtre',
  );
  verifier(
    'la colonne rendue a l application est la regle, pas le drapeau',
    /\$\{estVip\}\s+AS "isPartner"/.test(nu),
    "le telephone recoit un VIP deja calcule : il n'a rien a decider",
  );
  verifier(
    'les deux recherches et le filtre partenaires la lisent',
    (nu.match(/\$\{estVip\}/g) ?? []).length >= 4,
    `${(nu.match(/\$\{estVip\}/g) ?? []).length} emplois`,
  );
}
verifier(
  "l'etat journalise garde le drapeau brut",
  /created_by, is_partner\n\s*FROM places WHERE id = /.test(places),
  "le journal de moderation doit dire ce que la base portait, pas ce qu'on en deduit",
);

/* ------------------------------------------------------------------ 2 */
console.log("\nLE QUATRIEME ETAT, ET LE DECLASSEMENT");

verifier(
  "l'etat « expire » est accepte par la base",
  /CHECK \(statut IN \('en_attente', 'actif', 'refuse', 'expire'\)\)/.test(migration),
);
verifier(
  "l'ancienne contrainte est RETIREE, et non doublee",
  /ALTER TABLE abonnements_vip DROP CONSTRAINT IF EXISTS abonnements_vip_statut_check;/.test(migration),
  'deux contraintes se verifient toutes les deux : la plus ancienne refuserait encore',
);
verifier(
  'la passe ecrit cet etat quand la date est passee',
  /UPDATE abonnements_vip\s*\n\s*SET statut = 'expire'\s*\n\s*WHERE statut = 'actif' AND fin_le <= CURRENT_DATE/.test(
    passe,
  ),
);
verifier(
  'elle eteint le drapeau de la fiche',
  /UPDATE places p\s*\n\s*SET is_partner = false, updated_at = now\(\)/.test(passe),
);
verifier(
  "mais JAMAIS celui d'une fiche qui vient d'etre renouvelee",
  /AND NOT EXISTS \(\s*\n\s*SELECT 1 FROM v_adresses_vip_actives v WHERE v\.place_id = p\.id\s*\n\s*\)/.test(
    passe,
  ),
  'un renouvellement valide le matin serait eteint par la passe du quart d heure suivant',
);
verifier(
  'le declassement ne detruit rien',
  !/DELETE FROM places/.test(passe) && !/deleted_at/.test(passe),
  '<< les donnees (photos, video, coordonnees) sont conservees >>',
);
/* COMPARER DEUX POSITIONS DANS LE FICHIER NE PROUVAIT PAS GRAND-CHOSE — vu par mutation.
 *
 * Ce qui doit etre vrai n'est pas que le declassement soit ECRIT plus haut : c'est qu'il ait
 * DEJA EU LIEU quand la passe s'arrete faute de boite mail. La preuve en est que le retour
 * anticipe sait en rendre le compte : une valeur qu'il ne pourrait pas connaitre si le
 * declassement se trouvait derriere lui. */
verifier(
  "le declassement passe AVANT les courriels dans la passe",
  passe.indexOf("SET statut = 'expire'") < passe.indexOf('courrielConfigure()'),
  "il ne depend d'aucune boite mail pour etre juste",
);
verifier(
  'et le retour anticipe en rend deja le compte',
  /return \{\s+courrielConfigure: false,\s+declasses: nDeclasses,/.test(passe),
  'sans boite mail, les fiches finies sont rangees tout de meme',
);
verifier(
  "l'application connait le quatrieme etat",
  /'en_attente' \| 'actif' \| 'refuse' \| 'expire'/.test(
    lire('apps/mobile/src/vip/useAbonnementVip.ts'),
  ),
  "sans lui, l'ecran afficherait << active >> le lendemain de l'echeance",
);

/* ------------------------------------------------------------------ 3 */
console.log('\nLES DEUX RAPPELS, ET LE DOUBLE ENVOI');

verifier(
  'sept jours, puis un jour',
  new RegExp(`export const RAPPEL_PREMIER_J = ${SEPT};`).test(passe) &&
    new RegExp(`export const RAPPEL_SECOND_J = ${UN};`).test(passe),
  'les deux delais du document, et des constantes modifiables comme il le demande',
);
verifier(
  'la selection EST le marquage',
  /UPDATE abonnements_vip a\s*\n\s*SET \$\{sql\.raw\(colonne\)\} = now\(\)/.test(passe) &&
    /a2\.\$\{sql\.raw\(colonne\)\} IS NULL/.test(passe),
  'sinon la passe du quart d heure ecrit six cent soixante-douze fois',
);
verifier(
  'un envoi refuse REND la ligne',
  /UPDATE abonnements_vip SET \$\{sql\.raw\(colonne\)\} = NULL WHERE id = \$\{ligne\.id\}/.test(passe),
  "le commercant n'a rien recu : il ne doit pas compter pour prevenu",
);
verifier(
  'sans boite configuree, rien n est marque',
  /if \(!courrielConfigure\(\)\) \{[\s\S]{0,900}?return \{\s*\n\s*courrielConfigure: false/.test(passe),
  'les marquer les condamnerait au silence definitif',
);
verifier(
  'les fiches sans adresse sont COMPTEES et remontees',
  /sansAdresse/.test(passe) && /p\.email IS NULL OR p\.email = ''/.test(passe),
  'le client a ecarte le SMS : ces fiches-la ne peuvent etre prevenues par aucun courriel',
);
verifier(
  "aucun fournisseur de SMS n'a ete introduit",
  !/sms|twilio|vonage/i.test(sansCommentaires(passe)),
  '<< on ne va pas utiliser ce service, on va juste garder les emails >> — 21 decembre',
);
verifier(
  'la passe est branchee au minuteur du serveur, a cote de la relance des annonces',
  /passePeriodique\(app, \[\(\) => passerLesRelances\(app\.log\), \(\) => passerFinAnneeVip\(app\.log\)\]/.test(app) &&
    /import \{ passerFinAnneeVip \}/.test(app),
);
verifier(
  'aucune des deux n attend l autre',
  !/await tache\(\)/.test(lire('apps/api/src/lib/passePeriodique.ts')) && /tache\(\)\.catch/.test(lire('apps/api/src/lib/passePeriodique.ts')),
  'une boite SMTP qui bloque sur l une ne bloque pas l autre',
);

/* ------------------------------------------------------------------ 4 */
console.log('\nLE RENOUVELLEMENT NE FAIT PERDRE AUCUN JOUR PAYE');

verifier(
  "il est OUVERT, et c'etait impossible jusqu'ici",
  /AND fin_le > CURRENT_DATE \+ \$\{RAPPEL_PREMIER_J\}/.test(route),
  'la tranche 2 refusait toute fiche deja partenaire : au douzieme mois, aucun moyen de payer',
);
verifier(
  "la fenetre est CELLE DU RAPPEL, et le nombre n'est pas recopie",
  /import \{ RAPPEL_PREMIER_J \} from '\.\.\/lib\/finAnneeVip\.js';/.test(route),
  "un rappel qui invite a faire ce que le serveur refuse est pire que pas de rappel",
);
verifier(
  "un partenaire sans aucun abonnement reste refuse",
  /if \(lieu\.isPartner && abonnementsPasses\.length === 0\)/.test(route),
  "une fiche marquee a la main par l'equipe ne s'abonne pas par cette route",
);
verifier(
  "l'ancien abonnement est clos a la validation",
  /UPDATE abonnements_vip\s*\n\s*SET statut = 'expire'\s*\n\s*WHERE place_id = \$\{placeId\} AND statut = 'actif'/.test(
    route,
  ),
  '<< un seul abonnement actif par adresse >>',
);
verifier(
  'la nouvelle annee part de la fin en cours quand elle est devant nous',
  /const depart =\s*\n\s*finEnCours && new Date\(finEnCours\) > new Date\(\) \? sql`\$\{finEnCours\}::date` : sql`CURRENT_DATE`;/.test(
    route,
  ),
  'sinon renouveler une semaine trop tot coute une semaine',
);
verifier(
  "et la fin se calcule a partir de ce depart",
  /fin_le = \$\{depart\} \+ INTERVAL '1 year'/.test(route),
);
verifier(
  'la demande est verrouillee avant tout cela',
  /FOR UPDATE\s*\n\s*`\)\) as unknown as \{ placeId: string \}\[\];/.test(route),
  'entre la cloture de l ancien et l ouverture du neuf, rien ne doit s intercaler',
);

/* ------------------------------------------------------------------ 5 */
console.log("\nLES DEUX PROTECTIONS DE LA SECTION 6");

verifier(
  'une reference de paiement ne sert qu une fois',
  /CREATE UNIQUE INDEX IF NOT EXISTS ux_abonnements_vip_reference/.test(migration),
  'un reçu BaridiMob se photographie et se transmet',
);
verifier(
  'la comparaison ignore la casse et la ponctuation',
  /lower\(regexp_replace\(reference, '\[\^a-zA-Z0-9\]', '', 'g'\)\)/.test(migration),
  '<< BM 12345 >> et << bm12345 >> sont le meme reçu',
);
verifier(
  'le serveur le dit en une phrase, avec la MEME comparaison',
  /'reference_deja_utilisee'/.test(route) &&
    /lower\(regexp_replace\(reference, '\[\^a-zA-Z0-9\]', '', 'g'\)\)/.test(route),
  "l'index tient, la phrase explique",
);
verifier(
  'une position trop incertaine est refusee',
  new RegExp(`export const PRECISION_GPS_MAX_M = ${VINGT};`).test(route) &&
    /if \(input\.precisionM != null && input\.precisionM > PRECISION_GPS_MAX_M\)/.test(route),
  'huit metres mesures a cinquante metres pres ne sont pas huit metres',
);
verifier(
  'ce refus vient APRES celui des quinze metres',
  route.indexOf("'trop_loin'") < route.indexOf("'gps_imprecis'"),
  "qui est a deux cents metres doit s'entendre dire qu'il est trop loin",
);
verifier(
  'la precision reste facultative',
  /precisionM: z\.number\(\)\.min\(0\)\.max\(10_000\)\.optional\(\)/.test(route),
  'les versions deja installees ne l envoient pas : leur souscription doit passer',
);
verifier(
  "le telephone l'envoie vraiment",
  /precisionM: userFix\?\.accuracyM \?\? null,/.test(
    lire('apps/mobile/src/components/AddPlaceSheet.tsx'),
  ) && /precisionM: demande\.precisionM \?\? undefined,/.test(paiement),
);
verifier(
  'et les deux nouveaux refus ont leur propre phrase',
  /t\('vip\.erreurGpsImprecis'\)/.test(paiement) && /t\('vip\.erreurReferenceDeja'\)/.test(paiement),
  'sortir a l air libre et verifier son reçu sont deux gestes differents',
);

/* ------------------------------------------------------------------ 6 */
console.log("\nL'ECRAN 7 : LA FILE « A VALIDER »");

verifier(
  'la file est montee dans l espace d administration',
  /<SectionSure nom=\{t\('vip\.fileTitre'\)\}>\n\s*<FileVip token=\{token\} colors=\{colors\} \/>/.test(admin),
  'sans elle, les routes de validation existent et personne ne peut les appeler',
);
verifier(
  'elle vient avant les annonces',
  admin.indexOf('<FileVip') < admin.indexOf('<JobOffers'),
  'une demande VIP qui attend laisse une fiche INVISIBLE ; une annonce qui attend, non',
);
verifier(
  'les quatre etats sont consultables',
  /const VUES_VIP = \['en_attente', 'actif', 'refuse', 'expire'\] as const;/.test(admin),
);
verifier(
  'la photo est montree',
  /<Image source=\{\{ uri: a\.photoUrl \}\}/.test(admin) && /"photoUrl"/.test(route),
  "une devanture floue est un motif de refus que seul l'oeil voit",
);
verifier(
  "l'absence de photo est dite, et non masquee",
  /t\('vip\.filePasDePhoto'\)/.test(admin),
);
verifier(
  'le montant GRAVE est affiche, et non le tarif du jour',
  /\{a\.montantDa\} DA/.test(admin),
  'un abonnement souscrit a 5000 DA se verifie contre 5000 DA, meme apres une hausse',
);
verifier(
  'la reference et le moyen de paiement sont la',
  /t\(`jobs\.payment\.\$\{a\.moyenPaiement\}`\)/.test(admin) && /a\.reference \? ` · \$\{a\.reference\}`/.test(admin),
);
verifier(
  'la distance ET la precision sont lues ensemble',
  /t\('vip\.fileDistance', \{ m: Math\.round\(a\.distanceM\) \}\)/.test(admin) &&
    /t\('vip\.filePrecision', \{ m: Math\.round\(a\.precisionM\) \}\)/.test(admin),
);
verifier(
  'le refus demande un motif, dans la ligne',
  /refusOuvert === a\.id \? \(/.test(admin) && /t\('vip\.fileMotifPlaceholder'\)/.test(admin),
  "`Alert.prompt` n'existe pas sur Android, et un refus muet n'apprend rien au commercant",
);
verifier(
  'les deux boutons appellent les routes du serveur',
  /api\(`\/admin\/vip\/abonnements\/\$\{id\}\/\$\{action\}`/.test(admin),
);
verifier(
  "une fiche active sans adresse de courriel est signalee a l'administrateur",
  /t\('vip\.fileSansCourriel'\)/.test(admin),
  "c'est la seule facon de savoir qui ne recevra aucun rappel",
);

/* ------------------------------------------------------------------ 7 */
console.log("\nLE RAPPEL DANS L'APPLICATION, QUI NE DEPEND D'AUCUN FOURNISSEUR");

verifier(
  'la carte doree mene au dossier quand il en existe un',
  /if \(monAbonnement && monAbonnement\.statut !== 'refuse'\) setVipAttenteOpen\(true\);/.test(accueil),
  "un commercant deja VIP ne doit pas retomber sur << 5000 DA par an, voici les avantages >>",
);
verifier(
  'apres un refus, il revient a la presentation',
  /else setVipOpen\(true\);/.test(accueil),
  'la souscription est a refaire, et c est par la qu elle commence',
);
verifier(
  'le compte a rebours emploie le MEME nombre que le serveur',
  new RegExp(`export const RENOUVELLEMENT_OUVERT_J = ${SEPT};`).test(attente),
);
verifier(
  'il ne parait que dans la derniere semaine',
  /const bientotFini = actif && jours != null && jours <= RENOUVELLEMENT_OUVERT_J;/.test(attente),
  'plus tot, il inquieterait sans qu il y ait rien a faire',
);
verifier(
  'le bouton de renouvellement part de la position du moment',
  /lat: position\.lat,\n\s*lon: position\.lon,\n\s*precisionM: currentAccuracyM\(\),/.test(accueil),
);
verifier(
  "sans position, l'ecran explique au lieu de promettre",
  /t\('vip\.renouvelerSurPlace'\)/.test(attente),
  'un bouton qui echouerait a coup sur est pire que son absence',
);
verifier(
  "l'etat « terminee » est dit lui aussi",
  /t\('vip\.rappelExpire'\)/.test(attente),
);

/* ------------------------------------------------------------------ 8 */
console.log('\nLES CINQ LANGUES');

type Dico = Record<string, Record<string, unknown>>;
const LANGUES = ['fr', 'en', 'ar', 'dz', 'kab'] as const;
const CLEFS = [
  'fileTitre', 'fileAide', 'fileVide', 'filePasDePhoto', 'fileSansReference',
  'fileDistance', 'fileDistanceInconnue', 'filePrecision', 'fileActifJusqu',
  'fileSansCourriel', 'fileMotifPlaceholder', 'fileValider', 'fileRefuser',
  'rappelJours', 'rappelDemain', 'rappelExpire', 'rappelDetail',
  'renouveler', 'renouvelerSurPlace', 'erreurGpsImprecis', 'erreurReferenceDeja',
] as const;

for (const langue of LANGUES) {
  const dico = JSON.parse(lire(`apps/mobile/src/i18n/locales/${langue}.json`)) as Dico;
  const vip = (dico.vip ?? {}) as Record<string, unknown>;
  const manque = CLEFS.filter((c) => typeof vip[c] !== 'string' || !vip[c]);
  verifier(`${langue} : les libelles de la tranche 3`, manque.length === 0, manque.join(', '));

  const vues = (vip.vue ?? {}) as Record<string, string>;
  const sources = (vip.source ?? {}) as Record<string, string>;
  verifier(
    `${langue} : les quatre onglets et les deux provenances`,
    ['en_attente', 'actif', 'refuse', 'expire'].every((v) => !!vues[v]) &&
      ['salarie', 'admin'].every((s) => !!sources[s]),
  );
  verifier(
    `${langue} : le compte a rebours porte le nombre de jours`,
    String(vip.rappelJours ?? '').includes('{{jours}}'),
    String(vip.rappelJours ?? '(absent)'),
  );
}

/* ------------------------------------------------------------------ */
console.log(
  fautes === 0
    ? "\nUn abonnement WIN VIP finit tout seul, previent avant de finir, et se renouvele sans\n"
      + 'perdre un jour paye.\n'
    : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
