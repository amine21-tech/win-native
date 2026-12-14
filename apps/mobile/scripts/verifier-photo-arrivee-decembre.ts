/**
 * ================================================================================
 * LA PHOTO DE L'ADRESSE À L'ARRIVÉE — document « Photo à l'arrivée », décembre 2026
 * ================================================================================
 *
 *   << Quand on navigue vers une adresse enregistree par un utilisateur WIN (normale ou VIP)
 *   et qu'elle a des photos, l'arrivee montre la MEME PHOTO QUE CELLE DE LA FICHE a la place
 *   du simple drapeau. Cette fonction etait prevue en page 3 de "Fleches v2" mais n'a jamais
 *   ete reprise : ce document la remet en place, avec un design plus moderne. >>
 *
 * ================================================================================
 * << N'A JAMAIS ETE REPRISE >> — ET POURTANT ELLE EXISTAIT
 * ================================================================================
 *
 * ELLE ETAIT LA DEPUIS << FLECHES V2 >>, AVEC SON VERROU, SON HYSTERESIS ET SON VERIFICATEUR.
 * Ce qui manquait n'etait pas le code : c'etait la DISTANCE. Cinquante metres, soit quatre
 * secondes a cinquante kilometres par heure, et seulement si l'on roulait jusqu'au point
 * exact. Le client a teste, n'a rien vu, et a conclu que rien n'avait ete fait. Il avait
 * raison sur le fond : UNE FONCTION QU'ON NE VOIT JAMAIS NE VAUT PAS MIEUX QU'UNE FONCTION
 * QUI N'EXISTE PAS.
 *
 * C'est pour cela que ce verificateur commence par les seuils, et non par le dessin.
 *
 * ================================================================================
 * CE QU'IL EPROUVE
 * ================================================================================
 *
 * Les regles pures se REJOUENT (prechargement, carte reduite, choix et ordre des photos) ;
 * le dessin se LIT dans les fichiers, faute de pouvoir monter un ecran dans un terminal.
 * Les deux sont marques comme tels, pour que personne ne prenne un motif trouve dans du
 * texte pour une preuve de comportement.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ARRIVEE_PHOTO_M,
  ARRIVEE_PHOTO_OUBLI_M,
  ARRIVEE_PRECHARGE_M,
  ARRIVEE_REDUITE_MANOEUVRE_M,
  carteReduiteParManoeuvre,
  doitPrechargerPhoto,
  photosDuLieuALArrivee,
} from '../src/place/photoArrivee';
import type { PlacePhoto } from '../src/shared';

let fautes = 0;
function verifier(nom: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok   ' : 'ECHEC'} ${nom}${detail ? `  - ${detail}` : ''}`);
  if (!ok) fautes += 1;
}

const lire = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8');
const sansCommentaires = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

const REGLE = lire('src', 'place', 'photoArrivee.ts');
const CARTE = sansCommentaires(lire('src', 'components', 'PhotoArrivee.tsx'));
const PIN = sansCommentaires(lire('src', 'components', 'PinPhotoDestination.tsx'));
const ECRAN = sansCommentaires(lire('app', 'index.tsx'));
const PANNEAU = sansCommentaires(lire('src', 'components', 'PanneauDirection.tsx'));
const BANDEAU = sansCommentaires(lire('src', 'components', 'NavigationOverlay.tsx'));
const ARRIVEE = lire('src', 'navigation', 'arrivee.ts');

const PH = (p: Partial<PlacePhoto> & { id: string }): PlacePhoto => ({
  url: `https://win.dz/${p.id}.jpg`,
  thumbUrl: null,
  credit: null,
  position: 0,
  ...p,
});

console.log('\n==============================================================================');
console.log('LA PHOTO DE L ADRESSE A L ARRIVEE — document de decembre 2026');
console.log('==============================================================================');

/* ------------------------------------------------------------------
 * 1. LES DISTANCES — c'est ici que la fonction etait invisible.
 * ------------------------------------------------------------------ */
console.log('\n  LES DISTANCES, ET POURQUOI ELLES ONT DOUBLE');
verifier(
  '<< La carte photo s affiche a 100 m (au lieu de 50 m dans Fleches v2) >>',
  ARRIVEE_PHOTO_M === 100,
  `${ARRIVEE_PHOTO_M} m — a 50 m, << environ 4 secondes : trop court pour reconnaitre le lieu >>`,
);
verifier(
  '<< s eloigne de plus de 100 m >> : cent de PLUS que le seuil d affichage',
  ARRIVEE_PHOTO_OUBLI_M === ARRIVEE_PHOTO_M + 100,
  'son code dit `100f + 100f` ; un seul seuil ferait clignoter la carte',
);
verifier(
  '<< On precharge la photo a 500 m de la destination >>',
  ARRIVEE_PRECHARGE_M === 500,
  `${ARRIVEE_PRECHARGE_M} m`,
);
verifier(
  '<< Si une manoeuvre est annoncee dans les 30 m, la carte se reduit >>',
  ARRIVEE_REDUITE_MANOEUVRE_M === 30,
  `${ARRIVEE_REDUITE_MANOEUVRE_M} m`,
);
verifier(
  'le prechargement arrive LARGEMENT avant l affichage',
  ARRIVEE_PRECHARGE_M >= ARRIVEE_PHOTO_M * 2,
  'sinon la carte s ouvrirait sur un cadre gris, que son document interdit',
);

/* ------------------------------------------------------------------
 * 2. LE PRECHARGEMENT ET LA CARTE REDUITE, REJOUES.
 * ------------------------------------------------------------------ */
console.log('\n  REJOUE : quand demande-t-on la photo, quand la carte se range-t-elle');
verifier(
  'a six cents metres on ne demande rien',
  !doitPrechargerPhoto(600),
  'le conducteur peut encore changer d avis',
);
verifier('a cinq cents metres PILE on precharge', doitPrechargerPhoto(500), 'borne incluse');
verifier('a cent metres on precharge toujours', doitPrechargerPhoto(100));
verifier(
  'sans distance connue, on ne precharge pas',
  !doitPrechargerPhoto(null),
  'un GPS qui n a pas encore repondu ne doit pas lancer de telechargement',
);

verifier(
  'aucune manoeuvre annoncee : la carte reste entiere',
  !carteReduiteParManoeuvre(null),
  'c est le piege : `null` veut dire AUCUN virage, et non un virage a zero metre',
);
verifier(
  'un virage a deux cents metres ne reduit rien',
  !carteReduiteParManoeuvre(200),
);
verifier(
  'un virage a trente metres PILE reduit la carte',
  carteReduiteParManoeuvre(30),
  '<< la fleche et la voix ne sont pas genees >>',
);
verifier('un virage a cinq metres aussi', carteReduiteParManoeuvre(5));

/* ------------------------------------------------------------------
 * 3. LA MEME PHOTO QUE LA FICHE, ET TOUTES LES AUTRES DERRIERE.
 * ------------------------------------------------------------------ */
console.log('\n  REJOUE : << la meme que dans la fiche >>, puis les autres');
verifier(
  'la photo de tete est celle que la fiche montre en premier',
  photosDuLieuALArrivee([
    PH({ id: 'troisieme', position: 2, createdAt: '2026-12-01T10:00:00Z' }),
    PH({ id: 'principale', position: 0, createdAt: '2026-01-01T10:00:00Z' }),
    PH({ id: 'deuxieme', position: 1 }),
  ])[0]?.id === 'principale',
  'MEME la plus ancienne : << pour ne jamais afficher deux photos differentes >>',
);
verifier(
  '<< Les autres sont visibles en glissant >> : la liste entiere est rendue, dans l ordre',
  photosDuLieuALArrivee([
    PH({ id: 'c', position: 2 }),
    PH({ id: 'a', position: 0 }),
    PH({ id: 'b', position: 1 }),
  ])
    .map((p) => p.id)
    .join(',') === 'a,b,c',
);
verifier(
  'les photos de l administration ne sont dans AUCUNE page du carousel',
  photosDuLieuALArrivee([
    PH({ id: 'admin1', position: 0, communaute: false }),
    PH({ id: 'win', position: 1, communaute: true }),
    PH({ id: 'admin2', position: 2, communaute: false }),
  ])
    .map((p) => p.id)
    .join(',') === 'win',
  '<< la source est uniquement la communaute WIN >> — et pas seulement pour la premiere',
);
verifier(
  'une adresse sans photo rend une liste vide, et non une page blanche',
  photosDuLieuALArrivee([]).length === 0 &&
    photosDuLieuALArrivee(null).length === 0 &&
    photosDuLieuALArrivee(undefined).length === 0,
  '<< Sans photo : comportement actuel, inchange. Aucune carte vide. >>',
);

/* ------------------------------------------------------------------
 * 4. LA CARTE — lu dans le fichier, et dit comme tel.
 * ------------------------------------------------------------------ */
console.log('\n  LU DANS LE FICHIER : ce que la carte contient');
verifier(
  '<< points sous l image >>, et seulement s il y a plusieurs photos',
  /photos\.length > 1 \? \(/.test(CARTE) && /styles\.pointActif/.test(CARTE),
  'un point unique ferait croire a un bouton',
);
verifier(
  'le glissement est pagine, une photo par page',
  /pagingEnabled/.test(CARTE) && /onMomentumScrollEnd/.test(CARTE),
  'l index est retenu a la FIN du mouvement, sinon les points sauteraient au moindre frottement',
);
verifier(
  '<< pastille or "VIP" si adresse VIP >>',
  /vip \? \(/.test(CARTE) && /place\.vipBadge/.test(CARTE) && /gold300/.test(CARTE),
  'l or vient du theme (#F0B429), et non d un code recopie',
);
verifier(
  'la forme reduite existe, et elle abandonne tout ce qui se LIT',
  /if \(reduite\)/.test(CARTE) && /styles\.vignette/.test(CARTE),
  'ni carousel, ni points, ni mention : un dernier virage vaut mieux qu une belle facade',
);
verifier(
  'l age affiche suit la photo qu on REGARDE, et non la premiere',
  /agePhoto\(courante\.createdAt/.test(CARTE),
  'sinon << il y a 2 jours >> parlerait d une autre image que celle a l ecran',
);
verifier(
  'une liste vide ne dessine rien du tout',
  /if \(!premiere\) return null;/.test(CARTE),
  '<< pas de cadre vide >>',
);

console.log('\n  LU DANS LE FICHIER : le pin de la carte');
verifier(
  '<< Le pin de destination devient un pin avec miniature de la photo >>',
  /Marker/.test(PIN) && /thumbUrl \?\? photo\.url/.test(PIN),
);
verifier(
  '<< rond borde d or >>',
  /borderRadius: 27/.test(PIN) && /borderColor: OR/.test(PIN) && /gold300/.test(PIN),
);
verifier(
  'il est ancre par sa POINTE, comme l epingle qu il remplace',
  /anchor="bottom"/.test(PIN),
  'un rond centre sur le point paraitrait decale d une vingtaine de metres a l arrivee',
);
verifier(
  'il REMPLACE l epingle verte au lieu de s y ajouter',
  /if \(!navDestination \|\| navDestination\.photo\) return \{ type: 'FeatureCollection', features: \[\] \};/.test(
    ECRAN,
  ) && /pinPhoto && navDestination \?/.test(ECRAN),
  'sinon on verrait les deux l une sur l autre',
);
verifier(
  '<< Sans photo : pin vert actuel >>',
  /const pinPhoto = navigating && navDestination\?\.photo \? navDestination\.photo : null;/.test(
    ECRAN,
  ),
  'pas de photo, pas de Marker : la carte retrouve exactement son dessin d avant',
);

console.log('\n  LU DANS LE FICHIER : le branchement dans l ecran de carte');
verifier(
  'le prechargement est bien appele avec la distance a la destination',
  /doitPrechargerPhoto\(distanceDestinationM\)/.test(ECRAN) && /Image\.prefetch\(url\)/.test(ECRAN),
);
verifier(
  'il ne redemande pas la meme image a chaque mesure GPS',
  /prechargeeRef\.current === url/.test(ECRAN),
  'l effet se rejoue chaque seconde : sans memoire, cinq cents telechargements',
);
verifier(
  'un reseau coupe ne fait pas tomber l ecran',
  /\.catch\(\(\) => \{\}\)/.test(ECRAN),
  '<< Reseau coupe a 500 m : pas de cadre vide >>',
);
verifier(
  'la reduction est branchee sur la VRAIE distance a la manoeuvre',
  /carteReduiteParManoeuvre\(\s*nav\.nextManeuver \? nav\.distanceToNextManeuverM : null,?\s*\)/.test(
    ECRAN,
  ),
);
verifier(
  'la carte recoit la liste, le VIP et la forme reduite',
  /photos=\{navDestination\.photos\}/.test(ECRAN) &&
    /vip=\{navDestination\.vip === true\}/.test(ECRAN) &&
    /reduite=\{photoArriveeReduite\}/.test(ECRAN),
);
verifier(
  'le verrou compte les photos, et non une photo unique',
  /aUnePhoto: \(navDestination\?\.photos\?\.length \?\? 0\) > 0/.test(ECRAN),
);

console.log('\n  NE RIEN CASSER');
verifier(
  'photoArrivee.ts n importe toujours rien de react-native',
  !/from 'react-native'/.test(REGLE),
  'c est ce qui permet de rejouer ses seuils dans un terminal',
);
verifier(
  'navigation/arrivee.ts n importe rien non plus',
  !/^import /m.test(ARRIVEE),
  'la reponse a << etes-vous arrive >> doit pouvoir etre rejouee en terminal',
);

console.log('\n  LU DANS LES FICHIERS — << VOUS ETES ARRIVE >> ET << TERMINER >> DANS LA CARTE');
/* ================================================================================
 * LA REGLE A CHANGE DE CAMP LE 14 DECEMBRE
 * ================================================================================
 *
 * Elle exigeait l'ABSENCE de la phrase dans la carte, parce que PanneauDirection l'ecrivait
 * deja vingt points dessous. Le client a tranche l'inverse : << Sa maquette remet "Vous etes
 * arrive" et un bouton "Terminer" dans la carte. Je garde le meme design de la demande. >>
 *
 * CE QU'ON PROUVE N'EST DONC PLUS L'ABSENCE MAIS L'UNICITE, et c'est une regle plus forte :
 * la phrase doit etre ECRITE dans la carte, et le panneau doit se TAIRE quand la carte est la.
 * Les deux moities ensemble, sans quoi le conducteur lit la nouvelle deux fois — ou pas du
 * tout, ce qui serait pire. */
verifier(
  'la carte ecrit << Vous etes arrive >>, et seulement a l arrivee',
  /\{arrivee \? \(/.test(CARTE) && /t\('nav\.arrived'\)/.test(CARTE),
  'la carte s ouvre a cent metres ; la phrase ne vient qu au bout',
);
verifier(
  'elle porte le bouton << Terminer >>, qui appelle onTerminer',
  /\{arrivee && onTerminer \? \(/.test(CARTE) &&
    /onPress=\{onTerminer\}/.test(CARTE) &&
    /t\('trip\.close'\)/.test(CARTE),
  'le meme mot et la meme action que le << Terminer >> du resume de trajet',
);
/* LE BOUTON EST HORS DE LA ZONE DE L'IMAGE, et on le prouve en regardant ce qui separe les
 * deux dans le fichier : entre l'ouverture de `zonePhoto` et le bouton, il doit y avoir le
 * `</View>` qui la referme. S'il manquait, le bouton serait DANS la zone, pose sur une photo
 * qui glisse, et le doigt qui fait glisser le declencherait. */
const DEBUT_ZONE = CARTE.indexOf('<View style={styles.zonePhoto}>');
const DEBUT_BOUTON = CARTE.indexOf('{arrivee && onTerminer ? (');
/* ON COMPTE LES BALISES, ON NE CHERCHE PAS UN `</View>` QUELCONQUE. Un simple `includes` etait
 * trop faible : la zone de l'image contient elle-meme trois `<View>` (la pastille VIP, la
 * legende, les points), donc un `</View>` s'y trouve forcement, meme quand celui de la zone a
 * ete efface. La mutation passait au travers. On suit donc la PROFONDEUR : elle doit etre
 * revenue a zero a l'endroit du bouton, c'est-a-dire que la zone est refermee. */
const profondeurAu = (fin: number): number => {
  let d = 0;
  for (const b of CARTE.slice(DEBUT_ZONE, fin).matchAll(/<View\b[^>]*?(\/)?>|<\/View>/g)) {
    if (b[0] === '</View>') d -= 1;
    else if (b[1] !== '/') d += 1;
  }
  return d;
};
verifier(
  'le bouton est SOUS la photo, hors de la zone ou glisse le carousel',
  DEBUT_ZONE >= 0 && DEBUT_BOUTON > DEBUT_ZONE && profondeurAu(DEBUT_BOUTON) === 0,
  'un bouton pose sur une photo qui glisse se declenche au doigt qui faisait glisser',
);
verifier(
  'la legende et les points restent bornes a la zone de la photo',
  /<View style=\{styles\.zonePhoto\}>/.test(CARTE) &&
    /zonePhoto: \{ position: 'relative' \}/.test(CARTE),
  'sans ce bloc, la legende descendrait se coller au bas du bouton',
);
verifier(
  'PanneauDirection se TAIT a l arrivee quand la carte porte la phrase',
  /if \(arriveeAilleurs && arrived\) return null;/.test(PANNEAU) &&
    /arriveeAilleurs = false,/.test(PANNEAU),
  'par defaut il la garde : sans photo, l affichage est celui d avant decembre',
);
verifier(
  'et c est le bandeau qui le lui dit, d apres la presence de la carte',
  /arriveeAilleurs=\{photoArrivee != null\}/.test(BANDEAU),
  'la carte n existe que pour une adresse WIN qui a une photo',
);

console.log('\n  LU DANS LES FICHIERS — UNE SEULE REPONSE A << ETES-VOUS ARRIVE >>');
/* DEUX FICHIERS QUI REPONDENT CHACUN DE SON COTE FINISSENT PAR NE PLUS DIRE LA MEME CHOSE.
 * Le bandeau ecrivait `!nextManeuver` chez lui ; l'ecran de carte doit maintenant connaitre la
 * meme reponse, puisque c'est la carte qui annonce l'arrivee. Une copie aurait suffi — et
 * aurait divergé au premier changement de regle, comme celui du 14 decembre sur l'engagement
 * du virage. */
verifier(
  'les deux ecrans appellent arriveeAtteinte, et aucun ne recalcule',
  /arriveeAtteinte\(nextManeuver\)/.test(BANDEAU) &&
    /arriveeAtteinte\(nav\.nextManeuver\)/.test(ECRAN) &&
    !/const arrived = !nextManeuver/.test(BANDEAU),
  'navigation/arrivee.ts est la seule adresse de cette reponse',
);
verifier(
  'la carte recoit l arrivee et le bouton, et non la seule presence de la photo',
  /arrivee=\{arriveeAtteinteCarte\}/.test(ECRAN) &&
    /onTerminer=\{stopNavigation\}/.test(ECRAN),
  '<< Terminer >> fait exactement ce que fait << Fin >> : le meme appel',
);
/* LES DEUX LIBELLES EXISTENT DANS LES CINQ LANGUES, et aucun n'a ete invente pour l'occasion :
 * `nav.arrived` est la phrase du panneau depuis le premier jour, `trip.close` est le
 * << Terminer >> du resume de trajet. Une sixieme chaine a traduire serait une sixieme chaine
 * a oublier. */
for (const code of ['fr', 'en', 'ar', 'dz', 'kab']) {
  const t = JSON.parse(lire('src', 'i18n', 'locales', `${code}.json`)) as Record<
    string,
    Record<string, unknown>
  >;
  const arrivee = t['nav']?.['arrived'];
  const terminer = t['trip']?.['close'];
  verifier(
    `${code} : les deux libelles de la carte sont traduits`,
    typeof arrivee === 'string' && arrivee.length > 0 &&
      typeof terminer === 'string' && terminer.length > 0,
    `${String(arrivee)} / ${String(terminer)}`,
  );
}

console.log('');
if (fautes > 0) {
  console.log(`A CORRIGER : ${fautes} verification(s) en echec.`);
  process.exit(1);
}
console.log('La photo de l adresse s ouvre a cent metres, et c est celle de la fiche.');
