/**
 * LES FLECHES CLIGNOTENT-ELLES JUSQU'AU VIRAGE ? — document « Symboles et flèches », point 2.
 *
 *   « Une fois le clignotement lancé, il ne s'arrête plus avant l'engagement du virage : ni
 *   par changement de vitesse, ni par mise à jour GPS, ni par rafraîchissement du texte, ni
 *   par temps écoulé. »
 *
 * ================================================================================
 * CE VERIFICATEUR REJOUE UN TRAJET, IL NE LIT PAS UN FICHIER
 * ================================================================================
 *
 * La moitie des controles de ce depot cherchent un motif dans du texte : ils prouvent qu'une
 * regle est ECRITE. Celui-ci appelle les vraies fonctions avec une suite de distances, comme
 * un GPS les produirait, et regarde ce qu'elles repondent. C'est la seule facon d'eprouver un
 * calcul qui depend du mouvement — et c'est exactement ce qui manquait : le defaut du
 * 13 decembre vivait dans du code dont chaque ligne etait pourtant conforme.
 *
 * LE DEFAUT QU'IL ATTRAPE. `useNavigationSession` franchissait la manoeuvre des que le
 * conducteur passait a moins de trente metres du point. Le panneau affichait alors la
 * direction suivante, la grande fleche redevenait blanche et le clignotement cessait — trente
 * metres AVANT le virage. Le client l'a vu au volant avant qu'aucun controle ne le voie.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ENGAGEMENT_ABANDON_M,
  ENGAGEMENT_ATTEINT_M,
  ENGAGEMENT_CAP_DEG,
  ENGAGEMENT_ELOIGNEMENT_M,
  ENGAGEMENT_NEUF,
  ENGAGEMENT_VITESSE_MIN_MPS,
  ecartCap,
  prochainEtatEngagement,
  virageEngage,
} from '../src/navigation/engagementVirage';
import { prochainEtatHalo, HALO_ETEINT } from '../src/navigation/haloFleche';
import { ANTICIPATION_AGGLO_M, ANTICIPATION_RASE_M } from '../src/navigation/grandAxe';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok   ' : 'ECHEC'} ${nom}${detail ? `  - ${detail}` : ''}`);
  if (!ok) fautes += 1;
}

const lire = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8');
const sansCommentaires = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const SESSION = sansCommentaires(lire('src', 'navigation', 'useNavigationSession.ts'));

/**
 * Rejoue une approche : la suite des distances au point du virage, metre par mesure.
 * Rend le nombre de mesures passees avant que la manoeuvre ne soit declaree franchie,
 * ou null si elle ne l'est jamais.
 */
function franchieApres(distances: readonly number[]): number | null {
  let etat = ENGAGEMENT_NEUF;
  for (let i = 0; i < distances.length; i += 1) {
    const d = distances[i]!;
    etat = prochainEtatEngagement(etat, 1, d);
    if (virageEngage(etat, d)) return i;
  }
  return null;
}

/**
 * Le meme rejeu, mais en donnant a chaque mesure un cap et une vitesse.
 *
 * `caps[i]` est le cap tenu au moment de la mesure `i`. La vitesse est la meme partout : c'est
 * le garde-fou du document, et les controles qui l'eprouvent la fixent explicitement.
 */
function franchieAvecCap(
  distances: readonly number[],
  caps: readonly (number | null)[],
  vitesseMps: number,
): number | null {
  let etat = ENGAGEMENT_NEUF;
  for (let i = 0; i < distances.length; i += 1) {
    const d = distances[i]!;
    const cap = caps[i] ?? null;
    etat = prochainEtatEngagement(etat, 1, d, cap);
    if (virageEngage(etat, d, { capDeg: cap, vitesseMps })) return i;
  }
  return null;
}

console.log('\nLES FLECHES CLIGNOTENT JUSQU AU VIRAGE, ET PAS UN METRE AVANT');

/* ------------------------------------------------------------------
 * 1. LE DEFAUT LUI-MEME : on approche, on n'a pas tourne, on ne franchit pas.
 * ------------------------------------------------------------------ */
verifier(
  "approcher a 30 m ne franchit pas la manoeuvre",
  franchieApres([200, 150, 100, 60, 40, 30, 28, 26]) === null,
  "c'est le defaut du 13 decembre : la fleche s'eteignait ici",
);
verifier(
  "s'arreter a 5 m du point ne franchit pas non plus",
  franchieApres([60, 40, 20, 10, 5, 5, 5, 5, 5]) === null,
  'un conducteur a l\'arret au feu n\'a pas pris son virage',
);
verifier(
  'le virage pris franchit la manoeuvre',
  franchieApres([60, 40, 20, 8, 4, 10, 18]) !== null,
  'atteint (4 m) puis eloigne de plus de dix metres',
);

/* ------------------------------------------------------------------
 * 2. LES DEUX TEMPS SONT BIEN DEUX, ET DANS L'ORDRE.
 * ------------------------------------------------------------------ */
verifier(
  "s'eloigner SANS avoir atteint le point ne compte pas",
  franchieApres([200, 120, 60, 40, 80, 150]) === null,
  'passer a quarante metres puis repartir n\'est pas prendre le virage (l\'abandon, lui, est plus loin)',
);
/* LES DEUX NOMBRES SONT ECRITS EN TOUTES LETTRES, ET C'EST VOLONTAIRE.
 *
 * Premiere version de cette regle : elle comparait a ENGAGEMENT_ATTEINT_M, la constante du
 * code. Une tautologie — faire repasser le seuil de vingt-cinq a trente metres la laissait
 * VERTE, puisqu'elle suivait docilement la valeur qu'elle etait censee juger. La mutation
 * l'a montre au premier essai.
 *
 * Un verificateur ne doit pas lire le code pour savoir ce qu'il doit prouver : vingt-cinq et
 * dix viennent du document de decembre, pas de engagementVirage.ts. Si le code change, c'est
 * LUI qui doit passer au rouge, et quelqu'un doit venir expliquer pourquoi. */
verifier(
  'les deux seuils sont ceux du document de decembre : 35 m puis +12 m',
  ENGAGEMENT_ATTEINT_M === 35 &&
    ENGAGEMENT_ELOIGNEMENT_M === 12 &&
    franchieApres([36, 99]) === null &&
    franchieApres([35, 48]) === 1,
  '36 m ne compte pas comme atteint ; 35 m puis 48 m, si',
);
verifier(
  'un recul de GPS d un metre ne vaut pas un eloignement',
  franchieApres([20, 10, 6, 7, 6, 8, 7, 9]) === null,
  'on ne compare qu au plus pres qu on ait jamais ete',
);
/* MON PREMIER JEU D'ESSAI ETAIT FAUX, ET LA REGLE AVAIT RAISON. J'avais ecrit [20, 4, 12, 13]
 * en attendant un franchissement : quatre metres atteints, treize metres plus loin. Mais la
 * regle demande PLUS de quatorze — quatre plus dix — et treize n'est pas quatorze. Le
 * verificateur a refuse, et c'est exactement ce qu'on lui demande de faire : tenir la regle,
 * meme contre celui qui l'ecrit. */
verifier(
  'la distance minimale est gardee, et non la derniere mesure',
  franchieApres([20, 4, 12, 16]) === null && franchieApres([20, 4, 12, 17]) === 3,
  'quatre metres atteints : il faut depasser seize, seize ne suffit pas',
);

/* ------------------------------------------------------------------
 * 3. UN VIRAGE N'EMPORTE PAS LE SUIVANT.
 * ------------------------------------------------------------------ */
{
  let etat = ENGAGEMENT_NEUF;
  for (const d of [20, 3]) etat = prochainEtatEngagement(etat, 1, d);
  const apres = prochainEtatEngagement(etat, 2, 400);
  verifier(
    'changer de virage efface le plus pres de l ancien',
    apres.distMin === 400 && !virageEngage(apres, 400),
    'sinon le premier point du virage d apres passerait pour un eloignement',
  );
}

/* ------------------------------------------------------------------
 * 4. LE VERROU DU CLIGNOTEMENT TIENT PENDANT TOUT CE TEMPS.
 * ------------------------------------------------------------------ */
{
  /* La grande fleche s'allume au seuil, puis on malmene le trajet comme le document le
   * decrit : la distance remonte (ralentissement, saut GPS), le seuil change de categorie,
   * la distance devient minuscule. Le halo doit rester allume a chaque mesure. */
  let halo = HALO_ETEINT;
  const mesures: { d: number; seuil: number }[] = [
    { d: ANTICIPATION_RASE_M, seuil: ANTICIPATION_RASE_M },
    { d: 420, seuil: ANTICIPATION_RASE_M },
    { d: 460, seuil: ANTICIPATION_AGGLO_M },
    { d: 300, seuil: ANTICIPATION_AGGLO_M },
    { d: 40, seuil: ANTICIPATION_AGGLO_M },
    { d: 8, seuil: ANTICIPATION_AGGLO_M },
    { d: 3, seuil: ANTICIPATION_AGGLO_M },
  ];
  let eteintUneFois = false;
  for (const m of mesures) {
    halo = prochainEtatHalo(halo, 7, m.d <= m.seuil);
    if (!halo.actif) eteintUneFois = true;
  }
  verifier(
    'le clignotement ne s interrompt a aucune mesure jusqu au virage',
    !eteintUneFois && halo.actif,
    'ni distance qui remonte, ni changement de categorie de vitesse, ni distance minuscule',
  );

  const suivant = prochainEtatHalo(halo, 8, false);
  verifier(
    'il s eteint quand la manoeuvre change, et seulement la',
    !suivant.actif,
    'le virage est pris : retour au blanc, direction suivante',
  );
}

/* ------------------------------------------------------------------
 * 5. LA SESSION APPELLE BIEN LA REGLE, ET LES TRENTE METRES ONT DISPARU.
 * ------------------------------------------------------------------ */
verifier(
  'useNavigationSession franchit la manoeuvre par l engagement',
  /virageEngage\(engagement, distanceAuPoint, mouvement\)/.test(SESSION) &&
    /prochainEtatEngagement\(engagement, idx \+ 1, distanceAuPoint, capDeg\)/.test(SESSION),
  'et les deux appels passent le cap : une regle juste mais non branchee ne change rien',
);
verifier(
  'le cap et la vitesse viennent du GPS, pas d une valeur en dur',
  /const capDeg = getHeadingRef\.current\?\.\(\) \?\? null;/.test(SESSION) &&
    /const mouvement = \{ capDeg, vitesseMps: speedMps \}/.test(SESSION),
);
verifier(
  'la vitesse n est lue qu une fois dans cet effet',
  (SESSION.match(/const speedMps = getSpeedRef\.current/g) ?? []).length === 2,
  'une par effet — celui des manoeuvres et celui du recalcul — et non deux dans le meme',
);
verifier(
  'plus aucun seuil de proximite ne franchit la manoeuvre',
  !/MANEUVER_ARRIVAL_RADIUS_M/.test(SESSION) && !/closeToPoint/.test(SESSION),
  'c etait la cause : trente metres avant le virage, la manoeuvre etait declaree prise',
);
verifier(
  'l avancee sur le trace est conservee',
  /passedByProgress = located\.segmentIndex >= next\.shapeIndex/.test(SESSION),
  'indispensable dans un virage serre, ou le GPS ne repasse jamais pres du point',
);
verifier(
  'avancer repart d une memoire vierge',
  /idx \+= 1;\s*engagement = ENGAGEMENT_NEUF;/.test(SESSION),
);

/* ------------------------------------------------------------------
 * 6. LE CAP : DEUXIEME CRITERE DU DOCUMENT DE DECEMBRE.
 * ------------------------------------------------------------------ */
verifier(
  'tourner de 40 degres DANS le rayon franchit la manoeuvre',
  franchieAvecCap([100, 20, 20], [0, 0, 40], 10) === 2,
  'le GPS n a pas eu a s eloigner : on a tourne, cela suffit',
);
verifier(
  'tourner de 30 degres ne suffit pas',
  franchieAvecCap([100, 20, 20], [0, 0, 30], 10) === null,
  'le document dit AU MOINS 35 degres',
);
verifier(
  'tourner HORS du rayon ne franchit rien',
  franchieAvecCap([300, 200, 200], [0, 0, 90], 10) === null,
  'sinon un virage pris deux rues plus tot ferait passer a la direction suivante',
);
verifier(
  'a l arret, le cap ne compte pas',
  franchieAvecCap([100, 20, 20], [0, 0, 90], 0) === null,
  'un telephone pose donne un cap aleatoire : s arreter au feu doit laisser clignoter',
);
verifier(
  'sans cap du tout, la geometrie seule decide, comme avant',
  franchieAvecCap([100, 20, 20], [null, null, null], 10) === null &&
    franchieAvecCap([100, 20, 40], [null, null, null], 10) === 2,
  'un telephone sans boussole garde exactement le comportement d hier',
);
verifier(
  'le cap d approche est celui d AVANT le rayon, pas celui du virage',
  franchieAvecCap([100, 30, 30, 30], [0, 40, 40, 40], 10) === 1,
  'entre a 30 m en ayant deja tourne de 40 degres : le virage est pris des cette mesure',
);
/* LE TEST DE MUTATION A TROUVE CE TROU, ET IL EST LE PLUS INTERESSANT DES TROIS.
 *
 * On figeait le cap des la premiere mesure au lieu de le rafraichir tant qu'on est loin, et
 * AUCUN controle ne s'en plaignait : les six ci-dessus n'ont qu'une seule mesure d'approche,
 * et sur une seule mesure les deux regles donnent le meme resultat.
 *
 * LE DEFAUT QU'IL FAUT POUR LE VOIR demande une route qui TOURNE avant le virage — deux mesures
 * d'approche avec deux caps differents. Sans rafraichissement, le quart de tour pris deux cents
 * metres avant le carrefour serait compte comme le virage lui-meme, et les fleches
 * s'eteindraient avant d'y arriver : exactement le defaut que tout ce fichier repare. */
verifier(
  'le cap suit la route pendant l approche, et ne reste pas celui du premier point',
  franchieAvecCap([200, 100, 20, 20], [0, 90, 90, 90], 10) === null,
  'une nationale qui tourne avant le carrefour n est pas le carrefour',
);
/* LE CAP NE PEUT PAS FRANCHIR UNE MANOEUVRE DE LOIN, ET CE N'EST PAS LE GARDE-FOU DU RAYON QUI
 * L'EN EMPECHE — c'est le rafraichissement. Tant qu'on est loin, `capEntree` vaut le cap du
 * moment, donc l'ecart vaut zero, quoi que fasse la voiture. Le garde-fou est donc REDONDANT, et
 * la mutation qui le supprime ne change rien d'observable : aucun controle ne peut l'attraper,
 * et c'est normal. Il est garde parce qu'il dit l'intention, et parce qu'il protegerait encore
 * si la regle du rafraichissement changeait un jour. */
verifier(
  'de loin, aucun cap ne franchit la manoeuvre, quoi qu il arrive',
  franchieAvecCap([300, 300, 300], [0, 90, 180], 10) === null &&
    franchieAvecCap([300, 300, 300], [0, null, 180], 10) === null,
  'deux defenses pour un seul defaut : le rayon, et le cap rafraichi en approche',
);
verifier(
  'l ecart de cap passe par zero sans se tromper',
  ecartCap(350, 10) === 20 && ecartCap(10, 350) === 20 && ecartCap(0, 180) === 180,
  'trois cent cinquante a dix, c est vingt degres, pas trois cent quarante',
);

/* ------------------------------------------------------------------
 * 7. LE VIRAGE MANQUE : LE CONDUCTEUR CONTINUE TOUT DROIT.
 * ------------------------------------------------------------------ */
verifier(
  'passer loin puis s eloigner de 150 m abandonne la manoeuvre',
  franchieApres([200, 120, 60, 40, 80, 191]) === 5,
  'sinon les fleches jaunes clignotent sur un virage que personne ne prendra plus',
);
verifier(
  'cent quarante-neuf metres ne suffisent pas',
  franchieApres([200, 120, 60, 40, 80, 189]) === null,
  'quarante metres plus cent cinquante font cent quatre-vingt-dix',
);
verifier(
  "l abandon ne se declenche pas pendant qu'on approche",
  franchieApres([2000, 1500, 1000, 500, 200, 100, 50, 40, 36]) === null,
  'la distance ne fait que decroitre : il n y a aucun eloignement a mesurer',
);
verifier(
  'un virage PRIS ne passe jamais par l abandon',
  franchieApres([60, 30, 4, 300]) === 3,
  'atteint puis eloigne : c est le premier critere qui conclut, pas le troisieme',
);

/* ------------------------------------------------------------------
 * 8. LES QUATRE NOMBRES DU DOCUMENT, ECRITS EN TOUTES LETTRES.
 * ------------------------------------------------------------------ */
/* MEME RAISON QU'AU POINT 2 : un controle qui compare la constante a elle-meme est une
 * tautologie. Ces quatre nombres viennent du document de decembre 2026, et de lui seul. */
verifier(
  'les quatre valeurs sont celles du document',
  ENGAGEMENT_ATTEINT_M === 35 &&
    ENGAGEMENT_ELOIGNEMENT_M === 12 &&
    ENGAGEMENT_CAP_DEG === 35 &&
    ENGAGEMENT_ABANDON_M === 150 &&
    ENGAGEMENT_VITESSE_MIN_MPS === 1.5,
  '35 m, +12 m, 35 degres, 150 m d abandon, 1,5 m/s de vitesse minimale',
);

console.log('');
if (fautes > 0) {
  console.log(`A CORRIGER : ${fautes} verification(s) en echec.`);
  process.exit(1);
}
console.log('Les fleches clignotent du seuil jusqu au virage, sans une interruption.');
