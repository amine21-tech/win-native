-- ---------------------------------------------------------------------------
-- UN BLOCAGE EST ACCROCHE A SA ROUTE — document << Recalcul fiable >>, regle 3.
--
-- Le point de la route la plus proche du signalement, l'identifiant de cette
-- route et sa direction. C'est CE point qui est donne au moteur, et non celui
-- ou le telephone se trouvait. Rempli au premier besoin, y compris pour les
-- blocages deja en base.
--
-- Ajout uniquement : aucune donnee existante n'est modifiee.
-- ---------------------------------------------------------------------------

BEGIN;

ALTER TABLE reports ADD COLUMN IF NOT EXISTS lat_route  double precision;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS lon_route  double precision;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS cap_route  real;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS osm_way_id bigint;

COMMIT;
