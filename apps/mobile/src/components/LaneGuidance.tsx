import { Animated, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FlecheVoie } from './FlecheVoie';
import { useClignotementPartage } from './useClignotementPartage';
import { libelleOption, optionsDeManoeuvre, optionsDeVoies } from '../navigation/optionsVoies';
import { seuilClignotementM } from '../navigation/grandAxe';
import type { Lane } from '../navigation/routing';

/**
 * Voies a prendre a l'approche d'une bifurcation (point 4 du client).
 *
 * « L'utilisateur ne sait pas quelle voie prendre » : sur l'autoroute Est-Ouest comme a
 * l'entree d'Alger, rater la bonne file coute plusieurs kilometres. Les cartes de navigation
 * courantes montrent les fleches peintes au sol, et eteignent celles qui ne menent pas la ou
 * l'on va.
 *
 * Trois etats, et non deux — c'est ce qui distingue cet affichage d'une simple liste de
 * fleches :
 *
 *   VERTE  la voie suit l'itineraire SANS changer de file. C'est celle ou se placer.
 *   BLANCHE la voie suit l'itineraire, mais il faudra encore se rabattre ensuite.
 *   GRISE  la voie ne mene pas la ou l'on va.
 *
 * Rien ne s'affiche quand la donnee n'existe pas : OpenStreetMap ne porte les marquages au sol
 * (`turn:lanes`) que sur une partie du reseau, surtout en Algerie. Une voie inventee serait
 * pire que pas de voie du tout.
 *
 * AUTOROUTE ET VOIE RAPIDE UNIQUEMENT depuis le 3 novembre, et au moins deux voies. La
 * POSITION, elle, ne change pas : le client demandait une barre en bas, mais son point 5 du
 * 27 octobre exigeait l'inverse — << integrees dans le bandeau vert EN HAUT, pas un widget
 * separe >>. On garde le bandeau, decision prise avec lui ; seules les conditions de
 * declenchement suivent le nouveau document.
 */

/**
 * Distance d'apparition : au-dela, le conducteur ne peut encore rien faire de l'information.
 *
 * ELLE N'EST PLUS FIXE A 500 — point 6 du 22 novembre. Le client ecrit << LES FLECHES >>, au
 * pluriel, et son reproche vise les deux rangees : << les fleches clignotent 500 m avant meme
 * sur une RN en ville, avec des rues adjacentes >>. Si la grande fleche attendait cinquante
 * metres pendant que cette rangee s'affichait et clignotait depuis cinq cents, les deux
 * seraient a contretemps — exactement ce que la consigne du 18 novembre interdit (<< les
 * petites fleches clignotent EN MEME TEMPS que la grande >>).
 *
 * Cette constante reste le PLAFOND : hors agglomeration, ou quand la limite est inconnue, la
 * rangee apparait toujours a cinq cents metres.
 */
export const LANE_GUIDANCE_VISIBLE_M = 500;

/**
 * NOMBRE MINIMAL DE VOIES — correctif 1 du 3 novembre.
 *
 * Une seule voie peinte n'est pas un choix : elle ne dit pas ou se placer, elle dit seulement
 * ce qui est ecrit par terre. Le guidage ne sert que la ou il y a une decision a prendre.
 */
export const LANE_GUIDANCE_MIN = 2;

/**
 * ================================================================================
 * ELLE LAISSE LA PLACE A LA PAIRE DE FLECHES — document « Flèches v2 », page 1
 * ================================================================================
 *
 * SA CAPTURE ENTOURE CETTE RANGEE EN JAUNE, avec la legende << cercle jaune = a supprimer >>,
 * et son texte dit pourquoi : << SUPPRIMER : la petite fleche blanche qui doublait la
 * direction de la grande (redondante). >>
 *
 * IL A RAISON, ET LE DOUBLON EST LITTERAL. Quand le marquage au sol manque — c'est-a-dire
 * presque partout en Algerie, cent douze troncons portent `turn:lanes` dans toute la region
 * d'Alger —, cette rangee se replie sur `optionsDeManoeuvre`, qui construit DEUX tuiles : la
 * direction de la manoeuvre, et un repere tout droit du cote oppose. C'est exactement, tuile
 * pour tuile, la paire << petite jaune + petite blanche >> que sa page 1 demande d'ajouter
 * dans la rangee du bas. Les deux rangees disaient donc la meme chose, l'une sous l'autre, a
 * l'instant precis ou le regard doit etre sur la route.
 *
 * ELLE LAISSE LA PLACE, ELLE N'EST PAS SUPPRIMEE, et c'est lui qui a tranche ainsi. Son code
 * reste entier et continue de servir la ou il dit quelque chose que deux fleches ne peuvent
 * pas dire : COMBIEN de files vont ou. A partir de trois options, la rangee porte une
 * information que la paire ne porte pas ; a deux, elle la repete.
 *
 * TROIS ET NON DEUX, DONC. Le repli sur la manoeuvre en produit toujours exactement deux : il
 * ne s'affichera plus jamais, ce qui est le but. Un marquage au sol qui ne donne que deux
 * choix ne s'affiche plus non plus — il ne disait rien de plus que la paire.
 */
export const OPTIONS_MIN_RANGEE = 3;

/**
 * LES NEUF FLECHES SONT DESSINEES, et la table de caracteres a disparu — correctif du
 * 8 novembre, point 4.
 *
 * Elle associait onze directions a six caracteres : ↩ ↰ ↖ ↱ ↗ ↑. << Tournez a gauche >> et
 * << serrez franchement a gauche >> partageaient donc le MEME signe, alors que sur une
 * bifurcation d'autoroute ils menent a deux routes differentes. Voir FlecheVoie.tsx pour les
 * neuf traces et pour la raison technique — un caractere absent de la police s'affiche en
 * carre vide.
 */

/**
 * LE CLIGNOTEMENT DE LA VOIE RECOMMANDEE : de 1,0 a 0,2 en 500 ms, aller-retour, sans fin.
 * Valeurs du document.
 *
 * C'est deux fois plus rapide que la respiration de la fleche de position (1200 ms), et c'est
 * voulu : l'une signale que le guidage est vivant, l'autre qu'il y a une DECISION a prendre
 * dans les trois cents metres. Un clignotement lent se regarde ; un clignotement vif se
 * remarque.
 */
/* CES DEUX NOMBRES SONT PARTIS DANS navigation/clignotement.ts, ET L'ANIMATION DANS
 * useClignotementPartage.ts — correction 1 du 28 novembre, point << synchro >>. Cette rangee est
 * montee sous condition (`!arrived && !recalculating`) : son horloge repartait de zero a chaque
 * recalcul, pendant que celle de la grande fleche etait au milieu de son cycle. Les deux fleches
 * clignotaient alors en alternance. Il n'y en a plus qu'une. */

/**
 * LES COULEURS SONT RELEVEES SUR LA MAQUETTE, au pixel — 13 novembre.
 *
 * Elles ne sont pas choisies : elles sont MESUREES. La maquette des neuf scenarios a ete
 * sondee, et ces quatre valeurs en sortent telles quelles. C'est la demande d'arsanne —
 * << le meme design, les memes couleurs, le meme emplacement >> — et c'est aussi la seule
 * facon de ne pas discuter d'une nuance de vert pendant trois versions.
 *
 * CE QUI A CHANGE PAR RAPPORT AU 11 NOVEMBRE :
 *
 *   le fond des autres voies  #0D6E4F -> #0B553C  (un vert plus sombre que le bandeau)
 *   leur fleche               #FFFFFF -> #85B0A6  (un vert pale, pas du blanc)
 *
 * LA SECONDE EST ANNULEE LE 28 NOVEMBRE, ET VOICI POURQUOI ELLE AVAIT ETE FAITE. Des fleches
 * BLANCHES sur les voies a eviter les mettaient au meme niveau de contraste que la voie
 * recommandee, qui est blanche elle aussi : trois taches claires, et l'oeil devait chercher
 * laquelle clignotait. Le vert pale les faisait reculer.
 *
 * LE CLIENT A TRANCHE DANS L'AUTRE SENS, en toutes lettres : << Les fleches doivent etre
 * BLANCHES et OPAQUES. Pas de transparence, pas de semi-opacite. Verifier que alpha = 255
 * (opacite = 1.0) sur les deux fleches dans tous les etats. >> Un vert pale sur fond vert
 * EST une fleche attenuee, quel que soit le nom qu'on lui donne — il la voit grise, et il a
 * raison de la refuser : au volant, une fleche qu'on distingue mal est une fleche qu'on ne lit
 * pas.
 *
 * CE QUI DESIGNE LA VOIE A PRENDRE, MAINTENANT QUE LES TROIS FLECHES SONT BLANCHES : son fond
 * blanc (les autres sont vert sombre), sa pastille doree a cheval sur le coin, et le
 * clignotement du fond. Trois marques, dont deux ne bougent pas.
 */
const FOND_AUTRE = '#0B553C';
/** BLANC PLEIN — correction 1 du 28 novembre. Voir le paragraphe ci-dessus. */
const FLECHE_AUTRE = '#FFFFFF';
/** LE MOT sous la tuile garde le vert pale : c'est un mot, pas une fleche, et la regle du
 *  client vise les fleches. Le laisser en blanc ferait trois libelles identiques. */
const LIBELLE_AUTRE = '#85B0A6';
const FOND_RECOMMANDE = '#FFFFFF';
/**
 * La fleche de la voie recommandee : le vert du bandeau, sur fond blanc.
 *
 * C'EST LE SEUL ECART A << toutes les fleches en blanc >>, ET IL EST ARITHMETIQUE : sa tuile
 * est blanche, une fleche blanche dessus n'existerait pas. Elle est pleinement opaque — alpha
 * 255, aucune transparence —, elle est seulement de l'autre couleur. Si le client veut
 * l'inverse, c'est le FOND de la tuile recommandee qu'il faut changer, pas la fleche, et cela
 * toucherait a la maquette des voies qu'il a validee le 11 novembre : c'est pour cela que
 * l'ecart lui est signale au lieu d'etre tranche ici.
 */
const FLECHE_RECOMMANDEE = '#0D6E4F';

/**
 * LA PASTILLE DOREE DE LA VOIE RECOMMANDEE.
 *
 * Le sous-titre de la maquette la decrit en trois mots : << voie recommandee (clignote + dore) >>.
 * Elle manquait entierement — il n'y avait que le clignotement.
 *
 * A QUOI ELLE SERT, ET POURQUOI LE CLIGNOTEMENT NE SUFFIT PAS. Un clignotement ne se voit que
 * si on regarde au bon moment : vingt fois par minute, la voie recommandee est a vingt pour cent
 * d'opacite, c'est-a-dire presque effacee. Un conducteur qui jette un oeil a cet instant-la ne
 * voit aucune voie designee. La pastille, elle, ne bouge pas.
 *
 * Posee A CHEVAL SUR LE COIN, comme sur la maquette : a l'interieur elle se confondrait avec le
 * dessin, debordante elle se lit comme une etiquette collee — le meme principe que le badge
 * << Nouveau >> du menu de signalement.
 */
const OR_RECOMMANDEE = '#D4A017';
const PASTILLE = 9;

/**
 * LES VOIES SONT DESSINEES DANS LE BANDEAU VERT, pas sous lui (point 5 du client, 27 octobre :
 * « integrees dans le bandeau vert de navigation EN HAUT — pas un widget separe »).
 *
 * Elles etaient accrochees juste en dessous, dans leur propre carte blanche a ombre portee. De
 * pres cela se defend ; au volant, cela faisait un second objet a regarder, et la consigne —
 * « serrez a gauche » — se trouvait separee des fleches qui la montrent. Les reunir rend la
 * phrase et le dessin solidaires.
 *
 * Le code couleur devient celui du client, et il n'a plus que DEUX etats au lieu de trois : la
 * voie a prendre en BLANC opaque, les autres dans un vert clair a 40 %. Sur un aplat vert, la
 * nuance « suit l'itineraire mais il faudra se rabattre » ne se lisait plus — mieux vaut deux
 * etats nets qu'une troisieme teinte que personne ne distingue a 110 km/h.
 */
export function LaneGuidance({
  lanes,
  distanceM,
  typeManoeuvre,
  limiteKmh,
  agglomeration,
  aggloVitesse,
  limiteTagueeKmh,
  classeRoute,
}: {
  lanes: Lane[];
  /** Distance restante jusqu'a la bifurcation, ou `null` si elle est inconnue. */
  distanceM: number | null;
  /** Type de manoeuvre Valhalla. Il suffit a dessiner la fleche recommandee quand le
   *  marquage au sol manque — voir optionsDeManoeuvre. */
  typeManoeuvre: number | null;
  /** Limite reglementaire du troncon, pour distinguer la ville de la rase campagne. Voir
   *  `seuilClignotementM` et la note de LANE_GUIDANCE_VISIBLE_M. */
  limiteKmh?: number | null;
  /** Du bati autour du vehicule ? Voir agglomeration.ts. */
  agglomeration?: boolean | null;
  /** A-t-on roule lentement pendant les vingt dernieres secondes ? Voir
   *  vitesseAgglomeration.ts — c'est la methode proposee par le client le 27 novembre, celle
   *  qui fonctionne la ou la carte ne contient rien. */
  aggloVitesse?: boolean | null;
  /** La limite REELLEMENT taguee (niveau 1 de la cascade du 28 novembre), ou `null`. */
  limiteTagueeKmh?: number | null;
  /** Classe de route lue sur la carte : `motorway`, `trunk`, `primary`, `minor`... */
  classeRoute?: string | null;
}) {
  /* LE CLIGNOTEMENT TOURNE MEME QUAND RIEN N'EST AFFICHE, et c'est une contrainte de React et
   * non un choix : un hook ne peut pas etre appele apres un `return`. L'animation est native
   * et ne touche pas au fil JavaScript — la faire tourner pour rien ne coute rien. */
  const { t } = useTranslation();
  const clignote = useClignotementPartage();

  /* LE FILTRE DE GRAND AXE A DISPARU D'ICI — correctif Fleches, bug 2. C'EST LA CORRECTION
   * PRINCIPALE DE CE DOCUMENT, et elle consiste a retirer une ligne.
   *
   *   << BUG 2 — Certaines destinations : aucun clignotement, petite fleche absente. Ex:
   *   destination aeroport Houari Boumediene — grande fleche gauche visible, mais la grande
   *   fleche ne clignote pas + la petite fleche n'apparait pas du tout. Cause : declenchement
   *   conditionnel selon la direction. >>
   *
   * LA LIGNE RETIREE ETAIT `if (!surGrandAxe(surAutoroute, nomVoie)) return null;`. Elle
   * demandait que la manoeuvre se fasse sur une autoroute, une voie rapide ou une route dont
   * le NOM ressemble a << RN 12 >>. Or la plupart des voies algeriennes n'ont pas de nom dans
   * OpenStreetMap : la condition etait donc fausse presque partout, et la rangee restait
   * invisible — exactement ce que le client decrit sur la route de l'aeroport. La grande
   * fleche avait perdu ce meme filtre au correctif v2 (point E) ; la rangee l'avait garde,
   * et c'est ce qui desynchronisait les deux.
   *
   * CELA RENVERSE LE CORRECTIF DU 3 NOVEMBRE, qui disait : << Elle NE s'active PAS sur les
   * virages normaux en ville, les carrefours classiques, les ronds-points. >> Le document du
   * 23 novembre tranche dans l'autre sens, et sa liste de controle ne laisse aucun doute —
   * trois de ses sept cas d'essai sont en agglomeration, pour les trois directions, et chacun
   * exige que LES DEUX fleches clignotent. Ce qui rend le renversement tenable est le seuil
   * lui-meme : en ville il est de cinquante metres, c'est-a-dire deux secondes. La rangee ne
   * clignote donc plus << d'un feu a l'autre >> comme en novembre, ou le seuil valait encore
   * cinq cents metres ; elle se montre juste avant le carrefour, puis s'efface.
   *
   * << Ne rien casser >> : les deux conditions qui restent — un seuil de distance, et une
   * direction a montrer — sont celles d'origine. */
  /* CINQUANTE METRES EN AGGLOMERATION, CINQ CENTS AILLEURS — le meme seuil que la grande
   * fleche, calcule par la meme fonction, avec les memes arguments, pour que les deux ne
   * puissent pas differer. */
  if (distanceM == null || distanceM > seuilClignotementM({ limiteKmh, limiteTagueeKmh, agglomeration, aggloVitesse, classeRoute })) {
    return null;
  }

  /* LA RANGEE N'EXIGE PLUS LE MARQUAGE AU SOL — correction du client, 17 novembre.
   *
   * << Les donnees Valhalla (maneuver.type + maneuver.highway + maneuver.length) sont
   * suffisantes. On ne demande pas une fleche par voie physique — on demande que la fleche
   * directionnelle recommandee clignote. Ce sont deux choses differentes. >>
   *
   * J'AVAIS CONFONDU LES DEUX, et cela rendait la fonction presque toujours invisible. La
   * condition etait `lanes.length >= 2`, c'est-a-dire le marquage au sol que Valhalla ne
   * renvoie que la ou OpenStreetMap porte `turn:lanes`. J'avais moi-meme compte ces
   * tronçons le 15 novembre : CENT DOUZE dans toute la region d'Alger. La rangee ne pouvait
   * donc presque jamais s'afficher — ce que le client constatait en roulant.
   *
   * LE MARQUAGE RESTE PREFERE QUAND IL EXISTE : il dit combien de files vont ou, pas
   * seulement la direction. La manoeuvre ne sert que lorsqu'il manque. */
  const options =
    lanes.length >= LANE_GUIDANCE_MIN
      ? optionsDeVoies(lanes)
      : typeManoeuvre == null
        ? null
        : optionsDeManoeuvre(typeManoeuvre);

  /* ELLE LAISSE LA PLACE A LA PAIRE DE FLECHES DU BAS — page 1 de « Flèches v2 ». Voir
   * l'en-tete d'OPTIONS_MIN_RANGEE : en dessous de trois options, cette rangee repete la
   * paire << petite jaune + petite blanche >> au lieu de la completer. */
  if (!options || options.length < OPTIONS_MIN_RANGEE) return null;

  return (
    <View style={styles.row} pointerEvents="none">
      {options.map((option, i) => {
        /* UNE TUILE PAR CHOIX, ET NON PAR FILE — correctif du 17 novembre, point 7.
         *
         * << On N'affiche PAS une fleche par voie — impossible sur petits ecrans. On affiche
         * les OPTIONS DE DIRECTION (2-3 max) et la bonne clignote. >>
         *
         * Sur l'A61, mesuree le 16 novembre, Valhalla renvoie cinq voies : trois qui vont a
         * gauche, deux a droite. Cinq tuiles de trente-deux points faisaient cinq
         * timbres-poste, dont trois disaient la meme chose. Le regroupement vit dans
         * navigation/optionsVoies.ts, eprouve a part. */
        const { aPrendre } = option;

        /* SEUL LE FOND CLIGNOTE, PAS LA FLECHE — et il faut deux vues pour l'obtenir.
         *
         * Une premiere version posait l'opacite animee sur la case ELLE-MEME. En React Native
         * comme sur le web, l'opacite d'une vue s'applique a tous ses enfants : la fleche
         * palissait donc avec le fond et devenait illisible vingt fois par minute, c'est-a-dire
         * exactement ce que le clignotement est cense eviter. Le defaut est invisible a la
         * relecture — on lit << opacite sur le fond >>, et le fond est bien ce qu'on a ecrit.
         *
         * Le fond est donc une vue SOUS la fleche, en position absolue, et c'est elle qui
         * respire. La fleche, posee par-dessus, reste a pleine opacite en permanence. */
        return (
          <View key={i} style={styles.colonne}>
            <View style={styles.case}>
              {aPrendre ? (
                <Animated.View
                  style={[styles.fond, { backgroundColor: FOND_RECOMMANDE, opacity: clignote }]}
                />
              ) : (
                <View style={[styles.fond, { backgroundColor: FOND_AUTRE }]} />
              )}
              <FlecheVoie
                lane={option.lane}
                size={26}
                couleur={aPrendre ? FLECHE_RECOMMANDEE : FLECHE_AUTRE}
              />
              {/* LA PASTILLE DOREE, a cheval sur le coin haut-droit. Elle ne clignote PAS :
                  c'est tout son interet, elle designe la voie meme quand le fond est efface. */}
              {aPrendre ? <View style={styles.pastille} /> : null}
            </View>
            {/* LE MOT SOUS LA TUILE, comme chaque case de la maquette des neuf scenarios.
                C'est lui qui rend trois tuiles lisibles la ou trois fleches seules se
                ressemblent : au volant, on reconnait un mot plus vite qu'on ne compare deux
                angles. Il ne clignote pas — il dit ce qu'est la tuile, pas ce qu'il faut
                faire. */}
            <Text
              style={[styles.libelle, { color: aPrendre ? FOND_RECOMMANDE : LIBELLE_AUTRE }]}
              numberOfLines={1}
            >
              {t(libelleOption(option.geste))}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Une simple rangee, posee dans le bandeau : ni carte, ni bordure, ni ombre. Elle fait
  // partie du bandeau, elle ne se pose plus dessus.
  row: { flexDirection: 'row', gap: 6, alignItems: 'flex-start', marginTop: 4 },
  /* La tuile et son mot, l'un sous l'autre. La colonne porte l'ecart ; la tuile garde sa
   * taille exacte, qui est celle de la maquette. */
  colonne: { alignItems: 'center', gap: 2 },
  libelle: { fontSize: 9.5, fontWeight: '700' as const, maxWidth: 46 },
  /* Chaque voie dans sa case, comme le montre la maquette : les fleches etaient posees cote a
   * cote sans fond, et sur l'aplat vert du bandeau on ne voyait plus ou s'arretait une file et
   * ou commencait la suivante. */
  case: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    /* PAS DE `overflow: hidden` ICI : la pastille doree deborde du coin, et le moindre
     * rognage la couperait en quart de rond. */
  },
  /* Le fond, SOUS la fleche : il couvre toute la case sans repeter ses dimensions, donc sans
   * risque qu'elles divergent un jour. */
  fond: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 6 },
  pastille: {
    position: 'absolute',
    top: -PASTILLE / 3,
    right: -PASTILLE / 3,
    width: PASTILLE,
    height: PASTILLE,
    borderRadius: PASTILLE / 2,
    backgroundColor: OR_RECOMMANDEE,
  },
});
