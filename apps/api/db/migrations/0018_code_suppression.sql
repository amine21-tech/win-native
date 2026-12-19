-- ---------------------------------------------------------------------------
-- SUPPRESSION D'UNE ADRESSE : CODE A 4 CHIFFRES OBLIGATOIRE
--
-- Document « WIN DZ — WIN VIP et tarifs », point 3 (decembre 2026) :
--   << Toute suppression demande un code a 4 chiffres. Code de depart : 0000. >>
--
-- Le code lui-meme n'est PAS en base : il vit dans la variable DELETE_CODE du
-- serveur (voir src/env.ts), comme VIP_CODE et CONTRIBUTOR_CODE. Il se change
-- sur le serveur, sans republier l'application.
--
-- Cette table garde chaque essai, reussi ou refuse : c'est le journal demande,
-- et c'est elle qui sert a bloquer apres 5 mauvais codes en 15 minutes.
-- Ajout uniquement : aucune table existante n'est modifiee.
-- ---------------------------------------------------------------------------

BEGIN;

CREATE TABLE IF NOT EXISTS essais_suppression (
  id         bigserial PRIMARY KEY,
  place_id   uuid,
  device_id  uuid,
  ip         text,
  reussi     boolean NOT NULL,
  cree_le    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_essais_suppression_recents
  ON essais_suppression (cree_le DESC) WHERE reussi = false;

COMMIT;
