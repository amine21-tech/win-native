import { apres, toutesLes } from '../utils/minuterie';
import { useCallback, useEffect, useRef, useState } from 'react';
import { speakGuidance } from '../speech/voice';
import { useSpokenLanguage } from '../speech/useSpokenLanguage';
import { useSession } from '../store/session';
import {
  debutDuTrajet,
  ENTRE_CHANGEMENTS_MS,
  estIncident,
  formatDistance,
  INCIDENT_SUR_TRACE_M,
  perimetreM,
  projeterSurLigne,
  VERIFICATION_INCIDENTS_MS,
  type KindIncident,
  type Language,
  type Report,
} from '../shared';
import { readJson, StorageKeys, writeJson } from '../store/storage';
import { resteAParcourir } from './comete';
import { phraseIncident, phraseSansDetour } from './instructions';
import type { Raison } from './recalcul';
import { demanderDetour, type Route } from './routing';

type Coords = { lat: number; lon: number };

export type AnnonceIncident =
  | { type: 'detour'; raison: KindIncident; gainS: number; ecartS: number; annulable: boolean; ancien: Route; nouveau: Route; ids: string[] }
  /** On informe, sans rien changer : aucun detour, ou serveur trop charge pour en chercher un. */
  | { type: 'info'; raison: KindIncident | 'block'; distanceM: number | null; sansDetour: boolean }
  /** Route barree confirmee devant : le nouveau trajet est applique. */
  | { type: 'barree' };

const RAISON: Record<KindIncident, Raison> = { jam: 'BOUCHON', crash: 'ACCIDENT', flood: 'INONDATION' };

/** << Chaque affiche n'apparait qu'une seule fois par signalement et par conducteur >> ; elle ne revient
 * que si le signalement change de nature — << un bouchon qui devient un accident >>. */
const VUES_MAX = 300;
const ETALEMENT_MS = 1_500;
function dejaVue(ids: readonly string[], raison: string): boolean {
  const vues = readJson<string[]>(StorageKeys.affichesVues, []);
  const cles = ids.map((id) => `${id}|${raison}`);
  if (cles.length > 0 && cles.every((c) => vues.includes(c))) return true;
  writeJson(StorageKeys.affichesVues, [...new Set([...vues, ...cles])].slice(-VUES_MAX));
  return false;
}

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
  /** << Autoroute et voie rapide >> : on y regarde a cinq kilometres, et non a trois. */
  surVoieRapide: () => boolean;
  /** L'anti-boucle laisserait-il passer un changement ? Sinon, on n'interroge meme pas le serveur. */
  possible: (raison: Raison) => boolean;
  appliquer: (raison: Raison, route: Route, enChemin: boolean) => boolean;
}) {
  const [annonce, setAnnonce] = useState<AnnonceIncident | null>(null);
  const etat = useRef(p);
  etat.current = p;
  const enCours = useRef(false);
  const dernierChangement = useRef(-Infinity);
  /** << Une seule recherche par signalement >> : ce qui a deja ete cherche, et sous quelle nature. */
  const cherches = useRef(new Map<string, string>());
  const langueVoix = useSpokenLanguage(p.lang);
  const voix = useSession((s) => s.voiceGuidanceEnabled);
  const dire = useRef<(a: AnnonceIncident) => void>(() => {});
  dire.current = (a) => {
    /* Sans enregistrement, le kabyle et la derija se taisent : c'est la regle du client. */
    if (!voix || a.type === 'barree' || (a.type === 'info' && a.raison === 'block')) return;
    const phrase =
      a.type === 'detour'
        ? phraseIncident(langueVoix, a.raison, Math.max(1, Math.round(a.gainS / 60)))
        : a.distanceM === null
          ? null
          : phraseSansDetour(langueVoix, a.raison as KindIncident, formatDistance(a.distanceM, langueVoix === 'en' ? 'en' : 'fr'), a.sansDetour);
    if (phrase) speakGuidance(phrase, langueVoix, undefined, p.lang);
  };

  const verifier = useCallback(async () => {
    const { actif, position, destination, route, avanceM, tempsRestantS, reports, lang, getHeading, zones, ignores } =
      etat.current;
    if (!actif || !position || !destination || !route || tempsRestantS === null || enCours.current) return;
    /* << Au maximum un changement automatique toutes les 2 minutes. >> L'inondation, elle,
     * n'attend pas : << une route sous l'eau est dangereuse, on l'evite toujours >>. */
    const recent = Date.now() - dernierChangement.current < ENTRE_CHANGEMENTS_MS;
    const candidats = reports.filter(
      (r) =>
        estIncident(r.kind) &&
        !ignores.current.has(r.id) &&
        (!recent || r.kind === 'flood') &&
        cherches.current.get(r.id) !== r.kind,
    );
    if (candidats.length === 0) return;
    const devant = debutDuTrajet(resteAParcourir(route, avanceM), perimetreM(etat.current.surVoieRapide()));
    const surTrace = candidats
      .map((r) => ({ r, p: projeterSurLigne([r.lon, r.lat], devant) }))
      .filter((x) => (x.p?.distanceM ?? Infinity) <= INCIDENT_SUR_TRACE_M);
    if (surTrace.length === 0) return;
    /* Trop tot apres un autre changement : rien n'est demande, et la question reviendra. */
    if (!etat.current.possible(RAISON[surTrace[0]!.r.kind as KindIncident])) return;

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
      const retenir = (ids: readonly string[]) => {
        for (const id of ids) {
          const kind = etat.current.reports.find((x) => x.id === id)?.kind;
          if (kind) cherches.current.set(id, kind);
        }
      };
      if (r.type === 'vu') {
        retenir(r.ids);
        return;
      }
      if (r.type === 'info') {
        /* File pleine : rien n'a ete cherche, on le redemandera. L'affiche, elle, ne revient pas. */
        if (r.sansDetour) retenir(r.ids);
        if (dejaVue(r.ids, r.raison)) return;
        const ici = surTrace.find((x) => r.ids.includes(x.r.id));
        setAnnonce({ ...r, distanceM: r.distanceM ?? ici?.p?.avanceM ?? null });
        return;
      }
      if (recent && r.raison !== 'flood') return;
      /* LES ZONES D'ABORD : le nouveau trajet ne doit pas etre recalcule sans elles. */
      const avant = zones.current;
      zones.current = [...avant, ...r.zones].slice(-10);
      if (!etat.current.appliquer(RAISON[r.raison], r.route, false)) {
        zones.current = avant;
        return;
      }
      retenir(r.ids);
      dejaVue(r.ids, r.raison);
      dernierChangement.current = Date.now();
      setAnnonce({ ...r, type: 'detour', ancien: route, nouveau: r.route });
    } catch {
      /* Pas de reseau : le trajet actuel continue, et la question sera reposee dans trente
       * secondes. Rien a annoncer — rien n'a change. */
    } finally {
      enCours.current = false;
    }
  }, []);

  /* UN SIGNALEMENT ARRIVE CHEZ TOUT LE MONDE A LA MEME SECONDE. Les questions s'etalent donc un peu :
   * mille telephones ne doivent pas ralentir celui qui vient de rater sa sortie. */
  useEffect(() => apres(Math.random() * ETALEMENT_MS, () => void verifier()), [p.reports, p.route, p.actif, verifier]);
  useEffect(() => {
    if (!p.actif) return;
    return toutesLes(VERIFICATION_INCIDENTS_MS, () => void verifier());
  }, [p.actif, verifier]);

  /* Fin du guidage : l'annonce et les deux minutes ne valent que pour lui. */
  useEffect(() => {
    if (p.actif) return;
    setAnnonce(null);
    dernierChangement.current = -Infinity;
    cherches.current.clear();
  }, [p.actif]);
  /* Un autre trajet est arrive entre-temps : << garder l'ancien >> n'a plus de sens. */
  useEffect(() => {
    if (annonce?.type === 'detour' && p.route !== annonce.nouveau) setAnnonce(null);
  }, [annonce, p.route]);

  /* LA VOIX PARLE APRES CELLE DU GUIDAGE, d'ou un effet et non un appel direct : un nouveau trajet
   * fait redire la consigne de depart, qui couperait << Bouchon evite >>. Ce crochet est monte
   * apres la session de navigation ; ses effets passent donc apres les siens. */
  useEffect(() => {
    if (annonce) dire.current(annonce);
  }, [annonce]);

  const fermer = useCallback(() => setAnnonce(null), []);
  const annuler = useCallback(() => {
    if (annonce?.type !== 'detour' || !annonce.annulable) return;
    const { ignores, zones, appliquer } = etat.current;
    for (const id of annonce.ids) ignores.current.add(id);
    zones.current = zones.current.slice(0, -annonce.ids.length);
    setAnnonce(null);
    /* C'est le conducteur qui le demande : aucun delai ne s'y oppose. */
    appliquer('CHOIX_CONDUCTEUR', annonce.ancien, true);
  }, [annonce]);

  return { annonce, fermer, annuler };
}
