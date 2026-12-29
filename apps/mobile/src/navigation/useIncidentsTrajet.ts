import { useCallback, useEffect, useRef, useState } from 'react';
import { speakGuidance } from '../speech/voice';
import { useSpokenLanguage } from '../speech/useSpokenLanguage';
import { useSession } from '../store/session';
import {
  debutDuTrajet,
  ENTRE_CHANGEMENTS_MS,
  estIncident,
  INCIDENT_SUR_TRACE_M,
  NEARBY_RADIUS_M,
  projeterSurLigne,
  VERIFICATION_INCIDENTS_MS,
  type KindIncident,
  type Language,
  type Report,
} from '../shared';
import { resteAParcourir } from './comete';
import { phraseIncident } from './instructions';
import { demanderDetour, type Route } from './routing';

type Coords = { lat: number; lon: number };

export type AnnonceIncident =
  | { type: 'detour'; raison: KindIncident; gainS: number; ecartS: number; annulable: boolean; ancien: Route; nouveau: Route; ids: string[] }
  | { type: 'prudence' }
  /** Route barree confirmee devant : le nouveau trajet est applique, << meme ecran >>. */
  | { type: 'barree' };

/**
 * BOUCHON, ACCIDENT, INONDATION PENDANT LA NAVIGATION — document de decembre 2026, point 1.
 *
 *   << A chaque evenement "signalement active" recu par Socket.io, et en plus toutes les 30
 *   secondes pendant la navigation. >>
 *
 * LE TELEPHONE VOIT, LE SERVEUR JUGE. Le telephone recoit deja les signalements en direct ; il
 * regarde s'il y en a un des trois types devant lui, et seulement alors interroge le serveur. Sur
 * un trajet sans incident — presque tous — ce crochet ne fait donc AUCUNE requete.
 *
 * C'est le serveur qui sait si deux personnes l'ont signale, qui calcule le detour et decide s'il
 * vaut la peine : voir apps/api/src/routes/routing.ts.
 */
export function useIncidentsTrajet(p: {
  /** Guidage en cours, en voiture : << rien ne change pour les trajets a pied >>. */
  actif: boolean;
  position: Coords | null;
  destination: Coords | null;
  route: Route | null;
  avanceM: number;
  tempsRestantS: number | null;
  reports: readonly Report[];
  lang: Language;
  getHeading: () => number | undefined;
  /** Zones deja evitees pendant ce trajet, relues par chaque recalcul. */
  zones: React.MutableRefObject<Coords[]>;
  /** << L'incident est ignore pour cette navigation. >> */
  ignores: React.MutableRefObject<Set<string>>;
  appliquer: (route: Route) => void;
}) {
  const [annonce, setAnnonce] = useState<AnnonceIncident | null>(null);
  const etat = useRef(p);
  etat.current = p;
  const enCours = useRef(false);
  const dernierChangement = useRef(-Infinity);
  const langueVoix = useSpokenLanguage(p.lang);
  const voix = useSession((s) => s.voiceGuidanceEnabled);
  const dire = useRef<(raison: KindIncident | 'prudence', gainS: number) => void>(() => {});
  dire.current = (raison, gainS) => {
    /* Sans enregistrement, le kabyle et la derija se taisent : c'est la regle du client. */
    if (voix) speakGuidance(phraseIncident(langueVoix, raison, Math.round(gainS / 60)), langueVoix, undefined, p.lang);
  };

  const verifier = useCallback(async () => {
    const { actif, position, destination, route, avanceM, tempsRestantS, reports, lang, getHeading, zones, ignores } =
      etat.current;
    if (!actif || !position || !destination || !route || tempsRestantS === null || enCours.current) return;
    /* << Au maximum un changement automatique toutes les 2 minutes. >> L'inondation, elle,
     * n'attend pas : << une route sous l'eau est dangereuse, on l'evite toujours >>. */
    const recent = Date.now() - dernierChangement.current < ENTRE_CHANGEMENTS_MS;
    const candidats = reports.filter(
      (r) => estIncident(r.kind) && !ignores.current.has(r.id) && (!recent || r.kind === 'flood'),
    );
    if (candidats.length === 0) return;
    const devant = debutDuTrajet(resteAParcourir(route, avanceM), NEARBY_RADIUS_M);
    if (!candidats.some((r) => (projeterSurLigne([r.lon, r.lat], devant)?.distanceM ?? Infinity) <= INCIDENT_SUR_TRACE_M)) return;

    enCours.current = true;
    try {
      const r = await demanderDetour({
        from: position,
        to: destination,
        narrationLanguage: lang === 'en' ? 'en-US' : 'fr-FR',
        heading: getHeading(),
        prefs: useSession.getState().routePrefs,
        trace: devant,
        tempsRestantS,
        zones: zones.current,
        ignores: [...ignores.current],
      });
      /* LE TRAJET A PU CHANGER PENDANT LA REPONSE — sortie manquee, autre destination, arrivee.
       * Un detour calcule pour un autre trajet ne vaut plus rien. */
      if (!r || etat.current.route !== route || !etat.current.actif) return;
      if (r.type === 'prudence') {
        for (const id of r.ids) ignores.current.add(id);
        setAnnonce({ type: 'prudence' });
        return;
      }
      if (recent && r.raison !== 'flood') return;
      dernierChangement.current = Date.now();
      zones.current = [...zones.current, ...r.zones].slice(-10);
      etat.current.appliquer(r.route);
      setAnnonce({ ...r, type: 'detour', ancien: route, nouveau: r.route });
    } catch {
      /* Pas de reseau : le trajet actuel continue, et la question sera reposee dans trente
       * secondes. Rien a annoncer — rien n'a change. */
    } finally {
      enCours.current = false;
    }
  }, []);

  useEffect(() => {
    void verifier();
  }, [p.reports, p.route, p.actif, verifier]);
  useEffect(() => {
    if (!p.actif) return;
    const m = setInterval(() => void verifier(), VERIFICATION_INCIDENTS_MS);
    return () => clearInterval(m);
  }, [p.actif, verifier]);

  /* Fin du guidage : l'annonce et les deux minutes ne valent que pour lui. */
  useEffect(() => {
    if (p.actif) return;
    setAnnonce(null);
    dernierChangement.current = -Infinity;
  }, [p.actif]);
  /* Un autre trajet est arrive entre-temps : << garder l'ancien >> n'a plus de sens. */
  useEffect(() => {
    if (annonce?.type === 'detour' && p.route !== annonce.nouveau) setAnnonce(null);
  }, [annonce, p.route]);

  /* LA VOIX PARLE APRES CELLE DU GUIDAGE, d'ou un effet et non un appel direct : un nouveau trajet
   * fait redire la consigne de depart, qui couperait << Bouchon evite >>. Ce crochet est monte
   * apres la session de navigation ; ses effets passent donc apres les siens. */
  useEffect(() => {
    if (!annonce || annonce.type === 'barree') return;
    dire.current(annonce.type === 'prudence' ? 'prudence' : annonce.raison, annonce.type === 'detour' ? annonce.gainS : 0);
  }, [annonce]);

  const fermer = useCallback(() => setAnnonce(null), []);
  const annuler = useCallback(() => {
    if (annonce?.type !== 'detour' || !annonce.annulable) return;
    const { ignores, zones, appliquer } = etat.current;
    for (const id of annonce.ids) ignores.current.add(id);
    zones.current = zones.current.slice(0, -annonce.ids.length);
    setAnnonce(null);
    appliquer(annonce.ancien);
  }, [annonce]);

  return { annonce, fermer, annuler };
}
