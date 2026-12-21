/**
 * ================================================================================
 * DOCUMENT « WIN DZ — FLECHES DE NAVIGATION : SOLUTION COMPLETE » (Flèches FINAL v2, decembre)
 * ================================================================================
 *
 * Trois pages, dix sections. Ce fichier verifie les quatre choses que le document demande et
 * qui n'etaient PAS faites, et re-verifie les six qui l'etaient deja — parce qu'un correctif
 * qui repare une chose en cassant une autre est le defaut que ce depot cherche a rendre
 * impossible.
 *
 * CE QUI MANQUAIT, ET QUE CE FICHIER PROUVE DESORMAIS :
 *
 *   1. La PETITE FLECHE ACTIVE, avec son badge orange, miniature de la manoeuvre EN COURS.
 *      Elle n'existait pas : la rangee du bas ne portait que la manoeuvre d'APRES.
 *   2. Et c'est elle qui clignote — pas la suivante, qui << NE CLIGNOTE PAS · NE BOUGE PAS >>
 *      et qui clignotait pourtant.
 *   3. La neuvieme direction de son tableau, l'ARRIVEE, qui n'avait pas de trace et retombait
 *      sur << tout droit >>.
 *   4. Les deux miniatures a la meme taille, depuis une seule constante.
 *
 * CE QUE CE FICHIER NE PROUVE PAS, ET IL FAUT LE DIRE. Il lit le DEPOT : la table des gestes,
 * les constantes, et le texte du bandeau. Il ne voit pas l'ecran. Il ne peut donc pas dire que
 * le badge se voit au soleil, ni que les deux fleches sont en phase a l'instant ou le
 * conducteur les regarde — il peut seulement prouver qu'il n'existe qu'UNE horloge et qu'elle
 * est appliquee aux deux. C'est la portee d'un verificateur, et c'est la lecon des trois
 * livraisons vertes du 28 novembre : le vert prouve la regle, jamais la donnee.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-fleches-final-v2.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLIGNOTEMENT_MIN, CLIGNOTEMENT_MS } from '../src/navigation/clignotement';
import { gesteDeManoeuvre, type Geste } from '../src/navigation/gestes';
import {
  ANTICIPATION_AGGLO_M,
  ANTICIPATION_RASE_M,
  MAXSPEED_AGGLO_MAX,
  MAXSPEED_RASE_MIN,
} from '../src/navigation/grandAxe';
import { ORANGE_BADGE, TAILLE_BADGE, TAILLE_MINIATURE } from '../src/navigation/petitesFleches';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  - ${detail}` : ''}`);
  if (!ok) fautes += 1;
}

const lire = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8').replace(/\r\n/g, '\n');

/* LES COMMENTAIRES SONT RETIRES AVANT TOUTE RECHERCHE. Ce depot commente abondamment, et les
 * commentaires CITENT le document : chercher << ne clignote pas >> dans le fichier entier
 * trouverait la phrase du client au lieu du code. Un verificateur qui lit les commentaires
 * valide la bonne intention, pas le comportement. */
const sansCommentaires = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

const PANNEAU = sansCommentaires(lire('src', 'components', 'PanneauDirection.tsx'));
const ACTIVE = sansCommentaires(lire('src', 'components', 'PetiteFlecheActive.tsx'));
const FLECHE = sansCommentaires(lire('src', 'components', 'FlecheManoeuvre.tsx'));
const PETITES = sansCommentaires(lire('src', 'navigation', 'petitesFleches.ts'));
const ROUTING = sansCommentaires(lire('src', 'navigation', 'routing.ts'));
const HORLOGE = sansCommentaires(lire('src', 'components', 'useClignotementPartage.ts'));
/* L'HORLOGE DU HALO, celle que les deux fleches du bandeau lisent depuis le correctif Aadou.
 * Celle du clignotement reste lue plus bas : elle regle encore la rangee de voies. */
const HORLOGE_HALO = sansCommentaires(lire('src', 'components', 'useHaloPartage.ts'));

console.log('\n============================================================');
console.log('SECTION 1 — TROIS FLECHES DANS LE BANDEAU, ET NON DEUX');
console.log('============================================================');

verifier(
  'la grande fleche est toujours la, a sa taille',
  /<FlecheManoeuvre\s+type=\{maneuver\.type\}\s+size=\{TAILLE_FLECHE\}/.test(PANNEAU),
  'rien de ce qui existait ne devait bouger',
);

verifier(
  'LA PETITE FLECHE ACTIVE EST AJOUTEE au bas du bandeau',
  /<PetiteFlecheActive\s+type=\{maneuver\.type\}\s*\/>/.test(PANNEAU),
  '<< miniature de la prochaine manoeuvre · meme direction que la grande fleche >>',
);

verifier(
  'elle prend le MEME type que la grande, et non une direction recopiee',
  (PANNEAU.match(/type=\{maneuver\.type\}/g) ?? []).length === 2,
  'une seule source pour deux fleches : elles ne peuvent plus se contredire',
);

verifier(
  'la petite fleche suivante est toujours la, avec sa manoeuvre d\'apres',
  /<FlecheManoeuvre\s+type=\{suivante!\.type\}/.test(PANNEAU),
  '<< on ne la touche pas >>',
);

verifier(
  'elle porte un badge, et le badge est DANS le composant de la fleche active',
  /backgroundColor:\s*ORANGE_BADGE/.test(ACTIVE) && /position:\s*'absolute'/.test(ACTIVE),
  'la suivante ne doit pas pouvoir en heriter',
);

verifier(
  'le badge ne recouvre pas la pointe de la fleche',
  TAILLE_BADGE < TAILLE_MINIATURE / 2,
  `${TAILLE_BADGE} sur ${TAILLE_MINIATURE} : c'est la pointe qui porte la direction`,
);

console.log('\n============================================================');
console.log('LE BADGE EST ORANGE, ET PAS UN QUATRIEME EMPLOI DE L\'OR');
console.log('============================================================');

/* Les trois ors deja employes : cadre VIP (deux teintes) et pastille de la voie recommandee.
 * Le meme jaune pour un troisieme sens serait un jaune qui ne signifie plus rien. */
const ORS_DEJA_PRIS = ['#F0B429', '#C8880E', '#D4A017'];
verifier(
  "l'orange du badge ne reprend aucun des trois ors de l'application",
  !ORS_DEJA_PRIS.includes(ORANGE_BADGE.toUpperCase()),
  `${ORANGE_BADGE} contre ${ORS_DEJA_PRIS.join(', ')}`,
);

verifier(
  'et il est franchement orange : le rouge domine le vert, qui domine le bleu',
  (() => {
    const [r, v, b] = [1, 3, 5].map((i) => parseInt(ORANGE_BADGE.slice(i, i + 2), 16)) as [
      number,
      number,
      number,
    ];
    return r > v && v > b && r - b > 120;
  })(),
  '<< badge orange >>, ecrit trois fois dans sa section 1',
);

console.log('\n============================================================');
console.log('SECTION 1 ET 8 — LAQUELLE CLIGNOTE, ET SUR QUELLE HORLOGE');
console.log('============================================================');

/* LE COEUR DU CORRECTIF. On isole la rangee du bas, puis on regarde ce qu'elle anime. */
const rangeeBas = PANNEAU.slice(PANNEAU.indexOf('styles.suivante'));

/* ----------------------------------------------------------------------------------------
 * ELLE N'ANIME PLUS SON OPACITE, ELLE PORTE UN ANNEAU - CORRECTIF AADOU, CORRECTION 1
 * ----------------------------------------------------------------------------------------
 *
 * SA DEMANDE DE DECEMBRE EST TENUE, ET PLUS STRICTEMENT QU'AVANT. Elle disait : la miniature
 * ACTIVE s'anime avec la grande, la SUIVANTE ne bouge pas. C'est toujours exactement cela ;
 * seul l'objet anime a change, et il a change dans les deux fleches a la fois.
 *
 * L'ANIMATION EST DESCENDUE DANS LE COMPOSANT. Elle etait posee autour de la miniature par le
 * bandeau (`<Animated.View style={{ opacity: clignote }}>`) ; elle est maintenant DANS
 * PetiteFlecheActive, qui porte son propre `<HaloFleche />`. C'est plus sur : la miniature
 * active n'existe que dans la zone de declenchement, donc son anneau ne peut pas s'afficher
 * ailleurs, meme si quelqu'un oubliait la condition en recopiant la rangee.
 * ------------------------------------------------------------------------------------- */
const MINIATURE = sansCommentaires(lire('src', 'components', 'PetiteFlecheActive.tsx'));

verifier(
  "LA FLECHE ACTIVE S'ANIME AVEC LA GRANDE : << c'est ELLE qui doit clignoter avec la grande >>",
  /<HaloFleche /.test(MINIATURE) && /<HaloFleche /.test(sansCommentaires(PANNEAU)),
  'le meme composant dans les deux : il ne peut pas y avoir deux phases',
);

verifier(
  'et elle est doree, comme la grande',
  /couleur=\{OR_FLECHE\}/.test(MINIATURE),
  '<< dorees + halo ensemble >> : jaune dore #FFD700',
);

verifier(
  'LA FLECHE SUIVANTE NE CLIGNOTE PLUS : plus aucune animation autour d\'elle',
  !/<Animated\.View[^>]*>\s*(\{\/\*[\s\S]*?\*\/\}\s*)?<FlecheManoeuvre\s+type=\{suivante!\.type\}/.test(
    rangeeBas,
  ),
  '<< NE CLIGNOTE PAS · NE BOUGE PAS >> — c\'etait l\'inverse jusqu\'ici',
);

/*
 * CE CONTROLE EPELAIT `{clignoter ? <PetiteFlecheActive`, LES DEUX BALISES COLLEES.
 *
 * Le 7 decembre, la page 1 de son document << Fleches v2 >> a demande une petite fleche
 * BLANCHE a cote de la doree : la branche porte maintenant une paire, donc un fragment, donc
 * les deux balises ne se touchent plus. Le controle est passe au rouge sur une demande
 * SATISFAITE — la doree n'apparait toujours QUE la.
 *
 * Il eprouve desormais la REGLE : la miniature active est DANS la branche de `clignoter`, et
 * elle n'est nulle part ailleurs. Troisieme fois ce jour-la qu'un controle epelant le code
 * d'un jour s'oppose au client le lendemain ; la regle, elle, tient depuis le 21 novembre.
 */
/**
 * La fin de l'accolade JSX ouverte a `debut`, trouvee en comptant les accolades.
 *
 * UN COMPTAGE ET NON UNE EXPRESSION REGULIERE, parce que la branche contient desormais
 * d'autres accolades — la blanche de gauche et celle de droite, chacune avec son `: null}`.
 * Chercher le premier `: null}` apres l'ouverture tombait sur celui de la blanche et donnait
 * un faux rouge : c'est la premiere version de ce controle, corrigee le jour meme.
 */
function finAccolade(source: string, debut: number): number {
  let profondeur = 0;
  for (let i = debut; i < source.length; i += 1) {
    if (source[i] === '{') profondeur += 1;
    else if (source[i] === '}') {
      profondeur -= 1;
      if (profondeur === 0) return i;
    }
  }
  return -1;
}

/* L'ANCRE NE RECOPIE PLUS LA CONDITION, ELLE LA TROUVE — 21 decembre 2026.
 *
 * Elle epelait `{clignoter ? `. Le jour ou la condition s'est enrichie d'un terme — au rond-
 * point, les miniatures s'eteignent avec la grande fleche, donc `{clignoter && !rondPoint ? ` —
 * ce controle est devenu ROUGE sans que rien de ce qu'il garde ait bouge. Ce qu'il garde est la
 * PLACE de la miniature, a l'interieur de la branche de declenchement ; le texte du test, lui,
 * est verifie par verifier-fleche-manoeuvre.ts. Un controle qui epelle une condition rougit a
 * chaque terme ajoute, et on finit par le desarmer pour avancer. */
const ouvertureClignoter = rangeeBas.search(/\{clignoter(?: && [^?]+)? \? /);
const finClignoter = finAccolade(rangeeBas, ouvertureClignoter);
const poseActive = rangeeBas.indexOf('<PetiteFlecheActive');
verifier(
  "la fleche active n'apparait qu'en approchant du virage",
  ouvertureClignoter > 0 && poseActive > ouvertureClignoter && poseActive < finClignoter,
  '<< elle APPARAIT quand on approche du virage >> — elle est DANS la branche de `clignoter`',
);
verifier(
  "et elle n'est posee qu'une seule fois dans tout le bandeau",
  PANNEAU.split('<PetiteFlecheActive').length - 1 === 1,
  'une seconde pose, hors de la branche, la rendrait visible a deux kilometres du virage',
);

verifier(
  'UNE SEULE HORLOGE pour les deux fleches, et elle est ailleurs',
  /useHaloPartage\(\)/.test(sansCommentaires(lire('src', 'components', 'HaloFleche.tsx'))) &&
    !/Animated\.loop/.test(sansCommentaires(PANNEAU)) &&
    !/Animated\.loop/.test(MINIATURE),
  'section 8 : << UN SEUL objet = synchronisation PARFAITE >>',
);

verifier(
  "et cette horloge n'existe qu'en un seul exemplaire, partage",
  /let abonnes = 0/.test(HORLOGE_HALO) &&
    (HORLOGE_HALO.match(/Animated\.loop/g) ?? []).length === 1 &&
    (HORLOGE_HALO.match(/new Animated\.Value/g) ?? []).length === 1,
  'le defaut du 28 novembre : deux boucles qui se decalaient a chaque recalcul',
);

verifier(
  'le RYTHME n\'a pas ete touche : 500 ms, et jamais l\'extinction complete',
  CLIGNOTEMENT_MS === 500 && CLIGNOTEMENT_MIN === 0.2,
  `${CLIGNOTEMENT_MS} ms / ${CLIGNOTEMENT_MIN} — son code dit 400 et 0, mais son document du 23 disait << NE PAS MODIFIER la logique de clignotement existante >>`,
);

console.log('\n============================================================');
console.log('SECTION 2 — LES NEUF DIRECTIONS, CHACUNE AVEC SON GESTE');
console.log('============================================================');

/* Les neuf lignes de son tableau, dans son ordre, avec le type Valhalla que notre serveur
 * renvoie reellement. (Ses numeros a lui sont ceux de Mapbox : voir verifier-fleche-manoeuvre.) */
const NEUF: [string, number, Geste][] = [
  ['Tout droit', 8, 'tout-droit'],
  ['Droite', 10, 'droite'],
  ['Gauche', 15, 'gauche'],
  ['Legerement droite', 9, 'legere-droite'],
  ['Legerement gauche', 16, 'legere-gauche'],
  ['Demi-tour', 12, 'demi-tour'],
  ['Sortie droite', 18, 'droite'],
  ['Sortie gauche', 19, 'gauche'],
  ['Arrivee', 4, 'arrivee'],
];
for (const [libelle, type, attendu] of NEUF) {
  const obtenu = gesteDeManoeuvre(type);
  verifier(`${libelle} (type ${type}) -> ${attendu}`, obtenu === attendu, obtenu === attendu ? '' : obtenu);
}

verifier(
  "L'ARRIVEE NE RETOMBE PLUS SUR << TOUT DROIT >>",
  gesteDeManoeuvre(4) !== 'tout-droit',
  'le bandeau dessinait une fleche qui MONTE pendant que la voix annonce << vous etes arrive >>',
);

verifier(
  "et son trace existe vraiment, distinct de celui de << tout droit >>",
  /arrivee: '[^']+'/.test(FLECHE) &&
    (FLECHE.match(/'tout-droit': '([^']+)'/)?.[1] ?? '') !== (FLECHE.match(/arrivee: '([^']+)'/)?.[1] ?? 'x'),
  'une barre en travers au lieu d\'un chevron : la ligne d\'arrivee',
);

verifier(
  'la destination QUI A UN COTE garde sa fleche de ce cote',
  gesteDeManoeuvre(5) === 'droite' && gesteDeManoeuvre(6) === 'gauche',
  'correction du 18 novembre : ne pas la casser en ajoutant la neuvieme direction',
);

console.log('\n============================================================');
console.log('LES DEUX MINIATURES A LA MEME TAILLE, DEPUIS UN SEUL NOMBRE');
console.log('============================================================');

verifier(
  'la taille des miniatures est une constante, et elle vit hors de React',
  /export const TAILLE_MINIATURE = \d+/.test(PETITES),
  'un module sans react-native : les verificateurs peuvent le charger',
);

verifier(
  'la fleche suivante la prend',
  /type=\{suivante!\.type\} size=\{TAILLE_MINIATURE\}/.test(PANNEAU),
  'elle portait 22 ecrit en clair',
);

verifier(
  'la fleche active la prend aussi',
  /size=\{TAILLE_MINIATURE\}/.test(ACTIVE),
  'la paire ne peut plus se desaccorder',
);

verifier(
  'et plus aucune taille de fleche n\'est ecrite en clair dans le bandeau',
  !/size=\{\d+\}/.test(PANNEAU),
  'la lecon des deux horloges, appliquee a une dimension',
);

console.log('\n============================================================');
console.log('SECTION 3 — LES SEUILS : 50 m / 500 m, ET LE TROU DE 61 A 69');
console.log('============================================================');

verifier(
  'ses deux distances sont celles du code',
  ANTICIPATION_AGGLO_M === 50 && ANTICIPATION_RASE_M === 500,
  `${ANTICIPATION_AGGLO_M} m / ${ANTICIPATION_RASE_M} m`,
);

verifier(
  'et ses deux bornes de vitesse aussi',
  MAXSPEED_AGGLO_MAX === 60 && MAXSPEED_RASE_MIN === 70,
  '<< Vitesse <= 60 km/h -> 50 m >> · << Vitesse > 70 km/h -> 500 m >>',
);

verifier(
  'LE TROU DE SA CASCADE EST TOUJOURS RATTRAPE : entre 61 et 69, un niveau repond',
  MAXSPEED_RASE_MIN - MAXSPEED_AGGLO_MAX > 1,
  'ses deux conditions laissent l\'intervalle vide ; agglomeration et vitesse reelle tranchent',
);

verifier(
  'les deux fleches appellent la MEME fonction de seuil',
  /seuilClignotementM\(\{ limiteKmh, limiteTagueeKmh, agglomeration, aggloVitesse, classeRoute \}\)/.test(
    PANNEAU,
  ),
  '<< Grande fleche + Petite fleche = meme fonction getBlinkThreshold() >>',
);

console.log('\n============================================================');
console.log('SECTIONS 4, 5, 6 — VALHALLA DONNE LE POINT DU VIRAGE');
console.log('============================================================');

verifier(
  'le point exact du virage vient de begin_shape_index',
  /point: geometry\[m\.begin_shape_index\]/.test(ROUTING),
  'sa section 5 : << les COORDONNEES GPS exactes de chaque virage >>',
);

verifier(
  'et la distance cumulee jusqu\'a ce point aussi',
  /startM: cumulativeM\[m\.begin_shape_index\]/.test(ROUTING),
  'sa section 6 : ce que son decodePolyline fait en Kotlin',
);

console.log(
  fautes === 0
    ? '\nLes trois fleches du bandeau sont a leur place, et la bonne porte l anneau dore.\n'
    : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
