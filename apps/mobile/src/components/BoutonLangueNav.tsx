import { memo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, ToastAndroid, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { changeLanguage } from '../i18n';
import { appuiDirect, AU_REPOS, type EtatCycle } from '../i18n/cycleLangue';
import { jouerClipsDz } from '../speech/voixDz';
import { arreterClips, jouerClips } from '../speech/voixKab';
import { useSession } from '../store/session';
import type { Language } from '../shared';
import type { Palette } from '../theme';
import { TAILLE_PASTILLE } from '../navigation/tailleColonne';

/**
 * LES DEUX BOUTONS DE LANGUE DE LA COLONNE DE NAVIGATION — relance v3, 25 novembre, URGENT 2.
 *
 *   << URGENT 2 — TAMAZIGHT · Carre Derija present · Carre Tamazight ABSENT. >>
 *   << Bouton 1 (DEJA PRESENT) : "Derija" en grand (latin) · دارجة en arabe dessous.
 *      Bouton 2 (A AJOUTER) : "Tamazight" en grand (latin) · ⵜⴰⵎⴰⵣⵉⵖⵜ en Tifinagh dessous ·
 *      meme taille. Les 2 boutons : colonne gauche · empiles verticalement · texte latin PLUS
 *      GRAND que la version actuelle. Ne rien casser du reste. >>
 *
 * CE QU'IL Y AVAIT, ET CE QUE CELA EXPLIQUE. Il n'y avait pas deux boutons mais UN SEUL, qui
 * tournait : il affichait << Derija >>, puis << Tamazight >>, puis << Retour >>, et le mot
 * changeait a chaque appui. Sur sa capture d'Azeffoun, ce bouton montrait << Derija >> — donc
 * le carre tamazight etait bel et bien absent de l'ecran, exactement comme il le dit. Il
 * n'etait pas perdu : il etait derriere un appui. Ce n'est pas ce qu'il demande, et deux
 * boutons qui NOMMENT valent mieux au volant qu'un bouton qu'il faut avoir compris.
 *
 * LE CYCLE N'EST PAS SUPPRIME POUR AUTANT (cycleLangue.ts, `appuiLangue`) : il est verifie par
 * son propre controle et il reste exact. Seul l'ECRAN change, et il appelle desormais
 * `appuiDirect`.
 *
 * LE CHEMIN DU RETOUR EST GARDE, ET C'EST LE POINT QUI NE SE VOIT PAS DANS LA MAQUETTE. Avec
 * deux boutons seulement, un conducteur qui essaie le tamazight par curiosite n'aurait plus
 * aucun moyen de revenir au francais pendant le trajet : le selecteur de l'accueil est sous le
 * bandeau de navigation, hors d'atteinte. UN APPUI SUR LA LANGUE DEJA ACTIVE — celle dont le
 * bouton est allume — ramene donc a la langue d'avant. Le troisieme palier du cycle est garde
 * entier, attache au seul bouton qui le rende evident.
 *
 * ================================================================================
 * LA TAILLE : CE QUE LE DOCUMENT DEMANDE, ET CE QUE LA PHYSIQUE PERMET
 * ================================================================================
 *
 * << Taille de police plus grande (minimum 18sp) >> pour la ligne latine, << meme carre >>.
 * LES DEUX ENSEMBLE SONT IMPOSSIBLES, et il faut le dire plutot que de choisir en silence.
 * << Tamazight >> fait neuf lettres ; une lettre de Roboto Bold mesure environ 0,56 fois la
 * taille de la police. A dix-huit points, le mot demande donc 91 points de large — le carre de
 * cinquante-deux de la version precedente n'en offre que 41. Il n'y a aucun reglage de police,
 * aucun espacement, aucun repli qui fasse entrer 91 dans 41.
 *
 * CE QUI A ETE CHOISI, ET POURQUOI. Les deux boutons deviennent deux RECTANGLES de cent quatre points
 * sur quarante-huit, identiques entre eux, et la ligne latine garde ses dix-huit points. Le mot
 * << illisible en conduite >> est le reproche d'origine, deux documents de suite : c'est la
 * lisibilite qu'on sauve, et c'est la forme carree qu'on perd. Le carre n'a jamais ete demande
 * POUR LUI-MEME — il vient de l'epoque ou le bouton portait << DZ >>.
 *
 * CE QUE CES CENT POINTS NE TOUCHENT PAS. La colonne de navigation n'a pas de largeur imposee :
 * elle prend celle de son plus large enfant et centre les autres (voir NavigationOverlay). En
 * portrait, la camera est calee a `left: 0` et le vehicule reste au milieu de l'ecran, soit
 * vers 180 points sur un telephone courant — la colonne s'arrete a 116. Aucun recouvrement.
 *
 * ================================================================================
 * LES COULEURS D'IDENTITE — point 1 du 22 novembre, conserve mot pour mot
 * ================================================================================
 *
 *   << Bouton Derija (vert WIN) : fond vert fonce, texte dore, bordure verte. Bouton
 *   Tamazight : fond brun-rouge berbere, texte dore, bordure doree. >>
 *
 * CE PARAGRAPHE N'EST PLUS CELUI QUI DECIDE, ET IL RESTE ECRIT ICI POUR QU'ON SACHE POURQUOI.
 *
 * La maquette de la relance v3 (page 3) dessine les deux boutons, et elle les dessine
 * IDENTIQUES : meme fond vert, meme bordure doree, meme texte blanc. Les pixels de cette page
 * ont ete releves un par un — fond (29, 96, 63), bordure (200, 135, 14), texte (255, 255, 255)
 * — et sa legende dit << meme carre >>, << meme taille >>. Le brun-rouge berbere et le texte
 * dore du 22 novembre viennent d'un document plus ancien, et le client a demande le 27
 * novembre que ce soit la maquette qui soit reproduite << telle qu'elle est >>.
 *
 * On suit donc la maquette, et on le dit : c'est un choix entre deux de ses documents, pas une
 * initiative. La difference de l'etat ACTIF (bordure d'un or plus clair) est en plus, pas a la
 * place : sans elle, rien a l'ecran ne dirait quelle langue est allumee.
 */

/**
 * ================================================================================
 * LE CARRE DE 72, ET CE QU'IL REMPLACE — CORRECTION 3 DU 28 NOVEMBRE
 * ================================================================================
 *
 *   << Probleme : boutons trop larges/hauts vs autres boutons de la colonne gauche.
 *   Solution : meme taille que vitesse courante, limite vitesse, bouton cadrage -> 72x72dp.
 *   Texte conserve. [...] textSize ligne 1 : 13sp · ligne 2 : 11sp. Le texte sur 2 lignes est
 *   conserve. Ne pas fusionner les lignes. >>
 *
 * CECI ANNULE LE 104 x 48 DU 25 NOVEMBRE, ET C'EST LUI QUI L'ANNULE. Le rectangle venait d'une
 * arithmetique honnete : << Tamazight >> fait neuf lettres, et a dix-huit points — le minimum
 * que son document d'alors imposait — il lui faut quatre-vingt-onze points de large. Un carre
 * de 52 etait impossible. Il a regarde le resultat a l'ecran et a tranche autrement : treize
 * points au lieu de dix-huit, et le carre redevient possible.
 *
 * L'ARITHMETIQUE REFAITE AVEC SES CHIFFRES : neuf lettres a 13 points font environ 65,5 points
 * (0,56 point de large par point de haut, pour une graisse 800). Le carre en offre 72 moins six
 * de marges, soit 66. Cela passe, de justesse, et les garde-fous de Text font le reste :
 * `adjustsFontSizeToFit` reduit jusqu'a 80 % si une police systeme est plus large, et
 * `allowFontScaling={false}` empeche un reglage d'accessibilite de tout faire deborder.
 */
/**
 * ================================================================================
 * LE CARRE FAIT LA TAILLE DE TOUTE LA COLONNE — CAPTURE D'ARSANNE, 29 NOVEMBRE
 * ================================================================================
 *
 *   << Les trois boutons sont alignes avec la meme taille. >>
 *
 * IL A FALLU UNE CAPTURE DE L'ECRAN REEL POUR VOIR L'ERREUR. Le document du 28 novembre ecrit
 * << 72x72dp >>, et 72 avait ete applique mot pour mot. Mais sa phrase complete est << meme
 * taille que vitesse courante, limite vitesse, bouton cadrage >> : le 72 n'est pas une mesure,
 * c'est une SUPPOSITION sur la taille des autres. Chez nous ces trois-la font 58, 50 et 48.
 * Appliquer 72 a donc fait exactement l'inverse de la demande — ces deux carres sont devenus
 * les plus gros de la colonne, et sa capture le montre sans discussion.
 *
 * La taille vient donc desormais de la colonne elle-meme, et d'un seul endroit :
 * navigation/tailleColonne.ts, ou le choix de 58 est explique.
 */
const LARGEUR = TAILLE_PASTILLE;
/** Et sa hauteur. Le meme nombre deux fois : c'est ce que << carre >> veut dire. */
const HAUTEUR = TAILLE_PASTILLE;

/**
 * LES DEUX LIGNES RETRECISSENT AVEC LE CARRE, ET C'EST DE L'ARITHMETIQUE, PAS UN GOUT.
 *
 * Le document demandait 13sp et 11sp POUR UN CARRE DE 72. Le carre fait maintenant CINQUANTE-DEUX
 * (il valait 58 ; arsanne a demande sur capture qu'il retrecisse << un petit peu >>, et
 * navigation/tailleColonne.ts porte le calcul). Cinq points sont pris par la bordure epaisse des
 * deux cotes : il reste 47 points de large.
 *
 * Le mot le plus long des deux carres decide de la taille, et depuis le 14 decembre c'est
 * << Tamaziɣt >> : HUIT lettres, et non plus les neuf de << Tamazight >>. Roboto Bold demande
 * environ 0,56 point de large par point de haut, soit 8 x 0,56 = 4,48 points de large par point
 * de taille. Le maximum tenable est donc 47 / 4,48 = 10,49 points.
 *
 * DIX, ET NON 10,49 : on garde la meme demi-marge qu'aux tailles precedentes, parce que le 0,56
 * est une moyenne et qu'une police systeme peut etre un peu plus large. A dix points le mot
 * demande 44,8 points contre 47 disponibles. `adjustsFontSizeToFit` reste en place par-dessus,
 * comme dernier filet.
 *
 * LA LIGNE A DONC GRANDI D'UN POINT LE JOUR OU LE MOT A PERDU UNE LETTRE, et ce n'est pas une
 * initiative : c'est l'application mecanique de la regle ecrite ci-dessus, celle qui dit que
 * la ligne latine prend toute la place que le carre lui laisse. Elle valait 10 quand la
 * pastille faisait 58, 9 quand elle est tombee a 52, et elle revient a 10 maintenant que le
 * mot est plus court. Le carre, lui, n'a pas bouge d'un point.
 *
 * C'EST UN ECART AU DOCUMENT, ET IL EST ASSUME : on ne peut pas tenir a la fois << 13sp >> et
 * << meme taille que les autres boutons >>, les deux se contredisent des lors que les autres
 * font 52. Sa capture du 29 novembre tranche en faveur de la taille.
 */
const TAILLE_LATIN = 10;
/** La seconde ligne, en ecriture native. Elle garde SON RAPPORT A LA PREMIERE — 0,85 : c'est le
 *  rapport qui fait le dessin, pas le nombre. Elle suit donc la premiere a chaque fois, et elle
 *  n'est de toute facon pas celle qu'on lit en roulant. */
const TAILLE_NATIVE = 8.5;

/* ================================================================================
 * LES COULEURS, RELEVEES AU PIXEL SUR LA MAQUETTE DE LA PAGE 5 — 29 NOVEMBRE
 * ================================================================================
 *
 *   << Le bouton Derija va avoir un background vert. Le background de Tamazight va avoir un
 *   background dore. Tu appliques le meme design qui est a droite. >>
 *
 * LES DEUX CARRES NE SONT PAS JUMEAUX, ET C'EST UNE CORRECTION DE MA PART. Ils avaient ete
 * rendus identiques — meme vert, meme texte blanc — sur la foi d'une maquette lue de travers,
 * et le brun du Tamazight avait disparu a cette occasion. La colonne << APRES >> de sa page 5,
 * sondee pixel par pixel, montre deux fonds DIFFERENTS, et c'est ce qu'il vient de confirmer.
 *
 * Les valeurs ci-dessous sortent de son image, telles quelles, et non d'un choix. */

/** Le fond du carre Derija. Releve dans la maquette : (26, 92, 55). */
const VERT_DERIJA = '#1A5C37';
/** Le texte du carre Derija, ses deux lignes. Releve : un or franc, autour de (212, 160, 23). */
const TEXTE_DERIJA = '#D4A017';
/** Le fond du carre Tamazight : l'or sombre, le << dore >> de sa phrase. Releve : (122, 80, 16). */
const OR_TAMAZIGHT = '#7A5010';
/** Le texte du carre Tamazight, ses deux lignes. Releve : du blanc sur le fond sombre. */
const TEXTE_TAMAZIGHT = '#FFFFFF';
/** La bordure doree, commune aux deux carres — l'or #C8880E de la fiche VIP. */
const OR_MAQUETTE = '#C8880E';

type Identite = {
  langue: Language;
  /** Ligne 1 : la phonetique latine, celle qui se lit en roulant. */
  latin: string;
  /** Ligne 2 : l'ecriture native, pleine et entiere. */
  native: string;
  fond: string;
  texte: string;
  bord: string;
};

/**
 * LES DEUX BOUTONS, DANS L'ORDRE OU ILS SONT EMPILES.
 *
 * << Carre Tamazight EN DESSOUS de Derija >>, et le darija d'abord pour la raison que le client
 * donnait deja le 22 novembre : << Derija en 1er car langue la plus parlee en Algerie >>.
 *
 * L'ECART D'ORTHOGRAPHE ENTRE SES DOCUMENTS A ETE TRANCHE LE 14 DECEMBRE, PAR LUI.
 *
 * Ce bouton ecrivait << Tamazight >> parce que le document qui le commande l'ecrivait ainsi ;
 * la pastille de l'accueil ecrivait << Tamazirt >>, puis << Tamaziyt >>, parce que c'est ce
 * qu'il avait dicte la. Trois affichages, trois orthographes, pour une seule langue : l'ecart
 * lui a ete signale plutot que tranche seul, et il a repondu.
 *
 *   << Notre affichage de la langue, je veux que tu ecris comme celui-ci : "Tamaziɣt". >>
 *
 * LES TROIS ENDROITS DISENT DONC LE MEME MOT, avec le gamma latin : ce carre, la pastille de
 * l'accueil (Header.tsx) et le mot que le bouton tournant annonce (i18n/cycleLangue.ts). Un
 * verificateur les compare desormais entre eux, pour qu'ils ne puissent plus diverger.
 */
const BOUTONS: readonly Identite[] = [
  {
    langue: 'dz',
    latin: 'Derija',
    native: 'دارجة',
    fond: VERT_DERIJA,
    texte: TEXTE_DERIJA,
    bord: OR_MAQUETTE,
  },
  {
    langue: 'kab',
    latin: 'Tamaziɣt',
    /* TIFINAGH, l'alphabet officiel, et l'orthographe corrigee le 18 novembre : ⵜⴰⵎⴰⵣⵉⵖⵜ
     * (Tamaziɣt) nomme la LANGUE, la ou ⴰⵎⴰⵣⵉⵖ (Amaziɣ) nomme la personne. */
    native: 'ⵜⴰⵎⴰⵣⵉⵖⵜ',
    /* UN FOND DORE, ET NON LE VERT DE DERIJA. Les deux carres avaient ete rendus jumeaux ; la
     * maquette de la page 5 et sa consigne du 29 novembre les veulent distincts, et c'est le
     * FOND qui les distingue — on reconnait le bouton a sa couleur avant de lire le mot, ce
     * qui est tout ce qu'on peut faire au volant. */
    fond: OR_TAMAZIGHT,
    texte: TEXTE_TAMAZIGHT,
    bord: OR_MAQUETTE,
  },
];

/* L'OR PLUS CLAIR DE LA LANGUE EN COURS A ETE RETIRE LE 30 NOVEMBRE. Il distinguait le bouton
 * actif par la TEINTE ; arsanne demande une bordure doree << toujours la meme couleur >> sur les
 * deux carres. La langue en cours se lit desormais a l'EPAISSEUR du trait, 2,5 points contre
 * 1,5 — visible, et sans seconde couleur. */

type Props = {
  /**
   * LES COULEURS DU THEME NE SERVENT PLUS A CES DEUX BOUTONS, et la propriete reste pourtant.
   *
   * Elle servait au rouge de la voix coupee, retire le 30 novembre. Les deux carres portent
   * maintenant des couleurs RELEVEES SUR LA MAQUETTE, qui ne doivent justement pas suivre le
   * theme : leur identite est la meme de jour comme de nuit. La propriete est conservee parce
   * que l'ecran la passe deja et qu'un composant de la colonne peut en avoir besoin demain ;
   * la retirer obligerait a toucher NavigationOverlay pour rien.
   */
  colors?: Palette;
};

/**
 * RACCOURCI TAMAZIGHT / DERIJA PENDANT LE TRAJET — point 6 du 21 novembre, deux boutons depuis
 * la relance v3.
 *
 * DEUX GESTES PAR BOUTON, et c'est le document du 21 novembre qui les demande ainsi : appui
 * court pour la langue, appui long pour couper la voix. Le second geste ne rajoute aucun etat a
 * l'application — il appelle l'interrupteur de voix QUI EXISTE DEJA dans les reglages
 * (`toggleVoiceGuidance`), si bien qu'une voix coupee ici se retrouve coupee la-bas, et se garde
 * d'un lancement a l'autre. C'etait la seule facon de ne pas avoir deux verites sur le meme
 * sujet. L'appui long est porte par LES DEUX boutons : le conducteur ne doit pas avoir a se
 * souvenir duquel.
 *
 * CE QUE LE DOCUMENT ANNONCE ET QUE L'APPLICATION NE PEUT PAS TENIR : << Clic Derija ->
 * voix/texte arabe >>. L'audio darija n'a jamais ete enregistre — les deux envois du locuteur ne
 * contiennent que du kabyle (voir Header.tsx, meme constat au 18 novembre). L'appui sur Derija
 * change donc la langue des TEXTES et affiche le message de bienvenue ECRIT, sans rien
 * annoncer a voix haute. Jouer autre chose — une synthese, un clip voisin — irait contre la
 * regle qui tient depuis le 9 novembre : en tamazight, les enregistrements ou rien. Le jour ou
 * les fichiers arrivent, une ligne suffit.
 *
 * POURQUOI L'ETAT DU CYCLE VIT DANS UN `useRef` ET NON DANS UN `useState`. Il ne se dessine
 * nulle part : seul l'etat allume depend de la langue active, et celle-la, i18next l'annonce de
 * son cote. Le garder dans un etat ferait un rendu de plus par appui, sur l'ecran ou chaque
 * rendu compte le plus.
 */
export const BoutonLangueNav = memo(function BoutonLangueNav(_: Props) {
  const { i18n, t } = useTranslation();
  const voixActive = useSession((s) => s.voiceGuidanceEnabled);
  const basculerVoix = useSession((s) => s.toggleVoiceGuidance);
  const cycle = useRef<EtatCycle>(AU_REPOS);
  /* Un simple compteur pour redessiner apres un appui : la langue change bien, mais le PALIER
   * du cycle, lui, ne traverse pas i18next. */
  const [, redessiner] = useState(0);

  const actuelle = (i18n.language as Language) ?? 'fr';

  const appui = (cible: Language) => {
    const { etat, langue } = appuiDirect(cycle.current, actuelle, cible);
    cycle.current = etat;
    changeLanguage(langue);
    /* LA BIENVENUE KABYLE ET DERIJA, comme sur l'accueil : c'est le premier mot qu'on entend
     * dans sa langue. Le darija s'ajoute le 8 decembre (section A4 du client), le jour ou son
     * clip existe — jusqu'au 7, les envois du locuteur ne contenaient que du kabyle.
     *
     * ON LA SAUTE QUAND LA VOIX EST COUPEE, et c'est le detail qui compte ici plus qu'ailleurs :
     * l'appui LONG sur ce meme bouton vient d'etre fait pour couper le son. Jouer la bienvenue
     * juste apres rendrait le geste inoperant sous les doigts de celui qui l'a fait. */
    if (langue === 'kab' && voixActive) jouerClips(['bienvenue']);
    if (langue === 'dz' && voixActive) jouerClipsDz(['bienvenue']);
    /* LE MESSAGE DE BIENVENUE ECRIT, DANS LA LANGUE CHOISIE. C'est ce que le document appelle
     * << texte >>, et c'est la seule part du << voix + texte >> que le darija puisse tenir. */
    if (Platform.OS === 'android') {
      ToastAndroid.show(i18n.t('app.bienvenue', { lng: langue }), ToastAndroid.SHORT);
    }
    redessiner((n) => n + 1);
  };

  const appuiLong = () => {
    if (voixActive) arreterClips(); // on coupe AUSSI l'annonce en cours, pas seulement la suivante
    basculerVoix();
    /**
     * LE MESSAGE EPHEMERE QUE DEMANDE LE DOCUMENT (<< Audio desactive >> / << Audio reactive >>).
     *
     * IL NE REMPLACE PAS LA BORDURE ROUGE, IL LA COMPLETE, et c'est la bordure qui compte : un
     * message disparait en deux secondes, et le conducteur qui regarde la route a ce
     * moment-la ne saura jamais si son appui long a ete compris. L'etat doit se lire en
     * permanence sur le bouton. Le message, lui, confirme le geste a celui qui regardait.
     *
     * `ToastAndroid` n'existe que sur Android : c'est la seule plateforme sur laquelle WIN est
     * distribue, et le garde evite une erreur si cela change un jour.
     */
    if (Platform.OS === 'android') {
      ToastAndroid.show(t(voixActive ? 'nav.audioCoupe' : 'nav.audioRetabli'), ToastAndroid.SHORT);
    }
  };

  return (
    <>
      {BOUTONS.map((bouton) => {
        const actif = actuelle === bouton.langue;
        /* ================================================================================
         * LA BORDURE EST DOREE, TOUJOURS — CONSIGNE D'ARSANNE DU 30 NOVEMBRE
         * ================================================================================
         *
         *   << Le bouton Derija, on va ajouter la couleur du texte et le border : les deux
         *   couleurs sont la meme, l'or. Et le bouton Tamazight, la couleur du texte sera
         *   blanc et le border sera de l'or. >>
         *
         * CE QUE SA CAPTURE MONTRAIT, ET QUI N'ETAIT PAS UN DEFAUT. Les deux carres y ont une
         * bordure ET un texte ROUGES. C'est l'etat << voix coupee >> du 22 novembre : le rouge
         * passait devant toutes les autres couleurs, texte compris. Le reglage etait donc
         * invisible tant que le son restait coupe — ce qui est son cas sur les trois captures.
         *
         * LE ROUGE EST RETIRE D'ICI, ET L'ETAT N'EST PAS PERDU POUR AUTANT : la colonne de
         * droite porte un bouton de son dedie, barre de rouge quand la voix est coupee, visible
         * sur sa propre capture. L'information etait donc ecrite deux fois, et la seconde
         * ecrasait un design valide. L'appui long continue de couper le son, et le message
         * ephemere continue de confirmer le geste.
         *
         * LA LANGUE EN COURS SE LIT MAINTENANT A L'EPAISSEUR, ET NON A LA TEINTE. Il demande
         * une bordure doree << toujours la meme couleur >> ; distinguer le bouton actif par un
         * or plus clair contredirait cette phrase. Le trait passe donc de 1,5 a 2,5 points, ce
         * qui se voit sans changer la couleur. */
        const bord = bouton.bord;
        const epaisseur = actif ? 2.5 : 1.5;
        return (
          <Pressable
            key={bouton.langue}
            onPress={() => appui(bouton.langue)}
            onLongPress={appuiLong}
            accessibilityRole="button"
            accessibilityState={{ selected: actif }}
            accessibilityLabel={`${bouton.latin} — ${bouton.native}`}
            accessibilityHint={t('nav.langueRaccourciAide')}
            style={[
              styles.bouton,
              { backgroundColor: bouton.fond, borderColor: bord, borderWidth: epaisseur },
            ]}
          >
            <View style={styles.lignes}>
              {/* LA LIGNE LATINE, ET TROIS GARDE-FOUS PLUTOT QU'UN — point A du correctif v2,
                  garde tel quel parce que le defaut qu'il repare n'a pas disparu avec le carre.
                  `numberOfLines={1}` interdit le repli (<< "Tamazigh" + "t" sur une 2e ligne ->
                  illisible en conduite >>), `adjustsFontSizeToFit` reduit le mot au lieu de le
                  couper si la place manque quand meme, et `allowFontScaling={false}` est le
                  garde-fou QUI EXPLIQUE CE QU'ON AVAIT VU : un telephone regle sur une grande
                  police multiplie la taille par 1,15 ou 1,3, et le calcul tombe. Le bouton est
                  de taille FIXE — la police ne peut pas grandir sans le casser. */}
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                allowFontScaling={false}
                style={[styles.latin, { color: bouton.texte }]}
              >
                {bouton.latin}
              </Text>
              {/* L'ECRITURE NATIVE, EN DESSOUS ET ENTIERE. Elle n'est pas la pour etre lue en
                  roulant — la ligne latine est la pour cela — mais parce que c'est la langue
                  telle qu'elle s'ecrit. */}
              <Text
                numberOfLines={1}
                allowFontScaling={false}
                style={[styles.native, { color: bouton.texte }]}
              >
                {bouton.native}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </>
  );
});

const styles = StyleSheet.create({
  bouton: {
    width: LARGEUR,
    height: HAUTEUR,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  /* AUCUNE MARGE LATERALE INTERIEURE, ET C'EST UN CALCUL, PAS UN OUBLI.
   *
   * << Tamazight >> fait neuf lettres ; a treize points de Roboto Bold (0,56 point de large par
   * point de haut) le mot demande 65,5 points. Le carre en offre 72, dont cinq sont pris par la
   * bordure epaisse des deux cotes : il reste 67. Trois points de marge de chaque cote le
   * feraient deborder de quatre points et demie.
   *
   * CE N'EST PAS SERRE AU POINT D'ETRE FRAGILE : le 0,56 est volontairement pessimiste (les
   * lettres de << Tamazight >> sont etroites — un i, un t, un z), et `adjustsFontSizeToFit`
   * avec `minimumFontScale={0.8}` rattrape une police systeme plus large sans jamais couper le
   * mot. */
  lignes: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 0 },
  /* DIX-HUIT POINTS : le minimum ecrit dans le document, et la raison pour laquelle le bouton
   * n'est plus carre. L'arithmetique est en tete de fichier. */
  /* LES INTERLIGNES SUIVENT LES POLICES, ET CE N'EST PAS DECORATIF : les deux lignes empilees
   * plus leurs interlignes doivent entrer dans le carre moins sa bordure, soit 47 points a 52.
   * A 16 + 15 = 31 elles y entraient deja largement ; a 14 + 13 = 27 le bloc reste centre et
   * les deux mots gardent leur air. Le rapport des deux lignes est conserve. */
  latin: { fontSize: TAILLE_LATIN, lineHeight: 14, fontWeight: '800', textAlign: 'center' },
  native: { fontSize: TAILLE_NATIVE, lineHeight: 13, fontWeight: '700', textAlign: 'center' },
});
