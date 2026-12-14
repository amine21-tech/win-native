/**
 * ================================================================================
 * « ETES-VOUS ARRIVE ? » — UNE SEULE REPONSE, LUE PAR DEUX ECRANS
 * ================================================================================
 *
 * Le bandeau de navigation repondait a cette question tout seul (`const arrived = !nextManeuver`)
 * et l'ecran de carte ne la posait pas du tout. Depuis le document « Photo a l'arrivee » de
 * decembre, la CARTE PHOTO doit elle aussi savoir si l'on est arrive : sa maquette y met
 * << Vous etes arrive >> et un bouton << Terminer >>.
 *
 * DEUX FICHIERS QUI REPONDENT CHACUN DE SON COTE FINISSENT PAR NE PLUS DIRE LA MEME CHOSE.
 * Le jour ou la regle changerait — et elle a deja change une fois, le 14 decembre, quand la
 * manoeuvre a cesse d'etre franchie a trente metres du point (voir engagementVirage.ts) — l'un
 * des deux serait corrige et l'autre non. On verrait alors la carte annoncer l'arrivee pendant
 * que le panneau annonce encore un virage, ou l'inverse : deux verites a l'ecran, au moment ou
 * le conducteur cherche une porte.
 *
 * LA REPONSE EST DONC ECRITE ICI, UNE FOIS. Les deux fichiers l'appellent.
 *
 * ELLE NE REGARDE PAS LA DISTANCE, ET C'EST VOULU. La fin du trajet n'est pas un rayon autour
 * d'un point : c'est l'epuisement de la liste des manoeuvres. Valhalla termine toujours ses
 * itineraires par une manoeuvre d'arrivee ; tant qu'il en reste une a prendre, on n'est pas
 * arrive, meme a dix metres a vol d'oiseau de la destination — un immeuble, une voie rapide
 * parallele, et la porte est a cinq cents metres par la route. Et quand il n'en reste plus,
 * on est arrive, meme si le GPS place encore le vehicule a quarante metres.
 *
 * CE FICHIER N'IMPORTE RIEN — ni react, ni react-native, ni les types de l'itineraire. Il doit
 * pouvoir etre rejoue en terminal par un verificateur, comme engagementVirage.ts et
 * place/photoArrivee.ts.
 */

/**
 * Est-on arrive ? `prochaineManoeuvre` est la manoeuvre a venir, ou `null`/`undefined` quand
 * la liste est epuisee.
 *
 * `== null` ATTRAPE LES DEUX, `null` et `undefined` : le bandeau recoit `null` de la session de
 * navigation, l'ecran de carte peut recevoir `undefined` avant le premier calcul d'itineraire.
 * Les deux veulent dire la meme chose ici.
 */
export function arriveeAtteinte(prochaineManoeuvre: unknown): boolean {
  return prochaineManoeuvre == null;
}
