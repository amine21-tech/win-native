import type { ImageSourcePropType } from 'react-native';

/**
 * ================================================================================
 * LES PHOTOS D'ARCHIVE DES JOURNEES DE MEMOIRE — demande d'arsanne, 7 decembre
 * ================================================================================
 *
 *   << La premiere photo, c'est le jour ferie du 1er novembre 1954. La deuxieme concerne le
 *   20 aout 1956, congres de la Soummam, et la troisieme pour le 5 juillet. Donc on va les
 *   integrer dans les evenements. Quand l'utilisateur active ces evenements pour ces jours,
 *   chaque evenement sera affiche avec cette image. >>
 *
 * TROIS SUR DOUZE, ET LA TABLE EST PARTIELLE EXPRES. Le catalogue compte douze fetes ; il en a
 * illustre trois. Les neuf autres n'ont pas de photo et leur banniere ne change pas d'un pixel
 * — c'est le sens du `Partial` ci-dessous, et c'est ce qui rend la table SURE : une fete sans
 * image ne tombe pas sur une image par defaut, elle garde la carte qu'elle avait hier.
 *
 * ELLE VIT COTE TELEPHONE ET NON DANS packages/shared, et ce n'est pas un rangement arbitraire.
 * `require` d'une image est resolu par le empaqueteur de Metro : le module partagé est aussi
 * charge par le serveur et par les verificateurs en `npx tsx`, qui n'ont pas de empaqueteur et
 * tomberaient sur un fichier binaire. Le catalogue garde donc les DATES et les identifiants ;
 * l'ecran garde les images. La cle est l'identifiant du catalogue, et c'est leur seul lien.
 *
 * ================================================================================
 * CE QUI A ETE FAIT AUX IMAGES, ET POURQUOI
 * ================================================================================
 *
 * LES TROIS SONT EN 3:2, RECADREES, ET AUCUN VISAGE N'EST COUPE. Elles arrivaient a trois
 * formes differentes — la photo des six chefs est presque carree, les deux autres sont larges.
 * Les afficher telles quelles aurait donne une banniere qui change de hauteur selon la fete, et
 * un recadrage centre aveugle aurait coupe les tetes du groupe du FLN, dont les visages sont
 * dans la moitie haute. Le recadrage est donc biaise vers le haut pour celle-la (0,18) et reste
 * centre pour les deux autres. Les six chefs sont entiers, coupes aux genoux ; le drapeau du
 * 5 juillet est entier ; le groupe de l'ALN est entier.
 *
 * NEUF CENTS POINTS DE LARGE, QUALITE 82 : environ cent Ko par image, trois cents en tout dans
 * l'APK. La banniere fait dans les trois cents points de large sur un telephone courant, donc
 * neuf cents couvre le triple densite sans que rien ne pixelise, et c'est la seule raison du
 * chiffre.
 */
export const PHOTOS_EVENEMENTS: Partial<Record<string, ImageSourcePropType>> = {
  nov1: require('../../assets/evenements/nov1.jpg'),
  soummam: require('../../assets/evenements/soummam.jpg'),
  jul5: require('../../assets/evenements/jul5.jpg'),
};

/**
 * ================================================================================
 * LA HAUTEUR DE LA PHOTO DANS LA CARTE — correction du client, 8 decembre, section B
 * ================================================================================
 *
 *   << La photo historique prend tout l'ecran et cache le cadre d'information. CORRIGER :
 *   photo encadree DANS la carte verte, pas en plein ecran. Hauteur fixe 180. >>
 *
 * CE QUI S'EST REELLEMENT PASSE, MESURE SUR SES DEUX CAPTURES. La banniere demandait
 * `width: '100%'` et `aspectRatio: 1.5`, ce qui aurait du donner une photo large de la carte
 * et haute du tiers. A l'ecran, elle descendait sous le bas de l'ecran. Mesure sur la capture
 * du 8 decembre au matin : la carte fait bien 72 % de l'ecran, comme prevu, mais la photo
 * depasse les cinq cents points de haut au lieu de cent soixante-dix — exactement les six
 * cents pixels de hauteur du fichier.
 *
 * LA CAUSE N'ETAIT PAS LE POURCENTAGE, et il a fallu une deuxieme capture pour le savoir. Une
 * `Image` porte la taille de son FICHIER comme sa propre mesure, et cette mesure gagne contre
 * la mise en page — contre `width: '100%'`, et aussi contre `alignSelf: 'stretch'`, essaye
 * ensuite. Au deuxieme essai la hauteur tenait, mesuree a cent quatre-vingts points juste, et
 * ce sont les neuf cents points de LARGE du fichier qui sont sortis par la droite de l'ecran.
 *
 * LE CHIFFRE N'A JAMAIS ETE EN CAUSE : il est ecrit, il ne se deduit pas, il ne depend ni de
 * la largeur de la carte, ni de la place laissee par la colonne de boutons, ni du fichier.
 * Cent quatre-vingts points, le chiffre du document. Ce qui a change est l'ENDROIT ou on le
 * pose : sur un `View` qui encadre l'image, et non sur l'image, qui a son mot a dire. Les
 * deux presentations — la banniere et la fenetre centree — portent la meme construction.
 */
export const HAUTEUR_PHOTO = 180;

/**
 * Le rapport largeur / hauteur des trois fichiers.
 *
 * IL NE SERT PLUS A DESSINER — la hauteur est ecrite juste au-dessus — MAIS IL EST GARDE, et
 * ce n'est pas un vestige : le verificateur le recalcule sur les octets des trois JPEG. La
 * carte fait dans les deux cent cinquante points de large pour cent quatre-vingts de haut,
 * soit un rapport de 1,4 ; les fichiers sont a 1,5, donc `cover` rogne environ sept pour cent
 * de la largeur, a droite et a gauche, et aucun visage n'y passe. Une image remplacee par une
 * forme eloignee — un portrait, un panoramique — rognerait au contraire l'essentiel, et c'est
 * la que le controle s'arretera.
 */
export const RAPPORT_PHOTO = 1.5;

/** La photo d'une fete, ou `null` : les neuf autres gardent exactement la banniere d'hier. */
export function photoEvenement(id: string | null | undefined): ImageSourcePropType | null {
  return (id && PHOTOS_EVENEMENTS[id]) || null;
}
