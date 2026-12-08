# -*- coding: utf-8 -*-
"""Produit le PDF des douze phrases derija qui restent a enregistrer.

  << Donc tu utilises les vocaux disponibles et tu me generes un PDF les phrases manquent. >>
  (arsanne, 7 decembre, a la livraison des quatre-vingts prises)

A QUI CE DOCUMENT PARLE : au locuteur, pas au developpeur. Il tient sur deux pages, il nomme
chaque fichier a produire, il donne le sens en francais et la phrase derija ECRITE dans
l'application — celle qui s'affiche a l'ecran quand l'alerte apparait, et que l'enregistrement
doit dire sans la changer.

CE QUI A CHANGE LE 8 DECEMBRE, ET QUI REND CE DOCUMENT PLUS URGENT QU'HIER. Jusqu'au 7, ces
douze phrases etaient dites par la synthese arabe du telephone : moins familier, mais audible.
Le client a entendu le melange au volant et supprime le TTS pour le derija (sa synthese du
8 decembre, section A). Depuis, une phrase sans enregistrement n'est PLUS DITE DU TOUT. Sept
signalements sur onze sont donc muets, et le document le dit en toutes lettres plutot que de le
laisser decouvrir au volant.

CE QUI A COUTE CHER DANS LA LIVRAISON DU 7 DECEMBRE, ET QUE CE PDF EXISTE POUR EVITER : les
quatre-vingts fichiers sont arrives nommes << untitled - Track 1.wav >> a << Track 80.wav >>.
Rien ne disait quelle piste portait quelle phrase. L'ordre du document a servi d'hypothese, et
deux durees la contredisent encore (voir convertir-voix-derija.py). La premiere colonne du
tableau est donc le NOM DU FICHIER, et la consigne est repetee en tete : un fichier mal nomme
fait dire << tournez a gauche >> a un virage a droite, et aucun controle ne peut le voir.

LA FEUILLE DE STYLE EST CELLE DE TOUS LES DOCUMENTS WIN : deux documents du meme fournisseur
qui ne se ressemblent pas donnent l'impression de deux fournisseurs. Elle est lue dans
docs/style-win.css, et NON dans le document d'evaluation comme le fait construire-devis.py :
docs/devis/ est exclu du depot — le depot est public et les prix ne doivent pas y figurer —
si bien qu'un script qui irait la chercher la-bas marcherait sur une seule machine.

LE TEXTE DERIJA N'EST PAS INVENTE ICI. Chaque phrase arabe vient des fichiers de l'application
— i18n/locales/dz.json pour les signalements, instructions.ts pour les distances et la sortie
manquee. Une seule est une PROPOSITION, et elle est marquee comme telle : `routeBloqueeRecalcul`
n'a pas encore de phrase dans l'application, elle est composee de deux phrases existantes.

Usage, depuis la racine du depot :
  python -I apps/mobile/scripts/construire-pdf-voix-derija.py
"""
import io
import json
import os
import re
import subprocess

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.normpath(os.path.join(ICI, '..', '..', '..'))
STYLE = os.path.join(RACINE, 'docs', 'style-win.css')
LOCALE_DZ = os.path.join(RACINE, 'apps', 'mobile', 'src', 'i18n', 'locales', 'dz.json')
REGLES_DZ = os.path.join(RACINE, 'apps', 'mobile', 'src', 'speech', 'voixDzRegles.ts')
SORTIE_HTML = os.path.join(RACINE, 'docs', 'voix-derija-phrases-manquantes.html')
SORTIE_PDF = os.path.join(RACINE, 'docs', 'voix-derija-phrases-manquantes.pdf')

WKHTMLTOPDF = r'C:\Program Files\wkhtmltopdf\bin\wkhtmltopdf.exe'


def texte_dz(chemin_cle):
    """Une chaine de dz.json, par son chemin pointe. Jamais de valeur par defaut : une phrase
    absente doit arreter le script, pas se glisser vide dans un document envoye au locuteur."""
    d = json.load(io.open(LOCALE_DZ, encoding='utf-8'))
    for part in chemin_cle.split('.'):
        d = d[part]
    return d


# Les douze, dans l'ordre du guidage : d'abord ce qui se dit a chaque virage (les distances),
# puis les signalements, puis les deux messages de l'application. C'est l'ordre dans lequel le
# conducteur les rencontre, et donc celui dans lequel le locuteur garde le meme ton.
LES_DOUZE = [
    (
        'd700m',
        'Dans 700 mètres',
        'بعد 700 متر',
        "S'enchaîne avec la manœuvre : « dans 700 mètres, tournez à droite ». "
        "Le ton doit rester SUSPENDU, la phrase n'est pas finie.",
    ),
    (
        'd800m',
        'Dans 800 mètres',
        'بعد 800 متر',
        "Même enchaînement. C'est le palier le plus lointain annoncé sur autoroute.",
    ),
    (
        'dosDane',
        "Dos d'âne",
        None,
        "Arrive après « attention » et la distance : « attention, dans 300 mètres, dos d'âne ». "
        'Trois clips à la suite.',
    ),
    (
        'trou',
        'Trou sur la route',
        None,
        'Même enchaînement en trois temps que le dos d\'âne.',
    ),
    (
        'barrage',
        'Barrage',
        None,
        'Un seul enregistrement pour les trois : police, gendarmerie, armée. '
        '« Un barrage, ça reste un barrage. »',
    ),
    (
        'objet',
        'Objet sur la route',
        None,
        'Obstacle dangereux sur la chaussée.',
    ),
    (
        'incendie',
        'Incendie',
        None,
        'Feu visible depuis la route.',
    ),
    (
        'inondation',
        'Inondation',
        None,
        'Route submergée.',
    ),
    (
        'routeBloquee',
        'Route barrée',
        None,
        'Route coupée, signalée par un autre conducteur.',
    ),
    (
        'routeBloqueeRecalcul',
        'Route barrée, nouvel itinéraire en cours',
        'الطريق مسدود، راني نحسب طريق جديد',
        'PROPOSITION À REFORMULER : cette phrase n\'existe pas encore dans l\'application. '
        'Deux phrases existantes ont été mises bout à bout.',
    ),
    (
        'sortieManquee',
        'Sortie manquée',
        'فاتك المخرج',
        'Suivi du clip « recalcul en cours », déjà enregistré. Ton suspendu, là aussi.',
    ),
    (
        'aucunItineraire',
        'Aucun itinéraire',
        'ما كانش طريق',
        "Aucune route n'a pu être calculée. Le ton est une CONSTATATION, pas une consigne.",
    ),
]

# Pour les signalements, la phrase derija est celle que l'application prononce deja.
DEPUIS_LOCALE = {
    'dosDane': 'report.bump',
    'trou': 'report.pothole',
    'barrage': 'report.police',
    'objet': 'report.object',
    'incendie': 'report.fire',
    'inondation': 'report.flood',
    'routeBloquee': 'report.block',
}

LES_QUATRE_REGLES = [
    (
        'Le nom du fichier avant tout',
        "C'est la colonne « Fichier » du tableau, à la lettre près, et rien d'autre : "
        "<code>d700m.wav</code>, pas <code>Track 81.wav</code> ni <code>700 metres.wav</code>. "
        "Les quatre-vingts prises du 7 décembre sont arrivées sans nom : il a fallu deviner "
        "l'ordre, et deux pistes restent incertaines. Un fichier mal nommé fait dire "
        "« tournez à gauche » à un virage à droite, et aucune vérification ne peut le voir.",
    ),
    (
        'Aucun blanc au début ni à la fin',
        "Les clips sont joués à la suite, sans montage. Un quart de seconde de silence avant "
        "« tournez à droite » devient un trou au milieu de la phrase, juste avant la consigne.",
    ),
    (
        "Pas d'intonation descendante",
        "Sept de ces douze phrases s'enchaînent avec une autre. Une voix qui tombe, comme en fin "
        "de phrase, s'entend comme un point : le conducteur croit l'annonce terminée et "
        "n'écoute plus la suite, qui est précisément la consigne.",
    ),
    (
        'La même voix, la même distance, le même volume',
        "Ces douze prises viennent se ranger au milieu de quatre-vingts autres, déjà intégrées. "
        "Une voix plus proche du micro ou plus forte s'entend comme un défaut de "
        "l'application, pas comme une autre prise.",
    ),
]


def main():
    if not os.path.exists(STYLE):
        print('Feuille de style introuvable : %s' % STYLE)
        return 1
    style = '<style>' + io.open(STYLE, encoding='utf-8').read() + '</style>'

    # Le code est la seule source du compte : si le locuteur livre `d700m` et qu'on le branche,
    # ce document doit cesser de le reclamer. On le lit donc plutot que de l'ecrire.
    texte_regles = io.open(REGLES_DZ, encoding='utf-8').read()
    bloc = re.search(r'export const CLES_DERIJA_MANQUANTES = \[(.*?)\] as const;', texte_regles, re.S)
    declarees = set(re.findall(r"'([A-Za-z0-9]+)'", bloc.group(1))) if bloc else set()
    nommees = {c for c, _, _, _ in LES_DOUZE}
    if declarees != nommees:
        print('Le code et ce document ne nomment pas les memes phrases.')
        print('  dans le code seulement : %s' % sorted(declarees - nommees))
        print('  dans ce document seulement : %s' % sorted(nommees - declarees))
        return 1
    bloc_faites = re.search(r'export const CLES_DERIJA = \[(.*?)\] as const;', texte_regles, re.S)
    faites = len(re.findall(r"'([A-Za-z0-9]+)'", bloc_faites.group(1))) if bloc_faites else 0

    lignes = []
    for cle, francais, derija, quand in LES_DOUZE:
        if derija is None:
            derija = texte_dz(DEPUIS_LOCALE[cle])
        lignes.append(
            '<tr>'
            '<td><code>%s.wav</code></td>'
            '<td><strong>%s</strong></td>'
            '<td class="ar" dir="rtl" lang="ar">%s</td>'
            '<td class="note">%s</td>'
            '</tr>' % (cle, francais, derija, quand)
        )

    regles = ''.join(
        '<li><strong>%s.</strong> %s</li>' % (titre, corps) for titre, corps in LES_QUATRE_REGLES
    )

    corps = """
<div class="banner">
  <div class="brand">WIN <span>وين</span></div>
  <div class="subject">Voix derija &mdash; les douze phrases qui restent à enregistrer</div>
  <div class="meta">%(faites)d phrases sur 92 sont enregistrées et déjà intégrées à l'application.
  Ce document ne demande que les %(reste)d dernières. &mdash; 7 décembre</div>
</div>

<p class="lead">Les quatre-vingts prises livrées le 7 décembre sont en place : le guidage parle
derija à chaque virage, à chaque rond-point, à chaque sortie d'autoroute, et pour dix des douze
paliers de distance. La voix de synthèse a été <strong>entièrement supprimée</strong> pour le
derija, à la demande du 8 décembre : l'application ne dit plus que la voix réelle. Les douze
phrases ci-dessous sont donc, aujourd'hui, <strong>silencieuses</strong>.</p>

<h2><span class="num">1</span>Quatre règles, avant le tableau</h2>
<ol class="regles">%(regles)s</ol>
<p class="note">Le format n'a pas d'importance : WAV ou MP3, la fréquence et le nombre de canaux
de votre matériel. La conversion est faite ici, comme pour les quatre-vingts précédentes. Une
seule contrainte de durée : entre une demi-seconde et quatre secondes par phrase.</p>

<h2><span class="num">2</span>Les douze phrases</h2>
<p>La colonne « Phrase à dire » n'est pas une traduction à vérifier : c'est le texte derija
déjà écrit dans l'application, celui qui s'affiche à l'écran quand l'alerte apparaît.
L'enregistrement doit dire exactement cela, pour que l'oreille et l'œil disent la même chose.</p>
<table>
  <thead><tr>
    <th style="width:21%%">Fichier</th>
    <th style="width:21%%">Sens</th>
    <th style="width:22%%">Phrase à dire</th>
    <th>Quand le conducteur l'entend</th>
  </tr></thead>
  <tbody>%(lignes)s</tbody>
</table>

<h2><span class="num">3</span>Ce que coûte chaque phrase manquante</h2>
<p>Depuis le 8 décembre, une phrase sans enregistrement n'est pas dite par une autre voix :
elle n'est <strong>pas dite</strong>. C'est une demande explicite &mdash; « ne jamais activer le
TTS en secours ; l'absence de son est préférable à une voix robot qui casse l'identité sonore de
WIN&nbsp;DZ ». Le tamazight suit la même règle depuis le 7 novembre.</p>

<div class="callout">
  <span class="t">Sept alertes sur onze sont muettes aujourd'hui</span>
  Barrage, dos d'âne, trou, objet sur la route, incendie, inondation, route barrée. Elles restent
  <em>affichées</em> à l'écran, avec leur pictogramme et leur distance &mdash; mais la voix se
  tait. Bouchon, accident, radar et travaux, eux, sont enregistrés et parlent.
</div>

<p><strong>Une phrase n'est jamais dite à moitié.</strong> « Dans 700 mètres, tournez à droite »
est faite de deux morceaux ; <code>d700m</code> manquant, l'annonce <em>entière</em> se tait, y
compris « tournez à droite » qui est pourtant enregistré. Une demi-phrase est pire qu'un
silence : elle laisse le conducteur attendre une consigne qui ne viendra pas. C'est aussi
pourquoi <code>d700m</code> et <code>d800m</code> sont les deux lignes les plus utiles du
tableau &mdash; elles débloquent, à elles seules, toutes les annonces lointaines sur autoroute.</p>

<p class="note">Les quatre-vingts phrases déjà livrées couvrent l'intégralité du guidage :
chaque manœuvre, chaque rond-point, chaque sortie, l'arrivée, et le message de bienvenue. Aucun
virage n'est silencieux. Ce qui manque est, sans exception, de l'information sur la route &mdash;
jamais une consigne de conduite.</p>
""" % {
        'faites': faites,
        'reste': len(LES_DOUZE),
        'regles': regles,
        'lignes': ''.join(lignes),
    }

    complement = """
  <style>
    .regles { margin: 8px 0 10px; padding-left: 18px; }
    .regles li { margin-bottom: 7px; }
    .note { color: #5E6B64; font-size: 9.5pt; }
    .ar { font-family: "Segoe UI", Tahoma, "Arial Unicode MS", Arial, sans-serif;
          font-size: 12pt; direction: rtl; text-align: right; }
    code { font-family: Consolas, "Courier New", monospace; font-size: 9.5pt;
           background: #F5F8F6; padding: 1px 3px; border-radius: 2px; }
    tr { page-break-inside: avoid; }
  </style>
"""

    page = (
        '<!doctype html>\n<html lang="fr">\n<head>\n<meta charset="utf-8" />\n'
        '<title>WIN — Voix derija, phrases manquantes</title>\n'
        + style
        + complement
        + '\n</head>\n<body>\n'
        + corps
        + '\n</body>\n</html>\n'
    )
    io.open(SORTIE_HTML, 'w', encoding='utf-8', newline='\n').write(page)
    print('HTML ecrit : %s (%d octets)' % (SORTIE_HTML, len(page)))

    if not os.path.exists(WKHTMLTOPDF):
        print("wkhtmltopdf introuvable — le PDF n'a pas ete produit.")
        return 1

    # --enable-local-file-access : sans lui, wkhtmltopdf refuse de lire quoi que ce soit sur le
    # disque et rend une page blanche, sans message d'erreur.
    r = subprocess.run(
        [
            WKHTMLTOPDF,
            '--enable-local-file-access',
            '--page-size', 'A4',
            '--encoding', 'utf-8',
            '--print-media-type',
            '--footer-font-size', '7',
            '--footer-left', 'WIN — voix derija, phrases manquantes',
            '--footer-right', 'Page [page] / [topage]',
            '--footer-spacing', '6',
            SORTIE_HTML,
            SORTIE_PDF,
        ],
        capture_output=True,
        text=True,
    )
    if r.returncode != 0:
        print('wkhtmltopdf a echoue :\n%s\n%s' % (r.stdout[-2000:], r.stderr[-2000:]))
        return 1
    print('PDF ecrit : %s (%d Ko)' % (SORTIE_PDF, os.path.getsize(SORTIE_PDF) // 1024))
    return 0


raise SystemExit(main())
