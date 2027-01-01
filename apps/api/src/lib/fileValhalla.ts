/**
 * PROTEGER LE MOTEUR D'ITINERAIRE — document « 11 corrections navigation », 7.4.
 *
 *   << File d'attente avec un nombre maximal de calculs simultanes, et memoire des resultats identiques
 *   pendant 60 secondes. Si la file est pleine, l'application garde le trajet actuel et affiche
 *   seulement l'information : jamais de panne. >>
 *
 * UN BOUCHON SUR LA NATIONALE fait demander un detour a des centaines de conducteurs dans la meme
 * seconde. Lances tous ensemble, ces calculs ralentissaient aussi celui qui vient de rater sa sortie.
 */
export class FilePleine extends Error {}

/** << Nombre maximal de calculs simultanes (ADAPTER selon la machine). >> */
const SIMULTANES = Math.max(1, Number(process.env['VALHALLA_SIMULTANES']) || 8);
/** Au-dela, un detour attendrait plus longtemps que ses cinq secondes : autant le dire tout de suite. */
const ATTENTE_DETOUR = SIMULTANES * 4;
const ATTENTE_MAX = 500;

export class FileDeCalculs {
  private enCours = 0;
  private readonly attente: { lancer: () => void; presse: boolean }[] = [];
  constructor(
    private readonly simultanes = SIMULTANES,
    private readonly attenteDetour = ATTENTE_DETOUR,
  ) {}

  get charge(): { enCours: number; attente: number } {
    return { enCours: this.enCours, attente: this.attente.length };
  }

  /**
   * `presse` : un conducteur attend ce trajet — depart, sortie ratee. Il passe devant les detours de
   * confort, qui sont refuses des que la file est longue.
   */
  async passer<T>(calcul: () => Promise<T>, presse: boolean): Promise<T> {
    if (this.enCours >= this.simultanes) {
      if (this.attente.length >= (presse ? ATTENTE_MAX : this.attenteDetour)) throw new FilePleine('file pleine');
      await new Promise<void>((lancer) => {
        const place = presse ? this.attente.findIndex((a) => !a.presse) : -1;
        if (place < 0) this.attente.push({ lancer, presse });
        else this.attente.splice(place, 0, { lancer, presse });
      });
    } else this.enCours += 1;
    try {
      return await calcul();
    } finally {
      /* LA PLACE PASSE DIRECTEMENT AU SUIVANT : la rendre puis la reprendre laisserait un nouveau venu
       * doubler toute la file entre les deux. */
      const suivant = this.attente.shift();
      if (suivant) suivant.lancer();
      else this.enCours -= 1;
    }
  }
}

export const fileValhalla = new FileDeCalculs();

/* ------------------------------------------------------------------------- */
/* La memoire des detours identiques                                          */
/* ------------------------------------------------------------------------- */

const MEMOIRE_MS = 60_000;
const MEMOIRE_MAX = 2_000;

export class Memoire<T> {
  private readonly garde = new Map<string, { t: number; valeur: Promise<T> }>();

  /** La meme question, posee par deux conducteurs au meme moment, ne lance qu'un calcul. */
  lire(cle: string, calculer: () => Promise<T>, t = Date.now()): Promise<T> {
    const deja = this.garde.get(cle);
    if (deja && t - deja.t < MEMOIRE_MS) return deja.valeur;
    const valeur = calculer();
    this.garde.delete(cle);
    this.garde.set(cle, { t, valeur });
    /* Un echec ne se retient pas : le suivant a le droit d'essayer. */
    valeur.catch(() => {
      if (this.garde.get(cle)?.valeur === valeur) this.garde.delete(cle);
    });
    for (const [c, x] of this.garde) {
      if (this.garde.size <= MEMOIRE_MAX && t - x.t < MEMOIRE_MS) break;
      this.garde.delete(c);
    }
    return valeur;
  }
}

/** << Meme depart arrondi a 50 m, meme destination, meme liste de signalements. >> Le cap compte aussi :
 * deux voitures qui se croisent n'ont pas le meme detour. */
export function cleDetour(p: {
  from: { lat: number; lon: number };
  to: { lat: number; lon: number };
  heading?: number | undefined;
  signalements: readonly string[];
  reglages: readonly unknown[];
}): string {
  const kx = 111_320 * Math.cos((p.from.lat * Math.PI) / 180);
  return [
    Math.round((p.from.lat * 110_540) / 50),
    Math.round((p.from.lon * kx) / 50),
    p.to.lat.toFixed(5),
    p.to.lon.toFixed(5),
    p.heading === undefined ? '-' : Math.round(p.heading / 45) % 8,
    [...p.signalements].sort().join(','),
    JSON.stringify(p.reglages),
  ].join('|');
}
