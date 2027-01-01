/**
 * Eprouve le CORRECTIF JOUR du 11 novembre — les neuf valeurs chiffrees de Monsieur Mansour.
 *
 * POURQUOI CE SCRIPT. Ce document ne demande presque aucune logique nouvelle : il demande des
 * NOMBRES. Trois opacites, une duree, une marge, un seuil de disparition, un degrade. Ce sont
 * exactement les choses qu'un correctif ulterieur ecrase sans y penser — on deplace un bloc, on
 * reprend une ancienne valeur dans un commentaire, et personne ne s'en apercoit parce que rien
 * ne casse. Il n'y a pas d'erreur a l'execution quand un halo brille 30 % trop fort.
 *
 * Chaque controle porte donc sur une valeur que le document ECRIT, et cite sa correction.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-correctif-jour.ts
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { REPORT_KINDS } from '../src/shared';
import { CATEGORIE, COULEUR_CATEGORIE, SIGNALISATION } from '../src/map/signalisation';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  — ${detail}` : ''}`);
  if (!ok) fautes++;
}

const lire = (chemin: string) => readFileSync(resolve(chemin), 'utf8');

const fleche = lire('apps/mobile/src/components/NavArrow.tsx');
const flecheImage = lire('apps/mobile/scripts/make-nav-arrow.py');
/* La carte d'alerte a ete retiree le 16 novembre : c'est le bandeau qui previent seul. */
const bandeau = lire('apps/mobile/src/components/BandeauInfoSignalement.tsx');
const panneau = lire('apps/mobile/src/components/NavDestinationPicker.tsx');
const session = lire('apps/mobile/src/navigation/useNavigationSession.ts');
const pastille = lire('apps/mobile/src/components/RecalcToast.tsx');
/* La regle de duree a quitte le composant : elle est eprouvee a part. */
const regle = lire('apps/mobile/src/components/pastilleRecalcul.ts');
const ecran = lire('apps/mobile/app/index.tsx');
/**
 * L'ECRAN SANS SES COMMENTAIRES.
 *
 * Un correctif qui retire une regle EXPLIQUE ce qu'il a retire, sinon la regle revient six
 * mois plus tard. L'ecran cite donc nommement la constante et le filtre d'effacement que le
 * point 3 du 24 novembre a supprimes — et un controle qui cherche leur nom dans le fichier
 * entier trouve la citation et conclut que rien n'a change. Ce qu'on eprouve est ce qui
 * S'EXECUTE.
 */
const codeEcran = ecran.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
const voies = lire('apps/mobile/src/components/LaneGuidance.tsx');
const menu = lire('apps/mobile/src/components/ReportMenu.tsx');

/* ------------------------------------------------------------------ */
console.log("\nC1 — LE HALO PERD 30 % D INTENSITE, ET RIEN D AUTRE");

/**
 * Le document le repete trois fois : la TAILLE et l'ANIMATION ne changent pas. La facon evidente
 * de << reduire un halo >> serait de le retrecir, et ce n'est pas ce qui est demande.
 */
for (const [nom, avant, apres] of [
  ['ring1', '0.45', '0.32'],
  ['ring2', '0.28', '0.20'],
  ['ring3', '0.15', '0.11'],
] as [string, string, string][]) {
  verifier(
    `${nom} : ${avant} → ${apres}`,
    fleche.includes(`opacite: ${apres}`) && !fleche.includes(`opacite: ${avant}`),
    `${avant} × 0,70`,
  );
}
verifier(
  'les rayons sont INCHANGES',
  fleche.includes('rayon: 56') && fleche.includes('rayon: 40') && fleche.includes('rayon: 26'),
  'le document interdit de toucher a la taille',
);
verifier(
  "l'animation est INCHANGEE",
  fleche.includes('PULSE_MS = 1_200') && fleche.includes('PULSE_MIN = 0.15'),
  '1200 ms, aller-retour, sans fin',
);
verifier(
  "la fleche-image porte les memes trois opacites",
  /\(56, \(255, 220, 100\), 0\.11\)/.test(flecheImage) &&
    /\(40, \(212, 160, 23\), 0\.20\)/.test(flecheImage) &&
    /\(26, \(212, 160, 23\), 0\.32\)/.test(flecheImage),
  'les deux fleches ne s affichent jamais ensemble, mais ce doit etre la meme',
);

/* ------------------------------------------------------------------ */
console.log('\nC9 — LA FLECHE OPTION D');

verifier(
  'degrade blanc → jaune → or',
  /#FFFFFF/.test(fleche) && /#FFE566/.test(fleche) && /#D4A017/.test(fleche),
);
verifier(
  "l'ordre des arrets : blanc a la pointe, or a la base",
  /decalage: '0%', couleur: '#FFFFFF'[\s\S]{0,120}decalage: '100%', couleur: '#D4A017'/.test(fleche),
  "c'est la clarte, et non la forme, qui designe la direction",
);
verifier(
  'contour blanc',
  /CONTOUR_FLECHE = '#FFFFFF'/.test(fleche),
  'le vert fonce d avant disparaissait sur un parc',
);
verifier(
  'point GPS rouge #E53935',
  /POINT_GPS = '#E53935'/.test(fleche),
  'la fleche dit le cap ; le point dit la position exacte',
);
verifier(
  'la fleche-image porte le meme degrade',
  /\(0\.00, \(255, 255, 255\)\)/.test(flecheImage) && /\(1\.00, \(212, 160, 23\)\)/.test(flecheImage),
);

/* ------------------------------------------------------------------ */
console.log('\nC2 — LA BARRE DE RECHERCHE EN HAUT DU PANNEAU');

/**
 * ON COMPARE DES POSITIONS DANS LE FICHIER, et c'est la seule facon de verifier un ORDRE
 * d'affichage sans faire tourner l'application. La barre doit venir AVANT la grille des
 * categories, qui vient avant les resultats.
 */
const posBarre = panneau.indexOf('<SearchBar');
const posGrille = panneau.indexOf('styles.grid');
const posResultats = panneau.indexOf('<SearchResults');
verifier(
  'la barre est AVANT la grille des categories',
  posBarre > 0 && posGrille > 0 && posBarre < posGrille,
  'elle etait en bas du panneau : hors ecran sur un telephone court',
);
verifier(
  'la grille reste avant les resultats',
  posGrille < posResultats,
  "l'ordre du reste du panneau ne bouge pas",
);
/* LE GESTE A CHANGE LE 22 NOVEMBRE (point 8) : un appui simple remplace l'appui maintenu.
 * CE QUE CE CONTROLE SURVEILLE N'A PAS CHANGE POUR AUTANT — c'est toujours que le micro de la
 * carte de navigation soit BRANCHE, et branche sur la MEME dictee que celui de l'accueil. Ses
 * deux rappels etaient vides le 18 novembre : un bouton qui ne faisait rien. Seul le nom du
 * rappel est different, parce qu'il n'y en a plus qu'un. */
verifier(
  'le micro est branche sur la dictee de la carte',
  /onMicPress={onMicPress}/.test(panneau),
  'ses rappels etaient vides le 18 novembre : un bouton qui ne faisait rien',
);
verifier(
  "l'ecran lui passe le meme rappel que le micro de la carte",
  /listening={voice\.listening}[\s\S]{0,160}onMicPress={voice\.appuyer}/.test(ecran),
  '« reutiliser exactement le meme code »',
);

/* ------------------------------------------------------------------ */
console.log('\nC3 — LE RECALCUL PROACTIF EST SILENCIEUX');

verifier(
  'le recalcul de blocage ne parle plus',
  !/speakGuidance\(phraseRouteBloquee/.test(session),
  '« pas de banniere, pas de popup, pas de son »',
);
verifier(
  'il demande explicitement le mode silencieux',
  /demanderRecalcul\('BLOCAGE_CONFIRME', from, \{ allure: 'muet' \}\)/.test(session) &&
    /if \(allure === 'visible'\) \{\s*speakGuidance\([\s\S]{0,260}\} else if \(allure === 'discret'\) \{\s*speakGuidance\(/.test(session),
);
verifier(
  "il ne touche pas a l'etat qui affiche la pastille",
  /if \(!silencieux\) \{\s*setRecalculating\(true\);/.test(session),
  'sinon le bandeau clignoterait sans explication',
);

console.log('\nC4 — LA PASTILLE DE RECALCUL RESTE 2 SECONDES');

/* CE CONTROLE A ETE REECRIT LE 14 NOVEMBRE, ET LA RAISON MERITE D'ETRE LUE.
 *
 * Il verifiait la presence d'une ligne precise : `if (!visible && !prolonge) return null;`.
 * Cette ligne etait bien la, et le controle est reste VERT pendant trois versions — pendant
 * lesquelles la pastille restait affichee pour toujours des que le calcul durait moins de deux
 * secondes, c'est-a-dire dans le cas le plus courant. Il constatait qu'une ligne existait ; il
 * ne pouvait rien dire de ce qu'elle PRODUIT au fil du temps.
 *
 * La regle vit maintenant dans un module isole de React Native (src/components/pastilleRecalcul
 * .ts), et scripts/verifier-pastille-recalcul.ts REJOUE de vraies chronologies dessus — dont
 * celle qui a casse, et l'ancienne logique remise expres pour verifier que le controle mord.
 *
 * Il ne reste donc ici que les deux choses qu'on peut honnetement constater d'ici : la valeur
 * du document, et le fait que le composant s'appuie bien sur ce module eprouve plutot que de
 * refaire son minutage dans son coin. */
verifier(
  'la duree minimale est de 2000 ms',
  /DUREE_MINIMALE_MS = 2_000/.test(regle),
  '« 2 secondes · ne pas modifier sans validation »',
);
verifier(
  'la pastille suit la regle eprouvee, et ne reinvente pas son minutage',
  /from '\.\/pastilleRecalcul'/.test(pastille) && !/setProlonge/.test(pastille),
  'voir scripts/verifier-pastille-recalcul.ts, qui rejoue le temps au lieu de relire le code',
);

/* ------------------------------------------------------------------ */
console.log("\nC5 — L AVERTISSEMENT TIENT SUR UNE LIGNE, ET ON PEUT LE COUPER");

/* CE QUE CE CONTROLE SURVEILLAIT AVANT. La carte d'alerte avait une croix de fermeture qui
 * touchait le texte ; C5 verifiait sa marge et sa taille. Cette carte n'existe plus : arsanne
 * l'a essayee au volant le 16 novembre et l'a refusee — un bloc haut comme un tiers
 * d'ecran pour dire ce que la barre d'info disait deja sur une ligne.
 *
 * LE CONTROLE PORTE DONC SUR CE QUI RESTE, et sur ce qui pourrait se reperdre : que la carte
 * ne revienne pas, que la barre reste seule, et que son interrupteur coupe les alertes A LA
 * RACINE plutot que de masquer l'affichage en laissant parler la voix.
 */
verifier(
  "la carte d'alerte a bien disparu de l'ecran",
  !/<AlerteApproche/.test(ecran),
  "un bloc de la hauteur d un tiers d ecran, refuse au volant",
);
verifier(
  "la barre accompagne le signalement jusqu'au bout",
  /report={infoSignalement\?\.report \?\? null}/.test(ecran),
  "elle ne s efface plus a 150 m : plus rien ne prend le relais",
);
verifier(
  "l'interrupteur coupe la voix AUSSI, pas seulement l'affichage",
  /setApproachAlerts\(on\)/.test(ecran) && /onBasculer=/.test(ecran),
  "couper l ecran en laissant parler serait ce qu on demande d arreter",
);
verifier(
  "il se voit vert, comme la ligne Alertes actives du panneau",
  /const VERT = '#2BA84A'/.test(bandeau) && /accessibilityRole="switch"/.test(bandeau),
  'deux commandes qui font la meme chose doivent se ressembler',
);

/* LA BASCULE VA DANS LES DEUX SENS — correction du 17 novembre.
 *
 * L'interrupteur ne faisait que COUPER. Une fois coupe, la barre disparaissait avec lui : il
 * fallait rouvrir le panneau de signalement pour revenir en arriere. Un interrupteur qui ne
 * revient pas n'est pas un interrupteur, c'est un bouton — et un reglage qu'on ne peut que
 * desactiver depuis l'ecran ou il se trouve est un piege.
 *
 * Le controle porte sur la SIGNATURE, parce que c'est elle qui rend le retour possible :
 * `onBasculer(actif: boolean)` peut dire les deux, `onCouper()` ne pouvait dire qu'une chose. */
verifier(
  'il bascule dans les deux sens',
  /onBasculer: \(actif: boolean\) => void/.test(bandeau) &&
    /onBasculer\(true\)/.test(bandeau) &&
    /onBasculer\(false\)/.test(bandeau),
  "coupe, il devait rester un moyen de revenir SUR CET ECRAN",
);
verifier(
  'et il devient ROUGE quand les alertes sont coupees',
  /const ROUGE = '#D32F2F'/.test(bandeau) && /outputRange: \[ROUGE, VERT\]/.test(bandeau),
  'le rouge de l application, celui des signalements bloquants',
);

/* UN SEUL REGLAGE, AFFICHE A DEUX ENDROITS. C'est ce qui rend la synchronisation impossible a
 * casser : il n'y a pas deux etats a tenir d'accord. Si quelqu'un introduisait un etat local
 * dans la barre, ce controle tomberait. */
verifier(
  'il lit le MEME reglage que le panneau de signalement',
  /actif=\{approachAlertsEnabled\}/.test(ecran) && /setApproachAlerts\(on\)/.test(ecran),
  'un seul etat, affiche a deux endroits : rien a tenir d accord',
);

/* LE MODE REDUIT. Coupe, l'avertissement ne disparait pas : il retrecit en pastille posee
 * au-dessus du compteur de vitesse. Un reglage qui efface toute trace de lui-meme devient
 * introuvable au volant. */
verifier(
  'coupe, il se reduit en pastille plutot que de disparaitre',
  /if \(!actif\) \{/.test(bandeau) && /styles\.reduit/.test(bandeau),
  "<< ca devienne un icone reduit au-dessus de 0 km/h >>",
);
verifier(
  'et la pastille s aligne sur le compteur de vitesse',
  /leftReduit=\{spacing\.md\}/.test(ecran),
  'NavigationOverlay pose le compteur a la meme marge',
);
/* ------------------------------------------------------------------ */
console.log("\nC6 — L ICONE NE DISPARAIT PLUS AU PASSAGE (renverse le 24 novembre)");

/* CE CHAPITRE EXIGEAIT L'INVERSE JUSQU'AU 24 NOVEMBRE, et le document du 11 le disait mot pour
 * mot : << l'icone disparait 20 m APRES le passage du conducteur >>. Le client est revenu
 * dessus apres l'avoir vue au volant — il a signale que << tous les symboles ont disparu sur
 * la route >>, croyant a une regression, alors que c'etait sa propre regle qui s'appliquait.
 *
 * SA REGLE D'AUJOURD'HUI EST EXCLUSIVE : un symbole quitte la carte sur deux votes << disparu >>
 * de deux conducteurs differents, et autrement non. On verifie donc que l'effacement au
 * passage a bien disparu — y compris de la liste des marqueurs, ou la position sur le trace
 * n'a plus de raison d'etre. */
verifier(
  'plus aucun effacement au passage',
  !/DEPASSEMENT_EFFACEMENT_M = \d/.test(codeEcran) && !/filtreNonDepasse/.test(codeEcran),
  'deux votes << disparu >> sont le seul moyen de retirer un symbole',
);
verifier(
  'et la position sur le trace ne commande plus l affichage',
  !/surTraceM:/.test(codeEcran),
  'elle remettait la liste des marqueurs a plat une fois par seconde en roulant',
);
verifier(
  'mais elle sert toujours a annoncer ce qui vient',
  /positionsSurTrace/.test(ecran),
  '<< bouchon dans 300 m >>, et le recalcul sur blocage',
);
verifier(
  'le libelle sous le marqueur existe toujours',
  /id="reports-label"/.test(ecran) && /'text-field': \['get', 'libelle'\]/.test(ecran),
  '« icone + libelle en petit »',
);

/* ------------------------------------------------------------------ */
console.log('\nC6/C7 — LA BORDURE DIT LA CATEGORIE');

/**
 * LES QUATRE COULEURS DU DOCUMENT, au chiffre pres. Ce sont des valeurs qu'un correctif
 * ulterieur ecrase sans y penser : rien ne casse quand un rouge devient un autre rouge, et
 * personne ne s'en apercoit avant de comparer deux captures d'ecran.
 */
for (const [categorie, couleur] of [
  ['blocage', '#D32F2F'],
  ['danger', '#E65C00'],
  ['info', '#1565C0'],
  ['standard', '#0D6E4F'],
] as [string, string][]) {
  verifier(
    `${categorie} → ${couleur}`,
    COULEUR_CATEGORIE[categorie as keyof typeof COULEUR_CATEGORIE] === couleur,
    COULEUR_CATEGORIE[categorie as keyof typeof COULEUR_CATEGORIE],
  );
}

/**
 * CHAQUE TYPE A SA CATEGORIE, et c'est le controle qui compte le plus ici. Un type oublie
 * prendrait la bordure << standard >> par defaut : un ACCIDENT s'afficherait alors cerne de
 * vert, c'est-a-dire annonce comme une simple gene. La table doit donc etre complete, et on le
 * verifie contre la liste des types, pas contre une copie.
 */
const sansCategorie = REPORT_KINDS.filter((k) => CATEGORIE[k] === undefined);
verifier(
  `les ${REPORT_KINDS.length} types ont une categorie`,
  sansCategorie.length === 0,
  sansCategorie.join(', ') || 'aucun oubli',
);

/* Les classements que le document donne explicitement, et ceux qui comptent le plus au volant. */
for (const [kind, attendu] of [
  ['crash', 'blocage'],
  ['block', 'blocage'],
  ['police', 'blocage'],
  ['fire', 'blocage'],
  ['works', 'danger'],
  ['bump', 'danger'],
  ['object', 'danger'],
  ['pothole', 'danger'],
  ['radar', 'info'],
  ['flood', 'info'],
  ['jam', 'standard'],
  ['waste', 'standard'],
] as [string, string][]) {
  verifier(
    `${kind} → ${attendu}`,
    CATEGORIE[kind as (typeof REPORT_KINDS)[number]] === attendu,
    CATEGORIE[kind as (typeof REPORT_KINDS)[number]],
  );
}

/**
 * LE MARQUEUR EST UNE SEULE IMAGE depuis la maquette du 13 novembre.
 *
 * CE QUE CE CONTROLE SURVEILLAIT AVANT, ET POURQUOI IL A CHANGE. La carte composait le marqueur
 * en trois couches : un cercle de la couleur du type, un anneau de la couleur de la categorie,
 * un pictogramme blanc par-dessus. On verifiait donc trois rayons et deux expressions de style.
 *
 * La maquette << 12 symboles signalement sur la carte >> demande autre chose : pastille pale,
 * anneau de categorie, et l'EMOJI EN COULEUR au milieu — le meme que dans le menu. Un emoji ne
 * peut pas etre compose par la carte (la police des tuiles n'en contient aucun, c'est la lecon
 * du 31 octobre), donc le marqueur est cuit en une image.
 *
 * Le controle porte desormais sur ce qui compte : qu'il n'y ait plus qu'UNE couche, que l'image
 * existe pour les quatorze types, et que ses dimensions soient celles du document. La mesure
 * des pixels, elle, est faite par verifier-marqueurs-rendus.py.
 */
verifier(
  'la carte ne compose plus le marqueur : une seule couche',
  /id="reports-marker"/.test(ecran) &&
    !/id="reports-ring"/.test(ecran) &&
    !/id="reports-disc"/.test(ecran),
  'trois couches qui devaient s accorder sont devenues un fichier',
);
verifier(
  "elle affiche l'image cuite",
  /'icon-image': \['get', 'marqueur'\]/.test(ecran) && /marqueurSignalisation\(report\.kind\)/.test(ecran),
);
verifier(
  'sans mise a l echelle : les images sont cuites a la bonne taille',
  /'icon-size': 1,/.test(ecran),
  '34 points, en 1x/2x/3x',
);
verifier(
  'le marqueur ne porte plus aucun filtre',
  /id="reports-marker"[\s\S]{0,160}type="symbol"/.test(ecran) &&
    !/id="reports-marker"[\s\S]{0,160}filter=/.test(ecran),
  'un symbole reste jusqu aux deux votes << disparu >> (point 3 du 24 novembre)',
);

verifier(
  'le panel de signalement aussi',
  /borderColor: bordureCarteMenu\(kind\)/.test(menu),
  '« seule la bordure est rouge car c est un type blocage »',
);

console.log('\nC8 — LE CLIGNOTEMENT DE LA VOIE RECOMMANDEE');

/* Deja livre en v121, aux memes valeurs. Ce controle existe pour qu'il le reste. */
/* LE RYTHME A DEMENAGE LE 29 NOVEMBRE, IL N'A PAS CHANGE. Il vivait en double, dans
 * LaneGuidance et dans PanneauDirection ; la correction 1 du 28 novembre exige << un seul
 * handler/animator >> pour les deux fleches, donc une seule horloge et un seul rythme. Les deux
 * nombres sont maintenant dans src/navigation/clignotement.ts, et ce controle les y lit. */
const rythme = lire('apps/mobile/src/navigation/clignotement.ts');
verifier('de 1,0 a 0,2', /CLIGNOTEMENT_MIN = 0\.2/.test(rythme));
verifier('en 500 ms', /CLIGNOTEMENT_MS = 500/.test(rythme));
verifier(
  'et la rangee de voies lit bien cette horloge-la',
  /useClignotementPartage\(\)/.test(voies),
  'sinon le rythme serait juste quelque part, et la rangee clignoterait sur un autre',
);
/* LES COULEURS RELEVEES SUR LA MAQUETTE DU 13 NOVEMBRE, au pixel. Elles ne sont pas choisies,
 * elles sont MESUREES : la maquette des neuf scenarios a ete sondee et ces valeurs en sortent
 * telles quelles. Les figer ici evite de rediscuter d'une nuance de vert a chaque version. */
for (const [quoi, valeur] of [
  ['fond des autres voies', '#0B553C'],
  ['leur fleche, en vert pale', '#85B0A6'],
  ['fond de la voie recommandee', '#FFFFFF'],
  ['sa fleche, en vert du bandeau', '#0D6E4F'],
  ['la pastille doree', '#D4A017'],
] as [string, string][]) {
  verifier(`${quoi} : ${valeur}`, voies.includes(`'${valeur}'`), valeur);
}
verifier(
  'la voie recommandee porte une pastille qui NE clignote pas',
  /\{aPrendre \? <View style=\{styles\.pastille\} \/> : null\}/.test(voies),
  'un clignotement ne se voit que si on regarde au bon moment ; la pastille, elle, ne bouge pas',
);
verifier(
  'la case ne rogne pas la pastille qui deborde',
  !/case: \{[^}]*overflow: 'hidden'/s.test(voies),
  'le moindre rognage la couperait en quart de rond',
);

verifier(
  'seul le fond clignote, pas la fleche',
  /styles\.fond,\s*\{ backgroundColor: FOND_RECOMMANDE, opacity: clignote \}/.test(voies),
  "l'opacite d'une vue s'applique a ses enfants : la fleche palissait avec",
);

console.log(
  fautes === 0
    ? '\nLes neuf corrections du 11 novembre portent les valeurs du document.\n'
    : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
