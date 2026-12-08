# -*- coding: utf-8 -*-
"""Convertit les enregistrements DERIJA en clips utilisables par l'application.

POURQUOI UN SCRIPT A PART DE convertir-voix.py. Le moteur de conversion est le MEME et il est
importe d'ici, non recopie : 16 kHz, 16 bits, mono, pour les raisons que l'autre fichier
explique en detail. Ce qui change est la facon de NOMMER.

================================================================================
CE QUI S'EST PASSE LE 7 DECEMBRE, ET QU'IL FAUT NE JAMAIS REFAIRE
================================================================================

LA PREMIERE LIVRAISON EST ARRIVEE SANS NOMS : quatre-vingts fichiers appeles
`untitled - Track 1.wav` a `Track 80.wav`. Il n'y avait rien a lire dans les noms, et ce
script rangeait donc les prises par leur NUMERO, en face d'une liste de cles ecrite a la main
— l'ordre dans lequel on supposait que le locuteur avait lu.

CET ORDRE ETAIT FAUX DE BOUT EN BOUT. Le 9 decembre, le locuteur a renvoye ses prises NOMMEES.
En comparant les ondes une a une, soixante-dix-sept des soixante-dix-huit nouveaux fichiers se
sont reveles IDENTIQUES, octet pour octet de forme, a des clips deja installes — mais presque
jamais sous la bonne cle. << Tournez a droite >> etait installe comme << tournez franchement a
droite >>. << Accident signale sur la route >> etait installe comme << tournez a droite >>,
c'est-a-dire que l'application annoncait un accident a chaque virage a droite. La table
positionnelle ne s'etait pas decalee d'un cran : elle etait melangee.

DEUX CHOSES AVAIENT POURTANT ALERTE, ET N'ONT PAS SUFFI. L'ancien en-tete de ce fichier
signalait deja deux durees impossibles — une piste de 2,92 s tombant sur << pharmacie >> et une
de 0,96 s sur << protection civile >>. C'etait le bon indice et la mauvaise conclusion : on en
a deduit que DEUX pistes etaient interverties, alors que c'etait toute la table. Un indice qui
contredit une hypothese ne la corrige pas d'un cran, il la met par terre.

LA LECON, EN UNE LIGNE : un enregistrement se range par son NOM. Jamais par sa place.

================================================================================
LA TABLE CI-DESSOUS
================================================================================

Elle associe le nom du fichier, reduit a l'essentiel — sans numero de tete, sans accent, sans
ponctuation, en minuscules — a la cle du guidage. Un fichier dont le nom n'y figure pas ARRETE
le script : mieux vaut ne rien ecrire que ranger au hasard, c'est tout l'objet de cette page.

Usage, depuis la racine du depot :
  python -I apps/mobile/scripts/convertir-voix-derija.py <dossier-des-enregistrements>
"""
import importlib.util
import os
import re
import sys
import unicodedata

ICI = os.path.dirname(os.path.abspath(__file__))
SORTIE = os.path.join(ICI, '..', 'assets', 'voix', 'dz')

# LE MOTEUR EST IMPORTE, PAS RECOPIE. Un tiret dans le nom du fichier empeche l'import
# ordinaire ; importlib le charge par son chemin. Deux copies d'un meme convertisseur
# finiraient par produire deux formats differents — c'est la lecon des deux horloges du
# clignotement, appliquee a un script.
_spec = importlib.util.spec_from_file_location('convertir_voix', os.path.join(ICI, 'convertir-voix.py'))
_moteur = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_moteur)
convertir = _moteur.convertir


def plat(nom):
    """Le nom d'un fichier reduit a ce qui l'identifie : sans numero, sans accent, sans signe.

    Le locuteur numerote parfois (<< 18- Dans 200 metres.wav >>), parfois non
    (<< Barrage.wav >>), et ses accents arrivent tantot composes tantot decomposes selon le
    systeme qui a produit l'archive. Rien de tout cela ne doit changer le rangement.
    """
    nom = os.path.splitext(nom)[0]
    nom = re.sub(r'^\s*\d+\s*-?\s*', '', nom)
    nom = unicodedata.normalize('NFD', nom)
    nom = ''.join(c for c in nom if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9]+', ' ', nom.lower()).strip()


# ================================================================================
# LE NOM DIT PAR LE LOCUTEUR  ->  LA CLE DU GUIDAGE
# ================================================================================
TABLE = {
    # --- manoeuvres ---
    'tournez a droite': 'tournerDroite',
    'tournez a gauche': 'tournerGauche',
    'tournez franchement a droite': 'tournerFranchementDroite',
    'tournez franchement a gauche': 'tournerFranchementGauche',
    'continuez tout droit': 'toutDroit',
    'faites demi tour': 'demiTour',
    'restez a droite': 'resterDroite',
    'restez a gauche': 'resterGauche',
    'prenez le rond point': 'rondPoint',
    'prenez la 1ere sortie': 'sortie1',
    'prenez la 2eme sortie': 'sortie2',
    'prenez la 3eme sortie': 'sortie3',
    'prenez la 4eme sortie': 'sortie4',
    "prenez la sortie d autoroute": 'sortieAutoroute',
    'prenez la bretelle a droite': 'bretelleDroite',
    'prenez la bretelle a gauche': 'bretelleGauche',
    'entrez dans le tunnel': 'tunnelEntree',
    'vous sortez du tunnel': 'tunnelSortie',
    'traversez le pont': 'pont',
    # --- paliers de distance ---
    'dans 50 metres': 'd50m',
    'dans 100 metres': 'd100m',
    'dans 200 metres': 'd200m',
    'dans 300 metres': 'd300m',
    'dans 400 metres': 'd400m',
    'dans 500 metres': 'd500m',
    'dans 600 metres': 'd600m',
    'dans 700 metres': 'd700m',
    'dans 800 metres': 'd800m',
    'dans 1 kilometre': 'd1km',
    'dans 2 kilometres': 'd2km',
    'dans 5 kilometres': 'd5km',
    'dans 10 kilometres': 'd10km',
    # --- destination ---
    'vous approchez de votre destination': 'approcheDestination',
    'vous etes arrive a destination': 'arrivee',
    'votre destination est a droite': 'destinationDroite',
    'votre destination est a gauche': 'destinationGauche',
    'votre destination est devant vous': 'destinationToutDroit',
    # --- avertissements et signalements ---
    'attention virage dangereux': 'virageDangereux',
    'ralentissez': 'ralentissez',
    'zone scolaire ralentissez': 'zoneScolaire',
    'radar de controle de vitesse': 'radar',
    'accident signale sur la route': 'accident',
    'travaux sur la route': 'travaux',
    'barrage': 'barrage',
    'dos dane': 'dosDane',
    'objet sur la route': 'objet',
    'incendie': 'incendie',
    'inondation': 'inondation',
    'route bloquee': 'routeBloquee',
    'sortie manquee': 'sortieManquee',
    'aucun itineraire disponible verifiez la route': 'aucunItineraire',
    # --- etat de la navigation ---
    'navigation demarree': 'navigationDemarree',
    "recalcul de l itinerair": 'recalculEnCours',
    'itineraire recalcule': 'itineraireRecalcule',
    'nouvel itineraire disponible': 'nouvelItineraire',
    "reprise de l itineraire": 'repriseItineraire',
    # --- reseau et position ---
    'signal gps faible': 'gpsFaible',
    'signal gps perdu': 'gpsPerdu',
    'signal gps retrouve': 'gpsRetrouve',
    'connexion internet perdue': 'internetPerdu',
    'mode hors ligne active': 'horsLigne',
    # --- lieux ---
    'hopital': 'hopital',
    'pharmacie': 'pharmacie',
    'caserne de pompiers': 'protectionCivile',
    'commissariat de police': 'police',
    'station service': 'stationService',
    'parking': 'parking',
    'mosquee': 'mosquee',
    'restaurant': 'restaurant',
    'hotel': 'hotel',
    'supermarche': 'supermarche',
    'banque distributeur': 'banque',
    'aeroport': 'aeroport',
    'gare arret de bus': 'arretBus',
    # --- accueil ---
    'bienvenue darija': 'bienvenue',
}

# ================================================================================
# CE QU'ON N'INSTALLE PAS, ET POURQUOI — a trancher avec le client
# ================================================================================
#
# Le locuteur a enregistre deux phrases qui n'ont AUCUNE cle dans le guidage. Les ranger sous
# une cle voisine serait exactement l'erreur du 7 decembre, en plus petit. Elles attendent
# donc une reponse : faut-il ajouter deux manoeuvres au catalogue, ou sont-ce des doublons de
# << prenez la sortie d'autoroute >> ?
ECARTEES = {
    'prenez la sortie a droite': "aucune cle du guidage ne dit cette phrase",
    'prenez la sortie a gauche': "aucune cle du guidage ne dit cette phrase",
}


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    dossier = sys.argv[1]
    os.makedirs(SORTIE, exist_ok=True)

    inconnus, choix = [], {}
    for f in sorted(os.listdir(dossier)):
        if not f.lower().endswith(('.wav', '.m4a', '.mp3')):
            continue
        nom = plat(f)
        if nom in ECARTEES:
            print('  ECARTE   %-46s %s' % (f[:46], ECARTEES[nom]))
            continue
        cle = TABLE.get(nom)
        if cle is None:
            inconnus.append((f, nom))
            continue
        # LE DOUBLON SE TRANCHE PAR LE NUMERO. Quand deux fichiers portent la meme phrase, on
        # garde celui qui est numerote : il appartient a la liste ordonnee du locuteur, l'autre
        # est une seconde prise. Ce choix est imprime, pour qu'il se discute.
        numerote = bool(re.match(r'\s*\d', f))
        if cle not in choix or (numerote and not choix[cle][1]):
            choix[cle] = (f, numerote)

    if inconnus:
        print('')
        print("AUCUN FICHIER N'A ETE ECRIT. Ces noms ne sont pas dans la table :")
        for f, nom in inconnus:
            print('   %-50s  reduit a << %s >>' % (f, nom))
        print('')
        print('Ajoutez-les a TABLE, ou corrigez le nom du fichier. Ranger au hasard est')
        print("exactement ce qui a produit le desordre du 7 decembre.")
        sys.exit(1)

    octets = 0
    for cle, (f, _) in sorted(choix.items()):
        octets += convertir(os.path.join(dossier, f), os.path.join(SORTIE, cle + '.wav'))
        print('  %-50s -> %s.wav' % (f[:50], cle))

    print('')
    print('%d clips ecrits dans assets/voix/dz, %.1f Mo' % (len(choix), octets / 1024 / 1024))
    print("Les cles du guidage sans enregistrement restent MUETTES : c'est la regle du client")
    print('du 8 decembre, et verifier-voix-derija.ts les nomme une a une.')


if __name__ == '__main__':
    main()
