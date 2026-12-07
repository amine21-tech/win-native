import type { PlacePhoto } from '../shared';

/**
 * ================================================================================
 * LA PHOTO DU LIEU A L'ARRIVEE — document « Flèches v2 », page 3
 * ================================================================================
 *
 *   << Dans les derniers metres avant la destination finale, si une photo du lieu a ete
 *   enregistree par un utilisateur WIN, cette photo s'affiche a l'ecran.
 *   Seuil d'affichage : <= 50 m de la destination finale.
 *   Si plusieurs photos : afficher la plus recente, ou la mieux notee (upvotes communaute).
 *   Si aucune photo : comportement actuel inchange — marqueur drapeau standard.
 *   Affichage : panneau photo en overlay, largeur pleine, hauteur ~160dp, en haut du bandeau.
 *   Disparition : le panneau reste jusqu'a ce que le conducteur ferme la navigation ou
 *   s'eloigne > 100 m. >>
 *
 * CE FICHIER N'IMPORTE RIEN DE react-native, comme haloFleche.ts et flecheOpposee.ts et pour
 * la meme raison : la regle a deux seuils et une memoire, c'est-a-dire exactement la forme
 * qu'on ne sait pas essayer a la main. Un panneau qui reste collé a l'ecran apres l'arrivee,
 * ou qui disparait a cinquante-et-un metres, ne se voit qu'en roulant. Un script, lui, peut
 * rejouer cent positions en une seconde.
 *
 * ================================================================================
 * DEUX SEUILS ET NON UN, DONC UN VERROU — c'est la meme forme que le halo de la page 2
 * ================================================================================
 *
 * Il APPARAIT a cinquante metres et DISPARAIT a cent. Entre les deux, son etat depend de ce
 * qu'il etait avant : a soixante-dix metres le panneau est affiche si l'on vient de
 * l'approche, et absent si l'on arrive de loin. C'est une hysteresis, et c'est ce qu'il
 * demande mot pour mot — un seul seuil ferait battre le panneau a chaque oscillation du GPS,
 * qui vaut couramment dix metres en ville.
 *
 * LA REGLE EST DONC UNE FONCTION DE L'ETAT PRECEDENT, pas de la seule distance. Elle est pure
 * et idempotente, comme `prochainEtatHalo` : React rend deux fois en mode strict, et deux
 * applications de suite doivent donner le meme resultat qu'une seule.
 */

/** << Seuil d'affichage : <= 50 m de la destination finale >>. */
export const ARRIVEE_PHOTO_M = 50;

/** << Le panneau reste jusqu'a ce que le conducteur [...] s'eloigne > 100 m >>. */
export const ARRIVEE_PHOTO_OUBLI_M = 100;

/**
 * << hauteur ~160dp >>.
 *
 * LE TILDE EST LE SIEN, et je le prends au mot : cent soixante points, pas un calcul. La
 * largeur est pleine, donc la photo est rognee a cette hauteur quelle que soit sa forme —
 * c'est ce que fait Google Maps, et c'est ce qui garantit que le bandeau ne change pas de
 * taille selon la photo trouvee.
 */
export const ARRIVEE_PHOTO_HAUTEUR = 160;

/** L'etat du panneau d'arrivee, d'un rendu au suivant. */
export type EtatPhotoArrivee = { readonly affiche: boolean };

export const PHOTO_ARRIVEE_FERMEE: EtatPhotoArrivee = { affiche: false };

/**
 * L'etat suivant du panneau.
 *
 * `distanceM` EST LA DISTANCE A LA DESTINATION FINALE, non a la prochaine manoeuvre. Les deux
 * existent dans la session de navigation et se confondent facilement : la seconde retombe a
 * zero a chaque virage, et le panneau apparaitrait donc a chaque carrefour du trajet.
 *
 * `aUnePhoto` A FAUX FERME LE PANNEAU, quelle que soit la distance : << Si aucune photo :
 * comportement actuel inchange >>. Un panneau vide a l'arrivee serait pire que pas de panneau.
 *
 * `navigation` A FAUX LE FERME AUSSI : << jusqu'a ce que le conducteur ferme la navigation >>.
 * Sans cela, le panneau du trajet precedent se rallumerait au premier rendu du suivant —
 * exactement le defaut que le verrou du halo a d'abord eu.
 */
export function prochainEtatPhotoArrivee(
  precedent: EtatPhotoArrivee,
  entree: {
    readonly navigation: boolean;
    readonly aUnePhoto: boolean;
    readonly distanceM: number | null;
  },
): EtatPhotoArrivee {
  if (!entree.navigation || !entree.aUnePhoto) return PHOTO_ARRIVEE_FERMEE;
  if (entree.distanceM == null) return precedent;
  if (entree.distanceM <= ARRIVEE_PHOTO_M) return { affiche: true };
  if (entree.distanceM > ARRIVEE_PHOTO_OUBLI_M) return PHOTO_ARRIVEE_FERMEE;
  return precedent;
}

/**
 * ================================================================================
 * LAQUELLE DES PHOTOS — << la plus recente, ou la mieux notee (upvotes communaute) >>
 * ================================================================================
 *
 * LES UPVOTES N'EXISTENT PAS, ET JE NE LES INVENTE PAS. La table `place_photos` ne porte
 * aucune note, aucun vote, aucun compteur : il n'y a rien a trier. Sa phrase offre deux
 * possibilites avec un << ou >> ; c'est la premiere qui est appliquee. Le jour ou les votes
 * existeront, c'est ici qu'ils entreront, et le choix se lira dans ce seul fichier.
 *
 * << PHOTOS COMMUNAUTE WIN UNIQUEMENT >> : une photo posee par l'administration est ecartee —
 * c'est le champ `communaute`, un booleen que le serveur calcule depuis `uploaded_by`.
 *
 * UN SERVEUR PLUS ANCIEN NE RENVOIE NI L'UN NI L'AUTRE DE CES DEUX CHAMPS, et la fonction
 * continue de rendre une photo : celle de `position` zero, celle que la fiche montre en
 * premiere. Mieux vaut la bonne photo sans sa date que pas de photo du tout, et la selection
 * exacte s'applique des que le deploiement est fait. C'est la meme tolerance que `videoUrl`.
 */
export function photoDuLieuALArrivee(
  photos: readonly PlacePhoto[] | null | undefined,
): PlacePhoto | null {
  if (!photos || photos.length === 0) return null;

  /* `communaute` A `false` est un refus ; a `null` ou absent, c'est un serveur qui ne sait pas
   * encore repondre, et on ne jette pas la photo pour autant. */
  const candidates = photos.filter((p) => p.communaute !== false);
  if (candidates.length === 0) return null;

  /* LA PLUS RECENTE, quand les dates sont la. `Date.parse` rend NaN sur une chaine illisible :
   * une telle photo est traitee comme sans date, donc classee apres celles qui en ont une. */
  const horodatee = (p: PlacePhoto): number => {
    const t = p.createdAt == null ? NaN : Date.parse(p.createdAt);
    return Number.isNaN(t) ? -Infinity : t;
  };

  /* A EGALITE — aucune date, ou deux dates identiques — C'EST `position` QUI TRANCHE, donc
   * l'ordre de la fiche. Un tri sans second critere laisserait l'ordre d'arrivee du serveur
   * decider, et le panneau changerait de photo d'un lancement a l'autre. */
  return [...candidates].sort((a, b) => horodatee(b) - horodatee(a) || a.position - b.position)[0] ?? null;
}

/**
 * ================================================================================
 * << Photo WIN · il y a 2 jours >>
 * ================================================================================
 *
 * CETTE FONCTION NE REND PAS UNE PHRASE, ELLE REND UN COMPTE ET UNE UNITE. La phrase est
 * ecrite par i18next, dans les cinq langues, avec le pluriel de chacune — l'arabe en compte
 * six, et une chaine assemblee ici en francais serait fausse partout ailleurs.
 *
 * `null` QUAND LA DATE MANQUE : le panneau affiche alors << Photo WIN >> seul. C'est le cas du
 * serveur qui n'a pas encore ce deploiement, et une date inventee serait pire qu'une absence.
 */
export type AgePhoto = { readonly unite: 'jour' | 'heure' | 'minute'; readonly valeur: number };

export function agePhoto(createdAt: string | null | undefined, maintenant: number): AgePhoto | null {
  if (createdAt == null) return null;
  const pose = Date.parse(createdAt);
  if (Number.isNaN(pose)) return null;

  /* UNE DATE DANS LE FUTUR DONNE << il y a 0 minute >> ET NON UN NOMBRE NEGATIF. L'horloge du
   * telephone peut etre en avance sur celle du serveur de quelques minutes, et un
   * << il y a -3 minutes >> au volant est le genre de detail qui fait douter de tout le reste. */
  const minutes = Math.max(0, Math.floor((maintenant - pose) / 60000));
  if (minutes < 60) return { unite: 'minute', valeur: minutes };
  const heures = Math.floor(minutes / 60);
  if (heures < 24) return { unite: 'heure', valeur: heures };
  return { unite: 'jour', valeur: Math.floor(heures / 24) };
}
