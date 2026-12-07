import { gesteDeManoeuvre, type Geste } from './gestes';

/**
 * ================================================================================
 * LA PETITE FLECHE BLANCHE DU COTE OPPOSE — document « Flèches v2 », page 1
 * ================================================================================
 *
 *   << AJOUTER : Petite flèche BLANCHE (côté opposé, fixe, sans halo, sans clignotement).
 *   La blanche indique l'autre voie à l'intersection. Absente si pas d'intersection
 *   (ex: tout droit seul).
 *   Règle de position : la petite blanche se place TOUJOURS du côté opposé à la direction
 *   jaune. Ex: tourner DROITE → petite jaune à droite · petite blanche à GAUCHE >>
 *
 * CE FICHIER N'IMPORTE PAS react-native, comme gestes.ts et pour la meme raison : une fleche
 * qui montre le mauvais cote est le defaut le plus grave d'une application de navigation —
 * elle ne plante pas, elle ne ralentit rien, elle est simplement fausse, et le conducteur la
 * croit. La regle doit donc pouvoir etre eprouvee par un script, hors du telephone, sur les
 * NEUF directions de son tableau.
 *
 * ================================================================================
 * SON TABLEAU, LES NEUF LIGNES, TELLES QU'ELLES SONT ECRITES
 * ================================================================================
 *
 *   Demi-tour        [jaune] [↑ blanche]     << blanche = voie droite >>
 *   Tourner gauche   [← jaune] [↑ blanche]   << blanche = voie droite >>
 *   Leg. gauche      [jaune] [↑ blanche]     << blanche = voie droite >>
 *   Tout droit       [↑ jaune]               << blanche absente si pas intersect. >>
 *   Leg. droite      [↑ blanche] [jaune]     << blanche = voie gauche >>
 *   Tourner droite   [↑ blanche] [→ jaune]   << blanche = voie gauche >>
 *   Sortie gauche    [jaune] [→ blanche]     << blanche = autre sortie >>
 *   Sortie droite    [↑ blanche] [jaune]     << blanche = autre sortie >>
 *   Continuer        [↑ jaune]               << blanche absente si pas intersect. >>
 *
 * ================================================================================
 * LE GESTE NE SUFFIT PAS A DECIDER : IL FAUT LE TYPE VALHALLA
 * ================================================================================
 *
 * C'est le point qui m'a arrete en lisant son tableau, et il vaut d'etre dit. << Tourner
 * gauche >> et << Sortie gauche >> font le MEME geste du volant — les deux tombent sur
 * `gauche` dans gestes.ts, et c'est voulu : pour la main qui tient le volant, prendre la
 * sortie a gauche et tourner a gauche sont un seul mouvement. Mais son tableau leur donne deux
 * blanches DIFFERENTES : une fleche tout droit pour le virage, une fleche a droite pour la
 * sortie. La regle ne peut donc pas se calculer depuis le geste ; elle a besoin de savoir si
 * la manoeuvre est une SORTIE, ce que seul le type Valhalla dit.
 *
 * UNE ASYMETRIE RESTE DANS SON TABLEAU, ET JE L'APPLIQUE TELLE QUELLE sans la corriger. La
 * sortie a DROITE recoit une blanche tout droit (<< continue sur l'autoroute >>), tandis que
 * la sortie a GAUCHE recoit une blanche a droite. Les deux se defendent — a gauche, l'autre
 * chaussee est bien a droite — mais elles ne sont pas construites pareil. Son document dit
 * << telles qu'elles sont la >>, donc elles sont la telles quelles, et la question lui est
 * posee plutot que tranchee a sa place.
 */

/** De quel cote la blanche se place, dans la rangee du bas. */
export type CoteBlanche = 'gauche' | 'droite';

/** La fleche blanche d'une manoeuvre : son geste et son cote. `null` = pas de blanche. */
export type FlecheBlanche = { readonly geste: Geste; readonly cote: CoteBlanche };

/**
 * Les manoeuvres de SORTIE, par type Valhalla.
 *
 * `19` bretelle a gauche, `21` sortie a gauche, `24` rester a gauche. Les trois forment le
 * << Sortie gauche >> de son tableau, et ce sont les seules dont la blanche n'est pas une
 * fleche tout droit. Leurs homologues de droite — 18, 20, 23 — n'ont pas besoin d'etre
 * enumerees : leur blanche est la meme que celle d'un virage a droite.
 */
const SORTIES_A_GAUCHE: ReadonlySet<number> = new Set([19, 21, 24]);

/**
 * Les gestes qui tournent vers la GAUCHE, donc dont la blanche va a DROITE.
 *
 * LE DEMI-TOUR EN FAIT PARTIE, et c'est son tableau qui le place la : << Demi-tour →
 * [jaune] [↑ blanche] >>, blanche a droite. Un demi-tour se prend par la gauche, la blanche
 * est donc de l'autre cote, comme pour les deux virages a gauche.
 */
const VERS_LA_GAUCHE: ReadonlySet<Geste> = new Set<Geste>(['gauche', 'legere-gauche', 'demi-tour']);

/**
 * La petite fleche blanche d'une manoeuvre, ou `null` quand il n'y en a pas.
 *
 * `null` POUR << TOUT DROIT >> ET POUR L'ARRIVEE. Son tableau l'ecrit deux fois : << blanche
 * absente si pas intersect. >>. Quand la grande fleche monte, la blanche monterait aussi — ce
 * serait exactement la fleche redondante que la page 1 demande de SUPPRIMER. L'arrivee n'est
 * pas dans son tableau et n'est pas une intersection : elle n'en recoit pas non plus.
 */
export function flecheBlancheOpposee(type: number | null | undefined): FlecheBlanche | null {
  if (type == null) return null;
  const geste = gesteDeManoeuvre(type);
  if (geste === 'tout-droit' || geste === 'arrivee') return null;

  /* << Sortie gauche → blanche = autre sortie >>, et c'est la seule ligne de son tableau dont
   * la blanche n'est pas une fleche tout droit. */
  if (SORTIES_A_GAUCHE.has(type)) return { geste: 'droite', cote: 'droite' };

  return VERS_LA_GAUCHE.has(geste)
    ? { geste: 'tout-droit', cote: 'droite' }
    : { geste: 'tout-droit', cote: 'gauche' };
}
