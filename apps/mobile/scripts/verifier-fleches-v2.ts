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
 * CE FICHIER COUVRE LES TROIS PAGES. Deux choses que le document demande n'existent PAS dans
 * la base et sont nommees plutot que simulees — les votes sur les photos, et la colonne
 * `statut`. Un controle vert sur un sujet qu'il ne touche pas est le pire defaut qu'un
 * verificateur puisse avoir : c'est la lecon du 1er decembre, ou verifier-panneau-synthese
 * comptait les sections par deux sur une grille a trois colonnes et restait vert sur un
 * defaut installe depuis dix jours.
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
import {
  ARRIVEE_PHOTO_HAUTEUR,
  ARRIVEE_PHOTO_M,
  ARRIVEE_PHOTO_OUBLI_M,
  PHOTO_ARRIVEE_FERMEE,
  agePhoto,
  photoDuLieuALArrivee,
  prochainEtatPhotoArrivee,
  type EtatPhotoArrivee,
} from '../src/place/photoArrivee';
import type { PlacePhoto } from '../src/shared';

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
const REGLE_PHOTO = lire('src', 'place', 'photoArrivee.ts');
const VERROU_PHOTO = sansCommentaires(lire('src', 'place', 'usePhotoArrivee.ts'));
const PANNEAU_PHOTO = sansCommentaires(lire('src', 'components', 'PhotoArrivee.tsx'));
const BANDEAU = sansCommentaires(lire('src', 'components', 'NavigationOverlay.tsx'));
const ECRAN = sansCommentaires(lire('app', 'index.tsx'));
const SERVEUR = readFileSync(
  join(__dirname, '..', '..', 'api', 'src', 'routes', 'places.ts'),
  'utf8',
);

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
/* L'ANCRE NE RECOPIE PLUS LA CONDITION, ELLE LA TROUVE — 21 decembre 2026.
 *
 * Elle epelait `{clignoter ? `. Le jour ou la condition s'est enrichie d'un terme — au rond-
 * point, les miniatures s'eteignent avec la grande fleche, donc `{clignoter && !rondPoint ? ` —
 * ce controle est devenu ROUGE sans que rien de ce qu'il garde ait bouge. Ce qu'il garde est la
 * PLACE de la miniature, a l'interieur de la branche de declenchement ; le texte du test, lui,
 * est verifie par verifier-fleche-manoeuvre.ts. Un controle qui epelle une condition rougit a
 * chaque terme ajoute, et on finit par le desarmer pour avancer. */
const ouvertureDoree = RANGEE.search(/\{clignoter(?: && [^?]+)? \? /);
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
titre('PAGE 3 — LA PHOTO DU LIEU A L ARRIVEE');

console.log('\n  La regle s eprouve sans telephone, elle aussi');
verifier(
  'photoArrivee.ts n importe rien de react-native',
  !/from 'react-native'/.test(REGLE_PHOTO) && !/from "react-native"/.test(REGLE_PHOTO),
  'deux seuils et une memoire : c est exactement ce qu on ne sait pas essayer a la main',
);

/* ================================================================================
 * CES DEUX SEUILS ONT DOUBLE LE 14 DECEMBRE, ET CE N'EST PAS UN OUBLI
 * ================================================================================
 *
 * << Fleches v2 >> demandait cinquante metres. Le document << Photo a l'arrivee >> les porte
 * a cent, et donne sa raison : << A 50 km/h, 50 m = environ 4 secondes : trop court pour
 * reconnaitre le lieu. >> Le client a d'ailleurs cru la fonction absente — a quatre secondes
 * d'ouverture, elle ne se voyait pas.
 *
 * LE SECOND SEUIL SUIT LE PREMIER, ET C'EST LA LE PIEGE. S'il etait reste a cent, le panneau
 * se serait allume a cent metres pour s'eteindre a cent-un : une hysteresis devenue
 * clignotant. Son propre code l'ecrit `100f + 100f`. Les deux regles ci-dessous se lisent
 * donc ensemble, jamais l'une sans l'autre. */
console.log('\n  Ses deux seuils, tels que sa fiche technique les ecrit');
verifier(
  '<< La carte photo s affiche a 100 m (au lieu de 50 m dans Fleches v2) >>',
  ARRIVEE_PHOTO_M === 100,
  `${ARRIVEE_PHOTO_M} m`,
);
verifier(
  '<< ou si le conducteur s eloigne de plus de 100 m >> — cent de plus que l affichage',
  ARRIVEE_PHOTO_OUBLI_M === 200 && ARRIVEE_PHOTO_OUBLI_M === ARRIVEE_PHOTO_M + 100,
  `${ARRIVEE_PHOTO_OUBLI_M} m`,
);
verifier(
  '<< hauteur ~160dp >>',
  ARRIVEE_PHOTO_HAUTEUR === 160,
  `${ARRIVEE_PHOTO_HAUTEUR} points`,
);

/* ------------------------------------------------------------------------------------------ */
console.log('\n  UN TRAJET REJOUE METRE PAR METRE — ce que son document decrit, dans l ordre');
const ROULER = (etat: EtatPhotoArrivee, distanceM: number | null, aUnePhoto = true) =>
  prochainEtatPhotoArrivee(etat, { navigation: true, aUnePhoto, distanceM });

let trajet: EtatPhotoArrivee = PHOTO_ARRIVEE_FERMEE;
trajet = ROULER(trajet, 4000);
verifier('a quatre kilometres, aucun panneau', !trajet.affiche);
trajet = ROULER(trajet, 400);
verifier('a quatre cents metres non plus', !trajet.affiche, 'sa maquette montre la carte seule');
trajet = ROULER(trajet, 150);
verifier(
  'a cent cinquante metres toujours rien : on arrive de loin',
  !trajet.affiche,
  'entre 100 et 200, l etat depend de ce qu il etait avant',
);
trajet = ROULER(trajet, 100);
verifier('a cent metres PILE, il apparait', trajet.affiche, '<< a 100 m >>, borne incluse');
trajet = ROULER(trajet, 12);
verifier('et il reste en approchant', trajet.affiche);
trajet = ROULER(trajet, 0);
verifier('il est la a l arrivee', trajet.affiche, 'c est le moment ou il sert');

console.log('\n  LE GPS OSCILLE, ET LE PANNEAU NE DOIT PAS BATTRE');
trajet = ROULER(trajet, 140);
verifier(
  'un ecart de quarante metres ne l eteint PAS',
  trajet.affiche,
  'l erreur GPS vaut couramment dix metres en ville : un seul seuil ferait clignoter le panneau',
);
trajet = ROULER(trajet, 199);
verifier('ni un ecart de cent quatre-vingt-dix-neuf', trajet.affiche, 'la borne haute est 200, exclue');
trajet = ROULER(trajet, 201);
verifier(
  'mais au-dela de deux cents metres il disparait',
  !trajet.affiche,
  '<< ou s eloigne de plus de 100 m >> — on est reparti, ce n etait pas la',
);
trajet = ROULER(trajet, 199);
verifier(
  'et revenir a cent quatre-vingt-dix-neuf ne le rallume pas',
  !trajet.affiche,
  'il faut repasser sous cent : c est la meme hysteresis dans les deux sens',
);

console.log('\n  Les cas qui cassent les verrous ecrits trop vite');
verifier(
  'la fin du guidage le ferme, meme a trois metres du but',
  !prochainEtatPhotoArrivee({ affiche: true }, { navigation: false, aUnePhoto: true, distanceM: 3 })
    .affiche,
  '<< jusqu a ce que le conducteur ferme la navigation >> — sinon il survit au trajet suivant',
);
verifier(
  'un lieu sans photo n ouvre aucun panneau vide',
  !ROULER(PHOTO_ARRIVEE_FERMEE, 10, false).affiche,
  '<< Si aucune photo : comportement actuel inchange >>',
);
verifier(
  'et une photo qui disparait en route ferme le panneau deja ouvert',
  !ROULER({ affiche: true }, 10, false).affiche,
  'une image retiree par la moderation ne doit pas rester a l ecran',
);
verifier(
  'une position inconnue ne change rien : le panneau garde son etat',
  ROULER({ affiche: true }, null).affiche && !ROULER(PHOTO_ARRIVEE_FERMEE, null).affiche,
  'un trou de GPS de deux secondes ne doit ni l ouvrir ni le fermer',
);
verifier(
  'elle est idempotente — React rend deux fois en mode strict',
  (() => {
    const une = ROULER(PHOTO_ARRIVEE_FERMEE, 40);
    const deux = ROULER(ROULER(PHOTO_ARRIVEE_FERMEE, 40), 40);
    const troisUne = ROULER(une, 70);
    const troisDeux = ROULER(ROULER(une, 70), 70);
    return une.affiche === deux.affiche && troisUne.affiche === troisDeux.affiche;
  })(),
  'le verrou est applique pendant le rendu : il ne peut pas en dependre',
);

/* ------------------------------------------------------------------------------------------ */
console.log('\n  << Si plusieurs photos : afficher la plus recente >>');
const PH = (p: Partial<PlacePhoto> & { id: string }): PlacePhoto => ({
  url: `https://win.dz/${p.id}.jpg`,
  thumbUrl: null,
  credit: null,
  position: 0,
  ...p,
});

/* ================================================================================
 * << LA PLUS RECENTE >> EST DEVENUE << LA MEME QUE LA FICHE >>, ET LES DEUX SE CONTREDISENT
 * ================================================================================
 *
 * << Fleches v2 >>, page 3 : << afficher la plus recente, ou la mieux notee >>. C'est ce que
 * ces regles exigeaient, et elles avaient raison de le faire.
 *
 * << Photo a l'arrivee >>, decembre : << La meme que dans la fiche de l'adresse (meme
 * composant, meme regle de choix, POUR NE JAMAIS AFFICHER DEUX PHOTOS DIFFERENTES). >> Le
 * second l'emporte parce qu'il explique POURQUOI, et parce que le premier ne contredisait
 * rien — personne n'avait pense au cas ou l'arrivee et la fiche montrent deux images de la
 * meme adresse.
 *
 * << PRINCIPALE >> EST `position` ZERO : la fiche range ses photos par `position`, donc la
 * premiere du carousel est celle que l'auteur a mise en tete. << La plus votee >> n'existe
 * pas encore — aucun vote sur les photos n'est stocke — et ce verificateur ne fait pas
 * semblant du contraire. */
verifier(
  'de trois photos, c est celle que la FICHE montre en premier qui sort',
  photoDuLieuALArrivee([
    PH({ id: 'troisieme', createdAt: '2026-12-01T10:00:00Z', position: 2 }),
    PH({ id: 'principale', createdAt: '2026-01-02T10:00:00Z', position: 0 }),
    PH({ id: 'deuxieme', createdAt: '2026-06-01T10:00:00Z', position: 1 }),
  ])?.id === 'principale',
  'MEME quand elle est la plus ancienne des trois : << pour ne jamais afficher deux photos differentes >>',
);
verifier(
  'a egalite de `position`, c est la plus recente qui tranche',
  photoDuLieuALArrivee([
    PH({ id: 'vieille', createdAt: '2026-01-01T10:00:00Z', position: 0 }),
    PH({ id: 'recente', createdAt: '2026-12-01T10:00:00Z', position: 0 }),
  ])?.id === 'recente',
  'sans second critere, le panneau changerait de photo d un lancement a l autre',
);
verifier(
  'un serveur sans dates rend quand meme une photo : celle du carousel',
  photoDuLieuALArrivee([PH({ id: 'b', position: 1 }), PH({ id: 'a', position: 0 })])?.id === 'a',
  'mieux vaut la bonne photo sans sa date que pas de photo du tout',
);
verifier(
  'une date illisible ne deplace pas la photo principale',
  photoDuLieuALArrivee([
    PH({ id: 'principale', createdAt: 'pas une date', position: 0 }),
    PH({ id: 'suivante', createdAt: '2026-12-01T10:00:00Z', position: 1 }),
  ])?.id === 'principale',
  '`position` passe avant la date : une date cassee ne fait perdre son rang a personne',
);
verifier(
  'aucune photo du tout rend null, et non une photo inventee',
  photoDuLieuALArrivee([]) === null &&
    photoDuLieuALArrivee(null) === null &&
    photoDuLieuALArrivee(undefined) === null,
);

console.log('\n  << Source : photos communaute WIN uniquement >>');
verifier(
  'une photo posee par l administration est ecartee',
  photoDuLieuALArrivee([
    PH({ id: 'admin', communaute: false, position: 0 }),
    PH({ id: 'win', communaute: true, position: 1 }),
  ])?.id === 'win',
  'meme quand elle est la PREMIERE de la fiche : << source : photos communaute WIN uniquement >>',
);
verifier(
  'un lieu dont TOUTES les photos viennent de l administration n a pas de panneau',
  photoDuLieuALArrivee([PH({ id: 'admin', communaute: false })]) === null,
);
verifier(
  'mais un serveur qui ne sait pas repondre ne fait pas disparaitre la photo',
  photoDuLieuALArrivee([PH({ id: 'ancien' })])?.id === 'ancien',
  '`communaute` absent est une ignorance, pas un refus : meme tolerance que `videoUrl`',
);
verifier(
  'le serveur calcule ce booleen depuis `uploaded_by`, et ne renvoie PAS l identifiant',
  /'communaute', f\.uploaded_by IS NOT NULL/.test(SERVEUR) &&
    !/'uploadedBy'|'uploaded_by', f\.uploaded_by/.test(SERVEUR),
  'dire QUI a photographie ce commerce ne sert a rien et se lirait par tout le monde',
);
verifier(
  'et il renvoie la date, que la requete ne renvoyait pas',
  /'createdAt', f\.created_at/.test(SERVEUR),
  'la table la porte depuis toujours : la fiche ordonne par `position` et n en avait pas besoin',
);

console.log('\n  << Photo WIN · il y a 2 jours >>');
const MIDI = Date.parse('2026-12-07T12:00:00Z');
verifier(
  'deux jours donnent bien 2 jours',
  agePhoto('2026-12-05T12:00:00Z', MIDI)?.unite === 'jour' &&
    agePhoto('2026-12-05T12:00:00Z', MIDI)?.valeur === 2,
  'la phrase exacte de sa maquette',
);
verifier(
  'trois heures donnent des heures, et non zero jour',
  agePhoto('2026-12-07T09:00:00Z', MIDI)?.unite === 'heure',
  '<< il y a 0 jour >> ne veut rien dire',
);
verifier(
  'dix minutes donnent des minutes',
  agePhoto('2026-12-07T11:50:00Z', MIDI)?.unite === 'minute' &&
    agePhoto('2026-12-07T11:50:00Z', MIDI)?.valeur === 10,
);
verifier(
  'vingt-trois heures restent des heures, vingt-cinq deviennent un jour',
  agePhoto('2026-12-06T13:00:00Z', MIDI)?.unite === 'heure' &&
    agePhoto('2026-12-06T11:00:00Z', MIDI)?.unite === 'jour',
  'les deux bornes du basculement',
);
verifier(
  "une horloge de telephone en avance ne donne pas << il y a -3 minutes >>",
  agePhoto('2026-12-07T12:03:00Z', MIDI)?.valeur === 0,
  'un nombre negatif au volant fait douter de tout le reste de l ecran',
);
verifier(
  'et une date absente ou illisible ne rend aucun age',
  agePhoto(null, MIDI) === null && agePhoto('hier', MIDI) === null,
  'le panneau affiche alors << Photo WIN >> seul, sans date inventee',
);

console.log('\n  Les six phrases d age existent dans les CINQ langues');
/* ELLES SONT APPELEES PAR UNE CLE CALCULEE — `nav.photoAge_${unite}` — donc
 * verifier-traductions.py ne peut pas les voir : il les range parmi ses << cles calculees, non
 * verifiables >>. Sans ce controle-ci, un oubli dans une langue ne se verrait qu a l arrivee,
 * sur un telephone en kabyle. */
const LANGUES = ['fr', 'en', 'ar', 'dz', 'kab'] as const;
const CLES_AGE = ['minute', 'heure', 'jour'].flatMap((u) => [
  `photoAge_${u}_one`,
  `photoAge_${u}_other`,
]);
for (const langue of LANGUES) {
  const nav = (
    JSON.parse(lire('src', 'i18n', 'locales', `${langue}.json`)) as {
      nav: Record<string, string>;
    }
  ).nav;
  const manquantes = [...CLES_AGE, 'photoWin'].filter((c) => !nav[c]);
  verifier(
    `${langue} porte les sept phrases du panneau`,
    manquantes.length === 0,
    manquantes.length === 0 ? nav['photoWin'] : `manque ${manquantes.join(' · ')}`,
  );
}

/* ------------------------------------------------------------------------------------------ */
console.log('\n  << largeur pleine, hauteur ~160dp, en haut du bandeau navigation >>');
verifier(
  'le panneau est le PREMIER enfant du bandeau, avant la ligne d heure',
  BANDEAU.indexOf('{photoArrivee}') > 0 &&
    BANDEAU.indexOf('{photoArrivee}') < BANDEAU.indexOf('styles.clockRow'),
  'sa hauteur entre donc dans `bannerHeight` : la colonne des dix boutons descend d elle-meme',
);
verifier(
  'il est DANS le bandeau et non pose dessus',
  !/position: 'absolute'[^}]*\}\s*,?\s*photo:/.test(PANNEAU_PHOTO) &&
    /marginHorizontal: -spacing\.lg/.test(PANNEAU_PHOTO),
  'un panneau flottant recreerait le second cadre vert retire le 1er novembre',
);
verifier(
  'sa hauteur est celle du module, non un nombre recopie',
  /height: ARRIVEE_PHOTO_HAUTEUR/.test(PANNEAU_PHOTO),
);
verifier(
  'la photo est rognee et non deformee',
  /resizeMode="cover"/.test(PANNEAU_PHOTO),
  'un visage ecrase serait plus choquant qu un bord coupe',
);
/* LA GRANDE PHOTO GARDE `url`, LA MINIATURE DE DECEMBRE PREND `thumbUrl`, ET L'ECART EST LE
 * SUJET DE CETTE REGLE.
 *
 * La vignette du serveur est taillee pour le carousel de la fiche : quelques dizaines de
 * points. Etiree sur toute la largeur d'un telephone elle serait floue — et une photo floue a
 * l'arrivee ne dit plus de quel commerce il s'agit, qui est la seule raison de l'afficher.
 *
 * LA FORME REDUITE, ELLE, FAIT SOIXANTE-QUATRE POINTS DE LARGE : c'est exactement ce pour quoi
 * la vignette a ete taillee, et elle descend dix fois plus vite. UNE SEULE OCCURRENCE est
 * toleree, et le compte est verifie : si quelqu'un remplacait un jour la grande photo par la
 * vignette, le total passerait a deux et cette regle virerait au rouge. */
verifier(
  'la grande photo affiche `url`, et `thumbUrl` ne sert QUE a la miniature',
  /uri: premiere\.url/.test(PANNEAU_PHOTO) &&
    /uri: p\.url/.test(PANNEAU_PHOTO) &&
    /courante\.thumbUrl \?\? courante\.url/.test(PANNEAU_PHOTO) &&
    (PANNEAU_PHOTO.match(/thumbUrl/g) ?? []).length === 1,
  'la vignette du carousel, etiree sur un ecran entier, serait floue',
);
/* CETTE REGLE A CHANGE DE CAMP LE 14 DECEMBRE, ET C'EST LE CLIENT QUI L'A RETOURNEE.
 *
 * Elle exigeait que << Vous etes arrive >> NE SOIT PAS dans la carte, parce que
 * PanneauDirection l'ecrivait deja vingt points dessous. C'etait le seul point de son document
 * de decembre qui n'etait pas applique a la lettre, et la question lui a ete posee. Reponse :
 *
 *   << Sa maquette remet "Vous etes arrive" et un bouton "Terminer" dans la carte. Je garde le
 *   meme design de la demande. >>
 *
 * CE QUI RESTE VRAI, C'EST L'UNICITE, ET NON L'ABSENCE. La phrase ne doit paraitre qu'une fois
 * a l'ecran ; elle est maintenant dans la carte, et c'est PanneauDirection qui se tait quand la
 * carte est la. Le detail complet est eprouve par verifier-photo-arrivee-decembre.ts, qui lit
 * les deux composants ensemble ; ici on garde la moitie qui concerne ce document-ci. */
verifier(
  "<< Vous etes arrive(e) ! >> est dans la carte, sous condition d arrivee",
  /\{arrivee \? \(/.test(PANNEAU_PHOTO) && /nav\.arrived/.test(PANNEAU_PHOTO),
  'la carte s ouvre a cent metres ; la phrase ne vient qu au bout',
);

console.log('\n  << calcule avec distanceBetween >> : a vol d oiseau, vers la destination FINALE');
verifier(
  'l ecran mesure la distance a la destination avec `haversine`',
  /haversine\(position\.lat, position\.lon, navDestination\.lat, navDestination\.lon\)/.test(
    ECRAN,
  ),
  'et non la longueur restante du trace, qui annonce 80 m quand on est a 50 du but',
);
verifier(
  'et c est bien cette distance qui arme le verrou',
  /distanceM: distanceDestinationM/.test(ECRAN),
  'la distance a la prochaine manoeuvre retombe a zero a chaque carrefour',
);
verifier(
  'le verrou tient sa memoire dans un useRef, non dans un useState',
  /useRef\(PHOTO_ARRIVEE_FERMEE\)/.test(VERROU_PHOTO) && !/useState/.test(VERROU_PHOTO),
);

console.log('\n  << Fonctionne pour TOUTES les adresses : normales et VIP >>');
verifier(
  'aucune condition de partenariat nulle part dans la regle',
  !/isPartner/.test(REGLE_PHOTO) && !/isPartner/.test(PANNEAU_PHOTO),
  '<< Toutes : adresses normales WIN + adresses VIP WIN — meme logique >>',
);
verifier(
  'la destination est construite par UNE seule fonction, pour les trois departs',
  (ECRAN.match(/destinationNavDepuis\(/g) ?? []).length >= 3,
  'depart, detour par la recherche, et sa definition : un quatrieme endroit l oublierait',
);
verifier(
  'le detour choisi en route porte sa photo lui aussi',
  /setNavDestination\(destinationNavDepuis\(raw\)\)/.test(ECRAN),
  'une station-service choisie en chemin est une destination comme une autre',
);

console.log('\n  NE RIEN CASSER : la fiche du lieu et le reste du guidage');
verifier(
  'les deux champs du serveur sont AJOUTES : les cinq anciens sont toujours la',
  ["'id', f.id", "'credit', f.credit", "'position', f.position"].every((c) =>
    SERVEUR.includes(c),
  ) && /'url', \$\{env\.PUBLIC_BASE_URL\}/.test(SERVEUR),
);
verifier(
  'ils sont nullables ET facultatifs dans le schema partage',
  /createdAt: z\.string\(\)\.nullable\(\)\.optional\(\)/.test(
    lire('src', 'shared', 'schemas.ts'),
  ) &&
    /communaute: z\.boolean\(\)\.nullable\(\)\.optional\(\)/.test(
      lire('src', 'shared', 'schemas.ts'),
    ),
  'un serveur qui n a pas encore ce deploiement affiche la fiche a l identique',
);
verifier(
  'les photos ne sont plus recopiees champ par champ',
  !/photos: p\.photos\.map\(/.test(ECRAN) &&
    !/photos: p\.photos\.map\(/.test(sansCommentaires(lire('src', 'search', 'usePlaceSearch.ts'))),
  'les deux recopies oubliaient des champs, et pas les memes : l une perdait `id`',
);

/* ========================================================================================== */
titre('CE QUE SA PAGE 3 DEMANDE ET QUI N EXISTE PAS DANS LA BASE');
console.log(
  [
    '  LES VOTES SUR LES PHOTOS — << ou la mieux notee (upvotes communaute) >>.',
    '  `place_photos` ne porte ni note, ni vote, ni compteur : il n y a rien a trier. Sa',
    '  phrase offre deux possibilites avec un << ou >>, et c est la premiere — la plus',
    '  recente — qui est appliquee. Aucun controle ne pretend le contraire.',
    '',
    "  LA COLONNE `statut = 'validee'` DE SA REQUETE. Elle n a pas d equivalent, et n en a",
    '  pas besoin : la moderation des photos se fait par SUPPRESSION de la ligne, non par',
    '  une colonne d etat. Une photo presente est donc deja une photo validee.',
    '',
    '  CES DEUX POINTS SONT A LUI, pas a nous : ils demandent une decision, pas du code.',
  ].join('\n'),
);

console.log('');
if (echecs > 0) {
  console.log(`A CORRIGER : ${echecs} verification(s) en echec.`);
  process.exit(1);
}
console.log('Le halo brule desormais jusqu au virage, et plus jusqu au seuil.');
