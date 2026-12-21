import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { api } from '../api/client';

/**
 * L'ABONNEMENT WIN VIP DE CET APPAREIL — ecrans 5 et 6 du document de decembre 2026.
 *
 * Un seul abonnement est suivi : le dernier. C'est celui dont le commercant attend la reponse,
 * et c'est le seul que l'ecran d'attente sait montrer. Les precedents — renouvellements passes,
 * demandes refusees il y a six mois — restent en base pour l'administration et les rappels,
 * mais ils n'ont rien a dire a celui qui ouvre son telephone aujourd'hui.
 */

/* QUATRE ETATS, comme le tableau de la section 5 du document. `expire` a ete ajoute le
 * 21 decembre : une date de fin depassee sans renouvellement declasse la fiche en adresse
 * normale, ses donnees conservees. Sans cet etat ici, l'ecran du commercant aurait continue
 * d'afficher << active >> le lendemain de l'echeance. */
export type StatutAbonnement = 'en_attente' | 'actif' | 'refuse' | 'expire';

export type AbonnementVip = {
  id: string;
  placeId: string;
  nomLieu: string;
  montantDa: number;
  moyenPaiement: 'baridimob' | 'virement' | 'email';
  reference: string | null;
  statut: StatutAbonnement;
  debutLe: string | null;
  finLe: string | null;
  motif: string | null;
  distanceM: number | null;
  createdAt: string;
};

export function useAbonnementVip() {
  const query = useQuery({
    queryKey: ['vip', 'abonnement'],
    queryFn: () => api<{ abonnement: AbonnementVip | null }>('/vip/abonnements/mien'),
    /* TANT QUE LA DEMANDE EST EN ATTENTE, ON REDEMANDE TOUTES LES MINUTES.
     *
     * C'est la meme regle que le deblocage de la Tunisie, et pour la meme raison : le jour ou
     * l'administrateur valide, la fiche doit s'allumer sans que le commercant ait a fermer et
     * rouvrir l'application. Une fois active ou refusee, plus aucune requete — l'etat ne bouge
     * plus jusqu'au renouvellement. */
    refetchInterval: (q) => (q.state.data?.abonnement?.statut === 'en_attente' ? 60_000 : false),
    staleTime: 30_000,
  });

  return {
    abonnement: query.data?.abonnement ?? null,
    chargement: query.isLoading,
    rafraichir: () => query.refetch(),
  };
}

export type Souscription = {
  placeId: string;
  moyenPaiement: 'baridimob' | 'virement' | 'email';
  reference?: string;
  lat: number;
  lon: number;
  /** Precision annoncee par le GPS, en metres. Le serveur refuse au-dela de vingt. */
  precisionM?: number;
};

/**
 * Envoyer la demande — ecran 5, bouton « Envoyer pour validation ».
 *
 * AUCUN MONTANT N'EST ENVOYE, et ce n'est pas un oubli : le serveur lit le tarif de l'annee dans
 * sa table et le grave lui-meme. Le telephone affiche un prix ; il ne le propose pas.
 */
export function useSouscrireVip() {
  const queryClient = useQueryClient();
  return useCallback(
    async (s: Souscription) => {
      const res = await api<{ id: string; statut: 'en_attente'; montantDa: number; distanceM: number }>(
        '/vip/abonnements',
        { method: 'POST', body: s },
      );
      await queryClient.invalidateQueries({ queryKey: ['vip', 'abonnement'] });
      return res;
    },
    [queryClient],
  );
}
