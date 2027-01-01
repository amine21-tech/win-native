/**
 * LA NAVIGATION CONTINUE QUAND ON QUITTE L'APPLICATION — demande du 1er janvier 2027.
 *
 * Les minuteries sont eprouvees avec celles de React Native REMPLACEES PAR DES MORTES : c'est ce que
 * fait Android en arriere-plan. Le reste — texte, reprise — est appele ; le branchement est relu.
 *
 *   npx tsx apps/mobile/scripts/verifier-arriere-plan.ts
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { aReprendre, distanceArrondie, texteNotification } from '../src/navigation/notificationNav';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  — ${detail}` : ''}`);
  if (!ok) fautes++;
}
const lire = (c: string) => readFileSync(resolve(__dirname, '../../..', c), 'utf8').replace(/\r\n/g, '\n');

console.log('\nLES MINUTERIES SONNENT MEME GELEES');
let t = 1_000_000;
Date.now = () => t;
/* Gelees : elles s'arment, et ne sonnent jamais. */
globalThis.setTimeout = (() => 1) as unknown as typeof setTimeout;
globalThis.clearTimeout = (() => undefined) as unknown as typeof clearTimeout;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { apres, battre, toutesLes } = require('../src/utils/minuterie') as typeof import('../src/utils/minuterie');
const sonneries: string[] = [];
apres(9_000, () => sonneries.push('echeance'));
const annuler = apres(5_000, () => sonneries.push('annulee'));
const arreter = toutesLes(30_000, () => sonneries.push('ronde'));
annuler();
const rouler = (s: number) => { for (let i = 0; i < s; i++) { t += 1_000; battre(); } };
rouler(8);
verifier('rien ne sonne avant l heure', sonneries.length === 0);
rouler(3);
verifier('l echeance reseau sonne, une seule fois', sonneries.join() === 'echeance');
rouler(60);
verifier('la ronde des trente secondes continue', sonneries.filter((x) => x === 'ronde').length === 2, `${sonneries.join()}`);
arreter();
rouler(90);
verifier('arretee, elle se tait', sonneries.filter((x) => x === 'ronde').length === 2);
verifier('une minuterie annulee ne sonne jamais', !sonneries.includes('annulee'));
/* Dans le meme battement, la premiere annule la seconde : c'est ce que fait une reponse recue a temps. */
let seconde: () => void = () => undefined;
apres(1_000, () => seconde());
seconde = apres(1_000, () => sonneries.push('trop tard'));
rouler(5);
verifier('ni celle qu une autre vient d annuler au meme instant', !sonneries.includes('trop tard'));

console.log('\nCE QUE LA NOTIFICATION ECRIT');
const base = { fleche: '↱', distanceM: 312, consigne: 'Tournez à droite', resteM: 12_340, resteS: 24 * 60, maintenant: new Date(2027, 0, 1, 10, 34), motArrivee: 'Arrivée', signalement: null };
const simple = texteNotification(base);
verifier('la direction d abord, avec sa distance', simple.title === '↱ 300 m · Tournez à droite', simple.title);
verifier('puis l arrivee, le temps et les kilometres', /^Arrivée 10:58 · 24 min · 12 km$/.test(simple.body), simple.body);
const avec = texteNotification({ ...base, signalement: { texte: '🚗 Bouchon', distanceM: 1_234 } });
verifier('et le prochain signalement', /\n🚗 Bouchon · 1[.,]2 km$/.test(avec.body), avec.body.split('\n')[1]);
verifier('elle ne change pas a chaque metre', distanceArrondie(301) === distanceArrondie(322) && distanceArrondie(1_210) === distanceArrondie(1_240) && distanceArrondie(42) === 40);

console.log('\nLA REPRISE');
verifier('moins de trente minutes : on reprend', aReprendre(0, 29 * 60_000) && aReprendre(0, 30 * 60_000));
verifier('au-dela, ou horloge reculee : non', !aReprendre(0, 31 * 60_000) && !aReprendre(10, 0));

console.log('\nLE BRANCHEMENT');
const sansCommentaires = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');
const ecran = sansCommentaires(lire('apps/mobile/app/index.tsx'));
const service = sansCommentaires(lire('apps/mobile/src/navigation/navigationService.ts'));
const crochet = sansCommentaires(lire('apps/mobile/src/navigation/useNotificationNav.ts'));
const position = sansCommentaires(lire('apps/mobile/src/navigation/useLiveLocation.ts'));
verifier('chaque position du service fait battre les minuteries', /handler\(last\.coords\);\s*battre\(\);/.test(service));
verifier('les abonnes sont servis sans animation', /!navigatingRef\.current \|\| AppState\.currentState === 'background'\) emit\(smoothed\)/.test(position));
verifier('UN SERVICE FANTOME EST RELANCE', /if \(lance\) return true;\s*await Location\.stopLocationUpdatesAsync/.test(service) && /lance = true;\s*return true;/.test(service));
verifier('l autorisation est demandee en demarrant', /void autoriserNotifications\(t\('nav\.canalGuidage'\)\);\s*setNavigating\(true\);/.test(ecran));
verifier('UNE SEULE NOTIFICATION, reecrite sur place', /identifier: IDENTIFIANT/.test(crochet) && /if \(montree\.current === cle\) return;/.test(crochet) && /trigger: \{ channelId: CANAL \}/.test(crochet));
verifier('silencieuse : c est la voix qui parle', /sound: null/.test(crochet) && /enableVibrate: false/.test(crochet));
verifier('elle part au retour a l ecran et a la fin du trajet', (crochet.match(/actif && arriere \?/g) ?? []).length === 2 && /dismissNotificationAsync\(IDENTIFIANT\)/.test(crochet));
verifier('les consignes enregistrees parlent encore, et seulement pendant le guidage', /if \(!actif\) return;\s*ignorer\(setAudioModeAsync\(\{ playsInSilentMode: true, shouldPlayInBackground: true \}\)\);\s*return \(\) => ignorer\(setAudioModeAsync\(\{ playsInSilentMode: true, shouldPlayInBackground: false \}\)\)/.test(crochet));
verifier('ARRETER EFFACE LA REPRISE', /if \(!navigating \|\| !navDestination\) \{\s*if \(repriseLueRef\.current\) oublierGuidage\(\);/.test(ecran));
verifier('UN PLANTAGE NE SE REPETE PAS : un guidage repris attend une minute avant de s inscrire a nouveau', /if \(reprisRef\.current\) reprisRef\.current = false;\s*else noter\(\);/.test(ecran) && /oublierGuidage\(\);\s*reprisRef\.current = true;/.test(ecran));
verifier('la notification n attend pas que l on soit tout a fait sorti', /setNotificationHandler\(/.test(crochet) && /AppState\.currentState !== 'active'/.test(crochet));
verifier('sans reprise, aucun service ne reste', /oublierGuidage\(\);\s*void stopNavigationService\(\);/.test(ecran));
for (const f of ['src/api/client.ts', 'src/navigation/useBlocagesTrajet.ts', 'src/navigation/useIncidentsTrajet.ts']) {
  verifier(`${f.split('/').pop()} n a plus de minuterie qui gele`, !/\bset(Timeout|Interval)\(/.test(sansCommentaires(lire(`apps/mobile/${f}`))));
}
const conf = JSON.parse(lire('apps/mobile/app.json')) as { expo: { name: string; slug: string; scheme: string; android: { package: string; permissions?: string[] }; plugins: unknown[] } };
verifier('l icone de notification est posee', JSON.stringify(conf.expo.plugins).includes('"expo-notifications",{"icon":"./assets/notification-icon.png"'));

console.log('\nLE NOM');
verifier('l application s appelle Winway', conf.expo.name === 'Winway');
verifier('SON IDENTITE TECHNIQUE N A PAS CHANGE', conf.expo.android.package === 'com.windz.app' && conf.expo.scheme === 'win' && conf.expo.slug === 'win-dz', 'sinon Android installerait une seconde application');
for (const l of readdirSync(resolve(__dirname, '../src/i18n/locales'))) {
  const textes = lire(`apps/mobile/src/i18n/locales/${l}`);
  const d = JSON.parse(textes) as { consent: { body: string }; nav: Record<string, string> };
  verifier(`${l} : plus d ancien nom, et le journal est dans le consentement`, !/\bWIN\b/.test(textes) && /90/.test(d.consent.body) && !!d.nav['canalGuidage'] && !!d.nav['reprise']);
}

console.log(fautes === 0 ? '\nTout est juste.\n' : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`);
process.exit(fautes === 0 ? 0 : 1);
