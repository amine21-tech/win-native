/**
 * QUAND LE TRAJET A-T-IL LE DROIT DE CHANGER, ET VERS QUOI — document « 11 corrections », 2, 6, 7.4, 9.
 *
 *   npx tsx apps/mobile/scripts/verifier-onze-corrections.ts
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleDetour, FileDeCalculs, FilePleine, Memoire } from '../../api/src/lib/fileValhalla';
import { sansDoublons, ZOOM_ADRESSES, ZOOM_NOMS, ZOOM_VIP } from '../src/map/adressesWin';
import { encoreDevant, preparerAlternatifs, suitAlternatif, tempsJusqua, vuDIci } from '../src/navigation/alternatifsNav';
import { commencer, GARDE_NEUVE, inscrire, juger, LIGNES_MAX, positionVue, RAISONS, terminer, type Ligne } from '../src/navigation/recalcul';
import type { Route } from '../src/navigation/routing';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  — ${detail}` : ''}`);
  if (!ok) fautes++;
}
const lire = (c: string) => readFileSync(resolve(__dirname, '../../..', c), 'utf8').replace(/\r\n/g, '\n');

console.log('\nLES SIX RAISONS, ET RIEN D AUTRE');
const T = 1_000_000;
verifier('six raisons', RAISONS.join() === 'SORTIE_RATEE,BLOCAGE_CONFIRME,BOUCHON,ACCIDENT,INONDATION,CHOIX_CONDUCTEUR');
verifier('toute autre demande est refusee', juger(GARDE_NEUVE, 'GPS', T) === 'refuse_raison' && juger(GARDE_NEUVE, '', T) === 'refuse_raison');
verifier('un seul calcul a la fois', juger(commencer(GARDE_NEUVE, T), 'BOUCHON', T + 100) === 'refuse_en_cours');
const un = terminer(commencer(GARDE_NEUVE, T), true, T);
verifier('quinze secondes apres un recalcul', juger(un, 'SORTIE_RATEE', T + 14_999) === 'refuse_delai' && juger(un, 'SORTIE_RATEE', T + 15_000) === 'accepte');
const deux = terminer(commencer(un, T + 20_000), true, T + 20_000);
verifier('DEUX EN UNE MINUTE : la position ne decide plus', juger(deux, 'SORTIE_RATEE', T + 40_000) === 'refuse_boucle');
verifier('une route barree, elle, passe toujours', juger(deux, 'BLOCAGE_CONFIRME', T + 40_000) === 'accepte');
const voir = (g: typeof deux, v: boolean[]) => v.reduce((x, s) => positionVue(x, s), g);
verifier('trois positions d affilee sur le trace la debloquent', juger(voir(deux, [true, true, true]), 'SORTIE_RATEE', T + 40_000) === 'accepte');
verifier('deux, ou trois coupees par un ecart, non', juger(voir(deux, [true, true]), 'SORTIE_RATEE', T + 40_000) === 'refuse_boucle' && juger(voir(deux, [true, true, false, true]), 'SORTIE_RATEE', T + 40_000) === 'refuse_boucle');
verifier('ET LA MINUTE ECOULEE AUSSI, personne ne reste devant un trajet mort', juger(deux, 'SORTIE_RATEE', T + 20_000 + 60_000) === 'accepte');
verifier('le choix du conducteur passe avant tout', juger(deux, 'CHOIX_CONDUCTEUR', T + 20_001) === 'accepte' && juger(commencer(deux, T), 'CHOIX_CONDUCTEUR', T) === 'accepte');
const echec = terminer(commencer(GARDE_NEUVE, T), false, T);
verifier('un echec reseau se retente plus tot, et ne compte pas', juger(echec, 'SORTIE_RATEE', T + 5_999) === 'refuse_delai' && juger(echec, 'SORTIE_RATEE', T + 6_000) === 'accepte' && echec.recents.length === 0);

console.log('\nLE JOURNAL');
const ligne = (s: number, issue: Ligne['issue'], raison = 'SORTIE_RATEE'): Ligne => ({ le: new Date(T + s * 1000).toISOString(), raison, issue, lat: 36, lon: 4, distanceM: 1, precisionM: 5, vitesseKmh: 50, progressionM: 1, calculMs: null, fois: 1 });
const suite = [ligne(0, 'accepte'), ligne(1, 'refuse_delai'), ligne(2, 'refuse_delai'), ligne(3, 'accepte')].reduce<Ligne[]>(inscrire, []);
verifier('les refus qui se repetent tiennent en une ligne', suite.length === 3 && suite[1]!.fois === 2);
verifier('deux acceptes restent deux lignes', [ligne(0, 'accepte'), ligne(1, 'accepte')].reduce<Ligne[]>(inscrire, []).length === 2);
verifier('il ne grossit pas sans fin', Array.from({ length: 400 }, (_, i) => ligne(i * 20, 'accepte')).reduce<Ligne[]>(inscrire, []).length === LIGNES_MAX);

console.log('\nLES ALTERNATIFS PENDANT LA NAVIGATION');
const KX = 111_320 * Math.cos((36.7 * Math.PI) / 180);
const pt = (x: number, y: number): [number, number] => [4 + x / KX, 36.7 + y / 110_540];
/** Un trajet en metres, une vitesse, une manoeuvre a chaque sommet. */
function trajet(sommets: [number, number][], kmh: number): Route {
  const geometry: [number, number][] = [];
  sommets.forEach((s, i) => {
    const suivant = sommets[i + 1];
    if (!suivant) return void geometry.push(pt(...s));
    const n = Math.ceil(Math.hypot(suivant[0] - s[0], suivant[1] - s[1]) / 50);
    for (let k = 0; k < n; k++) geometry.push(pt(s[0] + ((suivant[0] - s[0]) * k) / n, s[1] + ((suivant[1] - s[1]) * k) / n));
  });
  const cumulativeM = [0];
  for (let i = 1; i < geometry.length; i++) {
    const [a, b] = [geometry[i - 1]!, geometry[i]!];
    cumulativeM.push(cumulativeM[i - 1]! + Math.hypot((b[0] - a[0]) * KX, (b[1] - a[1]) * 110_540));
  }
  const distanceM = cumulativeM.at(-1)!;
  return { geometry, cumulativeM, distanceM, durationS: distanceM / (kmh / 3.6), forme: '', maneuvers: [{ startM: 0, durationS: distanceM / (kmh / 3.6) }] } as unknown as Route;
}
const suivi = trajet([[0, 0], [10_000, 0]], 60);
const detour = trajet([[0, 0], [4_000, 0], [4_000, 1_500], [9_000, 1_500], [9_000, 0], [10_000, 0]], 60);
const plusTot = trajet([[0, 0], [1_500, 0], [1_500, -1_000], [8_000, -1_000], [8_000, 0], [10_000, 0]], 60);
const prets = preparerAlternatifs(suivi, [detour, plusTot]);
verifier('la bifurcation est trouvee au bon endroit', prets.length === 2 && Math.abs(prets[0]!.separationM - 4_000) < 80 && Math.abs(prets[1]!.separationM - 1_500) < 80, prets.map((a) => Math.round(a.separationM)).join(' et '));
verifier('l ecart est celui des kilometres en plus', Math.abs(prets[0]!.ecartS - 180) < 8, `${Math.round(prets[0]!.ecartS)} s pour 3 km a 60 km/h`);
verifier('seule la partie en propre est dessinee', prets[0]!.morceaux.flat().every(([, lat]) => (lat - 36.7) * 110_540 > -1));
const rangs = (m: number) => encoreDevant(prets, m).map((a) => a.rang).join();
verifier('UN TRAIT DISPARAIT UNE FOIS SA BIFURCATION PASSEE', rangs(0) === '1,2' && rangs(2_000) === '1' && rangs(5_000) === '');
verifier('et l autre garde son numero', encoreDevant(prets, 2_000)[0]!.rang === 1);
verifier('deux au plus sur la carte', encoreDevant([...prets, { ...prets[0]!, rang: 3 }], 0).length === 2);
const vu = vuDIci(prets[0]!, suivi, 1_000, 540);
verifier('vu d ici, il part de la voiture et finit a destination', Math.abs(vu.distanceM - 12_000) < 100 && vu.cumulativeM.length === vu.geometry.length && vu.cumulativeM.every((m, i) => i === 0 || m >= vu.cumulativeM[i - 1]! - 1e-6) && Math.abs(vu.durationS - 720) < 10, `${Math.round(vu.distanceM)} m, ${Math.round(vu.durationS)} s`);
verifier('un serveur qui ignore les passages est demasque', suitAlternatif(detour, prets[0]!) && !suitAlternatif(suivi, prets[0]!));
verifier('le temps jusqu a un point suit les manoeuvres', Math.abs(tempsJusqua(suivi, 5_000) - 300) < 2);

console.log('\nLES ADRESSES SUR LA CARTE');
verifier('zoom quinze, treize pour les VIP, seize pour les noms', [ZOOM_ADRESSES, ZOOM_VIP, ZOOM_NOMS].join() === '15,13,16');
const filtre = ['==', 'a', 'b'];
verifier('sans adresse, le fond de carte ne bouge pas', sansDoublons(filtre, []) === filtre && sansDoublons(filtre, [{ lat: 1, lon: 2, categorie: 'autre' }]) === filtre);
const f = JSON.stringify(sansDoublons(filtre, [{ lat: 1, lon: 2, categorie: 'pharmacie' }, { lat: 3, lon: 4, categorie: 'pharmacie' }]));
verifier('le doublon est cache a moins de vingt metres, dans sa categorie', f === '["all",["==","a","b"],["!",["any",["all",["match",["get","class"],["pharmacy"],true,false],["<",["distance",{"type":"MultiPoint","coordinates":[[2,1],[4,3]]}],20]]]]]');
const moteur = lire('apps/api/src/routes/routing.ts');
verifier('CINQ : une adresse publiee compte comme commerce, une habitation non', /AND p\.status = 'published'[\s\S]{0,320}p\.category NOT IN \('autre', 'immobilier'\)/.test(moteur));

async function file() {
  console.log('\nLE MOTEUR EST PROTEGE — MILLE CONDUCTEURS DANS LA MEME SECONDE');
  const q = new FileDeCalculs(8, 32);
  let simultanes = 0;
  let pic = 0;
  let calculs = 0;
  const calcul = async () => {
    calculs++;
    pic = Math.max(pic, ++simultanes);
    await new Promise((r) => setTimeout(r, 5));
    simultanes--;
    return 1;
  };
  const detours = Array.from({ length: 1_000 }, () => q.passer(calcul, false).then(() => 'ok', (e) => (e instanceof FilePleine ? 'pleine' : 'panne')));
  const ordre: string[] = [];
  const presse = q.passer(calcul, true).then(() => ordre.push('presse'));
  const dernier = detours[39]!.then(() => ordre.push('detour'));
  const r = await Promise.all(detours);
  await Promise.all([presse, dernier]);
  const compte = (x: string) => r.filter((y) => y === x).length;
  verifier('jamais plus de huit calculs a la fois', pic === 8, `pic ${pic}`);
  verifier('le trop-plein est refuse tout de suite, sans panne', compte('ok') === 40 && compte('pleine') === 960 && compte('panne') === 0, `${compte('ok')} calcules, ${compte('pleine')} gardent leur trajet`);
  verifier('QUI A RATE SA SORTIE PASSE DEVANT', ordre[0] === 'presse');
  verifier('la file se vide, aucune place ne se perd', q.charge.enCours === 0 && q.charge.attente === 0);
  await q.passer(async () => { throw new Error('x'); }, true).catch(() => undefined);
  verifier('meme quand un calcul echoue', q.charge.enCours === 0);

  const m = new Memoire<number>();
  calculs = 0;
  await Promise.all(Array.from({ length: 1_000 }, () => m.lire('a', calcul, 0)));
  verifier('mille questions identiques : un seul calcul', calculs === 1);
  await m.lire('a', calcul, 59_999);
  await m.lire('a', calcul, 60_000);
  verifier('retenu soixante secondes', calculs === 2);
  await m.lire('b', async () => { throw new Error('x'); }, 0).catch(() => undefined);
  verifier('un echec ne se retient pas', (await m.lire('b', async () => 7, 1)) === 7);
  const cle = (lat: number, heading: number, signalements = ['a', 'b']) => cleDetour({ from: { lat, lon: 4 }, to: { lat: 37, lon: 4 }, heading, signalements, reglages: [] });
  verifier('meme question a cinquante metres pres, pas en sens inverse', cle(36.7, 90) === cle(36.70003, 90) && cle(36.7, 90) !== cle(36.702, 90) && cle(36.7, 90) !== cle(36.7, 270));
  verifier('l ordre des signalements est indifferent', cle(36.7, 90) === cle(36.7, 90, ['b', 'a']) && cle(36.7, 90) !== cle(36.7, 90, ['a']));
}

void file().then(() => {
console.log(fautes === 0 ? '\nTout est juste.\n' : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`);
process.exit(fautes === 0 ? 0 : 1);
});
