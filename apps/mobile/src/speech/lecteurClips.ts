import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

/**
 * ================================================================================
 * LE LECTEUR DE CLIPS — un seul, pour toutes les langues enregistrees
 * ================================================================================
 *
 * IL VIVAIT DANS voixKab.ts, ET IL EN SORT LE JOUR OU UNE SECONDE LANGUE ARRIVE. Le derija a
 * ses quatre-vingts enregistrements depuis le 7 decembre ; laisser le lecteur dans le fichier
 * du tamazight aurait donne DEUX lecteurs, chacun avec sa file d'attente et son instance
 * `AudioPlayer`. Deux lecteurs qui jouent en meme temps, c'est deux consignes de conduite
 * superposees — on n'en comprend aucune des deux. C'est exactement la correction du
 * 28 novembre sur les deux horloges du clignotement, transposee au son.
 *
 * SEPARE DE CELUI DU CORAN, volontairement, et cela n'a pas change. Les deux peuvent jouer
 * dans la meme session — on ecoute une sourate en conduisant — et partager un lecteur ferait
 * que chaque consigne de conduite couperait la recitation sans la reprendre.
 *
 * IL NE CONNAIT PAS LES CLES, SEULEMENT DES SOURCES. Un `require` de fichier .wav rend un
 * nombre, l'identifiant que Metro attribue a l'actif. Ce fichier-ci ne manipule que ces
 * nombres : c'est ce qui lui permet de servir le tamazight et le derija sans rien savoir ni de
 * l'un ni de l'autre.
 */

/** Lecteur unique, cree a la premiere annonce et jamais detruit. */
let lecteur: AudioPlayer | null = null;
/** Clips restant a jouer dans l'annonce en cours. */
let file: number[] = [];

function obtenirLecteur(): AudioPlayer {
  if (lecteur) return lecteur;
  lecteur = createAudioPlayer();
  lecteur.addListener('playbackStatusUpdate', (status) => {
    if (!status.didJustFinish) return;
    const suivant = file.shift();
    if (suivant === undefined) return;
    lecteur!.replace(suivant);
    lecteur!.play();
  });
  return lecteur;
}

/**
 * Joue une suite de clips, en coupant ce qui parlait.
 *
 * ON COUPE, ET C'EST VOULU. Deux consignes qui se chevauchent ne s'entendent ni l'une ni
 * l'autre ; la plus recente est toujours la bonne, puisque le vehicule a avance.
 */
export function jouerSources(sources: readonly number[]): void {
  if (sources.length === 0) return;
  const l = obtenirLecteur();
  file = sources.slice(1);
  l.replace(sources[0]!);
  l.play();
}

/** Arrete l'annonce en cours et vide la file. */
export function arreterClips(): void {
  file = [];
  lecteur?.pause();
}
