import { useCallback, useEffect, useRef, useState } from 'react';
import { usePlaces } from '../store/places';
import {
  CATEGORY_OSM,
  CATEGORY_OSM_ALT,
  CATEGORY_SEARCH_TERM,
  CITY_ALIASES,
  corrigerLieu,
  CURATED_AIRPORTS,
  CURATED_PORTS,
  countryLabel,
  mergeCurated,
  normalizeCity,
  classerPoint18,
  estLieuPublic,
  estQuartierVise,
  estWilayaVisee,
  rayonProximiteActif,
  rayonVipActif,
  translittererRequete,
  wilayasVisees,
  PERIMETRE_VIP_M,
  rankSearchResults,
  rubriqueDemandee,
  sansRayon,
  vipPuisDistance,
  type Language,
} from '../shared';
import {
  fetchPhoton,
  fetchPhotonCategory,
  fetchPhotonNearby,
  type Coords,
  type GeocodedResult,
} from './geocode';
import { paysDuLieu } from '../pays/pays';
import { demanderWin, parLaRoute, type FicheWin, type ModeRecherche, type ReponseWin } from './rechercheWin';

const DEBOUNCE_MS = 150;

/* LE PRECHAUFFAGE A ETE RETIRE, ET IL FAUT DIRE POURQUOI.
 *
 * Il y avait ici vingt recherches lancees au demarrage, une toutes les 400 ms, sur les mots
 * les plus tapes : << aeroport >>, << hopital >>, << pharmacie >>... L'idee etait bonne sur le
 * papier — quand l'utilisateur tape enfin, la reponse est deja la. Mesure le 20 octobre 2026,
 * la rafale reproduite a l'identique : les vingt requetes sont restees sans reponse, et le
 * service a continue de nous ignorer pendant plus d'une minute.
 *
 * Autrement dit, la fonction censee rendre la recherche instantanee la rendait INUTILISABLE
 * pour la minute suivante — et comme un geocodeur muet laisse une liste reduite a nos seules
 * fiches, c'est exactement le defaut que le client a signale.
 *
 * La vitesse ne se gagne pas en demandant plus souvent. Elle se gagne en ne redemandant pas :
 * c'est ce que fait desormais le cache partage du serveur, ou une recherche faite par
 * quelqu'un d'autre repond en quelques millisecondes (voir apps/api/src/routes/geocode.ts).
 */

const CACHE_TTL_MS = 3 * 60 * 1000;
/** Un partenaire au-dela de cette distance n'est plus mis en avant (reste trouvable par son nom). */
/** Rayon INTERROGE pour une rubrique : 50 km, soit une wilaya entiere.
 *
 * IL RESTE LARGE ALORS QUE LE POINT 11 DEMANDE CINQ KILOMETRES, et ce n'est pas une
 * contradiction : on demande large et on resserre ensuite, parce qu'un seul appel reseau tient
 * dans les trois cents millisecondes exigees la ou une cascade de requetes a cinq, quinze puis
 * trente kilometres n'y tiendrait pas. Le resserrage se fait sur les resultats — voir
 * rayonProximiteActif. */
const RUBRIQUE_RAYON_KM = 50;

/**
 * Cache memoire, module-scope : partage entre tous les usages de l'ecran de
 * recherche (il n'y en a qu'un a la fois), comme le `searchCache` de v83.
 * Vide integralement apres tout ajout de lieu — voir clearSearchCache().
 */
const cache = new Map<string, { at: number; value: SearchOutcome }>();

/**
 * Nombre de recherches gardees en memoire.
 *
 * Le cache n'avait aucune borne : une session longue — un trajet ou l'on cherche vingt stations,
 * puis des restaurants, puis des pharmacies — le faisait grossir sans fin, chaque entree
 * retenant une liste complete de resultats. Sur un telephone modeste, c'est de la memoire prise
 * a la carte elle-meme.
 *
 * Cent entrees couvrent tres largement un aller-retour : au-dela, c'est la plus ANCIENNE
 * qui part. Une recherche reutilisee se replace en tete, de sorte que les habitudes de
 * quelqu'un — son travail, l'ecole des enfants — ne se font jamais evincer par une recherche
 * faite une seule fois.
 */
const CACHE_MAX = 100;

/** La cle d'une recherche : le texte, la langue, et le quartier ou l'on se trouve. */
function cleCache(q: string, here: Coords | null, lang: Language, mode: ModeRecherche): string {
  const lieu = here ? `${here.lat.toFixed(2)},${here.lon.toFixed(2)}` : 'noloc';
  return `${q.toLowerCase().trim()}|${lang}|${mode}|${lieu}`;
}

function cacheSet(cle: string, value: SearchOutcome) {
  // Reecrire une cle existante ne la remonte pas dans l'ordre d'insertion : on la retire
  // d'abord. Sans cela, la plus utilisee pourrait etre la premiere expulsee.
  cache.delete(cle);
  cache.set(cle, { at: Date.now(), value });
  while (cache.size > CACHE_MAX) {
    const plusAncienne = cache.keys().next().value;
    if (plusAncienne === undefined) break;
    cache.delete(plusAncienne);
  }
}

export function clearSearchCache() {
  cache.clear();
}

function mapPlace(p: FicheWin, lang: Language): GeocodedResult {
  const line1 = [p.houseNumber, p.street].filter(Boolean).join(' ') || p.enseigne || p.name;
  const line2 = [p.postalCode, p.city].filter(Boolean).join(' ');
  // LE PAYS VIENT DE LA SOURCE QUI L'A DONNE, et des coordonnees seulement a defaut.
  //
  // Il venait des COORDONNEES, parce que des fiches ajoutees par une version anterieure
  // portent « DZ » en dur et faisaient apparaitre une adresse parisienne en « Algerie ». Le
  // remede a cree l'autre defaut : le rectangle des coordonnees etiquetait Annaba « Tunisie ».
  // `paysDuLieu` garde les deux garde-fous en les ordonnant — le code ISO rendu par Photon ou
  // Nominatim d'abord, qui n'existait pas quand ce commentaire a ete ecrit, le reste ensuite.
  const pays = countryLabel(
    { countryCode: paysDuLieu(p) ?? p.country },
    /* LE GEOCODEUR NE PARLE NI DARIJA NI KABYLE. La darija passe par l'arabe, dont elle
     * partage l'ecriture et les noms de pays. Le kabyle passe par le FRANCAIS : les noms de
     * lieux d'Algerie y sont ceux que tout le monde lit sur les panneaux, alors qu'une
     * demande en << kab >> ferait repondre le serveur en anglais. */
    lang === 'dz' ? 'ar' : lang === 'kab' ? 'fr' : lang,
  );
  return {
    name: p.name || line1,
    displayName: [line1, line2, pays].filter(Boolean).join(', '),
    lat: p.lat,
    lon: p.lon,
    source: 'win',
    placeId: p.id,
    category: p.category,
    photoUrl: p.photos[0]?.url ?? null,
    /* PASSEES TELLES QUELLES : la recopie champ par champ oubliait `position`, et depuis la
     * page 3 de « Flèches v2 » elle oublierait `createdAt` et `communaute`. Voir le type
     * `photos` de GeocodedResult. */
    photos: p.photos,
    isPartner: p.isPartner,
    houseNumber: p.houseNumber,
    street: p.street,
    city: p.city,
    postalCode: p.postalCode,
    wilaya: p.wilaya,
    phoneFixe: p.phoneFixe,
    phoneMobile: p.phoneMobile,
    whatsapp: p.whatsapp,
    viber: p.viber,
    email: p.email,
    promo: p.promo,
    /* Les trois champs de la fiche VIP Premium. `?? null` plutot que de les laisser absents :
     * une fiche enregistree avant la migration 0014 renvoie `undefined`, et un `undefined` qui
     * traverse trois composants finit toujours par etre lu comme « pas encore charge » quelque
     * part, alors qu'il veut dire « il n'y en a pas ». */
    horaires: p.horaires ?? null,
    avisNote: p.avisNote ?? null,
    avisCount: p.avisCount ?? null,
    // Meme regle que les trois du dessus : `?? null` dit << il n'y en a pas >>, pas << pas
    // encore charge >>.
    videoUrl: p.videoUrl ?? null,
    distanceM: p.distanceM ?? undefined,
    plusLoin: p.plusLoin,
    nomPrecis: p.nomPrecis,
  };
}

/**
 * NOS PROPRES FICHES — et le soin particulier qu'elles demandent.
 *
 * Le client decrit une fiche qu'il a lui-meme enregistree et qui « n'apparait pas de facon
 * stable » : presente, puis absente, puis presente. La cause n'est pas le classement, c'est
 * cet appel-la. Il etait enveloppe dans un `catch` qui rendait une liste VIDE sans rien dire :
 * un creux de reseau d'une seconde — ordinaire sur un reseau mobile algerien — et la recherche
 * s'affichait complete alors qu'il n'y manquait que l'essentiel, les lieux de WIN.
 *
 * Deux changements, et ils comptent autant l'un que l'autre :
 *
 *   1. UNE REPRISE. Notre serveur, lui, est a nous : il merite un second essai, immediat.
 *   2. ON DIT QUAND C'EST INCOMPLET. L'echec est remonte a l'appelant, qui refuse alors de
 *      METTRE EN CACHE le resultat. Sans cela, une liste amputee restait affichee trois
 *      minutes, et chaque nouvelle frappe la ressortait telle quelle : la fiche manquante
 *      semblait avoir disparu pour de bon.
 */
async function fetchWinPlaces(
  q: string,
  here: Coords | null,
  lang: Language,
  mode: ModeRecherche,
  categorie?: string,
): Promise<{ items: GeocodedResult[]; ok: boolean; cas: ReponseWin['cas'] }> {
  const demander = async () => {
    const { cas, items } = await demanderWin(q, categorie, here, mode);
    return { items: items.map((item) => mapPlace(item, lang)), ok: true, cas };
  };
  try {
    return await demander();
  } catch {
    try {
      return await demander();
    } catch {
      return { items: [], ok: false, cas: categorie ? 'rubrique' : 'texte' };
    }
  }
}

/**
 * Interroge le geocodage et dit s'il a REPONDU, pas seulement ce qu'il a trouve.
 *
 * La difference entre << rien ne correspond >> et << je n'ai pas pu demander >> est toute la
 * question du defaut signale par le client. L'ancien code les confondait : un
 * `.catch(() => [])` transformait une panne en liste vide, la liste vide se melangeait a nos
 * fiches, et l'ensemble partait en cache pour trois minutes comme un resultat complet. Chaque
 * nouvelle frappe ressortait alors cette liste sans la moindre adresse d'OpenStreetMap.
 */
async function chercherDehors(
  q: string,
  here: Coords | null,
  lang: Language,
): Promise<{ items: GeocodedResult[]; ok: boolean }> {
  try {
    return { items: await fetchPhoton(q, { here, lang }), ok: true };
  } catch {
    return { items: [], ok: false };
  }
}

/**
 * LA MEME RECHERCHE, MAIS SANS LA POSITION — et c'est la correction du 31 octobre.
 *
 * LE DEFAUT N'ETAIT PAS DANS LE CLASSEMENT. Le client tape << Constantine >> depuis Alger et
 * n'obtient que des rues d'Alger ; il en conclut que le tri ignore les villes. Verifie sur le
 * geocodeur de production, le defaut est ailleurs et bien pire : en lui transmettant la
 * position de l'utilisateur, on demande des resultats AUTOUR DE LUI. Les douze places
 * disponibles sont alors prises par le Gue de Constantine, la rue de Constantine, la route du
 * Gue de Constantine — tous a Alger. La ville de Constantine, a quatre cents kilometres,
 * N'EST PAS DANS LA LISTE DU TOUT.
 *
 * Aucun classement ne peut remonter un resultat absent. On pose donc la meme question une
 * seconde fois, sans position : le serveur se rabat alors sur une boite englobante qui couvre
 * l'Algerie et la Tunisie, et la ville revient en tete. Les deux listes sont ensuite fusionnees
 * et dedoublonnees, et c'est le classement existant qui place la ville en premier.
 *
 * DEUX REQUETES ET NON UNE SEULE SANS POSITION : la recherche de proximite reste indispensable.
 * Quelqu'un qui cherche << pharmacie >> ou << Rue Didouche >> veut ce qui est pres de lui, pas
 * la premiere correspondance du pays. Les deux questions n'ont pas la meme reponse, et il faut
 * les deux.
 *
 * Le cout est une requete de plus par recherche, lancee EN PARALLELE des deux autres et mise en
 * cache par le serveur comme les autres : l'attente ne change pas.
 */
async function chercherPartout(
  q: string,
  here: Coords | null,
  lang: Language,
): Promise<GeocodedResult[]> {
  // Sans position connue, la recherche ordinaire est deja sans biais : inutile de la refaire.
  if (!here) return [];
  try {
    return await fetchPhoton(q, { lang, limit: 6 });
  } catch {
    // Un echec ici n'est pas une panne : on a toujours la liste de proximite.
    return [];
  }
}

/** Deux fiches a moins de cette distance, portant le meme nom, designent le meme lieu. */
const MEME_LIEU_M = 120;

/**
 * Un meme lieu, une seule fiche — et c'est TOUJOURS la version WIN qui gagne.
 *
 * Le symptome etait deroutant : chercher << Plage Medusa >> donnait la fiche avec sa photo et
 * son badge << ajoute par un utilisateur WIN >>, puis la meme recherche, une minute plus tard,
 * la rendait sans photo et sans badge.
 *
 * La cause n'est pas le cache, qui conserve bien tous les champs. C'est cette fonction :
 * elle comparait le nom ET l'adresse complete. Or la meme plage s'ecrit
 * << Plage Medusa, 06000 Bejaia, Algerie >> chez nous et << Plage Medusa, Bejaia, Algerie >>
 * chez OpenStreetMap. Deux chaines differentes, donc deux fiches conservees — et selon le
 * classement du moment, c'est tantot l'une tantot l'autre qui se presentait en premier. D'ou
 * une photo qui apparait et disparait sans raison visible.
 *
 * On rapproche donc sur le NOM et la POSITION, pas sur le texte de l'adresse. Et quand deux
 * fiches se rapprochent, celle de WIN l'emporte : elle seule porte la photo, le badge, le
 * telephone et les horaires que quelqu'un a pris le temps de saisir.
 */
function dedupe(results: GeocodedResult[]): GeocodedResult[] {
  const gardes: GeocodedResult[] = [];

  for (const r of results) {
    const nom = normalizeCity(r.name);
    const jumelle = gardes.findIndex(
      (g) => normalizeCity(g.name) === nom && haversineM(g, r) <= MEME_LIEU_M,
    );

    if (jumelle < 0) {
      gardes.push(r);
      continue;
    }

    // Deja vue. La version WIN remplace celle d'OpenStreetMap ; l'inverse n'arrive jamais.
    if (r.source === 'win' && gardes[jumelle]!.source !== 'win') gardes[jumelle] = r;
  }

  return gardes;
}

/**
 * RECHERCHE PAR RUBRIQUE — et la correction qui n'avait jamais ete branchee.
 *
 * « SNTF (Gare train) » rendait « Aucun resultat » a cote d'une gare visible depuis la rue. La
 * raison est que cette fonction posait la mauvaise question : elle envoyait un TEXTE
 * (<< Gare >>) a Photon et triait la reponse apres coup. Or la gare d'Agha, a 1,6 km du centre
 * d'Alger, ne s'appelle pas << Gare >> : elle s'appelle << Agha >>. Mesure sur le service reel,
 * cette voie-la ramene UNE gare sur vingt resultats, le reste etant des chantiers, un terminal
 * de ferry et un arret de bus.
 *
 * `fetchPhotonNearby` pose l'autre question — << qu'y a-t-il de ce type autour de moi >> — et en
 * ramene quarante, deja triees par distance. Cette fonction avait ete ecrite a la session
 * precedente, verifiee contre le service en direct... et jamais appelee : l'import etait la, pas
 * l'appel. La rubrique est donc restee vide, et le client a eu raison de le redire.
 *
 * On garde MALGRE TOUT la voie par texte, en parallele : certains lieux portent le bon nom sans
 * porter la bonne etiquette OSM, et les deux listes se completent. Le dedoublonnage les fond
 * ensuite en une seule, ou nos propres fiches gagnent toujours.
 */
async function runCategorySearch(
  key: string,
  extraText: string,
  q: string,
  here: Coords,
  lang: Language,
  mode: ModeRecherche,
): Promise<SearchOutcome> {
  const osmTag = CATEGORY_OSM[key]!;
  const term = (CATEGORY_SEARCH_TERM[key] ?? q) + (extraText ? ` ${extraText}` : '');
  const [cle, valeur] = osmTag.split('=') as [string, string];
  const tags: [string, string][] = CATEGORY_OSM_ALT[key] ?? [[cle, valeur]];

  /* Les deux voies vers OpenStreetMap sont suivies separement : si l'une repond, la rubrique
   * n'est pas vide, et c'est ce qui compte pour decider de mettre en cache. */
  let dehorsOk = false;
  const [win, autour, parTexte] = await Promise.all([
    fetchWinPlaces(CATEGORY_SEARCH_TERM[key] ?? q, here, lang, mode, sansRayon(key) ? undefined : key),
    fetchPhotonNearby(tags, here, lang, RUBRIQUE_RAYON_KM)
      .then((r) => {
        dehorsOk = true;
        return r;
      })
      .catch(() => [] as GeocodedResult[]),
    fetchPhotonCategory(term, osmTag, CATEGORY_OSM_ALT[key], here, lang)
      .then((r) => {
        dehorsOk = true;
        return r;
      })
      .catch(() => [] as GeocodedResult[]),
  ]);

  const raw: GeocodedResult[] = [...win.items, ...autour, ...parTexte];

  if (key === 'airport') {
    raw.push(...mergeCurated(CURATED_AIRPORTS, raw, here).map((c) => toGeocoded(c, 'curated')));
  }
  if (key === 'seaport') {
    raw.push(...mergeCurated(CURATED_PORTS, raw, here).map((c) => toGeocoded(c, 'curated')));
  }

  // Le dedoublonnage manquait ici, et c'est l'autre moitie de la fiche « qui apparait sans sa
  // photo » : la meme salle de sport arrivait deux fois, une fois de chez nous avec sa photo,
  // une fois d'OpenStreetMap sans rien, et c'est l'une ou l'autre qui se presentait en
  // premier selon l'ordre de reponse des serveurs. Une seule survit desormais, et c'est la
  // notre.
  const ranked = rankByDistance(dedupe(raw), here)
    .filter((r) => r.source !== 'win' || sansRayon(key))
    .slice(0, 40);

  /**
   * LE RAYON DE PROXIMITE — point 11 du 9 novembre : << 5 km en ville pour les
   * lieux/etablissements >>.
   *
   * La requete interroge toujours cinquante kilometres, et c'est voulu : un seul appel reseau,
   * et le document exige des resultats en moins de trois cents millisecondes. C'est le TRI qui
   * resserre ensuite — a Alger, les pharmacies de Blida et de Tipaza disparaissent de la liste
   * des pharmacies du quartier.
   *
   * Et le palier s'elargit seul quand le premier est vide : voir rayonProximiteActif. Chercher
   * une pharmacie depuis Djanet ne doit pas rendre une liste vide.
   */
  /* AEROPORTS, GARES ET PORTS — document << Recherche et rayons >> : << ces deux listes gardent leur
   * fonctionnement actuel, classees du plus proche au plus eloigne, sans rayon limite >>. */
  if (sansRayon(key)) {
    const tous = await parLaRoute(ranked, here, mode);
    const devant = rayonVipActif(tous.filter((r) => r.isPartner === true).map((r) => r.distanceM));
    const enTete = (r: GeocodedResult) => devant !== null && r.isPartner === true && r.distanceM! <= devant;
    return { results: [...tous.filter(enTete), ...tous.filter((r) => !enTete(r))], complet: win.ok && dehorsOk, rubrique: true };
  }

  const carte = ranked.filter((r) => r.source !== 'win');
  const rayonLieu = rayonProximiteActif(carte.map((r) => r.distanceM));
  const proches = rayonLieu === null ? carte : carte.filter((r) => r.distanceM <= rayonLieu);

  /**
   * LES VIP D'ABORD, PUIS TOUT LE RESTE DU PLUS PROCHE AU PLUS LOIN — document << Recherche et
   * rayons >>, 30 decembre.
   *
   * Nos fiches arrivent du serveur deja triees et bornees : VIP a trente kilometres, normales a dix,
   * elargies a cent seulement si le groupe est vide (`plusLoin`). Les lieux de la carte gardent leur
   * regle d'avant, juste au-dessus. NORMALES ET CARTE SONT CLASSEES ENSEMBLE : une pharmacie
   * << plus loin >>, a quatre-vingts kilometres, ne doit pas passer devant celle de la rue.
   */
  const nos = win.items.map((r) => ({ ...r, parRoute: true as const }));
  const results = vipPuisDistance<GeocodedResult>(nos, await parLaRoute(proches, here, mode));
  return { results, complet: win.ok && dehorsOk, rubrique: true };
}

function toGeocoded(c: { name: string; lat: number; lon: number }, source: GeocodedResult['source']): GeocodedResult {
  return { name: c.name, displayName: c.name, lat: c.lat, lon: c.lon, source };
}

function rankByDistance<T extends { lat: number; lon: number }>(
  results: T[],
  here: Coords,
): (T & { distanceM: number })[] {
  return results
    .map((r) => ({ ...r, distanceM: haversineM(here, r) }))
    .sort((a, b) => a.distanceM - b.distanceM);
}

function haversineM(a: Coords, b: Coords): number {
  const R = 6_371_008.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * LA REMONTEE SEPAREE DES PARTENAIRES A ETE RETIREE — 2 novembre.
 *
 * Elle existait depuis la v83 : les partenaires VIP situes a moins de 50 km etaient extraits
 * de la liste et affiches EN TETE, avant tout le reste. Cela s'est mis a contredire la regle
 * que le client vient de rappeler : << les grandes villes sont avantagees par rapport aux
 * lieux ajoutes par des clients ; les lieux ajoutes en VIP passent avant les lieux simples >>.
 *
 * Autrement dit : ville, PUIS vip, PUIS le reste. Or ce bloc mettait le VIP avant la ville —
 * taper << Tipaza >> ramenait << Tipaza Pneus >>, partenaire a Alger, au-dessus de la ville de
 * Tipaza. C'est exactement le defaut que le point 18 avait corrige dans le classement, et que
 * cette remontee defaisait juste apres.
 *
 * Il n'y a plus besoin de deux mecanismes : `classerPoint18` place deja les partenaires au
 * deuxieme palier, et la liste de resultats dessine une ligne de partenaire des qu'un resultat
 * porte `isPartner`. La mise en avant VISUELLE est donc intacte ; seul le passe-droit sur la
 * ville disparait.
 */
export type SearchOutcome = {
  results: GeocodedResult[];
  /**
   * Toutes les sources ont-elles repondu ? Faux quand NOS fiches ont manque a l'appel. Une
   * liste incomplete s'affiche quand meme — mieux vaut OpenStreetMap que rien — mais elle
   * n'est pas mise en cache, pour que la frappe suivante retente au lieu de resservir un
   * resultat ampute pendant trois minutes.
   */
  complet: boolean;
  /** Une rubrique : vide, elle le dit autrement (« Aucune adresse proche pour le moment »). */
  rubrique?: boolean;
};

async function runTextSearch(
  qRaw: string,
  here: Coords | null,
  lang: Language,
  vip: Coords[],
  mode: ModeRecherche,
): Promise<SearchOutcome> {
  /* LA SAISIE EST REMISE D'APLOMB AVANT D'ETRE CHERCHEE.
   *
   * Deux passes, dans cet ordre. La liste ecrite a la main d'abord : elle est sure, c'est nous
   * qui l'avons remplie. La correction automatique ensuite, pour tout ce qu'on n'a pas pense a
   * y mettre — << tizi uzou >>, << boumerdas >>, << wahran >>. Voir corrigerLieu : elle ne
   * touche que la partie du texte qui designe un lieu, jamais le nom du commerce cherche, et
   * elle s'abstient des qu'elle n'est pas sure.
   *
   * Le texte corrige part vers LES DEUX sources : notre base comme le geocodage. Corriger d'un
   * cote seulement reviendrait a les faire chercher deux choses differentes. */
  /* LE TRILINGUE PASSE EN PREMIER — point 11 du 9 novembre : << recherche TRILINGUE :
   * francais, arabe, tamazight >>.
   *
   * L'ORDRE N'EST PAS INDIFFERENT. Une saisie arabe ou tifinagh est d'abord ramenee a son nom
   * latin ; ce nom traverse ensuite la table d'alias puis la correction phonetique, exactement
   * comme une saisie francaise. << ⵜⵉⵣⵉ ⵡⵣⵣⵓ >> devient << tizi wzzu >>, que corrigerLieu
   * reconnait comme << Tizi Ouzou >> par la meme mesure de proximite qui corrige
   * << tizi uzou >>. Mettre la translitteration apres n'aurait rien donne : aucune des deux
   * etapes suivantes ne sait lire l'arabe.
   *
   * Quand rien n'est reconnu, la saisie repart telle quelle et c'est le geocodeur qui essaie —
   * ne rien reconnaitre ne doit jamais etre pire que ne pas avoir essaye. */
  const qLatin = translittererRequete(qRaw);
  const q = corrigerLieu(CITY_ALIASES[normalizeCity(qLatin)] ?? qLatin);

  const [win, dehors, partout] = await Promise.all([
    fetchWinPlaces(q, here, lang, mode),
    chercherDehors(q, here, lang),
    chercherPartout(q, here, lang),
  ]);

  /* L'ordre du melange n'a aucune importance : `dedupe` garde la meilleure fiche de chaque
   * lieu, et c'est `rankSearchResults` qui decide ensuite du classement. */
  const combined = dedupe([...win.items, ...dehors.items, ...partout]);
  const ranked = rankSearchResults(combined, q, here);

  /* Le repli vers Nominatim a quitte ce fichier : le serveur y bascule lui-meme des que Photon
   * se tait, avant meme de nous repondre. Il etait de toute facon mal place ici — il ne se
   * declenchait que si la liste finale etait VIDE, donc jamais des qu'une seule de nos fiches
   * correspondait. C'est precisement le cas ou l'utilisateur ne voyait plus que des fiches WIN. */

  /* ORDRE STRICT DU POINT 18 : la ville exacte, puis les adresses VIP du perimetre, puis le
   * reste. La remontee des fiches WIN par le nom (`hoistOwnPlaces`) ne s'applique plus qu'au
   * TROISIEME palier — c'est elle qui delogeait la ville de Tipaza au profit d'un commerce
   * << Tipaza Pneus >> enregistre a Alger. */
  /* LES WILAYAS QUE DESIGNE LA SAISIE, calculees une seule fois : la liste des 58 noms est
   * parcourue par requete, pas par resultat. */
  const visees = wilayasVisees(q);

  /**
   * LE RAYON ACTIF DES VIP : 5 km, puis 15, puis 30 — point 12 du 9 novembre.
   *
   * Il faut le calculer AVANT de classer, parce qu'il depend de l'ensemble des VIP presents :
   * << si aucun VIP trouve dans 5 km, elargissement AUTOMATIQUE et SILENCIEUX >>. On ne peut
   * donc pas en decider resultat par resultat.
   *
   * On ne mesure QUE les VIP, et c'est le point : la distance du plus proche commerce ordinaire
   * n'entre pas dans le choix du palier.
   */
  const classable = hoistOwnPlaces(ranked, q);
  const rayonVip = rayonVipActif(
    classable.filter((r) => r.isPartner === true || estEnregistre(r, vip)).map((r) => r.distanceM),
  );

  const classe = classerPoint18(classable, {
    /* PREMIER PALIER DEPUIS LE 9 NOVEMBRE : les VIP du rayon actif, tries par distance
     * croissante. Le point 12 l'ecrit noir sur blanc — `results = vips + standardResults` — et
     * c'est le modele commercial de WIN : les partenaires paient pour cette place. */
    rayonVip,
    /* PUIS LA WILAYA, meme sur un nom partiel. Taper << tizi >> doit suggerer Tizi Ouzou
     * avant le reste du classement geographique — c'est ce qu'on cherche quand on tape le debut
     * d'un nom de wilaya, et non un commerce qui le porte. Elle etait premiere jusqu'au
     * 9 novembre ; les VIP du rayon actif passent maintenant devant (point 12). */
    estWilaya: (r) => estWilayaVisee(r, visees),
    /* PUIS les etablissements PUBLICS — hopital, mairie, gare, ecole, poste.
     * Quand on tape le nom de l'un d'eux, on ne cherche jamais un commerce qui porte le meme
     * nom. Les commerces, eux, restent dans les paliers VIP et simple. */
    estPublic: (r) => estLieuPublic(r),
    estVilleExacte: (r) => r.exactCity === true,
    /* PUIS le QUARTIER ou la DAIRA que designe la saisie — rang 2 du correctif
     * du 8 novembre. Taper << bab el oued >> depuis Alger-centre ramenait une boulangerie du
     * meme nom a quatre cents metres avant le quartier a trois kilometres, parce que seule la
     * distance departageait. */
    estQuartier: (r) => estQuartierVise(r, q),
    /* << VIP >> COUVRE DEUX CHOSES, et c'est voulu : les lieux enregistres comme PARTENAIRES
     * (ajoutes avec le code VIP, `isPartner`) et les adresses que l'utilisateur a lui-meme
     * mises de cote. Les deux sont des resultats CHOISIS, par le client ou par l'utilisateur,
     * la ou le reste est anonyme. Entre eux, la distance tranche.
     *
     * Le palier ne couvrait que les favoris jusqu'au 2 novembre : un partenaire VIP ne devait
     * sa place qu'au bloc separe ci-dessous, qui le faisait passer DEVANT la ville. */
    estVip: (r) => r.isPartner === true || estEnregistre(r, vip),
    distanceM: (r) => r.distanceM,
  });

  // Une liste n'est complete que si LES DEUX sources ont repondu.
  /* LE LIEU WIN QU'ON A NOMME EST EN TETE, OU QU'IL SOIT, avec sa distance par la route — cas B :
   * << on ne lui cache jamais le resultat a cause de la distance >>. Le reste suit, inchange. */
  const nommes = win.items.filter((r) => r.nomPrecis).map((r) => ({ ...r, parRoute: true as const }));
  const reste = classe.filter((r) => !nommes.some((n) => n.placeId === r.placeId));
  return { results: nommes.length > 0 ? [...nommes, ...reste] : classe, complet: win.ok && dehors.ok };
}

/**
 * Ce resultat est-il une adresse que l'utilisateur a lui-meme enregistree ?
 *
 * LE RAPPROCHEMENT SE FAIT SUR LES COORDONNEES, jamais sur le nom. Un favori est enregistre
 * avec le libelle qu'avait le resultat au moment ou on l'a mis de cote ; le geocodeur, lui,
 * change ses libelles sans prevenir — << Pharmacie Centrale >> devient << Pharmacie Centrale,
 * Rue Didouche Mourad >>. Comparer les noms ferait donc perdre le favori au premier
 * rafraichissement de la base OpenStreetMap, et sans que rien ne le signale.
 *
 * Trente metres de tolerance : un meme lieu renvoye par deux sources differentes n'a jamais
 * exactement les memes coordonnees, et deux lieux distincts sont rarement aussi proches.
 */
const TOLERANCE_VIP_M = 30;

function estEnregistre(r: { lat: number; lon: number }, vip: Coords[]): boolean {
  return vip.some((v) => haversineM({ lat: v.lat, lon: v.lon }, r) <= TOLERANCE_VIP_M);
}

/**
 * Remonte en tete les lieux WIN dont le NOM contient ce qui a ete tape.
 *
 * Le classement general suit la distance. Or quelqu'un qui tape le nom de la salle de sport
 * qu'il vient d'ajouter cherche CE lieu-la : le voir passer derriere une rue homonyme d'OpenStreetMap
 * situee 200 m plus pres donne l'impression que l'ajout n'a pas fonctionne. Entre eux, ces
 * lieux gardent leur ordre de distance.
 */
function hoistOwnPlaces<T extends GeocodedResult>(results: T[], q: string): T[] {
  // Mot par mot : « salle gaia » doit remonter « Gaia », dont le nom ne contient pas « salle ».
  const words = normalizeCity(q)
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  if (words.length === 0) return results;
  const hits = (r: T) => {
    const name = normalizeCity(r.name);
    // Longueur totale des mots retrouves plutot que leur nombre : pour « salle gaia », « Gaia »
    // doit passer devant une « Salle des fetes » voisine, qui ne partage que le mot generique.
    return words.filter((w) => name.includes(w)).reduce((sum, w) => sum + w.length, 0);
  };
  const own = results
    .filter((r) => r.source === 'win' && hits(r) > 0)
    // Le meilleur recouvrement d'abord ; a egalite, l'ordre de distance deja etabli.
    .sort((a, b) => hits(b) - hits(a));
  if (own.length === 0) return results;
  return [...own, ...results.filter((r) => !own.includes(r))];
}

async function search(
  qRaw: string,
  here: Coords | null,
  lang: Language,
  vip: Coords[],
  mode: ModeRecherche,
  centre: Coords | null,
): Promise<SearchOutcome> {
  const category = rubriqueDemandee(qRaw);
  /* << Depuis la position de la personne (ou le centre de la carte si le GPS est absent). >> */
  const lieu = here ?? centre;
  if (category && lieu) {
    /* UN NOM QUI COMMENCE COMME UNE RUBRIQUE — << Chambre de commerce de Tizi Ouzou >>. Le serveur dit
     * s'il s'agit d'un lieu enregistre ; sinon c'est la rubrique, comme avant. */
    if (category.extraText) {
      const texte = await runTextSearch(qRaw, lieu, lang, vip, mode);
      if (texte.results[0]?.nomPrecis) return texte;
    }
    return runCategorySearch(category.key.toLowerCase(), category.extraText, qRaw, lieu, lang, mode);
  }
  return runTextSearch(qRaw, here, lang, vip, mode);
}

/**
 * Recherche de lieux : debounce 180 ms, cache 3 min, et le meme choix
 * categorie/texte-libre que doSearch() en v83. `here` peut changer sans
 * relancer la recherche courante : seule une nouvelle frappe la relance.
 */
export function usePlaceSearch(
  here: Coords | null,
  lang: Language,
  mode: ModeRecherche = 'auto',
  /** Le centre de la carte, pour une rubrique ouverte sans GPS. Lu au moment de chercher. */
  centreRef?: { readonly current: Coords | null },
) {
  // `displayValue` est ce que montre la barre de recherche ; `searchTerm` est ce qui pilote
  // reellement la recherche. Un appui sur une puce de categorie les decouple exprès : la barre
  // affiche le libelle traduit ("Pharmacies"), mais la recherche part sur la cle interne
  // ("pharmacy"), qui seule est reconnue par resolveCategoryQuery dans les 4 langues.
  const [displayValue, setDisplayValue] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [outcome, setOutcome] = useState<SearchOutcome>({ results: [], complet: true });
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestId = useRef(0);

  const setQuery = useCallback((text: string) => {
    setDisplayValue(text);
    setSearchTerm(text);
  }, []);

  /** Appui sur une puce de categorie : affiche son libelle, cherche sur sa cle interne. */
  const searchCategory = useCallback((dataQ: string, label: string) => {
    setDisplayValue(label);
    setSearchTerm(dataQ);
  }, []);

  // La position change desormais chaque seconde en navigation. En dependance de `runSearch`,
  // elle recreait la fonction a chaque mesure, ce qui relancait l'effet de debounce et
  // remettait le minuteur a zero : la recherche pouvait ne jamais partir. Elle passe donc par
  // une reference — conformement a ce que promet deja la documentation de ce hook, « seule une
  // nouvelle frappe relance la recherche ».
  const hereRef = useRef(here);
  hereRef.current = here;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const runSearch = useCallback(
    async (q: string) => {
      const here = hereRef.current;
      const centre = here ? null : (centreRef?.current ?? null);
      const cacheKey = cleCache(q, here ?? centre, lang, modeRef.current);
      const cached = cache.get(cacheKey);
      const frais = cached && Date.now() - cached.at < CACHE_TTL_MS;

      /* CE QU'ON A, TOUT DE SUITE. Puis ce qui arrive du reseau.
       *
       * Une liste affichee immediatement, meme vieille de quelques minutes, vaut mieux qu'un
       * ecran vide pendant une seconde : l'utilisateur voit que l'application l'a compris, et
       * la bonne reponse est souvent deja celle-la. La mise a jour la remplace ensuite sans
       * qu'il ait rien a faire.
       *
       * Une entree perimee s'affiche donc AUSSI — on ne jette pas une reponse plausible pour
       * en attendre une parfaite. Elle se replace en tete du cache au passage. */
      if (cached) {
        cache.delete(cacheKey);
        cache.set(cacheKey, cached);
        setOutcome(cached.value);
      }
      if (frais) {
        setLoading(false);
        return;
      }

      const id = ++requestId.current;

      // Pas de voile d'attente quand une liste est deja affichee : elle clignoterait a chaque
      // frappe alors que des resultats utilisables sont sous les yeux.
      if (!cached) setLoading(true);
      try {
        /* LES ADRESSES VIP SONT LUES AU MOMENT DE LA RECHERCHE, par `getState` et non par un
         * abonnement : s'abonner ferait relancer la recherche a chaque ajout de favori, y
         * compris pendant que l'utilisateur tape. Leur contenu ne change pas entre deux
         * frappes. */
        const vip = usePlaces.getState().favorites.map((f) => ({ lat: f.lat, lon: f.lon }));
        const value = await search(q, here, lang, vip, modeRef.current, centre);
        if (id !== requestId.current) return; // une frappe plus recente a devance cette reponse
        // Une liste dont NOS fiches manquent n'entre pas en cache : voir fetchWinPlaces.
        if (value.complet) cacheSet(cacheKey, value);
        setOutcome(value);
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    },
    [lang, centreRef],
  );

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const trimmed = searchTerm.trim();
    if (trimmed.length < 2) {
      setOutcome({ results: [], complet: true });
      setLoading(false);
      return;
    }
    debounceRef.current = setTimeout(() => void runSearch(trimmed), DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [searchTerm, runSearch]);

  return {
    query: displayValue,
    setQuery,
    searchCategory,
    loading,
    results: outcome.results,
    /** La rubrique a repondu, et il n'y a vraiment rien autour. */
    rienDeProche: outcome.rubrique === true && outcome.complet && outcome.results.length === 0,
  };
}
