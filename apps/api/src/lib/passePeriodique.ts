import type { FastifyInstance } from 'fastify';

/**
 * UNE TACHE QUI REPASSE, ARMEE AVANT QUE LE SERVEUR N'ECOUTE.
 *
 * CE QUE LA PREMIERE VERSION A COUTE. Du 11 au 30 decembre, `addHook('onClose')` etait appele
 * DANS le minuteur, une minute apres le demarrage. Fastify le refuse des qu'il ecoute, et leve une
 * exception ; dans un minuteur, personne ne la rattrape : le processus s'arretait, Docker le
 * relancait, et cela toutes les soixante secondes. Le controle de fin de deploiement, lui, passait
 * dans la premiere minute et voyait un serveur en bonne sante.
 *
 * LE CROCHET SE POSE DONC ICI, TOUT DE SUITE, et le minuteur ne fait plus que son travail. Une
 * tache qui echoue s'ecrit au journal : elle n'arrete pas les itineraires de tout le monde.
 */
export function passePeriodique(
  app: FastifyInstance,
  taches: readonly (() => Promise<unknown>)[],
  premiereMs: number,
  periodeMs: number,
): void {
  const passer = () => {
    for (const tache of taches) {
      tache().catch((err: unknown) => app.log.error({ err }, 'Une tache periodique a echoue.'));
    }
  };
  let periodique: ReturnType<typeof setInterval> | undefined;
  const demarrer = setTimeout(() => {
    passer();
    periodique = setInterval(passer, periodeMs);
    periodique.unref();
  }, premiereMs);
  demarrer.unref();
  app.addHook('onClose', async () => {
    clearTimeout(demarrer);
    clearInterval(periodique);
  });
}
