/**
 * ================================================================================
 * LES SIX CORRECTIONS DU CORRECTIF FINAL — M. MANSOUR, 28 NOVEMBRE 2026
 * ================================================================================
 *
 *   << Toutes les corrections ci-dessous sont VALIDEES par le fondateur et doivent etre
 *   implementees. Ne rien modifier en dehors de ces points. Principe : AJOUTER, jamais
 *   remplacer sans validation. >>
 *
 * Ce fichier rejoue les six, dans l'ordre de son recapitulatif, avec ses mots en exergue. Il
 * nomme aussi les TROIS ECARTS assumes, parce qu'un ecart qu'on ne nomme pas est un ecart qu'on
 * cache :
 *
 *   ECART 1  Sa cascade de la correction 1 remet la vitesse taguee AVANT `isUrban()`. Le
 *            document du 25 novembre exigeait l'inverse, << peu importe maxSpeed >>. On
 *            applique le plus recent, et on signale que la nationale REELLEMENT taguee 100 en
 *            pleine ville — son << bug 1 >> du 23 — reprend donc cinq cents metres.
 *
 *   ECART 2  << Les fleches doivent etre BLANCHES >> : les trois le sont, sauf celle de la voie
 *            recommandee, dont la tuile est blanche. Une fleche blanche sur fond blanc
 *            n'existe pas. Elle est pleinement opaque, mais verte.
 *
 *   ECART 3  << Un signalement sans aucun vote 'Toujours la' depuis 24h est automatiquement
 *            retire >>. Non applique, et son propre document le marque << Optionnel >>. La
 *            regle effacerait en un jour les dos d'ane, radars et trous — les types qu'il avait
 *            lui-meme declares permanents, et les cent seize symboles aujourd'hui sur la carte.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-correctif-final-28-novembre.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ANTICIPATION_AGGLO_M,
  ANTICIPATION_RASE_M,
  CLASSES_GRAND_AXE,
  MAXSPEED_AGGLO_MAX,
  MAXSPEED_RASE_MIN,
  seuilClignotementM,
} from '../src/navigation/grandAxe';
import { OPACITE_QUEUE, QUEUE_COMETE_M, queueComete } from '../src/navigation/degradeTrace';
import { CLIGNOTEMENT_MIN, CLIGNOTEMENT_MS } from '../src/navigation/clignotement';
import { TAILLE_PASTILLE } from '../src/navigation/tailleColonne';
import {
  ECRAN_6_POUCES,
  hauteurMenu,
  PART_ECRAN_MAX,
  TAILLE_EMOJI,
  TAILLE_SOUS,
  tientSansScroll,
} from '../src/reports/tailleMenu';
import {
  COULEURS_CADRE,
  couleurCadreDore,
  EPAISSEUR_CADRE,
  ESPACE_INTERIEUR,
  FOND_CARTE_VIP,
  HALO_COULEUR,
  HALO_RAYON,
  NOMBRE_ETOILES,
  SEGMENTS,
  segmentsCadre,
  TOUR_MS,
} from '../src/components/vip/degradeDore';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  - ${detail}` : ''}`);
  if (!ok) fautes += 1;
}
function titre(texte: string): void {
  console.log('');
  console.log('============================================================');
  console.log(texte);
  console.log('============================================================');
}

const lire = (...p: string[]) =>
  readFileSync(join(__dirname, '..', ...p), 'utf8').replace(/\r\n/g, '\n');
const sansCommentaires = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');

const AGGLO = ANTICIPATION_AGGLO_M;
const RASE = ANTICIPATION_RASE_M;

const grande = lire('src', 'components', 'PanneauDirection.tsx');
const petite = lire('src', 'components', 'LaneGuidance.tsx');
const langue = lire('src', 'components', 'BoutonLangueNav.tsx');
const menu = lire('src', 'components', 'ReportMenu.tsx');
const bandeau = lire('src', 'components', 'NavigationOverlay.tsx');
const profil = lire('src', 'components', 'ProfilePanel.tsx');
const badge = lire('src', 'components', 'vip', 'BadgeVipProfil.tsx');
const cadre = lire('src', 'components', 'vip', 'CadreDoreRotatif.tsx');
const carte = lire('src', 'components', 'ReportVoteCard.tsx');
const ecran = lire('app', 'index.tsx');

/* -------------------------------------------------------------------------------------- */
titre('CORRECTION 1 — FLECHES : LA CASCADE, LA SYNCHRO, LE BLANC');

console.log('');
console.log('  Niveau 1 — la vitesse TAGUEE, priorite absolue');
verifier(
  '<< spd in 1.0..60.0 -> 50.0 >>',
  MAXSPEED_AGGLO_MAX === 60 &&
    seuilClignotementM({ limiteTagueeKmh: 1 }) === AGGLO &&
    seuilClignotementM({ limiteTagueeKmh: 60 }) === AGGLO,
);
verifier(
  '<< spd >= 70.0 -> 500.0 >>',
  MAXSPEED_RASE_MIN === 70 && seuilClignotementM({ limiteTagueeKmh: 70 }) === RASE,
);
verifier(
  'et elle passe AVANT le bati — l ecart 1, assume',
  seuilClignotementM({ limiteTagueeKmh: 100, agglomeration: true }) === RASE,
  'le 25 novembre disait l inverse : la ligne a deplacer est nommee dans grandAxe.ts',
);
verifier(
  '<< -1 si segment OSM non tague >> : la cascade continue',
  seuilClignotementM({ limiteTagueeKmh: -1, agglomeration: true }) === AGGLO &&
    seuilClignotementM({ limiteTagueeKmh: null, classeRoute: 'motorway' }) === RASE,
);
verifier(
  'une limite seulement DEDUITE ne declenche PAS le niveau 1',
  seuilClignotementM({ limiteKmh: 100, classeRoute: 'minor' }) === AGGLO,
  'sans cela, une rue de village devinee a 100 km/h clignoterait a 500 m',
);
verifier(
  'entre 61 et 69, sa cascade ne repond pas, et nous non plus',
  seuilClignotementM({ limiteTagueeKmh: 65, agglomeration: true }) === AGGLO &&
    seuilClignotementM({ limiteTagueeKmh: 65, classeRoute: 'motorway' }) === RASE,
  'ses deux conditions laissent l intervalle vide : la suite decide',
);

console.log('');
console.log('  Niveau 2 — isUrban(), et la vitesse reelle du GPS');
verifier(
  '<< if (step.isUrban()) return 50.0 >>',
  seuilClignotementM({ agglomeration: true, classeRoute: 'primary' }) === AGGLO,
);
verifier(
  'et la vitesse reelle repond a la meme question',
  seuilClignotementM({ aggloVitesse: true, classeRoute: 'secondary' }) === AGGLO,
  'sa proposition du 27 novembre, la ou la carte ne contient rien',
);
verifier(
  'sauf sur autoroute, ou un bouchon ne vaut pas une ville',
  seuilClignotementM({ aggloVitesse: true, classeRoute: 'motorway' }) === RASE,
);

console.log('');
console.log('  Niveau 3 — le type de route');
verifier(
  '<< rc == "motorway" || rc == "trunk" -> 500.0 >>',
  seuilClignotementM({ classeRoute: 'motorway' }) === RASE &&
    seuilClignotementM({ classeRoute: 'trunk' }) === RASE,
);
verifier(
  '<< rc == "primary" || rc == "secondary" -> 500.0 >>',
  seuilClignotementM({ classeRoute: 'primary' }) === RASE &&
    seuilClignotementM({ classeRoute: 'secondary' }) === RASE &&
    (CLASSES_GRAND_AXE as readonly string[]).includes('secondary'),
  'le `secondary` est nouveau du 28 novembre',
);
verifier(
  '<< rc == "residential" || rc == "tertiary" -> 50.0 >>',
  seuilClignotementM({ classeRoute: 'residential' }) === AGGLO &&
    seuilClignotementM({ classeRoute: 'tertiary' }) === AGGLO,
);
verifier(
  '<< return 50.0 // defaut prudent >>',
  seuilClignotementM({}) === AGGLO && seuilClignotementM({ classeRoute: 'inconnue' }) === AGGLO,
);

console.log('');
console.log('  Les deux points additionnels');
verifier(
  '<< SYNCHRONISATION >> — meme DECISION : meme fonction, memes cinq arguments',
  /seuilClignotementM\(\{ limiteKmh, limiteTagueeKmh, agglomeration, aggloVitesse, classeRoute \}\)/.test(
    sansCommentaires(grande),
  ) &&
    /seuilClignotementM\(\{ limiteKmh, limiteTagueeKmh, agglomeration, aggloVitesse, classeRoute \}\)/.test(
      sansCommentaires(petite),
    ),
  'les deux rangees apparaissent au meme metre',
);

/* ========================================================================================
 * << Un seul handler/animator doit controler les deux. Pas de decalage. >>
 *
 * CETTE VERIFICATION A ETE AJOUTEE LE 29 NOVEMBRE, PARCE QUE LA PRECEDENTE ETAIT VERTE SUR UN
 * DEFAUT REEL. Elle prouvait que les deux fleches prennent la meme DECISION — meme seuil, meme
 * metre. Elle ne disait rien de la PHASE : chaque composant gardait son propre
 * `useRef(new Animated.Value(1))` et lancait sa propre boucle au montage. Or la rangee de voies
 * est montee sous condition dans NavigationOverlay (`!arrived && !recalculating`) : a chaque
 * recalcul elle est demontee, remontee, et son horloge repart de zero pendant que l'autre est au
 * milieu de son cycle. Les deux fleches clignotaient alors EN ALTERNANCE.
 *
 * Un vérificateur qui lit le depot prouve la REGLE ; ici la regle etait juste et le resultat a
 * l'ecran ne l'etait pas. D'ou ces trois assertions, qui portent sur le MECANISME : une seule
 * horloge, declaree une seule fois, et aucune horloge locale dans les composants.
 * ======================================================================================== */
const horloge = lire('src', 'components', 'useClignotementPartage.ts');

/* ----------------------------------------------------------------------------------------
 * CE QUE LE CORRECTIF AADOU A CHANGE ICI, ET CE QU'IL N'A PAS CHANGE
 * ----------------------------------------------------------------------------------------
 *
 * Sa correction 1 remplace le clignotement du bandeau par un HALO DORE PULSANT. Les deux
 * fleches du bandeau ne lisent donc plus `useClignotementPartage` : elles portent toutes deux
 * le composant `HaloFleche`, qui lit `useHaloPartage`.
 *
 * LA REGLE DU 28 NOVEMBRE N'EST PAS ABANDONNEE POUR AUTANT, ELLE EST MIEUX TENUE. Elle disait
 * << un seul handler/animator doit controler les deux >>. Les deux fleches ne partagent plus
 * seulement une valeur : elles partagent le COMPOSANT ENTIER qui la lit. Il n'y a plus une
 * ligne a recopier d'un fichier a l'autre, donc plus rien qui puisse diverger.
 *
 * `useClignotementPartage` RESTE, inchange, pour la rangee de voies — dont le document d'Aadou
 * ne parle pas et qu'on ne touche pas. Les assertions qui suivent sur sa construction valent
 * donc toujours, mot pour mot.
 * ------------------------------------------------------------------------------------- */
const anneau = sansCommentaires(lire('src', 'components', 'HaloFleche.tsx'));
const miniature = sansCommentaires(lire('src', 'components', 'PetiteFlecheActive.tsx'));

verifier(
  '<< Un seul handler/animator doit controler les deux >>',
  /<HaloFleche /.test(sansCommentaires(grande)) &&
    /<HaloFleche /.test(miniature) &&
    /useHaloPartage\(\)/.test(anneau),
  'les deux fleches du bandeau portent le MEME composant, qui lit la MEME valeur animee',
);
verifier(
  "et personne d'autre que lui n'appelle cette horloge",
  !/useHaloPartage\(\)/.test(sansCommentaires(grande)) &&
    !/useHaloPartage\(\)/.test(miniature),
  'deux appels directs rouvriraient la porte a deux phases',
);
verifier(
  "la rangee de voies, elle, garde le clignotement — son document n'en parle pas",
  /useClignotementPartage\(\)/.test(sansCommentaires(petite)),
  'ne rien casser : ce qui n est pas demande ne bouge pas',
);
verifier(
  "et plus aucune des deux ne garde d'horloge a elle",
  !/new Animated\.Value/.test(sansCommentaires(grande)) &&
    !/new Animated\.Value/.test(sansCommentaires(petite)) &&
    !/Animated\.loop/.test(sansCommentaires(grande)) &&
    !/Animated\.loop/.test(sansCommentaires(petite)),
  'deux boucles en phase au premier montage derivent des le premier recalcul',
);
verifier(
  "l'horloge est unique par CONSTRUCTION : une valeur de module, pas un useRef",
  /^const valeur = new Animated\.Value\(1\);$/m.test(sansCommentaires(horloge)) &&
    (sansCommentaires(horloge).match(/new Animated\.Value/g) ?? []).length === 1 &&
    /useNativeDriver: true/.test(horloge),
  'un useRef en rendrait une par composant — c est exactement le defaut corrige',
);
verifier(
  'le rythme ne vit plus en double  - 500 ms et 0,2, un seul exemplaire',
  CLIGNOTEMENT_MS === 500 &&
    CLIGNOTEMENT_MIN === 0.2 &&
    !/CLIGNOTEMENT_MS = /.test(sansCommentaires(grande)) &&
    !/CLIGNOTEMENT_MS = /.test(sansCommentaires(petite)),
  'deux copies finissent par differer d un chiffre, et 500 contre 520 derive en quelques secondes',
);
verifier(
  '<< COULEUR BLANCHE >> : plus aucune fleche en vert pale',
  /const FLECHE_AUTRE = '#FFFFFF';/.test(petite),
  'elle valait #85B0A6 depuis le 11 novembre',
);
verifier(
  "et l'opacite n'est JAMAIS posee sur une fleche",
  !/opacity: clignote[\s\S]{0,120}<Fleche/.test(sansCommentaires(petite)),
  'c est le FOND qui respire, la fleche reste a alpha 255',
);
verifier(
  'ECART 2 : la fleche de la voie recommandee reste verte, et c est dit',
  /FLECHE_RECOMMANDEE = '#0D6E4F'/.test(petite) &&
    /une fleche blanche dessus n'existerait pas/.test(petite),
  'sa tuile est blanche : l ecart est arithmetique, et il est signale au client',
);

/* -------------------------------------------------------------------------------------- */
titre('CORRECTION 2 — EFFET COMETE SUR LE TRACE PARCOURU');

verifier(
  '<< stop(1f, rgba(26, 92, 55, 255)) >> : plein juste derriere la fleche',
  OPACITE_QUEUE === 1,
  'elle valait 0,6 — la question posee depuis le 8 novembre est tranchee par le haut',
);
verifier(
  "<< s'efface progressivement vers l'arriere : opacite 100 % -> 0 % >>",
  QUEUE_COMETE_M > 0 && queueComete(3000) > 0,
  `la trainee fait ${QUEUE_COMETE_M} m : sa valeur du 3 novembre, cinq pour cent du trajet, a`
    + ' cede le 17 decembre a celle de son document de decembre',
);
verifier(
  '<< Trace A VENIR : vert plein, intensite maximale — inchange >>',
  /if \(x > fait\) return 1;/.test(lire('src', 'navigation', 'degradeTrace.ts')),
  'devant la fleche, toujours opaque : c etait sa demande centrale du 3 novembre',
);
verifier(
  "<< Ajouter 'lineMetrics: true' dans la source GeoJSON de la route >>",
  /lineMetrics=\{navigating\}/.test(ecran),
  'sans lui, line-progress ne mesure rien et le degrade ne s affiche pas',
);

/* -------------------------------------------------------------------------------------- */
titre('CORRECTION 3 — BOUTONS DERIJA & TAMAZIGHT : LA TAILLE DE LA COLONNE');

/* ========================================================================================
 * LE 72 DU DOCUMENT A ETE REMPLACE PAR 58, ET C'EST SA CAPTURE DU 29 NOVEMBRE QUI L'A VOULU.
 *
 * Ce controle exigeait << const LARGEUR = 72 >>, mot pour mot, et il etait vert. Il a pourtant
 * valide trois livraisons d'un ecran ou ces deux carres etaient les PLUS GROS de la colonne —
 * exactement l'inverse de ce que la correction 3 demande. La phrase complete du document est
 * << meme taille que vitesse courante, limite vitesse, bouton cadrage >> : le 72 n'etait qu'une
 * supposition sur la taille des autres, et chez nous ils font 58, 50 et 48.
 *
 * Le controle porte donc desormais sur la RELATION — toutes les pastilles de la colonne a la
 * meme taille — et non plus sur le nombre, qui etait faux. C'est la relation qu'il demandait.
 * ======================================================================================== */
const vitesse = lire('src', 'components', 'SpeedBadge.tsx');
const limite = lire('src', 'components', 'SpeedLimitBadge.tsx');

verifier(
  '<< meme taille que vitesse courante, limite vitesse, bouton cadrage >>',
  /const LARGEUR = TAILLE_PASTILLE;/.test(langue) &&
    /const HAUTEUR = TAILLE_PASTILLE;/.test(langue) &&
    /width: TAILLE_PASTILLE/.test(vitesse) &&
    /width: TAILLE_PASTILLE/.test(limite) &&
    /width: TAILLE_PASTILLE/.test(bandeau),
  `les cinq pastilles de la colonne lisent le meme nombre : ${TAILLE_PASTILLE} points`,
);
verifier(
  'et plus aucune ne declare sa taille dans son coin',
  !/width: 58,/.test(vitesse) &&
    !/width: 50,/.test(limite) &&
    !/overviewBtn: \{\s*width: 48,/.test(sansCommentaires(bandeau)),
  'cinq tailles ecrites a cinq endroits : 58, 50, 48 et 72 — c est ce que sa capture montrait',
);
verifier(
  '<< Le texte sur 2 lignes est conserve. Ne pas fusionner les lignes. >>',
  /styles\.latin/.test(langue) && /styles\.native/.test(langue) && langue.includes('ⵜⴰⵎⴰⵣⵉⵖⵜ'),
);
/* LES DEUX TAILLES SONT LUES, PLUS ECRITES ICI - ET C'EST LA MEME LECON QUE PARTOUT.
 *
 * Dix points etaient justes tant que la pastille faisait 58. arsanne l'a fait passer a 52 le
 * 4 decembre, la police a suivi a neuf, et un controle qui aurait garde << 10 >> en dur aurait
 * continue a prouver l'ANCIENNE regle en restant vert. Le nombre vient donc du fichier. */
const nombreDe = (nom: string, source: string): number => {
  const trouve = new RegExp(`const ${nom} = ([0-9.]+);`).exec(source);
  return trouve?.[1] === undefined ? NaN : Number(trouve[1]);
};
const LATIN = nombreDe('TAILLE_LATIN', langue);
const NATIVE = nombreDe('TAILLE_NATIVE', langue);
/** La largeur utile du carre : son cote, moins la bordure epaisse des deux cotes. */
const UTILE = TAILLE_PASTILLE - 2 * 2.5;
/* LE NOMBRE DE LETTRES EST LU, LUI AUSSI — 14 DECEMBRE, MEME LECON QUE LES DEUX TAILLES.
 * Il valait NEUF en dur, le compte de << Tamazight >>. Le client a dicte << Tamaziɣt >>, qui
 * en fait huit : un controle qui aurait garde 9 aurait prouve l'arithmetique d'un mot disparu
 * de l'ecran, en restant vert. On prend le plus long des deux mots des carres. */
const LETTRES = Math.max(
  0,
  ...[...langue.matchAll(/latin: '([^']+)'/g)].map((m) => (m[1] ?? '').length),
);
verifier(
  'et le mot le plus long entre encore dans le carre',
  LETTRES >= 6 && LETTRES * 0.56 * LATIN <= UTILE,
  `${LETTRES} lettres : ${(LETTRES * 0.56 * LATIN).toFixed(1)} points demandes a ${LATIN}sp pour ${UTILE} disponibles, bordure deduite`,
);
verifier(
  'ECART 4 : 13sp et 11sp ne tiennent PAS dans la pastille, et c est dit',
  LETTRES * 0.56 * 13 > UTILE,
  `${(LETTRES * 0.56 * 13).toFixed(1)} points pour ${UTILE} : les deux lignes passent a ${LATIN} et ${NATIVE}`,
);
verifier(
  'et la seconde ligne garde son rapport a la premiere',
  Math.abs(NATIVE / LATIN - 0.85) < 0.02,
  `${NATIVE} / ${LATIN} = ${(NATIVE / LATIN).toFixed(2)} : c est le rapport qui fait le dessin`,
);
verifier(
  'la colonne declare la bonne largeur',
  /const LARGEUR_COLONNE = TAILLE_PASTILLE;/.test(bandeau),
  'elle suit la pastille au lieu de la decider',
);

/* LES DEUX FONDS DE SA MAQUETTE, SONDES AU PIXEL — consigne du 29 novembre : << le bouton
 * Derija va avoir un background vert, le background de Tamazight va avoir un background dore >>.
 * Ils avaient ete rendus jumeaux, tous deux verts : c'est corrige, et les valeurs sortent de
 * son image. */
verifier(
  '<< Derija : background vert >> — releve (26, 92, 55)',
  /const VERT_DERIJA = '#1A5C37';/.test(langue) && /fond: VERT_DERIJA,/.test(langue),
);
verifier(
  '<< Tamazight : background dore >> — releve (122, 80, 16)',
  /const OR_TAMAZIGHT = '#7A5010';/.test(langue) && /fond: OR_TAMAZIGHT,/.test(langue),
);
/* LES COULEURS DE TEXTE ET DE BORDURE — consigne du 30 novembre, apres sa troisieme capture.
 *
 *   << Le bouton Derija : la couleur du texte et le border, les deux sont l'or. Le bouton
 *   Tamazight : le texte sera blanc et le border sera de l'or. >>
 *
 * ET SURTOUT, PLUS RIEN NE LES ECRASE. Sur ses trois captures, les deux carres avaient un texte
 * ET une bordure ROUGES : l'etat << voix coupee >> du 22 novembre passait devant toutes les
 * autres couleurs. Le design etait donc juste dans le fichier et invisible a l'ecran, tant que
 * le son restait coupe. Le rouge est retire de ces deux boutons ; le bouton de son de la colonne
 * de droite continue de porter l'information. */
verifier(
  "<< Derija : le texte et le border, les deux sont l'or >>",
  /const TEXTE_DERIJA = '#D4A017';/.test(langue) && /texte: TEXTE_DERIJA,/.test(langue),
);
verifier(
  '<< Tamazight : le texte sera blanc et le border sera de l or >>',
  /const TEXTE_TAMAZIGHT = '#FFFFFF';/.test(langue) && /texte: TEXTE_TAMAZIGHT,/.test(langue),
);
verifier(
  'la bordure est doree TOUJOURS : plus de rouge, plus de second or',
  /const bord = bouton\.bord;/.test(sansCommentaires(langue)) &&
    !/colors\.danger/.test(sansCommentaires(langue)) &&
    !/OR_ACTIF/.test(sansCommentaires(langue)),
  'le rouge de la voix coupee ecrasait le texte ET la bordure sur ses trois captures',
);
verifier(
  "et la langue en cours se lit a l'epaisseur, pas a la teinte",
  /const epaisseur = actif \? 2\.5 : 1\.5;/.test(sansCommentaires(langue)),
  'une seconde couleur contredirait << toujours la meme couleur >>',
);
verifier(
  'et les deux carres ne sont plus jumeaux',
  !/const VERT_MAQUETTE/.test(langue),
  'un fond different se reconnait avant que le mot soit lu — c est tout ce qu on peut faire au volant',
);

/* -------------------------------------------------------------------------------------- */
titre('CORRECTION 4 — DESIGN VIP : CADRE DORE DEGRADE ROTATIF');

verifier(
  '<< #F0B429 -> #C8880E -> #FFD700 -> cycle >>',
  COULEURS_CADRE[0] === '#F0B429' &&
    COULEURS_CADRE[1] === '#C8880E' &&
    COULEURS_CADRE[2] === '#FFD700',
);
verifier(
  'et le cycle se referme : la couleur a 1 est celle a 0',
  couleurCadreDore(0) === couleurCadreDore(1) &&
    couleurCadreDore(0).toLowerCase() === COULEURS_CADRE[0].toLowerCase(),
  'sans quoi une couture apparaitrait a chaque tour',
);
verifier(
  'chaque couleur du cycle est atteinte exactement',
  couleurCadreDore(1 / 3).toLowerCase() === '#c8880e' &&
    couleurCadreDore(2 / 3).toLowerCase() === '#ffd700',
);
verifier(
  'une position negative ne casse pas le melange',
  /^#[0-9a-f]{6}$/i.test(couleurCadreDore(-0.25)),
  'le modulo de JavaScript rend un nombre negatif : il est ramene dans [0, 1)',
);
verifier(
  "l'anneau est decoupe en assez de segments pour qu'on ne voie pas les marches",
  SEGMENTS >= 16 && segmentsCadre(76).length === SEGMENTS,
  `${SEGMENTS} arcs de ${(360 / SEGMENTS).toFixed(0)} degres`,
);
verifier(
  'chaque arc porte un chemin SVG valide',
  segmentsCadre(76).every((a) => /^M [\d.]+ [\d.]+ A /.test(a.chemin)),
);
verifier(
  '<< Bordure de 4dp [...] avec 2dp d espace blanc interieur >>',
  EPAISSEUR_CADRE === 4 && ESPACE_INTERIEUR === 2,
);
verifier(
  '<< Ombre portee doree [...] couleur #C8880E, rayon 20dp >>',
  HALO_COULEUR === '#C8880E' && HALO_RAYON === 20,
);
verifier(
  '<< rotation animee 8 secondes/tour >>',
  TOUR_MS === 8000 && /Easing\.linear/.test(cadre),
  'lineaire : une boucle qui accelere se voit comme un a-coup au rebouclage',
);
verifier(
  'la rotation vit dans la couche native',
  /useNativeDriver: true/.test(cadre),
  'ce panneau s ouvre par-dessus une carte vivante : par le pont JavaScript, elle saccaderait',
);
verifier(
  'le cadre tourne, la photo NON',
  /StyleSheet\.absoluteFill, \{ transform: \[\{ rotate: rotation \}\] \}/.test(cadre) &&
    /styles\.interieur/.test(cadre),
  'les emboiter ferait tourner le visage avec le cadre',
);
verifier(
  "<< Badge VIP : texte '★ VIP ★' [...] texte noir >>",
  /★ VIP ★/.test(lire('src', 'components', 'vip', 'BadgeVipProfil.tsx')) &&
    /color: '#000000'/.test(lire('src', 'components', 'vip', 'BadgeVipProfil.tsx')),
);
/* ========================================================================================
 * CE QUE LE TABLEAU DE LA PAGE 6 NE DIT PAS, ET QUE SON DESSIN CONTIENT
 * ========================================================================================
 *
 * Les six lignes de specifications ont ete appliquees et verifiees des le 28 novembre. Le
 * 29, arsanne a renvoye la meme page en demandant << ce design exactement >> : agrandie, la
 * fiche VIP de l'image porte trois choses que le tableau ne nomme pas — une rangee de trois
 * etoiles sous le badge, la mention << Membre VIP >> sous le nom, et un badge POSE SUR le bas
 * du cadre plutot que dessous.
 *
 * C'est le meme genre d'ecart que celui des boutons de langue : le texte d'un document et son
 * image ne disent pas toujours la meme chose, et c'est l'image qu'il regarde.
 * ======================================================================================== */
verifier(
  'la rangee de TROIS etoiles doree sous le badge',
  NOMBRE_ETOILES === 3 && /<EtoilesVip \/>/.test(sansCommentaires(profil)),
  'elle est sur son image, pas dans son tableau',
);
verifier(
  "<< Membre VIP >> sous le nom, dans l'or clair",
  /t\('profile\.membreVip'\)/.test(sansCommentaires(profil)),
  'c est la ligne qui NOMME le statut, la ou le cadre ne fait que le montrer',
);
verifier(
  'le badge chevauche le bas du cadre au lieu de flotter dessous',
  /marginTop: -12,/.test(badge) && /zIndex: 2,/.test(badge),
  'sur sa maquette il mord sur l anneau : c est ce qui le rattache a la photo',
);
verifier(
  '<< halo lumineux dore autour de la CARTE (glow) >>',
  /shadowColor: HALO_COULEUR, shadowRadius: HALO_RAYON/.test(sansCommentaires(profil)),
  "l anneau a deja le sien ; celui-ci detache la fiche entiere du fond",
);
verifier(
  '<< Fond carte : fond fonce dore #2A2200 >>',
  FOND_CARTE_VIP === '#2A2200' && /FOND_CARTE_VIP/.test(profil),
);
verifier(
  'et un profil ORDINAIRE ne change pas d un point',
  /estVip \? \(/.test(sansCommentaires(profil)) && /: couleursDuTheme;/.test(profil),
  '<< Le profil VIP se DISTINGUE du profil standard >> : le standard reste le standard',
);

/* -------------------------------------------------------------------------------------- */
titre('CORRECTION 5 — TABLEAU SIGNALISATION : GRILLE 3 COLONNES');

verifier(
  "<< spanCount = 3 (au lieu de 2) >>",
  /width: `\$\{LARGEUR_TUILE_PCT\}%`/.test(menu) && !/width: '48%'/.test(menu),
  'la largeur vient de tailleMenu.ts depuis le correctif Aadou : 31 % et des gouttieres de 8',
);
verifier(
  'les rangees incompletes ne s ecartent plus aux deux bords',
  /justifyContent: 'flex-start'/.test(menu),
  'CIRCULATION et ENVIRONNEMENT n ont que deux tuiles sur trois',
);
verifier(
  '<< texte ~8sp >>',
  TAILLE_SOUS === 8 && /fontSize: TAILLE_SOUS/.test(menu),
);
verifier(
  '<< icone ~24dp >> : elle ne bouge pas',
  TAILLE_EMOJI === 24 && /emoji: \{ fontSize: TAILLE_EMOJI \}/.test(menu),
  'on retrecit les marges et le texte, jamais l icone : c est elle qu on reconnait au volant',
);

/* ========================================================================================
 * << TOUT VISIBLE SANS SCROLL >> — ET CETTE FOIS C'EST UNE ADDITION, PAS UNE ESPERANCE
 * ========================================================================================
 *
 * Les trois colonnes etaient verifiees ; la HAUTEUR, elle, ne l'etait pas. Le panneau a donc
 * ete livre trois fois en croyant que trois colonnes suffisaient, et arsanne a redemande le
 * 29 novembre : << tu minimises la taille pour qu'elles soient toutes affichees >>.
 *
 * Douze types ranges en 2 + 8 + 2, a trois colonnes : cinq rangees et trois titres. La somme
 * est faite dans reports/tailleMenu.ts, et comparee aux 86 % d'ecran que la carte s'autorise.
 * ======================================================================================== */
verifier(
  "<< visibles SANS SCROLL sur un ecran de 6 pouces standard >>",
  tientSansScroll(ECRAN_6_POUCES),
  `${hauteurMenu(5, 3).toFixed(0)} points de panneau pour ${(ECRAN_6_POUCES * PART_ECRAN_MAX).toFixed(0)} disponibles sur un ecran de ${ECRAN_6_POUCES}`,
);
verifier(
  'et il tient encore sur plus petit que ce qu il demande',
  tientSansScroll(640),
  'un six pouces en 19,5:9 descend a 640 points : la marge est reelle, pas juste',
);
verifier(
  'la geometrie du panneau est lisible hors du telephone',
  /from '\.\.\/reports\/tailleMenu'/.test(menu),
  'tant qu elle vivait dans le StyleSheet, personne ne pouvait faire l addition',
);
verifier(
  "<< Conserver les badges 'Mis a jour' et 'Nouveau' >>",
  /REPORT_BADGE/.test(menu) && /styles\.badge/.test(menu),
);
verifier(
  "<< Conserver le bouton 'Alertes actives' en bas >>",
  /approach\.alertsOn/.test(menu) && /approach\.alertsOff/.test(menu),
);
verifier(
  '<< Ordre des items inchange : CIRCULATION -> ROUTE -> ENVIRONNEMENT >>',
  /SECTIONS_MENU\.map/.test(menu),
  'l ordre vit dans reports/kinds.ts, et il n a pas ete touche',
);

/* -------------------------------------------------------------------------------------- */
titre('CORRECTION 6 — VALIDATION COMMUNAUTAIRE : DISPARU / TOUJOURS LA');

const serveur = readFileSync(
  join(__dirname, '..', '..', 'api', 'src', 'routes', 'reports.ts'),
  'utf8',
).replace(/\r\n/g, '\n');

verifier(
  '<< Il tape sur le symbole -> bottom sheet s ouvre >>',
  /const onReportsPress = useCallback/.test(ecran) && /setVotingReport\(report\)/.test(ecran),
);
verifier(
  "<< 2 votes 'Disparu' de 2 utilisateurs DIFFERENTS -> symbole retire >>",
  /after\.absentCount >= seuil/.test(serveur) && /status = 'removed'/.test(serveur),
);
verifier(
  '<< Anti-doublon : 1 seul vote par user_id par signalement >>',
  /ON CONFLICT DO NOTHING/.test(serveur) && /deja_vote/.test(serveur),
  'l index unique est le dernier mot ; le message evite une violation de contrainte brute',
);
verifier(
  "<< Vote 'Toujours la' : reinitialise le compteur Disparu >>",
  /v\.vote = 'absent'/.test(serveur) && /max\(c\.created_at\)/.test(serveur),
  'les votes ne sont pas effaces : on ne compte que ceux posterieurs au dernier << toujours la >>',
);
verifier(
  '<< Le marker est retire cote client des suppression cote serveur >>',
  /type: 'report:removed'/.test(serveur),
);
verifier(
  "<< Le bouton n'est actif que si l'utilisateur est a <= 1 km du point >>",
  /export const PERIMETRE_VOTE_M = 1000;/.test(carte) &&
    /distanceM !== 'number' \|\| distanceM > PERIMETRE_VOTE_M/.test(carte),
  'une distance inconnue vaut trop loin : sans position, rien ne prouve qu on est sur place',
);
verifier(
  'et le refus DIT pourquoi, au lieu de griser un bouton muet',
  /report\.tooFarToVote/.test(carte),
);
verifier(
  'ECART 3 : les 24 heures ne sont PAS appliquees, et son document les dit optionnelles',
  !/24h sans vote/.test(serveur),
  'elles effaceraient en un jour les dos d ane, radars et trous — ses types permanents',
);

/* -------------------------------------------------------------------------------------- */
titre('LE PRINCIPE DU FONDATEUR : AJOUTER, JAMAIS REMPLACER');

verifier(
  'les regles de navigation d avant sont toutes encore exportees',
  /export function distanceAnticipation/.test(lire('src', 'navigation', 'grandAxe.ts')) &&
    /export function estVoieRapide/.test(lire('src', 'navigation', 'grandAxe.ts')) &&
    /export function estClassePrimaire/.test(lire('src', 'navigation', 'grandAxe.ts')),
);
verifier(
  'la detection d agglomeration par la carte n a rien perdu',
  /export function estEnAgglomeration/.test(lire('src', 'navigation', 'agglomeration.ts')) &&
    /export function preuvesAgglomeration/.test(lire('src', 'navigation', 'agglomeration.ts')),
  'la vitesse s AJOUTE a la lecture du bati, elle ne la remplace pas',
);
verifier(
  'la pastille rouge affiche toujours la limite, deduite comprise',
  /const limiteKmh = limiteTagueeKmh \?\? \(best \? \(LIMITS\[best\] \?\? null\) : null\)/.test(
    lire('src', 'navigation', 'useSpeedLimit.ts'),
  ),
  'seule la REGLE cesse de la croire : l affichage, lui, est inchange',
);

console.log('');
if (fautes > 0) {
  console.log(`A CORRIGER : ${fautes} verification(s) en echec.`);
  console.log('');
  process.exit(1);
}
console.log('Les six corrections du 28 novembre sont dans l application, et les trois ecarts sont nommes.');
console.log('');
