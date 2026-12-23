/**
 * Eprouve les POINTS 2 et 3 du document « WIN DZ — Trois points a realiser » (decembre 2026).
 *
 *   POINT 2 — << Aujourd'hui le bouton de l'accueil affiche "Emploi ★ VIP" en petit. On veut le
 *   lire comme le titre de la page : "Emploi" puis le signe "&", puis "VIP" dans un badge
 *   dore. [...] Badge "★ VIP" : pastille entierement arrondie, degrade dore horizontal de
 *   #7A4D00 (gauche) a #F0B429 (droite), texte blanc, gras. [...] Meme presentation dans
 *   l'en-tete vert. [...] La case ne doit pas s'elargir au point de toucher ou de decaler
 *   "Gares & aeroports" [...] jamais de coupure de "VIP". >>
 *
 *   POINT 3 — << Fini la bande pleine largeur : une carte arrondie (rayon 16 dp) [...] Fond
 *   vert tres clair #E6F2EA, fine bordure #BFDCC9 (1 dp), texte vert fonce #0F5C2E [...] Point
 *   d'etat dore #D4A017 (10 dp) [...] Accord correct : "0 offre trouvee", "1 offre trouvee",
 *   "2 offres trouvees". >>
 *
 * =============================================================================================
 * CE QUE CE SCRIPT CHERCHE A ATTRAPER
 * =============================================================================================
 *
 * LES DEUX ENDROITS QUI DIVERGENT. Le document demande la MEME pastille sur le bouton et dans
 * l'en-tete. Deux copies tiennent le temps d'une livraison, puis l'une est retouchee et l'autre
 * non — c'est exactement ce qui est arrive au titre lui-meme, reste « Emploi ★ VIP » sur
 * l'accueil pendant des semaines alors que la page s'appelait « Emploi & VIP ». On exige donc
 * un seul composant, employe aux deux endroits.
 *
 * LA CONJONCTION LATINE RECOPIEE PARTOUT. En arabe et en derja le « & » s'ecrit « و ». Un
 * controle ecrit sur le signe plutot que sur la langue figerait dans le depot un bouton
 * illisible dans deux des cinq langues.
 *
 * L'ACCORD QUI DEPEND DU TELEPHONE. Le defaut du point 3 ne se voit NI dans les traductions —
 * les deux formes y sont — NI dans le code — l'appel etait correct. Il vient de ce que le
 * moteur du telephone peut ne pas porter les tables de pluriel. Un controle qui se contente de
 * verifier l'existence de `count_one` resterait vert devant le defaut qu'il est cense attraper.
 * On exige donc que l'application CHOISISSE la forme, et que la regle francaise y range zero
 * avec le singulier.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-badge-vip-barre.ts
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { formeNombre, cleNombre } from '../src/jobs/accord';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  — ${detail}` : ''}`);
  if (!ok) fautes++;
}

const RACINE = resolve(__dirname, '../../..');
/* Les fichiers du depot sont en CRLF : une ancre multi-lignes ecrite en \n n'y trouve rien, et
 * un controle qui ne lit rien passe au vert sans avoir rien prouve. */
const lire = (chemin: string) => readFileSync(resolve(RACINE, chemin), 'utf8').replace(/\r\n/g, '\n');
const sansCommentaires = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*(\/\/|--).*$/gm, ' ');

const badge = lire('apps/mobile/src/components/BadgeVip.tsx');
const chips = sansCommentaires(lire('apps/mobile/src/components/CategoryChips.tsx'));
const page = sansCommentaires(lire('apps/mobile/src/components/JobsSheet.tsx'));
const theme = lire('apps/mobile/src/theme.ts');

/* Les valeurs du document, ecrites ici et non relues du code : les recopier ne prouverait rien,
 * cela les repeterait. */
const OR_SOMBRE = '#7A4D00';
const OR_CLAIR = '#F0B429';
const OR_POINT = '#D4A017';
const VERT_FOND = '#E6F2EA';
const VERT_BORD = '#BFDCC9';
const VERT_TEXTE = '#0F5C2E';

/* ------------------------------------------------------------------ 1 */
console.log('\nLA PASTILLE EST UN COMPOSANT, ET IL N EN EXISTE QU UN');

verifier(
  'elle est un degrade, et non un aplat',
  /<LinearGradient/.test(badge) && /start=\{\{ x: 0, y: 0\.5 \}\}/.test(badge) && /end=\{\{ x: 1, y: 0\.5 \}\}/.test(badge),
  'horizontal, de gauche a droite, comme le document le decrit',
);
/* TOUTES LES OCCURRENCES, ET NON LA PREMIERE VENUE. Le theme porte DEUX palettes, claire et
 * sombre, et chacune redefinit les memes noms. Un controle ecrit avec `.test()` restait vert
 * quand on changeait l'or de la palette claire — celle que la pastille lit — parce que la
 * palette sombre, intacte, suffisait a satisfaire la recherche. Le test de mutation l'a
 * montre : la teinte etait fausse a l'ecran et le script ne disait rien. */
const teintes = (nom: string) =>
  [...theme.matchAll(new RegExp(`${nom}: '(#[0-9A-Fa-f]{6})'`, 'g'))].map((m) => m[1]);
const toutes = (nom: string, valeur: string) => {
  const vues = teintes(nom);
  return vues.length > 0 && vues.every((v) => v.toUpperCase() === valeur);
};
verifier(
  'ses deux teintes sont celles du document, dans les DEUX palettes',
  toutes('gold700', OR_SOMBRE) && toutes('gold300', OR_CLAIR),
  `${OR_SOMBRE} a gauche, ${OR_CLAIR} a droite — vu ${teintes('gold700').length} fois et ${teintes('gold300').length} fois`,
);
verifier(
  'et elle les lit DANS la palette',
  /colors=\{\[palette\.light\.gold700, palette\.light\.gold300\]\}/.test(badge),
  'les recopier en dur aurait fige dans un composant ce que le theme porte deja',
);
verifier(
  'elle est entierement arrondie',
  /borderRadius: 999/.test(badge),
  'un rayon superieur a la moitie de la hauteur, quelle que soit la taille du texte',
);
verifier(
  'texte blanc et gras, marges du document',
  /color: '#FFFFFF', fontWeight: '800'/.test(badge) &&
    /paddingHorizontal: 8/.test(badge) &&
    /paddingVertical: 4/.test(badge),
  'huit points sur les cotes, quatre en haut et en bas',
);
verifier(
  'elle ne suit PAS le theme clair/sombre',
  !/useColorScheme|colors\.(text|surface|background)/.test(badge),
  "c'est une marque : une marque qui change de couleur la nuit n'en est plus une",
);
verifier(
  "« VIP » n'est jamais coupe",
  /numberOfLines=\{1\}/.test(badge),
  'le document l interdit en toutes lettres',
);
verifier(
  'LES DEUX ECRANS EMPLOIENT LE MEME COMPOSANT',
  /<BadgeVip taille=\{10\} \/>/.test(chips) && /<BadgeVip taille=\{13\} \/>/.test(page),
  "deux copies auraient diverge a la premiere retouche — c'est deja arrive au titre lui-meme",
);
verifier(
  'et aucun des deux ne redessine la pastille de son cote',
  !/LinearGradient/.test(chips) && !/borderRadius: 999/.test(chips),
  'le bouton ne porte plus de mention VIP qui lui soit propre',
);

/* ------------------------------------------------------------------ 2 */
console.log('\nLE « & » EST DORE, ET IL EST TRADUIT');

verifier(
  "le bouton d'accueil le pose entre le mot et la pastille",
  /\{t\('jobs\.shortTitle'\)\}[\s\S]{0,400}?\{t\('jobs\.vipEt'\)\}[\s\S]{0,200}?<BadgeVip/.test(chips),
  "« Emploi », puis « & », puis la pastille : l'ordre de la maquette",
);
verifier(
  "il porte l'or du document sur le fond blanc de l'accueil",
  /color: colors\.vipOr \}\]\}\s*>\s*\{t\('jobs\.vipEt'\)\}/.test(chips) &&
    toutes('vipOr', OR_POINT),
  `${OR_POINT}, l'or sombre — le fond est blanc`,
);
verifier(
  "et l'or clair dans l'en-tete vert de la page",
  new RegExp(`bandeauEt: \\{ color: '${OR_CLAIR}'`).test(page),
  `${OR_CLAIR} : sur du vert fonce, l'or sombre ne se lirait pas`,
);
verifier(
  "le titre de la page est bati des memes trois elements",
  /\{t\('jobs\.shortTitle'\)\}[\s\S]{0,300}?\{t\('jobs\.vipEt'\)\}[\s\S]{0,200}?<BadgeVip/.test(page),
  '<< meme presentation dans l en-tete vert >>',
);
verifier(
  'le mot « Emploi » se serre plutot que la case ne pousse',
  /numberOfLines=\{1\}/.test(chips),
  "<< la case ne doit pas s'elargir au point de toucher Gares & aeroports >>",
);

type Dico = { jobs?: Record<string, string> };
for (const langue of ['fr', 'en', 'ar', 'dz', 'kab'] as const) {
  const dico = JSON.parse(lire(`apps/mobile/src/i18n/locales/${langue}.json`)) as Dico;
  const entete = dico.jobs?.headerTitle ?? '';
  const et = dico.jobs?.vipEt ?? '';
  const pastille = dico.jobs?.vipChip ?? '';
  /* LA CONJONCTION SE LIT DANS L'EN-TETE, elle ne s'impose pas d'ici. Exiger « & » partout
   * aurait fige un bouton illisible en arabe et en derja — au nom de la coherence. */
  const attendue = entete.includes(' و ') ? 'و' : '&';
  verifier(
    `${langue} : la conjonction du bouton est celle de l'en-tete`,
    et === attendue,
    `en-tete « ${entete} », conjonction « ${et} »`,
  );
  verifier(
    `${langue} : la pastille porte l'etoile et VIP, et rien d'autre`,
    pastille.includes('★') && pastille.includes('VIP') && !pastille.includes('&') && !pastille.includes('و'),
    `« ${pastille} »`,
  );
}

/* ------------------------------------------------------------------ 3 */
console.log("\nLA BARRE « LOCALISATION ACTIVE » EST UNE CARTE, SEPAREE DES DEUX AUTRES");

verifier(
  "ce n'est plus une bande pleine largeur",
  !/backgroundColor: '#0A4A24'/.test(page),
  '<< elle est trop massive et sa couleur ne va pas avec les cartes >>',
);
verifier(
  'fond vert tres clair et fine bordure',
  new RegExp(`backgroundColor: '${VERT_FOND}'`).test(page) &&
    new RegExp(`borderColor: '${VERT_BORD}'`).test(page) &&
    /borderWidth: 1,/.test(page),
  `${VERT_FOND} sur ${VERT_BORD}, un point d'epaisseur`,
);
verifier(
  'coins arrondis de seize',
  /borderRadius: 16,/.test(page),
);
verifier(
  'elle est DECOLLEE des deux cartes du haut',
  /marginTop: 22,/.test(page),
  "c'est tout l'objet du point 3 : elle y etait collee",
);
verifier(
  'et separee du rayon de recherche en dessous',
  /marginBottom: 16,/.test(page),
);
verifier(
  'elle s aligne sur les cartes du haut',
  /marginHorizontal: spacing\.md,/.test(page) &&
    /paddingHorizontal: spacing\.md,/.test(sansCommentaires(lire('apps/mobile/src/components/CartesEmploiVip.tsx'))),
  'la meme valeur des deux cotes, lue au meme endroit : le document demande un alignement',
);
verifier(
  'texte vert fonce, quatorze points',
  new RegExp(`sousBandeauTexte: \\{ color: '${VERT_TEXTE}', fontSize: 14`).test(page),
);
verifier(
  'point d etat dore de dix points',
  /puceOr: \{ width: 10, height: 10, borderRadius: 5, backgroundColor: OR \}/.test(page) &&
    new RegExp(`const OR = '${OR_POINT}'`).test(page),
);
verifier(
  'marges interieures du document',
  /paddingHorizontal: 16,\n\s*paddingVertical: 12,/.test(page),
  'seize sur les cotes, douze en haut et en bas',
);

/* ------------------------------------------------------------------ 4 */
console.log("\nL ACCORD DU NOMBRE NE DEPEND PLUS DU TELEPHONE");

verifier(
  "l'ecran choisit la forme au lieu de la demander",
  /cleNombre\(cle, i18n\.language, n\)/.test(page) && /accord\('jobs\.count'/.test(page),
  'le moteur de pluriel du telephone peut ne pas porter les tables du francais',
);
verifier(
  'et plus aucun appel ne la laisse deviner',
  !/t\('jobs\.count', \{ count/.test(page) && !/t\('jobs\.countMine', \{ count/.test(page),
  'un seul appel oublie et le defaut revient, sans que rien ne rougisse',
);
/* LES TROIS CAS DU DOCUMENT, APPELES POUR DE VRAI. Une regle d'accord se lit mal et se calcule
 * bien : plutot que de chercher sa forme dans le texte du fichier, on la fait repondre. */
verifier(
  'fr : zero est au singulier',
  formeNombre('fr', 0) === 'one',
  '<< 0 offre trouvee >>',
);
verifier(
  'fr : un aussi',
  formeNombre('fr', 1) === 'one',
  '<< 1 offre trouvee >>',
);
verifier(
  'fr : deux passe au pluriel',
  formeNombre('fr', 2) === 'other',
  '<< 2 offres trouvees >>, et au-dela',
);
verifier(
  'fr-FR est du francais',
  formeNombre('fr-FR', 0) === 'one',
  "i18next peut rendre la region : une egalite stricte aurait bascule la France sur la regle anglaise",
);
verifier(
  'en : zero est un pluriel',
  formeNombre('en', 0) === 'other' && formeNombre('en', 1) === 'one',
  '<< 0 offers found >>, et c est correct en anglais',
);
verifier(
  'ar, dz, kab : un au singulier, tout le reste au pluriel',
  (['ar', 'dz', 'kab'] as const).every(
    (l) => formeNombre(l, 1) === 'one' && formeNombre(l, 0) === 'other' && formeNombre(l, 5) === 'other',
  ),
  'les fichiers ne portent que deux formes, et leurs chaines sont ecrites pour cela',
);
verifier(
  'la clef demandee est celle qui existe',
  cleNombre('jobs.count', 'fr', 0) === 'jobs.count_one' &&
    cleNombre('jobs.count', 'en', 0) === 'jobs.count_other',
);
for (const langue of ['fr', 'en', 'ar', 'dz', 'kab'] as const) {
  const dico = JSON.parse(lire(`apps/mobile/src/i18n/locales/${langue}.json`)) as Dico;
  verifier(
    `${langue} : les deux formes existent pour les offres et pour les annonces`,
    (['count_one', 'count_other', 'countMine_one', 'countMine_other'] as const).every(
      (c) => typeof dico.jobs?.[c] === 'string' && !!dico.jobs[c],
    ),
    'choisir une forme qui manque rendrait la clef elle-meme',
  );
}

/* ------------------------------------------------------------------ */
console.log(
  fautes === 0
    ? "\nLe bouton, le titre et la barre disent la meme chose, dans les cinq langues, et zero\n"
      + 'offre reste une offre.\n'
    : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
