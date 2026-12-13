/**
 * ================================================================================
 * « WIN DZ — CORRECTIF COMPLET » v3, 1er decembre 2026, valide par M. Mansour
 * ================================================================================
 *
 * Huit pages, sept points. Ce fichier tranche chacun : fait, deja fait, ou impossible tel quel.
 *
 *   PAGE 1  grille 3x4 du menu Signalisation ....... DEJA FAIT (correction 5 du 28 novembre)
 *   PAGE 2  carte VIP : cadre + halo + initiales ... FAIT ICI
 *   PAGE 3  liens SNTF & Aeroport ................... FAIT ICI (le flash existait deja)
 *   PAGE 4  route barree, 20 m et recalcul .......... DEJA FAIT — verification seule
 *   PAGES 5-7  durees de vie et reconfirmation ...... EN ATTENTE, voir la fin de ce fichier
 *
 * LE PRINCIPE DU DOCUMENT EST CELUI DE CE DEPOT : << Si une fonctionnalite est deja en place et
 * fonctionne, NE PAS Y TOUCHER — verifier uniquement. >> Les pages 1 et 4 sont donc verifiees
 * et non refaites, et ce fichier le prouve plutot que de l'affirmer.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-correctif-complet-v3.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { initialesDe, MONOGRAMME } from '../src/components/vip/initiales';
import {
  BORDURE_CARTE_VIP,
  EPAISSEUR_COIN,
  HALO_ANNEAUX,
  PULSE_MIN,
  PULSE_MS,
  TAILLE_COIN,
} from '../src/components/vip/degradeDore';
import { BADGE_GARE, LIEN_AEROPORT, LIEN_GARE, REBOND_MS, REBOND_PX } from '../src/reports/transport';
import { SECTIONS_MENU } from '../src/reports/kinds';
import {
  ECRAN_6_POUCES,
  hauteurMenu,
  hauteurTuile,
  LARGEUR_TUILE_PCT,
  PART_ECRAN_MAX,
  tientSansScroll,
} from '../src/reports/tailleMenu';

/* QUATRE RANGEES DEPUIS LE CORRECTIF AADOU : 3 + 6 + 3 sur trois colonnes font 1 + 2 + 1. */
const RANGEES = 4;
import { MIN_SEGMENT_M } from '../src/navigation/signalementBlocage';
import {
  ABSENT_VOTE_THRESHOLD,
  blocageConfirme,
  PERMANENT_KINDS,
  TEMPORARY_TTL_MINUTES,
} from '../src/shared';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  - ${detail}` : ''}`);
  if (!ok) fautes += 1;
}

const lire = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8').replace(/\r\n/g, '\n');
/* LES COMMENTAIRES JSX PARTENT EN PREMIER, et l'ordre n'est pas indifferent. `{/* ... *​/}` est
 * un commentaire de bloc A L'INTERIEUR d'accolades : retirer les blocs d'abord laisse derriere
 * lui une paire `{}` orpheline, qui s'intercale entre deux balises et fait echouer toute
 * recherche sur la forme `<A>\s*<B>`. Une heure perdue ici le 1er decembre. */
const sansCommentaires = (s: string) =>
  s
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^[ \t]*\/\/.*$/gm, '');

const MENU = sansCommentaires(lire('src', 'components', 'ReportMenu.tsx'));
const PROFIL = sansCommentaires(lire('src', 'components', 'ProfilePanel.tsx'));
const HALO = sansCommentaires(lire('src', 'components', 'vip', 'HaloPulseVip.tsx'));
const COINS = sansCommentaires(lire('src', 'components', 'vip', 'CoinsDecoVip.tsx'));
const FICHE = sansCommentaires(lire('src', 'components', 'PlaceSheet.tsx'));
const INDEX = sansCommentaires(lire('app', 'index.tsx'));

console.log('\n============================================================');
console.log('PAGE 1 — GRILLE 3x4 : DEJA FAIT, ET SES 86 dp LA CASSERAIENT');
console.log('============================================================');

const tuiles = SECTIONS_MENU.reduce((n, s) => n + s.types.length, 0);
verifier(
  'douze tuiles, comme son tableau',
  tuiles === 12,
  `${tuiles} signalements dans ${SECTIONS_MENU.length} sections`,
);
verifier(
  'TROIS COLONNES, et non deux',
  /width: `\$\{LARGEUR_TUILE_PCT\}%`/.test(MENU),
  '<< passer a 3 colonnes >> — correction 5 du 28 novembre, deja livree',
);
verifier(
  'les trois sections sont conservees',
  SECTIONS_MENU.length === 3,
  '<< CIRCULATION / ROUTE / ENVIRONNEMENT conserves >>',
);
verifier(
  'le bouton du bas est conserve',
  /alertesPoint|alertes/i.test(MENU),
  "<< 'Alertes desactivees / Reactiver' conserve en bas, identique >>",
);
verifier(
  'TOUT TIENT SANS SCROLL sur un ecran de six pouces',
  tientSansScroll(ECRAN_6_POUCES),
  `menu ${hauteurMenu(RANGEES, 3).toFixed(0)} pt pour un budget de ${(ECRAN_6_POUCES * PART_ECRAN_MAX).toFixed(0)} pt`,
);

/* ================================================================================
 * SES 86 dp RAMENAIENT LE SCROLL. SON PROPRE CORRECTIF SUIVANT LES A RATTRAPES.
 * ================================================================================
 *
 * CE QUI A ETE DEMONTRE ICI LE 1er DECEMBRE, ET QUI ETAIT JUSTE. Il ecrivait, dans la meme
 * page : << Taille tuile : 86x86dp >> et << 3 col x 4 lignes = 12 tuiles exactement - tout
 * visible sans aucun defilement >>. Les deux ne pouvaient pas etre vraies ensemble, parce que
 * les douze signalements etaient alors ranges en 2 / 8 / 2 : avec les titres de section, cela
 * fait CINQ rangees et non quatre, et cinq rangees de 86 points debordaient de l'ecran.
 *
 * CE QUE LE CORRECTIF AADOU CHANGE. Il range les memes douze types en 3 / 6 / 3, ce qui donne
 * les QUATRE rangees qu'il annoncait depuis le debut. La contradiction n'en etait donc pas
 * une : il manquait une piece, et c'est lui qui l'apporte.
 *
 * ON GARDE LES DEUX CALCULS, parce qu'ils ne disent pas la meme chose. Le premier rappelle
 * pourquoi 86 avait ete refuse - cinq rangees - et le second montre qu'a quatre rangees il
 * passerait. Ce n'est pas pour autant ce qu'on applique : son document de decembre ecrit
 * << tuile min-height: 76dp >>, et c'est le chiffre le plus recent qui fait foi.
 */
const horsTuiles = hauteurMenu(RANGEES, 3) - RANGEES * hauteurTuile();
const budget = ECRAN_6_POUCES * PART_ECRAN_MAX;
const avec86cinqRangees = 5 * 86 + (hauteurMenu(5, 3) - 5 * hauteurTuile());
verifier(
  'a CINQ rangees, ses 86 dp ramenaient bien le defilement',
  avec86cinqRangees > budget,
  `${avec86cinqRangees.toFixed(0)} pt contre ${budget.toFixed(0)} - c etait le refus du 1er decembre`,
);
const avec86 = RANGEES * 86 + horsTuiles;
verifier(
  'a QUATRE rangees, ils passeraient - son rangement 3 / 6 / 3 les rattrape',
  avec86 <= budget,
  `${avec86.toFixed(0)} pt contre ${budget.toFixed(0)} : la contradiction est levee par son propre correctif`,
);
verifier(
  'et les 76 dp qu il demande finalement laissent de la marge',
  hauteurMenu(RANGEES, 3) < budget,
  `tuile ${hauteurTuile().toFixed(1)} pt, menu ${hauteurMenu(RANGEES, 3).toFixed(0)} pt contre ${budget.toFixed(0)}`,
);

console.log('\n============================================================');
console.log('PAGE 2 — CARTE VIP : CADRE 3 px, HALO QUI RESPIRE, INITIALES');
console.log('============================================================');

verifier(
  'le cadre de la carte fait 3 points',
  BORDURE_CARTE_VIP === 3,
  '<< Cadre dore : gradient gold (3px epaisseur) >> — il valait 1,5',
);
verifier(
  'et la carte le porte vraiment',
  /borderWidth: BORDURE_CARTE_VIP/.test(PROFIL),
  '',
);

verifier(
  'le halo a TROIS couches, comme ses trois ombres',
  HALO_ANNEAUX.length === 3,
  '<< box-shadow 14px + 30px + 55px >>',
);
verifier(
  'et elles vont en s\'eloignant',
  HALO_ANNEAUX[0]! < HALO_ANNEAUX[1]! && HALO_ANNEAUX[1]! < HALO_ANNEAUX[2]!,
  HALO_ANNEAUX.join(' / ') + ' points',
);
verifier(
  'elles tiennent dans la marge reelle du panneau',
  HALO_ANNEAUX[2]! <= 24,
  'le fond du panneau laisse 24 points de chaque cote',
);
verifier(
  'la pulsation dure 2,5 secondes',
  PULSE_MS === 2500,
  '<< animation pulse 2.5s ease-in-out >>',
);
verifier(
  'et le halo ne s\'eteint jamais completement',
  PULSE_MIN > 0,
  `${PULSE_MIN} — une lueur respire, elle ne clignote pas`,
);

/* LE POINT TECHNIQUE DE LA PAGE 2 : le halo doit etre une BORDURE. Android ignore `shadowColor`
 * et `shadowRadius` ; une ombre doree n'y produit rien. C'est ce qui a fait que le halo ecrit le
 * 29 novembre n'a jamais ete vu sur son telephone. */
verifier(
  'LE HALO EST DESSINE EN ANNEAUX, ce qu\'Android rend',
  /borderColor: HALO_COULEUR/.test(HALO) && /backgroundColor: 'transparent'/.test(HALO),
  'une ombre coloree serait invisible sur Android',
);
verifier(
  'les trois anneaux respirent sur UNE SEULE valeur animee',
  (HALO.match(/new Animated\.Value/g) ?? []).length === 1 &&
    /Animated\.multiply\(pulse/.test(HALO),
  'trois horloges feraient trois halos — lecon du 28 novembre',
);
verifier(
  "et l'ombre d'iOS n'a pas ete retiree pour autant",
  /shadowColor: HALO_COULEUR/.test(PROFIL),
  'on AJOUTE ce qu\'Android sait rendre, on ne retire pas ce qui marche ailleurs',
);

verifier(
  'DEUX equerres dorees, et non quatre',
  (COINS.match(/styles\.coin, styles\./g) ?? []).length === 2,
  '<< L-shapes aux angles haut-gauche et bas-droit >> — sa maquette n\'en montre que deux',
);
verifier(
  'posees en haut a gauche et en bas a droite',
  /borderTopWidth: EPAISSEUR_COIN/.test(COINS) &&
    /borderLeftWidth: EPAISSEUR_COIN/.test(COINS) &&
    /borderBottomWidth: EPAISSEUR_COIN/.test(COINS) &&
    /borderRightWidth: EPAISSEUR_COIN/.test(COINS),
  `${TAILLE_COIN} points de cote, trait de ${EPAISSEUR_COIN}`,
);

console.log('\n  -- L\'AVATAR : l\'emoji s\'en va, mais WIN ne connait aucun nom --');
verifier(
  "L'EMOJI A DISPARU DE LA CARTE VIP",
  /<CadreDoreRotatif taille=\{TAILLE_AVATAR_VIP\}>\s*<AvatarInitiales \/>/.test(PROFIL),
  '<< initiales texte, plus propre que l\'emoji tournant >>',
);
verifier(
  'le profil STANDARD, lui, garde exactement le sien',
  /<View style=\{\[styles\.avatar[^\]]*\]\}>\s*<Text style=\{\{ fontSize: 30 \}\}>👤<\/Text>/.test(PROFIL),
  'sa plainte vise l\'emoji pris dans le cadre qui tourne — une carte ordinaire n\'en a pas',
);
verifier(
  "son propre exemple donne bien ses initiales",
  initialesDe('Ali Mansour') === 'AM',
  '<< Initiales texte (AM) >> sous le nom << Ali Mansour >> de sa maquette',
);
verifier(
  'un nom a rallonge en donne deux, pas cinq',
  initialesDe('Ali Ben Mohamed Mansour') === 'AB',
  'trois lettres ne tiennent pas dans un rond de 76 points',
);
verifier(
  "SANS NOM, C'EST LE MONOGRAMME DE L'APPLICATION et jamais des initiales inventees",
  initialesDe(null) === MONOGRAMME && initialesDe('') === MONOGRAMME && initialesDe('  ') === MONOGRAMME,
  'WIN identifie un APPAREIL, pas un compte : ecrire << AM >> en dur afficherait les initiales de quelqu\'un d\'autre a toute l\'Algerie',
);

console.log('\n============================================================');
console.log('PAGE 3 — LIENS SNTF & AEROPORT : DEUX LIENS, DEUX COULEURS');
console.log('============================================================');

verifier(
  'les deux liens ne se ressemblent plus',
  /* LES DEUX CONSTANTES SONT `as const`, DONC LEURS TYPES SONT DES LITTERAUX : TypeScript sait
   * deja que ces chaines different et refuse la comparaison telle quelle. On passe par `string`
   * — ce qu'on verifie n'est pas le type, c'est que personne n'a recopie la meme couleur. */
  (LIEN_GARE.degrade[0] as string) !== (LIEN_AEROPORT.degrade[0] as string) &&
    (LIEN_GARE.bordure as string) !== (LIEN_AEROPORT.bordure as string),
  'le meme bleu pale servait aux deux : deux destinations, une seule apparence',
);
verifier(
  'la gare est bleue, l\'aeroport vert et cyan',
  (() => {
    const canal = (hex: string, i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
    const gare = LIEN_GARE.degrade[1];
    const aero = LIEN_AEROPORT.degrade[1];
    return canal(gare, 2) > canal(gare, 1) && canal(aero, 1) > canal(aero, 2);
  })(),
  '<< fond bleu degrade >> · << fond vert sombre >>',
);
verifier(
  'le degrade est applique, et la bordure fait le halo',
  /<LinearGradient[\s\S]{0,200}colors=\{\[\.\.\.p\.degrade\]\}/.test(FICHE) &&
    /borderColor: p\.bordure/.test(FICHE),
  'Android ne dessinant pas d\'ombre coloree, le halo est une bordure',
);
verifier(
  'LE BADGE DORE EST SUR LA GARE SEULEMENT',
  /variante === 'gare' \?/.test(FICHE) && /\{BADGE_GARE\}/.test(FICHE),
  `<< petit badge dore '${BADGE_GARE}' en haut-droit du bouton gare >>`,
);
verifier(
  'la fleche rebondit sur 1,5 seconde',
  REBOND_MS === 1500 && REBOND_PX > 0 && /transform: \[\{ translateX: rebond \}\]/.test(FICHE),
  `<< fleche rebond 1.5s >> — ${REBOND_PX} points`,
);
verifier(
  'ET LE FLASH VALIDE AU POINT F N\'A PAS BOUGE',
  /const FLASH_MS = 750/.test(lire('src', 'components', 'PlaceSheet.tsx')) &&
    /const FLASH_MIN = 0\.4/.test(lire('src', 'components', 'PlaceSheet.tsx')),
  '750 ms / 0,4 — son rythme du correctif v2, on AJOUTE autour sans y toucher',
);

console.log('\n============================================================');
console.log('PAGE 4 — ROUTE BARREE : VERIFICATION SEULE, RIEN TOUCHE');
console.log('============================================================');

verifier(
  'la regle des vingt metres est en place',
  MIN_SEGMENT_M === 20,
  '<< 20 metres apres l\'entree -> le signalement est place sur ce segment >>',
);
verifier(
  'UN signalement ne coupe pas la route',
  !blocageConfirme(1) && !blocageConfirme(0) && !blocageConfirme(null),
  'un appareil isole ne detourne pas tout le monde',
);
verifier(
  'DEUX utilisateurs differents la coupent',
  blocageConfirme(2) && blocageConfirme(3),
  '<< apres 2 signalements de 2 utilisateurs DIFFERENTS -> non praticable >>',
);
verifier(
  'et le recalcul part des le second',
  /nav\.recalculerPourBlocage\(position\)/.test(INDEX) && /blocageConfirme\(r\.temoins\)/.test(INDEX),
  '<< l\'app propose immediatement un itineraire de remplacement >> — a verifier, verifie',
);
verifier(
  'la route barree est exclue DUREMENT du calcul',
  /exclude_locations: input\.avoid/.test(lire('..', 'api', 'src', 'routes', 'routing.ts')),
  '<< aucun conducteur n\'y est guide >> — exclusion dure de Valhalla, pas une penalite',
);
/* << DEUX >> EST DEVENU << UN >> LE 14 DECEMBRE. Ce que cette regle prouve n'a pas bouge :
 * le vote << Disparu >> rouvre la route a tout moment, quelle que soit la duree de vie
 * restante. Seul le nombre de votes exiges a change, et il a change sur decision du client. */
verifier(
  'un vote << Disparu >> la rouvre a tout moment',
  ABSENT_VOTE_THRESHOLD === 1,
  '<< facon B : fonctionne a TOUT MOMENT, quelle que soit la duree de vie restante >>',
);

console.log('\n============================================================');
console.log('PAGES 5 A 7 — LES DOUZE DUREES : PAS ENCORE, ET VOICI POURQUOI');
console.log('============================================================');

/* ================================================================================
 * CE GARDE-FOU EXISTE POUR EMPECHER UNE BONNE INTENTION DE SUPPRIMER DES DANGERS
 * ================================================================================
 *
 * Son tableau donne une duree finie a six types aujourd'hui PERMANENTS : barrage et dos d'ane
 * 2 ans, route barree 3 mois, radar 90 jours, trou 1 an, dechets 6 mois. Chez nous, un type
 * permanent n'expire JAMAIS : il ne part que sur deux votes << Disparu >> d'appareils
 * differents.
 *
 * LUI DONNER UNE DUREE FINIE AUJOURD'HUI LE FERAIT DISPARAITRE TOUT SEUL A L'ECHEANCE, parce
 * que le mecanisme 2 de sa page 7 — la reconfirmation a l'expiration — N'EXISTE PAS ENCORE. Le
 * serveur se contente de cesser de renvoyer ce qui est expire. Tous les radars d'Algerie
 * s'effaceraient donc au 90e jour, en silence.
 *
 * ET SON DOCUMENT SE CONTREDIT SUR CE POINT PRECIS :
 *
 *   page 7, mecanisme 2 : << Defaut (pas de reponse) : MAINTENU. Securite : mieux vaut garder
 *                           un signal obsolete que supprimer un vrai danger. >>
 *   page 8, comparaison : << Tous les autres types : supprime a expiration si pas de
 *                           reconfirmation. >>
 *
 * Maintenu, ou supprime ? Les deux phrases sont dans le meme document, a une page d'intervalle.
 * Tant qu'il n'a pas tranche, on ne touche pas aux durees : c'est le sens meme de son principe
 * fondateur, et le defaut qu'on eviterait ici est le plus grave de tous — un danger reel qui
 * cesse d'etre annonce sans que personne ne l'ait decide.
 *
 * CE CONTROLE DEVIENDRA ROUGE le jour ou quelqu'un donnera une duree a ces types sans avoir
 * d'abord livre la reconfirmation. C'est exactement ce qu'on attend de lui.
 */
const AVEC_DUREE_DEMANDEE = ['police', 'gendarmerie', 'armee', 'bump', 'block', 'radar', 'pothole', 'waste'] as const;
for (const kind of AVEC_DUREE_DEMANDEE) {
  verifier(
    `${kind} reste permanent tant que la reconfirmation n'existe pas`,
    PERMANENT_KINDS.includes(kind) && TEMPORARY_TTL_MINUTES[kind] === 0,
    'une duree finie sans reconfirmation = une suppression silencieuse',
  );
}

console.log(
  fautes === 0
    ? '\nPages 1 a 4 : conformes. Pages 5 a 7 : en attente de sa reponse sur le defaut a l\'expiration.\n'
    : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
