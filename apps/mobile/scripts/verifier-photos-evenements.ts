/**
 * ================================================================================
 * LES PHOTOS D'ARCHIVE DES JOURNEES DE MEMOIRE — demande d'arsanne du 7 decembre
 * ================================================================================
 *
 *   << La premiere photo, c'est le jour ferie du 1er novembre 1954. La deuxieme concerne le
 *   20 aout 1956, congres de la Soummam, et la troisieme pour le 5 juillet. Tu vas par ordre.
 *   Quand l'utilisateur active ces evenements pour ces jours, chaque evenement sera affiche
 *   avec cette image. >>
 *
 * CE QUE CE CONTROLE EPROUVE, ET QUI NE SE VOIT PAS A LA LECTURE DU CODE : les fichiers
 * eux-memes. Trois `require` peuvent tous pointer vers la meme image, ou vers une image a la
 * mauvaise forme, sans qu'aucun typecheck ne bronche — et le defaut ne se verrait qu'un 1er
 * novembre. On ouvre donc les trois JPEG, on lit leurs dimensions dans leurs octets, et on
 * compare leurs empreintes.
 *
 * ON LE LANCE DEPUIS LA RACINE :  npx tsx apps/mobile/scripts/verifier-photos-evenements.ts
 */
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CATALOGUE_EVENEMENTS, evenementParId } from '../src/shared/alertes';

let echecs = 0;
function verifier(nom: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAUX'}  ${nom}${detail ? `  - ${detail}` : ''}`);
  if (!ok) echecs += 1;
}

const lire = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8');
const sansCommentaires = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

const TABLE = lire('src', 'alertes', 'photosEvenements.ts');
const BANNIERE = sansCommentaires(lire('src', 'components', 'SeasonalBanner.tsx'));

/**
 * Les dimensions d'un JPEG, lues dans ses octets.
 *
 * On avance de marqueur en marqueur jusqu'a un SOFn, qui porte la hauteur puis la largeur. Pas
 * de bibliotheque : vingt lignes valent mieux qu'une dependance pour un controle.
 */
function tailleJpeg(octets: Buffer): { largeur: number; hauteur: number } | null {
  if (octets[0] !== 0xff || octets[1] !== 0xd8) return null;
  let i = 2;
  while (i < octets.length - 9) {
    if (octets[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marqueur = octets[i + 1]!;
    /* SOF0 a SOF15, sauf SOF4 (DHT), SOF8 (JPG) et SOF12 (DAC) qui ne sont pas des cadres. */
    if (marqueur >= 0xc0 && marqueur <= 0xcf && marqueur !== 0xc4 && marqueur !== 0xc8 && marqueur !== 0xcc) {
      return { hauteur: octets.readUInt16BE(i + 5), largeur: octets.readUInt16BE(i + 7) };
    }
    i += 2 + octets.readUInt16BE(i + 2);
  }
  return null;
}

console.log(`\n${'='.repeat(78)}\nTROIS JOURNEES DE MEMOIRE, TROIS PHOTOS D'ARCHIVE\n${'='.repeat(78)}`);

/** Son ordre d'envoi, et les dates que le catalogue leur donne deja. */
const ATTENDUES = [
  { id: 'nov1', fichier: 'nov1.jpg', date: '01-11', annee: 1954, quoi: 'les six chefs du FLN' },
  { id: 'soummam', fichier: 'soummam.jpg', date: '20-08', annee: 1956, quoi: "le groupe de l'ALN" },
  { id: 'jul5', fichier: 'jul5.jpg', date: '05-07', annee: 1962, quoi: 'la foule au drapeau' },
] as const;

console.log('\n  Chaque photo est accrochee a la bonne journee du catalogue');
for (const attendue of ATTENDUES) {
  const evenement = evenementParId(attendue.id);
  verifier(
    `${attendue.id} existe deja dans le catalogue des douze fetes`,
    evenement != null,
    'aucun evenement n a ete invente : les trois identifiants etaient la',
  );
  verifier(
    `et il porte bien le ${attendue.date} de ${attendue.annee}`,
    evenement?.dateFixe === attendue.date && evenement?.annee === attendue.annee,
    `${evenement?.dateFixe} · ${evenement?.annee} — ${attendue.quoi}`,
  );
  verifier(
    `la table de photos le nomme`,
    new RegExp(`${attendue.id}: require\\('\\.\\./\\.\\./assets/evenements/${attendue.fichier}'\\)`).test(TABLE),
    `assets/evenements/${attendue.fichier}`,
  );
}

console.log('\n  Les fichiers existent, et ce sont trois images DIFFERENTES');
const empreintes = new Map<string, string>();
let octetsTotal = 0;
for (const attendue of ATTENDUES) {
  const chemin = join(__dirname, '..', 'assets', 'evenements', attendue.fichier);
  let octets: Buffer | null = null;
  try {
    octets = readFileSync(chemin);
    octetsTotal += statSync(chemin).size;
  } catch {
    octets = null;
  }
  verifier(`${attendue.fichier} est bien dans le depot`, octets != null);
  if (!octets) continue;
  const empreinte = createHash('sha256').update(octets).digest('hex').slice(0, 12);
  const deja = empreintes.get(empreinte);
  verifier(
    `et ce n est pas la meme image qu une autre journee`,
    deja === undefined,
    deja ? `IDENTIQUE a ${deja}` : `${attendue.quoi} — empreinte ${empreinte}`,
  );
  empreintes.set(empreinte, attendue.fichier);

  const taille = tailleJpeg(octets);
  verifier(
    `elle est au rapport 3:2, comme les deux autres`,
    taille != null && Math.abs(taille.largeur / taille.hauteur - 1.5) < 0.01,
    taille ? `${taille.largeur}x${taille.hauteur} = ${(taille.largeur / taille.hauteur).toFixed(3)}` : 'illisible',
  );
  verifier(
    `et assez large pour un ecran a triple densite`,
    taille != null && taille.largeur >= 800,
    taille ? `${taille.largeur} points pour une banniere d environ 300` : '',
  );
}
verifier(
  'les trois ensemble pesent moins de 500 Ko dans l APK',
  octetsTotal > 0 && octetsTotal < 500 * 1024,
  `${(octetsTotal / 1024).toFixed(0)} Ko`,
);

console.log('\n  Le rapport ecrit dans le code est celui des fichiers');
const rapportEcrit = /RAPPORT_PHOTO = ([0-9.]+)/.exec(TABLE)?.[1];
verifier(
  'RAPPORT_PHOTO ne se contredit pas avec les images',
  rapportEcrit !== undefined && Math.abs(Number(rapportEcrit) - 1.5) < 0.01,
  `${rapportEcrit} — il ne dessine plus rien, mais il dit la forme attendue des fichiers`,
);

/* ================================================================================
 * LA HAUTEUR EST ECRITE, ET LE POURCENTAGE A DISPARU — correction du 8 decembre
 * ================================================================================
 *
 *   << La photo historique prend tout l'ecran et cache le cadre d'information. >>
 *
 * CE CONTROLE EXISTE PARCE QUE LE DEFAUT ETAIT INVISIBLE AU TYPECHECK. `width: '100%'` et
 * `aspectRatio` sont deux proprietes parfaitement valides ; elles ne produisaient rien parce
 * que la carte est posee en absolu entre un `left` et un `right`, donc sans largeur ECRITE a
 * quoi accrocher un pourcentage. Rien dans le code ne le disait, et il a fallu mesurer une
 * capture d'ecran pour le voir. On interdit donc la forme, pas seulement on exige la bonne. */
console.log('\n  La photo a une hauteur ECRITE, et plus un rapport a deduire');
const hauteurEcrite = /HAUTEUR_PHOTO = (\d+)/.exec(TABLE)?.[1];
verifier(
  'HAUTEUR_PHOTO vaut les 180 points du document',
  hauteurEcrite === '180',
  `${hauteurEcrite} — un chiffre ecrit ne peut pas etre mal deduit`,
);
verifier(
  'la banniere s en sert pour la photo',
  /height: HAUTEUR_PHOTO/.test(BANNIERE),
);
verifier(
  "et le pourcentage de largeur a DISPARU de la photo",
  !/width: '100%'/.test(BANNIERE),
  "c'est lui qui ne s accrochait a rien : la carte n a pas de largeur ecrite",
);
verifier(
  'le rapport ne sert plus a dessiner',
  !/aspectRatio/.test(BANNIERE),
  'sans largeur resolue, il tombait sur la hauteur du fichier — six cents points',
);
verifier(
  'la largeur vient de la carte, sans etre nommee',
  /alignSelf: 'stretch'/.test(BANNIERE),
  "la carte est deja alignItems: 'stretch' — la photo prend sa largeur sans la calculer",
);
verifier(
  'et les coins arrondis rognent bien l image',
  /overflow: 'hidden'/.test(BANNIERE),
  'sans cela cover deborde des angles sur Android',
);

console.log('\n  NE RIEN CASSER : les neuf autres fetes gardent la banniere d hier');
const sansPhoto = CATALOGUE_EVENEMENTS.filter((e) => !new RegExp(`\\b${e.id}: require`).test(TABLE));
verifier(
  'neuf des douze fetes n ont aucune photo, et c est voulu',
  sansPhoto.length === CATALOGUE_EVENEMENTS.length - 3,
  sansPhoto.map((e) => e.id).join(' · '),
);
verifier(
  'la table est un Partial : une fete sans image ne tombe pas sur une image par defaut',
  /Partial<Record<string, ImageSourcePropType>>/.test(TABLE),
  'elle rend null, et la carte reste exactement celle d hier',
);
verifier(
  "seules les alertes de type 'event' peuvent porter une photo",
  /alerte\?\.type === 'event' \? photoEvenement\(alerte\.id\) : null/.test(BANNIERE),
  'une alerte meteo qui porterait l id `nov1` ne doit pas afficher les six chefs',
);
verifier(
  'la photo ne s affiche que lorsqu il y en a une',
  /\{photo \? \(/.test(BANNIERE) && /\) : null\}/.test(BANNIERE),
);

console.log('\n  La carte porte la photo sans perdre sa rangee');
verifier(
  'la rangee pictogramme + textes existe toujours, telle quelle',
  /rangee: \{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 \}/.test(BANNIERE),
  'les cartes feu et meteo sont une colonne a un seul enfant : identiques au point pres',
);
verifier(
  'la carte est passee en colonne pour la porter',
  /flexDirection: 'column'/.test(BANNIERE),
);
/* CETTE LIGNE EXIGEAIT EXACTEMENT LE DEFAUT, et c'est la lecon du 8 decembre. Elle demandait
 * `width: '100%'` et `aspectRatio`, en expliquant qu'une hauteur en dur ecraserait l'image —
 * un raisonnement juste en general, faux dans cette carte-ci, qui n'a pas de largeur ecrite. Le
 * controle etait donc VERT sur une photo qui descendait sous le bas de l'ecran. Un verificateur
 * qui copie une intention au lieu d'eprouver un resultat ne protege de rien. */
verifier(
  'la photo prend la largeur de la carte sans la nommer, et sa hauteur est ecrite',
  /alignSelf: 'stretch'/.test(BANNIERE) && /height: HAUTEUR_PHOTO/.test(BANNIERE),
  'la section ci-dessus interdit en plus les deux proprietes qui ne tenaient pas',
);

console.log('');
if (echecs > 0) {
  console.log(`A CORRIGER : ${echecs} verification(s) en echec.`);
  process.exit(1);
}
console.log('Les trois journees portent leur photo, et les neuf autres fetes sont intactes.');
