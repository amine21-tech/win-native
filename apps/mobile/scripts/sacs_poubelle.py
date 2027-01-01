"""
LES DEUX SACS POUBELLE NOIRS — document « 11 corrections », correction 11.

Redessines d'apres la maquette (le fichier vectoriel annonce n'etait pas joint), dans son repere de
660 x 650. Un seul dessin pour les trois endroits : le menu, la carte et la fiche.
"""
from PIL import Image, ImageDraw

L, H = 660, 650


def _courbe(points):
    """Chaine de cubiques : [depart, (c1, c2, arrivee), ...] ; un couple seul est un segment."""
    trace = [points[0]]
    for p in points[1:]:
        if len(p) == 2:
            trace.append(p)
            continue
        a, (b, c, e) = trace[-1], p
        for i in range(1, 25):
            t = i / 24
            u = 1 - t
            trace.append(tuple(u**3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t**3 * e[k] for k in (0, 1)))
    return trace


PETIT = _courbe([(428, 222), (462, 176), (446, 112), (498, 137), (565, 112), (524, 166), (548, 222),
                 ((612, 258), (655, 335), (655, 440)), ((655, 535), (590, 592), (500, 592)),
                 ((420, 592), (350, 540), (350, 440)), ((350, 330), (380, 250), (428, 222))])
GRAND = _courbe([(100, 180), (190, 104), (290, 92), (322, 174),
                 ((385, 225), (430, 320), (430, 415)), ((430, 560), (340, 645), (215, 645)),
                 ((90, 645), (3, 560), (3, 415)), ((3, 300), (40, 220), (100, 180))])
NOEUD = _courbe([(184, 86), (192, 92), (182, 8), (206, 18), ((230, 2), (240, 4), (252, 8)), ((270, -4), (295, 2), (302, 18)),
                 (338, 6), (315, 40), ((318, 65), (305, 85), (292, 92)), (272, 172), (216, 172), (198, 108)])


def sacs(largeur, silhouette=None):
    """Une image RGBA de `largeur` pixels de large. `silhouette` : une couleur unie, pour le petit rond."""
    SS = 4
    k = largeur * SS / L
    img = Image.new('RGBA', (largeur * SS, round(H * k)), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    def plein(points, couleur):
        d.polygon([(x * k, y * k) for x, y in points], fill=couleur)

    if silhouette:
        plein(PETIT, silhouette)
        # Le liseré vide qui separe les deux sacs : sans lui, une silhouette unie ne montre qu'une tache.
        d.line([(x * k, y * k) for x, y in GRAND + GRAND[:1]], fill=(0, 0, 0, 0), width=round(60 * k))
        plein(GRAND, silhouette)
        plein(NOEUD, silhouette)
    else:
        plein(PETIT, '#2A2E33')
        d.line([(x * k, y * k) for x, y in _courbe([(420, 440), ((425, 470), (435, 490), (448, 510))])], fill='#4B5058', width=round(24 * k))
        plein(GRAND, '#14181B')
        reflet = _courbe([(60, 330), ((52, 400), (70, 470), (103, 523))])
        r = 17 * k
        for x, y in reflet:
            d.ellipse([x * k - r, y * k - r, x * k + r, y * k + r], fill='#5F666F')
        d.ellipse([279 * k, 260 * k, 331 * k, 366 * k], fill='#353A41')
        plein(NOEUD, '#0A0C0E')
    return img.resize((largeur, round(H * largeur / L)), Image.LANCZOS)
