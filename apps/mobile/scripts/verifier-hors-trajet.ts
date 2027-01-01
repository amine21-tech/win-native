/**
 * LES FAUX RECALCULS AUX SORTIES — document << Recalcul fiable, priorite, sorties >>, point 3.
 *
 * CE SCRIPT ROULE. Il fait passer une voiture sur des sorties, des fourches, des virages et des
 * ronds-points, des dizaines de fois chacun, avec le bruit d'un vrai recepteur, et compte les
 * recalculs. Les trois epreuves du document y sont :
 *   - sortie suivie a 100 km/h, GPS a plus ou moins dix metres -> aucun recalcul ;
 *   - tout droit au lieu de sortir -> un recalcul, moins de cinq secondes apres les 150 metres ;
 *   - recalcul identique -> rien ne se voit, rien ne s'entend.
 *
 * Il remplace verifier-manoeuvre-ratee.ts, qui eprouvait la regle du 8 novembre : un seul point
 * suffisait a la declencher.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-hors-trajet.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { memeDebut, seuilM, suivre, SUIVI_NEUF, type Mesure, type Trace } from '../src/navigation/horsTrajet';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail: unknown = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${ok && detail === '' ? '' : `  — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
  if (!ok) fautes += 1;
}

type XY = [number, number];
const LAT = 36.7;
const KX = 111_320 * Math.cos((LAT * Math.PI) / 180);
const KY = 110_540;
const geo = ([x, y]: XY): [number, number] => [4 + x / KX, LAT + y / KY];
/** Un hasard qui se rejoue : la meme graine donne la meme route. */
const alea = (g: number) => () => {
  g = (g * 1_664_525 + 1_013_904_223) >>> 0;
  return g / 2 ** 32;
};
const longueurs = (p: XY[]) => {
  const c = [0];
  for (let i = 1; i < p.length; i++) c.push(c[i - 1]! + Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1]));
  return c;
};

/** Une route par morceaux : longueur, puis courbure en degres sur cette longueur. */
function route(...morceaux: [longueur: number, tourne: number][]): XY[] {
  const p: XY[] = [[0, 0]];
  let [x, y, cap] = [0, 0, 0];
  for (const [l, tourne] of morceaux) {
    if (l === 0) cap += (tourne * Math.PI) / 180;
    for (let s = 0; s < l; s += 5) {
      cap += ((tourne * Math.PI) / 180) * (5 / l);
      x += 5 * Math.cos(cap);
      y -= 5 * Math.sin(cap);
      p.push([x, y]);
    }
  }
  return p;
}
function trace(p: XY[], type: number | null, ouM = 1000): Trace {
  const cumulativeM = longueurs(p);
  const shapeIndex = cumulativeM.findIndex((d) => d >= ouM - 1);
  return { geometry: p.map(geo), cumulativeM, maneuvers: [{ type: 1, shapeIndex: 0 }, ...(type === null ? [] : [{ type, shapeIndex }])] };
}

type Conduite = { v: number; bruit?: number; precision?: number; graine?: number; depuis?: number; jusque?: number };
/** Rouler sur `voie` alors que le trajet est `t` : ce qui se declenche, et ou. */
function rouler(t: Trace, voie: XY[], c: Conduite) {
  const { v, bruit = 0, precision = 5, graine = 1, depuis = 300 } = c;
  const r = alea(graine);
  const cumul = longueurs(voie);
  const fin = Math.min(cumul[cumul.length - 1]! - 10, c.jusque ?? 2_300);
  const evenements: { m: number; etat: string }[] = [];
  let suivi = SUIVI_NEUF;
  let [bx, by] = [0, 0];
  for (let d = depuis, k = 0; d < fin; d += v, k++) {
    const i = Math.max(1, cumul.findIndex((x) => x >= d));
    const [a, b] = [voie[i - 1]!, voie[i]!];
    const f = (d - cumul[i - 1]!) / (cumul[i]! - cumul[i - 1]!);
    /* Le bruit d'un GPS derive, il ne saute pas : chaque erreur garde la moitie de la precedente. */
    const tirage = () => bruit * (2 * r() - 1);
    bx = Math.max(-bruit, Math.min(bruit, 0.5 * bx + 0.7 * tirage()));
    by = Math.max(-bruit, Math.min(bruit, 0.5 * by + 0.7 * tirage()));
    const [lon, lat] = geo([a[0] + (b[0] - a[0]) * f + bx, a[1] + (b[1] - a[1]) * f + by]);
    const capDeg = ((Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI + 360 + (r() - 0.5) * 10) % 360;
    const m: Mesure = { lat, lon, precisionM: precision, vitesseMs: v, capDeg, t: k * 1_000 };
    const s = suivre(suivi, m, t);
    suivi = s.suivi;
    if (s.verdict.etat !== 'sur' && s.verdict.etat !== 'doute') evenements.push({ m: d, etat: s.verdict.etat });
  }
  return evenements;
}

const SORTIE = route([1_000, 0], [0, 4], [150, 0], [200, 86], [500, 0]);
const BOUCLE = route([1_000, 0], [0, 5], [120, 0], [210, 265], [500, 0]);
const FOURCHE = route([1_000, 0], [0, 8], [60, 0], [360, 52], [500, 0]);
const OUVERT = route([1_000, 0], [0, 3], [300, 0], [390, 37], [500, 0]);
const DROITE = route([1_000, 0], [15, 90], [800, 0]);
const ROND_POINT = route([1_000, 0], [15, 60], [70, -200], [15, 60], [600, 0]);
const LACETS = route([400, 0], [50, 170], [200, 0], [50, -170], [200, 0], [50, 170], [200, 0], [50, -170], [400, 0]);
const TREFLE = route([1_000, 0], [0, 6], [150, 0], [330, 264], [700, 0]);
const DOUBLE = route([1_000, 0], [0, 6], [120, 0], [300, 264], [420, 0], [300, -264], [700, 0]);
const TOUT_DROIT = route([4_000, 0]);
const TIRAGES = 40;

console.log('\nON SUIT LE TRAJET : AUCUN RECALCUL');
const suivies: [string, XY[], number | null, number[]][] = [
  ['une sortie d autoroute', SORTIE, 20, [14, 28, 33]],
  ['une bretelle en boucle, qui repasse pres d elle-meme', BOUCLE, 18, [14, 20, 28]],
  ['un echangeur en trefle, qui passe sur son propre pont', TREFLE, 18, [14, 20, 28]],
  ['deux boucles de suite', DOUBLE, 18, [14, 20, 28]],
  ['une fourche', FOURCHE, 23, [14, 28, 33]],
  ['un embranchement tres ouvert', OUVERT, 19, [14, 28, 33]],
  ['un virage a droite en ville', DROITE, 10, [6, 11]],
  ['un rond-point', ROND_POINT, 26, [6, 9]],
  ['des lacets de montagne', LACETS, null, [8, 12]],
];
for (const [nom, p, type, vitesses] of suivies) {
  for (const [bruit, precision] of [[10, 8], [18, 15]] as const) {
    const t = trace(p, type);
    let faux = 0;
    for (const v of vitesses) for (let g = 1; g <= TIRAGES; g++) if (rouler(t, p, { v, bruit, precision, graine: g }).length) faux += 1;
    verifier(`${nom}, GPS a plus ou moins ${bruit} m`, faux === 0, `${faux} recalcul(s) sur ${vitesses.length * TIRAGES}`);
  }
}

console.log('\nON RATE VRAIMENT : UN RECALCUL, VITE');
const ratees: [string, XY[], number, number, number][] = [
  ['la sortie, a 100 km/h', SORTIE, 20, 28, 1_150 + 5 * 28],
  ['la bretelle en boucle, a 100 km/h', BOUCLE, 18, 28, 1_150 + 5 * 28],
  ['le trefle, a 100 km/h', TREFLE, 18, 28, 1_150 + 5 * 28],
  ['la fourche, a 100 km/h', FOURCHE, 23, 28, 1_150 + 5 * 28],
  ['le virage, a 40 km/h', DROITE, 10, 11, 1_000 + 6 * 11],
  ['le rond-point quitte tout droit', ROND_POINT, 26, 9, 1_000 + 18 * 9],
];
for (const [nom, p, type, v, auPlusM] of ratees) {
  const t = trace(p, type);
  let pire = 0;
  let mal = 0;
  for (let g = 1; g <= TIRAGES; g++) {
    const e = rouler(t, TOUT_DROIT, { v, bruit: 10, precision: 8, graine: g })[0];
    if (!e || e.m < 1_000 || e.etat !== 'rate') mal += 1;
    pire = Math.max(pire, e?.m ?? Infinity);
  }
  verifier(`${nom} : ${Math.round(auPlusM - 1_000)} m au plus apres elle`, mal === 0 && pire <= auPlusM, `au pire a ${Math.round(pire - 1_000)} m, ${mal} mal vue(s)`);
}
const sansManoeuvre = rouler(trace(route([1_000, 0], [15, 90], [800, 0]), null), TOUT_DROIT, { v: 14 });
verifier('hors du trajet sans manoeuvre : un recalcul, sans parler de virage manque', sansManoeuvre[0]?.etat === 'hors', sansManoeuvre[0]);
verifier('<< continuez tout droit >> ne se manque pas', rouler(trace(DROITE, 8), TOUT_DROIT, { v: 14 })[0]?.etat === 'hors');

verifier('le virage manque se reconnait meme si la derniere mesure etait juste avant lui', rouler(trace(DROITE, 10), TOUT_DROIT, { v: 33, depuis: 335 })[0]?.etat === 'rate');

console.log('\nCE QUI NE PROUVE RIEN');
verifier('une route dessinee vingt-cinq metres a cote, apres une fourche : on la suit quand meme', rouler(trace(TOUT_DROIT, 23), TOUT_DROIT.map(([x, y]): XY => [x, y + 25]), { v: 28 }).length === 0);
verifier('le seuil : 20 m, la vitesse, deux fois la precision, 60 m au plus, le double pres d une sortie', [seuilM(5, 5, false), seuilM(5, 28, false), seuilM(18, 5, false), seuilM(45, 5, false), seuilM(5, 28, true)].join() === '20,42,36,60,84');
verifier('GPS A PLUS DE CINQUANTE METRES PRES : JAMAIS DE RECALCUL', rouler(trace(DROITE, 10), TOUT_DROIT, { v: 14, precision: 51 }).length === 0);
const saut = (n: number, v = 14) => {
  const t = trace(TOUT_DROIT, null);
  let s = SUIVI_NEUF;
  const vus: string[] = [];
  for (let k = 0; k < 20; k++) {
    const [lon, lat] = geo([300 + k * v, k >= 5 && k < 5 + n ? 100 : 0]);
    const q = suivre(s, { lat, lon, precisionM: 5, vitesseMs: v, capDeg: null, t: k * 1_000 }, t);
    s = q.suivi;
    if (q.verdict.etat === 'hors') vus.push(q.verdict.etat);
  }
  return vus.length;
};
verifier('un point, deux points a cent metres : rien ; trois : un recalcul', saut(1) === 0 && saut(2) === 0 && saut(3) === 1, [saut(1), saut(2), saut(3)]);
verifier('a l arret loin de la route, la meme position repetee ne recalcule pas', saut(15, 0) === 0, saut(15, 0));
const demiTour = rouler(trace(TOUT_DROIT, null), [...TOUT_DROIT].slice(0, 200).reverse(), { v: 14, depuis: 100, jusque: 400 });
verifier('un demi-tour se voit en trois points', demiTour[0]?.etat === 'demi-tour' && demiTour[0].m <= 130, demiTour[0]);
const parallele = route([1_000, 0], [0, 90], [50, 0], [0, -90], [900, 0]);
verifier('une contre-allee a cinquante metres finit par compter, meme dans le bon sens', rouler(trace(TOUT_DROIT, null), parallele, { v: 8 }).length > 0);

console.log('\nUN RECALCUL IDENTIQUE NE SE VOIT PAS');
const ancien = trace(SORTIE, 20);
const depuis = (p: XY[], m: number, decale = 0): Trace => trace(p.slice(longueurs(p).findIndex((d) => d >= m)).map(([x, y]) => [x, y + decale]), null);
verifier('le meme trajet, repris de l endroit ou l on est', memeDebut(depuis(SORTIE, 900), ancien));
verifier('a dix metres pres, oui ; a vingt, non', memeDebut(depuis(SORTIE, 700, 10), ancien) && !memeDebut(depuis(SORTIE, 700, 20), ancien));
verifier('TOUT DROIT AU LIEU DE SORTIR : c est un autre trajet', !memeDebut(depuis(TOUT_DROIT, 1_000), ancien));
verifier('il ne differe qu apres trois cents metres : meme debut', memeDebut(depuis(TOUT_DROIT, 600), ancien));
verifier('le meme chemin a l envers n est pas le meme', !memeDebut(depuis([...TOUT_DROIT].slice(0, 200).reverse(), 100), trace(TOUT_DROIT, null)));

console.log('\nCE QUE LE GUIDAGE EN FAIT');
const session = readFileSync(join(__dirname, '..', 'src', 'navigation', 'useNavigationSession.ts'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
verifier('le trajet identique est applique sans pastille et sans voix', /applyRoute\(primary, pareil\)/.test(session) && /!premier && !pareil && allure === 'discret'/.test(session) && /!premier && !pareil && voiceRef\.current/.test(session));
verifier('un doute se recalcule sans pastille', /verdict\.etat !== 'rate'\) \{\s*demanderRecalculRef\.current\('SORTIE_RATEE', position, \{ allure: 'discret', ancien: currentRoute \}\)/.test(session));
verifier('une vraie manoeuvre ratee se dit, une seule fois', /rateeDiteRef\.current !== manquee\) direManoeuvreRateeRef/.test(session));
verifier('plus aucune autre regle ne recalcule sur un seul point', !/manoeuvreRatee\(|DEVIATION_BANDS|U_TURN_BACKWARD_M/.test(session) && session.includes('suivre(\n      suiviRef.current'));
/* Document << 11 corrections >>, 2.2 : la position n'a qu'une raison de recalculer, et un seul guichet. */
verifier('en roulant, loadRoute n est appele que par le guichet ; le reste est le depart', (session.match(/void loadRoute\(/g) ?? []).length === 2 && /void loadRoute\(ou, false, quoi\.allure/.test(session) && /void loadRoute\(position, true\)/.test(session));
verifier('et la position ne demande que SORTIE_RATEE', [...session.matchAll(/demanderRecalculRef\.current\('(\w+)'/g)].every((m) => m[1] === 'SORTIE_RATEE'));

console.log(fautes === 0 ? '\nOn ne recalcule que lorsqu on a vraiment quitte le trajet.\n' : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`);
process.exit(fautes === 0 ? 0 : 1);
