import { haversine } from '@win/shared';

/** Deux fiches du meme nom a moins de 150 m sont la meme, comme dans legacyAddresses. */
const SAME_PLACE_RADIUS_M = 150;

const normalize = (txt: string): string =>
  txt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/**
 * Retire de la passerelle ce que quelqu'un a supprime dans l'application.
 *
 * LE DEFAUT QU'ELLE REPARE (27 decembre) : << quand j'essaie de supprimer une adresse et que je
 * mets les 4 zeros, l'adresse reste toujours >>. Ces fiches-la vivent dans l'ancien serveur, ou
 * l'application n'ecrit pas : la suppression repondait << introuvable >>, le telephone comprenait
 * << deja partie >>, et la recherche suivante la ramenait.
 *
 * DEUX CAS. La fiche n'a jamais existe que la-bas : son identifiant est dans `lieux_retires`. Ou
 * elle avait ete recopiee chez nous, puis supprimee chez nous : la copie de l'ancien serveur
 * porte le meme nom au meme endroit. Une fiche ajoutee sur le site APRES la suppression n'est pas
 * concernee : quelqu'un a voulu la remettre.
 */
export function sansLesRetirees<P extends { id: string; name: string; lat: number; lon: number; createdAt: string }>(
  legacy: P[],
  retires: ReadonlySet<string>,
  supprimees: readonly { name: string; lat: number; lon: number; deletedAt: string }[],
): P[] {
  return legacy.filter(
    (p) =>
      !retires.has(p.id) &&
      !supprimees.some(
        (s) =>
          normalize(s.name) === normalize(p.name) &&
          haversine(s.lat, s.lon, p.lat, p.lon) <= SAME_PLACE_RADIUS_M &&
          !(Date.parse(p.createdAt) > Date.parse(s.deletedAt)),
      ),
  );
}
