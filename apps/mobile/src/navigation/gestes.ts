/**
 * GESTES DE CONDUITE : quelle manoeuvre Valhalla correspond a quel mouvement du volant.
 *
 * POURQUOI CE FICHIER EXISTE A PART, sans React. La table vit ici pour pouvoir etre EPROUVEE
 * hors de l'application : importer le composant qui la dessine tire react-native-svg, puis
 * React Native, et aucun script ne peut plus la charger. Une fleche qui montre la mauvaise
 * direction est pourtant le defaut le plus grave d'une application de navigation — elle ne
 * plante pas, elle ne ralentit rien, elle est simplement fausse, et le conducteur la croit.
 *
 * Meme raison que alerteApproche.ts et traceGeometrie.ts.
 */

/**
 * Les six gestes que la main connait, plus l'arrivee.
 *
 * L'ARRIVEE N'EST PAS UN GESTE DU VOLANT, ET C'EST POURQUOI ELLE MANQUAIT — tableau des neuf
 * directions, document « Flèches FINAL v2 », decembre.
 *
 * Son tableau nomme neuf directions. Huit avaient leur fleche : tout droit, droite, gauche,
 * les deux legeres, le demi-tour, et les deux sorties — qui partagent volontairement le trace
 * du virage, parce que pour la main qui tient le volant << prendre la sortie a droite >> et
 * << tourner a droite >> sont le meme mouvement. La neuvieme, l'arrivee, n'en avait aucune.
 *
 * LE DEFAUT QUE CELA PRODUISAIT EST PRECIS. Valhalla envoie le type 4 — destination atteinte,
 * sans cote — et ce type n'etait pas dans la table : il tombait donc sur le defaut
 * << tout-droit >>. Dans les derniers metres, le bandeau dessinait une fleche qui MONTE au
 * moment ou la voix annonce << vous etes arrive >>. C'est le meme defaut que celui trouve le
 * 18 novembre sur les types 5 et 6, ou la fleche contredisait la phrase ; il restait sur le
 * seul type qui n'a pas de cote.
 *
 * LES TYPES 5 ET 6 NE CHANGENT PAS. << Votre destination est sur la droite >> garde sa fleche
 * a droite : la destination a un cote, c'est une information utile pour se garer, et c'est la
 * correction du 18 novembre. Seul le type sans cote recoit le trace d'arrivee.
 */
export type Geste =
  | 'tout-droit'
  | 'gauche'
  | 'droite'
  | 'legere-gauche'
  | 'legere-droite'
  | 'demi-tour'
  | 'arrivee';

/**
 * Manoeuvre Valhalla -> geste.
 *
 * Les numeros viennent de DirectionsLeg_Maneuver_Type, le meme tableau que celui des phrases
 * (voir instructions.ts). Tout ce qui n'est pas enumere est un « tout droit » : c'est le geste
 * qui ne fait rien faire, donc le moins dangereux a montrer par erreur.
 */
const GESTES: Record<number, Geste> = {
  2: 'droite', // depart vers la droite
  3: 'gauche',
  /* DESTINATION ATTEINTE, SANS COTE. Voir l'en-tete du type `Geste` : c'est le seul type
   * d'arrivee qui ne dit pas de quel cote se garer, et il retombait sur << tout droit >>. */
  4: 'arrivee',
  /* LA DESTINATION A UN COTE, ET LA FLECHE L'IGNORAIT — trouve le 18 novembre en confrontant
   * la table des gestes a celle des phrases, type par type.
   *
   * Le bandeau disait << Votre destination est sur la droite >> en dessinant une fleche qui
   * MONTE. Les deux tableaux sont justes pris separement ; personne ne les avait compares, et
   * le defaut ne se voit qu'a l'arrivee, au moment ou l'on cherche ou se garer. C'est
   * exactement le defaut que le client decrit — une fleche qui contredit sa phrase. */
  5: 'droite', // destination a droite
  6: 'gauche',
  9: 'legere-droite',
  10: 'droite',
  11: 'droite', // droite serree
  12: 'demi-tour',
  13: 'demi-tour',
  14: 'gauche', // gauche serree
  15: 'gauche',
  16: 'legere-gauche',
  18: 'droite', // sortie a droite
  19: 'gauche',
  20: 'droite', // rester a droite
  21: 'gauche',
  23: 'droite',
  24: 'gauche',
  27: 'droite',
};

export function gesteDeManoeuvre(type: number): Geste {
  return GESTES[type] ?? 'tout-droit';
}

/**
 * LES RONDS-POINTS N'ONT PAS DE FLECHE — decision du client, 21 decembre 2026, capture a
 * l'appui.
 *
 * CE QU'IL A VU. A quarante metres d'un rond-point, le bandeau annoncait << Entrez dans le
 * rond-point et prenez la 2e sortie >> en dessinant une fleche qui MONTE TOUT DROIT. Le type 26
 * de Valhalla — entrer dans un rond-point — n'etait dans aucune table : il tombait sur le geste
 * par defaut, celui qui ne fait rien faire. La fleche contredisait sa propre phrase, au moment
 * exact ou le conducteur arrive sur l'anneau.
 *
 * POURQUOI ON NE LA CORRIGE PAS, ON LA SUPPRIME. On pourrait croire qu'il suffit de dessiner la
 * bonne direction. Mais AUCUNE des sept formes ne dit la verite d'un rond-point : la sortie se
 * compte, elle ne se montre pas. << Prenez la 2e sortie >> peut geometriquement signifier tout
 * droit, a droite ou presque demi-tour selon l'anneau, et le meme rond-point se prend
 * differemment selon l'endroit ou on y entre. Une fleche juste pour un rond-point serait fausse
 * pour le suivant. Le client l'a tranche ainsi : << faire en sorte qu'il n'y ait pas
 * d'activation des fleches au niveau des ronds-points >>.
 *
 * LE TEXTE, LUI, RESTE — et il porte le seul renseignement qui compte, le NUMERO de la sortie.
 * C'est la phrase de Valhalla, qui est juste ; c'etait la fleche qui mentait. Sans fleche, elle
 * dispose en plus de toute la largeur du bandeau, la ou elle etait jusqu'ici serree en deux
 * lignes retrecies a cote d'un dessin faux.
 *
 * DEUX TYPES, ET NON UN. 26 est l'entree, 27 la sortie — << puis Quittez le rond-point >>, la
 * seconde ligne de sa capture. Les deux sont au niveau du rond-point ; n'en traiter qu'un
 * laisserait une fleche sur la ligne du dessous.
 *
 * (27 garde sa ligne dans la table des gestes au-dessus. Elle n'est plus lue pour le bandeau,
 * mais la table decrit des gestes du volant, pas ce qui s'affiche, et une entree retiree serait
 * une regle perdue le jour ou une autre partie de l'application la demandera.)
 */
export function estRondPoint(type: number): boolean {
  return type === 26 || type === 27;
}
