/**
 * Rejoue la detection des routes de terre avec des troncons et des tuiles dessines ici. Aucune
 * requete ne quitte cet ordinateur.
 *
 * IL N'EST PAS DANS LE WORKFLOW : il importe l'API, comme verifier-sens-interdit-serveur.ts.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-surface-serveur.ts
 */
import { gzipSync } from 'node:zlib';
import { aretesDuTrajet, avisSurArete, commercesAuBord, enAgglomeration, estNumerotee, mesurerSurface, type Arete } from '../../api/src/lib/surface';
import { decoderTuile, tuileDe, type Environnement } from '../../api/src/lib/tuilesOsm';
import type { PointSens } from '../src/shared/sensInterdit';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail: unknown = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${ok ? '' : `  — ${JSON.stringify(detail)}`}`);
  if (!ok) fautes++;
}
function encoder(points: PointSens[]): string {
  let [la, lo] = [0, 0];
  let s = '';
  const un = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    while (n >= 0x20) {
      s += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
      n >>= 5;
    }
    s += String.fromCharCode(n + 63);
  };
  for (const [x, y] of points) {
    const [a, b] = [Math.round(y * 1e6), Math.round(x * 1e6)];
    un(a - la);
    un(b - lo);
    [la, lo] = [a, b];
  }
  return s;
}
/* Une tuile vectorielle ecrite a la main : juste assez de protobuf pour eprouver le decodeur. */
const varint = (n: number): number[] => (n < 128 ? [n] : [(n & 127) | 128, ...varint(Math.floor(n / 128))]);
const bloc = (no: number, d: number[]) => [...varint((no << 3) | 2), ...varint(d.length), ...d];
const texte = (s: string) => [...new TextEncoder().encode(s)];
const zz = (n: number) => (n < 0 ? -2 * n - 1 : 2 * n);
function objet(tags: number[], pts: [number, number][], ferme: boolean): number[] {
  let [x, y] = [0, 0];
  const cmds: number[] = [];
  pts.forEach(([px, py], i) => {
    if (i === 0) cmds.push(9);
    if (i === 1) cmds.push(((pts.length - 1) << 3) | 2);
    cmds.push(zz(px - x), zz(py - y));
    [x, y] = [px, py];
  });
  if (ferme) cmds.push(15);
  return [...bloc(2, tags.flatMap(varint)), ...bloc(4, cmds.flatMap(varint))];
}
const couche = (nom: string, objets: number[][], cles: string[] = [], valeurs: string[] = []) =>
  bloc(3, [...bloc(1, texte(nom)), ...objets.flatMap((o) => bloc(2, o)), ...cles.flatMap((c) => bloc(3, texte(c))), ...valeurs.flatMap((v) => bloc(4, bloc(1, texte(v)))), ...varint(40), ...varint(4096)]);

async function principal() {
  console.log('\nLES NUMEROS DE ROUTE, TELS QUE LA CARTE LES ECRIT');
  verifier('nationales, wilaya, autoroutes, en francais et en arabe', ['RN 12', 'RN30', 'RN 26A', 'CW 5', 'CW 150', 'A1', 'N 12', 'TAH2', 'W 128', 'ط و 12', 'طو 71', 'ط ء 100', 'ط و 26 أ'].every((n) => estNumerotee([n])));
  verifier('MAIS PAS LES RUES', !['Avenue du 1er Novembre', 'Rue 12', 'Trémie 1er Mai', 'Bretelle A2-El Adjiba', 'Rue Didouche', 'Chemin 5'].some((n) => estNumerotee([n])) && !estNumerotee(undefined));

  console.log('\nTRONCON PAR TRONCON');
  const a = (x: Partial<Arete>): Arete => ({ length: 1, begin_shape_index: 0, end_shape_index: 1, road_class: 'unclassified', use: 'road', ...x });
  verifier('piste ou revetement connu : douteux, quoi qu il y ait autour', avisSurArete(a({ use: 'track' })) === 'piste' && avisSurArete(a({ unpaved: true, names: ['CW 5'] })) === 'piste');
  verifier('autoroute, nationale, route numerotee : jamais', [a({ road_class: 'motorway' }), a({ road_class: 'trunk' }), a({ road_class: 'primary' }), a({ names: ['CW 5'] })].every((x) => avisSurArete(x) === 'sure'));
  verifier('une bretelle ou un rond-point non plus', avisSurArete(a({ use: 'ramp' })) === 'sure' && avisSurArete(a({ use: 'turn_channel' })) === 'sure');
  verifier('sans numero : on va regarder', avisSurArete(a({})) === 'a_regarder');
  verifier('EN VILLE, JAMAIS — sauf une vraie piste', avisSurArete(a({ density: 5 })) === 'sure' && avisSurArete(a({ density: 4 })) === 'a_regarder' && avisSurArete(a({ density: 12, use: 'track' })) === 'piste');

  console.log('\nCE QU IL Y A AU BORD');
  const vide = (): Environnement => ({ commerces: [], habite: [], bourgs: [] });
  const route: PointSens[] = [[4, 36.7], [4.01, 36.7]];
  const nord = (m: number) => 36.7 + m / 110_540;
  const boutiques = (n: number, m: number): PointSens[] => Array.from({ length: n }, (_, i) => [4.002 + i * 0.001, nord(m)]);
  verifier('trois commerces a cinquante-cinq metres comptent, a soixante-cinq non', commercesAuBord(route, { ...vide(), commerces: boutiques(3, 55) }) === 3 && commercesAuBord(route, { ...vide(), commerces: boutiques(3, 65) }) === 0);
  verifier('le meme commerce lu dans deux tuiles ne compte qu une fois', commercesAuBord(route, { ...vide(), commerces: [...boutiques(2, 20), ...boutiques(2, 20)] }) === 2);
  verifier('dans une zone batie', enAgglomeration(route, { ...vide(), habite: [[[3.9, 36.6], [4.1, 36.6], [4.1, 36.8], [3.9, 36.8], [3.9, 36.6]]] }));
  verifier('a moins de cinq cents metres du centre d un village', enAgglomeration(route, { ...vide(), bourgs: [{ ou: [4.01, nord(300)], rayonM: 500 }] }) && !enAgglomeration(route, { ...vide(), bourgs: [{ ou: [4.01, nord(900)], rayonM: 500 }] }));

  console.log('\nLA TUILE');
  const [tx, ty] = tuileDe([4.05, 36.71]);
  const brute = new Uint8Array([
    ...couche('building', [objet([], [[0, 0], [2048, 0], [2048, 2048], [0, 2048]], true)]),
    ...couche('place', [objet([0, 0], [[2048, 2048]], false), objet([0, 1], [[10, 10]], false)], ['class'], ['village', 'hamlet']),
    ...couche('poi', [objet([0, 0], [[4096, 4096]], false), objet([0, 1], [[10, 10]], false)], ['class'], ['shop', 'bus']),
    ...couche('landuse', [objet([0, 0], [[4096, 0], [4096, 4096], [0, 4096]], true), objet([0, 1], [[0, 0], [5, 0], [5, 5]], true)], ['class'], ['residential', 'cemetery']),
    ...couche('water', [objet([], [[0, 0], [5, 0], [5, 5]], true)]),
  ]);
  const t = decoderTuile(brute, tx, ty);
  const centre = t.bourgs[0]?.ou;
  verifier('un village, a sa place ; un hameau ne compte pas', t.bourgs.length === 1 && t.bourgs[0]!.rayonM === 500 && tuileDe(centre!).join() === `${tx},${ty}`, t.bourgs);
  verifier('LES MAISONS NE SONT MEME PAS LUES', !('batiments' in t));
  verifier('un arret de bus n est pas un commerce', t.commerces.length === 1, t.commerces);
  verifier('un cimetiere n est pas une zone batie, un quartier oui, et son contour est ferme', t.habite.length === 1 && t.habite[0]!.length === 4 && t.habite[0]![2]![0] < t.habite[0]![1]![0], t.habite);
  verifier('compressee, elle se lit pareil', JSON.stringify(decoderTuile(gzipSync(brute), tx, ty)) === JSON.stringify(t));
  verifier('vide, elle ne contient rien', decoderTuile(new Uint8Array(), tx, ty).commerces.length === 0);

  console.log('\nLE TRAJET ENTIER');
  const points: PointSens[] = Array.from({ length: 11 }, (_, i) => [4 + i * 0.01, 36.7]);
  const forme = encoder(points);
  const aretes = (f: (i: number) => Partial<Arete>) => points.slice(1).map((_, i) => a({ length: 0.9, begin_shape_index: i, end_shape_index: i + 1, ...f(i) }));
  let lues = 0;
  const joue = (e: Arete[] | null, tuile: Environnement | null = vide(), win: PointSens[] = []) => {
    lues = 0;
    return mesurerSurface({ forme, aretes: async () => e, tuile: async () => (lues++, tuile), lieuxWin: async () => win });
  };
  let s = await joue(aretes(() => ({ names: ['RN 12'] })));
  verifier('par la nationale : rien, et aucune tuile demandee', s?.douteuxM === 0 && !s.aVerifier && lues === 0, s);
  s = await joue(aretes((i) => (i === 4 || i === 5 ? {} : { names: ['RN 12'] })));
  verifier('deux troncons vides de suite n en font qu un, bien place', s?.douteuxM === 1_800 && s.aVerifier && JSON.stringify(s.troncons) === '[[3600,5400]]', s);
  s = await joue(aretes((i) => (i === 4 ? { length: 0.25 } : { names: ['RN 12'] })));
  verifier('deux cent cinquante metres : sous le seuil, on n avertit pas', s?.aVerifier === false && lues === 0, s);
  s = await joue(aretes((i) => (i === 4 ? {} : { names: ['RN 12'] })), vide(), [[4.045, 36.7003]]);
  verifier('un seul lieu ne suffit pas', s?.douteuxM === 900, s);
  s = await joue(aretes((i) => (i === 4 ? {} : { names: ['RN 12'] })), { ...vide(), habite: [[[3, 36], [5, 36], [5, 37], [3, 37], [3, 36]]] });
  verifier('EN AGGLOMERATION, une rue sans numero ni commerce n est pas douteuse', s?.douteuxM === 0, s);
  s = await joue(aretes((i) => (i === 4 ? {} : { names: ['RN 12'] })), vide(), [[4.042, 36.7003], [4.045, 36.7003], [4.048, 36.7003]]);
  verifier('TROIS COMMERCES ENREGISTRES PAR WIN LEVENT LE DOUTE', s?.douteuxM === 0, s);
  s = await joue(aretes((i) => (i >= 3 && i <= 6 ? { length: i === 4 ? 0.02 : 0.9, names: ['Chemin du marche'] } : { names: ['RN 12'] })), vide(), [[4.032, 36.7003], [4.036, 36.7003], [4.043, 36.7003]]);
  verifier('un troncon de vingt metres est juge avec la route qu il prolonge', s?.douteuxM === 2_700, s);
  s = await joue(aretes((i) => (i === 4 ? { use: 'track' } : { names: ['RN 12'] })), { ...vide(), habite: [[[3, 36], [5, 36], [5, 37], [3, 37], [3, 36]]] });
  verifier('mais une piste reste une piste, meme dans un village', s?.douteuxM === 900, s);
  verifier('TUILE INTROUVABLE : ON NE CONCLUT RIEN', (await joue(aretes(() => ({})), null)) === null);
  verifier('moteur muet : rien non plus', (await joue(null)) === null);

  const long: PointSens[] = Array.from({ length: 501 }, (_, i) => [0 + i * 0.01, 36.7]);
  const demandes: number[] = [];
  const e = await aretesDuTrajet(encoder(long), async (c) => {
    const sh = c['shape'] as unknown[] | undefined;
    if (!sh) return null;
    demandes.push(sh.length);
    return sh.slice(1).map((_, i) => a({ begin_shape_index: i, end_shape_index: i + 1 }));
  });
  verifier('un tres long trajet refuse par le moteur est relu par morceaux, sans trou', e?.length === 500 && e.every((x, i) => x.begin_shape_index === i && x.end_shape_index === i + 1) && demandes.length === 3, demandes);

  console.log(fautes === 0 ? '\nUn chemin vide se voit, une route de village ne se fait pas accuser.\n' : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`);
  process.exit(fautes === 0 ? 0 : 1);
}
void principal();
