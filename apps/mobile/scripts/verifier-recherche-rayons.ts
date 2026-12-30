/**
 * RECHERCHE ET RAYONS — document du 30 decembre 2026.
 *
 * La regle est rejouee sur la copie que porte l'application ; les branchements (serveur, clavier,
 * voix, ecran) sont relus dans les sources. A lancer depuis la racine :
 *   npx tsx apps/mobile/scripts/verifier-recherche-rayons.ts
 */
import { readFileSync } from 'node:fs';
import {
  dansLaRubrique, estNomPrecis, MAX_CANDIDATS, PALIERS_NORMAL_KM, PALIERS_VIP_KM, parPaliers,
  RAYON_MAX_KM, RAYON_NORMAL_2_KM, RAYON_NORMAL_KM, RAYON_VIP_KM, rubriqueDemandee, RUBRIQUES, sansRayon, vipPuisDistance,
} from '../src/shared/recherche';
import { CATEGORY_GROUPS } from '../src/search/categories';

let fautes = 0;
function verifier(nom: string, vrai: boolean, detail = '') {
  console.log(`${vrai ? '  ok   ' : '  FAUX '} ${nom}${vrai || !detail ? '' : `  - ${detail}`}`);
  if (!vrai) fautes++;
}
const lire = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const km = (...d: number[]) => d.map((x) => ({ distanceM: x * 1000 }));
const vu = (l: { distanceM: number; plusLoin: boolean }[]) => l.map((x) => `${x.distanceM / 1000}${x.plusLoin ? '+' : ''}`).join(' ');

console.log('Les nombres du document');
verifier('30, 10, 30, 100 et 50', [RAYON_VIP_KM, RAYON_NORMAL_KM, RAYON_NORMAL_2_KM, RAYON_MAX_KM, MAX_CANDIDATS].join() === '30,10,30,100,50');

console.log('\nLes paliers');
const cas: [string, number[], readonly number[], string][] = [
  ['VIP : a moins de 30 km, du plus proche au plus loin', [29, 5, 31], PALIERS_VIP_KM, '5 29'],
  ['VIP : rien a 30, on va a 100, marque plus loin', [80, 31, 101], PALIERS_VIP_KM, '31+ 80+'],
  ['normales : a moins de 10 km', [9, 2, 11], PALIERS_NORMAL_KM, '2 9'],
  ['normales : rien a 10, on s arrete a 30', [25, 12, 40], PALIERS_NORMAL_KM, '12+ 25+'],
  ['normales : rien a 30, on va a 100', [99, 40], PALIERS_NORMAL_KM, '40+ 99+'],
  ['rien au-dela de 100', [101, 300], PALIERS_NORMAL_KM, ''],
  ['les bornes sont comprises', [10], PALIERS_NORMAL_KM, '10'],
];
for (const [nom, d, p, attendu] of cas) verifier(nom, vu(parPaliers(km(...d), p)) === attendu, vu(parPaliers(km(...d), p)));
const liste = vipPuisDistance(
  [{ n: 'V28', isPartner: true, distanceM: 28 }, { n: 'V4', isPartner: true, distanceM: 4 }, { n: 'loin', distanceM: 80 }, { n: 'N3', distanceM: 3 }],
  [{ n: 'C5', distanceM: 5 }, { n: 'C1', distanceM: 1 }],
);
verifier('VIP d abord, puis nos adresses et la carte ensemble', liste.map((x) => x.n).join() === 'V4,V28,C1,N3,C5,loin', liste.map((x) => x.n).join());

console.log('\nCe qui est une rubrique, au clavier comme a la voix');
for (const q of ['hôtel', 'hotels', 'Hôtels', 'je cherche un hôtel', 'un hôtel près de moi', 'فندق', 'أوتيل', 'asensu']) verifier(q, rubriqueDemandee(q)?.key === 'hotel');
for (const [q, k] of [['pharmacie', 'pharmacy'], ['صيدلية قريبة', 'pharmacy'], ['سبيطار', 'hospital'], ['mécanicien', 'car repair workshop'], ['administration', 'government'], ['إدارة', 'government'], ['tadbelt', 'government']] as const)
  verifier(`${q} -> ${k}`, rubriqueDemandee(q)?.key === k, JSON.stringify(rubriqueDemandee(q)));
for (const q of ['rue Idouche Mourad, Sétif', 'rue de la poste', 'place du marché', 'cafe de la gare', 'tipaza', 'sétif', 'cité des 200 logements', '']) verifier(`« ${q} » n est pas une rubrique`, rubriqueDemandee(q) === null);
const puces = CATEGORY_GROUPS.flatMap((g) => g.items.map((i) => i.dataQ));
const perdues = puces.filter((p) => { const r = rubriqueDemandee(p); return !r || r.extraText !== '' || (!RUBRIQUES[r.key.toLowerCase()] && !sansRayon(r.key.toLowerCase())); });
verifier('chaque puce de l application mene a une rubrique', perdues.length === 0, perdues.join(', '));
verifier('la puce Administration existe', puces.includes('government'));
for (const k of ['airport', 'train station', 'bus station']) verifier(`${k} : sans rayon`, sansRayon(k) && !RUBRIQUES[k]);

console.log('\nQuelle fiche entre dans quelle rubrique');
const f = (name: string, category: string) => ({ name, category });
verifier('une administration dans Administration', dansLaRubrique(f('CNAS agence', 'administration'), 'government'));
verifier('un commissariat dans police', dansLaRubrique(f('Commissariat central', 'administration'), 'police'));
verifier('la CNAS pas dans police', !dansLaRubrique(f('CNAS agence', 'administration'), 'police'));
verifier('une fiche sans categorie, par son nom', dansLaRubrique(f('Hôtel du Lac', 'autre'), 'hotel'));
verifier('le restaurant Hotel California n est pas un hotel', !dansLaRubrique(f('Restaurant Hotel California', 'restaurant'), 'hotel'));

console.log('\nLe nom precis');
const cci = { name: 'Chambre de commerce', city: 'Tizi Ouzou' };
const cci2 = { name: 'Chambre de commerce et d’industrie de Tizi Ouzou' };
verifier('Chambre de commerce de Tizi Ouzou', estNomPrecis('Chambre de commerce de Tizi Ouzou', cci) && estNomPrecis('chambre de commerce tizi ouzou', cci2));
verifier('chambre des commerces de tizi ouzou', estNomPrecis('chambre des commerces de tizi ouzou', cci));
verifier('une faute de frappe', ['cascde', 'cascabe', 'casccade'].every((m) => estNomPrecis(`restaurant la ${m}`, { name: 'Restaurant La Cascade' })));
verifier('un mot sur trois ne suffit pas', !estNomPrecis('cascade', { name: 'Restaurant La Cascade Bleue' }));
verifier('un lieu qui porte le nom d une wilaya ne prend pas sa place', !estNomPrecis('tipaza', { name: 'Tipaza' }));
verifier('une ville seule n est pas un lieu', !estNomPrecis('tizi ouzou', cci2) && !estNomPrecis('tipaza', { name: 'Tipaza Pneus' }));
verifier('une rue n est pas un commerce de cette rue', !estNomPrecis('rue Idouche Mourad Sétif', { name: 'Pharmacie', street: 'rue Idouche Mourad', city: 'Sétif' }));
verifier('la chambre d une autre ville ne repond pas', !estNomPrecis('chambre de commerce de tizi ouzou', { name: 'Chambre de commerce', city: 'Oran' }));

console.log('\nLes branchements');
const serveur = lire('apps/api/src/routes/recherche.ts');
const distance = lire('apps/api/src/lib/distanceRoute.ts');
const hook = lire('apps/mobile/src/search/usePlaceSearch.ts');
const client = lire('apps/mobile/src/search/rechercheWin.ts');
const ecran = lire('apps/mobile/app/index.tsx');
const resultats = lire('apps/mobile/src/components/SearchResults.tsx');
verifier('le serveur applique les paliers du fichier commun', /PALIERS_VIP_KM as [^\n]*=> x\.l\.isPartner\)/.test(serveur) && /PALIERS_NORMAL_KM as [^\n]*=> !x\.l\.isPartner\)/.test(serveur) && !/\b(10|30|100)_?000\b/.test(serveur));
verifier('sources_to_targets, avec un delai et un repli x 1,3', /sources_to_targets/.test(distance) && /AbortSignal\.timeout\(DELAI_MS\)/.test(distance) && /\* DETOUR_ROUTE/.test(distance));
verifier('le mode a pied est transmis', /costing: mode/.test(distance) && /usePlaceSearch\(position, lang, routeMode, centreCarteRef\)/.test(ecran));
verifier('un serveur pas encore a jour ne vide pas l ecran', /e\.status !== 404/.test(client) && /'\/places\/search'/.test(client));
verifier('le nom precis est demande AVANT la rubrique', hook.indexOf('results[0]?.nomPrecis') > 0 && hook.indexOf('results[0]?.nomPrecis') < hook.indexOf('return runCategorySearch('));
verifier('le nom precis passe en tete', /\[\.\.\.nommes, \.\.\.reste\]/.test(hook));
verifier('la liste est ordonnee par la regle commune', /vipPuisDistance<GeocodedResult>\(nos, await parLaRoute\(proches, here, mode\)\)/.test(hook));
verifier('aeroports et gares ne perdent aucun lieu', /if \(sansRayon\(key\)\) \{\n\s+const tous = await parLaRoute\(ranked/.test(hook));
verifier('etiquette, message et bouton', (resultats.match(/place\.plusLoin \? <PlusLoin/g) ?? []).length === 2 && /search\.rienDeProche/.test(resultats) && /onPress=\{onProposer\}/.test(resultats));
verifier('la fiche garde la distance de la liste', /raw\.parRoute\s*\?\s*raw\.distanceM/.test(ecran));
for (const g of ['fr', 'en', 'ar', 'dz', 'kab']) {
  const t = JSON.parse(lire(`apps/mobile/src/i18n/locales/${g}.json`));
  verifier(`textes en ${g}`, !!t.search.rienDeProche && !!t.search.plusLoin && /\{\{distance\}\}/.test(t.search.aDistance) && !!t.categories.items.administration);
}

console.log(fautes === 0 ? '\nTout est bon.' : `\n${fautes} faute(s).`);
process.exit(fautes === 0 ? 0 : 1);
