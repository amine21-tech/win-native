import { sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  CLES_TARIFS,
  TARIFS_DE_DEPART,
  montantValide,
  type CleTarif,
  type Tarifs,
} from '@win/shared';
import { db } from '../db/client.js';
import { parse } from '../lib/http.js';

export { CLES_TARIFS, tarifAnnonce, type CleTarif, type Tarifs } from '@win/shared';

/**
 * LES TROIS TARIFS, ET POURQUOI C'EST LE SERVEUR QUI LES DIT.
 *
 * Document « WIN DZ — Emploi et VIP », point 10 (decembre 2026) :
 *
 *   << Le serveur lit toujours le montant dans ces reglages : l'application ne l'envoie jamais,
 *   donc personne ne peut payer moins. >>
 *   << L'application lit les tarifs au serveur (ecrans 2, 3, 5) : plus aucun prix ecrit en dur
 *   dans le code. >>
 *
 * Ces deux phrases disent la meme chose dans les deux sens : un prix qui vient du telephone est
 * un prix que le telephone peut changer, et un prix ecrit dans l'application installee est un
 * prix qu'on ne peut plus corriger sans republier.
 *
 * CE QUE CE FICHIER NE FAIT PAS. Il n'encaisse rien et ne decide d'aucune visibilite : il
 * expose trois nombres et garde la trace de leurs changements. C'est volontairement peu.
 */

/* LES CLEFS, LE TYPE ET LA FONCTION DE DUREE VIVENT DANS LE CODE PARTAGE (packages/shared).
 *
 * Ils y sont parce que trois programmes s'en servent : ce serveur, l'application, et les
 * verificateurs — qui doivent appeler la vraie fonction plutot qu'en refaire le calcul, et qui
 * ne peuvent pas importer ce fichier-ci : sa premiere ligne ouvre la base.
 *
 * `TARIFS_DE_DEPART` ne sert QU'AU CAS OU la table serait vide — un serveur fraichement
 * installe dont la migration n'aurait pas encore tourne. Il n'est jamais ecrit en base et ne
 * masque donc jamais un prix choisi par l'administrateur : si la ligne existe, c'est elle qui
 * parle. */

/**
 * Les trois montants, lus en base.
 *
 * Exportee parce que les autres routes en ont besoin : c'est ici, et nulle part ailleurs,
 * qu'un prix se decide cote serveur.
 */
export async function lireTarifs(): Promise<Tarifs> {
  const rows = (await db.execute(sql`
    SELECT cle, montant_da AS "montantDa" FROM tarifs
  `)) as unknown as { cle: string; montantDa: number }[];

  const tarifs: Tarifs = { ...TARIFS_DE_DEPART };
  for (const row of rows) {
    /* Un montant absurde en base (zero, negatif, non entier) ne doit pas sortir d'ici : la
     * contrainte CHECK l'interdit deja, mais une base modifiee a la main n'a pas d'excuse a
     * donner, et un prix a zero s'afficherait comme une offre gratuite. */
    if ((CLES_TARIFS as readonly string[]).includes(row.cle) && montantValide(row.montantDa)) {
      tarifs[row.cle as CleTarif] = row.montantDa;
    }
  }
  return tarifs;
}


const majTarifs = z
  .object({
    emploi_semaine: z.number().int().positive().max(1_000_000).optional(),
    emploi_mois: z.number().int().positive().max(1_000_000).optional(),
    vip_annee: z.number().int().positive().max(1_000_000).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'aucun montant' });

const routes: FastifyPluginAsync = async (app) => {
  /**
   * Lecture publique : l'application affiche ces montants sur les ecrans 2, 3 et 5.
   *
   * Sans authentification, et c'est volontaire : un prix est une information publique, et la
   * page de presentation VIP doit pouvoir l'afficher avant tout enregistrement.
   */
  app.get('/tarifs', async () => lireTarifs());

  /**
   * Modification : administrateur seulement.
   *
   * TOUT PASSE DANS UNE SEULE TRANSACTION. Trois montants modifies, trois lignes d'historique :
   * si la quatrieme ecriture echoue, l'administrateur doit retrouver l'etat d'avant et non un
   * tarif change sans trace. C'est exactement le cas que l'historique est cense documenter.
   */
  app.put('/admin/tarifs', { preHandler: [app.requireAdmin] }, async (req) => {
    const input = parse(majTarifs, req.body);
    const par = req.admin!.id;

    await db.transaction(async (tx) => {
      for (const cle of CLES_TARIFS) {
        const montant = input[cle];
        if (montant === undefined) continue;

        /* FOR UPDATE : deux administrateurs qui enregistrent en meme temps ecriraient sinon
         * deux historiques avec le meme << ancien montant >>, et l'un des deux changements
         * deviendrait invisible dans le journal. */
        const avant = (await tx.execute(sql`
          SELECT montant_da AS "montantDa" FROM tarifs WHERE cle = ${cle} FOR UPDATE
        `)) as unknown as { montantDa: number }[];
        const ancien = avant[0]?.montantDa ?? null;

        /* Le montant inchange ne fait pas une ligne d'historique : un journal qui enregistre
         * << 5000 -> 5000 >> a chaque enregistrement ne se lit plus au bout d'une semaine. */
        if (ancien === montant) continue;

        await tx.execute(sql`
          INSERT INTO tarifs (cle, montant_da, modifie_par, modifie_le)
          VALUES (${cle}, ${montant}, ${par}, now())
          ON CONFLICT (cle) DO UPDATE
            SET montant_da = EXCLUDED.montant_da,
                modifie_par = EXCLUDED.modifie_par,
                modifie_le = EXCLUDED.modifie_le
        `);
        await tx.execute(sql`
          INSERT INTO tarifs_historique (cle, ancien_da, nouveau_da, modifie_par)
          VALUES (${cle}, ${ancien}, ${montant}, ${par})
        `);
      }
    });

    return lireTarifs();
  });

  /** La derniere modification, pour la ligne affichee sous les trois montants (ecran 10). */
  app.get('/admin/tarifs/historique', { preHandler: [app.requireAdmin] }, async () => {
    const rows = (await db.execute(sql`
      SELECT cle, ancien_da AS "ancienDa", nouveau_da AS "nouveauDa", modifie_le AS "modifieLe"
      FROM tarifs_historique
      ORDER BY modifie_le DESC
      LIMIT 20
    `)) as unknown as {
      cle: string;
      ancienDa: number | null;
      nouveauDa: number;
      modifieLe: string;
    }[];
    return rows;
  });
};

export default routes;
