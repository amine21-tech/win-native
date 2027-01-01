/**
 * DES MINUTERIES QUI SONNENT AUSSI APPLICATION QUITTEE.
 *
 * Android suspend celles de React Native des que l'application passe en arriere-plan : un
 * `setTimeout` d'une seconde y attend le retour a l'ecran. Le guidage, lui, continue — et un appel
 * reseau sans echeance, ou une verification de route barree qui ne revient plus, l'arreterait.
 *
 * Le service de localisation, lui, bat chaque seconde. `battre()` est appele a chaque mesure et fait
 * sonner ce qui est en retard. A l'ecran, rien ne change : la minuterie ordinaire sonne la premiere.
 */
type Minuterie = { fn: () => void; echeance: number; periode: number | null; id: ReturnType<typeof setTimeout> };

/** En dessous de ce retard, la minuterie ordinaire n'est qu'un peu en retard : on la laisse faire. */
const RETARD_MS = 400;
const actives = new Set<Minuterie>();

function armer(m: Minuterie, dansMs: number): void {
  m.echeance = Date.now() + dansMs;
  m.id = setTimeout(() => sonner(m), dansMs);
}

function sonner(m: Minuterie): void {
  clearTimeout(m.id);
  if (!actives.has(m)) return;
  if (m.periode === null) actives.delete(m);
  else armer(m, m.periode);
  m.fn();
}

function planifier(fn: () => void, ms: number, periode: number | null): () => void {
  const m = { fn, echeance: 0, periode, id: 0 as unknown as ReturnType<typeof setTimeout> };
  actives.add(m);
  armer(m, ms);
  return () => {
    actives.delete(m);
    clearTimeout(m.id);
  };
}

/** Comme `setTimeout`. Rend de quoi l'annuler. */
export const apres = (ms: number, fn: () => void): (() => void) => planifier(fn, ms, null);
/** Comme `setInterval`. Rend de quoi l'arreter. */
export const toutesLes = (ms: number, fn: () => void): (() => void) => planifier(fn, ms, ms);

export function battre(maintenant = Date.now()): void {
  for (const m of [...actives]) if (maintenant - m.echeance > RETARD_MS) sonner(m);
}
