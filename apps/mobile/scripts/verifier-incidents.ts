/**
 * Eprouve le POINT 1 du document « Recalcul + routes de terre » (decembre 2026) : bouchon, accident
 * et inondation sur le trajet.
 *
 * Les chiffres et les regles sont APPELES. Le scenario entier — deux temoins, detour, depart,
 * annulation, inondation, pieton — a ete rejoue le 28 decembre sur l'API complete, une base PostGIS
 * locale et un vrai Valhalla : dix-huit etapes, toutes justes.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-incidents.ts
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ANNULABLE_MS,
  BANDEAU_MS,
  CONFIRMATIONS_INCIDENT,
  debutDuTrajet,
  ENTRE_CHANGEMENTS_MS,
  estIncident,
  GAIN_MIN_S,
  INCIDENT_SUR_TRACE_M,
  jugerDetour,
  KINDS_INCIDENT,
  perimetreM,
  raisonPrincipale,
  RETARD_INCIDENT_S,
  retardS,
  VERIFICATION_INCIDENTS_MS,
  ZONE_INCIDENT_M,
  type Incident,
} from '../src/shared/incidents';
import { NEARBY_RADIUS_M } from '../src/shared/constants';
import { longueurM, type PointSens } from '../src/shared/sensInterdit';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  — ${detail}` : ''}`);
  if (!ok) fautes++;
}
const lire = (c: string) => readFileSync(resolve(__dirname, '../../..', c), 'utf8').replace(/\r\n/g, '\n');
const i = (kind: Incident['kind'], avanceM: number, id = `${kind}${avanceM}`): Incident => ({ id, kind, lat: 0, lon: 0, avanceM });

console.log('\nLES CHIFFRES DU DOCUMENT');
verifier('trois types, et eux seuls', KINDS_INCIDENT.join() === 'jam,crash,flood' && !['works', 'police', 'object', 'radar', 'block', 'fire'].some(estIncident));
verifier('deux utilisateurs, cinquante metres, zone de cent cinquante', [CONFIRMATIONS_INCIDENT, INCIDENT_SUR_TRACE_M, ZONE_INCIDENT_M].join() === '2,50,150');
verifier('bouchon huit minutes, accident dix', RETARD_INCIDENT_S.jam === 480 && RETARD_INCIDENT_S.crash === 600);
verifier('trente secondes, deux minutes, dix secondes', [VERIFICATION_INCIDENTS_MS, ENTRE_CHANGEMENTS_MS, ANNULABLE_MS].join() === '30000,120000,10000');

console.log('\nCHANGER SEULEMENT SI LE GAIN EST NET');
verifier('la maquette : 26 min + 8 de bouchon contre 27, on gagne 7 min', jugerDetour(26 * 60, 480, 27 * 60).gainS === 420 && jugerDetour(26 * 60, 480, 27 * 60).vaut);
verifier('trois minutes pile : oui ; une seconde de moins : non', jugerDetour(1_000, 480, 1_300).vaut && !jugerDetour(1_000, 480, 1_301).vaut, `seuil ${GAIN_MIN_S} s`);
verifier('DIX POUR CENT DU TEMPS RESTANT : quatre minutes sur deux heures ne valent pas un detour', !jugerDetour(7_200, 480, 7_440).vaut);
verifier('et sur une heure, six minutes valent', jugerDetour(3_600, 480, 3_720).vaut && !jugerDetour(3_600, 480, 3_721).vaut);
verifier('aucun detour trouve : on ne change rien', !jugerDetour(1_000, 480, Infinity).vaut);
verifier('LE MEME BOUCHON SIGNALE DEUX FOIS NE COMPTE QU UNE', retardS([i('jam', 1_000), i('jam', 1_200)]) === 480 && retardS([i('jam', 1_200), i('jam', 1_000), i('jam', 1_450)]) === 480);
verifier('deux bouchons eloignes comptent deux fois, et un accident s y ajoute', retardS([i('jam', 1_000), i('jam', 3_000)]) === 960 && retardS([i('jam', 1_000), i('crash', 1_000)]) === 1_080);
verifier('l inondation est annoncee d abord, sinon le premier rencontre', raisonPrincipale([i('jam', 10), i('flood', 900)]) === 'flood' && raisonPrincipale([i('jam', 900), i('crash', 100)]) === 'crash');

console.log('\nDEVANT, ET DANS LE RAYON DES SIGNALISATIONS');
const droite: PointSens[] = Array.from({ length: 200 }, (_, k) => [3 + k * 0.001, 36.7]);
verifier('la fenetre est coupee au metre', Math.abs(longueurM(debutDuTrajet(droite, 5_000)) - 5_000) < 1);
verifier('un trajet plus court est rendu entier', debutDuTrajet(droite, 1e6).length === 200 && debutDuTrajet([], 100).length === 0);

const route = lire('apps/api/src/routes/routing.ts');
const base = lire('apps/api/src/lib/incidents.ts');
const crochet = lire('apps/mobile/src/navigation/useIncidentsTrajet.ts');
const bandeau = lire('apps/mobile/src/components/BandeauIncident.tsx');
const ecran = lire('apps/mobile/app/index.tsx');
verifier('le rayon est celui des signalisations, reutilise', /debutDuTrajet\(input\.trace, NEARBY_RADIUS_M\)/.test(route) && /debutDuTrajet\(resteAParcourir\(route, avanceM\), perimetreM\(etat\.current\.surVoieRapide\(\)\)\)/.test(crochet));
/* Document << 11 corrections >>, 7.1 : trois kilometres, cinq sur autoroute ; le serveur ne coupe pas plus court. */
verifier('trois kilometres, et cinq sur autoroute', perimetreM(false) === 3_000 && perimetreM(true) === 5_000 && NEARBY_RADIUS_M >= perimetreM(true));
verifier('deux temoins differents, et non expire', /count\(DISTINCT x\.d\)/.test(base) && /\$\{temoinsIncident\} >= \$\{CONFIRMATIONS_INCIDENT\}/.test(base) && /r\.expires_at IS NULL OR r\.expires_at > now\(\)/.test(base));
verifier('LA ROUTE BARREE GARDE SON PROPRE COMPTE', !/temoinsIncident/.test(lire('apps/api/src/lib/blocagesSql.ts')) && /r\.kind = 'block'/.test(lire('apps/api/src/lib/pontBlocages.ts')));
verifier('voiture seulement', /if \(input\.mode !== 'auto' \|\| !incidentsActifs\(\)\) return \{\};/.test(route) && /actif: navigating && routeMode === 'auto'/.test(ecran));
verifier('une inondation signalee par un seul ne detourne plus personne', !/r\.kind === 'flood' \|\|/.test(ecran));
verifier('le detour est relu avant d etre propose', /passeEncoreDessus\(trajetDe\(r\), incidents\)/.test(route));
verifier('UNE ANCIENNE APPLICATION RECOIT LA REPONSE D HIER', /avecIncidents: z\.boolean\(\)\.default\(false\)/.test(route) && /if \(!input\.avecIncidents \|\| input\.mode !== 'auto'/.test(route));

console.log('\nCE QUE LE CONDUCTEUR VOIT');
verifier('sans incident devant, aucune requete', crochet.indexOf('if (candidats.length === 0) return;') < crochet.indexOf('if (surTrace.length === 0) return;') && crochet.indexOf('if (surTrace.length === 0) return;') < crochet.indexOf('demanderDetour({') && /<= INCIDENT_SUR_TRACE_M\)/.test(crochet));
verifier('deux minutes entre deux changements, sauf l eau', /\(!recent \|\| r\.kind === 'flood'\)/.test(crochet) && /if \(recent && r\.raison !== 'flood'\) return;/.test(crochet));
verifier('un detour calcule pour un autre trajet est jete', /etat\.current\.route !== route \|\| !etat\.current\.actif\) return;/.test(crochet));
verifier('ANNULER REMET L ANCIEN ET N EN REPARLE PLUS', /for \(const id of annonce\.ids\) ignores\.current\.add\(id\);/.test(crochet) && /appliquer\('CHOIX_CONDUCTEUR', annonce\.ancien, true\);/.test(crochet));
verifier('PAS D ANNULER POUR UNE ROUTE SOUS L EAU', /annulable: !inondation/.test(route) && /const annulable = annonce\.type === 'detour' && annonce\.annulable;/.test(bandeau) && /onPress=\{annulable \? onAnnuler : onFermer\}/.test(bandeau) && /!annonce\.annulable\) return;/.test(crochet));
verifier('le bandeau se ferme seul : huit secondes, dix s il s annule', BANDEAU_MS === 8_000 && /setTimeout\(onFermer, annulable \? ANNULABLE_MS : BANDEAU_MS\)/.test(bandeau));
verifier('un recalcul ne ramene pas dans le bouchon evite', /zones: zonesIncidentsRef\.current,/.test(ecran) && (lire('apps/mobile/src/navigation/useNavigationSession.ts').match(/zones: evitement\.zones,/g) ?? []).length === 2);
verifier('qui choisit « avec bouchon » n est pas detourne ensuite', /incidentsIgnoresRef\.current = new Set\(chosen\?\.incident\?\.ids \?\? \[\]\);/.test(ecran));
const voix = lire('apps/mobile/src/navigation/instructions.ts');
verifier('la voix dit la cause', [
  'Bouchon détecté devant vous. Nouveau trajet calculé pour gagner {n} minutes.',
  'Accident signalé devant vous. Nouveau trajet calculé pour l’éviter et gagner {n} minutes.',
  'Route inondée signalée devant vous. Nouveau trajet calculé pour l’éviter.',
  'Route barrée signalée sur votre trajet. Nouveau trajet calculé.',
  'Pas de trajet de contournement possible.',
].every((x) => voix.includes(x)));
const fr = JSON.parse(lire('apps/mobile/src/i18n/locales/fr.json')) as { incident: Record<string, string> };
verifier('et le bandeau ecrit les phrases du document', fr.incident.bandeau_jam === 'Bouchon devant · nouveau trajet, gain {{duree}}' && fr.incident.bandeau_crash === 'Accident devant · nouveau trajet, gain {{duree}}' && fr.incident.bandeau_flood === 'Route inondée devant · trajet modifié' && fr.incident.barree === 'Route barrée devant · nouveau trajet' && fr.incident.annuler === 'Annuler');
for (const l of ['en', 'ar', 'dz', 'kab']) {
  const d = (JSON.parse(lire(`apps/mobile/src/i18n/locales/${l}.json`)) as { incident?: Record<string, string> }).incident ?? {};
  verifier(`${l} : tous les textes`, Object.keys(fr.incident).every((k) => !!d[k]?.trim() && (fr.incident[k]!.match(/\{\{\w+\}\}/g) ?? []).every((v) => d[k]!.includes(v))));
}

console.log(fautes === 0 ? '\nOn ne change de route que si cela vaut la peine, et on dit pourquoi.\n' : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`);
process.exit(fautes === 0 ? 0 : 1);
