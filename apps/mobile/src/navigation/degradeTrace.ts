/**
 * Degrade du trace de navigation : progression ET trafic, en un seul degrade.
 *
 * POURQUOI UNE SEULE FONCTION PLUTOT QUE DEUX COUCHES SUPERPOSEES. MapLibre ne sait pas melanger
 * deux `line-gradient` sur la meme ligne, et poser une seconde ligne par-dessus ferait un
 * bourrelet a chaque raccord. On compose donc les deux informations dans le meme degrade : la
 * couleur d'un point est celle de son bouchon s'il y en a un, sinon celle de sa progression.
 *
 * LA METHODE. On ne balaie pas la ligne, on ne calcule que les POINTS DE RUPTURE — le vehicule,
 * et les deux bords de chaque bande de trafic. Entre deux ruptures la couleur ne change pas, et
 * MapLibre interpole. Une dizaine de paliers suffit donc a decrire un trajet de 300 km.
 *
 * CE FICHIER EST SEPARE DE L'ECRAN POUR POUVOIR ETRE EPROUVE. Les paliers d'une interpolation
 * doivent croitre STRICTEMENT : un seul palier qui ne progresse pas fait rejeter la couche
 * ENTIERE par MapLibre, et le trace disparait — sans message, sans erreur, sans rien. Le defaut
 * ne se verrait que sur un telephone, en pleine navigation. Voir scripts/verifier-degrade.ts.
 */

/** Ecart minimal entre deux paliers : assez petit pour que la transition paraisse nette. */
export const COUPURE = 0.0008;

/**
 * LONGUEUR DE LA QUEUE DE COMETE, en fraction du trajet. Valeur du client (3 novembre).
 *
 * Au-dela, le trace deja parcouru est completement transparent ; juste derriere le vehicule il
 * atteint son opacite maximale. C'est ce qui donne l'impression d'une comete : une tete pleine
 * qui avance, une trainee qui s'efface.
 *
 * CINQ POUR CENT DU TRAJET, ET NON UNE DISTANCE FIXE. C'est ce qu'ecrit le client, et c'est
 * discutable — sur trois cents kilometres la trainee fait quinze kilometres, sur deux
 * kilometres elle fait cent metres. Mais a l'ecran la carte suit le vehicule et le zoom change
 * avec la vitesse : une fraction du trajet donne justement une trainee de longueur a peu pres
 * CONSTANTE a l'ecran, la ou une distance fixe serait invisible sur un long trajet et
 * envahissante sur un court.
 */
export const QUEUE_COMETE_M = 150;

/**
 * ================================================================================
 * CENT CINQUANTE METRES, ET NON PLUS CINQ POUR CENT — document de decembre 2026
 * ================================================================================
 *
 * << Longueur de la queue : environ 150 m derriere la fleche (valeur unique, facile a
 * modifier). >> Le client tranche ainsi la question que le commentaire ci-dessus laissait
 * ouverte depuis le 3 novembre, et il la tranche contre la fraction.
 *
 * CE QUE LES CINQ POUR CENT DONNAIENT VRAIMENT, et c'est ce qui a du le decider : sur son
 * trajet d'essai, Tizi Ouzou -> Draa El Mizan, quarante et un kilometres font DEUX
 * KILOMETRES de trainee. A l'ecran, la carte suivant la voiture, cela ne ressemble plus a une
 * comete mais a une route verte qui ne finit jamais derriere soi.
 *
 * LE RAISONNEMENT DU 3 NOVEMBRE N'ETAIT PAS FAUX, IL ETAIT INCOMPLET. Une fraction donne bien
 * une trainee de longueur constante A L'ECRAN — mais seulement si le zoom suit la longueur du
 * TRAJET, ce qu'il ne fait pas : il suit la VITESSE. A 60 km/h on voit deux cents metres de
 * route, que le trajet fasse deux kilometres ou trois cents.
 *
 * ================================================================================
 * POURQUOI UN PLANCHER, ET POURQUOI IL NE SE VERRA JAMAIS EN ALGERIE
 * ================================================================================
 *
 * Le degrade n'est pas dessine point par point : MapLibre l'echantillonne dans une texture,
 * dont la largeur est calculee a partir de la longueur de la ligne et bornee par le materiel.
 * Une trainee trop courte par rapport au trajet tomberait entre deux echantillons et
 * dispararaitrait — sans message, comme toujours avec cette couche.
 *
 * JE N'AI PAS PU ETABLIR LA RESOLUTION EXACTE DU SDK ANDROID depuis ce depot : le wrapper
 * React Native ne fait que transmettre la propriete au moteur natif, et la valeur vit dans du
 * C++ qui n'y est pas. Plutot que de parier dessus, le plancher rend la question sans objet :
 * la trainee ne descend jamais sous un millieme du trajet.
 *
 * IL NE MORD QU'AU-DELA DE CENT CINQUANTE KILOMETRES. En deca — c'est-a-dire sur tous les
 * trajets de l'application, Alger-Bejaia compris — la trainee fait exactement les cent
 * cinquante metres demandes. Sur trois cents kilometres elle en fait trois cents, ce qui reste
 * une comete et non une route verte.
 */
export const QUEUE_PLANCHER = 0.001;

/**
 * La queue, en fraction du trajet, pour un trajet de `longueurM` metres.
 *
 * Zero pour une longueur inconnue ou nulle : sans longueur il n'y a pas de fraction a calculer,
 * et une trainee de longueur zero est exactement ce qu'on veut avant le premier metre parcouru.
 */
export function queueComete(longueurM: number): number {
  if (!Number.isFinite(longueurM) || longueurM <= 0) return 0;
  return Math.min(1, Math.max(QUEUE_COMETE_M / longueurM, QUEUE_PLANCHER));
}

/**
 * Opacite maximale de la trainee, juste derriere le vehicule.
 *
 * Elle ne monte pas a 1 : la trainee doit se distinguer du trace a parcourir, sans quoi on ne
 * verrait plus ou l'on en est — ce qui est tout l'interet de l'effet.
 *
 * LE CORRECTIF DU 8 NOVEMBRE DEMANDE 0,08, ET ON NE L'APPLIQUE PAS. C'est le seul point de ce
 * document qu'on laisse de cote, et la raison est ecrite dans ce depot : la trainee EST DEJA
 * DESCENDUE a 8 %, en octobre. Le chemin parcouru devenait alors une fenetre sur le fond de
 * carte, la nationale jaune d'OpenStreetMap reparaissait dessous, et le client l'a signale en
 * ces termes — << la ligne jaune transparait sous la ligne verte >>. C'est pour cela qu'elle a
 * ete remontee le 23 octobre.
 *
 * Le document se contredit d'ailleurs lui-meme : sa maquette montre une trainee vert clair
 * bien visible, que 8 % d'opacite ne donneraient jamais. La couleur demandee, #B4E6D2, est
 * appliquee exactement.
 *
 * ================================================================================
 * LE CLIENT A TRANCHE LE 28 NOVEMBRE, ET DANS L'AUTRE SENS : PLEINE OPACITE
 * ================================================================================
 *
 * Sa correction 2 donne le degrade en clair, avec les valeurs alpha de MapLibre :
 *
 *     stop(0f,   rgba(26, 92, 55, 0))      // debut : transparent
 *     stop(0.6f, rgba(26, 92, 55, 100))    // milieu : semi-opaque
 *     stop(1f,   rgba(26, 92, 55, 255))    // fin (fleche) : plein
 *
 * Deux cent cinquante-cinq, c'est-a-dire UN. La question posee depuis le 8 novembre — 0,08 ou
 * 0,6 ? — est donc reglee, et par le haut : juste derriere le vehicule, la trainee est pleine.
 * Elle s'efface ensuite jusqu'a disparaitre, ce qui est exactement ce que la montee lineaire
 * ci-dessous fait deja ; seul son sommet change.
 *
 * CE QU'ON NE REPREND PAS DE SON CODE, ET POURQUOI C'EST SIGNALE. Son `lineGradient` est pose
 * sur une couche qui ne contient QUE le trace parcouru : son << debut >> est donc le point de
 * depart du trajet, et le fondu s'etale sur tout ce qui a ete parcouru. Chez nous le degrade
 * est pose sur le trace ENTIER — c'est ce qui evite de redecouper la geometrie a chaque
 * seconde, et c'est le correctif du point 10 — et la trainee garde sa longueur de cinq pour
 * cent, SA valeur a lui du 3 novembre. Sur un trajet de trois cents kilometres, son degrade
 * ferait cent cinquante kilometres de fondu ; une comete a une queue courte.
 */
export const OPACITE_QUEUE = 1;

/**
 * Couleur hexadecimale diluee en rgba(). MapLibre n'accepte pas de teinter une couleur dans une
 * expression : il faut lui donner la couleur DEJA diluee.
 *
 * ELLE REFUSE CE QUI N'EST PAS UNE COULEUR HEXADECIMALE, et ce controle a une histoire.
 *
 * Jusqu'au 8 novembre cette fonction vivait dans l'ecran, sans controle. On lui a passe par
 * erreur une couleur deja au format `rgba(...)` : `parseInt('gba(13, 110, 79, 1)', 16)` rend
 * NaN, et NaN decale a droite vaut zero. Elle rendait donc `rgba(0, 0, 0, o)` — du NOIR — pour
 * toute la trainee derriere le vehicule, pendant trois versions, sans la moindre erreur.
 *
 * Une exception est brutale, et c'est le but. Un plantage avec un message clair se voit en dix
 * secondes ; une trainee noire sur une carte sombre ne se voit pas du tout. Les seuls appelants
 * passent des constantes de ROUTE_COLORS, donc le cas ne peut survenir que si quelqu'un refait
 * exactement la meme faute.
 */
export function rgba(hex: string, alpha: number): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) {
    throw new Error(
      `rgba() attend une couleur hexadecimale #rrggbb, et a recu « ${hex} ». ` +
        'Une couleur deja diluee ne doit pas etre rediluee : elle sortirait noire.',
    );
  }
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export type BandeTrafic = { debut: number; fin: number; couleur: string };

/** Une liste de paliers, telle que MapLibre l'attend : position, couleur, position, couleur… */
export type Paliers = (number | string)[];

export function paliersDuTrace(
  parcouru: string,
  avant: string,
  fait: number,
  bandes: BandeTrafic[],
  /** Applique une opacite a une couleur. Reçoit 0 pour transparent, 1 pour opaque. */
  teinter: (couleur: string, opacite: number) => string,
  /**
   * Longueur totale du trajet, en metres — la queue fait 150 m, et 150 m ne se dit en
   * `line-progress` que si l'on sait sur quelle longueur on les compte.
   *
   * Parametre OBLIGATOIRE, et non optionnel avec une valeur par defaut : un appel qui
   * l'oublierait doit refuser de compiler plutot que de rendre une trainee de longueur fausse
   * que personne ne verrait avant le volant.
   */
  longueurM: number,
  /**
   * SANS QUEUE DANS LE DEGRADE — document de decembre 2026, point 2.
   *
   * La queue de comete doit s'AMINCIR, et `line-gradient` ne sait faire varier que la couleur et
   * la transparence, jamais l'epaisseur. Elle est donc dessinee a part, en tronçons (voir
   * `queueCometeGeoJson` dans app/index.tsx). Avec `true`, ce degrade rend le trace parcouru
   * transparent des le vehicule ; devant, rien ne change. Par defaut : l'ancien comportement.
   */
  sansQueue = false,
): Paliers {
  const queue = sansQueue ? 0 : queueComete(longueurM);
  /**
   * OPACITE DE LA TRAINEE A LA POSITION x.
   *
   * Derriere le vehicule et au-dela de la queue : transparent — le trace parcouru disparait.
   * Dans la queue : montee lineaire jusqu'a l'opacite maximale, atteinte au vehicule.
   * Devant : opaque, toujours. C'est la demande centrale du client — << le degrade apparait
   * aussi DEVANT la fleche, trace flou et illisible >>.
   */
  const opaciteEn = (x: number): number => {
    if (x > fait) return 1;
    /* Sans queue et avant le premier metre : rien n'est encore parcouru, tout est plein. */
    if (sansQueue && fait <= 0) return 1;
    const debutQueue = fait - queue;
    if (x <= debutQueue) return 0;
    if (queue <= 0) return OPACITE_QUEUE;
    return ((x - debutQueue) / queue) * OPACITE_QUEUE;
  };

  const couleurEn = (x: number): string => {
    const bande = bandes.find((b) => x >= b.debut && x <= b.fin);
    const base = bande ? bande.couleur : x <= fait ? parcouru : avant;
    return teinter(base, opaciteEn(x));
  };

  const bornes = new Set<number>([0, 1]);
  if (fait > 0) {
    /* LES TROIS BORNES DE LA COMETE : la fin du transparent, la tete de la trainee, et le
     * premier point devant le vehicule. Sans la premiere, MapLibre interpolerait depuis le
     * debut du trajet et la trainee ferait toute la longueur de la route. */
    bornes.add(fait - queue);
    bornes.add(fait);
    bornes.add(fait + COUPURE);
  }
  for (const b of bandes) {
    bornes.add(b.debut - COUPURE);
    bornes.add(b.debut);
    bornes.add(b.fin);
    bornes.add(b.fin + COUPURE);
  }

  const paliers: Paliers = [];
  let dernier = -1;
  for (const brut of [...bornes].sort((a, b) => a - b)) {
    const x = Math.min(1, Math.max(0, brut));
    if (x <= dernier) continue;
    dernier = x;
    paliers.push(x, couleurEn(x));
  }
  return paliers;
}
