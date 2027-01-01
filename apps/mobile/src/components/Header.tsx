import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { Alert, Image, Platform, Pressable, StyleSheet, Text, ToastAndroid, View } from 'react-native';
import { changeLanguage } from '../i18n';
import type { Language } from '../shared';
import { jouerClipsDz } from '../speech/voixDz';
import { jouerClips } from '../speech/voixKab';
import { fonts, radius, spacing, type Palette } from '../theme';
import { formatClock24, useClock } from '../utils/clock';

/**
 * Les cinq langues du bandeau, dans l'ordre EXACT demande par le client.
 *
 * Cet ordre n'est pas celui qu'on devinerait — ni alphabetique, ni par nombre de locuteurs :
 * francais, darija, tamazight, arabe, anglais. Il est releve sur son document a la position
 * des caracteres eux-memes, parce que le texte extrait les melangeait. Il ne faut donc pas le
 * « ranger » : c'est une demande, pas un defaut.
 *
 * Le DARIJA etait le vrai manque. Ses textes sont traduits depuis le debut et le code le
 * connait (`LANGUAGES` contient 'dz'), mais aucun bouton ne le proposait : la langue existait
 * dans l'application sans que personne puisse l'atteindre. Elle fonctionne a partir de ce
 * bouton, entierement.
 *
 * LE TAMAZIGHT EST OUVERT DEPUIS LE 1er NOVEMBRE. Il etait annonce et grise, faute des textes
 * de l'interface — ils existent maintenant, les 627, dans locales/kab.json. Le bouton n'est
 * donc plus une promesse.
 *
 * SON LIBELLE RESTE EN TIFINAGH, a la demande expresse du client : on ajoute la langue, on ne
 * touche a rien d'autre. A SURVEILLER malgre tout — le tifinagh demande une police que tous
 * les Android n'embarquent pas, et la ou elle manque le bouton s'affiche en carres vides. Si
 * cela se produit sur un telephone d'essai, le libelle latin << Tamazight >> de la maquette du
 * 1er novembre est la solution de rechange, et elle ne coute qu'une ligne.
 *
 * Les TEXTES, eux, sont en caracteres latins : c'est le cahier des charges qui le demande, et
 * c'est l'ecriture du quotidien chez les locuteurs. Le bouton et son contenu ne sont donc pas
 * dans la meme graphie, ce qui est assume.
 */
/**
 * DEUX LIGNES SUR DERIJA ET TAMAZIRT — point 4 du 24 novembre.
 *
 *   << Ligne 1 : "Derija" en phonetique latin · Ligne 2 : دارجة en arabe. >>
 *   << Ligne 1 : "Tamazirt" en phonetique latin · Ligne 2 : ⵜⴰⵎⴰⵣⵉⵖⵜ en Tifinagh. >>
 *
 * << TAMAZIRT >> ETAIT UNE FAUTE, ET C'EST LUI QUI LA CORRIGE — 9 decembre : << Tamazight en
 * latin s'ecrit : Tamaziɣt >>, puis << soit tamazight soit le second avec le symbole ɣ >>, en
 * entourant ce bouton-ci. Des deux graphies qu'il accepte, on prend `Tamazight` : le `ɣ`
 * (gamma latin, U+0263) manque a plusieurs polices livrees avec Android, et un caractere
 * absent s'affiche en rectangle vide au milieu du mot. Le risque est pour lui, pas pour nous.
 *
 * LES DEUX AUTRES ENDROITS DISAIENT DEJA << Tamazight >> : le bouton de langue de la
 * navigation et le libelle du cycle. Ce bouton-ci etait le dernier a dire autre chose.
 *
 * POURQUOI CES DEUX-LA ET PAS LES CINQ. FR, عربي et EN se lisent par tout le monde qui les
 * cherche : l'arabe litteraire s'ecrit en arabe et se nomme en arabe, le francais en latin.
 * Le darija et le tamazight sont les deux seules langues de la liste dont l'ecriture ne dit
 * pas le nom a qui ne la lit pas — un chauffeur kabyle alphabetise en francais ne reconnait
 * pas ⵜⴰⵎⴰⵣⵉⵖⵜ au premier coup d'oeil, et c'est precisement pour lui que la ligne latine est
 * la. L'ecriture native reste en dessous, pleine et entiere : elle n'est pas remplacee.
 *
 * LA RANGEE GARDE SES CINQ BOUTONS SUR UNE LIGNE. La maquette montre les deux carres l'un
 * SOUS l'autre, mais elle ne montre QUE ces deux-la — c'est une planche de design qui compare
 * deux boutons, pas le plan du bandeau. Les casser en deux rangees deplacerait la barre de
 * recherche et tout ce qui la suit, pour un gain nul : `flex: 1` leur donne deja la meme
 * surface, et `alignItems: stretch` la meme hauteur. << Les 2 boutons sont de MEME taille >>
 * est donc tenu. (A confirmer avec le client : si la pile verticale est voulue telle quelle,
 * c'est HEADER_HEIGHT dans app/index.tsx qu'il faut reprendre avec.)
 */
const LANGUAGE_PILLS: { code: Language | 'kab'; label: string; sous?: string; pret: boolean }[] = [
  { code: 'fr', label: 'FR', pret: true },
  // Le darija s'ecrit en caracteres arabes : c'est la langue parlee, pas une autre graphie.
  { code: 'dz', label: 'Derija', sous: 'دارجة', pret: true },
  /* TIFINAGH, l'alphabet officiel — et l'orthographe corrigee le 18 novembre.
   *
   * On ecrivait ⴰⵎⴰⵣⵉⵖ (Amaziɣ), qui nomme la PERSONNE. La langue se dit ⵜⴰⵎⴰⵣⵉⵖⵜ
   * (Tamaziɣt) : le prefixe et le suffixe en t- -t font le feminin, comme en kabyle parle.
   * Correction validee par Mazigh ARHAB, cite par le client. */
  /* L'ORTHOGRAPHE A ETE DICTEE TROIS FOIS, ET LA TROISIEME EST LA BONNE.
   *
   *   << Tamazight >> : ce qu'on ecrivait, a l'anglaise.
   *   << Tamaziyt >>  : le 13 decembre, capture entouree a l'appui.
   *   << Tamaziɣt >>  : le 14 decembre — << notre affichage de la langue, تمازيغ, je veux
   *                     que tu ecris تمازيغ comme celui-ci : "Tamaziɣt" >>.
   *
   * LE GAMMA N'EST PAS UN ORNEMENT : c'est la lettre que les deux autres ecritures de cette
   * meme pastille portent deja. Le mot tifinagh juste dessous se termine par le signe qui EST
   * ce gamma, et l'accueil kabyle dit << Ansuf yess-k ɣer WIN DZ >>. Le y du 13 decembre etait
   * la seule transcription de l'application qui ne s'accordait pas avec les autres ; il a fallu
   * qu'il le voie a l'ecran pour le dire.
   *
   * C'EST ɣ (U+0263), LE GAMMA LATIN, ET NON LE γ GREC NI UN y. Le gamma latin est la lettre
   * de l'alphabet berbere latin, et Roboto la dessine. Le grec, lui, ferait basculer la police
   * sur une autre fonte au milieu du mot. */
  { code: 'kab', label: 'Tamaziɣt', sous: 'ⵜⴰⵎⴰⵣⵉⵖⵜ', pret: true },
  { code: 'ar', label: 'عربي', pret: true },
  { code: 'en', label: 'EN', pret: true },
];

type Props = { colors: Palette; top: number };

/**
 * Bandeau de marque, repris de `.topbar .brandrow` en v83 : logo, nom,
 * accroche, selecteur de langue. Absent jusqu'ici de l'app native — c'etait
 * la premiere chose qui manquait par rapport au site, d'apres les captures
 * d'ecran comparees en aout 2026.
 */
export function Header({ colors, top }: Props) {
  const { t, i18n } = useTranslation();
  const now = useClock();

  /* Un appui, la langue change. Il n'y a plus rien entre les deux : ni fenetre de
   * confirmation, ni redemarrage — voir src/i18n/index.ts pour ce qui l'imposait. */
  const pickLanguage = (lang: Language) => {
    if (lang === i18n.language) return;
    changeLanguage(lang);
    /* L'AUDIO DE BIENVENUE AU CHOIX DE LA LANGUE — demande du 18 novembre pour le tamazight,
     * etendue au darija le 8 decembre (section A4 : << Brancher le message de bienvenue Darja
     * sur le bouton, comme Kabyle >>).
     *
     * CE PARAGRAPHE DISAIT LE CONTRAIRE JUSQU'AU 7 DECEMBRE, et il faut savoir pourquoi : le
     * clip darija n'EXISTAIT pas. Les deux premiers envois du locuteur ne contenaient que du
     * kabyle, et plutot que de lui preter une synthese on avait choisi de ne rien jouer. Les
     * quatre-vingts prises derija sont arrivees le 7 decembre, `bienvenue` comprise : la
     * demande du client devient tenable telle qu'il l'avait ecrite.
     *
     * ET C'EST LE PREMIER MOT QU'ON ENTEND dans sa langue. Deux tables differentes, deux
     * fonctions differentes : les clips ne se partagent pas entre les langues.
     *
     * LA REGLE N'A PAS BOUGE POUR AUTANT : si l'un des deux clips venait a manquer, on ne
     * jouerait rien — ni synthese, ni clip voisin. jouerClips et jouerClipsDz s'en chargent
     * seules, chacune sur sa propre table. */
    if (lang === 'kab') jouerClips(['bienvenue']);
    if (lang === 'dz') jouerClipsDz(['bienvenue']);

    /**
     * ET LE MESSAGE DE BIENVENUE S'AFFICHE — point 4 du 24 novembre, pour les CINQ langues.
     *
     *   << Affiche un MESSAGE DE BIENVENUE dans la langue choisie. >>
     *
     * << Affiche >>, et non << dit >> : c'est un message a LIRE. La difference compte, parce
     * qu'elle vaut pour les CINQ langues, y compris celles qui n'ont pas de voix. Depuis le
     * 8 decembre le darija a la sienne, comme le tamazight : tous deux gardent les deux, le
     * clip juste au-dessus et le meme bandeau que les autres. L'arabe, le francais et
     * l'anglais n'ont que le bandeau, et c'est tres bien ainsi.
     *
     * POURQUOI UN TOAST ET NON UN Alert. Un dialogue demande un appui pour disparaitre : on
     * ferait fermer une fenetre a quelqu'un qui vient juste d'appuyer sur un bouton. Le toast
     * dit la meme chose, dans la meme langue, et s'en va tout seul. C'est deja le choix fait
     * pour la coupure du son pendant la navigation (BoutonLangueNav).
     *
     * `i18n.t` AVEC `lng` EXPLICITE, et non `t(...)` : `changeLanguage` vient d'etre appelee,
     * mais elle est asynchrone — le `t` de ce rendu-ci porte encore l'ANCIENNE langue, et le
     * message de bienvenue serait donc affiche dans la langue qu'on vient de quitter.
     */
    if (Platform.OS === 'android') {
      ToastAndroid.show(i18n.t('app.bienvenue', { lng: lang }), ToastAndroid.SHORT);
    }
  };

  return (
    <View style={[styles.wrap, { top: 0, paddingTop: top + spacing.sm }]} pointerEvents="box-none">
      <LinearGradient
        colors={[colors.background, `${colors.background}00`]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View style={styles.row}>
        <Image source={require('../../assets/icon.png')} style={styles.logo} />
        <View style={styles.brandText}>
          <View style={styles.nameRow}>
            <Text style={[styles.name, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {t('app.name')}
            </Text>
            <Text style={[styles.dzBadge, { color: colors.gold }]}>DZ</Text>
          </View>
          <Text style={[styles.tagline, { color: colors.textMuted }]} numberOfLines={1}>
            {t('app.tagline')}
          </Text>
        </View>
        {/* LE DRAPEAU ALGERIEN, A GAUCHE DE L'HEURE — demande du 2 novembre.

            Il est pose sur la meme ligne que le logo, a cote de l'horloge, et non dans la
            colonne de boutons ou un drapeau existe deja : celui-la OUVRE quelque chose, on
            appuie dessus. Celui-ci ne fait rien — il dit de quel pays parle l'application, au
            meme titre que le << DZ >> dore sous le nom. Lui donner l'air d'un bouton inviterait
            a appuyer sur ce qui ne repond pas.

            Il est DECORATIF au sens strict : `accessibilityElementsHidden` le retire du lecteur
            d'ecran, qui annoncerait sinon << drapeau de l'Algerie >> entre le nom de
            l'application et l'heure, sans rien apporter a qui ne voit pas l'ecran. */}
        <Text
          style={styles.drapeau}
          accessibilityElementsHidden
          importantForAccessibility="no"
        >
          🇩🇿
        </Text>

        {/* Horloge permanente (chantier #22) : visible ici sur l'ecran principal, et dans le
            bandeau de navigation pendant un trajet (voir NavigationOverlay) — jamais absente. */}
        <Text style={[styles.clock, { color: colors.text }]}>{formatClock24(now)}</Text>
      </View>

      {/* LES LANGUES SUR LEUR PROPRE LIGNE, et non plus serrees contre l'horloge.
          A quatre boutons, la colonne de droite tenait encore ; a cinq, les mots arabes et
          tifinagh ne rentraient qu'en rognant le nom de l'application. Une ligne pleine largeur
          donne a chaque langue la meme part, lisible, et laisse le bandeau du haut respirer. */}
      <View style={[styles.langs, { backgroundColor: colors.surface }]}>
        {LANGUAGE_PILLS.map((p) => {
          const on = p.pret && p.code === i18n.language;
          return (
            <Pressable
              key={p.code}
              disabled={!p.pret}
              // Une pastille grisee qui ne repond pas laisse croire a une panne : elle dit
              // donc elle-meme pourquoi elle ne repond pas.
              onPress={() => (p.pret ? pickLanguage(p.code as Language) : Alert.alert(t('app.soon'), t('app.soonBody')))}
              style={[styles.langPill, on && { backgroundColor: colors.accent }, !p.pret && styles.langPillSoon]}
            >
              {/* LE NOM ENTIER OU RIEN, ET C'EST L'AUTRE MOITIE DE LA CORRECTION.
                  << Tamazight >> sortait coupe — << Tamazig.. >> — parce que cinq pastilles se
                  partagent la largeur a parts egales et que la plus longue ne tient pas. La
                  raccourcir d'une lettre ne reglait rien de durable : la place depend de la
                  taille de police du systeme, que le conducteur choisit. `adjustsFontSizeToFit`
                  retrecit SEULEMENT le mot qui deborde — les quatre autres, courts, ne bougent
                  pas d'un point. Un nom de langue tronque, sur le bouton qui sert a la choisir,
                  est le seul endroit de l'application ou trois petits points coutent le sens. */}
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.72}
                style={[
                  styles.langLabel,
                  { color: on ? colors.accentText : colors.textMuted },
                  !p.pret && styles.langLabelSoon,
                ]}
              >
                {p.label}
              </Text>
              {/* L'ECRITURE NATIVE, SOUS LE NOM PHONETIQUE — point 4 du 24 novembre.
                  Un peu plus petite et un peu plus pale : c'est la meme langue dite deux fois,
                  pas deux informations. Le `numberOfLines` tient tete aux grandes tailles de
                  police du systeme, qui feraient sinon passer le mot a la ligne et grandir la
                  rangee entiere. */}
              {p.sous ? (
                <Text
                  numberOfLines={1}
                  style={[
                    styles.langSous,
                    { color: on ? colors.accentText : colors.textMuted },
                    !p.pret && styles.langLabelSoon,
                  ]}
                >
                  {p.sous}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  logo: { width: 40, height: 40, borderRadius: radius.sm },
  brandText: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  name: { fontFamily: fonts.sansExtraBold, fontSize: 19, letterSpacing: 0.5 },
  dzBadge: { fontFamily: fonts.sansExtraBold, fontSize: 9 },
  tagline: { fontFamily: fonts.sans, fontSize: 10.5, marginTop: 1 },
  /* Un peu plus gros que l'heure : un drapeau a lire d'un coup d'oeil, pas un chiffre a
   * dechiffrer. La marge le detache de l'horloge sans les separer en deux blocs. */
  drapeau: { fontSize: 16, marginRight: spacing.sm },
  clock: { fontFamily: fonts.sansBold, fontSize: 12.5, letterSpacing: 0.3 },
  langs: {
    flexDirection: 'row',
    // Voir `langPill` : c'est ce mot qui donne aux cinq boutons la meme hauteur.
    alignItems: 'stretch',
    gap: 3,
    borderRadius: radius.pill,
    padding: 3,
    marginTop: spacing.sm,
    /* PAS DE MARGE BASSE ICI, ET C'EST UNE CORRECTION.
     *
     * L'espace demande sous les langues (point 4 du client) se regle dans app/index.tsx, par
     * HEADER_HEIGHT. Cet en-tete et la barre de recherche sont DEUX BLOCS INDEPENDANTS : la
     * barre est posee a une distance fixe du haut de l'ecran et ne suit pas la hauteur de
     * l'en-tete.
     *
     * Une premiere tentative avait pose ici `marginBottom: 10` ET monte HEADER_HEIGHT de 10 :
     * les deux se sont exactement annules — l'en-tete grandissait de dix points pendant que la
     * barre descendait des memes dix. L'ecart visible n'avait pas bouge d'un pixel, et le
     * client l'a vu immediatement. Une seule des deux valeurs doit changer. */
  },
  // `flex: 1` : les cinq langues se partagent la largeur a parts egales, quelle que soit la
  // longueur du mot. Une pastille de deux lettres et une de six gardent la meme surface
  // tactile — c'est ce qui rend la rangee lisible au premier coup d'oeil.
  /* `justifyContent: center` AVEC `alignItems: stretch` SUR LA RANGEE : les pastilles d'une
   * seule ligne — FR, عربي, EN — prennent la hauteur des deux autres et centrent leur mot
   * dedans, au lieu de se coller en haut. C'est ce qui garde les cinq boutons de la meme
   * taille maintenant que deux d'entre eux portent deux lignes. */
  langPill: {
    flex: 1,
    borderRadius: radius.pill,
    /* TROIS ET NON SIX DEPUIS LA SECONDE LIGNE. La rangee ne peut pas grandir librement : la
     * colonne de dix boutons, a droite de la carte, se calcule sur ce qui reste sous
     * l'en-tete, et sur un Android de 640 points elle n'avait que quatre points de marge.
     * Ces trois points repris en haut et en bas rendent a la seconde ligne la place qu'elle
     * prend, et la colonne tient toujours ses dix boutons (verifier-colonne-fab.py). */
    paddingVertical: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langLabel: { fontFamily: fonts.sansBold, fontSize: 11.5 },
  /* L'ecriture native : deux points de moins que le nom phonetique, et un cheveu d'air entre
   * les deux. Le tifinagh et l'arabe portent des signes au-dessus et en dessous de la ligne —
   * sans cette marge, ils touchent le mot du dessus. */
  /* `lineHeight` ECRIT EN TOUTES LETTRES, et c'est ce qui rend la seconde ligne abordable.
   * Laisse libre, une police rend une hauteur de ligne d'environ 1,35 fois sa taille — et
   * l'arabe comme le tifinagh, qui portent des signes au-dessus et en dessous, la poussent
   * encore. Dix points fixes : le signe reste lisible, et la rangee entiere ne grandit que de
   * quatre points au lieu de douze. */
  langSous: { fontFamily: fonts.sansBold, fontSize: 9, lineHeight: 10 },
  /* Une langue annoncee mais pas encore traduite. Volontairement discrete : elle ne doit pas
   * attirer l'oeil autant qu'une langue utilisable. */
  langPillSoon: { opacity: 0.45 },
  langLabelSoon: { fontSize: 12 },
});
