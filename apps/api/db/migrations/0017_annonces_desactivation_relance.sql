-- ---------------------------------------------------------------------------
-- MODULE EMPLOI : DESACTIVER, SUPPRIMER, ET PREVENIR AVANT LA FIN
--
-- Demande d'arsanne du 11 decembre :
--
--   << On va ajouter un espace dans administrateur pour que l'administrateur
--      puisse desactiver une annonce. Et l'annonce sera automatiquement
--      disparue apres la periode. Quand un utilisateur cree une annonce d'une
--      duree de 7 jours par exemple, 24 heures avant le 7e jour, il va envoyer
--      un email vers le client pour l'informer que son annonce sera supprimee
--      de l'application. Et c'est a lui de renouveler. Et dans l'espace admin,
--      on va donner la main a l'administrateur pour supprimer une annonce. >>
--
-- CE QUI EXISTAIT DEJA, ET QU'IL NE FAUT SURTOUT PAS REFAIRE.
--
-- << L'annonce sera automatiquement disparue apres la periode >> EST DEJA LE
-- CAS, depuis la toute premiere migration du module (0006). L'expiration n'est
-- pas un drapeau qu'une tache de fond viendrait lever : c'est une DATE, et la
-- requete de lecture compare `expires_at` a l'heure courante. Une annonce de
-- sept jours cesse d'etre servie a la seconde ou ses sept jours sont ecoules,
-- meme si le serveur a redemarre vingt fois entre-temps. Rien a ajouter ici :
-- cette migration ne touche pas a l'expiration.
--
-- CE QUI MANQUAIT, ET QUE CETTE MIGRATION APPORTE : trois choses.
-- ---------------------------------------------------------------------------

BEGIN;

-- 1. LA DESACTIVATION -------------------------------------------------------
--
-- UN QUATRIEME ETAT, ET NON UN DRAPEAU A COTE DU STATUT.
--
-- La tentation etait d'ajouter `visible boolean DEFAULT true`. Elle fabrique
-- une ambiguite immediate : que signifie une annonce `status = 'rejected'` et
-- `visible = true` ? Rien. Deux sources de verite pour une seule question —
-- << cette annonce est-elle servie ? >> — divergent toujours, et c'est
-- l'affichage qui tranche au hasard.
--
-- `suspended` entre donc dans le statut lui-meme. Le gain est net et il est
-- gratuit : la requete publique filtre deja `status = 'active'`, et les trois
-- index partiels portent deja `WHERE status = 'active'`. Une annonce suspendue
-- sort donc de la liste ET des index SANS QU'UNE SEULE LIGNE DE LECTURE NE
-- CHANGE. Aucun risque d'oublier un endroit.
--
-- POURQUOI LA SUSPENSION NE TOUCHE PAS `expires_at`. L'employeur a paye des
-- jours de calendrier, pas des jours d'affichage. Mettre l'expiration en pause
-- pendant la suspension lui rendrait le temps perdu — ce qui serait genereux
-- envers un annonceur qu'on vient justement de masquer pour un motif. Et
-- surtout : cela demanderait de memoriser le temps restant, donc une colonne
-- de plus, donc la divergence qu'on vient d'eviter. La suspension masque,
-- elle ne prolonge pas.

ALTER TABLE job_offers DROP CONSTRAINT IF EXISTS job_offers_status_check;
ALTER TABLE job_offers
  ADD CONSTRAINT job_offers_status_check
  CHECK (status IN ('pending', 'active', 'rejected', 'suspended'));

ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS suspended_at timestamptz;
ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS suspended_by uuid
  REFERENCES admins(id) ON DELETE SET NULL;
ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS suspended_motif text;

COMMENT ON COLUMN job_offers.suspended_at IS
  'Quand un administrateur a masque l''annonce. REVERSIBLE : la remise en ligne repasse status a active sans toucher expires_at.';

-- L'espace admin a besoin de retrouver ce qu'il a masque, sinon la suspension
-- est un aller sans retour par l'interface.
CREATE INDEX IF NOT EXISTS job_offers_suspendues_idx
  ON job_offers (suspended_at DESC)
  WHERE status = 'suspended';

-- 2. LA RELANCE, VINGT-QUATRE HEURES AVANT LA FIN ---------------------------
--
-- UNE DATE D'ENVOI, ET NON UN BOOLEEN << RELANCE ENVOYEE >>.
--
-- La date dit tout ce qu'un booleen dit, et repond en plus a la seule question
-- qu'on se posera vraiment le jour ou un employeur affirmera n'avoir rien
-- recu : QUAND est-elle partie. Un booleen aurait oblige a fouiller les
-- journaux du serveur, qui tournent.
--
-- ELLE EST AUSSI LE VERROU CONTRE LE DOUBLE ENVOI, et c'est son role le plus
-- important. La passe de relance la pose dans la MEME requete que sa selection
-- (UPDATE ... WHERE relance_envoyee_at IS NULL ... RETURNING) : deux passes
-- simultanees, ou deux instances de l'API derriere le meme Postgres, ne
-- peuvent pas reclamer la meme annonce. Sans cela, un employeur recevrait le
-- meme courriel toutes les quinze minutes pendant sa derniere journee.
--
-- NULL VEUT DIRE << PAS ENCORE PREVENU >>, jamais << pas concerne >>. Une
-- annonce qui n'a pas d'adresse de courriel reste a NULL pour toujours, et
-- c'est exact : on ne l'a effectivement pas prevenue.

ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS relance_envoyee_at timestamptz;

COMMENT ON COLUMN job_offers.relance_envoyee_at IS
  'Envoi du courriel de relance. Pose dans la meme requete que la selection : c''est le verrou contre le double envoi.';

-- L'INDEX PORTE EXACTEMENT LA QUESTION DE LA PASSE : les annonces actives, non
-- encore relancees, rangees par leur echeance. La passe tourne toutes les
-- quinze minutes ; sans cet index elle relirait la table entiere quatre-vingt
-- seize fois par jour, pour n'en retenir le plus souvent aucune.
CREATE INDEX IF NOT EXISTS job_offers_a_relancer_idx
  ON job_offers (expires_at)
  WHERE status = 'active' AND relance_envoyee_at IS NULL AND expires_at IS NOT NULL;

-- 3. LE RENOUVELLEMENT ------------------------------------------------------
--
-- << Et c'est a lui de renouveler. >> Renouveler, c'est RACHETER la meme
-- annonce : un nouveau versement, donc un nouveau passage par la verification
-- de l'administrateur — exactement le chemin de la premiere publication. On ne
-- prolonge donc pas une annonce expiree, on la REMET EN ATTENTE, et le
-- compteur des jours repartira de son activation.
--
-- `renouvelee_de` garde le lien vers l'annonce precedente. C'est ce qui permet
-- de repondre, dans l'espace admin, a << cet employeur est-il un habitue ? >>
-- sans comparer des titres a la main.

ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS renouvelee_de uuid
  REFERENCES job_offers(id) ON DELETE SET NULL;

COMMENT ON COLUMN job_offers.renouvelee_de IS
  'L''annonce que celle-ci renouvelle. Un renouvellement est un nouveau depot, pas une prolongation : il repasse par pending.';

COMMIT;
