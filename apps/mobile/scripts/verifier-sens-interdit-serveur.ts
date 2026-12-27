/**
 * Rejoue le cote serveur du sens interdit avec un FAUX Valhalla et une fausse base : trouver la
 * rue, contourner, renoncer proprement. Aucune requete ne quitte cet ordinateur.
 *
 * IL N'EST PAS DANS LE WORKFLOW : il importe l'API, dont les dependances ne sont pas encore
 * installees quand les verificateurs tournent. Comme verifier-routes-barrees-valhalla.ts.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-sens-interdit-serveur.ts
 */
import { contournerLesSensInterdits, sensInterditsActifs, trouverTroncon } from '../../api/src/lib/sensInterdits';
import { sansLesRetirees } from '../../api/src/lib/lieuxRetires';
import { entreeInterdite, longueurM, type PointSens, type SensInterdit } from '../src/shared/sensInterdit';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail: unknown = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${ok || detail === '' ? '' : `  — ${JSON.stringify(detail)}`}`);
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
const reponse = (p: PointSens[], ...autres: PointSens[][]) => ({
  trip: { legs: [{ shape: encoder(p) }] },
  ...(autres.length ? { alternates: autres.map((a) => ({ trip: { legs: [{ shape: encoder(a) }] } })) } : {}),
});

const rue: PointSens[] = [[4, 36.7], [4.001, 36.7], [4.002, 36.7]];
const sens: SensInterdit = { id: 's1', trace: rue, rue: 'Rue Didouche', confirmations: 2, activeLe: '' };
const interdit = reponse([[3.99, 36.7], ...rue, [4.01, 36.7]]);
const detour = reponse([[3.99, 36.7], [3.999, 36.7], [3.999, 36.705], [4.003, 36.705], [4.003, 36.7], [4.01, 36.7]]);
const [ex, ey] = entreeInterdite(rue)!;

async function principal() {
  console.log('\nCONTOURNER');
  const appels: Record<string, unknown>[] = [];
  const joue = async (o: { reponse?: unknown; suites?: unknown[]; actif?: boolean; corps?: Record<string, unknown>; base?: () => never }) => {
    appels.length = 0;
    const suites = [...(o.suites ?? [])];
    return contournerLesSensInterdits({
      reponse: o.reponse ?? interdit,
      corps: o.corps ?? { costing: 'auto' },
      actif: o.actif ?? true,
      appeler: async (c) => {
        appels.push(c);
        return suites.shift() ?? null;
      },
      chercher: async () => (o.base ? o.base() : [sens]),
    });
  };
  let r = await joue({ suites: [detour] });
  const lieux = appels[0]?.exclude_locations as { lat: number; lon: number }[] | undefined;
  verifier('le trajet a contresens est refait', r.reponse === detour && r.evites.join() === 's1' && !r.ignore, r);
  verifier('EN EXCLUANT L ENTREE INTERDITE, pas le milieu de la rue', lieux?.length === 1 && lieux[0]!.lon === ex && lieux[0]!.lat === ey, appels);
  r = await joue({ reponse: detour });
  verifier('un trajet qui n y passe pas n est pas recalcule', r.reponse === detour && appels.length === 0);
  const retour = reponse([[4.01, 36.7], ...[...rue].reverse(), [3.99, 36.7]]);
  r = await joue({ reponse: retour });
  verifier('DANS LE SENS PERMIS NON PLUS', r.reponse === retour && appels.length === 0 && !r.ignore);
  r = await joue({ suites: [interdit, detour], corps: { exclude_locations: [{ lat: 1, lon: 2 }], exclude_polygons: [[[0, 0]]] } });
  const second = appels[1] as { exclude_locations: unknown[]; exclude_polygons: unknown[] };
  verifier('s il y revient, la rue entiere est fermee', r.reponse === detour && second.exclude_polygons.length === 2, second);
  verifier('ET LES DETOURS DES ROUTES BARREES SONT GARDES', appels.every((a) => JSON.stringify((a.exclude_locations as unknown[])[0]) === '{"lat":1,"lon":2}'));
  r = await joue({ suites: [null] });
  verifier('aucun autre chemin : le trajet d avant, et on le dit', r.reponse === interdit && r.ignore);
  r = await joue({ suites: [interdit, interdit, interdit, interdit, interdit] });
  verifier('un moteur qui s entete : deux essais, puis on renonce', r.reponse === interdit && r.ignore && appels.length === 2, appels.length);
  r = await joue({
    base: () => {
      throw new Error('base en panne');
    },
  });
  verifier('UNE BASE EN PANNE NE PRIVE JAMAIS D ITINERAIRE', r.reponse === interdit && !r.ignore);
  r = await joue({ actif: false });
  verifier('l interrupteur eteint : rien ne change', r.reponse === interdit && appels.length === 0);
  verifier('et il est allume par defaut', sensInterditsActifs({} as NodeJS.ProcessEnv) && !sensInterditsActifs({ WIN_SENS_INTERDITS_ON: '0' } as unknown as NodeJS.ProcessEnv));
  const avec = reponse([[3.99, 36.71], [4.01, 36.71]], [[3.99, 36.7], ...rue, [4.01, 36.7]], [[4.01, 36.7], [3.99, 36.7]]);
  r = await joue({ reponse: avec });
  verifier('un alternatif a contresens n est pas propose, l autre reste', (r.reponse as { alternates: unknown[] }).alternates.length === 1);

  console.log('\nTROUVER LA RUE');
  const ou = { lat: 36.70005, lon: 4.001 };
  const arete = (p: PointSens[], forward: boolean, nom = 'Rue Didouche') => ({
    correlated_lat: p[1]![1],
    correlated_lon: p[1]![0],
    edge: { forward },
    edge_info: { way_id: 7, names: [nom], shape: encoder(p) },
  });
  const locate = (...e: unknown[]) => [{ edges: e }];
  let t = trouverTroncon(locate(arete(rue, false), arete(rue, true)), ou, 80);
  verifier('double sens, marche vers l est : la rue orientee vers l est', t.troncon?.trace[0]![0] === 4 && t.troncon.rue === 'Rue Didouche', t);
  t = trouverTroncon(locate(arete(rue, false), arete(rue, true)), ou, 265);
  verifier('marche vers l ouest : orientee vers l ouest', t.troncon?.trace[0]![0] === 4.002, t);
  t = trouverTroncon(locate(arete(rue, false)), ou, 90);
  verifier('SENS UNIQUE DEJA CONNU : on ne le signale pas deux fois', t.troncon === null && t.dejaConnu, t);
  const parallele: PointSens[] = rue.map(([x, y]) => [x, y + 0.0002]);
  t = trouverTroncon(locate(arete(rue, false), arete(parallele, true, 'Rue voisine')), ou, 90);
  verifier('ET LA RUE VOISINE N EST PAS ACCUSEE A SA PLACE', t.troncon === null && t.dejaConnu, t);
  t = trouverTroncon(locate(arete(rue, true)), ou, 0);
  verifier('de travers : aucune rue', t.troncon === null && !t.dejaConnu);
  t = trouverTroncon(locate(arete(rue, true)), { lat: 36.701, lon: 4.001 }, 90);
  verifier('trop loin : aucune rue', t.troncon === null);
  verifier('hors de toute route, sans planter', trouverTroncon([{ edges: null }], ou, 90).troncon === null && trouverTroncon(null, ou, 90).troncon === null);
  const longue: PointSens[] = [[4, 36.7], [4.01, 36.7], [4.02, 36.7]];
  t = trouverTroncon(locate({ ...arete(longue, true), correlated_lon: 4.01 }), { lat: 36.7, lon: 4.01 }, 90);
  verifier('une route de deux kilometres est coupee autour du panneau', Math.abs(longueurM(t.troncon!.trace) - 400) < 2 && t.troncon!.trace[0]![0] < 4.01, t);

  console.log('\nLES ADRESSES SUPPRIMEES NE REVIENNENT PAS');
  const cascade = { id: 'a', name: 'Restaurant La Cascade', lat: 36.7, lon: 3, createdAt: '2026-05-01T00:00:00Z' };
  const morte = { name: 'restaurant la cascadé', lat: 36.7005, lon: 3, deletedAt: '2026-12-27 10:00:00+00' };
  verifier('retiree par son identifiant', sansLesRetirees([cascade], new Set(['a']), []).length === 0);
  verifier('ou parce que sa copie a ete supprimee chez nous', sansLesRetirees([cascade], new Set(), [morte]).length === 0);
  verifier('le meme nom dans une autre ville reste', sansLesRetirees([cascade], new Set(), [{ ...morte, lat: 35 }]).length === 1);
  verifier('REMISE SUR LE SITE APRES LA SUPPRESSION, elle reparait', sansLesRetirees([{ ...cascade, createdAt: '2026-12-28T00:00:00Z' }], new Set(), [morte]).length === 1);

  console.log(fautes === 0 ? '\nLe serveur ferme un sens, garde l autre, et rend toujours un itineraire.\n' : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`);
  process.exit(fautes === 0 ? 0 : 1);
}
void principal();
