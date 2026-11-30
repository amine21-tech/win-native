/**
 * ================================================================================
 * LES DEUX PETITES FLECHES DU BAS DU BANDEAU — document « Flèches FINAL v2 », decembre
 * ================================================================================
 *
 * Sa section 1 compte TROIS fleches dans le bandeau vert, et nous n'en affichions que deux :
 *
 *   GRANDE FLECHE            haut gauche, manoeuvre en cours, clignote
 *   PETITE FLECHE ACTIVE     bas du bandeau, badge orange, MEME direction que la grande,
 *                            << n'est PAS toujours visible — elle APPARAIT quand on approche
 *                            du virage >>, et << c'est ELLE qui doit clignoter avec la grande >>
 *   PETITE FLECHE SUIVANTE   a cote, sans badge, manoeuvre d'apres,
 *                            << NE CLIGNOTE PAS · NE BOUGE PAS · On ne la touche pas >>
 *
 * CE QUI EXISTAIT ETAIT L'INVERSE, ET C'EST LE DEFAUT REEL. La rangee du bas ne portait
 * qu'UNE miniature — celle de la manoeuvre d'APRES — et c'est elle qui clignotait, sur
 * l'horloge partagee de la grande fleche. Donc la fleche qui clignotait etait celle dont il
 * ecrit maintenant qu'elle ne doit pas bouger, et la miniature qui doit clignoter — celle de
 * la manoeuvre EN COURS, avec son badge — n'avait jamais ete dessinee.
 *
 * CE N'EST PAS UNE CONTRADICTION AVEC SA REGLE DU 21 NOVEMBRE (<< les petites fleches
 * clignotent EN MEME TEMPS que la grande >>) : il dit aujourd'hui LAQUELLE des deux petites
 * fleches. La regle tient, elle designe desormais la bonne.
 *
 * POURQUOI CETTE RANGEE ET NON LA RANGEE DE VOIES. Sa description du badge orange ressemble a
 * la pastille doree de la voie recommandee, qui existe deja — et ou la bonne tuile clignote
 * tandis que les autres restent fixes, exactement ce qu'il decrit. Mais son tableau de la
 * section 2 exige la paire << grande + petite >> POUR CHACUNE DES NEUF DIRECTIONS, et la
 * rangee de voies ne parait que la ou OpenStreetMap porte `turn:lanes` : une petite partie du
 * reseau algerien. Une regle qui ne vaudrait que la ou le marquage est renseigne ne couvrirait
 * pas les neuf directions. Le texte tranche d'ailleurs lui-meme : << miniature de la manoeuvre
 * d'apres · Ex : "Tout droit" >> ne peut designer qu'une manoeuvre, pas une voie de circulation.
 *
 * ================================================================================
 * LE BADGE EST ORANGE, ET NON DORE
 * ================================================================================
 *
 * Il ecrit << badge orange >> trois fois. L'application possede deja trois ors — #F0B429 et
 * #C8880E pour le cadre VIP, #D4A017 pour la pastille de la voie recommandee. Reprendre l'un
 * des trois ici donnerait au meme jaune un TROISIEME sens dans la meme application : membre
 * VIP, voie a prendre, manoeuvre en cours. Trois significations pour une couleur, c'est une
 * couleur qui ne signifie plus rien.
 *
 * #FF8A1F est franchement orange a cote de ces ors, et il tient sur le vert #0D6E4F du
 * bandeau — une couleur chaude sur un fond froid et sombre, c'est le contraste le plus lisible
 * en plein soleil, qui est la condition de conduite reelle ici.
 */

/**
 * La taille des deux miniatures, en points.
 *
 * VINGT-DEUX PARCE QUE C'EST LA TAILLE ACTUELLE de la fleche << puis >>, et que ce document
 * ne demande pas de la changer : il demande d'en AJOUTER une seconde a cote. Un seul nombre
 * pour les deux, afin que la paire ne puisse pas se desaccorder — c'est la lecon des deux
 * horloges du 28 novembre, appliquee a une dimension.
 */
export const TAILLE_MINIATURE = 22;

/**
 * L'orange du badge. Voir l'en-tete : il ne reprend aucun des trois ors de l'application.
 */
export const ORANGE_BADGE = '#FF8A1F';

/**
 * Le diametre du badge, en points.
 *
 * HUIT SUR VINGT-DEUX : assez pour se voir du coin de l'oeil, assez peu pour ne pas recouvrir
 * la pointe de la fleche qu'il qualifie. Un badge plus gros cacherait la direction qu'il sert
 * a signaler.
 */
export const TAILLE_BADGE = 8;
