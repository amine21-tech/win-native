/**
 * ================================================================================
 * LES INITIALES DE L'AVATAR VIP — maquette 2 du correctif complet v3, 1er decembre
 * ================================================================================
 *
 *   << Avatar : Initiales texte (AM) sur fond sombre — plus propre que l'emoji tournant. >>
 *
 * POURQUOI CE FICHIER EXISTE A PART, SANS REACT. Meme raison que degradeDore.ts et gestes.ts :
 * AvatarInitiales.tsx tire `react-native`, qu'un verificateur lance par `npx tsx` ne sait pas
 * charger — il echoue sur un `typeof` de react-native/index.js. Toute valeur ou regle qui doit
 * etre EPROUVEE vit donc de ce cote-ci de la frontiere. La lecon a deja coute un verificateur
 * casse le 29 novembre, avec NOMBRE_ETOILES.
 *
 * ================================================================================
 * MAIS WIN NE CONNAIT LE NOM DE PERSONNE, ET C'EST A DIRE CLAIREMENT
 * ================================================================================
 *
 * Sa maquette montre << AM >> sous le nom << Ali Mansour >>. L'application n'a ni l'un ni
 * l'autre : son identite est l'APPAREIL, pas un compte avec un nom. Il n'existe nulle part de
 * champ d'ou tirer deux initiales — ni dans le profil, ni dans le code WIN, ni au serveur.
 *
 * ECRIRE << AM >> EN DUR SERAIT UN MENSONGE AFFICHE : tous les conducteurs d'Algerie verraient
 * les initiales de quelqu'un d'autre. Deviner a partir de l'appareil n'est pas possible non plus.
 *
 * CETTE FONCTION PREND DONC UN NOM ET SAIT S'EN PASSER. Quand il y en a un, elle en tire les
 * initiales ; quand il n'y en a pas — c'est-a-dire aujourd'hui, toujours — elle rend le
 * monogramme de l'application. L'emoji disparait, ce qui etait la demande ; et le jour ou un
 * champ de nom existera, une seule propriete suffira a faire apparaitre les vraies initiales.
 */

/** Le monogramme affiche quand aucun nom n'est connu. Celui de l'application, pas d'une personne. */
export const MONOGRAMME = 'W';

/**
 * Les initiales d'un nom : la premiere lettre des deux premiers mots.
 *
 * DEUX AU PLUS. << Ali Mansour >> donne AM ; << Ali Ben Mansour >> donne AB et non ABM — trois
 * lettres ne tiennent pas dans un rond de soixante-seize points sans devenir illisibles, et
 * c'est ce que font tous les avatars a initiales.
 *
 * LE DECOUPAGE PASSE PAR `[...mot]` ET NON `mot[0]`. Un nom peut s'ecrire en arabe ou en
 * tifinagh, et certaines de ces lettres occupent deux unites de code : `mot[0]` en couperait la
 * moitie et afficherait un losange. C'est le meme piege que les emojis.
 */
export function initialesDe(nom: string | null | undefined): string {
  if (!nom) return MONOGRAMME;
  const lettres = nom
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((mot) => [...mot][0] ?? '')
    .join('');
  return lettres.toUpperCase() || MONOGRAMME;
}
