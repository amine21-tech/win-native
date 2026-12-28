import { useEffect, useRef, useState } from 'react';
import { speakGuidance } from '../speech/voice';
import { useSpokenLanguage } from '../speech/useSpokenLanguage';
import { useSession } from '../store/session';
import { ANNONCE_DOUTEUX_M, type Language, type Surface } from '../shared';
import { phraseRouteDeTerre } from './instructions';
import { lireSurface, type Route } from './routing';

/** En dessous, on l'a passe avant d'avoir compris la phrase. */
const TRONCON_ANNONCE_M = 100;

/**
 * << Attention, route peut-etre non goudronnee sur 800 metres >> — document de decembre 2026,
 * point 2 : << une seule fois, environ 500 m avant le troncon >>, et << pas de recalcul
 * automatique : on previent seulement >>.
 *
 * LA SURFACE EST DEMANDEE A PART quand le trajet n'en porte pas — c'est le cas apres un recalcul,
 * que l'on ne fait pas attendre pour cela.
 */
export function useRouteDeTerre(p: {
  /** Guidage en cours, en voiture. */
  actif: boolean;
  route: Route | null;
  avanceM: number;
  lang: Language;
  /** Le meme avertissement a l'ecran : en kabyle et en derija, la voix n'a pas d'enregistrement. */
  onAnnonce: (longueurM: number) => void;
}): Surface | null {
  const [lue, setLue] = useState<{ route: Route; surface: Surface } | null>(null);
  const surface = p.route?.surface ?? (lue && lue.route === p.route ? lue.surface : null);

  useEffect(() => {
    const route = p.route;
    if (!p.actif || !route || route.surface) return;
    let annule = false;
    lireSurface(route.forme)
      .then((s) => {
        if (!annule && s) setLue({ route, surface: s });
      })
      .catch(() => {
        /* Sans reponse, on ne dit rien : un avertissement ne s'invente pas. */
      });
    return () => {
      annule = true;
    };
  }, [p.actif, p.route]);

  const langueVoix = useSpokenLanguage(p.lang);
  const voix = useSession((s) => s.voiceGuidanceEnabled);
  /** Troncons deja annonces, reperes par leur PLACE sur la carte et non par leur distance : apres
   * un recalcul le trajet repart de zero, et le meme chemin serait annonce deux fois. */
  const dits = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!p.actif) dits.current.clear();
  }, [p.actif]);

  useEffect(() => {
    if (!p.actif || !p.route || !surface?.aVerifier) return;
    for (const [debut, fin] of surface.troncons) {
      if (fin - debut < TRONCON_ANNONCE_M || p.avanceM >= fin || debut - p.avanceM > ANNONCE_DOUTEUX_M) continue;
      const i = p.route.cumulativeM.findIndex((m) => m >= fin - 1);
      const [lon, lat] = p.route.geometry[i < 0 ? p.route.geometry.length - 1 : i]!;
      const cle = `${lon.toFixed(3)},${lat.toFixed(3)}`;
      if (dits.current.has(cle)) continue;
      dits.current.add(cle);
      const reste = fin - Math.max(debut, p.avanceM);
      p.onAnnonce(reste);
      if (voix) speakGuidance(phraseRouteDeTerre(langueVoix, reste), langueVoix, undefined, p.lang);
      break;
    }
  }, [p, surface, voix, langueVoix]);

  return p.actif ? surface : null;
}
