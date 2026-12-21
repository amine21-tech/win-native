import Svg, { Path } from 'react-native-svg';
import { estRondPoint, gesteDeManoeuvre, type Geste } from '../navigation/gestes';

/**
 * LA FLECHE DE MANOEUVRE, DESSINEE — point 16.A du client, 29 octobre.
 *
 * POURQUOI UN TRACE ET NON UN CARACTERE. La consigne affichait « ↱ », « ↰ », « ↑ » : des
 * caracteres de police, choisis quand la fleche tenait dans 34 points en haut de l'ecran. Le
 * client en demande 80, et a cette taille un caractere montre ce qu'il est — un trait fin,
 * dessine pour du texte, dont l'epaisseur ne grandit pas avec la taille. Pire, « ↩ » et « 🔄 »
 * changent d'aspect d'un Android a l'autre : le demi-tour devient un emoji colore sur certains
 * telephones, et le rond-point une fleche circulaire bleue.
 *
 * Un trace vectoriel est identique partout et grossit proprement. C'est le meme raisonnement
 * que pour le radar (voir RadarIcon), et pour la meme raison : ce que le conducteur doit
 * reconnaitre en un dixieme de seconde ne peut pas dependre de la police de son telephone.
 *
 * SEPT FORMES SEULEMENT — six gestes du volant, plus l'arrivee ajoutee en decembre (voir le
 * trace `arrivee` ci-dessous et l'en-tete du type `Geste`) —, et c'est volontaire. Valhalla
 * distingue une trentaine de manoeuvres —
 * « tourner a droite », « prendre la sortie a droite », « rester a droite », « se rabattre a
 * droite ». Pour la MAIN qui tient le volant, ce sont quatre fois le meme geste. Multiplier
 * les pictogrammes obligerait a les lire ; six formes se reconnaissent sans lecture, et le
 * texte sous la fleche porte la nuance.
 */

/* Traces dans une boite de 100 x 100, mis a l'echelle par `viewBox`. Chaque fleche part du bas
 * au centre — la ou se trouve le vehicule — et file vers l'endroit ou il doit aller. Le trait
 * est epais (14) parce qu'il est regarde de loin et de biais, jamais de face. */
const TRACES: Record<Geste, string> = {
  'tout-droit': 'M50 88 L50 30 M50 18 L30 42 M50 18 L70 42',
  gauche: 'M50 88 L50 46 Q50 34 38 34 L22 34 M10 34 L32 20 M10 34 L32 48',
  droite: 'M50 88 L50 46 Q50 34 62 34 L78 34 M90 34 L68 20 M90 34 L68 48',
  'legere-gauche': 'M50 88 L50 56 L28 30 M28 18 L26 44 M28 18 L52 22',
  'legere-droite': 'M50 88 L50 56 L72 30 M72 18 L74 44 M72 18 L48 22',
  /* Le demi-tour part vers le haut, revient par une boucle et redescend : c'est la forme
   * qu'on lit comme « reviens sur tes pas », la ou une fleche courbe simple se confond avec
   * un virage serre. */
  'demi-tour': 'M66 88 L66 44 Q66 24 48 24 Q30 24 30 44 L30 60 M30 72 L18 50 M30 72 L42 50',
  /* L'ARRIVEE : LE TRAJET MONTE ET S'ARRETE SUR UNE LIGNE — neuvieme direction de son tableau.
   *
   * PAS DE POINTE, ET C'EST TOUT CE QUI LA DISTINGUE DE << TOUT DROIT >>. Les deux partent du
   * meme point et montent de la meme facon ; l'une se termine par un chevron qui dit
   * << continue >>, l'autre par une barre en travers qui dit << c'est ici que ca s'arrete >>.
   * Une ligne d'arrivee se reconnait sans etre lue, ce qui est la seule exigence a laquelle une
   * fleche de navigation doit repondre.
   *
   * POURQUOI PAS UN DRAPEAU. Le bandeau en affiche deja un — l'emoji 🏁 de l'ecran d'arrivee —
   * et un drapeau dessine au trait de quatorze points devient une tache indistincte a vingt-deux
   * points, qui est la taille de la miniature. La barre, elle, reste lisible aux deux tailles. */
  arrivee: 'M50 88 L50 30 M20 22 L80 22',
};

/**
 * ELLE ACCEPTE DESORMAIS UN GESTE AU LIEU D'UNE MANOEUVRE — document « Flèches v2 », page 1.
 *
 * La petite fleche BLANCHE du cote oppose n'est pas une manoeuvre du trajet : elle montre
 * l'autre voie de l'intersection, celle qu'on ne prend pas. Elle n'a donc pas de type
 * Valhalla a donner, seulement un geste, calcule par navigation/flecheOpposee.ts.
 *
 * L'UNION PLUTOT QU'UN `type` FACULTATIF, et ce n'est pas du zele. Rendre `type` facultatif
 * ferait qu'un appel qui l'oublie dessine silencieusement un << tout droit >> — le defaut par
 * defaut de `gesteDeManoeuvre`. Avec l'union, il faut donner l'un ou l'autre, et le
 * compilateur refuse les deux comme aucun.
 */
type ProprietesFleche = { size?: number; couleur?: string } & (
  | { type: number; geste?: undefined }
  | { geste: Geste; type?: undefined }
);

export function FlecheManoeuvre(proprietes: ProprietesFleche) {
  const { size = 80, couleur = '#FFFFFF' } = proprietes;

  /* AUCUNE FLECHE AU ROND-POINT — decision du client du 21 decembre, dont la raison complete
   * est dans navigation/gestes.ts. La sortie se COMPTE, elle ne se montre pas : aucune des sept
   * formes ne peut dire << la 2e sortie >> sans mentir sur un anneau ou sur l'autre.
   *
   * LE REFUS EST POSE ICI, AU DESSIN, et pas seulement dans le bandeau qui l'appelle. Le
   * bandeau decide de la place a laisser ; ce refus-ci garantit qu'AUCUN appel, present ou a
   * venir — la rangee du bas, la miniature de la manoeuvre suivante, un ecran qui n'existe pas
   * encore — ne pourra redessiner la fleche que le client a demande de retirer.
   *
   * Seul un `type` Valhalla peut etre un rond-point. La petite fleche blanche du cote oppose
   * est donnee par son GESTE : elle ne passe pas par ici, et c'est au bandeau de ne pas la
   * demander a un rond-point. */
  if (proprietes.type !== undefined && estRondPoint(proprietes.type)) return null;

  const geste = proprietes.geste !== undefined ? proprietes.geste : gesteDeManoeuvre(proprietes.type);
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Path
        d={TRACES[geste]}
        stroke={couleur}
        strokeWidth={14}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}
