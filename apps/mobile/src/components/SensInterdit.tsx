import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import type { SensInterdit } from '../shared';

/**
 * LES ECRANS DU SENS INTERDIT — document de decembre 2026, maquettes 1, 3, 4 et 4 bis.
 *
 * COULEURS FIGEES : les feuilles sont blanches de jour comme de nuit, leurs textes le sont donc
 * aussi. C'est la regle du menu de signalement, qui a deja coute un ecran illisible la nuit.
 */
const ROUGE = '#D32F2F';
const VERT = '#0F5C2E';
const TEXTE = '#1B1F23';
const DOUX = '#5E6B64';

export const IMAGE_SENS_INTERDIT = require('../../assets/map/sens-interdit.png') as number;

export function PanneauSensInterdit({ cote }: { cote: number }) {
  return (
    <Svg width={cote} height={cote} viewBox="0 0 100 100">
      <Circle cx="50" cy="50" r="49" fill="#FFFFFF" stroke="#DADDDF" strokeWidth="1.5" />
      <Circle cx="50" cy="50" r="42" fill={ROUGE} />
      <Rect x="21" y="41" width="58" height="18" rx="3" fill="#FFFFFF" />
    </Svg>
  );
}

/** Le petit schema de la rue : la fleche rouge va dans le sens interdit. */
function SchemaRue({ inverse }: { inverse: boolean }) {
  return (
    <Svg width="100%" height={116} viewBox="0 0 340 116" preserveAspectRatio="xMidYMid slice">
      <Rect width="340" height="116" rx="14" fill="#EFEBDC" />
      {[20, 190].map((x) => (
        <Rect key={x} x={x} y="8" width="130" height="28" rx="5" fill="#D9D3BA" />
      ))}
      {[20, 190].map((x) => (
        <Rect key={`b${x}`} x={x} y="80" width="130" height="28" rx="5" fill="#D9D3BA" />
      ))}
      <Rect x="0" y="42" width="340" height="32" fill="#FFFFFF" stroke="#F3D88A" strokeWidth="2" />
      <Line x1={inverse ? 60 : 30} y1="58" x2={inverse ? 310 : 280} y2="58" stroke={ROUGE} strokeWidth="6" strokeLinecap="round" />
      <Path d={inverse ? 'M62,46 L42,58 L62,70Z' : 'M278,46 L298,58 L278,70Z'} fill={ROUGE} />
      <Circle cx={inverse ? 280 : 60} cy="58" r="12" fill="#1E6FD9" stroke="#FFFFFF" strokeWidth="3" />
      <Circle cx={inverse ? 280 : 60} cy="58" r="3.5" fill="#FFFFFF" />
    </Svg>
  );
}

export type SignalementEnCours = {
  mode: 'pieton' | 'voiture';
  inverse: boolean;
  /** Rempli des que le serveur a repondu. */
  recu: { id: string; confirmations: number; requis: number; rue: string | null; actif: boolean } | null;
};

/** ECRAN 1 — « Sens interdit signale », un appui apres la carte du menu. */
export function FeuilleSensSignale({
  signalement,
  occupe,
  onInverser,
  onAnnuler,
  onTerminer,
}: {
  signalement: SignalementEnCours | null;
  occupe: boolean;
  onInverser: () => void;
  onAnnuler: () => void;
  onTerminer: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const r = signalement?.recu ?? null;
  const pieton = signalement?.mode === 'pieton';
  return (
    <Modal visible={signalement !== null} transparent animationType="slide" onRequestClose={onTerminer}>
      <View style={styles.voile} />
      <View style={[styles.feuille, { paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.poignee} />
        <View style={styles.tete}>
          <PanneauSensInterdit cote={52} />
          <View style={styles.flex}>
            <Text style={styles.titre}>{t(r ? 'sens.signale' : 'sens.envoi')}</Text>
            <Text style={styles.doux}>{r?.rue ?? t('sens.merci')}</Text>
          </View>
        </View>
        {!r ? (
          <ActivityIndicator color={VERT} style={styles.attente} />
        ) : (
          <>
            <SchemaRue inverse={signalement!.inverse} />
            <View style={styles.encadre}>
              <Text style={styles.encadreTitre}>
                {t(
                  signalement!.inverse
                    ? 'sens.interditInverse'
                    : pieton
                      ? 'sens.interditMarche'
                      : 'sens.interditRoule',
                )}
              </Text>
              <Text style={styles.encadreTexte}>
                {pieton ? `${t('sens.pietonPeut')} ` : ''}
                <Text style={styles.lien} onPress={occupe ? undefined : onInverser}>
                  {t('sens.inverser')}
                </Text>
              </Text>
            </View>
            {/* UN SEUL SIGNALEMENT SUFFIT depuis le 29 decembre : il n'y a plus de compte a montrer,
                seulement le resultat. La jauge revient d'elle-meme si le serveur en redemande deux. */}
            {r.requis > 1 ? (
              <>
                <Text style={styles.section}>{t('sens.confirmations')}</Text>
                <View style={styles.barres}>
                  {Array.from({ length: r.requis }, (_, i) => (
                    <View key={i} style={[styles.barre, { backgroundColor: i < r.confirmations ? VERT : '#E1E4E6' }]} />
                  ))}
                </View>
              </>
            ) : null}
            <Text style={[styles.compte, r.actif && styles.gras]}>
              {r.requis > 1 ? `${t('sens.surDeux', { n: Math.min(r.confirmations, r.requis), requis: r.requis })} ` : '✓ '}
              {t(r.actif ? 'sens.prisEnCompte' : 'sens.encoreUn')}
            </Text>
          </>
        )}
        <View style={styles.boutons}>
          <Pressable
            onPress={onAnnuler}
            disabled={occupe}
            accessibilityRole="button"
            style={[styles.bouton, styles.annuler, occupe && { opacity: 0.5 }]}
          >
            <Text style={[styles.boutonTexte, { color: TEXTE }]}>{t('sens.annuler')}</Text>
          </Pressable>
          <Pressable
            onPress={onTerminer}
            disabled={!r}
            accessibilityRole="button"
            style={[styles.bouton, { backgroundColor: VERT }, !r && { opacity: 0.5 }]}
          >
            <Text style={[styles.boutonTexte, { color: '#FFFFFF' }]}>{t('sens.terminer')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/** Une question sans reponse se retire d'elle-meme : << reponse en un appui, disparait seule >>. */
const QUESTION_MS = 9_000;

/**
 * ECRAN 4 — « Sens interdit ici : est-il toujours la ? ».
 *
 * CE N'EST PAS UNE FENETRE : elle ne couvre pas la carte et ne bloque aucun appui. Un conducteur
 * n'a rien a fermer pour continuer.
 */
export function QuestionSensInterdit({
  sens,
  bas,
  onReponse,
  onFermer,
}: {
  sens: SensInterdit;
  /** Hauteur du cadre du bas, que la carte ne doit pas recouvrir. */
  bas: number;
  onReponse: (toujoursLa: boolean) => void;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  useEffect(() => {
    const m = setTimeout(onFermer, QUESTION_MS);
    return () => clearTimeout(m);
  }, [sens.id, onFermer]);
  return (
    <View style={[styles.question, { bottom: bas }]}>
      <View style={styles.tete}>
        <PanneauSensInterdit cote={46} />
        <View style={styles.flex}>
          <Text style={styles.titreMoyen}>{t('sens.ici')}</Text>
          <Text style={styles.doux} numberOfLines={1}>
            {sens.rue ? `${sens.rue} · ` : ''}
            {t('sens.toujoursLaQuestion')}
          </Text>
        </View>
        <Pressable onPress={onFermer} hitSlop={12} accessibilityRole="button">
          <Text style={styles.croix}>✕</Text>
        </Pressable>
      </View>
      <OuiNon oui={t('sens.oui')} non={t('sens.non')} onReponse={onReponse} />
    </View>
  );
}

/** LE ROUGE DIT << TOUJOURS INTERDIT >>, le vert << la voie est libre >> : ce sont les couleurs de
 * la maquette, et elles parlent de la RUE, pas de la reponse. */
function OuiNon({ oui, non, onReponse }: { oui: string; non: string; onReponse: (b: boolean) => void }) {
  return (
    <View style={styles.boutons}>
      <Pressable onPress={() => onReponse(true)} accessibilityRole="button" style={[styles.bouton, { backgroundColor: ROUGE }]}>
        <Text style={[styles.boutonTexte, { color: '#FFFFFF' }]} numberOfLines={1} adjustsFontSizeToFit>
          {oui}
        </Text>
      </Pressable>
      <Pressable onPress={() => onReponse(false)} accessibilityRole="button" style={[styles.bouton, { backgroundColor: VERT }]}>
        <Text style={[styles.boutonTexte, { color: '#FFFFFF' }]} numberOfLines={1} adjustsFontSizeToFit>
          {non}
        </Text>
      </Pressable>
    </View>
  );
}

/** LA FICHE — un appui sur le panneau de la carte (maquette 4 bis). */
export function FicheSensInterdit({
  sens,
  onReponse,
  onFermer,
  onLever,
}: {
  sens: SensInterdit | null;
  onReponse: (toujoursLa: boolean) => void;
  onFermer: () => void;
  /** Present seulement pour l'administrateur : << il peut aussi lever un sens interdit >>. */
  onLever?: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={sens !== null} transparent animationType="slide" onRequestClose={onFermer}>
      <Pressable style={styles.voile} onPress={onFermer} />
      <View style={[styles.feuille, { paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.poignee} />
        <View style={styles.tete}>
          <PanneauSensInterdit cote={46} />
          <View style={styles.flex}>
            <Text style={styles.titreMoyen}>{t('sens.auxVoitures')}</Text>
            <Text style={styles.doux}>
              {sens?.rue ? `${sens.rue} · ` : ''}
              {t('sens.sensFleche')}
            </Text>
          </View>
        </View>
        <Text style={styles.compte}>{(sens?.confirmations ?? 1) > 1 ? t('sens.confirmePar', { n: sens!.confirmations }) : t('sens.confirmeParUn')}</Text>
        <Text style={[styles.gras, styles.compte]}>{t('sens.toujoursLa')}</Text>
        <OuiNon oui={t('sens.ouiCourt')} non={t('sens.non')} onReponse={onReponse} />
        {onLever ? (
          <Pressable onPress={onLever} accessibilityRole="button" style={styles.lever}>
            <Text style={styles.lien}>🔧 {t('sens.leverAdmin')}</Text>
          </Pressable>
        ) : null}
      </View>
    </Modal>
  );
}

/** ECRAN 3 — « Itineraire mis a jour : sens interdit pris en compte ». */
export function BandeauSensPris({ haut, onFin }: { haut: number; onFin: () => void }) {
  const { t } = useTranslation();
  useEffect(() => {
    const m = setTimeout(onFin, 6_000);
    return () => clearTimeout(m);
  }, [onFin]);
  return (
    <Pressable onPress={onFin} style={[styles.bandeau, { top: haut }]} accessibilityRole="alert">
      <Image source={IMAGE_SENS_INTERDIT} style={styles.bandeauImage} />
      <View style={styles.flex}>
        <Text style={styles.bandeauSur}>{t('sens.misAJour')}</Text>
        <Text style={styles.bandeauTitre}>{t('sens.prisTitre')}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  voile: { flex: 1, backgroundColor: 'rgba(21,32,28,0.45)' },
  feuille: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    marginTop: -26,
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: 10,
  },
  poignee: { alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: '#D8DCDE' },
  tete: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  titre: { color: TEXTE, fontSize: 20, fontWeight: '800' as const },
  titreMoyen: { color: TEXTE, fontSize: 17, fontWeight: '800' as const },
  doux: { color: DOUX, fontSize: 13, marginTop: 1 },
  attente: { marginVertical: 34 },
  encadre: { borderWidth: 2, borderColor: ROUGE, borderRadius: 14, backgroundColor: '#FFF5F4', padding: 12, gap: 3 },
  encadreTitre: { color: TEXTE, fontSize: 14.5, fontWeight: '800' as const },
  encadreTexte: { color: DOUX, fontSize: 13, lineHeight: 19 },
  lien: { color: '#1E6FD9', fontSize: 13, fontWeight: '800' as const },
  section: { color: DOUX, fontSize: 11, fontWeight: '800' as const, letterSpacing: 0.6, textTransform: 'uppercase' },
  barres: { flexDirection: 'row', gap: 8 },
  barre: { flex: 1, height: 9, borderRadius: 5 },
  compte: { color: TEXTE, fontSize: 13.5, lineHeight: 19 },
  gras: { fontWeight: '800' as const },
  boutons: { flexDirection: 'row', gap: 10, marginTop: 4 },
  bouton: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  annuler: { borderWidth: 2, borderColor: '#CBD1D6', backgroundColor: '#FFFFFF' },
  boutonTexte: { fontSize: 15, fontWeight: '800' as const },
  croix: { color: DOUX, fontSize: 18 },
  lever: { alignSelf: 'center', paddingVertical: 8 },
  question: {
    position: 'absolute',
    left: 14,
    right: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 14,
    gap: 8,
    zIndex: 20,
    elevation: 20,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  bandeau: {
    position: 'absolute',
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: VERT,
    borderRadius: 16,
    padding: 12,
    zIndex: 20,
    elevation: 20,
  },
  bandeauImage: { width: 30, height: 30 },
  bandeauSur: { color: '#F0B429', fontSize: 11, fontWeight: '800' as const, letterSpacing: 0.5, textTransform: 'uppercase' },
  bandeauTitre: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' as const },
});
