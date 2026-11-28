/**
 * ================================================================================
 * L'AGGLOMERATION DEDUITE DE LA VITESSE REELLE — proposition du client, 27 novembre
 * ================================================================================
 *
 *   << Je vais te donner une autre interpretation, je vais essayer d'utiliser une autre
 *   methode, c'est-a-dire qu'en dessous de 60 km/h, en general, c'est dans les... >>
 *
 * POURQUOI CETTE METHODE, APRES DEUX ESSAIS RATES SUR LE TERRAIN.
 *
 * `agglomeration.ts` repond << sommes-nous en ville ? >> en regardant ce que la CARTE dessine
 * autour du vehicule : du bati, une rue nommee, un commerce, une localite. Cette lecture est
 * juste — ses regles sont rejouees cas par cas dans les verificateurs — et elle reste
 * impuissante la ou OpenStreetMap ne contient rien. A Azeffoun, a Jijel, dans la plupart des
 * villages de Kabylie, il n'y a ni polygone de bati, ni landuse residentiel, ni rue nommee : la
 * carte ne SAIT pas que la ville existe, donc la detection repond non, et la grande fleche
 * clignote cinq cents metres avant un carrefour de village.
 *
 * LA VITESSE, ELLE, NE DEMANDE RIEN A LA CARTE. Elle vient du GPS du telephone, elle existe
 * partout, et elle dit quelque chose de vrai : on ne traverse pas un village a quatre-vingt-dix
 * kilometres a l'heure. C'est tout l'interet de la proposition du client — elle est disponible
 * exactement la ou l'autre methode est aveugle.
 *
 * CE QU'ELLE NE DIT PAS, ET COMMENT ON S'EN PROTEGE.
 *
 *   UN BOUCHON SUR L'AUTOROUTE fait rouler a vingt kilometres a l'heure en rase campagne. Ce
 *   fichier ne tranche donc JAMAIS seul : `seuilClignotementM` ne lui pose la question qu'apres
 *   avoir ecarte l'autoroute et les voies rapides (voir grandAxe.ts, question 1 bis).
 *
 *   UN FEU ROUGE, UN RALENTISSEUR, UN VIRAGE font tomber la vitesse une seconde. On ne lit donc
 *   pas la vitesse instantanee mais la MEDIANE d'une fenetre de vingt secondes : il faut avoir
 *   roule lentement, pas avoir ralenti une fois. La mediane, et non la moyenne, parce qu'un
 *   seul point aberrant du GPS — ils existent, a l'entree d'un tunnel ou sous un pont —
 *   deplacerait une moyenne et ne deplace pas une mediane.
 *
 *   UNE VITESSE QUI OSCILLE AUTOUR DU SEUIL ferait clignoter puis s'eteindre la fleche d'un
 *   carrefour a l'autre. D'ou les deux seuils : on ENTRE en agglomeration sous soixante, on
 *   n'en SORT qu'au-dessus de soixante-quinze. Entre les deux, l'etat precedent tient.
 *
 * CE FICHIER NE CONNAIT NI REACT NI LA CARTE : il prend une liste de mesures et rend un
 * booleen, ce qui permet aux verificateurs de le charger directement et de rejouer un trajet
 * entier sans telephone.
 */

/** Sous cette vitesse mediane, on considere qu'on est en agglomeration. Valeur du client. */
export const SEUIL_AGGLO_KMH = 60;

/**
 * Au-dessus de cette vitesse mediane, on en ressort.
 *
 * L'ecart avec les soixante du client est volontaire et il est petit : c'est l'hysteresis qui
 * empeche la fleche de s'allumer et de s'eteindre a chaque variation autour du seuil. Entrer a
 * 60 reste exactement ce qu'il a demande ; sortir a 75 ne fait que retarder la sortie, jamais
 * l'entree.
 */
export const SEUIL_SORTIE_KMH = 75;

/** Largeur de la fenetre d'observation, en millisecondes. */
export const FENETRE_MS = 20_000;

/** En dessous de ce nombre de mesures dans la fenetre, on ne conclut rien. */
export const ECHANTILLONS_MIN = 4;

/** Une mesure du GPS : un instant, une vitesse. */
export type Echantillon = {
  /** Horodatage en millisecondes (celui de `Date.now()` ou du fix). */
  tMs: number;
  /** Vitesse mesuree, en kilometres par heure. */
  vitesseKmh: number;
};

/** Les mesures de la fenetre, les plus anciennes ecartees. Les valeurs absurdes sont jetees. */
export function fenetre(echantillons: readonly Echantillon[], maintenantMs: number): Echantillon[] {
  const debut = maintenantMs - FENETRE_MS;
  return echantillons.filter(
    (e) =>
      typeof e.vitesseKmh === 'number' &&
      Number.isFinite(e.vitesseKmh) &&
      e.vitesseKmh >= 0 &&
      e.tMs > debut &&
      e.tMs <= maintenantMs,
  );
}

/** La mediane des vitesses, ou `null` s'il n'y a rien a mediane. */
export function medianeKmh(echantillons: readonly Echantillon[]): number | null {
  if (echantillons.length === 0) return null;
  const tries = echantillons.map((e) => e.vitesseKmh).sort((a, b) => a - b);
  const milieu = Math.floor(tries.length / 2);
  /* Nombre pair : la moyenne des deux du milieu, comme le veut la definition. Avec un nombre
   * impair, `centre` est deja la valeur centrale.
   *
   * Les deux `?? null` ne sont pas une precaution de style : `noUncheckedIndexedAccess` est
   * actif dans ce projet, et TypeScript refuse de croire qu'un index calcule tombe dans le
   * tableau. La longueur a deja ete verifiee juste au-dessus. */
  const centre = tries[milieu] ?? null;
  if (tries.length % 2 !== 0) return centre;
  const avant = tries[milieu - 1] ?? null;
  if (avant === null || centre === null) return centre;
  return (avant + centre) / 2;
}

/**
 * Sommes-nous en agglomeration, d'apres la seule vitesse ?
 *
 * `etatPrecedent` est indispensable : c'est lui qui porte l'hysteresis. Au tout debut d'un
 * trajet il vaut `false` — on ne declare pas une ville avant d'avoir roule.
 */
export function aggloParVitesse(
  echantillons: readonly Echantillon[],
  maintenantMs: number,
  etatPrecedent: boolean,
): boolean {
  const recentes = fenetre(echantillons, maintenantMs);
  /* PAS ASSEZ DE MESURES : on garde ce qu'on avait. Au demarrage cela vaut `false`, donc la
   * carte et la classe de route decident seules — exactement comme avant ce fichier. */
  if (recentes.length < ECHANTILLONS_MIN) return etatPrecedent;

  const mediane = medianeKmh(recentes);
  if (mediane === null) return etatPrecedent;

  if (etatPrecedent) return mediane <= SEUIL_SORTIE_KMH;
  return mediane < SEUIL_AGGLO_KMH;
}

/** Ajoute une mesure et oublie celles qui sont sorties de la fenetre. Rend une NOUVELLE liste. */
export function ajouter(
  echantillons: readonly Echantillon[],
  mesure: Echantillon,
): Echantillon[] {
  return fenetre([...echantillons, mesure], mesure.tMs);
}
