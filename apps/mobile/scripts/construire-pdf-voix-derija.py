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
LES_ABSENTES = [
    (
        'attention',
        'Attention',
        None,
        "OUVRE TOUS LES SIGNALEMENTS : « attention, dans 300 mètres, dos d'âne ». "
        "Depuis le 17 décembre l'application s'en passe plutôt que de se taire — elle dit "
        "« dans 300 mètres, dos d'âne ». Ce fichier rend donc à l'alerte son mot d'alarme, "
        "mais il ne bloque plus rien. Ton SUSPENDU, la phrase ne fait que commencer.",
    ),
    (
        'bouchon',
        'Embouteillage signalé sur la route',
        None,
        "Le signalement le plus fréquent de l'application. Il manque depuis le début, "
        "et on ne s'en est aperçu qu'en relisant les prises nommées.",
    ),
    (
        'trou',
        'Trou sur la route',
        None,
        "Même enchaînement en trois temps : « attention », la distance, puis la phrase.",
    ),
    (
        'ralentir',
        'Ralentir',
        None,
        "Distinct de « Ralentissez », qui est enregistré. Celui-ci accompagne un "
        "panneau, l'autre est une consigne directe.",
    ),
    (
        'serrerDroite',
        'Serrez à droite',
        None,
        "MANŒUVRE. Dite seule ou après une distance. Ton suspendu.",
    ),
    (
        'serrerGauche',
        'Serrez à gauche',
        None,
        "MANŒUVRE. Même usage, côté gauche.",
    ),
    (
        'bretelle',
        'Prenez la bretelle',
        None,
        "MANŒUVRE. Sans côté : les deux versions « à droite » et « à gauche » sont, "
        "elles, déjà enregistrées.",
    ),
    (
        'insertion',
        'Insérez-vous',
        None,
        "MANŒUVRE. Entrée sur une voie rapide depuis une bretelle.",
    ),
    (
        'ferryEntree',
        'Prenez le ferry',
        None,
        "MANŒUVRE. Aucune route algérienne ne l'emploie aujourd'hui ; "
        "à enregistrer en dernier, ou pas du tout.",
    ),
    (
        'ferrySortie',
        'Quittez le ferry',
        None,
        "MANŒUVRE. Même remarque.",
    ),
    (
        'navigationArretee',
        'Navigation arrêtée',
        None,
        "Dit une fois, quand le conducteur met fin au trajet. Ton DESCENDANT, "
        "c'est une fin de phrase.",
    ),
    (
        'recherche',
        'Recherche',
        None,
        "L'application cherche une adresse. Ton suspendu : une réponse suit.",
    ),
    (
        'ditesDestination',
        'Dites votre destination',
        None,
        "Invitation à parler, après un appui sur le micro. Ton de QUESTION.",
    ),
    (
        'vousVoulezDire',
        'Vous voulez dire',
        None,
        "Suivi du nom du lieu compris. Ton suspendu, la phrase n'est pas finie.",
    ),
    (
        'plusieursResultats',
        'Plusieurs résultats trouvés',
        None,
        "La recherche a rendu plusieurs adresses.",
    ),
    (
        'adresseIntrouvable',
        'Adresse introuvable',
        None,
        "La recherche n'a rien rendu. Ton de CONSTATATION.",
    ),
    (
        'routeBloqueeRecalcul',
        'Route barrée, nouvel itinéraire en cours',
        'الطريق مسدود، راني نحسب طريق جديد',
        "PROPOSITION À REFORMULER : cette phrase n'existe pas encore dans l'application. "
        "Deux phrases existantes ont été mises bout à bout.",
    ),
]

# Pour les signalements, la phrase derija est celle que l'application affiche deja.
DEPUIS_LOCALE = {
    'bouchon': 'report.jam',
    'trou': 'report.pothole',
}

LES_QUATRE_REGLES = [
    (
        'Le nom du fichier avant tout',
        "C'est la colonne « Fichier » du tableau, à la lettre près : "
        "<code>attention.wav</code>, pas <code>Track 81.wav</code>. "
        "<strong>Cette règle vient de coûter deux semaines.</strong> Les premières prises "
        "sont arrivées numérotées, sans titre ; elles ont été rangées dans l'ordre supposé "
        "de la liste, et cet ordre était faux de bout en bout. L'application a annoncé "
        "« accident » à chaque virage à droite, pendant huit jours, sans qu'aucune "
        "vérification puisse le voir : le code ne sait pas ce que dit un son. "
        "Vos fichiers nommés du 9 décembre ont tout remis d'aplomb &mdash; merci.",
    ),
    (
        'Aucun blanc au début ni à la fin',
        "Les clips sont joués à la suite, sans montage. Un quart de seconde de silence avant "
        "« tournez à droite » devient un trou au milieu de la phrase, juste avant la consigne.",
    ),
    (
        "Pas d'intonation descendante, sauf là où c'est écrit",
        "La plupart de ces phrases s'enchaînent avec une autre. Une voix qui tombe, comme en "
        "fin de phrase, s'entend comme un point : le conducteur croit l'annonce terminée et "
        "n'écoute plus la suite, qui est précisément la consigne. La dernière colonne dit, "
        "ligne par ligne, laquelle se termine et laquelle attend la suite.",
    ),
    (
        'La même voix, la même distance, le même volume',
        "Ces prises viennent se ranger au milieu de soixante-quinze autres, déjà intégrées. "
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
    nommees = {c for c, _, _, _ in LES_ABSENTES}
    if declarees != nommees:
        print('Le code et ce document ne nomment pas les memes phrases.')
        print('  dans le code seulement : %s' % sorted(declarees - nommees))
        print('  dans ce document seulement : %s' % sorted(nommees - declarees))
        return 1
    bloc_faites = re.search(r'export const CLES_DERIJA = \[(.*?)\] as const;', texte_regles, re.S)
    faites = len(re.findall(r"'([A-Za-z0-9]+)'", bloc_faites.group(1))) if bloc_faites else 0

    lignes = []
    for cle, francais, derija, quand in LES_ABSENTES:
        if derija is None:
            # PAS DE DERIJA INVENTE. Quand l'application affiche deja la phrase, on la
            # recopie ; sinon la case reste vide et c'est le locuteur qui choisit les mots.
            chemin = DEPUIS_LOCALE.get(cle)
            derija = texte_dz(chemin) if chemin else '&mdash;'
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
  <div class="subject">Voix derija &mdash; les phrases qui restent à enregistrer</div>
  <div class="meta">%(faites)d phrases sur 92 sont enregistrées et intégrées à l'application.
  Ce document demande les %(reste)d dernières. &mdash; 17 décembre</div>
</div>

<div class="callout">
  <span class="t">La livraison du 16 décembre ne contenait aucune phrase nouvelle</span>
  Ses six prises &mdash; dos d'âne, barrage, objet sur la route, incendie, inondation, route
  bloquée &mdash; sont les enregistrements <em>déjà intégrés</em> le 9 décembre, dans leur
  version d'origine à 44,1&nbsp;kHz. Chacune a été comparée à celle de l'application : même
  durée à la milliseconde près, même forme d'onde. Elles ne manquaient pas. C'est pourquoi les
  signalisations se taisent toujours au volant, et ce qui leur manque est la
  <strong>première ligne</strong> du tableau&nbsp;: « attention ».
</div>

<p class="lead">Vos enregistrements <strong>nommés</strong> du 9 décembre sont en place, et ils
ont corrigé bien plus qu'ils n'ajoutaient : les prises numérotées de la première livraison
avaient été rangées dans un ordre supposé, et cet ordre était faux. Chaque phrase est
aujourd'hui à sa place, vérifiée par son nom. Le guidage parle derija à chaque virage, à chaque
rond-point, à chaque sortie, pour les <strong>douze</strong> paliers de distance, et pour les
neuf signalements sur onze. La voix de synthèse reste <strong>entièrement supprimée</strong> :
une phrase sans enregistrement n'est pas dite.</p>

<h2><span class="num">1</span>Quatre règles, avant le tableau</h2>
<ol class="regles">%(regles)s</ol>
<p class="note">Le format n'a pas d'importance : WAV, MP3 ou l'enregistreur du téléphone, la
fréquence et le nombre de canaux de votre matériel. La conversion est faite ici. Une seule
contrainte de durée : entre une demi-seconde et quatre secondes par phrase.</p>

<h2><span class="num">2</span>Les %(reste)d phrases</h2>
<p>La colonne « Phrase à dire » ne porte un texte derija que lorsque l'application en affiche
déjà un à l'écran ; ailleurs elle est vide, et c'est <strong>à vous</strong> de choisir les
mots &mdash; nous n'inventons pas de derija ici. La colonne de droite dit à quel moment le
conducteur entend la phrase, et si le ton doit rester suspendu.</p>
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
<p>Une phrase sans enregistrement n'est pas dite par une autre voix : elle n'est
<strong>pas dite</strong>. C'est une demande explicite &mdash; « ne jamais activer le TTS en
secours ; l'absence de son est préférable à une voix robot qui casse l'identité sonore de
WIN&nbsp;DZ ». Le tamazight suit la même règle depuis le 7 novembre.</p>

<div class="callout">
  <span class="t">Deux fichiers seulement font encore taire une alerte</span>
  <strong>bouchon</strong> et <strong>trou</strong>. Les neuf autres signalisations parlent
  depuis le 17&nbsp;décembre : l'application a cessé d'exiger le mot « attention » pour ouvrir
  l'annonce et dit « dans 300 mètres, dos d'âne ». « Attention » reste souhaité &mdash; c'est
  lui qui donne à l'alerte son ton d'alarme &mdash; mais il n'empêche plus personne de parler.
</div>

<p><strong>Une phrase n'est jamais dite à moitié.</strong> Une annonce est faite de deux ou
trois clips joués à la suite ; s'il en manque un, l'annonce <em>entière</em> se tait, y compris
les morceaux déjà enregistrés. Une demi-phrase est pire qu'un silence : elle laisse le
conducteur attendre une consigne qui ne viendra pas.</p>

<p><strong>Une seule exception, décidée le 17 décembre :</strong> le mot d'ouverture
« attention ». L'annonce garde sa distance et son type &mdash; « dans 300 mètres, barrage »
&mdash; parce que cette phrase-là reste complète et ne peut se confondre avec rien. La règle
s'annule d'elle-même le jour où le fichier arrive : la phrase entière revient sans qu'on touche
à l'application. En revanche une annonce privée de sa <em>distance</em> se tait toujours : « barrage »
tout seul ressemblerait au nom d'un lieu que l'on cherche.</p>

<p class="note">Six manœuvres restent muettes : « serrez à droite », « serrez à gauche », la
bretelle sans côté, « insérez-vous », et les deux du ferry. Aucune ne concerne un virage
ordinaire &mdash; tourner, continuer, faire demi-tour, prendre une sortie, arriver : tout cela
parle. Les deux du ferry peuvent attendre indéfiniment.</p>
""" % {
        'faites': faites,
        'reste': len(LES_ABSENTES),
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
