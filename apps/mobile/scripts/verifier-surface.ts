/**
 * Eprouve le POINT 2 du document « Recalcul + routes de terre » (decembre 2026), cote application :
 * l'ordre des trajets, l'avertissement, la voix. La detection elle-meme est eprouvee par
 * verifier-surface-serveur.ts, qui a besoin des dependances de l'API.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-surface.ts
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ANNONCE_DOUTEUX_M, DIST_COMMERCE_M, NB_COMMERCES_MIN, rangerParSurface, SEUIL_DOUTEUX_M, type Surface } from '../src/shared/surface';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  — ${detail}` : ''}`);
  if (!ok) fautes++;
}
const lire = (c: string) => readFileSync(resolve(__dirname, '../../..', c), 'utf8').replace(/\r\n/g, '\n');
const surf = (douteuxM: number): Surface => ({ douteuxM, aVerifier: douteuxM > SEUIL_DOUTEUX_M, troncons: [] });
/** nom, longueur douteuse (null : inconnue), duree. */
const ordre = (...t: [string, number | null, number?][]) =>
  rangerParSurface(
    t.map(([nom, d, s = 0]) => (d === null ? { nom, s } : { nom, s, surface: surf(d) })),
    (x) => x.s,
  )
    .map((x) => x.nom)
    .join('');

console.log('\nLE DOUTEUX EST EN DERNIER, ET RIEN NE DISPARAIT');
verifier('trois cents metres, cinq cents metres, trois commerces a soixante metres', [SEUIL_DOUTEUX_M, ANNONCE_DOUTEUX_M, NB_COMMERCES_MIN, DIST_COMMERCE_M].join() === '300,500,3,60');
verifier('DANS CHAQUE NIVEAU, DU PLUS RAPIDE AU PLUS LENT', ordre(['a', 0, 30], ['b', 900, 10], ['c', 0, 20], ['d', 900, 5]) === 'cadb');
verifier('EN VILLE, AUCUN DOUTEUX : l ordre du moteur ne bouge pas', ordre(['a', 0, 30], ['b', 0, 20]) === 'ab');
verifier('tous douteux : non plus', ordre(['a', 900, 30], ['b', 900, 20]) === 'ab');
verifier('le plus rapide est douteux : il passe apres les deux autres', ordre(['a', 1_800], ['b', 0], ['c', 0]) === 'bca');
verifier('TOUS DOUTEUX : l ordre du moteur ne change pas', ordre(['a', 900], ['b', 400], ['c', 2_000]) === 'abc');
verifier('aucun douteux : rien ne bouge', ordre(['a', 0], ['b', 300], ['c', 120]) === 'abc');
verifier('un trajet dont on ne sait rien n est pas traite comme douteux', ordre(['a', 500], ['b', null]) === 'ba');

console.log('\nCE QUE L APPLICATION EN FAIT');
const ecran = lire('apps/mobile/app/index.tsx');
const cartes = lire('apps/mobile/src/components/TripCard.tsx');
const feuille = lire('apps/mobile/src/components/FeuilleRouteDeTerre.tsx');
const crochet = lire('apps/mobile/src/navigation/useRouteDeTerre.ts');
const route = lire('apps/api/src/routes/routing.ts');
verifier('voiture seulement', /avecSurface: mode === 'auto'/.test(lire('apps/mobile/src/navigation/useRoutePreview.ts')) && /if \(!input\.avecSurface \|\| input\.mode !== 'auto'\) return reponse;/.test(route) && /actif: navigating && routeMode === 'auto',\n    route: nav\.route,/.test(ecran));
verifier('une ancienne application recoit la reponse d hier', /avecSurface: z\.boolean\(\)\.default\(false\)/.test(route));
verifier('l ecran 2 ne s ouvre que s il existe un trajet goudronne', /surface\?\.aVerifier === true && rangGoudronne >= 0/.test(ecran));
verifier('carte, bulle et trace passent tous par lui', /onSelectRoute=\{choisirTrajet\}/.test(ecran) && /onPress: \(\) => choisirTrajet\(i\)/.test(ecran) && /if \(rang === undefined\) return;\n      choisirTrajet\(rang\);/.test(ecran));
verifier('« trajet goudronne » revient au meilleur, « y aller quand meme » part', /onGoudronne=\{\(\) => choisirTrajet\(rangGoudronne\)\}/.test(ecran) && /setTerreOuverte\(false\);\s*startNavigation\(\);/.test(ecran));
verifier('l ecart n est ecrit « +n min » que si le goudron est plus long', /ecartS >= 60 \? t\('surface\.goudronExiste'/.test(feuille));
verifier('UN TRAJET A VERIFIER N EST PAS « MEILLEUR »', /\{aVerifier\(r\)\s*\? `⚠ \$\{t\('surface\.aVerifier'\)\}`/.test(cartes) && /\{routes\.some\(aVerifier\) \? \(/.test(cartes));
verifier('LA VOIX PREVIENT UNE SEULE FOIS PAR TRONCON', /if \(dits\.current\.has\(cle\)\) continue;/.test(crochet) && /debut - p\.avanceM > ANNONCE_DOUTEUX_M/.test(crochet));
verifier('et jamais elle ne recalcule', !/fetchRoute|recalculer|applyRoute|appliquer/.test(crochet), '<< on previent seulement >>');
verifier('sans reponse du serveur, on ne dit rien', /if \(!annule && s\) setLue/.test(crochet));
verifier('un chemin de terre n est pas un detour pour eviter un bouchon', (route.match(/\?\.aVerifier\) return/g) ?? []).length === 1 && /!inondation && mieux\['douteux'\]\) return \{ vus: ids \};/.test(route));
/* Mesuree a chaque demande, elle envoyait mille requetes au moteur pour mille conducteurs : essai de charge du 1er janvier. */
verifier('et sa surface se retient avec le detour', /detours\.lire\([\s\S]{0,1400}douteux: s\?\.aVerifier === true \};\s*\},\s*\);/.test(route));
const fr = (JSON.parse(lire('apps/mobile/src/i18n/locales/fr.json')) as { surface: Record<string, string> }).surface;
for (const l of ['fr', 'en', 'ar', 'dz', 'kab']) {
  const d = (JSON.parse(lire(`apps/mobile/src/i18n/locales/${l}.json`)) as { surface?: Record<string, string> }).surface ?? {};
  verifier(`${l} : tous les textes`, Object.keys(fr).every((k) => !!d[k]?.trim() && (fr[k]!.match(/\{\{\w+\}\}/g) ?? []).every((v) => d[k]!.includes(v))));
}
console.log(fautes === 0 ? '\nLe conducteur est prevenu, et reste libre.\n' : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`);
process.exit(fautes === 0 ? 0 : 1);
