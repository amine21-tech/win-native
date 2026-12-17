import * as Speech from 'expo-speech';
import { arreterClips, jouerClips, type CleVoix } from './voixKab';
import { clipsAJouer, jouerClipsDz } from './voixDz';
import type { Language } from '../shared';
import { storage, StorageKeys } from '../store/storage';

/**
 * Choix de la voix de synthese.
 *
 * Jusqu'ici l'application se contentait de passer une LANGUE a `Speech.speak`. Android
 * choisissait alors seul, et son choix par defaut est souvent la voix de secours du systeme —
 * celle qui sonne robotique, voire qui lit du francais avec l'accent d'une autre langue quand
 * aucune voix francaise n'est installee. C'est le meme probleme que resolvait `pickBestVoice`
 * en v83, dont la logique de notation est reprise ici.
 */

export function speechLocale(lang: Language): string {
  if (lang === 'ar' || lang === 'dz') return 'ar-DZ';
  if (lang === 'en') return 'en-US';
  return 'fr-FR';
}

/**
 * Langue transmise au moteur de synthese : le code sur DEUX lettres, jamais « fr-FR ».
 *
 * Le module Android d'expo-speech construit `Locale(language)` avec le constructeur a un seul
 * argument, qui prend la chaine entiere pour un code de langue : « fr-FR » y devient une langue
 * inconnue nommee « fr-fr ». Le moteur la declare non prise en charge et expo-speech se rabat
 * alors, sans rien dire, sur la langue du TELEPHONE. Sur un telephone regle en anglais, les
 * consignes francaises etaient donc lues par une voix anglaise — « Turnus taut to suite » pour
 * « Tournez tout de suite ». Avec « fr », la locale est valide et la voix reste francaise, meme
 * quand aucune voix precise n'a pu etre choisie.
 */
function ttsLanguage(lang: Language): string {
  return speechLocale(lang).slice(0, 2);
}

/** Debit de parole. L'arabe se prononce mieux un peu plus lentement, le francais et
 * l'anglais un poil plus vifs — memes valeurs qu'en v83. */
function speechRate(lang: Language): number {
  return lang === 'ar' || lang === 'dz' ? 0.9 : 0.96;
}

/** Dialecte prefere quand plusieurs existent pour la meme langue. */
const PREFERRED_DIALECT: Record<string, string> = { fr: 'fr-FR', ar: 'ar-DZ', en: 'en-US' };

/**
 * Genre d'une voix, quand il est reconnaissable — sinon `null`.
 *
 * Android n'expose AUCUN champ de genre : il faut le lire dans le nom ou l'identifiant, et
 * chaque constructeur ecrit ce qu'il veut. On reconnait donc trois formes seulement :
 * la mention explicite (« female », « #female_1 » chez Samsung), la mention masculine, et la
 * convention de Google, dont les variantes A, C et E des voix Standard/WaveNet/Neural sont
 * feminines. Tout le reste reste indetermine — d'ou le panneau de choix manuel, qui est le
 * seul moyen fiable sur un telephone qui ne declare rien.
 */
export function voiceGender(voice: Speech.Voice): 'female' | 'male' | null {
  const name = `${voice.name ?? ''} ${voice.identifier ?? ''}`.toLowerCase();
  // « female » contient « male » : ce test doit rester le premier.
  if (/female|femme|woman/.test(name)) return 'female';
  if (/(^|[^e])male|homme|\bman\b/.test(name)) return 'male';
  if (/-(standard|wavenet|neural2|polyglot)-[ace]\b/.test(name)) return 'female';
  return null;
}

/**
 * Note une voix. Plus c'est haut, plus elle est naturelle.
 *
 * Les noms de voix Android ne sont pas normalises : on ne peut que reconnaitre les familles
 * connues. Une voix « compact » ou « espeak » est fortement penalisee — ce sont les voix de
 * secours minuscules, celles qui donnent l'impression d'un robot des annees 90.
 */
function scoreVoice(voice: Speech.Voice, base: string): number {
  const name = `${voice.name ?? ''} ${voice.identifier ?? ''}`.toLowerCase();
  let score = 0;

  if (/neural|natural|wavenet/.test(name)) score += 50;
  if (/google/.test(name)) score += 42;
  if (/microsoft|enhanced|premium/.test(name)) score += 38;
  if (/samsung/.test(name)) score += 22;
  if (voice.quality === Speech.VoiceQuality.Enhanced) score += 25;
  if (PREFERRED_DIALECT[base] && voice.language === PREFERRED_DIALECT[base]) score += 15;
  if (/compact|espeak|pico|robot|low/.test(name)) score -= 40;

  // Voix feminine preferee, comme sur les cartes de navigation courantes — mais APRES la
  // qualite, volontairement : entre une voix feminine robotique et une voix masculine
  // naturelle, la seconde reste plus agreable a suivre pendant une heure de route. Le poids
  // choisi departage des voix de meme famille sans jamais renverser cet ordre.
  const gender = voiceGender(voice);
  if (gender === 'female') score += 30;
  else if (gender === 'male') score -= 25;

  return score;
}

/** Toutes les voix du telephone, demandees une seule fois. */
let voicesPromise: Promise<Speech.Voice[]> | null = null;

function allVoices(): Promise<Speech.Voice[]> {
  if (!voicesPromise) {
    voicesPromise = Speech.getAvailableVoicesAsync()
      .catch(() => [] as Speech.Voice[])
      .then((voices) => {
        // Au lancement, le moteur de synthese s'initialise en arriere-plan : interroge trop tot,
        // il repond par une liste vide (ou une erreur). Garder ce resultat condamnait
        // l'application a ne JAMAIS choisir de voix pendant toute la session. Une liste vide
        // n'est donc pas memorisee : la prochaine phrase redemandera.
        if (voices.length === 0) voicesPromise = null;
        return voices;
      });
  }
  return voicesPromise;
}

/** Voix installees pour une langue, de la plus naturelle a la moins bonne. */
export async function voicesForLanguage(lang: Language): Promise<Speech.Voice[]> {
  const base = speechLocale(lang).slice(0, 2).toLowerCase();
  const voices = await allVoices();
  return voices
    .filter((v) => (v.language ?? '').slice(0, 2).toLowerCase() === base)
    .sort((a, b) => scoreVoice(b, base) - scoreVoice(a, base));
}

/**
 * Le telephone a-t-il au moins une voix pour cette langue ?
 *
 * Sans elle, Android ne peut pas lire la phrase dans la bonne langue et la confie a sa voix par
 * defaut : de l'arabe lu par une voix francaise ou anglaise, incomprehensible. L'application ne
 * peut pas installer une voix elle-meme — elle doit donc au moins le dire.
 * `null` : reponse inconnue (moteur pas encore pret), a ne pas prendre pour un « non ».
 */
export async function hasVoiceFor(lang: Language): Promise<boolean | null> {
  const all = await allVoices();
  if (all.length === 0) return null;
  return (await voicesForLanguage(lang)).length > 0;
}

/**
 * Langue dans laquelle le guidage doit PARLER.
 *
 * Regle voulue : la langue de l'application, si le telephone possede une voix pour elle ; sinon
 * le francais. Faire lire une phrase arabe par une voix francaise ne donne rien de comprehensible
 * — mieux vaut une consigne claire en francais qu'une consigne dans la bonne langue que personne
 * ne comprend. Si la reponse est inconnue (moteur pas encore pret) on garde la langue choisie :
 * on ne bascule que sur un « non » certain.
 */
export async function resolveSpokenLanguage(lang: Language): Promise<Language> {
  if (lang === 'fr') return 'fr';
  if ((await hasVoiceFor(lang)) !== false) return lang;
  // Pas de voix francaise non plus : basculer n'apporterait rien.
  return (await hasVoiceFor('fr')) === false ? lang : 'fr';
}

/** Oublie la liste des voix : a appeler au retour dans l'application, l'utilisateur vient
 * peut-etre d'installer la voix qui manquait dans les reglages Android. */
export function refreshVoices(): void {
  voicesPromise = null;
  resolved.clear();
}

/* ------------------------------------------------------------------------- */
/* Choix de l'utilisateur                                                     */
/* ------------------------------------------------------------------------- */

/** Identifiant choisi a la main, ou `null` pour « la meilleure voix disponible ». */
export function preferredVoiceId(): string | null {
  return storage.getString(StorageKeys.voiceId) ?? null;
}

export function setPreferredVoiceId(identifier: string | null): void {
  if (identifier) storage.set(StorageKeys.voiceId, identifier);
  else storage.delete(StorageKeys.voiceId);
  resolved.clear();
}

/** Voix retenue par langue, pour ne pas refaire le tri a chaque phrase prononcee. */
const resolved = new Map<Language, string | undefined>();

async function resolveVoice(lang: Language): Promise<string | undefined> {
  const cached = resolved.get(lang);
  if (cached !== undefined || resolved.has(lang)) return cached;

  const candidates = await voicesForLanguage(lang);
  const chosen = preferredVoiceId();
  // Le choix de l'utilisateur n'est retenu que s'il existe ENCORE et qu'il parle bien la
  // langue active : une voix desinstallee, ou une voix francaise alors que l'interface est
  // passee en arabe, ferait parler l'application dans le vide.
  const match = chosen ? candidates.find((v) => v.identifier === chosen) : undefined;
  const best = match ?? candidates[0];
  // Meme raison que dans allVoices : « aucune voix trouvee » n'est pas une reponse definitive.
  if (best) resolved.set(lang, best.identifier);
  return best?.identifier;
}

/* ------------------------------------------------------------------------- */

/**
 * Prononce une phrase avec la meilleure voix disponible pour la langue active.
 *
 * Le premier appel interroge le telephone puis garde le resultat : les annonces de
 * navigation s'enchainent a quelques secondes d'intervalle, et refaire ce tri a chaque
 * virage serait du gaspillage.
 *
 * @param lang   la langue dans laquelle `text` est REDIGE, et dans laquelle la synthese doit
 *               parler : deja repliee sur le francais par resolveSpokenLanguage quand le
 *               telephone n'a pas la voix.
 * @param langueApp la langue CHOISIE par l'utilisateur, avant tout repli. Les deux ne se
 *               confondent que pour la synthese ; un enregistrement, lui, ne depend d'aucune
 *               voix installee — voir la branche derija plus bas, qui est la seule raison
 *               d'avoir deux parametres. Par defaut la meme : aucun appelant d'hier ne change
 *               de comportement.
 */
export function speakGuidance(
  text: string,
  lang: Language,
  clips?: readonly CleVoix[],
  langueApp: Language = lang,
): void {
  /* EN TAMAZIGHT, LES ENREGISTREMENTS OU RIEN — decision du client, 7 novembre.
   *
   * Android ne sait pas lire le kabyle : la demande retombe sans un mot sur la langue du
   * telephone, et l'utilisateur qui choisit le tamazight se faisait guider en francais sans
   * comprendre pourquoi. On joue donc des clips — voir voixKab.ts.
   *
   * CE QUI A CHANGE : la synthese francaise ne prend plus le relais. Le 6 novembre on la
   * gardait en secours, pour qu'une manoeuvre soit toujours annoncee. Le client a essaye au
   * volant et tranche l'inverse : une phrase francaise au milieu d'un guidage kabyle casse
   * plus qu'elle n'aide — on l'entend arriver, on ne la comprend pas tout de suite, et le
   * temps de s'y reprendre la manoeuvre est passee.
   *
   * IL FAUT LE DIRE CLAIREMENT : une manoeuvre sans enregistrement n'est plus annoncee DU
   * TOUT en tamazight. Elle reste affichee a l'ecran, en grand, avec sa fleche — mais la voix
   * se tait. C'est le choix du client, fait apres essai, et les vingt-six phrases manquantes
   * lui ont ete listees pour qu'il les fasse enregistrer. */
  if (lang === 'kab') {
    Speech.stop();
    arreterClips();
    if (clips && clips.length > 0) jouerClips(clips);
    return;
  }
  /* EN DERIJA AUSSI, LES ENREGISTREMENTS OU RIEN — synthese du client du 8 decembre,
   * section A : << Supprimer DEFINITIVEMENT la voix TTS (synthetique) pour la langue Darja.
   * N'utiliser QUE la voix reelle enregistree. Si un fichier est absent : silence, jamais de
   * repli TTS. >>
   *
   * CE QUI A CHANGE LE 8 DECEMBRE, ET POURQUOI C'EST ECRIT ICI. La veille, une phrase sans
   * enregistrement passait a la synthese ARABE : le raisonnement etait qu'Android sait lire
   * l'arabe, donc que le conducteur comprendrait, et que se taire lui couterait une alerte.
   * Le client a entendu le resultat au volant et tranche l'inverse — pour une raison qui ne
   * se calcule pas depuis un bureau : << le melange des deux voix nuit a l'originalite de
   * WIN DZ >>. Une voix humaine qui devient robot en cours de route s'entend comme un defaut
   * de l'application, pas comme une langue de secours. C'est le MEME verdict qu'en tamazight
   * le 7 novembre, rendu pour la meme raison, et par la meme personne apres le meme essai.
   *
   * IL FAUT LE DIRE CLAIREMENT, ET LE CHIFFRE A CHANGE LE 9 DECEMBRE : AUCUN signalement
   * n'est annonce en derija aujourd'hui. Pas sept sur onze — les ONZE. Neuf des onze types
   * ont pourtant leur enregistrement : barrage, dos d'ane, objet, incendie, inondation, route
   * barree, accident, radar, travaux. Ce qui les fait taire tous, c'est le mot qui les OUVRE :
   * `useApproachAlerts` annonce `['attention', distance, type]`, et << attention >> n'a jamais
   * ete enregistre. Un seul fichier de plus et les neuf parlent.
   *
   * Ils restent affiches a l'ecran, avec leur pictogramme et leur distance ; la voix se tait.
   * C'est le choix du client, fait apres essai, et les dix-sept phrases manquantes lui sont
   * listees dans docs/voix-derija-phrases-manquantes.pdf.
   *
   * `clipsComplets` GARDE TOUT SON ROLE, et il est meme plus important qu'hier. Une annonce
   * en deux morceaux dont un seul existe n'est pas jouee a moitie : elle n'est pas jouee. La
   * moitie d'une phrase est pire que son absence — << dans 300 metres >> sans la suite laisse
   * le conducteur attendre une consigne qui ne viendra pas.
   *
   * ON EPROUVE `langueApp` ET NON `lang`, et cela compte encore. `lang` est repliee sur le
   * francais quand le telephone n'a pas de voix arabe ; avec elle, un tel telephone serait
   * passe a cote de cette branche et aurait parle FRANCAIS — exactement la voix que cette
   * section du document supprime. */
  if (langueApp === 'dz') {
    Speech.stop();
    arreterClips();
    /* `clipsAJouer` DECIDE, ET IL PEUT RACCOURCIR L'ANNONCE : depuis le 17 decembre, une
     * phrase a qui il ne manque que son << attention >> est jouee sans lui plutot que tue.
     * Voir voixDzRegles.ts pour la limite exacte. */
    const aJouer = clips ? clipsAJouer(clips) : null;
    if (aJouer) jouerClipsDz(aJouer);
    return;
  }
  if (!text) return;
  const language = ttsLanguage(lang);
  /* Un clip derija peut etre en train de parler : la synthese ne l'arrete pas toute seule,
   * et les deux se superposeraient. */
  arreterClips();
  void resolveVoice(lang).then((voice) => {
    Speech.stop();
    Speech.speak(text, {
      language,
      voice,
      rate: speechRate(lang),
      // Tres legerement plus haut : voix plus claire, moins sourde dans un habitacle.
      pitch: 1.02,
    });
  });
}

/** Arrete la phrase en cours, synthese comme enregistrement. */
export function stopSpeaking(): void {
  Speech.stop();
  arreterClips();
}
