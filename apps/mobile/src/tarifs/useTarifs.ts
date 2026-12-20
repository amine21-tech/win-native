import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { api } from '../api/client';
import { TARIFS_DE_DEPART, type Tarifs } from '../shared';

/**
 * LES TROIS TARIFS, LUS AU SERVEUR.
 *
 * Document « WIN DZ — Emploi et VIP », point 10 (decembre 2026) :
 *
 *   << L'application lit les tarifs au serveur (ecrans 2, 3, 5) : plus aucun prix ecrit en dur
 *   dans le code. >>
 *
 * POURQUOI C'EST UNE VRAIE DIFFERENCE. Les montants vivaient dans `shared/constants.ts`,
 * c'est-a-dire dans l'application installee sur le telephone de chacun. Passer mille dinars a
 * mille deux cents demandait donc une compilation, une publication, et que tout le monde mette
 * a jour — en attendant, deux versions de l'application annonçaient deux prix differents pour
 * la meme annonce, et l'employeur de bonne foi versait l'ancien.
 */

export type { Tarifs };

/* CE QUE LES ECRANS AFFICHENT TANT QUE LE SERVEUR N'A PAS REPONDU : `TARIFS_DE_DEPART`, du
 * code partage — les memes valeurs que celles posees en base par la migration 0019, et les
 * memes que celles dont le serveur se sert si la table est vide. Un seul endroit pour trois
 * programmes, parce qu'un chiffre recopie finit toujours par diverger. */

export function useTarifs() {
  const query = useQuery({
    queryKey: ['tarifs'],
    queryFn: () => api<Tarifs>('/tarifs'),
    /* Un prix change quelques fois par an : le relire a chaque ouverture d'ecran serait une
     * requete pour rien. Dix minutes suffisent a ce qu'une hausse se propage dans la journee. */
    staleTime: 10 * 60_000,
  });

  return {
    tarifs: query.data ?? TARIFS_DE_DEPART,
    /** Vrai tant que le serveur n'a pas repondu : les ecrans qui le veulent peuvent patienter. */
    chargement: query.isLoading,
    /** Vrai si les montants affiches sont ceux de secours et non ceux du serveur. */
    deSecours: !query.data,
    rafraichir: () => query.refetch(),
  };
}

/** Modification des trois montants — ecran d'administration seulement. */
export function useMajTarifs() {
  const queryClient = useQueryClient();
  return useCallback(
    async (montants: Partial<Tarifs>, adminToken: string) => {
      const res = await api<Tarifs>('/admin/tarifs', {
        method: 'PUT',
        body: montants,
        adminToken,
      });
      await queryClient.invalidateQueries({ queryKey: ['tarifs'] });
      return res;
    },
    [queryClient],
  );
}
