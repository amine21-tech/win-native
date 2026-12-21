# -*- coding: utf-8 -*-
"""
LE SEUL VERIFICATEUR QUI PARLE A LA MACHINE REELLE. Tous les autres lisent le depot.

CE QU'IL EST VENU CORRIGER, ET POURQUOI AUCUN AUTRE NE POUVAIT LE VOIR.

Le 20 novembre, les cinquante et un verificateurs du projet etaient au vert. La synthese du
18 novembre etait declaree appliquee, sous-exigence par sous-exigence — et elle l'etait, DANS LE
DEPOT. Sur le serveur, deux fichiers n'avaient jamais ete copies :

  - routes/health.ts : GET /v2/config repondait << route inconnue >>. Le rayon VIP ne pouvait
    donc pas etre ajuste depuis le serveur, alors que c'etait la demande meme du point A.

Un seul fichier manquait donc reellement. J'avais accuse routes/jobs.ts du meme retard, sur la
foi d'un test de ce script qui mesurait la mauvaise chose : il interrogeait de tres loin, ou les
offres sont hors de la portee que l'employeur a payee, et prenait ce vide pour un parametre
ignore. Le curseur emploi fonctionnait. Le test est refait plus bas, et le raisonnement est
explique a l'endroit ou il sert.

Le script de deploiement ne copiait que les fichiers du DERNIER commit touchant l'API ; un
correctif suivi d'un autre commit disparaissait de la liste pour toujours. Cela est corrige dans
deploy/maj-api.sh, qui recopie desormais l'API entiere. Mais un script corrige ne prouve rien :
il faut pouvoir INTERROGER LA MACHINE.

C'est la pire categorie de panne, celle ou le code est juste et ou tout le monde croit la chose
reglee : << ca marche sur le site, c'est casse sur Android >>. Une relecture du depot ne peut pas
la voir, par construction. Seule une question posee au serveur peut y repondre.

CE SCRIPT N'EST PAS DANS LA CHAINE DE CONSTRUCTION, et c'est voulu : il depend du reseau et d'une
machine qui peut etre arretee. Il se lance A LA MAIN, APRES CHAQUE DEPLOIEMENT.

Usage, depuis la racine du depot :
  python -I apps/mobile/scripts/verifier-serveur-en-ligne.py
"""
import io
import json
import os
import re
import ssl
import sys
import urllib.error
import urllib.request

# L'adresse n'est pas ecrite en dur : on la lit la ou l'application la lit, pour qu'un changement
# de serveur ne laisse pas ce script interroger l'ancien.
app_json = io.open(os.path.join('apps', 'mobile', 'app.json'), encoding='utf-8').read()
trouve = re.search(r'"apiBaseUrl"\s*:\s*"([^"]+)"', app_json)
if not trouve:
    print('  NON   apiBaseUrl introuvable dans apps/mobile/app.json')
    sys.exit(1)
BASE = trouve.group(1).rstrip('/')

# Le certificat de nip.io est valide, mais l'autorite peut manquer dans le magasin de Python sous
# Windows. On verifie la LOGIQUE du serveur, pas sa chaine de certification : celle-ci est
# controlee par le telephone lui-meme a chaque appel.
CTX = ssl.create_default_context()
CTX.check_hostname = False
CTX.verify_mode = ssl.CERT_NONE

resultats = []


def demander(chemin, delai=25):
    """Rend (code HTTP, objet JSON) ou (0, None) si le serveur est injoignable."""
    try:
        with urllib.request.urlopen(BASE + chemin, timeout=delai, context=CTX) as r:
            return r.status, json.loads(r.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode('utf-8'))
        except Exception:
            return e.code, None
    except Exception as e:
        print('  NON   serveur injoignable : %s' % e)
        sys.exit(1)


def verifier(titre, vrai, pourquoi=''):
    resultats.append(vrai)
    print('  %s  %s%s' % ('ok  ' if vrai else 'NON ', titre, '  - ' + pourquoi if pourquoi else ''))


print('')
print('============================================================')
print('LE SERVEUR REEL : %s' % BASE)
print('============================================================')

code, corps = demander('/status')
verifier("l'API repond", code == 200 and isinstance(corps, dict) and corps.get('ok') is True)

print('')
print('POINT A - LE RAYON VIP SE REGLE DEPUIS LE SERVEUR')
code, corps = demander('/config')
verifier(
    'la route /config existe',
    code == 200,
    'si elle manque, routes/health.ts n a pas ete deploye et le rayon est fige dans l APK',
)
verifier(
    'et elle rend un rayon VIP exploitable',
    isinstance(corps, dict) and isinstance(corps.get('vipRadiusKm'), (int, float)),
    '<< modifiable depuis le serveur sans mise a jour de l app >>',
)
if isinstance(corps, dict) and corps.get('vipRadiusKm') is not None:
    print('        rayon annonce par le serveur : %s km' % corps['vipRadiusKm'])

print('')
print('POINT A - LES PARTENAIRES SEULS, SUR LEUR PROPRE RAYON')
BOITE = 'bbox=2.8,36.5,3.3,37.0'
_, tous = demander('/places/in-bounds?' + BOITE)
_, vip = demander('/places/in-bounds?' + BOITE + '&partners=1')
lignes_tous = (tous or {}).get('items', [])
lignes_vip = (vip or {}).get('items', [])
verifier(
    'partners=1 ne rend que des partenaires',
    len(lignes_vip) > 0 and all(l.get('isPartner') for l in lignes_vip),
    'l application appelle cette route deux fois, sur deux rayons differents',
)
verifier(
    'et il filtre reellement',
    len(lignes_vip) < len(lignes_tous),
    'sinon les vingt kilometres chargeraient toute la ville',
)
print('        %d lieux dans la boite, dont %d partenaires' % (len(lignes_tous), len(lignes_vip)))

print('')
print('POINT E.3 - LE CURSEUR DE L EMPLOI AGIT SUR LE SERVEUR')
# LE PREMIER TEST ECRIT ICI MESURAIT LA MAUVAISE CHOSE, ET IL A PRODUIT UNE FAUSSE ACCUSATION.
#
# Il interrogeait depuis Constantine avec un rayon de 2000 km, et concluait d'un resultat vide
# que le serveur ignorait le parametre. C'etait faux. La requete compose DEUX conditions qui ne
# se remplacent pas :
#
#   - portee_m, la PERMISSION de l'annonce : jusqu'ou l'employeur a paye pour etre vu ;
#   - le rayon du curseur, la PREFERENCE du chercheur : jusqu'ou il accepte d'aller travailler.
#
# Depuis Constantine, les offres d'Alger sont hors de LEUR PROPRE portee : zero resultat est le
# comportement correct, et aucun curseur au monde ne doit les faire apparaitre. Un chercheur ne
# peut pas voir plus loin que ce qui lui est destine.
#
# LE TEST JUSTE ISOLE LE CURSEUR : on se place a une dizaine de kilometres d'une offre reelle —
# assez loin pour qu'un petit rayon l'exclue, assez pres pour rester dans la portee payee — et on
# compare un rayon serre a un rayon large. Si le curseur agit, le premier ne la voit pas et le
# second la voit.
_, toutes = demander('/jobs?lat=36.75&lon=3.06&radiusKm=2000')
offres = (toutes or {}).get('items', [])
if not offres:
    print('  --    aucune offre dans la base : le curseur ne peut pas etre mis a l epreuve')
else:
    # Un dixieme de degre de latitude fait environ onze kilometres, partout.
    cible = offres[0]
    sonde = 'lat=%.5f&lon=%.5f' % (cible['lat'] + 0.09, cible['lon'])
    _, serre = demander('/jobs?' + sonde + '&radiusKm=1')
    _, large = demander('/jobs?' + sonde + '&radiusKm=50')
    n_serre = len((serre or {}).get('items', []))
    n_large = len((large or {}).get('items', []))
    if n_large == 0:
        print('  --    aucune offre ne porte jusqu a dix kilometres : rien a mettre a l epreuve')
    else:
        verifier(
            'un rayon de 1 km exclut une offre situee a dix kilometres',
            n_serre < n_large,
            'le curseur est valide de 0 a 2000 km : un rayon ignore le rend decoratif',
        )
        print('        a dix kilometres de l offre : %d a 1 km, %d a 50 km'
              % (n_serre, n_large))

print('')
print('LES PREMIERES FRAPPES D UNE RECHERCHE')
# LA RECHERCHE SE FAIT A LA FRAPPE : avant << alger >>, le telephone a deja demande << a >> et
# << al >>. Ces deux-la ont rendu 500 (42P10) jusqu'au 21 decembre 2026, parce que les mots de
# moins de trois lettres sont ecartes et qu'il restait alors un entier nu dans le ORDER BY, que
# PostgreSQL lit comme un numero de colonne. Aucun des soixante-quinze verificateurs du depot
# ne pouvait le voir : il faut que la requete parte vraiment.
# ON LIT LE CODE AVANT LE CORPS : un 500 porte un corps sans << items >>, donc indistinguable
# d'une zone vide si l'on se fie au corps seul (la lecon du 25 novembre).
for saisie in ('a', 'al', 'alger'):
    code_r, _ = demander('/places/search?q=%s&limit=1' % saisie)
    verifier(
        'la recherche de « %s » aboutit' % saisie,
        code_r == 200,
        'code %s' % code_r if code_r != 200 else 'une saisie courte est une saisie en cours',
    )

print('')
print('FICHE VIP PREMIUM - LES DEUX CHAMPS ARRIVENT JUSQU AU TELEPHONE')
_, rech = demander('/places/search?q=clinique&lat=36.75&lng=3.06')
items = (rech or {}).get('items', [])
if not items:
    print('  --    aucun lieu renvoye : les champs ne peuvent pas etre mis a l epreuve')
else:
    premier = items[0]
    verifier('le champ horaires est renvoye', 'horaires' in premier,
             'ameliorations 4 : sans lui, aucun horaire ne peut s afficher')
    verifier('la note moyenne est renvoyee', 'avisNote' in premier)
    verifier('le nombre d avis aussi', 'avisCount' in premier,
             'amelioration 5 : le seuil de trois avis se calcule dessus')

print('')
print('PHOTO A L ARRIVEE - LES DEUX CHAMPS DE LA PAGE 3 SONT-ILS SUR LA MACHINE ?')
# CE BLOC EXISTE PARCE QUE CE SCRIPT EST RESTE VERT SUR UN DEPLOIEMENT INCOMPLET, LE 7 DECEMBRE.
#
# La page 3 du document << Fleches v2 >> ajoute deux champs aux photos d'un lieu : `createdAt`,
# qui sert a choisir la plus recente et a ecrire << il y a 2 jours >>, et `communaute`, qui dit
# si la photo vient d'un utilisateur WIN. Les deux etaient dans le depot, tous les autres
# controles etaient verts, ce script annoncait << le serveur en ligne est a jour >> — et le
# serveur renvoyait toujours ses cinq anciens champs. C'est la meme mecanique que les deux
# fichiers jamais deployes du 20 novembre, et c'est exactement ce que ce script doit voir.
#
# IL FAUT OUVRIR LA FICHE COMPLETE, ET NON LIRE LA RECHERCHE. `/places/search` ne porte pas les
# photos ; seul `/places/{id}` les renvoie. Le premier bloc cherche donc un lieu QUI A des
# photos, et c'est la condition du test : un serveur dont la base n'a aucune photo ne prouve
# rien, et le dire est plus utile qu'un vert.
BOITES_PHOTOS = ('bbox=2.8,36.5,3.3,37.0', 'bbox=3.9,36.5,4.4,36.9')
photos_vues = None
lieu_vu = None
for _boite in BOITES_PHOTOS:
    _, _lot = demander('/places/in-bounds?' + _boite)
    for _ligne in (_lot or {}).get('items', []):
        if not _ligne.get('id'):
            continue
        _, _fiche = demander('/places/%s' % _ligne['id'])
        _photos = (_fiche or {}).get('photos') or []
        if _photos:
            photos_vues = _photos
            lieu_vu = (_fiche or {}).get('name')
            break
    if photos_vues:
        break

if not photos_vues:
    print('  --    aucun lieu avec photo dans la base : les deux champs ne peuvent pas etre vus')
else:
    champs = set(photos_vues[0].keys())
    verifier(
        'le champ createdAt est renvoye avec les photos',
        'createdAt' in champs,
        'sans lui, le panneau d arrivee ne peut ni choisir la plus recente ni dater la photo',
    )
    verifier(
        'le champ communaute est renvoye avec les photos',
        'communaute' in champs,
        '<< Source : photos communaute WIN uniquement >> ne peut pas etre applique sans lui',
    )
    verifier(
        'et les cinq anciens champs sont toujours la',
        {'id', 'url', 'thumbUrl', 'credit', 'position'} <= champs,
        'la page 3 AJOUTE deux champs : elle ne remplace rien',
    )
    print('        %s : %d photo(s), champs = %s'
          % (lieu_vu, len(photos_vues), ' '.join(sorted(champs))))

print('')
print("LES SYMBOLES DE LA CARTE - LE CODE HTTP D'ABORD, LE CORPS ENSUITE")
# LA LECON DU 25 NOVEMBRE, ET ELLE EST A MOI. GET /reports/nearby repondait 500 (code Postgres
# 42883 : un parametre non transtype multiplie par un interval, voir routes/reports.ts). Le
# client disait << les symboles n'apparaissent pas comme avant >>, et c'etait exact : c'est la
# SEULE route par laquelle l'application charge les symboles.
#
# J'ai interroge cette route dix fois, sur dix regions, et conclu << zero signalement, la base
# est vide >>. Elle contenait cinquante-et-un dos d'ane. Mon tort : j'ai lu le corps avec un
# defaut a liste vide — `data.get('items', [])` — et un corps d'erreur ne porte pas de champ
# `items`. Un 500 se lisait donc exactement comme une zone sans signalement.
#
# D'OU CES DEUX CONTROLES SEPARES, ET DANS CET ORDRE. Le premier ne regarde que le CODE : une
# route qui echoue doit le dire, meme si le corps a la forme attendue. Le second regarde le
# contenu, et il n'est joue que si le premier a passe.
code_sig, sig = demander('/reports/nearby?lat=36.7538&lon=3.0588&radius=25000')
verifier(
    'GET /reports/nearby repond 200, et non 500',
    code_sig == 200,
    'code %s%s' % (code_sig, ' - pg %s' % (sig or {}).get('details', {}).get('pgCode', '?')
                   if code_sig != 200 else ''),
)
if code_sig == 200:
    verifier(
        'et son corps porte bien une LISTE d items',
        isinstance((sig or {}).get('items'), list),
        "c'est la forme que l'application attend : une absence de champ n'est pas une liste vide",
    )
    # ET LA ROUTE DOIT RENDRE QUELQUE CHOSE QUELQUE PART. Une liste vide est legitime au milieu
    # du Sahara ; elle ne l'est pas sur toute l'Algerie a la fois. On balaie donc les regions ou
    # le client essaie, et il suffit qu'UNE seule reponde pour que le filtre de lecture soit
    # dedouane. C'est ce test-la qui aurait crie le 16 novembre.
    REGIONS = [
        ('Alger', 36.7538, 3.0588), ('Oran', 35.6970, -0.6308),
        ('Constantine', 36.3650, 6.6147), ('Tizi Ouzou', 36.7169, 4.0497),
        ('Bejaia', 36.7509, 5.0567), ('Azeffoun', 36.8928, 4.4247),
        ('Blida', 36.4703, 2.8277), ('Setif', 36.1898, 5.4108),
        ('Annaba', 36.9000, 7.7667), ('Bouira', 36.3752, 3.9021),
        ('Boumerdes', 36.7667, 3.4772), ('Tipaza', 36.5892, 2.4486),
    ]
    trouves = []
    for nom, la, lo in REGIONS:
        c, d = demander('/reports/nearby?lat=%s&lon=%s&radius=25000' % (la, lo))
        n = len(d.get('items', [])) if (c == 200 and isinstance(d, dict)) else -1
        if n > 0:
            trouves.append('%s:%d' % (nom, n))
    verifier(
        'au moins une region du nord renvoie des symboles',
        len(trouves) > 0,
        ', '.join(trouves) if trouves else
        'douze regions a vide : ce n est plus une absence de donnees, c est un filtre de lecture',
    )

print('')
if all(resultats):
    print('Le serveur en ligne est a jour : tout ce que les syntheses demandent y repond.')
    print('')
    sys.exit(0)

print('LE SERVEUR EST EN RETARD SUR LE DEPOT. Le code peut etre juste et la machine ancienne :')
print("c'est exactement le defaut que ce script existe pour montrer. A lancer SUR LE VPS :")
print('')
print('  curl -fsSL "https://raw.githubusercontent.com/amine21-tech/win-native/main'
      '/deploy/maj-api.sh?v=$(date +%s)" | bash')
print('')
sys.exit(1)
