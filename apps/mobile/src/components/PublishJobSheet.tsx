import { useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api, uploadPhoto } from '../api/client';
import { useTarifs } from '../tarifs/useTarifs';
import { radius, spacing } from '../theme';
import { requeteGeocodage } from '../jobs/adresse';
import { fetchPhoton } from '../search/geocode';
import type { Language } from '../shared';
import { SECTEURS_EMPLOI } from './JobsSheet';
import {
  DUREES,
  FORMULE_UNIQUE,
  FORMULES_EMPLOI,
  FORMULES_EN_VENTE,
  joursEmploi,
  prixEmploi,
  type DureeEmploi,
  type FormuleEmploi,
} from '../shared';

/**
 * MODULE EMPLOI — publication d'une annonce par un employeur (point 11, 27 octobre).
 *
 * TARIF ET DELAI SONT ANNONCES AVANT LE FORMULAIRE, pas apres. Un employeur qui decouvre
 * « 1 500 DA » une fois les huit champs remplis a le sentiment d'avoir ete mene ; l'annoncer
 * d'emblee est a la fois plus honnete et plus efficace — celui que le prix rebute s'arrete
 * tout de suite.
 *
 * CE QUI SE PASSE APRES L'ENVOI EST DIT AUSSI. L'annonce n'est pas publiee : elle attend que
 * le versement soit constate par un administrateur. Le taire laisserait l'employeur guetter
 * pendant des jours une annonce qui ne paraitra jamais parce qu'il n'a pas payé.
 *
 * Les couleurs sont celles de la maquette et sont FIGEES, comme le fond blanc de la feuille.
 */

const VERT = '#0B5B2C';
const OR = '#D4A017';
const FOND = '#FFFFFF';
const TEXTE = '#15201C';
const TEXTE_DOUX = '#5E6B64';
const PUCE = '#F3F4F6';
const ROUGE = '#C0392B';

/* CDI / CDD / Interim / Saisonnier (doc 196, 5.2). « Mission » quitte la SAISIE sans quitter
 * la base : des annonces le portent deja, et le serveur continue de l'accepter en lecture
 * comme en relecture. Le proposer encore n'aurait servi qu'a creer de nouvelles annonces dans
 * un vocabulaire que le client n'emploie plus. */
/** Les trois fonds de carte de la maquette du 29 octobre. */
const FONDS_FORMULE: Record<string, string> = {
  essentiel: '#F2F8F4',
  standard: '#FFF8E6',
  premium: '#FDF1F1',
};

const CONTRATS = ['cdi', 'cdd', 'interim', 'saisonnier'] as const;
const PAIEMENTS = ['baridimob', 'virement', 'email'] as const;

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Position de l'employeur : c'est d'elle que part le perimetre de 50 km. */
  position: { lat: number; lon: number } | null;
};

/* Pas de `onPublished` : une annonce qui vient d'etre envoyee est EN ATTENTE de paiement et
 * n'apparait donc dans aucune liste. Prevenir le parent ne lui donnerait rien a rafraichir. */
/**
 * Nombre maximal de photos par annonce.
 *
 * CINQ — POINT C DU CORRECTIF v2, ET C'ETAIT DEUX : << Ajout d'un carrousel de photos dans les
 * annonces d'emploi. Jusqu'a 5 photos par annonce. Photos optionnelles (annonce valide sans
 * photo). >> La limite de deux venait de sa propre demande du 10 novembre (<< une photo, deux
 * photos en option >>) ; il l'elargit, et le reste du bloc ne change pas d'un point.
 *
 * LE SERVEUR PORTE LA MEME LIMITE, et c'est lui qui compte vraiment : `photoIds` y est plafonne
 * a cinq (voir apps/api/src/routes/jobs.ts). Ce nombre-ci n'est que la politesse de l'interface
 * — il retire le bouton << ajouter >> quand il n'y a plus de place, plutot que de laisser
 * choisir une sixieme photo pour la refuser ensuite.
 */
const PHOTOS_MAX = 5;

export function PublishJobSheet({ visible, onClose, position }: Props) {
  const { t, i18n } = useTranslation();
  /* LES PRIX VIENNENT DU SERVEUR — point 10 du document de decembre 2026. */
  const { tarifs } = useTarifs();

  /**
   * LE PRIX AFFICHE, formule par formule.
   *
   * La formule standard suit les tarifs modifiables : c'est la seule en vente, et la seule dont
   * le document parle. Les deux autres gardent le prix de leur table — elles ne sont plus
   * proposees depuis le correctif v2, et leur montant ne figure dans aucun reglage.
   *
   * CE N'EST QU'UN AFFICHAGE. Le montant reellement du est calcule par le serveur a la
   * creation de l'annonce : cet ecran ne lui envoie aucun prix, et n'en a jamais envoye.
   */
  const prixAffiche = (f: FormuleEmploi, d: DureeEmploi): number | null =>
    f === 'standard' ? (d === 'semaine' ? tarifs.emploi_semaine : tarifs.emploi_mois) : prixEmploi(f, d);
  /* Le geocodeur rend ses libelles dans la langue de l'interface. */
  const lang = (i18n.language as Language) ?? 'fr';
  /* La barre systeme Android ne doit JAMAIS etre couverte : le client l'ecrit deux fois. */
  const insets = useSafeAreaInsets();

  const [secteur, setSecteur] = useState<string | null>(null);
  const [titre, setTitre] = useState('');
  const [entreprise, setEntreprise] = useState('');
  const [contrat, setContrat] = useState<(typeof CONTRATS)[number]>('cdi');
  /* LA FORMULE ET LA DUREE sont deux choix separes, et c'est ce que demande le document :
   * << semaine ou mois au choix >> vaut pour les TROIS formules. Les melanger en six boutons
   * ferait relire six prix pour en comparer deux. */
  /* << Garder uniquement STANDARD POPULAIRE >> — point C du correctif v2. La formule de depart
   * est la seule en vente ; `setFormule` reste, et redeviendra utile le jour ou la liste des
   * formules en vente en comptera plus d'une. */
  const [formule, setFormule] = useState<FormuleEmploi>(FORMULE_UNIQUE);
  const [duree, setDuree] = useState<DureeEmploi>('mois');
  const [salaire, setSalaire] = useState('');
  const [description, setDescription] = useState('');
  const [telephone, setTelephone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [viber, setViber] = useState('');
  const [email, setEmail] = useState('');
  /* L'ADRESSE DU LIEU DE TRAVAIL (demande du 10 novembre). La VILLE est le seul champ exige :
   * c'est elle qui permet de geocoder, les trois autres la precisent. */
  const [numero, setNumero] = useState('');
  const [rue, setRue] = useState('');
  const [ville, setVille] = useState('');
  const [codePostal, setCodePostal] = useState('');
  /* Jusqu'a DEUX photos, facultatives. Les URI locales restent locales jusqu'a l'envoi : on ne
   * televerse rien tant que l'employeur n'a pas valide, sinon un formulaire abandonne laisserait
   * des images orphelines sur le serveur. */
  const [photos, setPhotos] = useState<string[]>([]);
  const [paiement, setPaiement] = useState<(typeof PAIEMENTS)[number]>('baridimob');

  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoye, setEnvoye] = useState(false);

  /**
   * Choisit une photo dans la galerie ou la prend a l'instant.
   *
   * LA GALERIE D'ABORD, et c'est reflechi : une annonce d'emploi se redige rarement sur le
   * chantier. L'employeur a en general deja la photo de son local ou de son equipe dans son
   * telephone. L'appareil photo reste a portee pour qui est sur place.
   */
  const choisirPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setErreur(t('jobs.photoPermission'));
    const r = await ImagePicker.launchImageLibraryAsync({ quality: 0.7, exif: false });
    const uri = r.canceled ? null : r.assets[0]?.uri;
    if (uri) setPhotos((p) => [...p, uri].slice(0, PHOTOS_MAX));
  };

  const publier = async () => {
    if (!secteur) return setErreur(t('jobs.needSector'));
    if (titre.trim().length < 3) return setErreur(t('jobs.needTitle'));
    if (telephone.trim().length < 6) return setErreur(t('jobs.needPhone'));
    /* L'ADRESSE DE COURRIEL DEVIENT OBLIGATOIRE A LA SAISIE — decision du 11 decembre.
     *
     * POURQUOI ELLE L'EST DEVENUE. Le serveur previent l'employeur vingt-quatre heures avant
     * la fin de son annonce, pour qu'il puisse la renouveler ; une annonce sans adresse ne
     * peut PAS etre prevenue, et son auteur decouvre la disparition en cherchant son offre.
     *
     * ELLE RESTE FACULTATIVE DANS L'API ET EN BASE, et ce n'est pas une incoherence : c'est
     * exactement le traitement reserve a la ville le 10 novembre. Des centaines d'annonces
     * existent deja sans adresse ; les refuser cote serveur ferait echouer leur RELECTURE, et
     * exiger le champ dans l'API ferait echouer la publication depuis toute version
     * precedente de l'application — un employeur reste sur la v178 ne pourrait plus publier,
     * sans comprendre pourquoi. C'est donc le FORMULAIRE qui exige, et lui seul.
     *
     * LA VERIFICATION EST VOLONTAIREMENT SOMMAIRE : du texte, un @, un point apres. Une
     * expression plus savante refuse des adresses valides — et aucune expression ne dit si la
     * boite existe. Le seul juge est le courriel qui arrive. */
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      return setErreur(t('jobs.needEmail'));
    }
    if (ville.trim().length < 2) return setErreur(t('jobs.needCity'));
    if (!position) return setErreur(t('jobs.needPosition'));

    setErreur(null);
    setEnvoi(true);
    try {
      /**
       * LA POSITION VIENT DE L'ADRESSE, PLUS DU TELEPHONE — et c'est tout l'objet de la demande
       * du 10 novembre : << une adresse, numero, ville, code postal POUR VOIR LA DISTANCE DE
       * NAVIGATION >>.
       *
       * LE DEFAUT QUE CELA CORRIGE. L'annonce etait geolocalisee la ou se trouvait l'employeur
       * au moment ou il la redigeait. Un patron qui ecrit son annonce le soir chez lui plaçait
       * donc son offre a son domicile ; le chercheur lisait << a 2 km >> et roulait vers un
       * appartement. La distance etait exacte, mais elle ne menait pas au travail.
       *
       * LE REPLI SUR LE GPS EST VOLONTAIRE. Si le geocodeur ne trouve rien — nom de rue absent
       * d'OpenStreetMap, village mal orthographie, reseau coupe — on garde la position du
       * telephone plutot que de refuser l'annonce. Une annonce payee ne doit jamais etre perdue
       * parce qu'un service tiers n'a pas repondu, et une position approchee vaut mieux que pas
       * d'annonce du tout. L'adresse ecrite, elle, s'affiche dans les deux cas.
       */
      let lieu = { lat: position.lat, lon: position.lon };
      const adresse = requeteGeocodage({
        houseNumber: numero,
        street: rue,
        postcode: codePostal,
        city: ville,
      });
      try {
        const trouves = await fetchPhoton(adresse, { here: position, lang, limit: 1 });
        if (trouves[0]) lieu = { lat: trouves[0].lat, lon: trouves[0].lon };
      } catch {
        // Geocodeur muet : on garde la position du telephone. Voir la note ci-dessus.
      }

      /* LES PHOTOS PARTENT AVANT L'ANNONCE, parce que l'annonce a besoin de leurs identifiants.
       * Un envoi rate ne l'empeche pas : l'annonce vaut sans photo, la photo ne vaut rien sans
       * l'annonce. Sequentiel et non en parallele — deux envois simultanes sur une connexion
       * mobile algerienne se genent plus qu'ils ne s'aident. */
      const photoIds: string[] = [];
      for (const uri of photos) {
        try {
          const envoyee = await uploadPhoto(uri);
          photoIds.push(envoyee.id);
        } catch {
          // On continue : voir ci-dessus.
        }
      }

      await api('/jobs', {
        method: 'POST',
        body: {
          sector: secteur,
          title: titre.trim(),
          company: entreprise.trim() || undefined,
          contract: contrat,
          formule,
          duree,
          salary: salaire.trim() || undefined,
          description: description.trim() || undefined,
          phone: telephone.trim(),
          whatsapp: whatsapp.trim() || undefined,
          viber: viber.trim() || undefined,
          /* Plus de `|| undefined` : le formulaire vient de garantir qu'elle est la. */
          email: email.trim(),
          lat: lieu.lat,
          lon: lieu.lon,
          houseNumber: numero.trim() || undefined,
          street: rue.trim() || undefined,
          city: ville.trim(),
          postcode: codePostal.trim() || undefined,
          photoIds: photoIds.length > 0 ? photoIds : undefined,
          paymentMethod: paiement,
        },
      });
      setEnvoye(true);
    } catch (e) {
      setErreur(e instanceof ApiError ? e.message : t('errors.unknown'));
    } finally {
      setEnvoi(false);
    }
  };

  /**
   * Fermer remet le formulaire a zero APRES un envoi reussi, et seulement dans ce cas.
   *
   * La distinction compte. Apres un envoi, garder les champs ferait reapparaitre l'annonce
   * precedente a la prochaine ouverture, et un employeur qui en publie deux a la suite
   * republierait la premiere sans s'en apercevoir. Mais fermer SANS avoir envoye — par erreur,
   * ou pour verifier un numero — ne doit rien effacer : il vient de taper huit champs.
   */
  const fermer = () => {
    if (envoye) {
      setSecteur(null);
      setTitre('');
      setEntreprise('');
      setContrat('cdi');
      setFormule('essentiel');
      setDuree('mois');
      setSalaire('');
      setDescription('');
      setTelephone('');
      setWhatsapp('');
      setViber('');
      setEmail('');
      setPaiement('baridimob');
      setEnvoye(false);
    }
    setErreur(null);
    onClose();
  };

  return (
    /* PLEIN ECRAN, comme l'ecran des offres (doc 196 v2.0). Un formulaire de douze champs dans
     * une feuille plafonnee a 92 % perdait ses derniers champs sous le bord de l'ecran des que
     * le clavier s'ouvrait — et le bouton d'envoi avec eux. */
    <Modal visible={visible} animationType="slide" onRequestClose={fermer} statusBarTranslucent>
      <KeyboardAvoidingView
        style={styles.plein}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.contenu, { paddingTop: insets.top }]}>
          {/* Bandeau vert plein, comme l'ecran des offres : les deux appartiennent au meme
              module et doivent se reconnaitre comme tels. */}
          <View style={styles.bandeau}>
            <Pressable onPress={fermer} hitSlop={12} accessibilityRole="button">
              <Text style={styles.retour}>←</Text>
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.bandeauTitre}>{t('jobs.publishTitle')}</Text>
              <Text style={styles.bandeauSousTitre}>{t('jobs.employerSub')}</Text>
            </View>
          </View>

          {envoye ? (
            /* CE QUI RESTE A FAIRE, et rien d'autre. Apres l'envoi, l'employeur n'a plus qu'une
               question : quand mon annonce paraitra-t-elle ? On y repond sans le renvoyer vers
               un formulaire qu'il vient de remplir. */
            <View style={styles.confirme}>
              <Text style={styles.confirmeEmoji}>📨</Text>
              <Text style={styles.confirmeTitre}>{t('jobs.sentTitle')}</Text>
              {/* LE PRIX CITE EST CELUI DE SA FORMULE. Un message fige a 1 500 DA promettait
                  le tarif Essentiel a un employeur qui vient de choisir Premium a 5 000 — et
                  ce genre d'ecart ne se decouvre qu'au moment de payer. */}
              <Text style={styles.confirmeTexte}>
                {t('jobs.sentBody', {
                  prix: prixAffiche(formule, duree) ?? '—',
                  jours: joursEmploi(duree) ?? '—',
                })}
              </Text>
              <Pressable onPress={fermer} style={styles.valider}>
                <Text style={styles.validerTexte}>{t('jobs.close')}</Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.defilant}>
              {/* LE PRIX D'ABORD. Voir la note en tete de fichier. */}
              {/* LA CARTE DU TARIF, en or, avant tout le reste — maquette du client. Le montant
                  est a droite et en grand : c'est ce qu'on cherche des qu'on ouvre cet ecran. */}
              {/* LABEL EN TEXTE SIMPLE, pas en bande verte — c'est la maquette du 29 octobre.
                  Les bandes vertes decoupaient bien un formulaire de douze champs, mais elles
                  donnaient a « Tarif » le meme poids qu'a « Coordonnees », alors que le tarif
                  est la seule chose qu'on regarde en arrivant. Un simple intitule laisse les
                  trois cartes porter le regard. */}
              <Text style={styles.intituleSection}>{t('jobs.priceLabel')}</Text>

              {/* SEMAINE OU MOIS, au-dessus des formules et non dans chacune d'elles. Le
                  document dit << semaine ou mois au choix >> pour les TROIS : le demander une
                  fois evite de relire six prix pour en comparer deux, et le montant affiche
                  dans chaque carte suit immediatement ce choix. */}
              {/* LA MAQUETTE NE MONTRE AUCUN SELECTEUR DE DUREE : chaque carte y affiche les
                  deux prix separes par « ou ». Il en faut pourtant un, sans quoi l'application
                  ne peut pas savoir quel montant attendre — et l'administrateur non plus au
                  moment d'activer. Il est donc garde, mais ramene a deux petites pastilles
                  discretes, sous l'intitule qui parle deja de duree. */}
              <View style={styles.durees}>
                {DUREES.map((d) => {
                  const actif = duree === d;
                  return (
                    <Pressable
                      key={d}
                      onPress={() => setDuree(d)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: actif }}
                      style={[
                        styles.duree,
                        actif ? { backgroundColor: VERT, borderColor: VERT } : { borderColor: PUCE },
                      ]}
                    >
                      <Text style={[styles.dureeTexte, { color: actif ? '#FFFFFF' : TEXTE }]}>
                        {t(`jobs.duration.${d}`)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* LES FORMULES EN VENTE, en cartes — une seule depuis le point C du correctif
                  v2 (<< supprimer les 2 autres formules de l'UI >>). Le prix de la duree choisie
                  est en grand a droite ; l'autre est rappele en petit, parce qu'on compare
                  toujours les deux avant de se decider — et c'est maintenant la SEULE
                  comparaison qui reste a faire, ce qui est tout l'objet du point C.
                  Rien ici ne suppose qu'il y en ait une ou trois : la boucle lit la liste. */}
              {FORMULES_EN_VENTE.map((f) => {
                const actif = formule === f;
                const autre = duree === 'mois' ? 'semaine' : 'mois';
                return (
                  <Pressable
                    key={f}
                    onPress={() => setFormule(f)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: actif }}
                    style={[
                      styles.formule,
                      {
                        borderColor: actif ? OR : PUCE,
                        /* Les trois fonds de la maquette : vert tres pale pour Essentiel, or
                           pale pour Standard, rose pour Premium. Ils rangent les formules
                           avant qu'on ait lu un seul prix. */
                        backgroundColor: FONDS_FORMULE[f],
                      },
                    ]}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.formuleTitreLigne}>
                        <Text style={styles.formuleNom}>{t(`jobs.formula.${f}`)}</Text>
                        {/* Le badge POPULAIRE se pose TOUT SEUL sur Standard : c'est une regle
                            du document, pas un choix d'ecran. */}
                        {f === 'standard' ? (
                          <View style={styles.badgePopulaire}>
                            <Text style={styles.badgeTexte}>{t('jobs.popular')}</Text>
                          </View>
                        ) : null}
                        {FORMULES_EMPLOI[f].prioritaire ? (
                          <View style={styles.badgePrioritaire}>
                            <Text style={styles.badgeTexte}>{t('jobs.priority')}</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.formuleDetail}>{t(`jobs.formulaDetail.${f}`)}</Text>
                      <Text style={styles.formuleAutre}>
                        {t('jobs.orPrice', {
                          prix: prixAffiche(f, autre) ?? '—',
                          duree: t(`jobs.durationShort.${autre}`),
                        })}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.tarifMontant}>{prixAffiche(f, duree) ?? '—'} DA</Text>
                      <Text style={styles.tarifUnite}>{t(`jobs.durationShort.${duree}`)}</Text>
                    </View>

                    {/* LA PASTILLE RADIO NE S'AFFICHE QUE S'IL Y A UN CHOIX A FAIRE.
                        Elle disait ce que la bordure or disait mal : qu'on CHOISIT une formule
                        parmi plusieurs. Devant une offre unique, elle dirait le contraire de la
                        verite — une case a cocher deja cochee, qui laisse chercher les autres. */}
                    {FORMULES_EN_VENTE.length > 1 ? (
                      <View style={[styles.radio, actif ? styles.radioActif : null]}>
                        {actif ? <View style={styles.radioPoint} /> : null}
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}

              <Text style={styles.intituleSection}>{t('jobs.sectorLabel')}</Text>
              {/* GRILLE VISUELLE, comme la maquette : on choisit un secteur en le reconnaissant,
                  pas en lisant une liste deroulante. */}
              {/* DES CHIPS QUI S'ENROULENT, et non une grille de tuiles — c'est la maquette.
                  La grille donnait a chaque secteur une tuile de la taille d'un bouton, soit
                  quatre rangees pour douze secteurs : le formulaire commencait sous la ligne
                  de flottaison. Les chips tiennent en trois lignes et se lisent comme ce
                  qu'ils sont, une liste de choix. */}
              <View style={styles.chipsSecteurs}>
                {SECTEURS_EMPLOI.map((s) => {
                  const actif = secteur === s.cle;
                  return (
                    <Pressable
                      key={s.cle}
                      onPress={() => setSecteur(s.cle)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: actif }}
                      style={[styles.chipSecteur, actif ? styles.chipSecteurActif : null]}
                    >
                      <Text
                        style={[styles.chipSecteurTexte, actif ? styles.chipSecteurTexteActif : null]}
                        numberOfLines={1}
                      >
                        {t(`jobs.sector.${s.cle}`)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.intituleSection}>{t('jobs.detailsSection')}</Text>
              <Champ
                label={t('jobs.jobTitle')}
                valeur={titre}
                onChange={setTitre}
                indice={t('jobs.jobTitleHint')}
                obligatoire
              />
              <Champ label={t('jobs.company')} valeur={entreprise} onChange={setEntreprise} />

              <Text style={styles.intituleSection}>{t('jobs.contractLabel')}</Text>
              <View style={styles.rangee}>
                {CONTRATS.map((c) => (
                  <Pressable
                    key={c}
                    onPress={() => setContrat(c)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: contrat === c }}
                    style={[styles.option, contrat === c ? styles.optionActive : null]}
                  >
                    <Text style={[styles.optionTexte, contrat === c ? styles.optionTexteActif : null]}>
                      {t(`jobs.contract.${c}`)}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Champ label={t('jobs.salary')} valeur={salaire} onChange={setSalaire} indice={t('jobs.salaryHint')} />
              <Champ label={t('jobs.description')} valeur={description} onChange={setDescription} lignes={4} />

              {/* L'ADRESSE DU LIEU DE TRAVAIL. Elle est placee APRES les details du poste et
                  AVANT les contacts : c'est l'ordre dans lequel on redige une annonce — ce
                  qu'on propose, ou, puis comment joindre. */}
              <Text style={styles.intituleSection}>{t('jobs.addressSection')}</Text>
              <View style={styles.ligneAdresse}>
                <View style={styles.champNumero}>
                  <Champ
                    label={t('jobs.houseNumber')}
                    valeur={numero}
                    onChange={setNumero}
                    indice={t('jobs.houseNumberHint')}
                  />
                </View>
                <View style={styles.champRue}>
                  <Champ label={t('jobs.street')} valeur={rue} onChange={setRue} />
                </View>
              </View>
              <View style={styles.ligneAdresse}>
                <View style={styles.champNumero}>
                  <Champ
                    label={t('jobs.postcode')}
                    valeur={codePostal}
                    onChange={setCodePostal}
                    clavier="phone-pad"
                  />
                </View>
                <View style={styles.champRue}>
                  <Champ label={t('jobs.city')} valeur={ville} onChange={setVille} />
                </View>
              </View>
              <Text style={styles.noteAdresse}>{t('jobs.addressHint')}</Text>

              {/* LES PHOTOS, jusqu'a deux et facultatives. Le module est PAYANT : refuser une
                  annonce parce que l'employeur n'a pas de photo sous la main, ce serait refuser
                  son argent et son offre. */}
              <Text style={styles.intituleSection}>{t('jobs.photosSection')}</Text>
              <View style={styles.ligneAdresse}>
                {photos.map((uri) => (
                  <Pressable
                    key={uri}
                    onPress={() => setPhotos((p) => p.filter((u) => u !== uri))}
                    accessibilityRole="button"
                    accessibilityLabel={t('jobs.photoRemove')}
                    style={styles.vignette}
                  >
                    <Image source={{ uri }} style={styles.vignetteImage} />
                    <View style={styles.vignetteCroix}>
                      <Text style={styles.vignetteCroixTexte}>✕</Text>
                    </View>
                  </Pressable>
                ))}
                {photos.length < PHOTOS_MAX ? (
                  <Pressable
                    onPress={() => void choisirPhoto()}
                    accessibilityRole="button"
                    style={styles.ajoutPhoto}
                  >
                    <Text style={styles.ajoutPhotoPlus}>＋</Text>
                    <Text style={styles.ajoutPhotoTexte}>{t('jobs.photoAdd')}</Text>
                  </Pressable>
                ) : null}
              </View>
              <Text style={styles.noteAdresse}>
                {t('jobs.photosHint', { max: PHOTOS_MAX })}
              </Text>

              <Text style={styles.intituleSection}>{t('jobs.contactSection')}</Text>
              <Champ
                label={t('jobs.phone')}
                valeur={telephone}
                onChange={setTelephone}
                indice="0550 000 000"
                clavier="phone-pad"
                obligatoire
              />
              <Champ label="WhatsApp" valeur={whatsapp} onChange={setWhatsapp} clavier="phone-pad" />
              <Champ label="Viber" valeur={viber} onChange={setViber} clavier="phone-pad" />
              <Champ
                label="Email"
                valeur={email}
                onChange={setEmail}
                /* L'INDICE EST SANS LANGUE, et c'est pour cela qu'il n'est pas traduit : une
                 * adresse s'ecrit de la meme facon dans les cinq langues de l'application. */
                indice="nom@exemple.com"
                clavier="email-address"
                obligatoire
              />

              <Text style={styles.intituleSection}>{t('jobs.paymentSection')}</Text>
              <View style={styles.colonne}>
                {PAIEMENTS.map((p) => (
                  <Pressable
                    key={p}
                    onPress={() => setPaiement(p)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: paiement === p }}
                    style={[styles.paiement, paiement === p ? styles.paiementActif : null]}
                  >
                    <Text style={[styles.paiementTitre, paiement === p ? { color: VERT } : null]}>
                      {t(`jobs.payment.${p}`)}
                    </Text>
                    <Text style={styles.paiementDetail}>{t(`jobs.paymentHint.${p}`)}</Text>
                  </Pressable>
                ))}
              </View>

              {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}

              <Pressable
                onPress={() => void publier()}
                disabled={envoi}
                accessibilityRole="button"
                style={({ pressed }) => [styles.valider, { opacity: pressed || envoi ? 0.8 : 1 }]}
              >
                {envoi ? (
                  <ActivityIndicator color="#2A1F00" />
                ) : (
                  <Text style={styles.validerTexte}>{t('jobs.send')}</Text>
                )}
              </Pressable>
              <View style={{ height: spacing.xl + insets.bottom }} />
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * Bande de section verte — maquette du client.
 *
 * Un formulaire de douze champs se lit mal d'un trait. Les bandes le decoupent en quatre temps
 * — le secteur, l'offre, les contacts, le paiement — et chacun se remplit sans avoir a tenir
 * les autres en tete. C'est aussi ce qui permet de savoir ou l'on en est en faisant defiler.
 */
function Bande({ titre }: { titre: string }) {
  return (
    <View style={styles.bande}>
      <Text style={styles.bandeTexte}>{titre.toUpperCase()}</Text>
    </View>
  );
}

function Champ({
  label,
  valeur,
  onChange,
  indice,
  lignes = 1,
  clavier,
  obligatoire = false,
}: {
  label: string;
  valeur: string;
  onChange: (v: string) => void;
  indice?: string;
  lignes?: number;
  clavier?: 'phone-pad' | 'email-address';
  obligatoire?: boolean;
}) {
  return (
    <View style={{ marginTop: spacing.md }}>
      <Text style={styles.label}>
        {label}
        {obligatoire ? <Text style={{ color: ROUGE }}> *</Text> : null}
      </Text>
      <TextInput
        value={valeur}
        onChangeText={onChange}
        placeholder={indice}
        placeholderTextColor={TEXTE_DOUX}
        keyboardType={clavier}
        multiline={lignes > 1}
        numberOfLines={lignes}
        style={[styles.saisie, lignes > 1 ? { height: 22 * lignes, textAlignVertical: 'top' } : null]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1, backgroundColor: FOND },
  contenu: { flex: 1, backgroundColor: FOND },
  bandeau: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: VERT,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  retour: { color: '#FFFFFF', fontSize: 22, fontWeight: '800' as const },
  bandeauTitre: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' as const },
  bandeauSousTitre: { color: 'rgba(255,255,255,0.78)', fontSize: 12, marginTop: 1 },
  defilant: { flexShrink: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md },

  /* L'intitule de section : gras, sombre, suivi de deux-points — la maquette n'a plus de
   * bandes vertes. */
  chipsSecteurs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chipSecteur: {
    borderWidth: 1.5,
    borderColor: PUCE,
    backgroundColor: FOND,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipSecteurActif: { backgroundColor: VERT, borderColor: VERT },
  chipSecteurTexte: { color: TEXTE_DOUX, fontSize: 12.5, fontWeight: '700' as const },
  chipSecteurTexteActif: { color: '#FFFFFF' },

  intituleSection: { color: TEXTE, fontSize: 14.5, fontWeight: '800' as const, marginTop: spacing.md, marginBottom: spacing.sm },

  durees: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  duree: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  dureeTexte: { fontSize: 14, fontWeight: '800' as const },

  formule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1.5,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: PUCE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActif: { borderColor: OR },
  radioPoint: { width: 10, height: 10, borderRadius: 5, backgroundColor: OR },

  formuleTitreLigne: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  formuleNom: { color: TEXTE, fontSize: 15, fontWeight: '800' as const },
  formuleDetail: { color: TEXTE_DOUX, fontSize: 12, marginTop: 2 },
  formuleAutre: { color: TEXTE_DOUX, fontSize: 11, marginTop: 2, fontStyle: 'italic' },
  badgePopulaire: { backgroundColor: OR, borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 2 },
  badgePrioritaire: { backgroundColor: VERT, borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 2 },
  badgeTexte: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' as const },

  tarif: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: `${OR}1F`,
    borderWidth: 1.5,
    borderColor: OR,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  tarifLibelle: { color: '#8A6A10', fontSize: 13.5, fontWeight: '800' as const },
  tarifMontant: { color: '#8A6A10', fontSize: 22, fontWeight: '800' as const },
  tarifUnite: { color: '#8A6A10', fontSize: 11, fontWeight: '700' as const },
  tarifDetail: { color: TEXTE_DOUX, fontSize: 12, marginTop: 2 },

  bande: {
    backgroundColor: VERT,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    marginTop: spacing.lg,
  },
  bandeTexte: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' as const, letterSpacing: 0.6 },
  label: { color: TEXTE_DOUX, fontSize: 12, fontWeight: '700' as const, marginTop: spacing.md, marginBottom: 4 },
  saisie: {
    borderWidth: 1,
    borderColor: PUCE,
    backgroundColor: PUCE,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: TEXTE,
    fontSize: 14,
  },

  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  caseSecteur: {
    width: '30%',
    borderWidth: 1.5,
    borderColor: PUCE,
    backgroundColor: PUCE,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    gap: 4,
  },
  caseSecteurActive: { borderColor: VERT, backgroundColor: '#EAF3EE' },
  caseEmoji: { fontSize: 22 },
  caseTexte: { color: TEXTE_DOUX, fontSize: 11, fontWeight: '700' as const },
  caseTexteActif: { color: VERT },

  rangee: { flexDirection: 'row', gap: spacing.sm },
  colonne: { gap: spacing.sm, marginTop: spacing.sm },
  ligneAdresse: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' },
  /* Le numero et le code postal sont courts ; la rue et la ville ont besoin de place. Un tiers
   * contre deux tiers evite que << Boulevard Colonel Amirouche >> se coupe en trois lignes. */
  champNumero: { flex: 1 },
  champRue: { flex: 2 },
  noteAdresse: { color: TEXTE_DOUX, fontSize: 11.5, marginTop: 4, lineHeight: 15 },
  vignette: { width: 76, height: 76, borderRadius: radius.md, overflow: 'hidden' },
  vignetteImage: { width: '100%', height: '100%' },
  vignetteCroix: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(21,32,28,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vignetteCroixTexte: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' as const },
  ajoutPhoto: {
    width: 76,
    height: 76,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: OR,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  ajoutPhotoPlus: { color: OR, fontSize: 20, fontWeight: '800' as const },
  ajoutPhotoTexte: { color: TEXTE_DOUX, fontSize: 10.5, fontWeight: '700' as const },
  option: { flex: 1, borderWidth: 1.5, borderColor: PUCE, backgroundColor: PUCE, borderRadius: radius.md, paddingVertical: spacing.sm, alignItems: 'center' },
  optionActive: { borderColor: VERT, backgroundColor: '#EAF3EE' },
  optionTexte: { color: TEXTE_DOUX, fontSize: 13, fontWeight: '800' as const },
  optionTexteActif: { color: VERT },

  paiement: { borderWidth: 1.5, borderColor: PUCE, backgroundColor: PUCE, borderRadius: radius.md, padding: spacing.md },
  paiementActif: { borderColor: VERT, backgroundColor: '#EAF3EE' },
  paiementTitre: { color: TEXTE, fontSize: 14, fontWeight: '800' as const },
  paiementDetail: { color: TEXTE_DOUX, fontSize: 12, marginTop: 2 },

  erreur: { color: ROUGE, fontSize: 13, marginTop: spacing.md, textAlign: 'center' },

  /* LE BOUTON D'ENVOI EST OR, pas vert — maquette du client. Ce n'est pas une coquetterie :
   * l'or est, dans tout le module, la couleur de ce qui concerne l'employeur et l'argent, le
   * vert celle de ce qui concerne le conducteur. Un bouton vert ici brouillerait cette
   * distinction au moment ou elle compte le plus. */
  valider: {
    backgroundColor: OR,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.lg,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  validerTexte: { color: '#2A1F00', fontSize: 15, fontWeight: '800' as const },

  confirme: { alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.sm },
  confirmeEmoji: { fontSize: 44 },
  confirmeTitre: { color: TEXTE, fontSize: 18, fontWeight: '800' as const },
  confirmeTexte: { color: TEXTE_DOUX, fontSize: 13, lineHeight: 18, textAlign: 'center' },
});
