import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, ApiError, uploadPhoto } from '../api/client';
import { photoSource } from '../place/placePhoto';
import { messageErreurCode, supprimerAdresse } from '../place/suppression';
import { ConfirmDeleteSheet } from './ConfirmDeleteSheet';
import { clearSearchCache } from '../search/usePlaceSearch';
import { PLACE_CATEGORIES, type PlaceCategory } from '../shared';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, spacing, typography, type Palette } from '../theme';

/**
 * « Modifier » un lieu que l'on a soi-meme enregistre.
 *
 * Jusqu'ici, seul un moderateur pouvait corriger une fiche : un contributeur qui s'etait
 * trompe de nom ou dont le GPS avait derape devait nous ecrire et attendre. Il peut desormais
 * corriger lui-meme, et le serveur verifie que la fiche est bien la sienne.
 *
 * LES CONTACTS SONT ICI DEPUIS LE 24 NOVEMBRE, et la phrase qui suivait etait fausse.
 *
 * On lisait : << le reste de la fiche — contacts, adresse — se modifie par le meme formulaire
 * qu'a la creation >>. Ce formulaire-la ne s'ouvre QUE pour creer une fiche : il n'y avait
 * donc aucun moyen, depuis l'application, de corriger le telephone ou le WhatsApp d'une
 * adresse deja enregistree. Pour une fiche partenaire, c'est-a-dire une fiche payee pour ses
 * contacts, cela voulait dire qu'une faute de frappe ne se reparait pas.
 *
 * Le serveur, lui, les acceptait deja : la route PATCH /places/:id/mine ecrit le fixe, le
 * mobile, le WhatsApp, le Viber et le courriel depuis le premier jour. Il manquait quatre
 * champs a l'ecran, pas une ligne au serveur.
 *
 * LE STATUT PARTENAIRE RESTE HORS DE PORTEE, et la promotion avec lui : ce sont des
 * engagements commerciaux, pas des informations saisies par le contributeur. Ils se changent
 * par le code WIN (voir VipActionSheet) ou par l'equipe.
 */
/** Largeur d'envoi, comme a la creation : le serveur re-limite de toute facon a 1600 px, et
 * reduire AVANT d'afficher la vignette evite de decoder deux fois une image de 12 megapixels —
 * c'est ce qui faisait fermer l'application au moment de l'enregistrement. */
const UPLOAD_WIDTH = 1600;

type Props = {
  visible: boolean;
  /** Photo actuelle de la fiche, pour la montrer avant de la remplacer. */
  photoUrl?: string | null;
  place: {
    id: string;
    name: string;
    category?: string;
    lat: number;
    lon: number;
    /** Adresse telle qu'elle a ete saisie, pour pouvoir la corriger sans tout refaire. */
    houseNumber?: string | null;
    street?: string | null;
    city?: string | null;
    postalCode?: string | null;
    wilaya?: string | null;
    /* LES CONTACTS, pour les corriger sans tout ressaisir. Le fixe et l'enseigne ne sont pas
     * ici : ils n'existent dans aucun formulaire de l'application, pas meme a la creation, et
     * les ajouter ici seulement ferait un champ qu'on ne peut remplir qu'en corrigeant. */
    phoneMobile?: string | null;
    whatsapp?: string | null;
    viber?: string | null;
    email?: string | null;
  } | null;
  onClose: () => void;
  onSaved: () => void;
  /** Suppression confirmee depuis cet ecran : l'appelant referme la fiche du lieu. */
  onDeleted: () => void;
  colors: Palette;
};

export function MyPlaceSheet({ visible, photoUrl, place, onClose, onSaved, onDeleted, colors }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<PlaceCategory>('autre');
  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  /* L'adresse se corrige ici aussi. C'est la demande la plus frequente apres le nom : un lieu
   * enregistre a la va-vite porte souvent une rue approximative ou une ville vide, et il
   * fallait jusqu'ici tout supprimer pour recommencer. */
  const [houseNumber, setHouseNumber] = useState('');
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [phoneMobile, setPhoneMobile] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [viber, setViber] = useState('');
  const [email, setEmail] = useState('');
  /**
   * LES CONTACTS TELS QU'ILS ETAIENT A L'OUVERTURE — et le garde-fou qui va avec.
   *
   * Un champ vide EFFACE, c'est la regle de ce formulaire. Elle est juste quand l'ecran
   * connaissait la valeur et que l'utilisateur l'a effacee lui-meme ; elle est destructrice
   * quand l'ecran ne la connaissait pas. Or cela arrive : une fiche ouverte depuis la CARTE
   * n'a d'abord que son nom et sa position, ses contacts arrivent une fraction de seconde plus
   * tard par /places/:id. Corriger le nom pendant ce court instant aurait efface le telephone
   * du commerce — sur une fiche partenaire, c'est-a-dire une fiche payee pour ce telephone.
   *
   * ON N'ENVOIE DONC QUE CE QUI A CHANGE. Un champ qu'on n'a pas touche n'est pas transmis, le
   * serveur garde sa valeur (`COALESCE`), et l'effacement volontaire fonctionne toujours —
   * vider un champ qui portait un numero, c'est bien un changement.
   */
  const contactsInitiaux = useRef({ phoneMobile: '', whatsapp: '', viber: '', email: '' });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  /** Boite de suppression avec code a 4 chiffres (point 3, decembre 2026). */
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [erreurCode, setErreurCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /* Photo choisie pendant cette modification, pas encore envoyee. Tant qu'elle vaut `null`,
   * la fiche garde la sienne : on ne REMPLACE que si l'utilisateur en a designe une autre. */
  const [nouvellePhoto, setNouvellePhoto] = useState<string | null>(null);
  const [preparePhoto, setPreparePhoto] = useState(false);

  useEffect(() => {
    if (!place) return;
    setName(place.name);
    setCategory((place.category as PlaceCategory) ?? 'autre');
    setLat(place.lat.toFixed(6));
    setLon(place.lon.toFixed(6));
    setHouseNumber(place.houseNumber ?? '');
    setStreet(place.street ?? '');
    setCity(place.city ?? '');
    setPostalCode(place.postalCode ?? '');
    const contacts = {
      phoneMobile: place.phoneMobile ?? '',
      whatsapp: place.whatsapp ?? '',
      viber: place.viber ?? '',
      email: place.email ?? '',
    };
    contactsInitiaux.current = contacts;
    setPhoneMobile(contacts.phoneMobile);
    setWhatsapp(contacts.whatsapp);
    setViber(contacts.viber);
    setEmail(contacts.email);
    setNouvellePhoto(null);
    setError(null);
  }, [place]);

  const choisirPhoto = async (depuis: 'camera' | 'galerie') => {
    const perm =
      depuis === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError(t(depuis === 'camera' ? 'addPlace.cameraDenied' : 'addPlace.galleryDenied'));
      return;
    }
    const result =
      depuis === 'camera'
        ? await ImagePicker.launchCameraAsync({ quality: 0.7, exif: false })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.7, exif: false });
    const prise = result.canceled ? null : result.assets?.[0]?.uri;
    if (!prise) return;
    setPreparePhoto(true);
    try {
      const reduite = await manipulateAsync(prise, [{ resize: { width: UPLOAD_WIDTH } }], {
        compress: 0.7,
        format: SaveFormat.JPEG,
      });
      setNouvellePhoto(reduite.uri);
    } catch {
      // La reduction a echoue : on garde l'originale plutot que de perdre la photo. Le serveur
      // la redimensionnera de son cote, l'envoi sera seulement plus long.
      setNouvellePhoto(prise);
    } finally {
      setPreparePhoto(false);
    }
  };

  const typedLat = Number(lat.replace(',', '.'));
  const typedLon = Number(lon.replace(',', '.'));
  const coordsValid =
    Number.isFinite(typedLat) && Number.isFinite(typedLon) && Math.abs(typedLat) <= 90 && Math.abs(typedLon) <= 180;

  /** Les contacts qui different de ce que la fiche portait a l'ouverture, et eux seuls. */
  const contactsModifies = () => {
    const saisis = {
      phoneMobile: phoneMobile.trim(),
      whatsapp: whatsapp.trim(),
      viber: viber.trim(),
      email: email.trim(),
    };
    const sortie: Record<string, string> = {};
    for (const [champ, valeur] of Object.entries(saisis)) {
      if (valeur !== contactsInitiaux.current[champ as keyof typeof saisis]) sortie[champ] = valeur;
    }
    return sortie;
  };

  const save = async () => {
    if (!place) return;
    if (!name.trim()) {
      setError(t('addPlace.nameRequired'));
      return;
    }
    if (!coordsValid) {
      setError(t('addPlace.coordsInvalid'));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      /* La photo part AVANT la fiche, et son echec n'empeche pas la correction.
       *
       * Meme raisonnement qu'a la creation : ce qui a de la valeur pour la carte, c'est le lieu
       * et son adresse. Perdre une correction de nom parce qu'une image n'a pas pu etre envoyee
       * serait la mauvaise priorite — on previent, et le reste est enregistre. */
      let photoIds: string[] | undefined;
      if (nouvellePhoto) {
        try {
          photoIds = [(await uploadPhoto(nouvellePhoto)).id];
        } catch {
          setError(t('addPlace.savedWithoutPhoto'));
        }
      }

      await api(`/places/${place.id}/mine`, {
        method: 'PATCH',
        body: {
          ...(photoIds ? { photoIds } : {}),
          name: name.trim(),
          category,
          lat: typedLat,
          lon: typedLon,
          // Un champ vide efface la valeur precedente plutot que de la conserver : corriger
          // une adresse, c'est aussi pouvoir retirer une rue saisie par erreur.
          houseNumber: houseNumber.trim(),
          street: street.trim(),
          city: city.trim(),
          postalCode: postalCode.trim(),
          /* Un champ vide EFFACE — corriger une fiche, c'est aussi pouvoir retirer un numero
           * qui n'est plus le bon. Mais seuls les champs REELLEMENT changes partent : voir
           * `contactsInitiaux`. */
          ...contactsModifies(),
        },
      });
      clearSearchCache();
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('errors.unknown'));
    } finally {
      setSaving(false);
    }
  };

  /* « Quand on essaie de modifier, on donne la main a supprimer » : les deux gestes vont
   * ensemble. Celui qui ouvre cet ecran pour corriger une fiche fausse decide souvent, une
   * fois devant, qu'elle ne vaut pas d'etre corrigee. La confirmation dit ce qu'elle efface. */
  /* La confirmation passe par la meme boite que la fiche de lieu, avec le code a 4 chiffres :
   * sans le bon code, le serveur ne supprime rien (point 3, decembre 2026). */
  const askDelete = () => {
    if (!place) return;
    setErreurCode(null);
    setDeleteOpen(true);
  };

  const confirmerSuppression = (code?: string) => {
    if (!place) return;
    setDeleting(true);
    setErreurCode(null);
    void supprimerAdresse(place.id, code ?? '')
      .then(() => {
        setDeleteOpen(false);
        clearSearchCache();
        onDeleted();
      })
      .catch((e: unknown) => {
        const message = messageErreurCode(e, t);
        if (message) {
          setErreurCode(message);
          return;
        }
        setDeleteOpen(false);
        setError(t('errors.unknown'));
      })
      .finally(() => setDeleting(false));
  };

  if (!place) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.box, { backgroundColor: colors.surface, paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.head}>
            <Text style={[typography.heading, { color: colors.text }]}>✏️ {t('place.editPlace')}</Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <Text style={{ color: colors.textMuted, fontSize: 18 }}>✕</Text>
            </Pressable>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled">
            {/* LA PHOTO EN PREMIER : c'est ce qu'on vient le plus souvent corriger apres coup,
                parce qu'on enregistre un lieu en passant et qu'on y revient avec une meilleure
                image. Elle n'etait modifiable nulle part — il fallait supprimer la fiche et la
                refaire. */}
            <Text style={[typography.caption, { color: colors.textMuted }]}>{t('addPlace.photo')}</Text>
            <View style={styles.photoRow}>
              {nouvellePhoto || photoUrl ? (
                <Image
                  source={nouvellePhoto ? { uri: nouvellePhoto } : photoSource(photoUrl!)}
                  style={[styles.photo, { borderColor: colors.border }]}
                  resizeMethod="resize"
                />
              ) : (
                <View style={[styles.photo, styles.photoVide, { borderColor: colors.border }]}>
                  <Text style={{ fontSize: 20 }}>📷</Text>
                </View>
              )}
              <View style={styles.photoBtns}>
                <Pressable
                  disabled={preparePhoto}
                  onPress={() => void choisirPhoto('camera')}
                  style={[styles.photoBtn, { borderColor: colors.accent }]}
                >
                  <Text style={[styles.photoBtnText, { color: colors.accent }]}>
                    📸 {t('addPlace.camera')}
                  </Text>
                </Pressable>
                <Pressable
                  disabled={preparePhoto}
                  onPress={() => void choisirPhoto('galerie')}
                  style={[styles.photoBtn, { borderColor: colors.accent }]}
                >
                  <Text style={[styles.photoBtnText, { color: colors.accent }]}>
                    🖼 {t('addPlace.gallery')}
                  </Text>
                </Pressable>
                {preparePhoto ? (
                  <Text style={[typography.caption, { color: colors.textMuted }]}>
                    {t('addPlace.preparingPhoto')}
                  </Text>
                ) : null}
              </View>
            </View>

            <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.sm }]}>
              {t('addPlace.name')}
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
              placeholderTextColor={colors.textMuted}
            />

            <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.sm }]}>
              {t('addPlace.category')}
            </Text>
            <View style={styles.cats}>
              {PLACE_CATEGORIES.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setCategory(c)}
                  style={[
                    styles.cat,
                    {
                      borderColor: c === category ? colors.accent : colors.border,
                      backgroundColor: c === category ? colors.accent : colors.surface,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 11.5, color: c === category ? colors.accentText : colors.text }}>
                    {t(`categories.items.${c}`, { defaultValue: c })}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Les coordonnees sont modifiables a la main : c'est la correction la plus utile
                quand le GPS a derape au moment de l'enregistrement. */}
            <View style={styles.row2}>
              <View style={styles.half}>
                <Text style={[typography.caption, { color: colors.textMuted }]}>Latitude</Text>
                <TextInput
                  value={lat}
                  onChangeText={setLat}
                  keyboardType="numbers-and-punctuation"
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                />
              </View>
              <View style={styles.half}>
                <Text style={[typography.caption, { color: colors.textMuted }]}>Longitude</Text>
                <TextInput
                  value={lon}
                  onChangeText={setLon}
                  keyboardType="numbers-and-punctuation"
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                />
              </View>
            </View>

            <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.sm }]}>
              {t('addPlace.address')}
            </Text>
            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <TextInput
                  value={houseNumber}
                  onChangeText={setHouseNumber}
                  placeholder={t('addPlace.houseNumber')}
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                />
              </View>
              <View style={{ flex: 3 }}>
                <TextInput
                  value={street}
                  onChangeText={setStreet}
                  placeholder={t('addPlace.street')}
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                />
              </View>
            </View>
            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <TextInput
                  value={postalCode}
                  onChangeText={setPostalCode}
                  placeholder={t('addPlace.postalCode')}
                  placeholderTextColor={colors.textMuted}
                  keyboardType="number-pad"
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                />
              </View>
              <View style={{ flex: 2 }}>
                <TextInput
                  value={city}
                  onChangeText={setCity}
                  placeholder={t('addPlace.city')}
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                />
              </View>
            </View>

            {/* LES CONTACTS — point du 24 novembre. Les memes quatre champs que le formulaire
                de creation, dans le meme ordre et avec les memes mots : ce sont les memes
                clefs de traduction, et il n'y a donc rien a traduire de neuf. */}
            <TextInput
              value={phoneMobile}
              onChangeText={setPhoneMobile}
              placeholder={t('addPlace.phoneMobile')}
              placeholderTextColor={colors.textMuted}
              keyboardType="phone-pad"
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
            />
            <TextInput
              value={whatsapp}
              onChangeText={setWhatsapp}
              placeholder={t('addPlace.whatsapp')}
              placeholderTextColor={colors.textMuted}
              keyboardType="phone-pad"
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
            />
            <TextInput
              value={viber}
              onChangeText={setViber}
              placeholder={t('addPlace.viber')}
              placeholderTextColor={colors.textMuted}
              keyboardType="phone-pad"
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
            />
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder={t('addPlace.email')}
              placeholderTextColor={colors.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
            />

            {error ? (
              <Text style={[typography.caption, { color: colors.danger, marginTop: spacing.sm }]}>{error}</Text>
            ) : null}

            <Pressable
              disabled={saving}
              onPress={() => void save()}
              style={[styles.save, { backgroundColor: colors.accent, opacity: saving ? 0.6 : 1 }]}
            >
              <Text style={styles.saveText}>{saving ? '…' : t('search.confirm')}</Text>
            </Pressable>

            <Pressable
              disabled={deleting}
              onPress={askDelete}
              style={({ pressed }) => [
                styles.delete,
                { borderColor: colors.danger, backgroundColor: pressed ? colors.danger + '12' : 'transparent' },
              ]}
            >
              <Text style={[styles.deleteText, { color: colors.danger }]}>
                {deleting ? '…' : `🗑 ${t('place.deletePlace')}`}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>

      {/* Suppression avec code a 4 chiffres — point 3, decembre 2026. */}
      <ConfirmDeleteSheet
        visible={deleteOpen}
        nom={place.name}
        busy={deleting}
        avecCode
        erreur={erreurCode}
        onCancel={() => {
          setDeleteOpen(false);
          setErreurCode(null);
        }}
        onConfirm={confirmerSuppression}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  box: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg, maxHeight: '86%' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  input: { borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 8, marginTop: 4 },
  photoRow: { flexDirection: 'row', gap: spacing.sm, marginTop: 6, alignItems: 'center' },
  photo: { width: 84, height: 64, borderRadius: radius.sm, borderWidth: 1 },
  photoVide: { alignItems: 'center', justifyContent: 'center', borderStyle: 'dashed' },
  photoBtns: { flex: 1, gap: 6 },
  photoBtn: { borderWidth: 1.5, borderRadius: radius.pill, paddingVertical: 6, alignItems: 'center' },
  photoBtnText: { fontSize: 12, fontWeight: '800' as const },
  cats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  cat: { borderWidth: 1.5, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  row2: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  half: { flex: 1 },
  save: { marginTop: spacing.lg, borderRadius: radius.lg, paddingVertical: spacing.md, alignItems: 'center' },
  delete: {
    marginTop: spacing.sm,
    borderWidth: 1.5,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  deleteText: { fontWeight: '800' as const, fontSize: 14.5 },
  saveText: { color: '#fff', fontWeight: '800' as const, fontSize: 15.5 },
});
