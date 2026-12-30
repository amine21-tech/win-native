/**
 * LE SERVEUR TIENT-IL PLUS D'UNE MINUTE ? Du 11 au 30 decembre, non : voir lib/passePeriodique.ts.
 *
 * Un vrai Fastify ecoute, la tache passe plusieurs fois, l'une echoue, et l'on ferme.
 * Hors de la CI : il lui faut les dependances de l'API.
 *
 *   npx tsx apps/mobile/scripts/verifier-passe-serveur.ts
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import { passePeriodique } from '../../api/src/lib/passePeriodique';

const api = join(__dirname, '..', '..', 'api');
const Fastify = createRequire(join(api, 'package.json'))('fastify');
let fautes = 0;
const verifier = (nom: string, ok: boolean, detail: unknown = '') => {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${ok ? '' : `  — ${JSON.stringify(detail)}`}`);
  if (!ok) fautes += 1;
};
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

void (async () => {
  const plantages: string[] = [];
  process.on('uncaughtException', (e) => plantages.push(String(e)));
  process.on('unhandledRejection', (e) => plantages.push(String(e)));
  const app = Fastify();
  app.get('/', async () => 'la');
  let passes = 0;
  passePeriodique(app, [async () => void passes++, async () => { throw new Error('base muette'); }], 60, 60);
  await app.listen({ port: 0, host: '127.0.0.1' });
  await attendre(400);
  verifier('LE SERVEUR NE TOMBE PAS QUAND LA TACHE PASSE, ni quand elle echoue', plantages.length === 0, plantages);
  verifier('la tache repasse', passes >= 3, passes);
  verifier('et il repond toujours', (await app.inject('/')).body === 'la');
  await app.close();
  const alors = passes;
  await attendre(200);
  verifier('ferme, plus rien ne passe', passes === alors, [alors, passes]);
  const source = readFileSync(join(api, 'src', 'app.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  verifier('app.ts s en sert, et ne pose plus aucun minuteur lui-meme', /passePeriodique\(app, \[\(\) => passerLesRelances/.test(source) && !/setTimeout|setInterval/.test(source));
  console.log(fautes === 0 ? '\nLe serveur tient.\n' : `\nA CORRIGER : ${fautes}.\n`);
  process.exit(fautes === 0 ? 0 : 1);
})();
