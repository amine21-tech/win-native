import { sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { DUREES_EMPLOI } from '@win/shared';
import { courrielConfigure, envoyerCourriel } from './courriel.js';

/**
 * RELANCE DES ANNONCES D'EMPLOI — demande d'arsanne du 11 decembre.
 *
 * << Quand un utilisateur cree une annonce de travail d'une duree de 7 jours par exemple,
 *    apres 7 jours, avant le 7e jour de 24 heures, il va envoyer un email vers le client pour
 *    lui informer que son annonce viendra ce jour de 7e jour et sera supprimee de
 *    l'application. Et c'est a lui de renouveler. >>
 *
 * =============================================================================================
 * POURQUOI CE FICHIER EXISTE ALORS QUE L'EXPIRATION, ELLE, N'A JAMAIS EU BESOIN DE TACHE
 * =============================================================================================
 *
 * La doctrine du depot est de calculer A LA LECTURE plutot que de faire tourner une tache de
 * fond : une annonce expiree disparait parce que la requete compare `expires_at` a l'heure
 * courante, et c'est increvable — meme serveur arrete trois jours, aucune annonce morte ne
 * reapparait.
 *
 * UNE RELANCE NE PEUT PAS SE CALCULER A LA LECTURE, et c'est la seule raison pour laquelle on
 * deroge ici. Personne ne lit l'annonce a l'instant ou il faut prevenir : l'employeur ne
 * consulte pas sa propre offre, et le chercheur qui la consulte n'a pas a declencher un
 * courriel. Il faut donc quelque chose qui parte TOUT SEUL. C'est la seule fonction du module
 * emploi dans ce cas.
 *
 * =============================================================================================
 * LE DOUBLE ENVOI EST LE VRAI DANGER, ET IL EST TRAITE EN UNE SEULE REQUETE
 * =============================================================================================
 *
 * La passe tourne toutes les quinze minutes. Pendant la derniere journee d'une annonce, elle la
 * rencontre donc quatre-vingt-seize fois. Ecrit naivement — selectionner, envoyer, puis marquer
 * — un employeur recevrait le meme courriel quatre-vingt-seize fois, et deux instances de l'API
 * derriere le meme Postgres doubleraient encore le compte.
 *
 * LA SELECTION EST DONC L'ECRITURE. Un seul `UPDATE ... WHERE relance_envoyee_at IS NULL ...
 * RETURNING` reclame les annonces et les marque dans le meme mouvement : PostgreSQL verrouille
 * les lignes le temps de la requete, et la passe suivante ne voit plus rien a prendre. On
 * n'envoie qu'a ce que la requete a RENDU.
 *
 * ET SI L'ENVOI ECHOUE, ON REND LA LIGNE. Le marquage precede l'envoi — c'est l'ordre inverse
 * de l'intuition, et il est volontaire : il n'existe aucun moyen de marquer apres l'envoi sans
 * ouvrir la fenetre du double envoi. Le prix est qu'un courriel refuse laisse une annonce
 * marquee a tort ; on le paie en remettant `relance_envoyee_at` a NULL dans ce cas, ce qui la
 * replace naturellement dans la passe suivante.
 */

/** Vingt-quatre heures avant l'echeance, valeur du client. */
export const FENETRE_RELANCE_H = 24;

/** Toutes les quinze minutes : la fenetre fait vingt-quatre heures, la precision suffit. */
export const PERIODE_PASSE_MS = 15 * 60 * 1000;

export interface ResultatRelance {
  /** Faux quand SMTP_URL manque : rien n'a ete tente, et rien n'a ete marque. */
  configure: boolean;
  envoyes: number;
  echecs: number;
  /** Annonces dans la fenetre mais SANS adresse de courriel : impossible de prevenir. */
  sansAdresse: number;
}

interface LigneReclamee {
  id: string;
  title: string;
  company: string | null;
  email: string;
  duree: string;
  expiresAt: string;
}

/** Jours achetes, pour pouvoir ecrire << vos sept jours >> et non << votre periode >>. */
function joursDe(duree: string): number {
  return DUREES_EMPLOI[duree as keyof typeof DUREES_EMPLOI] ?? DUREES_EMPLOI.mois;
}

function dateLisible(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('fr-FR', {
    timeZone: 'Africa/Algiers',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Le message. EN FRANCAIS SEUL, et c'est une decision a confirmer : une version arabe demande
 * une formulation validee par le client, pas une traduction faite ici. La meme regle vaut
 * depuis le 7 novembre pour le tamazight et le derija — on n'ecrit pas une langue a sa place.
 */
function redigerRelance(ligne: LigneReclamee): { sujet: string; texte: string } {
  const jours = joursDe(ligne.duree);
  const enseigne = ligne.company ? ` (${ligne.company})` : '';
  return {
    sujet: `Votre annonce Winway se termine demain : ${ligne.title}`,
    texte: [
      'Bonjour,',
      '',
      `Votre annonce << ${ligne.title} >>${enseigne}, publiee sur Winway pour ${jours} jours,`,
      `arrive a son terme le ${dateLisible(ligne.expiresAt)} (heure d'Alger).`,
      '',
      "A cette date, elle cessera d'etre affichee aux conducteurs et disparaitra de",
      "l'application. Aucun prelevement n'est fait et aucune reconduction n'est automatique.",
      '',
      'SI VOUS SOUHAITEZ LA PROLONGER, il vous suffit de la republier depuis Winway et de nous',
      "signaler votre versement, comme lors du premier depot. L'annonce redevient visible des",
      "que le paiement est constate.",
      '',
      'Si vous avez trouve votre candidat, vous pouvez ignorer ce message : votre annonce',
      "s'arretera d'elle-meme.",
      '',
      'Merci de votre confiance,',
      "L'equipe Winway",
    ].join('\n'),
  };
}

/**
 * Une passe de relance. Ne leve jamais : une passe qui echoue ne doit pas arreter le serveur
 * ni empecher la suivante.
 */
export async function passerLesRelances(
  journal?: { info: (o: unknown, m?: string) => void; warn: (o: unknown, m?: string) => void },
): Promise<ResultatRelance> {
  const fenetre = `${FENETRE_RELANCE_H} hours`;

  /* COMBIEN D'ANNONCES ON NE PEUT PAS PREVENIR, FAUTE D'ADRESSE.
   *
   * Le courriel de contact est FACULTATIF depuis l'origine du module (migration 0006 : << le
   * telephone est obligatoire, les trois autres facultatifs >>). Une annonce sans adresse ne
   * peut donc pas etre relancee, et le silence serait trompeur : on compte ces cas et on les
   * remonte, pour que la decision de rendre l'adresse obligatoire a la saisie soit prise en
   * connaissance de cause et non par surprise. */
  const sansAdresse = ((
    (await db.execute(sql`
      SELECT count(*)::int AS n
      FROM job_offers
      WHERE status = 'active'
        AND relance_envoyee_at IS NULL
        AND expires_at IS NOT NULL
        AND expires_at > now()
        AND expires_at <= now() + ${fenetre}::interval
        AND (email IS NULL OR email = '')
    `)) as unknown as { n: number }[]
  )[0]?.n ?? 0);

  if (!courrielConfigure()) {
    /* RIEN N'EST MARQUE. Les annonces de la fenetre restent a NULL et seront relancees des que
     * la boite sera renseignee — en retard, mais pas perdues. Marquer ici les condamnerait au
     * silence definitif. */
    journal?.warn(
      { sansAdresse },
      'Relance des annonces : SMTP_URL absente, aucun courriel envoye et aucune annonce marquee.',
    );
    return { configure: false, envoyes: 0, echecs: 0, sansAdresse };
  }

  const lignes = (await db.execute(sql`
    UPDATE job_offers
    SET relance_envoyee_at = now()
    WHERE id IN (
      SELECT id FROM job_offers
      WHERE status = 'active'
        AND relance_envoyee_at IS NULL
        AND expires_at IS NOT NULL
        AND expires_at > now()
        AND expires_at <= now() + ${fenetre}::interval
        AND email IS NOT NULL AND email <> ''
      ORDER BY expires_at
      /* CENT PAR PASSE. La fenetre fait vingt-quatre heures et la passe revient toutes les
       * quinze minutes : ce qui depasse part au tour suivant, bien avant l'echeance. La borne
       * protege contre une passe qui tiendrait la connexion SMTP une heure. */
      LIMIT 100
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, title, company, email, duree, expires_at AS "expiresAt"
  `)) as unknown as LigneReclamee[];

  let envoyes = 0;
  let echecs = 0;

  for (const ligne of lignes) {
    const message = redigerRelance(ligne);
    try {
      await envoyerCourriel({ a: ligne.email, sujet: message.sujet, texte: message.texte });
      envoyes += 1;
    } catch (err) {
      echecs += 1;
      /* ON REND LA LIGNE : l'employeur n'a rien recu, il ne doit pas compter pour prevenu. */
      await db.execute(sql`
        UPDATE job_offers SET relance_envoyee_at = NULL WHERE id = ${ligne.id}
      `);
      journal?.warn(
        { annonce: ligne.id, err: err instanceof Error ? err.message : String(err) },
        'Relance : envoi refuse, annonce remise en attente.',
      );
    }
  }

  if (lignes.length > 0 || sansAdresse > 0) {
    journal?.info({ envoyes, echecs, sansAdresse }, 'Relance des annonces : passe terminee.');
  }
  return { configure: true, envoyes, echecs, sansAdresse };
}
