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
  ENGAGEMENT_ATTEINT_M,
  ENGAGEMENT_ELOIGNEMENT_M,
  ENGAGEMENT_NEUF,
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
  franchieApres([200, 120, 60, 40, 80, 200]) === null,
  'passer a quarante metres puis repartir, c\'est manquer le virage, pas le prendre',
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
  'les deux seuils sont ceux du document : 25 m puis +10 m',
  ENGAGEMENT_ATTEINT_M === 25 &&
    ENGAGEMENT_ELOIGNEMENT_M === 10 &&
    franchieApres([26, 99]) === null &&
    franchieApres([25, 36]) === 1,
  '26 m ne compte pas comme atteint ; 25 m puis 36 m, si',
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
  franchieApres([20, 4, 12, 13]) === null && franchieApres([20, 4, 12, 15]) === 3,
  'quatre metres atteints : il faut depasser quatorze, treize ne suffit pas',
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
  /virageEngage\(engagement, distanceAuPoint\)/.test(SESSION) &&
    /prochainEtatEngagement\(engagement, idx \+ 1, distanceAuPoint\)/.test(SESSION),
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

console.log('');
if (fautes > 0) {
  console.log(`A CORRIGER : ${fautes} verification(s) en echec.`);
  process.exit(1);
}
console.log('Les fleches clignotent du seuil jusqu au virage, sans une interruption.');
