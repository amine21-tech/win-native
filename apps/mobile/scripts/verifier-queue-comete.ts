/**
 * LE TRACE DEVANT, LA COMETE DERRIERE — document << Effet comète >>, et maquette validee par
 * le client le 20 decembre 2026.
 *
 * ================================================================================
 * POURQUOI CE SCRIPT A ETE REECRIT
 * ================================================================================
 *
 * Sa premiere version gardait la v190 : une queue en huit tronçons, et un trace teinte le long
 * de la ligne par un `line-gradient`. Elle etait verte, et elle a laisse passer la panne — le
 * 20 decembre, la capture du client montrait UN ECRAN SANS TRACE DEVANT LA FLECHE. Le degrade
 * etait refuse par MapLibre, qui retire alors la couche entiere, sans erreur et sans trace.
 * L'ancien script verifiait la forme du degrade, jamais son existence a l'ecran.
 *
 * La lecon est dans la regle verifiee, pas dans le nombre de controles : UNE EXPRESSION QUI
 * PEUT ETRE REFUSEE NE DOIT PAS PORTER CE QUI DOIT ETRE VU. D'ou la correction — le trace
 * devant la fleche est desormais en couleur unie et la geometrie est coupee au vehicule — et
 * d'ou le premier controle de ce fichier : plus aucun degrade dans les couches du trace.
 *
 * CE QU'IL PROUVE. Que le calcul de la comete (src/navigation/comete.ts) fait ce que la
 * maquette montre, en APPELANT LES VRAIES FONCTIONS et non en refaisant leur arithmetique ;
 * que le trace pose devant la fleche est bien le restant, continu, en couleur unie ; que les
 * bouchons n'ont pas disparu avec le degrade qui les portait.
 *
 * CE QU'IL NE PROUVE PAS. Que l'ecran est beau, ni que le telephone affiche. Cela se voit au
 * volant, et c'est le client qui le dit.
 *
 * Usage, depuis la RACINE du depot :
 *   npx tsx apps/mobile/scripts/verifier-queue-comete.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  EXPOSANT_EPAISSEUR,
  EXPOSANT_OPACITE,
  portionDuTrace,
  portionsTrafic,
  QUEUE_COMETE_M,
  QUEUE_EPAISSEUR_FIN,
  QUEUE_OPACITE_FIN,
  QUEUE_OPACITE_BOUT,
  QUEUE_TRONCONS,
  resteAParcourir,
  tronconsQueue,
} from '../src/navigation/comete';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  - ${detail}` : ''}`);
  if (!ok) fautes += 1;
}

/* Fins de ligne normalisees : un aller-retour par git rend les fichiers en CRLF sur Windows, et
 * un motif ecrit ici avec un saut de ligne cesserait alors de correspondre. Un verificateur qui
 * depend de la facon dont le fichier a ete pose sur le disque ne verifie rien. */
const lire = (...p: string[]) =>
  readFileSync(join(__dirname, '..', ...p), 'utf8').replace(/\r\n/g, '\n');

const ecran = lire('app', 'index.tsx');

/* ========================================================================= */
/* 1. LES VALEURS DU DOCUMENT, ECRITES EN TOUTES LETTRES ICI                 */
/* ========================================================================= */
/* Les nombres du client sont ecrits en MOTS ici et en CHIFFRES dans le code. Un verificateur
 * qui relirait la constante pour la comparer a elle-meme n'aurait verifie que l'existence de
 * la ligne. */
const CENT_CINQUANTE = 150;
const UN_DIXIEME = 0.1;
const UN_TIERS = 1 / 3;
const VINGT_QUATRE = 24;

console.log('\nLes valeurs du document\n');

verifier(
  'la queue mesure cent cinquante metres',
  QUEUE_COMETE_M === CENT_CINQUANTE,
  `QUEUE_COMETE_M = ${QUEUE_COMETE_M}`,
);
verifier(
  "le bout ne garde qu'un tiers de l'epaisseur",
  QUEUE_EPAISSEUR_FIN === UN_TIERS,
  `QUEUE_EPAISSEUR_FIN = ${QUEUE_EPAISSEUR_FIN}`,
);
verifier(
  "l'opacite de reference du bout est un dixieme",
  QUEUE_OPACITE_FIN === UN_DIXIEME,
  `QUEUE_OPACITE_FIN = ${QUEUE_OPACITE_FIN}`,
);
verifier(
  'la queue est coupee en vingt-quatre tronçons, et non plus en huit',
  QUEUE_TRONCONS === VINGT_QUATRE,
  `QUEUE_TRONCONS = ${QUEUE_TRONCONS}`,
);
verifier(
  "l'opacite du bout reste sous la valeur de reference du document",
  QUEUE_OPACITE_BOUT > 0 && QUEUE_OPACITE_BOUT <= QUEUE_OPACITE_FIN,
  `bout = ${QUEUE_OPACITE_BOUT}`,
);

/* ========================================================================= */
/* 2. UN TRACE D'ESSAI, ET LA VRAIE FONCTION APPELEE DESSUS                  */
/* ========================================================================= */
/* Un degre de longitude a l'equateur vaut environ 111 320 m ; la valeur exacte n'importe pas,
 * puisque les distances sont fournies dans `cumulativeM`. Ce qui importe, c'est que la
 * geometrie et les distances se correspondent. */
const traceDroit = (longueurM: number, pas = 10) => {
  const geometry: [number, number][] = [];
  const cumulativeM: number[] = [];
  for (let d = 0; d <= longueurM; d += pas) {
    geometry.push([d / 111320, 0]);
    cumulativeM.push(d);
  }
  if ((cumulativeM[cumulativeM.length - 1] ?? 0) < longueurM) {
    geometry.push([longueurM / 111320, 0]);
    cumulativeM.push(longueurM);
  }
  return { geometry, cumulativeM };
};

/* Un trace coude : tout droit sur mille metres, puis plein nord. Le sommet est a mille metres
 * exactement, et aucun tronçon ne doit le sauter. */
const traceCoude = () => {
  const geometry: [number, number][] = [];
  const cumulativeM: number[] = [];
  for (let d = 0; d <= 1000; d += 10) {
    geometry.push([d / 111320, 0]);
    cumulativeM.push(d);
  }
  for (let d = 10; d <= 500; d += 10) {
    geometry.push([1000 / 111320, d / 111320]);
    cumulativeM.push(1000 + d);
  }
  return { geometry, cumulativeM };
};

const trace = traceDroit(10000);
const queue = tronconsQueue(trace, 5000);

console.log('\nLa comete, calculee par le vrai code\n');

verifier(
  'vingt-quatre tronçons sont rendus quand il y a de quoi',
  queue.length === VINGT_QUATRE,
  `${queue.length} tronçon(s)`,
);
verifier(
  "l'opacite decroit strictement en s'eloignant de la fleche",
  queue.every((t, i) => i === 0 || t.o < queue[i - 1]!.o),
  queue.map((t) => t.o.toFixed(2)).join(' > '),
);
verifier(
  "l'epaisseur decroit strictement en s'eloignant de la fleche",
  queue.every((t, i) => i === 0 || t.f < queue[i - 1]!.f),
  queue.map((t) => t.f.toFixed(2)).join(' > '),
);
verifier(
  'le tronçon colle a la fleche est quasiment plein',
  (queue[0]?.o ?? 0) > 0.9 && (queue[0]?.f ?? 0) > 0.9,
  `o = ${queue[0]?.o.toFixed(3)}, f = ${queue[0]?.f.toFixed(3)}`,
);
verifier(
  "le bout de la queue arrive exactement a l'opacite voulue",
  /* Le dernier tronçon est mesure en SON MILIEU, donc il frole la valeur du bout sans
   * l'atteindre : on exige qu'il soit juste au-dessus, et qu'aucun tronçon ne passe dessous. */
  (queue[queue.length - 1]?.o ?? 0) - QUEUE_OPACITE_BOUT > 0 &&
    (queue[queue.length - 1]?.o ?? 0) - QUEUE_OPACITE_BOUT < 0.01 &&
    queue.every((t) => t.o >= QUEUE_OPACITE_BOUT),
  `o = ${queue[queue.length - 1]?.o.toFixed(3)}`,
);
verifier(
  "le bout de la queue s'amincit jusqu'au tiers, et pas moins",
  Math.abs((queue[queue.length - 1]?.f ?? 0) - QUEUE_EPAISSEUR_FIN) < 0.02,
  `f = ${queue[queue.length - 1]?.f.toFixed(3)}`,
);

/* ========================================================================= */
/* 3. L'EXTINCTION EST ACCENTUEE — LA MAQUETTE VALIDEE LE 20 DECEMBRE        */
/* ========================================================================= */
/* C'est le controle qui tient la decision du client, et le seul qui distingue la maquette
 * d'hier (refusee : << tu ajoutes l'effet de l'arriere >>) de celle d'aujourd'hui.
 *
 * On compare la courbe REELLE a la courbe LINEAIRE qu'elle a remplacee. Rien n'est recopie :
 * la lineaire se recalcule ici a partir des memes valeurs de bout. */
console.log("\nL'extinction accentuee, et non plus reguliere\n");

const milieu = Math.floor(QUEUE_TRONCONS / 2);
const tMilieu = (milieu + 0.5) / QUEUE_TRONCONS;
const oLineaireMilieu = 1 - (1 - QUEUE_OPACITE_FIN) * tMilieu;
const oReelleMilieu = queue[milieu]?.o ?? 1;

verifier(
  "a mi-queue, l'opacite est tombee bien plus bas qu'une descente reguliere",
  oReelleMilieu < oLineaireMilieu * 0.7,
  `reelle ${oReelleMilieu.toFixed(3)} contre ${oLineaireMilieu.toFixed(3)} en lineaire`,
);

const quart = Math.floor(QUEUE_TRONCONS / 4);
const tQuart = (quart + 0.5) / QUEUE_TRONCONS;
const fLineaireQuart = 1 - (1 - QUEUE_EPAISSEUR_FIN) * tQuart;
const fReelleQuart = queue[quart]?.f ?? 1;

verifier(
  "au premier quart, l'amincissement a deja pris de l'avance",
  fReelleQuart < fLineaireQuart,
  `reelle ${fReelleQuart.toFixed(3)} contre ${fLineaireQuart.toFixed(3)} en lineaire`,
);
verifier(
  "l'opacite descend en puissance superieure a un (vite, puis doucement)",
  EXPOSANT_OPACITE > 1,
  `EXPOSANT_OPACITE = ${EXPOSANT_OPACITE}`,
);
verifier(
  "l'epaisseur descend en puissance inferieure a un (tot, puis doucement)",
  EXPOSANT_EPAISSEUR > 0 && EXPOSANT_EPAISSEUR < 1,
  `EXPOSANT_EPAISSEUR = ${EXPOSANT_EPAISSEUR}`,
);
verifier(
  "l'opacite de reference du document est franchie avant le bout",
  queue.some((t) => t.o < QUEUE_OPACITE_FIN) &&
    (queue[Math.floor(QUEUE_TRONCONS / 2)]?.o ?? 0) > QUEUE_OPACITE_FIN,
  `franchie au tronçon ${queue.findIndex((t) => t.o < QUEUE_OPACITE_FIN) + 1} sur ${QUEUE_TRONCONS}`,
);

/* ========================================================================= */
/* 4. LA GEOMETRIE DE LA QUEUE                                               */
/* ========================================================================= */
console.log('\nLa forme de la queue sur la route\n');

const longueurDe = (points: [number, number][]) => {
  let total = 0;
  for (let i = 0; i + 1 < points.length; i += 1) {
    const a = points[i]!;
    const b = points[i + 1]!;
    total += Math.hypot(b[0] - a[0], b[1] - a[1]) * 111320;
  }
  return total;
};

const longueurQueue = queue.reduce((s, t) => s + longueurDe(t.points), 0);
verifier(
  'la queue entiere mesure cent cinquante metres',
  Math.abs(longueurQueue - CENT_CINQUANTE) < 1,
  `${longueurQueue.toFixed(1)} m`,
);

const queueCourte = tronconsQueue(traceDroit(10000), 50);
const longueurCourte = queueCourte.reduce((s, t) => s + longueurDe(t.points), 0);
verifier(
  "au depart du trajet la queue ne depasse pas ce qui a ete parcouru",
  Math.abs(longueurCourte - 50) < 1,
  `${longueurCourte.toFixed(1)} m pour cinquante metres parcourus`,
);
verifier(
  'au tout premier metre il n y a pas encore de queue',
  tronconsQueue(traceDroit(10000), 0.4).length === 0,
);

verifier(
  'les tronçons sont jointifs : aucun trou, aucun recouvrement',
  queue.every((t, i) => {
    if (i === 0) return true;
    const precedent = queue[i - 1]!.points[0]!;
    const fin = t.points[t.points.length - 1]!;
    return Math.hypot(precedent[0] - fin[0], precedent[1] - fin[1]) * 111320 < 0.01;
  }),
);
verifier(
  'un seul tronçon porte le bout arrondi, et c est le dernier',
  queue.filter((t) => t.bout).length === 1 && queue[queue.length - 1]!.bout,
);

/* LE VIRAGE. Un tronçon qui enjambe le coude doit contenir le sommet du coude : sinon il le
 * remplace par une corde, c'est-a-dire une ligne droite qui coupe a travers les maisons. */
const coude = traceCoude();
const portionCoude = portionDuTrace(coude, 990, 1010);
verifier(
  'une portion qui enjambe un virage garde le sommet du virage',
  portionCoude.length >= 3,
  `${portionCoude.length} points`,
);

/* ========================================================================= */
/* 5. LE TRACE DEVANT LA FLECHE : CE QUI RESTE, ET RIEN D'AUTRE              */
/* ========================================================================= */
console.log('\nLe trace pose devant la fleche\n');

const reste = resteAParcourir(trace, 5000);
verifier(
  'le trace commence exactement a la position du vehicule',
  Math.abs(longueurDe(reste) - 5000) < 1,
  `${longueurDe(reste).toFixed(1)} m restants sur dix mille`,
);
verifier(
  'au depart, le trace entier est pose',
  Math.abs(longueurDe(resteAParcourir(trace, 0)) - 10000) < 1,
);
verifier(
  "a l'arrivee, il reste toujours une ligne dessinable",
  resteAParcourir(trace, 10000).length >= 2 && resteAParcourir(trace, 99999).length >= 2,
);
verifier(
  "le trace et la queue se rejoignent sous la fleche, sans trou",
  (() => {
    const debutTrace = reste[0]!;
    const finQueue = queue[0]!.points[queue[0]!.points.length - 1]!;
    return Math.hypot(debutTrace[0] - finQueue[0], debutTrace[1] - finQueue[1]) * 111320 < 0.01;
  })(),
);
verifier(
  'une distance absurde ne fait pas disparaitre le trace',
  resteAParcourir(trace, Number.NaN).length >= 2 &&
    resteAParcourir(trace, -50).length >= 2 &&
    tronconsQueue(trace, Number.NaN).length === 0,
);

/* ========================================================================= */
/* 6. PLUS AUCUN DEGRADE DANS LES COUCHES DU TRACE                           */
/* ========================================================================= */
/* LE CONTROLE QUI AURAIT ATTRAPE LA PANNE DU 20 DECEMBRE. Le degrade est la seule expression
 * de ces couches que MapLibre puisse refuser en silence ; tant qu'il n'y est pas, le trace ne
 * peut pas disparaitre devant la fleche. */
console.log('\nLes couches du trace, dans l ecran\n');

const sourceTrace = /<GeoJSONSource[^>]*\bid="route"[\s\S]*?<\/GeoJSONSource>/.exec(ecran)?.[0] ?? '';
verifier('la source du trace est toujours posee', sourceTrace.length > 0);

const couchesTrace = [...sourceTrace.matchAll(/<Layer\b[\s\S]*?\/>/g)].map((m) => m[0]);
const couche = (id: string) => couchesTrace.find((c) => c.includes(`id="${id}"`)) ?? '';

for (const id of ['route-halo', 'route-casing', 'route-primary']) {
  const c = couche(id);
  verifier(`${id} existe`, c.length > 0);
  verifier(`${id} ne porte plus de degrade`, c.length > 0 && !c.includes('line-gradient'));
  verifier(
    `${id} peint une couleur unie prise dans la palette`,
    /* Gris quand on regarde un alternatif (document << 11 corrections >>, 9) : une couleur unie aussi. */
    /'line-color': (?:altChoisi \? (?:GRIS_ACTUEL|'#[0-9A-F]{6}') : )?routeColors\./.test(c),
  );
}
verifier(
  "aucune couche du trace n'appelle encore un calcul de degrade",
  !/line-gradient/.test(sourceTrace),
);
verifier(
  'la source ne porte que ce qui reste a parcourir',
  /coordinates: resteAParcourir\(nav\.route, avanceSurTraceM\)/.test(ecran),
);
verifier(
  'la position qui coupe le trace est celle qui porte la queue',
  /tronconsQueue\(nav\.route, avanceSurTraceM\)/.test(ecran),
);

/* ========================================================================= */
/* 7. LES QUATRE COUCHES DE LA QUEUE                                         */
/* ========================================================================= */
console.log('\nLes couches de la queue\n');

const sourceQueue =
  /<GeoJSONSource[^>]*\bid="route-queue"[\s\S]*?<\/GeoJSONSource>/.exec(ecran)?.[0] ?? '';
const couchesQueue = [...sourceQueue.matchAll(/<Layer\b[\s\S]*?\/>/g)].map((m) => m[0]);

verifier('la queue a ses quatre couches', couchesQueue.length === 4, `${couchesQueue.length}`);
verifier(
  "chaque couche lit l'opacite du tronçon au lieu d'une valeur fixe",
  couchesQueue.every((c) => c.includes("'line-opacity': ['get', 'o']")),
);
verifier(
  "chaque couche lit l'epaisseur du tronçon",
  couchesQueue.every((c) => c.includes('ROUTE_WIDTH_QUEUE(')),
);
verifier(
  'seul le bout est arrondi ; les tronçons interieurs sont a bouts plats',
  couchesQueue.filter((c) => /'line-cap': 'round'/.test(c)).length === 2 &&
    couchesQueue.filter((c) => /'line-cap': 'butt'/.test(c)).length === 2,
);
verifier(
  'la queue prend les couleurs du trace, jamais une couleur en dur',
  couchesQueue.every((c) => /routeColors\./.test(c)) && !/#[0-9a-fA-F]{6}/.test(sourceQueue),
);
verifier(
  'la queue reste sous les symboles de la carte',
  couchesQueue.every((c) => c.includes('beforeId={routeAnchorId}')),
);
verifier(
  "la queue n'existe qu'en guidage",
  /if \(!navigating \|\| !nav\.route\) return \{ type: 'FeatureCollection', features: \[\] \};/.test(
    ecran,
  ),
);

/* ========================================================================= */
/* 8. LES BOUCHONS N'ONT PAS DISPARU AVEC LE DEGRADE                         */
/* ========================================================================= */
/* Ils vivaient DANS le degrade retire. Sans ce relogement ils seraient partis avec lui, et
 * personne ne l'aurait vu : un bouchon ne s'affiche que la ou il y en a un. */
console.log('\nLes bouchons, releges hors du degrade\n');

const bandes = [
  { debut: 0.1, fin: 0.2, couleur: '#FF0000' }, // deja depassee a mi-parcours
  { debut: 0.6, fin: 0.7, couleur: '#FFA500' }, // devant
  { debut: 0.45, fin: 0.55, couleur: '#FFFF00' }, // a cheval sur le vehicule
];
const portions = portionsTrafic(trace, bandes, 5000);

verifier(
  'un bouchon devant le vehicule est dessine',
  portions.some((p) => p.couleur === '#FFA500'),
);
verifier(
  'un bouchon deja traverse ne l est plus',
  !portions.some((p) => p.couleur === '#FF0000'),
);
verifier(
  'un bouchon a cheval est coupe au vehicule',
  (() => {
    const p = portions.find((q) => q.couleur === '#FFFF00');
    return !!p && Math.abs(longueurDe(p.points) - 500) < 2;
  })(),
  'cinq cents metres attendus',
);
verifier(
  'un bouchon garde sa couleur, telle que le signalement la donne',
  portions.every((p) => bandes.some((b) => b.couleur === p.couleur)),
);
verifier(
  "l'ecran pose une source pour les bouchons",
  /<GeoJSONSource[^>]*\bid="route-trafic"/.test(ecran),
);
verifier(
  'la couche des bouchons prend la couleur de chaque portion',
  /'line-color': \['get', 'couleur'\]/.test(ecran),
);
verifier(
  'les bouchons se construisent toujours depuis les signalements du terrain',
  /portionsTrafic\(nav\.route, bandesTrafic, avanceSurTraceM\)/.test(ecran),
);

/* ========================================================================= */
console.log(
  fautes === 0
    ? '\nLa comete s eteint, le trace reste vert devant.\n'
    : `\n${fautes} controle(s) en faute.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
