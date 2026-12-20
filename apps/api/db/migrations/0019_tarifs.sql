-- ---------------------------------------------------------------------------
-- LES TROIS TARIFS, MODIFIABLES PAR L'ADMINISTRATEUR
--
-- Document « WIN DZ — Emploi et VIP », point 10 (decembre 2026) :
--   << L'administrateur modifie lui-meme, dans son compte, les 3 montants :
--   annonce d'emploi a la semaine (1000 DA), au mois (2000 DA), VIP a l'annee
--   (5000 DA), puis valide. >>
--
-- POURQUOI LES PRIX QUITTENT LE CODE. Ils vivaient dans
-- packages/shared/src/constants.ts, c'est-a-dire DANS L'APPLICATION INSTALLEE.
-- Changer mille dinars en mille deux cents demandait donc une compilation, une
-- publication, et que chaque employeur mette son telephone a jour — et pendant
-- ce temps deux versions de l'application annonçaient deux prix differents pour
-- la meme annonce. Ici, le montant change en base et tout le monde le lit.
--
-- << Le serveur lit toujours le montant dans ces reglages : l'application ne
-- l'envoie jamais, donc personne ne peut payer moins. >> C'est la raison d'etre
-- de la table, plus encore que la commodite : un prix envoye par le telephone
-- est un prix que le telephone peut changer.
--
-- Ajout uniquement : aucune table existante n'est modifiee, hormis une colonne
-- ajoutee a job_offers pour y graver le montant paye.
-- ---------------------------------------------------------------------------

BEGIN;

CREATE TABLE IF NOT EXISTS tarifs (
  cle         text PRIMARY KEY
                CHECK (cle IN ('emploi_semaine', 'emploi_mois', 'vip_annee')),
  montant_da  integer NOT NULL CHECK (montant_da > 0),
  modifie_par uuid,
  modifie_le  timestamptz NOT NULL DEFAULT now()
);

-- Les valeurs de depart sont celles qui etaient en dur dans le code : la
-- migration ne change aucun prix, elle deplace seulement l'endroit ou il vit.
-- ON CONFLICT DO NOTHING : rejouee, elle ne remet pas les prix d'origine par
-- dessus ceux que l'administrateur aura choisis.
INSERT INTO tarifs (cle, montant_da) VALUES
  ('emploi_semaine', 1000),
  ('emploi_mois',    2000),
  ('vip_annee',      5000)
ON CONFLICT (cle) DO NOTHING;

-- << La date, l'auteur et l'ancien montant de chaque modification sont
-- conserves. >> Un prix qui change sans trace est un litige sans arbitre : un
-- employeur qui affirme avoir paye mille dinars ne peut etre ni cru ni dementi.
CREATE TABLE IF NOT EXISTS tarifs_historique (
  id          bigserial PRIMARY KEY,
  cle         text NOT NULL,
  ancien_da   integer,
  nouveau_da  integer NOT NULL,
  modifie_par uuid,
  modifie_le  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_tarifs_historique_cle
  ON tarifs_historique (cle, modifie_le DESC);

-- LE MONTANT PAYE, GRAVE DANS L'ANNONCE.
--
--   << Le nouveau montant s'applique aux nouvelles souscriptions ; les
--   abonnements et annonces deja payes gardent le prix paye (le montant est
--   enregistre avec chaque abonnement). >>
--
-- Sans cette colonne, le prix d'une annonce se recalculerait a chaque lecture
-- depuis le tarif DU JOUR : le lendemain d'une hausse, toutes les annonces de
-- la veille afficheraient un montant que personne n'a paye.
--
-- NULL pour les annonces anterieures, et c'est voulu : leur prix se lit alors
-- dans les constantes de leur formule, comme avant. Les remplir ici reviendrait
-- a leur inventer un montant.
ALTER TABLE job_offers
  ADD COLUMN IF NOT EXISTS montant_da integer;

COMMIT;
