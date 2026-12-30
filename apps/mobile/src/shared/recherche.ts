// ---------------------------------------------------------------------------
// FICHIER RECOPIE - NE PAS MODIFIER ICI.
// La source est packages/shared/src/. Recopie par build-apk.ps1.
// ---------------------------------------------------------------------------
/**
 * RECHERCHE ET RAYONS — document << Recherche et rayons >>, 30 decembre 2026.
 *
 * TROIS SORTES DE RECHERCHE, et une seule a des rayons :
 *   A. une rue ou une adresse de la carte : rien ne change, aucun rayon ;
 *   B. le NOM PRECIS d'un lieu enregistre par WIN : aucun rayon, il est trouve ou qu'on soit ;
 *   C. un mot generique ou une categorie, tape, dit ou touche : les rayons ci-dessous.
 *
 * CE FICHIER NE CONTIENT QUE LA REGLE. Les distances viennent du serveur, qui les mesure PAR LA
 * ROUTE ; ici on ne fait que les classer, ce qui permet de tout rejouer dans un terminal.
 */
import { DZ_WILAYA_NAMES, resolveCategoryQuery } from './search';

/* LE SEUL ENDROIT OU CES NOMBRES SONT ECRITS. */
export const RAYON_VIP_KM = 30;
export const RAYON_NORMAL_KM = 10;
export const RAYON_NORMAL_2_KM = 30;
export const RAYON_MAX_KM = 100;
export const MAX_CANDIDATS = 50;
/** Une route est plus longue que la ligne droite : repli quand le moteur de routes est muet. */
export const DETOUR_ROUTE = 1.3;

export const PALIERS_VIP_KM = [RAYON_VIP_KM, RAYON_MAX_KM] as const;
export const PALIERS_NORMAL_KM = [RAYON_NORMAL_KM, RAYON_NORMAL_2_KM, RAYON_MAX_KM] as const;

/**
 * UN GROUPE (les VIP, ou les normales), classe du plus proche au plus loin.
 *
 * Le premier palier qui contient quelque chose gagne, et lui seul : << si un groupe a deja des
 * resultats dans son rayon normal, il ne s'elargit pas >>. Au-dela du dernier palier, rien.
 */
export function parPaliers<T extends { distanceM: number }>(
  groupe: readonly T[],
  paliersKm: readonly number[],
): (T & { plusLoin: boolean })[] {
  for (const [i, km] of paliersKm.entries()) {
    const gardes = groupe.filter((l) => l.distanceM <= km * 1000);
    if (gardes.length === 0) continue;
    return gardes.map((l) => ({ ...l, plusLoin: i > 0 })).sort((a, b) => a.distanceM - b.distanceM);
  }
  return [];
}

/**
 * L'ORDRE D'UNE LISTE PAR RUBRIQUE : les VIP, puis nos normales ET les lieux de la carte ensemble, du
 * plus proche au plus loin. Une fiche << plus loin >> ne passe pas devant le lieu de la rue.
 */
export function vipPuisDistance<T extends { isPartner?: boolean | null; distanceM?: number }>(nos: readonly T[], carte: readonly T[]): T[] {
  const proche = (a: T, b: T) => (a.distanceM ?? Infinity) - (b.distanceM ?? Infinity);
  const vip = nos.filter((l) => l.isPartner === true).sort(proche);
  return [...vip, ...[...nos.filter((l) => l.isPartner !== true), ...carte].sort(proche)];
}

/* ------------------------------------------------------------------ */
/* Les mots                                                             */
/* ------------------------------------------------------------------ */

/** Sans accent ni ponctuation, et l'arabe ramene a une seule orthographe (أ/إ/آ, ة, ى, le tatwil). */
export function motsDe(texte: string | null | undefined): string[] {
  return (texte ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .replace(/ـ/g, '')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}
const plat = (texte: string | null | undefined) => motsDe(texte).join(' ');

type Rubrique = {
  /** Categories des fiches WIN qui y entrent. */
  cats: readonly string[];
  /** Ce qu'on tape ou dit pour la demander ; ces mots reconnaissent aussi une fiche par son nom. */
  mots: readonly string[];
  /** Mots qui ne reconnaissent QUE le nom d'une fiche. */
  noms?: readonly string[];
  /** La categorie WIN est trop large (« administration » pour un commissariat) : le nom decide. */
  parNom?: true;
};

const HOTEL: Rubrique = { cats: ['hotel'], mots: ['hôtel', 'hotels', 'otel', 'auberge', 'فندق', 'فنادق', 'أوتيل', 'لوتيل', 'asensu', 'isensuten'] };
const CARBURANT: Rubrique = { cats: ['station_service'], mots: ['station service', 'station essence', 'station d’essence', 'station', 'essence', 'gas station', 'محطة بنزين', 'محطة البنزين', 'محطة وقود', 'بنزين', 'tahanut n lesens', 'tihuna n lesens'], noms: ['naftal'] };
const MOSQUEE: Rubrique = { cats: ['mosquee'], mots: ['mosquée', 'mosque', 'masjid', 'djamaa', 'مسجد', 'مساجد', 'جامع', 'الجامع', 'tamezgida', 'timezgidin'] };
const MAIRIE: Rubrique = { cats: ['administration'], parNom: true, mots: ['apc', 'mairie', 'baladia', 'baladiya', 'بلدية', 'البلدية'] };
const POMPIERS: Rubrique = { cats: ['administration'], parNom: true, mots: ['pompier', 'pompiers', 'protection civile', 'الحماية المدنية', 'حماية مدنية', 'المطافي', 'taɛessast tazayezt'] };
const CCI: Rubrique = { cats: ['administration'], parNom: true, mots: ['chambre de commerce', 'chambre des commerces', 'chambre du commerce', 'cci', 'غرفة التجارة', 'tazeqqa n tenzzut'] };
const VISITE: Rubrique = { cats: [], parNom: true, mots: ['site touristique', 'lieu touristique', 'أماكن سياحية', 'أماكن نزهة'], noms: ['musée', 'monument', 'ruines', 'parc', 'plage', 'متحف', 'شاطئ'] };

/**
 * CE QUE CHAQUE RUBRIQUE VEUT DIRE POUR NOS FICHES. Les cles sont celles de `CATEGORY_OSM`, en
 * minuscules. Francais, arabe, derja et tamazight ; les mots kabyles viennent des libelles de
 * l'application, aucun n'est invente.
 */
export const RUBRIQUES: Record<string, Rubrique> = {
  hotel: HOTEL,
  restaurant: { cats: ['restaurant'], mots: ['restaurant', 'resto', 'restau', 'مطعم', 'مطاعم', 'ريسطو', 'aseqqaf', 'iseqqafen'] },
  'fast food': { cats: ['restaurant', 'cafe'], parNom: true, mots: ['fast food', 'fastfood', 'وجبات سريعة', 'ماكلة سريعة'], noms: ['snack', 'tacos', 'burger', 'pizza', 'pizzeria'] },
  cafe: { cats: ['cafe'], mots: ['café', 'coffee', 'cafétéria', 'مقهى', 'مقاهي', 'قهوة', 'aqahwi', 'iqahwiyen'] },
  pharmacy: { cats: ['pharmacie'], mots: ['pharmacie', 'pharmacy', 'صيدلية', 'صيدليات', 'فارماسي', 'tafarmasit', 'tifarmasiyin'] },
  hospital: { cats: ['hopital'], mots: ['hôpital', 'hôpitaux', 'hospital', 'مستشفى', 'مستشفيات', 'سبيطار', 'asegnaf', 'isegnafen'], noms: ['chu', 'eph'] },
  'emergency hospital': { cats: ['hopital'], mots: ['urgence', 'urgences', 'الاستعجالات', 'استعجالات', 'الإسعاف', 'tiwaɣiyin'] },
  'private clinic': { cats: ['clinique'], mots: ['clinique', 'clinic', 'عيادة', 'عيادة خاصة', 'taklinikt'], noms: ['polyclinique'] },
  doctor: { cats: ['medecin'], mots: ['médecin', 'docteur', 'doctor', 'طبيب', 'aḍbib'] },
  police: { cats: ['administration'], parNom: true, mots: ['police', 'commissariat', 'شرطة', 'الشرطة', 'البوليس', 'tamesṭert'], noms: ['sûreté'] },
  gendarmerie: { cats: ['administration'], parNom: true, mots: ['gendarmerie', 'الدرك', 'درك', 'ddarak'] },
  'fire station': POMPIERS,
  'civil protection': POMPIERS,
  fuel: CARBURANT,
  'gas station': CARBURANT,
  bank: { cats: ['banque'], mots: ['banque', 'bank', 'بنك', 'البنك', 'lbanka'] },
  atm: { cats: ['banque', 'poste'], parNom: true, mots: ['distributeur', 'distributeur de billets', 'atm', 'صراف آلي'], noms: ['dab', 'gab'] },
  'post office': { cats: ['poste'], mots: ['poste', 'bureau de poste', 'post office', 'بريد', 'البريد', 'lpusṭa'] },
  school: { cats: ['ecole'], mots: ['école', 'school', 'مدرسة', 'لمدرسة', 'مدارس', 'aɣerbaz'] },
  university: { cats: ['universite'], mots: ['université', 'university', 'جامعة', 'الجامعة', 'tasdawit'] },
  bakery: { cats: ['commerce'], parNom: true, mots: ['boulangerie', 'bakery', 'مخبزة'] },
  supermarket: { cats: ['commerce'], parNom: true, mots: ['supermarché', 'supérette', 'supermarket', 'سوبر ماركت'], noms: ['hypermarché'] },
  mosque: MOSQUEE,
  'place of worship': MOSQUEE,
  'town hall': MAIRIE,
  'townhall apc commune algerie': MAIRIE,
  court: { cats: ['administration'], parNom: true, mots: ['tribunal', 'محكمة'] },
  government: { cats: ['administration'], mots: ['administration', 'administrations', 'إدارة', 'tadbelt'] },
  'wilaya prefecture algerie': { cats: ['administration'], parNom: true, mots: ['préfecture', 'الولاية', 'lwilaya'], noms: ['wilaya', 'ولاية'] },
  'tax office impots cdi algerie': { cats: ['administration'], parNom: true, mots: ['impôts', 'centre des impôts', 'مركز الضرائب', 'الضرائب', 'ammas n tebzert'], noms: ['cdi'] },
  'cnas assurance sociale algerie': { cats: ['administration'], parNom: true, mots: ['cnas'] },
  'casnos securite sociale non salaries algerie': { cats: ['administration'], parNom: true, mots: ['casnos'] },
  'chamber of commerce': CCI,
  'chamber of commerce cci': CCI,
  'chambre artisanat cam': { cats: ['administration'], parNom: true, mots: ['chambre de l’artisanat', 'chambre d’artisanat', 'cam', 'غرفة الحرف', 'غرفة الصناعة التقليدية'] },
  'consulate consulat': { cats: ['administration'], parNom: true, mots: ['consulat', 'قنصلية', 'القنصليات', 'likunsulat'] },
  'embassy ambassade': { cats: ['administration'], parNom: true, mots: ['ambassade', 'سفارة', 'السفارات', 'lambasadat'] },
  'car repair': { cats: ['garage'], mots: ['dépannage', 'dépanneuse', 'dépanneur', 'remorquage', 'ريموركاج', 'ديباناج', 'مصلحة جر السيارات'] },
  'car repair workshop': { cats: ['garage'], mots: ['mécanicien', 'mécano', 'garage', 'ميكانيكي', 'ميكانيسيان', 'كراج', 'amikaniki', 'agaraj'], noms: ['mécanique'] },
  'car rental': { cats: ['commerce', 'transport'], parNom: true, mots: ['location de voiture', 'location voiture', 'location de voitures', 'كراء السيارات', 'كراء سيارات'] },
  parking: { cats: ['parking'], mots: ['parking', 'موقف سيارات', 'مواقف السيارات', 'abarking', 'ibarkingen'] },
  taxi: { cats: ['transport'], parNom: true, mots: ['taxi', 'taxis', 'تاكسي', 'طاكسي', 'سيارات أجرة'] },
  'vehicle inspection': { cats: ['garage', 'administration', 'transport'], parNom: true, mots: ['contrôle technique', 'الفحص التقني', 'فيزيتا تقنية'] },
  museum: { cats: [], parNom: true, mots: ['musée', 'museum', 'متحف'] },
  attraction: VISITE,
  'tourist attraction': VISITE,
  'sports centre': { cats: ['sport'], mots: ['salle de sport', 'salle de gym', 'sport', 'gym', 'fitness', 'musculation', 'رياضة', 'قاعة رياضة', 'جيم', 'addal'], noms: ['stade'] },
  commerce: { cats: ['commerce'], mots: ['commerce', 'commerces', 'magasin', 'boutique', 'تجارة', 'محل', 'محلات', 'حانوت', 'tanzzut'] },
  'real estate': { cats: ['immobilier'], mots: ['immobilier', 'agence immobilière', 'عقارات', 'وكالة عقارية'], noms: ['immobilière'] },
  'marketplace souk marche': { cats: ['commerce'], parNom: true, mots: ['souk', 'marché', 'سوق', 'السوق', 'ssuq'] },
  'car market souk el outo marche automobile voitures occasion': { cats: ['commerce', 'garage'], parNom: true, mots: ['marché automobile', 'marché auto', 'سوق السيارات'] },
};

/** << Ces deux listes gardent leur fonctionnement actuel [...] sans rayon limite. >> */
const SANS_RAYON = new Set(['airport', 'train station', 'bus station', 'seaport']);
export const sansRayon = (cle: string) => SANS_RAYON.has(cle);

const PAR_MOT = new Map<string, string>();
for (const [cle, r] of Object.entries(RUBRIQUES)) {
  for (const m of r.mots) for (const forme of [plat(m), `${plat(m)}s`]) if (!PAR_MOT.has(forme)) PAR_MOT.set(forme, cle);
}

/* LA VOIX PASSE PAR LA MEME FONCTION, et on ne parle pas comme on tape : << je cherche un hotel pres
 * de moi >> demande << hotel >>. Seules ces tournures sont retirees, aux deux bouts. */
const AVANT = ['je cherche', 'cherche', 'chercher', 'trouve', 'trouver', 'trouve moi', 'ou est', 'ou sont', 'ou se trouve', 'un', 'une', 'des', 'le', 'la', 'les', 'l', 'نحوس علي', 'راني نحوس علي', 'اين', 'وين', 'ابحث عن'];
const APRES = ['pres de moi', 'pres d ici', 'a proximite', 'proche', 'proches', 'le plus proche', 'la plus proche', 'les plus proches', 'autour de moi', 'ici', 'قريب', 'قريبه', 'قريب مني', 'قريبه مني', 'القريب', 'القريبه', 's il te plait', 's il vous plait'];
function sansTournure(texte: string): string {
  let t = texte;
  for (let avance = true; avance; ) {
    avance = false;
    for (const a of AVANT) if (t.startsWith(`${a} `)) [t, avance] = [t.slice(a.length + 1), true];
    for (const a of APRES) if (t.endsWith(` ${a}`)) [t, avance] = [t.slice(0, -a.length - 1), true];
  }
  return t;
}

/** Le mot tape ou dit demande-t-il une rubrique ? `extraText` : ce qui la precise (« hôtels oran »). */
export function rubriqueDemandee(saisie: string): { key: string; extraText: string } | null {
  const connue = resolveCategoryQuery(saisie);
  if (connue && !connue.extraText) return connue;
  const cle = PAR_MOT.get(sansTournure(plat(saisie)));
  return cle ? { key: cle, extraText: '' } : connue;
}

/** Une fiche dont la categorie n'a pas ete choisie (celles du site le sont toutes) se lit a son nom. */
const NEUTRES = new Set(['autre', 'commerce']);

/** Cette fiche WIN entre-t-elle dans cette rubrique ? */
export function dansLaRubrique(lieu: { category: string; name: string; enseigne?: string | null }, cle: string): boolean {
  const r = RUBRIQUES[cle];
  if (!r) return false;
  if (!r.parNom && r.cats.includes(lieu.category)) return true;
  if (!r.cats.includes(lieu.category) && !NEUTRES.has(lieu.category)) return false;
  const texte = ` ${plat(lieu.name)} | ${plat(lieu.enseigne)} `;
  return motsDuNom(cle).some((m) => texte.includes(` ${plat(m)} `) || texte.includes(` ${plat(m)}s `));
}

/** Les mots qui reconnaissent une fiche par son nom, pour le prefiltre de la base. */
export function motsDuNom(cle: string): string[] {
  const r = RUBRIQUES[cle];
  return r ? [...r.mots, ...(r.noms ?? [])] : [];
}

/* ------------------------------------------------------------------ */
/* Le nom precis d'un lieu WIN                                          */
/* ------------------------------------------------------------------ */

const VIDES = new Set(['de', 'du', 'des', 'd', 'la', 'le', 'les', 'l', 'el', 'al', 'et', 'a', 'au', 'aux', 'the', 'of', 'un', 'une']);
const utiles = (t: string | null | undefined) => motsDe(t).filter((m) => !VIDES.has(m));

/** Egaux, a un pluriel pres, ou a UNE lettre pres pour un mot assez long. */
function memeMot(a: string, b: string): boolean {
  if (a === b || `${a}s` === b || a === `${b}s`) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const suite = (x: string, dx: number, y: string, dy: number) => x.slice(i + dx) === y.slice(i + dy);
  return suite(a, 1, b, 1) || suite(a, 1, b, 0) || suite(a, 0, b, 1);
}
const MOTS_WILAYAS = new Set(DZ_WILAYA_NAMES.flatMap(utiles));

/**
 * << CELUI QUI TAPE UN NOM PRECIS SAIT CE QU'IL CHERCHE >> — cas B.
 *
 * Deux conditions, et il faut les deux :
 *   - TOUT ce qui est tape appartient a ce lieu (son nom, sa ville, sa rue). << Rue Idouche Mourad
 *     Setif >> n'est donc jamais pris pour un commerce ;
 *   - ce qui est tape dit l'ESSENTIEL du nom, trois mots sur cinq. << Tipaza >> n'est pas << Tipaza
 *     Pneus >>, et << Tizi Ouzou >> n'est pas << Chambre de commerce de Tizi Ouzou >>.
 */
export function estNomPrecis(
  saisie: string,
  lieu: { name: string; enseigne?: string | null; city?: string | null; street?: string | null; wilaya?: string | null },
): boolean {
  const tapes = utiles(saisie);
  if (tapes.length === 0) return false;
  const adresse = [lieu.city, lieu.street, lieu.wilaya].flatMap(utiles);
  const ville = utiles(lieu.city);
  return [lieu.name, lieu.enseigne].some((n) => {
    const nom = utiles(n);
    if (nom.length === 0) return false;
    if (!tapes.every((m) => nom.some((x) => memeMot(m, x)) || adresse.some((x) => memeMot(m, x)))) return false;
    /* Un nom de ville seul reste une ville : c'est elle qu'on cherche. */
    if (!tapes.some((m) => nom.some((x) => memeMot(m, x)) && !MOTS_WILAYAS.has(m) && !ville.includes(m))) return false;
    return nom.filter((x) => tapes.some((m) => memeMot(m, x))).length / nom.length >= 0.6;
  });
}
