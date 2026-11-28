/**
 * ================================================================================
 * << EN DESSOUS DE 60 KM/H, EN GENERAL, C'EST DANS LES VILLES >> — 27 NOVEMBRE
 * ================================================================================
 *
 * POURQUOI CE FICHIER EXISTE, ET CE QUE LES PRECEDENTS NE POUVAIENT PAS VOIR.
 *
 * Trois essais sur le terrain de suite, le client rapporte la meme chose : la fleche clignote
 * cinq cents metres avant un carrefour de village. Trois fois, tous les verificateurs etaient
 * verts. Ils n'avaient pas tort — ils mesuraient autre chose.
 *
 * `verifier-fleches-synchro.ts` prouve que la REGLE est juste : il fabrique lui-meme un jeu de
 * traits de carte << voici un batiment, voici une rue nommee >>, le donne a `estEnAgglomeration`
 * et verifie la reponse. Ce qu'il ne peut pas faire, depuis un ordinateur, c'est aller lire ce
 * qu'OpenStreetMap contient REELLEMENT a Azeffoun. Et a Azeffoun il ne contient rien : ni
 * polygone de bati, ni landuse residentiel, ni rue nommee. La regle etait bonne, la donnee
 * manquait, et aucun controle de code ne pouvait le dire.
 *
 * LA METHODE DU CLIENT CONTOURNE LE PROBLEME PAR LA RACINE : la vitesse vient du GPS, pas de la
 * carte. Elle existe a Azeffoun comme a Alger. Ce fichier rejoue donc des TRAJETS — des suites
 * de mesures horodatees — et verifie le metre que la fleche recevra.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-vitesse-agglomeration.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ANTICIPATION_AGGLO_M,
  ANTICIPATION_RASE_M,
  seuilClignotementM,
} from '../src/navigation/grandAxe';
import {
  ajouter,
  aggloParVitesse,
  ECHANTILLONS_MIN,
  FENETRE_MS,
  medianeKmh,
  SEUIL_AGGLO_KMH,
  SEUIL_SORTIE_KMH,
  type Echantillon,
} from '../src/navigation/vitesseAgglomeration';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  - ${detail}` : ''}`);
  if (!ok) fautes += 1;
}

const lire = (...p: string[]) =>
  readFileSync(join(__dirname, '..', ...p), 'utf8').replace(/\r\n/g, '\n');
const sansCommentaires = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');

const AGGLO = ANTICIPATION_AGGLO_M;
const RASE = ANTICIPATION_RASE_M;

/**
 * Un trajet : une suite de vitesses, echantillonnees chaque seconde.
 *
 * Rend l'etat final de la detection, en repassant par `ajouter` et `aggloParVitesse` a chaque
 * mesure — exactement ce que fait le crochet sur le telephone, mesure par mesure.
 */
function rouler(
  vitessesKmh: readonly number[],
  depart = 1_000_000,
  etatInitial = false,
): { agglo: boolean; mesures: Echantillon[] } {
  let mesures: Echantillon[] = [];
  let agglo = etatInitial;
  let t = depart;
  for (const v of vitessesKmh) {
    const mesure = { tMs: t, vitesseKmh: v };
    mesures = ajouter(mesures, mesure);
    agglo = aggloParVitesse(mesures, t, agglo);
    t += 1000;
  }
  return { agglo, mesures };
}

const tenir = (vitesse: number, secondes: number) =>
  Array.from({ length: secondes }, () => vitesse);

console.log('');
console.log('============================================================');
console.log('1. LA MESURE : UNE MEDIANE, SUR UNE FENETRE, AVEC DEUX SEUILS');
console.log('============================================================');

verifier(
  'le seuil d entree est bien celui du client : 60 km/h',
  SEUIL_AGGLO_KMH === 60,
  'ses mots du 27 novembre, repris tels quels',
);
verifier(
  'on ne sort qu au-dessus, jamais au meme chiffre',
  SEUIL_SORTIE_KMH > SEUIL_AGGLO_KMH,
  'sans cet ecart la fleche s allume et s eteint a chaque variation autour de 60',
);
verifier(
  'la fenetre dure assez pour qu un feu rouge ne compte pas',
  FENETRE_MS >= 15_000,
  `${FENETRE_MS / 1000} s d observation`,
);
verifier(
  'la mediane d un nombre impair est la valeur centrale',
  medianeKmh([
    { tMs: 1, vitesseKmh: 10 },
    { tMs: 2, vitesseKmh: 90 },
    { tMs: 3, vitesseKmh: 20 },
  ]) === 20,
);
verifier(
  'la mediane d un nombre pair est la moyenne des deux du milieu',
  medianeKmh([
    { tMs: 1, vitesseKmh: 10 },
    { tMs: 2, vitesseKmh: 20 },
    { tMs: 3, vitesseKmh: 40 },
    { tMs: 4, vitesseKmh: 90 },
  ]) === 30,
);
verifier(
  'une mesure aberrante du GPS ne deplace pas la mediane',
  rouler([30, 30, 240, 30, 30, 30]).agglo === true,
  '240 km/h sous un pont : une moyenne aurait bascule, une mediane non',
);
verifier(
  'sans assez de mesures, on ne conclut rien',
  rouler(tenir(20, ECHANTILLONS_MIN - 1)).agglo === false,
  'au demarrage, la carte et la classe de route decident seules — comme avant',
);
verifier(
  'les mesures trop vieilles sortent de la fenetre',
  rouler(tenir(20, 60)).mesures.length <= Math.ceil(FENETRE_MS / 1000),
  'sinon la fenetre grossirait a l infini pendant un trajet de deux heures',
);

console.log('');
console.log('============================================================');
console.log('2. LES DEUX SENS DU BASCULEMENT, ET CE QUI NE DOIT PAS OSCILLER');
console.log('============================================================');

verifier(
  'on entre en agglomeration apres avoir roule lentement',
  rouler(tenir(35, 20)).agglo === true,
  '35 km/h pendant vingt secondes : on traverse un village',
);
verifier('on reste dehors quand on roule vite', rouler(tenir(95, 20)).agglo === false);
verifier(
  'un ralentissement d une seconde ne fait pas entrer en ville',
  rouler([95, 95, 95, 10, 95, 95, 95, 95]).agglo === false,
  'un ralentisseur, un virage, une voiture doublee',
);
verifier(
  'une acceleration d une seconde ne fait pas sortir de la ville',
  rouler([30, 30, 30, 30, 30, 30, 110, 30, 30, 30]).agglo === true,
);
verifier(
  'entre les deux seuils, l etat precedent tient',
  rouler(tenir(70, 20), 1_000_000, true).agglo === true &&
    rouler(tenir(70, 20), 1_000_000, false).agglo === false,
  '70 km/h : ni assez lent pour entrer, ni assez vite pour sortir',
);
verifier(
  'et on finit par sortir quand on reprend la route',
  rouler(tenir(100, 25), 1_000_000, true).agglo === false,
);

console.log('');
console.log('============================================================');
console.log('3. AZEFFOUN — LE CAS RAPPORTE TROIS FOIS, REJOUE AU METRE');
console.log('============================================================');
console.log('   La carte ne contient rien ; la limite est DEVINEE a 100 par la classe de route.');
console.log('');

/* LE TRONCON TEL QU'IL ARRIVE REELLEMENT SUR SON TELEPHONE.
 *
 * `agglomeration: false` n'est pas une hypothese pessimiste : c'est ce que repond la detection
 * quand OpenStreetMap ne connait ni bati, ni rue nommee, ni commerce — le cas d'Azeffoun.
 * `limiteKmh: 100` n'est pas tague non plus : useSpeedLimit le DEDUIT de `secondary` quand les
 * tuiles ne disent rien. Deux valeurs fausses, et aucune des deux n'est un defaut de code. */
const azeffoun = { agglomeration: false, limiteKmh: 100, classeRoute: 'secondary' };
/* `limiteTagueeKmh` est volontairement ABSENTE : a Azeffoun, OpenStreetMap ne tague rien.
 * C'est tout l'interet du cas — le niveau 1 de la cascade du 28 novembre ne se declenche
 * pas, et ce sont les niveaux 2 et 3 qui decident. */

verifier(
  'AVANT : la fleche clignotait a 500 m dans le village',
  seuilClignotementM(azeffoun) === RASE,
  'le defaut est reproduit ici, pas corrige en douce : c est lui qu on mesure',
);
verifier(
  'APRES : a 35 km/h, elle clignote a 50 m',
  seuilClignotementM({ ...azeffoun, aggloVitesse: rouler(tenir(35, 20)).agglo }) === AGGLO,
  'une mesure reelle l emporte sur une limite supposee',
);
verifier(
  'et sur la meme route, hors du village, elle reste a 500 m',
  seuilClignotementM({ ...azeffoun, aggloVitesse: rouler(tenir(90, 20)).agglo }) === RASE,
  'meme classe, meme limite devinee : seule la vitesse a change',
);

console.log('');
console.log('============================================================');
console.log('4. CE QUE LA VITESSE N A PAS LE DROIT DE DECIDER');
console.log('============================================================');

const bouchon = rouler(tenir(15, 25)).agglo;
verifier(
  'la vitesse dit bien << lent >> dans un bouchon',
  bouchon === true,
  'elle ne sait pas distinguer un village d un embouteillage : c est a la regle de le faire',
);
verifier(
  'BOUCHON SUR AUTOROUTE : la bretelle clignote quand meme a 500 m',
  seuilClignotementM({ classeRoute: 'motorway', limiteKmh: 120, aggloVitesse: bouchon }) === RASE,
  'a l arret dans la file, la sortie doit s annoncer de loin — sinon on la rate',
);
verifier(
  'VOIE RAPIDE : meme chose, meme sans limite taguee',
  seuilClignotementM({ classeRoute: 'trunk', limiteKmh: null, aggloVitesse: bouchon }) === RASE,
);
verifier(
  'et le drapeau autoroute de Valhalla suffit, sans classe de route',
  seuilClignotementM({ surAutoroute: true, limiteKmh: null, aggloVitesse: bouchon }) === RASE,
);
verifier(
  'LA NATIONALE N EST PAS EXCLUE, elle : c est le cas du client',
  seuilClignotementM({ classeRoute: 'primary', limiteKmh: 100, aggloVitesse: true }) === AGGLO,
  'une nationale qui traverse une ville est tout le sujet depuis le 22 novembre',
);

console.log('');
console.log('============================================================');
console.log('5. RIEN N A ETE RETIRE — LE PRINCIPE DU FONDATEUR');
console.log('============================================================');

verifier(
  'la carte garde le dernier mot quand elle parle',
  seuilClignotementM({ agglomeration: true, limiteKmh: 120, classeRoute: 'motorway' }) === AGGLO,
  '<< isUrban() = true -> 50 m IMMEDIATEMENT >> reste la premiere ligne',
);
verifier(
  'sans signal de vitesse, la regle est EXACTEMENT celle du 25 novembre',
  seuilClignotementM({ limiteKmh: 100, classeRoute: 'secondary' }) === RASE &&
    seuilClignotementM({ limiteKmh: null, classeRoute: 'motorway' }) === RASE &&
    seuilClignotementM({ limiteKmh: null, classeRoute: 'primary' }) === RASE &&
    seuilClignotementM({ limiteKmh: 50, classeRoute: 'residential' }) === AGGLO &&
    seuilClignotementM({}) === AGGLO,
  'les cinq questions d avant repondent la meme chose : on a AJOUTE, pas remplace',
);
verifier(
  'un faux explicite ne declenche rien non plus',
  seuilClignotementM({ ...azeffoun, aggloVitesse: false }) === RASE,
  'seul `true` compte : `null` et `undefined` laissent la regle d avant',
);

console.log('');
console.log('============================================================');
console.log('6. LE CABLAGE : DU GPS JUSQU AUX DEUX FLECHES');
console.log('============================================================');

const regle = lire('src', 'navigation', 'vitesseAgglomeration.ts');
const crochet = lire('src', 'navigation', 'useAggloVitesse.ts');
const bandeau = sansCommentaires(lire('src', 'components', 'NavigationOverlay.tsx'));
const grande = sansCommentaires(lire('src', 'components', 'PanneauDirection.tsx'));
const petite = sansCommentaires(lire('src', 'components', 'LaneGuidance.tsx'));

verifier(
  'la regle s eprouve sans telephone',
  !/from '(react|react-native)/.test(regle),
  'aucun import : c est ce qui permet a ce fichier de rejouer des trajets entiers',
);
verifier(
  'le crochet lit la vitesse du GPS, pas une vitesse affichee',
  /fix\.speedMps \* 3\.6/.test(crochet) && /fix\.at/.test(crochet),
  'la meme source que le compteur, et l horodatage du fix et non celui du telephone',
);
verifier(
  'il ne re-rend l ecran que lorsque le booleen bascule',
  /if \(suivant === aggloRef\.current\) return;/.test(sansCommentaires(crochet)),
  'le flux arrive soixante fois par seconde : un setState par mesure redessinerait tout',
);
verifier(
  'il oublie tout entre deux trajets',
  /if \(!actif\)/.test(sansCommentaires(crochet)) && /mesures\.current = \[\]/.test(crochet),
  'une fenetre vieille d un trajet precedent mentirait au premier metre du suivant',
);
verifier(
  'le bandeau le calcule une seule fois',
  (bandeau.match(/useAggloVitesse\(/g) ?? []).length === 1,
  'deux calculs, c est le defaut meme que le correctif Fleches a corrige',
);
verifier(
  'et le passe aux DEUX fleches',
  (bandeau.match(/aggloVitesse=\{aggloVitesse\}/g) ?? []).length === 2,
  'la grande et la petite, meme valeur, meme instant',
);
verifier(
  'les deux le transmettent au meme calcul',
  /seuilClignotementM\(\{ limiteKmh, limiteTagueeKmh, agglomeration, aggloVitesse, classeRoute \}\)/.test(grande) &&
    /seuilClignotementM\(\{ limiteKmh, limiteTagueeKmh, agglomeration, aggloVitesse, classeRoute \}\)/.test(petite),
  'meme fonction, memes arguments',
);

console.log('');
if (fautes > 0) {
  console.log(`A CORRIGER : ${fautes} verification(s) en echec.`);
  console.log('');
  process.exit(1);
}
console.log('La fleche lit la vitesse reelle la ou la carte ne connait pas la ville.');
console.log('');
