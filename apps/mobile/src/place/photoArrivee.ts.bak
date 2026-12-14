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

/**
 * ================================================================================
 * CENT METRES ET NON CINQUANTE — document « Photo a l'arrivee », decembre 2026
 * ================================================================================
 *
 *   << La carte photo s'affiche a 100 m (au lieu de 50 m dans Fleches v2, pour laisser le
 *   temps de reconnaitre la facade). >>
 *
 *   << Pourquoi 100 m et pas 50 m ? A 50 km/h, 50 m = environ 4 secondes : trop court pour
 *   reconnaitre le lieu. A 100 m, le conducteur a le temps de reperer la facade. >>
 *
 * CINQUANTE METRES EXPLIQUENT SANS DOUTE POURQUOI LE CLIENT A CRU LA FONCTION ABSENTE. Elle
 * etait la depuis << Fleches v2 >>, mais elle ne s'ouvrait que dans les quatre dernieres
 * secondes — et seulement si l'on roulait jusqu'au point exact. Une fonction qu'on ne voit
 * jamais ne vaut pas mieux qu'une fonction qui n'existe pas.
 */
export const ARRIVEE_PHOTO_M = 100;

/**
 * << Elle reste jusqu'a la fin de la navigation, ou si le conducteur s'eloigne de plus de
 * 100 m. >>
 *
 * CENT METRES DE PLUS QUE LE SEUIL D'AFFICHAGE, DONC DEUX CENTS, et son propre code le dit
 * ainsi : `if (affichee && distanceM > 100f + 100f) masquerCarte()`. L'ECART EST LA RAISON
 * D'ETRE DE CE SECOND SEUIL. S'il valait cent comme le premier, le panneau battrait a chaque
 * oscillation du GPS — qui vaut couramment dix metres en ville — en s'allumant a cent et en
 * s'eteignant a cent-un. C'est le piege qu'on evite en montant les deux ensemble : changer
 * le seuil d'affichage sans changer celui d'oubli aurait transforme une hysteresis en
 * clignotant.
 */
export const ARRIVEE_PHOTO_OUBLI_M = 200;

/**
 * << On precharge la photo a 500 m de la destination. >>
 *
 * POUR QUE LA PHOTO SOIT DEJA LA QUAND LA CARTE S'OUVRE. Sans ce temps d'avance, le
 * conducteur verrait un cadre gris pendant que l'image descend du reseau — et son document
 * l'interdit : << Si la photo n'est pas chargee a 100 m, on n'affiche rien (pas de cadre
 * vide). >> Quatre cents metres separent le prechargement de l'affichage ; a cinquante
 * kilometres par heure, cela fait une demi-minute.
 */
export const ARRIVEE_PRECHARGE_M = 500;

/**
 * << Si une manoeuvre est annoncee dans les 30 m, la carte photo se reduit a une
 * miniature. >>
 *
 * LA SECURITE PASSE AVANT LA PHOTO, et c'est son propre encadre qui le dit : << La carte
 * photo ne bloque jamais la navigation : les consignes vocales et la fleche continuent. >>
 * Un dernier virage a prendre vaut mieux qu'une belle facade.
 */
export const ARRIVEE_REDUITE_MANOEUVRE_M = 30;

/**
 * << hauteur ~160dp >>.
 *
 * LE TILDE EST LE SIEN, et je le prends au mot : cent soixante points, pas un calcul. La
 * largeur est pleine, donc la photo est rognee a cette hauteur quelle que soit sa forme —
 * c'est ce que fait Google Maps, et c'est ce qui garantit que le bandeau ne change pas de
 * taille selon la photo trouvee.
 */
export const ARRIVEE_PHOTO_HAUTEUR = 160;

/**
 * Faut-il deja demander la photo au reseau ?
 *
 * SEPAREE DE L'AFFICHAGE, et volontairement sans memoire : precharger deux fois ne coute
 * rien (le cache d'images repond), tandis qu'un verrou de plus serait un etat de plus a
 * tenir juste. La question est seulement : suis-je assez pres pour que cela en vaille la
 * peine ?
 */
export function doitPrechargerPhoto(distanceM: number | null): boolean {
  return distanceM != null && distanceM <= ARRIVEE_PRECHARGE_M;
}

/**
 * La carte doit-elle se reduire a une miniature ?
 *
 * `null` veut dire qu'aucune manoeuvre n'est annoncee — et non qu'elle est a zero metre.
 * Confondre les deux ferait retrecir la carte en permanence sur les trajets sans virage.
 */
export function carteReduiteParManoeuvre(distanceManoeuvreM: number | null): boolean {
  return distanceManoeuvreM != null && distanceManoeuvreM <= ARRIVEE_REDUITE_MANOEUVRE_M;
}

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
 * LA MEME PHOTO QUE LA FICHE, ET C'EST UN CHANGEMENT DE REGLE
 * ================================================================================
 *
 *   << La meme que dans la fiche de l'adresse (meme composant, meme regle de choix, POUR NE
 *   JAMAIS AFFICHER DEUX PHOTOS DIFFERENTES). Regle : 1) la photo marquee "principale" par
 *   son auteur, sinon 2) la plus votee, sinon 3) la plus recente. >>
 *   (document « Photo a l'arrivee », decembre 2026)
 *
 * DEUX DOCUMENTS DU CLIENT SE CONTREDISENT ICI, ET IL FAUT LE DIRE. << Fleches v2 >>, page 3,
 * demandait << la plus recente >> — c'est ce que ce fichier appliquait. Celui de decembre
 * demande la photo de la FICHE, et donne sa raison : deux ecrans de la meme adresse ne
 * doivent pas montrer deux images differentes. Le second l'emporte parce qu'il explique
 * pourquoi, et parce que le premier ne contredisait rien.
 *
 * << PRINCIPALE >> EST `position` ZERO. Le serveur range les photos par `position`, et la
 * fiche les affiche dans cet ordre : la premiere du carousel EST celle que l'auteur a mise
 * en tete. Il n'existe pas de colonne `principale` separee, et en inventer une aurait demande
 * une migration pour redire ce que `position` dit deja.
 *
 * << LA PLUS VOTEE >> N'EXISTE PAS ENCORE, et je ne l'invente pas : aucun vote sur les photos
 * n'est stocke aujourd'hui. Le jour ou ils existeront, ils entreront entre les deux criteres
 * ci-dessous, et ce commentaire devra etre corrige en meme temps.
 *
 * LA DATE RESTE EN SECOND CRITERE, a egalite de `position` : sans elle, deux photos posees au
 * meme rang changeraient d'ordre d'un lancement a l'autre, au gre de ce que renvoie la base.
 *
 * << SOURCE : PHOTOS COMMUNAUTE WIN UNIQUEMENT >> : une photo posee par l'administration est
 * ecartee — c'est le champ `communaute`, que le serveur calcule depuis `uploaded_by`. UN
 * SERVEUR PLUS ANCIEN NE LE RENVOIE PAS DU TOUT, et la fonction rend alors toutes les photos :
 * mieux vaut la bonne photo sans son etiquette que pas de photo du tout.
 *
 * ELLE REND LA LISTE ENTIERE, ET NON UNE SEULE, parce que decembre ajoute le glissement :
 * << Les autres sont visibles en glissant la photo (points sous l'image). La meilleure
 * s'affiche en premier. >>
 */
export function photosDuLieuALArrivee(
  photos: readonly PlacePhoto[] | null | undefined,
): PlacePhoto[] {
  if (!photos || photos.length === 0) return [];

  const candidates = photos.filter((p) => p.communaute !== false);
  if (candidates.length === 0) return [];

  const horodatee = (p: PlacePhoto): number => {
    const t = p.createdAt == null ? NaN : Date.parse(p.createdAt);
    return Number.isNaN(t) ? -Infinity : t;
  };

  return [...candidates].sort((a, b) => a.position - b.position || horodatee(b) - horodatee(a));
}

/**
 * LA photo : la premiere de la liste ci-dessus.
 *
 * Gardee pour les appelants qui n'en veulent qu'une, et pour que la regle du choix n'existe
 * qu'a un seul endroit.
 */
export function photoDuLieuALArrivee(
  photos: readonly PlacePhoto[] | null | undefined,
): PlacePhoto | null {
  return photosDuLieuALArrivee(photos)[0] ?? null;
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
