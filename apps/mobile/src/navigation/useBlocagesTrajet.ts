import { useCallback, useEffect, useRef } from 'react';
import { blocageEnVigueur, projeterSurLigne, type Report } from '../shared';
import { resteAParcourir } from './comete';
import { lireBlocages, type Route } from './routing';

/** << Une boucle toutes les 60 secondes reverifie les navigations actives. >> */
const VERIFICATION_MS = 60_000;
/** Un signalement a cette distance du trajet vaut la peine de poser la question tout de suite. */
const PROCHE_M = 80;

/**
 * UNE ROUTE BARREE OU UN SENS INTERDIT COUPE-T-IL LE TRAJET EN COURS ? — document << Recalcul
 * fiable >>, 29 decembre, regle 4.
 *
 * LE SERVEUR JUGE, et non plus le telephone. Celui-ci comparait des distances : un barrage sur la
 * rue d'a cote, a quinze metres, le faisait recalculer pour rien ; et il ne connaissait que les
 * signalements a cinq kilometres a la ronde. Le serveur sait a QUELLE route le blocage est
 * accroche, et regarde le trajet jusqu'au bout.
 *
 * DEUX DECLENCHEURS : un blocage confirme qui apparait pres du trajet, aussitot ; et toutes les
 * soixante secondes, pour ce qui est loin devant.
 */
export function useBlocagesTrajet(p: {
  /** Guidage en cours, en voiture : << les navigations a pied ne sont jamais recalculees >>. */
  actif: boolean;
  route: Route | null;
  avanceM: number;
  /** Segment du trajet ou l'on se trouve : le serveur ne regarde que la suite. */
  segment: number;
  reports: readonly Report[];
  /** Appele une seule fois par blocage. */
  onCoupe: (coupe: { blocages: string[]; sens: string[] }, route: Route) => void;
}) {
  const etat = useRef(p);
  etat.current = p;
  const traites = useRef<Set<string>>(new Set());
  const enCours = useRef(false);

  const verifier = useCallback(async () => {
    const { actif, route, segment } = etat.current;
    if (!actif || !route || enCours.current) return;
    enCours.current = true;
    try {
      const r = await lireBlocages(route.forme, segment);
      /* Le trajet a change pendant la reponse : elle ne parle plus de lui. */
      if (etat.current.route !== route || !etat.current.actif) return;
      const blocages = r.blocages.filter((id) => !traites.current.has(id));
      const sens = r.sens.filter((id) => !traites.current.has(id));
      if (blocages.length === 0 && sens.length === 0) return;
      for (const id of [...blocages, ...sens]) traites.current.add(id);
      etat.current.onCoupe({ blocages, sens }, route);
    } catch {
      /* Pas de reseau, ou serveur pas encore a jour : la question sera reposee dans une minute. */
    } finally {
      enCours.current = false;
    }
  }, []);

  useEffect(() => {
    if (!p.actif) {
      traites.current.clear();
      return;
    }
    const m = setInterval(() => void verifier(), VERIFICATION_MS);
    return () => clearInterval(m);
  }, [p.actif, verifier]);

  useEffect(() => {
    const { route, avanceM } = etat.current;
    if (!p.actif || !route) return;
    const nouveaux = p.reports.filter(
      (r) =>
        r.kind === 'block' &&
        !traites.current.has(r.id) &&
        blocageEnVigueur({ temoins: r.temoins, bloqueLe: r.bloqueLe, oui: r.praticableOui }),
    );
    if (nouveaux.length === 0) return;
    const devant = resteAParcourir(route, avanceM);
    if (nouveaux.some((r) => (projeterSurLigne([r.lon, r.lat], devant)?.distanceM ?? Infinity) <= PROCHE_M)) void verifier();
  }, [p.reports, p.actif, p.route, verifier]);
}
