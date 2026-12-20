/**
 * LA QUEUE DE COMETE, ET LE DECOUPAGE DU TRACE — document « Effet comète » de décembre 2026.
 *
 * ================================================================================
 * POURQUOI CE FICHIER EXISTE, ET POURQUOI IL N'EST PAS DANS L'ECRAN
 * ================================================================================
 *
 * Le 20 decembre, le client a envoye une capture d'ecran de la v190 en pleine navigation : la
 * queue de comete etait la, et LE TRACE DEVANT LA FLECHE N'EXISTAIT PLUS. Pas pâle, pas
 * estompe : zero pixel vert au-dessus du vehicule, mesure sur l'image.
 *
 * CE QUI LES SEPARAIT. Les trois couches du trace (halo, bordure, ligne) etaient les seules a
 * porter un `line-gradient`. La queue, elle, est dessinee en couleurs unies — et c'est la seule
 * qui s'affichait. En apercu d'itineraire, avant de demarrer, les memes couches passent en
 * couleur unie, et la le trace s'affiche. Le degrade est donc ce qui tombe, et il tombe comme
 * MapLibre fait tomber une couche : en silence, sans erreur, sans rien.
 *
 * LA DECISION DU CLIENT, LE 20 DECEMBRE : << que le tracé reste de couleur vert foncé tel qu'il
 * l'était auparavant, et de façon continue, quel que soit l'endroit, la direction que l'on
 * prenne ; mais que l'arrière garde un effet comète tel qu'il est présenté sur la maquette. >>
 *
 * On ne repare donc pas le degrade : on le RETIRE du trace. Devant la fleche, une couleur unie,
 * que rien ne peut faire rejeter. Derriere, la comete, par le mecanisme qui a fait ses preuves
 * sur son telephone. Les bouchons, qui passaient par le degrade, passent par le meme mecanisme.
 *
 * Tout ce qui suit est PUR — des nombres en entree, des nombres en sortie — pour etre eprouve
 * sur un ordinateur plutot qu'au volant. Voir scripts/verifier-queue-comete.ts.
 */
import type { TraceMesurable } from './traceGeometrie';

/** Un point de l'itineraire : longitude, latitude. */
export type Point = [number, number];

/**
 * NOMBRE DE TRONÇONS DE LA QUEUE.
 *
 * Le document en propose << 6 à 8 >>. La v190 en a mis huit, et la capture du 20 decembre
 * montre pourquoi ce n'est pas assez : on voit les huit blocs, chacun avec sa largeur, et la
 * queue ressemble a une chenille plutot qu'a une trainee. Chaque raccord fait une marche d'un
 * douzieme de la largeur du trace, soit environ un pixel et demi a l'ecran.
 *
 * A vingt-quatre, la meme difference se repartit sur trois fois plus de raccords : la marche
 * tombe sous le demi-pixel et ne se distingue plus d'un amincissement continu. Le cout est
 * nul — vingt-quatre petits segments de six metres recalcules a chaque point GPS, la ou le
 * trace entier en compte des milliers.
 */
export const QUEUE_TRONCONS = 24;

/**
 * Opacite de reference du document : un dixieme.
 *
 * La courbe accentuee (voir EXPOSANT_OPACITE) y passe aux trois quarts de la queue, vers cent
 * quinze metres derriere la fleche, puis continue jusqu'au plancher. Le document decrit un
 * bout << presque transparent, environ 10 % >> : on y est, simplement plus tot, ce qui est
 * precisement ce que le client a valide sur maquette le 20 decembre.
 */
export const QUEUE_OPACITE_FIN = 0.1;

/** Epaisseur au bout de la queue : un tiers de celle du trace, valeur du document. */
export const QUEUE_EPAISSEUR_FIN = 1 / 3;

/** Longueur de la queue, en metres derriere la fleche. Valeur du document. */
export const QUEUE_COMETE_M = 150;

/**
 * LA VITESSE DE L'EXTINCTION — maquette validee par le client le 20 decembre 2026.
 *
 * Les trois valeurs du document (cent cinquante metres, un tiers d'epaisseur, un dixieme
 * d'opacite) disent OU la queue finit. Elles ne disent pas COMMENT on y arrive, et une
 * descente reguliere s'est averee ne rien montrer du tout : la queue reste franchement verte
 * sur les deux tiers de sa longueur, puis s'arrete net. Le client, maquette en main, a demande
 * << l'effet de l'arriere >> — une trainee qui s'eteint, pas un trait vert tronçonne.
 *
 * L'opacite descend donc en puissance : vite en sortant de la fleche, puis de plus en plus
 * doucement, de sorte que la moitie de la queue est deja a moins d'un tiers d'opacite. Le
 * plancher evite le zero absolu, qui ferait disparaitre le dernier tronçon d'un coup et
 * ramenerait la marche qu'on cherche a supprimer.
 *
 * L'epaisseur fait l'inverse : exposant plus petit que un, donc elle commence a s'amincir
 * TOT. Les deux courbes ensemble donnent le dessin de la maquette — un trait qui se pince et
 * se dilue en meme temps, et non un segment qui palit a largeur constante.
 */
export const EXPOSANT_OPACITE = 1.9;
export const EXPOSANT_EPAISSEUR = 0.7;

/**
 * Opacite du tout dernier tronçon. ELLE N'EST PAS UN PLANCHER.
 *
 * Elle l'a ete une heure, le 20 decembre : un simple  sous la courbe. Le verificateur
 * l'a refuse, et il avait raison — la courbe passait sous cette valeur avant la fin, si bien
 * que LES QUATRE DERNIERS TRONÇONS sortaient tous a la meme opacite. Le bout de la comete
 * redevenait un petit bloc uniforme de vingt-cinq metres, c'est-a-dire la marche d'escalier
 * qu'on venait de supprimer, en plus pale.
 *
 * La valeur est donc melangee a la courbe au lieu de la couper : l'opacite part de un, arrive
 * exactement ici, et decroit strictement entre les deux. Le dessin est celui que le client a
 * valide ; ce qui change est invisible a l'oeil et visible au calcul.
 */
export const QUEUE_OPACITE_BOUT = 0.05;

/**
 * Le point de l'itineraire situe a `metres` du depart, mesure LE LONG de la route.
 *
 * Recherche dichotomique et non balayage : cette fonction est appelee une cinquantaine de fois
 * par seconde (deux bornes par tronçon, vingt-quatre tronçons, plus le decoupage du trace), sur
 * des itineraires qui comptent des milliers de points. Un balayage lineaire ferait, lui,
 * plusieurs centaines de milliers de comparaisons par seconde pour le meme resultat.
 */
export function pointALaDistance(trace: TraceMesurable, metres: number): Point | null {
  const { cumulativeM, geometry } = trace;
  if (geometry.length < 2 || cumulativeM.length < 2) return null;
  const total = cumulativeM[cumulativeM.length - 1] ?? 0;
  const cible = Math.max(0, Math.min(Number.isFinite(metres) ? metres : 0, total));

  let bas = 0;
  let haut = cumulativeM.length - 1;
  while (haut - bas > 1) {
    const milieu = (bas + haut) >> 1;
    if ((cumulativeM[milieu] ?? 0) <= cible) bas = milieu;
    else haut = milieu;
  }

  const debut = cumulativeM[bas] ?? 0;
  const fin = cumulativeM[haut] ?? debut;
  const a = geometry[bas];
  const b = geometry[haut];
  if (!a || !b) return null;
  const part = fin > debut ? (cible - debut) / (fin - debut) : 0;
  return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
}

/**
 * La portion du trace entre deux distances depuis le depart, sommets intermediaires compris.
 *
 * LES SOMMETS INTERMEDIAIRES NE SONT PAS UN DETAIL : sans eux, une portion qui enjambe un
 * virage serait rendue par une corde — une ligne droite qui coupe a travers les maisons. C'est
 * la premiere chose a casser si l'on simplifie cette fonction.
 */
export function portionDuTrace(trace: TraceMesurable, deM: number, aM: number): Point[] {
  const { cumulativeM, geometry } = trace;
  const debut = pointALaDistance(trace, deM);
  const fin = pointALaDistance(trace, aM);
  if (!debut || !fin || !(aM > deM)) return [];
  const points: Point[] = [debut];
  for (let i = 0; i < geometry.length; i += 1) {
    const d = cumulativeM[i] ?? 0;
    if (d > deM && d < aM) points.push(geometry[i] as Point);
  }
  points.push(fin);
  return points;
}

/** Ce que porte un tronçon de queue : sa forme, son opacite, son epaisseur relative. */
export type Troncon = {
  points: Point[];
  /** Opacite, de 1 derriere la fleche a QUEUE_OPACITE_FIN au bout. */
  o: number;
  /** Epaisseur relative au trace, de 1 derriere la fleche a QUEUE_EPAISSEUR_FIN au bout. */
  f: number;
  /** Le dernier tronçon, le seul a porter un bout arrondi. */
  bout: boolean;
};

/**
 * Les tronçons de la queue, du plus proche de la fleche (plein) au bout (estompe).
 *
 * Au depart du trajet la queue est plus courte — il n'y a pas encore cent cinquante metres
 * derriere soi. Apres un recalcul, elle repart de zero, puisque la distance parcourue sur le
 * nouvel itineraire repart de zero.
 */
export function tronconsQueue(trace: TraceMesurable, parcouruM: number): Troncon[] {
  const longueur = Math.min(QUEUE_COMETE_M, Number.isFinite(parcouruM) ? parcouruM : 0);
  if (!(longueur >= 1)) return [];
  const pas = longueur / QUEUE_TRONCONS;
  const troncons: Troncon[] = [];
  for (let i = 0; i < QUEUE_TRONCONS; i += 1) {
    const points = portionDuTrace(trace, parcouruM - (i + 1) * pas, parcouruM - i * pas);
    if (points.length < 2) continue;
    const t = (i + 0.5) / QUEUE_TRONCONS;
    troncons.push({
      points,
      o: QUEUE_OPACITE_BOUT + (1 - QUEUE_OPACITE_BOUT) * (1 - t) ** EXPOSANT_OPACITE,
      f: 1 - (1 - QUEUE_EPAISSEUR_FIN) * t ** EXPOSANT_EPAISSEUR,
      bout: i === QUEUE_TRONCONS - 1,
    });
  }
  return troncons;
}

/**
 * CE QUI RESTE A PARCOURIR, et c'est lui qu'on dessine en vert foncé uni.
 *
 * Le trace etait jusqu'ici pose ENTIER, et la distinction entre le parcouru et le restant se
 * faisait par la couleur, calculee le long de la ligne. C'est ce calcul qui est tombe. Decouper
 * la geometrie rend la question sans objet : ce qui est derriere n'est plus dans la source, donc
 * aucune couleur n'a besoin de l'effacer, et la comete est seule a l'occuper — exactement la
 * maquette du client.
 *
 * Le decoupage repart de la position du vehicule, celle-la meme qui porte la queue : il n'y a
 * donc ni trou ni chevauchement au niveau de la fleche.
 */
export function resteAParcourir(trace: TraceMesurable, parcouruM: number): Point[] {
  const { cumulativeM, geometry } = trace;
  const total = cumulativeM[cumulativeM.length - 1] ?? 0;
  const depuis = Math.max(0, Math.min(Number.isFinite(parcouruM) ? parcouruM : 0, total));
  /* Rien de parcouru : on rend la geometrie telle quelle, sans la recopier point par point. */
  if (depuis <= 0) return geometry as Point[];
  const points = portionDuTrace(trace, depuis, total);
  /* Jamais une ligne vide ni un point seul : MapLibre ne dessine pas une ligne d'un point, et
   * le trace disparaitrait a l'arrivee — c'est-a-dire au moment ou le conducteur cherche le
   * dernier metre. */
  return points.length >= 2 ? points : (geometry.slice(-2) as Point[]);
}

/** Une bande de trafic, exprimee en fractions du trajet entier (comme le faisait le degrade). */
export type BandeTrafic = { debut: number; fin: number; couleur: string };

/** Une bande de trafic devenue une portion dessinable. */
export type PortionTrafic = { points: Point[]; couleur: string };

/**
 * LES BOUCHONS, DESSINES ET NON PLUS TEINTES.
 *
 * Ils vivaient dans le degrade du trace : la couleur d'un point etait celle de son bouchon s'il
 * y en avait un. Le degrade retire, il fallait les reloger — ils ne devaient pas disparaitre
 * avec lui. Ce sont maintenant de courtes portions posees PAR-DESSUS le trace vert, ce qui
 * revient au meme a l'ecran et ne peut plus entrainer le trace dans sa chute : une portion
 * fautive ne retire que sa propre couleur.
 *
 * Seul ce qui est DEVANT le vehicule est dessine : un bouchon deja traverse n'apprend plus rien
 * au conducteur, et la queue de comete occupe desormais cet espace.
 */
export function portionsTrafic(
  trace: TraceMesurable,
  bandes: readonly BandeTrafic[],
  parcouruM: number,
): PortionTrafic[] {
  const { cumulativeM } = trace;
  const total = cumulativeM[cumulativeM.length - 1] ?? 0;
  if (!(total > 0)) return [];
  const depuis = Math.max(0, Math.min(Number.isFinite(parcouruM) ? parcouruM : 0, total));
  const portions: PortionTrafic[] = [];
  for (const bande of bandes) {
    const deM = Math.max(bande.debut * total, depuis);
    const aM = Math.min(bande.fin * total, total);
    if (!(aM > deM)) continue;
    const points = portionDuTrace(trace, deM, aM);
    if (points.length < 2) continue;
    portions.push({ points, couleur: bande.couleur });
  }
  return portions;
}
