import { sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { courrielConfigure, envoyerCourriel } from './courriel.js';

/**
 * FIN D'ANNEE D'UN ABONNEMENT WIN VIP — document « Emploi et VIP », section 7.
 *
 *   << 7 jours avant la fin : rappel au numero de la fiche — date de fin, montant du
 *   renouvellement, comment renouveler. 1 jour avant : deuxieme rappel, "demain votre fiche
 *   repasse en adresse normale". Apres la date de fin : declassement automatique, la fiche
 *   reste sur la carte comme adresse normale, sans mise en avant ; les donnees (photos, video,
 *   coordonnees) sont conservees. >>
 *
 * =============================================================================================
 * PAS DE SMS : LE CLIENT L'A ECARTE LE 21 DECEMBRE
 * =============================================================================================
 *
 * Le document demandait des SMS, et prevoyait le cas : << utiliser le service d'envoi de SMS
 * deja present dans le projet. S'il n'y en a pas, le dire clairement et proposer un
 * fournisseur. >> Il n'y en a pas. La reponse du client, le 21 decembre : << on ne va pas
 * utiliser ce service, on va juste garder les emails. Notification avec les emails, ça marche
 * tres bien. >>
 *
 * CE QUE CELA CHANGE, ET QU'IL FAUT DIRE PLUTOT QUE MASQUER. Un commercant dont la fiche ne
 * porte pas d'adresse de courriel ne recevra RIEN par ce chemin. Le courriel est facultatif a
 * la saisie d'un lieu, et beaucoup de fiches n'en ont pas. Deux choses le rattrapent :
 *   — l'application affiche l'etat de son abonnement et les jours restants des qu'il ouvre la
 *     page « Emploi ★ VIP » : c'est la notification dans l'application, celle qui ne depend
 *     d'aucun fournisseur ;
 *   — le declassement, lui, n'a besoin de prevenir personne pour etre juste : la fiche cesse
 *     d'etre mise en avant et RESTE sur la carte avec toutes ses donnees.
 * On compte les fiches sans adresse a chaque passe et on les remonte dans le journal, pour que
 * la decision de rendre le courriel obligatoire pour une fiche VIP se prenne sur un nombre.
 *
 * =============================================================================================
 * LE DECLASSEMENT NE DEPEND PAS DE CETTE PASSE — et c'est volontaire
 * =============================================================================================
 *
 * La regle d'or de la section 5 est posee dans la recherche elle-meme (routes/places.ts,
 * `estVip`) : une fiche dont l'abonnement est fini cesse d'etre mise en avant parce que la
 * DATE est passee, pas parce qu'une tache l'a marquee. Ce que la passe fait ici est un
 * RANGEMENT : elle ecrit l'etat 'expire' et retire le drapeau `is_partner`, pour que la base
 * dise la meme chose que la requete.
 *
 * L'ORDRE DES DEUX IMPORTE. Si l'on s'etait repose sur la passe pour le declassement, une
 * panne de trois jours aurait laisse des fiches payees un an mises en avant trois ans — et
 * personne ne s'en serait plaint : ni le commercant qui en profite, ni le client qui l'ignore.
 *
 * =============================================================================================
 * LE DOUBLE ENVOI, traite comme pour les annonces d'emploi
 * =============================================================================================
 *
 * La passe repasse toutes les quinze minutes : pendant les sept derniers jours, elle rencontre
 * le meme abonnement six cent soixante-douze fois. La SELECTION EST DONC L'ECRITURE — un seul
 * `UPDATE ... WHERE rappel_jX_le IS NULL ... RETURNING` reclame les lignes et les marque dans
 * le meme mouvement ; la passe suivante ne voit plus rien a prendre. Et si l'envoi echoue, on
 * REND la ligne en remettant la marque a NULL : le commercant n'a rien recu, il ne doit pas
 * compter pour prevenu. C'est mot pour mot la doctrine de lib/relanceAnnonces.ts.
 */

/** Les deux delais de son tableau. « Les deux delais sont des constantes modifiables. » */
export const RAPPEL_PREMIER_J = 7;
export const RAPPEL_SECOND_J = 1;

/** Comme la relance des annonces : la fenetre se compte en jours, le quart d'heure suffit. */
export const PERIODE_FIN_ANNEE_MS = 15 * 60 * 1000;

export interface ResultatFinAnnee {
  /** Faux quand SMTP_URL manque : aucun rappel n'a ete tente ni marque. Le declassement, lui, a eu lieu. */
  courrielConfigure: boolean;
  declasses: number;
  rappelsJ7: number;
  rappelsJ1: number;
  echecs: number;
  /** Abonnements dans une fenetre de rappel dont la fiche ne porte pas d'adresse de courriel. */
  sansAdresse: number;
}

interface LigneRappel {
  id: string;
  nom: string;
  email: string;
  montantDa: number;
  finLe: string;
}

function dateLisible(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', {
    timeZone: 'Africa/Algiers',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/**
 * Les deux messages. EN FRANCAIS SEUL, comme la relance des annonces, et pour la meme raison :
 * une version arabe demande une formulation validee par le client, pas une traduction faite
 * ici. On n'ecrit pas une langue a sa place.
 */
function redigerRappel(ligne: LigneRappel, jours: number): { sujet: string; texte: string } {
  const fin = dateLisible(ligne.finLe);
  const dernier = jours <= RAPPEL_SECOND_J;
  return {
    sujet: dernier
      ? `Demain, votre fiche ${ligne.nom} repasse en adresse normale`
      : `Votre fiche Winway VIP ${ligne.nom} se termine dans ${jours} jours`,
    texte: [
      'Bonjour,',
      '',
      dernier
        ? `Votre abonnement Winway VIP pour << ${ligne.nom} >> se termine DEMAIN, le ${fin}.`
        : `Votre abonnement Winway VIP pour << ${ligne.nom} >> se termine le ${fin}, dans ${jours} jours.`,
      '',
      'A cette date, votre fiche RESTE sur la carte comme adresse normale : vos photos, votre',
      'video et vos coordonnees sont conservees. Ce que vous perdez, c\'est la mise en avant —',
      'le bandeau dore, la priorite dans les recherches du quartier et le carrousel.',
      '',
      `POUR RENOUVELER : ${ligne.montantDa} DA pour une annee. Depuis l'application Winway, page`,
      '<< Emploi ★ VIP >>, declarez votre versement comme la premiere fois ; votre fiche',
      'redevient Winway VIP des que nous avons verifie le paiement.',
      '',
      'Si vous renouvelez avant la date de fin, les jours qui vous restent ne sont pas perdus :',
      "la nouvelle annee part de votre date de fin actuelle, et non du jour du paiement.",
      '',
      'Merci de votre confiance,',
      "L'equipe Winway",
    ].join('\n'),
  };
}

/**
 * Une passe de fin d'annee. Ne leve jamais : une passe qui echoue ne doit arreter ni le
 * serveur, ni la suivante.
 */
export async function passerFinAnneeVip(
  journal?: { info: (o: unknown, m?: string) => void; warn: (o: unknown, m?: string) => void },
): Promise<ResultatFinAnnee> {
  /* ------------------------------------------------------------------ 1. LE DECLASSEMENT
   *
   * Il vient EN PREMIER parce qu'il ne depend de rien : ni de SMTP, ni d'une adresse de
   * courriel, ni du succes de quoi que ce soit. Meme avec une boite mal configuree, les fiches
   * finies sont rangees.
   *
   * `is_partner` n'est retire QUE si aucun autre abonnement actif ne couvre encore la fiche.
   * Le cas existe : un renouvellement valide le matin cloture l'ancien abonnement et en ouvre
   * un neuf. Sans cette precaution, la passe du quart d'heure suivant eteindrait une fiche qui
   * vient d'etre payee. */
  const declasses = (await db.execute(sql`
    WITH finis AS (
      UPDATE abonnements_vip
         SET statut = 'expire'
       WHERE statut = 'actif' AND fin_le <= CURRENT_DATE
      RETURNING place_id
    ),
    eteintes AS (
      UPDATE places p
         SET is_partner = false, updated_at = now()
       WHERE p.id IN (SELECT place_id FROM finis)
         AND p.is_partner = true
         AND NOT EXISTS (
           SELECT 1 FROM v_adresses_vip_actives v WHERE v.place_id = p.id
         )
      RETURNING p.id
    )
    SELECT (SELECT count(*) FROM finis)::int AS n
  `)) as unknown as { n: number }[];
  const nDeclasses = declasses[0]?.n ?? 0;

  if (nDeclasses > 0) {
    journal?.info({ declasses: nDeclasses }, 'Fin d annee VIP : fiches declassees en adresse normale.');
  }

  /* ------------------------------------------------------------------ 2. LES DEUX RAPPELS */
  const sansAdresse = ((
    (await db.execute(sql`
      SELECT count(*)::int AS n
      FROM abonnements_vip a
      JOIN places p ON p.id = a.place_id
      WHERE a.statut = 'actif'
        AND a.rappel_j7_le IS NULL
        AND a.fin_le > CURRENT_DATE
        AND a.fin_le <= CURRENT_DATE + ${RAPPEL_PREMIER_J}
        AND (p.email IS NULL OR p.email = '')
    `)) as unknown as { n: number }[]
  )[0]?.n ?? 0);

  if (!courrielConfigure()) {
    /* RIEN N'EST MARQUE : les abonnements de la fenetre restent a NULL et seront prevenus des
     * que la boite sera renseignee — en retard, mais pas perdus. Les marquer ici les
     * condamnerait au silence definitif. */
    journal?.warn(
      { sansAdresse, declasses: nDeclasses },
      'Fin d annee VIP : SMTP_URL absente, aucun rappel envoye et aucun abonnement marque.',
    );
    return {
      courrielConfigure: false,
      declasses: nDeclasses,
      rappelsJ7: 0,
      rappelsJ1: 0,
      echecs: 0,
      sansAdresse,
    };
  }

  let echecs = 0;

  async function envoyerLaFenetre(jours: number, colonne: 'rappel_j7_le' | 'rappel_j1_le'): Promise<number> {
    const lignes = (await db.execute(sql`
      UPDATE abonnements_vip a
         SET ${sql.raw(colonne)} = now()
       WHERE a.id IN (
         SELECT a2.id
           FROM abonnements_vip a2
           JOIN places p2 ON p2.id = a2.place_id
          WHERE a2.statut = 'actif'
            AND a2.${sql.raw(colonne)} IS NULL
            AND a2.fin_le > CURRENT_DATE
            AND a2.fin_le <= CURRENT_DATE + ${jours}
            AND p2.email IS NOT NULL AND p2.email <> ''
          ORDER BY a2.fin_le
          /* Cent par passe, comme la relance des annonces : la fenetre fait des jours et la
           * passe revient tous les quarts d'heure. Ce qui depasse part au tour suivant, bien
           * avant l'echeance. */
          LIMIT 100
          FOR UPDATE OF a2 SKIP LOCKED
       )
      RETURNING a.id,
                (SELECT p.name FROM places p WHERE p.id = a.place_id) AS nom,
                (SELECT p.email FROM places p WHERE p.id = a.place_id) AS email,
                a.montant_da AS "montantDa",
                a.fin_le AS "finLe"
    `)) as unknown as LigneRappel[];

    let envoyes = 0;
    for (const ligne of lignes) {
      const message = redigerRappel(ligne, jours);
      try {
        await envoyerCourriel({ a: ligne.email, sujet: message.sujet, texte: message.texte });
        envoyes += 1;
      } catch (err) {
        echecs += 1;
        /* ON REND LA LIGNE : le commercant n'a rien recu, il ne doit pas compter pour prevenu. */
        await db.execute(sql`
          UPDATE abonnements_vip SET ${sql.raw(colonne)} = NULL WHERE id = ${ligne.id}
        `);
        journal?.warn(
          { abonnement: ligne.id, err: err instanceof Error ? err.message : String(err) },
          'Fin d annee VIP : envoi refuse, rappel remis en attente.',
        );
      }
    }
    return envoyes;
  }

  /* L'ORDRE EST J-7 PUIS J-1, et il a une consequence utile : un abonnement qui entre dans la
   * fenetre d'un jour sans avoir jamais recu le rappel de sept jours — fiche creee la veille de
   * son echeance, boite configuree tardivement — recoit les deux dans la meme passe. Deux
   * messages valent mieux qu'un silence suivi d'un declassement. */
  const rappelsJ7 = await envoyerLaFenetre(RAPPEL_PREMIER_J, 'rappel_j7_le');
  const rappelsJ1 = await envoyerLaFenetre(RAPPEL_SECOND_J, 'rappel_j1_le');

  if (rappelsJ7 + rappelsJ1 > 0 || echecs > 0) {
    journal?.info(
      { rappelsJ7, rappelsJ1, echecs, sansAdresse },
      'Fin d annee VIP : rappels envoyes.',
    );
  }

  return {
    courrielConfigure: true,
    declasses: nDeclasses,
    rappelsJ7,
    rappelsJ1,
    echecs,
    sansAdresse,
  };
}
