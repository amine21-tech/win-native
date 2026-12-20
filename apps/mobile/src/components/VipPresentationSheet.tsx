import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useTarifs } from '../tarifs/useTarifs';
import { radius, spacing, typography, type Palette } from '../theme';

type Props = {
  visible: boolean;
  onClose: () => void;
  /**
   * « Commencer l'enregistrement » — ouvre le formulaire sur place (ecran 4).
   *
   * Il a ete grise pendant une version, parce que le parcours qu'il doit ouvrir n'existait pas
   * encore : un bouton actif qui ne mene nulle part se signale comme une panne. Il mene
   * maintenant quelque part.
   */
  onCommencer?: () => void;
  colors: Palette;
};

/**
 * PRESENTATION WIN VIP — ecran 3 du document « Emploi et VIP », decembre 2026.
 *
 *   << Bandeau dore degrade (#7A4D00 -> #F0B429) « ★ WIN VIP », prix 5000 DA par an (valeur lue
 *   dans les tarifs de l'administrateur), avantages, 3 etapes, rappel de la regle des 15 m,
 *   bouton « Commencer l'enregistrement ». >>
 *
 * LE PRIX N'EST PAS ECRIT ICI. Il vient de `useTarifs`, donc du serveur, donc de l'ecran que
 * l'administrateur tient dans son compte. C'est tout l'objet du point 10 du document : le jour
 * ou le fondateur passe l'annee a six mille dinars, cette page l'affiche sans republication.
 *
 * LE BOUTON D'ENREGISTREMENT N'EST PAS ENCORE BRANCHE, et il le dit. Le parcours qu'il doit
 * ouvrir — position en direct, regle des quinze metres, formulaire VIP existant, paiement,
 * envoi pour validation — est la tranche suivante. Un bouton actif qui ne mene nulle part se
 * signale au client comme une panne ; un bouton grise qui annonce la suite ne ment pas.
 */
export function VipPresentationSheet({ visible, onClose, onCommencer, colors }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { tarifs } = useTarifs();

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.plein, { backgroundColor: colors.background }]}>
        {/* LE BANDEAU DORE, du brun a l'or clair : les deux bouts chiffres par le document.
            C'est le meme degrade que la carte WIN VIP deja validee — la page qui vend le VIP et
            la fiche qu'elle produit doivent se reconnaitre au premier coup d'oeil. */}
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
            <Text style={styles.bandeauTitre}>{t('vip.titre')}</Text>
            <Text style={styles.bandeauSousTitre}>{t('vip.sousTitre')}</Text>
          </View>
        </LinearGradient>

        <ScrollView contentContainerStyle={styles.corps}>
          {/* LE PRIX, EN GRAND ET SEUL DANS SON CADRE. C'est la premiere question de celui qui
              ouvre cette page, et la seule qui decide s'il lira la suite. */}
          <View style={[styles.prix, { backgroundColor: colors.vipCreme, borderColor: colors.vipOr }]}>
            <Text style={[styles.prixMontant, { color: colors.gold700 }]}>
              {t('vip.prix', { montant: tarifs.vip_annee })}
            </Text>
            <Text style={[typography.caption, { color: colors.gold500 }]}>{t('vip.parAn')}</Text>
          </View>

          {(['avantage1', 'avantage2', 'avantage3', 'avantage4'] as const).map((cle) => (
            <View key={cle} style={styles.puce}>
              <Text style={[styles.coche, { color: colors.accent }]}>✓</Text>
              <Text style={[typography.body, styles.puceTexte, { color: colors.text }]}>
                {t(`vip.${cle}`)}
              </Text>
            </View>
          ))}

          <Text style={[typography.body, styles.section, { color: colors.text }]}>
            {t('vip.commentCaMarche')}
          </Text>

          {(['etape1', 'etape2', 'etape3'] as const).map((cle, i) => (
            <View key={cle} style={styles.puce}>
              <View style={[styles.numero, { backgroundColor: colors.vipOr }]}>
                <Text style={styles.numeroTexte}>{i + 1}</Text>
              </View>
              <Text style={[typography.body, styles.puceTexte, { color: colors.text }]}>
                {t(`vip.${cle}`, { montant: tarifs.vip_annee })}
              </Text>
            </View>
          ))}

          {/* LA REGLE DES QUINZE METRES, ANNONCEE AVANT L'ENREGISTREMENT ET NON PENDANT.
              Un commerçant qui remplit douze champs chez lui puis apprend qu'il devait etre
              devant sa porte recommence tout, ou abandonne. */}
          <View style={[styles.encadre, { backgroundColor: colors.openBg, borderColor: colors.openGreen }]}>
            <Text style={[typography.caption, { color: colors.openGreen }]}>{t('vip.regle15m')}</Text>
          </View>
        </ScrollView>

        <View style={[styles.bas, { paddingBottom: insets.bottom + spacing.sm, borderTopColor: colors.border }]}>
          {onCommencer ? (
            <Pressable
              onPress={onCommencer}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.bouton,
                { backgroundColor: colors.goldDeep, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={[typography.body, styles.boutonTexte, { color: '#2A1F00' }]}>
                {t('vip.commencer')}
              </Text>
            </Pressable>
          ) : (
            /* SANS LE PARCOURS, LE BOUTON RESTE GRISE ET LE DIT. Le cas ne se produit plus dans
             * l'application — index.tsx fournit toujours `onCommencer` — mais la feuille ne doit
             * pas promettre un enregistrement qu'elle ne peut pas ouvrir si on la monte ailleurs. */
            <>
              <View style={[styles.bouton, { backgroundColor: colors.border }]}>
                <Text style={[typography.body, styles.boutonTexte, { color: colors.textMuted }]}>
                  {t('vip.commencer')}
                </Text>
              </View>
              <Text style={[typography.caption, styles.note, { color: colors.textMuted }]}>
                {t('vip.bientot')}
              </Text>
            </>
          )}
          {/* LA REGLE EST RAPPELEE SOUS LE BOUTON, et non seulement dans l'encadre plus haut :
              c'est au moment d'appuyer qu'on a besoin de savoir qu'il faut etre sur place. */}
          {onCommencer ? (
            <Text style={[typography.caption, styles.note, { color: colors.textMuted }]}>
              {t('vip.commencerNote')}
            </Text>
          ) : null}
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
  prix: {
    borderWidth: 1.5,
    borderRadius: radius.md,
    alignItems: 'center',
    paddingVertical: spacing.lg,
    marginBottom: spacing.md,
  },
  prixMontant: { fontSize: 32, fontWeight: '800', letterSpacing: 0.5 },
  puce: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginVertical: 5 },
  coche: { fontSize: 14, fontWeight: '800', width: 16 },
  puceTexte: { flex: 1 },
  section: { fontWeight: '700', marginTop: spacing.md, marginBottom: spacing.xs },
  numero: { width: 19, height: 19, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  numeroTexte: { fontSize: 11, fontWeight: '800', color: '#3A2A00' },
  encadre: { borderWidth: 1, borderRadius: radius.sm, padding: spacing.sm, marginTop: spacing.md },
  bas: { padding: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  bouton: { borderRadius: radius.pill, alignItems: 'center', paddingVertical: 13 },
  boutonTexte: { fontWeight: '800' },
  note: { textAlign: 'center', marginTop: 6 },
});
