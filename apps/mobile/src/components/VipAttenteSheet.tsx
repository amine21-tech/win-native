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
  /** Ouvre le paiement pour une annee de plus. Absent quand le renouvellement n'est pas ouvert. */
  onRenouveler?: () => void;
};

/**
 * LE RAPPEL DANS L'APPLICATION, QUI NE DEPEND D'AUCUN FOURNISSEUR — 21 decembre 2026.
 *
 * Le document demandait des SMS a J-7 et J-1. Le client les a ecartes : << on ne va pas
 * utiliser ce service, on va juste garder les emails >>. Or le courriel d'une fiche est
 * FACULTATIF, et beaucoup n'en portent pas : pour ceux-la, le serveur n'a aucun moyen
 * d'ecrire. Ce compte a rebours est leur seul avertissement — il s'affiche des que le
 * commercant ouvre sa fiche, sans reseau sortant, sans boite mail, sans abonnement a un
 * service tiers.
 *
 * SEPT JOURS, LE MEME NOMBRE QUE LE COURRIEL ET QUE LA ROUTE. Le serveur ouvre le
 * renouvellement a sept jours de la fin (routes/abonnementsVip.ts) et ecrit son premier
 * rappel au meme moment (lib/finAnneeVip.ts). Proposer ici un bouton que le serveur
 * refuserait serait la pire des promesses.
 */
export const RENOUVELLEMENT_OUVERT_J = 7;

/** Jours entiers d'ici la date de fin, ou `null` si elle est inconnue. */
export function joursAvant(finLe: string | null | undefined, maintenant = new Date()): number | null {
  if (!finLe) return null;
  const fin = new Date(`${finLe.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(fin.getTime())) return null;
  const aujourdhui = Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), maintenant.getUTCDate());
  return Math.round((fin.getTime() - aujourdhui) / 86_400_000);
}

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
export function VipAttenteSheet({ visible, onClose, colors, onRenouveler }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { abonnement } = useAbonnementVip();

  const statut = abonnement?.statut ?? 'en_attente';
  const actif = statut === 'actif';
  const refuse = statut === 'refuse';
  const expire = statut === 'expire';

  /* Le compte a rebours ne s'affiche que dans la semaine qui precede la fin : plus tot, il
   * inquieterait sans qu'il y ait rien a faire — et le serveur refuserait le paiement. */
  const jours = joursAvant(abonnement?.finLe);
  const bientotFini = actif && jours != null && jours <= RENOUVELLEMENT_OUVERT_J;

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

          {/* LE COMPTE A REBOURS, ET LE BOUTON QUI VA AVEC. Les deux ensemble, ou aucun des
              deux : annoncer la fin sans dire comment l'eviter revient a inquieter pour rien. */}
          {bientotFini || expire ? (
            <View style={[styles.rappel, { backgroundColor: colors.vipCreme, borderColor: colors.vipOr }]}>
              <Text style={[typography.body, styles.rappelTitre, { color: colors.gold700 }]}>
                {expire
                  ? t('vip.rappelExpire')
                  : jours != null && jours <= 1
                    ? t('vip.rappelDemain')
                    : t('vip.rappelJours', { jours })}
              </Text>
              <Text style={[typography.caption, { color: colors.text, marginTop: 4 }]}>
                {t('vip.rappelDetail', { montant: abonnement?.montantDa ?? 0 })}
              </Text>
              {onRenouveler ? (
                <Pressable
                  onPress={onRenouveler}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.bouton,
                    { backgroundColor: colors.gold700, opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <Text style={styles.boutonTexte}>{t('vip.renouveler')}</Text>
                </Pressable>
              ) : (
                /* SANS POSITION, PAS DE BOUTON — mais on dit pourquoi. Le serveur mesure la
                   distance a la fiche comme pour une premiere souscription ; proposer un
                   bouton qui echouerait a coup sur serait pire que de l'expliquer. */
                <Text style={[typography.caption, { color: colors.textMuted, marginTop: 6 }]}>
                  {t('vip.renouvelerSurPlace')}
                </Text>
              )}
            </View>
          ) : null}

          {!actif && !refuse && !expire ? (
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
  rappel: {
    borderWidth: 1.5,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  rappelTitre: { fontWeight: '800' },
  bouton: {
    marginTop: spacing.md,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  boutonTexte: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  recu: { marginTop: spacing.md },
});
