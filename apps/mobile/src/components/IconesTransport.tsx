import Svg, { Circle, Path } from 'react-native-svg';

/**
 * LA VOITURE ET LE PIETON, DESSINES — correctif du 8 novembre, point 7.
 *
 * Ils etaient des emoji : 🚗 et 🚶. Le document demande des « icones SVG modernes realistes »,
 * et il y a une raison plus forte que le gout a lui donner raison.
 *
 * UN EMOJI N'EST PAS LE MEME DESSIN D'UN TELEPHONE A L'AUTRE. Il est rendu par la police du
 * systeme : 🚗 est une berline rouge vue de cote sur un Samsung, une voiture bleue vue de face
 * sur un Android pur, et un carre vide sur un telephone dont la police d'emoji est incomplete —
 * ce qui arrive sur les appareils d'entree de gamme vendus en Algerie. L'application ne peut
 * donc pas savoir ce que l'utilisateur voit. C'est exactement le defaut qui avait fait
 * disparaitre les marqueurs de signalisation de la carte : `text-field` avec un emoji que la
 * police ne contenait pas.
 *
 * Un trace vectoriel, lui, est le meme partout, prend la couleur qu'on lui donne, et reste net
 * a toutes les tailles.
 *
 * ILS SONT VUS DE COTE, comme le demande le document. De face, une voiture et un camion se
 * ressemblent ; de profil, la ligne du toit et les deux roues la rendent reconnaissable a
 * quatorze points de haut.
 */

/* ------------------------------------------------------------------------------------------- */
/* LES DEUX DESSINS DES PASTILLES — document « Boutons voiture / a pied », decembre 2026         */
/* ------------------------------------------------------------------------------------------- */

/* Les traces sont ceux du document, au caractere pres. Il les donne en VectorDrawable ; les memes
 * chemins se lisent tels quels en SVG. UNE SEULE COULEUR par dessin : les vitres et le tour des
 * roues sont un voile sombre, qui marche sur le blanc comme sur le vert. */
const VOILE = 'rgba(0,0,0,0.25)';

/** Voiture vue de profil, 120 x 66. */
export function IconeModeVoiture({ largeur, color }: { largeur: number; color: string }) {
  return (
    <Svg width={largeur} height={(largeur * 66) / 120} viewBox="0 0 120 66">
      <Path
        fill={color}
        d="M7,43 L9,34 Q10,30 15,29 L30,27 L41,13 Q43,11 47,11 L79,11 Q83,11 86,14 L97,27 L107,30 Q113,32 114,38 L114,46 Q114,49 111,49 L10,49 Q7,49 7,46Z"
      />
      <Path
        fill={VOILE}
        d="M41,27 L49,15 L63,15 L63,27Z M67,15 L79,15 Q81,15 83,17.5 L91,27 L67,27Z"
      />
      <Circle cx="30" cy="49" r="9" fill={color} stroke={VOILE} strokeWidth="3" />
      <Circle cx="92" cy="49" r="9" fill={color} stroke={VOILE} strokeWidth="3" />
    </Svg>
  );
}

/** Pieton qui marche, 60 x 100. */
export function IconeModePieton({ hauteur, color }: { hauteur: number; color: string }) {
  const trait = { stroke: color, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <Svg width={(hauteur * 60) / 100} height={hauteur} viewBox="0 0 60 100">
      <Circle cx="32.5" cy="10" r="7.5" fill={color} />
      <Path fill={color} d="M25,22 Q32,18 39,22 L41,48 Q33,51 25,48Z" />
      <Path {...trait} strokeWidth="6" d="M26,24 L22,38 L25,50 M37,25 L45,37 L42,49" />
      <Path {...trait} strokeWidth="8" d="M33,47 L26,63 L17,84 L10,85 M33,47 L42,63 L47,84 L55,85" />
    </Svg>
  );
}
