"""Verifie que les quatre-vingts enregistrements derija et le code se repondent.

POURQUOI CE SCRIPT A COTE DE verifier-voix-derija.ts. L'autre eprouve la REGLE : quand une
annonce est jouee en clips et quand elle passe a la synthese. Il ne peut pas regarder les
FICHIERS — `require` d'un .wav est resolu par Metro, jamais par Node, si bien qu'un script qui
importerait la table des clips echouerait au chargement, avant d'avoir rien prouve.

Or c'est precisement la que vit le defaut le plus silencieux : une cle qui designe un fichier
absent. Metro ne construit alors tout simplement pas l'application — mais l'erreur n'apparait
qu'a la compilation de l'APK, treize minutes plus tard, dans un journal d'integration continue.
Ici, elle apparait en une seconde.

CE QUI EST VERIFIE, ET CE QUI CHANGE PAR RAPPORT AU TAMAZIGHT. En kabyle, les quatre-vingt-douze
cles ont leur fichier : la verification est une egalite. En derija il en manque DOUZE, et c'est
le coeur de ce script : on ne se contente pas de compter, on exige que les douze absentes soient
NOMMEES dans CLES_DERIJA_MANQUANTES. Une cle oubliee par erreur se distingue ainsi d'une cle
qu'on sait manquante — sans cela, le jour ou le locuteur livre `d700m`, rien ne dirait que la
liste a cesse d'etre a jour.

  - les quatre-vingts cles de la liste ont leur fichier, et chaque fichier a sa cle ;
  - chaque `require` designe son PROPRE fichier (une cle qui pointe ailleurs jouerait la
    mauvaise phrase, et aucun typecheck ne le verrait) ;
  - les deux listes, enregistrees et manquantes, partitionnent exactement CLES_VOIX : aucune
    cle dans les deux, aucune cle dans ni l'une ni l'autre ;
  - chaque clip est au format attendu — 16 kHz, mono, 16 bits, comme le tamazight ;
  - aucun clip n'est une prise ratee ni une phrase entiere ;
  - le poids total reste raisonnable pour un APK, les deux langues reunies.

Usage, depuis la racine du depot :
  python -I apps/mobile/scripts/verifier-voix-derija.py
"""
import io
import os
import re
import struct

RACINE = os.path.join(os.path.dirname(__file__), '..')
CLIPS = os.path.join(RACINE, 'assets', 'voix', 'dz')
CLIPS_KAB = os.path.join(RACINE, 'assets', 'voix', 'kab')
REGLES_VOIX = os.path.join(RACINE, 'src', 'speech', 'voixKabRegles.ts')
REGLES_DZ = os.path.join(RACINE, 'src', 'speech', 'voixDzRegles.ts')
TABLE = os.path.join(RACINE, 'src', 'speech', 'voixDz.ts')

FREQUENCE = 16000
CANAUX = 1
BITS = 16

# Memes bornes qu'en tamazight. En deca, c'est une prise ratee — un souffle, un clic. Au-dela,
# c'est que le locuteur a enregistre une phrase entiere la ou on attendait un morceau, et
# l'enchainement de deux clips durerait plus longtemps que l'approche du virage.
DUREE_MIN_S = 0.3
DUREE_MAX_S = 4.0

# Poids admis pour LES DEUX LANGUES REUNIES : c'est ce qui compte dans l'APK, et le derija
# vient de doubler le volume d'audio embarque. Kabyle 4,6 Mo + derija 4,2 Mo.
POIDS_MAX_MO = 12.0

fautes = []


def verifier(nom, ok, detail=''):
    print('  %s  %s%s' % ('ok  ' if ok else 'FAUX', nom, ('  - ' + detail) if detail else ''))
    if not ok:
        fautes.append(nom)


def liste_ts(texte, nom):
    """Les chaines d'un tableau `export const NOM = [...] as const;`."""
    bloc = re.search(r'export const %s = \[(.*?)\] as const;' % nom, texte, re.S)
    return re.findall(r"'([A-Za-z0-9]+)'", bloc.group(1)) if bloc else []


def entete(chemin):
    with io.open(chemin, 'rb') as f:
        d = f.read(44)
    if d[:4] != b'RIFF' or d[8:12] != b'WAVE' or d[12:16] != b'fmt ':
        return None
    tag, canaux, freq, _bps, _align, bits = struct.unpack('<HHIIHH', d[20:36])
    taille = struct.unpack('<I', d[40:44])[0]
    return tag, canaux, freq, bits, taille


print('\n' + '=' * 78)
print("LES SOIXANTE-QUINZE ENREGISTREMENTS DERIJA ET LES DIX-SEPT QUI MANQUENT")
print('=' * 78)

texte_dz = io.open(REGLES_DZ, encoding='utf-8').read()
enregistrees = liste_ts(texte_dz, 'CLES_DERIJA')
manquantes = liste_ts(texte_dz, 'CLES_DERIJA_MANQUANTES')
toutes = liste_ts(io.open(REGLES_VOIX, encoding='utf-8').read(), 'CLES_VOIX')

texte_table = io.open(TABLE, encoding='utf-8').read()
requis = re.findall(
    r"^  ([A-Za-z0-9]+): require\('\.\./\.\./assets/voix/dz/([A-Za-z0-9]+)\.wav'\)",
    texte_table,
    re.M,
)
cles_table = {c for c, _ in requis}
fichiers = {f[:-4] for f in os.listdir(CLIPS) if f.endswith('.wav')}

print('\n  Les deux listes partitionnent les quatre-vingt-douze phrases du guidage')
verifier(
    'la liste de reference du guidage est bien lue',
    len(toutes) == 92,
    '%d cles dans CLES_VOIX' % len(toutes),
)
# AUCUN CHIFFRE N'EST ECRIT ICI, ET C'EST VOULU. La version precedente exigeait << 80 et 12 >>
# en toutes lettres ; la livraison nommee du 9 decembre a fait 75 et 17, et le controle serait
# devenu faux sans que rien ne soit casse. Ce qui doit tenir est la PARTITION : chaque phrase
# du guidage est enregistree ou declaree absente, jamais les deux, jamais aucune des deux.
verifier(
    'les enregistrees et les absentes font ensemble le guidage entier',
    len(enregistrees) + len(manquantes) == len(toutes),
    '%d + %d = %d' % (len(enregistrees), len(manquantes), len(toutes)),
)
verifier(
    'aucune cle n est a la fois enregistree et declaree manquante',
    not (set(enregistrees) & set(manquantes)),
    ' '.join(sorted(set(enregistrees) & set(manquantes))),
)
oubliees = set(toutes) - set(enregistrees) - set(manquantes)
verifier(
    'aucune phrase du guidage n est passee sous silence',
    not oubliees,
    ' '.join(sorted(oubliees)) or 'une cle ni enregistree ni declaree manquante serait invisible',
)
inventees = (set(enregistrees) | set(manquantes)) - set(toutes)
verifier(
    'et aucune cle inventee ne traine dans les deux listes',
    not inventees,
    ' '.join(sorted(inventees)) or 'un clip jamais joue pese pour rien dans l APK',
)

print('\n  La table des require, la liste, et le disque disent la meme chose')
verifier(
    'la table des require couvre exactement la liste',
    cles_table == set(enregistrees),
    'en trop : %s - absentes : %s'
    % (sorted(cles_table - set(enregistrees)), sorted(set(enregistrees) - cles_table)),
)
verifier(
    'chaque require designe son propre fichier',
    all(c == f for c, f in requis),
    'une cle qui pointe vers un autre clip jouerait la mauvaise phrase, sans erreur',
)
verifier(
    'chaque cle a son fichier sur le disque',
    set(enregistrees) <= fichiers,
    'absents : %s' % sorted(set(enregistrees) - fichiers),
)
verifier(
    'aucun enregistrement n est orphelin',
    fichiers <= set(enregistrees),
    'jamais joues : %s' % sorted(fichiers - set(enregistrees)),
)
verifier(
    'les douze manquantes n ont bien AUCUN fichier',
    not (set(manquantes) & fichiers),
    ' '.join(sorted(set(manquantes) & fichiers))
    or 'un fichier livre et toujours declare manquant resterait muet pour rien',
)

print('\n  Le format de chaque clip, le meme qu en tamazight')

mauvais_format, trop_court, trop_long, octets = [], [], [], 0
for nom in sorted(fichiers):
    chemin = os.path.join(CLIPS, nom + '.wav')
    octets += os.path.getsize(chemin)
    e = entete(chemin)
    if e is None:
        mauvais_format.append('%s (entete illisible)' % nom)
        continue
    tag, canaux, freq, bits, taille = e
    if (tag, canaux, freq, bits) != (1, CANAUX, FREQUENCE, BITS):
        mauvais_format.append('%s (%d Hz, %d canaux, %d bits)' % (nom, freq, canaux, bits))
        continue
    duree = taille / (freq * canaux * bits / 8)
    if duree < DUREE_MIN_S:
        trop_court.append('%s (%.2f s)' % (nom, duree))
    elif duree > DUREE_MAX_S:
        trop_long.append('%s (%.1f s)' % (nom, duree))

verifier(
    '%d clips en %d kHz mono %d bits' % (len(fichiers), FREQUENCE // 1000, BITS),
    not mauvais_format,
    ' - '.join(mauvais_format[:4]),
)
verifier(
    'aucune prise ratee (plus de %.1f s)' % DUREE_MIN_S,
    not trop_court,
    ' - '.join(trop_court[:4]) or 'un clip plus court est un souffle, pas un mot',
)
verifier(
    'aucun clip interminable (moins de %.0f s)' % DUREE_MAX_S,
    not trop_long,
    ' - '.join(trop_long[:4]) or 'deux clips enchaines doivent tenir dans l approche du virage',
)

octets_kab = sum(
    os.path.getsize(os.path.join(CLIPS_KAB, f))
    for f in os.listdir(CLIPS_KAB)
    if f.endswith('.wav')
)
total = (octets + octets_kab) / 1048576
verifier(
    'les deux voix ensemble : %.1f Mo (derija %.1f + tamazight %.1f)'
    % (total, octets / 1048576, octets_kab / 1048576),
    total <= POIDS_MAX_MO,
    'au-dela de %.0f Mo il faudra un format compresse' % POIDS_MAX_MO,
)

print('\n  NE RIEN CASSER : le tamazight n a pas bouge')
verifier(
    'ses quatre-vingt-douze clips sont toujours la',
    len([f for f in os.listdir(CLIPS_KAB) if f.endswith('.wav')]) == 92,
    'le derija s ajoute dans son propre dossier, il ne remplace rien',
)

print(
    '\nLes soixante-quinze enregistrements derija sont en place, et les dix-sept absents sont nommes.\n'
    if not fautes
    else '\nA CORRIGER : %d verification(s) en echec.\n' % len(fautes)
)
raise SystemExit(1 if fautes else 0)
