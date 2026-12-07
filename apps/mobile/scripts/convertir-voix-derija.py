# -*- coding: utf-8 -*-
"""Convertit les enregistrements DERIJA en clips utilisables par l'application.

POURQUOI UN SCRIPT A PART DE convertir-voix.py. Le moteur de conversion est le MEME et il est
importe d'ici, non recopie : 16 kHz, 16 bits, mono, pour les raisons que l'autre fichier
explique en detail. Ce qui change est la facon de NOMMER, et elle change du tout au tout.

LE LOCUTEUR TAMAZIGHT A LIVRE DES FICHIERS NOMMES, le locuteur derija des fichiers NUMEROTES :
`untitled - Track 1.wav` jusqu'a `Track 80.wav`. Il n'y a donc rien a lire dans les noms, et la
correspondance ne peut venir que d'une chose : l'ORDRE dans lequel la liste a ete lue.

================================================================================
CE QUE CETTE TABLE EST, ET CE QU'ELLE N'EST PAS
================================================================================

ELLE REPOSE SUR UNE HYPOTHESE, ET LE CLIENT A DEMANDE QU'ON AVANCE DESSUS. Quatre-vingts
pistes, et la liste donnee au premier locuteur comptait soixante-huit phrases suivies d'une
liste d'appoint dont les douze premieres lignes completent exactement le compte : 68 + 12 = 80.
L'ordre ci-dessous est celui de cette liste, qui est aussi celui de la table de
convertir-voix.py.

DEUX DUREES CONTREDISENT CETTE HYPOTHESE, ET IL FAUT LES ECRIRE ICI PLUTOT QUE LES TAIRE.
La piste 57 dure 2,92 s — la plus longue des quatre-vingts — et tomberait sur `pharmacie`. La
piste 58 dure 0,96 s — la plus courte — et tomberait sur `protectionCivile`, c'est-a-dire
<< protection civile >>. Dit dans n'importe quelle langue, << protection civile >> est plus
long que << pharmacie >>. L'une des deux est donc probablement decalee, ou les deux sont
interverties.

CELA NE SE CORRIGE PAS DEPUIS UN CLAVIER : il faut ecouter. Deux ecoutes suffisent, et le
document docs/voix-derija-a-nommer.md porte la liste complete pour cela. En attendant, la table
est appliquee telle quelle, et c'est ICI, sur une seule ligne, que la correction se fera.

AUCUNE DES DEUX PISTES SUSPECTES N'EST UNE DIRECTION. Si elles sont interverties, l'application
dit << pharmacie >> en passant devant une caserne de pompiers : c'est faux, c'est genant, et ce
n'est pas dangereux. Les quinze manoeuvres sont en tete de liste, la ou un decalage se serait
vu des la premiere piste.

Usage, depuis la racine du depot :
  python -I apps/mobile/scripts/convertir-voix-derija.py <dossier-des-wav>
"""
import importlib.util
import io
import os
import re
import sys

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

# ================================================================================
# L'ORDRE DE LECTURE — une piste par ligne, dans l'ordre du document
# ================================================================================
ORDRE = [
    # --- manoeuvres (pistes 1 a 15) ---
    'tournerDroite', 'tournerGauche', 'toutDroit', 'demiTour', 'resterDroite',
    'resterGauche', 'rondPoint', 'sortie1', 'sortie2', 'sortie3',
    'sortie4', 'sortieAutoroute', 'pont', 'tunnelEntree', 'tunnelSortie',
    # --- distances (16 a 24) ---
    'd50m', 'd100m', 'd200m', 'd300m', 'd500m', 'd1km', 'd2km', 'd5km', 'd10km',
    # --- destination (25 a 29) ---
    'approcheDestination', 'arrivee', 'destinationDroite', 'destinationGauche',
    'destinationToutDroit',
    # --- avertissements (30 a 38) ---
    'attention', 'virageDangereux', 'ralentissez', 'ralentir', 'zoneScolaire',
    'radar', 'accident', 'bouchon', 'travaux',
    # --- etat de la navigation (39 a 44) ---
    'navigationDemarree', 'navigationArretee', 'recalculEnCours', 'itineraireRecalcule',
    'repriseItineraire', 'nouvelItineraire',
    # --- reseau et position (45 a 49) ---
    'gpsPerdu', 'gpsFaible', 'gpsRetrouve', 'internetPerdu', 'horsLigne',
    # --- recherche (50 a 55) ---
    'bienvenue', 'recherche', 'ditesDestination', 'vousVoulezDire', 'plusieursResultats',
    'adresseIntrouvable',
    # --- categories de lieux (56 a 68) ---
    # LES DEUX PISTES SUSPECTES SONT ICI : 57 (pharmacie) et 58 (protectionCivile).
    'hopital', 'pharmacie', 'protectionCivile', 'police', 'stationService',
    'parking', 'restaurant', 'hotel', 'banque', 'supermarche',
    'mosquee', 'aeroport', 'arretBus',
    # --- manoeuvres fines (69 a 78) ---
    'serrerDroite', 'serrerGauche', 'tournerFranchementDroite', 'tournerFranchementGauche',
    'bretelle', 'bretelleDroite', 'bretelleGauche', 'insertion', 'ferryEntree', 'ferrySortie',
    # --- paliers de distance (79 et 80) ---
    'd400m', 'd600m',
]


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    dossier = sys.argv[1]
    os.makedirs(SORTIE, exist_ok=True)

    pistes = {}
    for f in os.listdir(dossier):
        m = re.match(r'.*Track (\d+)\.wav$', f, re.I)
        if m:
            pistes[int(m.group(1))] = os.path.join(dossier, f)

    if len(pistes) != len(ORDRE):
        print("ATTENTION : %d pistes trouvees pour %d attendues." % (len(pistes), len(ORDRE)))
        print("La table ci-dessus suppose EXACTEMENT %d pistes, lues dans l'ordre." % len(ORDRE))
        sys.exit(1)

    octets = 0
    for n, cle in enumerate(ORDRE, start=1):
        source = pistes.get(n)
        if source is None:
            print('  MANQUE  piste %d (%s)' % (n, cle))
            continue
        octets += convertir(source, os.path.join(SORTIE, cle + '.wav'))
        print('  piste %-3d -> %s.wav' % (n, cle))

    print('')
    print('%d clips ecrits dans assets/voix/dz, %.1f Mo' % (len(ORDRE), octets / 1024 / 1024))


if __name__ == '__main__':
    main()
