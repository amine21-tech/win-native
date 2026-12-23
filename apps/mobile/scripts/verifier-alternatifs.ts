/**
 * Eprouve le POINT 1 du document « WIN DZ — Trois points a realiser » (decembre 2026) :
 * LES ITINERAIRES ALTERNATIFS AFFICHES SUR LA CARTE, AU CHOIX.
 *
 *   << Avant le depart, l'application propose deja jusqu'a 3 trajets. Ces trajets doivent aussi
 *   se voir sur la carte, avec la duree et la distance de chacun. >>
 *
 *   << Pendant la navigation, le bouton de la colonne de gauche ("vue d'ensemble") doit aussi
 *   afficher les autres trajets possibles [...] Les alternatives doivent etre valables a partir
 *   de la position actuelle [...] recalculer les alternatives depuis la position actuelle vers
 *   l'arrivee, afficher un petit indicateur de chargement, et garder le trajet suivi tel quel. >>
 *
 *   << Ecarter les doublons : pour chaque alternatif, calculer la part de son trace commune avec
 *   le trajet suivi (points a moins de 30 m). Si elle depasse 85 %, ou si sa duree est inferieure
 *   d'une seconde, ignorer l'alternatif. Garder 2 alternatifs au maximum. >>
 *
 * =============================================================================================
 * CE QUE CE SCRIPT EPROUVE VRAIMENT
 * =============================================================================================
 *
 * LA REGLE D'ABORD, LE CODE ENSUITE. La premiere moitie n'ouvre aucun fichier : elle APPELLE
 * `partCommune`, `ecarterDoublons` et `pointBulle` sur des traces fabriques dont on connait la
 * reponse — deux routes confondues, deux routes qui divergent, un alternatif plus rapide que le
 * trajet suivi. Une regle de geometrie ne se verifie pas en relisant le code qui la porte ; elle
 * se verifie en la faisant repondre.
 *
 * CE QUI NE SE VERIFIE QUE DANS LE TEXTE. Le branchement — la requete a `alternates: 2`, la zone
 * de toucher de trente points, l'expression MapLibre, le minuteur de retour — ne s'execute que
 * dans l'application, avec une carte et un GPS. Pour ceux-la, le script lit le code, et chaque
 * controle est ancre sur la ligne qui porte la regle, jamais sur le fichier entier : une chaine
 * cherchee partout reste verte alors que la regle a disparu de l'endroit ou elle comptait.
 *
 * LE PIEGE QUE CE SCRIPT GARDE EN PREMIER. L'expression de couleur des alternatifs est ecrite
 * `['==', ['get', 'choisi'], true]` et non `['get', 'choisi']`. Sur les traces d'avant le depart,
 * qui ne portent pas cette propriete, `get` rend `null` : MapLibre refuse alors l'expression et
 * RETIRE LA COUCHE ENTIERE, en silence. C'est exactement ce qui avait efface le trace vert en
 * decembre — l'application tournait, la carte s'affichait, et l'itineraire n'etait plus la.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-alternatifs.ts
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ecarterDoublons,
  partCommune,
  pointBulle,
  ECART_DUREE_MIN_S,
  MAX_ALTERNATIFS,
  PART_COMMUNE_MAX,
  SEUIL_PROCHE_M,
} from '../src/navigation/alternatives';
import type { Route } from '../src/navigation/routing';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  — ${detail}` : ''}`);
  if (!ok) fautes++;
}

const RACINE = resolve(__dirname, '../../..');
/* Le depot est en CRLF : une ancre multi-lignes ecrite en \n n'y trouve rien, et un controle qui
 * ne lit rien passe au vert sans avoir rien prouve. */
const lire = (chemin: string) => readFileSync(resolve(RACINE, chemin), 'utf8').replace(/\r\n/g, '\n');

/* ------------------------------------------------------------------ outils d'epreuve */

/** Une ligne droite de `n` points, d'ouest en est, a partir d'un coin. */
function ligne(lon0: number, lat0: number, n: number, pas = 0.001): [number, number][] {
  return Array.from({ length: n }, (_, i) => [lon0 + i * pas, lat0] as [number, number]);
}

/** Un trajet minimal : seuls la geometrie, la duree et la distance comptent ici. */
function trajet(geometry: [number, number][], durationS: number, distanceM = 10_000): Route {
  return { geometry, durationS, distanceM, maneuvers: [], cumulativeM: [] };
}

/* ------------------------------------------------------------------ 1 */
console.log('\nLA PART COMMUNE SE MESURE, ELLE NE SE DEVINE PAS');

const droite = ligne(3.0, 36.75, 300);

verifier(
  'un trace confondu avec lui-meme est commun a cent pour cent',
  partCommune(droite, droite) === 1,
  'la borne haute, celle qui fait ecarter un doublon',
);
verifier(
  'deux traces a cent kilometres l un de l autre n ont rien en commun',
  partCommune(droite, ligne(4.2, 35.8, 300)) === 0,
  'la borne basse, celle qui fait garder un vrai alternatif',
);
/* UN DECALAGE DE VINGT METRES RESTE « LE MEME ENDROIT », et c'est la regle du document : les deux
 * sens d'une route, ou deux releves GPS de la meme voie, sont a cette distance l'un de l'autre. */
const vingtMetres = 20 / 110_540;
verifier(
  'un trace decale de vingt metres est encore le meme chemin',
  partCommune(droite, ligne(3.0, 36.75 + vingtMetres, 300)) === 1,
  `moins de ${SEUIL_PROCHE_M} m : le document range ces points « au meme endroit »`,
);
/* QUARANTE METRES, EN REVANCHE, EST UNE AUTRE ROUTE — c'est la contre-epreuve de la precedente :
 * sans elle, un seuil devenu infini passerait inapercu. */
const quaranteMetres = 40 / 110_540;
verifier(
  'un trace decale de quarante metres ne l est plus',
  partCommune(droite, ligne(3.0, 36.75 + quaranteMetres, 300)) === 0,
  `au-dela de ${SEUIL_PROCHE_M} m, deux routes paralleles sont deux routes`,
);
/* MOITIE-MOITIE : la premiere moitie du candidat suit la route, la seconde s'en va. On attend une
 * part commune proche d'un demi — et c'est ce chiffre, entre les deux bornes, qui prouve que la
 * fonction COMPTE les points au lieu de repondre par tout ou rien. */
const moitie: [number, number][] = [...ligne(3.0, 36.75, 150), ...ligne(3.15, 36.9, 150)];
const part = partCommune(moitie, droite);
verifier(
  'un trace qui quitte la route a mi-chemin est commun pour moitie',
  part > 0.45 && part < 0.55,
  `mesure : ${(part * 100).toFixed(0)} %`,
);
verifier(
  "elle n'est PAS symetrique, et c'est voulu",
  partCommune(ligne(3.0, 36.75, 100), [...droite, ...ligne(5.0, 38.0, 300)]) === 1 &&
    partCommune([...droite, ...ligne(5.0, 38.0, 300)], ligne(3.0, 36.75, 100)) < 0.5,
  'un long detour recouvre la route directe sans lui ressembler',
);
verifier(
  'un trace vide ne ressemble a rien',
  partCommune([], droite) === 0 && partCommune(droite, []) === 0,
);

/* ------------------------------------------------------------------ 2 */
console.log('\nLES DOUBLONS SONT ECARTES, LES VRAIS ALTERNATIFS SONT GARDES');

const suivi = trajet(droite, 1_000);
const memeChemin = trajet(ligne(3.0, 36.75 + vingtMetres, 300), 1_100);
const autreChemin = trajet([...ligne(3.0, 36.75, 20), ...ligne(3.02, 36.9, 280)], 1_200);
const encoreUnAutre = trajet([...ligne(3.0, 36.75, 20), ...ligne(3.02, 36.6, 280)], 1_300);
const unTroisieme = trajet([...ligne(3.0, 36.75, 20), ...ligne(3.02, 37.1, 280)], 1_400);

verifier(
  'LE MEME CHEMIN EST ECARTE',
  ecarterDoublons(suivi, [memeChemin]).length === 0,
  `plus de ${Math.round(PART_COMMUNE_MAX * 100)} % de trace commun : ce sont trois lignes superposees`,
);
verifier(
  'un vrai detour est garde',
  ecarterDoublons(suivi, [autreChemin]).length === 1,
  "<< si aucun vrai alternatif n'existe, ne rien afficher de plus >> — mais celui-ci en est un",
);
/* ENCADRER LE SEUIL, ET NON SEULEMENT LE FRANCHIR. Les deux cas precedents sont a 100 % et a
 * 7 % de trace commun : ils prouvent que la fonction trie, mais pas OU elle coupe. Le test de
 * mutation l'a montre sans appel — porter le seuil de 85 % a 99 %, ou le descendre a 20 %,
 * laissait le script entierement vert. Les deux traces qui suivent se tiennent de part et
 * d'autre de la coupe, a quatre-vingt-dix et cinquante pour cent : ils ne peuvent pas etre
 * classes juste par un seuil deplace. */
const presqueLeMeme = trajet(
  [...ligne(3.0, 36.75, 270), ...ligne(3.3, 36.95, 30)],
  1_200,
);
verifier(
  'UN ALTERNATIF A QUATRE-VINGT-DIX POUR CENT COMMUN EST ECARTE',
  Math.round(partCommune(presqueLeMeme.geometry, droite) * 100) === 90 &&
    ecarterDoublons(suivi, [presqueLeMeme]).length === 0,
  `la coupe est a ${Math.round(PART_COMMUNE_MAX * 100)} %, et il est au-dessus`,
);
const moitieMoitie = trajet(moitie, 1_200);
verifier(
  'UN ALTERNATIF A CINQUANTE POUR CENT COMMUN EST GARDE',
  ecarterDoublons(suivi, [moitieMoitie]).length === 1,
  'il quitte la route a mi-chemin : c est un autre trajet, pas une doublure',
);
verifier(
  'UN ALTERNATIF PLUS RAPIDE QUE LE TRAJET SUIVI EST ECARTE',
  ecarterDoublons(trajet(droite, 1_000), [trajet(autreChemin.geometry, 1_000 - ECART_DUREE_MIN_S - 1)]).length === 0,
  "c'est presque toujours le trajet suivi lui-meme, recalcule depuis un autre point",
);
verifier(
  "une seconde d'ecart ne suffit pas a l'ecarter",
  ecarterDoublons(trajet(droite, 1_000), [trajet(autreChemin.geometry, 1_000 - ECART_DUREE_MIN_S)]).length === 1,
  'la borne est celle du document, au chiffre pres',
);
/* LA CONTRE-EPREUVE DE LA BORNE : trente secondes de gagnees, c'est au-dela de la seconde du
 * document, donc ecarte. Sans ce cas, porter `ECART_DUREE_MIN_S` a une minute entiere ne se
 * voyait pas — le test de mutation est passe tout vert sur une regle devenue soixante fois plus
 * permissive. */
verifier(
  'TRENTE SECONDES DE GAGNEES, ET IL EST ECARTE',
  ecarterDoublons(trajet(droite, 1_000), [trajet(autreChemin.geometry, 970)]).length === 0,
  `la borne vaut ${ECART_DUREE_MIN_S} s : au-dela, c'est le trajet suivi recalcule`,
);
verifier(
  'DEUX AU MAXIMUM',
  ecarterDoublons(suivi, [autreChemin, encoreUnAutre, unTroisieme]).length === MAX_ALTERNATIFS,
  'trois traces estompes rendent la carte illisible',
);
verifier(
  'et ce sont les plus rapides qui restent',
  ecarterDoublons(suivi, [unTroisieme, encoreUnAutre, autreChemin]).map((r) => r.durationS).join(',') ===
    `${autreChemin.durationS},${encoreUnAutre.durationS}`,
  "l'ordre d'arrivee du serveur ne decide pas de ce qu'on montre",
);
/* LE POINT UNIQUE EST LOIN DE LA ROUTE, ET CE DETAIL EST TOUT LE CONTROLE. Pose SUR le trajet
 * suivi, il etait de toute facon ecarte comme doublon — la part commune d'un seul point
 * confondu vaut cent pour cent. Le refus venait donc d'un autre filtre que celui qu'on
 * croyait eprouver, et supprimer la regle des deux points passait inapercu. Loin de la route,
 * seul le compte de points peut le refuser. */
verifier(
  'un trace de moins de deux points est refuse',
  ecarterDoublons(suivi, [trajet([[5.0, 38.0]], 1_200)]).length === 0,
  'une ligne a un point ne se dessine pas',
);
verifier(
  'aucun candidat, aucun alternatif, et pas d erreur',
  ecarterDoublons(suivi, []).length === 0,
);

/* ------------------------------------------------------------------ 3 */
console.log("\nLA BULLE SE POSE LA OU LE TRACE S'ECARTE DES AUTRES");

/* UN ALTERNATIF QUI DIVERGE AU MILIEU : son milieu exact est loin du trajet suivi, ses extremites
 * sont dessus. La bulle doit fuir les extremites. */
const divergeAuMilieu: [number, number][] = [
  ...ligne(3.0, 36.75, 100),
  ...ligne(3.1, 36.85, 100),
  ...ligne(3.2, 36.75, 100),
];
const ou = pointBulle(divergeAuMilieu, droite);
verifier(
  'elle ne se pose pas sur la portion commune',
  ou !== null && ou[1] > 36.8,
  ou ? `posee a ${ou[1].toFixed(3)}° de latitude, la ou le trace a quitte la route` : 'aucun point',
);
/* LA CONTRE-EPREUVE : sur un alternatif qui ne diverge qu'a sa FIN, la bulle doit descendre vers
 * la fin. Sans elle, un controle qui se contenterait de renvoyer toujours le meme point — le
 * milieu, par exemple — passerait le controle precedent sans rien prouver. */
const divergeALaFin: [number, number][] = [...ligne(3.0, 36.75, 200), ...ligne(3.2, 36.95, 100)];
const ouFin = pointBulle(divergeALaFin, droite);
verifier(
  'et elle suit la divergence quand celle-ci est ailleurs',
  ouFin !== null && ouFin[1] > 36.9,
  ouFin ? `posee a ${ouFin[1].toFixed(3)}°` : 'aucun point',
);
verifier(
  'un trace vide ne recoit pas de bulle',
  pointBulle([], droite) === null,
);
verifier(
  "sans trajet suivi, elle se pose au milieu plutot que de disparaitre",
  pointBulle(droite, []) !== null,
  'avant le depart, le premier trace n a personne a fuir',
);

/* ------------------------------------------------------------------ 4 */
console.log('\nCE QUE LA CARTE ET LA SESSION DE NAVIGATION EN FONT');

const ecran = lire('apps/mobile/app/index.tsx');
const session = lire('apps/mobile/src/navigation/useNavigationSession.ts');
const surcouche = lire('apps/mobile/src/components/NavigationOverlay.tsx');

/**
 * Le meme texte, sans ses commentaires.
 *
 * INDISPENSABLE AUX CONTROLES D'ABSENCE, et ce script l'a appris a ses depens : celui qui exige
 * que le recalcul des alternatives n'appelle PAS `appliquerTrajet` est parti rouge sur un code
 * juste — le mot figurait dans le commentaire qui explique precisement pourquoi on ne l'appelle
 * pas. Un controle qui lit les commentaires ne verifie pas le code : il verifie la prose.
 */
const sansCommentaires = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');

/** Le corps d'une fonction nommee, de sa declaration a la suivante — une ancre, pas un fichier. */
function bloc(source: string, depuis: string, jusqu: string): string {
  const d = source.indexOf(depuis);
  if (d < 0) return '';
  const f = source.indexOf(jusqu, d + depuis.length);
  return source.slice(d, f < 0 ? source.length : f);
}

/* L'ANCRE DE FIN EST LA FONCTION QUI SUIT IMMEDIATEMENT, et ce detail a coute un rouge : avec
 * `cadrerTraces` pour borne, le bloc avalait `prendreCeTrajet`, qui se trouve entre les deux —
 * et qui appelle `appliquerTrajet` a bon droit. Le controle d'absence lisait donc le code d'une
 * AUTRE fonction. Une ancre trop large ne se voit pas : elle rend vert ce qui devrait rougir,
 * ou l'inverse, et dans les deux cas elle ne prouve pas ce qu'elle annonce. */
const demande = bloc(ecran, 'const demanderAlternatives', 'const prendreCeTrajet');
verifier(
  'LES ALTERNATIFS SONT REDEMANDES DEPUIS LA POSITION COURANTE',
  /from: \{ lat: position\.lat, lon: position\.lon \}/.test(demande) && /alternates: 2/.test(demande),
  '<< les trajets calcules au depart ne le sont plus apres quelques kilometres >>',
);
verifier(
  'et compares a CE QUI RESTE du trajet suivi',
  /resteAParcourir\(suivi, avanceSurTraceM\)/.test(demande) && /ecarterDoublons\(/.test(demande),
  'les mesurer contre le trace depuis le depart ferait passer un doublon pour un alternatif',
);
verifier(
  'LE TRAJET SUIVI N EST PAS TOUCHE par ce calcul',
  !/appliquerTrajet|applyRoute/.test(sansCommentaires(demande)),
  "<< garder le trajet suivi tel quel >> : y toucher relancerait le guidage de zero en plein trajet",
);
verifier(
  "l'attente est montree, et l'echec reste muet",
  /setAltNavEnCours\(true\)/.test(demande) && /catch \{\s*setAltNav\(\[\]\);/.test(demande),
  'un creux de reseau en montagne est l ordinaire du terrain, pas une panne a annoncer',
);

const overview = bloc(ecran, 'const showRouteOverview', 'const zoomBy');
verifier(
  'le bouton « vue d ensemble » declenche le recalcul',
  /demanderAlternatives\(\)/.test(overview),
);
verifier(
  'UN DEUXIEME APPUI REFERME ET EFFACE LES ALTERNATIFS',
  /if \(!followMode\) \{\s*setAltNav\(\[\]\);/.test(overview),
  '<< un nouvel appui sur le bouton ramene la camera sur la voiture >>',
);
verifier(
  'et le cadrage embrasse tous les trajets quand ils arrivent',
  /cadrerTraces\(\[nav\.route\.geometry, \.\.\.altNav\.map\(\(r\) => r\.geometry\)\]\)/.test(ecran),
  '<< la carte se cale pour montrer tous les trajets en entier >>',
);
verifier(
  'le retour sur la voiture les efface aussi',
  /const resumeFollow = useCallback\(\(\) => \{\s*setAltNav\(\[\]\);/.test(ecran),
);
verifier(
  'un minuteur ramene la camera sans qu on y touche',
  /RETOUR_CAMERA_MS/.test(ecran) && /altNavChoisi !== null\) return;\s*const minuteur = setTimeout/.test(ecran),
  '<< ou apres quelques secondes sans toucher >> — suspendu tant qu un alternatif attend',
);

const touche = bloc(ecran, 'const onTracePress', 'const onPoiPress');
verifier(
  'EN ROULANT, UN APPUI PROPOSE — IL NE CHANGE PAS DE ROUTE',
  /if \(navigating\) \{\s*if \(typeof props\.altIndex === 'number'\) setAltNavChoisi/.test(touche),
  "<< le changement n'a lieu qu'apres >> le bouton « Prendre ce trajet »",
);
verifier(
  "avant le depart, le meme geste choisit tout de suite",
  /setSelectedRouteIndex\(props\.routeIndex\)/.test(touche),
  '<< avant le depart : le choix est immediat >>',
);
verifier(
  'LA ZONE DE TOUCHER FAIT TRENTE POINTS DE CHAQUE COTE',
  /hitbox=\{\{ top: 30, right: 30, bottom: 30, left: 30 \}\}/.test(ecran),
  'un trace fait quelques points de large, et personne ne vise au point pres en roulant',
);
verifier(
  'la bulle repond comme le trace',
  /data=\{routeLabelsGeoJson\}\s*onPress=\{onTracePress\}/.test(ecran),
  "<< appui sur le trace [...] sur sa bulle ou sur sa carte en bas >>",
);

verifier(
  "L'EXPRESSION DE COULEUR NE PEUT PAS EFFACER LA COUCHE",
  /\['case', \['==', \['get', 'choisi'\], true\]/.test(ecran) &&
    !/\['case', \['get', 'choisi'\]/.test(ecran),
  "`get` rend null sur une propriete absente, et MapLibre retire alors la couche en silence",
);
verifier(
  'les alternatifs portent le vert clair-gris du document',
  /alt: '#7FA38D'/.test(ecran),
  "<< vert clair-gris (#7FA38D), plus fins, avec contour blanc >>",
);
verifier(
  'et le trace suivi garde exactement sa couleur',
  /main: '#0D6E4F'/.test(ecran),
  "<< meme style qu'aujourd'hui >> : on ne repeint pas le trace de toutes les navigations",
);
verifier(
  'ils restent dessous',
  ecran.indexOf('id="route-alt"') < ecran.indexOf('id="route-primary"'),
  '<< toujours sous le trajet suivi >>',
);

verifier(
  'LA SESSION SAIT CHANGER DE TRAJET SANS S ARRETER',
  /appliquerTrajet: applyRoute,/.test(session),
  '<< le trajet change sans quitter la navigation >>',
);
const prendre = bloc(ecran, 'const prendreCeTrajet', 'const cadrerTraces');
verifier(
  'et la confirmation est le seul endroit qui l appelle',
  /nav\.appliquerTrajet\(choisi\)/.test(prendre) &&
    ecran.split('appliquerTrajet(').length === 2,
  'un seul chemin vers le changement de route : celui que le conducteur a confirme',
);
verifier(
  'le bouton de confirmation n apparait qu une fois un trace touche',
  /altEnAttente=\{altNavChoisi !== null\}/.test(ecran) &&
    /\{altEnAttente && onPrendreTrajet \? \(/.test(surcouche),
);
verifier(
  "l'indicateur de chargement est sur le bouton qu on vient d appuyer",
  /altEnCours \? \(\s*<ActivityIndicator/.test(surcouche),
  '<< afficher un petit indicateur de chargement >>',
);

verifier(
  "AVANT LE DEPART, LES DOUBLONS SONT ECARTES AUSSI",
  /return \[primary, \.\.\.ecarterDoublons\(primary, alternates\)\]/.test(ecran),
  "les trois cartes << 16 min · Via RN 41 >> de la capture du client",
);
verifier(
  "et l'ordre de la liste est preserve",
  /selectedRouteIndex >= previewRoutes\.length\) \{\s*setSelectedRouteIndex\(0\)/.test(ecran),
  'ce rang designe le trace vert, les cartes du bas et le trajet que lance « C est parti »',
);

type Dico = { nav?: Record<string, string> };
for (const langue of ['fr', 'en', 'ar', 'dz', 'kab'] as const) {
  const dico = JSON.parse(lire(`apps/mobile/src/i18n/locales/${langue}.json`)) as Dico;
  verifier(
    `${langue} : « Prendre ce trajet » et l attente sont traduits`,
    !!dico.nav?.prendreTrajet?.trim() && !!dico.nav?.altCalcul?.trim(),
    `« ${dico.nav?.prendreTrajet ?? ''} »`,
  );
}

/* ------------------------------------------------------------------ */
console.log(
  fautes === 0
    ? '\nLes alternatifs affiches sont de vrais trajets, calcules depuis la position courante, et\n'
      + "aucun appui ne change de route sans que le conducteur l'ait confirme.\n"
    : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
