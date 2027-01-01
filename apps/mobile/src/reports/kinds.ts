import type { ReportKind } from '../shared';

/**
 * Ordre et emoji du menu de signalement, repris de la grille `.am-grid` en
 * v83 (jam, crash, block, police, flood, fire, bump, object, radar, pothole).
 * Aucun equivalent emoji exact n'existe pour radar/dos d'ane/trou (des icones
 * dessinees a la main en v83) : choix les plus lisibles au premier coup d'oeil.
 */
/* Les trois forces n'occupent qu'UNE case du menu.
 *
 * J'avais d'abord donne une case a chacune : trois pastilles cote a cote, un seul appui pour
 * signaler. Le client a tranche autrement, et sa maquette a raison sur un point que je n'avais
 * pas vu — trois cases sur onze, pour une seule realite, deseequilibrent la grille entiere : le
 * barrage occupait un quart du menu, l'accident un onzieme.
 *
 * Une case, trois ecussons a l'interieur, et le choix de la force se fait DANS la case. Le
 * modele de donnees, lui, ne change pas : trois types distincts en base, chacun avec sa
 * couleur sur la carte. */
/**
 * LE MENU SE RANGE EN TROIS SECTIONS — maquette du 13 novembre.
 *
 * CE QUE LES SECTIONS APPORTENT A UNE GRILLE DE DOUZE CASES. Douze cartes d'affilee se lisent
 * en les parcourant toutes : au volant, on cherche << accident >> en passant devant le radar,
 * le trou et l'inondation. Trois titres coupent cette lecture en trois listes de deux a sept,
 * et la question qu'on se pose en signalant — est-ce la circulation, la route, ou autour ? —
 * trouve sa reponse avant qu'on ait lu une seule case.
 *
 * LES DOUZE TYPES SONT TOUS GARDES. La maquette n'en montre que sept ; decision prise avec
 * arsanne le 13 novembre : on prend ses sections, pas sa selection. Retirer le radar, le dos
 * d'ane, le trou, l'inondation et l'incendie reviendrait a rendre insignalables des choses que
 * des conducteurs signalent deja, et dont la base est pleine.
 *
 * L'ORDRE DE SA MAQUETTE EST RESPECTE LA OU ELLE SE PRONONCE — Bouchon puis Accident, Barrage
 * puis Travaux puis Route barree puis Objet. Nos cinq types supplementaires viennent apres,
 * dans la section ou ils ont leur place.
 */
export type SectionMenu = { cle: string; types: ReportKind[] };

/**
 * ================================================================================
 * TROIS, SIX, TROIS — ET QUATRE RANGEES PLEINES. CORRECTIF AADOU, CORRECTION 2
 * ================================================================================
 *
 *   << APRES : 3 colonnes × 4 lignes = 12 tuiles completes visibles sans aucun scroll.
 *      CIRCULATION : Bouchon · Accident · Barrage
 *      ROUTE : Travaux · Route barree · Objet · Dos d'ane · Trou route · Radar
 *      ENVIRONNEMENT : Incendie · Dechets · Inondation >>
 *
 * CE SONT LES MEMES DOUZE TYPES, DANS UN AUTRE RANGEMENT. Rien n'est ajoute, rien n'est
 * retire : sa maquette liste exactement les douze qui existent, dans l'ordre qui est deja le
 * leur. Deux cartes seulement changent de section — le Barrage monte dans CIRCULATION,
 * l'Incendie descend dans ENVIRONNEMENT — et les quatre autres sections gardent leur suite au
 * mot pres.
 *
 * CE DEPLACEMENT VAUT UNE RANGEE ENTIERE, ET C'EST TOUT L'OBJET DE SA CORRECTION. A trois
 * colonnes, 2 / 8 / 2 donne 1 + 3 + 1 = CINQ rangees, dont trois incompletes. 3 / 6 / 3 donne
 * 1 + 2 + 1 = QUATRE rangees, toutes pleines. Une rangee de moins, aucun blanc, et c'est cette
 * rangee qui finit de faire entrer le panneau dans un ecran de six pouces — l'addition est
 * dans reports/tailleMenu.ts, et le verificateur la refait a chaque livraison.
 *
 * ================================================================================
 * CE QUE CELA DEFAIT, ET POURQUOI C'EST SON DROIT
 * ================================================================================
 *
 * L'INCENDIE AVAIT ETE MIS SOUS << ROUTE >> LE 14 NOVEMBRE, a la demande d'arsanne sur
 * capture : a deux colonnes, une section impaire laissait une case vide a cote du Radar, et il
 * avait entoure ce trou en rouge. Le raisonnement tenait aussi au fond — << feu visible depuis
 * la route >>, c'est la fumee en travers de la chaussee qu'on signale.
 *
 * LA RAISON DE FORME A DISPARU AVEC LA DEUXIEME COLONNE. A trois colonnes, c'est l'inverse qui
 * est vrai : huit cartes dans ROUTE laissent une case vide, neuf a trois et trois n'en laissent
 * aucune. Le trou qu'arsanne avait entoure est exactement celui que ce rangement-ci supprime.
 *
 * ET LA RAISON DE FOND SE RETOURNE AUSSI BIEN : l'incendie, les dechets et l'inondation sont
 * les trois seules choses du menu qui n'ont pas lieu SUR la chaussee mais autour d'elle. Les
 * six de ROUTE, elles, sont toutes sous les roues. Le Barrage, lui, n'abime pas la route : il
 * arrete la circulation, comme le bouchon et l'accident.
 */
export const SECTIONS_MENU: SectionMenu[] = [
  /* CE QUI RALENTIT OU ARRETE LA CIRCULATION, sans que la route elle-meme soit en cause. Le
   * barrage y est entre avec le correctif Aadou : c'est bien la circulation qu'il arrete, la
   * route sous les roues etant intacte. */
  { cle: 'circulation', types: ['jam', 'crash', 'police'] },
  /* LA ROUTE ELLE-MEME : ce qui la barre, l'abime ou s'y trouve. */
  { cle: 'route', types: ['works', 'block', 'object', 'bump', 'pothole', 'radar'] },
  /* CE QUI VIENT D'AUTOUR DE LA ROUTE et ne depend pas de la circulation. L'incendie y a
   * rejoint les dechets et l'inondation : il vient du bas-cote, pas de la chaussee. */
  { cle: 'environnement', types: ['fire', 'waste', 'flood'] },
];

/**
 * La meme liste, a plat, dans l'ordre d'affichage.
 *
 * ELLE EST DERIVEE ET NON RECOPIEE : deux listes a tenir a jour finissent toujours par
 * diverger, et le jour ou elles divergent un type disparait du menu sans que rien ne le dise.
 */
export const REPORT_MENU_ORDER: ReportKind[] = SECTIONS_MENU.flatMap((s) => s.types);

/**
 * GENRE ET NOMBRE DE CHAQUE TYPE, pour que la voix parle francais.
 *
 * On dit << travaux signalES >>, << inondation signalEE >>, << accident signalE >>. Sans cette
 * table, l'annonce aurait ete fautive une fois sur quatre — dite a voix haute, en boucle, a des
 * conducteurs. C'est la seule raison d'etre de ce tableau : il ne sert a rien d'autre qu'a
 * l'accord du participe.
 *
 * Les types ABSENTS sont masculins singuliers, qui est le cas le plus courant. Un type ajoute
 * demain sera donc annonce correctement sans qu'on y pense, et il suffit de l'inscrire ici le
 * jour ou son libelle est feminin ou pluriel. Voir phraseAnnonce dans useApproachAlerts.
 */
export const REPORT_GENRE: Partial<Record<ReportKind, 'm' | 'f' | 'pl'>> = {
  flood: 'f', // « Inondation »
  block: 'f', // « Route bloquee »
  works: 'pl', // « Travaux »
  waste: 'pl', // « Dechets sauvages »
};

/**
 * LA TABLE DES TROIS FORCES A ETE RETIREE le 9 novembre — << un barrage, ca reste un barrage >>.
 *
 * Elle donnait a POLICE, GEND. et ARMEE un ecusson et une couleur institutionnelle, affiches
 * dans la carte << Barrage >> du menu : il fallait choisir laquelle avant de signaler.
 *
 * POURQUOI ON N'EN DEMANDE PLUS. Le temoin ne sait pas toujours. On aperçoit un barrage a deux
 * cents metres ; distinguer un uniforme de gendarme d'un uniforme de policier a cette distance,
 * en roulant, est une precision qu'on n'a pas. Exiger le choix, c'est obtenir une reponse au
 * hasard — et un barrage annonce << gendarmerie >> alors qu'il est tenu par la police est une
 * information FAUSSE, ce qui est pire qu'une information absente. Le conducteur suivant le
 * decouvrira en arrivant, ce qui ne lui coute rien.
 *
 * LES TROIS TYPES RESTENT DANS REPORT_KINDS, et c'est deliberement. Des milliers de
 * signalements existants portent deja << gendarmerie >> ou << armee >> en base ; les retirer du
 * modele ferait rejeter leur lecture par la validation et les ferait disparaitre de la carte.
 * Ils ne sont simplement plus CREABLES depuis le menu. Sur la carte, ils etaient de toute facon
 * deja indistinguables — meme bleu, meme pictogramme (voir signalisation.ts).
 */

/**
 * Famille d'un signalement, qui decide de sa teinte dans le menu.
 *
 * Quatre familles, et la couleur n'est pas decorative : au volant, on choisit dans ce menu en
 * une seconde, sans lire. Le rouge appelle ce qui met en danger, l'ambre ce qui ralentit, le
 * bleu ce qui se contourne ou s'anticipe. `nouveau` ne dure que le temps qu'une fonction cesse
 * d'etre une nouveaute.
 */
export type ReportFamille = 'danger' | 'ralentit' | 'info' | 'nouveau';

export const REPORT_FAMILLE: Record<ReportKind, ReportFamille> = {
  crash: 'danger',
  fire: 'danger',
  object: 'danger',
  block: 'danger',
  flood: 'danger',
  jam: 'ralentit',
  bump: 'ralentit',
  pothole: 'ralentit',
  /* LES TRAVAUX NE SONT PLUS UNE NOUVEAUTE. Ils portaient le badge << Nouveau >> depuis le
   * 28 octobre ; onze jours et six versions plus tard, il ne dit plus rien d'utile et il
   * volerait l'attention au seul type qui vient reellement d'arriver. */
  works: 'ralentit',
  waste: 'nouveau',
  police: 'info',
  gendarmerie: 'info',
  armee: 'info',
  radar: 'info',
};

export const REPORT_EMOJI: Record<ReportKind, string> = {
  jam: '🚗',
  crash: '💥',
  block: '🚧',
  police: '🚓',
  flood: '🌊',
  fire: '🔥',
  bump: '〰️',
  object: '⚠️',
  radar: '📸',
  pothole: '🕳️',
  /* LES TROIS FORCES PARTAGENT LA VOITURE DE POLICE depuis le 13 novembre. Elles se
   * distinguaient par une casquette, un beret et une tenue de combat ; le menu ne demande plus
   * quelle force tient le barrage depuis le 9 novembre, et la maquette des douze symboles ne
   * montre qu'une voiture. Les trois types restent dans le modele pour que les signalements
   * deja en base continuent de s'afficher. */
  gendarmerie: '🚓',
  armee: '🚓',
  /* La grue, pas la barriere : << Route bloquee >> porte deja le chevalet de chantier, et deux
   * cases du meme menu affichaient le meme pictogramme. Sur la maquette du client, les deux se
   * distinguent au premier regard — c'est tout l'interet d'une image. */
  works: '🏗️',
  /* A l'ecran, c'est l'image SACS_POUBELLE qui s'affiche : aucun emoji ne montre des sacs noirs. */
  waste: '🗑️',
};

/**
 * BADGE POSE SUR UNE CARTE DU MENU.
 *
 * La maquette du panneau en montre deux, dans la meme pastille doree : << Nouveau >> sur les
 * dechets sauvages, et << MIS A JOUR >> sur Route barree. Le second ne dit pas qu'une carte
 * vient d'arriver, mais que son COMPORTEMENT a change — la note de bas de maquette l'explique :
 * << Route barree et Chemin sans issue : meme logique que Barrage. 2 votes utilisateurs
 * differents, s'ajoutent au calcul, recalcul proactif immediat. >>
 *
 * Cette regle-la est en place depuis le 2 novembre (blocageConfirme dans shared/constants.ts :
 * deux temoins, pas un) et le recalcul proactif vit dans index.tsx. Le badge ne cree donc rien ;
 * il DIT au conducteur que le signalement qu'il s'apprete a poser pese desormais sur le calcul
 * d'itineraire des autres. C'est une information qu'on ne pouvait pas deviner de la carte.
 *
 * UNE TABLE PLUTOT QU'UN BOOLEEN. Le badge etait deduit de REPORT_FAMILLE === 'nouveau' : une
 * famille servait a la fois a teinter et a badger, et ajouter un second libelle aurait demande
 * une famille << misAJour >> qui n'est pas une famille. Les deux notions se separent ici.
 */
export type ReportBadge = 'nouveau' | 'misAJour';

/*
 * ================================================================================
 * << TRAVAUX [MIS A JOUR] >> MANQUAIT - RELU MOT POUR MOT LE 4 DECEMBRE
 * ================================================================================
 *
 * La page 3 du correctif Aadou liste la section ROUTE ainsi :
 *
 *   << Travaux [Mis a jour] · Route barree [Mis a jour] · Objet · Dos d'ane · Trou route
 *   · Radar >>
 *
 * DEUX BADGES << MIS A JOUR >>, ET NOUS N'EN AVIONS POSE QU'UN. Le premier passage avait lu la
 * maquette du panneau, ou le badge de Travaux ne se voit pas, plutot que la LISTE de la meme
 * page, qui le nomme. arsanne a redonne le document en demandant qu'il soit applique
 * << telles qu'elles sont la >> : c'est cette relecture qui l'a trouve.
 *
 * ET IL DIT LA MEME CHOSE QUE SUR ROUTE BARREE : que le comportement du type a change, non
 * qu'il vient d'arriver. Travaux est passe a deux mois de duree de vie et pese sur le calcul
 * d'itineraire comme un barrage - c'est ce que le conducteur ne peut pas deviner de la carte,
 * et c'est exactement ce que le badge sert a dire.
 */
export const REPORT_BADGE: Partial<Record<ReportKind, ReportBadge>> = {
  waste: 'nouveau',
  works: 'misAJour',
  block: 'misAJour',
};

/**
 * Pictogramme du MENU, quand il doit differer de celui de la carte.
 *
 * POURQUOI LES DEUX SURFACES DIVERGENT, ET CE N'EST PAS UNE NEGLIGENCE. La synthese du
 * 13 novembre tient en deux pages, et elles ne donnent pas les memes symboles aux memes types :
 *
 *                      page << 12 symboles sur la carte >>   page << panneau de signalement >>
 *   Bouchon                    voiture + souffle                   voiture + souffle
 *   Accident                      explosion                             gyrophare
 *   Barrage                    voiture de police                        chevalet
 *   Travaux                          grue                                marteau
 *   Route barree                   chevalet                         sens interdit
 *   Objet sur route               triangle                               carton
 *
 * J'ai d'abord cru a une contradiction, et la tentation etait de choisir une page. C'est en
 * regardant le BARRAGE que la logique apparait : sur la page carte il est une voiture de
 * police, parce que le chevalet y est deja pris par Route barree — deux pastilles identiques
 * sur une carte sont deux dangers qu'on ne distingue plus. Sur le panneau, les cartes portent
 * leur NOM ecrit dessous : le chevalet peut y dire << barrage >> sans ambiguite, et le sens
 * interdit dit mieux << route barree >> que ne le ferait un chevalet.
 *
 * Chaque page est donc juste POUR SA SURFACE, et on applique les deux. REPORT_EMOJI porte la
 * page carte (elle sert aussi a la carte d'alerte, qui doit montrer le meme symbole que le
 * marqueur qu'on vient de depasser) ; cette table porte la page panneau.
 *
 * LE BOUCHON gardait trois voitures en file, demandees le 28 octobre. Les deux pages de la
 * synthese montrent desormais une voiture et un souffle : la file disait << embouteillage >>,
 * le souffle dit << ca n'avance pas >>, et c'est le meme mot. On suit la derniere synthese.
 */
const MENU_SPECIFIQUE: Partial<Record<ReportKind, string>> = {
  jam: '🚗💨',
  crash: '🚨',
  police: '🚧',
  works: '🔨',
  block: '⛔',
  object: '📦',
};

export function menuEmoji(kind: ReportKind): string {
  return MENU_SPECIFIQUE[kind] ?? REPORT_EMOJI[kind];
}
