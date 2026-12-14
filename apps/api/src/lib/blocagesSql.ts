import { sql } from 'drizzle-orm';
import {
  JOURS_SANS_ISSUE,
  JOURS_TRAVAUX,
  OUI_POUR_DEBLOQUER,
  PREUVE_PASSAGE_M,
  PROBATION_HEURES,
  RAYON_TEMOIN_M,
} from '@win/shared';

/**
 * ================================================================================
 * LES FRAGMENTS SQL DES ROUTES BARREES — UNE SEULE DEFINITION POUR DEUX LECTEURS
 * ================================================================================
 *
 * CES FRAGMENTS VIENNENT DE routes/reports.ts, OU ILS ONT VECU JUSQU'AU 15 DECEMBRE. Ils n'ont
 * pas ete reecrits : ils sont deplaces, caractere pour caractere, commentaires compris. Ce
 * fichier n'ajoute rien a ce qu'ils faisaient — il change seulement QUI peut les lire.
 *
 * POURQUOI ILS SORTENT DE LA ROUTE QUI LES UTILISAIT. Jusqu'ici, un seul endroit demandait
 * << ce blocage est-il confirme, et est-il leve ? >> : la carte, par GET /reports/nearby. Le
 * calcul d'itineraire, lui, ne posait pas la question — c'est le telephone qui lui envoyait une
 * liste de points a eviter, tiree de ce qu'il avait charge autour de lui. Depuis le document
 * << Routes barrees et Valhalla >>, le serveur pose la question lui-meme, sur le TRACE.
 *
 * DEUX ECRITURES DE LA MEME REGLE FINIRAIENT PAR NE PLUS DIRE LA MEME CHOSE. C'est deja ecrit
 * dans ce depot, a propos de `noterConfirmation` : << La decision est prise en TypeScript [...]
 * et non dans une requete : c'est la meme fonction que celle dont depend l'exclusion des
 * itineraires cote application. >> Le meme raisonnement vaut ici, et plus fort encore : si la
 * carte et l'itineraire ne comptaient pas les temoins de la meme facon, le conducteur verrait
 * un symbole << route barree >> sur un trajet qui passe dessus, ou l'inverse — un detour sans
 * raison visible. Les deux defauts sont pires que celui qu'on repare.
 *
 * TOUTES LES OPERANDES SONT ALIASEES `r`. Les deux requetes nomment la table `reports r` ; un
 * fragment qui ecrirait `reports.kind` casserait l'autre. C'est la seule contrainte a respecter
 * en les reutilisant, et le verificateur la controle.
 */

/**
 * TEMOINS INDEPENDANTS D'UN BLOCAGE (point 12 du client, 28 octobre).
 *
 * Un signalement de route bloquee ne modifie aucun itineraire tant qu'un seul appareil
 * l'affirme ; il faut deux temoins independants pour que le segment soit exclu des calculs.
 * Cette colonne les compte, et elle en compte TROIS SORTES — c'est tout l'interet :
 *
 *   1. l'AUTEUR du signalement ;
 *   2. les appareils qui ont repondu << toujours la >> dessus. Le depot d'un signalement
 *      identique a moins de 40 m est deja enregistre comme un tel vote (voir POST /reports) :
 *      le deuxieme conducteur qui appuie sur << route bloquee >> au meme endroit compte donc
 *      ici sans rien de special ;
 *   3. les appareils qui ont signale un blocage a moins de RAYON_TEMOIN_M, dans un signalement
 *      SEPARE. Devant une barriere la file s'etire : deux conducteurs arretes a cent metres
 *      l'un de l'autre decrivent le meme blocage, mais au-dela des 40 m de fusion le serveur
 *      en fait deux signalements distincts. Sans ce troisieme terme, deux temoins bien reels
 *      resteraient chacun seul et le blocage ne serait jamais confirme.
 *
 * CHAQUE APPAREIL NE COMPTE QU'UNE FOIS, et c'est la seule chose qui rend le seuil serieux :
 * sans cela, un unique telephone qui signale puis confirme vaudrait deux temoins et pourrait
 * couper une nationale a lui seul. D'ou la soustraction en cascade — on compte l'auteur, puis
 * les confirmations qui ne sont PAS de lui, puis les signalements voisins dont l'auteur n'est
 * ni lui ni deja compte parmi les confirmations.
 *
 * `IS DISTINCT FROM` et non `<>` : `created_by` est effacee quand l'appareil est supprime
 * (ON DELETE SET NULL). Avec `<>`, une comparaison a NULL rend NULL, la ligne sort du compte,
 * et un temoin bien reel disparait du total.
 *
 * Rien que des sous-requetes correlees ordinaires, volontairement : la premiere version
 * reposait sur un UNION dans un FROM referencant la requete englobante — une construction dont
 * la validite depend de la version de PostgreSQL, et que je ne peux pas eprouver d'ici faute
 * d'acces a la base. Celle-ci est plus longue a lire et ne peut pas surprendre.
 *
 * Calculee pour les SEULS blocages. Les autres types valent 1 et n'ont rien a prouver : ni un
 * dos d'ane ni un radar ne modifie un itineraire.
 */
/**
 * LA PREUVE DES DIX METRES — point H du correctif v2, phase 1.
 *
 *   << Condition : chaque utilisateur a depasse le segment de 10 m (preuve qu'il l'a vecu). >>
 *
 * UNE MESURE ABSENTE N'EST PAS UNE PREUVE REFUSEE, et c'est la clef de cet ajout. `parcourus_m`
 * est nulle sur tout ce qui a ete depose avant cette version de l'application. Exiger la mesure
 * aurait desarme, le jour de la mise en ligne, TOUS les blocages deposes par des telephones pas
 * encore mis a jour — une regression invisible, et payee par l'utilisateur pour une mise a jour
 * qu'il n'a pas faite. Ce qu'on ecarte, c'est une mesure PRESENTE et insuffisante : le
 * signalement depose a l'arret, trois cents metres avant, par quelqu'un qui croit savoir.
 *
 * Le meme fragment sert aux trois termes du compte, ce qui est tout l'interet de le nommer :
 * un temoin est un temoin, qu'il ait appuye sur << route bloquee >>, confirme, ou signale a
 * cent metres de la.
 */
export const preuveVecueSql = (colonne: ReturnType<typeof sql.raw>) =>
  sql`(${colonne} IS NULL OR ${colonne} >= ${PREUVE_PASSAGE_M})`;

export const temoinsColumn = sql`
  CASE WHEN r.kind = 'block' THEN
    (CASE WHEN ${preuveVecueSql(sql.raw('r.parcourus_m'))} THEN 1 ELSE 0 END)
    + (SELECT count(DISTINCT v.device_id)::int
         FROM report_votes v
        WHERE v.report_id = r.id
          AND v.vote = 'confirm'
          AND v.device_id IS DISTINCT FROM r.created_by
          AND ${preuveVecueSql(sql.raw('v.parcourus_m'))})
    + (SELECT count(DISTINCT r2.created_by)::int
         FROM reports r2
        WHERE r2.id <> r.id
          AND r2.kind = 'block'
          AND r2.status = 'active'
          AND (r2.expires_at IS NULL OR r2.expires_at > now())
          AND ST_DWithin(r2.geom, r.geom, ${RAYON_TEMOIN_M})
          AND r2.created_by IS DISTINCT FROM r.created_by
          AND ${preuveVecueSql(sql.raw('r2.parcourus_m'))}
          AND NOT EXISTS (SELECT 1 FROM report_votes v2
                           WHERE v2.report_id = r.id
                             AND v2.vote = 'confirm'
                             AND v2.device_id = r2.created_by))
  ELSE 1 END
`;

/**
 * LE DELAI AVANT REOUVERTURE PROVISOIRE : sept jours pour des travaux, trente pour un chemin
 * sans issue. Les deux nombres viennent de `probation.ts`, interpoles ici : il n'y a donc PAS
 * deux verites, une en SQL et une en TypeScript, meme si la phrase est ecrite deux fois.
 *
 * ================================================================================
 * LE TRANSTYPAGE N'EST PAS UNE PRECAUTION DE STYLE : SANS LUI, LA CARTE EST VIDE
 * ================================================================================
 *
 * Cette ligne s'ecrivait sans `::double precision`, et elle a casse TOUT L'AFFICHAGE DES
 * SIGNALEMENTS pendant neuf jours. C'est le << les symboles n'apparaissent pas comme avant >>
 * du client, et voici la chaine complete, parce qu'elle est instructive.
 *
 * CE QUI SE PASSE. Une valeur interpolee dans un gabarit `sql` de drizzle n'est pas ecrite dans
 * la requete : elle part comme PARAMETRE, et PostgreSQL la recoit de type `unknown`. Pour un
 * operateur dont une seule operande est `unknown`, PostgreSQL suppose qu'elle a le type de
 * l'autre — il cherche donc ici `interval * interval`, qui n'existe pas, et refuse la requete
 * entiere avec le code 42883. Un `7` ecrit en clair aurait fonctionne ; le meme 7 passe en
 * parametre ne fonctionne pas. C'est la difference que je n'avais pas vue.
 *
 * CE QUE CELA A COUTE. `degageSql`, juste en dessous, est dans le WHERE de GET /reports/nearby —
 * la SEULE route par laquelle l'application charge les symboles. Elle repondait donc 500 a
 * chaque appel, pour tout le monde, partout. Le depot et les votes, eux, n'en dependent pas :
 * la base a continue de se remplir normalement (cinquante-et-un dos d'ane, vingt-trois trous,
 * deux radars) pendant que la carte restait vide. Une panne totale deguisee en absence de
 * donnees.
 *
 * ET POURQUOI ELLE A SURVECU A MA PROPRE VERIFICATION. J'ai interroge la route en direct et lu
 * le resultat avec un defaut a liste vide (`data.get('items', [])`). Le corps d'erreur ne porte
 * pas de champ `items` : j'ai donc lu << zero signalement >> dans un 500, dix fois de suite, et
 * conclu que la base etait vide. C'est pour cela que verifier-serveur-en-ligne.py exige
 * desormais le CODE HTTP avant de regarder le corps.
 *
 * `::double precision` et non `::int` : l'operateur existant est `double precision * interval`.
 * Un entier y arriverait par conversion implicite, mais autant nommer le type que l'operateur
 * demande — c'est precisement l'approximation qui a produit la panne.
 */
export const delaiSql = sql`
  ((CASE WHEN r.kind = 'works' THEN ${JOURS_TRAVAUX}::double precision
         ELSE ${JOURS_SANS_ISSUE}::double precision END) * interval '1 day')
`;

/** Les reponses << praticable >> recues DEPUIS la confirmation en cours (voir bloque_le). */
export const ouiSql = sql`
  (SELECT count(*)::int FROM report_praticable p
    WHERE p.report_id = r.id AND p.praticable AND p.created_at > r.bloque_le)
`;
export const totalSql = sql`
  (SELECT count(*)::int FROM report_praticable p
    WHERE p.report_id = r.id AND p.created_at > r.bloque_le)
`;

/**
 * CE BLOCAGE EST-IL DEFINITIVEMENT LEVE ? — point H du correctif v2, phase 2.
 *
 * Deux reponses << oui >>, ou quarante-huit heures de reouverture provisoire sans reponse. Le
 * reste de la phase 2 — bloque, probation — est decide par `phaseBlocage` en TypeScript, la ou
 * on peut l'eprouver ; ici on n'a besoin que de ce seul booleen, parce qu'un signalement leve
 * doit quitter la carte DES LA LECTURE, sans attendre qu'un conducteur passe par la.
 *
 * C'EST CE QUI REMPLACE LA TACHE PLANIFIEE du document (`scheduleUnlockCheck`). Un serveur qui
 * reveille un minuteur sept jours plus tard oublie tout ce qui s'est passe pendant un
 * redemarrage ; une date en base, relue a chaque requete, n'oublie rien.
 */
export const degageSql = sql`
  (r.bloque_le IS NOT NULL
   AND (${ouiSql} >= ${OUI_POUR_DEBLOQUER}::int
        OR now() >= r.bloque_le + ${delaiSql}
                  + (${PROBATION_HEURES}::double precision * interval '1 hour')))
`;

