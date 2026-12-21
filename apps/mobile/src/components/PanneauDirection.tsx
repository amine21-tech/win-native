import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { FlecheManoeuvre } from './FlecheManoeuvre';
import { HaloFleche } from './HaloFleche';
import { PetiteFlecheActive } from './PetiteFlecheActive';
import { useHaloVerrou } from './useHaloVerrou';
import { seuilClignotementM } from '../navigation/grandAxe';
import { BLANC_FLECHE, OR_FLECHE } from '../navigation/haloFleche';
import { flecheBlancheOpposee } from '../navigation/flecheOpposee';
import { estRondPoint } from '../navigation/gestes';
import { TAILLE_MINIATURE } from '../navigation/petitesFleches';
import { localizedInstruction, roadRef } from '../navigation/instructions';
import type { Maneuver } from '../navigation/routing';
import { formatDistance, type Language } from '../shared';
import { radius, spacing } from '../theme';

/**
 * LA CONSIGNE DE DIRECTION, DANS LE BANDEAU DU HAUT — correction du 1er novembre.
 *
 * TROISIEME POSITION, ET LA BONNE. La consigne vivait dans le bandeau depuis la v83. Le point
 * 16.A du 29 octobre l'a descendue en bas de l'ecran, avec une fleche de 80 points. La
 * correction P1 du 31 l'a remontee en haut, mais dans SON PROPRE CADRE, pose sous le bandeau.
 * Le client a essaye au volant et le dit sans detour : ce cadre vert gene toute la navigation.
 *
 * Il a raison, et l'erreur etait de ne lire P1 qu'a moitie. Deux cadres verts l'un sous
 * l'autre, c'est deux fois le meme objet : le regard doit choisir lequel lire, et pendant ce
 * temps il n'est pas sur la route. Ensemble ils mangeaient le tiers superieur de la carte,
 * c'est-a-dire exactement la portion qu'on regarde en conduisant — celle qui est DEVANT.
 *
 * La consigne n'est donc plus un panneau pose sous le bandeau : elle est DEDANS, avec l'heure
 * courante, la distance restante et l'heure d'arrivee. Un seul cadre, une seule lecture. C'est
 * ce que le client demande mot pour mot : << il doit etre integre au cadre du haut, il ne doit
 * pas etre separe >>.
 *
 * CE COMPOSANT N'A DONC PLUS DE POSITION NI DE FOND. Il ne se place plus lui-meme et ne porte
 * plus ni couleur, ni coins arrondis, ni ombre : il prend ceux du bandeau qui l'accueille, ce
 * qui est la difference entre etre integre et etre pose dessus. C'est aussi pour cela qu'il
 * reste un fichier a part plutot que de retourner dans NavigationOverlay : la consigne a sa
 * propre logique — deuxieme manoeuvre, ecusson de route, nom de rue — et elle a deja change de
 * place trois fois.
 *
 * CE QUE LES ALLERS-RETOURS ONT LAISSE DE BON : la fleche de 80 points, dessinee et non
 * empruntee a une police ; le nom de la rue ; la deuxieme consigne quand deux virages
 * s'enchainent. Ces trois-la venaient du point 16 et n'ont jamais eu de rapport avec la
 * position.
 *
 * LE NOM DE RUE EST LA NOUVEAUTE REELLE. L'ancien bandeau disait << Tournez a gauche >> ; il
 * dit maintenant << Tournez a gauche >> ET sur quelle rue. C'est ce qui permet de verifier
 * qu'on tourne au bon endroit quand deux rues se suivent a vingt metres — exactement le cas ou
 * une fleche seule ne suffit pas.
 *
 * LA DEUXIEME CONSIGNE, EN PLUS PETIT DESSOUS, n'apparait que quand elle est PROCHE. L'afficher
 * toujours ferait lire deux instructions a chaque instant, et la premiere y perdrait son
 * evidence ; ne jamais l'afficher laisserait le conducteur s'engager dans une rue sans savoir
 * qu'il en ressort trente metres plus loin.
 */

const TAILLE_FLECHE = 80;

/**
 * Au-dela, la manoeuvre suivante n'est plus << proche >> et n'a pas a etre annoncee.
 *
 * Trois cents metres : a 50 km/h c'est une vingtaine de secondes, le temps de faire la
 * premiere manoeuvre et d'aborder la seconde sans surprise.
 */
/**
 * LA FLECHE DU BANDEAU CLIGNOTE 500 M AVANT LA MANOEUVRE — point F.2 du 18 novembre.
 *
 * << La fleche doit clignoter 500 m avant chaque manoeuvre, UNIQUEMENT sur autoroute et route
 * nationale. La fleche qui clignote doit etre la BONNE (droite, gauche, etc.). >>
 *
 * CE N'EST PAS LA RANGEE DE VOIES, et c'est ce qui manquait. La rangee de tuiles clignotait
 * deja ; la grande fleche de la consigne, elle, restait fixe. Or c'est elle qu'on regarde —
 * elle fait quatre-vingts points, les tuiles en font trente-deux.
 *
 * MEMES VALEURS QUE LA RANGEE : de 1,0 a 0,2 en 500 ms, aller-retour, sans fin. Deux objets
 * qui clignotent cote a cote a des rythmes differents se disputeraient le regard.
 *
 * ET PLUS SEULEMENT SUR GRAND AXE — POINT E DU CORRECTIF v2, ET C'EST LE BUG QU'IL DECRIT.
 *
 *   << Bug : pour certaines destinations la fleche clignote, pour d'autres non (meme route). >>
 *   << Gauche, droite, tout droit, bifurcation — TOUTES les directions declenchent le
 *   clignotement. >>
 *
 * LA CAUSE ETAIT ICI, ET ELLE EXPLIQUE EXACTEMENT CE QU'IL A VU. La condition de grand axe se
 * decide sur deux choses : le drapeau `highway` de Valhalla, et le NOM de la voie de la
 * manoeuvre. Sur une meme route, deux destinations differentes donnent deux manoeuvres
 * differentes : l'une a << RN 12 >> dans son nom de voie, l'autre a un nom vide — la plupart des
 * voies algeriennes n'etant pas nommees dans OpenStreetMap. La premiere clignotait, la seconde
 * non. Meme route, meme conducteur, meme vitesse : le seul ecart etait un nom de rue manquant
 * dans la base.
 *
 * ET LA RAISON QUI JUSTIFIAIT CE FILTRE A DISPARU D'ELLE-MEME. On ecrivait : << en ville, les
 * manoeuvres s'enchainent a chaque carrefour et une fleche qui clignote en permanence cesse
 * d'alerter >>. C'etait vrai quand le seuil valait 500 m partout. Depuis le point 6 du
 * 22 novembre, le seuil en agglomeration est de 50 m : la fleche ne clignote plus qu'a cinquante
 * metres du carrefour, c'est-a-dire a l'endroit et au moment ou elle designe le bon. Le filtre
 * de grand axe ne protegeait donc plus de rien, et il cassait une destination sur deux.
 *
 * LA RANGEE DE VOIES, ELLE, GARDE SON FILTRE, et ce n'est pas un oubli. Le client a ecrit le
 * 3 novembre, et n'est jamais revenu dessus : << elle NE s'active PAS sur les virages normaux en
 * ville, les carrefours classiques, les ronds-points >>. Son point E demande que les deux
 * fleches CLIGNOTENT, pas que la rangee de voies s'affiche partout — ce sont deux exigences
 * differentes, et la seconde a deja sa reponse ecrite.
 */
/**
 * CINQ CENTS METRES N'EST PLUS UNE CONSTANTE — point 6 du 22 novembre.
 *
 * << Les fleches clignotent 500 m avant meme sur une RN en ville. Anticipation trop precoce en
 * ville, confusion avec les autres carrefours. >> Le seuil vaut desormais 50 m en
 * agglomeration et 500 m ailleurs ; il se calcule dans `distanceAnticipation`, a partir de la
 * limite reglementaire du troncon. Le RYTHME du clignotement, lui, n'a pas bouge d'une
 * milliseconde — c'est la consigne du document : << uniquement le seuil de declenchement >>.
 */
/* LE RYTHME ET L'HORLOGE SONT AILLEURS, ET C'EST LA CORRECTION « SYNCHRO » DU 28 NOVEMBRE.
 * Les deux nombres vivaient ici, et une copie identique vivait dans LaneGuidance ; chaque
 * composant lancait en plus sa propre animation. Voir useClignotementPartage.ts : une seule
 * horloge pour les deux fleches, donc plus de phase a accorder. */

const SUIVANTE_PROCHE_M = 300;

type Props = {
  maneuver: Maneuver | null;
  /** Manoeuvre d'apres : affichee en petit si elle suit de pres. */
  suivante: Maneuver | null;
  distanceM: number | null;
  /** Distance entre la manoeuvre en cours et la suivante, pour decider de l'afficher. */
  ecartSuivanteM: number | null;
  lang: Language;
  arrived: boolean;
  /**
   * L'ARRIVEE EST-ELLE DEJA ANNONCEE AILLEURS ? — maquette << Photo a l'arrivee >>, decembre.
   *
   * Sa maquette met << Vous etes arrive >> et le bouton << Terminer >> DANS LA CARTE PHOTO.
   * Quand cette carte est a l'ecran, ce panneau se tait a l'arrivee plutot que d'ecrire la
   * meme phrase vingt points plus bas : la nouvelle ne se lit pas deux fois.
   *
   * IL NE CHANGE RIEN AU RESTE DU TRAJET, et rien non plus quand la carte n'existe pas — la
   * valeur par defaut est `false`, et c'est l'affichage d'avant decembre, mot pour mot.
   */
  arriveeAilleurs?: boolean;
  /**
   * Limite reglementaire du troncon en cours, en km/h — point 6 du 22 novembre.
   *
   * ELLE NE SERT PAS A L'AFFICHER ICI mais a savoir si l'on est EN VILLE : c'est le critere du
   * document (<< maxspeed <= 50 km/h >>), et cette limite est la seule source de la reponse
   * Valhalla qui le dise. `null` quand elle est inconnue — le seuil tombe alors a cinquante
   * metres, << agglomeration supposee >> (point E du correctif v2). Voir `distanceAnticipation`.
   *
   * ELLE NE SUFFIT PLUS A ELLE SEULE — correctif Fleches. Une nationale taguee 100 km/h au
   * milieu d'une ville se lisait << rase campagne >>, et une sortie d'autoroute non taguee se
   * lisait << ville >>. Les deux proprietes qui suivent reparent chacun de ces deux cas, et
   * le seuil se decide maintenant dans `seuilClignotementM`, pour les DEUX fleches a la fois.
   */
  limiteKmh?: number | null;
  /** Du bati autour du vehicule ? C'est ce qui corrige la RN 68 en ville (bug 1). */
  agglomeration?: boolean | null;
  /** A-t-on roule lentement pendant les vingt dernieres secondes ? Voir
   *  vitesseAgglomeration.ts — c'est la methode proposee par le client le 27 novembre, celle
   *  qui fonctionne la ou la carte ne contient rien. */
  aggloVitesse?: boolean | null;
  /** La limite REELLEMENT taguee (niveau 1 de la cascade du 28 novembre), ou `null`. */
  limiteTagueeKmh?: number | null;

  /** Classe de route lue sur la carte : c'est ce qui corrige la sortie non taguee (bug 3). */
  classeRoute?: string | null;
};

export function PanneauDirection({
  maneuver,
  suivante,
  distanceM,
  ecartSuivanteM,
  lang,
  arrived,
  arriveeAilleurs = false,
  limiteKmh,
  agglomeration,
  aggloVitesse,
  limiteTagueeKmh,
  classeRoute,
}: Props) {
  const { t } = useTranslation();

  /* L'ANIMATION TOURNE EN PERMANENCE ET SON OPACITE EST APPLIQUEE OU NON.
   *
   * CES DEUX HOOKS SONT DECLARES AVANT LE RETOUR DE L'ARRIVEE, ET C'EST LA TOUT LE SUJET.
   * Ils etaient apres, sous le commentaire qui disait qu'ils etaient avant. A l'arrivee le
   * composant executait deux hooks, puis a la manoeuvre suivante il en executait quatre :
   * React compte les hooks, en trouvait plus qu'au rendu precedent, et levait
   * << Rendered more hooks than during the previous render >>. L'exception demontait l'arbre
   * entier — ecran noir au volant, au moment ou le conducteur avait le plus besoin de sa
   * carte. Le 20 novembre, c'est ce qui est arrive sur le telephone de test.
   *
   * L'HORLOGE DU HALO A REMPLACE CELLE DU CLIGNOTEMENT — correctif Aadou, correction 1.
   * Elle n'est plus appelee ici : elle vit dans `HaloFleche`, qui n'est monte que dans la zone
   * de declenchement. Le piege des hooks ne revient pas pour autant, parce que ce composant-ci
   * n'en declare plus aucun de ce cote : il n'y a plus de hook a declarer avant le retour de
   * l'arrivee, donc plus de compte a tenir. */

  /* LE SEUIL SE CALCULE, IL N'EST PLUS ECRIT : 50 m en agglomeration, 500 m ailleurs. La
   * condition de GRAND AXE est inchangee - en ville hors nationale, la fleche ne clignote
   * toujours pas du tout.
   *
   * LE MEME APPEL, MOT POUR MOT, QUE DANS LA RANGEE DE VOIES - exigence du document :
   * << Grande fleche + Petite fleche = meme fonction. >> Le verificateur compare les deux
   * lignes caractere par caractere, pour qu'elles ne puissent plus diverger.
   *
   * `surAutoroute` n'est PAS passe ici, alors que la fonction l'accepte : le drapeau de
   * Valhalla porte sur la manoeuvre a venir, pas sur le troncon sous les roues, et c'est le
   * second qui dit a quelle distance prevenir. La classe de route lue sur la carte dit la
   * meme chose et la dit mieux. La rangee de voies, elle, ne le passe pas non plus.
   *
   * IL REMONTE AVANT LE RETOUR DE L'ARRIVEE, et c'est le verrou qui l'y oblige : `useHaloVerrou`
   * est un CROCHET, et la regle ecrite le 20 novembre vaut pour lui comme pour les autres -
   * tout crochet se declare avant ce retour, sans quoi React en compte un nombre different
   * d'un rendu au suivant et demonte l'arbre. Le calcul lui-meme n'a pas change d'un caractere. */
  const seuilM = seuilClignotementM({ limiteKmh, limiteTagueeKmh, agglomeration, aggloVitesse, classeRoute });

  /* ================================================================================
   * LE HALO S'ETEINT AU VIRAGE, PLUS AU SEUIL - DOCUMENT << FLECHES v2 >>, PAGE 2
   * ================================================================================
   *
   *   << Le halo DEMARRE quand distance <= seuil (50m ou 500m) - inchange. Le halo S'ARRETE
   *   quand le point GPS du virage est DERRIERE nous (begin_shape_index depasse). >>
   *
   * L'ALLUMAGE N'A PAS BOUGE : c'est toujours `distanceM <= seuilM`, passe tel quel au verrou.
   * Seule l'EXTINCTION change, et elle ne regarde plus la distance : `maneuver.shapeIndex` est
   * exactement son `begin_shape_index`, et la manoeuvre affichee change a l'instant ou cet index
   * est depasse (useNavigationSession compare deja `located.segmentIndex >= next.shapeIndex`).
   * Le raisonnement complet est dans navigation/haloFleche.ts, avec le defaut qu'il repare : un
   * seuil qui tombe de 500 a 50 en entrant dans un village eteignait le halo EN PLEINE APPROCHE.
   *
   * `arrived` COUPE LE VERROU, et pas seulement l'affichage : a l'arrivee la manoeuvre peut
   * encore exister, et un halo arme survivrait jusqu'au trajet suivant. */
  const clignoter = useHaloVerrou(arrived ? null : (maneuver?.shapeIndex ?? null), distanceM != null && distanceM <= seuilM);

  /* L'ARRIVEE : le retour anticipe, pose APRES les hooks, jamais avant. */
  if (arrived || !maneuver) {
    /* RIEN DU TOUT QUAND LA CARTE PHOTO PORTE DEJA LA PHRASE. Pas un cadre vide : `null`.
     * Un bloc vide garderait sa hauteur et laisserait une bande verte sous la photo. */
    if (arriveeAilleurs && arrived) return null;
    return (
      <View style={styles.bloc} pointerEvents="none">
        <Text style={styles.arrivee}>🏁  {t('nav.arrived')}</Text>
      </View>
    );
  }

  const montrerSuivante =
    suivante != null && ecartSuivanteM != null && ecartSuivanteM <= SUIVANTE_PROCHE_M;

  /**
   * LA PETITE FLECHE BLANCHE DU COTE OPPOSE — document « Flèches v2 », page 1.
   *
   * ELLE SE CALCULE ICI ET SE DESSINE PLUS BAS, parce que son cote decide de l'ORDRE des deux
   * miniatures dans la rangee. << Regle de position : la petite blanche se place TOUJOURS du
   * cote oppose a la direction jaune. >>
   *
   * `null` QUAND IL N'Y A PAS D'INTERSECTION — un tout droit, un << continuer >>, l'arrivee.
   * C'est sa phrase : << Absente si pas d'intersection (ex: tout droit seul). >> Dessiner une
   * blanche qui monte a cote d'une doree qui monte serait precisement la fleche redondante que
   * la meme page demande de supprimer.
   */
  const blanche = flecheBlancheOpposee(maneuver.type);

  /**
   * LE ROND-POINT N'ALLUME AUCUNE FLECHE — decision du client, 21 decembre 2026.
   *
   *   << Faire en sorte d'eviter que des fleches directionnelles apparaissent au niveau des
   *   ronds-points. Lorsque le trace traverse un rond-point, il n'y aura pas d'indication, il
   *   n'y aura pas de fleche clignotante. >>
   *
   * La raison est dans navigation/gestes.ts : la sortie d'un anneau se COMPTE, elle ne se
   * montre pas, et sa capture du 21 decembre montrait une fleche qui monte tout droit sous la
   * phrase << prenez la 2e sortie >>.
   *
   * CE QUE CELA ETEINT, ET CE QUE CELA GARDE. Eteint : la grande fleche, son anneau pulsant, la
   * petite doree a badge et la petite blanche du cote oppose — tout ce qui montre une
   * direction. Garde : la distance, le numero de route, LA PHRASE avec le numero de sortie, et
   * le nom de la rue. Le conducteur perd un dessin faux et ne perd aucun renseignement.
   *
   * IL N'Y A PAS DE SEUIL EN METRES A ECRIRE. Il parle de cent cinquante metres parce que c'est
   * la que les fleches s'allumaient ; mais la manoeuvre affichee EST deja celle du rond-point
   * bien avant cette distance. Ne rien dessiner tant qu'elle est a l'ecran couvre sa demande
   * entierement, et un seuil de plus serait un nombre a maintenir — et une fleche qui
   * reapparaitrait a cent soixante metres.
   */
  const rondPoint = estRondPoint(maneuver.type);

  /**
   * LES DEUX FLECHES CLIGNOTENT ENSEMBLE — point 1 du 21 novembre.
   *
   * << Les petites fleches clignotent EN MEME TEMPS que la grande. >>
   *
   * La condition est donc calculee UNE FOIS et partagee, au lieu d'etre recopiee. Deux copies
   * de la meme condition finissent par differer d'un chiffre — et deux fleches qui clignotent a
   * contretemps dans le meme bandeau se disputent le regard exactement quand il faut le poser
   * sur la route.
   */
  /* LE SEUIL SE CALCULE, IL N'EST PLUS ECRIT : 50 m en agglomeration, 500 m ailleurs. La
   * condition de GRAND AXE est inchangee — en ville hors nationale, la fleche ne clignote
   * toujours pas du tout. */
  /* LE MEME APPEL, MOT POUR MOT, QUE DANS LA RANGEE DE VOIES — exigence du document :
   * << Grande fleche + Petite fleche = meme fonction. >> Le verificateur compare les deux
   * lignes caractere par caractere, pour qu'elles ne puissent plus diverger.
   *
   * `surAutoroute` n'est PAS passe ici, alors que la fonction l'accepte : le drapeau de
   * Valhalla porte sur la manoeuvre a venir, pas sur le troncon sous les roues, et c'est le
   * second qui dit a quelle distance prevenir. La classe de route lue sur la carte dit la
   * meme chose et la dit mieux. La rangee de voies, elle, ne le passe pas non plus. */

  return (
    <View style={styles.bloc} pointerEvents="none">
      <View style={styles.ligne}>
        {/* ================================================================================
            ELLE DEVIENT DOREE ET PREND SON ANNEAU — CORRECTIF AADOU, CORRECTION 1
            ================================================================================

            << Couleur fleches : jaune dore #FFD700 >> · << halo lumineux pulsant autour des
            fleches >> · << Apres le virage : remettre blanc >>.

            ELLE NE CLIGNOTE PLUS, ET C'EST LE CHANGEMENT. Son opacite descendait a 0,2 une
            demi-seconde sur deux ; sa propre correction du 28 novembre exigeait pourtant
            << alpha = 255 >> sur les fleches DANS TOUS LES ETATS, et celle du 24 interdisait
            toute fleche << reduite en opacite >>. Les deux regles se contredisaient depuis
            quinze jours. Ce qui pulse est desormais l'anneau, pas la fleche : le signal existe
            toujours, et la fleche reste pleine a chaque image.

            LA CONDITION, ELLE, N'A PAS BOUGE D'UN METRE. `clignoter` est le meme calcul qu'au
            28 novembre — cinquante metres en agglomeration, cinq cents ailleurs, et rien du
            tout hors grand axe. Ses deux seuils de la page 1 (<< ≤ 60 km/h : 50 m >>,
            << > 70 km/h : 500 m >>) sont exactement le niveau 1 de cette cascade, deja en
            place. Seule la COUCHE VISUELLE change, comme son document le demande.

            ELLE RESTE AFFICHEE HORS DE LA ZONE, en blanc. Son code Android la cache
            (`View.GONE`) ; appliquer cela ferait disparaitre toute indication de direction sur
            une ligne droite de deux kilometres. */}
        {/* LE CARRE DISPARAIT AVEC SA FLECHE au rond-point : un carre vide de quatre-vingts
            points ressemble a une image qui n'a pas pu se charger, et la phrase — la plus
            longue de toutes, puisqu'elle porte le numero de sortie — recupere sa largeur. */}
        {rondPoint ? null : (
          <View style={styles.carreFleche}>
            {clignoter ? <HaloFleche taille={TAILLE_FLECHE} rayon={TAILLE_FLECHE / 2} /> : null}
            <FlecheManoeuvre
              type={maneuver.type}
              size={TAILLE_FLECHE}
              couleur={clignoter ? OR_FLECHE : BLANC_FLECHE}
            />
          </View>
        )}

        <View style={styles.textes}>
          <View style={styles.distanceLigne}>
            {distanceM != null ? (
              <Text style={styles.distance}>{formatDistance(distanceM)}</Text>
            ) : null}
            {/* La pastille du numero de route, comme sur les panneaux : c'est « N12 » qui est
                ecrit dehors, pas le nom complet de l'autoroute. */}
            {roadRef(maneuver) ? (
              <View style={styles.ecusson}>
                <Text style={styles.ecussonTexte}>{roadRef(maneuver)}</Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.instruction} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>
            {localizedInstruction(maneuver, lang)}
          </Text>

          {/* LE NOM DE RUE, quand Valhalla le connait. Il n'est pas toujours la — une bretelle
              d'autoroute n'a pas de nom —, et une ligne vide vaudrait mieux que rien du tout. */}
          {maneuver.streetName ? (
            <Text style={styles.rue} numberOfLines={1}>
              {maneuver.streetName}
            </Text>
          ) : null}
        </View>
      </View>

      {/* ================================================================================
          LA RANGEE DU BAS PORTE DESORMAIS DEUX MINIATURES — document « Flèches FINAL v2 ».
          ================================================================================

          Elle n'en portait qu'une, celle de la manoeuvre d'APRES, et c'est elle qui clignotait.
          Son document distingue les deux : voir navigation/petitesFleches.ts, qui porte le
          raisonnement complet. */}
      {clignoter || montrerSuivante ? (
        <View style={styles.suivante}>
          {/* LA PETITE FLECHE ACTIVE : << c'est ELLE qui doit clignoter avec la grande >>.
              Elle porte le MEME `type` que la grande fleche — donc la meme direction, pour
              chacune des neuf directions de son tableau — et la MEME VALEUR D'ANIMATION, non
              une seconde boucle : c'est ce qui garantit qu'elles s'eteignent et se rallument
              sur le meme temps.

              ET ELLE N'APPARAIT QU'EN APPROCHANT : << n'est PAS toujours visible — elle
              APPARAIT quand on approche du virage >>. `clignoter` est exactement cette
              condition, celle qui vaut cinquante metres en agglomeration et cinq cents ailleurs.
              La grande fleche, elle, RESTE affichee hors de la zone : son code Android la cache
              (`View.GONE`), mais appliquer cela ferait disparaitre toute indication de
              direction sur une ligne droite de deux kilometres. C'est le badge orange qui
              apparait, pas la direction qui s'efface. */}
          {/* SON ANNEAU EST DANS LE COMPOSANT, et non autour de lui : elle n'existe que dans
              la zone de declenchement, donc elle n'a aucune condition a porter. Les deux
              anneaux lisent la meme valeur de module — << animation synchronisee >>. */}
          {/* LA PAIRE DE MINIATURES SUIT LA GRANDE FLECHE : au rond-point, elles s'eteignent
              avec elle. Les laisser serait garder la fleche clignotante que le client demande
              de retirer, en plus petit. */}
          {clignoter && !rondPoint ? (
            <>
              {/* ================================================================================
                  LA PETITE FLECHE BLANCHE DU COTE OPPOSE — document « Flèches v2 », page 1.
                  ================================================================================

                    << AJOUTER : Petite fleche BLANCHE (cote oppose, fixe, sans halo, sans
                    clignotement). La blanche indique l'autre voie a l'intersection. >>

                  SON COTE ET SON GESTE VIENNENT DE navigation/flecheOpposee.ts, qui porte les
                  neuf lignes de son tableau et la raison pour laquelle le geste du volant ne
                  suffit pas a les decider.

                  FIXE, SANS ANNEAU, SANS CLIGNOTEMENT : elle est posee a cote de la doree sans
                  rien lui emprunter. C'est tout l'interet de la paire — une fleche qui pulse et
                  une qui ne pulse pas se distinguent sans etre lues, la ou deux fleches
                  immobiles demanderaient de comparer leurs couleurs en plein soleil.

                  ELLE N'APPARAIT QU'AVEC LA DOREE, dans `clignoter`. Son tableau donne la
                  colonne << Petite JAUNE + Petite BLANCHE >> comme une PAIRE ; et la doree
                  n'existe que dans la zone de declenchement. Hors de la zone, la rangee du bas
                  ne porte que le << puis >>, comme avant ce document. */}
              {blanche?.cote === 'gauche' ? (
                <FlecheManoeuvre geste={blanche.geste} size={TAILLE_MINIATURE} couleur={BLANC_FLECHE} />
              ) : null}

              <PetiteFlecheActive type={maneuver.type} />

              {blanche?.cote === 'droite' ? (
                <FlecheManoeuvre geste={blanche.geste} size={TAILLE_MINIATURE} couleur={BLANC_FLECHE} />
              ) : null}
            </>
          ) : null}

          {montrerSuivante ? (
            <>
              {/* LA PETITE FLECHE SUIVANTE : << NE CLIGNOTE PAS · NE BOUGE PAS · On ne la
                  touche pas. >> Plus aucune `Animated.View` autour d'elle — c'est le seul
                  changement qu'elle subit, et il consiste a lui en retirer une.

                  BLANC PLEIN, ET PLUS 85 % — regle absolue du 24 novembre : << Jamais de
                  fleche transparente, grise, invisible ou reduite en opacite hors zone de
                  blink >>. Le texte qui la suit garde ses 85 %, lui : c'est un mot, pas une
                  fleche, et l'attenuer est ce qui le place au second plan sans l'effacer. */}
              {/* << puis Quittez le rond-point >> : la deuxieme ligne de sa capture portait elle
                  aussi une fleche. `FlecheManoeuvre` ne dessine rien pour un rond-point — le
                  << puis >> et sa phrase restent seuls. */}
              <FlecheManoeuvre type={suivante!.type} size={TAILLE_MINIATURE} couleur="#FFFFFF" />
              <Text style={styles.suivanteTexte} numberOfLines={1}>
                {t('nav.then')} {localizedInstruction(suivante!, lang)}
              </Text>
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  /* NI POSITION, NI FOND, NI OMBRE : la consigne est DANS le bandeau et en prend la couleur.
   * Lui en redonner un recreerait le deuxieme cadre que le client vient de faire retirer. Le
   * bandeau fournit aussi les marges laterales, d'ou l'absence de padding horizontal ici. */
  bloc: { marginBottom: spacing.sm },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  /* LE CARRE QUI PORTE LA GRANDE FLECHE ET SON ANNEAU. Il mesure exactement la fleche : c'est
   * de ce carre que l'anneau part, et c'est pour cela qu'il doit etre donne, pas deduit. Sans
   * lui, le conteneur prendrait la taille du plus grand des deux enfants — donc celle de
   * l'anneau — et le texte reculerait de onze points en permanence pour une onde qui ne passe
   * qu'un tiers du temps. */
  carreFleche: { width: TAILLE_FLECHE, height: TAILLE_FLECHE },
  textes: { flex: 1, minWidth: 0 },

  distanceLigne: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  distance: { color: '#FFFFFF', fontSize: 22, fontWeight: '800' as const },
  ecusson: {
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.75)',
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  ecussonTexte: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' as const },

  instruction: { color: '#FFFFFF', fontSize: 18, lineHeight: 23, marginTop: 2 },
  rue: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '700' as const, marginTop: 1 },

  suivante: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.3)',
  },
  suivanteTexte: { flex: 1, color: 'rgba(255,255,255,0.85)', fontSize: 13 },

  arrivee: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' as const, textAlign: 'center' },
});
