/**
 * LA QUEUE DE COMETE S'AMINCIT VRAIMENT — point 2 du document de decembre 2026.
 *
 *   << La ligne verte continue derriere la fleche, puis s'amincit et s'estompe progressivement
 *   jusqu'a disparaitre. Longueur : environ 150 m derriere la fleche. >>
 *
 * POURQUOI CE SCRIPT EXISTE. La v188 avait deja une trainee de cent cinquante metres, et elle
 * s'estompait : le client l'a quand meme redemandee, parce qu'elle ne s'AMINCISSAIT pas — la
 * bordure et le lisere restaient a pleine epaisseur sur tout le parcouru. Un degrade MapLibre
 * (`line-gradient`) ne sait faire varier que la couleur et la transparence, JAMAIS l'epaisseur.
 * La queue est donc dessinee a part, en huit tronçons. Rien dans TypeScript, dans la
 * compilation ni dans les autres verificateurs ne regarde cette amincissement : il se voit au
 * volant, de nuit, et c'est tout.
 *
 * CE QUE CE SCRIPT PROUVE, ET CE QU'IL NE PROUVE PAS. Il prouve la REGLE : huit tronçons dont
 * l'opacite et l'epaisseur decroissent strictement, de la pleine valeur du trace jusqu'au
 * dixieme d'opacite et au tiers d'epaisseur, bout arrondi, couleurs du trace, sous le trace,
 * et un degrade qui n'estompe plus une deuxieme fois par-dessus. Il ne prouve pas que l'ecran
 * est beau : cela, seul l'oeil du client le dit.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-queue-comete.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { paliersDuTrace, QUEUE_COMETE_M, rgba } from '../src/navigation/degradeTrace';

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
/* Les nombres du client sont ecrits en MOTS dans ce fichier et en CHIFFRES dans le code. Un
 * verificateur qui relirait la constante pour la comparer a elle-meme accepterait n'importe
 * quelle valeur : il ne verifierait que l'existence de la ligne. */
const HUIT = 8;
const UN_DIXIEME = 0.1;
const UN_TIERS = 1 / 3;
const CENT_CINQUANTE = 150;

console.log('\nLes valeurs demandees par le client\n');

const nombre = (nom: string): number | null => {
  const m = new RegExp(`const ${nom} = ([^;]+);`).exec(ecran);
  if (!m) return null;
  const texte = m[1]!.trim();
  /* `1 / 3` ne se lit pas avec parseFloat : la division est ECRITE dans le code pour qu'un
   * tiers se lise comme un tiers plutot que comme 0.3333333333333333. */
  const division = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(texte);
  if (division) return Number(division[1]) / Number(division[2]);
  const simple = Number(texte);
  return Number.isFinite(simple) ? simple : null;
};

const troncons = nombre('QUEUE_TRONCONS');
const opaciteFin = nombre('QUEUE_OPACITE_FIN');
const epaisseurFin = nombre('QUEUE_EPAISSEUR_FIN');

verifier('la queue est coupee en huit tronçons', troncons === HUIT, `QUEUE_TRONCONS = ${troncons}`);
verifier(
  "le bout ne garde qu'un dixieme de l'opacite",
  opaciteFin === UN_DIXIEME,
  `QUEUE_OPACITE_FIN = ${opaciteFin}`,
);
verifier(
  "le bout ne garde qu'un tiers de l'epaisseur",
  epaisseurFin === UN_TIERS,
  `QUEUE_EPAISSEUR_FIN = ${epaisseurFin}`,
);
verifier(
  'la queue mesure cent cinquante metres',
  QUEUE_COMETE_M === CENT_CINQUANTE,
  `QUEUE_COMETE_M = ${QUEUE_COMETE_M}`,
);

/* ========================================================================= */
/* 2. L'AMINCISSEMENT LUI-MEME, REFAIT PAR LE CALCUL                         */
/* ========================================================================= */
/* `tronconsQueue` vit dans l'ecran et ne s'importe pas d'ici : on refait SON arithmetique a
 * partir des constantes relues ci-dessus, et on la confronte a ce que le document demande. Si
 * quelqu'un change la formule sans changer les constantes, le controle de forme plus bas
 * (`1 - (1 - QUEUE_...) * t`) le verra. */
console.log("\nL'amincissement, tronçon par tronçon\n");

const n = troncons ?? 0;
const oFin = opaciteFin ?? 0;
const fFin = epaisseurFin ?? 0;
const serie = Array.from({ length: n }, (_, i) => {
  const t = (i + 0.5) / n;
  return { i, o: 1 - (1 - oFin) * t, f: 1 - (1 - fFin) * t };
});

verifier(
  'huit tronçons sont calcules, du plus proche de la fleche au bout',
  serie.length === HUIT,
  `${serie.length} tronçon(s)`,
);
verifier(
  "l'opacite decroit strictement en s'eloignant de la fleche",
  serie.every((s, i) => i === 0 || s.o < serie[i - 1]!.o),
  serie.map((s) => s.o.toFixed(3)).join(' > '),
);
verifier(
  "l'epaisseur decroit strictement en s'eloignant de la fleche",
  serie.every((s, i) => i === 0 || s.f < serie[i - 1]!.f),
  serie.map((s) => s.f.toFixed(3)).join(' > '),
);
verifier(
  'juste derriere la fleche la trainee est encore pleine',
  serie[0]!.o > 0.9 && serie[0]!.f > 0.9,
  `opacite ${serie[0]!.o.toFixed(3)}, epaisseur ${serie[0]!.f.toFixed(3)}`,
);
verifier(
  "au bout elle a presque disparu, sans jamais passer sous le tiers d'epaisseur",
  serie[serie.length - 1]!.o < 0.2 &&
    serie[serie.length - 1]!.f >= UN_TIERS &&
    serie[serie.length - 1]!.f < 0.4,
  `opacite ${serie[serie.length - 1]!.o.toFixed(3)}, epaisseur ${serie[
    serie.length - 1
  ]!.f.toFixed(3)}`,
);
verifier(
  'aucun tronçon ne devient invisible ni plus epais que le trace',
  serie.every((s) => s.o > 0 && s.o <= 1 && s.f >= UN_TIERS && s.f <= 1),
  'une opacite nulle ferait un trou dans la trainee ; une epaisseur > 1 ferait un bourrelet',
);

/* La forme de la formule, pour que le calcul ci-dessus parle bien du code livre. */
verifier(
  "l'ecran calcule bien l'opacite et l'epaisseur par cette interpolation",
  /o: 1 - \(1 - QUEUE_OPACITE_FIN\) \* t,/.test(ecran) &&
    /f: 1 - \(1 - QUEUE_EPAISSEUR_FIN\) \* t,/.test(ecran),
  'les deux proprietes partent des constantes relues plus haut',
);
verifier(
  'le milieu de chaque tronçon sert de reference, et non son bord',
  /const t = \(i \+ 0\.5\) \/ QUEUE_TRONCONS;/.test(ecran),
  "sans le demi-pas, le premier tronçon serait plein et le dernier nul",
);

/* ========================================================================= */
/* 3. LA LONGUEUR : CENT CINQUANTE METRES, ET JAMAIS PLUS QUE LE PARCOURU    */
/* ========================================================================= */
console.log('\nLa longueur de la trainee\n');

verifier(
  'la queue est bornee par les cent cinquante metres ET par ce qui a ete parcouru',
  /const longueur = Math\.min\(QUEUE_COMETE_M, parcouruM\);/.test(ecran),
  'au depart du trajet la trainee est plus courte : il n y a pas encore 150 m derriere soi',
);
verifier(
  'sous un metre parcouru, aucune trainee n est dessinee',
  /if \(longueur < 1\) return vide;/.test(ecran),
  'un tronçon de quelques centimetres n a ni direction ni epaisseur utilisables',
);
{
  /* Le decoupage, refait : les huit tronçons couvrent exactement la longueur retenue, bout a
   * bout, sans trou ni recouvrement. Un recouvrement se verrait comme une surepaisseur a
   * chaque raccord — le defaut meme que les tronçons a bout plat evitent. */
  const couverture = (parcouru: number) => {
    const longueur = Math.min(CENT_CINQUANTE, parcouru);
    const pas = longueur / HUIT;
    const bornes = Array.from({ length: HUIT }, (_, i) => [
      parcouru - (i + 1) * pas,
      parcouru - i * pas,
    ]);
    const total = bornes.reduce((s, [de, a]) => s + (a! - de!), 0);
    const colles = bornes.every(([, a], i) => i === 0 || Math.abs(a! - bornes[i - 1]![0]!) < 1e-9);
    return { total, colles, fin: bornes[bornes.length - 1]![0]! };
  };
  const court = couverture(50);
  const long = couverture(10_000);
  verifier(
    'sur cinquante metres parcourus, la trainee fait cinquante metres',
    Math.abs(court.total - 50) < 1e-9 && court.colles,
    `${court.total.toFixed(1)} m, tronçons jointifs`,
  );
  verifier(
    'sur dix kilometres parcourus, elle fait cent cinquante metres et pas davantage',
    Math.abs(long.total - CENT_CINQUANTE) < 1e-9 && long.colles,
    `${long.total.toFixed(1)} m, du metre ${long.fin.toFixed(0)} au metre 10000`,
  );
}

/* ========================================================================= */
/* 4. LE DEGRADE N'ESTOMPE PLUS UNE DEUXIEME FOIS                            */
/* ========================================================================= */
/* Ici on n'inspecte pas du texte : on APPELLE la fonction livree. Si la queue etait dessinee a
 * part ET gardee dans le degrade, le parcouru recevrait deux attenuations superposees — une
 * trainee deux fois plus pale que demandee, et une arete la ou les deux se rencontrent. */
console.log('\nLe degrade du trace, derriere la fleche\n');

{
  /* L'OPACITE A UNE POSITION DONNEE, INTERPOLEE COMME MAPLIBRE LE FAIT.
   *
   * Lire le palier de gauche ne suffit pas, et c'est la premiere version de ce controle qui l'a
   * appris : entre deux paliers, MapLibre ne garde pas la couleur du premier, il melange les
   * deux. Au milieu de la trainee, le palier de gauche vaut zero alors que le pixel, lui, est
   * a quatre-vingts pour cent. Un lecteur qui ne melange pas rend donc << transparent >>
   * partout — et aurait declare la queue conforme pour la meme raison. */
  const opaciteDe = (paliers: (number | string)[], x: number): number => {
    const alpha = (c: string) => {
      const m = /, ([0-9.]+)\)$/.exec(c);
      return m ? Number(m[1]) : 1;
    };
    for (let i = 0; i + 3 < paliers.length; i += 2) {
      const gauche = paliers[i] as number;
      const droite = paliers[i + 2] as number;
      if (x >= gauche && x <= droite) {
        const part = droite === gauche ? 0 : (x - gauche) / (droite - gauche);
        const a = alpha(paliers[i + 1] as string);
        const b = alpha(paliers[i + 3] as string);
        return a + (b - a) * part;
      }
    }
    return alpha(paliers[paliers.length - 1] as string);
  };
  const fait = 0.5;
  const sansQueue = paliersDuTrace('#1A5C37', '#0D6E4F', fait, [], rgba, 3000, true);
  const avecQueue = paliersDuTrace('#1A5C37', '#0D6E4F', fait, [], rgba, 3000, false);

  verifier(
    'avec la queue dessinee a part, le trace parcouru est transparent des la fleche',
    opaciteDe(sansQueue, fait - 0.01) === 0,
    `opacite ${opaciteDe(sansQueue, fait - 0.01)} juste derriere le vehicule`,
  );
  verifier(
    "devant la fleche, rien n'a change : le trace reste plein",
    opaciteDe(sansQueue, fait + 0.1) === 1 && opaciteDe(avecQueue, fait + 0.1) === 1,
    'la demande centrale du client : aucun degrade DEVANT la fleche',
  );
  verifier(
    'et sans ce drapeau le degrade estomperait encore lui-meme',
    opaciteDe(avecQueue, fait - 0.01) > 0,
    'preuve que le drapeau change vraiment quelque chose, et non qu il ne sert a rien',
  );
  verifier(
    "l'ecran passe bien ce drapeau en navigation",
    /paliersDuTrace\(parcouru, avant, fait, bandes, \(c, o\) => rgba\(c, o\), longueurM, true\)/.test(
      ecran,
    ),
    'sinon le parcouru serait estompe deux fois',
  );
}

/* ========================================================================= */
/* 5. CE QUI ARRIVE JUSQU'A MAPLIBRE                                         */
/* ========================================================================= */
/* Le calcul le plus juste ne sert a rien si ses resultats ne sont pas branches sur les couches.
 * C'est exactement ce qui s'etait passe en v188 : la trainee etait calculee, et l'epaisseur
 * n'en tenait aucun compte. */
console.log('\nLes couches de la queue\n');

const bloc = /<GeoJSONSource[^>]*id="route-queue"[\s\S]*?<\/GeoJSONSource>/.exec(ecran)?.[0] ?? '';
verifier('la source de la queue existe dans l ecran', bloc.length > 0);

const couches = [...bloc.matchAll(/<Layer\b[\s\S]*?\/>/g)].map((m) => m[0]);
verifier(
  'elle porte quatre couches : bordure et ligne, chacune en deux morceaux',
  couches.length === 4,
  `${couches.length} couche(s) : ${[...bloc.matchAll(/id="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((id) => id !== 'route-queue')
    .join(', ')}`,
);
verifier(
  "l'opacite de chaque couche est lue sur le tronçon",
  couches.length > 0 && couches.every((c) => /'line-opacity': \['get', 'o'\]/.test(c)),
  "sans cela la trainee s'estomperait... de facon uniforme",
);
verifier(
  "l'epaisseur de chaque couche est multipliee par celle du tronçon",
  couches.length > 0 && couches.every((c) => /'line-width': ROUTE_WIDTH_QUEUE\(/.test(c)),
  "c'est l'amincissement demande, celui qui manquait en v188",
);
verifier(
  'et ROUTE_WIDTH_QUEUE multiplie vraiment par la propriete f',
  /function ROUTE_WIDTH_QUEUE[\s\S]*?const f = \['get', 'f'\];[\s\S]*?\['\*', widths\[0\], f\]/.test(
    ecran,
  ),
  'une epaisseur qui ignorerait f rendrait tout le reste decoratif',
);
verifier(
  'le dernier tronçon a un bout arrondi, les autres un bout plat',
  couches.filter((c) => /'line-cap': 'round'/.test(c) && /\['==', \['get', 'bout'\], true\]/.test(c))
    .length === 2 &&
    couches.filter(
      (c) => /'line-cap': 'butt'/.test(c) && /\['!=', \['get', 'bout'\], true\]/.test(c),
    ).length === 2,
  'arrondi partout, les huit tronçons se chevaucheraient en huit bourrelets',
);
verifier(
  'seul le dernier tronçon porte cette marque',
  /bout: i === QUEUE_TRONCONS - 1,/.test(ecran),
  'le bout de la comete, et lui seul',
);
verifier(
  'les couleurs sont celles du trace, jamais une couleur ecrite en dur',
  /'line-color': routeColors\.casing/.test(bloc) &&
    /'line-color': routeColors\.parcouru/.test(bloc) &&
    !/'line-color': '#/.test(bloc),
  'la trainee change donc de couleur avec le theme, comme le trace',
);
{
  /* LA TRAINEE PART DE L'EPAISSEUR DU TRACE. C'est ce que demande le document — << epaisseur du
   * trace au niveau de la fleche >> — et cela se prouve en comparant les deux series de
   * largeurs, sans en recopier aucune ici. */
  const largeurs = (source: string, fonction: string) =>
    [...source.matchAll(new RegExp(`${fonction}\\(\\[([^\\]]+)\\]\\)`, 'g'))].map((m) =>
      m[1]!.replace(/\s+/g, ''),
    );
  const queue = new Set(largeurs(bloc, 'ROUTE_WIDTH_QUEUE'));
  const trace = new Set(largeurs(ecran, 'ROUTE_WIDTH'));
  verifier(
    "chaque epaisseur de la queue est une epaisseur du trace",
    queue.size === 2 && [...queue].every((l) => trace.has(l)),
    [...queue].join('  |  '),
  );
}
verifier(
  'la queue passe SOUS le trace, les symboles et la fleche',
  couches.every((c) => /beforeId=\{routeAnchorId\}/.test(c)) &&
    ecran.indexOf('id="route-queue"') < ecran.indexOf('id="route"'),
  'posee dessus, elle masquerait le trace a parcourir',
);
verifier(
  'elle n existe que pendant le guidage',
  /\{navigating \? \([\s\S]{0,200}id="route-queue"/.test(ecran),
  "sur un apercu d'itineraire il n'y a pas de fleche, donc pas de comete",
);

console.log(
  fautes === 0
    ? '\nLa trainee s amincit, pâlit, et passe sous le trace.\n'
    : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
