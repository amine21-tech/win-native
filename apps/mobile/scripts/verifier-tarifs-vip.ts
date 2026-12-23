/**
 * Eprouve la TRANCHE 1 du module « Emploi & VIP » — document client de decembre 2026.
 *
 * CE QUE LE DOCUMENT DEMANDE, et que ce script tient pour la loi :
 *
 *   Point 10 — << Un ecran Tarifs dans l'espace d'administration : annonce d'emploi a la
 *   semaine, annonce d'emploi au mois, adresse VIP a l'annee. Le serveur lit toujours le montant
 *   dans ces reglages : l'application ne l'envoie jamais, donc personne ne peut payer moins.
 *   L'application lit les tarifs au serveur (ecrans 2, 3, 5) : plus aucun prix ecrit en dur dans
 *   le code. Le nouveau montant s'applique aux nouvelles souscriptions ; les abonnements et
 *   annonces deja payes gardent leur prix. >>
 *
 *   Ecran 1 — << Le bouton « Emploi » de l'accueil devient « Emploi ★ VIP » (meme style, meme
 *   icone). >>
 *
 *   Ecran 2 — << Deux cartes en haut (Emploi vert, VIP dore), puis les annonces d'emploi
 *   visibles en dessous, avec « Publier une offre ». >>
 *
 *   Ecran 3 — << Bandeau dore degrade, prix a l'annee lu dans les tarifs, avantages, trois
 *   etapes, rappel de la regle des 15 m. >>
 *
 * POURQUOI CE SCRIPT, ET CE QU'IL CHERCHE VRAIMENT.
 *
 * Le defaut que l'on craint ici n'est pas une erreur de calcul : c'est un prix qui vient du
 * mauvais endroit. Un montant envoye par le telephone est un montant que le telephone peut
 * changer — il suffit d'un appareil modifie pour publier une annonce a un dinar. Et un montant
 * ecrit dans l'application installee est un montant qu'on ne peut plus corriger : le jour ou le
 * fondateur passe l'annee a six mille, les telephones qui n'ont pas mis a jour continuent
 * d'annoncer cinq mille, et l'employeur de bonne foi verse l'ancien.
 *
 * Aucun de ces deux defauts ne provoque d'erreur, ne plante un ecran, ni n'apparait dans un
 * typecheck. C'est pour cela qu'ils sont ecrits ici.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-tarifs-vip.ts
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/* LE FICHIER, ET NON L'INDEX DU CODE PARTAGE. Passer par `../src/shared` entraine schemas.ts,
 * qui demande `zod` : sur le poste il est installe, et le controle etait vert. Dans le build, il
 * tourne AVANT l'installation des dependances — et il est tombe sur << Cannot find module 'zod'
 * >>, bloquant la compilation du 20 decembre. L'etape a fait exactement ce qu'on lui demande ;
 * c'est l'import qui etait trop large. */
import {
  CLES_TARIFS,
  TARIFS_DE_DEPART,
  montantValide,
  tarifAnnonce,
} from '../src/shared/tarifs';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  — ${detail}` : ''}`);
  if (!ok) fautes++;
}

const RACINE = resolve(__dirname, '../../..');
/* LES FICHIERS DU DEPOT SONT EN CRLF, et c'est un piege a verificateurs : une ancre ecrite
 * avec des \n ne trouve rien dans un fichier en \r\n, le controle passe au vert sans rien avoir
 * lu, et l'on croit avoir prouve une regle qu'on n'a jamais regardee. On normalise donc avant
 * de chercher — la regle vaut pour le texte, pas pour la facon dont l'editeur finit ses lignes. */
const lire = (chemin: string) =>
  readFileSync(resolve(RACINE, chemin), 'utf8').replace(/\r\n/g, '\n');

/** Le code seul, commentaires retires : un chiffre cite dans une note n'est pas un prix ecrit en dur. */
const sansCommentaires = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const migration = lire('apps/api/db/migrations/0019_tarifs.sql');
const routeTarifs = lire('apps/api/src/routes/tarifs.ts');
const routeJobs = lire('apps/api/src/routes/jobs.ts');
const app = lire('apps/api/src/app.ts');
const partage = lire('packages/shared/src/tarifs.ts');
const hook = lire('apps/mobile/src/tarifs/useTarifs.ts');
const cartes = lire('apps/mobile/src/components/CartesEmploiVip.tsx');
const vip = lire('apps/mobile/src/components/VipPresentationSheet.tsx');
const jobsSheet = lire('apps/mobile/src/components/JobsSheet.tsx');
const publier = lire('apps/mobile/src/components/PublishJobSheet.tsx');
const chips = lire('apps/mobile/src/components/CategoryChips.tsx');
const accueil = lire('apps/mobile/app/index.tsx');
const admin = lire('apps/mobile/app/admin.tsx');

/* ------------------------------------------------------------------ 1 */
console.log('\nLES TROIS MONTANTS DU DOCUMENT, EN TOUTES LETTRES');

/* Les nombres du document s'ecrivent ici en toutes lettres : un script qui recopie le chiffre
 * du code ne prouve rien, il le repete. */
const MILLE = 1000;
const DEUX_MILLE = 2000;
const CINQ_MILLE = 5000;

verifier(
  "l'annonce a la semaine vaut mille dinars",
  TARIFS_DE_DEPART.emploi_semaine === MILLE,
  `${TARIFS_DE_DEPART.emploi_semaine} DA`,
);
verifier(
  "l'annonce au mois vaut deux mille dinars",
  TARIFS_DE_DEPART.emploi_mois === DEUX_MILLE,
  `${TARIFS_DE_DEPART.emploi_mois} DA`,
);
verifier(
  "l'adresse VIP vaut cinq mille dinars par an",
  TARIFS_DE_DEPART.vip_annee === CINQ_MILLE,
  `${TARIFS_DE_DEPART.vip_annee} DA`,
);
verifier(
  'les trois clefs, et seulement elles',
  CLES_TARIFS.length === 3 &&
    CLES_TARIFS.includes('emploi_semaine') &&
    CLES_TARIFS.includes('emploi_mois') &&
    CLES_TARIFS.includes('vip_annee'),
  CLES_TARIFS.join(', '),
);

/* ------------------------------------------------------------------ 2 */
console.log('\nLA BASE POSE LES MEMES TROIS MONTANTS, ET REFUSE LE RESTE');

verifier(
  'la table tarifs est creee',
  /CREATE TABLE IF NOT EXISTS tarifs\b/.test(migration),
);
verifier(
  'elle ne connait que les trois clefs',
  CLES_TARIFS.every((cle) => new RegExp(`'${cle}'`).test(migration)) &&
    /CHECK \(cle IN \(/.test(migration),
);
verifier(
  'elle refuse un montant nul ou negatif',
  /montant_da\s+integer NOT NULL CHECK \(montant_da > 0\)/.test(migration),
);
for (const [cle, montant] of [
  ['emploi_semaine', MILLE],
  ['emploi_mois', DEUX_MILLE],
  ['vip_annee', CINQ_MILLE],
] as const) {
  verifier(
    `la ligne ${cle} part a ${montant}`,
    new RegExp(`\\('${cle}',\\s*${montant}\\)`).test(migration),
  );
}
verifier(
  "une ligne deja presente n'est pas ecrasee par la migration",
  /ON CONFLICT \(cle\) DO NOTHING/.test(migration),
  'un prix choisi par l administrateur survit a un redeploiement',
);
verifier(
  "l'annonce porte desormais le montant paye",
  /ALTER TABLE job_offers\s+ADD COLUMN IF NOT EXISTS montant_da integer/.test(migration),
);
verifier("l'historique des changements existe", /CREATE TABLE IF NOT EXISTS tarifs_historique/.test(migration));

/* ------------------------------------------------------------------ 3 */
console.log('\nLA DUREE MENE AU MONTANT PAR UNE SEULE ROUTE — on appelle la vraie fonction');

const tarifsEssai = { emploi_semaine: 1234, emploi_mois: 5678, vip_annee: 9012 };
verifier(
  'la semaine rend le tarif de la semaine',
  tarifAnnonce(tarifsEssai, 'semaine') === 1234,
  String(tarifAnnonce(tarifsEssai, 'semaine')),
);
verifier(
  'le mois rend le tarif du mois',
  tarifAnnonce(tarifsEssai, 'mois') === 5678,
  String(tarifAnnonce(tarifsEssai, 'mois')),
);
verifier(
  'la duree ne lit jamais le tarif VIP',
  tarifAnnonce(tarifsEssai, 'semaine') !== 9012 && tarifAnnonce(tarifsEssai, 'mois') !== 9012,
);
verifier(
  'un montant acceptable est un entier positif',
  montantValide(1) && montantValide(5000) && !montantValide(0) && !montantValide(-5) && !montantValide(10.5),
);
verifier(
  'un million de dinars est le plafond',
  montantValide(1_000_000) && !montantValide(1_000_001),
  'une faute de frappe a sept chiffres ne part pas en base',
);

/* ------------------------------------------------------------------ 4 */
console.log("\nLE PRIX EST DECIDE PAR LE SERVEUR — l'application ne l'envoie jamais");

verifier(
  'la route des annonces lit les tarifs en base',
  /import \{ lireTarifs, tarifAnnonce \} from '\.\/tarifs\.js';/.test(routeJobs) &&
    /const tarifs = await lireTarifs\(\);/.test(routeJobs),
);
verifier(
  'le montant est calcule avant l insertion',
  /const montantDa =\s*\n\s*input\.formule === 'standard'\s*\n\s*\? tarifAnnonce\(tarifs, input\.duree\)/.test(
    routeJobs,
  ),
);
verifier(
  'il est grave dans la ligne de l annonce',
  /montant_da\n\s*\) VALUES \(/.test(routeJobs) && /\$\{montantDa\}\n\s*\)\n\s*RETURNING id/.test(routeJobs),
);
verifier(
  'le prix rendu a l employeur est celui qui vient d etre grave',
  /priceDa: montantDa,/.test(routeJobs),
);
verifier(
  "le formulaire n'a aucun champ de prix a envoyer",
  !/price|montant|prix/i.test(routeJobs.slice(routeJobs.indexOf('const creationInput'), routeJobs.indexOf('app.post'))),
  'aucun champ de montant dans le schema d entree',
);

/* ------------------------------------------------------------------ 5 */
console.log("\nSEUL L'ADMINISTRATEUR CHANGE UN PRIX, ET LE CHANGEMENT LAISSE UNE TRACE");

verifier(
  'la lecture est publique',
  /app\.get\('\/tarifs'/.test(routeTarifs) && !/app\.get\('\/tarifs',\s*\{\s*preHandler/.test(routeTarifs),
  'la page VIP doit pouvoir afficher le prix sans compte',
);
verifier(
  "l'ecriture exige l'administrateur",
  /app\.put\(\s*'\/admin\/tarifs',\s*\{ preHandler: \[app\.requireAdmin\] \}/.test(routeTarifs),
);
verifier(
  'elle verrouille la ligne pendant la modification',
  /WHERE cle = \$\{cle\} FOR UPDATE/.test(routeTarifs),
  'deux administrateurs ne peuvent pas ecrire en meme temps',
);
verifier('chaque changement entre dans l historique', /INSERT INTO tarifs_historique/.test(routeTarifs));
verifier(
  "un montant inchange n'ecrit pas de ligne d'historique",
  /if \(ancien === montant\) continue;/.test(routeTarifs),
  "sinon l'historique se remplit de non-evenements",
);
verifier(
  "l'historique se relit",
  /app\.get\(\s*'\/admin\/tarifs\/historique'/.test(routeTarifs),
);
verifier('les routes sont montees', /await app\.register\(tarifRoutes\)/.test(app));

/* ------------------------------------------------------------------ 6 */
console.log('\nAUCUN PRIX N EST ECRIT EN DUR DANS LES ECRANS');

verifier(
  "l'ecran VIP affiche le montant lu au serveur",
  /t\('vip\.prix', \{ montant: tarifs\.vip_annee \}\)/.test(vip),
);
verifier(
  "aucun 5000 ecrit a la main dans l'ecran VIP",
  !/5\s?000/.test(sansCommentaires(vip)),
  'hors commentaires : le document peut etre cite, le code ne peut pas chiffrer',
);
verifier(
  "le formulaire de publication lit les tarifs du serveur pour la formule standard",
  /const \{ tarifs \} = useTarifs\(\);/.test(publier) &&
    /f === 'standard' \? \(d === 'semaine' \? tarifs\.emploi_semaine : tarifs\.emploi_mois\)/.test(publier),
);
verifier(
  'il ne reste plus aucun appel direct a prixEmploi pour afficher un montant',
  !/\{prixEmploi\(/.test(publier) && !/prix: prixEmploi\(/.test(publier),
);
verifier(
  'les trois montants du document ne sont plus ecrits dans le hook',
  !/1000|2000|5000/.test(hook),
  'ils viennent du code partage, qui les tient une seule fois',
);
verifier(
  'le hook interroge bien la route publique',
  /queryFn: \(\) => api<Tarifs>\('\/tarifs'\)/.test(hook),
);

/* ------------------------------------------------------------------ 7 */
console.log('\nLE MONTANT PAYE SURVIT A UNE HAUSSE DE TARIF');

verifier(
  'la liste admin affiche le montant grave avant le tarif de la formule',
  /o\.montantDa \?\? prixEmploi\(o\.formule, o\.duree\)/.test(admin),
  "une annonce payee mille dinars continue de dire mille",
);
verifier(
  'le serveur renvoie ce montant dans ses listes',
  (routeJobs.match(/montant_da AS "montantDa"/g) ?? []).length >= 2,
  'mes annonces et la file admin',
);
verifier(
  "l'ecran des tarifs le dit a l'administrateur",
  /t\('tarifs\.note'\)/.test(admin),
);

/* ------------------------------------------------------------------ 8 */
console.log('\nLES ECRANS DEMANDES SONT MONTES, ET A LEUR PLACE');

/* « SOUS » EST DEVENU « A COTE » LE 23 DECEMBRE, et le controle suit la maquette, pas son
 * ancienne formulation : la mention VIP etait une deuxieme ligne sous le mot ; elle est
 * maintenant une pastille a la suite, sur le meme rang. Ce qui ne change pas, et qui est tout
 * l'objet de ce controle, c'est que le bouton porte les DEUX — le nom de la rubrique et sa
 * marque. */
verifier(
  "le bouton d'accueil porte « ★ VIP » a cote de « Emploi »",
  /t\('jobs\.shortTitle'\)/.test(chips) && /<BadgeVip/.test(chips),
);
/* LE BOUTON ANNONCE LE TITRE DE LA PAGE QU'IL OUVRE — demande du 22 decembre 2026.
 *
 * La page s'appelle « Emploi & VIP » depuis l'origine du module ; le bouton de l'accueil, lui,
 * disait « Emploi ★ VIP ». Deux noms pour une seule rubrique, a un doigt d'ecart.
 *
 * LA CONJONCTION ET LA PASTILLE SE SONT SEPAREES LE 23 DECEMBRE : le document « Trois points »
 * fait du « ★ VIP » un BADGE a degrade, et non plus la suite d'une phrase. Ce qui restait a
 * garder ici est le lien entre les deux ecrans — le bouton nomme la page. Le detail de la
 * pastille, ses couleurs et ses marges sont eprouves par verifier-badge-vip-barre.ts, qui
 * porte le point 2. */
verifier(
  "le bouton pose la conjonction puis la pastille",
  /\{t\('jobs\.vipEt'\)\}/.test(chips) && /<BadgeVip/.test(chips),
);
verifier(
  'les deux cartes sont en tete du module Emploi',
  /<CartesEmploiVip onVip=\{onVip\} \/>/.test(jobsSheet),
);
verifier(
  "elles ne s'affichent pas dans « Mes annonces »",
  /\{!mesAnnonces && onVip \? <CartesEmploiVip/.test(jobsSheet),
);
verifier(
  'la carte doree est le seul bouton des deux',
  /<Pressable\n\s*onPress=\{onVip\}/.test(cartes) && (cartes.match(/<Pressable/g) ?? []).length === 1,
  "la carte Emploi n'est pas un bouton : on y est deja",
);
/* DEPUIS LE 21 DECEMBRE, LA CARTE DOREE A DEUX DESTINATIONS, et c'est voulu : la presentation
 * pour qui n'a rien souscrit, son propre dossier pour qui a deja paye. Ce controle garde les
 * deux moities — la page Emploi se ferme, et la fleche de retour y ramene. */
verifier(
  "l'ecran VIP s'ouvre depuis la page Emploi et y revient",
  /onVip=\{\(\) => \{\n\s*setJobsOpen\(false\);/.test(accueil) &&
    /else setVipOpen\(true\);/.test(accueil) &&
    /setVipOpen\(false\);\n\s*setJobsOpen\(true\);/.test(accueil),
);
verifier(
  'le bandeau dore va du brun a l or clair, comme le document',
  /colors=\{\[colors\.gold700, colors\.gold500, colors\.gold300\]\}/.test(vip),
);
verifier(
  'la regle des quinze metres est annoncee avant l enregistrement',
  /t\('vip\.regle15m'\)/.test(vip),
);
/* CE CONTROLE A CHANGE DE REGLE AVEC LA TRANCHE 2, et il faut le dire.
 *
 * En v192, le bouton « Commencer l'enregistrement » etait GRISE : le parcours qu'il devait
 * ouvrir — position en direct, quinze metres, paiement, attente — n'existait pas encore, et un
 * bouton actif qui ne mene nulle part se signale au client comme une panne. Le controle exigeait
 * donc qu'il ne promette rien.
 *
 * En v193 le parcours existe. La regle devient l'inverse : le bouton doit MENER quelque part, et
 * la feuille garde son etat grise pour le seul cas ou on la monterait sans le parcours. C'est la
 * tranche 2 qui a rendu ce controle rouge, et c'est normal : il gardait une promesse qui a ete
 * tenue. Le detail du parcours est eprouve par verifier-abonnement-vip.ts. */
verifier(
  "le bouton d'enregistrement mene au formulaire sur place",
  /onPress=\{onCommencer\}/.test(vip),
);
verifier(
  'et il reste grise si le parcours ne lui est pas fourni',
  /t\('vip\.bientot'\)/.test(vip) && /\{onCommencer \? \(/.test(vip),
  'une feuille montee sans parcours ne doit rien promettre',
);
verifier(
  "l'ecran des tarifs est dans l'espace d'administration",
  /<PanneauTarifs token=\{token\} colors=\{colors\} \/>/.test(admin),
);
verifier(
  'il refuse un montant qui n est pas un entier positif',
  /const bon = \(n: number\) => Number\.isInteger\(n\) && n > 0;/.test(admin),
);
verifier(
  'son bouton ne s active que si un montant a change',
  /disabled=\{busy \|\| !modifie\}/.test(admin),
);

/* ------------------------------------------------------------------ 9 */
console.log('\nLES CINQ LANGUES DISENT TOUT');

type Dictionnaire = Record<string, Record<string, string>>;
const LANGUES = ['fr', 'en', 'ar', 'dz', 'kab'] as const;
const CLEFS_VIP = [
  'titre',
  'sousTitre',
  'prix',
  'parAn',
  'avantage1',
  'avantage2',
  'avantage3',
  'avantage4',
  'commentCaMarche',
  'etape1',
  'etape2',
  'etape3',
  'regle15m',
  'commencer',
  'bientot',
] as const;
const CLEFS_TARIFS = [
  'titre',
  'sousTitre',
  'annonces',
  'semaine',
  'mois',
  'annonceStandard',
  'adresseVip',
  'annee',
  'ficheVip',
  'note',
  'enregistrer',
  'enregistre',
  'invalide',
] as const;
const CLEFS_CARTES = ['carteEmploiTitre', 'carteEmploiSous', 'carteVipTitre', 'carteVipSous'] as const;

for (const langue of LANGUES) {
  const dico = JSON.parse(lire(`apps/mobile/src/i18n/locales/${langue}.json`)) as Dictionnaire;
  const manque = [
    ...CLEFS_VIP.filter((c) => !dico.vip?.[c]),
    ...CLEFS_TARIFS.filter((c) => !dico.tarifs?.[c]),
    ...CLEFS_CARTES.filter((c) => !dico.emploiVip?.[c]),
    ...(dico.jobs?.vipChip ? [] : ['jobs.vipChip']),
  ];
  verifier(`${langue} : les libelles du module`, manque.length === 0, manque.join(', '));
  verifier(
    `${langue} : le prix s'ecrit avec le montant du serveur`,
    (dico.vip?.prix ?? '').includes('{{montant}}'),
    dico.vip?.prix ?? '(absent)',
  );
  verifier(
    `${langue} : aucun montant fige dans les libelles`,
    !/\b1000\b|\b2000\b|\b5000\b/.test(JSON.stringify(dico.vip ?? {})),
  );
}

/* ------------------------------------------------------------------ */
console.log(
  fautes === 0
    ? '\nLa tranche 1 du module Emploi & VIP tient : les prix viennent du serveur, et seul'
      + " l'administrateur les change.\n"
    : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
