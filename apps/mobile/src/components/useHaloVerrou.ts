import { useRef } from 'react';
import { HALO_ETEINT, prochainEtatHalo } from '../navigation/haloFleche';

/**
 * ================================================================================
 * LE VERROU DU HALO — document « Flèches v2 », page 2
 * ================================================================================
 *
 *   << Le halo DEMARRE quand distance <= seuil (50m ou 500m) — inchange. Le halo S'ARRETE
 *   quand le point GPS du virage est DERRIERE nous (begin_shape_index depasse). >>
 *
 * LA REGLE EST DANS navigation/haloFleche.ts, QUI N'IMPORTE PAS react-native — c'est ce qui
 * permet au verificateur de l'eprouver sans telephone. Ce fichier-ci n'apporte que la MEMOIRE :
 * un etat qui survit d'un rendu au suivant, ce qu'une fonction pure ne peut pas avoir.
 *
 * UN `useRef` ET NON UN `useState`, ET C'EST UNE QUESTION DE VIE OU DE MORT POUR L'ECRAN. Un
 * etat declencherait un rendu a chaque bascule, et surtout : le composant qui appelle ce
 * crochet, PanneauDirection, revient tot quand le conducteur est arrive. Le 20 novembre, deux
 * hooks declares APRES ce retour ont fait lever a React << Rendered more hooks than during the
 * previous render >> — l'arbre entier s'est demonte, ecran noir au volant. La regle qui en est
 * sortie tient toujours : tout crochet se declare AVANT le retour de l'arrivee, celui-ci
 * compris, et il doit donc pouvoir etre appele meme quand il n'y a plus de manoeuvre. C'est
 * pourquoi `cle` accepte `null` plutot que d'etre appele conditionnellement.
 *
 * L'ECRITURE PENDANT LE RENDU EST VOULUE, ET ELLE EST SURE ICI. React rend deux fois en mode
 * strict ; `prochainEtatHalo` est idempotente — `actif || seuilAtteint` ne peut pas
 * redescendre —, donc deux applications de suite donnent le meme resultat qu'une seule. Passer
 * par un `useEffect` ferait au contraire apparaitre le halo un rendu trop tard, c'est-a-dire
 * une image de retard sur un signal qu'on regarde du coin de l'oeil en roulant.
 */
export function useHaloVerrou(cle: number | null, seuilAtteint: boolean): boolean {
  const etat = useRef(HALO_ETEINT);
  etat.current = prochainEtatHalo(etat.current, cle, seuilAtteint);
  return etat.current.actif;
}
