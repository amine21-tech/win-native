/**
 * Eprouve les regles de la ROUTE BLOQUEE (point 12 du client, 28 octobre).
 *
 * POURQUOI CE SCRIPT. Ces regles decident de DETOURNER un conducteur, parfois de vingt
 * kilometres. Se tromper dans un sens coupe une nationale ouverte pour tout le monde ; se
 * tromper dans l'autre renvoie le conducteur droit dans la barriere qu'un autre vient de
 * signaler. Aucun des deux ne se voit en relisant le code, et le second ne se voit meme pas en
 * roulant — il faut une route reellement barree.
 *
 * Trois choses sont verifiees ici :
 *   - le SEUIL DE CONFIRMATION : un temoin laisse en attente, deux confirment ;
 *   - le SEUIL DE DEGAGEMENT : deux votes pour un blocage, trois pour les autres permanents ;
 *   - la DUREE : un blocage n'expire plus, contrairement a tous les autres temporaires.
 *
 * Le comptage des temoins, lui, se fait en SQL et ne peut pas etre eprouve sans base : il est
 * decrit en detail au-dessus de `temoinsColumn` dans apps/api/src/routes/reports.ts.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-blocage.ts
 */
import {
  ABSENT_VOTE_THRESHOLD,
  blocageConfirme,
  bloqueLaRoute,
  PERMANENT_KINDS,
  REPORT_KINDS,
  seuilDegagement,
  TEMOINS_BLOCAGE,
  TEMPORARY_TTL_MINUTES,
  VOTES_DEGAGEMENT,
  type ReportKind,
} from '../src/shared/constants';
import { blocageEnVigueur } from '../src/shared/probation';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  — ${detail}` : ''}`);
  if (!ok) fautes++;
}

console.log('\nSEUIL DE CONFIRMATION — un temoin ne detourne personne');
verifier('aucun temoin connu (vieille application) : EN ATTENTE', !blocageConfirme(undefined));
verifier('temoins inconnus (null) : EN ATTENTE', !blocageConfirme(null));
verifier('1 temoin : EN ATTENTE, le trajet n\'est pas modifie', !blocageConfirme(1));
verifier('2 temoins : CONFIRME, le segment sort des calculs', blocageConfirme(2));
verifier('3 temoins : CONFIRME', blocageConfirme(3));
verifier(
  `le seuil annonce au client est bien de ${TEMOINS_BLOCAGE}`,
  TEMOINS_BLOCAGE === 2,
  `${TEMOINS_BLOCAGE}`,
);

/* LA RUE DU STADE, 29 decembre : confirmee le 19 novembre, un des deux appareils efface depuis. */
const HIER = '2026-11-19 12:08:55+00';
verifier('CONFIRME UN JOUR, CONFIRME JUSQU A LA LEVEE, meme si un temoin disparait', blocageEnVigueur({ temoins: 1, bloqueLe: HIER, oui: 0 }));
verifier('un seul temoin, jamais confirme : en attente', !blocageEnVigueur({ temoins: 1, bloqueLe: null }) && !blocageEnVigueur({ temoins: null }));
verifier('deux temoins, confirmation pas encore notee : en vigueur', blocageEnVigueur({ temoins: 2, bloqueLe: null }));
verifier('rouvert par deux personnes : il ne bloque plus', !blocageEnVigueur({ temoins: 3, bloqueLe: HIER, oui: 2 }) && blocageEnVigueur({ temoins: 3, bloqueLe: HIER, oui: 1 }));

console.log('\nSEUIL DE DEGAGEMENT — une route rendue doit redevenir utilisable vite');
verifier(
  'route bloquee : deux votes « plus la »',
  seuilDegagement('block') === 2,
  `${seuilDegagement('block')}`,
);
/* DEUX POUR FERMER, DEUX POUR ROUVRIR depuis le 29 decembre — document << Recalcul fiable >>. Du
 * 14 au 29, une seule reponse suffisait pour rouvrir. */
verifier(
  'bloquer demande deux temoins, degager aussi',
  TEMOINS_BLOCAGE === 2 && seuilDegagement('block') === 2,
  `${TEMOINS_BLOCAGE} pour fermer, ${seuilDegagement('block')} pour rouvrir`,
);
/* << DEUX VOTES "DISPARU" DE 2 UTILISATEURS DIFFERENTS -> SYMBOLE RETIRE DE LA CARTE POUR
 * TOUS >>, ET POUR TOUS LES TYPES — point J du correctif v2 : << Cette correction s'applique a
 * TOUS les symboles et signalisations de la carte : Radar, Accident, Obstacle, Travaux, Animal,
 * Danger, Embouteillage, Controle, tout autre symbole. >>
 *
 * ON BALAIE LES QUATORZE TYPES plutot que d'en citer trois : la regle est universelle, et un
 * type oublie serait exactement le defaut que le client a rapporte — un symbole qui ne disparait
 * pas quand deux personnes disent qu'il n'est plus la. */
const seuilsAutres = REPORT_KINDS.filter((k) => k !== 'block' && seuilDegagement(k) !== 1);
verifier(
  'les quatorze types s effacent sur UN SEUL vote, sans exception',
  seuilsAutres.length === 0,
  seuilsAutres.length === 0
    ? `${REPORT_KINDS.length} types eprouves`
    : seuilsAutres.map((k) => `${k} -> ${seuilDegagement(k)}`).join(', '),
);
/* LE CHIFFRE EST ECRIT EN TOUTES LETTRES, et non lu depuis la constante qu'il juge : une
 * regle qui se compare a elle-meme suit docilement la valeur qu'elle devrait surveiller.
 * Le 1 vient du document de decembre et de la decision du 14, pas de constants.ts. */
verifier(
  'et le seuil general vaut bien UN',
  ABSENT_VOTE_THRESHOLD === 1,
  'trois jusqu au correctif v2, deux jusqu au 14 decembre, un depuis la decision du client',
);
verifier(
  'rouvrir n\'est jamais plus dur que fermer',
  seuilDegagement('block') <= TEMOINS_BLOCAGE,
  'il est plus grave de laisser fermee une route ouverte que l\'inverse',
);
/* CHAQUE TYPE DOIT RENDRE UN SEUIL UTILISABLE. Le plancher etait DEUX ; il est UN depuis la
 * decision du 14 decembre, et il ne peut pas descendre plus bas : a zero — ou pire, en
 * negatif — un symbole disparaitrait SANS QU'AUCUN UTILISATEUR N'AIT RIEN DEMANDE, des sa
 * creation. Ce n'est plus un seuil abaisse, c'est une carte qui s'efface toute seule.
 *
 * LE SEUIL DOIT AUSSI ETRE ENTIER : un 1.5 ne serait jamais atteint par un compteur de votes
 * qui avance d'un en un, et le symbole deviendrait indestructible — l'exact oppose de ce que
 * le client vient de demander. */
for (const kind of REPORT_KINDS) {
  const seuil = seuilDegagement(kind as ReportKind);
  if (Number.isInteger(seuil) && seuil >= 1) continue;
  verifier(`« ${kind} » a un seuil de degagement utilisable`, false, `${seuil}`);
}

console.log('\nDUREE DE VIE — « indeterminee, jusqu\'a confirmation de degagement »');
verifier('la route bloquee est un signalement PERMANENT', PERMANENT_KINDS.includes('block'));
verifier(
  'elle n\'a plus aucune echeance',
  TEMPORARY_TTL_MINUTES.block === 0,
  `${TEMPORARY_TTL_MINUTES.block} minute(s)`,
);
/* Le piege exact qui existait avant : un type declare permanent mais avec une duree de vie non
 * nulle recevait quand meme une echeance au depot, et s'effacait tout seul. Les deux tables
 * doivent se repondre, pour TOUS les types. */
for (const kind of PERMANENT_KINDS) {
  const ttl = TEMPORARY_TTL_MINUTES[kind];
  if (ttl === 0) continue;
  verifier(`« ${kind} » est permanent mais porte une duree de ${ttl} min`, false);
}
for (const kind of REPORT_KINDS) {
  const permanent = PERMANENT_KINDS.includes(kind as ReportKind);
  const ttl = TEMPORARY_TTL_MINUTES[kind as ReportKind];
  if (!permanent && ttl === 0) {
    verifier(`« ${kind} » n'est pas permanent mais n'expire jamais`, false);
  }
}

/* L'inondation reste volontairement a l'ecart du seuil de confirmation : le client ne parle
 * que de la route bloquee, personne ne signale une inondation par erreur, et s'y engager ne se
 * repare pas. Ce test est la pour que le choix soit DELIBERE et non oublie. */
console.log('\nL\'INONDATION N\'EST PAS SOUMISE AU SEUIL');
verifier(
  'elle reste temporaire, et donc hors du mecanisme de temoins',
  !PERMANENT_KINDS.includes('flood') && TEMPORARY_TTL_MINUTES.flood > 0,
  `${TEMPORARY_TTL_MINUTES.flood} minutes`,
);

/* QUELS TYPES FONT SORTIR UN TRONCON DES CALCULS — document du 14 novembre, correction 3.
 *
 * Son enum SignalType separe explicitement deux groupes : << types declenchant recalcul
 * proactif (blocage de route) >> — BARRAGE, ROUTE_BARREE, CHEMIN_SANS_ISSUE — et << types
 * informatifs seulement >> pour les dix autres. Le barrage manquait chez nous.
 *
 * POURQUOI CE CONTROLE PLUTOT QU'UNE RELECTURE. La liste sert a DEUX endroits d'index.tsx :
 * les points a eviter transmis a Valhalla, et la surveillance qui declenche le recalcul. Tant
 * qu'elle etait ecrite en toutes lettres (`r.kind === 'block'`) aux deux endroits, ils
 * pouvaient diverger sans que rien ne le dise — et un trajet aurait contourne un barrage sans
 * jamais etre recalcule, ou l'inverse. */
console.log('\nCE QUI BLOQUE LA ROUTE, ET CE QUI INFORME SEULEMENT');
verifier('la route barree bloque', bloqueLaRoute('block'));
verifier('le barrage aussi, depuis le 14 novembre', bloqueLaRoute('police'));
const informatifs = REPORT_KINDS.filter((k) => !bloqueLaRoute(k as ReportKind));
verifier(
  'et rien d autre',
  informatifs.length === REPORT_KINDS.length - 2,
  `${informatifs.length} types informatifs sur ${REPORT_KINDS.length}`,
);
/* LES DEUX AUTRES FORCES NE BLOQUENT PAS, et ce n'est pas une incoherence. Gendarmerie et
 * armee ne sont plus creables depuis le 9 novembre (<< un barrage, ca reste un barrage >>) :
 * les signalements qui portent encore ces types sont d'anciennes donnees, et les laisser
 * detourner un trajet aujourd'hui reviendrait a faire modifier des itineraires actuels par des
 * saisies que plus personne ne peut confirmer ni dementir. */
verifier(
  'gendarmerie et armee, qui ne sont plus creables, ne detournent rien',
  !bloqueLaRoute('gendarmerie') && !bloqueLaRoute('armee'),
  'anciennes donnees : affichees sur la carte, sans effet sur le calcul',
);
/* L'ACCIDENT BLOQUE POURTANT LA ROUTE, lui aussi. Le document le range malgre tout parmi les
 * informatifs, et il a raison : un accident se degage, souvent en minutes, et la chaussee
 * reste franchissable sur un cote. Detourner tout le monde couterait plus que d'attendre. */
verifier(
  "l'accident informe sans detourner",
  !bloqueLaRoute('crash'),
  'il se degage en minutes et laisse presque toujours un passage',
);

console.log(
  fautes === 0
    ? '\nLes regles de la route bloquee se tiennent.\n'
    : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
