import type { ReportKind } from '../shared';

/** Les deux sacs poubelle noirs des « Dechets sauvages », pour le menu et la fiche. */
export const SACS_POUBELLE: number = require('../../assets/map/sacs-poubelle.png');

/**
 * LES PICTOGRAMMES DE SIGNALISATION, declares une seule fois pour toute l'application.
 *
 * POURQUOI UN FICHIER A PART PLUTOT QUE DANS L'ECRAN DE CARTE. Ils etaient declares dans
 * app/index.tsx, ou seule la carte s'en servait. Depuis le 2 novembre, la carte d'alerte
 * d'approche montre le MEME marqueur que la carte — le client le demande en ces termes :
 * << les mêmes design et couleur >>. Deux tableaux d'images auraient fini par diverger, et
 * c'est precisement ce que la demande cherche a eviter.
 *
 * ILS SONT ECRITS UN PAR UN, ET C'EST OBLIGATOIRE. `require` est resolu a la COMPILATION par
 * Metro, qui doit lire un chemin litteral. Une boucle sur les types donnerait un chemin
 * calcule, que Metro ne sait pas suivre — et les images manqueraient a l'execution, sans la
 * moindre erreur dans la console. Le defaut ne se verrait que sur un telephone, en regardant
 * la carte.
 *
 * Les images sont produites par scripts/make-report-glyphs.py : un dessin blanc sur fond
 * transparent, pose sur le disque colore que dessine la carte. Le pictogramme ne porte donc
 * aucune couleur — c'est le fond qui en porte une, et c'est ce qui permet a la meme image de
 * servir sur la carte de jour comme sur celle de nuit.
 */
export const PICTOS_SIGNALISATION: Record<ReportKind, number> = {
  jam: require('../../assets/map/sig-jam.png'),
  crash: require('../../assets/map/sig-crash.png'),
  police: require('../../assets/map/sig-police.png'),
  gendarmerie: require('../../assets/map/sig-gendarmerie.png'),
  armee: require('../../assets/map/sig-armee.png'),
  block: require('../../assets/map/sig-block.png'),
  works: require('../../assets/map/sig-works.png'),
  bump: require('../../assets/map/sig-bump.png'),
  radar: require('../../assets/map/sig-radar.png'),
  object: require('../../assets/map/sig-object.png'),
  pothole: require('../../assets/map/sig-pothole.png'),
  flood: require('../../assets/map/sig-flood.png'),
  fire: require('../../assets/map/sig-fire.png'),
  waste: require('../../assets/map/sig-waste.png'),
};

/**
 * LES MARQUEURS COMPLETS DE LA CARTE — maquette du 13 novembre.
 *
 * CE QU'ILS REMPLACENT. Le marqueur etait compose PAR LA CARTE : un cercle de la couleur du
 * type, un anneau par-dessus, et un pictogramme blanc en troisieme couche. Trois couches, trois
 * expressions de style, et une couleur qui venait de la donnee.
 *
 * La maquette en demande un autre : pastille pale, anneau de la couleur de la CATEGORIE, et
 * l'EMOJI en couleur au milieu — le meme que celui du menu de signalement. Un emoji ne peut pas
 * etre compose par la carte : il est dessine a l'avance, et le marqueur devient UNE image.
 *
 * TROIS COUCHES DEVIENNENT UNE, et ce n'est pas qu'une economie de lignes : la couleur, la
 * taille de l'anneau et la place du dessin etaient reparties entre trois endroits qui devaient
 * s'accorder. Elles sont maintenant dans un seul fichier, scripts/make-report-markers.py.
 *
 * Les `require` sont ecrits UN PAR UN : Metro les resout a la compilation et ne sait pas suivre
 * un chemin calcule. Une boucle produirait une table vide a l'execution, sans erreur.
 */
export const MARQUEURS_SIGNALISATION: Record<ReportKind, number> = {
  jam: require('../../assets/map/marker-jam.png'),
  crash: require('../../assets/map/marker-crash.png'),
  police: require('../../assets/map/marker-police.png'),
  gendarmerie: require('../../assets/map/marker-gendarmerie.png'),
  armee: require('../../assets/map/marker-armee.png'),
  block: require('../../assets/map/marker-block.png'),
  works: require('../../assets/map/marker-works.png'),
  bump: require('../../assets/map/marker-bump.png'),
  radar: require('../../assets/map/marker-radar.png'),
  object: require('../../assets/map/marker-object.png'),
  pothole: require('../../assets/map/marker-pothole.png'),
  flood: require('../../assets/map/marker-flood.png'),
  fire: require('../../assets/map/marker-fire.png'),
  waste: require('../../assets/map/marker-waste.png'),
};

/**
 * LES PICTOGRAMMES DE LIEU de la carte — un par categorie WIN.
 *
 * Meme raison d'etre que MARQUEURS_SIGNALISATION, et meme contrainte : les `require` sont
 * ecrits UN PAR UN parce que Metro les resout a la compilation et ne sait pas suivre un chemin
 * calcule. Une boucle produirait une table vide a l'execution, sans la moindre erreur.
 *
 * La cle est la categorie WIN ; `imageLieu` (src/map/placeIcons.ts) donne le nom de style
 * correspondant, et retombe sur `autre` pour tout ce qu'il ne connait pas.
 */
export const PICTOS_LIEUX: Record<string, number> = {
  pharmacie: require('../../assets/map/lieu-pharmacie.png'),
  hopital: require('../../assets/map/lieu-hopital.png'),
  clinique: require('../../assets/map/lieu-clinique.png'),
  medecin: require('../../assets/map/lieu-medecin.png'),
  ecole: require('../../assets/map/lieu-ecole.png'),
  universite: require('../../assets/map/lieu-universite.png'),
  mosquee: require('../../assets/map/lieu-mosquee.png'),
  administration: require('../../assets/map/lieu-administration.png'),
  banque: require('../../assets/map/lieu-banque.png'),
  poste: require('../../assets/map/lieu-poste.png'),
  commerce: require('../../assets/map/lieu-commerce.png'),
  restaurant: require('../../assets/map/lieu-restaurant.png'),
  cafe: require('../../assets/map/lieu-cafe.png'),
  hotel: require('../../assets/map/lieu-hotel.png'),
  station_service: require('../../assets/map/lieu-station_service.png'),
  parking: require('../../assets/map/lieu-parking.png'),
  garage: require('../../assets/map/lieu-garage.png'),
  immobilier: require('../../assets/map/lieu-immobilier.png'),
  transport: require('../../assets/map/lieu-transport.png'),
  sport: require('../../assets/map/lieu-sport.png'),
  autre: require('../../assets/map/lieu-autre.png'),
  boulangerie: require('../../assets/map/lieu-boulangerie.png'),
  /* Les memes, avec le lisere dore et l'etoile des adresses VIP. */
  'pharmacie-vip': require('../../assets/map/lieu-pharmacie-vip.png'),
  'hopital-vip': require('../../assets/map/lieu-hopital-vip.png'),
  'clinique-vip': require('../../assets/map/lieu-clinique-vip.png'),
  'medecin-vip': require('../../assets/map/lieu-medecin-vip.png'),
  'ecole-vip': require('../../assets/map/lieu-ecole-vip.png'),
  'universite-vip': require('../../assets/map/lieu-universite-vip.png'),
  'mosquee-vip': require('../../assets/map/lieu-mosquee-vip.png'),
  'administration-vip': require('../../assets/map/lieu-administration-vip.png'),
  'banque-vip': require('../../assets/map/lieu-banque-vip.png'),
  'poste-vip': require('../../assets/map/lieu-poste-vip.png'),
  'commerce-vip': require('../../assets/map/lieu-commerce-vip.png'),
  'restaurant-vip': require('../../assets/map/lieu-restaurant-vip.png'),
  'cafe-vip': require('../../assets/map/lieu-cafe-vip.png'),
  'hotel-vip': require('../../assets/map/lieu-hotel-vip.png'),
  'station_service-vip': require('../../assets/map/lieu-station_service-vip.png'),
  'parking-vip': require('../../assets/map/lieu-parking-vip.png'),
  'garage-vip': require('../../assets/map/lieu-garage-vip.png'),
  'immobilier-vip': require('../../assets/map/lieu-immobilier-vip.png'),
  'transport-vip': require('../../assets/map/lieu-transport-vip.png'),
  'sport-vip': require('../../assets/map/lieu-sport-vip.png'),
  'autre-vip': require('../../assets/map/lieu-autre-vip.png'),
  'boulangerie-vip': require('../../assets/map/lieu-boulangerie-vip.png'),
};
