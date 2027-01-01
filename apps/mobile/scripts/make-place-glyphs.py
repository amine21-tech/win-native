"""
Genere les SYMBOLES D'ADRESSE de la carte (assets/map/lieu-*.png), en 1x, 2x et 3x.

LE STYLE EST CELUI DE LA MAQUETTE de la correction 6, document « 11 corrections » : un rond blanc,
un contour a la couleur du type de lieu, l'emoji au milieu. Une adresse VIP porte le meme symbole
avec un lisere dore, un halo et une etoile en haut a droite (`lieu-<categorie>-vip`).

POURQUOI DES IMAGES : aucune police servie avec nos tuiles ne contient d'emoji, et une couche
MapLibre qui en demande ne dessine rien, sans erreur.

Relancer apres toute modification :  python -I scripts/make-place-glyphs.py
"""
import io
import os
import re

from PIL import Image, ImageDraw, ImageFont

RACINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SORTIE = os.path.join(RACINE, 'assets', 'map')
POLICE_EMOJI = r'C:\Windows\Fonts\seguiemj.ttf'
SS = 4

ROND_DP = 27
CONTOUR_DP = 2.6
EMOJI_DP = 15
# Le VIP : le meme rond, un halo de trois points autour et la place de l'etoile.
BOITE_VIP_DP = 37

BRUN, BLEU, VERT, ORANGE, ROUGE, GRIS, OR = '#8B5A2B', '#1C5FB8', '#0F5C2E', '#E78019', '#D32F2F', '#5A646C', '#D4A017'
# Cafe, administration, mosquee, restaurant, boulangerie, banque, poste et pharmacie : la maquette.
# Les autres sont a notre choix (« des symboles evidents et connus de tous »).
CONTOUR = {
    'cafe': BRUN, 'administration': BLEU, 'mosquee': VERT, 'restaurant': ORANGE, 'boulangerie': ORANGE,
    'banque': BLEU, 'poste': ROUGE, 'pharmacie': VERT,
    'hopital': ROUGE, 'clinique': ROUGE, 'medecin': ROUGE, 'ecole': BLEU, 'universite': BLEU,
    'commerce': ORANGE, 'hotel': BRUN, 'station_service': ROUGE, 'parking': BLEU, 'garage': GRIS,
    'immobilier': BRUN, 'transport': BLEU, 'sport': VERT, 'autre': GRIS,
}
# Les fourchettes de la maquette, et la boulangerie qui n'est pas une categorie a elle seule.
PROPRES_A_LA_CARTE = {'restaurant': '\U0001F374', 'boulangerie': '\U0001F956'}

source = io.open(os.path.join(RACINE, 'src', 'map', 'placeIcons.ts'), encoding='utf-8').read()
bloc = source[source.index('const CATEGORY_EMOJI'):]
bloc = bloc[:bloc.index('\n};')]
CATEGORIES = dict(re.findall(r"(\w+):\s*'([^']+)'", bloc))
assert len(CATEGORIES) >= 20, 'table des categories introuvable : %d entrees' % len(CATEGORIES)
CATEGORIES.update(PROPRES_A_LA_CARTE)
# Le selecteur de variante est un second glyphe pour Pillow : il decalait l'emoji et le rognait.
CATEGORIES = {c: e.replace('\uFE0F', '') for c, e in CATEGORIES.items()}
assert set(CATEGORIES) == set(CONTOUR), 'sans contour : %s' % (set(CATEGORIES) ^ set(CONTOUR))


def symbole(categorie, emoji, echelle, vip):
    boite = BOITE_VIP_DP if vip else ROND_DP
    e = echelle * SS
    grand = Image.new('RGBA', (boite * e, boite * e), (0, 0, 0, 0))
    c = boite * e / 2

    def disque(rayon_dp, couleur):
        r = rayon_dp * e
        calque = Image.new('RGBA', grand.size, (0, 0, 0, 0))
        ImageDraw.Draw(calque).ellipse([c - r, c - r, c + r, c + r], fill=couleur)
        grand.alpha_composite(calque)

    if vip:
        disque(ROND_DP / 2 + 3, (212, 160, 23, 90))
    disque(ROND_DP / 2, OR if vip else CONTOUR[categorie])
    disque(ROND_DP / 2 - CONTOUR_DP, '#FFFFFF')
    img = grand.resize((boite * echelle, boite * echelle), Image.LANCZOS)

    # L'emoji est rendu a sa taille finale : agrandi puis reduit, il se brouillerait. Il est centre
    # sur ce qu'il DESSINE, chaque glyphe ayant ses propres marges.
    def poser(car, corps_dp, x, y):
        police = ImageFont.truetype(POLICE_EMOJI, round(corps_dp * echelle))
        cote = round(corps_dp * echelle * 2)
        g = Image.new('RGBA', (cote, cote), (0, 0, 0, 0))
        ImageDraw.Draw(g).text((cote / 2, cote / 2), car, font=police, anchor='mm', embedded_color=True)
        g = g.crop(g.getbbox())
        if car == '\U0001F4EE':
            # La boite aux lettres de Windows est bleue ; celle de la maquette est rouge.
            g.putdata([(b, round(v * 0.25), round(r * 0.4), a) if b > r + 40 else (r, v, b, a) for r, v, b, a in g.getdata()])
        img.alpha_composite(g, (max(0, round(x - g.width / 2)), max(0, round(y - g.height / 2))))

    m = boite * echelle / 2
    poser(emoji, EMOJI_DP, m, m)
    if vip:
        poser('\u2B50', 11, m + 11 * echelle, m - 12 * echelle)
    nom = 'lieu-%s%s%s.png' % (categorie, '-vip' if vip else '', {1: '', 2: '@2x', 3: '@3x'}[echelle])
    img.save(os.path.join(SORTIE, nom), optimize=True)


for categorie, emoji in CATEGORIES.items():
    for echelle in (1, 2, 3):
        symbole(categorie, emoji, echelle, False)
        symbole(categorie, emoji, echelle, True)

print('%d symboles d adresse ecrits, avec leur version VIP, en 1x/2x/3x' % len(CATEGORIES))
