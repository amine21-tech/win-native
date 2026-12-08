import type { Alerte } from '../shared/alertes';

/**
 * ================================================================================
 * LA FENETRE DES JOURNEES DE MEMOIRE — synthese du client du 8 decembre, section B
 * ================================================================================
 *
 *   << La photo historique prend tout l'ecran et cache le cadre d'information. CORRIGER :
 *   photo encadree DANS la carte. Affichage 10 secondes a l'ouverture le jour J + bouton
 *   Continuer. 3 dates concernees : 1er novembre 1954, 5 juillet 1962, 20 aout 1956. >>
 *
 * DEUX CORRECTIONS DANS UNE SEULE DEMANDE, ET ELLES SONT DE NATURES DIFFERENTES. La premiere
 * est un defaut : la photo debordait, elle a maintenant une hauteur ecrite (voir
 * photosEvenements.ts). La seconde est un CHANGEMENT DE PRESENTATION : le jour J, ces trois
 * journees quittent la carte ancree sous la barre de recherche pour une fenetre centree, posee
 * sur un voile sombre, qui se referme toute seule au bout de dix secondes. Arsanne a choisi
 * cette seconde partie explicitement le 8 decembre — sans quoi on s'en serait tenu a la
 * correction de taille, parce que deplacer une fonctionnalite qui marche n'est pas un
 * ajustement.
 *
 * ================================================================================
 * CE FICHIER N'IMPORTE NI react-native NI AUCUNE IMAGE
 * ================================================================================
 *
 * Meme raison que voixDzRegles.ts et haloFleche.ts : c'est ce qui permet au verificateur
 * d'APPELER ces fonctions avec `npx tsx` plutot que de relire leur texte. Le composant, les
 * `require` de JPEG et les styles vivent a cote, dans OverlayCommemoratif.tsx, ou ils ne
 * decident plus rien.
 */

/** Dix secondes, le chiffre du document. */
export const DUREE_OVERLAY_MS = 10_000;

/**
 * Les trois journees qui ont une photo d'archive, donc une fenetre.
 *
 * ELLE EST ECRITE ICI ET NON DEDUITE DE LA TABLE DES IMAGES, et ce n'est pas une duplication
 * par negligence : la table des images contient des `require` que seul Metro sait resoudre, et
 * un verificateur qui l'importerait s'arreterait au chargement. Les deux listes sont donc
 * comparees par verifier-overlay-commemoratif.ts — l'une sans l'autre echoue.
 *
 * LES NEUF AUTRES FETES N'EN ONT PAS, et c'est voulu : sans photo d'archive, une fenetre
 * centree qui bloque l'ecran dix secondes ne montrerait rien qu'une carte ne montre deja. Elles
 * gardent donc exactement la banniere d'hier.
 */
export const IDS_AVEC_FENETRE: readonly string[] = ['nov1', 'soummam', 'jul5'];

/**
 * L'alerte qui merite la fenetre, ou `null`.
 *
 * TROIS CONDITIONS, ET CHACUNE A DEJA ETE UN DEFAUT AILLEURS. Le type doit etre `event` — une
 * alerte meteo qui porterait l'identifiant `nov1` ne doit pas afficher les six chefs du FLN,
 * c'est le controle ajoute le 7 decembre a la banniere. Elle doit etre `active`. Et son
 * identifiant doit etre l'un des trois : une journee sans photo n'a rien a mettre dans la
 * fenetre.
 */
export function alerteAvecFenetre(alertes: readonly Alerte[]): Alerte | null {
  return (
    alertes.find(
      (a) => a.type === 'event' && a.active && a.id != null && IDS_AVEC_FENETRE.includes(a.id),
    ) ?? null
  );
}

/**
 * Ce qu'il RESTE a la banniere quand la fenetre prend une alerte.
 *
 * LA BANNIERE NE SE TAIT PAS POUR AUTANT, et c'est la part << ne rien casser >> de ce
 * changement. Un 1er novembre ou un incendie serait declare, la carte de l'incendie doit
 * continuer de tourner sous la barre de recherche : seule la journee de memoire en sort, parce
 * qu'elle est montree ailleurs. Montrer la meme chose deux fois a dix centimetres d'ecart
 * serait pire que de ne pas la montrer.
 */
export function alertesHorsFenetre(alertes: readonly Alerte[]): Alerte[] {
  const prise = alerteAvecFenetre(alertes);
  return prise ? alertes.filter((a) => a !== prise) : [...alertes];
}

/**
 * LA DATE EN OR ET LE NOM EN BLANC, decoupes dans le titre deja traduit.
 *
 *   << En-tete : drapeau · date en or · nom evenement >>
 *
 * POURQUOI DECOUPER PLUTOT QU'AJOUTER DEUX TRADUCTIONS. Les titres existent dans les cinq
 * langues depuis des semaines, et ils portent DEJA les deux morceaux : << 20 aout 1956 —
 * Congres de la Soummam >>. Ecrire de nouvelles cles obligerait a inventer du kabyle et du
 * derija, ce que personne ici n'est en droit de faire — c'est la meme regle que pour la voix.
 * On coupe donc au tiret cadratin, qui est la ponctuation utilisee dans les cinq fichiers.
 *
 * ET QUAND IL N'Y A PAS DE TIRET, LE NOM EST `null` : << 1er Novembre 1954 >> est une date qui
 * se suffit. Le composant n'affiche alors pas de seconde ligne, plutot qu'une ligne vide qui
 * decalerait l'en-tete.
 */
export type EnteteFenetre = { readonly date: string; readonly nom: string | null };

export function enteteDepuisTitre(titre: string): EnteteFenetre {
  const coupe = titre.indexOf('—');
  if (coupe === -1) return { date: titre.trim(), nom: null };
  const date = titre.slice(0, coupe).trim();
  const nom = titre.slice(coupe + 1).trim();
  return { date: date || titre.trim(), nom: nom || null };
}

/**
 * La part de temps qui RESTE, de 1 a 0 — c'est la largeur de la barre d'or.
 *
 * BORNEE DES DEUX COTES. Un `Date.now()` qui recule (changement d'heure, horloge corrigee par
 * le reseau) donnerait un ecoulement negatif et une barre plus large que sa case ; un ecran
 * laisse en veille donnerait l'inverse. Les deux se voient tout de suite et ne servent a rien.
 */
export function progression(ecouleMs: number): number {
  if (!Number.isFinite(ecouleMs)) return 0;
  return Math.min(1, Math.max(0, 1 - ecouleMs / DUREE_OVERLAY_MS));
}

/**
 * Les secondes affichees a cote de la barre, de 10 a 0.
 *
 * ON ARRONDIT VERS LE HAUT : a 9,2 secondes restantes on ecrit 10, pas 9. Un compte a rebours
 * qui saute la premiere valeur donne l'impression d'avoir deja commence sans nous.
 */
export function secondesRestantes(ecouleMs: number): number {
  return Math.max(0, Math.ceil((DUREE_OVERLAY_MS - Math.max(0, ecouleMs)) / 1000));
}
