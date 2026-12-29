// ---------------------------------------------------------------------------
// FICHIER RECOPIE - NE PAS MODIFIER ICI.
// La source est packages/shared/src/. Recopie par build-apk.ps1.
// ---------------------------------------------------------------------------
/**
 * ROUTES BARREES : BLOCAGE AUTOMATIQUE, ET LEVEE PAR UN TEMOIN QUI PASSE.
 *
 * ================================================================================
 * LA REGLE TRANCHEE LE 14 DECEMBRE, PAR LUI, ET MOT POUR MOT
 * ================================================================================
 *
 *   « La route sera fermée à chaque fois quand quelqu'un essaie de passer par là. On va
 *   afficher une alerte pour confirmer est-ce que cette rue est toujours fermée ou elle est
 *   ouverte. Donc à partir de l'utilisateur qui veut mentionner qu'il est ouvert, là on va la
 *   mettre à jour comme quoi il est ouvert. »
 *
 * TROIS CHOSES, ET ELLES REMPLACENT LA PHASE 2 DU POINT H :
 *
 *   1. LA ROUTE RESTE FERMEE. Pas de reouverture au bout de sept ou trente jours, pas de levee
 *      automatique au bout de quarante-huit heures. Elle reste exclue des itineraires tant que
 *      personne n'est venu dire le contraire.
 *   2. ON DEMANDE A QUI PASSE, DES LE PREMIER JOUR. L'alerte n'attend plus un delai : tout
 *      conducteur qui arrive a moins de soixante metres recoit la question, une fois.
 *   3. UNE SEULE REPONSE << ELLE EST OUVERTE >> LA ROUVRE, pour tout le monde, tout de suite.
 *
 * ================================================================================
 * POURQUOI LE TEMPS DISPARAIT DE CE FICHIER
 * ================================================================================
 *
 * LE POINT H DU 22 NOVEMBRE DISAIT L'INVERSE : « Apres 7 jours (travaux) ou 30 jours (chemin
 * sans issue) -> segment provisoirement rouvert. [...] Pas de reponse apres 48 h -> debloque
 * automatiquement. » Cette mecanique avait une consequence qu'il a vue sur le terrain : une
 * route reellement barree, et que personne n'emprunte parce qu'elle est barree, ne recevait
 * aucune reponse — donc elle etait rouverte au bout de trente jours plus quarante-huit heures,
 * par le silence, et disparaissait de la carte. En Algerie, dit-il, « des fois ça reste pendant
 * des années ». Le silence etait lu comme << c'est degage >> alors qu'il voulait dire
 * << personne n'est passe >>.
 *
 * LE SILENCE NE DECIDE PLUS RIEN. C'est tout le changement. Il faut un conducteur, sur place,
 * pour qu'un blocage tombe.
 *
 * CE QUI DISPARAIT AVEC LUI : JOURS_TRAVAUX, JOURS_SANS_ISSUE, PROBATION_HEURES,
 * `joursReouverture`, `debutProbation`, l'etat `probation` et le plafond de deux questions par
 * evenement. Ces constantes ne sont pas gardees << au cas ou >> : une constante que plus
 * personne ne lit ferait croire au prochain lecteur que la levee a l'ancienneté existe encore.
 *
 * CE QUI RESTE INTACT : la phase 1 entiere — deux temoins independants, la preuve des dix
 * metres, le recalcul pour tous — et la regle << une seule question par appareil et par
 * signalement, jamais de relance >>, qui est dans son document du 22 novembre et qui reste
 * vraie.
 *
 * CE FICHIER NE SAIT RIEN DE REACT NI DE POSTGRES : c'est ce qui permet de rejouer la regle
 * dans un terminal, et c'est la lecon du 18 novembre — une regle ecrite dans une requete SQL ne
 * peut pas etre eprouvee avant la mise en ligne.
 */

import { TEMOINS_BLOCAGE } from './constants';

/**
 * Reponses << elle est ouverte >> qui rouvrent le segment.
 *
 * DEUX DEPUIS LE 29 DECEMBRE — document << Recalcul fiable >> : << Permanent jusqu'a levee (2
 * utilisateurs repondent "Non, plus la") >>. Fermer et rouvrir demandent donc le meme nombre.
 * Ce qui suit raconte la regle d'avant, et pourquoi elle valait un :
 *
 * UNE SEULE, tranche le 14 decembre : « à partir de l'utilisateur qui veut mentionner qu'il est
 * ouvert, là on va la mettre à jour comme quoi il est ouvert ». C'est le meme chiffre que le
 * vote << a disparu >> (VOTES_DEGAGEMENT), et la meme logique : fermer demande deux temoins,
 * rouvrir en demande un.
 *
 * L'ASYMETRIE EST VOULUE ET ELLE A UN COUT, qu'il faut nommer : le lendemain du jour ou deux
 * temoins ont ferme une route, un seul conducteur qui passe a soixante metres peut la rouvrir
 * d'une touche. Le garde-fou n'est pas le nombre, c'est la PRESENCE — seul quelqu'un qui est
 * la, maintenant, voit l'alerte.
 */
export const OUI_POUR_DEBLOQUER = 2;

/**
 * Metres a depasser au-dela du point pour que le signalement compte comme VECU.
 *
 * Dix, du document du 22 novembre : << chaque utilisateur a depasse le segment de 10 m (preuve
 * qu'il l'a vecu) >>. C'est le meme ordre de grandeur que MANOEUVRE_RATEE_M, et pour une raison
 * voisine : dix metres de route parcourus ne s'expliquent pas par l'imprecision du GPS, alors
 * que dix metres d'ecart lateral, si.
 *
 * CE QUE CELA ECARTE : le signalement depose depuis un fauteuil, ou depuis la voiture arretee
 * trois cents metres avant, par quelqu'un qui croit savoir. Ce que cela n'ecarte pas : le
 * mensonge d'un conducteur qui a reellement roule la. Rien ne l'ecarte, et c'est pour cela que
 * le seuil des deux temoins reste a la fermeture.
 */
export const PREUVE_PASSAGE_M = 10;

/**
 * Rayon, en metres, dans lequel on considere qu'un conducteur ESSAIE DE PASSER PAR LA.
 *
 * Soixante metres : assez pour attraper un conducteur qui passe a vitesse normale entre deux
 * mesures GPS (a 50 km/h, une seconde fait quatorze metres), assez peu pour ne pas interroger
 * celui qui roule sur la route parallele. En dessous de quarante, un passage a 90 km/h pourrait
 * ne jamais produire une seule mesure a l'interieur du cercle.
 *
 * C'EST LE SEUL GARDE-FOU QUI RESTE A LA REOUVERTURE, depuis qu'une seule reponse suffit : on
 * ne demande pas a quelqu'un de loin si la route est ouverte, parce qu'il ne peut pas le voir.
 */
export const RAYON_QUESTION_M = 60;

/**
 * Les deux etats d'un blocage confirme.
 *
 *   `bloque` — exclu des itineraires. C'est l'etat normal, et il dure.
 *   `degage` — rouvert par un temoin : le signalement quitte la carte.
 *
 * IL Y EN AVAIT TROIS JUSQU'AU 14 DECEMBRE. `probation` — << provisoirement rouvert >> — a
 * disparu avec la levee a l'ancienneté : plus rien ne rouvre une route sans qu'un conducteur
 * l'ait dit.
 */
export type PhaseBlocage = 'bloque' | 'degage';

/** Date souple : l'API rend des chaines, les tests manipulent des Date. */
export type DateSouple = Date | string | number | null | undefined;

function enDate(valeur: DateSouple): Date | null {
  if (valeur == null) return null;
  const d = valeur instanceof Date ? valeur : new Date(valeur);
  return Number.isFinite(d.getTime()) ? d : null;
}

/**
 * OU EN EST UN BLOCAGE CONFIRME ?
 *
 * `bloqueLe` est l'instant ou le deuxieme temoin l'a confirme — et, apres une reponse
 * << toujours fermee >>, celui ou le compte est REPARTI. C'est ainsi que << 1 x Non -> re-bloque
 * >> s'ecrit : non pas par un compteur de refus, mais en remettant la date de depart a l'instant
 * du refus, ce qui remet a zero le nombre de << oui >> posterieurs a cette date.
 *
 * `oui` est le nombre de reponses << elle est ouverte >> recues DEPUIS cette date (c'est la
 * requete qui s'en charge : les reponses anterieures appartiennent au cycle precedent).
 *
 * `bloqueLe` absent veut dire << pas encore confirme >> : on repond `bloque`, qui est l'etat
 * qu'avait ce signalement avant le point H. Il n'est de toute facon pas exclu des itineraires
 * tant que ses deux temoins ne sont pas la.
 *
 * CETTE FONCTION NE REGARDE PLUS L'HEURE QU'IL EST, et c'est la le changement du 14 decembre.
 * Elle ne prend donc plus ni `kind` ni `maintenant` : les retirer de la signature n'est pas du
 * rangement, c'est ce qui a oblige le compilateur a me montrer les six endroits qui croyaient
 * encore qu'un blocage s'eteint tout seul.
 */
export function phaseBlocage(args: { bloqueLe: DateSouple; oui: number }): PhaseBlocage {
  if (!enDate(args.bloqueLe)) return 'bloque';
  return args.oui >= OUI_POUR_DEBLOQUER ? 'degage' : 'bloque';
}

/**
 * CE SIGNALEMENT SORT-IL LES ITINERAIRES DE SON SEGMENT ?
 *
 * Tant qu'il est `bloque`, oui — et c'est desormais pour toute sa duree de vie, puisque plus
 * aucun delai ne le fait passer dans un autre etat. << La route sera fermée à chaque fois quand
 * quelqu'un essaie de passer par là. >>
 */
export function exclutLesItineraires(phase: PhaseBlocage): boolean {
  return phase === 'bloque';
}

/**
 * FAUT-IL POSER LA QUESTION A CE CONDUCTEUR, MAINTENANT ?
 *
 * Trois conditions :
 *
 *   - le segment est bloque (il n'y a plus de delai a attendre : << à chaque fois quand
 *     quelqu'un essaie de passer par là >>) ;
 *   - cet appareil n'a jamais repondu sur ce signalement (<< maximum 1 question par utilisateur
 *     par evenement — jamais de relance >>, 22 novembre). L'appareil le sait localement, et le
 *     serveur le sait aussi par son index unique : les deux, parce que le premier evite
 *     d'afficher et le second evite de compter ;
 *   - le conducteur ESSAIE DE PASSER PAR LA, c'est-a-dire qu'il en est a moins de soixante
 *     metres. Quelqu'un qui est a neuf kilometres ne peut pas voir si la rue est ouverte.
 *
 * LE PLAFOND DE DEUX QUESTIONS PAR EVENEMENT A DISPARU, et c'est voulu : << les 2 prochains
 * utilisateurs >> du 22 novembre contredit << à chaque fois quand quelqu'un essaie de passer >>.
 * Si les deux premiers conducteurs interroges ne repondent pas, le troisieme doit pouvoir
 * repondre — sans quoi la route serait fermee pour toujours par deux silences.
 */
export function doitPoserLaQuestion(args: {
  phase: PhaseBlocage;
  dejaRepondu: boolean;
  distanceM: number | null | undefined;
}): boolean {
  if (args.phase !== 'bloque') return false;
  if (args.dejaRepondu) return false;
  return typeof args.distanceM === 'number' && args.distanceM <= RAYON_QUESTION_M;
}

/**
 * LE SIGNALEMENT A-T-IL ETE VECU ? << Preuve qu'il l'a vecu >>, dit le document.
 *
 * `metresParcourus` est la distance que l'appareil a reellement parcourue juste avant le
 * signalement, mesuree sur ses propres positions GPS. Dix metres suffisent — on ne demande pas
 * au conducteur d'avoir fait le tour du quartier, mais d'avoir ROULE la.
 *
 * L'ABSENCE DE MESURE N'EST PAS UN REFUS, et c'est volontaire : une application plus ancienne
 * que le serveur n'envoie pas ce chiffre, et punir ses signalements reviendrait a desarmer les
 * blocages de tous les telephones qui n'ont pas encore ete mis a jour. Ce qui est ecarte, c'est
 * une mesure PRESENTE et INSUFFISANTE — le signalement depose a l'arret, loin de la route.
 */
export function preuveVecue(metresParcourus: number | null | undefined): boolean {
  if (typeof metresParcourus !== 'number' || !Number.isFinite(metresParcourus)) return true;
  return metresParcourus >= PREUVE_PASSAGE_M;
}

/**
 * CE BLOCAGE EST-IL EN VIGUEUR ? La seule question que pose le calcul d'itineraire.
 *
 * UNE FOIS CONFIRME, IL LE RESTE. Jusqu'au 29 decembre on recomptait les temoins a chaque calcul :
 * qu'un des deux appareils soit efface, ou que son signalement voisin soit retire, et une route
 * confirmee cessait d'etre evitee sans que personne ait dit qu'elle etait rouverte. C'est arrive a
 * la Rue du Stade, confirmee le 19 novembre et comptee << un temoin >> depuis. `bloqueLe` est
 * l'instant de la confirmation : il suffit.
 */
export function blocageEnVigueur(b: {
  temoins: number | null | undefined;
  bloqueLe?: DateSouple;
  oui?: number | null;
}): boolean {
  const confirme = enDate(b.bloqueLe) !== null || (b.temoins ?? 1) >= TEMOINS_BLOCAGE;
  return confirme && exclutLesItineraires(phaseBlocage({ bloqueLe: b.bloqueLe, oui: b.oui ?? 0 }));
}
