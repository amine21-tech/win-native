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

/**
 * ================================================================================
 * ELLES RETRECISSENT DE SIX POINTS - DEMANDE D'ARSANNE, SUR CAPTURE
 * ================================================================================
 *
 *   << Je veux que les boutons restent avec le meme design, avec les memes couleurs. C'est
 *   juste que je vais minimiser un petit peu la taille. Tu gardes la meme structure, le meme
 *   design. >>
 *
 * RIEN NE CHANGE SAUF LE NOMBRE. Les cinq pastilles lisent cette seule constante depuis le
 * 29 novembre : les deux rondes gardent leur rond, les trois carrees leurs coins, le vert du
 * Derija reste #1A5C37, l'or du Tamazight #7A5010, la bordure #C8880E, l'anneau rouge de la
 * limitation ses cinq points. L'ordre de la colonne ne bouge pas non plus.
 *
 * ================================================================================
 * ET CE N'ETAIT PAS QU'UNE QUESTION DE GOUT : LA COLONNE DEBORDAIT
 * ================================================================================
 *
 * A 58, la colonne mesure 26 + cinq fois 58 + cinq ecarts de 8 = 356 points. Avec le bandeau
 * vert en haut (170 au plus), les six points qui l'en separent et le cadre du bas (150), il
 * faut 682 points de hauteur d'ecran. Sur un ecran de 667 points il en MANQUE QUINZE.
 *
 * CE DEPASSEMENT ETAIT CONNU ET IMPRIME A CHAQUE PASSAGE du controle, sans etre une faute :
 * le 29 novembre, on avait juge que 667 points etait un petit ecran d'iPhone et que les
 * telephones Android courants en declarent 740. C'etait vrai, et c'etait quand meme une dette.
 *
 * A 52, la colonne fait 326 points, et il en RESTE QUINZE sur le meme ecran de 667. Sa demande
 * paie donc exactement la dette : le controle de scripts/verifier-chevauchements.py cesse
 * d'imprimer un nombre negatif et devient une assertion.
 *
 * POURQUOI 52 ET NON 55. Cinquante-cinq est le plus grand nombre qui tienne sur 667 - au point
 * pres, sans aucune marge. Un controle qui passe de justesse ne protege de rien : le jour ou
 * le bandeau prend trois points de plus, il repasse au rouge. Cinquante-deux laisse quinze
 * points, et c'est une reduction d'un dixieme - ce qu'il demande, << un petit peu >>.
 *
 * CE QUI SUIT LA TAILLE. Les deux lignes des boutons de langue, parce que << Tamazight >> doit
 * entrer dans la largeur : voir BoutonLangueNav.tsx, ou l'arithmetique est refaite. Les
 * chiffres des deux pastilles rondes, eux, ne bougent PAS : a 19 points dans un carre de 52 il
 * reste largement la place, et c'est le nombre qu'on lit en roulant.
 */

/** Le cote de toutes les pastilles de la colonne de gauche, en points. Il valait 58. */
export const TAILLE_PASTILLE = 52;

/** Le rayon des pastilles RONDES — vitesse et limite. La moitie du cote, par definition. */
export const RAYON_PASTILLE = TAILLE_PASTILLE / 2;

/**
 * Le rayon des coins des pastilles CARREES - cadrage, Derija, Tamazight.
 *
 * Pas la moitie : un carre a coins arrondis reste un carre, et c'est ce que montre la maquette.
 *
 * IL SE CALCULE DEPUIS LE COTE, ET NE SE RECOPIE PLUS. Dix points sur cinquante-huit donnaient
 * la douceur que le bouton de cadrage avait deja ; garder dix sur cinquante-deux rendrait le
 * carre plus mou qu'avant, ce qui serait un changement de DESSIN - et il demande le meme
 * dessin. Un sixieme du cote reproduit 10 a 58 et donne 9 a 52 : la meme forme, a l'echelle.
 */
export const COINS_PASTILLE = Math.round(TAILLE_PASTILLE / 6);
