/**
 * ================================================================================
 * LE HALO DORE DES FLECHES — CORRECTIF AADOU, CORRECTION 1
 * ================================================================================
 *
 *   << Solution validee — Option ② : Halo dore pulsant.
 *      Couleur fleches : jaune dore #FFD700 (setColorFilter SRC_IN)
 *      Animation : halo lumineux pulsant autour des fleches (ObjectAnimator)
 *      Plus stable que AlphaAnimation — ne s'interrompt pas lors des mises a jour >>
 *
 * CE FICHIER N'IMPORTE RIEN, pour la meme raison que clignotement.ts et gestes.ts : un
 * verificateur lance par `npx tsx` ne sait pas charger `react-native`, il echoue sur un
 * `typeof` de react-native/index.js. Toute valeur qui doit etre EPROUVEE vit de ce cote-ci de
 * la frontiere. La lecon a deja coute deux verificateurs casses, le 29 novembre avec
 * NOMBRE_ETOILES et le 1er decembre avec initialesDe.
 *
 * ================================================================================
 * SON DIAGNOSTIC NE VAUT PAS POUR WIN, ET IL FAUT LE DIRE EN FACE
 * ================================================================================
 *
 * Il ecrit que le clignotement << s'interrompt lors des mises a jour de l'UI >>. C'est un
 * defaut REEL d'`AlphaAnimation`, qui est une animation de vue Android XML : elle est portee
 * par la View, et un `requestLayout` au mauvais moment la repart de zero.
 *
 * WIN N'UTILISE PAS AlphaAnimation. Son clignotement est une `Animated.Value` unique, declaree
 * au niveau du module — une par application, et non une par composant — et jouee avec
 * `useNativeDriver: true`, donc dans la couche graphique, hors du fil JavaScript. Elle ne
 * repart pas a chaque rendu, et le remontage d'un composant ne fait que s'abonner a une horloge
 * deja en marche. Voir useClignotementPartage.ts, qui porte la demonstration.
 *
 * SA SOLUTION RESTE BONNE, ET POUR UNE AUTRE RAISON QUE CELLE QU'IL DONNE. Le clignotement
 * actuel fait descendre la fleche a 0,2 d'opacite une demi-seconde sur deux. Or sa propre
 * correction du 28 novembre exige << alpha = 255 >> sur les fleches elles-memes, DANS TOUS LES
 * ETATS, et la regle du 24 novembre dit << jamais de fleche transparente, grise, invisible ou
 * reduite en opacite >>. Les deux se contredisaient depuis quinze jours : on ne peut pas
 * clignoter par l'opacite ET rester a pleine opacite.
 *
 * LE HALO TRANCHE CETTE CONTRADICTION. Ce qui pulse n'est plus la fleche, c'est un anneau
 * POSE AUTOUR D'ELLE. La fleche reste doree, pleine, lisible a chaque image — et le signal qui
 * attire l'oeil existe toujours. C'est ce que montre sa maquette de la page 1, ou la fleche est
 * franche et l'anneau large.
 *
 * ================================================================================
 * UN ANNEAU, ET NON UN DISQUE — LA OU SON CODE SE RETOURNE CONTRE LUI
 * ================================================================================
 *
 * Son Kotlin pose derriere chaque fleche un `@drawable/circle_gold` — un DISQUE plein, couleur
 * #FFD700 — et le fait passer de 0,9 d'opacite a 0.
 *
 * UN DISQUE DORE DERRIERE UNE FLECHE DOREE NE LAISSE RIEN VOIR. Au debut de chaque cycle, le
 * disque est a 0,9 : la fleche #FFD700 se trouve posee sur du #FFD700. Elle disparait pendant
 * la moitie du cycle, c'est-a-dire exactement ce que le document veut empecher.
 *
 * SA MAQUETTE, ELLE, DESSINE UN ANNEAU. Page 1 : un cercle dore EVIDE autour de la grande
 * fleche, un cadre arrondi autour de la miniature active. Le dessin dit l'inverse du code, et
 * c'est le dessin qui a raison. On suit le dessin.
 *
 * ET L'ANNEAU EST LA SEULE FORME QUI TIENNE SUR ANDROID. L'autre facon d'obtenir une lueur
 * serait une ombre portee doree — `shadowColor` + `shadowRadius`. Android les IGNORE l'un et
 * l'autre : seule `elevation` est rendue, et en gris. C'est ce qui a fait que le halo de la
 * carte VIP n'a jamais existe a l'ecran pendant une semaine, jusqu'au 1er decembre.
 *
 * ================================================================================
 * SES DEUX ECHELLES, ET POURQUOI ELLES NE SONT PAS RECOPIEES TELLES QUELLES
 * ================================================================================
 *
 *   << val scaleX = ObjectAnimator.ofFloat(haloView, View.SCALE_X, 1f, 1.6f) >>
 *
 * UN ANNEAU QUI PART DE LA TAILLE DE LA FLECHE ET GROSSIT DE SOIXANTE POUR CENT SORT DU
 * BANDEAU. La grande fleche occupe quatre-vingts points ; a 1,6 l'anneau en ferait cent
 * vingt-huit, soit vingt-quatre points de debordement de chaque cote. A droite, douze points
 * seulement la separent de la distance (<< 100 m >>) : l'anneau passerait DESSUS le chiffre
 * que le conducteur est en train de lire.
 *
 * LE RAPPORT DE 1,6 EST CONSERVE AU CENTIEME PRES, mais pose autrement : l'anneau commence a
 * 0,8 — plus petit que la fleche, serre autour d'elle — et finit a 1,28. 1,28 / 0,8 = 1,60,
 * son facteur exact. Il ne deborde plus que de onze points, ce que l'ecart de douze absorbe.
 *
 * C'est le meme raisonnement qu'au 28 novembre avec ses 72 dp, et qu'au 1er decembre avec ses
 * 86 dp : le nombre qu'il ecrit est juste dans SON dessin et faux dans le notre. On garde ce
 * qu'il veut obtenir, on recalcule ce qui le produit.
 */

/* --------------------------------------------------------------------------------------- */
/* LA COULEUR                                                                                */

/**
 * Le jaune dore des deux fleches, DANS LA ZONE DE DECLENCHEMENT SEULEMENT.
 *
 * << Couleur fleches : jaune dore #FFD700 >>. C'est un or plus clair et plus franc que les
 * trois ors de l'application (#F0B429, #C8880E, #7A4D00), et c'est voulu : ceux-la habillent
 * des cartes et des badges sur fond clair, celui-ci doit ressortir sur le vert sombre du
 * bandeau, a quatre-vingts kilometres a l'heure, vu du coin de l'oeil.
 */
export const OR_FLECHE = '#FFD700';

/**
 * Le blanc des fleches HORS zone, et de la miniature suivante en toutes circonstances.
 *
 * << Petite fleche SUIVANTE (sans badge) → blanche, inchangee >>, et << Apres le virage :
 * remettre blanc >>. La couleur doree n'est donc pas un habillage permanent : c'est elle qui
 * PORTE l'information << c'est maintenant >>. Doree tout le temps, elle ne dirait plus rien.
 */
export const BLANC_FLECHE = '#FFFFFF';

/* --------------------------------------------------------------------------------------- */
/* L'ANIMATION                                                                               */

/** << animator.duration = 1300 // 1.3 secondes par pulse >>. Un cycle complet du halo. */
export const HALO_MS = 1300;

/** << ObjectAnimator.ofFloat(haloView, View.ALPHA, 0.9f, 0f) >> : l'anneau nait franc. */
export const HALO_OPACITE_DEBUT = 0.9;
/** Et s'efface entierement : c'est ce qui donne l'onde qui part, plutot qu'un cadre qui respire. */
export const HALO_OPACITE_FIN = 0;

/** L'anneau commence SERRE autour de la fleche — voir l'en-tete pour le calcul. */
export const HALO_ECHELLE_DEBUT = 0.8;
/** Et finit a 1,28, soit exactement 1,6 fois 0,8 : son facteur, dans notre bandeau. */
export const HALO_ECHELLE_FIN = 1.28;

/** Le facteur d'agrandissement de son document, celui que le verificateur recalcule. */
export const HALO_FACTEUR = 1.6;

/* --------------------------------------------------------------------------------------- */
/* LE TRAIT                                                                                  */

/** Epaisseur de l'anneau de la grande fleche. Large, comme sur sa maquette. */
export const HALO_TRAIT = 3;
/** Celle de la miniature active : la meme proportion sur une fleche trois fois plus petite. */
export const HALO_TRAIT_MINI = 2;

/**
 * Rayon des coins de l'anneau de la miniature.
 *
 * SA MAQUETTE N'Y MET PAS UN CERCLE MAIS UN CARRE ARRONDI, et c'est juste : un cercle autour
 * d'une fleche de vingt-deux points laisse quatre coins vides qui le font paraitre flotter,
 * alors que le cadre epouse la miniature et son badge.
 */
export const HALO_RAYON_MINI = 8;

/* --------------------------------------------------------------------------------------- */
/* LA DUREE : LE HALO S'ETEINT AU VIRAGE, PLUS AU SEUIL - FLECHES v2, PAGE 2                 */

/**
 * ================================================================================
 * << LE HALO NE DURE QUE 2 A 3 SECONDES EN VILLE. TROP COURT POUR LE CONDUCTEUR. >>
 * ================================================================================
 *
 *   << Le halo DEMARRE quand distance <= seuil (50m ou 500m) - inchange.
 *     Le halo S'ARRETE quand le point GPS du virage est DERRIERE nous
 *     (begin_shape_index depasse). >>
 *
 * CE QU'IL DECRIT N'EST PAS UNE DUREE TROP COURTE, C'EST UN SEUIL QUI BOUGE SOUS LE HALO, et sa
 * deuxieme phrase le dit : << meme probleme a 500m sur route/autoroute SI LA VOITURE RALENTIT >>.
 *
 * Le seuil depend de la route : cinquante metres en agglomeration, cinq cents ailleurs. Il n'est
 * donc pas constant pendant une approche. Le halo s'allume a quatre cents metres sur une
 * nationale, la voiture ralentit en entrant dans le village, `aggloVitesse` bascule, le seuil
 * tombe a cinquante - et la condition << distance <= seuil >> redevient FAUSSE a trois cents
 * metres du virage. LE HALO S'ETEINT EN PLEINE APPROCHE, puis se rallume cinquante metres avant.
 * C'est un clignotement qu'aucune des deux regles ne demandait, et il arrive exactement la ou il
 * nuit le plus : a l'entree d'une agglomeration, quand le virage se prepare.
 *
 * SA SOLUTION EST UN VERROU, et elle est juste : une fois le halo allume pour une manoeuvre, il
 * le reste jusqu'a ce que cette manoeuvre soit DERRIERE le vehicule. La condition d'allumage ne
 * change pas d'un metre ; c'est la condition d'EXTINCTION qui passe d'une distance a un
 * franchissement.
 *
 * ================================================================================
 * SON `begin_shape_index` EST DEJA LA, SOUS UN AUTRE NOM
 * ================================================================================
 *
 * Son code Kotlin compare `indexShapeActuel > prochainManeuver.begin_shape_index`, et calcule le
 * premier avec une boucle sur tous les points du trace. Nous faisons DEJA les deux, dans
 * useNavigationSession : `located.segmentIndex >= next.shapeIndex` fait avancer `maneuverIndex`.
 *
 * DONC LA MANOEUVRE AFFICHEE CHANGE A L'INSTANT PRECIS OU SON INDEX EST DEPASSE. Il n'y a rien a
 * recalculer et aucune boucle a ecrire : il suffit de retenir POUR QUELLE MANOEUVRE le halo a ete
 * allume. Tant que c'est la meme, il brule ; des qu'elle change, il s'eteint.
 *
 * ET `shapeIndex` EST LA BONNE CLE, PAS LA POSITION DANS LA LISTE. Un recalcul d'itineraire
 * renumerote les manoeuvres : la premiere du nouveau trace porterait l'indice zero comme celle de
 * l'ancien, et un halo allume avant le detour resterait allume apres. L'index de forme, lui,
 * change avec le trace.
 */
export type EtatHalo = {
  /** La manoeuvre pour laquelle le halo a ete allume, par son index de forme. */
  readonly cle: number | null;
  readonly actif: boolean;
};

/** Halo eteint, aucune manoeuvre armee. L'etat de depart, et celui de l'arrivee. */
export const HALO_ETEINT: EtatHalo = { cle: null, actif: false };

/**
 * L'etat suivant du halo. Fonction PURE : meme entrees, meme sortie, aucun effet.
 *
 * ELLE EST IDEMPOTENTE, et ce n'est pas un detail de style : le verrou est applique pendant le
 * rendu, et React rend deux fois en mode strict. L'appliquer deux fois de suite avec les memes
 * entrees doit donner le meme resultat - c'est le cas, parce que `actif || seuilAtteint` ne
 * peut pas redescendre.
 *
 * @param cle         l'index de forme de la manoeuvre affichee, ou null (arrivee, pas de trace)
 * @param seuilAtteint `distance <= seuil` : SA condition d'allumage, inchangee
 */
export function prochainEtatHalo(
  precedent: EtatHalo,
  cle: number | null,
  seuilAtteint: boolean,
): EtatHalo {
  /* PLUS DE MANOEUVRE : plus de halo. L'arrivee et la perte du trace passent par ici, et le
   * verrou est remis a zero plutot que garde - sans quoi le halo d'un trajet se rallumerait
   * au premier rendu du suivant. */
  if (cle == null) return HALO_ETEINT;

  /* LA MANOEUVRE A CHANGE : la precedente est derriere nous, son halo s'eteint. La nouvelle
   * n'herite de rien - elle s'allume seulement si elle est DEJA dans sa propre zone, ce qui
   * arrive quand deux virages se suivent de pres. */
  if (precedent.cle !== cle) return { cle, actif: seuilAtteint };

  /* LA MEME MANOEUVRE : le verrou. Une fois vrai, `actif` ne redescend plus - c'est toute la
   * correction de sa page 2. */
  return { cle, actif: precedent.actif || seuilAtteint };
}
