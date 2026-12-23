/**
 * L'ACCORD DU NOMBRE, DECIDE ICI ET NON PAR LE MOTEUR — point 3 du document « Trois points ».
 *
 *   << Texte du nombre d'offres : accord correct : "0 offre trouvee", "1 offre trouvee",
 *   "2 offres trouvees" et au-dela (pluriel a partir de 2). >>
 *
 * POURQUOI NE PAS SIMPLEMENT LAISSER FAIRE i18next. C'est ce qu'on faisait, et c'est ce qui a
 * produit la capture du client : « 0 offres trouvees ». Les deux formes EXISTENT pourtant dans
 * les cinq fichiers de langue depuis l'origine (`count_one`, `count_other`), et la regle
 * francaise range bien zero avec le singulier — `Intl.PluralRules('fr').select(0)` repond
 * « one ». Le compte etait juste, les traductions etaient justes, et l'ecran affichait quand
 * meme le pluriel.
 *
 * CE QUI MANQUE EST SOUS L'APPLICATION, PAS DEDANS : le moteur JavaScript du telephone doit
 * embarquer les tables de pluriel de chaque langue pour que `Intl.PluralRules` reponde
 * autrement qu'a l'anglaise. Quand elles manquent — selon la version d'Android, la variante
 * du moteur, la taille du binaire — tout retombe sur la regle anglaise, ou zero est un
 * pluriel. Rien dans le depot ne le signale : les traductions sont la, le code est juste, et
 * le defaut n'apparait que sur l'appareil.
 *
 * DEUX LIGNES ICI VALENT MIEUX QU'UNE DEPENDANCE A CE QUI MANQUE. Cinq langues, deux formes,
 * une seule regle qui differe : c'est de l'arithmetique, pas de la linguistique. Et ce choix
 * se verifie sans telephone.
 */

/** Les deux formes que portent les fichiers de langue : `<cle>_one` et `<cle>_other`. */
export type FormeNombre = 'one' | 'other';

/**
 * Forme a employer pour `n` elements dans `langue`.
 *
 * LE FRANCAIS EST LE SEUL A RANGER ZERO AVEC LE SINGULIER — « 0 offre trouvee », « 1 offre
 * trouvee », « 2 offres trouvees ». C'est la regle que le document ecrit noir sur blanc, et
 * c'est aussi celle de l'Academie.
 *
 * L'ANGLAIS MET ZERO AU PLURIEL (« 0 offers found »), et le kabyle fait comme lui : « 0 n
 * telɣa », la forme nombrable y suit le meme partage que l'anglais des qu'on sort de un.
 *
 * L'ARABE ET LA DERJA ont six formes en theorie ; les fichiers n'en portent que deux, et les
 * chaines sont ecrites pour cela — « عرض واحد » ne contient meme pas de nombre. Zero y prend
 * donc la forme nombrable, comme deux et au-dela.
 */
export function formeNombre(langue: string, n: number): FormeNombre {
  /* `startsWith` et non une egalite : i18next peut rendre « fr-FR » aussi bien que « fr », et
   * une comparaison stricte ferait basculer toute la France sur la regle anglaise sans que
   * rien ne le dise. */
  const fr = langue.startsWith('fr');
  if (fr) return n <= 1 ? 'one' : 'other';
  return n === 1 ? 'one' : 'other';
}

/** La clef complete a demander a i18next, moteur de pluriel court-circuite. */
export function cleNombre(cle: string, langue: string, n: number): string {
  return `${cle}_${formeNombre(langue, n)}`;
}
