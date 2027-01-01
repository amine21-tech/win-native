import type { Language } from '../shared';
import type { Maneuver } from './routing';

/**
 * Type de manoeuvre Valhalla (DirectionsLeg_Maneuver_Type) -> pictogramme et
 * gabarit de phrase. Valhalla ne narre qu'en fr-FR/en-US (voir routing.ts) :
 * ce fichier ne sert qu'a l'arabe/darija, plus une fleche visuelle commune
 * aux 4 langues.
 */

const ARROWS: Record<number, string> = {
  0: '↑',
  1: '↑',
  2: '↱',
  3: '↰',
  4: '🏁',
  5: '🏁',
  6: '🏁',
  7: '↑',
  8: '↑',
  9: '↗',
  10: '↱',
  11: '↱',
  12: '↩',
  13: '↩',
  14: '↰',
  15: '↰',
  16: '↖',
  17: '↑',
  18: '↱',
  19: '↰',
  20: '↱',
  21: '↰',
  22: '↑',
  23: '↱',
  24: '↰',
  25: '↑',
  26: '🔄',
  27: '↱',
  28: '⛴️',
  29: '⛴️',
};

export function maneuverArrow(type: number): string {
  return ARROWS[type] ?? '↑';
}

const PHRASES: Record<Language, Record<number, string>> = {
  fr: {
    0: 'Continuez',
    1: 'Démarrez',
    2: 'Démarrez vers la droite',
    3: 'Démarrez vers la gauche',
    4: 'Vous êtes arrivé à destination',
    5: 'Votre destination est sur la droite',
    6: 'Votre destination est sur la gauche',
    7: 'Continuez sur la route',
    8: 'Continuez tout droit',
    9: 'Serrez légèrement à droite',
    10: 'Tournez à droite',
    11: 'Tournez franchement à droite',
    12: 'Faites demi-tour par la droite',
    13: 'Faites demi-tour par la gauche',
    14: 'Tournez franchement à gauche',
    15: 'Tournez à gauche',
    16: 'Serrez légèrement à gauche',
    17: 'Prenez la bretelle',
    18: 'Prenez la bretelle à droite',
    19: 'Prenez la bretelle à gauche',
    20: 'Sortez à droite',
    21: 'Sortez à gauche',
    22: 'Restez tout droit',
    23: 'Restez à droite',
    24: 'Restez à gauche',
    25: 'Insérez-vous',
    26: 'Entrez dans le rond-point',
    27: 'Sortez du rond-point',
    28: 'Prenez le ferry',
    29: 'Quittez le ferry',
  },
  en: {
    0: 'Continue',
    1: 'Start',
    2: 'Start right',
    3: 'Start left',
    4: 'You have arrived at your destination',
    5: 'Your destination is on the right',
    6: 'Your destination is on the left',
    7: 'Continue on the road',
    8: 'Continue straight',
    9: 'Bear right',
    10: 'Turn right',
    11: 'Turn sharp right',
    12: 'Make a U-turn to the right',
    13: 'Make a U-turn to the left',
    14: 'Turn sharp left',
    15: 'Turn left',
    16: 'Bear left',
    17: 'Take the ramp',
    18: 'Take the ramp on the right',
    19: 'Take the ramp on the left',
    20: 'Take the exit on the right',
    21: 'Take the exit on the left',
    22: 'Keep straight',
    23: 'Keep right',
    24: 'Keep left',
    25: 'Merge',
    26: 'Enter the roundabout',
    27: 'Exit the roundabout',
    28: 'Take the ferry',
    29: 'Leave the ferry',
  },

  ar: {
    0: 'تابع',
    1: 'انطلق',
    2: 'انطلق يمينًا',
    3: 'انطلق يسارًا',
    4: 'وصلت إلى وجهتك',
    5: 'وجهتك على يمينك',
    6: 'وجهتك على يسارك',
    7: 'تابع الطريق',
    8: 'تابع مستقيمًا',
    9: 'مل قليلاً إلى اليمين',
    10: 'انعطف يمينًا',
    11: 'انعطف بحدة يمينًا',
    12: 'در دورانًا كاملاً يمينًا',
    13: 'در دورانًا كاملاً يسارًا',
    14: 'انعطف بحدة يسارًا',
    15: 'انعطف يسارًا',
    16: 'مل قليلاً إلى اليسار',
    17: 'اسلك المنحدر',
    18: 'اسلك المنحدر يمينًا',
    19: 'اسلك المنحدر يسارًا',
    20: 'اخرج يمينًا',
    21: 'اخرج يسارًا',
    22: 'ابق مستقيمًا',
    23: 'ابق يمينًا',
    24: 'ابق يسارًا',
    25: 'اندمج',
    26: 'ادخل الدوار',
    27: 'اخرج من الدوار',
    28: 'اركب العبّارة',
    29: 'غادر العبّارة',
  },
  dz: {
    0: 'كمّل',
    1: 'يالله انطلق',
    2: 'انطلق نحو اليمين',
    3: 'انطلق نحو الشمال',
    4: 'وصلت لوجهتك',
    5: 'وجهتك على يمينك',
    6: 'وجهتك على شمالك',
    7: 'كمّل الطريق',
    8: 'كمّل تو دغري',
    9: 'ميل شوية نحو اليمين',
    10: 'دور نحو اليمين',
    11: 'دور بالقوة نحو اليمين',
    12: 'دور فولطة كاملة نحو اليمين',
    13: 'دور فولطة كاملة نحو الشمال',
    14: 'دور بالقوة نحو الشمال',
    15: 'دور نحو الشمال',
    16: 'ميل شوية نحو الشمال',
    17: 'خش في المنحدر',
    18: 'خش في المنحدر نحو اليمين',
    19: 'خش في المنحدر نحو الشمال',
    20: 'أخرج نحو اليمين',
    21: 'أخرج نحو الشمال',
    22: 'ابقى دغري',
    23: 'ابقى نحو اليمين',
    24: 'ابقى نحو الشمال',
    25: 'دخل',
    26: 'دخل الدوّار',
    27: 'أخرج من الدوّار',
    28: 'ركب الفيري',
    29: 'أهبط من الفيري',
  },
  /* KABYLE (taqbaylit), en caracteres latins. Ces trente phrases sont PRONONCEES : elles
   * passent par le moteur vocal du telephone, qui ne connait pas le kabyle et le lira avec sa
   * voix francaise. L'orthographe latine usuelle s'y prete — c'est d'ailleurs la raison pour
   * laquelle le client la demande plutot que le tifinagh. A faire relire par un locuteur avant
   * mise en ligne, comme le cahier des charges l'exige. */
  kab: {
    0: 'Kemmel',
    1: 'Bdu',
    2: 'Bdu ɣer uyeffus',
    3: 'Bdu ɣer uzelmaḍ',
    4: 'Tewwḍeḍ ɣer wadeg-ik',
    5: 'Adeg-ik ɣer uyeffus',
    6: 'Adeg-ik ɣer uzelmaḍ',
    7: 'Kemmel ɣef ubrid',
    8: 'Kemmel qbala',
    9: 'Qerreb ɣer uyeffus',
    10: 'Zzi ɣer uyeffus',
    11: 'Zzi mliḥ ɣer uyeffus',
    12: 'Uɣal ɣer deffir s uyeffus',
    13: 'Uɣal ɣer deffir s uzelmaḍ',
    14: 'Zzi mliḥ ɣer uzelmaḍ',
    15: 'Zzi ɣer uzelmaḍ',
    16: 'Qerreb ɣer uzelmaḍ',
    17: 'Ddem abrid n ukeccum',
    18: 'Ddem abrid n ukeccum ɣer uyeffus',
    19: 'Ddem abrid n ukeccum ɣer uzelmaḍ',
    20: 'Ffeɣ ɣer uyeffus',
    21: 'Ffeɣ ɣer uzelmaḍ',
    22: 'Qqim qbala',
    23: 'Qqim ɣer uyeffus',
    24: 'Qqim ɣer uzelmaḍ',
    25: 'Kcem ɣer ubrid',
    26: 'Kcem ɣer twinest',
    27: 'Ffeɣ si twinest',
    28: 'Ddem lbabur',
    29: 'Ffeɣ si lbabur',
  },
};

/**
 * Annonce d'une sortie manquee (point 10B du client, 27 octobre).
 *
 * Elle vit ici, avec les consignes de conduite, et non dans les fichiers de langue de
 * l'interface : c'est le SUIVI qui la prononce, dans la langue que le telephone sait dire —
 * laquelle n'est pas toujours celle de l'interface (voir useSpokenLanguage). Les deux textes
 * n'ont donc pas la meme source, et les melanger ferait parler l'application dans une langue
 * que la voix ne sait pas prononcer.
 *
 * Deux phrases et non une : le constat, puis ce qui se passe. Un conducteur qui vient de rater
 * sa sortie veut d'abord savoir que c'est rate, ensuite qu'on s'en occupe.
 */
const SORTIE_RATEE: Record<Language, string> = {
  fr: 'Sortie manquée. Recalcul en cours.',
  en: 'Exit missed. Recalculating.',
  ar: 'فاتك المخرج. جارٍ إعادة الحساب.',
  dz: 'فاتك المخرج. راني نحسب الطريق من جديد.',
  kab: 'Tuffɣa tezri. Nettḥaseb abrid tikkelt-nniḍen.',
};

export function phraseSortieRatee(lang: Language): string {
  return SORTIE_RATEE[lang] ?? SORTIE_RATEE.fr;
}

/**
 * Annonce d'un VIRAGE manque (correctif du 8 novembre, point 3).
 *
 * Elle existe separement de la sortie manquee parce que dire << sortie manquee >> a un
 * conducteur qui vient de depasser une rue est faux, et qu'une consigne fausse est pire qu'une
 * consigne absente : il chercherait une bretelle qui n'existe pas.
 *
 * Meme construction en deux temps que les autres : le constat, puis ce qui se passe.
 */
const VIRAGE_MANQUE: Record<Language, string> = {
  fr: 'Virage manqué. Recalcul en cours.',
  en: 'Turn missed. Recalculating.',
  ar: 'فاتك المنعطف. جارٍ إعادة الحساب.',
  dz: 'فاتك الدوران. راني نحسب الطريق من جديد.',
  kab: 'Tezri-ak tuɣalin. Nettḥaseb abrid tikkelt-nniḍen.',
};

export function phraseVirageManque(lang: Language): string {
  return VIRAGE_MANQUE[lang] ?? VIRAGE_MANQUE.fr;
}

/** << Vous avez quitte l'itineraire. Recalcul en cours. >> — document « 11 corrections », 7.3 : la meme
 * phrase pour une sortie, un virage ou une rue, puisque seul le resultat compte pour le conducteur. */
const ITINERAIRE_QUITTE: Record<Language, string> = {
  fr: 'Vous avez quitté l’itinéraire. Recalcul en cours.',
  en: 'You have left the route. Recalculating.',
  ar: 'لقد خرجت عن المسار. جارٍ إعادة الحساب.',
  dz: 'خرجت على الطريق. راني نحسب الطريق من جديد.',
  kab: 'Teffɣeḍ i ubrid. Nettḥaseb abrid tikkelt-nniḍen.',
};
export const phraseItineraireQuitte = (lang: Language): string => ITINERAIRE_QUITTE[lang] ?? ITINERAIRE_QUITTE.fr;

/**
 * Annonce d'une route bloquee confirmee devant nous (point 12 du client, 28 octobre).
 *
 * Elle vit ici pour la meme raison que la precedente : c'est le SUIVI qui la prononce, dans la
 * langue que le telephone sait dire, laquelle n'est pas toujours celle de l'interface.
 *
 * Meme construction en deux temps que la sortie manquee — le constat, puis ce qui se passe. Un
 * recalcul silencieux qui rallonge le trajet de vingt kilometres est incomprehensible : le
 * conducteur voit l'heure d'arrivee sauter et soupconne l'application de s'etre trompee.
 */
const ROUTE_BLOQUEE: Record<Language, string> = {
  fr: 'Route bloquée. Recalcul en cours.',
  en: 'Road blocked. Recalculating.',
  ar: 'الطريق مسدود. جارٍ إعادة الحساب.',
  dz: 'الطريق مسدود. راني نحسب الطريق من جديد.',
  kab: 'Abrid yemdel. Nettḥaseb abrid tikkelt-nniḍen.',
};

/**
 * PLUS PERSONNE NE L'APPELLE DEPUIS LE 11 NOVEMBRE, et elle reste pourtant ici.
 *
 * La correction C3 a rendu le recalcul de blocage SILENCIEUX : << pas de banniere, pas de
 * popup, pas de son >>. Cette phrase n'est donc plus prononcee.
 *
 * On la garde pour deux raisons. La premiere est que la consigne a deja change deux fois dans
 * les deux sens — muette avant le 28 octobre, parlante jusqu'au 11 novembre, muette depuis — et
 * la rendre a nouveau parlante doit rester le travail d'une ligne, pas d'une traduction dans
 * cinq langues. La seconde est qu'elle documente ce que l'application DISAIT, ce qu'aucun
 * commentaire ne remplace aussi bien que le texte lui-meme.
 */
export function phraseRouteBloquee(lang: Language): string {
  return ROUTE_BLOQUEE[lang] ?? ROUTE_BLOQUEE.fr;
}

/** << Attention, route peut-etre non goudronnee sur 800 metres. >> — document de decembre 2026. */
const ROUTE_DE_TERRE: Record<Language, string> = {
  fr: 'Attention, route peut-être non goudronnée sur {d}.',
  en: 'Caution, the road may be unpaved for {d}.',
  ar: 'انتباه، قد تكون الطريق غير معبّدة على مسافة {d}.',
  dz: 'رد بالك، الطريق تقدر ما تكونش مزفتة على {d}.',
  kab: 'Ḥader, ahat abrid ur yesɛi ara aguḍrun ɣef {d}.',
};

export function phraseRouteDeTerre(lang: Language, metres: number): string {
  /* Dit a voix haute : << 800 metres >>, << 2 kilometres >>, jamais << 1833 m >>. */
  const km = metres >= 950;
  const n = km ? Math.round(metres / 1000) : Math.max(100, Math.round(metres / 100) * 100);
  const unite = {
    fr: km ? (n > 1 ? 'kilomètres' : 'kilomètre') : 'mètres',
    en: km ? (n > 1 ? 'kilometres' : 'kilometre') : 'metres',
    ar: km ? 'كيلومتر' : 'متر',
    dz: km ? 'كيلومتر' : 'متر',
    kab: km ? 'ikilumitren' : 'lmitrat',
  }[lang];
  return (ROUTE_DE_TERRE[lang] ?? ROUTE_DE_TERRE.fr).replace('{d}', `${n} ${unite}`);
}

/**
 * LA VOIX NOMME TOUJOURS LA CAUSE — document « 11 corrections navigation », 7.2 et 7.3. << La version
 * francaise fait foi, les autres langues sont a faire valider par les traducteurs. >>
 */
type PhrasesIncident = Record<'jam' | 'crash' | 'flood' | 'sansDetour' | 'barree', string> & {
  a: Record<'jam' | 'crash' | 'flood', string>;
};
const INCIDENT: Record<Language, PhrasesIncident> = {
  fr: {
    jam: 'Bouchon détecté devant vous. Nouveau trajet calculé pour gagner {n} minutes.',
    crash: 'Accident signalé devant vous. Nouveau trajet calculé pour l’éviter et gagner {n} minutes.',
    flood: 'Route inondée signalée devant vous. Nouveau trajet calculé pour l’éviter.',
    barree: 'Route barrée signalée sur votre trajet. Nouveau trajet calculé.',
    a: { jam: 'Bouchon à {d} devant vous.', crash: 'Accident à {d} devant vous.', flood: 'Route inondée à {d} devant vous. Soyez prudent.' },
    sansDetour: 'Pas de trajet de contournement possible.',
  },
  en: {
    jam: 'Traffic jam detected ahead. New route calculated to save {n} minutes.',
    crash: 'Accident reported ahead. New route calculated to avoid it and save {n} minutes.',
    flood: 'Flooded road reported ahead. New route calculated to avoid it.',
    barree: 'Road closure reported on your route. New route calculated.',
    a: { jam: 'Traffic jam {d} ahead.', crash: 'Accident {d} ahead.', flood: 'Flooded road {d} ahead. Be careful.' },
    sansDetour: 'No way around it.',
  },
  ar: {
    jam: 'تم رصد ازدحام أمامك. تم حساب مسار جديد لتوفير {n} دقائق.',
    crash: 'تم التبليغ عن حادث أمامك. تم حساب مسار جديد لتجنبه وتوفير {n} دقائق.',
    flood: 'تم التبليغ عن طريق مغمور بالمياه أمامك. تم حساب مسار جديد لتجنبه.',
    barree: 'تم التبليغ عن طريق مسدود في مسارك. تم حساب مسار جديد.',
    a: { jam: 'ازدحام على بعد {d} أمامك.', crash: 'حادث على بعد {d} أمامك.', flood: 'طريق مغمور بالمياه على بعد {d} أمامك. توخَّ الحذر.' },
    sansDetour: 'لا يوجد مسار بديل ممكن.',
  },
  dz: {
    jam: 'كاين زحمة قدامك. حسبنا طريق جديدة باش تربح {n} دقايق.',
    crash: 'كاين أكسيدون قدامك. حسبنا طريق جديدة باش تتفاداه وتربح {n} دقايق.',
    flood: 'الطريق غارقة قدامك. حسبنا طريق جديدة باش تتفاداها.',
    barree: 'كاين طريق مسدودة في طريقك. حسبنا طريق جديدة.',
    a: { jam: 'زحمة على {d} قدامك.', crash: 'أكسيدون على {d} قدامك.', flood: 'الطريق غارقة على {d} قدامك. رد بالك.' },
    sansDetour: 'ما كاينش طريق أخرى.',
  },
  kab: {
    jam: 'Yella uẓaḥmur zdat-k. Yettwaḥseb ubrid amaynut akken ad tettarbaḥeḍ {n} n tesdatin.',
    crash: 'Yella usehwu zdat-k. Yettwaḥseb ubrid amaynut akken ad t-tettixreḍ, ad tettarbaḥeḍ {n} n tesdatin.',
    flood: 'Abrid yeččur d aman zdat-k. Yettwaḥseb ubrid amaynut akken ad t-tettixreḍ.',
    barree: 'Yella ubrid yemdel deg ubrid-ik. Yettwaḥseb ubrid amaynut.',
    a: { jam: 'Aẓaḥmur ɣef {d} zdat-k.', crash: 'Asehwu ɣef {d} zdat-k.', flood: 'Abrid yeččur d aman ɣef {d} zdat-k. Ḥader.' },
    sansDetour: 'Ulac abrid nniḍen.',
  },
};

export function phraseIncident(lang: Language, raison: 'jam' | 'crash' | 'flood', minutes: number): string {
  return (INCIDENT[lang] ?? INCIDENT.fr)[raison].replace('{n}', String(minutes));
}

/** << Bouchon a 2,4 km devant vous. Pas de trajet de contournement possible. >> */
export function phraseSansDetour(
  lang: Language,
  raison: 'jam' | 'crash' | 'flood',
  distance: string,
  sansDetour: boolean,
): string {
  const p = INCIDENT[lang] ?? INCIDENT.fr;
  const ou = p.a[raison].replace('{d}', distance);
  return sansDetour ? `${ou} ${p.sansDetour}` : ou;
}

/** << Route barree signalee sur votre trajet. Nouveau trajet calcule. >> */
export const phraseRouteBarree = (lang: Language): string => (INCIDENT[lang] ?? INCIDENT.fr).barree;

/**
 * Confirmation vocale qu'un nouvel itineraire est pret (point 15.A du client).
 *
 * POURQUOI ELLE MANQUAIT. La consigne de depart n'est dite QU'UNE FOIS, au lancement du
 * guidage : apres un recalcul, l'application retombait donc dans le silence. Le conducteur
 * voyait le trace changer sous ses yeux sans savoir si le calcul avait abouti ou s'il regardait
 * l'ancien trajet — au moment precis ou il a le plus besoin d'etre rassure.
 *
 * Elle n'est dite qu'apres un RECALCUL, jamais au premier calcul : au depart, la consigne de
 * conduite suit immediatement et dit deja que le guidage a pris.
 */
const RECALCULE: Record<Language, string> = {
  fr: 'Itinéraire recalculé.',
  en: 'Route recalculated.',
  ar: 'تمت إعادة حساب المسار.',
  dz: 'رانا حسبنا الطريق من جديد.',
  kab: 'Abrid yettwaḥseb i tikkelt-nniḍen.',
};

export function phraseItineraireRecalcule(lang: Language): string {
  return RECALCULE[lang] ?? RECALCULE.fr;
}

/** Instruction dans la langue active : texte Valhalla en fr/en, phrase construite en ar/dz. */
export function localizedInstruction(maneuver: Maneuver, lang: Language): string {
  // Le texte de Valhalla est le plus riche (numero de sortie de rond-point, direction des
  // panneaux) : on le garde tant qu'il est redige dans la langue ACTIVE. S'il ne l'est plus —
  // itineraire calcule en anglais puis application passee en francais — on reconstruit la
  // phrase dans la bonne langue, pour que texte ET voix suivent toujours le choix de langue.
  if ((lang === 'fr' || lang === 'en') && maneuver.narration === lang) return maneuver.instructionFrEn;
  const table = PHRASES[lang] ?? PHRASES.fr;
  const phrase = table[maneuver.type] ?? table[8]!;
  return maneuver.streetName ? `${phrase} — ${maneuver.streetName}` : phrase;
}

/**
 * Numero de route lu dans une manoeuvre : « N12 », « RN 24 », « A1 », « CW 25 ».
 *
 * Les cartes de navigation courantes affichent ce numero en pastille plutot que le nom
 * complet de la voie, et pour une bonne raison : sur un panneau d'autoroute algerien, c'est
 * « N12 » qui est ecrit en grand, pas « Autoroute Alger–Tizi Ouzou ». Au volant, la pastille
 * se rapproche donc de ce que le conducteur voit dehors, et se lit en un coup d'oeil.
 *
 * On ne DEVINE rien : sans numero reconnaissable, la fonction renvoie `null` et le bandeau
 * n'affiche pas de pastille. Un faux numero serait pire que pas de numero du tout.
 */
export function roadRef(maneuver: Maneuver): string | null {
  const pattern = /\b(RN|CW|[ANWP])\s?-?\s?(\d{1,3})\b/;
  for (const source of [maneuver.streetName, maneuver.instructionFrEn]) {
    const match = source?.toUpperCase().match(pattern);
    if (match) return `${match[1]}${match[2]}`;
  }
  return null;
}

const UNITS: Record<Language, { m: string; km: string; prefix: string }> = {
  fr: { m: 'metres', km: 'kilometres', prefix: 'Dans' },
  en: { m: 'meters', km: 'kilometers', prefix: 'In' },
  ar: { m: 'متر', km: 'كيلومتر', prefix: 'بعد' },
  dz: { m: 'متر', km: 'كيلومتر', prefix: 'بعد' },
  /* << Deg 300 n yimitren >>. L'unite est ecrite en toutes lettres pour la meme raison que
   * dans les autres langues : la prononciation de << m >> depend du moteur vocal. */
  kab: { m: 'n yimitren', km: 'n yikilumitren', prefix: 'Deg' },
};

/**
 * LE PALIER REELLEMENT PRONONCE, extrait de `spokenDistance` le 6 novembre.
 *
 * Il en etait le coeur, enfoui dans une interpolation de chaine. L'extraire sert a une chose
 * precise : la voix TAMAZIGHT est faite d'enregistrements, et le clip << dans 300 metres >>
 * doit etre choisi sur le MEME arrondi que la phrase francaise. Deux arrondis separes auraient
 * fini par diverger — la voix francaise aurait dit 300 la ou la kabyle en aurait dit 500, et
 * personne n'aurait pu s'en apercevoir sans parler les deux langues.
 */
/**
 * « Dans 300 metres » — port direct de `sayIn` en v83.
 *
 * Deux details comptent, et aucun n'est cosmetique. L'arrondi est PARLE (300, 200, 100,
 * 50 m) : au volant on entend un ordre de grandeur, pas une mesure, et « dans 287 metres »
 * demande un effort de lecture au mauvais moment. Et l'unite est ecrite en toutes lettres
 * plutot qu'abregee, parce que la prononciation de « m » depend du moteur vocal du
 * telephone — certains disent « metres », d'autres epellent la lettre.
 */
export function palierParleM(meters: number): number {
  /* AU-DELA DE 400 m, ON ARRONDIT A LA CENTAINE, et c'est une correction.
   *
   * L'echelle d'origine s'arretait a 300 : tout ce qui depassait 250 m etait annonce
   * << dans 300 metres >>. Sur une sortie a 800 m, la voix disait donc 300 — cinq cents metres
   * de moins que la realite.
   *
   * Et c'etait ATTEIGNABLE : la premiere annonce se declenche dix-huit secondes avant la
   * manoeuvre, plafonnees a 800 m. A vitesse d'autoroute on y est. Le defaut n'a ete trouve
   * qu'en construisant la voix tamazight, parce qu'il a fallu comparer le palier prononce au
   * clip choisi — personne ne relit une interpolation de chaine en se demandant ce qu'elle
   * donne a 800 metres. */
  if (meters >= 400) return Math.round(meters / 100) * 100;
  return meters >= 250 ? 300 : meters >= 150 ? 200 : meters >= 80 ? 100 : 50;
}

export function spokenDistance(meters: number, lang: Language): string {
  const units = UNITS[lang] ?? UNITS.fr;
  const palier = palierParleM(meters);
  const value = meters >= 1000 ? `${palier / 1000} ${units.km}` : `${palier} ${units.m}`;
  return `${units.prefix} ${value}`;
}

/** Minuscule initiale, pour enchainer « Dans 300 metres, tournez a gauche ». */
export function lowerFirst(text: string): string {
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}
