/**
 * ================================================================================
 * LE TRACE RENDU PAR VALHALLA, ET LES POINTS QU'ON EN TIRE
 * ================================================================================
 *
 * Document « Routes barrées et Valhalla » (Aadou, décembre 2026), étape 2.
 *
 * ================================================================================
 * CE QUE LE DOCUMENT A CONSTATE, ET POURQUOI IL A RAISON
 * ================================================================================
 *
 *   << Test reel sur le serveur : une route est signalee "route barree" par 2 utilisateurs. Le
 *   symbole et le segment rouge-orange s'affichent bien sur la carte, mais un itineraire de A a
 *   B passe quand meme par cette route. Cause : Valhalla ne connait que la carte OpenStreetMap.
 *   Il n'est jamais informe des signalements stockes dans PostgreSQL. >>
 *
 * LE CONSTAT EST JUSTE, LA CAUSE EST PRESQUE JUSTE, ET LA NUANCE EST TOUT LE SUJET. Valhalla
 * SAIT deja refuser un point : `exclude_locations` fonctionne sur ce serveur — mesure faite le
 * 15 decembre sur Tizi Ouzou -> Draa El Mizan, 41,0 km sans exclusion et 52,5 km avec un seul
 * point exclu au milieu du trace. Ce n'est donc pas le moteur qui ignore les blocages.
 *
 * CE QUI MANQUE, C'EST QUI LUI DONNE LA LISTE. Elle venait du TELEPHONE : l'application charge
 * les signalements dans un rayon de cinq kilometres autour du conducteur (NEARBY_RADIUS_M) et
 * envoie ceux qui bloquent, dans le champ `avoid`. Le serveur, lui, n'en cherchait aucun.
 *
 * CINQ KILOMETRES AUTOUR DU DEPART NE COUVRENT PAS UN TRAJET DE QUARANTE. Mesure faite sur le
 * trajet exact du client, le 15 decembre, sur la base reelle : SIX routes barrees existent dans
 * ce corridor, dont cinq confirmees par deux temoins ou plus. La plus proche est a NEUF
 * kilometres du depart, les trois dernieres a vingt-huit. L'application en connaissait ZERO au
 * moment ou elle a demande l'itineraire. Elle n'a donc envoye aucun point a eviter, et le trajet
 * est passe droit sur les barrages — exactement ce que le client a vu a l'ecran.
 *
 * LE BLOCAGE FINISSAIT PAR AGIR, MAIS TROP TARD : en roulant, le conducteur entre dans la bulle
 * des cinq kilometres, le signalement se charge, et le recalcul silencieux le detourne. A ce
 * moment-la il a peut-etre deja pris la bretelle d'autoroute qu'il faudra redescendre. Un GPS
 * qui corrige a neuf kilometres de la coupure n'est pas un GPS qui en tient compte.
 *
 * ================================================================================
 * CE FICHIER N'IMPORTE RIEN
 * ================================================================================
 *
 * Ni fetch, ni drizzle, ni fastify. C'est la regle des fichiers de regles de ce depot
 * (engagementVirage.ts, place/photoArrivee.ts, shared/probation.ts) : une regle qu'on ne peut
 * eprouver qu'en deployant n'est pas eprouvee. Les trois fonctions ci-dessous se rejouent dans
 * un terminal, sur des traces ecrites a la main.
 */

/** Un point, dans l'ordre de Valhalla et de GeoJSON : longitude d'abord. */
export type PointLonLat = readonly [number, number];

/**
 * LE PLAFOND D'EXCLUSIONS. Valhalla en accepte cinquante par defaut
 * (`service_limits.max_exclude_locations`) ; le document plafonne a quarante, et on garde son
 * chiffre : dix de marge pour les points que le telephone envoie deja de son cote, qui
 * s'ajoutent a ceux-ci dans la meme requete.
 */
export const MAX_EXCLUS = 40;

/**
 * COMBIEN DE FOIS ON REVERIFIE. Le trace de contournement peut croiser un AUTRE barrage — c'est
 * le cas du corridor de Draa El Mizan, qui en porte six. Trois passes, du document.
 *
 * TROIS ET NON << JUSQU'A CE QU'IL N'Y EN AIT PLUS >> : chaque passe est un appel reseau de
 * plus, et un conducteur qui attend son itineraire compte les secondes. Au-dela de trois
 * detours enchaines, le trajet n'est de toute facon plus celui qu'il avait en tete.
 */
export const MAX_PASSES = 3;

/**
 * RAYON D'ACCROCHAGE AU TRACE, EN METRES.
 *
 * Vingt-cinq, du document. C'est la distance en dessous de laquelle on considere qu'un
 * signalement est SUR le trace et non a cote. Elle est volontairement plus petite que les
 * trente-cinq metres de `projeterSurTrace` cote application : ici on decide d'EXCLURE une route
 * du calcul, la-bas on decide d'ANNONCER un obstacle. Exclure a tort coute un detour a tous les
 * conducteurs ; annoncer a tort ne coute qu'une phrase.
 */
export const RAYON_TRACE_M = 25;

/**
 * DECODE UN TRACE VALHALLA — polyligne encodee, precision 6.
 *
 * C'est l'algorithme de Google, avec un facteur d'un million au lieu de cent mille : Valhalla
 * rend ses formes en precision 6, et un decodage en precision 5 placerait le trace a mille
 * kilometres de l'Algerie sans jamais lever d'erreur. C'est le genre de defaut qu'un
 * verificateur attrape et qu'un oeil ne voit pas.
 *
 * TOLERANT AUX ENTREES ABIMEES : une chaine vide, tronquee ou non conforme rend une liste vide
 * ou partielle plutot qu'une exception. Ce decodage tourne dans le chemin d'un conducteur qui
 * attend son itineraire ; une exception ici lui couterait son trajet entier, pour un trace dont
 * on n'avait besoin que pour chercher des barrages.
 */
export function decoderPolyline6(encode: string): PointLonLat[] {
  const points: PointLonLat[] = [];
  let i = 0;
  let lat = 0;
  let lon = 0;
  while (i < encode.length) {
    let fini = false;
    for (const axe of [0, 1]) {
      let resultat = 0;
      let decalage = 0;
      let octet = 0;
      do {
        if (i >= encode.length) {
          fini = true;
          break;
        }
        octet = encode.charCodeAt(i) - 63;
        i += 1;
        resultat |= (octet & 0x1f) << decalage;
        decalage += 5;
      } while (octet >= 0x20);
      if (fini) break;
      const delta = resultat & 1 ? ~(resultat >> 1) : resultat >> 1;
      if (axe === 0) lat += delta;
      else lon += delta;
    }
    if (fini) break;
    points.push([lon / 1e6, lat / 1e6]);
  }
  return points;
}

/** Le trace complet d'une reponse Valhalla, toutes etapes bout a bout. */
export function traceDeLaReponse(reponse: unknown): PointLonLat[] {
  const trip = (reponse as { trip?: { legs?: { shape?: string }[] } } | null)?.trip;
  if (!trip?.legs) return [];
  const points: PointLonLat[] = [];
  for (const leg of trip.legs) {
    if (typeof leg?.shape === 'string') points.push(...decoderPolyline6(leg.shape));
  }
  return points;
}

/**
 * ALLEGE UN TRES LONG TRACE AVANT DE L'ENVOYER A POSTGIS.
 *
 * Le document prend un point sur n pour ne pas depasser trois mille : <<allege les tres longs
 * trajets>>. Tizi Ouzou -> Draa El Mizan en compte deja mille cinq cent vingt-deux ; Alger ->
 * Tamanrasset en compterait des dizaines de milliers, et la requete partirait en plusieurs
 * centaines de kilooctets de texte.
 *
 * LE DERNIER POINT EST TOUJOURS GARDE, et ce n'est pas un detail de symetrie : sans lui, la
 * ligne envoyee a PostGIS s'arreterait avant la destination, et un barrage dans les derniers
 * metres — le plus penible de tous, celui qui empeche d'arriver — ne serait jamais trouve.
 *
 * LE PAS NE CREE PAS DE TROU DANS LA LIGNE : on joint les points retenus en une LINESTRING, donc
 * le segment saute d'un point au suivant en ligne droite. Sur une route qui tourne, la corde
 * s'ecarte de la chaussee — c'est pourquoi le pas reste petit (un sur deux, un sur trois) sur
 * tout trajet realiste, et que le rayon de vingt-cinq metres absorbe le reste.
 */
export function allegerTrace(points: readonly PointLonLat[], maximum = 3000): PointLonLat[] {
  if (points.length <= maximum) return [...points];
  const pas = Math.ceil(points.length / maximum);
  const retenus = points.filter((_, k) => k % pas === 0);
  const dernier = points[points.length - 1];
  if (dernier && retenus[retenus.length - 1] !== dernier) retenus.push(dernier);
  return retenus;
}

/**
 * LA LIGNE, AU FORMAT QUE POSTGIS ATTEND (EWKT, lon lat).
 *
 * `null` SOUS DEUX POINTS : une << ligne >> d'un seul point n'est pas une ligne, et PostGIS
 * refuserait la requete entiere. Cela arrive pour de vrai — un itineraire d'un metre, une
 * reponse tronquee — et cela ne doit pas coûter son trajet au conducteur.
 */
export function ligneWkt(points: readonly PointLonLat[]): string | null {
  if (points.length < 2) return null;
  return `SRID=4326;LINESTRING(${points.map(([lon, lat]) => `${lon} ${lat}`).join(',')})`;
}

/**
 * UN PETIT CARRE AUTOUR D'UN POINT, POUR `exclude_polygons`.
 *
 * ================================================================================
 * POURQUOI UN POLYGONE APRES UN POINT, ET NON A LA PLACE
 * ================================================================================
 *
 * Etape 5 du document : << si le blocage n'est evite que dans un sens, utiliser exclude_polygons
 * avec un petit polygone (demi-cote 10 m) >>. Il avait raison de la prevoir, et voici ce qui la
 * rend necessaire, mesure sur le serveur le 17 decembre.
 *
 * `exclude_locations` RATTACHE LE POINT A UNE ARETE, ET CHOISIT LAQUELLE. Une contre-allee, un
 * trottoir, le sens oppose, une voie de desserte : s'il se rattache a l'une d'elles, la
 * nationale reste ouverte et l'itineraire ne bouge pas d'un metre. Un polygone, lui, retire
 * TOUTES les aretes qui le traversent, dans les deux sens, quelle que soit la voie.
 *
 * DIX METRES, ET CENTRE SUR LA PROJECTION. Le carre est pose sur le point du TRACE le plus
 * proche du barrage, pas sur le point signale : centre sur un signalement depose a douze metres
 * de la chaussee, un carre de dix metres de demi-cote ne toucherait meme pas la route. Et il
 * reste petit pour ne pas emporter le detour avec le barrage — un polygone trop large rendrait
 * le trajet introuvable, et le conducteur n'aurait plus d'itineraire du tout.
 */
export function petitPolygone(
  point: PointLonLat,
  demiCoteM = 10,
): PointLonLat[] {
  const [lon, lat] = point;
  const dLat = demiCoteM / 111_320;
  const dLon = demiCoteM / (111_320 * Math.max(0.1, Math.cos((lat * Math.PI) / 180)));
  return [
    [lon - dLon, lat - dLat],
    [lon + dLon, lat - dLat],
    [lon + dLon, lat + dLat],
    [lon - dLon, lat + dLat],
    [lon - dLon, lat - dLat],
  ];
}
