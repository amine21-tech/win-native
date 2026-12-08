/**
 * ================================================================================
 * LA FENETRE DES JOURNEES DE MEMOIRE — synthese du client du 8 decembre, section B
 * ================================================================================
 *
 *   << La photo historique prend tout l'ecran et cache le cadre d'information. CORRIGER :
 *   photo encadree DANS la carte. Affichage 10 secondes a l'ouverture le jour J + bouton
 *   Continuer. 3 dates concernees. >>
 *
 * CE QUE CE CONTROLE EPROUVE, ET CE QU'IL LAISSE A L'AUTRE. verifier-photos-evenements.ts
 * regarde les trois JPEG et la banniere ; celui-ci regarde la DECISION — quelle alerte merite
 * la fenetre, ce qu'il reste a la banniere pendant ce temps, comment le titre se coupe en
 * deux — et il l'eprouve en APPELANT les fonctions, parce qu'elles vivent dans un module qui
 * n'importe ni react-native ni aucune image.
 *
 * LES DEUX PIEGES QU'IL SURVEILLE EN PRIORITE, ET QUI ONT DEJA COUTE UNE APPLICATION :
 *
 *   1. UN `Modal` ARRACHE DE L'ARBRE PENDANT QU'IL EST AFFICHE fige Android et ferme
 *      l'application — 24 octobre sur l'ajout d'un lieu, 19 novembre sur une feuille imbriquee.
 *      On exige donc que `visible` commande, et qu'aucun retour anticipe ne precede le Modal.
 *
 *   2. UNE FONCTION DE FERMETURE RECREEE A CHAQUE RENDU relancerait l'effet des dix secondes a
 *      chaque point GPS : le minuteur repart, la barre d'or revient a plein, et la fenetre ne
 *      se ferme jamais. Rien a l'ecran ne dirait pourquoi. On exige la ref dans le composant ET
 *      le `useCallback` chez l'appelant : l'un protege de l'autre.
 *
 * ON LE LANCE DEPUIS LA RACINE :  npx tsx apps/mobile/scripts/verifier-overlay-commemoratif.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  alerteAvecFenetre,
  alertesHorsFenetre,
  DUREE_OVERLAY_MS,
  enteteDepuisTitre,
  IDS_AVEC_FENETRE,
  progression,
  secondesRestantes,
} from '../src/alertes/overlayCommemoratifRegles';
import { CATALOGUE_EVENEMENTS, type Alerte } from '../src/shared/alertes';

let echecs = 0;
function verifier(nom: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  - ${detail}` : ''}`);
  if (!ok) echecs += 1;
}

const lire = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8');
const sansCommentaires = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

const FENETRE = sansCommentaires(lire('src', 'alertes', 'OverlayCommemoratif.tsx'));
const ACCUEIL = sansCommentaires(lire('app', 'index.tsx'));
const TABLE = lire('src', 'alertes', 'photosEvenements.ts');

const ev = (id: string, active = true): Alerte => ({ type: 'event', id, active });

console.log(`\n${'='.repeat(78)}`);
console.log('TROIS JOURNEES DANS UNE FENETRE, LES NEUF AUTRES DANS LA BANNIERE');
console.log('='.repeat(78));

/* --------------------------------------------------------------------------------
 * 1. QUI A DROIT A LA FENETRE
 * ----------------------------------------------------------------------------- */
console.log('\n  Les trois journees a photo, et elles seules');

verifier(
  'trois identifiants, pas un de plus',
  IDS_AVEC_FENETRE.length === 3,
  IDS_AVEC_FENETRE.join(' · '),
);
for (const id of IDS_AVEC_FENETRE) {
  verifier(
    `${id} ouvre bien la fenetre`,
    alerteAvecFenetre([ev(id)])?.id === id,
    'les trois dates du document : 1er novembre, 20 aout, 5 juillet',
  );
  verifier(
    `et ${id} est une vraie fete du catalogue`,
    CATALOGUE_EVENEMENTS.some((e) => e.id === id),
    'aucun identifiant n a ete invente pour cette fenetre',
  );
  verifier(
    `la table des images lui donne un fichier`,
    new RegExp(`\\b${id}: require\\(`).test(TABLE),
    'une fenetre sans photo ne montrerait rien qu une carte ne montre deja',
  );
}

console.log('\n  NE RIEN CASSER : les neuf autres gardent la banniere, au pixel pres');
const sansFenetre = CATALOGUE_EVENEMENTS.filter((e) => !IDS_AVEC_FENETRE.includes(e.id));
verifier(
  'neuf fetes sur douze ne passent jamais par la fenetre',
  sansFenetre.length === 9,
  sansFenetre.map((e) => e.id).join(' · '),
);
verifier(
  'et aucune d elles ne l ouvre, meme active',
  sansFenetre.every((e) => alerteAvecFenetre([ev(e.id)]) === null),
);
verifier(
  'la table des images et cette liste disent la meme chose',
  CATALOGUE_EVENEMENTS.every(
    (e) => new RegExp(`\\b${e.id}: require\\(`).test(TABLE) === IDS_AVEC_FENETRE.includes(e.id),
  ),
  'une photo ajoutee sans sa ligne ici resterait invisible, et personne ne saurait pourquoi',
);

console.log('\n  Les trois conditions, chacune deja un defaut ailleurs');
verifier(
  "une alerte METEO qui porterait l identifiant nov1 n ouvre rien",
  alerteAvecFenetre([{ type: 'weather', id: 'nov1', active: true } as Alerte]) === null,
  'le controle du 7 decembre sur la banniere, transpose a la fenetre',
);
verifier(
  'une journee INACTIVE n ouvre rien',
  alerteAvecFenetre([ev('nov1', false)]) === null,
  'le fondateur decide ce qu il publie : une fete retiree ne doit pas resurgir',
);
verifier(
  'une alerte event SANS identifiant n ouvre rien',
  alerteAvecFenetre([{ type: 'event', active: true } as Alerte]) === null,
  "et ne jette pas : `id` est facultatif dans le type",
);
verifier(
  'une liste vide rend null',
  alerteAvecFenetre([]) === null,
);

/* --------------------------------------------------------------------------------
 * 2. CE QUI RESTE A LA BANNIERE
 * ----------------------------------------------------------------------------- */
console.log('\n  La banniere ne se tait pas : elle perd la journee, rien d autre');

const feu: Alerte = { type: 'fire', active: true };
const meteo: Alerte = { type: 'weather', active: true, phenomena: ['rain'] };
const unJour = [feu, ev('nov1'), meteo];
const reste = alertesHorsFenetre(unJour);
verifier(
  'un 1er novembre avec un incendie : la carte de l incendie reste',
  reste.length === 2 && reste.includes(feu) && reste.includes(meteo),
  reste.map((a) => a.type).join(' · '),
);
verifier(
  'et la journee de memoire, elle, en sort',
  !reste.some((a) => a.type === 'event'),
  'la montrer deux fois a dix centimetres d ecart serait pire que de ne la montrer qu une fois',
);
verifier(
  "un jour SANS journee a photo, la banniere garde tout",
  alertesHorsFenetre([feu, meteo, ev('fitr')]).length === 3,
  'y compris les neuf fetes sans photo : rien ne change pour elles',
);
verifier(
  "l ordre d origine est conserve",
  alertesHorsFenetre(unJour)[0] === feu,
  'la banniere les fait tourner dans l ordre du document : feu, meteo, fete',
);
verifier(
  'la liste d origine n est jamais modifiee',
  unJour.length === 3,
  'elle vient d un hook partage : la muter ferait disparaitre l alerte ailleurs',
);

/* --------------------------------------------------------------------------------
 * 3. L'EN-TETE : LA DATE EN OR, LE NOM EN BLANC
 * ----------------------------------------------------------------------------- */
console.log("\n  L en-tete se coupe dans le titre DEJA traduit, sans inventer un mot");

verifier(
  'un titre a tiret donne la date puis le nom',
  JSON.stringify(enteteDepuisTitre('20 août 1956 — Congrès de la Soummam')) ===
    JSON.stringify({ date: '20 août 1956', nom: 'Congrès de la Soummam' }),
  'le tiret cadratin est la ponctuation des cinq fichiers de traduction',
);
verifier(
  'un titre SANS tiret se suffit, et le nom est null',
  enteteDepuisTitre('1er Novembre 1954').nom === null,
  'une seconde ligne vide decalerait tout l en-tete',
);
verifier(
  'un titre qui COMMENCE par un tiret ne rend pas une date vide',
  enteteDepuisTitre('— Indépendance').date.length > 0,
  'une traduction mal ponctuee ne doit pas effacer la ligne en or',
);
verifier(
  'un titre qui FINIT par un tiret rend un nom null',
  enteteDepuisTitre('5 juillet 1962 —').nom === null,
);
verifier(
  'les espaces autour du tiret sont manges',
  enteteDepuisTitre('A   —   B').date === 'A' && enteteDepuisTitre('A   —   B').nom === 'B',
);

/* --------------------------------------------------------------------------------
 * 4. LES DIX SECONDES
 * ----------------------------------------------------------------------------- */
console.log('\n  Dix secondes, et le compte a rebours ne saute pas la premiere');

verifier(
  'la duree est celle du document',
  DUREE_OVERLAY_MS === 10_000,
  `${DUREE_OVERLAY_MS} ms`,
);
verifier(
  'a l ouverture, la barre est pleine et il reste dix secondes',
  progression(0) === 1 && secondesRestantes(0) === 10,
);
verifier(
  'a 9,2 secondes restantes on ecrit encore 10, et non 9',
  secondesRestantes(800) === 10,
  'un rebours qui saute sa premiere valeur semble avoir commence sans nous',
);
verifier(
  'a mi-chemin la barre est a moitie',
  Math.abs(progression(5000) - 0.5) < 1e-9 && secondesRestantes(5000) === 5,
);
verifier(
  'a la fin la barre est vide et le compte a zero',
  progression(10_000) === 0 && secondesRestantes(10_000) === 0,
);
verifier(
  'un ecran laisse en veille ne donne pas une barre negative',
  progression(60_000) === 0 && secondesRestantes(60_000) === 0,
  'au reveil, le temps ecoule depasse largement les dix secondes',
);
verifier(
  'une horloge qui RECULE ne donne pas une barre trop large',
  progression(-5000) <= 1 && secondesRestantes(-5000) === 10,
  'changement d heure, ou horloge corrigee par le reseau en pleine animation',
);

/* --------------------------------------------------------------------------------
 * 5. LE PIEGE DU MODAL, ET CELUI DU MINUTEUR
 * ----------------------------------------------------------------------------- */
console.log('\n  Le Modal reste monte : l arracher fige Android et ferme l application');

verifier(
  "c est `visible` qui commande, pas la presence dans l arbre",
  /<Modal visible=\{visible\}/.test(FENETRE),
  'defaut du 24 octobre sur l ajout d un lieu, et du 19 novembre sur une feuille imbriquee',
);
verifier(
  'le composant ne rend JAMAIS null',
  !/return null/.test(FENETRE),
  "un retour anticipe arracherait le Modal pendant qu il s efface",
);
verifier(
  "la derniere alerte est gardee pour la duree de l effacement",
  /const derniere = useRef<Alerte \| null>\(null\);/.test(FENETRE) &&
    /const montree = alerte \?\? derniere\.current;/.test(FENETRE),
  'sinon le contenu disparait d un coup pendant que la fenetre recule en fondu',
);
verifier(
  'le voile est un FRERE de la carte, jamais son parent',
  FENETRE.indexOf('styles.voile') < FENETRE.indexOf('styles.centre'),
  'un Pressable parent vole le toucher a ce qu il contient — defaut du 19 novembre',
);

console.log('\n  Le minuteur ne depend de la discipline de personne');
verifier(
  'le composant lit la sortie dans une ref',
  /const sortir = useRef\(onFermer\);/.test(FENETRE) && /sortir\.current\(\)/.test(FENETRE),
);
verifier(
  "et `onFermer` n est PAS dans les dependances de l effet",
  /\}, \[visible, largeur\]\);/.test(FENETRE),
  'avec lui, chaque rendu du parent relancerait les dix secondes : la fenetre ne fermerait jamais',
);
verifier(
  "l appelant la memorise AUSSI — les deux protections valent mieux qu une",
  /const fermerFenetre = useCallback\(\(\) => setFenetreFermee\(true\), \[\]\);/.test(ACCUEIL),
);
verifier(
  'tout est nettoye au demontage : animation, horloge et minuteur',
  /anim\.stop\(\);/.test(FENETRE) &&
    /clearInterval\(horloge\);/.test(FENETRE) &&
    /clearTimeout\(fin\);/.test(FENETRE),
  'une fenetre fermee a la main laisserait sinon son minuteur courir',
);

console.log("\n  La barre tourne sur le fil natif, et par la gauche");
verifier(
  'elle anime `scaleX`, pas une largeur',
  /transform: \[\{ scaleX: largeur \}\]/.test(FENETRE) && /useNativeDriver: true/.test(FENETRE),
  "une largeur animee fait travailler le fil JavaScript pendant dix secondes au demarrage",
);
verifier(
  "et elle se vide par la gauche",
  /transformOrigin: 'left'/.test(FENETRE),
  'sans cela elle retrecirait par les deux bouts, vers son centre',
);

console.log("\n  Aucun mot nouveau n a ete invente");
verifier(
  'le bouton reutilise une traduction qui existe dans les cinq langues',
  /t\('alertes\.fermer'\)/.test(FENETRE),
  "les cinq valeurs sont celles, attestees, de qibla.close",
);
for (const langue of ['fr', 'en', 'ar', 'dz', 'kab']) {
  const json = JSON.parse(lire('src', 'i18n', 'locales', `${langue}.json`)) as {
    alertes: Record<string, unknown>;
    qibla: Record<string, unknown>;
  };
  verifier(
    `${langue} : alertes.fermer existe et vaut le mot deja relu`,
    typeof json.alertes.fermer === 'string' && json.alertes.fermer === json.qibla.close,
    "recopie, jamais traduit par nos soins",
  );
}
verifier(
  'le compte a rebours est un NOMBRE, lisible dans les cinq langues',
  /\{secondesRestantes\(ecoule\)\} s/.test(FENETRE),
  "ecrire << Fermeture dans 7 secondes >> aurait demande d inventer du kabyle et du derija",
);

console.log('\n  La fenetre est branchee a l accueil, et une seule fois par lancement');
verifier(
  'l accueil calcule qui a droit a la fenetre',
  /const alerteFenetre = alerteAvecFenetre\(alertesOfficielles\);/.test(ACCUEIL),
);
verifier(
  'la banniere recoit ce qui RESTE, et non la liste entiere',
  /alertes=\{alertesBanniere\}/.test(ACCUEIL) && !/alertes=\{alertesOfficielles\}/.test(ACCUEIL),
);
/* LES DEUX PRESENTATIONS SONT VOULUES, ET C'EST LE CLIENT QUI L'A TRANCHE LE 8 DECEMBRE AU
 * SOIR, telephone en main : << la premiere image elle est bien, mais la deuxieme on doit la
 * recadrer >>. La fenetre annonce la journee a l'ouverture, la carte verte la garde ensuite.
 *
 * CE QUI EST INTERDIT EST DE LES MONTRER EN MEME TEMPS, a dix centimetres d'ecart. Donc on
 * eprouve `alerteCommemorative` — << la fenetre est-elle encore ouverte >> — et non
 * `alerteFenetre`, qui dirait seulement qu'un tel jour existe et retirerait la carte pour de
 * bon. Les deux noms ne different que par leur duree de vie, et le typecheck ne voit rien :
 * les deux sont des `Alerte | null`. */
verifier(
  'la journee quitte la banniere TANT QUE la fenetre est ouverte, et y revient ensuite',
  /const alertesBanniere = alerteCommemorative$/m.test(ACCUEIL)
    && !/const alertesBanniere = alerteFenetre/.test(ACCUEIL),
  'les deux presentations sont demandees ; seule leur superposition est un defaut',
);
verifier(
  'une fois fermee, elle ne revient qu au prochain demarrage',
  /fenetreFermee \? null : alerteFenetre/.test(ACCUEIL),
  "l ecran se redessine a chaque point GPS : sans cet etat elle se rouvrirait en roulant",
);

console.log('');
if (echecs > 0) {
  console.log(`A CORRIGER : ${echecs} verification(s) en echec.`);
  process.exit(1);
}
console.log('La fenetre des trois journees tient, et les neuf autres fetes sont intactes.');
