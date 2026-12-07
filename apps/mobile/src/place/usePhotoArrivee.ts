import { useRef } from 'react';
import {
  PHOTO_ARRIVEE_FERMEE,
  prochainEtatPhotoArrivee,
} from './photoArrivee';

/**
 * ================================================================================
 * LE VERROU DU PANNEAU D'ARRIVEE — document « Flèches v2 », page 3
 * ================================================================================
 *
 *   << Seuil d'affichage : <= 50 m de la destination finale. Disparition : le panneau reste
 *   jusqu'a ce que le conducteur ferme la navigation ou s'eloigne > 100 m. >>
 *
 * LA REGLE EST DANS place/photoArrivee.ts, QUI N'IMPORTE PAS react-native — c'est ce qui
 * permet au verificateur de rejouer cent positions sans telephone. Ce fichier-ci n'apporte que
 * la MEMOIRE : entre cinquante et cent metres, l'etat depend de ce qu'il etait avant, et une
 * fonction pure ne peut pas s'en souvenir.
 *
 * UN `useRef` ET NON UN `useState`, pour la meme raison que useHaloVerrou : un etat
 * declencherait un rendu de plus par bascule, sur l'ecran ou chacun compte, et surtout
 * `prochainEtatPhotoArrivee` est idempotente — deux applications de suite donnent le meme
 * resultat qu'une seule, ce qui est la condition pour ecrire pendant le rendu. React rend deux
 * fois en mode strict.
 *
 * IL EST APPELE DEPUIS L'ECRAN DE CARTE, QUI N'A PAS DE RETOUR ANTICIPE — donc pas le piege du
 * 20 novembre. Il accepte quand meme `navigation` a faux plutot que d'etre appele
 * conditionnellement : c'est la seule forme qui reste sure si un jour l'appelant change.
 */
export function usePhotoArrivee(entree: {
  readonly navigation: boolean;
  readonly aUnePhoto: boolean;
  /** Distance a vol d'oiseau jusqu'a la destination FINALE, en metres. */
  readonly distanceM: number | null;
}): boolean {
  const etat = useRef(PHOTO_ARRIVEE_FERMEE);
  etat.current = prochainEtatPhotoArrivee(etat.current, entree);
  return etat.current.affiche;
}
