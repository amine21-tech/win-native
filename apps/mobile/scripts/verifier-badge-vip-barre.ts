/**
 * Eprouve le POINT 2 du document « WIN DZ — Trois points a realiser » (decembre 2026), dans la
 * portee que le client lui a donnee le 23 decembre : LE BOUTON DE L'ACCUEIL, ET LUI SEUL.
 *
 *   << Aujourd'hui le bouton de l'accueil affiche "Emploi ★ VIP" en petit. On veut le lire
 *   comme le titre de la page : "Emploi" puis le signe "&", puis "VIP" dans un badge dore.
 *   [...] Mot "Emploi" : gras, #1F2328. [...] Signe "&" : gras, dore #D4A017, environ 4 dp de
 *   chaque cote. [...] Badge "★ VIP" : pastille entierement arrondie, degrade dore horizontal
 *   de #7A4D00 (gauche) a #F0B429 (droite), texte blanc gras un peu plus petit, marges
 *   interieures d'environ 8 dp (cotes) et 4 dp (haut/bas). [...] La case ne doit pas s'elargir
 *   au point de toucher ou de decaler "Gares & aeroports" [...] jamais de coupure de "VIP". >>
 *
 * LA PAGE EST REVENUE SOUS CONTROLE. Son en-tete et sa barre « Localisation active » avaient ete
 * renvoyes le 23 decembre. L'en-tete a ete redemande le 25 ; la barre aussi, le meme jour, par le
 * document « Deux points », avec l'accord explicite de l'utilisateur. Ce qui l'avait fait
 * renvoyer etait un texte replie sur deux lignes : c'est donc controle.
 *
 * =============================================================================================
 * CE QUE CE SCRIPT CHERCHE A ATTRAPER
 * =============================================================================================
 *
 * LA CONJONCTION LATINE RECOPIEE PARTOUT. En arabe et en derja le « & » s'ecrit « و ». Un
 * controle ecrit sur le signe plutot que sur la langue figerait dans le depot un bouton
 * illisible dans deux des cinq langues — et le ferait au nom de la coherence.
 *
 * LA PASTILLE REDESSINEE A LA MAIN. Elle est un composant, et un seul : le jour ou l'en-tete de
 * la page la reprendra, c'est celui-la qu'il devra employer. Une deuxieme copie aurait diverge a
 * la premiere retouche — c'est deja arrive au titre lui-meme, reste « Emploi ★ VIP » sur
 * l'accueil pendant des semaines alors que la page s'appelait « Emploi & VIP ».
 *
 * LES COULEURS RECOPIEES EN DUR. Le theme porte DEUX palettes, claire et sombre, qui
 * redefinissent les memes noms. Un controle ecrit avec une simple recherche restait vert quand
 * on changeait l'or de la palette CLAIRE — celle que la pastille lit — parce que la palette
 * sombre, intacte, suffisait a le satisfaire. La teinte etait fausse a l'ecran et le script ne
 * disait rien. C'est le test de mutation qui l'a montre.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-badge-vip-barre.ts
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleNombre, formeNombre } from '../src/jobs/accord';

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

/* TOUTES LES OCCURRENCES, ET NON LA PREMIERE VENUE — voir l'en-tete de ce fichier. */
const teintes = (nom: string) =>
  [...theme.matchAll(new RegExp(`${nom}: '(#[0-9A-Fa-f]{6})'`, 'g'))].map((m) => m[1] ?? '');
const toutes = (nom: string, valeur: string) => {
  const vues = teintes(nom);
  return vues.length > 0 && vues.every((v) => v.toUpperCase() === valeur);
};

/* ------------------------------------------------------------------ 1 */
console.log('\nLA PASTILLE EST UN COMPOSANT, ET IL N EN EXISTE QU UN');

verifier(
  'elle est un degrade, et non un aplat',
  /<LinearGradient/.test(badge) && /start=\{\{ x: 0, y: 0\.5 \}\}/.test(badge) && /end=\{\{ x: 1, y: 0\.5 \}\}/.test(badge),
  'horizontal, de gauche a droite, comme le document le decrit',
);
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
  "LE BOUTON D'ACCUEIL L'EMPLOIE, PLUTOT QUE DE LA REDESSINER",
  /<BadgeVip taille=\{10\} \/>/.test(chips) &&
    !/LinearGradient/.test(chips) &&
    !/borderRadius: 999/.test(chips),
  'une deuxieme copie aurait diverge a la premiere retouche',
);
/* CE QUI BOUGE SUR LA PAGE EMPLOI & VIP, ET CE QUI NE BOUGE PAS. Elle a ete refaite deux fois
 * le 23 decembre et renvoyee deux fois — l'en-tete, puis la barre « Localisation active » :
 * << tu gardes l'ancienne version >>, puis << tu fais pas ca >>. Le 25, le client est revenu
 * sur l'en-tete, capture a l'appui : << par le meme de titre de module, celui-ci >>, en
 * entourant le bouton de l'accueil.
 *
 * La barre a suivi, le meme jour : voir la troisieme partie. */
verifier(
  "LE TITRE DE LA PAGE EST CELUI DU BOUTON QUI L'OUVRE",
  /<BadgeVip taille=\{11\} \/>/.test(page) &&
    /\{t\('jobs\.shortTitle'\)\}/.test(page) &&
    /\{t\('jobs\.vipEt'\)\}/.test(page),
  'les memes clefs et la meme pastille que le bouton, et non une copie qui divergera',
);
verifier(
  "et il n'est plus d'une seule piece",
  !/\{t\('jobs\.headerTitle'\)\}/.test(page),
  "<< Emploi & VIP >> en un seul texte ne peut pas porter la pastille",
);
/* LES DEUX ECRANS NE SE REGARDENT JAMAIS COTE A COTE, alors c'est ce controle qui le fait : la
 * meme pastille, la meme conjonction, le meme nom de module, pris aux memes clefs. Deux
 * compositions ecrites separement auraient diverge au premier changement de teinte. */
verifier(
  'le bouton et le titre puisent aux memes clefs',
  (["jobs\\.shortTitle", "jobs\\.vipEt"] as const).every(
    (cle) => new RegExp(`t\\('${cle}'\\)`).test(page) && new RegExp(`t\\('${cle}'\\)`).test(chips),
  ) && /<BadgeVip/.test(chips),
);

/* ------------------------------------------------------------------ 2 */
console.log('\nLE « & » EST DORE, ET IL EST TRADUIT');

verifier(
  'le bouton le pose entre le mot et la pastille',
  /\{t\('jobs\.shortTitle'\)\}[\s\S]{0,400}?\{t\('jobs\.vipEt'\)\}[\s\S]{0,200}?<BadgeVip/.test(chips),
  "« Emploi », puis « & », puis la pastille : l'ordre de la maquette",
);
verifier(
  "il porte l'or du document sur le fond blanc de l'accueil",
  /color: colors\.vipOr \}\]\}\s*>\s*\{t\('jobs\.vipEt'\)\}/.test(chips) && toutes('vipOr', OR_POINT),
  `${OR_POINT}, l'or sombre — le fond est blanc`,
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
console.log('\nLA BARRE « LOCALISATION ACTIVE » EST UNE CARTE, DETACHEE DES DEUX AUTRES');

const barre = /sousBandeau: \{([\s\S]*?)\n  \},/.exec(page)?.[1] ?? '';
verifier(
  'fond, bordure et arrondi du document',
  /backgroundColor: '#E6F2EA'/.test(barre) && /borderWidth: 1,/.test(barre) && /borderColor: '#BFDCC9'/.test(barre) &&
    /borderRadius: 16/.test(barre),
);
verifier(
  'VINGT-DEUX POINTS LA SEPARENT DES CARTES, seize du rayon de recherche',
  /marginTop: 22/.test(barre) && /marginBottom: 16/.test(barre),
  '<< collee aux deux cartes >> : c est tout le reproche',
);
const cartesHaut = lire('apps/mobile/src/components/CartesEmploiVip.tsx');
verifier(
  'elle est alignee sur les cartes du haut',
  /marginHorizontal: spacing\.md/.test(barre) && /paddingHorizontal: spacing\.md/.test(cartesHaut),
  '<< comme les cartes du haut >> : la meme marge que la leur',
);
verifier(
  'texte vert fonce de quatorze points, puce doree de dix',
  /sousBandeauTexte: \{ color: '#0F5C2E', fontSize: 14/.test(page) && /puceOr: \{ width: 10, height: 10/.test(page),
);
const balises = page.match(/<Text style=\{styles\.sousBandeauTexte\}[^>]*>/g) ?? [];
verifier(
  'AUCUN DE SES DEUX TEXTES NE PEUT PASSER A LA LIGNE',
  balises.length === 2 && balises.every((x) => /numberOfLines=\{1\}/.test(x)),
  'c est ce repli qui l avait fait renvoyer le 23 decembre',
);
verifier(
  'L ACCORD EST CELUI DU DOCUMENT : 0 offre, 1 offre, 2 offres',
  formeNombre('fr', 0) === 'one' && formeNombre('fr-FR', 1) === 'one' && formeNombre('fr', 2) === 'other',
);
verifier(
  'et l anglais garde sa regle',
  formeNombre('en', 0) === 'other' && formeNombre('en', 1) === 'one' && cleNombre('jobs.count', 'fr', 0) === 'jobs.count_one',
);
verifier(
  'la barre passe par lui, et non par le moteur du telephone',
  /accord\('jobs\.count', offres\.length\)/.test(page) && /accord\('jobs\.countMine',/.test(page) &&
    /t\(cleNombre\(cle, i18n\.language, n\), \{ count: n \}\)/.test(page),
);
for (const langue of ['fr', 'en', 'ar', 'dz', 'kab'] as const) {
  const jobs = (JSON.parse(lire(`apps/mobile/src/i18n/locales/${langue}.json`)) as Dico).jobs ?? {};
  verifier(
    `${langue} : les quatre formes existent`,
    ['count_one', 'count_other', 'countMine_one', 'countMine_other'].every((k) => !!jobs[k]?.trim()),
    `« ${jobs.count_one} » / « ${jobs.count_other} »`,
  );
}

/* ------------------------------------------------------------------ */
console.log(
  fautes === 0
    ? "\nLe bouton de l'accueil et le titre de la page qu'il ouvre portent la meme marque, aux\n"
      + "memes clefs, dans les cinq langues — et la barre est une carte detachee des autres.\n"
    : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
