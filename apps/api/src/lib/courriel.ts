import { createTransport, type Transporter } from 'nodemailer';
import { env } from '../env.js';

/**
 * ENVOI DE COURRIEL — premier de l'application, introduit le 11 decembre pour la relance des
 * annonces d'emploi.
 *
 * << 24 heures avant le 7e jour, il va envoyer un email vers le client pour lui informer que
 *    son annonce sera supprimee de l'application. Et c'est a lui de renouveler. >>
 *
 * POURQUOI LE COURRIEL ET NON LE SMS. Les deux avaient ete proposes. Le SMS en Algerie demande
 * un contrat payant avec un operateur ou un agregateur, une declaration de l'expediteur, et un
 * cout par message : ce n'est pas une ligne de code, c'est un abonnement. Le courriel part d'un
 * compte qui existe deja. Le client a tranche pour le courriel le 11 decembre.
 *
 * ---------------------------------------------------------------------------------------------
 * CE MODULE NE CONTIENT AUCUN IDENTIFIANT, et c'est une contrainte du depot, pas une precaution
 * de style : ce depot est PUBLIC. Tout passe par SMTP_URL, lue dans l'environnement du
 * conteneur, au meme titre que DATABASE_URL.
 *
 * SANS CONFIGURATION, L'API DEMARRE QUAND MEME. C'est deliberé et c'est le point delicat de ce
 * fichier. Rendre SMTP_URL obligatoire aurait empeche le serveur de demarrer le jour de la
 * livraison, avant que la boite ne soit creee — et aurait donc fait tomber la carte, la
 * navigation et les signalements pour une fonction de relance. `courrielConfigure()` permet a
 * l'appelant de constater l'absence et de ne RIEN marquer comme envoye (voir
 * relanceAnnonces.ts) : les annonces concernees attendent, elles ne sont pas perdues.
 * ------------------------------------------------------------------------------------------- */

/** Vrai quand la boite d'envoi est renseignee. Faux : la relance ne part pas, et le dit. */
export function courrielConfigure(): boolean {
  return Boolean(env.SMTP_URL && env.MAIL_FROM);
}

/* LE TRANSPORT EST CREE UNE SEULE FOIS, PARESSEUSEMENT.
 *
 * Un transport par envoi rouvrirait une connexion TLS a chaque courriel. Sur une passe qui en
 * expedie trente d'affilee, c'est trente poignees de main pour trente messages — et plusieurs
 * serveurs SMTP comptent cela comme un comportement d'envoi en masse et ferment la porte.
 * `pool: true` garde la connexion ouverte entre deux messages de la meme passe. */
let transport: Transporter | null = null;

/**
 * L'URL EST DEPLIEE EN OPTIONS PLUTOT QUE PASSEE TELLE QUELLE, et ce n'est pas une contrainte
 * de typage : `createTransport(url)` n'accepte aucune option a cote, et les options qui
 * suivent — la connexion gardee ouverte, le debit d'un message par seconde — sont justement
 * celles qui evitent de se faire fermer la porte par la boite d'envoi.
 *
 * `smtps://` veut dire TLS des la connexion (port 465) ; `smtp://` veut dire liaison en clair
 * puis passage en TLS par STARTTLS (port 587). Les deux formes sont admises parce que les
 * hebergeurs algeriens et francais ne proposent pas le meme.
 */
function optionsDepuisUrl(brut: string) {
  const u = new URL(brut);
  const securise = u.protocol === 'smtps:';
  return {
    host: u.hostname,
    port: Number(u.port) || (securise ? 465 : 587),
    secure: securise,
    auth: u.username
      ? { user: decodeURIComponent(u.username), pass: decodeURIComponent(u.password) }
      : undefined,
  };
}

function obtenirTransport(): Transporter {
  if (!transport) {
    transport = createTransport({
      ...optionsDepuisUrl(env.SMTP_URL!),
      pool: true,
      maxConnections: 1,
      /* UN MESSAGE PAR SECONDE AU PLUS. Les boites mutualisees (OVH, Gmail) limitent le debit
       * et repondent par un refus temporaire au-dela. Un refus temporaire remettrait l'annonce
       * en attente de relance, donc la ferait reessayer au tour suivant : la relance finirait
       * par partir, mais avec un tour de retard par message. Mieux vaut ralentir ici. */
      rateDelta: 1000,
      rateLimit: 1,
    });
  }
  return transport;
}

export interface Courriel {
  a: string;
  sujet: string;
  texte: string;
}

/**
 * Expedie un courriel. LEVE une exception si l'envoi echoue — l'appelant doit pouvoir
 * distinguer un envoi reussi d'un envoi manque, sans quoi il marquerait comme prevenu un
 * employeur qui n'a rien recu.
 */
export async function envoyerCourriel(message: Courriel): Promise<void> {
  if (!courrielConfigure()) {
    throw new Error('SMTP_URL et MAIL_FROM ne sont pas configures : aucun courriel ne peut partir.');
  }
  await obtenirTransport().sendMail({
    from: env.MAIL_FROM,
    to: message.a,
    /* REPONDRE-A SEPAREE DE L'EXPEDITEUR. L'expediteur doit appartenir au domaine de la boite
     * d'envoi, sinon les filtres anti-usurpation classent le message en indesirable. L'adresse
     * a laquelle l'employeur ecrira pour renouveler, elle, est celle de l'exploitant. */
    replyTo: env.MAIL_REPONDRE_A || env.MAIL_FROM,
    subject: message.sujet,
    text: message.texte,
  });
}

/** Referme le transport. Utile a l'arret du serveur et dans les scripts ponctuels. */
export async function fermerCourriel(): Promise<void> {
  transport?.close();
  transport = null;
}
