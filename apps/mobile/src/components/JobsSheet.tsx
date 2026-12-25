import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../api/client';
import { dateDepuisServeur, formatDistance, type DureeEmploi, type FormuleEmploi } from '../shared';
import { adresseLisible } from '../jobs/adresse';
import { cleNombre } from '../jobs/accord';
import { BadgeVip } from './BadgeVip';
import { CartesEmploiVip } from './CartesEmploiVip';
import { CurseurRayon, RAYON_MIN_KM } from './CurseurRayon';
import { CarouselPhotos } from './vip/CarouselPhotos';
import { radius, spacing } from '../theme';

/**
 * MODULE EMPLOI — les offres autour de moi (point 11 du client, 27 octobre).
 *
 * Les couleurs et la forme viennent de la maquette validee : feuille blanche a angles de
 * 28 points, vert WIN pour ce qui agit, or pour la publication. Elles sont FIGEES et ne
 * suivent pas le theme de l'application — c'est la regle posee le 26 octobre apres un ecran
 * devenu illisible en mode nuit : la couleur d'un texte suit le fond SUR LEQUEL IL EST POSE.
 *
 * POURQUOI LES QUATRE CONTACTS SONT DES BOUTONS SEPARES, et non un seul numero a recopier.
 * Un chercheur d'emploi algerien n'appelle pas toujours : il ecrit sur WhatsApp, parfois sur
 * Viber, et garde le telephone pour la fin. Lui donner les quatre d'un geste, c'est la
 * difference entre une annonce qu'on contacte et une annonce qu'on regarde.
 */

const VERT = '#0B5B2C';
/* LES COULEURS DE LA MAQUETTE DU 29 OCTOBRE. Celles des canaux de contact sont celles qu'on
 * leur connait ailleurs — le vert de WhatsApp, le violet de Viber : elles se reconnaissent sans
 * lire l'etiquette, et c'est tout leur interet sur un bouton de trente points de large. */
const VERT_WHATSAPP = '#25D366';
const VIOLET_VIBER = '#7360F2';
const ROUGE_MAIL = '#C0392B';
/** Le bleu marine du bouton « Naviguer » : le seul bouton qui fait quitter la liste. */
const BLEU_MARINE = '#1E3A5F';
const OR = '#D4A017';
const FOND = '#FFFFFF';
const TEXTE = '#15201C';
const TEXTE_DOUX = '#5E6B64';
const PUCE = '#F3F4F6';

/**
 * LE CAROUSEL DE PHOTOS DES ANNONCES — point C du correctif v2.
 *
 * HAUTEUR : 140 POINTS, CONTRE 175 SUR LA FICHE VIP. Une carte d'annonce est un element de
 * liste : elle porte deja un titre, un employeur, un secteur, une adresse, une distance et
 * quatre boutons de contact. A 175 points, la photo pousserait tout le reste hors de l'ecran et
 * l'on ne verrait plus qu'une annonce a la fois. A 140, elle montre le local sans prendre la
 * place de ce qu'on cherche. Les vignettes du 10 novembre faisaient 96 points, mais elles
 * etaient deux cote a cote : une image pleine largeur a besoin de plus de hauteur pour ne pas
 * etre une meurtriere.
 *
 * LES COULEURS SONT CELLES DE LA MAQUETTE, PAS CELLES DU THEME, comme tout le reste de cette
 * feuille (voir l'en-tete du fichier) : le fond d'attente est le gris des puces, le tourniquet
 * est au vert WIN, et la miniature courante est cernee de l'or de la publication.
 */
const PHOTOS_HAUTEUR = 140;
const PHOTOS_COULEURS = { surfaceAlt: PUCE, accent: VERT, gold: OR };

/** Les sept secteurs, dans l'ordre de la maquette, avec le pictogramme de chacun. */
/**
 * LES DOUZE SECTEURS DU CLIENT (doc 196 v2.0, 29 octobre).
 *
 * Sa liste compte treize lignes, mais la premiere est « Tous » : c'est le filtre par defaut de
 * l'ecran, pas un secteur. Douze, donc, et l'ordre est celui de sa maquette — c'est celui dans
 * lequel les chips defilent.
 *
 * « Bureaux » disparait : il n'existe pas dans sa liste, et aucun des douze ne le recouvre
 * exactement. Les annonces deja deposees basculent vers « Services » (migration 0008).
 */
export const SECTEURS_EMPLOI = [
  { cle: 'btp', emoji: '🔧' },
  { cle: 'commerce', emoji: '🛒' },
  { cle: 'transport', emoji: '🚚' },
  { cle: 'restauration', emoji: '🍽' },
  { cle: 'agriculture', emoji: '🌾' },
  { cle: 'sante', emoji: '⚕️' },
  { cle: 'informatique', emoji: '💻' },
  { cle: 'industrie', emoji: '🏭' },
  { cle: 'securite', emoji: '🛡' },
  { cle: 'artisanat', emoji: '🪚' },
  { cle: 'education', emoji: '📚' },
  { cle: 'services', emoji: '🏠' },
] as const;

/** Une annonce vue par son auteur : il n'a besoin que de son titre et de son etat. */
export type MyJobOffer = {
  id: string;
  sector: string;
  title: string;
  status: 'pending' | 'active' | 'rejected';
  formule: FormuleEmploi;
  duree: DureeEmploi;
  createdAt: string;
  expiresAt: string | null;
};

export type JobOffer = {
  id: string;
  sector: string;
  title: string;
  company: string | null;
  contract: 'cdi' | 'cdd' | 'interim' | 'saisonnier' | 'mission';
  /** Formule achetee par l'employeur : elle decide du badge et du rang dans la liste. */
  formule: FormuleEmploi;
  salary: string | null;
  description: string | null;
  phone: string;
  whatsapp: string | null;
  viber: string | null;
  email: string | null;
  wilaya: string | null;
  /* L'ADRESSE DU LIEU DE TRAVAIL (10 novembre). C'est elle qui a ete geocodee pour fixer la
   * position de l'annonce : la distance affichee mene donc au travail, et non au domicile de
   * l'employeur comme c'etait le cas jusqu'ici. */
  houseNumber?: string | null;
  street?: string | null;
  city?: string | null;
  postcode?: string | null;
  /**
   * Jusqu'a cinq photos, dans l'ordre choisi par l'employeur (point C du correctif v2).
   *
   * FACULTATIF DANS LE TYPE, ET CE N'EST PAS UN OUBLI. Le serveur a jour rend toujours un
   * tableau, vide au besoin. Mais l'application s'installe souvent AVANT que le serveur soit
   * deploye — c'est l'ordre habituel ici, l'APK arrive par le telephone et le serveur se met a
   * jour ensuite. Une ancienne API ne connait pas ce champ, et `offre.photos.length` ferait
   * alors planter la liste entiere des annonces.
   */
  photos?: { url: string; thumbUrl: string }[] | null;
  lat: number;
  lon: number;
  distanceM: number;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  position: { lat: number; lon: number } | null;
  /** Lance la navigation WIN vers une offre. */
  onNavigate: (offre: JobOffer) => void;
  onPublish: () => void;
  /**
   * Ouvre la presentation WIN VIP — carte doree de l'ecran 2, document de decembre 2026.
   *
   * Facultative : tant qu'elle n'est pas fournie, l'ecran est exactement celui d'avant. C'est ce
   * qui permet d'ajouter la bande des deux cartes sans qu'aucun appelant existant ne change.
   */
  onVip?: () => void;
};

const tel = (n: string) => void Linking.openURL(`tel:${n.replace(/\s+/g, '')}`);
const whatsapp = (n: string) => void Linking.openURL(`https://wa.me/${n.replace(/[^0-9]/g, '')}`);
/* Viber attend le numero au format international, sans le signe plus : `viber://chat?number=`
 * ignore silencieusement un numero mal forme, sans erreur ni message. */
const viber = (n: string) => void Linking.openURL(`viber://chat?number=${n.replace(/[^0-9]/g, '')}`);
const mail = (a: string) => void Linking.openURL(`mailto:${a}`);

export function JobsSheet({ visible, onClose, position, onNavigate, onPublish, onVip }: Props) {
  const { t, i18n } = useTranslation();
  /* L'ACCORD NE PASSE PLUS PAR LE MOTEUR DE PLURIEL — voir src/jobs/accord.ts. Sur le telephone
   * du client il rendait « 0 offres trouvees » alors que les deux formes existent dans les cinq
   * fichiers de langue et que la regle francaise range zero avec le singulier : les tables de
   * pluriel manquent au moteur du telephone, et tout retombe alors sur la regle anglaise. La
   * clef est donc choisie ici, et `count` reste passe pour l'interpolation du nombre. */
  const accord = (cle: string, n: number) => t(cleNombre(cle, i18n.language, n), { count: n });
  const insets = useSafeAreaInsets();
  const [secteur, setSecteur] = useState<string | null>(null);
  /* « Mes annonces » n'est pas un filtre de plus : c'est la seule facon pour un employeur de
   * savoir ou en est ce qu'il a paye. Sans cet ecran, l'ecran de confirmation lui promettait
   * un endroit qui n'existait pas. */
  const [mesAnnonces, setMesAnnonces] = useState(false);

  /* LE RAYON DE RECHERCHE DU CHERCHEUR — point E.3 du 18 novembre.
   *
   * DEUX ETATS ET NON UN, et c'est ce qui rend le curseur agreable. `rayonAffiche` suit le
   * doigt et ne sert qu'au libelle ; `rayonCherche` ne change qu'au relachement et declenche
   * la requete. Avec un seul etat, glisser d'un bout a l'autre lancerait une trentaine
   * d'appels reseau dont un seul compte — et la liste clignoterait sous le doigt.
   *
   * CINQUANTE PAR DEFAUT : la valeur du document, et exactement le rayon fixe d'avant. Un
   * chercheur qui ne touche a rien voit donc ce qu'il voyait hier. */
  const [rayonAffiche, setRayonAffiche] = useState(50);
  const [rayonCherche, setRayonCherche] = useState(50);

  const query = useQuery({
    queryKey: ['jobs', position?.lat, position?.lon, secteur, rayonCherche],
    enabled: visible && !mesAnnonces && position != null,
    queryFn: () =>
      api<{ items: JobOffer[]; radiusM: number }>(
        `/jobs?lat=${position!.lat}&lon=${position!.lon}&radiusKm=${rayonCherche}` +
          (secteur ? `&sector=${secteur}` : ''),
      ),
  });

  const miennes = useQuery({
    queryKey: ['jobs', 'mine'],
    enabled: visible && mesAnnonces,
    queryFn: () => api<{ items: MyJobOffer[] }>('/jobs/mine'),
  });

  const offres = useMemo(() => query.data?.items ?? [], [query.data]);

  return (
    /* PLEIN ECRAN, ET C'EST LE POINT BLOQUANT DU CLIENT (doc 196 v2.0, 29 octobre).
     *
     * C'etait une feuille basse plafonnee a 88 % : le bas de la liste passait sous le bord de
     * l'ecran et les dernieres annonces devenaient inatteignables. Le client le decrit comme
     * << le probleme principal a corriger en priorite >>, et il a raison — une liste qu'on ne
     * peut pas finir de lire n'est pas une liste.
     *
     * `transparent` est retire : un Modal opaque occupe tout l'ecran, sans voile ni fond de
     * carte derriere. Le retour se fait par la fleche du bandeau et par le bouton Retour
     * d'Android (`onRequestClose`), comme sur l'ecran d'enregistrement GPS auquel le client
     * demande de se referer. */
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.plein}>
        <View style={[styles.contenu, { paddingTop: insets.top }]}>
          {/* BANDEAU VERT PLEIN, comme la maquette : l'emploi a son propre en-tete, et c'est ce
              qui le fait lire comme un module a part plutot que comme une feuille de plus. */}
          <View style={styles.bandeau}>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
              <Text style={styles.retour}>←</Text>
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              {/* LE TITRE DE LA PAGE EST CELUI DU BOUTON QUI L'OUVRE — demande du 25 decembre,
                  capture a l'appui : << par le meme de titre de module, celui-ci >>.
                  
                  LES TROIS MORCEAUX SONT CEUX DU BOUTON D'ACCUEIL, dans le meme ordre et avec
                  les memes clefs : la mallette, le nom du module, la conjonction doree, la
                  pastille. Rien n'est recopie — `jobs.shortTitle`, `jobs.vipEt` et `BadgeVip`
                  existent depuis le bouton, et c'est ce qui garantit que les deux resteront
                  pareils. Une pastille redessinee ici aurait diverge de l'autre au premier
                  changement de teinte, sans que personne ne s'en apercoive : les deux ecrans
                  ne se regardent jamais cote a cote.

                  LA CONJONCTION EST TRADUITE : « و » en arabe et en derja. Le titre precedent,
                  « Emploi & VIP », la portait deja dans ces deux langues — on ne la perd pas en
                  passant a une composition.

                  SUR UNE SEULE LIGNE, ET C'EST LE MOT QUI CEDE. Le bandeau tient la fleche, ce
                  titre et le bouton « Deposer une annonce » : s'il faut rogner, c'est le nom du
                  module qui se tronque, jamais la pastille, qui ne veut plus rien dire amputee. */}
              <View style={styles.bandeauTitreLigne}>
                <Text style={styles.bandeauEmoji}>💼</Text>
                <Text style={styles.bandeauTitre} numberOfLines={1}>
                  {t('jobs.shortTitle')}
                </Text>
                <Text style={styles.bandeauEt}>{t('jobs.vipEt')}</Text>
                <BadgeVip taille={11} />
              </View>
              <Text style={styles.bandeauSousTitre}>{t('jobs.headerSub')}</Text>
            </View>
            {/* L'ACCES EMPLOYEUR DIT CE QU'IL FAIT — demande du 21 novembre.
             *
             * C'etait le carre or de la maquette, avec un « ✚ » dedans. Un plus dans un bandeau
             * ne dit pas ce qu'il ajoute : sur cet ecran, il pouvait aussi bien vouloir dire
             * « ajouter un filtre » ou « agrandir le rayon ». Le client demande le mot a la
             * place du signe.
             *
             * SUR DEUX LIGNES, ET C'EST LA LARGEUR QUI LE DECIDE. En une ligne, « Deposer une
             * annonce » prendrait environ 130 points et mangerait la place du titre, qui en
             * demande 143 pour « Emploi - WIN DZ » et 162 pour sa seconde ligne. Replie, le
             * bouton tient dans 88 et laisse les deux lignes du titre entieres. */}
            <Pressable
              onPress={onPublish}
              accessibilityRole="button"
              accessibilityLabel={t('jobs.post')}
              style={styles.boutonOr}
            >
              <Text style={styles.boutonOrTexte}>{t('jobs.post')}</Text>
            </Pressable>
          </View>

          {/* LES DEUX CARTES — ecran 2 du document « Emploi et VIP », decembre 2026. Elles ne
              s'affichent pas dans « Mes annonces » : on y relit ce qu'on a publie, et la carte
              doree y proposerait un parcours que l'on n'est pas venu chercher. */}
          {!mesAnnonces && onVip ? <CartesEmploiVip onVip={onVip} /> : null}

          {/* SOUS-BANDEAU : le rayon a gauche, le nombre d'offres a droite. Il repond avant
              qu'on demande aux deux questions qu'on se pose en ouvrant : jusqu'ou cherche-t-on,
              et y a-t-il quelque chose. */}
          <View style={styles.sousBandeau}>
            {/* « Localisation active » avec sa puce or, comme la maquette : le chercheur veut
                d'abord savoir que l'application sait OU il est. Le rayon, lui, est rappele
                dans le message qui s'affiche quand la liste est vide. */}
            {/* JAMAIS DEUX LIGNES, NI D'UN COTE NI DE L'AUTRE.

                C'est ce repli qui a fait renvoyer cette barre le 23 decembre : sur une maquette
                etroite, « Localisation active » et le nombre d'offres passaient chacun sur deux
                lignes. A quatorze points sur un telephone ordinaire ils tiennent cote a cote
                largement — mais « 12 offres trouvees », ou une police systeme agrandie, y
                arriveraient. `numberOfLines` le rend impossible, et `flexShrink` decide lequel
                des deux cede : le nombre d'offres est le plus court et le plus informatif,
                c'est donc la mention de gauche qui se tronque. */}
            <View style={[styles.localisation, { flexShrink: 1 }]}>
              <View style={styles.puceOr} />
              <Text style={styles.sousBandeauTexte} numberOfLines={1}>
                {t('jobs.locationActive')}
              </Text>
            </View>
            <Text style={styles.sousBandeauTexte} numberOfLines={1}>
              {mesAnnonces
                ? accord('jobs.countMine', miennes.data?.items.length ?? 0)
                : accord('jobs.count', offres.length)}
            </Text>
          </View>

          {/* LE CURSEUR DE RAYON, sous le sous-bandeau et au-dessus de la liste — la place que
              le document lui donne : << sous le titre Emploi, au-dessus de la liste >>.
              Il ne s'affiche pas dans << Mes annonces >> : on n'y cherche pas par distance,
              on y relit ce qu'on a publie. */}
          {!mesAnnonces ? (
            <CurseurRayon
              valeurKm={rayonAffiche}
              onChange={setRayonAffiche}
              onFini={(km) => {
                setRayonAffiche(km);
                setRayonCherche(Math.max(RAYON_MIN_KM, km));
              }}
              libelle={t('jobs.searchRadius', { km: rayonAffiche })}
            />
          ) : null}

          {/* FILTRES EN CHIPS DEFILANTS, comme la maquette. Horizontal et non une grille : sept
              secteurs plus « Tous » prendraient trois lignes au-dessus de la liste, et
              repousseraient les offres hors de l'ecran. */}
          {/* `flexGrow: 0` N'EST PAS UNE COQUETTERIE. Un ScrollView pose dans une colonne
              `flex: 1` prend TOUTE la hauteur restante : en passant le module en plein ecran,
              la rangee de chips s'est mise a occuper les trois quarts de l'ecran, et chaque
              secteur est devenu une gelule verticale de huit cents points. Elle ne doit
              mesurer que ce que mesurent les chips. */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.rangeeChips}
            contentContainerStyle={styles.chips}
            keyboardShouldPersistTaps="handled"
          >
            <Chip
              actif={!mesAnnonces && secteur === null}
              libelle={t('jobs.all')}
              onPress={() => {
                setMesAnnonces(false);
                setSecteur(null);
              }}
            />
            {SECTEURS_EMPLOI.map((s) => (
              <Chip
                key={s.cle}
                actif={!mesAnnonces && secteur === s.cle}
                libelle={`${s.emoji}  ${t(`jobs.sector.${s.cle}`)}`}
                onPress={() => {
                  setMesAnnonces(false);
                  setSecteur(s.cle);
                }}
              />
            ))}
            {/* Separe des secteurs par sa couleur : ce n'est pas un filtre sur les offres des
                autres, c'est la liste des siennes. */}
            <Chip
              actif={mesAnnonces}
              libelle={`📄  ${t('jobs.mine')}`}
              onPress={() => setMesAnnonces(true)}
            />
          </ScrollView>

          {/* `flex: 1` et non plus une hauteur libre : en plein ecran, c'est cette liste qui
              doit absorber TOUT l'espace restant entre les filtres et le bas de l'ecran. Sans
              lui, elle se dimensionnerait sur son contenu et s'arreterait au milieu. */}
          <ScrollView
            style={styles.liste}
            contentContainerStyle={styles.listeContenu}
            keyboardShouldPersistTaps="handled"
          >
            {mesAnnonces ? (
              miennes.isLoading ? (
                <ActivityIndicator color={VERT} style={{ marginTop: spacing.lg }} />
              ) : miennes.isError ? (
                <Text style={styles.vide}>{t('errors.unknown')}</Text>
              ) : (miennes.data?.items.length ?? 0) === 0 ? (
                <Text style={styles.vide}>{t('jobs.mineEmpty')}</Text>
              ) : (
                miennes.data!.items.map((a) => <MienneLigne key={a.id} annonce={a} />)
              )
            ) : position == null ? (
              <Text style={styles.vide}>{t('jobs.needPosition')}</Text>
            ) : query.isLoading ? (
              <ActivityIndicator color={VERT} style={{ marginTop: spacing.lg }} />
            ) : query.isError ? (
              <Text style={styles.vide}>{t('errors.unknown')}</Text>
            ) : offres.length === 0 ? (
              /* LE MESSAGE PORTE LE RAYON REELLEMENT CHERCHE — defaut trouve le 18 novembre
                 en reprenant la synthese exigence par exigence. Il disait << dans un rayon de
                 50 km >> en dur : avec le curseur, il aurait menti des le premier
                 deplacement, et c'est le seul endroit ou le chercheur apprend jusqu'ou on a
                 regarde. */
              <Text style={styles.vide}>{t('jobs.empty', { km: rayonCherche })}</Text>
            ) : (
              offres.map((o) => <CarteOffre key={o.id} offre={o} onNavigate={onNavigate} />)
            )}
            <View style={{ height: 88 + insets.bottom }} />
          </ScrollView>

          {/* FAB OR — « Deposer une annonce », l'acces employeur. Pose PAR-DESSUS la liste et non
              a la suite : c'est le geste qu'un employeur vient chercher, et il ne doit pas avoir
              a faire defiler cinquante annonces pour le trouver.

              LE MEME MOT QUE LE BOUTON DU BANDEAU, ET LE SIGNE EN MOINS (21 novembre). Les deux
              boutons appellent `onPublish` : ils font exactement la meme chose, et ils le
              disaient de deux facons differentes — « Publier une offre » en bas, « ✚ » en haut.
              Deux libelles pour une action, c'est une question de plus a se poser, et la seule
              reponse possible est « essayons pour voir ». La barre est large : le libelle y
              tient sur une ligne sans rien serrer. */}
          <Pressable
            onPress={onPublish}
            accessibilityRole="button"
            /* La barre systeme Android (Retour / Accueil / Recents) ne doit JAMAIS etre
               couverte : le client l'ecrit deux fois. Le bouton se pose au-dessus d'elle. */
            style={({ pressed }) => [
              styles.fab,
              { bottom: spacing.lg + insets.bottom, opacity: pressed ? 0.88 : 1 },
            ]}
          >
            <Text style={styles.fabTexte}>{t('jobs.post')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function Chip({ actif, libelle, onPress }: { actif: boolean; libelle: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: actif }}
      style={[styles.chip, actif ? styles.chipActif : null]}
    >
      <Text style={[styles.chipTexte, actif ? styles.chipTexteActif : null]} numberOfLines={1}>
        {libelle}
      </Text>
    </Pressable>
  );
}

function CarteOffre({ offre, onNavigate }: { offre: JobOffer; onNavigate: (o: JobOffer) => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.carte}>
      {/* LE BADGE DE LA FORMULE, en tete de carte.
          Il ne sert pas qu'a decorer : c'est ce que l'employeur a paye, et c'est ce qui
          explique au chercheur pourquoi cette offre est en haut de sa liste alors qu'elle est
          plus loin que la suivante. Une mise en avant qui ne se voit pas se lit comme un tri
          casse. Rien pour Essentiel : la majorite des annonces, et un badge sur toutes les
          cartes ne distingue plus rien. */}
      {offre.formule !== 'essentiel' ? (
        <View
          style={[
            styles.badgeFormule,
            { backgroundColor: offre.formule === 'premium' ? VERT : OR },
          ]}
        >
          <Text style={styles.badgeFormuleTexte}>
            {t(offre.formule === 'premium' ? 'jobs.priority' : 'jobs.highlighted')}
          </Text>
        </View>
      ) : null}

      <View style={styles.carteTete}>
        {/* LA PASTILLE A L'INITIALE, comme la maquette. Elle remplace l'emoji du secteur, et
            ce n'est pas qu'une question de gout : sur une liste, douze emoji se ressemblent
            de loin, tandis qu'une lettre dans un rond colore se distingue du premier coup
            d'oeil et se rattache au NOM de l'entreprise, qui est ce qu'on cherche. */}
        <View style={[styles.pastille, { backgroundColor: couleurPastille(offre.title) }]}>
          <Text style={styles.pastilleLettre}>{initiale(offre.company ?? offre.title)}</Text>
        </View>

        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.carteTitre} numberOfLines={2}>
            {offre.title}
          </Text>
          {offre.company || offre.wilaya ? (
            <Text style={styles.carteEntreprise} numberOfLines={1}>
              {[offre.company, offre.wilaya].filter(Boolean).join(' - ')}
            </Text>
          ) : null}
        </View>

        {/* La distance en chip vert, en haut a droite — c'est le premier critere de tri d'un
            chercheur d'emploi, bien avant le salaire : une annonce a quarante kilometres ne se
            postule pas. */}
        <View style={styles.chipDistance}>
          <Text style={styles.chipDistanceTexte}>{formatDistance(offre.distanceM)}</Text>
        </View>
      </View>

      {/* TROIS ETIQUETTES, DANS L'ORDRE DE LA MAQUETTE : secteur et contrat reunis par un
          point median, le temps de travail, puis le salaire EN OR. L'or n'est pas decoratif —
          c'est la couleur de l'argent dans tout le module, et le salaire est la seule chose
          qu'on cherche des yeux avant de lire le reste. */}
      <View style={styles.tags}>
        <Tag texte={`${t(`jobs.sector.${offre.sector}`)} · ${t(`jobs.contract.${offre.contract}`)}`} />
        {offre.salary ? <Text style={styles.salaire}>{offre.salary}</Text> : null}
      </View>

      {/* LES PHOTOS, EN PREMIER DANS LA CARTE. Une annonce d'emploi se lit en diagonale ; une
          image du local ou de l'equipe dit en un regard ce que trois lignes de description ne
          disent pas.

          EN CARROUSEL DEPUIS LE POINT C DU CORRECTIF v2 : << carrousel horizontal + miniatures
          + dots de navigation >>. Deux vignettes cote a cote etaient lisibles a deux photos ;
          a cinq, elles feraient cinq timbres de soixante points. Une image pleine largeur
          qu'on fait glisser du doigt montre chaque photo en entier, et les miniatures disent
          d'un coup d'oeil combien il en reste.

          C'EST LE MEME COMPOSANT QUE LA FICHE VIP, avec les miniatures en bas plutot qu'a
          droite — la carte est deja etroite, une colonne lui prendrait un cinquieme de sa
          largeur.

          ON AFFICHE TOUJOURS LES VIGNETTES DU SERVEUR (`thumbUrl`) ET NON LES ORIGINAUX : cinq
          images pleine taille par annonce, sur une liste de vingt annonces et une connexion
          algerienne, ce serait une carte qui n'arrive jamais. */}
      {offre.photos && offre.photos.length > 0 ? (
        <CarouselPhotos
          photos={offre.photos.map((ph) => ph.thumbUrl)}
          colors={PHOTOS_COULEURS}
          hauteur={PHOTOS_HAUTEUR}
          vignettes="bas"
        />
      ) : null}

      {/* L'ADRESSE, sous le titre. Elle repond a la question que pose la distance : << a 3 km,
          mais ou ? >>. Les quatre morceaux sont facultatifs — les annonces d'avant le
          10 novembre n'en ont aucun — et la ligne disparait entierement si tout manque, plutot
          que de laisser des virgules orphelines. */}
      {adresseLisible(offre) ? (
        <Text style={styles.adresse} numberOfLines={2}>
          📍 {adresseLisible(offre)}
        </Text>
      ) : null}

      {offre.description ? (
        <Text style={styles.carteDescription} numberOfLines={2}>
          {offre.description}
        </Text>
      ) : null}

      {/* LES QUATRE CONTACTS, CHACUN A SA COULEUR. La maquette leur donne les couleurs qu'on
          leur connait ailleurs — le vert de WhatsApp, le violet de Viber — parce qu'elles se
          reconnaissent sans lire l'etiquette. */}
      <View style={styles.contacts}>
        <Contact libelle={t('jobs.call')} fond={VERT} onPress={() => tel(offre.phone)} />
        {offre.whatsapp ? (
          <Contact libelle="WhatsApp" fond={VERT_WHATSAPP} onPress={() => whatsapp(offre.whatsapp!)} />
        ) : null}
        {offre.viber ? (
          <Contact libelle="Viber" fond={VIOLET_VIBER} onPress={() => viber(offre.viber!)} />
        ) : null}
        {offre.email ? (
          <Contact libelle="Email" fond={ROUGE_MAIL} onPress={() => mail(offre.email!)} />
        ) : null}
      </View>

      {/* « Naviguer vers Tizi Ouzou — WIN DZ », en BLEU MARINE et pleine largeur.
          Le bleu le separe de tout le reste du module, qui est vert ou or : c'est le seul
          bouton qui fait QUITTER la liste pour entrer en navigation. */}
      <Pressable
        onPress={() => onNavigate(offre)}
        accessibilityRole="button"
        style={({ pressed }) => [styles.naviguer, { opacity: pressed ? 0.88 : 1 }]}
      >
        <Text style={styles.naviguerTexte} numberOfLines={1}>
          {offre.wilaya
            ? t('jobs.navigateTo', { lieu: offre.wilaya })
            : t('jobs.navigate')}
        </Text>
      </Pressable>

      <Text style={styles.distanceExacte}>
        {t('jobs.exactDistance', { distance: formatDistance(offre.distanceM) })}
      </Text>
    </View>
  );
}

/** Premiere lettre significative, pour la pastille. */
function initiale(texte: string): string {
  const lettre = texte.trim().replace(/^[^\p{L}]+/u, '').charAt(0);
  return (lettre || '?').toUpperCase();
}

/**
 * Couleur de la pastille, tiree du texte lui-meme.
 *
 * Deterministe et non aleatoire : la meme entreprise garde la meme couleur d'un
 * rafraichissement a l'autre, ce qui est tout l'interet — une pastille qui change de couleur
 * a chaque chargement ne sert plus a reconnaitre quoi que ce soit.
 */
const COULEURS_PASTILLE = ['#8E4B2E', '#2E7D4F', '#8C2F39', '#1E4C8A', '#6B5B3E', '#5B3E7D'];
function couleurPastille(texte: string): string {
  let somme = 0;
  for (let i = 0; i < texte.length; i++) somme = (somme + texte.charCodeAt(i)) % 997;
  return COULEURS_PASTILLE[somme % COULEURS_PASTILLE.length]!;
}

/**
 * Une de mes annonces, et surtout SON ETAT.
 *
 * C'est la seule information que l'employeur vient chercher : a-t-elle ete publiee, attend-elle
 * encore mon versement, a-t-elle ete refusee. Le reste — secteur, titre — ne sert qu'a la
 * reconnaitre parmi les siennes.
 */
function MienneLigne({ annonce }: { annonce: MyJobOffer }) {
  const { t } = useTranslation();
  const emoji = SECTEURS_EMPLOI.find((s) => s.cle === annonce.sector)?.emoji ?? '💼';
  const couleur =
    annonce.status === 'active' ? VERT : annonce.status === 'rejected' ? '#C0392B' : '#8A6A10';
  const expire = dateDepuisServeur(annonce.expiresAt);

  return (
    <View style={styles.carte}>
      <View style={styles.carteTete}>
        <Text style={styles.mienneEmoji}>{emoji}</Text>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.carteTitre} numberOfLines={2}>
            {annonce.title}
          </Text>
          {/* `dateDepuisServeur` et non `new Date` : le serveur renvoie l'horodatage de
              PostgreSQL, qu'Hermes refuse. C'est ce qui affichait « Invalid Date » sous
              chaque annonce. Une date illisible n'affiche plus rien plutot qu'un mot
              anglais incomprehensible. */}
          <Text style={styles.carteEntreprise}>
            {dateDepuisServeur(annonce.createdAt)?.toLocaleDateString() ?? ''}
            {expire ? ` · ${t('jobs.until', { when: expire.toLocaleDateString() })}` : ''}
          </Text>
        </View>
      </View>
      <Text style={[styles.etat, { color: couleur }]}>{t(`jobs.status.${annonce.status}`)}</Text>
    </View>
  );
}

function Tag({ texte, fort = false }: { texte: string; fort?: boolean }) {
  return (
    <View style={[styles.tag, fort ? { backgroundColor: `${OR}22` } : null]}>
      <Text style={[styles.tagTexte, fort ? { color: '#8A6A10' } : null]} numberOfLines={1}>
        {texte}
      </Text>
    </View>
  );
}

/** Un bouton de contact : fond plein a la couleur du canal, texte blanc — comme la maquette. */
function Contact({ libelle, fond, onPress }: { libelle: string; fond: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={libelle}
      style={({ pressed }) => [styles.contact, { backgroundColor: fond, opacity: pressed ? 0.8 : 1 }]}
    >
      <Text style={styles.contactTexte} numberOfLines={1}>
        {libelle}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  /* Plein ecran : le fond couvre la totalite, barre d'etat comprise (statusBarTranslucent),
   * et `contenu` redescend sous l'encoche grace a l'inset haut. Le bandeau vert passe ainsi
   * SOUS la barre d'etat au lieu de s'arreter avant, comme sur la maquette. */
  plein: { flex: 1, backgroundColor: FOND },
  contenu: { flex: 1, backgroundColor: FOND },

  /* Le bandeau et son sous-bandeau vont d'un bord a l'autre. Plus d'angles arrondis en haut :
   * en plein ecran ils laisseraient deux coins de fond blanc au-dessus du vert. */
  bandeau: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: VERT,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  retour: { color: '#FFFFFF', fontSize: 22, fontWeight: '800' as const },
  /* `flexShrink: 1` sur le mot et pas sur le reste : la mallette et la pastille gardent leur
   * taille, le nom du module absorbe ce qui manque. */
  bandeauTitreLigne: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  bandeauEmoji: { fontSize: 16 },
  bandeauTitre: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' as const, flexShrink: 1 },
  bandeauEt: { color: OR, fontSize: 15, fontWeight: '800' as const },
  bandeauSousTitre: { color: 'rgba(255,255,255,0.78)', fontSize: 12, marginTop: 1 },
  /* Meme or et meme coin arrondi que le carre qu'il remplace : seul le contenu change, pour que
   * le bandeau reste celui de la maquette. `maxWidth` est ce qui force le repli sur deux lignes
   * plutot que de laisser le bouton pousser le titre hors du bandeau. */
  boutonOr: {
    maxWidth: 104,
    minHeight: 36,
    borderRadius: radius.sm,
    backgroundColor: OR,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boutonOrTexte: {
    color: '#2A1F00',
    fontSize: 11.5,
    lineHeight: 14,
    fontWeight: '800' as const,
    textAlign: 'center' as const,
  },

  /* LA BARRE N'EST PLUS UNE BANDE, C'EST UNE CARTE — pages 5 et 6 du document « Deux points ».
   *
   *   << Fini la bande pleine largeur : une carte arrondie (rayon 16 dp) avec une marge de 14 dp
   *   a gauche et a droite, comme les cartes du haut. Fond vert tres clair #E6F2EA, fine
   *   bordure #BFDCC9 (1 dp), texte vert fonce #0F5C2E, gras moyen, 14 sp. >>
   *
   * CE QUI N'ALLAIT PAS, ET QUE LE CLIENT A SU NOMMER : << elle est trop massive et sa couleur
   * ne va pas avec les cartes >>. Le vert plein #0A4A24 etait celui du BANDEAU, repris trente
   * points plus bas sur une barre qui, elle, appartient au contenu. Deux blocs vert fonce de
   * pleine largeur encadraient les deux cartes du haut et les ecrasaient.
   *
   * LES VINGT-DEUX POINTS AU-DESSUS SONT LA SEPARATION DEMANDEE, et c'est a eux que tient tout
   * le point : la barre etait COLLEE aux cartes. */
  sousBandeau: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#E6F2EA',
    borderWidth: 1,
    borderColor: '#BFDCC9',
    borderRadius: 16,
    /* DOUZE ET NON QUATORZE, ET C'EST LE DOCUMENT QU'ON SUIT. Il demande << une marge de 14 dp
     * a gauche et a droite, COMME LES CARTES DU HAUT >> — or ces cartes-la sont a douze depuis
     * octobre (CartesEmploiVip, `paddingHorizontal: spacing.md`). Les deux moities de la phrase
     * ne peuvent pas etre vraies ensemble : a quatorze, la barre rentrerait de deux points par
     * rapport aux cartes, et le desalignement se verrait — c'est precisement ce que la phrase
     * cherche a eviter. On garde l'alignement, qui est la regle, et non le nombre, qui en est
     * la mesure approchee. */
    marginHorizontal: spacing.md,
    marginTop: 22,
    marginBottom: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  localisation: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  puceOr: { width: 10, height: 10, borderRadius: 5, backgroundColor: OR },
  sousBandeauTexte: { color: '#0F5C2E', fontSize: 14, fontWeight: '700' as const },

  rangeeChips: { flexGrow: 0, flexShrink: 0 },
  chips: { gap: spacing.sm, paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  chip: { borderWidth: 1.5, borderColor: PUCE, backgroundColor: PUCE, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 7 },
  chipActif: { backgroundColor: VERT, borderColor: VERT },
  chipTexte: { color: TEXTE_DOUX, fontSize: 12.5, fontWeight: '700' as const },
  chipTexteActif: { color: '#FFFFFF' },

  liste: { flex: 1, marginTop: 2 },
  listeContenu: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  vide: { color: TEXTE_DOUX, fontSize: 13, textAlign: 'center', paddingVertical: spacing.xl },

  badgeFormule: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 2,
  },
  badgeFormuleTexte: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' as const },

  /* BORDURE OR DE 2 POINTS, RAYON 12 — correctif du 8 novembre, point 8.
   *
   * Elle etait d'un point, dans le gris des puces (PUCE). L'or est la couleur de l'employeur
   * dans ce module : le badge << Mis en avant >>, le bouton << Deposer une annonce >>, et
   * maintenant le cadre de l'annonce. Les trois boutons de contact demandes par le document —
   * Tel, WhatsApp, Y aller — et la distance GPS en temps reel etaient deja en place depuis le
   * 27 octobre ; c'est la seule chose qui manquait au point 8. */
  carte: {
    borderWidth: 2,
    borderColor: OR,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  carteTete: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  /* LES DEUX STYLES DES VIGNETTES COTE A COTE SONT PARTIS AVEC ELLES (point C du correctif
   * v2) : le carousel porte ses propres mesures, et deux styles orphelins finissent toujours
   * par etre recopies ailleurs << puisqu'ils existent >>. */
  adresse: { color: TEXTE_DOUX, fontSize: 12.5, lineHeight: 17 },
  /* LA PASTILLE A L'INITIALE : 34 points, comme la maquette. */
  pastille: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  pastilleLettre: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' as const },
  mienneEmoji: { fontSize: 24 },
  carteTitre: { color: TEXTE, fontSize: 15.5, fontWeight: '800' as const },
  carteEntreprise: { color: TEXTE_DOUX, fontSize: 12.5, marginTop: 1 },
  /* La distance en CHIP vert, et non en simple texte : la maquette en fait une etiquette,
   * ce qui la detache du titre et la rend lisible sans la chercher. */
  chipDistance: { backgroundColor: VERT, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3 },
  chipDistanceTexte: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' as const },
  carteDescription: { color: TEXTE_DOUX, fontSize: 12.5, lineHeight: 17 },

  etat: { fontSize: 12.5, fontWeight: '800' as const },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { backgroundColor: PUCE, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 4 },
  tagTexte: { color: TEXTE_DOUX, fontSize: 11, fontWeight: '700' as const },
  /* LE SALAIRE EN OR, sans cadre : la maquette le pose comme un texte fort a cote des
   * etiquettes, pas comme une etiquette de plus. C'est ce qui le fait ressortir. */
  salaire: { color: '#8A6A10', fontSize: 12.5, fontWeight: '800' as const, alignSelf: 'center' },

  contacts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  /* Fond PLEIN a la couleur du canal, comme la maquette — l'ancien bouton etait un cadre vert
   * pour les quatre, ce qui ne distinguait rien. */
  contact: {
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  contactTexte: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' as const },

  /* BLEU MARINE, valeur de la maquette : le seul bouton du module qui ne soit ni vert ni or,
   * parce qu'il est le seul a faire QUITTER la liste pour entrer en navigation. */
  naviguer: {
    backgroundColor: BLEU_MARINE,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  naviguerTexte: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' as const },
  distanceExacte: { color: TEXTE_DOUX, fontSize: 11, marginTop: 2 },

  fab: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.lg,
    backgroundColor: OR,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  fabTexte: { color: '#2A1F00', fontSize: 15, fontWeight: '800' as const },
});
