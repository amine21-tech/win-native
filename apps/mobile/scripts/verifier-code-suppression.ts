/**
 * SUPPRIMER UNE ADRESSE DEMANDE LE CODE A QUATRE CHIFFRES — point 3 du document de decembre 2026.
 *
 *   << Toute suppression demande un code a 4 chiffres. Code de depart : 0000. >>
 *
 * POURQUOI CE SCRIPT. Jusqu'a la v190, un appui sur << Supprimer >> retirait n'importe quelle
 * adresse, VIP ou non, sans rien demander a personne. La protection ajoutee tient en une
 * poignee de lignes, et elle a une facon tres particuliere de tomber en panne : SILENCIEUSEMENT.
 * Une boite a quatre cases qui s'affiche, un code que l'application accepterait elle-meme, un
 * `throw` deplace de trois lignes apres l'effacement — dans les trois cas l'ecran se comporte
 * exactement comme il faut, et la porte est grande ouverte. Rien dans TypeScript ni dans la
 * compilation ne regarde l'ORDRE de deux instructions.
 *
 * CE QU'IL PROUVE : que le serveur, et lui seul, detient le code ; qu'il le reclame AVANT de
 * toucher a quoi que ce soit ; que cinq essais rates ferment la porte ; que chaque essai est
 * garde ; que l'application ne connait pas le code et ne pretend pas le verifier ; et que rien
 * de tout cela n'a retire un droit qui existait avant.
 *
 * CE QU'IL NE PROUVE PAS : que le serveur en ligne porte bien cette version. Cela se mesure de
 * l'exterieur, pas dans le depot — le 19 decembre, un refus << code_incorrect >> sur un
 * identifiant tire au hasard l'a etabli.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-code-suppression.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  - ${detail}` : ''}`);
  if (!ok) fautes += 1;
}

/* Fins de ligne normalisees : un aller-retour par git rend les fichiers en CRLF sur Windows, et
 * les motifs ecrits ici avec un saut de ligne cesseraient de correspondre. */
const lire = (...p: string[]) =>
  readFileSync(join(__dirname, '..', ...p), 'utf8').replace(/\r\n/g, '\n');
const lireApi = (...p: string[]) => lire('..', 'api', ...p);
/** Le code sans ses commentaires : ce fichier CITE le document, et le document parle du code. */
const sansCommentaires = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');

/* LES NOMBRES DU CLIENT, EN TOUTES LETTRES. Un verificateur qui relirait la constante pour la
 * comparer a elle-meme accepterait n'importe quelle valeur. */
const QUATRE = 4;
const CINQ = 5;
const QUINZE = 15;

const routes = lireApi('src', 'routes', 'places.ts');
const codeRoutes = sansCommentaires(routes);
const env = lireApi('src', 'env.ts');
const migration = lireApi('db', 'migrations', '0018_code_suppression.sql');

/* ========================================================================= */
/* 1. LE SERVEUR RECLAME LE CODE                                             */
/* ========================================================================= */
console.log('\nLe serveur reclame le code\n');

/** Le corps de la route de retrait, et rien d'autre : la route des moderateurs vit plus bas. */
const retrait = (() => {
  const debut = codeRoutes.indexOf("'/places/:id/mine'", codeRoutes.indexOf('app.delete'));
  const fin = codeRoutes.indexOf('app.patch', debut);
  return debut < 0 ? '' : codeRoutes.slice(debut, fin < 0 ? undefined : fin);
})();

verifier('la route de retrait a bien ete retrouvee', retrait.length > 0);
verifier(
  'elle lit le code dans le corps ou dans un en-tete',
  /corps\.code/.test(retrait) && /x-code-suppression/.test(retrait),
  "l'en-tete sert aux versions de l'application qui n'envoient pas de corps en DELETE",
);
verifier(
  'elle exige quatre chiffres, rien de plus ni de moins',
  new RegExp(`/\\^\\[0-9\\]\\{${QUATRE}\\}\\$/\\.test\\(code\\)`).test(retrait),
  'un code de trois chiffres ou avec une lettre est refuse avant toute comparaison',
);
verifier(
  'elle compare au code du serveur, jamais a une valeur ecrite dans la route',
  /codeMatches\(code, env\.DELETE_CODE\)/.test(retrait) && !/'\d{4}'/.test(retrait),
  'le code vit dans la variable DELETE_CODE, qui n est pas dans le depot',
);
verifier(
  'la comparaison se fait en temps constant',
  /function codeMatches[\s\S]*?timingSafeEqual\(a, b\)/.test(sansCommentaires(routes)),
  'la duree de la reponse ne doit pas reveler combien de chiffres sont justes',
);
verifier(
  'un mauvais code rend un refus explicite',
  /HttpError\(403, 'code_incorrect'/.test(retrait),
  "l'ecran sait alors que c'est le CODE qui est en cause, et non le reseau",
);
verifier(
  'et ce refus est bien commande par la comparaison',
  /if \(!codeBon\) \{/.test(retrait),
  "un refus ecrit sous une condition morte (`if (false)`) laisserait tout passer sans rien changer d'autre",
);

/* ========================================================================= */
/* 2. L'ORDRE — LE CONTROLE QUI COMPTE VRAIMENT                              */
/* ========================================================================= */
/* Tout le reste peut etre juste et la protection valoir zero : il suffit que l'effacement arrive
 * avant le refus. Aucun outil du depot ne regarde l'ordre de deux instructions. */
console.log("\nL'ordre des gestes dans la route\n");

const iRefus = retrait.indexOf("'code_incorrect'");
const iEffacement = retrait.indexOf('UPDATE places SET deleted_at = now()');
const iJournal = retrait.indexOf('INSERT INTO essais_suppression');
const iCompte = retrait.indexOf('SELECT count(*)::int AS n FROM essais_suppression');

verifier(
  'le refus du mauvais code est ecrit AVANT l effacement',
  iRefus > 0 && iEffacement > 0 && iRefus < iEffacement,
  `refus au caractere ${iRefus}, effacement au caractere ${iEffacement}`,
);
verifier(
  'le comptage des essais rates vient avant tout le reste',
  iCompte > 0 && iCompte < iJournal && iCompte < iEffacement,
  'une porte deja fermee ne se rouvre pas le temps d un essai de plus',
);
verifier(
  'chaque essai est garde, le refuse comme le reussi',
  iJournal > 0 && iJournal < iRefus,
  "le journal est ecrit AVANT le refus : sinon seuls les bons codes laisseraient une trace",
);
verifier(
  "le journal enregistre l'issue de l'essai et non un succes suppose",
  /VALUES \(\$\{req\.params\.id\}::uuid, \$\{req\.deviceId!\}, \$\{req\.ip\}, \$\{codeBon\}\)/.test(
    retrait,
  ),
  'avec `true` en dur, le compteur d echecs resterait a zero pour toujours',
);

/* ========================================================================= */
/* 3. CINQ ESSAIS, QUINZE MINUTES                                            */
/* ========================================================================= */
console.log('\nLa limite des essais\n');

const max = /const ESSAIS_SUPPRESSION_MAX = (\d+);/.exec(routes)?.[1];
verifier(
  'cinq mauvais codes sont toleres',
  Number(max) === CINQ,
  `ESSAIS_SUPPRESSION_MAX = ${max}`,
);
verifier(
  'comptes sur une fenetre de quinze minutes',
  new RegExp(`cree_le > now\\(\\) - interval '${QUINZE} minutes'`).test(retrait),
  'la porte se rouvre toute seule : personne n a a la debloquer a la main',
);
verifier(
  'seuls les essais RATES comptent',
  /AND reussi = false/.test(retrait) || /reussi = false/.test(retrait),
  'une suppression reussie ne doit pas rapprocher du blocage',
);
verifier(
  "le compte porte sur l'appareil OU sur l'adresse IP",
  /\(device_id = \$\{req\.deviceId!\} OR ip = \$\{req\.ip\}\)/.test(retrait),
  'un appareil se recree en une seconde ; une adresse IP, non',
);
verifier(
  'au-dela, la route repond trop d essais',
  new RegExp(`nEchecs >= ESSAIS_SUPPRESSION_MAX`).test(retrait) &&
    /HttpError\(429, 'trop_d_essais'/.test(retrait),
  'et ce refus arrive lui aussi avant le moindre effacement',
);

/* ========================================================================= */
/* 4. CE QUI EXISTAIT AVANT N'A PAS ETE RETIRE                               */
/* ========================================================================= */
/* Principe du depot : on AJOUTE ou on CORRIGE, jamais on ne remplace. Le point 3 a touche la
 * route la plus sensible de l'API ; voici ce qui doit en sortir intact. */
console.log('\nCe que la protection ne devait pas casser\n');

verifier(
  'la suppression reste LOGIQUE : rien n est detruit',
  /UPDATE places SET deleted_at = now\(\)/.test(retrait) && !/DELETE FROM places/.test(codeRoutes),
  'un retrait abusif se defait encore d une ligne',
);
verifier(
  "l'etat precedent part toujours dans le journal de moderation",
  /INSERT INTO moderation_log/.test(retrait),
  'avec l appareil qui a agi, et la fiche entiere avant le geste',
);
verifier(
  'les moderateurs gardent leur propre route, sans code',
  /'\/places\/:id',\s*\{ preHandler: \[app\.requireAdmin\] \}/.test(codeRoutes),
  "un moderateur s'identifie deja : lui demander un code en plus n'ajouterait rien",
);
verifier(
  'et cette route-la ne reclame aucun code',
  !codeRoutes
    .slice(codeRoutes.lastIndexOf("'/places/:id',"))
    .includes('env.DELETE_CODE'),
  'le point 3 parle de l application, pas du tableau d administration',
);
verifier(
  "le code WIN a quatre chiffres garde son chemin a lui",
  /vip-action/.test(codeRoutes) && /vipCodeMatches/.test(codeRoutes),
  'VIP_CODE et DELETE_CODE sont deux codes differents, et le restent',
);

/* ========================================================================= */
/* 5. LE CODE N'EST NI DANS LE DEPOT NI DANS LA BASE                         */
/* ========================================================================= */
console.log('\nOu vit le code\n');

verifier(
  "DELETE_CODE est declare avec quatre chiffres et zero zero zero zero au depart",
  /DELETE_CODE: z\.string\(\)\.regex\(\/\^\[0-9\]\{4\}\$\/\)\.default\('0000'\)/.test(env),
  "0000 permet de livrer sans rien configurer ; c'est aussi le premier code qu'on essaie",
);
verifier(
  'le fichier qui portera le vrai code n est pas suivi par git',
  /^\.env$|\n\.env\n|\n\.env$/.test(lire('..', '..', '.gitignore')) ||
    /\.env/.test(lire('..', '..', '.gitignore')),
  'le depot est public : un code dedans serait un code perdu',
);
verifier(
  'la table des essais ne contient pas le code lui-meme',
  !/\bcode\b/.test(migration.replace(/--[^\n]*/g, ' ')),
  'on garde QUI a essaye et QUAND, jamais CE QU IL A TAPE',
);

/* ========================================================================= */
/* 6. LA MIGRATION N'AJOUTE QUE                                              */
/* ========================================================================= */
console.log('\nLa migration 0018\n');

verifier(
  'elle cree la table des essais',
  /CREATE TABLE IF NOT EXISTS essais_suppression/.test(migration),
  'IF NOT EXISTS : elle se rejoue sans dommage sur un serveur deja a jour',
);
verifier(
  'elle ne touche a aucune table existante',
  !/\bDROP\b/i.test(migration) && !/ALTER TABLE/i.test(migration) && !/DELETE FROM/i.test(migration),
  'ajout uniquement — un deploiement ne doit jamais pouvoir perdre de donnees',
);
verifier(
  'elle est encadree par une transaction',
  /^BEGIN;/m.test(migration) && /COMMIT;/.test(migration),
  'une migration interrompue au milieu ne laisse pas la base a moitie faite',
);

/* ========================================================================= */
/* 7. L'APPLICATION NE CONNAIT PAS LE CODE                                   */
/* ========================================================================= */
console.log("\nL'application, qui ne sait rien\n");

const suppression = lire('src', 'place', 'suppression.ts');
const codeSuppression = sansCommentaires(suppression);
const boite = lire('src', 'components', 'ConfirmDeleteSheet.tsx');
const fiche = lire('src', 'components', 'PlaceSheet.tsx');
const maFiche = lire('src', 'components', 'MyPlaceSheet.tsx');

verifier(
  "aucun code a quatre chiffres n'est ecrit dans l application",
  !/'\d{4}'/.test(codeSuppression) && !/'\d{4}'/.test(sansCommentaires(boite)),
  "un code dans l'APK se lit en deux minutes avec un decompilateur",
);
verifier(
  'elle se contente d envoyer ce qui a ete tape',
  /method: 'DELETE', body: \{ code \} \}/.test(codeSuppression),
  'la comparaison appartient au serveur, qui seul connait la reponse',
);
{
  /* LES CASES SONT COMPTEES, ET NON CHERCHEES. Les quatre cases ne sont qu'un affichage — la
   * saisie passe par un champ pose par-dessus — et c'est justement pour cela qu'il faut les
   * compter : trois cases devant un champ qui en accepte quatre feraient une boite ou le
   * dernier chiffre tape ne s'allume nulle part. */
  const cases = /\{\[([0-9, ]+)\]\.map\(\(i\) =>/.exec(boite)?.[1];
  const combien = cases ? cases.split(',').length : 0;
  verifier(
    'la boite affiche quatre cases',
    combien === QUATRE,
    cases ? `[${cases}]` : 'les cases n ont pas ete retrouvees',
  );
  verifier(
    'et le champ qui les remplit n en accepte pas une de plus',
    /maxLength=\{4\}/.test(boite),
    'un cinquieme chiffre ne pourrait plus etre efface a l oeil',
  );
}
verifier(
  'la saisie se fait au pave numerique',
  /keyboardType="number-pad"/.test(boite),
  'et non au clavier de texte, ou il faut d abord trouver les chiffres',
);

/* ------------------------------------------------------------------------------------------
 * LE CLAVIER DOIT POUVOIR MONTER — defaut du 21 decembre 2026, trouve sur le telephone.
 *
 * Tous les controles ci-dessus etaient VERTS pendant que la suppression etait impossible sur
 * Android. La boite s'affichait, ses quatre cases etaient la, le bouton restait grise comme
 * prevu — et rien ne pouvait etre tape : le champ etait invisible et large d'un pixel
 * (`opacity: 0, width: 1, height: 1`), les cases n'etant qu'un dessin dont l'appui appelait
 * `focus()`. Android ne donne pas le focus a une vue qu'il ne dessine pas ; l'appel etait
 * ignore sans erreur, le clavier ne venait jamais. Sur iOS, la meme ligne fonctionne.
 *
 * Verifier qu'un champ EXISTE ne prouve donc rien. Ce qui suit verifie qu'il peut etre
 * ATTEINT. Aucun de ces controles n'est une preference d'ecriture : chacun correspond a une
 * facon connue de rendre une saisie impossible sans rien casser de visible. */
{
  const styleChamp = /champSurCases: \{([\s\S]*?)\n  \},/.exec(boite)?.[1] ?? '';
  verifier(
    'le champ du code existe en tant que style propre',
    styleChamp.length > 0 && /style=\{styles\.champSurCases\}/.test(boite),
  );
  verifier(
    "le champ n'est pas rendu invisible",
    !/opacity:\s*0\b/.test(styleChamp),
    "Android ne donne pas le focus a une vue qu'il ne dessine pas",
  );
  verifier(
    "il n'est pas reduit a un point",
    !/\b(width|height):\s*[0-5],/.test(styleChamp),
    'un champ d un pixel ne se vise pas, et ne se focalise pas',
  );
  verifier(
    'il couvre la rangee des cases',
    /position: 'absolute'/.test(styleChamp) &&
      /top: 0/.test(styleChamp) &&
      /left: 0/.test(styleChamp) &&
      /right: 0/.test(styleChamp) &&
      /bottom: 0/.test(styleChamp),
    "l'appui sur les cases doit tomber sur le champ lui-meme",
  );
  verifier(
    'son texte reste invisible',
    /color: 'transparent'/.test(styleChamp) && /secureTextEntry/.test(boite),
    'on voit les points dessines, jamais les chiffres',
  );
}
verifier(
  'les cases ne volent pas le toucher au champ',
  /<View style=\{styles\.cases\} pointerEvents="none">/.test(boite),
  'une vue posee devant le champ l empecherait d etre atteint',
);
verifier(
  "le focus n'est pas demande par autoFocus",
  /* SANS LES COMMENTAIRES : le mot figure dans celui qui explique pourquoi on ne s'en sert
   * plus, et un controle qui le cherche dans tout le fichier rougirait sur son propre
   * avertissement. */
  !/autoFocus/.test(sansCommentaires(boite)),
  'une boite modale Android ignore un focus demande avant d etre posee',
);
verifier(
  'il est demande une fois la boite affichee',
  /onShow=\{avecCode \? donnerLaMain : undefined\}/.test(boite),
);
verifier(
  'et differe, le temps que la fenetre soit prete',
  /minuteur\.current = setTimeout\(\(\) => champ\.current\?\.focus\(\), \d+\);/.test(boite),
);
verifier(
  'le minuteur est annule au demontage',
  /useEffect\(\(\) => \(\) => \{\n\s*if \(minuteur\.current\) clearTimeout\(minuteur\.current\);/.test(boite),
  'il ne doit pas reveiller un champ disparu',
);
verifier(
  'apres un refus, le clavier revient tout seul',
  /setCode\(''\);\n\s*\/\*[\s\S]{0,240}?\*\/\n\s*donnerLaMain\(\);/.test(boite),
  'se tromper ne doit pas obliger a viser les cases a nouveau',
);
verifier(
  'le bouton reste inerte tant que les quatre chiffres ne sont pas saisis',
  /const codeComplet = code\.length === 4;/.test(boite) &&
    /busy \|\| \(avecCode && !codeComplet\)/.test(boite),
  "cela evite les essais a blanc, qui compteraient dans les cinq",
);
verifier(
  'chaque ouverture repart d un code vide',
  /setCode\(''\)/.test(boite),
  'un code refuse ne doit pas rester dans les cases pour l essai suivant',
);
verifier(
  'les deux ecrans de suppression demandent le code',
  /avecCode/.test(fiche) && /avecCode/.test(maFiche),
  'la fiche d une adresse, et << Modifier ma fiche >>',
);
verifier(
  'et tous deux affichent le refus venu du serveur',
  /messageErreurCode\(e, t\)/.test(fiche) && /messageErreurCode\(e, t\)/.test(maFiche),
  'avec le nombre d essais restants, tel que le serveur l annonce',
);
verifier(
  'un refus de code se distingue d une panne de reseau',
  /if \(!\(e instanceof ApiError\)\) return null;/.test(codeSuppression) &&
    /e\.status === 429 \|\| e\.code === 'trop_d_essais'/.test(codeSuppression) &&
    /e\.status === 403 && e\.code === 'code_incorrect'/.test(codeSuppression),
  "une coupure de reseau ne doit pas s'afficher << code incorrect >>",
);

/* ========================================================================= */
/* 8. LES CINQ LANGUES                                                       */
/* ========================================================================= */
console.log('\nLes textes\n');

const CLES = [
  'deleteCodeTitle',
  'deleteCodeHint',
  'deleteCodeWrong',
  'deleteCodeWrongShort',
  'deleteCodeBlocked',
];
for (const langue of ['fr', 'en', 'ar', 'dz', 'kab']) {
  const textes = JSON.parse(lire('src', 'i18n', 'locales', `${langue}.json`)) as {
    place?: Record<string, string>;
  };
  const place = textes.place ?? {};
  const manquantes = CLES.filter((c) => typeof place[c] !== 'string' || place[c]!.trim() === '');
  verifier(
    `les cinq textes du code existent en ${langue}`,
    manquantes.length === 0,
    manquantes.length === 0 ? '' : `manque : ${manquantes.join(', ')}`,
  );
}
{
  const fr = JSON.parse(lire('src', 'i18n', 'locales', 'fr.json')) as {
    place: Record<string, string>;
  };
  verifier(
    'le message de blocage annonce bien quinze minutes',
    new RegExp(`${QUINZE} minutes`).test(fr.place.deleteCodeBlocked!),
    fr.place.deleteCodeBlocked,
  );
  verifier(
    'et le refus annonce les essais restants',
    /\{\{count\}\}/.test(fr.place.deleteCodeWrong!),
    fr.place.deleteCodeWrong,
  );
}

console.log(
  fautes === 0
    ? '\nLe code est reclame avant tout effacement, et le serveur seul le connait.\n'
    : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
