import { useEffect } from 'react';
import { Animated, Easing } from 'react-native';
import { CLIGNOTEMENT_MIN, CLIGNOTEMENT_MS } from '../navigation/clignotement';

/**
 * ================================================================================
 * L'HORLOGE UNIQUE DU CLIGNOTEMENT — CORRECTION 1 DU 28 NOVEMBRE, POINT « SYNCHRO »
 * ================================================================================
 *
 *   << La petite fleche et la grande fleche doivent clignoter SIMULTANEMENT. Pas de decalage
 *   entre les deux. Le meme handler d'animation declenche les deux en meme temps. >>
 *   << Un seul handler/animator doit controler les deux. Pas de decalage. >>
 *
 * CE QUI ETAIT FAUX AVANT, ET QUI NE SE VOYAIT PAS DANS LE CODE. Les deux composants
 * partageaient deja la meme DECISION — la meme fonction `seuilClignotementM`, les memes cinq
 * arguments, donc le meme seuil au meme instant. Mais chacun gardait SA PROPRE animation :
 * `useRef(new Animated.Value(1))` dans PanneauDirection, un second dans LaneGuidance. Deux
 * horloges, lancees chacune au montage de son composant.
 *
 * TANT QUE LES DEUX NAISSENT A LA MEME IMAGE, ELLES SONT EN PHASE — et c'est pour cela que le
 * defaut est invisible au premier essai. Mais la rangee de voies est montee sous condition :
 *
 *     {!arrived && !recalculating ? <LaneGuidance ... /> : null}
 *
 * A chaque recalcul d'itineraire — un demi-tour manque, une rue barree, une perte de GPS — elle
 * est demontee puis remontee, et son horloge repart de zero pendant que celle de la grande
 * fleche est au milieu de son cycle. Les deux fleches clignotent alors en alternance : l'une
 * s'eteint quand l'autre s'allume. C'est precisement le << decalage >> que le document interdit,
 * et il apparait apres le premier recalcul, pas au demarrage.
 *
 * LA CORRECTION. Une seule `Animated.Value`, declaree ICI, au niveau du module — donc une par
 * application et non une par composant. Les deux fleches lisent la meme. Il n'y a plus de phase
 * a accorder : il n'y a plus qu'une phase.
 *
 * POURQUOI UN COMPTEUR D'ABONNES PLUTOT QU'UNE BOUCLE LANCEE UNE FOIS POUR TOUTES. Une
 * animation qui tourne quand aucune fleche n'est affichee garde le pilote natif eveille pour
 * rien, et l'application passe l'essentiel de son temps hors navigation. La boucle demarre donc
 * au premier abonne et s'arrete au dernier parti.
 *
 * ================================================================================
 * IL N'Y A PLUS QU'UN ABONNE — CORRECTIF AADOU, CORRECTION 1
 * ================================================================================
 *
 * Les deux fleches du bandeau ne clignotent plus : elles sont DOREES et portent un anneau
 * pulsant, qui a son horloge a lui dans useHaloPartage.ts. Ce fichier ne sert donc plus qu'a
 * la rangee de voies, dont le document d'Aadou ne parle pas et qu'on ne touche pas.
 *
 * LA PHASE N'A PLUS RIEN A ACCORDER, et le defaut decrit ci-dessus ne peut plus se produire :
 * avec un seul abonne, la boucle naissait et mourait avec lui de toute facon. Si une seconde
 * fleche clignotante revenait un jour, le compteur la remettrait en phase sans qu'on y pense —
 * c'est pour cela que le montage reste tel quel.
 *
 * `useNativeDriver: true` : l'animation vit dans la couche graphique et ne traverse pas le pont
 * JavaScript. C'est ce qui lui permet de rester regulière pendant que la carte se redessine.
 */

/** L'unique valeur animee du clignotement. Une par application, par construction. */
const valeur = new Animated.Value(1);

let boucle: Animated.CompositeAnimation | null = null;
let abonnes = 0;

/**
 * Rend l'opacite clignotante partagee. A appeler SANS CONDITION, avant tout `return` du
 * composant : c'est un hook, et React compte les hooks. Le 20 novembre, un hook appele
 * conditionnellement a demonte l'arbre entier en pleine navigation — ecran noir au volant.
 */
export function useClignotementPartage(): Animated.Value {
  useEffect(() => {
    abonnes += 1;
    if (abonnes === 1) {
      boucle = Animated.loop(
        Animated.sequence([
          Animated.timing(valeur, {
            toValue: CLIGNOTEMENT_MIN,
            duration: CLIGNOTEMENT_MS,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(valeur, {
            toValue: 1,
            duration: CLIGNOTEMENT_MS,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      );
      boucle.start();
    }
    return () => {
      abonnes -= 1;
      if (abonnes === 0) {
        boucle?.stop();
        boucle = null;
        /* REMISE A PLEINE OPACITE EN PARTANT. Une valeur laissee a 0,2 ferait reapparaitre la
         * prochaine fleche a moitie eteinte, le temps que la boucle reprenne. */
        valeur.setValue(1);
      }
    };
  }, []);

  return valeur;
}
