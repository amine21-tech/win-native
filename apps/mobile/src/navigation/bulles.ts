/**
 * OU POSER LES BULLES DES TRAJETS — document « Itineraires alternatifs », decembre 2026 :
 *
 *   << Posees a cote du trace, avec la pointe qui le touche, sans le recouvrir ni cacher le
 *   depart, l'arrivee ou une autre bulle. En vue tres lointaine, si la place manque, n'afficher
 *   que la duree. >>
 *
 * LA QUESTION SE POSE EN POINTS D'ECRAN, pas en metres : deux endroits distants de vingt
 * kilometres se touchent a l'ecran quand la vue embrasse quatre cents kilometres. Le cadrage est
 * connu, puisque c'est nous qui le demandons a la carte.
 *
 * QUATRE COTES ET QUATRE COINS. Une bulle toujours posee au-dessus recouvre un trace qui monte ;
 * posee a sa droite ou a sa gauche, elle le laisse voir. Et le long d'une route en DIAGONALE,
 * aucune bulle centree sur sa pointe ne peut eviter le trace : il faut la poser en coin. Chaque trace propose donc des dizaines
 * d'emplacements, et l'on garde la meilleure combinaison des trois — pas la meilleure place pour
 * la premiere, qui condamnerait la derniere.
 */
import type { Point } from './troncons';

export type { Point };
export type Marges = { top: number; right: number; bottom: number; left: number };
export type Boite = { minX: number; minY: number; maxX: number; maxY: number };
/** `marges` : ou les traces se calent. `zone` : ou une bulle reste visible, hors des boutons. */
export type Cadre = { largeur: number; hauteur: number; marges: Marges; zone: Boite };
/** Cote du trace ou se trouve la bulle. */
export type Cote =
  | 'haut'
  | 'bas'
  | 'gauche'
  | 'droite'
  | 'haut-gauche'
  | 'haut-droite'
  | 'bas-gauche'
  | 'bas-droite';
export type Place = { point: Point; cote: Cote };
export type Placement = { places: Place[]; compacte: boolean; zoom: number };

/** << Environ 84 x 36 dp >>, et la petite pointe. */
export const BULLE = { largeur: 84, hauteur: 36 } as const;
/** La duree seule, quand la place manque. */
export const BULLE_COMPACTE = { largeur: 62, hauteur: 22 } as const;
export const POINTE = 6;
/** En coin, le corps se rapproche : son arrondi laisse deja de la place a la pointe. */
export const POINTE_COIN = 4;

/** Decalage du corps par rapport a sa pointe : -1 a gauche ou au-dessus, 1 a droite ou dessous. */
export const SENS: Record<Cote, readonly [number, number]> = {
  haut: [0, -1],
  bas: [0, 1],
  gauche: [-1, 0],
  droite: [1, 0],
  'haut-gauche': [-1, -1],
  'haut-droite': [1, -1],
  'bas-gauche': [-1, 1],
  'bas-droite': [1, 1],
};

const COTES: Cote[] = ['haut', 'bas', 'droite', 'gauche', 'haut-gauche', 'haut-droite', 'bas-gauche', 'bas-droite'];
const FRACTIONS = Array.from({ length: 17 }, (_, i) => 0.1 + i * 0.05);
/** Emplacements gardes par trace avant de combiner : vingt-huit au cube, une fois par calcul. */
const GARDES = 28;
/** Pas, en points d'ecran, auquel on regarde si une bulle recouvre un trace. */
const PAS_ECRAN = 4;

/** Projection de la carte, ramenee au carre unite. */
export function projeter([lon, lat]: Point): Point {
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return [lon / 360 + 0.5, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
}

/** Passe des coordonnees au point d'ecran une fois la carte calee : l'arithmetique de `fitBounds`. */
export function versEcran(traces: Point[][], cadre: Cadre): { ecran: (p: Point) => Point; zoom: number } {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const t of traces) {
    for (const p of t) {
      const [x, y] = projeter(p);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const { marges: m } = cadre;
  const libreL = Math.max(1, cadre.largeur - m.left - m.right);
  const libreH = Math.max(1, cadre.hauteur - m.top - m.bottom);
  const echelle = Math.min(libreL / Math.max(maxX - minX, 1e-9), libreH / Math.max(maxY - minY, 1e-9));
  return {
    ecran: (p) => {
      const [x, y] = projeter(p);
      return [
        m.left + libreL / 2 + (x - (minX + maxX) / 2) * echelle,
        m.top + libreH / 2 + (y - (minY + maxY) / 2) * echelle,
      ];
    },
    zoom: Math.log2(echelle / 512),
  };
}

/** Points situes a ces fractions CROISSANTES de la longueur totale de ces morceaux. */
export function pointsAuxFractions(morceaux: Point[][], fractions: number[]): Point[] {
  const segments: { a: Point; b: Point; l: number }[] = [];
  let total = 0;
  for (const m of morceaux) {
    for (let i = 1; i < m.length; i++) {
      const p = projeter(m[i - 1]!);
      const q = projeter(m[i]!);
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l === 0) continue;
      segments.push({ a: m[i - 1]!, b: m[i]!, l });
      total += l;
    }
  }
  if (segments.length === 0) return [];
  let k = 0;
  let avant = 0;
  return fractions.map((f) => {
    while (k < segments.length - 1 && avant + segments[k]!.l < f * total) avant += segments[k++]!.l;
    const { a, b, l } = segments[k]!;
    const t = Math.max(0, Math.min(1, (f * total - avant) / l));
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  });
}

/** Les points blancs, << espaces pour indiquer le sens >>, le long du trace principal. */
export function pointsDeSens(trace: Point[], combien = 8): Point[] {
  return pointsAuxFractions([trace], Array.from({ length: combien }, (_, i) => (i + 1) / (combien + 1)));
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

/** Le corps de la bulle dont la pointe touche `p` : il est a cote, jamais dessus. */
export function corps([x, y]: Point, cote: Cote, taille: { largeur: number; hauteur: number }): Boite {
  const { largeur: l, hauteur: h } = taille;
  const [sx, sy] = SENS[cote];
  const pointe = sx !== 0 && sy !== 0 ? POINTE_COIN : POINTE;
  const minX = sx < 0 ? x - pointe - l : sx > 0 ? x + pointe : x - l / 2;
  const minY = sy < 0 ? y - pointe - h : sy > 0 ? y + pointe : y - h / 2;
  return { minX, minY, maxX: minX + l, maxY: minY + h };
}

/** Surface commune a deux boites. */
export function commune(a: Boite, b: Boite): number {
  const l = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
  const h = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
  return l > 0 && h > 0 ? l * h : 0;
}

const debord = (b: Boite, z: Boite) =>
  Math.max(0, z.minX - b.minX) + Math.max(0, b.maxX - z.maxX) + Math.max(0, z.minY - b.minY) + Math.max(0, b.maxY - z.maxY);

/** Le depart et l'arrivee, avec l'epingle qui se dresse au-dessus de celle-ci. */
export function boutsReserves(trace: Point[]): Boite[] {
  const d = trace[0];
  const a = trace[trace.length - 1];
  if (!d || !a) return [];
  return [
    { minX: d[0] - 14, minY: d[1] - 14, maxX: d[0] + 14, maxY: d[1] + 14 },
    { minX: a[0] - 14, minY: a[1] - 38, maxX: a[0] + 14, maxY: a[1] + 6 },
  ];
}

/**
 * Une place par trace, dans l'ordre recu.
 *
 * `propres` : les morceaux ou chaque trace est SEUL. La bulle ne se pose que la, sans quoi sa
 * pointe designerait un trait qui appartient aussi au voisin — ou qui n'est meme pas dessine.
 */
export function placerBulles(traces: Point[][], propres: Point[][][], cadre: Cadre): Placement {
  const { ecran, zoom } = versEcran(traces, cadre);
  if (traces.length === 0 || traces.some((t) => t.length < 2)) return { places: [], compacte: false, zoom };
  /* Chaque trace reechantillonne tous les quatre points d'ecran : c'est ce qu'une bulle
   * recouvrirait. */
  const semis = traces.map((t) => {
    const px = t.map(ecran);
    let l = 0;
    for (let i = 1; i < px.length; i++) l += Math.hypot(px[i]![0] - px[i - 1]![0], px[i]![1] - px[i - 1]![1]);
    const n = Math.max(2, Math.min(600, Math.ceil(l / PAS_ECRAN)));
    return pointsAuxFractions([t], Array.from({ length: n + 1 }, (_, i) => i / n)).map(ecran);
  });
  const reserves = boutsReserves(traces[0]!.map(ecran));
  const bases = traces.map((t, r) =>
    pointsAuxFractions(propres[r]?.length ? propres[r]! : [t], FRACTIONS).map((geo, i) => ({
      geo,
      px: ecran(geo),
      milieu: Math.abs(FRACTIONS[i]! - 0.5),
    })),
  );

  const essai = (taille: { largeur: number; hauteur: number }) => {
    const candidats = bases.map((base, rang) =>
      base
        .flatMap(({ geo, px, milieu }) =>
          COTES.map((cote, c) => {
            const boite = corps(px, cote, taille);
            let couverts = 0;
            let surLeSien = false;
            semis.forEach((s, r) => {
              /* SON PROPRE TRACE COMPTE CINQ FOIS : << a cote du trace, sans le recouvrir >>. Entre
               * trois traces serres, froler celui du voisin est parfois inevitable. */
              const poids = r === rang ? 5 : 1;
              for (const [x, y] of s) {
                if (x <= boite.minX || x >= boite.maxX || y <= boite.minY || y >= boite.maxY) continue;
                couverts += poids;
                if (r === rang) surLeSien = true;
              }
            });
            const dehors = debord(boite, cadre.zone);
            const cache = reserves.some((b) => commune(b, boite) > 0);
            return {
              place: { point: geo, cote },
              boite,
              gene: dehors > 0 || cache || surLeSien,
              /* Etre visible, puis ne pas cacher les bouts, puis ne rien recouvrir ; ensuite
               * seulement, etre pres du milieu, et au-dessus plutot qu'ailleurs. */
              note: -(dehors > 0 ? 100 + 8 * dehors : 0) - (cache ? 200 : 0) - 4 * couverts - 10 * milieu - c,
            };
          }),
        )
        .sort((a, b) => b.note - a.note)
        .slice(0, GARDES),
    );
    let meilleure = { note: -Infinity, choix: [] as (typeof candidats)[number], commun: 0 };
    const combiner = (rang: number, note: number, commun: number, pris: (typeof candidats)[number]) => {
      if (rang === candidats.length) {
        if (note > meilleure.note) meilleure = { note, choix: pris, commun };
        return;
      }
      for (const c of candidats[rang]!) {
        const s = pris.reduce((somme, p) => somme + commune(p.boite, c.boite), 0);
        /* Aucun avantage ne rachete deux bulles l'une sur l'autre. */
        combiner(rang + 1, note + c.note - (s > 0 ? 1000 + s : 0), commun + s, [...pris, c]);
      }
    };
    combiner(0, 0, 0, []);
    return { places: meilleure.choix.map((c) => c.place), tient: meilleure.commun === 0 && meilleure.choix.every((c) => !c.gene) };
  };

  const pleine = essai(BULLE);
  if (pleine.tient) return { places: pleine.places, compacte: false, zoom };
  return { places: essai(BULLE_COMPACTE).places, compacte: true, zoom };
}
