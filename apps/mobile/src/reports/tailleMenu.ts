/**
 * ================================================================================
 * LA GEOMETRIE DU MENU << SIGNALER SUR LA ROUTE >> — POUR QU'ELLE SOIT VERIFIABLE
 * ================================================================================
 *
 * Correction 5 du Correctif Final, et consigne d'arsanne du 29 novembre :
 *
 *   << Toutes les categories et tous les items doivent etre visibles SANS SCROLL sur un ecran
 *   de 6 pouces standard. >>
 *   << Vu que les icones sont toutes affichees sur l'ecran, ce n'est pas la peine de scroller
 *   pour les avoir. Donc tu minimises la taille pour qu'elles soient toutes affichees. >>
 *
 * POURQUOI CES NOMBRES VIVENT ICI ET NON DANS LA FEUILLE DE STYLE. << Sans scroll >> n'est pas
 * une couleur ni une marge : c'est une INEGALITE entre une somme de hauteurs et la hauteur de
 * l'ecran. Tant que les nombres etaient disperses dans un `StyleSheet.create`, personne ne
 * pouvait faire cette addition — et le passage a trois colonnes a ete livre trois fois en
 * croyant que ca suffisait, sans que rien ne le PROUVE.
 *
 * Ce fichier n'importe rien : `npx tsx` le charge sans telephone, et le verificateur fait
 * l'addition a chaque livraison. Si quelqu'un remonte une taille de police d'un point, le
 * controle devient rouge AVANT l'APK, et non sur le telephone du client.
 *
 * CE QUI A ETE REDUIT, ET CE QUI NE L'A PAS ETE. L'icone garde ses 24 points — c'est elle qu'on
 * reconnait d'un coup d'oeil au volant, et son document l'ecrit (<< icone ~24dp >>). Ce sont les
 * marges, les interlignes et les deux lignes de texte qui maigrissent : elles coutent cher en
 * hauteur et ne servent qu'a confirmer ce que l'icone a deja dit.
 */

/* --------------------------------------------------------------------------------------- */
/* LA TUILE                                                                                  */

/** Hauteur de l'icone. INCHANGEE : << icone ~24dp >>. */
export const TAILLE_EMOJI = 24;
/** Ce qu'une ligne de texte occupe reellement : la police multipliee par l'interligne. */
export const INTERLIGNE = 1.2;

/** Le libelle de la tuile (<< Bouchon >>, << Dos d'ane >>...). Etait a 11. */
export const TAILLE_LIBELLE = 10;
/** La ligne d'explication, sous le libelle. Etait a 8,5 avec un interligne de 11. */
export const TAILLE_SOUS = 8;
/** Interligne de la ligne d'explication, en points. Etait a 11. */
export const LIGNE_SOUS = 10;

/** Marge haute et basse a l'interieur de la tuile. Etait a `spacing.sm`, soit 8. */
export const PADDING_TUILE_V = 5;
/** Ecart entre l'icone, le libelle et l'explication. Etait a 2. */
export const ECART_INTERNE = 1;
/** Epaisseur du trait de la tuile. */
export const BORD_TUILE = 2;
/** Ecart vertical entre deux rangees de tuiles. Etait a 6, puis a 4. << gap: 8px >>. */
export const ECART_RANGEES = 8;

/**
 * HAUTEUR MINIMALE D'UNE TUILE - 80, ET SA MAQUETTE 1 EN DEMANDE 86. ECART MESURE.
 *
 * SON CONTENU N'EN FAIT QUE 66,8, et c'est la tout le sens du mot << minimum >> : la tuile ne
 * retrecit plus jusqu'a son texte, elle garde une assise. A trois colonnes les tuiles sont
 * etroites ; sans plancher, une tuile dont le libelle tient sur une ligne devient nettement
 * plus basse que sa voisine a deux lignes, et la rangee se met a onduler.
 *
 * ================================================================================
 * 76 EST DEVENU 80 LE 4 DECEMBRE. IL EN DEMANDAIT 86, ET 86 DEBORDE DE ONZE POINTS
 * ================================================================================
 *
 * Sa MAQUETTE 1 ecrit << 86 x 86 dp >>, et ce nombre avait ete refuse le 1er decembre parce que
 * les douze types occupaient alors CINQ rangees : 5 x 86 + 218 = 648 points pour 574. Le
 * rangement 3 / 6 / 3 du correctif Aadou a fait disparaitre une rangee entiere, et 86 est
 * redevenu plausible : a QUATRE rangees il demande 562 points pour les 574 d'un ecran de 667.
 *
 * MAIS CE N'EST PAS 667 QUI COMMANDE, C'EST 640, ET LE CONTROLE DU 28 NOVEMBRE LE SAVAIT DEJA.
 * Un six pouces en 19,5:9 ne declare que 640 points de haut - c'est la classe d'Android la plus
 * repandue en Algerie, et scripts/verifier-correctif-final-28-novembre.ts l'exige nommement.
 * Son budget est de 550 points. A 86 le menu en demande 562 : IL DEBORDE DE ONZE POINTS, donc
 * le menu redevient defilant sur les telephones les moins chers - precisement le defaut que
 * tout ce travail supprime, et sur les appareils ou il se verrait le plus.
 *
 * 86 N'A DONC PAS ETE APPLIQUE, ET 83 NON PLUS. Quatre-vingt-trois est le maximum arithmetique :
 * il laisse six DIXIEMES de point sur 640. Un controle qui passe de justesse ne protege de rien,
 * et c'est le meme arbitrage que pour les pastilles de la colonne le meme jour - 52 et non 55.
 *
 * QUATRE-VINGTS LAISSE TREIZE POINTS sur le plus petit ecran garde, et vingt-six sur un ecran de
 * 667. C'est quatre points de plus par tuile qu'avant, sur les quatre rangees : la tuile grandit
 * dans le sens qu'il demande, sans rendre le defilement a personne.
 *
 * ================================================================================
 * SEULE LA HAUTEUR PREND 86. LA LARGEUR NE PEUT PAS, ET CE N'EST PAS UN CHOIX
 * ================================================================================
 *
 * Sa case dit << 86 x 86 >>, donc un CARRE. Sur un telephone etroit de 320 points, la grille
 * n'offre que 255 points de large : trois tuiles de 86 plus deux gouttieres de 8 demandent 274
 * points. La troisieme tuile passerait a la ligne et le menu redeviendrait six rangees - soit
 * exactement le scroll que tout ce travail supprime.
 *
 * LE MAXIMUM EST DONC 79,7 POINTS, et les tuiles l'ont deja : leur largeur est un POURCENTAGE
 * de la grille (voir LARGEUR_TUILE_PCT), pas un nombre fixe. Elles sont donc aussi larges que
 * trois-par-ligne le permet sur chaque telephone - 79,7 sur un ecran de 320, environ 93 sur un
 * ecran de 360, ou elles depassent son 86. Le carre exact n'existe que vers 360 points ; en
 * dessous, c'est la largeur qui cede, et il valait mieux que ce soit elle que la rangee.
 *
 * arsanne a vu ce calcul et a repondu le 4 decembre : la largeur reste telle quelle.
 *
 * CE QUI RESTE A SA MAIN. Faire entrer 86 reclamerait de rogner ailleurs : le bouton d'alertes
 * du bas (44 points), l'entete du panneau (47) ou l'ecart des rangees - trois choses que ses
 * documents demandent de CONSERVER. On ne les touche pas sans qu'il le dise.
 *
 * ET C'EST POURQUOI CETTE VALEUR EST ICI ET NON DANS LA FEUILLE DE STYLE : le verificateur
 * refait l'addition, au lieu de croire le nombre.
 */
export const HAUTEUR_MIN_TUILE = 80;

/* --------------------------------------------------------------------------------------- */
/* LE PANNEAU AUTOUR                                                                         */

/**
 * Titre de section (<< CIRCULATION >>), en points.
 *
 * ================================================================================
 * SA MAQUETTE 1 ECRIT << LABELS 7,5sp GRIS >>, ET ON RESTE A 10,5 - ECART ASSUME
 * ================================================================================
 *
 * ARSANNE A TRANCHE LE 4 DECEMBRE, apres que les deux chiffres lui ont ete poses cote a cote :
 * << on les garde a 10,5 ? >> - oui.
 *
 * CE QUE 7,5 AURAIT COUTE, ET CE QU'IL N'AURAIT PAS RAPPORTE. Ces trois mots ne sont pas des
 * etiquettes decoratives : ce sont les seuls reperes qui disent au conducteur OU CHERCHER dans
 * douze tuiles. On les lit a l'arret, pouce sur l'ecran, souvent de nuit. Trois points de moins
 * sur une ligne de texte gris sur fond sombre, c'est l'endroit de l'ecran ou une diminution se
 * paie le plus cher.
 *
 * ET LA PLACE N'ETAIT PAS LE PROBLEME : a 10,5 le menu tient en 522 points pour un budget de
 * 574. Descendre a 7,5 libererait environ onze points sur les trois sections - de la place dont
 * personne n'a besoin, puisque c'est le PLANCHER DES TUILES qui consomme le budget, pas les
 * titres. On aurait abime la lecture pour gagner un espace qu'on ne depense pas.
 *
 * LE 7,5 DE SA MAQUETTE DECRIT PROBABLEMENT CE QU'IL VOYAIT, PAS CE QU'IL VOULAIT - comme le
 * << 72x72dp >> du 28 novembre et le << 86 dp >> du 1er decembre, qui etaient des suppositions
 * sur nos tailles et non des mesures. C'est la troisieme fois que le meme malentendu se
 * presente, et la troisieme fois qu'on le resout en posant le calcul avant de changer le nombre.
 *
 * Le reste de sa case est applique tel quel : trois colonnes, quatre rangees, douze tuiles, les
 * trois sections conservees, le bouton d'alertes en bas.
 */
export const TAILLE_SECTION = 10.5;
/** Ecart sous un titre de section. Etait a 6. */
export const MARGE_SECTION = 4;
/** La poignee du haut, trait compris. */
export const HAUTEUR_POIGNEE = 4 + 12;
/** Le titre du panneau et sa phrase d'explication, marge comprise. */
export const HAUTEUR_ENTETE = 22 + 13 + 12;
/** Le bouton << Alertes actives >> du bas, qui reste pleine largeur. */
export const HAUTEUR_ALERTES = 44;
/** Marges hautes et basses de la carte (`paddingTop` + `paddingBottom`). */
export const PADDING_CARTE = 8 + 16;
/** Les deux traits du cadre vert. */
export const BORDURE_CARTE = 2.5 * 2;

/**
 * Part de l'ecran que le panneau s'autorise au maximum (`maxHeight: '86%'`).
 *
 * C'EST LA LIGNE QUI DECLENCHE LE SCROLL : au-dela, le contenu ne rentre plus dans la carte, et
 * la liste se met a glisser. Tout l'objet du calcul ci-dessous est de rester EN DESSOUS.
 */
export const PART_ECRAN_MAX = 0.86;

/**
 * Le plus petit ecran sur lequel on exige que tout tienne, en points.
 *
 * SIX POUCES, COMME SON DOCUMENT LE DEMANDE. Un telephone de six pouces en 19,5:9 declare
 * environ 640 a 670 points de haut ; on prend 667, la valeur basse deja utilisee par le
 * controle de chevauchement de la colonne de gauche. Tenir sur 667 signifie tenir sur tous les
 * telephones plus grands, ce qui comprend celui du client.
 */
export const ECRAN_6_POUCES = 667;

/** Hauteur de ce qu'une tuile CONTIENT, bordures et marges internes comprises. */
export function hauteurContenuTuile(): number {
  const contenu =
    TAILLE_EMOJI * INTERLIGNE +
    ECART_INTERNE +
    TAILLE_LIBELLE * INTERLIGNE +
    ECART_INTERNE +
    LIGNE_SOUS;
  return contenu + PADDING_TUILE_V * 2 + BORD_TUILE * 2;
}

/**
 * Hauteur reelle d'une tuile : son contenu, ou le plancher s'il est plus haut.
 *
 * `minHeight` de React Native se comporte comme `min-height` en bordure incluse : il ne
 * s'ajoute pas a la hauteur du contenu, il la releve quand elle est inferieure. L'addition doit
 * donc prendre le PLUS GRAND des deux, et non leur somme — se tromper ici ferait croire le
 * panneau trop haut de soixante-six points et declarerait un scroll qui n'existe pas.
 */
export function hauteurTuile(): number {
  return Math.max(hauteurContenuTuile(), HAUTEUR_MIN_TUILE);
}

/**
 * Hauteur totale du panneau, pour `rangees` rangees de tuiles et `sections` titres.
 *
 * Avec douze types ranges en 3 + 6 + 3 et une grille de trois colonnes, cela fait
 * 1 + 2 + 1 = QUATRE rangees et trois titres. C'etait 2 / 8 / 2 et cinq rangees jusqu'au
 * correctif Aadou.
 */
export function hauteurMenu(rangees: number, sections: number): number {
  const grille = rangees * (hauteurTuile() + ECART_RANGEES);
  const titres = sections * (TAILLE_SECTION * INTERLIGNE + MARGE_SECTION);
  return (
    PADDING_CARTE +
    BORDURE_CARTE +
    HAUTEUR_POIGNEE +
    HAUTEUR_ENTETE +
    titres +
    grille +
    HAUTEUR_ALERTES
  );
}

/** Le panneau tient-il sans scroll sur un ecran de cette hauteur ? */
export function tientSansScroll(hauteurEcran: number, rangees = 4, sections = 3): boolean {
  return hauteurMenu(rangees, sections) <= hauteurEcran * PART_ECRAN_MAX;
}

/* --------------------------------------------------------------------------------------- */
/* LA LARGEUR — L'AUTRE INEGALITE, CELLE QU'ON AVAIT FAILLI OUBLIER                          */

/**
 * Ecart horizontal entre deux tuiles. << gap: 8px >>, le meme que l'ecart vertical.
 *
 * IL ETAIT A SIX, ET LE PASSER A HUIT N'EST PAS GRATUIT : les trois largeurs et les deux
 * ecarts doivent tenir dans la grille, sinon la troisieme tuile passe a la ligne et le panneau
 * compte six rangees au lieu de quatre. C'est une panne silencieuse — rien ne deborde, rien ne
 * se chevauche, la mise en page est simplement fausse — et c'est pour cela qu'elle se calcule
 * ici au lieu de se constater sur un telephone.
 */
export const GOUTTIERE = 8;

/**
 * Largeur d'une tuile, en pourcentage de la grille.
 *
 * ELLE DESCEND DE 31,5 A 31 AVEC LA GOUTTIERE DE HUIT. Trois fois 31,5 % font 94,5 %, et sur
 * un ecran etroit les 5,5 % restants ne valent plus les seize points qu'il faut : voir
 * `grilleTientEnLargeur`, qui fait l'addition sur le plus petit ecran retenu.
 */
export const LARGEUR_TUILE_PCT = 31;

/** Marges laterales mangees entre le bord de l'ecran et la grille : carte, cadre, padding. */
export const MARGES_LATERALES = 14 * 2 + 2.5 * 2 + 16 * 2;

/**
 * Le plus petit ecran retenu pour la largeur, en points.
 *
 * TROIS CENT VINGT, ET NON TROIS CENT SOIXANTE. Les telephones vendus en Algerie declarent
 * presque tous 360 points de large, mais la marge coute une demi-unite de pourcentage et la
 * panne qu'elle evite est invisible a la relecture. On prend la valeur basse.
 */
export const ECRAN_ETROIT = 320;

/** Les trois tuiles et les deux gouttieres tiennent-elles dans la grille ? */
export function grilleTientEnLargeur(largeurEcran = ECRAN_ETROIT, colonnes = 3): boolean {
  const grille = largeurEcran - MARGES_LATERALES;
  const tuiles = grille * (LARGEUR_TUILE_PCT / 100) * colonnes;
  return tuiles + GOUTTIERE * (colonnes - 1) <= grille;
}
