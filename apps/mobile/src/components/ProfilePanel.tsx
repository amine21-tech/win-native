import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useMyPlaces } from '../place/useMyPlaces';
import { claimContributor, useContributor } from '../place/useContributor';
import { formatDistance, haversine } from '../shared';
import { api } from '../api/client';
import { palette, radius, spacing, typography, type Palette } from '../theme';
import { BadgeVipProfil } from './vip/BadgeVipProfil';
import { CadreDoreRotatif } from './vip/CadreDoreRotatif';
import { EtoilesVip } from './vip/EtoilesVip';
import { AvatarInitiales } from './vip/AvatarInitiales';
import { CoinsDecoVip } from './vip/CoinsDecoVip';
import { HaloPulseVip } from './vip/HaloPulseVip';
import {
  BORDURE_CARTE_VIP,
  COULEURS_CADRE,
  FOND_CARTE_VIP,
  HALO_COULEUR,
  HALO_RAYON,
} from './vip/degradeDore';

type ContributorMe = {
  placesCount: number;
  reportsCount: number;
  confirmsCount: number;
  score: number;
  rank: number;
  total: number;
};

/** Diametre du cadre VIP. Le rond ordinaire fait 64 ; le cadre de quatre points et ses deux
 *  points d'espace interieur rendraient la photo plus petite a diametre egal, d'ou les douze
 *  points de plus : la tete garde sa taille, le cadre s'ajoute autour. */
const TAILLE_AVATAR_VIP = 76;

const BADGES = [
  { emoji: '🥉', min: 1, labelKey: 'badge1' as const },
  { emoji: '🥈', min: 10, labelKey: 'badge10' as const },
  { emoji: '🥇', min: 50, labelKey: 'badge50' as const },
];

type Props = {
  visible: boolean;
  onClose: () => void;
  colors: Palette;
  /** Position courante, pour afficher la distance de chaque lieu enregistre — c'est elle qui
   * permet de reperer d'un coup d'oeil un enregistrement dont le GPS avait derape. */
  position?: { lat: number; lon: number } | null;
  /** Ouvre la fiche d'un lieu enregistre, ou se trouvent « Modifier » et « Supprimer ». */
  onOpenPlace?: (place: { id: string; name: string; lat: number; lon: number }) => void;
};

/** Panneau « Mes contributions », repris de `#profilePanel`/renderProfilePanel() en v83. */
export function ProfilePanel({ visible, onClose, colors: couleursDuTheme, position, onOpenPlace }: Props) {
  const mine = useMyPlaces(visible);
  const { isContributor, refresh: refreshContributor } = useContributor();
  /* L'entree « contributeur » reste fermee par defaut. Un utilisateur ordinaire ne doit pas
   * tomber sur un champ de code dont il ne sait que faire : il la depliera s'il cherche, ce
   * qui est exactement le cas de quelqu'un a qui on vient de remettre le code. */
  const [codeOpen, setCodeOpen] = useState(false);
  const [code, setCode] = useState('');
  const [codeState, setCodeState] = useState<'idle' | 'checking' | 'bad'>('idle');
  const { t } = useTranslation();

  /**
   * ================================================================================
   * LE PROFIL VIP — CORRECTION 4 DU 28 NOVEMBRE
   * ================================================================================
   *
   * QUI EST VIP, DANS CETTE APPLICATION. Le document montre << Ali M. · Membre VIP >> en face
   * de << Ali M. · Utilisateur >>, sans dire ce qui separe les deux. Le seul statut de personne
   * que l'application connaisse est celui de PORTEUR DU CODE WIN — celui qu'on saisit plus bas
   * dans ce meme panneau, et qui donne deja droit aux fiches VIP et a leurs promotions. C'est
   * donc lui. Si le fondateur voulait un autre critere — un nombre de contributions, par
   * exemple —, c'est cette seule ligne qui change.
   *
   * LE FOND DE LA CARTE SUIT, ET IL ENTRAINE TOUT LE RESTE. << Fond fonce dore : #2A2200
   * (different du fond standard) >>. Un fond sombre impose des textes clairs : en plein jour,
   * le theme de l'application rend un texte presque noir, qui disparaitrait. On ne retouche pas
   * chaque ligne pour autant — on remet au panneau entier la palette de NUIT, dont le fond est
   * remplace par l'or sombre du document. Les vingt-trois couleurs du panneau suivent alors
   * d'elles-memes, et un profil ordinaire ne voit aucune difference.
   */
  const estVip = isContributor;
  const colors: Palette = estVip
    ? { ...palette.dark, surface: FOND_CARTE_VIP, surfaceAlt: '#3B3100' }
    : couleursDuTheme;

  const { data, isLoading } = useQuery({
    queryKey: ['contributors', 'me'],
    queryFn: () => api<ContributorMe>('/contributors/me'),
    enabled: visible,
  });

  const total = (data?.placesCount ?? 0) + (data?.reportsCount ?? 0) + (data?.confirmsCount ?? 0);
  const rankLabel = total >= 50 ? t('profile.gold') : total >= 10 ? t('profile.silver') : total >= 1 ? t('profile.bronze') : t('profile.newcomer');

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          /* LE HALO DORE AUTOUR DE LA CARTE — option 4 de sa page 6, << halo lumineux dore
             autour de la carte (glow) >>, et c'est bien la CARTE et non la photo. L'anneau a
             deja le sien ; celui-ci detache la fiche entiere du fond sombre, ce que sa maquette
             montre par une lueur orangee tout autour du cadre. Un profil ordinaire n'en a pas :
             << le profil VIP SE DISTINGUE du profil standard >>. */
          style={[
            styles.box,
            { backgroundColor: colors.surface },
            /* L'OMBRE RESTE, POUR iOS, ET LES ANNEAUX S'Y AJOUTENT POUR ANDROID — maquette 2 du
               1er decembre. `shadowColor` et `shadowRadius` donnent une vraie lueur doree sur
               iOS et sont ignores par Android, ou seule `elevation` produit quelque chose, et
               ce quelque chose est gris. C'est pourquoi il n'a jamais vu de halo. On ne retire
               donc rien — on AJOUTE ce qu'Android sait rendre.

               LA BORDURE PASSE DE 1,5 A 3 : << Cadre dore (3px epaisseur) >>. C'est elle, le
               cadre visible des quatre cotes ; la carte, elle, avait deja ses 24 points de
               marge de chaque cote. Voir degradeDore.ts pour le diagnostic complet. */
            estVip ? { shadowColor: HALO_COULEUR, shadowRadius: HALO_RAYON, shadowOpacity: 0.75, shadowOffset: { width: 0, height: 0 }, elevation: 20, borderWidth: BORDURE_CARTE_VIP, borderColor: COULEURS_CADRE[1] } : null,
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* LE HALO ET LES EQUERRES EN PREMIER, pour qu'ils soient dessines SOUS le contenu.
              Les anneaux debordent de la carte, les equerres se posent dans sa marge : ni l'un
              ni l'autre ne doit passer par-dessus un chiffre ou un bouton. */}
          {estVip ? (
            <>
              <HaloPulseVip />
              <CoinsDecoVip />
            </>
          ) : null}
          <Pressable onPress={onClose} hitSlop={12} style={styles.closeBtn}>
            <Text style={{ color: colors.textMuted, fontSize: 18 }}>✕</Text>
          </Pressable>

          {/* LE CADRE DORE TOURNANT, RESERVE AU PROFIL VIP — et c'est tout l'objet du
              document : << Le profil VIP se distingue du profil standard >>. Un profil ordinaire
              garde exactement le rond qu'il avait, sans cadre, sans halo et sans badge. */}
          {estVip ? (
            <CadreDoreRotatif taille={TAILLE_AVATAR_VIP}>
              {/* L'EMOJI A DISPARU — << initiales texte, plus propre que l'emoji tournant >>.
                  Le profil STANDARD garde le sien : sa plainte vise l'emoji pris dans le cadre
                  qui tourne, et une carte ordinaire n'a pas de cadre. Voir AvatarInitiales.tsx
                  pour ce qui s'affiche faute de nom — l'application n'en connait aucun. */}
              <AvatarInitiales />
            </CadreDoreRotatif>
          ) : (
            <View style={[styles.avatar, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={{ fontSize: 30 }}>👤</Text>
            </View>
          )}
          {/* << Texte '★ VIP ★' centre SOUS l'avatar >>, pose SUR le bas du cadre comme sur la
              maquette, puis la rangee de trois etoiles, puis la mention du statut.

              CES DEUX DERNIERES LIGNES VIENNENT DE L'IMAGE ET NON DU TABLEAU. Les
              specifications ecrites de la page 6 s'arretent au badge ; sa fiche, agrandie,
              porte aussi trois etoiles et le mot << Membre VIP >> sous le nom. C'est ce qu'il
              demandait le 29 novembre en renvoyant la page : << ce design exactement >>. */}
          {estVip ? (
            <>
              <BadgeVipProfil />
              <EtoilesVip />
              <Text style={styles.membreVip} allowFontScaling={false}>
                {t('profile.membreVip')}
              </Text>
            </>
          ) : null}
          <Text style={[typography.heading, styles.rankLabel, { color: colors.text }]}>🏅 {rankLabel}</Text>

          {isLoading ? (
            <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.lg }} />
          ) : (
            <>
              <View style={styles.statRow}>
                <Stat value={data?.reportsCount ?? 0} label={t('profile.reports')} colors={colors} />
                <Stat value={data?.confirmsCount ?? 0} label={t('profile.confirms')} colors={colors} />
                <Stat value={data?.placesCount ?? 0} label={t('profile.places')} colors={colors} />
              </View>

              <View style={styles.badgeRow}>
                {BADGES.map((b) => {
                  const unlocked = total >= b.min;
                  return (
                    <View
                      key={b.labelKey}
                      style={[styles.badge, { backgroundColor: unlocked ? '#F3D98A' : colors.surfaceAlt, opacity: unlocked ? 1 : 0.4 }]}
                    >
                      <Text style={{ fontSize: 18 }}>{b.emoji}</Text>
                    </View>
                  );
                })}
              </View>

              <Text style={[typography.caption, styles.note, { color: colors.textMuted }]}>
                {data && data.total > 0
                  ? t('profile.rankPosition', { position: data.rank, total: data.total })
                  : t('profile.rankEmpty')}
              </Text>
            </>
          )}

          {/* « Mes enregistrements ».
              Retrouver un lieu que l'on a soi-meme ajoute obligeait a retaper son nom dans la
              recherche — ce que personne ne fait. La liste donne aussi la distance, qui est le
              signe le plus simple d'un enregistrement a corriger : un lieu du quartier affiche
              a douze kilometres a ete pris avec un GPS mal stabilise. */}
          <View style={styles.myPlaces}>
            <Text style={[typography.caption, { color: colors.textMuted, fontWeight: '800' }]}>
              📍 {t('place.myPlaces')}
            </Text>
            {mine.isLoading ? (
              <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.sm }} />
            ) : (mine.data?.items.length ?? 0) === 0 ? (
              <Text style={[typography.caption, { color: colors.textMuted, marginTop: 6 }]}>
                {t('place.myPlacesEmpty')}
              </Text>
            ) : (
              <ScrollView style={styles.myList} nestedScrollEnabled>
                {mine.data!.items.map((p) => {
                  const away = position ? haversine(position.lat, position.lon, p.lat, p.lon) : null;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => {
                        onOpenPlace?.({ id: p.id, name: p.name, lat: p.lat, lon: p.lon });
                        onClose();
                      }}
                      style={[styles.myRow, { borderColor: colors.border }]}
                    >
                      <Text style={[typography.body, { color: colors.text, flex: 1 }]} numberOfLines={1}>
                        {p.name}
                      </Text>
                      {away != null ? (
                        <Text style={[typography.caption, { color: colors.textMuted }]}>{formatDistance(away)}</Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </View>

          {/* Espace contributeur : c'est ici qu'on ouvre le droit d'enregistrer des lieux.
              Replie tant qu'on ne le cherche pas, et remplace par une simple mention une fois
              le droit obtenu — il n'y a plus rien a y faire. */}
          <View style={styles.contributor}>
            {isContributor ? (
              <Text style={[typography.caption, { color: colors.accentDark, fontWeight: '700' }]}>
                ✅ {t('profile.becomeAlready')}
              </Text>
            ) : codeOpen ? (
              <>
                <Text style={[typography.caption, { color: colors.textMuted }]}>{t('profile.becomeHint')}</Text>
                <TextInput
                  value={code}
                  onChangeText={(v) => {
                    setCode(v);
                    setCodeState('idle');
                  }}
                  placeholder={t('profile.becomeCode')}
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  secureTextEntry
                  style={[styles.codeInput, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                />
                {codeState === 'bad' ? (
                  <Text style={[typography.caption, { color: colors.danger }]}>{t('profile.becomeBad')}</Text>
                ) : null}
                <Pressable
                  disabled={codeState === 'checking' || code.trim().length < 4}
                  onPress={() => {
                    setCodeState('checking');
                    void claimContributor(code.trim())
                      .then(() => {
                        refreshContributor();
                        setCodeState('idle');
                        setCode('');
                      })
                      .catch(() => setCodeState('bad'));
                  }}
                  style={[styles.codeBtn, { backgroundColor: colors.accent, opacity: code.trim().length < 4 ? 0.5 : 1 }]}
                >
                  <Text style={styles.codeBtnText}>
                    {codeState === 'checking' ? '…' : t('search.confirm')}
                  </Text>
                </Pressable>
              </>
            ) : (
              <Pressable onPress={() => setCodeOpen(true)}>
                <Text style={[typography.caption, { color: colors.textMuted }]}>{t('profile.becomeTitle')}</Text>
              </Pressable>
            )}
          </View>

          {/* Discret, jamais un code partage : l'authentification reelle (voir apps/api/src/
              routes/admin.ts) protege deja l'espace qui s'ouvre ensuite. */}
          <Pressable
            onPress={() => {
              onClose();
              router.push('/admin');
            }}
            style={styles.adminLink}
          >
            <Text style={[typography.caption, { color: colors.textMuted }]}>{t('admin.title')}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Stat({ value, label, colors }: { value: number; label: string; colors: Palette }) {
  return (
    <View style={styles.stat}>
      <Text style={[typography.title, { color: colors.accent }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  myPlaces: { width: '100%', marginTop: spacing.md },
  contributor: { width: '100%', marginTop: spacing.md, gap: 6 },
  codeInput: { borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 8 },
  codeBtn: { borderRadius: radius.md, paddingVertical: spacing.sm, alignItems: 'center' },
  codeBtnText: { color: '#fff', fontWeight: '800' as const, fontSize: 14 },
  // Hauteur bornee : la liste defile a l'interieur du panneau au lieu de le faire grandir
  // sans fin quand un contributeur a enregistre trente lieux.
  myList: { maxHeight: 170, marginTop: 6 },
  myRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 9,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  box: {
    width: '100%',
    maxWidth: 320,
    borderRadius: radius.lg,
    padding: spacing.lg,
    alignItems: 'center',
  },
  closeBtn: { position: 'absolute', top: spacing.md, right: spacing.md },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.sm,
  },
  rankLabel: { marginTop: spacing.sm },
  /* << Membre VIP >>, dans l'or clair du cadre — maquette de la page 6. Sur sa fiche, cette
   * ligne remplace le << Utilisateur >> du profil standard : c'est elle qui NOMME le statut,
   * la ou le cadre et le badge ne font que le montrer. */
  membreVip: {
    color: COULEURS_CADRE[0],
    fontSize: 12,
    fontWeight: '800' as const,
    letterSpacing: 0.8,
    marginTop: 6,
    textAlign: 'center',
  },
  statRow: { flexDirection: 'row', width: '100%', marginTop: spacing.lg },
  stat: { flex: 1, alignItems: 'center' },
  statLabel: { fontSize: 10, fontWeight: '700' as const, letterSpacing: 0.3, marginTop: 4, textAlign: 'center' },
  badgeRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  badge: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  note: { marginTop: spacing.md, textAlign: 'center' },
  adminLink: { marginTop: spacing.lg, paddingVertical: spacing.xs },
});
