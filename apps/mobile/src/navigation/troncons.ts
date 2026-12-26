/**
 * CE QU'UN TRAJET A EN PROPRE, ET CE QU'IL PARTAGE — document « Itineraires alternatifs » :
 *
 *   << La ou une alternative suit la meme route que le principal, ne dessiner que le principal.
 *   L'alternative n'apparait qu'aux endroits ou elle s'ecarte (decouper son trace en troncons
 *   communs / differents, comparaison a 30 m). Cela evite la masse verte et bleue. >>
 *
 * LA DISTANCE SE MESURE AU TRACE, PAS A SES POINTS. Sur une ligne droite, deux points du serveur
 * peuvent etre a cinq cents metres l'un de l'autre : compare aux seuls points, un alternatif qui
 * suit exactement cette ligne passerait pour different en son milieu.
 *
 * TOUT EST COMPARE UNE FOIS, au moment ou les trajets arrivent. Choisir un autre trajet change
 * lequel est vert, donc lequel reste entier — pas ce qui est commun a quoi.
 */
export type Point = [number, number];

export const SEUIL_COMMUN_M = 30;
/** Un ecart plus court est un echangeur ou une chaussee dedoublee, pas un autre chemin. */
export const TRONCON_MIN_M = 100;

const CASE_M = 200;
const M_LAT = 110_540;
const M_LON = 111_320;
/** Au plus ce nombre d'epreuves par trace. Sur mille kilometres cela fait une tous les six cents
 * metres : la jonction du bleu glisse d'autant SOUS le vert, qui est dessine par-dessus. */
const EPREUVES_MAX = 1_500;

const rad = Math.PI / 180;

function metres(a: Point, b: Point): number {
  return Math.hypot((b[0] - a[0]) * M_LON * Math.cos(a[1] * rad), (b[1] - a[1]) * M_LAT);
}

function auSegment(p: Point, a: Point, b: Point): number {
  const kx = M_LON * Math.cos(p[1] * rad);
  const ax = (a[0] - p[0]) * kx;
  const ay = (a[1] - p[1]) * M_LAT;
  const dx = (b[0] - a[0]) * kx;
  const dy = (b[1] - a[1]) * M_LAT;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2));
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/** Segments d'un trace, ranges par cases de deux cents metres. */
function indexer(trace: Point[], cos0: number) {
  const cases = new Map<number, number[]>();
  const cle = (ix: number, iy: number) => ix * 1_000_000 + iy;
  const caseDe = (p: Point): [number, number] => [
    Math.floor((p[0] * M_LON * cos0) / CASE_M),
    Math.floor((p[1] * M_LAT) / CASE_M),
  ];
  for (let i = 1; i < trace.length; i++) {
    const a = trace[i - 1]!;
    const b = trace[i]!;
    /* Un repere au moins tous les cent metres : aucun point du segment n'en est a plus de
     * cinquante, et les neuf cases voisines suffisent donc toujours. */
    const n = Math.max(1, Math.ceil(metres(a, b) / (CASE_M / 2)));
    let derniere = NaN;
    for (let k = 0; k <= n; k++) {
      const c = caseDe([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
      const id = cle(c[0], c[1]);
      if (id === derniere) continue;
      derniere = id;
      const liste = cases.get(id);
      if (liste) liste.push(i);
      else cases.set(id, [i]);
    }
  }
  return (p: Point): boolean => {
    const [ix, iy] = caseDe(p);
    for (let x = ix - 1; x <= ix + 1; x++) {
      for (let y = iy - 1; y <= iy + 1; y++) {
        for (const i of cases.get(cle(x, y)) ?? []) {
          if (auSegment(p, trace[i - 1]!, trace[i]!) <= SEUIL_COMMUN_M) return true;
        }
      }
    }
    return false;
  };
}

export type Decoupe = {
  /** Les morceaux du trace `i` qui ne suivent AUCUN des traces `contre`. */
  propres: (i: number, contre: number[]) => Point[][];
};

export function decouper(traces: Point[][]): Decoupe {
  const cos0 = Math.cos((traces[0]?.[0]?.[1] ?? 36) * rad);
  const proche = traces.map((t) => indexer(t, cos0));
  const plans = traces.map((trace, i) => {
    let longueur = 0;
    for (let k = 1; k < trace.length; k++) longueur += metres(trace[k - 1]!, trace[k]!);
    const pas = Math.max(50, longueur / EPREUVES_MAX);
    const points: Point[] = trace.length > 0 ? [trace[0]!] : [];
    for (let k = 1; k < trace.length; k++) {
      const a = trace[k - 1]!;
      const b = trace[k]!;
      const n = Math.max(1, Math.ceil(metres(a, b) / pas));
      for (let m = 1; m <= n; m++) points.push([a[0] + ((b[0] - a[0]) * m) / n, a[1] + ((b[1] - a[1]) * m) / n]);
    }
    const commun = traces.map((_, j) => {
      if (j === i) return [];
      const reponses: boolean[] = [];
      let depuis = Infinity;
      points.forEach((p, k) => {
        depuis += k === 0 ? 0 : metres(points[k - 1]!, p);
        if (k > 0 && k < points.length - 1 && depuis < pas / 2) {
          reponses.push(reponses[k - 1]!);
          return;
        }
        depuis = 0;
        reponses.push(proche[j]!(p));
      });
      return reponses;
    });
    return { points, commun };
  });
  return {
    propres: (i, contre) => {
      const plan = plans[i];
      if (!plan) return [];
      const autres = contre.filter((j) => j !== i);
      const morceaux: Point[][] = [];
      let debut = -1;
      const fermer = (fin: number) => {
        if (debut < 0) return;
        /* UN POINT COMMUN DE CHAQUE COTE : sans lui, le bleu s'arreterait a trente metres du
         * vert, et l'alternatif flotterait a cote de la route qu'il quitte. */
        const m = plan.points.slice(Math.max(0, debut - 1), fin + 1);
        debut = -1;
        let l = 0;
        for (let k = 1; k < m.length; k++) l += metres(m[k - 1]!, m[k]!);
        if (l >= TRONCON_MIN_M) morceaux.push(m);
      };
      for (let k = 0; k < plan.points.length; k++) {
        const partage = autres.some((j) => plan.commun[j]![k]);
        if (partage) fermer(k);
        else if (debut < 0) debut = k;
      }
      fermer(plan.points.length - 1);
      return morceaux;
    },
  };
}
