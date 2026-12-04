/**
 * ================================================================================
 * LE DEGRADE OR ROTATIF DU CADRE VIP — CORRECTION 4 DU 28 NOVEMBRE
 * ================================================================================
 *
 *   << Cadre avatar : degrade conic-gradient or rotatif : #F0B429 -> #C8880E -> #FFD700 ->
 *   cycle. Animation : le conic-gradient tourne lentement en continu (rotation animee
 *   8 secondes/tour). >>
 *
 * POURQUOI CE FICHIER PLUTOT QU'UNE LIGNE DE CSS. `conic-gradient` est une propriete du web.
 * React Native ne l'a pas, et `expo-linear-gradient` ne sait faire que des degrades DROITS :
 * applique a un anneau, il le colore du haut vers le bas, pas en tournant. Le cercle chromatique
 * se fabrique donc a la main — l'anneau est decoupe en segments d'arc, chacun peint de la
 * couleur qui lui revient, et c'est l'ensemble qui tourne.
 *
 * VINGT-QUATRE SEGMENTS, ET POURQUOI CE NOMBRE. En dessous de seize, les marches se voient sur
 * un cadre de cette taille ; au-dela de trente-deux, on paye des chemins SVG que l'oeil ne
 * distingue plus. Vingt-quatre font quinze degres chacun, et chaque segment deborde legerement
 * sur le suivant pour qu'aucun liseré de fond n'apparaisse entre deux arcs.
 *
 * CE FICHIER N'IMPORTE RIEN, et c'est voulu : les couleurs et les chemins se verifient sans
 * telephone, dans scripts/verifier-cadre-vip.ts.
 */

/**
 * Les trois couleurs du cycle, dans l'ordre du document.
 *
 * Le cycle REVIENT a la premiere : c'est ce que << -> cycle >> veut dire, et c'est la condition
 * pour qu'une rotation continue ne montre jamais de couture.
 */
export const COULEURS_CADRE = ['#F0B429', '#C8880E', '#FFD700'] as const;

/** Nombre d'arcs qui composent l'anneau. */
export const SEGMENTS = 24;

/** Duree d'un tour complet, en millisecondes. << rotation animee 8 secondes/tour >>. */
export const TOUR_MS = 8000;

/** Epaisseur du cadre, en points. << Bordure de 4dp autour de l'avatar >>. */
export const EPAISSEUR_CADRE = 4;

/** L'espace clair entre le cadre et la photo. << avec 2dp d'espace blanc interieur >>. */
export const ESPACE_INTERIEUR = 2;

/** Couleur et rayon du halo de la CARTE DE PROFIL. << Ombre portee doree [...] couleur #C8880E,
 *  rayon 20dp >>, maquette du 1er decembre. */
export const HALO_COULEUR = '#C8880E';
export const HALO_RAYON = 20;

/**
 * LA LUEUR DE LA FICHE PARTENAIRE N'EST PAS DU MEME OR, ET LES DEUX DOCUMENTS LE DISENT.
 *
 *   << Ajouter - box-shadow / elevation doree : 0 0 0 3px #F0B429 + glow
 *   rgba(240,180,41,0.6) >> - correctif Aadou, page 4.
 *
 * rgba(240, 180, 41) EST EXACTEMENT #F0B429, soit le gold300 du theme : le meme or que la
 * bordure de trois points que la meme ligne demande. La carte de PROFIL, elle, tient son halo
 * d'une autre maquette - celle du 1er decembre - qui ecrit #C8880E. Deux objets, deux documents,
 * deux ors, et c'est le document de chaque objet qui gagne.
 *
 * LE MECANISME RESTE UN SEUL, et c'est tout l'interet : `HaloPulseVip` prend desormais sa
 * couleur en parametre au lieu de la lire ici. Ecrire un second composant pour une teinte
 * donnerait deux lueurs qui finiraient par respirer a deux rythmes differents dans la meme
 * application - la lecon du 28 novembre, et elle vaut partout.
 */
export const HALO_COULEUR_PARTENAIRE = '#F0B429';

/**
 * L'opacite du PREMIER anneau de la fiche partenaire. << glow rgba(...,0.6) >>.
 *
 * Elle vaut 0,6 chez lui et 0,5 sur la carte de profil, dont la maquette ne donnait aucune
 * valeur alpha : on ne touche pas a ce que son document ne chiffre pas.
 */
export const HALO_ALPHA_PARTENAIRE = 0.6;

/** Le fond de la carte d'un profil VIP. << #2A2200 (different du fond standard) >>. */
export const FOND_CARTE_VIP = '#2A2200';

function composantes(hexadecimal: string): [number, number, number] {
  const propre = hexadecimal.replace('#', '');
  return [
    parseInt(propre.slice(0, 2), 16),
    parseInt(propre.slice(2, 4), 16),
    parseInt(propre.slice(4, 6), 16),
  ];
}

function deuxChiffres(valeur: number): string {
  return Math.max(0, Math.min(255, Math.round(valeur))).toString(16).padStart(2, '0');
}

/**
 * La couleur du cadre a une position donnee du tour, `position` allant de 0 a 1.
 *
 * Le melange se fait composante par composante entre les deux couleurs voisines. A 0 on a la
 * premiere, a 1 on la retrouve — l'anneau se referme sur lui-meme.
 */
export function couleurCadreDore(position: number): string {
  const n = COULEURS_CADRE.length;
  /* `((x % 1) + 1) % 1` ramene dans [0, 1) y compris pour un nombre negatif, ce que le seul
   * `% 1` de JavaScript ne fait pas : (-0,25) % 1 vaut -0,25. */
  const t = (((position % 1) + 1) % 1) * n;
  const index = Math.floor(t);
  const fraction = t - index;
  const depart = composantes(COULEURS_CADRE[index % n]!);
  const arrivee = composantes(COULEURS_CADRE[(index + 1) % n]!);
  const melange = depart.map((c, i) => c + (arrivee[i]! - c) * fraction);
  return `#${deuxChiffres(melange[0]!)}${deuxChiffres(melange[1]!)}${deuxChiffres(melange[2]!)}`;
}

/** Un point du cercle, l'angle etant compte en degres depuis midi, dans le sens horaire. */
export function pointSurCercle(
  cx: number,
  cy: number,
  rayon: number,
  angleDegres: number,
): { x: number; y: number } {
  const radians = ((angleDegres - 90) * Math.PI) / 180;
  return { x: cx + rayon * Math.cos(radians), y: cy + rayon * Math.sin(radians) };
}

/**
 * Le chemin SVG d'un arc, de `angleDebut` a `angleFin`.
 *
 * Le drapeau `grand-arc` vaut 1 au-dela de cent quatre-vingts degres : nos segments font quinze
 * degres, il vaut donc toujours zero, mais le calculer plutot que l'ecrire evite un dessin faux
 * le jour ou SEGMENTS descend a deux.
 */
export function cheminArc(
  cx: number,
  cy: number,
  rayon: number,
  angleDebut: number,
  angleFin: number,
): string {
  const debut = pointSurCercle(cx, cy, rayon, angleDebut);
  const fin = pointSurCercle(cx, cy, rayon, angleFin);
  const grandArc = Math.abs(angleFin - angleDebut) > 180 ? 1 : 0;
  return `M ${debut.x.toFixed(2)} ${debut.y.toFixed(2)} A ${rayon.toFixed(2)} ${rayon.toFixed(
    2,
  )} 0 ${grandArc} 1 ${fin.x.toFixed(2)} ${fin.y.toFixed(2)}`;
}

/** Un segment de l'anneau : son chemin et sa couleur. */
export type SegmentCadre = { chemin: string; couleur: string };

/**
 * Les `SEGMENTS` arcs de l'anneau, prets a etre dessines.
 *
 * `CHEVAUCHEMENT` est la raison pour laquelle aucun trait de fond ne traverse le cadre : deux
 * arcs qui se touchent exactement laissent un pixel de vide a la jointure, parce que le trait
 * est centre sur le chemin et que le chemin, lui, est une courbe sans epaisseur.
 */
export const CHEVAUCHEMENT_DEGRES = 1;

export function segmentsCadre(taille: number, epaisseur = EPAISSEUR_CADRE): SegmentCadre[] {
  const centre = taille / 2;
  const rayon = (taille - epaisseur) / 2;
  const pas = 360 / SEGMENTS;
  const arcs: SegmentCadre[] = [];
  for (let i = 0; i < SEGMENTS; i += 1) {
    arcs.push({
      chemin: cheminArc(centre, centre, rayon, i * pas, (i + 1) * pas + CHEVAUCHEMENT_DEGRES),
      couleur: couleurCadreDore(i / SEGMENTS),
    });
  }
  return arcs;
}

/**
 * NOMBRE D'ETOILES SOUS LE BADGE VIP — maquette de la page 6, lue a l'agrandissement.
 *
 * Elle est ICI, dans le module sans importation, et non dans EtoilesVip.tsx : ce dernier tire
 * `react-native`, qu'un verificateur lance par `npx tsx` ne sait pas charger. Toute valeur qui
 * doit etre EPROUVEE vit donc de ce cote-ci de la frontiere.
 *
 * TROIS, FIXES : ce ne sont pas des etoiles de notation. La fiche porte deja ses points juste
 * en dessous ; une rangee qui se viderait selon un score dirait le contraire du badge.
 */
export const NOMBRE_ETOILES = 3;

/**
 * ================================================================================
 * LE CADRE ET LE HALO DE LA CARTE VIP — maquette 2 du correctif complet v3, 1er decembre
 * ================================================================================
 *
 *   << Probleme : carte trop large -> bords gauche/droit du cadre dore coupes par l'ecran.
 *   Solution : reduire la largeur de la carte + ajouter un halo lumineux dore pulse sur le
 *   cadre. >>
 *   << Cadre dore : gradient gold #F0B429 -> #C8880E -> #FFD700 (3px epaisseur) >>
 *   << Halo flash : box-shadow 14px + 30px + 55px — animation pulse 2.5s ease-in-out >>
 *   << Coins deco : L-shapes dores (#F0B429) aux angles haut-gauche et bas-droit >>
 *
 * LE DIAGNOSTIC N'EST PAS CELUI DU DOCUMENT, ET IL FAUT LE DIRE. La carte n'est pas trop large :
 * le panneau vit dans un fond a 24 points de marge de chaque cote, soit deja plus que les 5 %
 * qu'il demande, et sur un telephone de 412 points elle en laisse 46. Ses bords ne sont donc
 * pas coupes par l'ecran.
 *
 * CE QUI MANQUAIT EST AILLEURS : ANDROID NE DESSINE PAS LES OMBRES COLOREES. Le halo existait
 * depuis le 29 novembre, ecrit en `shadowColor` + `shadowRadius`, et ces deux proprietes sont
 * ignorees par Android — seule `elevation` y produit quelque chose, et ce quelque chose est
 * une ombre GRISE. Sur son telephone, la lueur doree n'a jamais ete rendue : il voyait un cadre
 * fin de un point et demi, sans rien autour, ce qui se decrit tres bien par << cadre coupe >>.
 *
 * LE HALO EST DONC REDESSINE EN ANNEAUX, ce qu'Android rend sans difficulte : trois bordures
 * concentriques de plus en plus pales, dont l'opacite respire ensemble. Ses trois rayons
 * d'ombre deviennent les trois ecarts des anneaux — un flou se lit de loin comme une
 * succession de halos, et c'est exactement ce que sa maquette dessine.
 */

/** << 3px epaisseur >> : le cadre de la CARTE, et non l'anneau de l'avatar. Il valait 1,5. */
export const BORDURE_CARTE_VIP = 3;

/**
 * Les trois ecarts des anneaux du halo, en points, repris de ses trois rayons d'ombre.
 *
 * ILS SONT DIVISES PAR TROIS. << box-shadow 14px + 30px + 55px >> decrit un FLOU : une ombre de
 * 55 points de rayon s'etale sur 55 points mais n'est visible que sur les premiers. Un anneau,
 * lui, est net : pose a 55 points du cadre, il ne ressemblerait plus a une lueur mais a un
 * second cadre, perdu au milieu du fond. Le tiers garde la progression de ses trois valeurs —
 * un rapport de un a quatre entre le premier et le dernier — dans les 24 points de marge dont
 * le panneau dispose reellement.
 */
export const HALO_ANNEAUX = [5, 10, 18] as const;

/** << animation pulse 2.5s ease-in-out >>. Un aller-retour complet, donc 1250 ms par sens. */
export const PULSE_MS = 2500;

/** Le creux de la respiration. Le halo ne s'eteint jamais : il respire. */
export const PULSE_MIN = 0.25;

/** Cote des equerres dorees, en points — << L-shapes aux angles haut-gauche et bas-droit >>. */
export const TAILLE_COIN = 22;

/** Epaisseur du trait des equerres : celle du cadre, pour qu'elles s'y lisent comme un prolongement. */
export const EPAISSEUR_COIN = BORDURE_CARTE_VIP;
