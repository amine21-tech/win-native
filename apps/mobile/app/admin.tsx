import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api } from '../src/api/client';
import { useMajTarifs, useTarifs, type Tarifs } from '../src/tarifs/useTarifs';
import {
  dateDepuisServeur,
  joursEmploi,
  prixEmploi,
  type DureeEmploi,
  type FormuleEmploi,
  type Language,
} from '../src/shared';
import { SectionSure } from '../src/components/SectionSure';
import { PanneauAlertes } from '../src/alertes/PanneauAlertes';
import { useAdminSession } from '../src/store/admin';
import { palette, radius, spacing, typography, type Palette } from '../src/theme';

type PayoutAccount = { type: 'ccp' | 'bank'; accountNumber: string; holderName: string };

/**
 * DELAI MAXIMAL D'UNE ACTION DE MODERATION.
 *
 * `api()` n'en impose aucun. Une requete qui reste pendue — reseau coupe en pleine connexion,
 * serveur qui ne repond plus — laisse donc le rond tourner indefiniment, sans erreur et sans
 * retour en arriere. Vu de l'ecran, c'est la meme chose que << rien ne s'est passe >>.
 *
 * Quinze secondes : assez pour une connexion algerienne lente sur une requete qui ne transporte
 * qu'un mot, assez peu pour qu'on ne reste pas devant un rond qui tourne.
 */
const DELAI_ACTION_MS = 15_000;

async function avecDelai<T>(appel: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controleur = new AbortController();
  const minuteur = setTimeout(() => controleur.abort(), DELAI_ACTION_MS);
  try {
    return await appel(controleur.signal);
  } finally {
    clearTimeout(minuteur);
  }
}

/**
 * Le message a afficher quand une action de moderation echoue.
 *
 * POURQUOI CETTE FONCTION EXISTE. Les trois listes appelaient l'API sans rien attraper. L'appel
 * etant fait en `void`, une requete en echec partait dans le vide : la liste ne bougeait pas et
 * l'ecran restait identique. C'est ce qui a ete rapporte comme << j'ai clique sur traiter, rien
 * s'est passe >> — l'ecran n'avait aucun autre comportement a offrir.
 *
 * On montre le message du SERVEUR quand il en donne un : lui seul sait pourquoi il a refuse, et
 * le traduire en << une erreur est survenue >> reviendrait a jeter la seule information utile.
 */
function messageEchec(e: unknown, t: (cle: string) => string): string {
  // L'abandon vient de notre propre minuteur : le serveur n'a pas repondu a temps. Le dire
  // ainsi, plutot que << pas de connexion >>, evite de faire chercher au mauvais endroit.
  if (e instanceof Error && e.name === 'AbortError') return t('admin.actionTimeout');
  if (e instanceof ApiError) {
    // 401 : le jeton d'administrateur dure douze heures. Passe ce delai, chaque action echoue
    // sans que rien n'indique qu'il faut simplement se reconnecter.
    if (e.status === 401) return t('admin.sessionExpired');
    return e.message;
  }
  return t('errors.network');
}

/** La ligne rouge sous une liste de moderation. Rien a afficher, rien ne s'affiche. */
function LigneErreur({ message, colors }: { message: string | null; colors: Palette }) {
  if (!message) return null;
  return (
    <Text style={[typography.caption, { color: colors.danger, marginTop: spacing.sm }]}>
      {message}
    </Text>
  );
}

/**
 * Espace administrateur : connexion par compte reel (voir apps/api/src/routes/admin.ts, deja
 * construit cote serveur) puis configuration du compte CCP/bancaire qui recoit les paiements de
 * deblocage Tunisie. Premiere brique du chantier paiement — le reglement en ligne lui-meme
 * suivra une fois le fournisseur choisi.
 */
export default function AdminScreen() {
  const { t } = useTranslation();
  const scheme = useColorScheme() ?? 'light';
  const colors = palette[scheme === 'dark' ? 'dark' : 'light'];
  const insets = useSafeAreaInsets();
  const { token, admin, loading, error, login, logout } = useAdminSession();

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + spacing.lg }]}>
        <View style={styles.head}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Text style={{ color: colors.textMuted, fontSize: 22 }}>←</Text>
          </Pressable>
          <Text style={[typography.title, { color: colors.text }]}>{t('admin.title')}</Text>
        </View>

        {!admin || !token ? (
          <LoginForm colors={colors} loading={loading} error={error} onSubmit={login} />
        ) : (
          <Dashboard colors={colors} adminName={admin.displayName} token={token} onLogout={logout} />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function LoginForm({
  colors,
  loading,
  error,
  onSubmit,
}: {
  colors: Palette;
  loading: boolean;
  error: string | null;
  onSubmit: (email: string, password: string) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <View>
      <Text style={[typography.caption, styles.hint, { color: colors.textMuted }]}>{t('admin.loginHint')}</Text>
      <TextInput
        value={email}
        onChangeText={setEmail}
        placeholder={t('admin.email')}
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        keyboardType="email-address"
        style={[styles.input, { color: colors.text, borderColor: colors.border }]}
      />
      <TextInput
        value={password}
        onChangeText={setPassword}
        placeholder={t('admin.password')}
        placeholderTextColor={colors.textMuted}
        secureTextEntry
        style={[styles.input, { color: colors.text, borderColor: colors.border }]}
      />
      {error ? <Text style={[typography.caption, { color: colors.danger, marginTop: spacing.sm }]}>{error}</Text> : null}
      <Pressable
        onPress={() => void onSubmit(email.trim(), password)}
        disabled={loading || !email.trim() || !password}
        style={[styles.btn, { backgroundColor: colors.accent, opacity: loading || !email.trim() || !password ? 0.6 : 1 }]}
      >
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>{t('admin.login')}</Text>}
      </Pressable>
    </View>
  );
}

function Dashboard({
  colors,
  adminName,
  token,
  onLogout,
}: {
  colors: Palette;
  adminName: string;
  token: string;
  onLogout: () => void;
}) {
  const { t, i18n } = useTranslation();
  const query = useQuery({
    queryKey: ['admin', 'payout-account'],
    queryFn: () => api<PayoutAccount>('/admin/payout-account', { adminToken: token }),
    retry: false,
  });

  const [type, setType] = useState<'ccp' | 'bank'>(query.data?.type ?? 'ccp');
  const [accountNumber, setAccountNumber] = useState(query.data?.accountNumber ?? '');
  const [holderName, setHolderName] = useState(query.data?.holderName ?? '');
  const [hydrated, setHydrated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  if (!hydrated && query.data) {
    setType(query.data.type);
    setAccountNumber(query.data.accountNumber);
    setHolderName(query.data.holderName);
    setHydrated(true);
  }

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await api('/admin/payout-account', {
        method: 'PUT',
        adminToken: token,
        body: { type, accountNumber: accountNumber.trim(), holderName: holderName.trim() },
      });
      setSaved(true);
    } catch (e) {
      setSaveError(e instanceof ApiError ? e.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View>
      <Text style={[typography.body, { color: colors.textMuted, marginBottom: spacing.lg }]}>
        {t('admin.welcome', { name: adminName })}
      </Text>

      <Text style={[typography.heading, { color: colors.text }]}>{t('admin.payoutTitle')}</Text>
      <Text style={[typography.caption, styles.hint, { color: colors.textMuted }]}>{t('admin.payoutHint')}</Text>

      {query.isLoading ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.md }} /> : null}

      <View style={[styles.typeRow, { backgroundColor: colors.surfaceAlt }]}>
        <Pressable
          onPress={() => setType('ccp')}
          style={[styles.typeBtn, type === 'ccp' && { backgroundColor: colors.accent }]}
        >
          <Text style={{ color: type === 'ccp' ? colors.accentText : colors.text, fontWeight: '700' }}>CCP</Text>
        </Pressable>
        <Pressable
          onPress={() => setType('bank')}
          style={[styles.typeBtn, type === 'bank' && { backgroundColor: colors.accent }]}
        >
          <Text style={{ color: type === 'bank' ? colors.accentText : colors.text, fontWeight: '700' }}>
            {t('admin.bankAccount')}
          </Text>
        </Pressable>
      </View>

      <TextInput
        value={accountNumber}
        onChangeText={setAccountNumber}
        placeholder={t('admin.accountNumber')}
        placeholderTextColor={colors.textMuted}
        style={[styles.input, { color: colors.text, borderColor: colors.border }]}
      />
      <TextInput
        value={holderName}
        onChangeText={setHolderName}
        placeholder={t('admin.holderName')}
        placeholderTextColor={colors.textMuted}
        style={[styles.input, { color: colors.text, borderColor: colors.border }]}
      />

      {saveError ? <Text style={[typography.caption, { color: colors.danger, marginTop: spacing.sm }]}>{saveError}</Text> : null}
      {saved ? <Text style={[typography.caption, { color: colors.accent, marginTop: spacing.sm }]}>{t('admin.saved')}</Text> : null}

      <Pressable
        onPress={() => void save()}
        disabled={saving || !accountNumber.trim() || !holderName.trim()}
        style={[
          styles.btn,
          { backgroundColor: colors.accent, opacity: saving || !accountNumber.trim() || !holderName.trim() ? 0.6 : 1 },
        ]}
      >
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>{t('admin.save')}</Text>}
      </Pressable>

      {/* CHAQUE SECTION EST ISOLEE. Elles s'affichent les unes sous les autres : sans cette
          enveloppe, une exception dans l'une efface TOUT l'ecran — c'est exactement ce qui est
          arrive avec la liste des annonces, et l'administrateur n'a vu qu'un ecran noir, sans
          un mot, sans pouvoir atteindre les autres sections pourtant intactes. */}
      {/* EN TETE DE L'ECRAN, avant les statistiques. C'est la seule section qu'on vient ouvrir
          en urgence — un jour d'incendie ou d'inondation, on ne fait pas defiler six blocs
          avant de trouver l'interrupteur. */}
      <SectionSure nom={t('admin.alertsTitle')}>
        <PanneauAlertes token={token} colors={colors} lang={(i18n.language as Language) ?? 'fr'} />
      </SectionSure>

      <SectionSure nom={t('admin.statsTitle')}>
        <AdminStats token={token} colors={colors} />
      </SectionSure>

      {/* LES TARIFS AVANT LES ANNONCES. C'est l'ordre dans lequel on s'en sert : on regle le
          prix, puis on regarde ce qui s'est vendu. Et c'est la section que le fondateur vient
          chercher — le document de decembre 2026 en fait son point 10 : << un ecran Tarifs dans
          l'espace d'administration, trois montants modifiables >>. */}
      <SectionSure nom={t('tarifs.titre')}>
        <PanneauTarifs token={token} colors={colors} />
      </SectionSure>

      {/* LA FILE VIP AVANT LES ANNONCES, ET JUSTE APRES LES TARIFS. C'est l'ordre de la
          journee : on regle le prix, on valide ce qui a ete paye, puis on regarde les
          annonces. Une demande VIP qui attend coute plus cher qu'une annonce qui attend —
          la fiche du commercant reste INVISIBLE tant qu'elle n'est pas validee. */}
      <SectionSure nom={t('vip.fileTitre')}>
        <FileVip token={token} colors={colors} />
      </SectionSure>

      <SectionSure nom={t('admin.jobsTitle')}>
        <JobOffers token={token} colors={colors} />
      </SectionSure>

      <SectionSure nom={t('admin.correctionsTitle')}>
        <PlaceCorrections token={token} colors={colors} />
      </SectionSure>

      <SectionSure nom={t('admin.photoReportsTitle')}>
        <PhotoReports token={token} colors={colors} />
      </SectionSure>

      <SectionSure nom={t('admin.codesTitle')}>
        <ContributorCodes token={token} colors={colors} />
      </SectionSure>

      <SectionSure nom={t('admin.unlocksTitle')}>
        <UnlockRequests token={token} colors={colors} />
      </SectionSure>

      <Pressable onPress={onLogout} style={styles.logout}>
        <Text style={[typography.caption, { color: colors.textMuted }]}>{t('admin.logout')}</Text>
      </Pressable>
    </View>
  );
}

/**
 * LES TROIS TARIFS, MODIFIABLES — ecran 10 du document « Emploi et VIP », decembre 2026.
 *
 *   << Annonces d'emploi : a la semaine, au mois. ★ Adresse VIP : a l'annee. Le nouveau montant
 *   s'applique aux nouvelles souscriptions ; les abonnements et annonces deja payes gardent leur
 *   prix. >>
 *
 * CE QUE CET ECRAN NE FAIT PAS, ET C'EST VOULU : il ne touche a rien de ce qui est deja vendu.
 * Le serveur grave le montant dans l'annonce au moment de sa creation (`montant_da`), si bien
 * qu'une hausse decidee ici ne reclame pas un dinar de plus a l'employeur qui a paye hier. La
 * phrase sous les champs n'est donc pas une precaution de style : c'est ce que le code fait.
 *
 * LES CHAMPS SONT DES NOMBRES NUS, sans le mot « DA » dedans : l'administrateur tape 5000, pas
 * « 5000 DA ». Le suffixe est affiche a cote, hors du champ, pour qu'un collage malheureux ne
 * fasse jamais partir une lettre vers le serveur.
 */
function PanneauTarifs({ token, colors }: { token: string; colors: Palette }) {
  const { t } = useTranslation();
  const { tarifs, chargement, rafraichir } = useTarifs();
  const majTarifs = useMajTarifs();

  /* LES CHAMPS PARTENT DE CE QUE DIT LE SERVEUR, et s'y reajustent tant que l'administrateur
   * n'a rien tape. Sans ce garde-fou, une relecture de `/tarifs` arrivee pendant la frappe
   * ecraserait le montant en cours de saisie — le genre de defaut qui ne se voit qu'une fois
   * sur dix et qui fait publier un prix faux. */
  const [saisie, setSaisie] = useState<Record<keyof Tarifs, string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enregistre, setEnregistre] = useState(false);

  const valeurs: Record<keyof Tarifs, string> = saisie ?? {
    emploi_semaine: String(tarifs.emploi_semaine),
    emploi_mois: String(tarifs.emploi_mois),
    vip_annee: String(tarifs.vip_annee),
  };

  const poser = (cle: keyof Tarifs, texte: string) => {
    setEnregistre(false);
    /* Les chiffres seulement : sur Android, un clavier numerique laisse quand meme passer la
     * virgule, le point et le signe moins selon le modele. */
    setSaisie({ ...valeurs, [cle]: texte.replace(/[^0-9]/g, '') });
  };

  const montants = (): Tarifs | null => {
    const lus = {
      emploi_semaine: Number(valeurs.emploi_semaine),
      emploi_mois: Number(valeurs.emploi_mois),
      vip_annee: Number(valeurs.vip_annee),
    };
    const bon = (n: number) => Number.isInteger(n) && n > 0;
    if (!bon(lus.emploi_semaine) || !bon(lus.emploi_mois) || !bon(lus.vip_annee)) return null;
    return lus;
  };

  const enregistrer = async () => {
    const lus = montants();
    if (!lus) {
      setErreur(t('tarifs.invalide'));
      return;
    }
    setBusy(true);
    setErreur(null);
    try {
      await majTarifs(lus, token);
      await rafraichir();
      setSaisie(null);
      setEnregistre(true);
    } catch (e) {
      setErreur(messageEchec(e, t));
    } finally {
      setBusy(false);
    }
  };

  const champ = (cle: keyof Tarifs, libelle: string, sous: string) => (
    <View style={styles.tarifLigne}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>{libelle}</Text>
        <Text style={[typography.caption, { color: colors.textMuted }]}>{sous}</Text>
      </View>
      <TextInput
        value={valeurs[cle]}
        onChangeText={(v) => poser(cle, v)}
        keyboardType="number-pad"
        maxLength={7}
        style={[
          styles.input,
          styles.tarifChamp,
          { borderColor: colors.border, color: colors.text, backgroundColor: colors.surface },
        ]}
      />
      <Text style={[typography.caption, { color: colors.textMuted }]}>DA</Text>
    </View>
  );

  const modifie =
    saisie !== null &&
    (valeurs.emploi_semaine !== String(tarifs.emploi_semaine) ||
      valeurs.emploi_mois !== String(tarifs.emploi_mois) ||
      valeurs.vip_annee !== String(tarifs.vip_annee));

  return (
    <View style={{ marginTop: spacing.xl }}>
      <Text style={[typography.heading, { color: colors.text }]}>{t('tarifs.titre')}</Text>
      <Text style={[typography.caption, styles.hint, { color: colors.textMuted }]}>
        {t('tarifs.sousTitre')}
      </Text>

      {chargement ? <ActivityIndicator color={colors.accent} /> : null}

      <Text style={[typography.caption, { color: colors.accent, fontWeight: '800' }]}>
        {t('tarifs.annonces')}
      </Text>
      {champ('emploi_semaine', t('tarifs.semaine'), t('tarifs.annonceStandard'))}
      {champ('emploi_mois', t('tarifs.mois'), t('tarifs.annonceStandard'))}

      {/* L'ADRESSE VIP A SON PROPRE CADRE DORE, et ce n'est pas un ornement : c'est l'autre
          commerce de l'application, vendu a un autre public, et le fondateur ne doit jamais
          hesiter une seconde sur le champ qu'il est en train de changer. */}
      <View style={[styles.tarifVip, { backgroundColor: colors.vipCreme, borderColor: colors.vipOr }]}>
        <Text style={[typography.caption, { color: colors.gold500, fontWeight: '800' }]}>
          {t('tarifs.adresseVip')}
        </Text>
        {champ('vip_annee', t('tarifs.annee'), t('tarifs.ficheVip'))}
      </View>

      <Text style={[typography.caption, styles.hint, { color: colors.textMuted }]}>
        {t('tarifs.note')}
      </Text>

      <LigneErreur message={erreur} colors={colors} />
      {enregistre ? (
        <Text style={[typography.caption, { color: colors.accent }]}>{t('tarifs.enregistre')}</Text>
      ) : null}

      <Pressable
        onPress={() => void enregistrer()}
        disabled={busy || !modifie}
        style={[styles.btn, { backgroundColor: colors.accent, opacity: busy || !modifie ? 0.6 : 1 }]}
      >
        {busy ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.btnText}>{t('tarifs.enregistrer')}</Text>
        )}
      </Pressable>
    </View>
  );
}

type UnlockRequest = { id: string; phone: string | null; amountDa: number; createdAt: string };

type ContributorCode = {
  id: string;
  code: string;
  label: string;
  createdAt: string;
  usedAt: string | null;
  revokedAt: string | null;
  createdByName: string | null;
};

/**
 * CODES DE CONTRIBUTEUR — un par personne.
 *
 * Ce qu'un code donne : le titre, et rien d'autre. Le badge, le nom au classement, le compteur
 * de lieux. Corriger et retirer une adresse sont ouverts a tous depuis le 19 octobre, et le
 * client a confirme le 22 que le code devait rester une reconnaissance. L'ecran le dit en
 * toutes lettres : un administrateur qui croirait distribuer des droits se tromperait.
 *
 * Chaque code ne sert qu'une fois et se lie au premier telephone qui le presente. C'est ce qui
 * permet de savoir a qui on l'a donne et de n'en retirer qu'un seul.
 */
function ContributorCodes({ token, colors }: { token: string; colors: Palette }) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['admin', 'contributor-codes'],
    queryFn: () => api<{ items: ContributorCode[] }>('/admin/contributor-codes', { adminToken: token }),
  });
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const creer = async () => {
    const pour = label.trim();
    if (pour.length < 2) return;
    setBusy(true);
    setErreur(null);
    try {
      await api('/admin/contributor-codes', { method: 'POST', body: { label: pour }, adminToken: token });
      setLabel('');
      await query.refetch();
    } catch (e) {
      setErreur(messageEchec(e, t));
    } finally {
      setBusy(false);
    }
  };

  const retirer = (c: ContributorCode) => {
    /* La confirmation dit ce qu'elle fait VRAIMENT : le code cesse d'etre utilisable ET la
     * personne qui s'en etait servie perd son badge. Retirer l'un sans l'autre ne voudrait
     * rien dire, et l'administrateur doit le savoir avant d'appuyer. */
    Alert.alert(t('admin.codeRevokeTitle'), t('admin.codeRevokeBody', { label: c.label }), [
      { text: t('addPlace.cancel'), style: 'cancel' },
      {
        text: t('admin.codeRevoke'),
        style: 'destructive',
        onPress: () => {
          setBusy(true);
          void api(`/admin/contributor-codes/${c.id}`, { method: 'DELETE', adminToken: token })
            .then(() => query.refetch())
            .catch((e: unknown) => setErreur(messageEchec(e, t)))
            .finally(() => setBusy(false));
        },
      },
    ]);
  };

  const items = query.data?.items ?? [];

  return (
    <View style={{ marginTop: spacing.xl }}>
      <Text style={[typography.heading, { color: colors.text }]}>{t('admin.codesTitle')}</Text>
      <Text style={[typography.caption, styles.hint, { color: colors.textMuted }]}>{t('admin.codesHint')}</Text>

      <View style={styles.codeCreate}>
        <TextInput
          value={label}
          onChangeText={setLabel}
          placeholder={t('admin.codeFor')}
          placeholderTextColor={colors.textMuted}
          style={[styles.input, styles.codeInput, { borderColor: colors.border, color: colors.text }]}
        />
        <Pressable
          disabled={busy || label.trim().length < 2}
          onPress={() => void creer()}
          style={[
            styles.codeCreateBtn,
            { backgroundColor: colors.accent, opacity: busy || label.trim().length < 2 ? 0.5 : 1 },
          ]}
        >
          <Text style={styles.btnText}>{t('admin.codeCreate')}</Text>
        </Pressable>
      </View>

      {erreur ? (
        <Text style={[typography.caption, { color: colors.danger, marginTop: spacing.sm }]}>{erreur}</Text>
      ) : null}

      {query.isLoading ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.md }} /> : null}
      {!query.isLoading && items.length === 0 ? (
        <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.sm }]}>
          {t('admin.codesEmpty')}
        </Text>
      ) : null}

      {items.map((c) => {
        const retire = c.revokedAt !== null;
        const utilise = c.usedAt !== null;
        return (
          <View key={c.id} style={[styles.codeRow, { borderColor: colors.border }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              {/* Le code en chiffres fixes : il se dicte au telephone et se recopie a la main. */}
              <Text
                style={[styles.codeValue, { color: retire ? colors.textMuted : colors.text }]}
                selectable
              >
                {c.code}
              </Text>
              <Text style={[typography.caption, { color: colors.textMuted }]} numberOfLines={1}>
                {c.label}
              </Text>
              <Text style={[styles.codeEtat, { color: retire ? colors.danger : utilise ? colors.accent : colors.textMuted }]}>
                {retire ? t('admin.codeRevoked') : utilise ? t('admin.codeUsed') : t('admin.codeFree')}
              </Text>
            </View>

            {!retire ? (
              <Pressable
                disabled={busy}
                onPress={() => retirer(c)}
                style={[styles.smallBtn, { borderColor: colors.danger }]}
              >
                <Text style={{ color: colors.danger, fontWeight: '800' }}>{t('admin.codeRevoke')}</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

type Stats = {
  lieux: number;
  lieux30j: number;
  partenaires: number;
  contributeurs: number;
  appareilsActifs: number;
  signalementsActifs: number;
  remarquesEnAttente: number;
  photosEnAttente: number;
  wilayas: { nom: string; lieux: number }[];
};

/**
 * LES CHIFFRES, EN TETE DE L'ESPACE ADMIN.
 *
 * L'ecran ne montrait que des listes a traiter. Rien ne disait si la carte grandit, combien de
 * personnes l'alimentent, ni ou l'application s'implante — on pilotait sans un chiffre.
 *
 * CE QUI EST MIS EN AVANT, ET DANS QUEL ORDRE. Ce qui APPELLE UNE ACTION vient en premier :
 * les remarques et les photos en attente, qui se colorent des qu'il y a du travail et restent
 * gris quand il n'y en a pas. Les mesures d'ensemble suivent. Un tableau de bord qui range les
 * grands totaux en haut se regarde une fois ; celui-ci doit se consulter tous les jours.
 */
function AdminStats({ token, colors }: { token: string; colors: Palette }) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () => api<Stats>('/admin/stats', { adminToken: token }),
    refetchInterval: 120_000,
  });

  const s = query.data;

  return (
    <View style={{ marginTop: spacing.lg }}>
      <Text style={[typography.heading, { color: colors.text }]}>{t('admin.statsTitle')}</Text>

      {query.isLoading ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.sm }} /> : null}
      <LigneErreur message={query.isError ? messageEchec(query.error, t) : null} colors={colors} />

      {s ? (
        <>
          {/* A TRAITER. Deux nombres qui demandent un geste, donc separes du reste et colores
            * seulement quand ils ne sont pas a zero : une pastille rouge permanente cesse
            * d'etre un signal. */}
          <View style={styles.statsRangee}>
            <Tuile
              valeur={s.remarquesEnAttente}
              libelle={t('admin.statsPendingRemarks')}
              couleur={s.remarquesEnAttente > 0 ? colors.danger : colors.textMuted}
              colors={colors}
            />
            <Tuile
              valeur={s.photosEnAttente}
              libelle={t('admin.statsPendingPhotos')}
              couleur={s.photosEnAttente > 0 ? colors.danger : colors.textMuted}
              colors={colors}
            />
          </View>

          <View style={styles.statsRangee}>
            <Tuile valeur={s.lieux} libelle={t('admin.statsPlaces')} couleur={colors.accent} colors={colors} />
            <Tuile
              /* Le signe plus n'est pas decoratif : sans lui on lit un total, et le chiffre
                 des trente derniers jours passerait pour une baisse du nombre de lieux. */
              texte={`+${s.lieux30j}`}
              libelle={t('admin.statsPlaces30d')}
              couleur={colors.accent}
              colors={colors}
            />
          </View>

          <View style={styles.statsRangee}>
            <Tuile valeur={s.contributeurs} libelle={t('admin.statsContributors')} couleur={colors.gold} colors={colors} />
            <Tuile valeur={s.appareilsActifs} libelle={t('admin.statsActiveDevices')} couleur={colors.accent} colors={colors} />
          </View>

          <View style={styles.statsRangee}>
            <Tuile valeur={s.signalementsActifs} libelle={t('admin.statsActiveReports')} couleur={colors.accent} colors={colors} />
            <Tuile valeur={s.partenaires} libelle={t('admin.statsPartners')} couleur={colors.gold} colors={colors} />
          </View>

          {/* OU L'APPLICATION S'IMPLANTE. Une barre proportionnelle a la wilaya la mieux
            * pourvue : on veut voir d'un coup d'oeil si la couverture est concentree sur Alger
            * ou repartie, pas relire huit nombres. */}
          {s.wilayas.length > 0 ? (
            <View style={{ marginTop: spacing.md }}>
              <Text style={[typography.caption, styles.hint, { color: colors.textMuted }]}>
                {t('admin.statsByWilaya')}
              </Text>
              {s.wilayas.map((w) => (
                <View key={w.nom} style={styles.wilayaLigne}>
                  <Text style={{ color: colors.text, fontSize: 13, width: 110 }} numberOfLines={1}>
                    {w.nom}
                  </Text>
                  <View style={[styles.wilayaPiste, { backgroundColor: colors.border }]}>
                    <View
                      style={[
                        styles.wilayaBarre,
                        {
                          backgroundColor: colors.accent,
                          width: `${Math.max(4, (w.lieux / s.wilayas[0]!.lieux) * 100)}%`,
                        },
                      ]}
                    />
                  </View>
                  <Text style={{ color: colors.textMuted, fontSize: 12, width: 38, textAlign: 'right' }}>
                    {w.lieux}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

/** Une tuile chiffree. `texte` prend le pas sur `valeur` quand le nombre doit etre habille. */
function Tuile({
  valeur,
  texte,
  libelle,
  couleur,
  colors,
}: {
  valeur?: number;
  texte?: string;
  libelle: string;
  couleur: string;
  colors: Palette;
}) {
  return (
    <View style={[styles.tuile, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <Text style={[styles.tuileValeur, { color: couleur }]} numberOfLines={1} adjustsFontSizeToFit>
        {texte ?? valeur ?? 0}
      </Text>
      <Text style={[styles.tuileLibelle, { color: colors.textMuted }]} numberOfLines={2}>
        {libelle}
      </Text>
    </View>
  );
}

type JobOffer = {
  id: string;
  sector: string;
  title: string;
  company: string | null;
  phone: string;
  wilaya: string | null;
  status: string;
  paymentMethod: string | null;
  paymentRef: string | null;
  formule: FormuleEmploi;
  duree: DureeEmploi;
  /**
   * Le montant REELLEMENT paye, grave dans la ligne a la creation (migration 0019).
   *
   * `null` pour les annonces anterieures : elles n'en portent aucun, et l'ecran retombe alors
   * sur le tarif de leur formule.
   */
  montantDa: number | null;
  createdAt: string;
  expiresAt: string | null;
  /* AJOUTS DU 12 DECEMBRE. `email` n'est pas la pour etre affichee : elle dit si l'annonce
   * PEUT etre relancee. Elle est facultative depuis l'origine du module, et une annonce sans
   * adresse disparait sans que personne n'ait pu prevenir son auteur. */
  email: string | null;
  suspendedAt: string | null;
  suspendedMotif: string | null;
  relanceEnvoyeeAt: string | null;
};

/* LES TROIS ETATS QUE L'ADMINISTRATEUR REGARDE, et les libelles qui vont avec.
 *
 * UNE TABLE PLUTOT QU'UNE SUITE DE TERNAIRES, et le choix se justifie au troisieme onglet :
 * `vue === 'pending' ? a : b` devenait `vue === 'pending' ? a : vue === 'active' ? b : c`,
 * ecrit deux fois a deux endroits du fichier. C'est la forme qu'on relit trois fois avant de
 * voir lequel des trois cas manque. Ici, un etat ajoute sans son libelle ne compile pas. */
const VUES_JOBS = ['pending', 'active', 'suspended'] as const;
type VueJobs = (typeof VUES_JOBS)[number];

const ETIQUETTE_VUE: Record<VueJobs, string> = {
  pending: 'admin.jobsPending',
  active: 'admin.jobsActive',
  suspended: 'admin.jobsSuspended',
};

const VIDE_VUE: Record<VueJobs, string> = {
  pending: 'admin.jobsEmpty',
  active: 'admin.jobsNoneActive',
  suspended: 'admin.jobsNoneSuspended',
};

/**
 * ANNONCES D'EMPLOI EN ATTENTE DE PAIEMENT (module Emploi, 27 octobre).
 *
 * SANS CET ECRAN, AUCUNE ANNONCE NE PARAIT JAMAIS. Le paiement se fait hors de l'application —
 * BaridiMob, virement CCP, CPA, BNA, BEA — et rien ne permet de le constater automatiquement.
 * C'est donc ici, et seulement ici, qu'une annonce devient visible.
 *
 * LE TELEPHONE DE L'EMPLOYEUR EST AFFICHE, et c'est volontaire : quand un versement ne
 * correspond a aucune annonce, le rapprochement se fait en appelant. Sans le numero sous les
 * yeux, l'administrateur devrait ouvrir une autre liste pour le retrouver.
 */
type AbonnementVipAdmin = {
  id: string;
  placeId: string;
  nomLieu: string;
  ville: string | null;
  telephone: string | null;
  courriel: string | null;
  photoUrl: string | null;
  montantDa: number;
  moyenPaiement: string;
  reference: string | null;
  distanceM: number | null;
  precisionM: number | null;
  source: string | null;
  statut: 'en_attente' | 'actif' | 'refuse' | 'expire';
  debutLe: string | null;
  finLe: string | null;
  motif: string | null;
  createdAt: string;
};

const VUES_VIP = ['en_attente', 'actif', 'refuse', 'expire'] as const;
type VueVip = (typeof VUES_VIP)[number];

/**
 * LA FILE « A VALIDER » DES ABONNEMENTS WIN VIP — ecran 7 du document « Emploi et VIP ».
 *
 *   << Ecran administrateur : file "A valider" avec photo, reference de paiement, distance
 *   mesuree, boutons Valider / Refuser (motif). >>
 *
 * SANS CET ECRAN, LA TRANCHE 2 NE SERVAIT A RIEN. Les routes de validation existaient depuis
 * le 20 decembre, mais personne ne pouvait les appeler : une demande envoyee restait en
 * attente indefiniment, et la fiche du commercant invisible avec elle. C'est le seul endroit
 * de l'application ou un paiement devient une mise en avant.
 *
 * CE QU'ON MONTRE EST EXACTEMENT CE QU'IL FAUT POUR DECIDER, et rien d'autre :
 *   — LA PHOTO, parce qu'une devanture floue ou l'image d'un autre commerce est un motif de
 *     refus que seul l'oeil voit — et qu'un refus apres validation obligerait a retirer un
 *     abonnement deja paye ;
 *   — LE MOYEN ET LA REFERENCE, qui sont ce qu'on va chercher sur le releve ;
 *   — LE MONTANT GRAVE dans la ligne, et non le tarif du jour : un abonnement souscrit a
 *     5000 DA se verifie contre 5000 DA, meme si le tarif a monte depuis ;
 *   — LA DISTANCE MESUREE ET LA PRECISION DU GPS, les deux ensemble. Huit metres mesures avec
 *     une precision de cinquante ne sont pas huit metres, et c'est a l'administrateur de le
 *     voir : le document le dit lui-meme, << un GPS peut etre falsifie : la validation et la
 *     photo prise sur place restent la vraie protection >> ;
 *   — LE TELEPHONE, selectionnable, pour appeler avant de refuser.
 */
function FileVip({ token, colors }: { token: string; colors: Palette }) {
  const { t } = useTranslation();
  const [vue, setVue] = useState<VueVip>('en_attente');
  const query = useQuery({
    queryKey: ['admin', 'vip', vue],
    queryFn: () =>
      api<{ items: AbonnementVipAdmin[] }>(`/admin/vip/abonnements?statut=${vue}`, {
        adminToken: token,
      }),
    /* La file en attente se rafraichit toute seule, comme celle des annonces : l'ecran reste
     * ouvert pendant qu'on verifie les versements sur un autre appareil. */
    refetchInterval: vue === 'en_attente' ? 60_000 : false,
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  /* LE MOTIF SE SAISIT DANS LA LIGNE, et non dans une boite de dialogue : `Alert.prompt`
   * n'existe pas sur Android, et un refus sans motif laisse le commercant devant un ecran qui
   * dit << refuse >> sans dire pourquoi. */
  const [refusOuvert, setRefusOuvert] = useState<string | null>(null);
  const [motif, setMotif] = useState('');

  const decider = async (id: string, action: 'valider' | 'refuser', motifTexte?: string) => {
    setBusy(id);
    setErreur(null);
    try {
      await avecDelai((signal) =>
        api(`/admin/vip/abonnements/${id}/${action}`, {
          method: 'POST',
          body: action === 'refuser' ? { motif: motifTexte?.trim() || undefined } : undefined,
          adminToken: token,
          signal,
        }),
      );
      setRefusOuvert(null);
      setMotif('');
      await query.refetch();
    } catch (e) {
      setErreur(messageEchec(e, t));
    } finally {
      setBusy(null);
    }
  };

  const items = query.data?.items ?? [];

  return (
    <View style={{ marginTop: spacing.xl }}>
      <Text style={[typography.heading, { color: colors.text }]}>{t('vip.fileTitre')}</Text>
      <Text style={[typography.caption, styles.hint, { color: colors.textMuted }]}>
        {t('vip.fileAide')}
      </Text>

      <View style={styles.onglets}>
        {VUES_VIP.map((v) => (
          <Pressable
            key={v}
            onPress={() => setVue(v)}
            style={[
              styles.onglet,
              {
                borderColor: vue === v ? colors.vipOr : colors.border,
                backgroundColor: vue === v ? colors.vipOr : 'transparent',
              },
            ]}
          >
            <Text
              style={{
                color: vue === v ? '#1A1206' : colors.textMuted,
                fontWeight: '800',
                fontSize: 13,
              }}
            >
              {t(`vip.vue.${v}`)}
            </Text>
          </Pressable>
        ))}
      </View>

      {query.isLoading ? <ActivityIndicator color={colors.vipOr} /> : null}
      {!query.isLoading && items.length === 0 ? (
        <Text style={[typography.caption, { color: colors.textMuted }]}>{t('vip.fileVide')}</Text>
      ) : null}
      <LigneErreur
        message={erreur ?? (query.isError ? messageEchec(query.error, t) : null)}
        colors={colors}
      />

      {items.map((a) => (
        <View key={a.id} style={[styles.modRow, { borderColor: colors.border }]}>
          <View style={styles.vipLigne}>
            {a.photoUrl ? (
              <Image source={{ uri: a.photoUrl }} style={styles.vipPhoto} />
            ) : (
              /* PAS DE PHOTO EST UNE INFORMATION, pas un trou a masquer : une fiche VIP sans
                 image ne vaut pas sa mise en avant, et c'est un motif de refus legitime. */
              <View style={[styles.vipPhoto, styles.vipSansPhoto, { borderColor: colors.border }]}>
                <Text style={{ color: colors.textMuted, fontSize: 10, textAlign: 'center' }}>
                  {t('vip.filePasDePhoto')}
                </Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }} numberOfLines={2}>
                ★ {a.nomLieu}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 12.5, marginTop: 2 }} numberOfLines={1}>
                {[a.ville, dateDepuisServeur(a.createdAt)?.toLocaleDateString()].filter(Boolean).join(' · ')}
              </Text>
              {a.telephone ? (
                <Text style={{ color: colors.text, fontSize: 13, marginTop: 4 }} selectable>
                  📞 {a.telephone}
                </Text>
              ) : null}
            </View>
          </View>

          <Text style={{ color: colors.vipOr, fontSize: 13, fontWeight: '800', marginTop: 6 }}>
            {a.montantDa} DA · {t(`jobs.payment.${a.moyenPaiement}`)}
            {a.reference ? ` · ${a.reference}` : ` · ${t('vip.fileSansReference')}`}
          </Text>

          {/* LA DISTANCE ET LA PRECISION SE LISENT ENSEMBLE, et jamais l'une sans l'autre. */}
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
            {a.distanceM != null
              ? t('vip.fileDistance', { m: Math.round(a.distanceM) })
              : t('vip.fileDistanceInconnue')}
            {a.precisionM != null ? ` · ${t('vip.filePrecision', { m: Math.round(a.precisionM) })}` : ''}
            {a.source && a.source !== 'client' ? ` · ${t(`vip.source.${a.source}`)}` : ''}
          </Text>

          {a.statut === 'actif' && a.finLe ? (
            <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginTop: 2 }}>
              {t('vip.fileActifJusqu', {
                when: dateDepuisServeur(a.finLe)?.toLocaleDateString() ?? '—',
              })}
              {!a.courriel ? ` · ${t('vip.fileSansCourriel')}` : ''}
            </Text>
          ) : null}
          {a.statut === 'refuse' && a.motif ? (
            <Text style={{ color: colors.danger, fontSize: 12.5, marginTop: 2 }}>{a.motif}</Text>
          ) : null}

          {a.statut === 'en_attente' ? (
            <View style={styles.modActions}>
              {busy === a.id ? (
                <ActivityIndicator color={colors.vipOr} />
              ) : refusOuvert === a.id ? (
                <View style={{ width: '100%', gap: spacing.sm }}>
                  <TextInput
                    value={motif}
                    onChangeText={setMotif}
                    placeholder={t('vip.fileMotifPlaceholder')}
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.input,
                      { borderColor: colors.border, color: colors.text, backgroundColor: colors.surface },
                    ]}
                    maxLength={400}
                    multiline
                  />
                  <View style={styles.modActions}>
                    <Pressable
                      onPress={() => {
                        setRefusOuvert(null);
                        setMotif('');
                      }}
                      style={[styles.smallBtn, { borderColor: colors.border }]}
                    >
                      <Text style={{ color: colors.text, fontWeight: '800' }}>{t('addPlace.cancel')}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void decider(a.id, 'refuser', motif)}
                      style={[styles.smallBtn, { borderColor: colors.danger }]}
                    >
                      <Text style={{ color: colors.danger, fontWeight: '800' }}>
                        {t('vip.fileRefuser')}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <>
                  <Pressable
                    onPress={() => {
                      setRefusOuvert(a.id);
                      setMotif('');
                    }}
                    style={[styles.smallBtn, { borderColor: colors.danger }]}
                  >
                    <Text style={{ color: colors.danger, fontWeight: '800' }}>{t('vip.fileRefuser')}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void decider(a.id, 'valider')}
                    style={[styles.smallBtn, { backgroundColor: colors.vipOr, borderColor: colors.vipOr }]}
                  >
                    <Text style={{ color: '#1A1206', fontWeight: '800' }}>{t('vip.fileValider')}</Text>
                  </Pressable>
                </>
              )}
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

function JobOffers({ token, colors }: { token: string; colors: Palette }) {
  const { t } = useTranslation();
  const [vue, setVue] = useState<VueJobs>('pending');
  const query = useQuery({
    queryKey: ['admin', 'jobs', vue],
    queryFn: () => api<{ items: JobOffer[] }>(`/admin/jobs?status=${vue}`, { adminToken: token }),
    refetchInterval: vue === 'pending' ? 60_000 : false,
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const decider = async (
    id: string,
    action: 'activate' | 'reject' | 'suspend' | 'restore',
  ) => {
    setBusy(id);
    setErreur(null);
    try {
      await avecDelai((signal) =>
        api(`/admin/jobs/${id}/${action}`, { method: 'POST', adminToken: token, signal }),
      );
      await query.refetch();
    } catch (e) {
      setErreur(messageEchec(e, t));
    } finally {
      setBusy(null);
    }
  };

  /**
   * SUPPRIMER PASSE PAR UNE CONFIRMATION, ET C'EST LA SEULE ACTION DE CET ECRAN QUI EN A UNE.
   *
   * Les trois autres se defont : une annonce refusee peut etre reactivee en base, une annonce
   * masquee se remet en ligne d'un bouton. Celle-ci, non. La ligne part, ses photos partent
   * avec elle par la cascade, et il ne reste que la trace ecrite dans le journal du serveur —
   * de quoi repondre a l'employeur, pas de quoi lui rendre son annonce.
   *
   * LE TITRE DE L'ANNONCE EST DANS LA QUESTION. Une liste d'annonces se ressemble beaucoup :
   * meme secteur, meme wilaya, parfois le meme employeur. << Supprimer cette annonce ? >>
   * sans nom, c'est la facon la plus sure d'en supprimer une autre.
   */
  const supprimer = (o: JobOffer) => {
    Alert.alert(t('admin.jobsDeleteTitle'), t('admin.jobsDeleteBody', { title: o.title }), [
      { text: t('addPlace.cancel'), style: 'cancel' },
      {
        text: t('admin.jobsDelete'),
        style: 'destructive',
        onPress: () => {
          setBusy(o.id);
          setErreur(null);
          void avecDelai((signal) =>
            api(`/admin/jobs/${o.id}`, { method: 'DELETE', adminToken: token, signal }),
          )
            .then(() => query.refetch())
            .catch((e: unknown) => setErreur(messageEchec(e, t)))
            .finally(() => setBusy(null));
        },
      },
    ]);
  };

  const items = query.data?.items ?? [];

  return (
    <View style={{ marginTop: spacing.xl }}>
      <Text style={[typography.heading, { color: colors.text }]}>{t('admin.jobsTitle')}</Text>
      <Text style={[typography.caption, styles.hint, { color: colors.textMuted }]}>
        {t('admin.jobsHint')}
      </Text>

      <View style={styles.onglets}>
        {VUES_JOBS.map((v) => (
          <Pressable
            key={v}
            onPress={() => setVue(v)}
            style={[
              styles.onglet,
              {
                borderColor: vue === v ? colors.accent : colors.border,
                backgroundColor: vue === v ? colors.accent : 'transparent',
              },
            ]}
          >
            <Text
              style={{
                color: vue === v ? colors.accentText : colors.textMuted,
                fontWeight: '800',
                fontSize: 13,
              }}
            >
              {t(ETIQUETTE_VUE[v])}
            </Text>
          </Pressable>
        ))}
      </View>

      {query.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
      {!query.isLoading && items.length === 0 ? (
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          {t(VIDE_VUE[vue])}
        </Text>
      ) : null}
      <LigneErreur message={erreur ?? (query.isError ? messageEchec(query.error, t) : null)} colors={colors} />

      {items.map((o) => (
        <View key={o.id} style={[styles.modRow, { borderColor: colors.border }]}>
          <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }} numberOfLines={2}>
            {o.title}
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: 12.5, marginTop: 2 }} numberOfLines={1}>
            {[o.company, o.wilaya, t(`jobs.sector.${o.sector}`)].filter(Boolean).join(' · ')}
          </Text>
          {/* Le numero est selectionnable : on le copie pour appeler, on ne le recopie pas. */}
          <Text style={{ color: colors.text, fontSize: 13, marginTop: 4 }} selectable>
            📞 {o.phone}
          </Text>
          {/* CE QU'IL FAUT AVOIR ENCAISSE, en toutes lettres.
              L'administrateur active une annonce apres avoir constate un versement. Tant qu'il
              n'y avait qu'un tarif, 1 500 DA allait de soi ; avec trois formules et deux
              durees, six montants sont possibles et il n'a aucun moyen de deviner lequel
              attendre. Le lui faire chercher, c'est garantir qu'une annonce Premium sera
              activee contre un versement Essentiel. */}
          <Text style={{ color: colors.accent, fontSize: 13, fontWeight: '800', marginTop: 4 }}>
            {/* LE MONTANT GRAVE DANS L'ANNONCE D'ABORD, et le tarif de la formule seulement
                pour les annonces anterieures a la migration 0019, qui n'en portent aucun. Une
                annonce payee mille dinars doit continuer a dire mille, meme apres une hausse :
                c'est la regle de l'ecran Tarifs, et c'est ici qu'elle se verifie. */}
            {t(`jobs.formula.${o.formule}`)} · {o.montantDa ?? prixEmploi(o.formule, o.duree) ?? '—'} DA ·{' '}
            {joursEmploi(o.duree) ?? '—'} {t('admin.jobsDays')}
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
            {o.paymentMethod ? t(`jobs.payment.${o.paymentMethod}`) : '—'}
            {o.paymentRef ? ` · ${o.paymentRef}` : ''}
            {` · ${dateDepuisServeur(o.createdAt)?.toLocaleString() ?? '—'}`}
          </Text>
          {o.expiresAt ? (
            <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '700', marginTop: 2 }}>
              {t('admin.jobsExpires', { when: dateDepuisServeur(o.expiresAt)?.toLocaleDateString() ?? '—' })}
            </Text>
          ) : null}

          {/* L'ETAT DE LA RELANCE, AU-DESSUS DES BOUTONS.
              Le serveur previent l'employeur vingt-quatre heures avant la fin. L'administrateur
              doit pouvoir repondre a << mon annonce a disparu sans qu'on me previenne >> sans
              ouvrir la base, et surtout voir le cas qui demande une action de sa part : une
              annonce SANS ADRESSE ne peut pas etre prevenue du tout. Celui-la est en rouge. */}
          {o.status === 'active' || o.status === 'suspended' ? (
            !o.email ? (
              <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '700', marginTop: 2 }}>
                {t('admin.jobsNoEmail')}
              </Text>
            ) : o.relanceEnvoyeeAt ? (
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
                {t('admin.jobsWarned', {
                  when: dateDepuisServeur(o.relanceEnvoyeeAt)?.toLocaleDateString() ?? '—',
                })}
              </Text>
            ) : null
          ) : null}

          {o.suspendedAt ? (
            <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '700', marginTop: 2 }}>
              {t('admin.jobsSuspendedSince', {
                when: dateDepuisServeur(o.suspendedAt)?.toLocaleDateString() ?? '—',
              })}
              {o.suspendedMotif ? ` · ${o.suspendedMotif}` : ''}
            </Text>
          ) : null}

          <View style={styles.modActions}>
            {busy === o.id ? (
              <ActivityIndicator color={colors.accent} />
            ) : (
              <>
                {o.status === 'pending' ? (
                  <>
                    <Pressable
                      onPress={() => void decider(o.id, 'reject')}
                      style={[styles.smallBtn, { borderColor: colors.danger }]}
                    >
                      <Text style={{ color: colors.danger, fontWeight: '800' }}>{t('admin.reject')}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void decider(o.id, 'activate')}
                      style={[styles.smallBtn, { backgroundColor: colors.accent, borderColor: colors.accent }]}
                    >
                      <Text style={{ color: colors.accentText, fontWeight: '800' }}>
                        {t('admin.jobsActivate')}
                      </Text>
                    </Pressable>
                  </>
                ) : null}

                {o.status === 'active' ? (
                  <Pressable
                    onPress={() => void decider(o.id, 'suspend')}
                    style={[styles.smallBtn, { borderColor: colors.border }]}
                  >
                    <Text style={{ color: colors.text, fontWeight: '800' }}>
                      {t('admin.jobsSuspend')}
                    </Text>
                  </Pressable>
                ) : null}

                {o.status === 'suspended' ? (
                  <Pressable
                    onPress={() => void decider(o.id, 'restore')}
                    style={[styles.smallBtn, { backgroundColor: colors.accent, borderColor: colors.accent }]}
                  >
                    <Text style={{ color: colors.accentText, fontWeight: '800' }}>
                      {t('admin.jobsRestore')}
                    </Text>
                  </Pressable>
                ) : null}

                {/* SUPPRIMER N'EST PAS OFFERT SUR UNE ANNONCE EN ATTENTE, et ce n'est pas un
                    oubli : elle n'a encore rien coute a personne, et << Refuser >> dit la meme
                    chose en gardant la ligne et sa trace. Detruire a la place serait perdre le
                    seul enregistrement de ce que l'employeur avait demande. */}
                {o.status === 'active' || o.status === 'suspended' ? (
                  <Pressable
                    onPress={() => supprimer(o)}
                    style={[styles.smallBtn, { borderColor: colors.danger }]}
                  >
                    <Text style={{ color: colors.danger, fontWeight: '800' }}>
                      {t('admin.jobsDelete')}
                    </Text>
                  </Pressable>
                ) : null}
              </>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

type Correction = {
  id: string;
  message: string;
  status: 'pending' | 'accepted' | 'rejected';
  placeId: string | null;
  placeName: string | null;
  lat: number | null;
  lon: number | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewedByName: string | null;
};

/**
 * REMARQUES SUR LES ADRESSES — ce qu'un utilisateur signale sur une fiche : nom faux, lieu
 * ferme, mauvaise position.
 *
 * CE QUE << TRAITEE >> VEUT DIRE, ET SURTOUT CE QU'ELLE NE FAIT PAS. Le serveur ne change
 * RIEN a la fiche : il classe seulement la remarque pour qu'elle quitte la liste
 * (apps/api/src/routes/admin.ts, POST /admin/corrections/:id/status). La correction elle-meme
 * se fait a la main sur la fiche du lieu, depuis la carte. Un bouton nomme << Accepter >>
 * laisserait croire le contraire, et la remarque disparaitrait sans que rien ne soit corrige —
 * c'est pourquoi il s'appelle << Traitee >> et que la phrase d'aide le dit.
 */
function PlaceCorrections({ token, colors }: { token: string; colors: Palette }) {
  const { t } = useTranslation();
  /**
   * DEUX ONGLETS, et c'est une correction de conception.
   *
   * L'ecran ne savait que VIDER une liste : la remarque classee disparaissait, et quand c'etait
   * la derniere l'ecran affichait << aucune remarque en attente >>. Le client a traite cinq
   * remarques et a rapporte << rien ne s'est passe >> — ce qu'il avait sous les yeux ne
   * ressemblait a rien d'autre. L'onglet << Traitees >> rend ce travail consultable : ce qui a
   * ete classe, par qui, et quand.
   */
  const [vue, setVue] = useState<'pending' | 'handled'>('pending');
  const query = useQuery({
    queryKey: ['admin', 'corrections', vue],
    queryFn: () =>
      api<{ items: Correction[] }>(`/admin/corrections?status=${vue}`, { adminToken: token }),
    // Les remarques classees ne bougent pas d'elles-memes : seul ce qui attend merite un
    // rafraichissement automatique.
    refetchInterval: vue === 'pending' ? 60_000 : false,
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const classer = async (id: string, status: 'accepted' | 'rejected') => {
    setBusy(id);
    setErreur(null);
    try {
      await avecDelai((signal) =>
        api(`/admin/corrections/${id}/status`, {
          method: 'POST',
          body: { status },
          adminToken: token,
          signal,
        }),
      );
      await query.refetch();
    } catch (e) {
      setErreur(messageEchec(e, t));
    } finally {
      setBusy(null);
    }
  };

  const items = query.data?.items ?? [];

  return (
    <View style={{ marginTop: spacing.xl }}>
      <Text style={[typography.heading, { color: colors.text }]}>{t('admin.correctionsTitle')}</Text>
      <Text style={[typography.caption, styles.hint, { color: colors.textMuted }]}>
        {t('admin.correctionsHint')}
      </Text>

      <View style={styles.onglets}>
        {(['pending', 'handled'] as const).map((v) => (
          <Pressable
            key={v}
            onPress={() => setVue(v)}
            style={[
              styles.onglet,
              {
                borderColor: vue === v ? colors.accent : colors.border,
                backgroundColor: vue === v ? colors.accent : 'transparent',
              },
            ]}
          >
            <Text
              style={{
                color: vue === v ? colors.accentText : colors.textMuted,
                fontWeight: '800',
                fontSize: 13,
              }}
            >
              {t(v === 'pending' ? 'admin.tabPending' : 'admin.tabHandled')}
            </Text>
          </Pressable>
        ))}
      </View>

      {query.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
      {!query.isLoading && items.length === 0 ? (
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          {t(vue === 'pending' ? 'admin.correctionsEmpty' : 'admin.correctionsNoneHandled')}
        </Text>
      ) : null}
      {/* L'erreur de CHARGEMENT compte autant que celle d'une action : une liste vide parce que
        * la requete a echoue se lit sinon comme << aucune remarque en attente >>. */}
      <LigneErreur message={erreur ?? (query.isError ? messageEchec(query.error, t) : null)} colors={colors} />

      {items.map((c) => {
        /* Le CHAINON MANQUANT : lire une remarque ne servait a rien si l'on devait ensuite
         * retrouver le lieu a la main sur la carte. Appuyer sur la ligne y emmene
         * directement, fiche ouverte, << Gerer cette fiche >> sous la main.
         *
         * Possible seulement si la remarque designe quelque chose : certaines arrivent sans
         * lieu ni position (le formulaire les accepte, voir correctionInput). On n'affiche
         * donc l'invitation a appuyer que lorsqu'il y a reellement une destination. */
        const situe = Boolean(c.placeId) || (c.lat !== null && c.lon !== null);
        const ouvrirLeLieu = () => {
          /* `navigate` et non `push` : la carte est deja dans la pile, dessous. `push` en
           * empilerait une SECONDE — deux cartes vivantes, deux suivis GPS. `navigate`
           * revient sur celle qui existe, ce qui referme cet ecran au passage. */
          router.navigate({
            pathname: '/',
            params: {
              lieu: c.placeId ?? '',
              lat: c.lat !== null ? String(c.lat) : '',
              lon: c.lon !== null ? String(c.lon) : '',
              nom: c.placeName ?? '',
            },
          });
        };

        return (
        <View key={c.id} style={[styles.modRow, { borderColor: colors.border }]}>
          {/* SEULE LA ZONE DE LECTURE est cliquable, et les deux boutons restent dehors.
            * Imbriquer un Pressable dans un autre fait dependre le resultat de la regle du
            * responder : en principe le bouton interieur gagne le toucher, mais s'il ne le
            * gagnait pas, appuyer sur << Traitee >> quitterait AUSSI l'ecran. Une structure
            * qui ne pose pas la question vaut mieux qu'une regle sur laquelle on parie. */}
          <Pressable onPress={situe ? ouvrirLeLieu : undefined} disabled={!situe}>
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>
              {c.placeName ?? t('admin.correctionNoPlace')}
            </Text>
            {/* Le texte en entier, jamais tronque : c'est la seule chose que la personne a ecrite. */}
            <Text style={{ color: colors.text, marginTop: 4 }} selectable>
              {c.message}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>
              {dateDepuisServeur(c.createdAt)?.toLocaleString() ?? '—'}
              {c.lat !== null && c.lon !== null ? ` · ${c.lat.toFixed(5)}, ${c.lon.toFixed(5)}` : ''}
            </Text>
            {/* LA TRACE DU TRAITEMENT : c'est precisement ce qui manquait. Qui a classe la
              * remarque, dans quel sens, et quand. */}
            {c.status !== 'pending' ? (
              <Text
                style={{
                  color: c.status === 'accepted' ? colors.accent : colors.textMuted,
                  fontSize: 12,
                  fontWeight: '700',
                  marginTop: 4,
                }}
              >
                {t(c.status === 'accepted' ? 'admin.correctionWasDone' : 'admin.correctionWasRejected', {
                  who: c.reviewedByName ?? '—',
                  when: dateDepuisServeur(c.reviewedAt)?.toLocaleString() ?? '—',
                })}
              </Text>
            ) : null}
            {/* Dit ou l'on va, et previent que l'ecran se referme : sans cela on croit avoir
              * perdu l'espace admin. */}
            {situe ? (
              <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '700', marginTop: 4 }}>
                {t('admin.correctionOpenPlace')}
              </Text>
            ) : null}
          </Pressable>

          {c.status === 'pending' ? (
          <View style={styles.modActions}>
            {busy === c.id ? (
              <ActivityIndicator color={colors.accent} />
            ) : (
              <>
                <Pressable
                  onPress={() => void classer(c.id, 'rejected')}
                  style={[styles.smallBtn, { borderColor: colors.danger }]}
                >
                  <Text style={{ color: colors.danger, fontWeight: '800' }}>{t('admin.correctionReject')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => void classer(c.id, 'accepted')}
                  style={[styles.smallBtn, { backgroundColor: colors.accent, borderColor: colors.accent }]}
                >
                  <Text style={{ color: colors.accentText, fontWeight: '800' }}>{t('admin.correctionDone')}</Text>
                </Pressable>
              </>
            )}
          </View>
          ) : null}
        </View>
        );
      })}
    </View>
  );
}

type PhotoReport = {
  photoId: string;
  placeId: string | null;
  placeName: string | null;
  photoUrl: string;
  reportCount: number;
  firstAt: string;
  lastAt: string;
  reasons: string[];
  messages: string[];
};

/** Les motifs sont une liste fermee cote serveur : on traduit, et on garde le brut en secours. */
const MOTIF_CLE: Record<string, string> = {
  wrong_place: 'admin.reasonWrongPlace',
  wrong_facade: 'admin.reasonWrongFacade',
  poor_quality: 'admin.reasonPoorQuality',
  inappropriate: 'admin.reasonInappropriate',
  other: 'admin.reasonOther',
};

/**
 * PHOTOS SIGNALEES.
 *
 * LA PHOTO EST AFFICHEE, et ce n'est pas un ornement : personne ne peut trancher sur une photo
 * qu'il ne voit pas. Aller la chercher ailleurs rendrait le traitement inutilisable, donc le
 * serveur renvoie son adresse avec chaque ligne.
 *
 * LES BOUTONS DISENT CE QU'ILS FONT. Cote serveur les deux decisions s'appellent `accepted` et
 * `rejected`, ce qui porte a confusion : << accepter >> signifie que le signalement est fonde,
 * donc que la photo est SUPPRIMEE. Ici on ecrit donc << Retirer la photo >> et << Garder >>.
 *
 * Le retrait est definitif — la ligne est effacee de place_photos — d'ou la confirmation.
 * Garder la photo clot les signalements pour qu'ils ne reviennent pas encombrer la liste.
 */
function PhotoReports({ token, colors }: { token: string; colors: Palette }) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['admin', 'photo-reports'],
    queryFn: () => api<{ items: PhotoReport[] }>('/admin/photo-reports', { adminToken: token }),
    refetchInterval: 60_000,
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const decider = async (photoId: string, status: 'accepted' | 'rejected') => {
    setBusy(photoId);
    setErreur(null);
    try {
      await avecDelai((signal) =>
        api(`/admin/photo-reports/${photoId}/status`, {
          method: 'POST',
          body: { status },
          adminToken: token,
          signal,
        }),
      );
      await query.refetch();
    } catch (e) {
      setErreur(messageEchec(e, t));
    } finally {
      setBusy(null);
    }
  };

  const retirer = (r: PhotoReport) => {
    Alert.alert(t('admin.photoRemoveTitle'), t('admin.photoRemoveBody'), [
      { text: t('addPlace.cancel'), style: 'cancel' },
      { text: t('admin.photoRemove'), style: 'destructive', onPress: () => void decider(r.photoId, 'accepted') },
    ]);
  };

  const items = query.data?.items ?? [];

  return (
    <View style={{ marginTop: spacing.xl }}>
      <Text style={[typography.heading, { color: colors.text }]}>{t('admin.photoReportsTitle')}</Text>
      <Text style={[typography.caption, styles.hint, { color: colors.textMuted }]}>
        {t('admin.photoReportsHint')}
      </Text>

      {query.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
      {!query.isLoading && items.length === 0 ? (
        <Text style={[typography.caption, { color: colors.textMuted }]}>{t('admin.photoReportsEmpty')}</Text>
      ) : null}
      <LigneErreur message={erreur ?? (query.isError ? messageEchec(query.error, t) : null)} colors={colors} />

      {items.map((r) => (
        <View key={r.photoId} style={[styles.modRow, { borderColor: colors.border }]}>
          <Image source={{ uri: r.photoUrl }} style={styles.modPhoto} resizeMode="cover" />

          <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15, marginTop: spacing.sm }}>
            {r.placeName ?? t('admin.correctionNoPlace')}
          </Text>
          <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '700', marginTop: 2 }}>
            {t('admin.photoReportCount', { count: r.reportCount })}
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
            {(r.reasons ?? []).map((m) => t(MOTIF_CLE[m] ?? 'admin.reasonOther')).join(' · ')}
          </Text>
          {(r.messages ?? []).map((m, i) => (
            <Text key={i} style={{ color: colors.text, fontSize: 13, marginTop: 2 }} selectable>
              « {m} »
            </Text>
          ))}
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
            {new Date(r.lastAt).toLocaleString()}
          </Text>

          <View style={styles.modActions}>
            {busy === r.photoId ? (
              <ActivityIndicator color={colors.accent} />
            ) : (
              <>
                <Pressable
                  onPress={() => retirer(r)}
                  style={[styles.smallBtn, { borderColor: colors.danger }]}
                >
                  <Text style={{ color: colors.danger, fontWeight: '800' }}>{t('admin.photoRemove')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => void decider(r.photoId, 'rejected')}
                  style={[styles.smallBtn, { backgroundColor: colors.accent, borderColor: colors.accent }]}
                >
                  <Text style={{ color: colors.accentText, fontWeight: '800' }}>{t('admin.photoKeep')}</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Deblocages de la Tunisie en attente. L'administrateur compare chaque numero aux virements
 * BaridiMob recus sur le compte ci-dessus, puis valide — l'acces s'ouvre sur le telephone du
 * client dans les trente secondes — ou refuse si aucun paiement n'est arrive.
 */
function UnlockRequests({ token, colors }: { token: string; colors: Palette }) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['admin', 'unlocks'],
    queryFn: () => api<{ items: UnlockRequest[] }>('/admin/unlocks', { adminToken: token }),
    refetchInterval: 30_000,
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const act = async (id: string, action: 'approve' | 'reject') => {
    setBusy(id);
    setErreur(null);
    try {
      await avecDelai((signal) =>
        api(`/admin/unlocks/${id}/${action}`, { method: 'POST', adminToken: token, signal }),
      );
      await query.refetch();
    } catch (e) {
      setErreur(messageEchec(e, t));
    } finally {
      setBusy(null);
    }
  };

  const items = query.data?.items ?? [];

  return (
    <View style={{ marginTop: spacing.xl }}>
      <Text style={[typography.heading, { color: colors.text }]}>{t('admin.unlocksTitle')}</Text>
      <Text style={[typography.caption, styles.hint, { color: colors.textMuted }]}>{t('admin.unlocksHint')}</Text>

      {query.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
      {!query.isLoading && items.length === 0 ? (
        <Text style={[typography.caption, { color: colors.textMuted }]}>{t('admin.unlocksEmpty')}</Text>
      ) : null}
      <LigneErreur message={erreur ?? (query.isError ? messageEchec(query.error, t) : null)} colors={colors} />

      {items.map((r) => (
        <View key={r.id} style={[styles.unlockRow, { borderColor: colors.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }} selectable>
              {r.phone ?? '—'}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>
              {r.amountDa} DA · {dateDepuisServeur(r.createdAt)?.toLocaleString() ?? '—'}
            </Text>
          </View>
          {busy === r.id ? (
            <ActivityIndicator color={colors.accent} />
          ) : (
            <>
              <Pressable
                onPress={() => void act(r.id, 'reject')}
                style={[styles.smallBtn, { borderColor: colors.danger }]}
              >
                <Text style={{ color: colors.danger, fontWeight: '800' }}>{t('admin.reject')}</Text>
              </Pressable>
              <Pressable
                onPress={() => void act(r.id, 'approve')}
                style={[styles.smallBtn, { backgroundColor: colors.accent, borderColor: colors.accent }]}
              >
                <Text style={{ color: colors.accentText, fontWeight: '800' }}>{t('admin.approve')}</Text>
              </Pressable>
            </>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  unlockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  smallBtn: { borderWidth: 1.5, borderRadius: radius.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  vipLigne: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  vipPhoto: { width: 72, height: 72, borderRadius: radius.sm, backgroundColor: '#00000022' },
  vipSansPhoto: { borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', padding: 4 },
  statsRangee: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  tuile: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
  },
  tuileValeur: { fontSize: 24, fontWeight: '800' as const, letterSpacing: 0.3 },
  tuileLibelle: { fontSize: 10.5, fontWeight: '700' as const, textAlign: 'center', marginTop: 2 },
  wilayaLigne: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 6 },
  wilayaPiste: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  wilayaBarre: { height: 8, borderRadius: 4 },
  onglets: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  onglet: {
    borderWidth: 1.5,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  modRow: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  // Les deux boutons a droite, sur leur propre ligne : le texte signale peut etre long, et
  // les serrer a cote de lui donnait des boutons de deux caracteres de large.
  modActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  // Assez grande pour trancher : une vignette de la taille d'une icone ne sert a rien ici.
  modPhoto: { width: '100%', height: 180, borderRadius: radius.sm, backgroundColor: '#0002' },
  tarifLigne: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  // Large de six chiffres a chasse fixe : « 100000 » doit tenir sans que le champ s'etire.
  tarifChamp: { width: 96, marginTop: 0, textAlign: 'right', fontVariant: ['tabular-nums'] },
  tarifVip: {
    borderWidth: 1.5,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginTop: spacing.md,
  },
  codeCreate: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  codeInput: { flex: 1, marginTop: 0 },
  codeCreateBtn: { borderRadius: radius.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  // Chiffres a chasse fixe et lettres espacees : ce code se lit a voix haute et se recopie.
  codeValue: { fontSize: 17, fontWeight: '800' as const, letterSpacing: 2, fontVariant: ['tabular-nums'] },
  codeEtat: { fontSize: 11, fontWeight: '700' as const, marginTop: 2 },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xxl },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.xl },
  hint: { marginTop: spacing.xs, marginBottom: spacing.md, lineHeight: 18 },
  input: {
    borderWidth: 1.5,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 14,
    marginTop: spacing.sm,
  },
  typeRow: { flexDirection: 'row', borderRadius: radius.md, padding: 4, marginTop: spacing.sm, gap: 4 },
  typeBtn: { flex: 1, borderRadius: radius.sm, paddingVertical: spacing.sm, alignItems: 'center' },
  btn: { marginTop: spacing.lg, borderRadius: radius.md, paddingVertical: spacing.md, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '800' as const, fontSize: 15 },
  logout: { marginTop: spacing.xl, alignItems: 'center', paddingVertical: spacing.sm },
});
