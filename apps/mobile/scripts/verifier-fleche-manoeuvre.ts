/**
 * LA FLECHE DU BANDEAU DIT-ELLE LA MEME CHOSE QUE LA PHRASE ?
 *
 * LE BUG RAPPORTE LE 18 NOVEMBRE, en voiture sur la RN 68 : << la fleche MONTAIT (tout droit)
 * alors que l'instruction etait "Tournez a droite". Toutes les directions affichaient la meme
 * fleche droite. >>
 *
 * POURQUOI CE DEFAUT EST LE PLUS GRAVE DE TOUS. Il ne plante pas, il ne ralentit rien, il
 * n'apparait dans aucun journal. Il est simplement FAUX — et le conducteur le croit, parce
 * qu'une fleche se lit plus vite qu'une phrase et qu'au volant on regarde la fleche.
 *
 * CE QUE CE SCRIPT FAIT, ET QUI N'AVAIT JAMAIS ETE FAIT. La table des gestes
 * (navigation/gestes.ts) et la table des phrases (navigation/instructions.ts) sont deux
 * tableaux separes, indexes par le meme numero de manoeuvre Valhalla. Chacun est juste pris
 * seul ; rien ne les compare. Ce script les confronte type par type : si la phrase dit
 * << droite >> et que le geste dessine autre chose, il le dit.
 *
 * Usage, depuis la racine du depot :
 *   npx tsx apps/mobile/scripts/verifier-fleche-manoeuvre.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { estRondPoint, gesteDeManoeuvre, type Geste } from '../src/navigation/gestes';
import { localizedInstruction } from '../src/navigation/instructions';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  - ${detail}` : ''}`);
  if (!ok) fautes += 1;
}

/** Le cote qu'une phrase annonce, lu dans son texte francais. */
function coteDeLaPhrase(phrase: string): 'gauche' | 'droite' | 'aucun' {
  const p = phrase.toLowerCase();
  const gauche = /\bgauche\b/.test(p);
  const droite = /\bdroite\b/.test(p);
  if (gauche && !droite) return 'gauche';
  if (droite && !gauche) return 'droite';
  return 'aucun';
}

/** Le cote qu'un geste dessine. */
function coteDuGeste(geste: Geste): 'gauche' | 'droite' | 'aucun' {
  if (geste.includes('gauche')) return 'gauche';
  if (geste.includes('droite')) return 'droite';
  return 'aucun';
}

/* LES TRENTE TYPES DE VALHALLA, de kNone a kFerryExit. On les parcourt tous plutot que de
 * choisir ceux qu'on croit importants : le defaut rapporte est precisement celui d'un type
 * qu'on n'avait pas regarde. */
console.log('\nCHAQUE MANOEUVRE : LA PHRASE ET LA FLECHE DISENT-ELLES LE MEME COTE ?');

const desaccords: string[] = [];
for (let type = 0; type <= 29; type += 1) {
  const phrase = localizedInstruction(
    { type, streetName: null, instruction: '', length: 0, lanes: [], surAutoroute: false } as never,
    'fr',
  );
  const geste = gesteDeManoeuvre(type);
  const cotePhrase = coteDeLaPhrase(phrase);
  const coteGeste = coteDuGeste(geste);

  /* ON NE COMPARE QUE LORSQUE LA PHRASE SE PRONONCE. Une phrase sans cote — << continuez >>,
   * << vous etes arrive >> — n'impose rien a la fleche : c'est le cas inverse qui est grave,
   * une phrase qui dit un cote et une fleche qui n'en montre aucun.
   *
   * LE DEMI-TOUR EST LA SEULE EXCEPTION, et elle est assumee. Valhalla distingue << par la
   * droite >> et << par la gauche >> ; la fleche, elle, dit << reviens sur tes pas >>, ce qui
   * est le geste. Dessiner deux demi-tours miroir obligerait a les comparer pour voir la
   * difference, et le texte porte deja la nuance. C'est le meme raisonnement que les six
   * formes pour trente manoeuvres — voir FlecheManoeuvre. */
  const demiTour = geste === 'demi-tour';
  const accord = demiTour || cotePhrase === 'aucun' || cotePhrase === coteGeste;
  const ligne = `type ${String(type).padStart(2)} · ${geste.padEnd(14)} · ${phrase}`;
  if (!accord) desaccords.push(ligne);
  console.log(`        ${accord ? '  ' : '!!'} ${ligne}`);
}

verifier(
  'aucune fleche ne contredit sa phrase',
  desaccords.length === 0,
  desaccords.length ? desaccords.join(' / ') : '30 types compares, de kNone a kFerryExit',
);

console.log('\nLES CAS QUE LE CLIENT A NOMMES');
/* Les numeros du document sont ceux de Mapbox, pas de Valhalla : il donne kTurnRight = 7,
 * alors que 7 est kBecomes et que << tourner a droite >> est 10. On verifie donc les VRAIS
 * types, ceux que notre serveur renvoie — c'est ce que la table doit suivre. */
const ATTENDUS: [number, Geste, string][] = [
  [10, 'droite', 'Tournez a droite'],
  [15, 'gauche', 'Tournez a gauche'],
  [9, 'legere-droite', 'Legerement a droite'],
  [16, 'legere-gauche', 'Legerement a gauche'],
  [18, 'droite', 'Bretelle a droite'],
  [19, 'gauche', 'Bretelle a gauche'],
  [20, 'droite', 'Sortie a droite'],
  [21, 'gauche', 'Sortie a gauche'],
  [23, 'droite', 'Rester a droite'],
  [24, 'gauche', 'Rester a gauche'],
  [12, 'demi-tour', 'Demi-tour a droite'],
  [13, 'demi-tour', 'Demi-tour a gauche'],
  [11, 'droite', 'Droite serree'],
  [14, 'gauche', 'Gauche serree'],
];
for (const [type, geste, libelle] of ATTENDUS) {
  verifier(`${libelle} (type ${type}) → ${geste}`, gesteDeManoeuvre(type) === geste);
}

console.log('\nET TOUTES LES FLECHES NE SONT PAS LA MEME');
/* Le client ecrit : << Toutes les directions affichaient la meme fleche droite >>. Si la table
 * perdait son index — un `type` indefini, par exemple — tout retomberait sur le defaut
 * << tout-droit >>. Ce controle le verrait. */
const gestes = new Set(ATTENDUS.map(([type]) => gesteDeManoeuvre(type)));
verifier(
  'les quatorze manoeuvres donnent plusieurs gestes distincts',
  gestes.size >= 5,
  [...gestes].join(', '),
);
verifier(
  "et aucune d'elles ne retombe sur << tout droit >>",
  !ATTENDUS.some(([type]) => gesteDeManoeuvre(type) === 'tout-droit'),
  'le defaut de la table : ce que l on voit quand le type est perdu',
);

console.log("\nLA FLECHE DU BANDEAU CLIGNOTE AU SEUIL D ANTICIPATION, SUR GRAND AXE");

/* POINT F.2 du 18 novembre : << La fleche doit clignoter 500 m avant chaque manoeuvre,
 * UNIQUEMENT sur autoroute et route nationale. >>
 *
 * CE N'ETAIT PAS LA RANGEE DE VOIES qui manquait — elle clignotait deja. C'etait la GRANDE
 * fleche de la consigne, celle de quatre-vingts points, celle qu'on regarde vraiment. */
/* LES FICHIERS DU DEPOT SONT POSES EN CRLF. Une ancre ecrite en \n n'y trouve rien — et un
 * controle qui ne trouve rien a lire passe au vert sans avoir rien prouve. On normalise donc a
 * la lecture, une fois pour toutes. */
const lire = (...morceaux: string[]) =>
  readFileSync(join(__dirname, '..', ...morceaux), 'utf8').replace(/\r\n/g, '\n');

const panneau = lire('src', 'components', 'PanneauDirection.tsx');
/* ========================================================================================
 * CE QUI SIGNALE LA MANOEUVRE N'EST PLUS UNE OPACITE — CORRECTIF AADOU, CORRECTION 1
 * ========================================================================================
 *
 *   << Solution validee — Option ② : Halo dore pulsant. Couleur fleches : #FFD700. >>
 *
 * LA REGLE VERIFIEE ICI RESTE LA MEME : dans les derniers metres, la grande fleche DOIT porter
 * une animation, et cette animation doit venir d'une horloge unique et partagee. Ce qui change
 * est l'objet anime — un anneau pose autour d'elle, au lieu de son opacite a elle.
 *
 * ET CE N'EST PAS UN DETAIL DE GOUT : le clignotement faisait descendre la fleche a 0,2 une
 * demi-seconde sur deux, alors que sa correction du 28 novembre exige << alpha = 255 >> sur les
 * fleches DANS TOUS LES ETATS et que celle du 24 interdit toute fleche << reduite en opacite >>.
 * Les deux regles se contredisaient ; le halo les reconcilie. L'assertion suivante verifie donc
 * aussi l'inverse de l'ancienne : qu'aucune opacite animee ne revienne sur la fleche.
 * ======================================================================================== */
const horlogePartagee = readFileSync(
  join(__dirname, '..', 'src', 'components', 'useHaloPartage.ts'),
  'utf8',
);
const anneauDore = readFileSync(
  join(__dirname, '..', 'src', 'components', 'HaloFleche.tsx'),
  'utf8',
);
verifier(
  'elle porte un anneau dore anime dans les derniers metres',
  /clignoter \? <HaloFleche /.test(panneau) &&
    /useHaloPartage\(\)/.test(anneauDore) &&
    /Animated\.loop/.test(horlogePartagee),
);
/* LA LECTURE SE FAIT SANS LES COMMENTAIRES : le bandeau EXPLIQUE, en toutes lettres, que la
 * petite fleche suivante n'a plus d'`Animated.View` autour d'elle. Une assertion qui cherche
 * << Animated >> dans le texte brut trouverait donc la phrase qui dit qu'il n'y en a plus. */
const panneauNu = panneau.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
verifier(
  "et plus aucune opacite animee ne vient l'eteindre",
  !/opacity: clignote/.test(panneauNu) && !/Animated\./.test(panneauNu),
  '<< alpha = 255 >> sur les fleches dans tous les etats — 28 novembre',
);
verifier(
  'elle devient doree dans la zone, et redevient blanche en sortant',
  /couleur=\{clignoter \? OR_FLECHE : BLANC_FLECHE\}/.test(panneau),
  '<< Apres le virage : remettre blanc >> — la couleur PORTE le << c est maintenant >>',
);
/* CINQ CENTS METRES N'EST PLUS UN CHIFFRE ECRIT ICI — point 6 du 22 novembre : 50 m en
 * agglomeration, 500 m ailleurs. Le controle porte donc sur le fait que le seuil soit CALCULE,
 * et que la comparaison l'utilise — pas sur sa valeur, qui est eprouvee dans verifier-voies.
 *
 * LE CALCUL A CHANGE DE NOM AU CORRECTIF FLECHES (23 novembre) : `distanceAnticipation` ne
 * lisait que la limite de vitesse, et une RN taguee 100 km/h en pleine ville se lisait donc
 * << rase campagne >>. `seuilClignotementM` regarde en plus le bati autour du vehicule et la
 * classe de la route. Les sept cas du document sont rejoues dans verifier-fleches-synchro. */
verifier(
  'a partir du seuil calcule, et non d un 500 en dur',
  /seuilClignotementM\(\{/.test(panneau) && /distanceM <= seuilM/.test(panneau),
);
/* LE FILTRE DE GRAND AXE A QUITTE LA GRANDE FLECHE — point E du correctif v2.
 *
 * << Bug : pour certaines destinations la fleche clignote, pour d'autres non (meme route). >>
 * << Gauche, droite, tout droit, bifurcation — TOUTES les directions declenchent le
 * clignotement. >>
 *
 * Ce controle exigeait l'inverse, et il avait sa raison : en ville, une fleche qui clignote a
 * chaque carrefour cesse d'alerter. Cette raison est tombee le 22 novembre, quand le seuil en
 * agglomeration est passe a cinquante metres : la fleche ne clignote plus qu'a cinquante metres
 * du carrefour, donc sur le bon. Le filtre ne protegeait plus de rien et cassait une destination
 * sur deux, parce qu'il se decide en partie sur le NOM de la voie — absent de la plupart des
 * routes algeriennes dans OpenStreetMap. */
verifier(
  'et sur toutes les routes, non plus seulement sur grand axe',
  !/surGrandAxe/.test(panneau),
  '<< TOUTES les directions declenchent le clignotement >>',
);

/* ==========================================================================================
 * AU ROND-POINT, LA FLECHE SE TAIT — decision du client, 21 decembre 2026.
 *
 * CE QUE LES CONTROLES CI-DESSUS NE POUVAIENT PAS VOIR. Ils comparent le COTE de la phrase au
 * cote de la fleche. Or << Entrez dans le rond-point et prenez la 2e sortie >> n'annonce aucun
 * cote : la comparaison ne s'applique pas, et la fleche qui montait tout droit sous cette
 * phrase passait le controle sans rien faire rougir. C'est exactement le defaut que le client a
 * photographie a quarante metres d'un anneau.
 *
 * On ne le repare pas en dessinant une meilleure fleche : la sortie se COMPTE, elle ne se montre
 * pas (le raisonnement complet est dans navigation/gestes.ts). On le repare en n'en dessinant
 * aucune, et c'est cela qu'il faut desormais prouver.
 * ========================================================================================== */
console.log('\nAU ROND-POINT : AUCUNE FLECHE, ET LA PHRASE RESTE');

const VINGT_SIX = 26;
const VINGT_SEPT = 27;

verifier(
  "l'entree dans l'anneau est reconnue",
  estRondPoint(VINGT_SIX),
  'type 26 — celui de sa capture',
);
verifier(
  'la sortie aussi',
  estRondPoint(VINGT_SEPT),
  "<< puis Quittez le rond-point >> : la deuxieme ligne portait elle aussi une fleche",
);
{
  const autres: number[] = [];
  for (let type = 0; type <= 29; type += 1) {
    if (type !== VINGT_SIX && type !== VINGT_SEPT && estRondPoint(type)) autres.push(type);
  }
  verifier(
    'et AUCUNE autre manoeuvre ne perd sa fleche',
    autres.length === 0,
    autres.length ? `types ${autres.join(', ')}` : 'les vingt-huit autres gardent la leur',
  );
}

const dessin = lire('src', 'components', 'FlecheManoeuvre.tsx');
verifier(
  'le dessin lui-meme refuse les ronds-points',
  /if \(proprietes\.type !== undefined && estRondPoint\(proprietes\.type\)\) return null;/.test(dessin),
  "aucun appel, meme a venir, ne peut redessiner ce qui a ete retire",
);
verifier(
  'le refus est pose AVANT le trace',
  dessin.indexOf('return null;') < dessin.indexOf('<Svg'),
);
verifier(
  'une fleche donnee par son geste passe toujours',
  /proprietes\.type !== undefined &&/.test(dessin),
  'la petite blanche du cote oppose n a pas de type Valhalla a donner',
);

verifier(
  'le bandeau decide une seule fois',
  /const rondPoint = estRondPoint\(maneuver\.type\);/.test(panneau),
  'deux calculs de la meme regle finissent par differer',
);
verifier(
  'la grande fleche et son anneau disparaissent ensemble',
  /\{rondPoint \? null : \(\n\s*<View style=\{styles\.carreFleche\}>/.test(panneau),
  'un carre vide de quatre-vingts points ressemble a une image manquante',
);
verifier(
  'la paire de miniatures s eteint avec elle',
  /\{clignoter && !rondPoint \? \(/.test(panneau),
  "sinon la fleche clignotante reste, en plus petit",
);
{
  /* LA PHRASE EST CE QUI REMPLACE LA FLECHE : elle porte le numero de la sortie, qui est le
   * seul renseignement utile. Si elle disparaissait avec le dessin, le rond-point ne serait
   * plus annonce du tout — ce serait un defaut bien pire que celui qu'on repare. */
  const i = panneau.indexOf('const rondPoint = estRondPoint');
  const apres = i < 0 ? '' : panneau.slice(i);
  verifier(
    'la phrase, elle, reste affichee',
    /\{localizedInstruction\(maneuver, lang\)\}/.test(apres) && !/rondPoint[^\n]*localizedInstruction/.test(apres),
    "<< prenez la 2e sortie >> est ce qui remplace le dessin",
  );
  verifier(
    'la distance aussi',
    /\{formatDistance\(distanceM\)\}/.test(apres) && !/rondPoint[^\n]*formatDistance/.test(apres),
  );
}

console.log(
  fautes === 0
    ? '\nLa fleche du bandeau montre ce que la phrase annonce, et se tait au rond-point.\n'
    : `\nA CORRIGER : ${fautes} verification(s) en echec.\n`,
);
process.exit(fautes === 0 ? 0 : 1);
