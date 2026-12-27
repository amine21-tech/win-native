-- ---------------------------------------------------------------------------
-- SENS INTERDITS — document << Boutons voiture / a pied + Sens interdit >>.
-- ET LIEUX RETIRES — suppression des adresses venues de l'ancien serveur.
--
-- Ajout uniquement : aucune table existante n'est modifiee.
-- ---------------------------------------------------------------------------

BEGIN;

-- Un signalement par personne. C'est lui qu'on compte : deux appareils
-- differents, meme rue, meme sens.
CREATE TABLE IF NOT EXISTS signalements_sens_interdit (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id        uuid NOT NULL,
  mode             text NOT NULL CHECK (mode IN ('pieton','voiture')),
  position         geography(Point, 4326) NOT NULL,
  precision_m      real,
  -- Direction suivie par la personne, et « Inverser » si elle l'a touche.
  cap_deg          real NOT NULL,
  inverse          boolean NOT NULL DEFAULT false,
  -- Direction INTERDITE aux voitures, alignee sur la rue.
  interdit_cap_deg real NOT NULL,
  -- Le troncon, oriente dans le sens interdit.
  troncon          geography(LineString, 4326) NOT NULL,
  way_id           bigint,
  rue              text,
  cree_le          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_signalements_sens_position
  ON signalements_sens_interdit USING gist (position);
CREATE INDEX IF NOT EXISTS ix_signalements_sens_appareil
  ON signalements_sens_interdit (device_id, cree_le DESC);

-- Permanent jusqu'a levee : aucune date d'expiration.
CREATE TABLE IF NOT EXISTS sens_interdits (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  troncon          geography(LineString, 4326) NOT NULL,
  interdit_cap_deg real NOT NULL,
  way_id           bigint,
  rue              text,
  confirmations    integer NOT NULL DEFAULT 2,
  statut           text NOT NULL DEFAULT 'actif' CHECK (statut IN ('actif','leve')),
  -- Les signalements anterieurs ne comptent pas : apres une levee, il en faut
  -- deux NOUVEAUX pour reactiver.
  compte_depuis    timestamptz NOT NULL DEFAULT '-infinity',
  active_le        timestamptz NOT NULL DEFAULT now(),
  leve_le          timestamptz
);
CREATE INDEX IF NOT EXISTS ix_sens_interdits_troncon
  ON sens_interdits USING gist (troncon);

-- << Toujours la ? >> : une reponse par personne.
CREATE TABLE IF NOT EXISTS sens_interdit_reponses (
  sens_interdit_id uuid NOT NULL REFERENCES sens_interdits(id) ON DELETE CASCADE,
  device_id        uuid NOT NULL,
  toujours_la      boolean NOT NULL,
  cree_le          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (sens_interdit_id, device_id)
);

-- Les adresses de l'ancien serveur du site n'existent pas dans places : on ne
-- peut pas les y supprimer. On retient donc ici celles qu'on ne montre plus.
CREATE TABLE IF NOT EXISTS lieux_retires (
  id         text PRIMARY KEY,
  device_id  uuid,
  retire_le  timestamptz NOT NULL DEFAULT now()
);

COMMIT;
