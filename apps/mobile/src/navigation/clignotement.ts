/**
 * ================================================================================
 * LE RYTHME DU CLIGNOTEMENT DES FLECHES — UN SEUL ENDROIT, POUR LES DEUX
 * ================================================================================
 *
 * Correctif Final du 28 novembre, correction 1, deuxieme point additionnel :
 *
 *   << SYNCHRONISATION : la petite fleche et la grande fleche doivent clignoter
 *   SIMULTANEMENT. Pas de decalage entre les deux. Le meme handler d'animation declenche les
 *   deux en meme temps. >>
 *
 * CE FICHIER NE CONTIENT QUE DES NOMBRES, ET N'IMPORTE RIEN. C'est ce qui permet a un
 * verificateur de les lire avec `npx tsx`, sans telephone et sans react-native. L'horloge
 * elle-meme — la seule de l'application — vit dans components/useClignotementPartage.ts, qui a
 * besoin d'`Animated`.
 *
 * POURQUOI CES DEUX VALEURS NE SONT PLUS DECLAREES DANS CHAQUE COMPOSANT. Elles l'etaient, a
 * l'identique, dans PanneauDirection et dans LaneGuidance. Deux copies d'un meme nombre finissent
 * par differer d'un chiffre, et deux fleches qui clignotent a 500 et 520 millisecondes derivent
 * l'une par rapport a l'autre en quelques secondes — exactement ce que le document interdit.
 * Un seul nombre, lu deux fois, ne peut pas deriver.
 */

/** Demi-periode : 500 ms pour s'eteindre, 500 ms pour se rallumer. Valeur du document. */
export const CLIGNOTEMENT_MS = 500;

/**
 * Opacite basse du clignotement : 0,2 et non 0.
 *
 * ELLE NE DESCEND PAS A ZERO, et c'est la consigne du 13 novembre : << la fleche ne doit jamais
 * etre transparente, grise, invisible ou reduite en opacite hors zone de blink >>. Une fleche
 * qui s'eteint completement laisse, une fois sur deux, un cadre vide au moment precis ou le
 * conducteur y jette un oeil.
 *
 * ET CE N'EST PAS LA FLECHE QUI PORTE CETTE OPACITE, c'est le fond qui la porte : la correction
 * 1 du 28 novembre exige << alpha = 255 >> sur les fleches elles-memes, dans tous les etats.
 */
export const CLIGNOTEMENT_MIN = 0.2;
