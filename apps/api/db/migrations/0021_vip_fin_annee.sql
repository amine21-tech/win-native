-- FIN D'ANNEE, RENOUVELLEMENT ET REGLE D'OR — document « WIN DZ — Emploi et VIP »,
-- sections 5, 6 et 7 (ecrans 7 et 8, decembre 2026).
--
-- La tranche 2 a livre la souscription : demander, payer, attendre, etre valide ou refuse.
-- Elle s'arretait la. Ce que cette migration ajoute, c'est la SUITE DE LA VIE d'un abonnement —
-- il court un an, il previent avant de finir, il expire, il se renouvelle.
--
-- Rien n'est modifie : quatre colonnes, un etat de plus, deux index et une vue.

BEGIN;

-- ============================================================================================
-- 1. L'ETAT « expire », QUATRIEME DE SON TABLEAU
-- ============================================================================================
--
--   << expire · Date de fin depassee sans renouvellement (declassement) · Visible, mais en
--   adresse normale : plus de mise en avant. >>
--
-- Il manquait. La contrainte n'acceptait que trois etats, et la tache de fin d'annee n'aurait
-- donc pas pu ecrire le sien : elle aurait echoue en silence, une fois par nuit, sans que rien
-- ne le dise — les abonnements seraient restes « actif » pour toujours.
--
-- ON REMPLACE LA CONTRAINTE, ON N'EN AJOUTE PAS UNE SECONDE : deux contraintes sur la meme
-- colonne se verifient toutes les deux, et la plus ancienne continuerait de refuser 'expire'.
ALTER TABLE abonnements_vip DROP CONSTRAINT IF EXISTS abonnements_vip_statut_check;
ALTER TABLE abonnements_vip
  ADD CONSTRAINT abonnements_vip_statut_check
  CHECK (statut IN ('en_attente', 'actif', 'refuse', 'expire'));

-- ============================================================================================
-- 2. QUI A ENREGISTRE : le client lui-meme, un salarie, l'administrateur
-- ============================================================================================
--
--   << Le code d'acces sert a identifier qui a enregistre (colonne source = "salarie"). >>
--
-- Les deux chemins de son tableau 4 aboutissent a la meme table. Sans cette colonne, on ne
-- saurait plus, trois mois plus tard, si un hotel a souscrit seul ou a ete demarche — et c'est
-- la seule facon de mesurer ce que le demarchage rapporte.
--
-- DEFAUT 'client' : c'est ce qu'est, par construction, toute ligne ecrite par la tranche 2.
ALTER TABLE abonnements_vip
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'client';
ALTER TABLE abonnements_vip DROP CONSTRAINT IF EXISTS abonnements_vip_source_check;
ALTER TABLE abonnements_vip
  ADD CONSTRAINT abonnements_vip_source_check
  CHECK (source IN ('client', 'salarie', 'admin'));

-- ============================================================================================
-- 3. LA PRECISION DU GPS, GARDEE AVEC LA DISTANCE
-- ============================================================================================
--
--   << Le telephone envoie sa position ET SA PRECISION ; le serveur calcule la distance a
--   l'adresse et l'enregistre. Si la precision GPS est mauvaise (plus de 20 m), demander de
--   reessayer a l'air libre. >>
--
-- Une distance de huit metres mesuree avec une precision de cinquante n'est pas une preuve de
-- presence : c'est un nombre. Les deux se lisent ensemble, donc les deux se gardent ensemble.
ALTER TABLE abonnements_vip
  ADD COLUMN IF NOT EXISTS precision_gps_m double precision;

-- ============================================================================================
-- 4. LES DEUX RAPPELS, MARQUES SUR LA LIGNE ELLE-MEME
-- ============================================================================================
--
--   << 7 jours avant la fin : rappel. 1 jour avant : deuxieme rappel. >>
--
-- POURQUOI DES DRAPEAUX, ET NON UNE DATE D'ENVOI. La passe de fin d'annee repasse toutes les
-- quinze minutes : pendant les sept derniers jours, elle rencontre le meme abonnement six cent
-- soixante-douze fois. Le drapeau est ce qui permet de RECLAMER la ligne et de l'envoyer dans
-- la meme requete — exactement comme la relance des annonces d'emploi le fait depuis le
-- 11 decembre (lib/relanceAnnonces.ts). Sans lui, le commercant recoit six cent soixante-douze
-- courriels.
ALTER TABLE abonnements_vip
  ADD COLUMN IF NOT EXISTS rappel_j7_le timestamptz;
ALTER TABLE abonnements_vip
  ADD COLUMN IF NOT EXISTS rappel_j1_le timestamptz;

-- ============================================================================================
-- 5. UNE REFERENCE DE PAIEMENT NE SERT QU'UNE FOIS
-- ============================================================================================
--
--   << Reference de paiement unique : une meme reference ne peut servir qu'une fois (empeche
--   de reutiliser un recu). >>
--
-- C'est la protection la moins visible et la plus utile de sa section 6. Un reçu BaridiMob se
-- photographie ; sans cet index, le meme numero vaut autant d'abonnements qu'on en declare, et
-- l'administrateur qui valide n'a aucun moyen de s'en apercevoir — il voit une reference
-- plausible, il valide.
--
-- PARTIEL SUR `reference IS NOT NULL` : la reference reste facultative, le document ne
-- l'exigeant pas (un versement en especes a un salarie n'en a pas). Plusieurs lignes sans
-- reference restent donc permises ; ce sont celles QUI EN PORTENT UNE qui ne peuvent pas la
-- partager.
--
-- SUR LE TEXTE NETTOYE : « BM 12345 », « bm12345 » et « BM12345 » sont la meme reference pour
-- un oeil humain. Comparer les chaines brutes laisserait passer le meme reçu a trois reprises
-- pour un espace et une majuscule.
CREATE UNIQUE INDEX IF NOT EXISTS ux_abonnements_vip_reference
  ON abonnements_vip (lower(regexp_replace(reference, '[^a-zA-Z0-9]', '', 'g')))
  WHERE reference IS NOT NULL AND reference <> '';

-- La file de la fin d'annee, et la lecture du VIP calcule ci-dessous.
CREATE INDEX IF NOT EXISTS ix_abonnements_vip_fin
  ON abonnements_vip (fin_le)
  WHERE statut = 'actif';
CREATE INDEX IF NOT EXISTS ix_abonnements_vip_place
  ON abonnements_vip (place_id, statut);

-- ============================================================================================
-- 6. LA REGLE D'OR : LE VIP EST CALCULE, JAMAIS DECLARE
-- ============================================================================================
--
--   << C'est le serveur qui decide. Le statut "VIP actif" n'est jamais envoye par
--   l'application. Il est calcule a partir de la table des abonnements : VIP = abonnement
--   "actif" ET date de fin non depassee. Ainsi, MEME SI LA TACHE DE NUIT TOMBE EN PANNE, une
--   fiche expiree cesse d'etre VIP automatiquement. >>
--
-- C'est la phrase la plus importante du document, et c'est une phrase sur les PANNES. Un
-- drapeau `is_partner` pose a la validation reste vrai pour l'eternite : il faut que quelque
-- chose vienne l'eteindre, et ce quelque chose peut echouer — conteneur arrete, base en lecture
-- seule, erreur dans la passe. Une fiche payee un an resterait alors mise en avant trois ans.
--
-- La vue renverse la charge : rien n'a besoin de tourner pour qu'un abonnement finisse. Il
-- finit parce que la date est passee, et la requete le constate a chaque lecture.
CREATE OR REPLACE VIEW v_adresses_vip_actives AS
  SELECT place_id, fin_le
    FROM abonnements_vip
   WHERE statut = 'actif'
     AND fin_le > CURRENT_DATE;

COMMENT ON VIEW v_adresses_vip_actives IS
  'Regle d''or : VIP = abonnement actif ET date de fin non depassee. Lue par la recherche.';

COMMIT;
