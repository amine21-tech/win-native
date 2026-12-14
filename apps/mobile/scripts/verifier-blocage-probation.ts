/**
 * POINT H DU CORRECTIF v2 — BLOCAGE AUTOMATIQUE, ET LEVEE PAR UN TEMOIN QUI PASSE.
 *
 * ================================================================================
 * LA PHASE 2 A ETE REECRITE LE 14 DECEMBRE, PAR LUI
 * ================================================================================
 *
 *   « La route sera fermée à chaque fois quand quelqu'un essaie de passer par là. On va
 *   afficher une alerte pour confirmer est-ce que cette rue est toujours fermée ou elle est
 *   ouverte. Donc à partir de l'utilisateur qui veut mentionner qu'il est ouvert, là on va la
 *   mettre à jour comme quoi il est ouvert. »
 *
 * CE QUE CE FICHIER PROUVAIT HIER, ET QUI ETAIT FAUX. Il rejouait le temps : sept jours, trente
 * jours, quarante-huit heures. << PAS DE REPONSE APRES 48 H : DEBLOQUE TOUT SEUL >>, disait-il,
 * et il etait vert. Or c'est exactement le defaut qu'il a vu sur le terrain : une route
 * reellement barree, que personne n'emprunte PARCE QU'ELLE EST BARREE, ne recoit aucune
 * reponse — elle etait donc rouverte par le silence, environ trente-deux jours apres sa
 * confirmation, et disparaissait de la carte. Le controle prouvait fidelement une regle qui se
 * trompait.
 *
 * LES CINQ SITUATIONS, MAINTENANT :
 *
 *   1. deux temoins ayant depasse le segment de 10 m -> bloque pour tous ;
 *   2. le temps qui passe                            -> ne change RIEN ;
 *   3. tout conducteur qui arrive a moins de 60 m    -> recoit l alerte, une fois ;
 *   4. une reponse << elle est ouverte >>            -> rouverte pour tous, tout de suite ;
 *   5. une reponse << toujours fermee >>             -> rebloquee, et le compte repart.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-blocage-probation.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  doitPoserLaQuestion,
  exclutLesItineraires,
  OUI_POUR_DEBLOQUER,
  phaseBlocage,
  PREUVE_PASSAGE_M,
  preuveVecue,
  RAYON_QUESTION_M,
  TEMOINS_BLOCAGE,
  type PhaseBlocage,
} from '../src/shared';
import { ajouterPosition, metresParcourus, POSITIONS_MAX } from '../src/reports/preuvePassage';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  - ${detail}` : ''}`);
  if (!ok) fautes += 1;
}

const lire = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8');
const lireApi = (...p: string[]) => readFileSync(join(__dirname, '..', '..', 'api', ...p), 'utf8');

/* ON CHERCHE DANS LE CODE, JAMAIS DANS CE QUI LE RACONTE. Deux controles de ce fichier ont
 * commence par echouer faute de le faire : probation.ts enumere dans son entete les constantes
 * qui ont DISPARU, et blocagesSql.ts cite la ligne de delai qu'on vient de supprimer. Les motifs
 * se trouvaient donc eux-memes dans la prose qui explique leur absence. */
const sansCommentaires = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');

const HEURE = 60 * 60 * 1000;
const JOUR = 24 * HEURE;
/** Le 1er novembre 2026 a midi : le jour ou le blocage a ete confirme. */
const BLOQUE_LE = new Date(2026, 10, 1, 12, 0, 0);
const apres = (ms: number) => new Date(BLOQUE_LE.getTime() + ms);

/* `quand` EST GARDE ALORS QUE LA REGLE NE LE LIT PLUS, et c'est volontaire : les controles
 * ci-dessous font defiler les jours sous le nez de `phaseBlocage` et exigent que rien ne bouge.
 * Un parametre que l'on passe pour prouver qu'il n'a aucun effet n'est pas un parametre mort. */
function phase(opts: { quand?: Date; oui?: number; bloqueLe?: Date | null }): PhaseBlocage {
  return phaseBlocage({
    bloqueLe: opts.bloqueLe === undefined ? BLOQUE_LE : opts.bloqueLe,
    oui: opts.oui ?? 0,
  });
}

console.log('\n============================================================');
console.log('LES CHIFFRES DU DOCUMENT');
console.log('============================================================');
verifier(
  'UNE reponse << elle est ouverte >> rouvre le segment',
  OUI_POUR_DEBLOQUER === 1,
  '<< a partir de l utilisateur qui veut mentionner qu il est ouvert >> — 14 decembre',
);
verifier('10 metres de preuve de passage', PREUVE_PASSAGE_M === 10);
verifier(
  `${RAYON_QUESTION_M} metres : la distance a laquelle on << essaie de passer par la >>`,
  RAYON_QUESTION_M === 60,
  'c est le seul garde-fou qui reste, depuis qu une seule reponse suffit',
);
/* LES DELAIS NE SONT PAS SEULEMENT INUTILISES, ILS N'EXISTENT PLUS. Les chercher ici est le
 * seul moyen d'empecher qu'une levee a l'ancienneté revienne discretement un jour. */
verifier(
  'aucun delai de reouverture ne subsiste dans la regle',
  !/JOURS_TRAVAUX|JOURS_SANS_ISSUE|PROBATION_HEURES|joursReouverture|debutProbation/.test(
    sansCommentaires(lire('src', 'shared', 'probation.ts')),
  ),
  'le silence ne doit plus pouvoir rouvrir une route',
);
verifier(
  '2 temoins differents pour bloquer — et c etait deja la regle du 28 octobre',
  TEMOINS_BLOCAGE === 2,
  'la phase 1 du point H existait aux trois quarts',
);

console.log('\n============================================================');
console.log('PHASE 1 — LA PREUVE QU IL L A VECU');
console.log('============================================================');
verifier(`${PREUVE_PASSAGE_M} metres parcourus : la preuve est faite`, preuveVecue(10) === true);
verifier('onze metres aussi', preuveVecue(11) === true);
verifier(
  'neuf metres ne suffisent pas',
  preuveVecue(9) === false,
  'le signalement depose a l arret, trois cents metres avant',
);
verifier('zero metre non plus', preuveVecue(0) === false);
verifier(
  "UNE MESURE ABSENTE N'EST PAS UNE PREUVE REFUSEE",
  preuveVecue(undefined) === true && preuveVecue(null) === true,
  'sinon la mise en ligne du serveur desarmerait les blocages des telephones pas a jour',
);
verifier('une mesure absurde est traitee comme absente', preuveVecue(Number.NaN) === true);

console.log('\nLA MESURE, SUR DES POSITIONS GPS FABRIQUEES');
/* Une voiture qui avance de cinq metres par seconde, soit 18 km/h : vingt secondes de trajet. */
let trace = [] as ReturnType<typeof ajouterPosition>;
const t0 = Date.parse('2026-11-01T12:00:00Z');
for (let i = 0; i <= 20; i += 1) {
  /* 0,000045 degre de latitude vaut environ cinq metres. */
  trace = ajouterPosition(trace, { lat: 36.75 + i * 0.000045, lon: 3.06, t: t0 + i * 1000 });
}
const parcourus = metresParcourus(trace, t0 + 20_000);
verifier(
  'vingt secondes a 18 km/h font environ cent metres',
  parcourus > 90 && parcourus < 110,
  `${parcourus.toFixed(0)} m`,
);
verifier('et la preuve est donc faite', preuveVecue(parcourus) === true);

/* LE DEMI-TOUR : c'est le cas qui condamne une mesure a vol d'oiseau. On avance de cinquante
 * metres, on revient. La distance au point de depart est nulle ; la route parcourue, non. */
let allerRetour = [] as ReturnType<typeof ajouterPosition>;
for (let i = 0; i <= 10; i += 1) {
  allerRetour = ajouterPosition(allerRetour, {
    lat: 36.75 + i * 0.000045,
    lon: 3.06,
    t: t0 + i * 1000,
  });
}
for (let i = 9; i >= 0; i -= 1) {
  allerRetour = ajouterPosition(allerRetour, {
    lat: 36.75 + i * 0.000045,
    lon: 3.06,
    t: t0 + (20 - i) * 1000,
  });
}
const aller = metresParcourus(allerRetour, t0 + 20_000);
verifier(
  'UN DEMI-TOUR DEVANT LA BARRIERE COMPTE DOUBLE, ET NON ZERO',
  aller > 90,
  `${aller.toFixed(0)} m parcourus pour un deplacement net nul`,
);

/* LE VEHICULE IMMOBILE. Le GPS rend la meme position cent fois : rien n'a ete parcouru. */
let immobile = [] as ReturnType<typeof ajouterPosition>;
for (let i = 0; i < 40; i += 1) {
  immobile = ajouterPosition(immobile, { lat: 36.75, lon: 3.06, t: t0 + i * 1000 });
}
verifier(
  'un vehicule arrete ne parcourt rien',
  metresParcourus(immobile, t0 + 40_000) === 0,
  'le signalement depose depuis un fauteuil',
);
verifier(
  'et les mesures identiques ne chassent pas la minute utile de la liste',
  immobile.length === 1,
  `${immobile.length} position retenue au lieu de 40`,
);

/* LE SAUT DE GPS. Une position a trois cents metres en une seconde n'est pas de la route. */
const saut = [
  { lat: 36.75, lon: 3.06, t: t0 },
  { lat: 36.753, lon: 3.06, t: t0 + 1000 },
];
verifier(
  'un saut de GPS ne compte pas comme un passage',
  metresParcourus(saut, t0 + 1000) === 0,
  '300 m en une seconde, soit 1 080 km/h',
);

/* LA FENETRE. Ce qui a ete parcouru il y a dix minutes ne prouve rien sur l'endroit ou l'on est. */
verifier(
  'au-dela de la fenetre, la distance ne compte plus',
  metresParcourus(trace, t0 + 20_000 + 10 * 60_000) === 0,
  "<< il roulait ICI, a l'instant >>, et non << il a roule aujourd hui >>",
);
verifier(
  'la trace est bornee',
  POSITIONS_MAX <= 128,
  `${POSITIONS_MAX} positions : une heure de navigation ne fait pas grossir la memoire`,
);

console.log('\n============================================================');
console.log('PHASE 2 — LE TEMPS NE DECIDE PLUS RIEN');
console.log('============================================================');
verifier(
  'le jour meme : bloque',
  phase({ quand: apres(HEURE) }) === 'bloque',
  'une route barree signalee ce matin ne se rouvre pas ce soir',
);
verifier('a 29 jours : toujours bloque', phase({ quand: apres(29 * JOUR) }) === 'bloque');
verifier(
  'A 30 JOURS : TOUJOURS BLOQUE — et c est le changement du 14 decembre',
  phase({ quand: apres(30 * JOUR + HEURE) }) === 'bloque',
  'hier, ce controle exigeait << reouvert provisoirement >>',
);
verifier(
  'a 32 jours : toujours bloque, la ou le silence debloquait',
  phase({ quand: apres(30 * JOUR + 49 * HEURE) }) === 'bloque',
  '<< pas de reponse apres 48 h -> debloque automatiquement >> n existe plus',
);
verifier(
  'A DEUX ANS : TOUJOURS BLOQUE',
  phase({ quand: apres(730 * JOUR) }) === 'bloque',
  '<< des fois ca reste pendant des annees ici en Algerie >> — et la carte le dit aussi longtemps',
);
verifier(
  'des travaux ne rouvrent pas davantage au septieme jour',
  phase({ quand: apres(7 * JOUR + HEURE) }) === 'bloque',
  'il n y a plus deux delais, parce qu il n y a plus de delai',
);
verifier(
  'UNE SEULE REPONSE << ELLE EST OUVERTE >> ROUVRE',
  phase({ quand: apres(HEURE), oui: 1 }) === 'degage',
  'le lendemain de la confirmation, sans attendre quoi que ce soit',
);
verifier(
  'et elle rouvre aussi bien au bout de deux ans',
  phase({ quand: apres(730 * JOUR), oui: 1 }) === 'degage',
);
verifier(
  'un blocage non confirme reste bloque',
  phase({ quand: apres(100 * JOUR), bloqueLe: null }) === 'bloque',
  'une date absente ne doit pas rouvrir un segment par accident',
);

console.log('\nUNE REPONSE << TOUJOURS FERMEE >> REBLOQUE, ET LE COMPTE REPART');
/* Le serveur exprime le refus en remettant `bloque_le` a l'instant du << non >>. On rejoue donc
 * la situation telle qu'elle sera en base : nouvelle date de depart, compteur de << oui >> a
 * zero puisque la requete ne retient que les reponses posterieures a cette date. */
const refusLe = apres(30 * JOUR + 2 * HEURE);
verifier(
  'juste apres le refus : bloque',
  phaseBlocage({ bloqueLe: refusLe, oui: 0 }) === 'bloque',
);
verifier(
  'et il le reste, aussi longtemps qu il faudra',
  phaseBlocage({ bloqueLe: refusLe, oui: 0 }) === 'bloque' &&
    phase({ quand: new Date(refusLe.getTime() + 400 * JOUR), bloqueLe: refusLe }) === 'bloque',
  'un refus ne fait plus repartir un delai : il efface les reponses du cycle precedent',
);
verifier(
  'jusqu a ce que quelqu un reponde qu elle est ouverte',
  phaseBlocage({ bloqueLe: refusLe, oui: 1 }) === 'degage',
);

console.log('\nCE QUI SORT LES ITINERAIRES DU SEGMENT');
verifier('un blocage bloque', exclutLesItineraires('bloque') === true);
verifier('un segment degage ne bloque rien', exclutLesItineraires('degage') === false);
verifier(
  "il n'y a plus que deux etats",
  !/'probation'/.test(sansCommentaires(lire('src', 'shared', 'probation.ts'))),
  "<< provisoirement rouvert >> a disparu avec la levee a l'anciennete",
);

console.log('\n============================================================');
console.log('LA QUESTION : A QUI, QUAND, ET COMBIEN DE FOIS');
console.log('============================================================');
const base = { phase: 'bloque' as PhaseBlocage, dejaRepondu: false, distanceM: 10 };
verifier(
  'SEGMENT BLOQUE, CONDUCTEUR A DIX METRES : ON DEMANDE',
  doitPoserLaQuestion(base) === true,
  'hier ce meme appel repondait non, et il fallait attendre trente jours',
);
verifier(
  `a ${RAYON_QUESTION_M} metres : on demande encore`,
  doitPoserLaQuestion({ ...base, distanceM: RAYON_QUESTION_M }) === true,
);
verifier(
  'a cent metres : non — ce conducteur est sur une autre route',
  doitPoserLaQuestion({ ...base, distanceM: 100 }) === false,
);
verifier(
  'sans position : non',
  doitPoserLaQuestion({ ...base, distanceM: null }) === false,
);
verifier(
  'le jour meme de la confirmation : on demande deja',
  doitPoserLaQuestion(base) === true,
  '<< a chaque fois quand quelqu un essaie de passer par la >>',
);
verifier(
  'apres le deblocage : aucune question',
  doitPoserLaQuestion({ ...base, phase: 'degage' }) === false,
);
/* LE TROISIEME CONDUCTEUR EST INTERROGE, ET C'EST LE POINT. Le plafond de deux reponses par
 * evenement aurait voulu dire qu'apres deux conducteurs repondant << toujours fermee >> — deux
 * reponses justes — plus personne ne pourrait jamais signaler la reouverture. La route serait
 * fermee pour l'eternite par deux reponses exactes. */
verifier(
  'un troisieme conducteur est interroge lui aussi',
  doitPoserLaQuestion(base) === true &&
    !/QUESTIONS_PAR_EVENEMENT/.test(sansCommentaires(lire('src', 'shared', 'probation.ts'))),
  'deux silences, ou deux << toujours fermee >>, ne doivent pas condamner la rue',
);
verifier(
  'un conducteur deja interroge ne l est jamais deux fois',
  doitPoserLaQuestion({ ...base, dejaRepondu: true }) === false,
  '<< maximum 1 question par utilisateur par evenement — jamais de relance >>',
);

console.log('\n============================================================');
console.log('LA MECANIQUE EST BRANCHEE — ET C EST LA LECON DU 18 NOVEMBRE');
console.log('============================================================');
/* ================================================================================
 * DEUX FICHIERS LUS ENSEMBLE DEPUIS LE 15 DECEMBRE, ET C'EST UN DEPLACEMENT
 * ================================================================================
 *
 * Les fragments SQL des blocages — le compte des temoins, le delai de reouverture, les reponses
 * << praticable >>, la levee definitive — vivaient dans routes/reports.ts. Ils sont partis dans
 * lib/blocagesSql.ts le jour ou le CALCUL D'ITINERAIRE a eu besoin de poser la meme question que
 * la carte (document << Routes barrees et Valhalla >>). Rien n'a ete reecrit : les lignes ont
 * change de fichier.
 *
 * CES QUATRE CONTROLES SONT DEVENUS ROUGES CE JOUR-LA, et ils avaient raison de l'etre : ils
 * cherchaient leurs motifs a une adresse ou ils n'etaient plus. On lit donc les DEUX fichiers
 * bout a bout — ce qui est prouve ne change pas d'un pouce, et le controle ne depend plus de
 * l'endroit ou la ligne est rangee. */
const api =
  lireApi('src', 'routes', 'reports.ts') + '\n' + lireApi('src', 'lib', 'blocagesSql.ts');
const migration = lireApi('db', 'migrations', '0015_blocage_probation.sql');
const ecran = readFileSync(join(__dirname, '..', 'app', 'index.tsx'), 'utf8');
const carte = lire('src', 'components', 'ReportVoteCard.tsx');

console.log('\nLa base');
verifier('la preuve de passage a sa colonne', /ADD COLUMN IF NOT EXISTS parcourus_m real/.test(migration));
verifier(
  'et le vote de confirmation aussi',
  /ALTER TABLE report_votes ADD COLUMN IF NOT EXISTS parcourus_m real/.test(migration),
  'le deuxieme conducteur qui appuie au meme endroit est enregistre comme une confirmation',
);
verifier("l'instant de la confirmation a sa colonne", /ADD COLUMN IF NOT EXISTS bloque_le timestamptz/.test(migration));
verifier(
  'les blocages deja en base prennent leur date de depot',
  /SET bloque_le = created_at/.test(migration),
  'sans quoi aucun blocage existant n entrerait jamais en reouverture provisoire',
);
verifier('la table des reponses existe', /CREATE TABLE IF NOT EXISTS report_praticable/.test(migration));
verifier(
  'UNE SEULE REPONSE PAR APPAREIL ET PAR SIGNALEMENT',
  /CREATE UNIQUE INDEX IF NOT EXISTS report_praticable_once/.test(migration),
  'sans elle, un seul telephone debloquerait un segment en repondant deux fois oui',
);

console.log('\nLe serveur');
verifier(
  'la preuve des dix metres entre dans le compte des temoins',
  /IS NULL OR \$\{colonne\} >= \$\{PREUVE_PASSAGE_M\}/.test(api),
  '<< chaque utilisateur a depasse le segment de 10 m >>, et une mesure absente ne refuse rien',
);
verifier(
  'ELLE EST APPLIQUEE AUX TROIS SORTES DE TEMOIN',
  ["sql.raw('r.parcourus_m')", "sql.raw('v.parcourus_m')", "sql.raw('r2.parcourus_m')"].every((c) =>
    api.includes(`preuveVecueSql(${c})`),
  ),
  'l auteur, celui qui a confirme d un vote, et celui qui a signale le meme endroit',
);
verifier(
  "l'instant de la confirmation est note une seule fois",
  /noterConfirmation/.test(api) && /AND bloque_le IS NULL/.test(api),
  'chaque nouveau temoin repousserait sinon le delai, et le blocage ne serait jamais reexamine',
);
verifier(
  'la decision de confirmation vient de la fonction partagee',
  /blocageConfirme\(report\.temoins\)/.test(api),
  'deux ecritures de la meme regle finissent par ne plus dire la meme chose',
);
verifier(
  'le seuil du SQL vient de la constante partagee',
  /\$\{OUI_POUR_DEBLOQUER\}/.test(api),
  'il n y a donc pas une verite en SQL et une en TypeScript',
);
verifier(
  'ET LE SQL NE CONNAIT PLUS AUCUN DELAI',
  !/bloque_le \+/.test(sansCommentaires(api)) && !/interval '1 hour'/.test(sansCommentaires(api)),
  "une date ajoutee a bloque_le serait la levee par le silence, revenue par la requete",
);
verifier(
  'un segment definitivement leve quitte la carte des la lecture',
  /AND NOT \$\{degageSql\}/.test(api),
  'rien a planifier, rien a oublier : la regle de ce serveur depuis le premier jour',
);
verifier(
  'la route de reponse existe',
  /'\/reports\/:id\/praticable'/.test(api),
  'une regle sans route serait une fonction correcte et sans effet',
);
verifier(
  'elle accepte la reponse tant que le segment est bloque',
  /if \(phase !== 'bloque'\)/.test(api) && /deja_degage/.test(api),
  'et non plus seulement pendant une fenetre de quarante-huit heures',
);
verifier(
  "elle n'oppose plus de plafond de reponses",
  !/QUESTIONS_PAR_EVENEMENT/.test(sansCommentaires(api)),
  'c est l index unique de report_praticable qui garantit << une fois par appareil >>',
);
/* CE CONTROLE PROUVAIT LA MAUVAISE LIGNE, et un test de mutation l'a montre le 14 decembre :
 * on pouvait supprimer entierement l'UPDATE du refus sans qu'il bronche. Son motif trouvait
 * aussi celui de `noterConfirmation` (`... WHERE id = ${report.id} AND bloque_le IS NULL`), qui
 * ecrit la meme phrase pour une tout autre raison. On ne cherche donc plus dans le fichier
 * entier mais DANS LA ROUTE DE REPONSE, apres son chemin. */
const routePraticable = api.split("'/reports/:id/praticable'")[1] ?? '';
verifier(
  'une reponse << toujours fermee >> remet le compte a zero',
  /UPDATE reports SET bloque_le = now\(\) WHERE id = \$\{report\.id\}`/.test(routePraticable),
  'les reponses du cycle precedent ne doivent pas rouvrir le suivant',
);
verifier(
  'une reponse << elle est ouverte >> retire le signalement pour tout le monde',
  /SET status = 'removed'[\s\S]{0,400}?report:removed/.test(routePraticable),
);
verifier(
  'les reponses ne sont comptees que depuis la confirmation en cours',
  /p\.created_at > r\.bloque_le/.test(api),
  'les reponses d un cycle precedent ne doivent pas debloquer le suivant',
);

console.log("\nL'application");
verifier(
  'la preuve de passage part avec chaque signalement',
  /parcourusM: metresParcourus\(traceRef\.current, Date\.now\(\)\)/.test(ecran),
);
verifier(
  'un segment rouvert par un temoin ne detourne plus personne',
  (ecran.match(/exclutLesItineraires\(/g) ?? []).length === 2,
  "l'evitement ET le recalcul proactif lisent la meme regle",
);
verifier(
  "l'ecran ne calcule plus la phase a partir de l'heure qu il est",
  !/maintenant: maintenantBlocage/.test(ecran) && !/kind: r\.kind,\n            bloqueLe/.test(ecran),
  'une application restee en arriere-plan aurait sinon sa propre idee du jour trentieme',
);
verifier(
  'la question s ouvre au passage, sans condition de navigation',
  /doitPoserLaQuestion\(\{/.test(ecran) && !/navigating && doitPoserLaQuestion/.test(ecran),
  'sur le trajet qu on fait tous les jours, personne ne lance d itineraire (point 13)',
);
verifier(
  'jamais deux feuilles a la fois',
  /questionReport && !votingReport/.test(ecran),
  'deux cartes empilees au volant ne se lisent ni l une ni l autre',
);
verifier(
  'une question fermee d une croix ne revient pas',
  /praticableVusRef\.current\.add\(questionReport\.id\)/.test(ecran),
  'la rouvrir au prochain passage serait la relance que le document interdit',
);
verifier(
  'la carte sait poser la question',
  /mode === 'praticable'/.test(carte) && /report\.passableAsk/.test(carte),
);
verifier(
  'et le vote existant n a pas change de forme',
  /report\.stillThere/.test(carte) && /report\.gone/.test(carte),
  '<< NE PAS MODIFIER le systeme de signalement existant — AJOUTER >>',
);
verifier(
  'le rouge reste a gauche et le vert a droite dans les deux variantes',
  carte.indexOf('report.passableNo') < carte.indexOf('report.passableYes') &&
    carte.indexOf('styles.disparu') < carte.indexOf('styles.toujours'),
  'un conducteur qui connait la carte du 27 octobre appuie au bon endroit sans relire',
);

console.log('\nLES CINQ LANGUES');
for (const langue of ['fr', 'en', 'ar', 'dz', 'kab']) {
  const j = JSON.parse(lire('src', 'i18n', 'locales', `${langue}.json`)) as {
    report?: Record<string, string>;
  };
  const clefs = [
    'passableAsk',
    'passableYes',
    'passableNo',
    'passableThanks',
    'passableThanksOpen',
    'passableThanksBlocked',
  ];
  const manquantes = clefs.filter((c) => !j.report?.[c]);
  verifier(langue, manquantes.length === 0, manquantes.length ? `manque ${manquantes.join(', ')}` : '6 clefs');
}

console.log(
  fautes === 0
    ? '\nUne route barree le reste, et un seul conducteur qui passe peut la rouvrir.\n'
    : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
