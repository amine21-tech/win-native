-- ---------------------------------------------------------------------------
-- LE JOURNAL DE TRAJET — document << 11 corrections navigation >>, 2.3.
--
-- Chaque demande de recalcul d'un trajet, acceptee ou refusee, envoyee par le
-- telephone a la fin du trajet, pour comprendre ce qui se declenche a tort et
-- comparer deux telephones dans la meme voiture.
--
-- NI APPAREIL NI PERSONNE : aucune colonne ne permet de savoir a qui il est.
-- Les lignes de plus de quatre-vingt-dix jours sont effacees.
--
-- Ajout uniquement : aucune table existante n'est modifiee.
-- ---------------------------------------------------------------------------

BEGIN;

CREATE TABLE IF NOT EXISTS journal_trajets (
  trajet   text PRIMARY KEY,
  recu_le  timestamptz NOT NULL DEFAULT now(),
  modele   text NOT NULL,
  systeme  text NOT NULL,
  version  text NOT NULL,
  reseau   text NOT NULL,
  lignes   jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS journal_trajets_recu_le_idx ON journal_trajets (recu_le DESC);

COMMIT;
