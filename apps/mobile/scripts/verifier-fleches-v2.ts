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
 * CE FICHIER NE COUVRE QUE LA PAGE 2 POUR L'INSTANT, et il le dit plutot que de laisser croire
 * que les trois sont faites. Un controle vert sur un sujet qu'il ne touche pas est le pire
 * defaut qu'un verificateur puisse avoir : c'est la lecon du 1er decembre, ou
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
titre('PAGES 1 ET 3 — PAS ENCORE APPLIQUEES, ET CE FICHIER NE PRETEND PAS LE CONTRAIRE');
console.log(
  [
    '  PAGE 1  la petite fleche BLANCHE du cote oppose, et la suppression de celle qui',
    '          doublait la direction de la grande. La seconde moitie attend une reponse :',
    '          sa capture entoure la RANGEE DE VOIES, qui vient de trois autres documents.',
    '  PAGE 3  la photo du lieu a l arrivee.',
    '',
    '  Aucun controle vert ne porte sur ces deux pages. Quand elles seront faites, leurs',
    '  regles viendront ici, et ce paragraphe disparaitra.',
  ].join('\n'),
);

console.log('');
if (echecs > 0) {
  console.log(`A CORRIGER : ${echecs} verification(s) en echec.`);
  process.exit(1);
}
console.log('Le halo brule desormais jusqu au virage, et plus jusqu au seuil.');
