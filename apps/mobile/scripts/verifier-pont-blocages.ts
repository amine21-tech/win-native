/**
 * Eprouve le PONT entre les signalements et Valhalla — document « Recalcul fiable », point 1 : a
 * quelle route un blocage s'accroche, ce qu'est « passer dessus », et par ou sortir d'une rue barree.
 *
 * Le test final du document (paragraphe 1.9) a ete rejoue le 29 decembre sur l'API complete, une
 * base PostGIS locale, un vrai Valhalla et un barrage REEL de la base, pres de la RN 25.
 *
 * IL N'EST PAS DANS LE WORKFLOW : il importe l'API.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-pont-blocages.ts
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { empruntEncore, type BlocageSurTrace } from '../../api/src/lib/blocagesValhalla';
import { choisirRoute, coller, contournerDepuisLaRue, encoderPolyline6, sansLesBouts, sorties, type BlocageRoute } from '../../api/src/lib/pontBlocages';
import { decoderPolyline6 } from '../../api/src/lib/blocagesTrace';
import { longueurM, type PointSens } from '../src/shared/sensInterdit';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail: unknown = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${ok ? '' : `  — ${JSON.stringify(detail)}`}`);
  if (!ok) fautes++;
}
const N = (m: number) => m / 110_540;
/** Une rue d'ouest en est, de cent quatre-vingts metres. */
const rue: PointSens[] = [[4, 36.7], [4.002, 36.7]];
const decalee = (m: number): PointSens[] => rue.map(([x, y]) => [x, y + N(m)]);
const locate = (...f: PointSens[][]) => [{ edges: f.map((x, i) => ({ edge_info: { way_id: i + 1, shape: encoderPolyline6(x) } })) }];

async function principal() {
  console.log('\nPASSER DESSUS');
  const b: BlocageSurTrace = { id: 'b', lat: 36.7001, lon: 4.001, latTrace: 36.7, lonTrace: 4.001, kind: 'block', cap: 90 };
  verifier('dans la rue, dans un sens comme dans l autre', empruntEncore(b, rue) && empruntEncore(b, [...rue].reverse()));
  verifier('LE DETOUR PAR LA ROUTE VOISINE, A QUATORZE METRES, EST UN BON DETOUR', !empruntEncore(b, decalee(14)), 'c etait la panne');
  verifier('meme a cinq metres, sur l autre chaussee', !empruntEncore(b, decalee(5)));
  verifier('un pont qui l enjambe n est pas la rue', !empruntEncore(b, [[4.001, 36.69], [4.001, 36.71]]));
  verifier('une rue orientee au nord marche aussi', empruntEncore({ ...b, cap: 359 }, [[4.001, 36.69], [4.001, 36.71]]));
  verifier('sans direction connue, a huit metres pres', empruntEncore({ ...b, cap: null }, decalee(6)) && !empruntEncore({ ...b, cap: null }, decalee(14)));
  verifier('qui PART de la barriere ne la franchit pas', !empruntEncore(b, sansLesBouts([[4.001, 36.7], [4.002, 36.7]], 12)!));
  verifier('qui la traverse, si', empruntEncore(b, sansLesBouts(rue, 12)!));
  verifier('un trajet de vingt metres n a pas de milieu', sansLesBouts([[4, 36.7], [4.0002, 36.7]], 12) === null);

  console.log('\nACCROCHER A LA ROUTE');
  let a = choisirRoute(locate(decalee(40), rue), { lat: 36.7 + N(10), lon: 4.001 }, null);
  verifier('la plus proche', a?.wayId === 2 && Math.abs(a.lat - 36.7) < 1e-6 && Math.abs(a.lon - 4.001) < 1e-5, a);
  a = choisirRoute(locate([[4.0005, 36.69], [4.0005, 36.71]], rue), { lat: 36.7 + N(12), lon: 4.0005 + 4 / 89_000 }, 270);
  verifier('a un carrefour, le cap de la voiture departage', a?.wayId === 2, a);
  a = choisirRoute(locate(rue), { lat: 36.7, lon: 4.0000001 }, null);
  verifier('JAMAIS AU BOUT DE LA RUE : on fermerait tout le carrefour', Math.abs(longueurM([[4, 36.7], [a!.lon, a!.lat]]) - 8) < 0.5, a);
  verifier('trop loin de toute route : rien', choisirRoute(locate(rue), { lat: 36.701, lon: 4.001 }, null) === null);
  verifier('reponse vide ou absente : rien, sans planter', choisirRoute([{ edges: null }], { lat: 1, lon: 1 }, null) === null && choisirRoute(null, { lat: 1, lon: 1 }, null) === null);

  console.log('\nSORTIR DE LA RUE BARREE');
  const barree = { lat: 36.7, lon: 4.001, cap: 90, wayId: 1, forme: rue };
  verifier('a l ouest de la barriere, on ressort par l ouest', JSON.stringify(sorties({ lat: 36.7, lon: 4.0004 }, barree)) === '[[4,36.7]]');
  verifier('a l est, par l est', JSON.stringify(sorties({ lat: 36.7, lon: 4.0016 }, barree)) === '[[4.002,36.7]]');
  verifier('devant, on essaie les deux', sorties({ lat: 36.7, lon: 4.00101 }, barree).length === 2);
  verifier('hors de cette rue : la question ne se pose pas', sorties({ lat: 36.701, lon: 4.001 }, barree).length === 0);
  verifier('les morceaux se collent sans point double', coller([[[1, 1], [2, 2]], [[2, 2], [3, 3]]]).length === 3);
  verifier('et la forme se relit a l identique', JSON.stringify(decoderPolyline6(encoderPolyline6([[4, 36.7], [-1.5, 35.2]]))) === '[[4,36.7],[-1.5,35.2]]');

  const bloc: BlocageRoute = { ...b, accroche: true };
  const joue = async (directTraverse: boolean, sansIssue = false) => {
    const demandes: string[] = [];
    const r = await contournerDepuisLaRue({
      from: { lat: 36.7, lon: 4.0004 },
      to: { lat: 36.71, lon: 4.01 },
      blocages: [bloc],
      localiser: async () => locate(rue),
      relier: async (x, y, eviter) => {
        demandes.push(`${x[0]}>${y[0]}${eviter ? ' evite' : ''}`);
        if (eviter && sansIssue) return null;
        if (y[0] === 4.01 && !eviter) return directTraverse ? [x, [4.002, 36.7], y] : [x, [4, 36.7], [4, 36.71], y];
        return x[0] === 4 ? [x, [4, 36.71], y] : [x, y];
      },
      relire: async (f) => ({ trip: { forme: decoderPolyline6(f) } }),
    });
    return { r: r as { trip: { forme: PointSens[] } } | null, demandes };
  };
  let j = await joue(true);
  verifier('il recule jusqu au carrefour, puis contourne', j.r?.trip.forme[1]?.[0] === 4 && !empruntEncore(b, j.r.trip.forme), j);
  j = await joue(false);
  verifier('si la barriere n est pas entre les deux, un seul calcul suffit', j.demandes.length === 1 && j.r !== null, j.demandes);
  j = await joue(true, true);
  verifier('aucun autre chemin : on le dit, au lieu d inventer', j.r === null);

  console.log('\nUN SEUL POINT D ENTREE');
  const route = readFileSync(resolve(__dirname, '../../api/src/routes/routing.ts'), 'utf8').replace(/\r\n/g, '\n');
  verifier('les blocages partent AVANT le calcul', route.indexOf('await blocagesDeLaZone(lireBase, localiser, input.from, input.to)') < route.indexOf('response = await ask(payload);'));
  verifier('les alternatifs aussi sont controles', /rep\.alternates\?\.filter\(\(a\) => !blocs\.some/.test(route));
  verifier('la page de test est reservee a l administration', /'\/admin\/test-route', \{ preHandler: \[app\.requireAdmin\] \}/.test(route));
  verifier('le site web passe par la meme porte, et le pieton n y change rien', /app\.post\('\/valhalla\/route'/.test(route) && /corps\.costing === 'auto' && blocagesActifs\(\)/.test(route));

  console.log(fautes === 0 ? '\nUn blocage ferme SA route, et aucune autre.\n' : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`);
  process.exit(fautes === 0 ? 0 : 1);
}
void principal();
