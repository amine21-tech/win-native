import { gunzipSync } from 'node:zlib';
import type { PointSens } from '@win/shared';

/**
 * CE QU'IL Y A AU BORD DE LA ROUTE, lu dans les tuiles de la carte.
 *
 * Le document suppose une base OpenStreetMap sur le serveur, avec les batiments. ELLE N'EXISTE PAS
 * CHEZ NOUS, et l'installer demanderait un import de plusieurs gigaoctets a refaire a la main a
 * chaque mise a jour. Les tuiles que l'application affiche deja contiennent les memes donnees —
 * batiments, commerces, mosquees, ecoles, zones habitees — et sont refaites chaque semaine. On lit
 * donc celles-la, seulement autour des troncons qui posent question.
 *
 * LE DECODEUR EST ECRIT ICI, en soixante lignes : le format est fige depuis dix ans, et une
 * dependance de plus dans l'image du serveur couterait davantage a entretenir.
 */
export type Environnement = {
  /** Contours de batiments. */
  batiments: PointSens[][];
  /** Commerces, mosquees, ecoles, administrations... */
  lieux: PointSens[];
  /** Zones baties. */
  habite: PointSens[][];
};

const Z = 14;
/** Arrets et gares longent les routes vides aussi bien que les autres : ils ne prouvent rien. */
const LIEUX_SANS_VALEUR = new Set(['bus', 'railway', 'aerialway', 'gate', 'lift_gate', 'bollard', 'toll_booth']);

function* champs(b: Uint8Array): Generator<[number, number | Uint8Array]> {
  let i = 0;
  const varint = (): number => {
    let r = 0;
    let m = 1;
    for (;;) {
      const x = b[i++];
      if (x === undefined) throw new Error('tuile coupee');
      r += (x & 127) * m;
      if (x < 128) return r;
      m *= 128;
    }
  };
  while (i < b.length) {
    const cle = varint();
    const type = cle & 7;
    if (type === 0) yield [cle >> 3, varint()];
    else if (type === 2) {
      const n = varint();
      yield [cle >> 3, b.subarray(i, (i += n))];
    } else if (type === 5) i += 4;
    else if (type === 1) i += 8;
    else throw new Error('tuile illisible');
  }
}

function entiers(b: Uint8Array): number[] {
  const r: number[] = [];
  let v = 0;
  let m = 1;
  for (const x of b) {
    v += (x & 127) * m;
    if (x < 128) {
      r.push(v);
      v = 0;
      m = 1;
    } else m *= 128;
  }
  return r;
}

const zigzag = (n: number) => (n % 2 === 0 ? n / 2 : -(n + 1) / 2);

/** Les lignes d'une geometrie de tuile, en coordonnees de tuile. */
function geometrie(cmds: number[]): [number, number][][] {
  const lignes: [number, number][][] = [];
  let x = 0;
  let y = 0;
  let courante: [number, number][] = [];
  for (let i = 0; i < cmds.length; ) {
    const c = cmds[i++]!;
    const op = c & 7;
    const n = c >> 3;
    if (op === 7) {
      if (courante[0]) courante.push([...courante[0]]);
      continue;
    }
    for (let k = 0; k < n; k++) {
      x += zigzag(cmds[i++]!);
      y += zigzag(cmds[i++]!);
      if (op === 1) {
        courante = [];
        lignes.push(courante);
      }
      courante.push([x, y]);
    }
  }
  return lignes;
}

export function decoderTuile(donnees: Uint8Array, tx: number, ty: number): Environnement {
  const env: Environnement = { batiments: [], lieux: [], habite: [] };
  if (donnees.length === 0) return env;
  const b = donnees[0] === 0x1f && donnees[1] === 0x8b ? gunzipSync(donnees) : donnees;
  const texte = new TextDecoder();
  for (const [no, couche] of champs(b)) {
    if (no !== 3 || typeof couche === 'number') continue;
    let nom = '';
    let etendue = 4096;
    const cles: string[] = [];
    const valeurs: string[] = [];
    const objets: Uint8Array[] = [];
    for (const [k, v] of champs(couche)) {
      if (k === 5 && typeof v === 'number') etendue = v;
      else if (typeof v === 'number') continue;
      else if (k === 1) nom = texte.decode(v);
      else if (k === 2) objets.push(v);
      else if (k === 3) cles.push(texte.decode(v));
      else if (k === 4) {
        const s = [...champs(v)].find(([n]) => n === 1)?.[1];
        valeurs.push(s instanceof Uint8Array ? texte.decode(s) : '');
      }
    }
    if (nom !== 'building' && nom !== 'poi' && nom !== 'landuse') continue;
    const versLonLat = ([x, y]: [number, number]): PointSens => {
      const n = 2 ** Z;
      return [
        ((tx + x / etendue) / n) * 360 - 180,
        (Math.atan(Math.sinh(Math.PI * (1 - (2 * (ty + y / etendue)) / n))) * 180) / Math.PI,
      ];
    };
    for (const o of objets) {
      let etiquettes: number[] = [];
      let forme: number[] = [];
      for (const [k, v] of champs(o)) {
        if (typeof v === 'number') continue;
        if (k === 2) etiquettes = entiers(v);
        else if (k === 4) forme = entiers(v);
      }
      const lire = (cle: string) => {
        for (let i = 0; i < etiquettes.length; i += 2) if (cles[etiquettes[i]!] === cle) return valeurs[etiquettes[i + 1]!];
        return undefined;
      };
      const lignes = geometrie(forme).map((l) => l.map(versLonLat));
      if (nom === 'building') env.batiments.push(...lignes);
      else if (nom === 'landuse') {
        if (['residential', 'suburb', 'neighbourhood', 'quarter'].includes(lire('class') ?? '')) env.habite.push(...lignes);
      } else if (!LIEUX_SANS_VALEUR.has(lire('class') ?? '')) env.lieux.push(...lignes.flat());
    }
  }
  return env;
}

export function tuileDe([lon, lat]: PointSens): [number, number] {
  const n = 2 ** Z;
  const r = (lat * Math.PI) / 180;
  return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n)];
}

const SOURCE = process.env['TUILES_OSM_URL'] ?? 'https://tiles.openfreemap.org/planet';
const GARDEES_MAX = 600;
const memoire = new Map<string, Promise<Environnement | null>>();
let modele: { url: Promise<string>; jusque: number } | null = null;

/** L'adresse des tuiles porte la date de la semaine : on la redemande deux fois par jour. */
function adresse(): Promise<string> {
  if (!modele || Date.now() > modele.jusque) {
    const url = fetch(SOURCE, { signal: AbortSignal.timeout(3_000) })
      .then((r) => r.json() as Promise<{ tiles: string[] }>)
      .then((j) => j.tiles[0]!);
    modele = { url, jusque: Date.now() + 12 * 3_600_000 };
    memoire.clear();
    url.catch(() => (modele = null));
  }
  return modele.url;
}

/** `null` quand la tuile n'a pas pu etre lue : l'appelant ne doit alors RIEN conclure. */
export function lireTuile(x: number, y: number): Promise<Environnement | null> {
  const cle = `${x}/${y}`;
  const deja = memoire.get(cle);
  if (deja) return deja;
  const demande = adresse()
    .then((u) => fetch(u.replace('{z}', String(Z)).replace('{x}', String(x)).replace('{y}', String(y)), { signal: AbortSignal.timeout(3_000) }))
    .then(async (r) => (r.ok ? decoderTuile(new Uint8Array(await r.arrayBuffer()), x, y) : null))
    .catch(() => null)
    .then((e) => {
      if (e === null) memoire.delete(cle);
      return e;
    });
  memoire.set(cle, demande);
  if (memoire.size > GARDEES_MAX) memoire.delete(memoire.keys().next().value!);
  return demande;
}
