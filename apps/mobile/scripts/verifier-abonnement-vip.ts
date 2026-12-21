/**
 * Eprouve la TRANCHE 2 du module « Emploi & VIP » — la souscription sur place.
 *
 * CE QUE LE DOCUMENT DEMANDE (ecrans 4 a 6, decembre 2026) :
 *
 *   << Le commercant enregistre son etablissement SUR PLACE : position verifiee, limite
 *   autorisee 15 m de l'adresse. Le bouton reste grise tant que la distance depasse 15 m. >>
 *
 *   << Meme systeme de paiement que les annonces d'emploi. Votre fiche reste invisible tant que
 *   WIN n'a pas verifie le paiement. >>
 *
 *   << Fiche enregistree — Paiement declare — Validation par WIN — Fiche WIN VIP active pour
 *   1 an. En attendant, votre fiche reste invisible pour les autres utilisateurs. >>
 *
 * POURQUOI CE SCRIPT, ET CE QU'IL CHERCHE VRAIMENT.
 *
 * Trois defauts sont possibles ici, et aucun ne provoque d'erreur.
 *
 * LE PREMIER EST LA PRESENCE. Si le serveur ne mesure pas la distance, un bouton grise ne
 * protege rien : il suffit d'appeler la route directement pour enregistrer le commerce du
 * voisin depuis son salon, ou une adresse inventee au milieu d'un champ pour capter les
 * recherches d'un quartier. L'ecran est une politesse ; la garde est au serveur.
 *
 * LE DEUXIEME EST LE MONTANT. S'il venait du telephone, un appareil modifie souscrirait a cinq
 * cents dinars.
 *
 * LE TROISIEME EST LE PLUS DISCRET : un REFUS qui laisse la fiche invisible. Un refus porte sur
 * un paiement, pas sur l'etablissement — le commerce existe, l'adresse est juste, quelqu'un
 * s'est deplace pour l'enregistrer. Si elle restait cachee, la carte perdrait une adresse que
 * personne ne reviendrait jamais saisir, et rien ne le signalerait.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-abonnement-vip.ts
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/* LE FICHIER, ET NON L'INDEX DU CODE PARTAGE : l'index entraine schemas.ts, qui demande `zod`,
 * absent a l'etape du build ou ce controle tourne. Voir le 20 decembre. */
import { DISTANCE_MAX_VIP_M } from '../src/shared/tarifs';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  — ${detail}` : ''}`);
  if (!ok) fautes++;
}

const RACINE = resolve(__dirname, '../../..');
/* Les fichiers du depot sont en CRLF : une ancre multi-lignes ecrite en \n n'y trouverait rien,
 * et le controle passerait au vert sans avoir rien lu. */
const lire = (chemin: string) => readFileSync(resolve(RACINE, chemin), 'utf8').replace(/\r\n/g, '\n');

const migration = lire('apps/api/db/migrations/0020_abonnements_vip.sql');
const route = lire('apps/api/src/routes/abonnementsVip.ts');
const places = lire('apps/api/src/routes/places.ts');
const app = lire('apps/api/src/app.ts');
const partage = lire('packages/shared/src/tarifs.ts');
const hook = lire('apps/mobile/src/vip/useAbonnementVip.ts');
const formulaire = lire('apps/mobile/src/components/AddPlaceSheet.tsx');
const paiement = lire('apps/mobile/src/components/VipPaiementSheet.tsx');
const attente = lire('apps/mobile/src/components/VipAttenteSheet.tsx');
const presentation = lire('apps/mobile/src/components/VipPresentationSheet.tsx');
const accueil = lire('apps/mobile/app/index.tsx');

/* ------------------------------------------------------------------ 1 */
console.log('\nQUINZE METRES, ET LE MEME NOMBRE PARTOUT');

/* Le nombre du document est ecrit ici en toutes lettres : recopier celui du code ne le
 * prouverait pas, cela le repeterait. */
const QUINZE = 15;

verifier('la regle vaut quinze metres', DISTANCE_MAX_VIP_M === QUINZE, `${DISTANCE_MAX_VIP_M} m`);
verifier(
  'elle est posee dans le code partage, en un seul endroit',
  /export const DISTANCE_MAX_VIP_M = 15;/.test(partage),
);
verifier(
  'le serveur la lit depuis le code partage',
  /import \{ DISTANCE_MAX_VIP_M \} from '@win\/shared';/.test(route),
  'et non un 15 recopie dans la route',
);
verifier(
  "l'ecran la lit depuis le code partage",
  /DISTANCE_MAX_VIP_M,/.test(formulaire) && /from '\.\.\/shared'/.test(formulaire),
);
verifier(
  'aucun quinze ecrit a la main dans la route',
  !/>\s*15\b|15\s*m'/.test(route.replace(/\/\*[\s\S]*?\*\//g, '')),
  'hors commentaires',
);

/* ------------------------------------------------------------------ 2 */
console.log('\nLA PRESENCE EST MESUREE PAR LE SERVEUR, ET REFUSEE AU-DELA');

verifier(
  'la distance est mesuree par PostGIS, entre le telephone et la fiche',
  /ST_Distance\(\s*\n\s*p\.geom,\s*\n\s*ST_SetSRID\(ST_MakePoint\(\$\{input\.lon\}, \$\{input\.lat\}\), 4326\)::geography\s*\n\s*\) AS "distanceM"/.test(
    route,
  ),
);
verifier(
  'au-dela de la limite, la demande est refusee',
  /if \(distanceM > DISTANCE_MAX_VIP_M\) \{[\s\S]{0,400}?'trop_loin'/.test(route),
);
verifier(
  'le refus dit la distance mesuree',
  /\{ distanceM, maxM: DISTANCE_MAX_VIP_M \}/.test(route),
  'deux metres ou deux cents, ce n est pas le meme geste',
);
verifier(
  'la distance est arrondie au metre avant comparaison',
  /const distanceM = Math\.round\(lieu\.distanceM\);/.test(route),
  'refuser pour trois dix-milliardiemes de metre serait incomprehensible',
);
verifier(
  'la position est obligatoire dans la demande',
  /lat: z\.number\(\)\.min\(-90\)\.max\(90\),/.test(route) &&
    /lon: z\.number\(\)\.min\(-180\)\.max\(180\),/.test(route) &&
    !/lat: z\.number\(\)[^\n]*optional\(\)/.test(route),
  'une demande sans position serait une demande sans preuve de presence',
);
verifier(
  'la distance mesuree est gardee en base',
  /distance_m\s+double precision/.test(migration) && /\$\{distanceM\}/.test(route),
  'le jour ou la regle serait contournee, on veut pouvoir le voir',
);

/* ------------------------------------------------------------------ 3 */
console.log("\nLA FICHE DOIT ETRE LA SIENNE, ET LA CONDITION EST DANS LA REQUETE");

verifier(
  'la lecture de la fiche exige created_by',
  /WHERE p\.id = \$\{input\.placeId\}\s*\n\s*AND p\.created_by = \$\{deviceId\}/.test(route),
);
verifier(
  'la mise en attente aussi',
  /WHERE id = \$\{input\.placeId\} AND created_by = \$\{deviceId\}/.test(route),
  'pas seulement un test en amont : deux appels simultanes se glisseraient dedans',
);
verifier(
  'une fiche deja VIP ne peut pas etre resouscrite',
  /'deja_vip'/.test(route),
);
verifier(
  "la route exige un appareil identifie",
  /app\.post\('\/vip\/abonnements', \{ preHandler: \[app\.requireDevice\] \}/.test(route),
);

/* ------------------------------------------------------------------ 4 */
console.log("\nLE MONTANT VIENT DU SERVEUR — le telephone n'en envoie aucun");

verifier(
  'le serveur lit le tarif de l annee',
  /const tarifs = await lireTarifs\(\);\n\s*const montantDa = tarifs\.vip_annee;/.test(route),
);
verifier(
  "la demande n'a aucun champ de montant",
  !/montant/i.test(route.slice(route.indexOf('const souscriptionInput'), route.indexOf('export type AbonnementVip'))),
);
/* LA TRANCHE EST PRISE A PARTIR DE L'APPEL, et non jusqu'au premier `setReference` venu : ce
 * nom apparait des la declaration d'etat, donc AVANT l'appel — `slice(debut, fin)` avec une fin
 * plus petite que son debut rend une chaine VIDE, et un controle qui cherche quelque chose dans
 * le vide est vert quoi qu'il arrive. Le test de mutation l'a vu le 20 decembre. */
const envoiSouscription = (() => {
  const debut = paiement.indexOf('await souscrire(');
  return debut < 0 ? '' : paiement.slice(debut, paiement.indexOf('});', debut));
})();
verifier(
  'la tranche examinee contient bien l envoi',
  envoiSouscription.includes('placeId: demande.placeId') && envoiSouscription.length > 80,
  `${envoiSouscription.length} caracteres`,
);
verifier(
  "l'ecran de paiement n'envoie aucun montant",
  !/montant/i.test(envoiSouscription),
);
verifier(
  'le montant est grave dans la ligne',
  /montant_da  integer NOT NULL CHECK \(montant_da > 0\)/.test(migration) &&
    /\$\{montantDa\}/.test(route),
  'les abonnements deja payes gardent leur prix',
);

/* ------------------------------------------------------------------ 5 */
console.log("\nLA FICHE EN ATTENTE EST INVISIBLE AUX AUTRES, ET VISIBLE POUR SON AUTEUR");

verifier(
  'la souscription met la fiche en attente',
  /UPDATE places SET status = 'en_attente_vip'/.test(route),
);
/* CHAQUE REQUETE DE RECHERCHE, PRISE UNE PAR UNE.
 *
 * Compter les occurrences dans le fichier ne prouvait rien : en retirer une sur trois laissait
 * le compte au-dessus du seuil, et le controle au vert — c'est-a-dire une recherche qui rend les
 * fiches en attente, sans que rien ne le dise. Le test de mutation l'a vu. */
const RECHERCHES = [
  ['la recherche par nom', 'win_normalize(p.name)  % win_normalize(${q})'],
  ['la recherche par rectangle de carte', 'ST_MakeEnvelope(${west}, ${south}, ${east}, ${north}, 4326)::geography'],
] as const;
for (const [nom, marque] of RECHERCHES) {
  const i = places.indexOf(marque);
  /* On remonte de deux mille caracteres : le WHERE precede toujours ces marques dans la requete,
   * et aucune autre requete ne tient dans cet intervalle. */
  const requete = i < 0 ? '' : places.slice(Math.max(0, i - 2000), i);
  verifier(
    `${nom} ne rend que les fiches publiees`,
    i >= 0 && /AND p\.status = 'published'/.test(requete),
    i < 0 ? 'requete introuvable' : '',
  );
}
verifier(
  'son auteur continue de la voir',
  /WHERE p\.created_by = \$\{req\.deviceId!\}\n\s*AND p\.deleted_at IS NULL\n\s*ORDER BY/.test(places),
  '/places/mine ne filtre pas sur le statut',
);
verifier(
  "une seule demande en attente par fiche",
  /CREATE UNIQUE INDEX IF NOT EXISTS ux_abonnements_vip_attente[\s\S]{0,120}?WHERE statut = 'en_attente'/.test(
    migration,
  ),
  'un double appui ne cree pas deux demandes pour un seul paiement',
);
verifier(
  'un double appui rend la demande existante',
  /ON CONFLICT \(place_id\) WHERE statut = 'en_attente' DO NOTHING/.test(route) &&
    /SELECT id FROM abonnements_vip\n\s*WHERE place_id = \$\{input\.placeId\} AND statut = 'en_attente'/.test(route),
);

/* ------------------------------------------------------------------ 6 */
console.log('\nVALIDER ALLUME LA FICHE POUR UN AN ; REFUSER NE LA PUNIT PAS');

verifier(
  'la validation rend la fiche partenaire et visible',
  /SET is_partner = true, status = 'published'/.test(route),
);
/* LA REGLE S'EST ELARGIE LE 21 DECEMBRE, ET CE CONTROLE AVEC ELLE.
 *
 * La tranche 2 ecrivait `fin_le = CURRENT_DATE + INTERVAL '1 year'`, sans exception. La
 * tranche 3 a ouvert le renouvellement (section 7) : quand une annee court encore, la
 * nouvelle part de SA DATE DE FIN, et non d'aujourd'hui — sinon renouveler une semaine trop
 * tot couterait une semaine. Ce qui reste vrai dans les deux cas, et que ce controle garde :
 * une annee pleine, qui ne commence pas avant la validation. Le detail du depart est eprouve
 * par verifier-fin-annee-vip.ts, qui porte la section 7. */
verifier(
  "elle court un an, et jamais depuis l'envoi de la demande",
  /debut_le = CURRENT_DATE,\n\s*fin_le = \$\{depart\} \+ INTERVAL '1 year'/.test(route),
  'un paiement verifie en trois jours ne coute pas trois jours au client',
);
/* LA TRANCHE DE LA VALIDATION SEULE. Le meme motif existe dans la route du refus : cherche dans
 * tout le fichier, il restait vert alors meme que la validation ne verifiait plus l'etat — on
 * pouvait valider deux fois et prolonger l'abonnement d'un an a chaque appui. Vu par mutation. */
const trancheValider = (() => {
  const debut = route.indexOf("/admin/vip/abonnements/:id/valider");
  const fin = route.indexOf("/admin/vip/abonnements/:id/refuser");
  return debut < 0 || fin < debut ? '' : route.slice(debut, fin);
})();
verifier(
  'la tranche examinee est bien celle de la validation',
  trancheValider.includes("statut = 'actif'") && !trancheValider.includes("statut = 'refuse'"),
  `${trancheValider.length} caracteres`,
);
verifier(
  'on ne valide que ce qui attend',
  /WHERE id = \$\{req\.params\.id\} AND statut = 'en_attente'/.test(trancheValider),
  'valider deux fois ne prolonge pas l abonnement',
);
verifier(
  'LE REFUS REMET LA FICHE EN LIGNE comme adresse ordinaire',
  /UPDATE places SET status = 'published', updated_at = now\(\)\n\s*WHERE id = \$\{placeId\} AND status = 'en_attente_vip'/.test(
    route,
  ),
  "un refus porte sur un paiement, pas sur l'existence du commerce",
);
verifier(
  'le refus ne rend jamais la fiche partenaire',
  !/refuser[\s\S]{0,1200}is_partner = true/.test(route),
);
verifier(
  'les deux decisions laissent une trace',
  /'vip_validation'/.test(route) && /'vip_refus'/.test(route) && /'vip_souscription'/.test(route),
);
verifier(
  "les deux decisions sont reservees a l'administrateur",
  (route.match(/preHandler: \[app\.requireAdmin\]/g) ?? []).length >= 3,
);
verifier('les routes sont montees', /await app\.register\(abonnementVipRoutes\)/.test(app));

/* ------------------------------------------------------------------ 7 */
console.log("\nL'ECRAN NE PROMET QUE CE QUE LE SERVEUR ACCEPTE");

verifier(
  'le bouton reste grise au-dela de la limite',
  /disabled=\{submitting \|\| preparingPhoto \|\| \(vipPayant && !vipSurPlace\)\}/.test(formulaire),
);
verifier(
  'la distance est mesuree par la fonction commune, et non reecrite',
  /const distanceVipM = userFix \? Math\.round\(haversine\(userFix\.lat, userFix\.lon, saveLat, saveLon\)\) : null;/.test(
    formulaire,
  ),
);
verifier(
  'sans position, le bouton reste grise',
  /const vipSurPlace = distanceVipM !== null && distanceVipM <= DISTANCE_MAX_VIP_M;/.test(formulaire),
  "on ne peut pas affirmer qu'un commercant est devant sa porte quand on ignore ou il est",
);
verifier(
  'le bandeau annonce la distance et la limite',
  /t\('addPlace\.vipPositionOk', \{ m: distanceVipM \}\)/.test(formulaire) &&
    /t\('addPlace\.vipLimite', \{ m: DISTANCE_MAX_VIP_M \}\)/.test(formulaire),
);
verifier(
  "c'est le MEME formulaire que l'enregistrement ordinaire",
  /vipPayant\b/.test(formulaire) && !/function AddPlaceVipSheet/.test(formulaire),
  'un second formulaire aurait recopie mille lignes eprouvees',
);
verifier(
  'le refus des quinze metres a son propre message',
  /e\.code === 'trop_loin'/.test(paiement) && /t\('vip\.erreurTropLoin'/.test(paiement),
  "<< une erreur est survenue >> renverrait recommencer sans rien changer",
);

/* ------------------------------------------------------------------ 8 */
console.log("\nLES TROIS ECRANS S'ENCHAINENT, ET LE BOUTON N'EST PLUS GRISE");

verifier(
  "« Commencer l'enregistrement » ouvre le formulaire",
  /onCommencer=\{\(\) => \{\n\s*setVipOpen\(false\);\n\s*setVipFormOpen\(true\);/.test(accueil),
);
verifier(
  'le bouton de la presentation est devenu un vrai bouton',
  /onPress=\{onCommencer\}/.test(presentation),
);
verifier(
  'le formulaire VIP part de la position du commercant',
  /coords=\{vipFormOpen \? position : null\}/.test(accueil),
  "la regle des quinze metres n'a de sens que mesuree de la ou il se tient",
);
verifier(
  'le formulaire mene au paiement',
  /onVipSouscrire=\{\(infos\) => \{\n\s*setVipFormOpen\(false\);\n\s*setVipDemande\(infos\);/.test(accueil),
);
verifier(
  "le paiement mene a l'attente",
  /onEnvoye=\{\(\) => \{\n\s*setVipDemande\(null\);\n\s*setVipAttenteOpen\(true\);/.test(accueil),
);
verifier(
  'chaque ecran ferme le precedent',
  /setVipOpen\(false\);\n\s*setVipFormOpen\(true\);/.test(accueil) &&
    /setVipFormOpen\(false\);\n\s*setVipDemande\(infos\);/.test(accueil),
  'deux Modal empilees sur Android ne s affichent pas toujours dans le bon ordre',
);

/* ------------------------------------------------------------------ 9 */
console.log("\nL'ECRAN D'ATTENTE SAIT DIRE LES TROIS REPONSES");

verifier(
  'il montre les quatre etapes du document',
  /'etapeFiche'/.test(attente) &&
    /'etapePaiement'/.test(attente) &&
    /'etapeValidation'/.test(attente) &&
    /'etapeActive'/.test(attente),
);
verifier(
  "il dit aussi l'activation et le refus",
  /t\('vip\.etatActif'\)/.test(attente) && /t\('vip\.etatRefuse'\)/.test(attente),
  'un ecran qui ne saurait dire que l attente laisserait un refus muet',
);
verifier(
  'le motif du refus est affiche quand il y en a un',
  /abonnement\?\.motif \|\| t\('vip\.etatRefuseDetail'\)/.test(attente),
);
verifier(
  "l'attente se relit toute seule jusqu'a la decision",
  /refetchInterval: \(q\) => \(q\.state\.data\?\.abonnement\?\.statut === 'en_attente' \? 60_000 : false\)/.test(
    hook,
  ),
  'la fiche s allume sans que le commercant ait a rouvrir l application',
);
verifier(
  'il annonce que la fiche reste invisible',
  /t\('vip\.attenteInvisible'\)/.test(attente),
);

/* ------------------------------------------------------------------ 10 */
console.log('\nLES CINQ LANGUES DISENT TOUT');

type Dictionnaire = Record<string, Record<string, string>>;
const LANGUES = ['fr', 'en', 'ar', 'dz', 'kab'] as const;
const CLEFS_VIP = [
  'commencerNote',
  'paiementTitre',
  'paiementSousTitre',
  'unAn',
  'reference',
  'referencePlaceholder',
  'paiementNote',
  'envoyer',
  'erreurTropLoin',
  'erreurDejaVip',
  'erreurEnvoi',
  'monEtablissement',
  'statutFiche',
  'etatAttente',
  'etatAttenteDetail',
  'etatActif',
  'etatActifDetail',
  'etatRefuse',
  'etatRefuseDetail',
  'etapeFiche',
  'etapePaiement',
  'etapeValidation',
  'etapeActive',
  'attenteInvisible',
  'attentePrevenu',
  'recuMontant',
] as const;
const CLEFS_FORMULAIRE = [
  'vipPayantTitle',
  'vipPositionOk',
  'vipTropLoin',
  'vipSansPosition',
  'vipLimite',
  'vipPayantSave',
] as const;

for (const langue of LANGUES) {
  const dico = JSON.parse(lire(`apps/mobile/src/i18n/locales/${langue}.json`)) as Dictionnaire;
  const manque = [
    ...CLEFS_VIP.filter((c) => !dico.vip?.[c]),
    ...CLEFS_FORMULAIRE.filter((c) => !dico.addPlace?.[c]),
  ];
  verifier(`${langue} : les libelles de la souscription`, manque.length === 0, manque.join(', '));
  verifier(
    `${langue} : la limite s'ecrit avec le nombre du code`,
    (dico.addPlace?.vipLimite ?? '').includes('{{m}}'),
    dico.addPlace?.vipLimite ?? '(absent)',
  );
  verifier(
    `${langue} : aucun quinze fige dans les libelles`,
    !/\b15\b/.test(String(dico.addPlace?.vipLimite ?? '') + String(dico.vip?.erreurTropLoin ?? '')),
  );
}

/* ------------------------------------------------------------------ */
console.log(
  fautes === 0
    ? "\nLa souscription WIN VIP tient : le serveur mesure la presence, decide le montant, et un\n"
      + 'refus ne fait pas disparaitre une adresse.\n'
    : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
