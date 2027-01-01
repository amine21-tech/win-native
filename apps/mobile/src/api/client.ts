import { apres } from '../utils/minuterie';
import Constants from 'expo-constants';
import { File } from 'expo-file-system';
import { FileSystemUploadType, uploadAsync } from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { storage } from '../store/storage';

const BASE_URL =
  (Constants.expoConfig?.extra as { apiBaseUrl?: string } | undefined)?.apiBaseUrl ??
  'http://10.0.2.2:3001';

/**
 * DEUX NOMS POUR LE MEME SERVEUR, ET POURQUOI IL EN FALLAIT UN SECOND.
 *
 * Releve sur le telephone du client, en essayant d'enregistrer un lieu :
 *
 *   java.net.UnknownHostException: Unable to resolve host "51.77.194.25.nip.io"
 *
 * Ce n'est pas le serveur qui etait en panne : c'est le DNS du reseau qui a refuse de traduire
 * le nom. nip.io est un service public gratuit qui renvoie l'adresse ecrite dans le nom
 * lui-meme ; pratique, et c'est ce qui nous a permis d'avoir un certificat valide sans acheter
 * de domaine. Mais il est aussi tres employe par des sites de hameconnage, et beaucoup de
 * resolveurs — box d'operateur, DNS filtrants, reseaux d'entreprise — le bloquent purement et
 * simplement. Quand cela arrive, TOUT s'arrete : plus d'enregistrement, plus de photo, plus de
 * recherche. Un seul nom d'hote, aucun recours.
 *
 * `sslip.io` rend exactement le meme service, sous une autre autorite et un autre domaine. Il
 * est peu probable que les deux soient bloques par le meme resolveur. Le serveur repond deja
 * sur les deux — c'est la meme machine — et son certificat couvre desormais les deux noms.
 *
 * CE N'EST PAS LA VRAIE SOLUTION, et il faut le dire : la vraie solution est un nom de domaine
 * a soi. Ce repli achete du temps et evite qu'un reseau mal dispose ne rende l'application
 * inutilisable, rien de plus.
 */
const HOTES = [BASE_URL, BASE_URL.replace('.nip.io', '.sslip.io')].filter(
  (u, i, tous) => tous.indexOf(u) === i,
);

/** Nom d'hote en cours d'usage. Change seulement quand le precedent devient injoignable. */
let hoteActif = 0;

/** Adresse de l'API en cours, sans barre oblique finale. */
export function apiBase(): string {
  return HOTES[hoteActif]!.replace(/\/$/, '');
}

/**
 * Passe au nom suivant. Rend `true` s'il en restait un a essayer.
 *
 * On ne bascule que sur une panne de RESOLUTION ou de connexion — jamais sur une reponse du
 * serveur, meme en erreur : un 500 vient de notre API et changer de nom n'y changerait rien.
 */
function basculerHote(): boolean {
  if (HOTES.length < 2) return false;
  hoteActif = (hoteActif + 1) % HOTES.length;
  return true;
}

/**
 * Cette panne vient-elle du reseau, et non du serveur ?
 *
 * `fetch` rejette pour toutes les raisons de transport : nom introuvable, connexion refusee,
 * delai depasse. Android les enveloppe dans des messages explicites, et c'est sur eux qu'on
 * decide — un echec de transport merite un second nom, une reponse HTTP non.
 */
function pannePossibleDeNom(e: unknown): boolean {
  const m = String((e as Error)?.message ?? e).toLowerCase();
  return (
    m.includes('unable to resolve host') ||
    m.includes('unknownhost') ||
    m.includes('network request failed') ||
    m.includes('fetch failed') ||
    m.includes('econnrefused') ||
    m.includes('enotfound')
  );
}

/* `API_BASE_URL` a ete retire : c'etait une constante, et elle aurait MENTI des le premier
 * basculement — elle aurait continue de designer le nom principal pendant que l'application
 * travaillait sur le second. Les appelants utilisent `apiBase()`, qui dit toujours la verite. */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/* ------------------------------------------------------------------------- */
/* Identification de l'appareil                                               */
/* ------------------------------------------------------------------------- */

/** Inscription en cours, partagee : si l'ajout d'un lieu et l'envoi d'une photo demandent
 * un jeton en meme temps, ils attendent la MEME inscription au lieu d'en declencher deux —
 * ce qui creerait deux appareils pour un seul telephone. */
let registration: Promise<string | null> | null = null;

async function registerDevice(): Promise<string | null> {
  try {
    const response = await fetch(`${apiBase()}/devices/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        language: storage.getString('language') ?? 'fr',
      }),
    });
    if (!response.ok) return null;
    const session = (await response.json()) as { deviceId?: string; token?: string };
    if (!session.token || !session.deviceId) return null;
    storage.set('deviceId', session.deviceId);
    storage.set('deviceToken', session.token);
    return session.token;
  } catch {
    // Hors ligne : on ne retient rien, la prochaine tentative recommencera.
    return null;
  }
}

/**
 * Jeton d'appareil, en inscrivant le telephone si besoin.
 *
 * L'inscription n'avait lieu qu'une fois, au tout premier lancement, et son echec etait
 * avale en silence : un premier demarrage sans reseau — ou pendant une coupure du serveur —
 * laissait l'application SANS IDENTITE pour toujours. Tout ce qui demande un appareil
 * identifie (ajouter un lieu, envoyer une photo, signaler, voter) repondait alors
 * « Appareil non identifie », sans que rien ne retente jamais.
 *
 * Elle est desormais tentee au moment ou l'on en a besoin, et retentee tant qu'elle n'a
 * pas abouti.
 */
export async function ensureDeviceToken(): Promise<string | null> {
  const existing = storage.getString('deviceToken');
  if (existing) return existing;
  if (!registration) {
    registration = registerDevice().finally(() => {
      registration = null;
    });
  }
  return registration;
}

/** Oublie le jeton courant : appele quand le serveur le refuse, pour qu'un nouveau soit
 * demande au prochain appel plutot que de repeter un jeton mort a l'infini. */
function forgetDeviceToken(): void {
  storage.delete('deviceToken');
  storage.delete('deviceId');
}

/**
 * DELAI PAR DEFAUT DE TOUT APPEL — vingt secondes.
 *
 * POURQUOI IL A FALLU EN METTRE UN. Le `fetch` de React Native n'a AUCUN delai : il est bati
 * sur XMLHttpRequest, dont le `timeout` vaut zero tant qu'on ne le regle pas, et zero veut dire
 * << attendre indefiniment >>. Une requete dont la socket s'ouvre puis se tait — un passage de
 * cellule, une perte de 4G dans un tunnel, un Nginx occupe — ne rend alors jamais la main. La
 * promesse ne se resout pas, ne rejette pas : elle disparait.
 *
 * CE QUE CELA A COUTE, ET C'EST LE BUG DU 14 NOVEMBRE. `loadRoute` leve `recalculating` avant
 * l'appel et le rabaisse dans son `finally`. Un `finally` qui n'arrive jamais laisse l'etat
 * leve pour toujours : la pastille << Recalcul en cours >> restait a l'ecran sans fin, et comme
 * ce meme etat MASQUE le guidage de voie et le message d'echec, le conducteur se retrouvait
 * devant un ecran qui ne disait plus rien et ne recalculait plus rien. Trois symptomes, une
 * seule cause.
 *
 * VINGT SECONDES, ET NON CINQ. Le serveur a deja ses propres delais — cinq secondes pour un
 * recalcul presse, douze pour un calcul complet — et c'est a LUI de repondre le premier quand
 * il le peut, parce qu'il sait dire pourquoi il echoue. Ce delai-ci n'est pas une politique de
 * patience, c'est un filet : il n'attrape que le cas ou la reponse ne viendra jamais.
 */
const DELAI_DEFAUT_MS = 20_000;

type Options = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  /** Jeton administrateur, quand la route l'exige. */
  adminToken?: string;
  signal?: AbortSignal;
  /** Delai propre a cet appel, en millisecondes. `0` renonce au filet. Voir DELAI_DEFAUT_MS. */
  timeoutMs?: number;
};

/**
 * Appel API.
 *
 * Le jeton appareil est ajoute automatiquement : aucun ecran n'a besoin de
 * savoir qu'il existe. Les messages d'erreur du serveur sont deja rediges en
 * francais et peuvent etre affiches tels quels.
 */
export async function api<T>(path: string, options: Options = {}, retrying = false): Promise<T> {
  const url = new URL(apiBase() + path);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }

  // Le jeton d'appareil est obtenu au besoin. Les routes publiques s'en passent tres bien,
  // mais l'obtenir ici evite d'avoir a y penser dans chaque ecran — et surtout evite qu'un
  // echec d'inscription au premier lancement rende la contribution impossible a jamais.
  const token = options.adminToken ?? (await ensureDeviceToken());
  const headers: Record<string, string> = { accept: 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['content-type'] = 'application/json';

  /* LE FILET, ARME ICI ET DESARME DANS LE `finally`.
   *
   * On COMPOSE avec le signal de l'appelant plutot que de choisir entre les deux : un ecran qui
   * abandonne son appel (admin.tsx le fait) doit continuer a pouvoir le faire, et le delai doit
   * s'appliquer aussi a ceux qui n'en passent pas. `AbortSignal.any` fait exactement cela.
   *
   * SA PRESENCE EST VERIFIEE AVANT USAGE : `AbortSignal.any` est recent, et le moteur
   * JavaScript d'un vieil Android peut ne pas l'avoir. Sans lui, on garde le delai seul quand
   * l'appelant n'a pas donne de signal, et le signal de l'appelant sinon — jamais une erreur. */
  const delaiMs = options.timeoutMs ?? DELAI_DEFAUT_MS;
  const minuteur = delaiMs > 0 ? new AbortController() : null;
  const echeance = minuteur ? apres(delaiMs, () => minuteur.abort()) : null;
  const signal = (() => {
    if (!minuteur) return options.signal;
    if (!options.signal) return minuteur.signal;
    const composer = (AbortSignal as { any?: (s: AbortSignal[]) => AbortSignal }).any;
    return composer ? composer([options.signal, minuteur.signal]) : options.signal;
  })();

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal,
    });
  } catch (error) {
    /* LE DELAI EXPIRE EST UNE PANNE RESEAU, PAS UN ABANDON. L'appelant doit pouvoir la
     * distinguer d'un `AbortError` qu'il aurait lui-meme provoque — sans quoi un ecran qui
     * traite l'abandon comme un non-evenement avalerait silencieusement un vrai echec. */
    if (minuteur?.signal.aborted && !options.signal?.aborted) {
      throw new ApiError(0, 'delai_depasse', "Le serveur n'a pas repondu. Verifiez la connexion.");
    }
    /* Le serveur n'a pas ete joint du tout. Si c'est le NOM qui n'a pas pu etre traduit, on
     * tente le second et on refait l'appel — une seule fois, car `retrying` empeche de
     * tourner en rond entre les deux noms. L'abandon volontaire (`signal`) n'est pas une
     * panne : il ne doit surtout pas faire changer d'hote. */
    if (options.signal?.aborted || retrying || !pannePossibleDeNom(error) || !basculerHote()) {
      throw error;
    }
    return api<T>(path, options, true);
  }

  /* LE MINUTEUR COURT ENCORE PENDANT LA LECTURE DU CORPS, et ce n'est pas un detail.
   *
   * Un serveur peut envoyer ses entetes puis se taire : `fetch` a deja rendu la main, et c'est
   * `text()` qui attend pour toujours. Desarmer le minuteur des que la reponse existe aurait
   * laisse ce cas-la aussi ouvert que celui qu'on vient de fermer — la meme panne, deux lignes
   * plus bas. On ne le desarme qu'une fois le corps entierement lu.
   *
   * Sur les chemins d'erreur ci-dessus, le minuteur n'est pas desarme : c'est sans consequence,
   * `abort()` sur une requete terminee ne fait rien, et aucune reference n'est retenue. */
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    if (minuteur?.signal.aborted && !options.signal?.aborted) {
      throw new ApiError(0, 'delai_depasse', "Le serveur a coupe sa reponse. Verifiez la connexion.");
    }
    throw error;
  } finally {
    echeance?.();
  }
  // Toutes les reponses ne viennent pas de l'API : un 502 ou un 504 est produit par Nginx
  // et renvoie une page HTML. `JSON.parse` levait alors une SyntaxError brute, que les
  // ecrans — qui attendent tous une ApiError — laissaient remonter jusqu'a l'utilisateur
  // sous forme d'ecran rouge. Un corps illisible est traite comme une absence de corps.
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      if (response.ok) {
        throw new ApiError(response.status, 'reponse_illisible', "Le serveur a repondu quelque chose d'inattendu.");
      }
    }
  }

  if (!response.ok) {
    const error = payload as { error?: string; message?: string; details?: unknown } | null;

    // Jeton d'appareil refuse : il a expire (400 jours) ou le serveur a change de secret. On
    // l'oublie et on retente une fois avec une inscription neuve, plutot que de laisser
    // l'utilisateur devant un « Appareil non identifie » qu'aucune action de sa part ne peut
    // resoudre. La reprise est conditionnee au MOTIF renvoye par le serveur, jamais au seul
    // code 401 : un mauvais mot de passe administrateur renvoie lui aussi 401, et effacer
    // l'identite de l'appareil a cette occasion serait absurde.
    if (error?.error === 'device_token_requis' && !retrying && !options.adminToken) {
      forgetDeviceToken();
      if (await ensureDeviceToken()) return api<T>(path, options, true);
    }

    throw new ApiError(
      response.status,
      error?.error ?? 'erreur_reseau',
      error?.message ?? "Le serveur n'a pas repondu correctement.",
      error?.details,
    );
  }

  return payload as T;
}

type RawResponse = { status: number; body: string };

/**
 * Voie 1 : multipart compose cote NATIF, a partir du chemin du fichier.
 *
 * C'est la voie preferee — le fichier ne transite jamais par la memoire JavaScript, ce qui
 * compte pour une photo sur un telephone d'entree de gamme. Elle repose en revanche sur une
 * fonction depreciee d'expo-file-system, qui leve `UnavailabilityError` si le module natif
 * ne l'expose pas. D'ou la voie 2.
 */
async function postPhotoNative(uri: string, token: string): Promise<RawResponse> {
  const result = await uploadAsync(`${apiBase()}/photos`, uri, {
    httpMethod: 'POST',
    uploadType: FileSystemUploadType.MULTIPART,
    // Le serveur lit la premiere partie fichier de la requete (`req.file()`, voir
    // apps/api/src/routes/photos.ts) ; le nom du champ reste `file` pour rester explicite.
    fieldName: 'file',
    mimeType: 'image/jpeg',
    headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
  });
  return { status: result.status, body: result.body };
}

/**
 * Voie 2 : `FormData` avec un objet `File` d'expo-file-system.
 *
 * Le `fetch` d'Expo n'accepte que trois formes de piece jointe — une chaine, un `Blob`, ou un
 * objet exposant `bytes()` (voir expo/src/winter/fetch/convertFormData.ts). L'objet
 * `{ uri, name, type }` employe partout dans l'ecosysteme React Native n'en est aucune, d'ou
 * l'erreur « Unsupported FormDataPart implementation ». `File` en est une : il implemente
 * `Blob` et porte un `name`, donc le nom de fichier arrive bien au serveur — sans quoi la
 * partie serait recue comme un simple champ de texte et `req.file()` ne trouverait rien.
 */
async function postPhotoFetch(uri: string, token: string): Promise<RawResponse> {
  const form = new FormData();
  form.append('file', new File(uri) as unknown as Blob, 'photo.jpg');

  const response = await fetch(`${apiBase()}/photos`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body: form,
  });
  return { status: response.status, body: await response.text() };
}

/**
 * Envoi d'une photo, avec repli.
 *
 * Deux voies independantes, parce qu'aucune ne peut etre verifiee ailleurs que sur un
 * telephone : si la premiere n'est pas disponible sur cet appareil ou ce SDK, la seconde
 * prend le relais. Une erreur RENVOYEE PAR LE SERVEUR (photo trop lourde, jeton refuse) ne
 * declenche pas le repli — la seconde voie echouerait de la meme facon, et reessayer ne
 * ferait que doubler l'attente.
 */
export async function uploadPhoto(uri: string, retrying = false): Promise<{ id: string; url: string }> {
  // Cette route exige un appareil identifie : sans jeton, elle repond 401 et la photo est
  // perdue apres que l'utilisateur a rempli tout le formulaire.
  const token = await ensureDeviceToken();
  if (!token) {
    throw new ApiError(401, 'appareil_non_identifie', "L'appareil n'a pas pu s'identifier. Verifiez la connexion.");
  }

  let result: RawResponse;
  try {
    result = await postPhotoNative(uri, token);
  } catch (nativeError) {
    try {
      result = await postPhotoFetch(uri, token);
    } catch (fetchError) {
      // Les deux voies ont echoue avant meme d'atteindre le serveur : on remonte les DEUX
      // raisons. Diagnostiquer a distance avec un seul des deux messages est impossible.
      const first = nativeError instanceof Error ? nativeError.message : String(nativeError);
      const second = fetchError instanceof Error ? fetchError.message : String(fetchError);
      throw new ApiError(0, 'photo_envoi_impossible', `envoi impossible (natif: ${first} | fetch: ${second})`);
    }
  }

  // Seule `requireDevice` protege cette route : un 401 y signifie toujours que le jeton
  // d'appareil est refuse.
  if (result.status === 401 && !retrying) {
    forgetDeviceToken();
    if (await ensureDeviceToken()) return uploadPhoto(uri, true);
  }

  if (result.status < 200 || result.status >= 300) {
    // Le corps d'erreur de l'API porte deja un message en francais ; on le prefere au notre
    // quand il est lisible.
    let message = `La photo n'a pas pu etre envoyee (${result.status}).`;
    try {
      const body = JSON.parse(result.body) as { message?: string };
      if (body?.message) message = body.message;
    } catch {
      /* corps illisible : on garde le message generique */
    }
    throw new ApiError(result.status, 'photo_refusee', message);
  }

  return JSON.parse(result.body) as { id: string; url: string };
}

/**
 * ENVOI DE LA VIDEO DE PRESENTATION D'UNE FICHE VIP — document du 24 novembre, priorite 2.
 *
 * LE MEME ALLER-RETOUR QUE LA PHOTO, PAS UNE VARIANTE : deux voies d'envoi, le jeton
 * d'appareil renouvele une fois sur 401, et les deux raisons remontees si les deux voies
 * echouent. Ce n'est pas de la recopie par facilite — c'est l'envoi natif qui compte ici plus
 * encore que pour une photo. `uploadAsync` diffuse le fichier depuis le disque, alors que la
 * voie `fetch` le charge en memoire : vingt megaoctets charges d'un bloc font tomber
 * l'application sur un telephone d'entree de gamme, ceux-la memes que le client utilise pour
 * ses essais. La voie `fetch` reste le filet, jamais le chemin normal.
 *
 * LA DUREE VOYAGE AVEC LE FICHIER, en champ de formulaire : le serveur ne sait pas lire une
 * video — il faudrait ffmpeg pour cela — et le telephone, lui, la connait. Elle n'est
 * qu'indicative (voir routes/videos.ts), la limite reelle est posee a la prise de vue.
 */
export async function uploadVideo(
  uri: string,
  dureeS?: number,
  retrying = false,
): Promise<{ id: string; url: string }> {
  const token = await ensureDeviceToken();
  if (!token) {
    throw new ApiError(401, 'appareil_non_identifie', "L'appareil n'a pas pu s'identifier. Verifiez la connexion.");
  }

  const duree = typeof dureeS === 'number' && Number.isFinite(dureeS) && dureeS > 0 ? String(Math.round(dureeS)) : '';

  let result: RawResponse;
  try {
    result = await uploadAsync(`${apiBase()}/videos`, uri, {
      httpMethod: 'POST',
      uploadType: FileSystemUploadType.MULTIPART,
      fieldName: 'file',
      mimeType: 'video/mp4',
      parameters: duree ? { duree } : undefined,
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
    }).then((r) => ({ status: r.status, body: r.body }));
  } catch (nativeError) {
    try {
      const form = new FormData();
      form.append('file', new File(uri) as unknown as Blob, 'video.mp4');
      if (duree) form.append('duree', duree);
      const response = await fetch(`${apiBase()}/videos`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
        body: form,
      });
      result = { status: response.status, body: await response.text() };
    } catch (fetchError) {
      const first = nativeError instanceof Error ? nativeError.message : String(nativeError);
      const second = fetchError instanceof Error ? fetchError.message : String(fetchError);
      throw new ApiError(0, 'video_envoi_impossible', `envoi impossible (natif: ${first} | fetch: ${second})`);
    }
  }

  if (result.status === 401 && !retrying) {
    forgetDeviceToken();
    if (await ensureDeviceToken()) return uploadVideo(uri, dureeS, true);
  }

  if (result.status < 200 || result.status >= 300) {
    let message = `La video n'a pas pu etre envoyee (${result.status}).`;
    try {
      const body = JSON.parse(result.body) as { message?: string };
      if (body?.message) message = body.message;
    } catch {
      /* corps illisible : on garde le message generique */
    }
    throw new ApiError(result.status, 'video_refusee', message);
  }

  return JSON.parse(result.body) as { id: string; url: string };
}

export { BASE_URL };
