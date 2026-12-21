import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { ApiError } from '../api/client';
import { useTarifs } from '../tarifs/useTarifs';
import { useSouscrireVip } from '../vip/useAbonnementVip';
import { DISTANCE_MAX_VIP_M } from '../shared';
import { radius, spacing, typography, type Palette } from '../theme';

/** Les trois moyens du document, et les memes mots que pour les annonces d'emploi. */
const PAIEMENTS = ['baridimob', 'virement', 'email'] as const;

export type DemandeVip = {
  placeId: string;
  nom: string;
  lat: number;
  lon: number;
  precisionM: number | null;
};

type Props = {
  /** La fiche qui vient d'etre enregistree. `null` ferme la feuille. */
  demande: DemandeVip | null;
  onClose: () => void;
  /** Appele quand la demande est partie : on passe a l'ecran d'attente (ecran 6). */
  onEnvoye: () => void;
  colors: Palette;
};

/**
 * PAIEMENT DE L'ABONNEMENT WIN VIP — ecran 5 du document « Emploi et VIP » (decembre 2026).
 *
 *   << Meme systeme de paiement que les annonces d'emploi. Votre fiche reste invisible tant que
 *   WIN n'a pas verifie le paiement. >>
 *
 * POURQUOI LES MEMES LIBELLES, AU MOT PRES. Les trois moyens de paiement sont deja decrits dans
 * l'application — `jobs.payment.*` et `jobs.paymentHint.*`, traduits dans les cinq langues et
 * relus par le client. En ecrire une seconde version pour le VIP aurait donne deux textes a
 * maintenir pour un seul virement, et le jour ou un RIB change, l'un des deux serait oublie.
 *
 * CE QUE CET ECRAN N'ENVOIE PAS : le montant. Il l'affiche — lu au serveur — mais la demande ne
 * le porte pas. C'est le serveur qui lit son tarif et le grave. Un appareil modifie qui
 * annoncerait cinq cents dinars verrait sa demande enregistree a cinq mille.
 */
export function VipPaiementSheet({ demande, onClose, onEnvoye, colors }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { tarifs } = useTarifs();
  const souscrire = useSouscrireVip();

  const [moyen, setMoyen] = useState<(typeof PAIEMENTS)[number]>('baridimob');
  const [reference, setReference] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const envoyer = async () => {
    if (!demande) return;
    setEnvoi(true);
    setErreur(null);
    try {
      await souscrire({
        placeId: demande.placeId,
        moyenPaiement: moyen,
        reference: reference.trim() || undefined,
        lat: demande.lat,
        lon: demande.lon,
        precisionM: demande.precisionM ?? undefined,
      });
      setReference('');
      setMoyen('baridimob');
      onEnvoye();
    } catch (e) {
      /* LE REFUS DES QUINZE METRES A SON PROPRE MESSAGE. Le serveur rend `trop_loin` avec la
       * distance mesuree : la repeter ici est la seule facon pour le commercant de savoir s'il
       * lui manque deux metres ou deux cents. Un << une erreur est survenue >> l'enverrait
       * recommencer sans rien changer. */
      /* TROIS REFUS, TROIS PHRASES. << Une erreur est survenue >> renverrait recommencer sans
       * rien changer : trop loin se corrige en avançant, un GPS imprecis en sortant a l'air
       * libre, une reference deja vue en verifiant son reçu. Ce sont trois gestes differents. */
      if (e instanceof ApiError && e.code === 'gps_imprecis') {
        setErreur(t('vip.erreurGpsImprecis'));
        return;
      }
      if (e instanceof ApiError && e.code === 'reference_deja_utilisee') {
        setErreur(t('vip.erreurReferenceDeja'));
        return;
      }
      if (e instanceof ApiError && e.code === 'trop_loin') {
        setErreur(t('vip.erreurTropLoin', { m: DISTANCE_MAX_VIP_M }));
      } else if (e instanceof ApiError && e.code === 'deja_vip') {
        setErreur(t('vip.erreurDejaVip'));
      } else {
        const detail = e instanceof ApiError ? e.message : e instanceof Error ? e.message : String(e);
        setErreur(`${t('vip.erreurEnvoi')} — ${detail}`);
      }
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Modal visible={demande !== null} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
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
            <Text style={styles.bandeauTitre}>{t('vip.paiementTitre')}</Text>
            <Text style={styles.bandeauSousTitre}>{t('vip.paiementSousTitre')}</Text>
          </View>
        </LinearGradient>

        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.corps}>
          {/* CE QU'ON PAIE, ET POUR QUOI — le nom de l'etablissement figure ici parce qu'un
              commercant qui gere deux boutiques doit voir laquelle il est en train d'abonner. */}
          <View style={[styles.recap, { backgroundColor: colors.vipCreme, borderColor: colors.vipOr }]}>
            <Text style={[typography.caption, { color: colors.gold500, fontWeight: '800' }]}>
              {t('vip.titre')}
            </Text>
            <Text style={[typography.body, { color: colors.text, fontWeight: '700', marginTop: 2 }]}>
              {demande?.nom ?? ''}
            </Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>{t('vip.unAn')}</Text>
            <Text style={[styles.montant, { color: colors.gold700 }]}>
              {t('vip.prix', { montant: tarifs.vip_annee })}
            </Text>
          </View>

          <Text style={[typography.body, styles.section, { color: colors.text }]}>
            {t('jobs.paymentSection')}
          </Text>

          {PAIEMENTS.map((p) => (
            <Pressable
              key={p}
              onPress={() => setMoyen(p)}
              accessibilityRole="radio"
              accessibilityState={{ checked: moyen === p }}
              style={[
                styles.moyen,
                {
                  backgroundColor: colors.surface,
                  borderColor: moyen === p ? colors.vipOr : colors.border,
                  borderWidth: moyen === p ? 1.8 : 1,
                },
              ]}
            >
              <Text
                style={[
                  typography.body,
                  { color: moyen === p ? colors.gold500 : colors.text, fontWeight: '700' },
                ]}
              >
                {t(`jobs.payment.${p}`)}
              </Text>
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                {t(`jobs.paymentHint.${p}`)}
              </Text>
            </Pressable>
          ))}

          <Text style={[typography.caption, styles.label, { color: colors.textMuted }]}>
            {t('vip.reference')}
          </Text>
          <TextInput
            value={reference}
            onChangeText={setReference}
            placeholder={t('vip.referencePlaceholder')}
            placeholderTextColor={colors.textMuted}
            maxLength={120}
            style={[
              styles.champ,
              { borderColor: colors.border, color: colors.text, backgroundColor: colors.surface },
            ]}
          />

          {/* LA PROMESSE DE L'ECRAN 6, ANNONCEE ICI. Le commercant doit savoir AVANT d'envoyer
              que sa fiche ne paraitra pas tout de suite : l'apprendre apres ressemblerait a
              une panne. */}
          <Text style={[typography.caption, styles.note, { color: colors.textMuted }]}>
            {t('vip.paiementNote')}
          </Text>

          {erreur ? (
            <Text style={[typography.caption, { color: colors.danger, marginTop: spacing.sm }]}>
              {erreur}
            </Text>
          ) : null}
        </ScrollView>

        <View style={[styles.bas, { paddingBottom: insets.bottom + spacing.sm, borderTopColor: colors.border }]}>
          <Pressable
            onPress={() => void envoyer()}
            disabled={envoi}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.bouton,
              { backgroundColor: colors.goldDeep, opacity: pressed || envoi ? 0.8 : 1 },
            ]}
          >
            {envoi ? (
              <ActivityIndicator color="#2A1F00" />
            ) : (
              <Text style={styles.boutonTexte}>{t('vip.envoyer')}</Text>
            )}
          </Pressable>
        </View>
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
  recap: { borderWidth: 1.5, borderRadius: radius.md, padding: spacing.md },
  montant: { fontSize: 26, fontWeight: '800', marginTop: 4 },
  section: { fontWeight: '700', marginTop: spacing.md, marginBottom: spacing.xs },
  moyen: { borderRadius: radius.sm, padding: spacing.sm, marginTop: spacing.sm },
  label: { marginTop: spacing.md },
  champ: {
    borderWidth: 1.5,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 14,
    marginTop: spacing.xs,
  },
  note: { marginTop: spacing.md, lineHeight: 18 },
  bas: { padding: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  bouton: { borderRadius: radius.pill, alignItems: 'center', paddingVertical: 13 },
  boutonTexte: { color: '#2A1F00', fontWeight: '800', fontSize: 15 },
});
