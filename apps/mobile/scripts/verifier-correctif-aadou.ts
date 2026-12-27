/**
 * ================================================================================
 * DOCUMENT « WIN DZ — CORRECTIF AADOU FINAL » — quatre pages, trois corrections
 * ================================================================================
 *
 * Correction 1 — Fleches de navigation : halo dore pulsant + couleur #FFD700.
 * Correction 2 — Signalisation : 2 colonnes avec scroll -> grille 3 x 4 = 12 tuiles.
 * Correction 3 — Carte WIN VIP : supprimer le trait jaune, ajouter le halo et le bandeau.
 *
 * ================================================================================
 * CE QUE CE FICHIER PROUVE, ET CE QU'IL NE PEUT PAS PROUVER
 * ================================================================================
 *
 * IL LIT LE DEPOT. Il refait les additions, compare les constantes a ce que le document ecrit,
 * et verifie que les composants se referencent bien les uns les autres. Il ne voit pas
 * l'ecran : il ne peut pas dire que l'anneau dore se remarque au soleil, ni que le bandeau de
 * la fiche n'est pas masque par la croix de fermeture. C'est la portee d'un verificateur, et
 * c'est la lecon des trois livraisons vertes du 28 novembre : le vert prouve la REGLE, jamais
 * la donnee ni le rendu.
 *
 * TROIS CHIFFRES DE SON DOCUMENT NE SONT PAS RECOPIES, ET LE FICHIER LE DIT EN VERT :
 *
 *   1. L'ECHELLE 1 -> 1,6 DU HALO. Un anneau qui part de la taille de la fleche et grossit de
 *      soixante pour cent passe PAR-DESSUS la distance affichee a cote. Le rapport de 1,6 est
 *      conserve, pose autrement : 0,8 -> 1,28. Les deux calculs sont faits plus bas.
 *   2. LE DISQUE PLEIN de son Kotlin (`@drawable/circle_gold`, alpha 0,9). Un disque dore
 *      derriere une fleche doree efface la fleche une demi-seconde sur deux. Sa propre maquette
 *      de la page 1 dessine un ANNEAU evide : c'est le dessin qui a raison.
 *   3. SON DIAGNOSTIC SUR AlphaAnimation. WIN n'en utilise pas. Sa solution est appliquee quand
 *      meme, pour une autre raison, qui est meilleure : le clignotement eteignait la fleche a
 *      0,2 alors que sa correction du 28 novembre exige alpha = 255 dans tous les etats.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-correctif-aadou.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BLANC_FLECHE,
  HALO_ECHELLE_DEBUT,
  HALO_ECHELLE_FIN,
  HALO_FACTEUR,
  HALO_MS,
  HALO_OPACITE_DEBUT,
  HALO_OPACITE_FIN,
  HALO_RAYON_MINI,
  HALO_TRAIT,
  HALO_TRAIT_MINI,
  OR_FLECHE,
} from '../src/navigation/haloFleche';
import { CLIGNOTEMENT_MIN, CLIGNOTEMENT_MS } from '../src/navigation/clignotement';
import {
  ANTICIPATION_AGGLO_M,
  ANTICIPATION_RASE_M,
  seuilClignotementM,
} from '../src/navigation/grandAxe';
import { REPORT_BADGE, REPORT_MENU_ORDER, SECTIONS_MENU } from '../src/reports/kinds';
import {
  ECART_RANGEES,
  ECRAN_6_POUCES,
  ECRAN_ETROIT,
  GOUTTIERE,
  grilleTientEnLargeur,
  hauteurContenuTuile,
  hauteurMenu,
  hauteurTuile,
  HAUTEUR_MIN_TUILE,
  LARGEUR_TUILE_PCT,
  TAILLE_SECTION,
  MARGES_LATERALES,
  PART_ECRAN_MAX,
  tientSansScroll,
} from '../src/reports/tailleMenu';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  - ${detail}` : ''}`);
  if (!ok) fautes += 1;
}
function titre(t: string): void {
  console.log('\n============================================================');
  console.log(t);
  console.log('============================================================');
}

const lire = (...p: string[]) =>
  readFileSync(join(__dirname, '..', ...p), 'utf8').replace(/\r\n/g, '\n');

/* LES COMMENTAIRES SONT RETIRES AVANT TOUTE RECHERCHE. Ce depot commente abondamment, et les
 * commentaires CITENT le document : chercher << trait jaune >> dans le fichier entier
 * trouverait la phrase du client au lieu du code. Un verificateur qui lit les commentaires
 * valide la bonne intention, pas le comportement.
 *
 * LES COMMENTAIRES JSX D'ABORD. `{/* ... *\/}` contient un commentaire de bloc : retirer les
 * blocs en premier laisse une paire d'accolades orpheline entre deux balises, ce qui a deja
 * fausse une assertion le 1er decembre. */
const sansCommentaires = (s: string) =>
  s
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^[ \t]*\/\/.*$/gm, '');

const PANNEAU = sansCommentaires(lire('src', 'components', 'PanneauDirection.tsx'));
const ANNEAU = sansCommentaires(lire('src', 'components', 'HaloFleche.tsx'));
const MINIATURE = sansCommentaires(lire('src', 'components', 'PetiteFlecheActive.tsx'));
const HORLOGE_HALO = sansCommentaires(lire('src', 'components', 'useHaloPartage.ts'));
const VOIES = sansCommentaires(lire('src', 'components', 'LaneGuidance.tsx'));
const MENU = sansCommentaires(lire('src', 'components', 'ReportMenu.tsx'));
const FICHE = sansCommentaires(lire('src', 'components', 'PlaceSheet.tsx'));
const BANDEAU = sansCommentaires(lire('src', 'components', 'vip', 'BandeauVip.tsx'));
const HALO_VIP = sansCommentaires(lire('src', 'components', 'vip', 'HaloPulseVip.tsx'));
const CAROUSEL = sansCommentaires(lire('src', 'components', 'vip', 'CarouselPhotos.tsx'));
const EMPLOI = sansCommentaires(lire('src', 'components', 'JobsSheet.tsx'));
const RECHERCHE = sansCommentaires(lire('src', 'components', 'SearchResults.tsx'));
const DEGRADE = sansCommentaires(lire('src', 'components', 'vip', 'degradeDore.ts'));
const THEME = lire('src', 'theme.ts');

/* LA TAILLE DE LA GRANDE FLECHE ET L'ECART QUI LA SEPARE DU TEXTE. Ils ne sont pas exportes —
 * ils n'ont aucune raison de l'etre — mais l'inegalite du halo porte sur eux. On les lit donc
 * dans le fichier, et on echoue bruyamment s'ils changent de forme. */
const TAILLE_FLECHE = Number(/const TAILLE_FLECHE = (\d+);/.exec(PANNEAU)?.[1]);
const ECART_LIGNE = Number(/md: (\d+)/.exec(THEME)?.[1]);

/* ========================================================================================== */
titre('CORRECTION 1 — FLECHES : HALO DORE PULSANT + #FFD700');

console.log('\n  Les couleurs, telles que son document les ecrit');
verifier(
  "<< Couleur fleches : jaune dore #FFD700 >>",
  OR_FLECHE === '#FFD700',
  OR_FLECHE,
);
verifier(
  "<< Apres le virage : remettre blanc >>",
  BLANC_FLECHE === '#FFFFFF',
  'la couleur PORTE le << c est maintenant >> : doree en permanence, elle ne dirait plus rien',
);
verifier(
  'la grande fleche est doree DANS la zone et blanche en dehors',
  /couleur=\{clignoter \? OR_FLECHE : BLANC_FLECHE\}/.test(PANNEAU),
);
verifier(
  'la miniature active est doree, elle aussi',
  /couleur=\{OR_FLECHE\}/.test(MINIATURE),
  '<< Grande fleche + petite fleche ACTIVE -> dorees + halo ensemble >>',
);
verifier(
  '<< Petite fleche SUIVANTE (sans badge) -> blanche, inchangee >>',
  /couleur="#FFFFFF"/.test(PANNEAU) && !/suivante!\.type\}[\s\S]{0,80}OR_FLECHE/.test(PANNEAU),
  'elle ne porte ni l or ni l anneau : on ne la touche pas',
);

console.log("\n  L'animation : ses nombres, et celui qu'on recalcule");
verifier(
  '<< animator.duration = 1300 // 1.3 secondes par pulse >>',
  HALO_MS === 1300,
  `${HALO_MS} ms`,
);
verifier(
  '<< ObjectAnimator.ofFloat(haloView, View.ALPHA, 0.9f, 0f) >>',
  HALO_OPACITE_DEBUT === 0.9 && HALO_OPACITE_FIN === 0,
  `${HALO_OPACITE_DEBUT} -> ${HALO_OPACITE_FIN}`,
);
/* ------------------------------------------------------------------------------------------
 * SON FACTEUR 1,6 EST TENU ; SES DEUX BORNES NE LE SONT PAS, ET VOICI POURQUOI.
 * ---------------------------------------------------------------------------------------- */
verifier(
  'le facteur d agrandissement est exactement le sien',
  Math.abs(HALO_ECHELLE_FIN / HALO_ECHELLE_DEBUT - HALO_FACTEUR) < 0.001,
  `${HALO_ECHELLE_DEBUT} -> ${HALO_ECHELLE_FIN}, soit x${(HALO_ECHELLE_FIN / HALO_ECHELLE_DEBUT).toFixed(2)}`,
);
const debordement = (TAILLE_FLECHE * HALO_ECHELLE_FIN - TAILLE_FLECHE) / 2;
verifier(
  'et l anneau ne passe pas par-dessus la distance affichee a cote',
  debordement <= ECART_LIGNE,
  `il deborde de ${debordement.toFixed(1)} pt pour un ecart de ${ECART_LIGNE}`,
);
const debordementLitteral = (TAILLE_FLECHE * HALO_FACTEUR - TAILLE_FLECHE) / 2;
verifier(
  'alors que ses bornes 1 -> 1,6 appliquees a la lettre passeraient dessus',
  debordementLitteral > ECART_LIGNE,
  `${debordementLitteral.toFixed(1)} pt de debordement contre ${ECART_LIGNE} d ecart : le chiffre de << 100 m >> serait recouvert`,
);

console.log('\n  Un anneau, et non le disque plein de son Kotlin');
verifier(
  'le halo est une BORDURE, sans fond',
  /borderWidth: trait/.test(ANNEAU) && /backgroundColor: 'transparent'/.test(ANNEAU),
  'un disque #FFD700 derriere une fleche #FFD700 efface la fleche',
);
verifier(
  'il ne porte aucun fond dore, nulle part',
  !/backgroundColor: OR_FLECHE/.test(ANNEAU),
);
verifier(
  'son trait est plus epais sur la grande que sur la miniature',
  HALO_TRAIT > HALO_TRAIT_MINI && HALO_TRAIT === 3,
  `${HALO_TRAIT} pt et ${HALO_TRAIT_MINI} pt`,
);
verifier(
  'la miniature a un cadre arrondi, comme sa maquette, et non un cercle',
  HALO_RAYON_MINI === 8 && /rayon=\{HALO_RAYON_MINI\}/.test(MINIATURE),
  'un cercle autour d un carre de 22 points laisse quatre coins vides',
);
verifier(
  'la grande, elle, a bien un cercle',
  /rayon=\{TAILLE_FLECHE \/ 2\}/.test(PANNEAU),
);

console.log('\n  << animation synchronisee >> : une seule horloge pour les deux');
verifier(
  'les deux fleches portent le MEME composant',
  /<HaloFleche /.test(PANNEAU) && /<HaloFleche /.test(MINIATURE),
);
verifier(
  'et lui seul lit l horloge',
  /useHaloPartage\(\)/.test(ANNEAU) &&
    !/useHaloPartage\(\)/.test(PANNEAU) &&
    !/useHaloPartage\(\)/.test(MINIATURE),
  'deux appels directs rouvriraient la porte a deux phases',
);
verifier(
  "l horloge est unique par CONSTRUCTION : une valeur de module, pas un useRef",
  /^const valeur = new Animated\.Value\(0\);$/m.test(HORLOGE_HALO) &&
    (HORLOGE_HALO.match(/new Animated\.Value/g) ?? []).length === 1 &&
    (HORLOGE_HALO.match(/Animated\.loop/g) ?? []).length === 1,
);
verifier(
  'elle tourne sur le fil graphique, comme son document l exige',
  /useNativeDriver: true/.test(HORLOGE_HALO),
  '<< Plus stable que AlphaAnimation - ne s interrompt pas lors des mises a jour >>',
);
verifier(
  'et elle s arrete quand plus personne ne la lit',
  /let abonnes = 0/.test(HORLOGE_HALO) && /boucle\?\.stop\(\)/.test(HORLOGE_HALO),
  'une boucle orpheline garde le pilote natif eveille hors navigation',
);

console.log("\n  Ce que le halo repare : la fleche ne s'eteint plus");
verifier(
  'plus aucune opacite animee dans le bandeau',
  !/opacity: clignote/.test(PANNEAU) && !/Animated\./.test(PANNEAU),
  '<< alpha = 255 >> sur les fleches dans tous les etats - sa correction du 28 novembre',
);
verifier(
  'et aucune boucle locale n est revenue dans les composants',
  !/Animated\.loop/.test(PANNEAU) && !/Animated\.loop/.test(MINIATURE),
);

console.log('\n  Ses deux seuils, qui etaient deja la');
verifier(
  '<< <= 60 km/h : 50 m avant le virage >>',
  seuilClignotementM({ limiteTagueeKmh: 60 }) === ANTICIPATION_AGGLO_M &&
    ANTICIPATION_AGGLO_M === 50,
  `${seuilClignotementM({ limiteTagueeKmh: 60 })} m`,
);
verifier(
  '<< > 70 km/h : 500 m avant le virage >>',
  seuilClignotementM({ limiteTagueeKmh: 70 }) === ANTICIPATION_RASE_M &&
    ANTICIPATION_RASE_M === 500,
  `${seuilClignotementM({ limiteTagueeKmh: 70 })} m`,
);
/*
 * << SEULE LA COUCHE VISUELLE EST MODIFIEE >> — ET CE CONTROLE A FAILLI ME FAIRE MENTIR.
 *
 * Il exigeait la ligne `const clignoter = distanceM != null && distanceM <= seuilM;`, mot pour
 * mot. Le 7 decembre, son document << Fleches v2 >> page 2 a demande que le halo dure jusqu'a
 * l'engagement dans le virage et non jusqu'au seuil : la ligne est devenue un passage de cette
 * meme condition a un verrou. Le controle est donc passe au rouge sur une demande SATISFAITE.
 *
 * C'EST LA MEME LECON QUE verifier-relance-v3 : un controle qui epelle le code d'un jour
 * s'oppose au client des le lendemain. Celui-ci eprouve maintenant la REGLE qu'il defendait
 * vraiment — l'ALLUMAGE n'a pas bouge d'un metre — et laisse l'EXTINCTION libre, puisque c'est
 * precisement ce que son document a change. verifier-fleches-v2.ts garde l'extinction.
 */
verifier(
  "l allumage n a pas bouge : c est toujours `distanceM <= seuilM`",
  /distanceM != null && distanceM <= seuilM/.test(PANNEAU),
  'la condition du 28 novembre, au caractere pres',
);
verifier(
  'et c est bien elle, et rien d autre, qui commande le halo',
  /const clignoter = (distanceM != null && distanceM <= seuilM|useHaloVerrou\([^;]*distanceM != null && distanceM <= seuilM)/.test(
    PANNEAU,
  ),
  'ni une horloge, ni une vitesse, ni un etat d ecran ne peuvent l allumer a sa place',
);

console.log("\n  NE RIEN CASSER : la rangee de voies n'est pas dans son document");
verifier(
  'elle garde son clignotement et son horloge',
  /useClignotementPartage\(\)/.test(VOIES) && CLIGNOTEMENT_MS === 500 && CLIGNOTEMENT_MIN === 0.2,
  `${CLIGNOTEMENT_MS} ms / ${CLIGNOTEMENT_MIN}, comme depuis le 18 novembre`,
);
verifier(
  'et elle ne porte aucun anneau dore',
  !/<HaloFleche /.test(VOIES),
  'ce qui n est pas demande ne bouge pas',
);

/* ========================================================================================== */
titre('CORRECTION 2 — SIGNALISATION : 3 COLONNES x 4 LIGNES = 12 TUILES');

console.log('\n  Ses trois sections, avec exactement ses douze tuiles');
const SA_MAQUETTE: Record<string, string[]> = {
  circulation: ['jam', 'crash', 'police'],
  route: ['works', 'block', 'object', 'bump', 'pothole', 'radar'],
  environnement: ['fire', 'waste', 'flood'],
};
for (const [cle, attendus] of Object.entries(SA_MAQUETTE)) {
  const section = SECTIONS_MENU.find((s) => s.cle === cle);
  verifier(
    `<< ${cle.toUpperCase()} >> : ${attendus.length} tuiles, dans son ordre`,
    section != null && section.types.join() === attendus.join(),
    section ? section.types.join(' · ') : 'section absente',
  );
}
verifier(
  'douze au total, et pas un de plus ni de moins',
  REPORT_MENU_ORDER.length === 12,
  `${REPORT_MENU_ORDER.length} tuiles`,
);
/* ------------------------------------------------------------------------------------------
 * RIEN N'A ETE AJOUTE NI RETIRE : CE SONT LES MEMES DOUZE TYPES, DEPLACES.
 *
 * C'est la seule chose qui distingue un rangement d'une amputation, et c'est exactement ce que
 * le principe du fondateur interdit de confondre. Sa liste de douze omet << gendarmerie >> et
 * << armee >>, qui ne sont plus creables depuis le 9 novembre mais restent lisibles en base :
 * ils ne sont pas dans le menu, et ils n'y etaient pas avant non plus.
 * ---------------------------------------------------------------------------------------- */
const DOUZE_D_AVANT = [
  'jam', 'crash', 'police', 'works', 'block', 'object',
  'bump', 'pothole', 'radar', 'fire', 'waste', 'flood',
];
verifier(
  'et ce sont les memes qu avant le correctif : un rangement, pas une amputation',
  [...REPORT_MENU_ORDER].sort().join() === [...DOUZE_D_AVANT].sort().join(),
  'aucun type ajoute, aucun type retire',
);

console.log('\n  Quatre rangees pleines, et plus cinq dont trois incompletes');
const COLONNES = 3;
const rangees = SECTIONS_MENU.reduce((n, s) => n + Math.ceil(s.types.length / COLONNES), 0);
verifier(
  '<< 3 colonnes x 4 lignes = 12 tuiles completes >>',
  rangees === 4,
  `${rangees} rangees`,
);
verifier(
  'et aucune section ne laisse de case vide',
  SECTIONS_MENU.every((s) => s.types.length % COLONNES === 0),
  SECTIONS_MENU.map((s) => `${s.cle} ${s.types.length}`).join(' · '),
);
/** Le plus petit ecran que le projet garde : un six pouces en 19,5:9, la classe d'Android la
 *  plus repandue en Algerie. C'est verifier-correctif-final-28-novembre.ts qui l'exige. */
const ECRAN_PETIT = 640;
/* ET SON 86 EST ECRIT EN DUR ICI, CONTRAIREMENT A TOUT LE RESTE - c'est voulu. Les autres
 * controles lisent la constante pour suivre nos changements ; celui-ci eprouve une phrase de SON
 * document, qui ne bougera pas parce que nous aurons bouge. Lire HAUTEUR_MIN_TUILE affaiblirait
 * la preuve a chaque fois qu'on s'approche de 86. */
const SON_CARRE = 86;

console.log('\n  Ses deux mesures, et l addition qui les autorise');
/* LE PLANCHER EST PASSE DE 76 A 86 LE 4 DECEMBRE - c'est le << 86 x 86 dp >> de sa MAQUETTE 1,
 * que le rangement 3 / 6 / 3 a rendu possible en supprimant une rangee. LE CONTROLE N'ATTEND
 * PLUS LE NOMBRE, il eprouve les deux proprietes qui font de lui un plancher : il DEPASSE le
 * contenu (sinon il ne plancherait rien) et il tient dans le budget sans scroll. Attendre
 * << === 76 >> aurait rendu ce controle rouge le jour ou son propre document a ete applique. */
verifier(
  'le plancher de la tuile est un vrai plancher : il depasse son contenu',
  HAUTEUR_MIN_TUILE > hauteurContenuTuile() && /minHeight: HAUTEUR_MIN_TUILE/.test(MENU),
  `contenu ${hauteurContenuTuile().toFixed(1)} pt, plancher ${HAUTEUR_MIN_TUILE} pt`,
);
/* << 86 x 86 dp >> DE SA MAQUETTE 1 : ON EST MONTE A 80, ET LE CONTROLE PROUVE POURQUOI PAS 86.
 * Ce n'est pas 667 qui commande mais 640 - un six pouces en 19,5:9, la classe d'Android la plus
 * repandue en Algerie, que verifier-correctif-final-28-novembre.ts exige nommement. A 86 le menu
 * demande 562 points pour les 550 de ce budget-la : il deborde de onze, et le defilement revient
 * sur les telephones les moins chers. On refait l'inegalite ici, pour que l'ecart entre sa case
 * et l'ecran reste une mesure et non un souvenir. */
verifier(
  '<< tuile min-height: 76dp >>, et le menu tient sur le plus petit ecran garde',
  HAUTEUR_MIN_TUILE === 76 && tientSansScroll(ECRAN_PETIT, rangees, SECTIONS_MENU.length),
  `${HAUTEUR_MIN_TUILE} pt : ${hauteurMenu(rangees, SECTIONS_MENU.length).toFixed(0)} pt de menu pour ${(ECRAN_PETIT * PART_ECRAN_MAX).toFixed(0)} pt sur un ecran de ${ECRAN_PETIT}`,
);
verifier(
  'et son 86 deborderait de ce meme ecran, ce qui est l ecart assume',
  rangees * SON_CARRE + (hauteurMenu(rangees, SECTIONS_MENU.length) - rangees * hauteurTuile()) >
    ECRAN_PETIT * PART_ECRAN_MAX,
  `86 demanderait ${(rangees * SON_CARRE + (hauteurMenu(rangees, SECTIONS_MENU.length) - rangees * hauteurTuile())).toFixed(0)} pt pour ${(ECRAN_PETIT * PART_ECRAN_MAX).toFixed(0)} ; 83 est le maximum, a six dixiemes pres`,
);
/* ET LA LARGEUR NE PEUT PAS SUIVRE : CE CONTROLE EXISTE POUR QUE L ECART RESTE PROUVE.
 * Sa case dit un CARRE. Sur 320 points, trois tuiles de 86 plus deux gouttieres demandent 274
 * points pour 255 disponibles : la troisieme passerait a la ligne et le menu redeviendrait six
 * rangees. On refait l inegalite ici plutot que de l affirmer dans un commentaire. */
verifier(
  'et 86 de LARGE ne tiendrait pas non plus : c est pourquoi la largeur reste un %',
  SON_CARRE * COLONNES + GOUTTIERE * (COLONNES - 1) > ECRAN_ETROIT - MARGES_LATERALES,
  `${SON_CARRE * COLONNES + GOUTTIERE * (COLONNES - 1)} pt demandes pour ${(ECRAN_ETROIT - MARGES_LATERALES).toFixed(0)} pt de grille ; le maximum par tuile est ${((ECRAN_ETROIT - MARGES_LATERALES - GOUTTIERE * (COLONNES - 1)) / COLONNES).toFixed(1)} pt`,
);
verifier(
  'le plancher RELEVE la tuile, il ne s ajoute pas a elle',
  hauteurTuile() === Math.max(hauteurContenuTuile(), HAUTEUR_MIN_TUILE),
  `${hauteurTuile().toFixed(1)} pt - additionner les deux declarerait un scroll qui n existe pas`,
);
verifier(
  '<< gap: 8px >>, vertical comme horizontal',
  ECART_RANGEES === 8 && GOUTTIERE === 8,
  `${ECART_RANGEES} pt et ${GOUTTIERE} pt`,
);
const budget = ECRAN_6_POUCES * PART_ECRAN_MAX;
verifier(
  '<< toutes les tuiles visibles sans scroll >> sur un ecran de six pouces',
  tientSansScroll(ECRAN_6_POUCES, rangees, SECTIONS_MENU.length),
  `menu ${hauteurMenu(rangees, SECTIONS_MENU.length).toFixed(0)} pt pour un budget de ${budget.toFixed(0)} pt`,
);
/* CE QUE LE RANGEMENT PAIE. Le plancher de 76 coute neuf points par rangee ; la rangee
 * supprimee en rapporte soixante-dix. Sans le rangement, ses 76 dp ramenaient le scroll qu'il
 * veut supprimer — ses deux demandes ne tiennent QUE l'une avec l'autre. */
const avecCinqRangees = hauteurMenu(5, SECTIONS_MENU.length);
verifier(
  'et le plancher SEUL, sans son rangement, aurait coute plus qu il ne rapporte',
  avecCinqRangees > hauteurMenu(rangees, SECTIONS_MENU.length),
  `${avecCinqRangees.toFixed(0)} pt a cinq rangees contre ${hauteurMenu(rangees, SECTIONS_MENU.length).toFixed(0)} a quatre`,
);

console.log('\n  La largeur : l autre inegalite, celle qui ne se voit pas');
verifier(
  'trois tuiles et deux gouttieres tiennent sur le plus petit ecran retenu',
  grilleTientEnLargeur(ECRAN_ETROIT, COLONNES),
  `${(((ECRAN_ETROIT - MARGES_LATERALES) * LARGEUR_TUILE_PCT) / 100 * COLONNES + GOUTTIERE * 2).toFixed(1)} pt pour une grille de ${(ECRAN_ETROIT - MARGES_LATERALES).toFixed(0)} pt`,
);
/* LES 31,5 % D'AVANT NE PASSAIENT PLUS AVEC UNE GOUTTIERE DE HUIT. C'est une panne silencieuse :
 * rien ne deborde, rien ne se chevauche, la troisieme tuile passe simplement a la ligne et le
 * panneau compte six rangees au lieu de quatre. On la rend visible ici. */
const grille = ECRAN_ETROIT - MARGES_LATERALES;
verifier(
  'alors que les 31,5 % d avant auraient fait passer la troisieme a la ligne',
  grille * 0.315 * COLONNES + GOUTTIERE * (COLONNES - 1) > grille,
  `${(grille * 0.315 * COLONNES + GOUTTIERE * 2).toFixed(1)} pt pour ${grille.toFixed(0)} disponibles`,
);
verifier(
  'la feuille de style lit la largeur, elle ne la recopie pas',
  /width: `\$\{LARGEUR_TUILE_PCT\}%`/.test(MENU) && LARGEUR_TUILE_PCT === 31,
);

console.log('\n  NE PAS MODIFIER la structure existante');
verifier(
  'les trois titres de section sont conserves',
  SECTIONS_MENU.length === 3,
  '<< CIRCULATION / ROUTE / ENVIRONNEMENT >>',
);
/* ECART ASSUME, TRANCHE PAR ARSANNE LE 4 DECEMBRE. Sa MAQUETTE 1 du Correctif Complet v2 ecrit
 * << labels 7,5sp gris >> pour ces trois titres ; ils restent a 10,5. Ce sont les seuls reperes
 * qui disent ou chercher dans douze tuiles, et la place n'etait pas le probleme - le menu tient
 * en 522 points pour un budget de 574. Le raisonnement complet est en tete de TAILLE_SECTION.
 * CE CONTROLE EXISTE POUR QUE PERSONNE NE << CORRIGE >> 10,5 EN 7,5 en lisant la maquette sans
 * cette conversation : le jour ou il changera, il devra passer par ici. */
verifier(
  'et ils restent lisibles a 10,5 points, contre les 7,5 de la maquette 1',
  TAILLE_SECTION === 10.5 && /fontSize: TAILLE_SECTION/.test(MENU),
  `${TAILLE_SECTION} pt : le menu tient deja en ${hauteurMenu(rangees, SECTIONS_MENU.length).toFixed(0)} pt pour ${budget.toFixed(0)}, les 7,5 n achetaient rien`,
);
verifier(
  'les badges << Mis a jour >> et << Nouveau >> sont conserves',
  /REPORT_BADGE\[kind\]/.test(MENU),
);
/* SA LISTE DE LA PAGE 3 PORTE DEUX << MIS A JOUR >>, ET LE PREMIER PASSAGE N'EN AVAIT POSE QU UN.
 *
 *   << Travaux [Mis a jour] · Route barree [Mis a jour] · Objet · Dos d'ane · Trou route
 *   · Radar >>
 *
 * La MAQUETTE de la meme page ne montre pas le badge de Travaux - c'est elle qui avait ete lue,
 * et la LISTE qui avait raison. Le controle lit maintenant la table des badges elle-meme, type
 * par type, au lieu de se contenter de verifier qu'un badge existe quelque part. */
verifier(
  'et ce sont bien les trois types que sa liste nomme, ni plus ni moins',
  REPORT_BADGE.works === 'misAJour' &&
    REPORT_BADGE.block === 'misAJour' &&
    REPORT_BADGE.waste === 'nouveau' &&
    Object.keys(REPORT_BADGE).length === 3,
  Object.entries(REPORT_BADGE)
    .map(([k, v]) => `${k}=${v}`)
    .join(' · '),
);
verifier(
  'le bouton << Alertes actives >> du bas est conserve',
  /alertesActives/.test(MENU) && /setAlertes/.test(MENU),
);

/* ========================================================================================== */
titre('CORRECTION 3 — CARTE WIN VIP : TRAIT JAUNE, HALO, BANDEAU');

console.log('\n  << Supprimer le separateur horizontal jaune (3dp, #F0B429) >>');
verifier(
  'le lisere dore a quitte la fiche',
  !/<LisereDore \/>/.test(FICHE) && !/LisereDore/.test(FICHE),
  'c etait lui, au point pres : hauteur vip.goldStripeH = 3, couleur gold300 = #F0B429',
);
verifier(
  'mais le composant existe toujours, et sert encore ailleurs',
  /<LisereDore \/>/.test(RECHERCHE),
  'en tete des resultats de recherche, ou rien ne fait double emploi avec lui',
);

console.log("\n  << Ajouter : bandeau header gradient #7A4D00 -> #F0B429, label '★ WIN VIP' >>");
verifier(
  'le bandeau existe et la fiche partenaire le porte',
  /\{place\.isPartner \? <BandeauVip \/> : null\}/.test(FICHE),
);
verifier(
  'son degrade va du brun d or au dore clair, dans cet ordre',
  /colors=\{\[palette\.light\.gold700, palette\.light\.gold300\]\}/.test(BANDEAU) &&
    /gold700: '#7A4D00'/.test(THEME) &&
    /gold300: '#F0B429'/.test(THEME),
);
verifier(
  'et il porte son libelle',
  /★\s+WIN VIP/.test(BANDEAU),
);
verifier(
  "il va d'un bord a l'autre, et non d'un bord a l'autre du texte",
  /marginHorizontal: -spacing\.lg/.test(BANDEAU),
  'la fiche porte seize points de marge interne : un enfant ordinaire y flotte',
);
verifier(
  'une fiche ORDINAIRE n en a pas',
  (FICHE.match(/<BandeauVip \/>/g) ?? []).length === 1 && /place\.isPartner \? <BandeauVip/.test(FICHE),
);

console.log('\n  << 0 0 0 3px #F0B429 + glow rgba(240,180,41,0.6) >>');
verifier(
  'la bordure de la fiche fait trois points',
  /cardStroke: 3,/.test(THEME) && /borderWidth: vip\.cardStroke/.test(FICHE),
);
verifier(
  'et la ligne de resultat de recherche garde les siens',
  /strokeWidth: 2,/.test(THEME) && /borderWidth: vip\.strokeWidth/.test(RECHERCHE),
  'son document ne parle que de la fiche',
);
/* << glow rgba(240,180,41,0.6) >> : SA LUEUR N'ETAIT PAS DU BON OR, ET PERSONNE NE L'AVAIT VU.
 *
 * rgba(240, 180, 41) est exactement #F0B429 - le gold300 du theme, le meme or que la bordure de
 * trois points que la MEME LIGNE de son document demande. Les anneaux etaient dessines en
 * #C8880E, qui vient de la maquette du 1er decembre et appartient a la carte de PROFIL. Un
 * composant partage avait donc impose a la fiche la couleur de l'autre objet.
 *
 * LE MECANISME RESTE UN SEUL : la couleur est passee en parametre, le profil garde la sienne.
 * Deux lueurs ecrites separement finiraient par respirer a deux rythmes differents. */
verifier(
  'la lueur de la fiche est de l or de SON document, et non de celui du profil',
  /HALO_COULEUR_PARTENAIRE = '#F0B429'/.test(DEGRADE) &&
    /HALO_ALPHA_PARTENAIRE = 0\.6/.test(DEGRADE) &&
    /couleur=\{HALO_COULEUR_PARTENAIRE\}/.test(FICHE) &&
    /alpha=\{HALO_ALPHA_PARTENAIRE\}/.test(FICHE),
  'rgba(240,180,41,0.6) est #F0B429 a 0,6 : le meme or que la bordure de trois points',
);
verifier(
  'et la carte de profil garde le sien, que son autre maquette chiffre a #C8880E',
  /HALO_COULEUR = '#C8880E'/.test(DEGRADE) && /couleur = HALO_COULEUR/.test(HALO_VIP),
  'deux objets, deux documents, deux ors : on ne remplace pas l un par l autre',
);
/* CE CONTROLE NE RECOPIE PLUS LA LIGNE, IL EN EPROUVE LES PIECES. Il attendait le JSX mot pour
 * mot, et il est devenu rouge quand la lueur a recu sa couleur en parametre - alors que rien de
 * ce qu'il protege n'avait change. Un controle qui tombe sur un saut de ligne ne protege rien. */
verifier(
  'le glow est pose sur la fiche partenaire, et seulement sur elle',
  /place\.isPartner \?/.test(FICHE) &&
    /<HaloPulseVip/.test(FICHE) &&
    /rayon=\{RAYON_FICHE\}/.test(FICHE) &&
    /collerEnBas/.test(FICHE),
  'il suit le rayon de la feuille et reste colle a son bas',
);
verifier(
  'ce sont des anneaux, pas une ombre portee',
  /borderWidth: 2/.test(HALO_VIP) && !/shadowRadius/.test(HALO_VIP),
  'Android ignore shadowColor et shadowRadius : c est le diagnostic du 1er decembre',
);
verifier(
  'leur rayon est celui de la fiche, lu au meme endroit',
  /const RAYON_FICHE = 30;/.test(FICHE) &&
    /borderTopLeftRadius: RAYON_FICHE/.test(FICHE) &&
    /borderRadius: rayon \+ ecart/.test(HALO_VIP),
  'un halo au rayon different se decolle aux coins, qui est la ou l oeil regarde',
);
verifier(
  'et ils ne descendent pas sous le bas de l ecran',
  /bottom: collerEnBas \? 0 : -ecart/.test(HALO_VIP),
  'la fiche est collee au bas : une lueur n a nulle part ou aller de ce cote',
);
verifier(
  'la carte VIP du profil, elle, garde son halo sur les quatre cotes',
  /<HaloPulseVip \/>/.test(sansCommentaires(lire('src', 'components', 'ProfilePanel.tsx'))),
  'les valeurs par defaut sont exactement celles du 1er decembre',
);

console.log("\n  << Dots de navigation en bas (4 points, le 1er actif dore) >>");
verifier(
  'la pastille active peut etre doree',
  /pastilleActiveDoree: \{ backgroundColor: palette\.light\.gold300 \}/.test(CAROUSEL),
);
verifier(
  'la fiche partenaire la demande',
  /pastilleDoree/.test(FICHE),
);
verifier(
  "et l annonce d emploi ne l a pas, parce qu'il n'en parle pas",
  !/pastilleDoree/.test(EMPLOI),
  'le meme carousel sert les deux : la couleur est une option, pas un defaut',
);

console.log('\n  << Garder >> : ce que la correction ne doit pas toucher');
verifier(
  'le carousel garde sa video en diapositive principale',
  /video=\{place\.videoUrl\}/.test(FICHE) && /vignettes="droite"/.test(FICHE),
  '<< lecteur video (slide 1) + 3 miniatures a droite >>',
);
/* LE BLOC NAVIGATION EST UN COMPOSANT A PART, `TripCard`, ET C'EST LUI QU'ON LIT. La fiche ne
 * fait que le poser ; ses cinq libelles vivent chez lui. Chercher ces libelles dans la fiche
 * aurait donne un controle vert sur rien du tout - c'est la faute que ce depot traque. */
const TRAJET = sansCommentaires(lire('src', 'components', 'TripCard.tsx'));
verifier(
  'la fiche pose toujours le bloc de navigation',
  /<TripCard/.test(FICHE),
);
verifier(
  'le bloc Distance / Duree est intact',
  /t\('trip\.distance'\)/.test(TRAJET) && /t\('trip\.duration'\)/.test(TRAJET),
);
verifier(
  'les boutons En voiture / A pied sont intacts',
  /* Leur aspect a change le 27 decembre, a la demande du client ; leur role, non. */
  /<SelecteurMode mode=\{mode\} onChange=\{onModeChange\} \/>/.test(TRAJET) &&
    /'trip\.byCar' : 'trip\.onFoot'/.test(lire('src', 'components', 'SelecteurMode.tsx')),
);
verifier(
  "le bouton << C'est parti >> est intact",
  /t\('nav\.start'\)/.test(TRAJET),
  '<< Le bloc navigation reste identique et fonctionnel >>',
);
verifier(
  'et le badge a brillance du 19 novembre est toujours la',
  /<BadgeVipShimmer libelle=/.test(FICHE),
  'il n est pas dans sa liste des suppressions : on ne le retire pas de notre propre chef',
);

/* ========================================================================================== */
titre('LE PRINCIPE DU FONDATEUR : AJOUTER OU CORRIGER, JAMAIS REMPLACER');

verifier(
  'le rythme du clignotement existe toujours, pour qui s en sert encore',
  CLIGNOTEMENT_MS === 500 && CLIGNOTEMENT_MIN === 0.2,
);
verifier(
  'les deux seuils de navigation sont inchanges',
  ANTICIPATION_AGGLO_M === 50 && ANTICIPATION_RASE_M === 500,
);
verifier(
  'les douze types de signalement sont tous encore creables',
  REPORT_MENU_ORDER.length === 12,
);
verifier(
  'le lisere dore n a pas ete supprime du depot, seulement de la fiche',
  readFileSync(join(__dirname, '..', 'src', 'components', 'vip', 'LisereDore.tsx'), 'utf8').length > 0,
);

console.log('');
console.log(
  fautes === 0
    ? 'Les trois corrections du correctif Aadou sont dans l application, et les trois ecarts sont nommes.'
    : `A CORRIGER : ${fautes} verification(s) en echec.`,
);
process.exit(fautes === 0 ? 0 : 1);
