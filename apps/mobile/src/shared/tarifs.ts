// ---------------------------------------------------------------------------
// FICHIER RECOPIE - NE PAS MODIFIER ICI.
// La source est packages/shared/src/. Recopie par build-apk.ps1.
// ---------------------------------------------------------------------------

/**
 * LES TROIS TARIFS DE WIN — document « WIN DZ — Emploi et VIP », point 10 (decembre 2026).
 *
 *   << Un ecran Tarifs dans l'espace d'administration : annonce d'emploi a la semaine, annonce
 *   d'emploi au mois, adresse VIP a l'annee. Le serveur lit toujours le montant dans ces
 *   reglages : l'application ne l'envoie jamais, donc personne ne peut payer moins. >>
 *
 * POURQUOI CE FICHIER EST DANS LE CODE PARTAGE, et non dans la route du serveur ou il etait.
 *
 * Trois programmes se servent des memes trois clefs : le serveur, qui les lit en base et decide
 * du montant ; l'application, qui les affiche ; et les verificateurs, qui doivent EPROUVER la
 * regle — et pour cela appeler la vraie fonction, pas en refaire l'arithmetique a cote. La
 * route du serveur ouvre une connexion a la base des sa lecture : un verificateur ne peut donc
 * pas l'importer. Ici, il le peut.
 *
 * CE FICHIER NE CONTIENT AUCUN MONTANT QUI DECIDE. `TARIFS_DE_DEPART` est ce que la migration
 * 0019 pose en base le premier jour, et ce que les ecrans montrent le temps que le serveur
 * reponde — jamais ce qui est facture. Le montant facture sort de la table, toujours.
 */

export const CLES_TARIFS = ['emploi_semaine', 'emploi_mois', 'vip_annee'] as const;

export type CleTarif = (typeof CLES_TARIFS)[number];

export type Tarifs = Record<CleTarif, number>;

/**
 * Les montants poses par la migration 0019, et affiches tant que le serveur n'a pas repondu.
 *
 * Ce ne sont pas des prix de rechange : ce sont les memes valeurs que celles de la base. Ils
 * evitent qu'un ecran clignote de << — DA >> a << 5000 DA >> a chaque ouverture, et ne servent
 * qu'a cela. Un telephone qui afficherait un prix perime ferait quand meme verser le bon
 * montant, puisque le serveur ne lit jamais le prix que l'application lui envoie.
 */
export const TARIFS_DE_DEPART: Tarifs = {
  emploi_semaine: 1_000,
  emploi_mois: 2_000,
  vip_annee: 5_000,
};

/**
 * Le montant d'une annonce d'emploi de la formule standard, pour la duree choisie.
 *
 * C'est la SEULE facon d'aller d'une duree a un montant, cote serveur comme cote application :
 * une deuxieme ferait, le jour venu, un ecran qui annonce la semaine et une facture au mois.
 */
export function tarifAnnonce(tarifs: Tarifs, duree: 'semaine' | 'mois'): number {
  return duree === 'semaine' ? tarifs.emploi_semaine : tarifs.emploi_mois;
}

/**
 * LA REGLE DES QUINZE METRES — ecran 4 du document, et la condition de toute souscription VIP.
 *
 *   << Le commercant doit etre SUR PLACE, a moins de 15 m de son etablissement, pour
 *   l'enregistrer. Le bouton « Envoyer pour validation » reste grise tant que la distance
 *   depasse 15 m. >>
 *
 * CE QUE CETTE REGLE ACHETE. Une fiche VIP est une fiche mise en avant et payee : sans contrainte
 * de presence, n'importe qui peut enregistrer le commerce du voisin, ou inventer une adresse au
 * milieu d'un champ pour capter les recherches d'un quartier. Exiger la presence physique ne
 * prouve pas la propriete du commerce, mais elle prouve que la personne est devant la porte —
 * et cela suffit a ecarter l'essentiel des fraudes a distance.
 *
 * ELLE EST ICI, EN UN SEUL ENDROIT, parce que trois programmes doivent dire le meme nombre :
 * l'ecran qui grise le bouton, le serveur qui refuse la demande, et le verificateur qui
 * l'eprouve. Quinze metres cote telephone et vingt cote serveur donneraient un bouton actif
 * suivi d'un refus incomprehensible.
 */
export const DISTANCE_MAX_VIP_M = 15;

/** Vrai si la valeur est un montant acceptable : un entier de dinars strictement positif. */
export function montantValide(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= 1_000_000;
}
