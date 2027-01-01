/**
 * Eprouve le document « WIN DZ — Boutons voiture / a pied + Sens interdit » (decembre 2026).
 *
 *   << Une route barree bloque la rue dans les deux sens ; un sens interdit bloque un seul sens. >>
 *
 * LA QUESTION QUI PORTE TOUT LE RESTE : ce trajet emprunte-t-il cette rue dans le sens interdit ?
 * Repondue de travers, elle detourne des voitures d'une rue ouverte, ou les envoie a contresens.
 * Elle est donc APPELEE ici sur des rues dessinees, dans les deux sens, en croisement, en parallele.
 *
 * Les regles qui demandent une base (deux utilisateurs, levee, annulation) ont ete rejouees sur une
 * vraie base PostGIS jetable le 27 decembre ; la boucle de contournement est eprouvee avec un faux
 * Valhalla par verifier-sens-interdit-serveur.ts.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-sens-interdit.ts
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { directionSuivie } from '../src/reports/sensSignalement';
import {
  capInterdit,
  CONFIRMATIONS_SENS,
  ecartCap,
  entreeDansLeSensInterdit,
  entreeInterdite,
  LEVEES_SENS,
  longueurM,
  MEME_SENS_DEG,
  MEME_SENS_M,
  PRECISION_SENS_MAX_M,
  projeterSurLigne,
  SENS_PAR_HEURE,
  type PointSens,
} from '../src/shared/sensInterdit';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  — ${detail}` : ''}`);
  if (!ok) fautes++;
}
const RACINE = resolve(__dirname, '../../..');
const lire = (c: string) => readFileSync(resolve(RACINE, c), 'utf8').replace(/\r\n/g, '\n');

console.log('\nLES NOMBRES DU DOCUMENT');
verifier(
  'un seul pour activer, deux pour lever, trente metres, quarante-cinq degres, dix par heure',
  [CONFIRMATIONS_SENS, LEVEES_SENS, MEME_SENS_M, PRECISION_SENS_MAX_M, MEME_SENS_DEG, SENS_PAR_HEURE].join() ===
    '1,2,30,30,45,10',
);
verifier('359 et 1 degre sont voisins', ecartCap(359, 1) === 2 && ecartCap(1, 359) === 2 && ecartCap(0, 180) === 180 && ecartCap(-90, 270) === 0);
verifier('inverser, c est cent quatre-vingts degres', capInterdit(270, true) === 90 && capInterdit(90, true) === 270 && capInterdit(90, false) === 90);

console.log('\nCE TRAJET Y ENTRE-T-IL DANS LE SENS INTERDIT ?');
/** Une rue d'ouest en est, de cent quatre-vingts metres : interdite vers l'est. */
const rue: PointSens[] = [[4.0, 36.7], [4.001, 36.7], [4.002, 36.7]];
const long = longueurM(rue);
const vers = (...p: PointSens[]) => entreeDansLeSensInterdit(p, rue);
const est = vers([3.99, 36.7], [4.0, 36.7], [4.002, 36.7], [4.01, 36.7]);
verifier('dans le sens interdit : oui, et on sait ou', est !== null && Math.abs(est - 893) < 12, `${est?.toFixed(0)} m apres le depart`);
verifier('DANS L AUTRE SENS : NON — il reste ouvert', vers([4.01, 36.7], [4.002, 36.7], [4.0, 36.7], [3.99, 36.7]) === null);
verifier('en la croisant : non', vers([4.001, 36.69], [4.001, 36.71]) === null);
verifier('sur la rue parallele, a vingt-cinq metres : non', vers([3.99, 36.70023], [4.01, 36.70023]) === null);
verifier('en la quittant apres dix metres : non', vers([3.99, 36.7], [4.0001, 36.7], [4.0001, 36.71]) === null);
verifier('en s y arretant au milieu : oui', vers([3.99, 36.7], [4.001, 36.7]) !== null, 'la destination est dans la rue');
verifier('meme quarante metres suffisent', vers([3.99, 36.7], [4.00045, 36.7]) !== null);
{
  const deLoin = vers([3.9, 36.7], [3.95, 36.7], [3.99, 36.7], [4.0, 36.7], [4.01, 36.7])!;
  verifier('la distance se compte depuis le depart du trajet', Math.abs(deLoin - 8_930) < 60, `${deLoin.toFixed(0)} m`);
}
verifier('en y tournant depuis une rue transversale : oui', vers([4.0, 36.69], [4.0, 36.7], [4.0018, 36.7]) !== null);
{
  const allerRetour = vers([4.01, 36.7], [3.99, 36.7], [4.01, 36.7])!;
  verifier('REMONTEE DANS LE BON SENS PUIS PRISE A CONTRESENS : c est le second passage qui compte', allerRetour > 2_000, `${allerRetour?.toFixed(0)} m`);
}
{
  const coude: PointSens[] = [[4, 36.7], [4.001, 36.7], [4.001, 36.701]];
  verifier(
    'dans une rue qui tourne, la direction est jugee sur place',
    entreeDansLeSensInterdit([[3.999, 36.7], ...coude, [4.001, 36.702]], coude) !== null &&
      entreeDansLeSensInterdit([[4.001, 36.702], ...[...coude].reverse(), [3.999, 36.7]], coude) === null,
  );
}
verifier('loin de la : non, et sans rien mesurer', vers([3, 36], [3.1, 36.1]) === null);
{
  const alger = Array.from({ length: 8_000 }, (_, i) => [3 - i * 0.0005, 36.7 + 0.01 * Math.sin(i / 50)] as PointSens);
  const t0 = performance.now();
  for (let k = 0; k < 100; k++) entreeDansLeSensInterdit(alger, rue);
  const ms = performance.now() - t0;
  verifier('cent sens interdits contre un Alger-Oran ne figent pas l ecran', ms < 400, `${ms.toFixed(0)} ms`);
}
{
  const e = entreeInterdite(rue)!;
  const p = projeterSurLigne(e, rue)!;
  verifier('l entree donnee au moteur est a six metres du debut, dans la rue', Math.abs(p.avanceM - 6) < 0.1 && p.distanceM < 0.1);
  verifier('et jamais au-dela du quart d une rue tres courte', projeterSurLigne(entreeInterdite([[4, 36.7], [4.0001, 36.7]])!, rue)!.avanceM < 2.5);
  verifier('la rue de l epreuve fait bien sa longueur', Math.abs(long - 178) < 2, `${long.toFixed(0)} m`);
}

console.log('\nLA DIRECTION VIENT DE LA MARCHE, JAMAIS D UNE QUESTION');
const ici = { lat: 36.7, lon: 4.001 };
const pas = (lat: number, lon: number, ilYa: number) => ({ lat, lon, t: 1_000_000 - ilYa });
const base = { position: ici, trajet: null, surTrajet: null, derniersPas: [], maintenant: 1_000_000, capGps: null };
const proche = (a: number | null, b: number) => a !== null && ecartCap(a, b) < 1;
verifier('l itineraire suivi d abord', proche(directionSuivie({ ...base, trajet: rue, surTrajet: { segment: 0, distanceM: 5 }, capGps: 200 }), 90));
verifier('sauf si l on s en est ecarte', directionSuivie({ ...base, trajet: rue, surTrajet: { segment: 0, distanceM: 60 }, capGps: 200 }) === 200);
verifier(
  'puis les derniers pas, sur douze metres au moins',
  proche(directionSuivie({ ...base, derniersPas: [pas(36.7002, 4.001, 30_000), pas(36.7, 4.00105, 5_000)], capGps: 90 }), 180),
  'cinq metres de gauche a droite ne sont pas une direction',
);
verifier('mais pas ceux d il y a deux minutes', directionSuivie({ ...base, derniersPas: [pas(36.7002, 4.001, 120_000)], capGps: 90 }) === 90);
verifier('ET SANS RIEN DE SUR, ELLE NE DEVINE PAS', directionSuivie(base) === null, 'on demande d avancer de quelques metres');

console.log('\nCE QUE L APPLICATION EN FAIT');
const ecran = lire('apps/mobile/app/index.tsx');
const menu = lire('apps/mobile/src/components/ReportMenu.tsx');
const ecrans = lire('apps/mobile/src/components/SensInterdit.tsx');
const kinds = lire('apps/mobile/src/reports/kinds.ts');
verifier('LES DOUZE CARTES N ONT PAS BOUGE', /\['jam', 'crash', 'police'\]/.test(kinds) && /\['works', 'block', 'object', 'bump', 'pothole', 'radar'\]/.test(kinds) && /\['fire', 'waste', 'flood'\]/.test(kinds));
verifier('la treizieme est apres elles, et avant les alertes', menu.indexOf('SECTIONS_MENU.map') < menu.indexOf('onPress={signalerSens}') && menu.indexOf('onPress={signalerSens}') < menu.indexOf('styles.alertes,'));
verifier('l aide ne s affiche que trois fois, ou jusqu au premier signalement', /AIDE_SENS_FOIS = 3;/.test(menu) && /setAideSens\(vues < AIDE_SENS_FOIS\)/.test(menu) && /storage\.set\(CLE_AIDE_SENS, AIDE_SENS_FOIS\);\s*onSensInterdit\(\);/.test(menu));
verifier('un GPS imprecis est refuse avant meme l envoi', /fix\.accuracyM > PRECISION_SENS_MAX_M/.test(ecran));
verifier('seules les voitures sont detournees', /navigating && routeMode === 'auto' && nav\.route\s*\?\s*sensInterdits/.test(ecran));
verifier('un recalcul par sens interdit, jamais de boucle', /!sensTraitesRef\.current\.has\(e\.id\)/.test(ecran) && /sensTraitesRef\.current\.add\(devant\.id\);/.test(ecran) && /e\.m > avanceSurTraceM/.test(ecran));
/* Document << 11 corrections >>, 7.3 : << Sens interdit : aucun bandeau ni annonce >>. */
verifier('AUCUN BANDEAU NI ANNONCE QUAND LE TRAJET CHANGE', !/setBandeauSens|BandeauSensPris/.test(ecran + ecrans) && /nav\.recalculerPourBlocage\(position\)\) sensTraitesRef/.test(ecran));
verifier('annuler avant la reponse annule quand meme', /if \(annulerDesRecuRef\.current\) annulerSens\.mutate\(recu\.id\);/.test(ecran));
verifier('fleches a partir du zoom quinze, panneau avant', /id="sens-fleches"[\s\S]{0,120}minzoom=\{15\}/.test(ecran) && /id="sens-panneau"[\s\S]{0,120}minzoom=\{12\}/.test(ecran));
verifier('le panneau est a l entree interdite', /coordinates: s\.trace\[0\]!/.test(ecran));
/* Document << Notifications >>, 30 decembre : << Ne plus jamais afficher la carte automatiquement >>. */
verifier('AUCUNE QUESTION NE S OUVRE TOUTE SEULE', !/QuestionSens|questionSens|QUESTION_SENS/.test(ecran + ecrans));
verifier('la fiche ne s ouvre que d un appui sur le panneau', (ecran.match(/setFicheSens\((?!null)/g) ?? []).length === 1 && /onSensPress = useCallback\([\s\S]{0,400}?setFicheSens\((?!null)/.test(ecran));
verifier('elle demande « toujours la ? », et repond au serveur', /t\('sens\.toujoursLa'\)/.test(ecrans) && /repondreSens\.mutate\(\{ id: ficheSens\.id, toujoursLa \}\)/.test(ecran));
verifier('les images existent en trois tailles', ['sens-interdit', 'fleche-interdite'].every((n) => ['', '@2x', '@3x'].every((s) => existsSync(resolve(RACINE, `apps/mobile/assets/map/${n}${s}.png`)))));
const cles = [...new Set([...`${ecran}${menu}${ecrans}`.matchAll(/'sens\.(\w+)'/g)].map((m) => m[1]!))];
for (const l of ['fr', 'en', 'ar', 'dz', 'kab']) {
  const d = (JSON.parse(lire(`apps/mobile/src/i18n/locales/${l}.json`)) as { sens: Record<string, string> }).sens;
  verifier(`${l} : les ${cles.length} textes existent`, cles.every((k) => !!d[k]?.trim()), cles.filter((k) => !d[k]).join(', '));
}

console.log('\nVOITURE OU A PIED — le selecteur en relief');
const sel = lire('apps/mobile/src/components/SelecteurMode.tsx');
const dessins = lire('apps/mobile/src/components/IconesTransport.tsx');
verifier('les couleurs du document', ['#F2EFE6', '#0F5C2E', '#1B1F23', '#3DBA74', '#0B4A26', '#E3E0D2'].every((c) => sel.includes(`'${c}'`)));
verifier('le fond glisse en deux cents millisecondes', /DUREE_MS = 200;/.test(sel) && /translateX: glisse\.interpolate/.test(sel));
verifier('tout le bouton repond, et il ne fait que changer de mode', /<Pressable\s+key=\{m\}\s+onPress=\{\(\) => onChange\(m\)\}/.test(sel) && /<SelecteurMode mode=\{mode\} onChange=\{onModeChange\} \/>/.test(lire('apps/mobile/src/components/TripCard.tsx')));
verifier('les deux dessins sont ceux du document', dessins.includes('M7,43 L9,34 Q10,30 15,29 L30,27') && dessins.includes('M33,47 L26,63 L17,84 L10,85 M33,47 L42,63 L47,84 L55,85'));

console.log('\nSUPPRIMER UNE ADRESSE VENUE DU SITE');
const places = lire('apps/api/src/routes/places.ts');
verifier('elle est retenue comme retiree, au lieu de repondre « introuvable »', /if \(rows\.length === 0\) \{\s*if \(!env\.LEGACY_API_URL\) throw notFound\(\);\s*await db\.execute\(sql`\s*INSERT INTO lieux_retires/.test(places));
verifier('APRES le code a quatre chiffres, jamais avant', places.indexOf("'code_incorrect'") < places.indexOf('INSERT INTO lieux_retires'));
verifier('et la recherche ne la rend plus', /await oterLesRetirees\(await legacyPending\)/.test(places));
verifier('la carte l oublie aussi, et l ecran le dit', /\['poi'\], \['poi-vip'\]/.test(lire('apps/mobile/src/place/useMyPlaces.ts')) && /onSupprime=\{\(\) => setToast\(t\('place\.deleted'\)\)\}/.test(ecran));

console.log(fautes === 0 ? '\nUn sens se ferme, l autre reste ouvert, et personne n est detourne a tort.\n' : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`);
process.exit(fautes === 0 ? 0 : 1);
