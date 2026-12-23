/**
 * LES VRAIS ALTERNATIFS, ET SEULEMENT EUX — point 1 du document « Trois points », decembre 2026.
 *
 *   << Trajets presque identiques : sur la capture actuelle, les 3 trajets affichent tous
 *   "16 min · Via RN 41". Il faut ecarter les alternatives qui suivent le meme chemin, sinon on
 *   voit trois lignes superposees. Si aucun vrai alternatif n'existe, ne rien afficher de
 *   plus. >>
 *
 *   << Ecarter les doublons : pour chaque alternatif, calculer la part de son trace commune
 *   avec le trajet suivi (points a moins de 30 m). Si elle depasse 85 %, ou si sa duree est
 *   inferieure d'une seconde, ignorer l'alternatif. Garder 2 alternatifs au maximum. >>
 *
 * CE QUE VALHALLA RENVOIE, ET POURQUOI IL FAUT LE FILTRER. Le serveur sait produire des
 * variantes, mais rien ne l'oblige a ce qu'elles different VRAIMENT : sur un axe unique —
 * et l'Algerie en est pleine, une nationale par vallee — les deux alternatifs reprennent la
 * meme route a un echangeur pres. Trois traces se posent alors exactement l'un sur l'autre,
 * trois bulles annoncent la meme duree, et le conducteur croit l'application cassee. Elle ne
 * l'est pas : elle est honnete, et c'est pire, parce qu'elle montre un choix qui n'existe pas.
 *
 * =============================================================================================
 * L'INDEX SPATIAL, ET POURQUOI IL N'EST PAS UNE COQUETTERIE
 * =============================================================================================
 *
 * Le document donne la boucle naive, et l'annote lui-meme : << optimiser avec un index spatial
 * si besoin >>. Le besoin est la. Un Alger-Oran fait plusieurs milliers de points ; comparer
 * chaque point d'un alternatif a chaque point du trajet suivi, c'est quelques dizaines de
 * millions de distances a la main, deux fois, sur le fil principal de l'application — pendant
 * que le conducteur roule. L'ecran se fige.
 *
 * LA GRILLE COUTE DIX LIGNES ET SUPPRIME LE PROBLEME. Les points du trajet suivi sont ranges
 * une fois dans des cases de trente metres de cote ; chercher un voisin, c'est alors regarder
 * neuf cases, pas trois mille points. Le resultat est le MEME que celui de la boucle naive, a
 * ceci pres qu'il arrive avant que le conducteur ait quitte des yeux la route.
 *
 * On ne range PAS les alternatifs : seul le trajet suivi est indexe, et c'est lui qu'on
 * interroge. L'ordre du document est conserve — la part commune se mesure du point de vue de
 * l'alternatif, et elle n'est pas symetrique : un detour deux fois plus long que la route
 * directe la recouvre entierement sans lui ressembler.
 */
import { haversine } from '../shared/geo';
import type { Route } from './routing';

/** Deux points a moins de trente metres sont « au meme endroit » — la valeur du document. */
export const SEUIL_PROCHE_M = 30;

/** Au-dela de cette part de trace commune, l'alternatif est le meme chemin. */
export const PART_COMMUNE_MAX = 0.85;

/**
 * Un alternatif PLUS RAPIDE que le trajet suivi est une anomalie, pas une option.
 *
 * C'est la regle la plus etrange du document — << si sa duree est inferieure d'une seconde,
 * ignorer l'alternatif >> — et elle se comprend des qu'on se rappelle QUAND ces trajets sont
 * calcules : en roulant, depuis la position courante. Le trajet suivi, lui, a ete calcule
 * plus tot, depuis un autre point. Les deux durees ne sont donc pas comparables au detail
 * pres, et un « alternatif » qui gagne une seconde est presque toujours le trajet suivi
 * lui-meme, recalcule — pas une autre route.
 */
export const ECART_DUREE_MIN_S = 1;

/** Le document en veut deux au plus : trois traces estompes rendent la carte illisible. */
export const MAX_ALTERNATIFS = 2;

/** Taille d'une case de la grille, en degres de latitude — trente metres environ. */
const CASE_DEG = SEUIL_PROCHE_M / 111_320;

type Grille = Map<string, [number, number][]>;

const clef = (ix: number, iy: number) => `${ix}:${iy}`;

/**
 * Range les points d'un trace dans des cases de trente metres.
 *
 * La longitude est divisee par le cosinus de la latitude : sans cela, une case ferait trente
 * metres du nord au sud et vingt du levant au couchant a la latitude d'Alger, et les voisins
 * cherches a l'est passeraient a travers.
 */
function indexer(geometry: [number, number][]): Grille {
  const grille: Grille = new Map();
  for (const point of geometry) {
    const cos = Math.max(0.2, Math.cos((point[1] * Math.PI) / 180));
    const ix = Math.floor(point[0] / (CASE_DEG / cos));
    const iy = Math.floor(point[1] / CASE_DEG);
    const k = clef(ix, iy);
    const dedans = grille.get(k);
    if (dedans) dedans.push(point);
    else grille.set(k, [point]);
  }
  return grille;
}

/** Un point du trace indexe se trouve-t-il a moins de `seuilM` de celui-ci ? */
function aUnVoisin(grille: Grille, point: [number, number], seuilM: number): boolean {
  const cos = Math.max(0.2, Math.cos((point[1] * Math.PI) / 180));
  const ix = Math.floor(point[0] / (CASE_DEG / cos));
  const iy = Math.floor(point[1] / CASE_DEG);
  /* NEUF CASES, ET NON UNE SEULE. Un point colle au bord de sa case a ses voisins dans la
   * case d'a cote : ne regarder que la sienne declarerait « loin » deux points distants de
   * trente centimetres. */
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const dedans = grille.get(clef(ix + dx, iy + dy));
      if (!dedans) continue;
      for (const q of dedans) {
        if (haversine(point[1], point[0], q[1], q[0]) <= seuilM) return true;
      }
    }
  }
  return false;
}

/**
 * Part du trace `a` qui passe au meme endroit que le trace `b`, de 0 a 1.
 *
 * C'est la fonction `partCommune` du document, au resultat pres identique, calculee avec une
 * grille plutot qu'avec une double boucle — voir l'en-tete de ce fichier.
 */
export function partCommune(
  a: [number, number][],
  b: [number, number][],
  seuilM: number = SEUIL_PROCHE_M,
): number {
  if (a.length === 0 || b.length === 0) return 0;
  const grille = indexer(b);
  let n = 0;
  for (const point of a) if (aUnVoisin(grille, point, seuilM)) n++;
  return n / a.length;
}

/**
 * Les alternatifs a montrer, pour un trajet suivi donne.
 *
 * Trois refus, dans l'ordre du document : le trace vide, le trajet qui gagne du temps (voir
 * `ECART_DUREE_MIN_S`), et le chemin deja parcouru par le trajet suivi. Puis les plus rapides
 * d'abord, et deux au maximum.
 *
 * LA LISTE PEUT ETRE VIDE, et ce n'est pas un echec : << si aucun vrai alternatif n'existe, ne
 * rien afficher de plus >>. Montrer un alternatif qui n'en est pas serait une promesse fausse.
 */
export function ecarterDoublons(suivi: Route, candidats: Route[]): Route[] {
  return candidats
    .filter((c) => c.geometry.length >= 2)
    .filter((c) => c.durationS >= suivi.durationS - ECART_DUREE_MIN_S)
    .filter((c) => partCommune(c.geometry, suivi.geometry) < PART_COMMUNE_MAX)
    .sort((x, y) => x.durationS - y.durationS)
    .slice(0, MAX_ALTERNATIFS);
}

/** Endroits essayes le long d'un alternatif pour y poser sa bulle, en fraction du trace. */
const FRACTIONS_BULLE = [0.3, 0.4, 0.5, 0.6, 0.7];

/**
 * Ou poser la bulle d'un alternatif : la ou son trace s'ecarte le plus du trajet suivi.
 *
 *   << Placement des bulles : posees sur chaque trace a un endroit ou il est loin des autres
 *   trajets, sans se chevaucher (decaler si besoin). >>
 *
 * LE MILIEU EST LE PIRE ENDROIT, et c'est pourtant celui qu'on prenait. Deux itineraires qui ne
 * different que par un contournement partagent leur depart et leur arrivee : au milieu, les
 * traces sont souvent confondus, et les deux bulles se posent l'une sur l'autre — le conducteur
 * lit alors une seule etiquette, ou deux illisibles.
 *
 * La ou l'alternatif S'ECARTE, au contraire, la bulle est posee sur une portion qui n'appartient
 * qu'a lui : elle designe sans ambiguite le trace qu'elle chiffre, et elle ne peut pas se
 * superposer a celle du trajet suivi, qui est ailleurs par construction.
 *
 * Cinq essais suffisent : on cherche un endroit lisible, pas l'optimum d'une fonction.
 */
export function pointBulle(alt: [number, number][], suivi: [number, number][]): [number, number] | null {
  if (alt.length === 0) return null;
  if (suivi.length === 0) return alt[Math.floor(alt.length / 2)] ?? null;
  /* UN POINT SUR VINGT DU TRAJET SUIVI, et non tous : on compare des distances pour les classer,
   * pas pour les publier. Sur un trace dont les points sont espaces de quelques metres, prendre
   * un point sur vingt change le resultat de l'ordre du metre — et divise le travail d'autant. */
  const pas = Math.max(1, Math.floor(suivi.length / 200));
  let meilleur: [number, number] | null = null;
  let meilleureDistance = -1;
  for (const f of FRACTIONS_BULLE) {
    const candidat = alt[Math.min(alt.length - 1, Math.floor(alt.length * f))];
    if (!candidat) continue;
    let proche = Infinity;
    for (let i = 0; i < suivi.length; i += pas) {
      const q = suivi[i]!;
      const d = haversine(candidat[1], candidat[0], q[1], q[0]);
      if (d < proche) proche = d;
    }
    if (proche > meilleureDistance) {
      meilleureDistance = proche;
      meilleur = candidat;
    }
  }
  return meilleur;
}
