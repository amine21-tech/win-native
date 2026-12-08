import { jouerSources } from './lecteurClips';
import { CLES_DERIJA } from './voixDzRegles';
import type { CleVoix } from './voixKabRegles';

/**
 * ================================================================================
 * LA VOIX DERIJA — quatre-vingts enregistrements, livres le 7 decembre
 * ================================================================================
 *
 * POURQUOI DES CLIPS ALORS QU'ANDROID SAIT PARLER ARABE. Ce n'est pas la meme raison qu'en
 * tamazight. Android LIT l'arabe — `ar-DZ` existe sur la plupart des telephones vendus ici —
 * mais il le lit en arabe litteraire, avec les mots du journal televise. Le derija n'est pas
 * ca : << dour 3la limen >> n'est pas << انعطف يمينا >>. Un conducteur algerien comprend les
 * deux, mais il n'entend pas sa langue, et une voix enregistree se comprend mieux au volant
 * qu'une synthese, surtout dans le bruit d'un habitacle.
 *
 * ================================================================================
 * CE QUI MANQUE, ET CE QUI SE PASSE ALORS — LA DIFFERENCE AVEC LE TAMAZIGHT
 * ================================================================================
 *
 * QUATRE-VINGTS SUR QUATRE-VINGT-DOUZE. Douze phrases n'ont pas ete enregistrees : deux
 * paliers de distance et dix signalements. Voir docs/voix-derija-phrases-manquantes.pdf.
 *
 * ET ELLES NE SONT PAS DITES — meme regle qu'en tamazight, et il faut savoir qu'elle a tenu un
 * jour dans l'autre sens. Le 7 decembre, une phrase manquante passait a la synthese arabe : le
 * raisonnement etait qu'Android sait lire l'arabe, donc que le conducteur comprendrait, et
 * qu'une alerte muette coute plus cher qu'une alerte en arabe litteraire. Le client l'a essaye
 * au volant le 8 et tranche l'inverse, pour une raison qui ne se calcule pas depuis un bureau :
 * << le melange des deux voix nuit a l'originalite de WIN DZ >>. Une voix humaine qui devient
 * robot au milieu d'un trajet s'entend comme un defaut, pas comme une langue de secours.
 *
 * SEPT SIGNALEMENTS SUR ONZE SE TAISENT DONC : barrage, dos d'ane, trou, objet, incendie,
 * inondation, route barree. Ils restent AFFICHES, avec leur pictogramme et leur distance.
 *
 * ================================================================================
 * LE MESSAGE DE BIENVENUE A ETE REENREGISTRE — livre le 8 decembre
 * ================================================================================
 *
 * UN SEUL FICHIER A CHANGE, ET AUCUNE LIGNE DE CODE AVEC LUI. `bienvenue.wav` portait jusqu'ici
 * la piste numero 56 de la livraison du 7 decembre, reconnue a sa PLACE dans la liste et non a
 * son nom — les quatre-vingts prises sont arrivees numerotees, de << Track 1 >> a
 * << Track 80 >>. Le locuteur a renvoye celle-ci sous son vrai nom et en entier : trois
 * secondes au lieu de deux. Les octets d'hier restent dans l'historique du depot.
 *
 * CE QUI A ETE FAIT AU FICHIER, ET RIEN D'AUTRE. Il est arrive en AAC a 48 kHz ; il ressort au
 * format des soixante-dix-neuf autres — 16 kHz, mono, 16 bits — par le convertisseur du depot,
 * le meme pour tout le monde. Son niveau a ete baisse de 2,1 decibels : sa crete depassait le
 * plein d'echelle de un et demi pour cent, et son volume passait de vingt-huit pour cent
 * au-dessus de la famille. C'est la quatrieme regle donnee au locuteur — << la meme voix, la
 * meme distance, le meme volume >> ; une prise plus forte que les autres s'entend comme un
 * defaut de l'application. Apres cette baisse, sa valeur efficace tombe sur la moyenne exacte
 * des soixante-dix-neuf autres et plus aucun echantillon ne sature.
 *
 * LA REGLE ELLE-MEME EST DANS voixDzRegles.ts, qui n'importe rien : c'est la que vivent la
 * liste des quatre-vingts cles, celle des douze manquantes, et `clipsComplets` qui tranche.
 * Ce fichier-ci n'a plus qu'un role, celui que personne d'autre ne peut tenir : nommer les
 * quatre-vingts fichiers a Metro, un par un.
 *
 * ET ON NE DIT PAS LA MOITIE D'UNE PHRASE. << Dans 700 metres, tournez a droite >> est faite
 * de deux clips enchaines ; `d700m` manquant, l'annonce ENTIERE se tait, y compris << tournez a
 * droite >> qui est pourtant enregistre. Une demi-phrase est pire qu'un silence : elle laisse
 * le conducteur attendre une consigne qui ne viendra pas. C'est `clipsComplets` de
 * voixDzRegles.ts qui tranche, et voice.ts qui applique.
 *
 * ================================================================================
 * L'ORDRE DES PISTES EST UNE HYPOTHESE, ET ELLE EST ECRITE AILLEURS
 * ================================================================================
 *
 * Le locuteur a livre `untitled - Track 1.wav` a `Track 80.wav`, sans aucun nom. La
 * correspondance vient de l'ORDRE de lecture de la liste, et le raisonnement complet — ainsi
 * que les DEUX pistes dont la duree le contredit — est dans
 * scripts/convertir-voix-derija.py. C'est la, sur une seule ligne, que la correction se fera.
 *
 * LES `require` SONT ECRITS UN PAR UN, et c'est obligatoire : Metro les resout a la
 * COMPILATION et ne sait pas suivre un chemin calcule. Une boucle produirait un tableau vide a
 * l'execution, sans la moindre erreur.
 */
export const CLIPS_DZ: Record<(typeof CLES_DERIJA)[number], number> = {
  tournerDroite: require('../../assets/voix/dz/tournerDroite.wav'),
  tournerGauche: require('../../assets/voix/dz/tournerGauche.wav'),
  toutDroit: require('../../assets/voix/dz/toutDroit.wav'),
  demiTour: require('../../assets/voix/dz/demiTour.wav'),
  resterDroite: require('../../assets/voix/dz/resterDroite.wav'),
  resterGauche: require('../../assets/voix/dz/resterGauche.wav'),
  rondPoint: require('../../assets/voix/dz/rondPoint.wav'),
  sortie1: require('../../assets/voix/dz/sortie1.wav'),
  sortie2: require('../../assets/voix/dz/sortie2.wav'),
  sortie3: require('../../assets/voix/dz/sortie3.wav'),
  sortie4: require('../../assets/voix/dz/sortie4.wav'),
  sortieAutoroute: require('../../assets/voix/dz/sortieAutoroute.wav'),
  pont: require('../../assets/voix/dz/pont.wav'),
  tunnelEntree: require('../../assets/voix/dz/tunnelEntree.wav'),
  tunnelSortie: require('../../assets/voix/dz/tunnelSortie.wav'),
  d50m: require('../../assets/voix/dz/d50m.wav'),
  d100m: require('../../assets/voix/dz/d100m.wav'),
  d200m: require('../../assets/voix/dz/d200m.wav'),
  d300m: require('../../assets/voix/dz/d300m.wav'),
  d500m: require('../../assets/voix/dz/d500m.wav'),
  d1km: require('../../assets/voix/dz/d1km.wav'),
  d2km: require('../../assets/voix/dz/d2km.wav'),
  d5km: require('../../assets/voix/dz/d5km.wav'),
  d10km: require('../../assets/voix/dz/d10km.wav'),
  approcheDestination: require('../../assets/voix/dz/approcheDestination.wav'),
  arrivee: require('../../assets/voix/dz/arrivee.wav'),
  destinationDroite: require('../../assets/voix/dz/destinationDroite.wav'),
  destinationGauche: require('../../assets/voix/dz/destinationGauche.wav'),
  destinationToutDroit: require('../../assets/voix/dz/destinationToutDroit.wav'),
  attention: require('../../assets/voix/dz/attention.wav'),
  virageDangereux: require('../../assets/voix/dz/virageDangereux.wav'),
  ralentissez: require('../../assets/voix/dz/ralentissez.wav'),
  ralentir: require('../../assets/voix/dz/ralentir.wav'),
  zoneScolaire: require('../../assets/voix/dz/zoneScolaire.wav'),
  radar: require('../../assets/voix/dz/radar.wav'),
  accident: require('../../assets/voix/dz/accident.wav'),
  bouchon: require('../../assets/voix/dz/bouchon.wav'),
  travaux: require('../../assets/voix/dz/travaux.wav'),
  navigationDemarree: require('../../assets/voix/dz/navigationDemarree.wav'),
  navigationArretee: require('../../assets/voix/dz/navigationArretee.wav'),
  recalculEnCours: require('../../assets/voix/dz/recalculEnCours.wav'),
  itineraireRecalcule: require('../../assets/voix/dz/itineraireRecalcule.wav'),
  repriseItineraire: require('../../assets/voix/dz/repriseItineraire.wav'),
  nouvelItineraire: require('../../assets/voix/dz/nouvelItineraire.wav'),
  gpsPerdu: require('../../assets/voix/dz/gpsPerdu.wav'),
  gpsFaible: require('../../assets/voix/dz/gpsFaible.wav'),
  gpsRetrouve: require('../../assets/voix/dz/gpsRetrouve.wav'),
  internetPerdu: require('../../assets/voix/dz/internetPerdu.wav'),
  horsLigne: require('../../assets/voix/dz/horsLigne.wav'),
  bienvenue: require('../../assets/voix/dz/bienvenue.wav'),
  recherche: require('../../assets/voix/dz/recherche.wav'),
  ditesDestination: require('../../assets/voix/dz/ditesDestination.wav'),
  vousVoulezDire: require('../../assets/voix/dz/vousVoulezDire.wav'),
  plusieursResultats: require('../../assets/voix/dz/plusieursResultats.wav'),
  adresseIntrouvable: require('../../assets/voix/dz/adresseIntrouvable.wav'),
  hopital: require('../../assets/voix/dz/hopital.wav'),
  pharmacie: require('../../assets/voix/dz/pharmacie.wav'),
  protectionCivile: require('../../assets/voix/dz/protectionCivile.wav'),
  police: require('../../assets/voix/dz/police.wav'),
  stationService: require('../../assets/voix/dz/stationService.wav'),
  parking: require('../../assets/voix/dz/parking.wav'),
  restaurant: require('../../assets/voix/dz/restaurant.wav'),
  hotel: require('../../assets/voix/dz/hotel.wav'),
  banque: require('../../assets/voix/dz/banque.wav'),
  supermarche: require('../../assets/voix/dz/supermarche.wav'),
  mosquee: require('../../assets/voix/dz/mosquee.wav'),
  aeroport: require('../../assets/voix/dz/aeroport.wav'),
  arretBus: require('../../assets/voix/dz/arretBus.wav'),
  serrerDroite: require('../../assets/voix/dz/serrerDroite.wav'),
  serrerGauche: require('../../assets/voix/dz/serrerGauche.wav'),
  tournerFranchementDroite: require('../../assets/voix/dz/tournerFranchementDroite.wav'),
  tournerFranchementGauche: require('../../assets/voix/dz/tournerFranchementGauche.wav'),
  bretelle: require('../../assets/voix/dz/bretelle.wav'),
  bretelleDroite: require('../../assets/voix/dz/bretelleDroite.wav'),
  bretelleGauche: require('../../assets/voix/dz/bretelleGauche.wav'),
  insertion: require('../../assets/voix/dz/insertion.wav'),
  ferryEntree: require('../../assets/voix/dz/ferryEntree.wav'),
  ferrySortie: require('../../assets/voix/dz/ferrySortie.wav'),
  d400m: require('../../assets/voix/dz/d400m.wav'),
  d600m: require('../../assets/voix/dz/d600m.wav'),
};

/**
 * La table et la liste de reference ne peuvent pas se desynchroniser sans qu'on le sache :
 * `CLES_DERIJA` est le type des cles de `CLIPS_DZ`, donc une cle ajoutee a la liste sans son
 * `require` arrete le typecheck ici meme. Le sens inverse — un `require` sans cle dans la
 * liste — est tenu par verifier-voix-derija.py, qui compare les deux aux fichiers du disque.
 */
export { clipsComplets } from './voixDzRegles';

/** Joue une suite de clips DERIJA, en coupant ce qui parlait. */
export function jouerClipsDz(cles: readonly CleVoix[]): void {
  /* On filtre quand meme les absents : l'appelant est cense avoir demande `clipsComplets`
   * avant, mais une annonce a moitie jouee vaut mieux qu'un plantage au volant. */
  const sources = cles
    .map((c) => CLIPS_DZ[c as (typeof CLES_DERIJA)[number]])
    .filter((s): s is number => s !== undefined);
  jouerSources(sources);
}
