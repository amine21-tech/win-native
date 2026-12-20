import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useAbonnementVip } from '../vip/useAbonnementVip';
import { radius, spacing, typography, type Palette } from '../theme';

type Props = {
  visible: boolean;
  onClose: () => void;
  colors: Palette;
};

/**
 * MON ETABLISSEMENT — ecran 6 du document « Emploi et VIP » (decembre 2026).
 *
 *   << Statut de la fiche : en attente de validation. Votre fiche sera visible des que WIN aura
 *   verifie votre paiement. Fiche enregistree ✓ — Paiement declare ✓ — Validation par WIN —
 *   Fiche WIN VIP active pour 1 an. En attendant, votre fiche reste invisible pour les autres
 *   utilisateurs. Vous serez prevenu(e) de la decision. >>
 *
 * POURQUOI CET ECRAN EXISTE. Entre l'envoi et la reponse, il se passe des heures ou des jours, et
 * pendant ce temps la fiche n'apparait nulle part. Sans cet ecran, un commercant qui a paye
 * cherche son etablissement sur la carte, ne le trouve pas, et conclut que son argent est perdu.
 * Les quatre etapes ne sont pas une decoration : elles disent ou en est son dossier et ce qui
 * manque encore.
 *
 * LES TROIS ETATS SONT MONTRES, PAS SEULEMENT L'ATTENTE. Le jour de la decision, c'est ici que
 * le commercant la lit — y compris un refus, avec son motif s'il y en a un. Un ecran qui ne
 * saurait dire que << en attente >> laisserait un refus muet, et c'est la pire des reponses.
 */
export function VipAttenteSheet({ visible, onClose, colors }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { abonnement } = useAbonnementVip();

  const statut = abonnement?.statut ?? 'en_attente';
  const actif = statut === 'actif';
  const refuse = statut === 'refuse';

  /* Les quatre etapes du document. Les deux premieres sont acquises des que la demande existe —
   * la fiche est en base et le paiement est declare. La troisieme est la decision, la quatrieme
   * son resultat. */
  const etapes = [
    { cle: 'etapeFiche', faite: true },
    { cle: 'etapePaiement', faite: true },
    { cle: 'etapeValidation', faite: actif || refuse },
    { cle: 'etapeActive', faite: actif },
  ] as const;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.plein, { backgroundColor: colors.background }]}>
        <LinearGradient
          colors={[colors.gold700, colors.gold500, colors.gold300]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.bandeau, { paddingTop: insets.top + spacing.sm }]}
        >
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
            <Text style={styles.retour}>←</Text>
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.bandeauTitre}>{t('vip.monEtablissement')}</Text>
            <Text style={styles.bandeauSousTitre} numberOfLines={1}>
              {abonnement?.nomLieu ?? t('vip.statutFiche')}
            </Text>
          </View>
        </LinearGradient>

        <ScrollView contentContainerStyle={styles.corps}>
          {/* L'ETAT, EN UNE LIGNE ET EN COULEUR : c'est la seule chose qu'on vient lire. */}
          <View
            style={[
              styles.etat,
              actif
                ? { backgroundColor: colors.openBg, borderColor: colors.openGreen }
                : refuse
                  ? { backgroundColor: colors.danger + '12', borderColor: colors.danger }
                  : { backgroundColor: colors.vipCreme, borderColor: colors.vipOr },
            ]}
          >
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              {t('vip.statutFiche')}
            </Text>
            <Text
              style={[
                typography.body,
                styles.etatTexte,
                {
                  color: actif ? colors.openGreen : refuse ? colors.danger : colors.gold700,
                },
              ]}
            >
              {actif ? t('vip.etatActif') : refuse ? t('vip.etatRefuse') : t('vip.etatAttente')}
            </Text>
            <Text style={[typography.caption, { color: colors.text, marginTop: 4 }]}>
              {actif
                ? t('vip.etatActifDetail', { fin: abonnement?.finLe ?? '' })
                : refuse
                  ? abonnement?.motif || t('vip.etatRefuseDetail')
                  : t('vip.etatAttenteDetail')}
            </Text>
          </View>

          {etapes.map((e, i) => (
            <View key={e.cle} style={styles.etape}>
              <View
                style={[
                  styles.puce,
                  {
                    backgroundColor: e.faite ? colors.accent : colors.border,
                    borderColor: e.faite ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text style={[styles.puceTexte, { color: e.faite ? '#FFFFFF' : colors.textMuted }]}>
                  {e.faite ? '✓' : String(i + 1)}
                </Text>
              </View>
              <Text
                style={[
                  typography.body,
                  styles.etapeTexte,
                  { color: e.faite ? colors.text : colors.textMuted },
                ]}
              >
                {t(`vip.${e.cle}`, {
                  moyen: abonnement ? t(`jobs.payment.${abonnement.moyenPaiement}`) : '',
                })}
              </Text>
            </View>
          ))}

          {!actif && !refuse ? (
            <Text style={[typography.caption, styles.note, { color: colors.textMuted }]}>
              {t('vip.attenteInvisible')}
              {'\n'}
              {t('vip.attentePrevenu')}
            </Text>
          ) : null}

          {abonnement ? (
            <Text style={[typography.caption, styles.recu, { color: colors.textMuted }]}>
              {t('vip.recuMontant', { montant: abonnement.montantDa })}
              {abonnement.reference ? ` · ${abonnement.reference}` : ''}
            </Text>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  bandeau: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  retour: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  bandeauTitre: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  bandeauSousTitre: { color: 'rgba(255,255,255,0.85)', fontSize: 11.5, marginTop: 1 },
  corps: { padding: spacing.md, paddingBottom: spacing.xl },
  etat: { borderWidth: 1.5, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.lg },
  etatTexte: { fontWeight: '800', fontSize: 17, marginTop: 2 },
  etape: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginVertical: 6 },
  puce: {
    width: 21,
    height: 21,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  puceTexte: { fontSize: 11, fontWeight: '800' },
  etapeTexte: { flex: 1 },
  note: { marginTop: spacing.lg, lineHeight: 18 },
  recu: { marginTop: spacing.md },
});
