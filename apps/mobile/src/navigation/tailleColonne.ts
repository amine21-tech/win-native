/**
 * ================================================================================
 * LA TAILLE DES PASTILLES DE LA COLONNE DE GAUCHE — UNE SEULE, POUR LES CINQ
 * ================================================================================
 *
 * Capture d'arsanne du 29 novembre, et la maquette de la page 5 du Correctif Final :
 *
 *   << Les trois boutons sont alignes avec la meme taille. >>
 *   << Meme taille que vitesse courante, limite vitesse, bouton cadrage. >>
 *
 * CE QUE LA MAQUETTE MONTRE, MESURE AU PIXEL. Dans sa colonne << APRES >>, les cinq pastilles
 * — vitesse, limite, cadrage, Derija, Tamazight — font exactement la MEME largeur : 35 points
 * sur 35 dans son image. Elles sont carrees ou rondes, mais toutes de meme cote.
 *
 * CE QUE L'APPLICATION AVAIT. Cinq tailles differentes : 58 pour la vitesse, 50 pour la limite,
 * 48 pour le cadrage, et 72 pour les deux boutons de langue. Les deux plus GROS de la colonne
 * etaient ceux que le document voulait aligner sur les autres.
 *
 * POURQUOI 58, ET PAS 72 NI 48.
 *
 * Le document du 28 novembre ecrit << 72x72dp >>, et c'est ce qui avait ete applique mot pour
 * mot. Mais ce chiffre suppose que les autres boutons font 72 : il les nomme comme reference
 * (<< meme taille que vitesse courante >>). Chez nous ils font 58 au plus. Appliquer 72 a donc
 * produit l'inverse de la demande — deux carres plus gros que tout le reste, ce que la capture
 * du 29 novembre montre sans ambiguite.
 *
 * On prend donc la reference REELLE, et la plus grande des trois : 58, la pastille de vitesse.
 * C'est une taille deja eprouvee au volant depuis le 17 novembre, et aucune des cinq ne
 * RETRECIT — la limite passe de 50 a 58, le cadrage de 48 a 58. Rien ne devient moins lisible,
 * ce qui ne serait pas vrai en alignant tout sur 48 : la pastille de vitesse porte deux lignes,
 * le nombre et << km/h >>, et c'est le chiffre qu'on lit en roulant.
 *
 * ET LA COLONNE RETRECIT DE QUATORZE POINTS, ce qui regle au passage le risque signale le 28 :
 * a 72, la colonne faisait 366 points et debordait d'un ecran de 667 points. A 58 elle en fait
 * 296, et tient partout.
 *
 * CE FICHIER N'IMPORTE RIEN, pour que les verificateurs le lisent sans telephone.
 */

/** Le cote de toutes les pastilles de la colonne de gauche, en points. */
export const TAILLE_PASTILLE = 58;

/** Le rayon des pastilles RONDES — vitesse et limite. La moitie du cote, par definition. */
export const RAYON_PASTILLE = TAILLE_PASTILLE / 2;

/**
 * Le rayon des coins des pastilles CARREES — cadrage, Derija, Tamazight.
 *
 * Pas la moitie : un carre a coins arrondis reste un carre, et c'est ce que montre la maquette.
 * Dix points sur cinquante-huit donnent la meme douceur que le bouton de cadrage avait deja.
 */
export const COINS_PASTILLE = 10;
