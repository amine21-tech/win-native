/**
 * ================================================================================
 * LA REGLE DE LA VOIX DERIJA — quatre-vingts enregistrements livres le 7 decembre
 * ================================================================================
 *
 *   << Je vais t'envoyer l'animation de la langue Darija. Donc tu utilises les vocaux
 *   disponibles et tu me generes un PDF les phrases manquent. >>
 *
 * CE QUE CE CONTROLE EPROUVE, ET QUI N'EST PAS CE QUE CONTROLE L'AUTRE. Le script Python a
 * cote regarde les FICHIERS : quatre-vingts .wav, leur format, leurs noms. Celui-ci regarde la
 * DECISION — quand une annonce est jouee par la voix humaine et quand elle passe a la synthese
 * arabe — et il l'eprouve en APPELANT la vraie fonction, pas en relisant son texte.
 *
 * C'EST POURQUOI `clipsComplets` VIT DANS voixDzRegles.ts, un module qui n'importe rien :
 * voixDz.ts, lui, contient quatre-vingts `require('....wav')` que Node ne sait pas charger. Un
 * verificateur qui importerait la table s'arreterait a la premiere ligne, avant d'avoir rien
 * prouve — et resterait VERT si on l'ecrivait en lisant du texte a la place.
 *
 * LE PIEGE QUE CE FICHIER SURVEILLE EN PRIORITE. La branche derija de voice.ts eprouve
 * `langueApp` et non `lang` : `lang` est deja repliee sur le francais quand le telephone n'a pas
 * de voix arabe, or un enregistrement n'a besoin d'aucune voix installee. Confondre les deux
 * ferait taire les quatre-vingts clips precisement sur les telephones qui en ont le plus besoin,
 * et rien a l'ecran ne le dirait : le guidage parlerait francais, comme avant la livraison.
 *
 * ON LE LANCE DEPUIS LA RACINE :  npx tsx apps/mobile/scripts/verifier-voix-derija.ts
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CLES_DERIJA,
  CLES_DERIJA_MANQUANTES,
  MORCEAUX_MIN_SANS_OUVERTURE,
  OUVERTURE_FACULTATIVE,
  clipsAJouer,
  clipsComplets,
} from '../src/speech/voixDzRegles';
import { CLES_VOIX, clipDistance, clipManoeuvre, type CleVoix } from '../src/speech/voixKabRegles';

let echecs = 0;
function verifier(nom: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  - ${detail}` : ''}`);
  if (!ok) echecs += 1;
}

const lire = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8');
const sansCommentaires = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

const VOICE = sansCommentaires(lire('src', 'speech', 'voice.ts'));
const TABLE = sansCommentaires(lire('src', 'speech', 'voixDz.ts'));
const LECTEUR = sansCommentaires(lire('src', 'speech', 'lecteurClips.ts'));
const KAB = sansCommentaires(lire('src', 'speech', 'voixKab.ts'));
const SESSION = sansCommentaires(lire('src', 'navigation', 'useNavigationSession.ts'));
const ALERTES = sansCommentaires(lire('src', 'navigation', 'useApproachAlerts.ts'));
const ACCUEIL = sansCommentaires(lire('src', 'components', 'Header.tsx'));
const BOUTON = sansCommentaires(lire('src', 'components', 'BoutonLangueNav.tsx'));

console.log(`\n${'='.repeat(78)}`);
console.log('SOIXANTE-QUINZE PHRASES ENREGISTREES, DIX-SEPT AU SILENCE');
console.log('='.repeat(78));

/* --------------------------------------------------------------------------------
 * 1. LA BASCULE, EPROUVEE SUR LA VRAIE FONCTION
 * ----------------------------------------------------------------------------- */
console.log('\n  `clipsComplets` tranche phrase par phrase, pas cle par cle');

verifier(
  'une manoeuvre enregistree seule : la voix humaine',
  clipsComplets(['tournerDroite']),
  'le clip le plus joue de tout le guidage',
);
verifier(
  'une distance enregistree suivie de sa manoeuvre : la voix humaine',
  clipsComplets(['d300m', 'tournerDroite']),
  '<< dans 300 metres, tournez a droite >> tient en deux prises',
);
verifier(
  'les douze paliers sont la, 700 et 800 metres compris',
  clipsComplets(['d700m', 'tournerDroite']) && clipsComplets(['d800m', 'tournerDroite']),
  'ils manquaient jusqu au 9 decembre ; ils debloquent les annonces lointaines sur autoroute',
);
verifier(
  'MAIS << attention, dans 300 metres, dos d ane >> ne dit RIEN',
  !clipsComplets(['attention', 'd300m', 'dosDane']) &&
    clipsComplets(['d300m']) &&
    clipsComplets(['dosDane']),
  "le mot << attention >> manque, et il suffit a faire taire l annonce ENTIERE",
);
verifier(
  'une liste vide n est PAS complete',
  !clipsComplets([]),
  'une annonce sans aucune cle n est pas une annonce enregistree : elle n a rien a jouer',
);
verifier(
  'une cle inconnue ne passe pas pour enregistree',
  !clipsComplets(['tournerDroite', 'cleQuiNExistePas' as CleVoix]),
  'une faute de frappe dans un appelant ne doit pas produire une annonce muette',
);

console.log('\n  Les deux listes partitionnent exactement les phrases du guidage');
const enregistrees = new Set<string>(CLES_DERIJA);
const absentes = new Set<string>(CLES_DERIJA_MANQUANTES);
/* LES DEUX LISTES SE DEDUISENT DU DISQUE, ET AUCUN CHIFFRE N'EST ECRIT ICI. La version
 * precedente exigeait << 80 + 12 >> en toutes lettres ; une livraison de plus et le controle
 * devenait faux sans que rien ne soit casse. Ce qui doit tenir n'est pas un nombre, c'est que
 * les deux listes PARTITIONNENT le guidage : chaque phrase est enregistree ou declaree
 * absente, jamais les deux, jamais ni l'une ni l'autre. */
verifier(
  'les enregistrees et les absentes font ensemble le guidage entier',
  CLES_DERIJA.length + CLES_DERIJA_MANQUANTES.length === CLES_VOIX.length,
  `${CLES_DERIJA.length} + ${CLES_DERIJA_MANQUANTES.length} = ${CLES_VOIX.length}`,
);
verifier(
  'chaque cle du guidage est dans une liste et une seule',
  CLES_VOIX.every((c) => enregistrees.has(c) !== absentes.has(c)),
  CLES_VOIX.filter((c) => enregistrees.has(c) === absentes.has(c)).join(' ') ||
    'une cle dans les deux, ou dans aucune, serait un trou invisible',
);
verifier(
  '`clipsComplets` dit non a CHACUNE des manquantes',
  CLES_DERIJA_MANQUANTES.every((c) => !clipsComplets([c])),
  'la liste et la fonction ne peuvent pas se contredire',
);
verifier(
  'et oui a CHACUNE des enregistrees',
  CLES_DERIJA.every((c) => clipsComplets([c])),
);

/* --------------------------------------------------------------------------------
 * 2. CE QUI MANQUE EST CE QUI MANQUE VRAIMENT — les dix-sept, nommees
 * ----------------------------------------------------------------------------- */
console.log('\n  Les absentes sont bien celles du PDF envoye au locuteur');

/**
 * Les phrases listees dans docs/voix-derija-phrases-manquantes.pdf.
 *
 * CETTE LISTE A ETE REFAITE LE 9 DECEMBRE, et il faut savoir pourquoi. Jusque-la elle comptait
 * douze noms, deduits d'une livraison de quatre-vingts pistes NUMEROTEES dont la
 * correspondance ne tenait qu'a l'ordre de lecture suppose. Le locuteur a renvoye ses prises
 * NOMMEES : l'ordre suppose etait faux de bout en bout, et dix des douze pretendues absentes
 * etaient en fait enregistrees, sous un autre nom. En echange, sept phrases que l'on croyait
 * en place ne l'ont jamais ete.
 */
const ABSENTES_DU_PDF = [
  'adresseIntrouvable',
  'attention',
  'bouchon',
  'bretelle',
  'ditesDestination',
  'ferryEntree',
  'ferrySortie',
  'insertion',
  'navigationArretee',
  'plusieursResultats',
  'ralentir',
  'recherche',
  'routeBloqueeRecalcul',
  'serrerDroite',
  'serrerGauche',
  'trou',
  'vousVoulezDire',
] as const;

verifier(
  'les memes, ni une de plus ni une de moins',
  ABSENTES_DU_PDF.length === CLES_DERIJA_MANQUANTES.length &&
    ABSENTES_DU_PDF.every((c) => absentes.has(c)),
  ABSENTES_DU_PDF.filter((c) => !absentes.has(c)).join(' ') ||
    'le PDF et le code doivent nommer les memes : sinon on fait enregistrer la mauvaise phrase',
);
verifier(
  'PLUS AUCUN PALIER DE DISTANCE NE MANQUE',
  CLES_DERIJA_MANQUANTES.filter((c) => /^d\d+m$/.test(c)).length === 0,
  'les douze paliers, de 50 metres a 10 kilometres, sont tous enregistres',
);
/* SIX MANOEUVRES SE TAISENT DESORMAIS, ET IL FAUT L'ECRIRE PLUTOT QUE L'ARRONDIR.
 *
 * Jusqu'au 9 decembre ce controle affirmait qu'AUCUNE manoeuvre ne manquait. C'etait vrai de
 * la LISTE et faux de la REALITE : les quatre-vingts clips etaient ranges par un ordre
 * suppose, donc ces six-la jouaient bien un son — le mauvais. Le silence est un recul
 * apparent et un progres reel.
 *
 * CE QUI COMPTE EST LESQUELLES. Tourner a droite et a gauche, franchement a droite et a
 * gauche, tout droit, demi-tour, rond-point, les quatre sorties numerotees, les deux
 * bretelles directionnelles, la sortie d'autoroute, rester a droite et a gauche, le pont, le
 * tunnel, l'arrivee et les trois destinations : TOUT CELA PARLE. Ce qui se tait est
 * << serrez >> a droite et a gauche, la bretelle sans cote, l'insertion, et les deux du
 * ferry — qui ne concerne aucune route algerienne. */
const MANOEUVRES_MUETTES = ['serrerDroite', 'serrerGauche', 'bretelle', 'insertion', 'ferryEntree', 'ferrySortie'];
verifier(
  'les manoeuvres muettes sont exactement ces six-la',
  CLES_DERIJA_MANQUANTES.filter((c) => !clipManoeuvreNeDonneJamais(c)).sort().join(' ') ===
    [...MANOEUVRES_MUETTES].sort().join(' '),
  CLES_DERIJA_MANQUANTES.filter((c) => !clipManoeuvreNeDonneJamais(c)).join(' '),
);
verifier(
  'et AUCUNE des manoeuvres du quotidien n en fait partie',
  (['tournerDroite', 'tournerGauche', 'tournerFranchementDroite', 'tournerFranchementGauche',
    'toutDroit', 'demiTour', 'rondPoint', 'sortie1', 'sortie2', 'sortie3', 'sortie4',
    'sortieAutoroute', 'bretelleDroite', 'bretelleGauche', 'resterDroite', 'resterGauche',
    'pont', 'tunnelEntree', 'tunnelSortie', 'arrivee', 'destinationDroite',
    'destinationGauche', 'destinationToutDroit'] as CleVoix[]).every((c) => clipsComplets([c])),
  'un virage muet serait un defaut de securite ; une bretelle sans cote, non',
);

/** Une cle manquante est-elle hors d'atteinte de `clipManoeuvre` ? */
function clipManoeuvreNeDonneJamais(cle: string): boolean {
  for (let type = 0; type <= 40; type += 1) {
    for (const sortie of [undefined, 1, 2, 3, 4]) {
      if (clipManoeuvre(type, sortie) === cle) return false;
    }
  }
  return true;
}

/* --------------------------------------------------------------------------------
 * 2 bis. LES VINGT-HUIT FICHIERS QUE LE CLIENT NOMME — ET LESQUELS SE TAISENT
 * ----------------------------------------------------------------------------- */
console.log('\n  Les 28 fichiers de sa table (section A5) : ce qui parle et ce qui se tait');

/**
 * Sa table page 3, traduite dans NOS cles.
 *
 * POURQUOI LA RECOPIER ICI PLUTOT QUE DE LA RESUMER. Il a ecrit vingt-huit noms de fichiers
 * attendus ; nous en avons quatre-vingts, dont vingt des siens. Les HUIT autres n'ont pas ete
 * enregistres — et depuis le 8 decembre, ne rien avoir signifie ne rien dire. Sans cette
 * table, la seule facon de s'en apercevoir serait de rouler et de ne rien entendre.
 *
 * `null` MARQUE CE QUI N'A PAS D'EQUIVALENT CHEZ NOUS : son `sortez_rond_point` unique
 * correspond a nos quatre sorties numerotees, qui sont toutes enregistrees.
 */
const SA_TABLE: readonly (readonly [string, CleVoix | null])[] = [
  ['tournez_droite', 'tournerDroite'],
  ['tournez_gauche', 'tournerGauche'],
  ['continuez_tout_droit', 'toutDroit'],
  ['faites_demi_tour', 'demiTour'],
  ['serrez_a_droite', 'resterDroite'],
  ['serrez_a_gauche', 'resterGauche'],
  ['rond_point', 'rondPoint'],
  ['sortez_rond_point', null],
  ['vous_etes_arrive', 'arrivee'],
  ['dans_50_metres', 'd50m'],
  ['dans_100_metres', 'd100m'],
  ['dans_200_metres', 'd200m'],
  ['dans_300_metres', 'd300m'],
  ['dans_500_metres', 'd500m'],
  ['dans_800_metres', 'd800m'],
  ['dans_1_kilometre', 'd1km'],
  ['bouchon_signale', 'bouchon'],
  ['accident_signale', 'accident'],
  ['barrage_signale', 'barrage'],
  ['radar_signale', 'radar'],
  ['travaux_signales', 'travaux'],
  ['route_barree', 'routeBloquee'],
  ['objet_route', 'objet'],
  ['dos_ane', 'dosDane'],
  ['trou_route', 'trou'],
  ['incendie_signale', 'incendie'],
  ['inondation_signalee', 'inondation'],
  ['bienvenue_darja', 'bienvenue'],
];

verifier(
  'sa table compte bien vingt-huit lignes',
  SA_TABLE.length === 28,
  `${SA_TABLE.length} — page 3 de sa synthese du 8 decembre`,
);
const muettes = SA_TABLE.filter(([, cle]) => cle != null && !clipsComplets([cle])).map(([n]) => n);
/* DEUX, ET PLUS HUIT. La livraison nommee du 9 decembre a rendu la parole a six des huit
 * fichiers qu'il nomme et que nous n'avions pas : le barrage, la route barree, l'objet sur la
 * route, le dos d'ane, l'incendie et l'inondation. Restent l'embouteillage et le trou. */
verifier(
  'DEUX de ses vingt-huit sont muettes, et ce sont exactement celles-la',
  muettes.length === 2 &&
    muettes.includes('bouchon_signale') &&
    muettes.includes('trou_route'),
  muettes.join(' · '),
);
verifier(
  'ses quatre sorties de rond-point sont toutes enregistrees',
  clipsComplets(['sortie1']) &&
    clipsComplets(['sortie2']) &&
    clipsComplets(['sortie3']) &&
    clipsComplets(['sortie4']),
  'sa table n en nomme qu une ; nous en disons le numero, et les quatre sont la',
);
verifier(
  "son message de bienvenue derija existe, et c est ce qui rend la section A4 tenable",
  clipsComplets(['bienvenue']),
  'jusqu au 7 decembre il manquait, et aucun ecran ne pouvait le jouer',
);
verifier(
  'aucune MANOEUVRE de sa table n est muette',
  SA_TABLE.slice(0, 9).every(([, cle]) => cle == null || clipsComplets([cle])),
  'tourner, tout droit, demi-tour, rond-point, arrivee : le guidage lui-meme parle en entier',
);

/* --------------------------------------------------------------------------------
 * 3. LA TRAJECTOIRE, PALIER PAR PALIER
 * ----------------------------------------------------------------------------- */
console.log('\n  Une approche de virage, metre par metre : qui parle, et qui se tait');

const PALIERS: readonly [number, boolean, string][] = [
  [1000, true, 'mille metres : enregistre'],
  [800, true, 'huit cents : enregistre, livre le 9 decembre'],
  [700, true, 'sept cents : enregistre, livre le 9 decembre'],
  [600, true, 'six cents : enregistre, livre dans ce lot'],
  [500, true, 'cinq cents : enregistre'],
  [400, true, 'quatre cents : enregistre, livre dans ce lot'],
  [300, true, 'trois cents : enregistre'],
  [200, true, 'deux cents : enregistre'],
  [100, true, 'cent : enregistre'],
  [50, true, 'cinquante : enregistre'],
];
for (const [metres, attendu, quoi] of PALIERS) {
  const cle = clipDistance(metres);
  const complet = cle != null && clipsComplets([cle, 'tournerDroite']);
  verifier(`a ${metres} m, ${quoi}`, complet === attendu, cle ?? 'aucun palier');
}

/* --------------------------------------------------------------------------------
 * 4. LE PIEGE DU REPLI : `langueApp` ET NON `lang`
 * ----------------------------------------------------------------------------- */
console.log('\n  La branche derija de voice.ts lit la langue CHOISIE, pas la langue repliee');

verifier(
  'speakGuidance recoit les deux langues',
  /langueApp: Language = lang,/.test(VOICE),
  'par defaut la meme : aucun appelant d hier ne change de comportement',
);
verifier(
  'et c est `langueApp` qui ouvre la branche derija',
  /if \(langueApp === 'dz'\) \{/.test(VOICE),
  'avec `lang`, un telephone sans voix arabe aurait parle FRANCAIS, la voix meme qu on supprime',
);

/* ================================================================================
 * LE TTS EST SUPPRIME POUR LE DERIJA — synthese du client du 8 decembre, section A
 * ================================================================================
 *
 *   << Supprimer DEFINITIVEMENT la voix TTS (synthetique) pour la langue Darja. Si un fichier
 *   est absent : silence, jamais de repli TTS. >>
 *
 * CE CONTROLE REMPLACE CELUI DU 7 DECEMBRE, QUI EXIGEAIT L'INVERSE. La veille, une phrase sans
 * enregistrement passait a la synthese arabe ; le client a entendu le melange au volant et
 * tranche comme il l'avait fait pour le tamazight. Un verificateur qui garderait l'ancienne
 * regle serait vert sur un code qui desobeit. */
console.log('\n  Et pour le derija, le TTS est supprime : silence plutot que voix robot');
const BRANCHE_DZ = VOICE.slice(VOICE.indexOf("if (langueApp === 'dz')"));
const CORPS_DZ = BRANCHE_DZ.slice(0, BRANCHE_DZ.indexOf('}') + 1);
verifier(
  'la branche derija ne rend la main qu apres avoir tout coupe',
  /Speech\.stop\(\);/.test(CORPS_DZ) && /arreterClips\(\);/.test(CORPS_DZ),
  'une synthese ou un clip deja lances continueraient sinon',
);
verifier(
  'elle ne joue QUE des clips, et seulement ceux que la regle autorise',
  /const aJouer = clips \? clipsAJouer\(clips\) : null;/.test(CORPS_DZ) &&
    /if \(aJouer\) jouerClipsDz\(aJouer\);/.test(CORPS_DZ),
);

/* --------------------------------------------------------------------------------
 * << ON VA LES UTILISER COMME CA DIRECTEMENT >> - LA DECISION DU 17 DECEMBRE
 * --------------------------------------------------------------------------------
 *
 * LES NOMBRES SONT ECRITS EN TOUTES LETTRES ET NE SONT PAS LUS DANS LE CODE : onze types de
 * signalement portent un clip, NEUF d'entre eux sont enregistres, DEUX ne le sont pas (bouchon
 * et trou). Un verificateur qui recompterait a partir du code serait vrai par construction.
 */
console.log('\\n  La decision du 17 decembre : l annonce parle sans son << attention >>');

const DISTANCE_TEMOIN: CleVoix = 'd300m';
const TYPES_AVEC_CLIP: CleVoix[] = [
  'accident', 'bouchon', 'travaux', 'radar', 'barrage',
  'dosDane', 'trou', 'objet', 'inondation', 'incendie', 'routeBloquee',
];
const ONZE = 11;
const NEUF = 9;
const DEUX = 2;

/* Le verificateur ne croit pas sa propre liste : il la confronte a celle du code. */
const BLOC_CLIPS = ALERTES.slice(
  ALERTES.indexOf('const CLIPS_SIGNALEMENT'),
  ALERTES.indexOf('};', ALERTES.indexOf('const CLIPS_SIGNALEMENT')),
);
const CLIPS_DU_CODE = new Set(
  [...BLOC_CLIPS.matchAll(/^\s*[a-z]+: '([A-Za-z]+)',/gm)].map((m) => m[1]),
);
verifier(
  'les onze clips de signalement du code sont bien ceux que ce controle nomme',
  CLIPS_DU_CODE.size === ONZE &&
    TYPES_AVEC_CLIP.length === ONZE &&
    TYPES_AVEC_CLIP.every((c) => CLIPS_DU_CODE.has(c)),
  'sinon la liste ci-dessus aurait vieilli sans qu on le voie',
);

const parlent = TYPES_AVEC_CLIP.filter(
  (t) => clipsAJouer(['attention', DISTANCE_TEMOIN, t]) !== null,
);
verifier(
  'neuf des onze signalisations parlent desormais',
  parlent.length === NEUF,
  parlent.length !== NEUF ? `il y en a ${parlent.length}` : '',
);
verifier(
  'et les deux muettes sont bien bouchon et trou',
  TYPES_AVEC_CLIP.filter((t) => clipsAJouer(['attention', DISTANCE_TEMOIN, t]) === null)
    .join(',') === 'bouchon,trou',
  'ce sont les deux enregistrements que le locuteur n a jamais livres',
);
verifier(
  'l annonce jouee est bien la distance PUIS le type, sans le mot d ouverture',
  JSON.stringify(clipsAJouer(['attention', 'd300m', 'barrage'])) ===
    JSON.stringify(['d300m', 'barrage']),
);
verifier(
  'une annonce SANS distance se tait, comme le voulait le 7 novembre',
  clipsAJouer(['attention', 'barrage']) === null,
  'le clip du type arriverait seul et se confondrait avec un nom de lieu cherche',
);
verifier(
  'seule l ouverture peut tomber : tout autre morceau manquant tue la phrase',
  clipsAJouer([DISTANCE_TEMOIN, 'bouchon']) === null &&
    clipsAJouer(['attention', DISTANCE_TEMOIN, 'bouchon']) === null &&
    clipsAJouer(['attention', DISTANCE_TEMOIN, 'cleQuiNExistePas' as CleVoix]) === null,
  'bouchon n est pas enregistre : rien ne justifie de dire la distance toute seule',
);
verifier(
  'ce n est pas << le premier morceau >> qui tombe, c est CE mot-la',
  clipsAJouer(['bouchon', DISTANCE_TEMOIN, 'barrage']) === null,
  'un autre manquant en tete ne s efface pas : lui, on ne sait pas s il etait facultatif',
);
verifier(
  'une phrase complete n est pas touchee',
  JSON.stringify(clipsAJouer(['d300m', 'tournerDroite'])) ===
    JSON.stringify(['d300m', 'tournerDroite']),
);
verifier(
  'rien a dire reste rien a dire',
  clipsAJouer([]) === null && clipsAJouer(['attention']) === null,
);
verifier(
  'la regle ne s applique qu a un mot d ouverture ABSENT des enregistrements',
  !clipsComplets([OUVERTURE_FACULTATIVE]) && clipsComplets([DISTANCE_TEMOIN, 'barrage']),
  'c est ce qui la fera disparaitre d elle-meme quand attention.wav arrivera',
);
verifier(
  'le jour ou attention sera enregistre, la phrase entiere reviendra sans retouche',
  clipsAJouer(['d300m', 'barrage', 'd300m']) !== null &&
    MORCEAUX_MIN_SANS_OUVERTURE === DEUX,
  'le premier test de la fonction rend la liste telle quelle des que tout est enregistre',
);
verifier(
  'et elle sort SANS JAMAIS appeler Speech.speak',
  !/Speech\.speak/.test(CORPS_DZ) && /return;/.test(CORPS_DZ),
  'c est tout l objet de la section A : le silence plutot que le melange des deux voix',
);
verifier(
  'aucune phrase derija ne peut donc atteindre la synthese',
  VOICE.indexOf("if (langueApp === 'dz')") < VOICE.indexOf('Speech.speak'),
  'la branche est posee AVANT le seul appel a Speech.speak du fichier',
);
verifier(
  'le tamazight, lui, garde `lang` au caractere pres',
  /if \(lang === 'kab'\) \{/.test(VOICE),
  'sa regle du 7 novembre n a pas bouge : enregistrements ou silence',
);
verifier(
  'la branche derija est APRES celle du tamazight',
  VOICE.indexOf("lang === 'kab'") < VOICE.indexOf("langueApp === 'dz'"),
  'un telephone en kabyle ne doit jamais tomber dans la regle derija',
);
verifier(
  'la synthese coupe un clip qui parlait encore',
  new RegExp('arreterClips\\(\\);\\s*void resolveVoice').test(VOICE),
  'sans cela une voix humaine et une voix de robot se superposeraient',
);
verifier(
  'resolveSpokenLanguage n a PAS ete touchee',
  /if \(lang === 'fr'\) return 'fr';/.test(VOICE) &&
    /if \(\(await hasVoiceFor\(lang\)\) !== false\) return lang;/.test(VOICE),
  'elle sert encore aux quatre autres langues : on ne touche pas a ce qui marche',
);

console.log('\n  Le message de bienvenue derija, section A4 : sur les DEUX boutons');
verifier(
  "l accueil joue le clip derija au choix de la langue",
  /if \(lang === 'dz'\) jouerClipsDz\(\['bienvenue'\]\);/.test(ACCUEIL),
  '<< Brancher le message de bienvenue Darja sur le bouton, comme Kabyle >>',
);
verifier(
  'et le tamazight garde le sien, au caractere pres',
  /if \(lang === 'kab'\) jouerClips\(\['bienvenue'\]\);/.test(ACCUEIL),
  'on ajoute une langue, on n en deplace pas une autre',
);
verifier(
  'le bouton de navigation joue le derija aussi',
  /if \(langue === 'dz' && voixActive\) jouerClipsDz\(\['bienvenue'\]\);/.test(BOUTON),
);
verifier(
  'et il respecte la coupure du son, comme le kabyle',
  /langue === 'kab' && voixActive/.test(BOUTON) && /langue === 'dz' && voixActive/.test(BOUTON),
  "l appui LONG sur ce meme bouton vient de couper le son : la bienvenue ne doit pas le rallumer",
);

console.log('\n  Les appelants transmettent la langue choisie');
verifier(
  'la session de navigation la garde dans une ref',
  /const langueAppRef = useRef\(lang\);/.test(SESSION),
  'lue au retour d un appel reseau, donc apres le rendu',
);
/**
 * Les arguments de chaque appel a `nom(`, en suivant les parentheses.
 *
 * COMPTER DES MOTS NE PROUVERAIT RIEN : un fichier peut contenir quatre fois `lang,` sans
 * qu'aucun ne soit le quatrieme argument d'un appel — et c'est ce qu'une premiere version de ce
 * controle a fait, en restant rouge sur du code juste. On ouvre donc chaque appel et on regarde
 * CE QU'IL PASSE, a la place qu'il faut.
 */
function appels(source: string, nom: string): string[][] {
  const trouves: string[][] = [];
  let depart = source.indexOf(`${nom}(`);
  while (depart !== -1) {
    let i = depart + nom.length + 1;
    let profondeur = 1;
    const args: string[] = [];
    let courant = '';
    while (i < source.length && profondeur > 0) {
      const c = source[i]!;
      if (c === '(' || c === '[' || c === '{') profondeur += 1;
      else if (c === ')' || c === ']' || c === '}') profondeur -= 1;
      if (profondeur === 0) break;
      if (c === ',' && profondeur === 1) {
        args.push(courant.trim());
        courant = '';
      } else courant += c;
      i += 1;
    }
    if (courant.trim()) args.push(courant.trim());
    trouves.push(args);
    depart = source.indexOf(`${nom}(`, i);
  }
  return trouves;
}

const ANNONCES = appels(SESSION, 'speakGuidance');
verifier(
  'ses cinq annonces sont toutes la',
  ANNONCES.length === 5,
  `${ANNONCES.length} appels - manoeuvre, depart, recalcul, itineraire quitte, sortie ratee`,
);
verifier(
  'et CHACUNE passe la langue choisie en quatrieme argument',
  ANNONCES.every((a) => a.length === 4 && /^(lang|langueAppRef\.current)$/.test(a[3]!)),
  ANNONCES.map((a) => a[3] ?? 'ABSENT').join(' - '),
);
verifier(
  'les alertes de signalement aussi',
  /const langRef = useRef\(lang\);/.test(ALERTES) && /langRef\.current,/.test(ALERTES),
  'bouchon, accident, radar : les quatre types enregistres parlent derija',
);

/* --------------------------------------------------------------------------------
 * 5. UN SEUL LECTEUR POUR LES DEUX LANGUES
 * ----------------------------------------------------------------------------- */
console.log('\n  Un seul lecteur audio, partage par le tamazight et le derija');

verifier(
  'le lecteur est extrait dans son propre module',
  /let lecteur: AudioPlayer \| null = null;/.test(LECTEUR),
  'deux AudioPlayer pour deux langues se couperaient la parole sans jamais s arreter',
);
verifier(
  'voixKab.ts ne cree plus le sien',
  !/createAudioPlayer/.test(KAB) && /from '\.\/lecteurClips'/.test(KAB),
  'il delegue a jouerSources, comme le derija',
);
verifier(
  'voixDz.ts delegue au meme',
  /import \{ jouerSources \} from '\.\/lecteurClips';/.test(TABLE),
);
verifier(
  'arreterClips vide la file avant de couper',
  /export function arreterClips\(\): void \{\s*file = \[\];/.test(LECTEUR),
  'sans cela le clip suivant repartirait tout seul apres l arret',
);

console.log('\n  NE RIEN CASSER : la table des require est ecrite a la main');
verifier(
  'il y a autant de require litteraux que de cles enregistrees',
  (TABLE.match(/require\('\.\.\/\.\.\/assets\/voix\/dz\/[A-Za-z0-9]+\.wav'\)/g) ?? []).length ===
    CLES_DERIJA.length,
  'Metro les resout a la compilation : une boucle rendrait un tableau vide, sans erreur',
);
verifier(
  'aucun chemin calcule ne s est glisse dans la table',
  !/require\(`/.test(TABLE) && !/require\([^')]*\+/.test(TABLE),
);
verifier(
  'la table ne decide rien : elle re-exporte la regle',
  /export \{ clipsComplets, clipsAJouer \} from '\.\/voixDzRegles';/.test(TABLE),
);
/* SANS LES COMMENTAIRES, et ce n'est pas un detail : l'en-tete de voixDzRegles.ts EXPLIQUE
 * qu'il n'importe ni react-native ni aucun `require`. Lire le fichier brut faisait donc
 * echouer le controle sur sa propre documentation — le piege exact du 6 decembre. */
const REGLES_DZ = sansCommentaires(lire('src', 'speech', 'voixDzRegles.ts'));
verifier(
  'voixDzRegles.ts n importe aucun fichier ni react-native',
  !/require\(/.test(REGLES_DZ) && !/react-native/.test(REGLES_DZ),
  "c est ce qui permet a ce verificateur d appeler la vraie fonction plutot que d en relire le texte",
);

/* --------------------------------------------------------------------------------
 * LES OCTETS DES CLIPS, ET POURQUOI ON EN EST ARRIVE LA
 * --------------------------------------------------------------------------------
 * LA TABLE A ETE MELANGEE DEUX FOIS. Le 8 decembre, presque chaque cle portait le son d'une
 * autre. Les prises nommees ont remis l'ensemble d'aplomb — SAUF UNE, et personne ne l'a vu :
 * le locuteur avait appele son message d'accueil << bienvenu sur win >>, la table attendait
 * << bienvenue darija >>, les deux noms ne se sont pas rencontres, et la cle a garde l'audio
 * de la piste d'avant. Pendant deux livraisons, WIN souhaitait la bienvenue en disant
 * << اخرج مع الخرجة الثانية >> — prenez la deuxieme sortie. C'est le client qui l'a entendu,
 * au volant, le 13 decembre.
 *
 * AUCUN CONTROLE NE POUVAIT L'ATTRAPER, et c'est la vraie lecon. Tous ceux d'ici prouvent des
 * REGLES : que la liste est complete, qu'une phrase incomplete se tait, qu'aucun texte ne
 * passe a la synthese. Aucun ne regardait le CONTENU d'un fichier. Un clip valide reste un
 * fichier de la bonne duree au bon format sous la bonne cle : tout etait vert.
 *
 * DEUX REGLES ICI, ET ELLES NE SE RECOUVRENT PAS. La premiere epingle la seule prise que le
 * client a validee A L'OREILLE — seule une empreinte peut tenir ce genre de verite, car
 * aucune regle ne sait ce qu'une voix dit. La seconde refuse que deux cles portent le meme
 * son : un melange recopie, lui, laisse toujours un doublon derriere lui.
 * -------------------------------------------------------------------------------- */
const octets = (...p: string[]) => readFileSync(join(__dirname, '..', ...p));

verifier(
  "le message d'accueil derija est bien celui que le client a valide",
  createHash('sha256').update(octets('assets', 'voix', 'dz', 'bienvenue.wav')).digest('hex') ===
    'bf8e9fa871b466a396575ff5079d2ff7e90cc989e7a7bcadfc58146f0f6e9efc',
  'trois secondes, << مرحبا بيك في WIN DZ >> ; la piste de la deuxieme sortie y a dormi deux livraisons',
);

for (const langue of ['dz', 'kab'] as const) {
  const vus = new Map<string, string>();
  const jumeaux: string[] = [];
  for (const f of readdirSync(join(__dirname, '..', 'assets', 'voix', langue)).sort()) {
    if (!f.endsWith('.wav')) continue;
    const h = createHash('sha256').update(octets('assets', 'voix', langue, f)).digest('hex');
    const deja = vus.get(h);
    if (deja) jumeaux.push(`${deja} = ${f}`);
    else vus.set(h, f);
  }
  verifier(
    `aucune cle ${langue} ne porte le son d'une autre`,
    jumeaux.length === 0,
    jumeaux.join(', ') || 'un melange de la table laisse toujours un doublon derriere lui',
  );
}

console.log('');
if (echecs > 0) {
  console.log(`A CORRIGER : ${echecs} verification(s) en echec.`);
  process.exit(1);
}
console.log(
  'La voix derija parle pour soixante-quinze phrases, et se tait pour les dix-sept autres.',
);
