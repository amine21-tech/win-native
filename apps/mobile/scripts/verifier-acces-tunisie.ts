/**
 * LE PANNEAU TUNISIE NE BLOQUE PLUS UN TRAJET ALGERIEN.
 *
 * Correctif « Acces Tunisie » de decembre. Le client a filme le defaut : on cherche Annaba,
 * l'application calcule 527 km et 4 h 59 vers << Annaba, Algerie >>, et l'appui sur
 * « C'est parti » affiche << Tunisie : 200 DA par an >> et refuse de partir.
 *
 *   << Un trajet entierement en Algerie ne declenche jamais le panneau, meme pres de la
 *   frontiere (Annaba, El Tarf, El Kala, Souk Ahras, Tebessa). >>
 *
 * CE SCRIPT APPELLE LES VRAIES FONCTIONS SUR LES VRAIES VILLES DU DOCUMENT. Le tableau de la
 * page 2 donne leurs coordonnees et le resultat attendu pour chacune : il est recopie tel quel
 * plus bas, et c'est `accesTunisieRequis` qui repond, pas une lecture du code.
 *
 * POURQUOI AUSSI DES ANCRES DE CODE. Certaines regles ne se laissent pas interroger : qu'un
 * champ soit declare dans un type, qu'un appel ait disparu d'un fichier. Elles sont verifiees
 * par lecture, et c'est dit a chaque fois.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { accesTunisieRequis, paysDuLieu } from '../src/pays/pays';
import {
  dansLePays,
  kmDansLePays,
  prepareContour,
  KM_MIN_DANS_LE_PAYS,
  PAS_ECHANTILLON_M,
  type PointLonLat,
} from '../src/pays/frontieres';
import { haversine } from '../src/shared/geo';
import { wilayaLaPlusProche } from '../src/shared/wilayas';

const racine = resolve(__dirname, '../../..');
const lire = (p: string) => readFileSync(resolve(racine, p), 'utf8').replace(/\r\n/g, '\n');
const sansCommentaires = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

let fautes = 0;
function verifier(titre: string, vrai: boolean, pourquoi = '') {
  if (vrai) {
    console.log(`  ok  ${titre}`);
  } else {
    fautes += 1;
    console.log(`  FAUX  ${titre}${pourquoi ? ` — ${pourquoi}` : ''}`);
  }
}

/* ------------------------------------------------------------------ 1 */
console.log('\nLES VILLES DU DOCUMENT, INTERROGEES UNE PAR UNE');

/* LE TABLEAU DE LA PAGE 2, RECOPIE. Les coordonnees sont celles du document, et le pays est
 * celui que le geocodeur rend reellement pour ces villes — « dz » pour toutes les algeriennes,
 * « tn » pour les tunisiennes. */
const VILLES = [
  { nom: 'Annaba', lat: 36.9, lon: 7.77, code: 'DZ', tunisienne: false },
  { nom: 'El Tarf', lat: 36.77, lon: 8.31, code: 'DZ', tunisienne: false },
  { nom: 'El Kala', lat: 36.9, lon: 8.44, code: 'DZ', tunisienne: false },
  { nom: 'Souk Ahras', lat: 36.29, lon: 7.96, code: 'DZ', tunisienne: false },
  { nom: 'Tebessa', lat: 35.4, lon: 8.12, code: 'DZ', tunisienne: false },
  { nom: 'Constantine', lat: 36.37, lon: 6.61, code: 'DZ', tunisienne: false },
  { nom: 'Alger', lat: 36.75, lon: 3.06, code: 'DZ', tunisienne: false },
  { nom: 'Oran', lat: 35.7, lon: -0.63, code: 'DZ', tunisienne: false },
  { nom: 'Tizi-Ouzou', lat: 36.72, lon: 4.05, code: 'DZ', tunisienne: false },
  { nom: 'Tunis', lat: 36.8, lon: 10.18, code: 'TN', tunisienne: true },
  { nom: 'Tabarka', lat: 36.95, lon: 8.76, code: 'TN', tunisienne: true },
  { nom: 'Ghardimaou', lat: 36.45, lon: 8.44, code: 'TN', tunisienne: true },
] as const;

for (const v of VILLES) {
  const lieu = { countryCode: v.code, lat: v.lat, lon: v.lon };
  const bloque = accesTunisieRequis(lieu, [], false, haversine);
  verifier(
    `${v.nom} : ${v.tunisienne ? 'panneau Tunisie' : 'navigation lancee, gratuitement'}`,
    bloque === v.tunisienne,
    v.tunisienne ? '' : 'le document : << Gratuit, navigation lancee >>',
  );
}

/* LA CONTRE-EPREUVE QUI DESIGNE LE COUPABLE. Les cinq villes du tableau tombent dans le
 * rectangle historique ; si elles n'y tombaient plus, le script passerait au vert sans que la
 * correction ait rien prouve — c'est le defaut lui-meme qu'il faut tenir sous la main. */
const RECTANGLE_TN = (lat: number, lon: number) =>
  lat > 30 && lat < 37.6 && lon > 7.5 && lon < 11.8 && !(lat < 34 && lon < 8.3);
verifier(
  'LE RECTANGLE HISTORIQUE SE TROMPAIT BIEN SUR CES CINQ VILLES',
  (['Annaba', 'El Tarf', 'El Kala', 'Souk Ahras', 'Tebessa'] as const).every((nom) => {
    const v = VILLES.find((x) => x.nom === nom)!;
    return RECTANGLE_TN(v.lat, v.lon);
  }) && !RECTANGLE_TN(36.37, 6.61),
  'sans cela, ce script prouverait une correction sans defaut',
);

/* ------------------------------------------------------------------ 2 */
console.log("\nL'ORDRE DES SOURCES : LE PAYS DECLARE PASSE AVANT LES COORDONNEES");

verifier(
  'le code rendu par le geocodeur fait foi',
  paysDuLieu({ countryCode: 'DZ', lat: 36.9, lon: 7.77 }) === 'DZ',
  'Annaba est algerienne, et sa source le dit',
);
verifier(
  'en minuscules aussi',
  paysDuLieu({ countryCode: 'dz', lat: 36.9, lon: 7.77 }) === 'DZ',
  'Nominatim rend « dz », Photon rend « DZ » : les deux doivent passer',
);
verifier(
  'un code inconnu ne fait pas foi',
  paysDuLieu({ countryCode: 'XX', lat: 36.75, lon: 3.06 }) === 'DZ',
  'on retombe sur la position plutot que de rendre un pays que WIN ne dessert pas',
);
verifier(
  'sans code declare, la position repond encore',
  paysDuLieu({ lat: 36.8, lon: 10.18 }) === 'TN',
  'Tunis reste tunisienne : le repli existe toujours, il est juste passe en dernier',
);

/* ------------------------------------------------------------------ 3 */
console.log('\nLE DOUTE PROFITE AU CONDUCTEUR');

/* UN CARRE D'UN DEGRE AVEC UN TROU AU MILIEU, ET UN ILOT A PART. Fabrique, et c'est voulu :
 * une frontiere reelle ne dirait pas si la fonction gere les trous et les morceaux separes,
 * parce qu'on ne saurait pas ou se placer pour la piquer. Ici, chaque point d'epreuve est
 * choisi. Il sert des cette section : eprouver le repli en cas de panne demande que la mesure
 * soit reellement lancee, donc qu'un contour existe. */
const carreAvance = prepareContour({
  type: 'MultiPolygon',
  coordinates: [
    [
      [[9, 36], [10, 36], [10, 37], [9, 37], [9, 36]],
      [[9.4, 36.4], [9.6, 36.4], [9.6, 36.6], [9.4, 36.6], [9.4, 36.4]],
    ],
    [[[11, 34], [11.2, 34], [11.2, 34.2], [11, 34.2], [11, 34]]],
  ],
});

verifier(
  "l'abonnement paye ferme la question",
  !accesTunisieRequis({ countryCode: 'TN', lat: 36.8, lon: 10.18 }, [], true, haversine),
  '<< Si l acces Tunisie est deja paye et active pour ce telephone, aucun panneau >>',
);
/* CE CONTROLE N'EXECUTAIT RIEN, ET IL ETAIT VERT. Il passait une trace VIDE : la fonction
 * rendait `false` sur le trajet trop court bien avant d'appeler la mesure, l'exception n'etait
 * jamais levee, et le `catch` n'etait jamais atteint. Le test de mutation l'a montre — on
 * pouvait remplacer << en cas d'erreur, laisser rouler >> par << en cas d'erreur, bloquer >>
 * sans que rien ne rougisse. Il faut un contour ET une vraie trace pour que la mesure soit
 * appelee, donc pour que la panne se produise. */
verifier(
  'une erreur de calcul ne bloque pas',
  !accesTunisieRequis(
    { countryCode: 'DZ', lat: 36.9, lon: 7.77 },
    [[9.1, 36.1], [9.3, 36.1]],
    false,
    () => {
      throw new Error('panne');
    },
    { TN: carreAvance },
  ),
  '<< En cas de doute ou d erreur de la verification, ne pas bloquer >>',
);
verifier(
  'un contour absent ne bloque pas',
  !accesTunisieRequis({ countryCode: 'DZ', lat: 36.9, lon: 7.77 }, [[7.7, 36.9], [7.8, 37.0]], false, haversine, {}),
  'le polygone n est pas encore embarque : on laisse rouler',
);

/* ------------------------------------------------------------------ 4 */
console.log('\nLA GEOMETRIE REPOND, SUR UN CONTOUR FABRIQUE');

const carre = carreAvance;

verifier('dedans est dedans', dansLePays(9.2, 36.2, carre));
verifier('dehors est dehors', !dansLePays(8.5, 36.5, carre));
verifier(
  'LE TROU EST DEHORS',
  !dansLePays(9.5, 36.5, carre),
  'un lac frontalier, une enclave : le contour exterieur ne suffit pas',
);
verifier(
  'LE SECOND MORCEAU COMPTE AUSSI',
  dansLePays(11.1, 34.1, carre),
  'Djerba et les Kerkennah sont tunisiennes, et ce sont des contours separes',
);
verifier(
  'un point a l autre bout du monde est ecarte',
  !dansLePays(-74, 40.7, carre),
  "il est hors de la boite englobante, et hors du contour : les deux doivent le refuser",
);
/* UN POINT PILE SUR UN SOMMET, ET LA CONVENTION QUI LE TRANCHE.
 *
 * (9,5 ; 36,4) est exactement sur le bord bas du trou. Le lancer de rayon ne rend une reponse
 * stable sur les sommets que si la comparaison de latitude est STRICTE d'un cote et pas de
 * l'autre : ecrire `>=` des deux cotes compte le sommet deux fois, le trou disparait, et le
 * point bascule a l'interieur du pays.
 *
 * Ce n'est pas une subtilite d'ecole. La frontiere algero-tunisienne reelle porte des milliers
 * de sommets, et une position GPS arrondie peut tomber pile sur l'un d'eux. Ce qui compte
 * n'est pas de quel cote on range ce point — c'est que la reponse ne depende pas du sommet
 * qu'on a frole. */
verifier(
  'UN POINT PILE SUR UN SOMMET EST TRANCHE SANS HESITER',
  !dansLePays(9.5, 36.4, carre),
  'sur le bord du trou : la comparaison de latitude doit rester stricte d un seul cote',
);

/* ------------------------------------------------------------------ 5 */
console.log('\nLA LONGUEUR DU TRAJET DANS LE PAYS, MESUREE');

/** Une ligne droite de `n` points entre deux longitudes, a latitude constante. */
function ligne(lonA: number, lonB: number, lat: number, n: number): PointLonLat[] {
  return Array.from({ length: n }, (_, i) => [lonA + ((lonB - lonA) * i) / (n - 1), lat] as PointLonLat);
}

verifier(
  'un trajet entierement dehors mesure zero',
  kmDansLePays(ligne(8, 8.5, 36.5, 50), carre, haversine) === 0,
);
const dedans = kmDansLePays(ligne(9.1, 9.3, 36.1, 50), carre, haversine);
verifier(
  'un trajet entierement dedans mesure sa longueur',
  Math.abs(dedans - haversine(36.1, 9.1, 36.1, 9.3) / 1000) < 0.05,
  `mesure ${dedans.toFixed(2)} km`,
);
/* LE SEGMENT UNIQUE ET LONG, qui est tout l'objet du pas de deux cents metres. Deux points,
 * cent kilometres, et la frontiere au milieu : le programme du document compterait les cent
 * kilometres du cote ou tombe le milieu. */
const traversant = kmDansLePays([[8.5, 36.5], [9.5, 36.5]] as PointLonLat[], carre, haversine);
/* CE QUI COMPTE VRAIMENT SUR CE SEGMENT : il entre dans le carre a 9,0 et replonge dans le
 * trou a 9,4 — seuls ces quatre dixiemes de degre sont dans le pays. Mon premier attendu
 * disait 9,0 a 9,5 et le controle est parti rouge sur du code juste : la fonction avait raison,
 * le trou etait oublie par l'epreuve, pas par elle. Le cas est garde tel quel : il prouve
 * desormais le decoupage ET le trou d'un seul coup. */
const dansLeCarre = haversine(36.5, 9, 36.5, 9.4) / 1000;
verifier(
  'UN SEGMENT DE DEUX POINTS EST DECOUPE, ET NON JUGE SUR SON MILIEU',
  Math.abs(traversant - dansLeCarre) < 0.5,
  `${traversant.toFixed(1)} km mesures pour ${dansLeCarre.toFixed(1)} attendus`,
);
verifier(
  'le pas est bien celui du document',
  PAS_ECHANTILLON_M === 200 && KM_MIN_DANS_LE_PAYS === 1,
  '<< echantillonnage tous les ~200 m >>, << plus de 1 km >>',
);
/* LE SEUIL, DES DEUX COTES. Huit cents metres dans le pays ne declenchent rien ; un kilometre
 * et demi declenchent. Sans ces deux-la, le seuil pourrait valoir n'importe quoi. */
const contourTN = { TN: carre };
const court: PointLonLat[] = [[9.1, 36.1], [9.1 + 0.0089, 36.1]];
const long: PointLonLat[] = [[9.1, 36.1], [9.1 + 0.0167, 36.1]];
verifier(
  'HUIT CENTS METRES EN TUNISIE NE DECLENCHENT PAS',
  !accesTunisieRequis({ countryCode: 'DZ', lat: 36.9, lon: 7.77 }, court, false, haversine, contourTN),
  `mesure ${kmDansLePays(court, carre, haversine).toFixed(2)} km`,
);
verifier(
  'UN KILOMETRE ET DEMI DECLENCHENT',
  accesTunisieRequis({ countryCode: 'DZ', lat: 36.9, lon: 7.77 }, long, false, haversine, contourTN),
  `mesure ${kmDansLePays(long, carre, haversine).toFixed(2)} km — << Annaba vers Tunis >> est ce cas`,
);

/* ------------------------------------------------------------------ 6 */
console.log("\nPLUS AUCUN RECTANGLE NE DECIDE, ET LE PAYS ARRIVE JUSQU'ICI");

const geocode = sansCommentaires(lire('apps/mobile/src/search/geocode.ts'));
verifier(
  'Nominatim : le bloc adresse est declare',
  /address\?: \{ country_code\?: string \}/.test(geocode),
  'ce qui n est pas declare n est pas lu, et le pays mourait a cette frontiere de type',
);
verifier(
  'Nominatim : le code remonte dans le resultat',
  /countryCode: \(r\.address\?\.country_code \|\| ''\)\.toUpperCase\(\)/.test(geocode),
);
verifier(
  'Photon : le code remonte aussi',
  /countryCode: \(p\.countrycode \|\| ''\)\.toUpperCase\(\)/.test(geocode),
  'il etait lu pour l etiquette, puis jete',
);

for (const f of [
  'apps/mobile/app/index.tsx',
  'apps/mobile/src/search/usePlaceSearch.ts',
  'apps/mobile/src/place/placePhoto.ts',
  'apps/mobile/src/components/AddPlaceSheet.tsx',
]) {
  verifier(
    `${f.split('/').pop()} ne consulte plus le rectangle`,
    !/countryFromCoords/.test(sansCommentaires(lire(f))),
    '<< Supprimer toute detection de la Tunisie par rectangle, partout dans le code >>',
  );
}
verifier(
  'la recherche etiquette avec la fonction unique',
  /countryCode: paysDuLieu\(p\) \?\? p\.country/.test(sansCommentaires(lire('apps/mobile/src/search/usePlaceSearch.ts'))),
  "constater l absence du rectangle ne suffit pas : il faut que QUELQUE CHOSE ait pris sa place",
);
verifier(
  'le depart passe par la fonction unique',
  /accesTunisieRequis\(selectedPlace, chosen\?\.geometry \?\? \[\], tunisia\.unlocked, haversine\)/.test(
    sansCommentaires(lire('apps/mobile/app/index.tsx')),
  ),
  '<< Une seule fonction decide, utilisee partout >>',
);
verifier(
  'le trajet a pied emprunte le meme chemin',
  sansCommentaires(lire('apps/mobile/app/index.tsx')).split('accesTunisieRequis(').length === 2,
  "<< Prevoir la meme verification pour le trajet a pied >> : un seul passage, donc les deux modes",
);

/* ------------------------------------------------------------------ 6 bis */
console.log('\nLE CONTOUR REEL, SANS AUCUN PAYS DECLARE — LES MEMES VILLES, PAR LA POSITION SEULE');

/* ICI, PLUS DE CODE ISO : seules les coordonnees parlent. C'est le cas de l'appui long sur la
 * carte et de la position du conducteur, que le pays rendu par le geocodeur ne couvre pas.
 * Chaque ville du document est posee sur le contour reel telechargé de Natural Earth, et c'est
 * `paysDuLieu` qui repond. */
for (const v of VILLES) {
  verifier(
    `${v.nom} par ses seules coordonnees : ${v.code}`,
    paysDuLieu({ lat: v.lat, lon: v.lon }) === v.code,
    `le rectangle historique repondait ${RECTANGLE_TN(v.lat, v.lon) ? 'TN' : v.code}`,
  );
}
/* DES POINTS QUE LE TABLEAU DU DOCUMENT NE DONNE PAS, et qui eprouvent autre chose : le grand
 * sud, les iles, et la mer entre les deux pays. */
for (const [nom, lat, lon, attendu] of [
  ['Tamanrasset', 22.79, 5.53, 'DZ'],
  ['Djanet', 24.55, 9.48, 'DZ'],
  ['Djerba', 33.81, 10.86, 'TN'],
  ['Tataouine', 32.93, 10.45, 'TN'],
  ['Sfax', 34.74, 10.76, 'TN'],
  ['la mer, au large de Bone', 37.3, 8.1, null],
  ['le Sahara libyen', 26.0, 13.0, null],
] as const) {
  verifier(
    `${nom} : ${attendu ?? 'aucun des deux'}`,
    paysDuLieu({ lat, lon }) === attendu,
    attendu === 'TN' ? 'une ile, ou un morceau separe du contour' : '',
  );
}
/* LA FRANCE N'A PAS DE CONTOUR, ET DOIT QUAND MEME REPONDRE. Elle est servie par le rectangle
 * historique, qui ne touche ni l'Algerie ni la Tunisie : il commence au-dessus du
 * quarante-et-unieme parallele, quatre degres au nord du point le plus septentrional des deux.
 * Rien ne le defendait, et supprimer tout le repli laissait le script entierement vert — alors
 * qu'un conducteur a Marseille y perdait son pays, et donc l'etiquette de ses resultats de
 * recherche. */
for (const [nom, lat, lon] of [
  ['Paris', 48.8566, 2.3522],
  ['Marseille', 43.2965, 5.3698],
] as const) {
  verifier(`${nom} reste francaise, par le repli`, paysDuLieu({ lat, lon }) === 'FR');
}
verifier(
  "LES DEUX CONTOURS NE SE CHEVAUCHENT PAS",
  (['DZ', 'TN'] as const).every((code) =>
    VILLES.filter((v) => v.code === code).every((v) => paysDuLieu({ lat: v.lat, lon: v.lon }) === code),
  ),
  "c'est le chevauchement des rectangles qui a tout declenche : deux contours reels ne peuvent pas se le permettre",
);
/* CE CONTROLE EN PROUVE UN AUTRE, PAR LA BANDE. Intervertir l'ordre dans lequel les contours
 * sont interroges ne change aucune reponse, et le test de mutation le confirme — ce qui est
 * exactement ce qu'on veut lire : si l'ordre importait, c'est qu'un point appartiendrait aux
 * deux pays a la fois. L'ordre etait decisif avec les rectangles ; il ne l'est plus. */

/* ------------------------------------------------------------------ 6 ter */
console.log("\nLES ALERTES DE VIGILANCE REVIENNENT AU NORD-EST ALGERIEN");

/* CE DEFAUT N'EST DANS AUCUN DOCUMENT, et il touche la securite et non la facturation. La
 * banniere des vigilances cherche la wilaya la plus proche, et ne cherche rien du tout hors
 * d'Algerie — a juste titre : un conducteur a Tunis ne doit pas lire une alerte algerienne.
 * Mais le pays venait du meme rectangle : a Annaba, a El Tarf, a Tebessa, l'application tenait
 * le conducteur pour etranger et ne lui passait NI pluie, NI vent, NI route barree. */
const banniere = sansCommentaires(lire('apps/mobile/src/components/SeasonalBanner.tsx'));
verifier(
  'la banniere dit elle-meme le pays, au lieu de le laisser deviner',
  /wilayaLaPlusProche\(position, position \? paysDuLieu\(position\) : null\)/.test(banniere),
  'le module partage sert aussi au serveur : il n embarque pas les contours, donc l appelant tranche',
);
for (const v of VILLES.filter((x) => x.code === 'DZ')) {
  verifier(
    `${v.nom} : le conducteur recoit de nouveau les vigilances`,
    wilayaLaPlusProche({ lat: v.lat, lon: v.lon }, paysDuLieu({ lat: v.lat, lon: v.lon })) !== null,
    RECTANGLE_TN(v.lat, v.lon) ? "le rectangle le tenait pour etranger : aucune alerte" : '',
  );
}
verifier(
  'et Tunis reste sans vigilance algerienne',
  wilayaLaPlusProche({ lat: 36.8, lon: 10.18 }, paysDuLieu({ lat: 36.8, lon: 10.18 })) === null,
  "la regle d origine est conservee : c'est son entree qui etait fausse",
);

/* ------------------------------------------------------------------ 7 */
console.log("\nCE SCRIPT TIENT DEBOUT SUR LA MACHINE DE COMPILATION, PAS SEULEMENT ICI");

/* IL EST PASSE AU VERT EN LOCAL ET A ECHOUE LA-BAS : << Cannot find module 'zod' >>. La cause
 * n'est pas dans la regle eprouvee mais dans un import — `../shared` est un BARIL qui
 * reexporte tout le module partage, et l'importer tire la recherche, les signalements et leurs
 * dependances. Les verificateurs tournent AVANT que les dependances du telephone soient
 * installees sur la machine de compilation : seuls des fichiers sans dependance exterieure
 * peuvent etre atteints depuis ici.
 *
 * LE CONTROLE SUIT LES IMPORTS DE PROCHE EN PROCHE plutot que de lire une liste ecrite a la
 * main : une liste aurait vieilli au premier fichier ajoute, et ce defaut-la ne se voit qu'une
 * fois le build rouge. */
const vus = new Set<string>();
const aVisiter = ['apps/mobile/scripts/verifier-acces-tunisie.ts'];
const horsDuDepot: string[] = [];
while (aVisiter.length > 0) {
  const fichier = aVisiter.pop()!;
  if (vus.has(fichier)) continue;
  vus.add(fichier);
  const source = lire(fichier);
  for (const m of source.matchAll(/^import[\s\S]*?from '([^']+)';/gm)) {
    const cible = m[1] ?? '';
    if (cible.startsWith('node:')) continue;
    if (!cible.startsWith('.')) {
      horsDuDepot.push(`${fichier} -> ${cible}`);
      continue;
    }
    const base = resolve(resolve(racine, fichier), '..', cible).replace(/\\/g, '/');
    const rel = base.slice(base.indexOf('apps/'));
    aVisiter.push(rel.endsWith('.ts') ? rel : `${rel}.ts`);
  }
}
verifier(
  'aucun fichier atteint ne depend d un paquet installe',
  horsDuDepot.length === 0,
  horsDuDepot.join(' ; '),
);
verifier(
  'et le baril du module partage n est jamais emprunte',
  ![...vus].some((f) => /\/shared'?$/.test(f) || f.endsWith('/shared.ts')),
  "`../shared` reexporte tout : un seul import suffit a faire tomber l etape",
);

/* ------------------------------------------------------------------ */
console.log(
  fautes === 0
    ? '\nAnnaba est algerienne, et le panneau Tunisie ne se leve que sur un vrai trajet\n'
      + 'tunisien.\n'
    : `\n${fautes} controle(s) a corriger.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
