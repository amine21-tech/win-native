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
 * Le rapport largeur / hauteur des trois photos.
 *
 * IL EST ECRIT PLUTOT QUE MESURE, parce que `Image.getSize` est asynchrone : la banniere
 * s'afficherait d'abord sans hauteur, puis sauterait. Les trois fichiers sont produits au meme
 * rapport, et le verificateur le recalcule a partir des fichiers eux-memes — si quelqu'un
 * remplace une image par une autre forme, c'est la que cela s'arretera.
 */
export const RAPPORT_PHOTO = 1.5;

/** La photo d'une fete, ou `null` : les neuf autres gardent exactement la banniere d'hier. */
export function photoEvenement(id: string | null | undefined): ImageSourcePropType | null {
  return (id && PHOTOS_EVENEMENTS[id]) || null;
}
