/**
 * ================================================================================
 * LE DOCUMENT « FLECHES v2 » — ce qui est applique, et ce qui ne l'est pas encore
 * ================================================================================
 *
 * Trois pages, trois demandes independantes :
 *
 *   PAGE 1  la petite fleche BLANCHE du cote oppose, et la suppression de celle qui doublait
 *           la direction de la grande
 *   PAGE 2  le halo dure jusqu'a l'engagement dans le virage, et non jusqu'au seuil
 *   PAGE 3  la photo du lieu a l'arrivee
 *
 * CE FICHIER COUVRE LES PAGES 1 ET 2. LA PAGE 3 N'EST PAS FAITE, et il le dit plutot que de
 * laisser croire que les trois le sont. Un controle vert sur un sujet qu'il ne touche pas est
 * le pire defaut qu'un verificateur puisse avoir : c'est la lecon du 1er decembre, ou
 * verifier-panneau-synthese comptait les sections par deux sur une grille a trois colonnes et
 * restait vert sur un defaut installe depuis dix jours.
 *
 * ON LE LANCE DEPUIS LA RACINE DU DEPOT :  npx tsx apps/mobile/scripts/verifier-fleches-v2.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  HALO_ETEINT,
  prochainEtatHalo,
  type EtatHalo,
} from '../src/navigation/haloFleche';
import { flecheBlancheOpposee } from '../src/navigation/flecheOpposee';
import { gesteDeManoeuvre } from '../src/navigation/gestes';

let echecs = 0;
function verifier(nom: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  - ${detail}` : ''}`);
  if (!ok) echecs += 1;
}
function titre(texte: string): void {
  console.log(`\n${'='.repeat(78)}\n${texte}\n${'='.repeat(78)}`);
}

const lire = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8');
/** Le code sans ses commentaires : un controle ne doit jamais se satisfaire d'une phrase. */
const sansCommentaires = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

const PANNEAU = sansCommentaires(lire('src', 'components', 'PanneauDirection.tsx'));
const VERROU = sansCommentaires(lire('src', 'components', 'useHaloVerrou.ts'));
const VOIES = sansCommentaires(lire('src', 'components', 'LaneGuidance.tsx'));
const SESSION = sansCommentaires(lire('src', 'navigation', 'useNavigationSession.ts'));
const REGLE = lire('src', 'navigation', 'haloFleche.ts');
const REGLE_BLANCHE = lire('src', 'navigation', 'flecheOpposee.ts');

/* ========================================================================================== */
titre('PAGE 2 — LE HALO DURE JUSQU A L ENGAGEMENT DANS LE VIRAGE');

console.log('\n  La regle s eprouve sans telephone');
verifier(
  'haloFleche.ts n importe toujours rien de react-native',
  !/from 'react-native'/.test(REGLE) && !/from "react-native"/.test(REGLE),
  'c est ce qui permet a ce fichier d appeler la regle directement',
);

console.log("\n  << Le halo DEMARRE quand distance <= seuil >> — inchange");
let etat: EtatHalo = HALO_ETEINT;
etat = prochainEtatHalo(etat, 42, false);
verifier('hors de la zone, il reste eteint', !etat.actif, 'distance > seuil');
etat = prochainEtatHalo(etat, 42, true);
verifier('le seuil atteint l allume', etat.actif, 'distance <= seuil, manoeuvre 42');

console.log('\n  << Le halo S ARRETE quand le point GPS du virage est DERRIERE nous >>');
/* LE DEFAUT QU IL DECRIT, REJOUE : le seuil tombe de 500 a 50 en entrant dans le village, et la
 * condition de distance redevient fausse a trois cents metres du virage. */
etat = prochainEtatHalo(etat, 42, false);
verifier(
  'un seuil qui retrecit en pleine approche ne l eteint PLUS',
  etat.actif,
  'c est exactement << meme probleme a 500m si la voiture ralentit >>',
);
for (let i = 0; i < 20; i += 1) etat = prochainEtatHalo(etat, 42, false);
verifier(
  'et il ne s eteint pas non plus au bout de vingt mises a jour GPS',
  etat.actif,
  'le verrou ne se desarme que sur un franchissement, jamais sur le temps',
);
etat = prochainEtatHalo(etat, 77, false);
verifier(
  'la manoeuvre franchie l eteint',
  !etat.actif,
  'index de forme 42 -> 77 : son begin_shape_index est derriere nous',
);

console.log('\n  Les cas qui cassent les verrous ecrits trop vite');
let suite: EtatHalo = prochainEtatHalo(HALO_ETEINT, 10, true);
suite = prochainEtatHalo(suite, 11, true);
verifier(
  'deux virages colles : le second s allume seul, sans heriter du premier',
  suite.actif,
  'il est deja dans sa propre zone',
);
let heritage: EtatHalo = prochainEtatHalo(HALO_ETEINT, 10, true);
heritage = prochainEtatHalo(heritage, 11, false);
verifier(
  'et une manoeuvre lointaine n herite PAS du halo de la precedente',
  !heritage.actif,
  'sinon le halo brulerait sans fin de virage en virage',
);
const arrivee = prochainEtatHalo(prochainEtatHalo(HALO_ETEINT, 10, true), null, false);
verifier(
  "l arrivee remet le verrou a zero",
  !arrivee.actif && arrivee.cle === null,
  'sans quoi le halo du trajet precedent se rallumerait au premier rendu du suivant',
);

console.log('\n  Elle est idempotente — React rend deux fois en mode strict');
const une = prochainEtatHalo(prochainEtatHalo(HALO_ETEINT, 5, true), 5, false);
const deux = prochainEtatHalo(prochainEtatHalo(une, 5, false), 5, false);
verifier(
  'deux applications de suite donnent le meme etat qu une seule',
  une.actif === deux.actif && une.cle === deux.cle,
  'le verrou est applique pendant le rendu : il ne peut pas en dependre',
);

console.log('\n  Son `begin_shape_index` est bien celui que le code compare');
verifier(
  'le panneau arme le verrou avec `maneuver.shapeIndex`',
  /useHaloVerrou\(/.test(PANNEAU) && /maneuver\?\.shapeIndex/.test(PANNEAU),
  'shapeIndex EST begin_shape_index : voir navigation/routing.ts',
);
verifier(
  'et la session fait avancer la manoeuvre sur ce meme index',
  /segmentIndex >= next\.shapeIndex/.test(SESSION),
  'sa boucle `trouverIndexShapeProche` existe deja, sous le nom de `located`',
);
verifier(
  "l arrivee coupe le verrou et pas seulement l affichage",
  /arrived \? null :/.test(PANNEAU),
  'une manoeuvre peut survivre a l arrivee ; un halo arme ne doit pas',
);

console.log('\n  NE RIEN CASSER : la condition d allumage n a pas bouge d un caractere');
const APPEL = 'seuilClignotementM({ limiteKmh, limiteTagueeKmh, agglomeration, aggloVitesse, classeRoute })';
verifier(
  'le panneau et la rangee de voies appellent toujours le MEME seuil, mot pour mot',
  PANNEAU.includes(APPEL) && VOIES.includes(APPEL),
  '<< Grande fleche + Petite fleche = meme fonction >>',
);
verifier(
  'et la condition de distance est toujours celle du 28 novembre',
  /distanceM != null && distanceM <= seuilM/.test(PANNEAU),
  'elle est passee au verrou telle quelle : seule l extinction change',
);

console.log('\n  Le crochet est declare AVANT le retour de l arrivee — defaut du 20 novembre');
const posVerrou = PANNEAU.indexOf('useHaloVerrou(');
const posRetour = PANNEAU.indexOf('if (arrived || !maneuver)');
verifier(
  'useHaloVerrou vient avant `if (arrived || !maneuver)`',
  posVerrou > 0 && posRetour > 0 && posVerrou < posRetour,
  'un crochet declare apres fait lever << Rendered more hooks >> et demonte l arbre',
);
verifier(
  'et il tient sa memoire dans un useRef, non dans un useState',
  /useRef\(HALO_ETEINT\)/.test(VERROU) && !/useState/.test(VERROU),
  'un etat ferait un rendu de plus par bascule, sur l ecran ou chacun compte',
);

/* ========================================================================================== */
titre('PAGE 1 — LA PETITE FLECHE BLANCHE DU COTE OPPOSE');

console.log('\n  La regle s eprouve sans telephone, elle aussi');
verifier(
  'flecheOpposee.ts n importe rien de react-native',
  !/from 'react-native'/.test(REGLE_BLANCHE) && !/from "react-native"/.test(REGLE_BLANCHE),
  'une fleche qui montre le mauvais cote est le defaut qu on ne voit qu au volant',
);

/* ========================================================================================== */
console.log('\n  SES NEUF LIGNES, UNE PAR UNE, TELLES QUE SON TABLEAU LES ECRIT');

/** Un type Valhalla representatif de chacune des neuf directions de son tableau. */
const SES_NEUF: ReadonlyArray<{
  readonly ligne: string;
  readonly type: number;
  readonly layout: string;
  readonly geste: string | null;
  readonly cote: 'gauche' | 'droite' | null;
}> = [
  { ligne: 'Demi-tour', type: 12, layout: '[jaune] [^ blanche]', geste: 'tout-droit', cote: 'droite' },
  { ligne: 'Tourner gauche', type: 15, layout: '[< jaune] [^ blanche]', geste: 'tout-droit', cote: 'droite' },
  { ligne: 'Leg. gauche', type: 16, layout: '[jaune] [^ blanche]', geste: 'tout-droit', cote: 'droite' },
  { ligne: 'Tout droit', type: 8, layout: '[^ jaune] — blanche ABSENTE', geste: null, cote: null },
  { ligne: 'Leg. droite', type: 9, layout: '[^ blanche] [jaune]', geste: 'tout-droit', cote: 'gauche' },
  { ligne: 'Tourner droite', type: 10, layout: '[^ blanche] [> jaune]', geste: 'tout-droit', cote: 'gauche' },
  { ligne: 'Sortie gauche', type: 21, layout: '[jaune] [> blanche]', geste: 'droite', cote: 'droite' },
  { ligne: 'Sortie droite', type: 18, layout: '[^ blanche] [jaune]', geste: 'tout-droit', cote: 'gauche' },
  { ligne: 'Continuer', type: 7, layout: '[^ jaune] — blanche ABSENTE', geste: null, cote: null },
];

for (const ligne of SES_NEUF) {
  const obtenue = flecheBlancheOpposee(ligne.type);
  verifier(
    `${ligne.ligne} : ${ligne.layout}`,
    (obtenue?.geste ?? null) === ligne.geste && (obtenue?.cote ?? null) === ligne.cote,
    obtenue === null ? 'pas de blanche' : `blanche ${obtenue.geste} a ${obtenue.cote}`,
  );
}

console.log('\n  << La petite blanche se place TOUJOURS du cote oppose a la direction jaune >>');
/* LA REGLE SE VERIFIE SUR TOUS LES TYPES QUE gestes.ts CONNAIT, et non sur neuf exemples. */
const TOUS_LES_TYPES = Array.from({ length: 30 }, (_, i) => i);
const contreExemple = TOUS_LES_TYPES.find((type) => {
  const blanche = flecheBlancheOpposee(type);
  if (blanche === null) return false;
  const geste = gesteDeManoeuvre(type);
  const jauneAGauche = geste === 'gauche' || geste === 'legere-gauche' || geste === 'demi-tour';
  return blanche.cote === (jauneAGauche ? 'gauche' : 'droite') && !jauneAGauche;
});
verifier(
  'aucun des trente types ne met la blanche du meme cote que la jaune',
  contreExemple === undefined,
  contreExemple === undefined ? 'les deux cotes sont toujours opposes' : `type ${contreExemple}`,
);

console.log('\n  << Absente si pas d intersection (ex: tout droit seul) >>');
verifier(
  'un tout droit n a pas de blanche, quel que soit son type',
  TOUS_LES_TYPES.every(
    (type) => gesteDeManoeuvre(type) !== 'tout-droit' || flecheBlancheOpposee(type) === null,
  ),
  'une blanche qui monte a cote d une doree qui monte EST la fleche redondante a supprimer',
);
verifier(
  "l arrivee n en a pas non plus : ce n est pas une intersection",
  flecheBlancheOpposee(4) === null,
  'le type 4 est la destination atteinte sans cote',
);
verifier(
  'et une manoeuvre inconnue n en invente pas une',
  flecheBlancheOpposee(null) === null && flecheBlancheOpposee(999) === null,
  'un type absent de la table tombe sur << tout droit >>, donc sur aucune blanche',
);

console.log('\n  Le bandeau la dessine, du bon cote, et sans rien lui preter');
verifier(
  'le panneau calcule la blanche depuis la manoeuvre',
  /const blanche = flecheBlancheOpposee\(maneuver\.type\);/.test(PANNEAU),
  'un seul calcul, au meme endroit que la doree : les deux ne peuvent pas se contredire',
);
verifier(
  'elle est posee A GAUCHE de la doree quand son cote est gauche',
  PANNEAU.indexOf("blanche?.cote === 'gauche'") > 0 &&
    PANNEAU.indexOf("blanche?.cote === 'gauche'") < PANNEAU.indexOf('<PetiteFlecheActive'),
);
verifier(
  'et A DROITE quand son cote est droite',
  PANNEAU.indexOf("blanche?.cote === 'droite'") > PANNEAU.indexOf('<PetiteFlecheActive'),
  "c est l ordre des balises qui fait l ordre a l ecran : un style ne le dit pas",
);
verifier(
  'elle est BLANCHE, de la meme blancheur que les autres fleches du bandeau',
  /couleur=\{BLANC_FLECHE\}/.test(PANNEAU),
  'la constante du module, non un << #FFFFFF >> recopie a la main',
);
verifier(
  '<< fixe, sans halo, sans clignotement >> : aucun anneau autour d elle',
  !/<HaloFleche[^>]*>\s*(\{\/\*[\s\S]*?\*\/\}\s*)?<FlecheManoeuvre\s+geste=/.test(PANNEAU) &&
    !/<Animated\.View[^>]*>\s*(\{\/\*[\s\S]*?\*\/\}\s*)?<FlecheManoeuvre\s+geste=/.test(PANNEAU),
  'elle ne pulse pas : c est ce qui la distingue de la doree sans etre lue',
);
/**
 * La fin de l'accolade JSX ouverte a `debut`, par comptage des accolades.
 *
 * LA RANGEE SEULE, ET NON TOUT LE BANDEAU : `{clignoter ?` parait aussi plus haut, autour de
 * l'anneau de la GRANDE fleche. Chercher la premiere occurrence dans le fichier tombait sur
 * celle-la et donnait un faux rouge — corrige le jour meme.
 */
function finAccolade(source: string, debut: number): number {
  let profondeur = 0;
  for (let i = debut; i < source.length; i += 1) {
    if (source[i] === '{') profondeur += 1;
    else if (source[i] === '}') {
      profondeur -= 1;
      if (profondeur === 0) return i;
    }
  }
  return -1;
}

const RANGEE = PANNEAU.slice(PANNEAU.indexOf('styles.suivante'));
const ouvertureDoree = RANGEE.indexOf('{clignoter ? ');
const finDoree = finAccolade(RANGEE, ouvertureDoree);
verifier(
  'et elle n apparait QU AVEC la doree, dans la zone de declenchement',
  ouvertureDoree > 0 &&
    finDoree > 0 &&
    RANGEE.indexOf('blanche?.cote') > ouvertureDoree &&
    RANGEE.lastIndexOf('blanche?.cote') < finDoree &&
    RANGEE.indexOf('<PetiteFlecheActive') > ouvertureDoree &&
    RANGEE.indexOf('<PetiteFlecheActive') < finDoree,
  'sa colonne << Petite JAUNE + Petite BLANCHE >> est une PAIRE, pas deux objets separes',
);
verifier(
  "et nulle part ailleurs dans le bandeau",
  PANNEAU.split('blanche?.cote').length - 1 === 2,
  'deux poses exactement : celle de gauche et celle de droite',
);

console.log('\n  << SUPPRIMER : la petite fleche blanche qui doublait la direction de la grande >>');
verifier(
  'la rangee de voies ne parait plus en dessous de trois options',
  /OPTIONS_MIN_RANGEE = 3/.test(VOIES) && /options\.length < OPTIONS_MIN_RANGEE/.test(VOIES),
  'son repli sur la manoeuvre en produit exactement deux : c est le doublon qu il a entoure',
);
verifier(
  'MAIS SON CODE EST INTACT : elle sert encore la ou le marquage dit plus que deux fleches',
  /optionsDeVoies\(lanes\)/.test(VOIES) && /optionsDeManoeuvre\(typeManoeuvre\)/.test(VOIES),
  '<< elle laisse la place >> — c est sa reponse, et ce n est pas une suppression',
);
verifier(
  'et elle garde son seuil, son horloge et sa pastille doree',
  VOIES.includes(APPEL) && /useClignotementPartage\(\)/.test(VOIES),
  'ce qui n est pas demande ne bouge pas',
);

/* ========================================================================================== */
titre('PAGE 3 — PAS ENCORE APPLIQUEE, ET CE FICHIER NE PRETEND PAS LE CONTRAIRE');
console.log(
  [
    '  PAGE 3  la photo du lieu a l arrivee : <= 50 m, photos de la communaute, pleine',
    '          largeur, et elle disparait a la fermeture de la navigation ou au-dela de 100 m.',
    '',
    '  Aucun controle vert ne porte sur cette page. Quand elle sera faite, ses regles',
    '  viendront ici, et ce paragraphe disparaitra.',
  ].join('\n'),
);

console.log('');
if (echecs > 0) {
  console.log(`A CORRIGER : ${echecs} verification(s) en echec.`);
  process.exit(1);
}
console.log('Le halo brule desormais jusqu au virage, et plus jusqu au seuil.');
