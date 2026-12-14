/**
 * ================================================================================
 * LES ROUTES BARREES SORTENT DES ITINERAIRES — document « Routes barrées et Valhalla »
 * ================================================================================
 *
 *   << Test reel sur le serveur : une route est signalee "route barree" par 2 utilisateurs. Le
 *   symbole et le segment rouge-orange s'affichent bien sur la carte, mais un itineraire de A a
 *   B passe quand meme par cette route. >> (Aadou, decembre 2026)
 *
 * ================================================================================
 * CE QUI A ETE MESURE AVANT D'ECRIRE UNE LIGNE
 * ================================================================================
 *
 * Deux mesures sur le serveur en production, le 15 decembre, sur le trajet exact du client :
 *
 *   1. `exclude_locations` FONCTIONNE. Tizi Ouzou -> Draa El Mizan : 41,0 km sans exclusion,
 *      52,5 km en excluant un seul point au milieu du trace. Le moteur n'est donc pas en cause.
 *   2. L'APPLICATION N'EN CONNAISSAIT AUCUN. Six routes barrees existent dans ce corridor, dont
 *      cinq confirmees ; la plus proche est a neuf kilometres du depart, les trois dernieres a
 *      vingt-huit. Le rayon de chargement du telephone est de cinq kilometres : zero barrage
 *      connu au moment du calcul, donc zero point envoye, donc un trajet qui passe dessus.
 *
 * LA CAUSE N'ETAIT DONC PAS << VALHALLA IGNORE LES SIGNALEMENTS >> MAIS << PERSONNE NE LES LUI
 * DONNE >>. Ce verificateur eprouve la reparation : le serveur les cherche desormais lui-meme,
 * sur le trace, et non plus dans une bulle autour du conducteur.
 *
 * ================================================================================
 * CE QU'IL EPROUVE, ET COMMENT
 * ================================================================================
 *
 * REJOUE, avec un faux Valhalla et une fausse base — les six situations du document :
 * detour simple, detour en deux passes, interrupteur eteint, aucun chemin, base en panne,
 * erreur Valhalla. Plus le decodage du trace, qui est la ou une erreur serait invisible.
 *
 * LU DANS LES FICHIERS — le branchement, et surtout ce qui ne doit PAS avoir change : le
 * pieton epargne, l'itineraire normal rendu en cas de souci, la phase de probation toujours
 * routable, et une seule definition des fragments SQL pour la carte et pour l'itineraire.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  allegerTrace,
  decoderPolyline6,
  ligneWkt,
  MAX_EXCLUS,
  MAX_PASSES,
  nouveauxBlocages,
  RAYON_TRACE_M,
  traceDeLaReponse,
} from '../../api/src/lib/blocagesTrace';
import {
  contournerLesBlocages,
  type BlocageSurTrace,
} from '../../api/src/lib/blocagesValhalla';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok   ' : 'ECHEC'} ${nom}${detail ? `  - ${detail}` : ''}`);
  if (!ok) fautes += 1;
}

const lire = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8');
const sansCommentaires = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const ROUTAGE = sansCommentaires(lire('..', 'api', 'src', 'routes', 'routing.ts'));
const MODULE = sansCommentaires(lire('..', 'api', 'src', 'lib', 'blocagesValhalla.ts'));
const TRACE = lire('..', 'api', 'src', 'lib', 'blocagesTrace.ts');
const SIGNALEMENTS = sansCommentaires(lire('..', 'api', 'src', 'routes', 'reports.ts'));
const FRAGMENTS = lire('..', 'api', 'src', 'lib', 'blocagesSql.ts');

/* TOUT LE CORPS EST DANS UNE FONCTION, et c'est une contrainte de l'outil et non un choix :
 * `tsx` compile ces scripts en CommonJS, ou un `await` de premier niveau n'existe pas. Les six
 * situations du document sont asynchrones — elles appellent un faux Valhalla — donc elles
 * vivent ici. */
async function principal(): Promise<void> {

console.log('\n============================================================');
console.log('LE TRACE DE VALHALLA — REJOUE');
console.log('============================================================');

/* LA PRECISION 6 EST LE PIEGE DE CE DECODAGE, et il ne leve aucune erreur : en precision 5, le
 * meme trace sort dix fois trop loin, quelque part au large de l'Afrique. Aucun barrage ne
 * serait jamais trouve, et la fonction aurait l'air de marcher. On verifie donc le decodage sur
 * un point dont on connait les coordonnees. */
/* MON PREMIER JEU D'ESSAI ETAIT FAUX, ET LE CONTROLE L'A REFUSE. J'attendais une latitude de
 * 3,89865 pour cette chaine ; elle vaut 3,85. La chaine est l'exemple de reference de Google,
 * qui code (38,5 ; -120,2) EN PRECISION 5 — donc (3,85 ; -12,02) en precision 6, dix fois plus
 * pres de zero. C'est exactement l'ecart que ce controle existe pour attraper, et il a commence
 * par l'attraper chez celui qui l'ecrivait. */
const EXEMPLE_GOOGLE = '_p~iF~ps|U';
verifier(
  'un trace encode se decode en precision 6, et non 5',
  (() => {
    const pts = decoderPolyline6(EXEMPLE_GOOGLE);
    const p0 = pts[0];
    if (pts.length !== 1 || !p0) return false;
    return Math.abs(p0[1] - 3.85) < 1e-9 && Math.abs(p0[0] + 12.02) < 1e-9;
  })(),
  `${JSON.stringify(decoderPolyline6(EXEMPLE_GOOGLE))} — en precision 5 on lirait 38,5 / -120,2, dix fois trop loin`,
);
verifier(
  'une chaine vide ou abimee ne jette pas',
  decoderPolyline6('').length === 0 && Array.isArray(decoderPolyline6('_p~iF~ps')),
  'ce decodage est dans le chemin du conducteur qui attend son itineraire',
);
verifier(
  'le trace est lu dans toutes les etapes de la reponse',
  traceDeLaReponse({ trip: { legs: [{ shape: EXEMPLE_GOOGLE }, { shape: EXEMPLE_GOOGLE }] } }).length === 2 &&
    traceDeLaReponse(null).length === 0 &&
    traceDeLaReponse({ trip: {} }).length === 0,
);

const faux = (n: number): [number, number][] =>
  Array.from({ length: n }, (_, k) => [3.9 + k / 10000, 36.6 + k / 10000]);
verifier(
  'un tres long trace est allege, et son DERNIER point est garde',
  (() => {
    const long = faux(9000);
    const allege = allegerTrace(long, 3000);
    const dernier = long[long.length - 1];
    return (
      allege.length <= 3001 &&
      allege.length > 2000 &&
      allege[allege.length - 1]?.[0] === dernier?.[0] &&
      allege[allege.length - 1]?.[1] === dernier?.[1]
    );
  })(),
  'sans le dernier point, un barrage dans les derniers metres ne serait jamais trouve',
);
verifier(
  "un trace court n'est pas touche",
  allegerTrace(faux(12), 3000).length === 12,
);
verifier(
  'une ligne de moins de deux points ne part pas en base',
  ligneWkt([]) === null && ligneWkt([[3.9, 36.6]]) === null && ligneWkt(faux(2)) !== null,
  'PostGIS refuserait la requete entiere, et le conducteur perdrait son trajet',
);
verifier(
  'la ligne est ecrite longitude puis latitude, comme PostGIS les attend',
  ligneWkt([
    [3.9, 36.6],
    [4.0, 36.7],
  ]) === 'SRID=4326;LINESTRING(3.9 36.6,4 36.7)',
  'inverses, les barrages seraient cherches en Somalie',
);
verifier(
  'un barrage deja exclu ne revient pas dans la passe suivante',
  nouveauxBlocages([{ id: 'a' }, { id: 'b' }], [{ id: 'a' }]).length === 1,
  "sans cela, un barrage incontournable viderait les trois passes a redemander la meme chose",
);

console.log('\n============================================================');
console.log('LES SIX SITUATIONS DU DOCUMENT — REJOUEES AVEC UN FAUX VALHALLA');
console.log('============================================================');

/* UN TRACE PAR ITINERAIRE, ET DES BARRAGES ATTACHES AU TRACE QU'ILS COUPENT. Le faux Valhalla
 * rend un trace different a chaque exclusion supplementaire, et la fausse base repond ce que
 * chaque trace porte. C'est le minimum pour que la BOUCLE soit eprouvee et pas seulement un
 * appel : sans trace different, la deuxieme passe ne trouverait rien quoi qu'il arrive. */
const reponseDe = (nom: string): unknown => ({ trip: { legs: [{ shape: nom }], nom } });
const nomDuTrace = (r: unknown): string =>
  (r as { trip?: { nom?: string } } | null)?.trip?.nom ?? '';

const barrage = (id: string): BlocageSurTrace => ({ id, lat: 36.6, lon: 3.9, kind: 'block' });

async function scenario(args: {
  readonly traces: readonly string[];
  readonly surLeTrace: Readonly<Record<string, string[]>>;
  readonly actif?: boolean;
  readonly baseEnPanne?: boolean;
}) {
  let appels = 0;
  return {
    resultat: await contournerLesBlocages({
      premiere: reponseDe(args.traces[0] ?? 'A'),
      corps: { locations: [] },
      dejaExclus: [],
      actif: args.actif ?? true,
      appeler: async () => {
        appels += 1;
        const suivant = args.traces[appels];
        return suivant === undefined ? null : reponseDe(suivant);
      },
      chercher: async (wkt) => {
        if (args.baseEnPanne) throw new Error('base injoignable');
        /* Le wkt est construit a partir du trace decode : on retrouve le nom du trace en
         * cherchant lequel des traces connus a produit cette ligne. */
        for (const t of args.traces) {
          if (ligneWkt(allegerTrace(decoderPolyline6(t))) === wkt) {
            return (args.surLeTrace[t] ?? []).map(barrage);
          }
        }
        return [];
      },
    }),
    get appels() {
      return appels;
    },
  };
}

/* Deux traces encodes differents, decodables, et qui ne portent pas les memes barrages. */
const TRACE_A = '_p~iF~ps|U_ulLnnqC';
const TRACE_B = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';
const TRACE_C = '_izlhA~pvjiD_ulLnnqC_mqNvxq`@';

{
  const s = await scenario({ traces: [TRACE_A, TRACE_B], surLeTrace: { [TRACE_A]: ['b1'] } });
  verifier(
    '1. un barrage sur le trace : l itineraire est recalcule en l excluant',
    nomDuTrace(s.resultat.reponse) === TRACE_B &&
      s.resultat.evites.length === 1 &&
      s.resultat.ignore === false,
    `${s.appels} appel(s) supplementaire(s) a Valhalla`,
  );
}
{
  const s = await scenario({
    traces: [TRACE_A, TRACE_B, TRACE_C],
    surLeTrace: { [TRACE_A]: ['b1'], [TRACE_B]: ['b2'] },
  });
  verifier(
    '2. le detour croise un AUTRE barrage : seconde passe, et les deux sont evites',
    nomDuTrace(s.resultat.reponse) === TRACE_C && s.resultat.evites.length === 2,
    `evites : ${s.resultat.evites.join(', ')}`,
  );
}
{
  const s = await scenario({
    traces: [TRACE_A, TRACE_B],
    surLeTrace: { [TRACE_A]: ['b1'] },
    actif: false,
  });
  verifier(
    "3. interrupteur eteint : l itineraire normal, et AUCUN appel de plus",
    nomDuTrace(s.resultat.reponse) === TRACE_A && s.appels === 0 && s.resultat.evites.length === 0,
    'WIN_BLOCAGES_ON=0 rend exactement le comportement d avant',
  );
}
{
  /* Aucun trace suivant : le faux Valhalla repond `null`, comme lorsqu'il ne trouve aucun chemin. */
  const s = await scenario({ traces: [TRACE_A], surLeTrace: { [TRACE_A]: ['b1'] } });
  verifier(
    '4. aucun autre chemin : l itineraire normal est rendu, marque ignore',
    nomDuTrace(s.resultat.reponse) === TRACE_A &&
      s.resultat.ignore === true &&
      s.resultat.evites.length === 1,
    "<< on renvoie l itineraire normal avec blocage_ignore: true >>",
  );
}
{
  const s = await scenario({
    traces: [TRACE_A, TRACE_B],
    surLeTrace: { [TRACE_A]: ['b1'] },
    baseEnPanne: true,
  });
  verifier(
    '5. base en panne : l itineraire normal, sans erreur ni marque',
    nomDuTrace(s.resultat.reponse) === TRACE_A &&
      s.resultat.ignore === false &&
      s.resultat.evites.length === 0,
    '<< jamais de panne >>',
  );
}
{
  /* Valhalla repond quelque chose qui n'est pas un itineraire : un corps d'erreur. */
  let appels = 0;
  const resultat = await contournerLesBlocages({
    premiere: reponseDe(TRACE_A),
    corps: {},
    dejaExclus: [],
    actif: true,
    appeler: async () => {
      appels += 1;
      return { error_code: 442, error: 'No path could be found' };
    },
    chercher: async () => [barrage('b1')],
  });
  verifier(
    '6. erreur Valhalla pendant la verification : l itineraire normal est rendu',
    nomDuTrace(resultat.reponse) === TRACE_A && resultat.ignore === true && appels === 1,
    'un corps d erreur n a pas de `trip` : on ne le rend jamais au telephone',
  );
}
{
  /* LE TRACE NE BOUGE PAS ET LE BARRAGE RESTE : la boucle doit s'arreter, pas tourner trois
   * fois pour rien. C'est `nouveauxBlocages` qui l'arrete, et c'est le seul endroit ou on peut
   * le voir. */
  const s = await scenario({
    traces: [TRACE_A, TRACE_A, TRACE_A, TRACE_A],
    surLeTrace: { [TRACE_A]: ['b1'] },
  });
  verifier(
    'un barrage qui revient sur le meme trace n use pas les trois passes',
    s.appels === 1 && s.resultat.evites.length === 1,
    `${s.appels} appel(s) : la boucle s arrete des qu il n y a plus de NOUVEAU barrage`,
  );
}

console.log('\n============================================================');
console.log('LES CHIFFRES SONT CEUX DU DOCUMENT');
console.log('============================================================');
verifier(
  'rayon de vingt-cinq metres autour du trace',
  RAYON_TRACE_M === 25,
  'plus petit que les 35 m de l annonce vocale : exclure a tort coute un detour a tout le monde',
);
verifier(
  'trois passes, et quarante exclusions au plus',
  MAX_PASSES === 3 && MAX_EXCLUS === 40,
  'Valhalla en accepte cinquante par defaut (service_limits.max_exclude_locations)',
);

console.log('\n============================================================');
console.log('LU DANS LES FICHIERS — LE BRANCHEMENT');
console.log('============================================================');
verifier(
  'le calcul d itineraire passe par le contournement',
  /contournerLesBlocages\(\{/.test(ROUTAGE) && /chercherBlocagesSurTrace\(wkt\)/.test(ROUTAGE),
);
verifier(
  'le pieton en est epargne',
  /actif: blocagesActifs\(\) && input\.mode !== 'pedestrian'/.test(ROUTAGE),
  "point 5B du 21 novembre : un barrage se franchit a pied",
);
verifier(
  'les points du telephone sont COMPLETES, et non remplaces',
  /dejaExclus: evitementsAbandonnes \? \[\] : input\.avoid/.test(ROUTAGE) &&
    /\.\.\.args\.dejaExclus\.map/.test(MODULE),
  'le telephone connait le barrage que le conducteur vient de signaler, avant le serveur',
);
verifier(
  "un point illisible du telephone ne desarme pas le contournement",
  /evitementsAbandonnes = response\.ok;/.test(ROUTAGE),
  'sinon chaque tentative serait refusee par Valhalla, et le detour declare impossible',
);
verifier(
  'le premier calcul et ses reprises sont intacts',
  /const timeoutMs = input\.quick \? 2_500 : 12_000;/.test(ROUTAGE) &&
    /if \(!response\.ok && input\.quick && response\.status >= 500\) response = await ask\(payload\);/.test(
      ROUTAGE,
    ),
  'le module ne refait pas le premier appel : il ne fait que la suite',
);

console.log('\n============================================================');
console.log('NE RIEN CASSER');
console.log('============================================================');
/* ================================================================================
 * L'ITINERAIRE ET LA CARTE LISENT LA MEME PHASE — ET CE CONTROLE A CHANGE DE SENS
 * ================================================================================
 *
 * IL DISAIT HIER << un blocage en PROBATION reste routable >>, parce que le point H du
 * 22 novembre rouvrait provisoirement un segment au bout de 7 ou 30 jours. Le 14 decembre a
 * supprime cette fenetre : une route barree le reste jusqu'a ce qu'un conducteur qui passe dise
 * qu'elle est ouverte. Ce qu'il faut prouver ici n'est donc plus l'inverse de ce qu'il disait,
 * mais la meme chose sous un autre nom : LE CALCUL D'ITINERAIRE NE JUGE PAS TOUT SEUL.
 *
 * La vue SQL du document tranchait en SQL (<< >= 2 voteurs >>, point). Ici la requete ramene les
 * elements et le jugement est rendu par les fonctions partagees — les memes que la carte et que
 * l'application. C'est ce qui garantit qu'un signalement rouvert par un temoin cesse de
 * detourner au meme instant partout, et qu'un conducteur ne voie jamais un symbole << route
 * barree >> sur un trajet qui passe dessus, ni un detour sans raison visible. */
verifier(
  'le detour lit la phase par les fonctions partagees, pas par une regle a lui',
  /exclutLesItineraires\(/.test(MODULE) && /phaseBlocage\(\{/.test(MODULE),
  'la carte, l application et l itineraire comptent les temoins de la meme facon',
);
verifier(
  'et il ne regarde plus l heure qu il est pour decider',
  !/maintenant/.test(MODULE),
  'depuis le 14 decembre, aucun delai ne rouvre un segment : le silence ne decide plus rien',
);
verifier(
  'le jugement est rendu en TypeScript, pas tranche dans la requete',
  /blocageConfirme\(l\.temoins\)/.test(MODULE) && !/>= 2;/.test(MODULE),
  'les memes fonctions que la carte et que l application : une seule facon de compter les temoins',
);
verifier(
  'un blocage efface par << a disparu >> ne detourne personne',
  /AND NOT \$\{degageSql\}/.test(MODULE) && /r\.status = 'active'/.test(MODULE),
);
verifier(
  'seules les routes barrees et les travaux sortent les itineraires',
  /r\.kind IN \('block', 'works'\)/.test(MODULE),
  "ni un dos d ane ni un radar ne modifie un itineraire",
);
/* UNE SEULE DEFINITION DES FRAGMENTS SQL. Ils vivaient dans routes/reports.ts ; la carte et le
 * calcul d'itineraire posent maintenant la meme question, et deux ecritures de la meme regle
 * finiraient par ne plus dire la meme chose — c'est deja ecrit dans ce depot a propos de
 * `noterConfirmation`. */
verifier(
  'la carte et l itineraire lisent les MEMES fragments SQL',
  /from '\.\.\/lib\/blocagesSql\.js'/.test(SIGNALEMENTS) &&
    /from '\.\/blocagesSql\.js'/.test(MODULE) &&
    /export const temoinsColumn = sql`/.test(FRAGMENTS) &&
    /export const degageSql = sql`/.test(FRAGMENTS),
);
verifier(
  'et aucun des deux n en garde une copie',
  !/const temoinsColumn = sql`/.test(SIGNALEMENTS) && !/const degageSql = sql`/.test(SIGNALEMENTS),
  'les fragments ont ete DEPLACES, pas recopies',
);
/* LES COMMENTAIRES SONT RETIRES AVANT DE CHERCHER, et ce controle a commence par echouer faute
 * de le faire : l'entete du fichier explique justement qu'un fragment ne doit pas ecrire
 * `reports.kind`, et le motif se trouvait donc lui-meme dans la prose. C'est la regle de ce
 * depot — on cherche dans le CODE, jamais dans ce qui le raconte. */
verifier(
  'les fragments aliasent tous la table `r`',
  !/\breports\.(kind|geom|status|bloque_le)/.test(sansCommentaires(FRAGMENTS)),
  'les deux requetes nomment la table `reports r` : un fragment qui ecrirait autrement casserait l autre',
);
verifier(
  'blocagesTrace.ts n importe rien',
  !/^import /m.test(TRACE),
  'c est ce qui permet de rejouer le decodage et la boucle dans un terminal',
);

console.log('');
if (fautes > 0) {
  console.log(`A CORRIGER : ${fautes} verification(s) en echec.`);
  process.exit(1);
}
console.log('Le serveur cherche les routes barrees sur le trace, et Valhalla les contourne.');
}

void principal();
