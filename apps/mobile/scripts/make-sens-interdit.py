"""
Genere le PANNEAU << sens interdit >> et la FLECHE rouge de la carte, en 1x, 2x et 3x.

POURQUOI DES IMAGES. Un symbole de carte MapLibre ne peut etre ni un emoji ni une vue : les
polices du serveur de tuiles n'ont pas d'emoji, et la couche disparaitrait en silence (lecon du
31 octobre, voir make-report-markers.py).

LE PANNEAU N'EST PAS L'EMOJI DE << ROUTE BARREE >> : disque rouge, barre blanche, et un CONTOUR
BLANC — le document le demande << pour ne pas confondre >>.

Relancer apres toute modification :  python -I apps/mobile/scripts/make-sens-interdit.py
"""
import os

from PIL import Image, ImageDraw

SORTIE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'map')
ROUGE = (211, 47, 47, 255)  # #D32F2F, la bordure de la carte du menu
BLANC = (255, 255, 255, 255)
SS = 8  # on dessine en grand, on reduit : bords lisses


def ecrire(nom, cote_dp, dessin):
    for facteur, suffixe in ((1, ''), (2, '@2x'), (3, '@3x')):
        n = cote_dp * facteur
        image = Image.new('RGBA', (n * SS, n * SS), (0, 0, 0, 0))
        dessin(ImageDraw.Draw(image), n * SS)
        image.resize((n, n), Image.LANCZOS).save(os.path.join(SORTIE, f'{nom}{suffixe}.png'))


def panneau(d, n):
    d.ellipse((0, 0, n - 1, n - 1), fill=(0, 0, 0, 60))          # un filet d'ombre
    d.ellipse((n * .02, n * .02, n * .98, n * .98), fill=BLANC)
    d.ellipse((n * .10, n * .10, n * .90, n * .90), fill=ROUGE)
    d.rounded_rectangle((n * .24, n * .41, n * .76, n * .59), radius=n * .03, fill=BLANC)


def fleche(d, n):
    # Un chevron << > >>, tourne vers l'est : la carte l'aligne elle-meme sur la rue.
    e = int(n * .17)
    pts = [(n * .32, n * .18), (n * .70, n * .5), (n * .32, n * .82)]
    d.line(pts, fill=ROUGE, width=e, joint='curve')
    for x, y in pts:
        d.ellipse((x - e / 2, y - e / 2, x + e / 2, y + e / 2), fill=ROUGE)


ORANGE = (232, 128, 26, 255)  # #E8801A


def attention(d, n):
    # Le << ! >> des routes peut-etre non goudronnees (point 2 du document « routes de terre »).
    d.ellipse((n * .03, n * .03, n * .97, n * .97), fill=ORANGE)
    d.ellipse((n * .13, n * .13, n * .87, n * .87), fill=BLANC)
    d.rounded_rectangle((n * .44, n * .25, n * .56, n * .57), radius=n * .06, fill=ORANGE)
    d.ellipse((n * .43, n * .63, n * .57, n * .77), fill=ORANGE)


ecrire('attention-terre', 28, attention)
ecrire('sens-interdit', 30, panneau)
ecrire('fleche-interdite', 18, fleche)
print('panneau et fleche ecrits')
