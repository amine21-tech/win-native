import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SelecteurMode } from './SelecteurMode';
import { REPORT_EMOJI } from '../reports/kinds';
import { ecartDuree } from '../navigation/ecartDuree';
import type { Route, RouteMode } from '../navigation/routing';
import { voiePrincipale } from '../navigation/voiePrincipale';
import { formatDistance, formatDuration } from '../shared';
import { radius, spacing, typography, type Palette } from '../theme';

/* Les trois couleurs de la maquette validee du 27 octobre, au point pres. Elles sont FIGEES et
 * ne suivent pas le theme : ce sont des fonds pleins, et le texte pose dessus doit rester
 * lisible de jour comme de nuit. */
const VERT_DISTANCE = '#0B5B2C';
const GRIS_DUREE = '#F3F4F6';
/* Les trois cartes de trajet — document « Itineraires alternatifs », section 2 bis. Le bandeau de
 * chaque carte a la couleur de son trace ; l'etiquette bleue est un cran plus foncee, sinon neuf
 * points et demi de bleu clair sur blanc ne se lisent pas au soleil. */
const VERT_TRACE = '#0F5C2E';
const FOND_CHOISI = '#F2F8F4';
const BLEU_TRACE = '#6F95C4';
const BLEU_ETIQUETTE = '#4F7FB8';
const OR_MEILLEUR = '#D4A017';
const OR_CLAIR = '#FFE7A8';
const BRUN = '#6B4400';
const ROUGE_INCIDENT = '#C62828';
const ORANGE_CLAIR = '#FFE0BF';
const BRUN_ORANGE = '#6B3B00';

/* LE DOUBLE CADRE DU 8 NOVEMBRE, point 7 : un cadre exterieur vert de 3 points en rayon 16, un
 * cadre interieur dore de 1,5 point en rayon 10, a 12 points du premier.
 *
 * POURQUOI DEUX CADRES PLUTOT QU'UN. La fiche en avait un seul, avec un bord superieur vert de
 * trois points — le << encadrement >> demande le 27 octobre. Le double cadre dit autre chose :
 * il ne separe pas la carte du reste de la fiche, il la designe comme LE contenu de la fiche.
 * C'est la mise en page des documents officiels algeriens, et sur une carte de destination elle
 * se lit comme un sceau. C'est aussi, accessoirement, ce que le client dessine.
 *
 * Les deux couleurs sont FIGEES, comme les trois du dessus et pour la meme raison : les fonds
 * qu'elles encadrent le sont. */
const VERT_CADRE = '#0D6E4F';
const OR_CADRE = '#FFD864';

type Props = {
  routes: Route[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  loading: boolean;
  error: boolean;
  mode: RouteMode;
  onModeChange: (mode: RouteMode) => void;
  onStart: () => void;
  colors: Palette;
  /** Fiche reduite : seuls les trajets et « C'est parti » restent, la carte prend la place. */
  reduite?: boolean;
  /** Le bouton de depart est deja epingle ailleurs sur la fiche : ne pas en mettre un second. */
  sansDepart?: boolean;
};

/**
 * LES TROIS BOUTONS DE PROFIL ONT QUITTE CETTE FICHE — point D du correctif v2.
 *
 *   << Le cadre resultat d'itineraire affiche 3 boutons non demandes : "Plus court" (source de
 *   confusion) + "Autoroute" + "Sans autoroute" (redondants). Ces 3 boutons n'ont pas ete
 *   demandes et encombrent l'interface. [...] Conserver : "En voiture" + "A pied" + les 3
 *   alternatives (inchanges). >>
 *
 * IL FAUT DIRE QUE C'EST UN RETOURNEMENT, PARCE QUE C'EN EST UN. Le 21 novembre, le meme client
 * ecrivait : << les 3 boutons UI existants (avec autoroute / sans autoroute / plus court)
 * continuent de fonctionner exactement comme avant >>. Il n'y en avait alors que deux, et le
 * troisieme — << Plus court >> — a ete ajoute pour lui. C'est lui qu'il appelle aujourd'hui
 * << source de confusion >>. Les deux lectures se tiennent : trois boutons de reglage sous deux
 * boutons de mode et au-dessus de trois alternatives, cela fait huit choix dans un cadre, et
 * Waze comme Google Maps n'en montrent aucun a cet endroit.
 *
 * CE QUI N'EST PAS SUPPRIME POUR AUTANT : LE REGLAGE LUI-MEME. `routePrefs.profil` reste dans
 * le store, reste envoye au serveur, et vaut toujours << le plus court >> par defaut — c'est
 * d'ailleurs ce que le point G du meme document redemande (<< priorite = la route la plus
 * courte >>). Seuls les BOUTONS partent. Sa parenthese << filtres avances -> Reglages globaux >>
 * ne peut pas etre suivie aujourd'hui : l'application n'a pas d'ecran de reglages globaux. Le
 * jour ou elle en aura un, le reglage y est deja, avec ses trois libelles encore traduits dans
 * les cinq langues — il n'y aura qu'a l'afficher.
 */

/** Carte "resume de trajet" : reprise de `.tripcard` en v83 — distance/duree, bascule voiture/pied,
 * itineraires alternatifs, bouton demarrer. */
export function TripCard({ routes, selectedIndex, onSelect, loading, error, mode, onModeChange, onStart, colors, reduite = false, sansDepart = false }: Props) {
  const { t } = useTranslation();
  const selected = routes[selectedIndex];
  const avecIncident = routes.find((r) => r.incident)?.incident;
  const aVerifier = (r: Route) => r.surface?.aVerifier === true;
  /* << Conseille >> et non << rapide >> des qu'un trajet douteux va plus vite que lui. */
  const goudronConseille = routes.length > 1 && !aVerifier(routes[0]!) && routes.some((r) => aVerifier(r) && r.durationS < routes[0]!.durationS);

  return (
    /* BORDURE VERTE SUPERIEURE (point 6). Trois points de vert en haut du cadre : c'est ce qui
       le detache du reste de la fiche et lui donne un bord, au lieu d'un rectangle pose sans
       limite franche. Le client l'a demandee explicitement, et c'est aussi ce qui repond au
       reproche de cadre « sans encadrement ». */
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      {/* LE CADRE INTERIEUR DORE. Il enveloppe tout le contenu, y compris l'indicateur de
          chargement et le message d'erreur : un cadre qui n'apparaitrait qu'une fois le trajet
          calcule ferait sauter la fiche au moment ou elle se remplit. */}
      <View style={styles.cadreInterieur}>
      {loading ? (
        <ActivityIndicator color={colors.accent} style={{ paddingVertical: spacing.lg }} />
      ) : error || !selected ? (
        <Text style={[typography.caption, styles.errorText, { color: colors.textMuted }]}>{t('trip.unavailable')}</Text>
      ) : (
        <>
          {/* DEUX CARTES METRIQUES — maquette validee du 27 octobre.
            *
            * Elles remplacent trois tuiles separees par des filets, dont celle du << statut >>
            * ajoutee le 23 octobre a la demande du meme client. L'information n'est pas perdue :
            * la fiche affiche deja, au-dessus, « ⭐ Ajoute par WIN VIP » ou « Ajoute par WIN ».
            * Elle etait donc ecrite deux fois, et la maquette d'aujourd'hui tranche.
            *
            * La carte de distance porte un fond vert plein et la duree un fond gris : leurs
            * textes sont FIGES, puisque leurs fonds le sont. C'est la regle qui a deja coute un
            * ecran illisible en mode nuit (menu de signalement, 26 octobre). */}
          {reduite ? null : (
          <>
          <View style={styles.metrics}>
            <View style={[styles.carteMetrique, { backgroundColor: VERT_DISTANCE }]}>
              <Text style={styles.metriqueValeurClaire} numberOfLines={1} adjustsFontSizeToFit>
                {formatDistance(selected.distanceM)}
              </Text>
              <Text style={styles.metriqueLibelleClair}>{t('trip.distance')}</Text>
            </View>
            <View style={[styles.carteMetrique, { backgroundColor: GRIS_DUREE }]}>
              <Text style={styles.metriqueValeurSombre} numberOfLines={1} adjustsFontSizeToFit>
                {formatDuration(selected.durationS)}
              </Text>
              <Text style={styles.metriqueLibelleSombre}>{t('trip.duration')}</Text>
            </View>
          </View>

          <SelecteurMode mode={mode} onChange={onModeChange} />
          </>
          )}

          {/* AUCUN AUTRE CHEMIN : on montre quand meme le trajet, et on dit ce qu'il traverse. */}
          {selected?.blocageIgnore ? (
            <View style={styles.avis}>
              <Text style={styles.avisTexte}>⛔ {t('incident.sansDetour')}</Text>
            </View>
          ) : null}
          {/* << DES LE DEPART >> — document de decembre 2026, ecran 3. */}
          {avecIncident ? (
            <View style={styles.avis}>
              <Text style={styles.avisTexte}>
                {REPORT_EMOJI[avecIncident.raison]} {t(`incident.depart_${avecIncident.raison}`)}
              </Text>
            </View>
          ) : null}

          {routes.length > 1 ? (
            <View style={styles.altRow}>
              {routes.map((r, i) => {
                /* LA ROUTE PAR LAQUELLE CETTE ALTERNATIVE PASSE — point D du correctif v2.
                 *
                 * Le calcul est dans `navigation/voiePrincipale` et non ici : il tranche entre
                 * plusieurs candidats, se tait quand aucun ne s'impose, et ces cas-la s'eprouvent
                 * hors du telephone (voir scripts/verifier-voie-principale.ts).
                 *
                 * UN APPEL DE FONCTION, ET SURTOUT PAS UN HOOK : on est dans un `.map`, ou le
                 * nombre d'elements change avec le nombre d'alternatives renvoyees par le
                 * serveur. Un hook ici ferait varier le nombre de hooks d'un rendu a l'autre, et
                 * c'est l'ecran noir qu'on a deja paye deux fois. */
                const via = voiePrincipale(r.maneuvers);
                const choisie = i === selectedIndex;
                /* La carte choisie a un fond fige : ses textes le sont donc aussi. */
                const texte = choisie ? '#15201C' : colors.text;
                const discret = choisie ? '#5E6B64' : colors.textMuted;
                const ecart = ecartDuree(r.durationS - routes[0]!.durationS);
                return (
                <Pressable
                  key={i}
                  onPress={() => onSelect(i)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: choisie }}
                  style={[
                    styles.altChip,
                    choisie ? styles.altChipChoisie : { borderColor: colors.border, backgroundColor: colors.surface },
                  ]}
                >
                  <View style={[styles.altBandeau, { backgroundColor: i === 0 ? VERT_TRACE : r.incident ? ROUGE_INCIDENT : BLEU_TRACE }]} />
                  {choisie ? (
                    <View style={styles.altCoche}>
                      <Text allowFontScaling={false} style={styles.altCocheTexte}>✓</Text>
                    </View>
                  ) : null}
                  {/* UNE INFORMATION PAR LIGNE, ET AUCUNE NE SE REPLIE — << avant : "+7 / min"
                      passait sur deux lignes >>. Ce qui est trop long se serre ; seul le nom de
                      la route se coupe, par des points de suspension. */}
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[
                      styles.altChipTitle,
                      { color: r.incident ? ROUGE_INCIDENT : i === 0 ? (choisie ? VERT_TRACE : colors.accent) : BLEU_ETIQUETTE },
                      choisie && { marginRight: 18 },
                    ]}
                  >
                    {r.incident
                      ? t(`incident.avec_${r.incident.raison}`)
                      : i === 0
                        ? t(goudronConseille ? 'surface.carteGoudron' : 'trip.carteRapide')
                        : t('trip.carteAlt', { n: i })}
                  </Text>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.altChipDuree, { color: texte }]}>
                    {formatDuration(r.durationS)}
                  </Text>
                  <View style={[styles.altPastille, { backgroundColor: aVerifier(r) ? ORANGE_CLAIR : i === 0 ? OR_MEILLEUR : OR_CLAIR }]}>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={[styles.altPastilleTexte, { color: aVerifier(r) ? BRUN_ORANGE : i === 0 ? '#FFFFFF' : BRUN }]}
                    >
                      {aVerifier(r)
                        ? `⚠ ${t('surface.aVerifier')}`
                        : i === 0
                          ? `★ ${t(avecIncident || goudronConseille ? 'trip.conseille' : 'trip.meilleur')}`
                          : (ecart ?? t('trip.sameDuration'))}
                    </Text>
                  </View>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.altChipSub, { color: texte }]}>
                    {formatDistance(r.distanceM)}
                  </Text>
                  {/* << Via A1 · Autoroute >>. La ligne DISPARAIT quand la route n'a pas de nom
                      — le cas le plus courant en Algerie, ou la plupart des voies ne sont pas
                      nommees dans OpenStreetMap : une ligne vide y serait pire que rien. */}
                  {via.nom !== '' ? (
                    <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.altChipVia, { color: discret }]}>
                      {t(via.surAutoroute ? 'trip.viaAutoroute' : 'trip.via', { nom: via.nom })}
                    </Text>
                  ) : null}
                </Pressable>
                );
              })}
            </View>
          ) : null}

          {/* L'AVERTISSEMENT EST SOUS LES CARTES, sur toute la largeur : dans une carte de
              quatre-vingt-dix points, sa phrase aurait pris neuf lignes. */}
          {routes.some(aVerifier) ? (
            <View style={styles.avis}>
              <Text style={styles.avisTexte}>⚠ {t('surface.avis')}</Text>
            </View>
          ) : null}

          {/* « C'est parti ! » : vert plein, fleche de lecture, et une ombre portee. L'ombre
              n'est pas un ornement — c'est elle qui detache le geste principal du reste de la
              feuille, ou tout le monde est plat. */}
          {sansDepart ? null : (
          <Pressable
            onPress={onStart}
            style={({ pressed }) => [
              styles.startBtn,
              { backgroundColor: VERT_DISTANCE, opacity: pressed ? 0.88 : 1 },
            ]}
          >
            <Text style={styles.startBtnText}>▶  {t('nav.start')}</Text>
          </Pressable>
          )}
        </>
      )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  /* LE CADRE EXTERIEUR : vert, 3 points, rayon 16 — valeurs du 8 novembre. Il n'a plus de
   * bord superieur special : le vert fait desormais tout le tour, ce qui rend inutile le
   * `borderTopWidth: 3` qui le simulait sur un seul cote depuis le 27 octobre. */
  card: {
    borderRadius: 16,
    borderWidth: 3,
    borderColor: VERT_CADRE,
    marginTop: spacing.md,
  },
  /* LE CADRE INTERIEUR : or, 1,5 point, rayon 10, a 12 points du cadre vert. La marge du
   * document (12) remplace le `padding` de la carte — sans quoi les deux s'ajouteraient et le
   * contenu serait repousse de vingt-huit points. */
  cadreInterieur: {
    borderWidth: 1.5,
    borderColor: OR_CADRE,
    borderRadius: 10,
    margin: 12,
    padding: spacing.sm,
  },
  errorText: { textAlign: 'center', paddingVertical: spacing.sm },
  metrics: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.sm },
  carteMetrique: {
    flex: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
  },
  metriqueValeurClaire: { color: '#FFFFFF', fontSize: 22, fontWeight: '800' as const },
  metriqueLibelleClair: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 10.5,
    fontWeight: '700' as const,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
    marginTop: 2,
  },
  metriqueValeurSombre: { color: '#15201C', fontSize: 22, fontWeight: '800' as const },
  metriqueLibelleSombre: {
    color: '#5E6B64',
    fontSize: 10.5,
    fontWeight: '700' as const,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
    marginTop: 2,
  },
  metric: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  metricLabel: { fontSize: 10.5, fontWeight: '700' as const, letterSpacing: 0.3, textTransform: 'uppercase', marginTop: 2 },
  statutValeur: { fontSize: 15, fontWeight: '800' as const, letterSpacing: 0.2 },
  divider: { width: 1, marginVertical: 2 },
  altRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  altChip: {
    flex: 1,
    borderWidth: 2,
    borderRadius: 18,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingTop: 13,
    paddingBottom: 9,
  },
  /* Un point de bordure de plus, un point de marge de moins : le texte ne bouge pas d'une carte
   * a l'autre quand on choisit. */
  altChipChoisie: {
    borderWidth: 3,
    borderColor: VERT_TRACE,
    backgroundColor: FOND_CHOISI,
    paddingHorizontal: 7,
    paddingTop: 12,
    paddingBottom: 8,
  },
  /* L'encadre orange des avertissements, celui de la maquette. */
  avis: {
    borderWidth: 1.5,
    borderColor: '#D98E2B',
    backgroundColor: '#FFF0DB',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginTop: spacing.sm,
  },
  avisTexte: { color: '#6B3B00', fontSize: 12, lineHeight: 16.5, fontWeight: '700' as const },
  altBandeau: { position: 'absolute', top: 0, left: 0, right: 0, height: 6 },
  altCoche: {
    position: 'absolute',
    top: 9,
    right: 5,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: VERT_TRACE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  altCocheTexte: { color: '#FFFFFF', fontSize: 11, lineHeight: 14, fontWeight: '800' as const },
  altChipTitle: { fontSize: 9.5, lineHeight: 13, fontWeight: '800' as const, letterSpacing: 0.2 },
  altChipDuree: { fontSize: 22, lineHeight: 27, fontWeight: '800' as const, marginTop: 1 },
  altPastille: { alignSelf: 'flex-start', maxWidth: '100%', borderRadius: 9, paddingHorizontal: 7, paddingVertical: 2, marginTop: 2 },
  altPastilleTexte: { fontSize: 10, lineHeight: 13, fontWeight: '800' as const },
  altChipSub: { fontSize: 13, lineHeight: 17, fontWeight: '700' as const, marginTop: 4 },
  altChipVia: { fontSize: 10.5, lineHeight: 14, marginTop: 1 },
  startBtn: {
    marginTop: spacing.md,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    alignItems: 'center',
    // L'ombre detache le geste principal d'une feuille ou tout le reste est plat.
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  startBtnText: { color: '#fff', fontWeight: '800' as const, fontSize: 15.5 },
});
