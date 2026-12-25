/**
 * OU POSER LES BULLES DES TRAJETS — point 1 du document « Deux points », decembre 2026.
 *
 *   << Chaque bulle est posee sur son trace, a un endroit eloigne des autres trajets, sans
 *   chevauchement ni masquage d'une autre bulle (decaler le long du trace si besoin). Une bulle
 *   par trajet. >>
 *
 * POURQUOI `pointBulle` NE SUFFIT PLUS. Elle cherche l'endroit ou un trace s'ecarte du trajet
 * suivi, en metres sur le terrain. C'etait assez pour une etiquette d'une ligne ; une bulle de
 * cent quatre points sur quarante-six recouvre un quart de la largeur d'un telephone, et deux
 * endroits distants de vingt kilometres peuvent se toucher a l'ecran quand la vue embrasse
 * quatre cents kilometres. La question ne se pose donc plus en metres mais en POINTS D'ECRAN,
 * une fois la carte cadree — et ce cadrage est connu, puisque c'est nous qui le demandons.
 *
 * TOUT EST ESSAYE, ET RIEN N'EST DEVINE. Quinze endroits par trace, trois traces au plus :
 * moins de quatre mille combinaisons, quelques millisecondes, une seule fois par calcul de
 * trajet. Poser les bulles l'une apres l'autre aurait ete plus court a ecrire, mais la premiere
 * prend alors la bonne place et condamne la troisieme.
 */

export type Point = [number, number];
export type Marges = { top: number; right: number; bottom: number; left: number };
export type Cadre = { largeur: number; hauteur: number; marges: Marges };

/** Dimensions du document : << environ 104 x 46 dp >>, puis la pastille et la pointe. */
export const BULLE_LARGEUR = 104;
export const BULLE_HAUTEUR = 46;
/** Ce que la pastille doree depasse au-dessus du corps de la bulle. */
export const PASTILLE_DEPASSE = 14;
export const POINTE_HAUTEUR = 8;
export const HAUTEUR_TOTALE = PASTILLE_DEPASSE + BULLE_HAUTEUR + POINTE_HAUTEUR;

/** En dessous de cette hauteur libre, trois bulles ne tiennent pas : on garde les etiquettes. */
export const HAUTEUR_MIN_BULLES = 2 * HAUTEUR_TOTALE;

/** Endroits essayes, en fraction de la longueur : jamais les bouts, communs a tous les traces. */
const FRACTIONS = Array.from({ length: 15 }, (_, i) => 0.15 + i * 0.05);

/** Au-dela de cet ecart, s'eloigner davantage n'apporte plus rien a la lecture. */
const ECART_UTILE = 60;

/** Projection de la carte, ramenee au carre unite. */
export function projeter([lon, lat]: Point): Point {
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return [lon / 360 + 0.5, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
}

/** Hauteur de carte reellement libre entre les marges. */
export const hauteurLibre = (c: Cadre) => c.hauteur - c.marges.top - c.marges.bottom;

type Boite = { minX: number; minY: number; maxX: number; maxY: number };

function boite(traces: Point[][]): Boite {
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const t of traces) {
    for (const [x, y] of t) {
      if (x < b.minX) b.minX = x;
      if (x > b.maxX) b.maxX = x;
      if (y < b.minY) b.minY = y;
      if (y > b.maxY) b.maxY = y;
    }
  }
  return b;
}

/**
 * Passe des coordonnees au point d'ecran, une fois la carte calee sur ces traces.
 * C'est l'arithmetique de `fitBounds` : la plus grande echelle qui fait tenir la boite entiere
 * dans la zone libre, la boite centree dans cette zone.
 */
export function versEcran(traces: Point[][], cadre: Cadre): (p: Point) => Point {
  const b = boite(traces.map((t) => t.map(projeter)));
  const libreL = Math.max(1, cadre.largeur - cadre.marges.left - cadre.marges.right);
  const libreH = Math.max(1, hauteurLibre(cadre));
  const echelle = Math.min(libreL / Math.max(b.maxX - b.minX, 1e-9), libreH / Math.max(b.maxY - b.minY, 1e-9));
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  return (p) => {
    const [x, y] = projeter(p);
    return [
      cadre.marges.left + libreL / 2 + (x - cx) * echelle,
      cadre.marges.top + libreH / 2 + (y - cy) * echelle,
    ];
  };
}

/**
 * Points situes a ces fractions de la LONGUEUR du trace, et non du nombre de ses points : les
 * traces du serveur sont bien plus denses dans les virages que sur une ligne droite.
 */
export function pointsAuxFractions(trace: Point[], fractions: number[]): Point[] {
  if (trace.length < 2) return [];
  const plan = trace.map(projeter);
  const cumul = [0];
  for (let i = 1; i < plan.length; i++) {
    cumul.push(cumul[i - 1]! + Math.hypot(plan[i]![0] - plan[i - 1]![0], plan[i]![1] - plan[i - 1]![1]));
  }
  const total = cumul[cumul.length - 1]!;
  return fractions.map((f) => {
    const cible = f * total;
    let i = 1;
    while (i < cumul.length - 1 && cumul[i]! < cible) i++;
    const pas = cumul[i]! - cumul[i - 1]!;
    const t = pas === 0 ? 0 : (cible - cumul[i - 1]!) / pas;
    const a = trace[i - 1]!;
    const b = trace[i]!;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  });
}

/** Les points blancs du document, << espaces le long du trace >> principal. */
export function pointsDeSens(trace: Point[], combien = 8): Point[] {
  return pointsAuxFractions(trace, Array.from({ length: combien }, (_, i) => (i + 1) / (combien + 1)));
}

function distanceAuTrace(p: Point, trace: Point[]): number {
  let min = Infinity;
  for (let i = 1; i < trace.length; i++) {
    const a = trace[i - 1]!;
    const dx = trace[i]![0] - a[0];
    const dy = trace[i]![1] - a[1];
    const l2 = dx * dx + dy * dy;
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
    min = Math.min(min, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return min;
}

/** Parmi ces rangs, celui dont le trace passe au plus pres du doigt. */
export function tracePlusProche(doigt: Point, traces: Point[][], rangs: number[]): number | undefined {
  const p = projeter(doigt);
  let meilleur: number | undefined;
  let min = Infinity;
  for (const r of rangs) {
    const d = distanceAuTrace(p, (traces[r] ?? []).map(projeter));
    if (d < min) {
      min = d;
      meilleur = r;
    }
  }
  return meilleur;
}

/** Surface commune a deux bulles, dont la POINTE est posee sur ces points d'ecran. */
export function chevauchement(a: Point, b: Point): number {
  const l = BULLE_LARGEUR - Math.abs(a[0] - b[0]);
  const h = HAUTEUR_TOTALE - Math.abs(a[1] - b[1]);
  return l > 0 && h > 0 ? l * h : 0;
}

/** De combien une bulle sort de la zone ou rien ne la recouvre, en points. */
function debord([x, y]: Point, c: Cadre): number {
  return (
    Math.max(0, 4 - (x - BULLE_LARGEUR / 2)) +
    Math.max(0, x + BULLE_LARGEUR / 2 - (c.largeur - 4)) +
    Math.max(0, c.marges.top - (y - HAUTEUR_TOTALE)) +
    Math.max(0, y - (c.hauteur - c.marges.bottom))
  );
}

/**
 * Un point par trace, dans l'ordre recu : c'est la que se pose la pointe de sa bulle.
 *
 * TROIS CRITERES, DANS CET ORDRE DE POIDS. Ne pas se chevaucher d'abord, parce qu'une bulle
 * masquee est une bulle perdue ; rester dans la partie visible de la carte ensuite ; s'ecarter
 * des autres traces enfin, pour qu'on voie sans hesiter lequel chaque bulle chiffre.
 */
export function placerBulles(traces: Point[][], cadre: Cadre): Point[] {
  if (traces.length === 0 || traces.some((t) => t.length < 2)) return [];
  const ecran = versEcran(traces, cadre);
  /* Trois cents points au plus par trace : a l'ecran, un pas plus fin ne se voit pas. */
  const allege = traces.map((t) => {
    const pas = Math.max(1, Math.floor(t.length / 300));
    return t.filter((_, i) => i % pas === 0 || i === t.length - 1).map(ecran);
  });
  const candidats = traces.map((t, r) =>
    pointsAuxFractions(t, FRACTIONS).map((geo, i) => {
      const px = ecran(geo);
      let ecart = ECART_UTILE;
      allege.forEach((autre, o) => {
        if (o !== r) ecart = Math.min(ecart, distanceAuTrace(px, autre));
      });
      /* A egalite, le plus proche du milieu : une bulle seule se pose au centre de son trace. */
      return { geo, px, note: ecart - 6 * debord(px, cadre) - Math.abs(FRACTIONS[i]! - 0.5) };
    }),
  );
  let meilleure = -Infinity;
  let choix: Point[] = [];
  const essayer = (rang: number, note: number, pris: { geo: Point; px: Point }[]) => {
    if (rang === candidats.length) {
      if (note > meilleure) {
        meilleure = note;
        choix = pris.map((c) => c.geo);
      }
      return;
    }
    for (const c of candidats[rang]!) {
      const commun = pris.reduce((s, p) => s + chevauchement(p.px, c.px), 0);
      /* Mille points de penalite des le premier point commun : aucun ecart ne rachete un
       * chevauchement, et quand il est inevitable on garde le plus petit. */
      essayer(rang + 1, note + c.note - (commun > 0 ? 1000 + commun : 0), [...pris, c]);
    }
  };
  essayer(0, 0, []);
  return choix;
}
