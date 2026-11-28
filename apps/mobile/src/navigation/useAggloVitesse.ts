import { useEffect, useRef, useState } from 'react';
import type { FixListener } from './useLiveLocation';
import { ajouter, aggloParVitesse, type Echantillon } from './vitesseAgglomeration';

/**
 * LE BOOLEEN << ON ROULE LENTEMENT, DONC ON EST EN VILLE >>, branche sur le flux de position.
 *
 * La regle elle-meme est dans `vitesseAgglomeration.ts`, qui n'importe rien et se rejoue sans
 * telephone. Ce crochet ne fait que trois choses : il s'abonne au GPS, il garde les vingt
 * dernieres secondes de mesures, et il ne re-rend l'ecran QUE si le booleen change.
 *
 * Ce dernier point n'est pas un detail : le flux arrive a la cadence de l'ecran, soixante fois
 * par seconde. Un `setState` par mesure re-dessinerait tout le guidage. C'est la meme precaution
 * que prend SpeedBadge, pour la meme raison.
 */
export function useAggloVitesse(
  subscribe: (listener: FixListener) => () => void,
  actif: boolean,
): boolean {
  const [agglo, setAgglo] = useState(false);
  const mesures = useRef<Echantillon[]>([]);
  /* L'etat est lu dans une reference ET dans un etat : la reference sert au calcul (toujours a
   * jour, sans attendre le rendu), l'etat sert a l'affichage. */
  const aggloRef = useRef(false);

  useEffect(() => {
    if (!actif) {
      /* HORS GUIDAGE ON OUBLIE TOUT : une fenetre vieille d'un trajet precedent dirait n'importe
       * quoi au premier metre du suivant. */
      mesures.current = [];
      aggloRef.current = false;
      setAgglo(false);
      return;
    }
    return subscribe((fix) => {
      const mesure: Echantillon = { tMs: fix.at, vitesseKmh: fix.speedMps * 3.6 };
      mesures.current = ajouter(mesures.current, mesure);
      const suivant = aggloParVitesse(mesures.current, fix.at, aggloRef.current);
      if (suivant === aggloRef.current) return;
      aggloRef.current = suivant;
      setAgglo(suivant);
    });
  }, [subscribe, actif]);

  return agglo;
}
