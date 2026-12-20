-- ABONNEMENTS WIN VIP — document « WIN DZ — Emploi et VIP », ecrans 4 a 8 (decembre 2026).
--
--   << Le commercant enregistre son etablissement SUR PLACE (moins de 15 m), paie l'annee, et
--   sa fiche reste invisible tant que WIN n'a pas verifie le paiement. >>
--
-- POURQUOI UNE TABLE, ET NON DEUX COLONNES SUR LA FICHE.
--
-- Un abonnement a une vie propre : il est demande, il attend, il est valide ou refuse, il court
-- un an, il se renouvelle. Poser ces etats sur `places` aurait melange ce qu'est un lieu et ce
-- qu'un commercant a paye — et surtout, cela aurait efface l'histoire a chaque renouvellement.
-- Le jour ou un client conteste << j'ai paye en janvier >>, c'est cette table qui repond.
--
-- CE QU'ELLE NE FAIT PAS : elle n'encaisse rien. Le paiement se fait par BaridiMob, virement ou
-- justificatif, comme pour les annonces d'emploi ; ici on garde la DECLARATION du commercant et
-- la decision de WIN. C'est ce que le document decrit, et c'est tout ce qu'un depot public peut
-- porter sans toucher a de l'argent.

BEGIN;

CREATE TABLE IF NOT EXISTS abonnements_vip (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- ON DELETE CASCADE : si la fiche disparait, l'abonnement qui la designe n'a plus d'objet.
  -- La trace du paiement, elle, reste dans moderation_log et dans les courriels.
  place_id    uuid NOT NULL REFERENCES places (id) ON DELETE CASCADE,

  -- L'appareil qui a souscrit : c'est lui, et lui seul, qui relit l'etat de sa demande.
  device_id   uuid NOT NULL,

  -- Le montant VENANT DU SERVEUR, grave le jour de la souscription (point 10 : « les
  -- abonnements deja payes gardent leur prix »). Une hausse ulterieure ne le touche pas.
  montant_da  integer NOT NULL CHECK (montant_da > 0),

  -- Les trois moyens du document, et les memes mots que pour les annonces d'emploi
  -- (routes/jobs.ts : 'baridimob', 'virement', 'email') : deux vocabulaires pour le meme
  -- paiement finiraient par diverger dans les ecrans d'administration.
  moyen_paiement text NOT NULL CHECK (moyen_paiement IN ('baridimob', 'virement', 'email')),
  reference   text,

  -- LA DISTANCE MESUREE AU MOMENT DE LA SOUSCRIPTION, en metres.
  --
  -- Elle est gardee parce qu'elle est la preuve de la regle : le jour ou un commercant affirme
  -- avoir enregistre depuis sa boutique, c'est ce nombre qui le dit. Le serveur refuse au-dela
  -- de quinze metres, donc aucune ligne ne devrait en porter plus ; si l'une en porte, c'est
  -- que la regle a ete contournee, et on veut pouvoir le voir.
  distance_m  double precision,

  statut      text NOT NULL DEFAULT 'en_attente'
              CHECK (statut IN ('en_attente', 'actif', 'refuse')),

  debut_le    date,
  fin_le      date,
  valide_par  uuid,
  valide_le   timestamptz,
  motif       text,

  created_at  timestamptz NOT NULL DEFAULT now()
);

-- UNE SEULE DEMANDE EN ATTENTE PAR FICHE.
--
-- Sans cette contrainte, un double appui sur « Envoyer pour validation » cree deux demandes
-- pour le meme etablissement : l'administrateur en valide une, refuse l'autre, et le commercant
-- recoit deux reponses contradictoires pour un seul paiement. L'index est partiel — les
-- abonnements passes, actifs ou refuses, peuvent s'empiler autant que de renouvellements.
CREATE UNIQUE INDEX IF NOT EXISTS ux_abonnements_vip_attente
  ON abonnements_vip (place_id)
  WHERE statut = 'en_attente';

-- La file d'attente de l'administrateur, et la relecture par le commercant.
CREATE INDEX IF NOT EXISTS ix_abonnements_vip_statut
  ON abonnements_vip (statut, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_abonnements_vip_device
  ON abonnements_vip (device_id, created_at DESC);

-- LA FICHE EN ATTENTE EST INVISIBLE, et c'est un etat de `places.status`.
--
-- Les deux requetes de recherche ne rendent que `status = 'published'` : poser
-- 'en_attente_vip' suffit donc a tenir la promesse de l'ecran 6 — << votre fiche reste
-- invisible pour les autres utilisateurs >> — sans toucher une ligne du moteur de recherche.
--
-- Son auteur, lui, continue de la voir : /places/mine ne filtre pas sur le statut. C'est
-- voulu — il doit pouvoir relire et corriger ce qu'il vient d'enregistrer pendant qu'il attend.
COMMENT ON COLUMN places.status IS
  'published | en_attente_vip (souscription WIN VIP en cours de validation) | autres etats de moderation';

COMMIT;
