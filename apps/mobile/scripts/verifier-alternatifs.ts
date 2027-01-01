/**
 * Eprouve LES ITINERAIRES ALTERNATIFS AFFICHES SUR LA CARTE, AU CHOIX : la regle vient du point 1
 * du document « Trois points », le dessin du document « Itineraires alternatifs » qui
 * remplace les deux precedents (decembre 2026).
 *
 *   << Avant le depart, l'application propose deja jusqu'a 3 trajets. Ces trajets doivent aussi
 *   se voir sur la carte, avec la duree et la distance de chacun. >>
 *
 *   << Pendant la navigation, le bouton de la colonne de gauche ("vue d'ensemble") doit aussi
 *   afficher les autres trajets possibles [...] Les alternatives doivent etre valables a partir
 *   de la position actuelle [...] recalculer les alternatives depuis la position actuelle vers
 *   l'arrivee, afficher un petit indicateur de chargement, et garder le trajet suivi tel quel. >>
 *
 *   << Ecarter les doublons : pour chaque alternatif, calculer la part de son trace commune avec
 *   le trajet suivi (points a moins de 30 m). Si elle depasse 85 %, ou si sa duree est inferieure
 *   d'une seconde, ignorer l'alternatif. Garder 2 alternatifs au maximum. >>
 *
 * =============================================================================================
 * CE QUE CE SCRIPT EPROUVE VRAIMENT
 * =============================================================================================
 *
 * LA REGLE D'ABORD, LE CODE ENSUITE. La premiere moitie n'ouvre aucun fichier : elle APPELLE
 * `partCommune`, `ecarterDoublons` et `placerBulles` sur des traces fabriques dont on connait la
 * reponse — deux routes confondues, deux routes qui divergent, un alternatif plus rapide que le
 * trajet suivi. Une regle de geometrie ne se verifie pas en relisant le code qui la porte ; elle
 * se verifie en la faisant repondre.
 *
 * CE QUI NE SE VERIFIE QUE DANS LE TEXTE. Le branchement — la requete a `alternates: 2`, la zone
 * de toucher de trente points, l'expression MapLibre, le minuteur de retour — ne s'execute que
 * dans l'application, avec une carte et un GPS. Pour ceux-la, le script lit le code, et chaque
 * controle est ancre sur la ligne qui porte la regle, jamais sur le fichier entier : une chaine
 * cherchee partout reste verte alors que la regle a disparu de l'endroit ou elle comptait.
 *
 * LE PIEGE QUE CE SCRIPT GARDE EN PREMIER. L'expression de couleur des alternatifs est ecrite
 * `['==', ['get', 'estompe'], true]` et non `['get', 'estompe']`. Sur un trace qui ne porterait
 * pas cette propriete, `get` rend `null` : MapLibre refuse alors l'expression et
 * RETIRE LA COUCHE ENTIERE, en silence. C'est exactement ce qui avait efface le trace vert en
 * decembre — l'application tournait, la carte s'affichait, et l'itineraire n'etait plus la.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-alternatifs.ts
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ecarterDoublons,
  partCommune,
  ECART_DUREE_MIN_S,
  MAX_ALTERNATIFS,
  PART_COMMUNE_MAX,
  SEUIL_PROCHE_M,
} from '../src/navigation/alternatives';
import {
  BULLE,
  BULLE_COMPACTE,
  boutsReserves,
  commune,
  corps,
  placerBulles,
  pointsAuxFractions,
  pointsDeSens,
  tracePlusProche,
  versEcran,
  SENS,
  type Cadre,
  type Cote,
} from '../src/navigation/bulles';
import { ecartCourt, ecartDuree } from '../src/navigation/ecartDuree';
import { CONTOUR_TRACE, REGLAGE_TRACES, selonZoom } from '../src/navigation/reglageTraces';
import { decouper } from '../src/navigation/troncons';
import type { Route } from '../src/navigation/routing';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  — ${detail}` : ''}`);
  if (!ok) fautes++;
}

const RACINE = resolve(__dirname, '../../..');
/* Le depot est en CRLF : une ancre multi-lignes ecrite en \n n'y trouve rien, et un controle qui
 * ne lit rien passe au vert sans avoir rien prouve. */
const lire = (chemin: string) => readFileSync(resolve(RACINE, chemin), 'utf8').replace(/\r\n/g, '\n');

/* ------------------------------------------------------------------ outils d'epreuve */

/** Une ligne droite de `n` points, d'ouest en est, a partir d'un coin. */
function ligne(lon0: number, lat0: number, n: number, pas = 0.001): [number, number][] {
  return Array.from({ length: n }, (_, i) => [lon0 + i * pas, lat0] as [number, number]);
}

/** Un trajet minimal : seuls la geometrie, la duree et la distance comptent ici. */
function trajet(geometry: [number, number][], durationS: number, distanceM = 10_000): Route {
  return { geometry, durationS, distanceM, maneuvers: [], cumulativeM: [], forme: '' };
}

/* ------------------------------------------------------------------ 1 */
console.log('\nLA PART COMMUNE SE MESURE, ELLE NE SE DEVINE PAS');

const droite = ligne(3.0, 36.75, 300);

verifier(
  'un trace confondu avec lui-meme est commun a cent pour cent',
  partCommune(droite, droite) === 1,
  'la borne haute, celle qui fait ecarter un doublon',
);
verifier(
  'deux traces a cent kilometres l un de l autre n ont rien en commun',
  partCommune(droite, ligne(4.2, 35.8, 300)) === 0,
  'la borne basse, celle qui fait garder un vrai alternatif',
);
/* UN DECALAGE DE VINGT METRES RESTE « LE MEME ENDROIT », et c'est la regle du document : les deux
 * sens d'une route, ou deux releves GPS de la meme voie, sont a cette distance l'un de l'autre. */
const vingtMetres = 20 / 110_540;
verifier(
  'un trace decale de vingt metres est encore le meme chemin',
  partCommune(droite, ligne(3.0, 36.75 + vingtMetres, 300)) === 1,
  `moins de ${SEUIL_PROCHE_M} m : le document range ces points « au meme endroit »`,
);
/* QUARANTE METRES, EN REVANCHE, EST UNE AUTRE ROUTE — c'est la contre-epreuve de la precedente :
 * sans elle, un seuil devenu infini passerait inapercu. */
const quaranteMetres = 40 / 110_540;
verifier(
  'un trace decale de quarante metres ne l est plus',
  partCommune(droite, ligne(3.0, 36.75 + quaranteMetres, 300)) === 0,
  `au-dela de ${SEUIL_PROCHE_M} m, deux routes paralleles sont deux routes`,
);
/* MOITIE-MOITIE : la premiere moitie du candidat suit la route, la seconde s'en va. On attend une
 * part commune proche d'un demi — et c'est ce chiffre, entre les deux bornes, qui prouve que la
 * fonction COMPTE les points au lieu de repondre par tout ou rien. */
const moitie: [number, number][] = [...ligne(3.0, 36.75, 150), ...ligne(3.15, 36.9, 150)];
const part = partCommune(moitie, droite);
verifier(
  'un trace qui quitte la route a mi-chemin est commun pour moitie',
  part > 0.45 && part < 0.55,
  `mesure : ${(part * 100).toFixed(0)} %`,
);
verifier(
  "elle n'est PAS symetrique, et c'est voulu",
  partCommune(ligne(3.0, 36.75, 100), [...droite, ...ligne(5.0, 38.0, 300)]) === 1 &&
    partCommune([...droite, ...ligne(5.0, 38.0, 300)], ligne(3.0, 36.75, 100)) < 0.5,
  'un long detour recouvre la route directe sans lui ressembler',
);
verifier(
  'un trace vide ne ressemble a rien',
  partCommune([], droite) === 0 && partCommune(droite, []) === 0,
);

/* ------------------------------------------------------------------ 2 */
console.log('\nLES DOUBLONS SONT ECARTES, LES VRAIS ALTERNATIFS SONT GARDES');

const suivi = trajet(droite, 1_000);
const memeChemin = trajet(ligne(3.0, 36.75 + vingtMetres, 300), 1_100);
const autreChemin = trajet([...ligne(3.0, 36.75, 20), ...ligne(3.02, 36.9, 280)], 1_200);
const encoreUnAutre = trajet([...ligne(3.0, 36.75, 20), ...ligne(3.02, 36.6, 280)], 1_300);
const unTroisieme = trajet([...ligne(3.0, 36.75, 20), ...ligne(3.02, 37.1, 280)], 1_400);

verifier(
  'LE MEME CHEMIN EST ECARTE',
  ecarterDoublons(suivi, [memeChemin]).length === 0,
  `plus de ${Math.round(PART_COMMUNE_MAX * 100)} % de trace commun : ce sont trois lignes superposees`,
);
verifier(
  'un vrai detour est garde',
  ecarterDoublons(suivi, [autreChemin]).length === 1,
  "<< si aucun vrai alternatif n'existe, ne rien afficher de plus >> — mais celui-ci en est un",
);
/* ENCADRER LE SEUIL, ET NON SEULEMENT LE FRANCHIR. Les deux cas precedents sont a 100 % et a
 * 7 % de trace commun : ils prouvent que la fonction trie, mais pas OU elle coupe. Le test de
 * mutation l'a montre sans appel — porter le seuil de 85 % a 99 %, ou le descendre a 20 %,
 * laissait le script entierement vert. Les deux traces qui suivent se tiennent de part et
 * d'autre de la coupe, a quatre-vingt-dix et cinquante pour cent : ils ne peuvent pas etre
 * classes juste par un seuil deplace. */
const presqueLeMeme = trajet(
  [...ligne(3.0, 36.75, 270), ...ligne(3.3, 36.95, 30)],
  1_200,
);
verifier(
  'UN ALTERNATIF A QUATRE-VINGT-DIX POUR CENT COMMUN EST ECARTE',
  Math.round(partCommune(presqueLeMeme.geometry, droite) * 100) === 90 &&
    ecarterDoublons(suivi, [presqueLeMeme]).length === 0,
  `la coupe est a ${Math.round(PART_COMMUNE_MAX * 100)} %, et il est au-dessus`,
);
const moitieMoitie = trajet(moitie, 1_200);
verifier(
  'UN ALTERNATIF A CINQUANTE POUR CENT COMMUN EST GARDE',
  ecarterDoublons(suivi, [moitieMoitie]).length === 1,
  'il quitte la route a mi-chemin : c est un autre trajet, pas une doublure',
);
verifier(
  'UN ALTERNATIF PLUS RAPIDE QUE LE TRAJET SUIVI EST ECARTE',
  ecarterDoublons(trajet(droite, 1_000), [trajet(autreChemin.geometry, 1_000 - ECART_DUREE_MIN_S - 1)]).length === 0,
  "c'est presque toujours le trajet suivi lui-meme, recalcule depuis un autre point",
);
verifier(
  "une seconde d'ecart ne suffit pas a l'ecarter",
  ecarterDoublons(trajet(droite, 1_000), [trajet(autreChemin.geometry, 1_000 - ECART_DUREE_MIN_S)]).length === 1,
  'la borne est celle du document, au chiffre pres',
);
/* LA CONTRE-EPREUVE DE LA BORNE : trente secondes de gagnees, c'est au-dela de la seconde du
 * document, donc ecarte. Sans ce cas, porter `ECART_DUREE_MIN_S` a une minute entiere ne se
 * voyait pas — le test de mutation est passe tout vert sur une regle devenue soixante fois plus
 * permissive. */
verifier(
  'TRENTE SECONDES DE GAGNEES, ET IL EST ECARTE',
  ecarterDoublons(trajet(droite, 1_000), [trajet(autreChemin.geometry, 970)]).length === 0,
  `la borne vaut ${ECART_DUREE_MIN_S} s : au-dela, c'est le trajet suivi recalcule`,
);
verifier(
  'DEUX AU MAXIMUM',
  ecarterDoublons(suivi, [autreChemin, encoreUnAutre, unTroisieme]).length === MAX_ALTERNATIFS,
  'trois traces estompes rendent la carte illisible',
);
verifier(
  'et ce sont les plus rapides qui restent',
  ecarterDoublons(suivi, [unTroisieme, encoreUnAutre, autreChemin]).map((r) => r.durationS).join(',') ===
    `${autreChemin.durationS},${encoreUnAutre.durationS}`,
  "l'ordre d'arrivee du serveur ne decide pas de ce qu'on montre",
);
verifier(
  'DEUX ALTERNATIFS QUI PRENNENT LE MEME DETOUR N EN FONT QU UN',
  ecarterDoublons(suivi, [autreChemin, trajet(autreChemin.geometry, 1_250), encoreUnAutre]).map((r) => r.durationS).join() ===
    '1200,1300',
  'sinon un seul trait bleu porterait deux bulles',
);
verifier(
  'LE TRAJET « AVEC BOUCHON » EST TOUJOURS MONTRE, meme presque identique au conseille',
  ecarterDoublons(suivi, [{ ...memeChemin, durationS: 900, incident: { raison: 'jam', ids: ['a'], zones: [], retardS: 480 } }, autreChemin]).length === 2,
);
{
  const terre = { douteuxM: 900, aVerifier: true, troncons: [] as [number, number][] };
  const rapide = { ...autreChemin, durationS: 100, surface: terre };
  verifier(
    'UN TRAJET A VERIFIER PEUT ETRE PLUS RAPIDE : il est montre, mais en dernier',
    ecarterDoublons(suivi, [rapide, encoreUnAutre]).map((r) => r.durationS).join() === `${encoreUnAutre.durationS},100` &&
      ecarterDoublons(suivi, [{ ...rapide, surface: { ...terre, aVerifier: false } }]).length === 0,
  );
}
/* LE POINT UNIQUE EST LOIN DE LA ROUTE, ET CE DETAIL EST TOUT LE CONTROLE. Pose SUR le trajet
 * suivi, il etait de toute facon ecarte comme doublon — la part commune d'un seul point
 * confondu vaut cent pour cent. Le refus venait donc d'un autre filtre que celui qu'on
 * croyait eprouver, et supprimer la regle des deux points passait inapercu. Loin de la route,
 * seul le compte de points peut le refuser. */
verifier(
  'un trace de moins de deux points est refuse',
  ecarterDoublons(suivi, [trajet([[5.0, 38.0]], 1_200)]).length === 0,
  'une ligne a un point ne se dessine pas',
);
verifier(
  'aucun candidat, aucun alternatif, et pas d erreur',
  ecarterDoublons(suivi, []).length === 0,
);

/* ------------------------------------------------------------------ 3 */
console.log('\nLE BLEU NE SE DESSINE QUE LA OU IL S ECARTE DU VERT');

/** Relie des points par des lignes droites, un repere tous les 0,002 degre environ. */
function chemin(...p: [number, number][]): [number, number][] {
  const s: [number, number][] = [p[0]!];
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1]!, p[i]!];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.002));
    for (let k = 1; k <= n; k++) s.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return s;
}
/* LA MAQUETTE DU CLIENT : Tizi Ouzou vers la mer par Mekla et Azazga. Un alternatif passe au nord
 * et rejoint le vert avant Azazga ; l'autre le quitte a Mekla et le retrouve a Azazga. */
const TIZI: [number, number] = [4.05, 36.71];
const MEKLA: [number, number] = [4.27, 36.68];
const COUDE: [number, number] = [4.35, 36.72];
const AZAZGA: [number, number] = [4.37, 36.75];
const MER: [number, number] = [4.42, 36.89];
const vertTizi = chemin(TIZI, MEKLA, COUDE, AZAZGA, MER);
const parLeNord = chemin(TIZI, [4.1, 36.76], [4.25, 36.78], AZAZGA, MER);
const parMekla = chemin(TIZI, MEKLA, [4.29, 36.73], AZAZGA, MER);
const tizi = [vertTizi, parLeNord, parMekla];
const coupe = decouper(tizi);
const distM = (a: [number, number], b: [number, number]) =>
  Math.hypot((a[0] - b[0]) * 111_320 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 110_540);
const pres = (p: [number, number], t: [number, number][], m: number) => t.some((q) => distM(p, q) <= m);

for (const [nom, i, quitte] of [
  ['par le nord', 1, TIZI],
  ['par Mekla', 2, MEKLA],
] as const) {
  const m = coupe.propres(i, [0]);
  verifier(`${nom} : un seul morceau bleu`, m.length === 1, `${m.length} morceau(x)`);
  const morceau = m[0] ?? [];
  verifier(
    `${nom} : IL PART DU VERT ET Y REVIENT, sans trou`,
    pres(morceau[0] ?? [0, 0], [quitte], 300) && pres(morceau[morceau.length - 1] ?? [0, 0], [AZAZGA], 300),
  );
  verifier(
    `${nom} : ENTRE LES DEUX, IL N EST JAMAIS SOUS LE VERT`,
    morceau.length > 10 && morceau.slice(2, -2).every((p) => !pres(p, vertTizi, 25)),
  );
}
verifier(
  'le meme chemin ne laisse rien a dessiner',
  decouper([vertTizi, vertTizi]).propres(1, [0]).length === 0,
);
/* LA LIGNE DROITE A DEUX POINTS : un repere a chaque bout, dix kilometres entre les deux. Compare
 * aux points et non au trace, l'alternatif passerait pour different en son milieu. */
verifier(
  'UNE LONGUE LIGNE DROITE COMMUNE EST RECONNUE, meme sans repere au milieu',
  decouper([[[3, 36], [3.1, 36]], chemin([3, 36], [3.1, 36])]).propres(1, [0]).length === 0,
);
{
  const parallele = (m: number) => decouper([ligne(3, 36, 100), ligne(3, 36 + m / 110_540, 100)]).propres(1, [0]).length;
  verifier('la coupe est a trente metres', parallele(25) === 0 && parallele(35) === 1);
}
verifier(
  'un ecart de quelques dizaines de metres n est pas un autre chemin',
  decouper([ligne(3, 36, 200), ligne(3, 36, 200).map(([x, y], i) => [x, i === 100 ? y + 0.0004 : y] as [number, number])]).propres(1, [0])
    .length === 0,
);
{
  /* Mille kilometres, un repere tous les cinquante metres : le plus long trajet du pays. */
  const long = Array.from({ length: 20_000 }, (_, i) => [3 + 0.2 * Math.sin(i / 300), 36.7 - i * 0.00045] as [number, number]);
  const t0 = performance.now();
  decouper([long, long.map(([x, y]) => [x + 0.02, y] as [number, number]), long]);
  const ms = performance.now() - t0;
  verifier('mille kilometres se decoupent sans figer l ecran', ms < 1_500, `${ms.toFixed(0)} ms sur cet ordinateur`);
}

/* ------------------------------------------------------------------ 3 bis */
console.log('\nLES BULLES SONT A COTE DE LEUR TRACE, ET NE CACHENT RIEN');

/** Un arc de `n` points entre deux villes, gonfle de `bombe` degres vers l'est. */
function arc(a: [number, number], b: [number, number], bombe: number, n = 400): [number, number][] {
  return Array.from({ length: n }, (_, i) => {
    const f = i / (n - 1);
    return [a[0] + (b[0] - a[0]) * f + bombe * Math.sin(Math.PI * f), a[1] + (b[1] - a[1]) * f] as [number, number];
  });
}
const ALGER: [number, number] = [3.06, 36.75];
const TIARET: [number, number] = [1.32, 35.37];
/** Un telephone de 360 x 740 : recherche en haut, fiche en bas, boutons a droite. */
const cadrePour = (fiche: number): Cadre => {
  const libre = 740 - 185 - fiche;
  const air = Math.max(6, Math.min(44, libre * 0.18));
  return {
    largeur: 360,
    hauteur: 740,
    marges: { top: 185 + air, right: 76, bottom: fiche + air, left: 48 },
    zone: { minX: 8, maxX: 292, minY: 185, maxY: 740 - fiche },
  };
};
const cadre = cadrePour(320);
const propresDe = (traces: [number, number][][]) => {
  const d = decouper(traces);
  const rangs = traces.map((_, i) => i);
  return rangs.map((i) => d.propres(i, rangs));
};

for (const [nom, traces, c, compacte] of [
  ['la maquette de Tizi Ouzou', tizi, cadre, false],
  ['Alger vers Tiaret', [0, -0.35, 0.45].map((e) => arc(ALGER, TIARET, e)), cadre, false],
  ['trois traces tres voisins', [0, -0.06, 0.06].map((e) => arc(ALGER, TIARET, e)), cadre, null],
  ['une bande de carte sous une fiche haute', tizi, cadrePour(440), null],
] as const) {
  const propres = propresDe(traces as [number, number][][]);
  const r = placerBulles(traces as [number, number][][], propres, c);
  const { ecran } = versEcran(traces as [number, number][][], c);
  const boites = r.places.map((p) => corps(ecran(p.point), p.cote, r.compacte ? BULLE_COMPACTE : BULLE));
  let commun = 0;
  boites.forEach((a, i) => boites.slice(i + 1).forEach((b) => (commun += commune(a, b))));
  verifier(`${nom} : UNE BULLE PAR TRAJET, AUCUNE SUR UNE AUTRE`, boites.length === 3 && commun === 0, r.compacte ? 'duree seule' : 'completes');
  if (compacte !== null) verifier(`${nom} : elles gardent leur taille complete`, r.compacte === compacte);
  verifier(
    `${nom} : la pointe touche un trait que SEUL ce trajet emprunte`,
    r.places.every((p, i) => {
      const q = ecran(p.point);
      const mien = propres[i]!.flat().map(ecran);
      return mien.some((m) => Math.hypot(m[0] - q[0], m[1] - q[1]) < 3);
    }),
  );
  verifier(
    `${nom} : NI LE DEPART NI L ARRIVEE NE SONT CACHES, et rien ne sort de la carte visible`,
    boites.every(
      (b) =>
        boutsReserves(traces[0]!.map(ecran)).every((x) => commune(x, b) === 0) &&
        b.minX >= c.zone.minX && b.maxX <= c.zone.maxX && b.minY >= c.zone.minY && b.maxY <= c.zone.maxY,
    ),
  );
  /* Chaque bulle contre SON trace, reechantillonne finement. Celle d'un voisin peut l'etre un peu
   * quand trois traces se serrent dans cent cinquante points ; sur la maquette, aucune ne l'est. */
  const semis = traces.map((t) =>
    pointsAuxFractions([t as [number, number][]], Array.from({ length: 400 }, (_, k) => k / 399)).map(ecran),
  );
  const dans = (i: number, j: number) =>
    semis[j]!.filter(([x, y]) => {
      const b = boites[i]!;
      return x > b.minX && x < b.maxX && y > b.minY && y < b.maxY;
    }).length;
  /* Reduites a la duree, dans une bande de cent quinze points, elles peuvent le froler : deux
   * centiemes du trace, soit trois ou quatre points d'ecran. */
  verifier(
    `${nom} : AUCUNE NE RECOUVRE SON PROPRE TRACE`,
    boites.every((_, i) => dans(i, i) <= (r.compacte ? 8 : 0)),
    `sur 400 : ${boites.map((_, i) => dans(i, i)).join(', ')}`,
  );
  if (nom.startsWith('la maquette')) {
    verifier(`${nom} : ni celui d'un autre`, boites.every((_, i) => semis.every((__, j) => dans(i, j) === 0)));
  }
}
{
  const petit: Cadre = { ...cadre, zone: { minX: 60, maxX: 200, minY: 260, maxY: 340 }, marges: { top: 270, bottom: 410, left: 70, right: 170 } };
  verifier('QUAND LA PLACE MANQUE, IL NE RESTE QUE LA DUREE', placerBulles(tizi, propresDe(tizi), petit).compacte);
}
{
  /* L'alternatif ne s'ecarte qu'a la toute fin, contre l'epingle de l'arrivee : c'est la que la
   * tentation de la cacher est la plus forte. */
  const v = chemin([3.5, 36], [3, 36]);
  const fin = chemin([3.5, 36], [3.06, 36], [3.03, 36.02], [3, 36]);
  const pl = placerBulles([v, fin], propresDe([v, fin]), cadre);
  const { ecran } = versEcran([v, fin], cadre);
  const b = pl.places.map((p) => corps(ecran(p.point), p.cote, pl.compacte ? BULLE_COMPACTE : BULLE));
  verifier(
    'UN ECART TOUT PRES DE L ARRIVEE NE FAIT PAS CACHER L EPINGLE',
    b.length === 2 && b.every((x) => boutsReserves(v.map(ecran)).every((y) => commune(x, y) === 0)),
  );
}
{
  /* La pointe est sur le trace et le corps juste a cote, de face comme en coin. */
  const p: [number, number] = [100, 100];
  const b = (['haut', 'bas', 'gauche', 'droite'] as const).map((c) => corps(p, c, BULLE));
  const k = corps(p, 'haut-gauche', BULLE);
  verifier(
    'le corps est decale de la pointe, de face comme en coin',
    k.maxX === 96 && k.maxY === 96 && b[0]!.maxY === 94 && b[1]!.minY === 106 && b[2]!.maxX === 94 && b[3]!.minX === 106,
  );
}
verifier('aucun trace, aucune bulle', placerBulles([], [], cadre).places.length === 0 && placerBulles([[]], [[]], cadre).places.length === 0);
{
  const p = pointsDeSens(droite);
  const pas = p.slice(1).map((q, i) => q[0] - p[i]![0]);
  verifier(
    'les points blancs sont espaces regulierement, du depart vers l arrivee',
    p.length === 8 && pas.every((d) => d > 0 && Math.abs(d - pas[0]!) < 1e-6),
  );
}
{
  const nord = ligne(3.0, 36.8, 100);
  const sud = ligne(3.0, 36.7, 100);
  verifier(
    'ENTRE DEUX TRACES TOUCHES, C EST LE PLUS PROCHE DU DOIGT QUI REPOND',
    tracePlusProche([3.05, 36.77], [sud, nord], [0, 1]) === 1 &&
      tracePlusProche([3.05, 36.72], [sud, nord], [0, 1]) === 0 &&
      tracePlusProche([3.05, 36.77], [sud, nord], [0]) === 0,
    'et seulement parmi ceux que la carte dit touches',
  );
}
verifier(
  'l ecart de duree s ecrit comme sur la maquette',
  ecartDuree(18 * 60) === '+18 min' && ecartDuree(44 * 60 + 10) === '+44 min' && ecartDuree(65 * 60) === '+1 h 05' &&
    ecartDuree(-120) === '-2 min' && ecartDuree(29) === null,
);
verifier(
  'et sur la bulle, il tient en trois signes : « 1 h 01 · +7 »',
  ecartCourt(7 * 60) === '+7' && ecartCourt(0) === '+0' && ecartCourt(-120) === '-2' && ecartCourt(65 * 60) === '+1 h 05',
);
verifier(
  'LE TABLEAU DE REGLAGE EST CELUI DU DOCUMENT',
  JSON.stringify(REGLAGE_TRACES.map((r) => [r.zoom, r.principal, r.alternatif])) === '[[8,4,3],[10,6,4],[13,10,6]]' &&
    CONTOUR_TRACE === 1,
  'zoom 8 : 4 et 3 ; zoom 10 : 6 et 4 ; zoom 13 : 10 et 6',
);
verifier(
  'et l expression de la carte en sort telle quelle',
  JSON.stringify(selonZoom('alternatif', CONTOUR_TRACE)) === '["interpolate",["linear"],["zoom"],8,5,10,6,13,8]',
  'un point de contour blanc de chaque cote',
);

/* ------------------------------------------------------------------ 4 */
console.log('\nCE QUE LA CARTE ET LA SESSION DE NAVIGATION EN FONT');

const ecran = lire('apps/mobile/app/index.tsx');
const session = lire('apps/mobile/src/navigation/useNavigationSession.ts');
const surcouche = lire('apps/mobile/src/components/NavigationOverlay.tsx');
const bulle = lire('apps/mobile/src/components/BulleTrajet.tsx');
const fiche = lire('apps/mobile/src/components/PlaceSheet.tsx');
const cartes = lire('apps/mobile/src/components/TripCard.tsx');

/**
 * Le meme texte, sans ses commentaires.
 *
 * INDISPENSABLE AUX CONTROLES D'ABSENCE, et ce script l'a appris a ses depens : celui qui exige
 * que le recalcul des alternatives n'appelle PAS `appliquerTrajet` est parti rouge sur un code
 * juste — le mot figurait dans le commentaire qui explique precisement pourquoi on ne l'appelle
 * pas. Un controle qui lit les commentaires ne verifie pas le code : il verifie la prose.
 */
const sansCommentaires = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');

/** Le corps d'une fonction nommee, de sa declaration a la suivante — une ancre, pas un fichier. */
function bloc(source: string, depuis: string, jusqu: string): string {
  const d = source.indexOf(depuis);
  if (d < 0) return '';
  const f = source.indexOf(jusqu, d + depuis.length);
  return source.slice(d, f < 0 ? source.length : f);
}

/* L'ANCRE DE FIN EST LA FONCTION QUI SUIT IMMEDIATEMENT, et ce detail a coute un rouge : avec
 * `cadrerTraces` pour borne, le bloc avalait `prendreCeTrajet`, qui se trouve entre les deux —
 * et qui appelle `appliquerTrajet` a bon droit. Le controle d'absence lisait donc le code d'une
 * AUTRE fonction. Une ancre trop large ne se voit pas : elle rend vert ce qui devrait rougir,
 * ou l'inverse, et dans les deux cas elle ne prouve pas ce qu'elle annonce. */
const demande = bloc(ecran, 'const demanderAlternatives', 'const prendreCeTrajet');
verifier(
  'LES ALTERNATIFS SONT REDEMANDES DEPUIS LA POSITION COURANTE',
  /from: \{ lat: position\.lat, lon: position\.lon \}/.test(demande) && /alternates: 2/.test(demande),
  '<< les trajets calcules au depart ne le sont plus apres quelques kilometres >>',
);
verifier(
  'et compares a CE QUI RESTE du trajet suivi',
  /resteAParcourir\(suivi, avanceSurTraceM\)/.test(demande) && /ecarterDoublons\(/.test(demande),
  'les mesurer contre le trace depuis le depart ferait passer un doublon pour un alternatif',
);
verifier(
  'LE TRAJET SUIVI N EST PAS TOUCHE par ce calcul',
  !/appliquerTrajet|applyRoute/.test(sansCommentaires(demande)),
  "<< garder le trajet suivi tel quel >> : y toucher relancerait le guidage de zero en plein trajet",
);
verifier(
  "l'attente est montree, et l'echec reste muet",
  /setAltNavEnCours\(true\)/.test(demande) && /catch \{\s*setAltNav\(\[\]\);/.test(demande),
  'un creux de reseau en montagne est l ordinaire du terrain, pas une panne a annoncer',
);

const overview = bloc(ecran, 'const showRouteOverview', 'const zoomBy');
verifier(
  'le bouton « vue d ensemble » declenche le recalcul',
  /demanderAlternatives\(\)/.test(overview),
);
verifier(
  'UN DEUXIEME APPUI REFERME ET EFFACE LES ALTERNATIFS',
  /if \(!followMode\) \{\s*setAltNav\(\[\]\);/.test(overview),
  '<< un nouvel appui sur le bouton ramene la camera sur la voiture >>',
);
verifier(
  'et le cadrage embrasse tous les trajets quand ils arrivent',
  /cadrerTraces\(\[resteAParcourir\(nav\.route, avanceSurTraceM\), \.\.\.altsVisibles\.flatMap\(\(a\) => a\.morceaux\)\], cadreChoix\.marges\)/.test(ecran) &&
    /cadrageFait\.current === altsVisibles\) return;/.test(ecran),
  '<< la carte se cale pour montrer tous les trajets en entier >>',
);
verifier(
  'le retour sur la voiture les efface aussi',
  /const resumeFollow = useCallback\(\(\) => \{\s*setAltNav\(\[\]\);/.test(ecran),
);
verifier(
  'un minuteur ramene la camera sans qu on y touche',
  /const RETOUR_CAMERA_MS = 10_000;/.test(ecran) &&
    /if \(!choixOuvert \|\| altNavEnCours \|\| terreNav !== null\) return;/.test(ecran) &&
    /setAltNavChoisi\(null\);\s*if \(vueAlts\) setFollowMode\(true\);\s*\}, RETOUR_CAMERA_MS\)/.test(ecran),
  'dix secondes depuis le document << 11 corrections >> ; suspendu pendant une reponse ou une mise en garde',
);

verifier(
  'AVANT LE DEPART, LA CARTE SE CALE SUR TOUS LES TRAJETS',
  /cadrerTraces\(previewRoutes\.map\(\(r\) => r\.geometry\), cadreChoix\.marges\)/.test(ecran) &&
    /cadrageApercu\.current === cle\) return;/.test(ecran) &&
    /place = \[hauteurFiche, Math\.round\(cadreChoix\.marges\.top\)\];/.test(ecran) &&
    /onHauteur=\{setHauteurFiche\}/.test(ecran),
  'dans ce que la fiche laisse visible, et une seule fois : la carte appartient ensuite au doigt',
);
verifier(
  'UNE REPONSE TARDIVE NE PEINT RIEN SUR LA VUE DE CONDUITE',
  /navigating && !followMode && nav\.route && altNav\.length > 0 \? preparerAlternatifs\(nav\.route, altNav\) : \[\]/.test(ecran),
);

const touche = bloc(ecran, 'const onTracePress', 'const bulles =');
const toucheNav = bloc(ecran, 'const toucherAlternatif', 'const cadrerTraces') + bloc(ecran, 'const onAltPress', 'const altTerre');
verifier(
  'EN ROULANT, UN APPUI PROPOSE — IL NE CHANGE PAS DE ROUTE',
  /else setAltNavChoisi\(rang\);/.test(toucheNav) && /setTerreNav\(rang\);/.test(toucheNav) &&
    /toucherAlternatif\(rang\);/.test(toucheNav) &&
    !/appliquerTrajet|demanderRecalcul|prendreAlternatif/.test(sansCommentaires(toucheNav)),
  "<< Oui / Non >> : le changement n'a lieu qu'apres « Oui »",
);
verifier(
  "avant le depart, le meme geste choisit tout de suite",
  /if \(!navigating && typeof p\?\.routeIndex === 'number'\)/.test(touche) && /\n      choisirTrajet\(rang\);/.test(touche),
  '<< avant le depart : le choix est immediat >>',
);
verifier(
  'LA ZONE DE TOUCHER FAIT TRENTE POINTS DE CHAQUE COTE',
  /hitbox=\{\{ top: 30, right: 30, bottom: 30, left: 30 \}\}/.test(ecran),
  'un trace fait quelques points de large, et personne ne vise au point pres en roulant',
);
const donneesBulles = bloc(ecran, 'const bulles =', 'const onAltPress');
verifier(
  'la bulle repond comme le trace',
  /onPress: \(\) => choisirTrajet\(i\)/.test(donneesBulles) &&
    /onPress=\{\(\) => toucherAlternatif\(a\.rang\)\}/.test(ecran) && /onChoisir=\{toucherAlternatif\}/.test(ecran) &&
    /<Marker id=\{id\} lngLat=\{point\} anchor=\{ANCRE\[cote\]\} onPress=\{onPress\}>/.test(bulle),
  "<< appui sur le trace [...] sur sa bulle ou sur sa carte en bas >>",
);
verifier(
  'L ANCRE DU MARQUEUR EST TOUJOURS LA POINTE, a l oppose du corps',
  (Object.keys(SENS) as Cote[]).every((cote) => {
    const [x, y] = SENS[cote];
    const ancre = [y < 0 ? 'bottom' : y > 0 ? 'top' : '', x < 0 ? 'right' : x > 0 ? 'left' : ''].filter(Boolean).join('-');
    return bulle.includes(`${cote.includes('-') ? `'${cote}'` : cote}: '${ancre}',`);
  }),
  'sinon la bulle designerait un point a cote du trace',
);
verifier(
  'les bulles non retenues s estompent avec leur trace',
  /estompee: i !== selectedRouteIndex && selectedRouteIndex !== 0,/.test(donneesBulles),
);
verifier(
  'PLUS DE PASTILLE NI DE « LE PLUS RAPIDE » SUR LA CARTE',
  !/pastille|bulleRapide/i.test(sansCommentaires(donneesBulles)) && !/pastille/i.test(sansCommentaires(bulle)),
);
verifier(
  'l ecart se lit a cote de la duree, et seulement sur un alternatif',
  /`\$\{duree\} · \$\{ecartCourt\(r\.durationS - referenceS\)\}`/.test(donneesBulles) &&
    /chiffres\(r, i === 0 \? null : previewRoutes\[0\]!\.durationS\)/.test(donneesBulles),
);
verifier(
  'la bulle a les couleurs, la taille et les corps du document',
  ['#0F5C2E', '#6F95C4', '#17365C'].every((c) => bulle.includes(`'${c}'`)) &&
    BULLE.largeur === 84 && BULLE.hauteur === 36 && /borderRadius: 12,/.test(bulle) &&
    /duree: \{ fontSize: 13,/.test(bulle) && /distance: \{ fontSize: 10,/.test(bulle) && /opacity: 0\.55/.test(bulle),
);
verifier(
  'LES BULLES SONT SUR LA CARTE DES QU IL EN RESTE A VOIR',
  /CARTE_MIN_BULLES = 70;/.test(ecran) && /zone\.maxY - cadreChoix\.zone\.minY >= CARTE_MIN_BULLES/.test(ecran) &&
    /return placerBulles\(visible \? tracesChoix : \[\], rangs\.map\(\(i\) => decoupe\.propres\(i, rangs\)\), cadreChoix\);/.test(ecran) &&
    /if \(navigating && !vueChoix\) \{/.test(ecran),
  "<< sur la carte elle-meme, et pas seulement dans le panneau du bas >>",
);
verifier(
  'et elles se reduisent quand on dezoome beaucoup',
  /setVueLointaine\(zoom < placement\.zoom - 1\.5\)/.test(ecran) && /compacte=\{placement\.compacte \|\| vueLointaine\}/.test(ecran),
);
verifier(
  'et sa taille ne suit pas la police du telephone',
  (bulle.match(/<Text\b/g) ?? []).length === (bulle.match(/allowFontScaling=\{false\}/g) ?? []).length,
  'le placement sans chevauchement est calcule sur une taille fixe',
);

verifier(
  "L'EXPRESSION D'OPACITE NE PEUT PAS EFFACER LA COUCHE",
  (ecran.match(/\['case', \['==', \['get', 'estompe'\], true\], 0\.55, 1\]/g) ?? []).length === 2 &&
    !/\['case', \['get',/.test(sansCommentaires(ecran)),
  "`get` rend null sur une propriete absente, et MapLibre retire alors la couche en silence",
);
verifier(
  'LES ALTERNATIFS SONT PLEINS TANT QU ON N A RIEN CHOISI',
  /estompe: !isPrimary && selectedRouteIndex !== 0/.test(ecran) &&
    /couleur: a\.rang === altNavChoisi \? BLEU_CHOISI : vueAlts \? BLEU_ENSEMBLE : BLEU_DISCRET/.test(ecran),
  '<< bien visibles >> : ils ne palissent qu apres un choix',
);
verifier(
  'les couleurs des traces sont celles du document, de jour',
  /day: \{ main: '#0F5C2E',[^}]*halo: '#FFFFFF', alt: '#6F95C4'/.test(ecran),
);
verifier(
  'les alternatifs prennent leurs epaisseurs dans le tableau',
  /'line-width': selonZoom\('alternatif', CONTOUR_TRACE\)/.test(ecran) && /'line-width': selonZoom\('alternatif'\)/.test(ecran),
);
verifier(
  'LE VERT EST ENTIER, LES BLEUS SONT DECOUPES, et rien de vide ne part a la carte',
  (ecran.match(/type: 'MultiLineString'/g) ?? []).length === 2 && /coordinates: a\.morceaux/.test(ecran) &&
    /decoupe\.propres\(i, \[rangVert\]\)/.test(ecran) && (ecran.match(/\.filter\(aDessiner\)/g) ?? []).length === 2,
  'avant le depart comme en navigation',
);
verifier(
  'MAIS LA CONDUITE GARDE LES SIENNES, reglees au volant',
  /* Quatre couches : contour blanc, bordure, trace, et les bouchons poses dessus. */
  (ecran.match(/'line-width': vueChoix \? \(selonZoom\('principal'(?:, CONTOUR_TRACE)?\) as unknown as LineWidth\) : ROUTE_WIDTH\(/g) ?? []).length === 4 &&
    !/'line-width': selonZoom\('principal'/.test(ecran) &&
    /vueChoix = navigating \? vueAlts && altsVisibles\.length > 0 : previewRoutes\.length > 0/.test(ecran),
);
verifier(
  'ils restent dessous',
  ecran.indexOf('id="route-alt"') < ecran.indexOf('id="route-primary"'),
  '<< toujours sous le trajet suivi >>',
);

/* DEPUIS LE DOCUMENT << 11 CORRECTIONS >>, correction 9 : << Oui / Non >> remplace << Prendre ce trajet >>. */
verifier(
  'LA SESSION SAIT CHANGER DE TRAJET SANS S ARRETER',
  /demanderRecalcul\('CHOIX_CONDUCTEUR'/.test(sansCommentaires(ecran)) && /applyRoute\(quoi\.pret,/.test(session),
  '<< le trajet change sans quitter la navigation >>',
);
const prendre = bloc(ecran, 'const prendreAlternatif', 'const toucherAlternatif');
verifier(
  'et il n y a que trois facons de dire oui',
  (sansCommentaires(ecran).match(/prendreAlternatif\(/g) ?? []).length === 2 &&
    /onOui=\{\(\) => void prendreAlternatif\(altChoisi\)\}/.test(ecran) &&
    /if \(altTerre\) void prendreAlternatif\(altTerre\);/.test(ecran) &&
    (sansCommentaires(ecran).match(/demanderRecalcul\('CHOIX_CONDUCTEUR'/g) ?? []).length === 1,
  '« Oui », ou « y aller quand meme » sur la mise en garde route de terre',
);
verifier(
  'UNE BIFURCATION DEJA PASSEE NE FAIT PAS FAIRE DEMI-TOUR',
  /if \(ici\.avanceM > a\.separationM\) \{\s*setToast\(t\('nav\.altTropTard'\)\);/.test(prendre),
);
const choix = lire('apps/mobile/src/components/AlternatifsNav.tsx');
verifier(
  'LE BANDEAU DIT CE QUE LE DOCUMENT ENUMERE',
  ["t('nav.alternatifN', { n: rang })", 'formatDuration(durationS)', "'nav.plusLong' : 'nav.plusCourt'", "t('nav.altNon')", "t('nav.altOui')"].every((x) => choix.includes(x)),
  '<< ALTERNATIF 1 · 24 min · +4 min plus long >>, Non, Oui',
);
verifier(
  'ET ON PEUT RENONCER',
  /onNon=\{\(\) => setAltNavChoisi\(null\)\}/.test(ecran) && /onFermer=\{resumeFollow\}/.test(ecran),
  '« Non » ne touche pas au trajet suivi',
);
verifier(
  'il prend la place du cadre du bas',
  /\{bottomOpen && !panneau \? \(/.test(surcouche) && /\{!bottomOpen && !panneau \? \(/.test(surcouche),
  'deux durees l une sous l autre feraient lire la mauvaise',
);
verifier(
  'les couleurs sont celles relevees sur les maquettes',
  ['#81A5D7', '#317BDC', '#1C5FB8', '#E78019', '#B4BEC8'].every((c) => choix.includes(c)),
);
verifier(
  'LA FICHE REDUITE EST UN CHOIX, ET LA COMPLETE RESTE LE DEFAUT',
  /const \[reduiteVoulue, setReduite\] = useState\(false\);/.test(fiche) &&
    /reductible = hasUserPosition && routes\.length > 1/.test(fiche),
);
verifier(
  'FICHE REDUITE, LE HAUT DE LA CARTE SE DEGAGE AUSSI, et revient ensuite',
  /!resultsVisible && !\(ficheReduite && !navigating\) \?/.test(ecran) && /onReduite=\{setFicheReduite\}/.test(ecran) &&
    /const ficheReduite = place !== null && reduite;/.test(fiche),
);
/* << Sur les endroits enregistres par l'utilisateur WIN [...] il ne m'a pas affiche le bouton
 * "C'est parti" >> — 26 decembre, capture de la Chambre de commerce de Tizi Ouzou. */
const lieuWin = lire('apps/mobile/src/components/WinPlaceCard.tsx');
const blocWin = bloc(fiche, '<WinPlaceCard', ') : (');
verifier(
  'UN LIEU AJOUTE PAR UN UTILISATEUR A LE MEME BLOC DE TRAJET QUE LES AUTRES',
  /trajet=\{\s*hasUserPosition \? \(\s*<TripCard/.test(blocWin) && /onSelect=\{onSelectRoute\}/.test(blocWin) &&
    /\n      \{trajet\}\n/.test(lieuWin),
);
verifier(
  'ET SON BOUTON DIT « C EST PARTI », une seule fois',
  /`▶  \$\{t\('nav\.start'\)\}`/.test(lieuWin) && /sansDepart/.test(blocWin) && /\{sansDepart \? null : \(/.test(cartes),
  'epingle sous la fiche, il reste visible sans faire defiler',
);
verifier(
  'les trois cartes portent le style du document',
  /\? t\(goudronConseille \? 'surface\.carteGoudron' : 'trip\.carteRapide'\)\s*: t\('trip\.carteAlt', \{ n: i \}\)/.test(cartes) &&
    /FOND_CHOISI = '#F2F8F4'/.test(cartes) && /altChipChoisie: \{\s*borderWidth: 3,\s*borderColor: VERT_TRACE/.test(cartes) &&
    /altChip: \{\s*flex: 1,\s*borderWidth: 2,\s*borderRadius: 18/.test(cartes) &&
    /altBandeau: \{ position: 'absolute', top: 0, left: 0, right: 0, height: 6 \}/.test(cartes) &&
    /backgroundColor: i === 0 \? VERT_TRACE : BLEU_TRACE/.test(cartes) && /BLEU_TRACE = '#6F95C4'/.test(cartes),
);
const uneCarte = bloc(cartes, 'styles.altChip,', '</Pressable>');
verifier(
  'AUCUNE LIGNE D UNE CARTE NE PEUT SE REPLIER',
  (uneCarte.match(/<Text\b/g) ?? []).length === 6 && (uneCarte.match(/numberOfLines=\{1\}/g) ?? []).length === 5,
  'cinq informations sur une ligne chacune, et la coche — << avant : "+7 / min" passait sur deux lignes >>',
);
verifier(
  'corps des textes, pastille et coche du document',
  /altChipTitle: \{ fontSize: 9\.5/.test(cartes) && /altChipDuree: \{ fontSize: 22/.test(cartes) &&
    /altChipSub: \{ fontSize: 13/.test(cartes) && /altChipVia: \{ fontSize: 10\.5/.test(cartes) &&
    /backgroundColor: aVerifier\(r\) \? ORANGE_CLAIR : i === 0 \? OR_MEILLEUR : OR_CLAIR/.test(cartes) && /`★ \$\{t\(goudronConseille \? 'trip\.conseille' : 'trip\.meilleur'\)\}`/.test(cartes) &&
    /\{choisie \? \(\s*<View style=\{styles\.altCoche\}>/.test(cartes),
);
verifier(
  "l'indicateur de chargement est sur le bouton qu on vient d appuyer",
  /altEnCours \? \(\s*<ActivityIndicator/.test(surcouche),
  '<< afficher un petit indicateur de chargement >>',
);

verifier(
  "AVANT LE DEPART, LES DOUBLONS SONT ECARTES AUSSI",
  /return \[primary, \.\.\.ecarterDoublons\(primary, alternates\)\]/.test(ecran),
  "les trois cartes << 16 min · Via RN 41 >> de la capture du client",
);
verifier(
  "et l'ordre de la liste est preserve",
  /selectedRouteIndex >= previewRoutes\.length\) \{\s*setSelectedRouteIndex\(0\)/.test(ecran),
  'ce rang designe le trace vert, les cartes du bas et le trajet que lance « C est parti »',
);

type Dico = { nav?: Record<string, string>; trip?: Record<string, string> };
for (const langue of ['fr', 'en', 'ar', 'dz', 'kab'] as const) {
  const dico = JSON.parse(lire(`apps/mobile/src/i18n/locales/${langue}.json`)) as Dico;
  verifier(
    `${langue} : « Oui », « Non » et l attente sont traduits`,
    ['altOui', 'altNon', 'altCalcul', 'plusLong', 'plusCourt', 'autresTrajets', 'altTropTard', 'altChange'].every((k) => !!dico.nav?.[k]?.trim()),
    `« ${dico.nav?.altOui ?? ''} / ${dico.nav?.altNon ?? ''} »`,
  );
  verifier(
    `${langue} : les cartes, les bulles et le panneau aussi`,
    ['carteRapide', 'meilleur', 'voirCarte', 'ficheComplete'].every((k) => !!dico.trip?.[k]?.trim()) &&
      !!dico.trip?.carteAlt?.includes('{{n}}') && !!dico.nav?.alternN?.includes('{{n}}') && !!dico.nav?.alternatifN?.includes('{{n}}'),
  );
}

/* ------------------------------------------------------------------ */
console.log(
  fautes === 0
    ? '\nLes alternatifs affiches sont de vrais trajets, calcules depuis la position courante, et\n'
      + "aucun appui ne change de route sans que le conducteur l'ait confirme.\n"
    : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
