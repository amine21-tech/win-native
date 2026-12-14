# -*- coding: utf-8 -*-
"""
Verifie que RIEN NE RECOUVRE RIEN dans l'interface de navigation — points 3 et 4 du 21 novembre.

POURQUOI CES DEUX POINTS SONT LE MEME DEFAUT. Le client a photographie deux ecrans :
un bouton qui touchait le compteur de vitesse dans la colonne de gauche, et des puces de
sous-categories qui passaient sous le bouton microphone. Dans les deux cas, un element etait
pose a une distance CALCULEE A LA MAIN en supposant la taille de son voisin — et la supposition
avait cesse d'etre vraie sans que personne ne l'apprenne.

CE QU'UN TEL DEFAUT A DE PARTICULIER, ET POURQUOI IL FAUT UNE MACHINE POUR L'ATTRAPER. Il ne
provoque aucune erreur, ne ralentit rien, et n'apparait pas dans les tests : tout fonctionne, on
ne voit simplement plus la moitie de ce qu'on a mis a l'ecran. Il se decouvre sur une capture
d'ecran du client, trois versions plus tard. Et il revient : chaque fois qu'on change un rayon,
une bordure, une taille de police ou qu'on ajoute un bouton dans la colonne.

CE SCRIPT NE REGARDE PAS SI LE CODE EST CELUI QU'ON A ECRIT. Il relit les TAILLES REELLES dans
les sources — la hauteur de chaque pastille, la taille du bouton, l'ecart de la colonne — et
refait l'arithmetique. C'est la seule formulation qui resisterait a quelqu'un qui agrandit une
pastille sans penser a la colonne.

Usage, depuis la racine du depot :
  python -I apps/mobile/scripts/verifier-chevauchements.py
"""
import io
import os
import re
import sys

# LA SORTIE EST EN UTF-8, ET CE N'EST PAS UN DETAIL DE CONFORT. Ce controle imprime desormais
# le mot qu'il mesure, et ce mot contient le gamma latin depuis le 14 decembre. La console
# Windows ecrit en cp1252, qui ne connait pas cette lettre : sans cette ligne, le verificateur
# s'arretait sur une UnicodeEncodeError au milieu d'un controle VERT. Un outil de controle ne
# doit pas pouvoir echouer pour une raison qui n'est pas celle qu'il verifie.
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')

ICI = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.normpath(os.path.join(ICI, '..', 'src'))

fautes = []


def verifier(nom, ok, detail=''):
    print('  %s  %s%s' % ('ok  ' if ok else 'FAUX', nom, ('  - ' + detail) if detail else ''))
    if not ok:
        fautes.append(nom)


def lire(*bouts):
    return io.open(os.path.join(SRC, *bouts), encoding='utf-8').read()


def valeur_dans_style(source, nom_style, cle):
    """
    Lit `cle: 42` a l'interieur du bloc `nom_style: { ... }`.

    LES TAILLES SE LISENT, ELLES NE SE RECOPIENT PAS. Recopiees ici, elles seraient justes le
    jour ou ce script est ecrit et fausses le lendemain — et un controle qui se trompe est pire
    qu'une absence de controle, parce qu'on lui fait confiance.
    """
    m = re.search(re.escape(nom_style) + r':\s*\{', source)
    if not m:
        return None
    # Une taille peut etre un NOM plutot qu'un nombre depuis le 29 novembre (TAILLE_PASTILLE,
    # COINS_PASTILLE) : on la suit jusqu'a sa declaration au lieu de rendre None.
    bloc_id = re.search(
        re.escape(nom_style) + r':\s*\{[^}]*?' + re.escape(cle) + r':\s*([A-Z_]+)',
        source,
        re.S,
    )
    if bloc_id:
        return constante(taille_colonne, bloc_id.group(1))
    i = m.end()
    profondeur = 1
    while i < len(source) and profondeur > 0:
        if source[i] == '{':
            profondeur += 1
        elif source[i] == '}':
            profondeur -= 1
        i += 1
    bloc = source[m.end():i]
    m2 = re.search(re.escape(cle) + r':\s*([0-9]+(?:\.[0-9]+)?)', bloc)
    return float(m2.group(1)) if m2 else None


def constante(source, nom):
    m = re.search(r'const\s+' + re.escape(nom) + r'\s*=\s*([0-9]+(?:\.[0-9]+)?)', source)
    if m:
        return float(m.group(1))
    # LA TAILLE DE LA COLONNE EST PARTAGEE DEPUIS LE 29 NOVEMBRE : cinq pastilles lisaient
    # cinq nombres differents, et les deux boutons de langue etaient les plus gros de tous.
    # Une constante qui renvoie a navigation/tailleColonne.ts se resout donc la-bas.
    m = re.search(r'const\s+' + re.escape(nom) + r'\s*=\s*([A-Z_]+);', source)
    if m:
        return constante(taille_colonne, m.group(1))
    return None


taille_colonne = lire('navigation', 'tailleColonne.ts')
overlay = lire('components', 'NavigationOverlay.tsx')
vitesse = lire('components', 'SpeedBadge.tsx')
limite = lire('components', 'SpeedLimitBadge.tsx')
langue = lire('components', 'BoutonLangueNav.tsx')
chips = lire('components', 'CategoryChips.tsx')
alerte = lire('components', 'BandeauInfoSignalement.tsx')

print('\nLA COLONNE DE GAUCHE EMPILE ELLE-MEME SES ELEMENTS — point 3')
# Le defaut d'origine : trois decalages codes en dur (48, puis +66, puis +62) qui supposaient la
# hauteur de chaque pastille. Ils ne doivent plus exister.
verifier(
    'plus aucun decalage ajoute au BADGE_GAP',
    not re.search(r'BADGE_GAP\s*\+\s*[0-9]', overlay),
    're-apparu' if re.search(r'BADGE_GAP\s*\+\s*[0-9]', overlay) else 'la colonne decide seule',
)
verifier(
    'la colonne existe et porte un ecart unique',
    valeur_dans_style(overlay, 'colonneGauche', 'gap') is not None,
)
ecart = valeur_dans_style(overlay, 'colonneGauche', 'gap')
verifier(
    'cet ecart vaut au moins les 8 points du document',
    ecart is not None and ecart >= 8,
    'gap = %s' % ecart,
)
verifier(
    'la colonne est posee une seule fois, en absolu',
    "colonneGauche: { position: 'absolute'" in overlay,
)

print('\nLES CINQ ELEMENTS Y SONT, DANS L ORDRE DU 22 NOVEMBRE, ET AUCUN NE SE PLACE PLUS LUI-MEME')
# << ORDRE FINAL — colonne gauche (haut -> bas) : alerte 26dp, vitesse, limitation, recentrer,
# bouton langue DERNIER >>. L'ordre etait l'inverse la veille pour le bouton de langue, et c'est
# exactement le genre de chose qui se reinverse sans qu'on s'en apercoive : on le lit donc dans
# la source, par la POSITION des balises les unes par rapport aux autres.
rang = {}
for nom, balise in (
    ('alerte', '{pastilleAlerte}'),
    ('vitesse', '<SpeedBadge subscribe'),
    ('limite', '<SpeedLimitBadge limitKmh'),
    ("vue d'ensemble", 'onPress={onOverview}'),
    ('langue', '<BoutonLangueNav'),
):
    rang[nom] = overlay.find(balise)
    verifier('%s : present dans la colonne' % nom, rang[nom] > 0)
ordre_lu = [n for n, _ in sorted(rang.items(), key=lambda kv: kv[1]) if rang[n] > 0]
verifier(
    "la pastille d'alerte est la PREMIERE",
    ordre_lu[:1] == ['alerte'],
    ' > '.join(ordre_lu),
)
verifier(
    'le bouton de langue est le DERNIER',
    ordre_lu[-1:] == ['langue'],
    ' > '.join(ordre_lu),
)
verifier(
    'le compteur de vitesse rentre dans le flux',
    re.search(r'<SpeedBadge[^>]*enColonne', overlay, re.S) is not None,
)
verifier(
    'la limite reglementaire aussi',
    re.search(r'<SpeedLimitBadge[^>]*enColonne', overlay, re.S) is not None,
)
verifier(
    "le bouton de vue d'ensemble n'est plus pose en absolu",
    valeur_dans_style(overlay, 'overviewBtn', 'width') is not None
    and "overviewBtn: {\n    position: 'absolute'" not in overlay,
)

print('\nLA PASTILLE D ALERTE EST ENTREE DANS LA COLONNE — point 2')
# Elle se posait elle-meme a huit points sous le bandeau et faisait 38 points de haut : elle
# finissait donc SIX POINTS plus bas que le haut de la colonne, sur le compteur de vitesse.
# C'est le chevauchement photographie par le client.
cote_alerte = valeur_dans_style(alerte, 'reduit', 'height')
verifier(
    'elle est descendue aux 26 points du document',
    cote_alerte is not None and cote_alerte <= 26,
    '%s points' % cote_alerte,
)
verifier(
    "elle ne porte plus 'absolute' dans son style",
    "reduit: {\n    position: 'absolute'" not in alerte,
)
verifier(
    'son rayon suit son cote : elle reste un disque',
    valeur_dans_style(alerte, 'reduit', 'borderRadius') == (cote_alerte or 0) / 2,
    'rayon %s pour un cote de %s' % (valeur_dans_style(alerte, 'reduit', 'borderRadius'), cote_alerte),
)
# ET LE MODE 'tout' SURVIT : hors trajet il n'y a pas de colonne, et une pastille qui ne serait
# plus dessinee nulle part laisserait le reglage coupe sans aucune trace a l'ecran.
verifier(
    'les trois modes existent, pastille comprise',
    "mode?: 'tout' | 'barre' | 'pastille'" in alerte,
)
verifier(
    "le defaut reste 'tout', donc le comportement d'avant",
    "mode = 'tout'" in alerte,
)

print('\nLE MODE PAYSAGE N A PAS BOUGE — la propriete est un AJOUT, pas un remplacement')
# C'est tout l'enjeu du « NE RIEN CASSER » ici : en paysage les deux pastilles sont en bas a
# droite, posees par leurs propres coordonnees. Elles doivent le rester.
for nom, source in (('compteur', vitesse), ('limite', limite)):
    verifier(
        '%s : reste absolu par defaut' % nom,
        "position: 'absolute'" in source and 'enColonne' in source,
    )
    verifier(
        '%s : la colonne ne vaut que si on la demande' % nom,
        'enColonne?: boolean' in source,
    )
verifier(
    'le bloc paysage pose toujours ses pastilles en bas a droite',
    re.search(r'landscape \?[\s\S]{0,900}?bottom=\{bottomInset', overlay) is not None,
)

print('\nL ARITHMETIQUE DE LA COLONNE, REFAITE DEPUIS LES TAILLES REELLES')
#
# DEUX BOUTONS DE LANGUE DEPUIS LA RELANCE v3, ET NON PLUS UN. << Carre Tamazight EN DESSOUS de
# Derija >> : le bouton qui tournait est devenu deux boutons nommes, donc la colonne porte une
# hauteur de plus et un ecart de plus. C'est tout l'objet de ce calcul : il refait la somme
# depuis les fichiers plutot que de la supposer.
hauteurs = [
    ("pastille d'alerte", valeur_dans_style(alerte, 'reduit', 'height')),
    ('compteur de vitesse', valeur_dans_style(vitesse, 'badge', 'height')),
    ('limite reglementaire', valeur_dans_style(limite, 'badge', 'height')),
    ("vue d'ensemble", valeur_dans_style(overlay, 'overviewBtn', 'height')),
    ('bouton Derija', constante(langue, 'HAUTEUR')),
    ('bouton Tamazight', constante(langue, 'HAUTEUR')),
]
# LES LARGEUURS SE LISENT A PART, ET C'EST LE DEFAUT QUE LA RELANCE A REVELE. Ce controle
# comparait la colonne a `max(hauteurs)` pour savoir ou commencer le message d'echec : c'etait
# juste tant que tout etait carre, et faux des que les boutons de langue ont cesse de l'etre.
largeurs = [
    ("pastille d'alerte", valeur_dans_style(alerte, 'reduit', 'width')),
    ('compteur de vitesse', valeur_dans_style(vitesse, 'badge', 'width')),
    ('limite reglementaire', valeur_dans_style(limite, 'badge', 'width')),
    ("vue d'ensemble", valeur_dans_style(overlay, 'overviewBtn', 'width')),
    ('boutons de langue', constante(langue, 'LARGEUR')),
]
for nom, l in largeurs:
    verifier('largeur lue pour %s' % nom, l is not None, '%s points' % l)
for nom, h in hauteurs:
    verifier('hauteur lue pour %s' % nom, h is not None, '%s points' % h)

if all(h is not None for _, h in hauteurs) and ecart is not None:
    total = sum(h for _, h in hauteurs) + ecart * (len(hauteurs) - 1)
    print('    colonne : %s + %s ecarts de %s = %s points'
          % (' + '.join(str(h) for _, h in hauteurs), len(hauteurs) - 1, ecart, total))

    # L'ECART SOUS LE BANDEAU VAUT 6 POINTS — << android:layout_marginTop="6dp" >>, point 2.
    #
    # IL VALAIT 48, JUSTIFIE PAR UNE MESURE QUI N'EXISTAIT PAS : le commentaire disait que la
    # languette « puis » pendait SOUS le bandeau et qu'il fallait 36 points pour la laisser
    # passer. Or `bannerHeight` est mesure par le onLayout du Pressable qui CONTIENT la
    # consigne, et la languette est une simple rangee dans son flux : elle etait deja comptee.
    # Les 48 points ne protegeaient de rien, ils descendaient la colonne de quarante points.
    gap_bandeau = constante(overlay, 'BADGE_GAP')
    verifier(
        'la colonne commence a 6 points sous le cadre vert',
        gap_bandeau == 6,
        'BADGE_GAP = %s' % gap_bandeau,
    )
    verifier(
        "et elle ne le touche pas : l'ecart est strictement positif",
        gap_bandeau is not None and gap_bandeau > 0,
    )
    # LE MESSAGE D'ECHEC DE CALCUL commence a la meme hauteur, et il est large. En portrait il
    # doit demarrer APRES la colonne, sinon il passe derriere les pastilles — c'est le message
    # qu'il faut le moins masquer de tous.
    large = max(l for _, l in largeurs if l is not None)
    import re as _re
    # Le decalage est desormais ECRIT depuis la largeur de la colonne, et non en dur : on lit
    # donc la constante qu'il nomme, plus la marge eventuelle ajoutee derriere.
    m_echec = _re.search(
        r'landscape \? null : \{ left: spacing\.md \+ LARGEUR_COLONNE(?:\s*\+\s*([0-9]+))? \}',
        overlay,
    )
    marge_echec = float(m_echec.group(1) or 0) if m_echec else None
    colonne_declaree = constante(overlay, 'LARGEUR_COLONNE')
    verifier(
        "le message d'echec se decale depuis la LARGEUR de la colonne, pas d'un nombre en dur",
        m_echec is not None and colonne_declaree is not None,
        'un nombre en dur redevient faux au premier element plus large' if m_echec is None else '',
    )
    decale = (colonne_declaree + marge_echec) if (colonne_declaree is not None and marge_echec is not None) else None
    verifier(
        "le message d'echec demarre apres la colonne en portrait",
        decale is not None and decale >= large,
        'decale de %s pour une colonne large de %s' % (decale, large),
    )
    verifier(
        'et la largeur declaree est bien celle du plus large element',
        colonne_declaree is not None and colonne_declaree >= large,
        'declaree %s, mesuree %s' % (colonne_declaree, large),
    )

    # LA COLONNE DOIT TENIR SUR L'ECRAN, ET LE CARRE DE 72 A CHANGE CE CALCUL LE 28 NOVEMBRE.
    #
    # Le budget etait verifie sur 667 points, le plus petit ecran qu'on ait vu deborder : celui
    # ou la colonne des dix boutons avait depasse de 93 points. Les deux boutons de langue
    # passant de 48 a 72 de haut ajoutent quarante-huit points a la colonne, et sur 667 elle ne
    # tient plus. On n'avait pas desserre le controle pour le faire passer : on avait dit lequel
    # des deux chiffres etait realiste. 667 points de haut est un petit ecran d'iPhone ; en points
    # Android, les telephones courants declarent 740 a 851, et le plus petit encore vendu en
    # Algerie tourne autour de 732. Le budget etait donc verifie sur 740, et le chiffre de 667
    # restait IMPRIME a chaque passage, pour que personne n'ait a redecouvrir l'ecart.
    #
    # ET LE 4 DECEMBRE LE DEPASSEMENT EST PAYE : LA LIGNE IMPRIMEE DEVIENT UNE ASSERTION.
    #
    # arsanne a demande, capture en main, que les boutons de la colonne retrecissent << un petit
    # peu >>. Les pastilles sont passees de 58 a 52 (navigation/tailleColonne.ts porte le calcul)
    # et la colonne perd trente points. Sur l'ecran de 667 ou il MANQUAIT quinze points, il en
    # RESTE maintenant quinze. Le chiffre qu'on imprimait depuis le 28 novembre n'a donc plus
    # besoin d'etre excuse, et un controle qui passe redevient un controle qui PROTEGE : si la
    # colonne regrossit un jour, c'est ici que cela s'arretera.
    #
    # Le bandeau et le cadre du bas se mesurent a l'execution ; les hauteurs ci-dessous sont
    # genereuses, parce qu'un controle qui passe de justesse ne protege de rien.
    BANDEAU_MAX = 170   # bandeau vert avec deux lignes de consigne et la languette
    CADRE_BAS = 150     # arreter / temps restant / etapes
    budget = lambda ecran: ecran - BANDEAU_MAX - gap_bandeau - total - CADRE_BAS
    verifier(
        'la colonne tient sur un petit ecran de 667 points',
        budget(667) >= 0,
        'il reste %s points, la ou il en manquait quinze avec des pastilles de 58' % budget(667),
    )
    verifier(
        'et largement sur un ecran Android courant de 740 points',
        budget(740) >= 0,
        'il reste %s points' % budget(740),
    )

print('\nLES SOUS-CATEGORIES NE PASSENT PLUS SOUS LE MICROPHONE — point 4')
# « ajouter un paddingEnd au scroll des sous-categories = largeur FABs (~72dp) »
marge = valeur_dans_style(chips, 'rowSous', 'paddingRight')
verifier('la rangee des sous-categories a sa propre marge', marge is not None, '%s points' % marge)
verifier(
    'et elle vaut les 72 points du document',
    marge is not None and marge >= 72,
    'FAB de 56 + marge de 16 = 72',
)
verifier(
    'seule la rangee des SOUS-categories la porte',
    chips.count('contentContainerStyle={styles.rowSous}') == 1
    and chips.count('contentContainerStyle={styles.row}') == 1,
    'rubriques : %d, sous-rubriques : %d'
    % (chips.count('contentContainerStyle={styles.row}'),
       chips.count('contentContainerStyle={styles.rowSous}')),
)
# clipToPadding=false n'existe pas en React Native : un ScrollView n'a jamais rogne son
# contenu sur son padding, et la derniere puce est donc deja atteignable. C'est la difference
# entre le XML Android du document et ce portage — rien a faire, mais il faut le dire.
verifier(
    'la raison du clipToPadding absent est ecrite dans le fichier',
    'clipToPadding' in chips,
    'React Native ne rogne pas : le document parle du XML Android',
)

print("\nLE MOT << TAMAZIGHT >> TIENT SUR UNE LIGNE DANS SON BOUTON")
# POURQUOI CE CONTROLE EST ARITHMETIQUE ET NON TEXTUEL. Le client a vu << Tamazigh >> puis
# << t >> sur une deuxieme ligne : illisible en conduite. On pourrait se contenter de verifier
# que `numberOfLines` vaut 1 — mais un mot trop large pour une seule ligne se fait alors
# ROGNER, et << Tamazigh... >> n'est pas mieux. Ce qui doit etre vrai, c'est que le mot ENTRE
# dans la largeur. On le mesure donc, comme on mesure la colonne juste au-dessus.
#
# 0,56 : la largeur moyenne d'une lettre de Roboto Bold, en fraction de la taille de police.
# C'est une approximation, et elle est du bon cote — les lettres de << Tamazight >> sont
# plutot etroites (un i, un t, un z), donc le vrai mot est un peu plus court que ce calcul.
LARGEUR_LETTRE = 0.56
# LE MINIMUM DE LA RELANCE v3 : << taille de police plus grande (minimum 18sp) >> pour la ligne
# latine, << 14sp >> pour l'ecriture native. C'est ce minimum qui a fait perdre au bouton sa
# forme carree : a dix-huit points, << Tamazight >> demande 91 points de large, et un carre de
# 52 n'en offre que 41. Le controle verifie les deux : la police EST au minimum, et le mot
# ENTRE. Les deux ensemble, c'est-a-dire ce que le carre ne pouvait pas tenir.
# LE MINIMUM EST PASSE DE 18 A 13 LE 28 NOVEMBRE, et c'est le client qui l'a baisse.
#
# Son document du 25 exigeait << minimum 18sp >>, et dix-huit points obligeaient un rectangle de
# 104 de large : neuf lettres de << Tamazight >> n'entrent pas dans un carre a cette taille.
# Il a regarde le resultat a l'ecran, l'a trouve trop gros a cote des autres boutons de la
# colonne, et a ecrit le 28 : << 72x72dp · textSize ligne 1 : 13sp · ligne 2 : 11sp >>. Les deux
# contraintes etaient incompatibles ; il a choisi le carre. Le controle de largeur juste en
# dessous est inchange — il verifie seulement que le mot entre, quelle que soit la taille.
# ET IL EST REDESCENDU A 10 LE 29 NOVEMBRE, POUR LA MEME RAISON QU'IL ETAIT TOMBE A 13.
#
# Le 28, le client avait choisi le carre contre la police, croyant que 72 etait la taille des
# autres boutons de la colonne. Sa capture du 29 a montre le contraire : a 72 ces deux carres
# etaient les PLUS GROS de la colonne, dont les pastilles font 58, 50 et 48. Il a tranche
# — << les trois boutons sont alignes avec la meme taille >> — et la colonne est passee a 58.
#
# Treize points ne tiennent pas dans 58 : neuf lettres en demandent 65, pour 53 disponibles.
# Le meme arbitrage qu'au 28 se rejoue donc, dans le meme sens : le carre gagne, la police
# suit. Le controle de largeur ci-dessous reste le juge — il verifie que le mot ENTRE.
# ET IL EST REDESCENDU A NEUF LE 4 DECEMBRE, TOUJOURS DANS LE MEME SENS.
#
# arsanne a demande que les boutons de la colonne retrecissent un petit peu ; les pastilles sont
# passees de 58 a 52. A 52 le carre offre 47 points utiles, et neuf lettres a dix points en
# demandent 50,4 : la police devait suivre, pour la TROISIEME fois et toujours dans le meme sens.
# Le maximum tenable est 47 / 5,04 = 9,32 ; on prend neuf, qui garde la demi-marge.
MINIMUM_LATIN = 9
# ET LE MOT LUI-MEME A CHANGE LE 14 DECEMBRE : << Tamaziɣt >>, avec le gamma latin, dicte par
# le client pour les trois affichages de la langue a la fois. Il fait HUIT lettres la ou
# << Tamazight >> en faisait neuf, et la ligne latine est donc remontee a dix points : c'est
# l'application de la meme regle qu'aux trois baisses precedentes, dans l'autre sens.
#
# LE NOMBRE DE LETTRES EST DESORMAIS LU DANS LE FICHIER. Il etait ecrit ici, en toutes lettres,
# et ce controle serait reste VERT en prouvant l'arithmetique d'un mot qui n'est plus a l'ecran
# — neuf lettres a dix points demandent 50,4 points pour 47 disponibles, donc il serait meme
# devenu rouge pour une raison fausse. On prend le plus long des deux mots des carres : c'est
# lui qui commande, et si un jour le darija s'ecrivait plus long, ce serait lui.
MOTS_LATINS = re.findall(r"latin: '([^']+)'", langue)
MOT_LE_PLUS_LONG = max(MOTS_LATINS, key=len) if MOTS_LATINS else ''
verifier(
    'les deux mots latins des carres sont lus dans le fichier',
    len(MOTS_LATINS) == 2 and len(MOT_LE_PLUS_LONG) >= 6,
    '%s — le plus long fait %d lettres' % (' / '.join(MOTS_LATINS), len(MOT_LE_PLUS_LONG)),
)
largeur_langue = constante(langue, 'LARGEUR')
# LES DEUX TAILLES SONT DES CONSTANTES NOMMEES, et c'est voulu : le calcul de la largeur du
# bouton en depend, et un nombre pose dans la feuille de style se change sans que personne ne
# refasse le calcul. On les lit donc la ou elles sont declarees, puis on verifie que la feuille
# de style les emploie vraiment — sans quoi la constante dirait une chose et l'ecran une autre.
police = constante(langue, 'TAILLE_LATIN')
police_native = constante(langue, 'TAILLE_NATIVE')
verifier(
    'la feuille de style emploie bien ces deux constantes',
    'fontSize: TAILLE_LATIN' in langue and 'fontSize: TAILLE_NATIVE' in langue,
    'sinon le calcul de largeur porterait sur un chiffre qui ne sert pas',
)
bordure = 2.5  # la bordure epaisse, celle de l'audio coupe : le cas le plus serre
marge = valeur_dans_style(langue, 'lignes', 'paddingHorizontal') or 0
verifier('la taille de police du latin est lue', police is not None, '%s points' % police)
verifier(
    'elle vaut au moins les %s points du document' % MINIMUM_LATIN,
    police is not None and police >= MINIMUM_LATIN,
    '<< textSize pour la ligne 1 (phonetique) : 13sp >>, 28 novembre',
)
# LE RAPPORT, ET NON LE NOMBRE — MEME LECON QUE PARTOUT AILLEURS DANS CE FICHIER.
# Ce controle attendait << 7,5 >> mot pour mot, et il est devenu rouge le jour ou le mot a
# perdu une lettre et ou la ligne latine est remontee a dix. Ce qui ne change jamais, depuis le
# 28 novembre, c'est que la seconde ligne vaut 0,85 fois la premiere : c'est le rapport qui
# fait le dessin, pas la valeur d'un jour.
verifier(
    "l'ecriture native garde son rapport de 0,85 a la ligne latine",
    police is not None
    and police_native is not None
    and abs(police_native / police - 0.85) < 0.02,
    '%s / %s = %.2f' % (police_native, police, (police_native / police) if police else 0),
)
if largeur_langue is not None and police is not None:
    utile = largeur_langue - 2 * bordure - 2 * marge
    demande = len(MOT_LE_PLUS_LONG) * LARGEUR_LETTRE * police
    print('    %s : %d lettres x %s x %s = %.1f points pour %.1f disponibles'
          % (MOT_LE_PLUS_LONG, len(MOT_LE_PLUS_LONG), LARGEUR_LETTRE, police, demande, utile))
    verifier(
        'il tient dans la largeur du bouton',
        demande <= utile,
        'a %s points, %d lettres demandent %.1f points pour %.1f disponibles dans le carre'
        % (police, len(MOT_LE_PLUS_LONG), demande, utile),
    )
    # ET C'EST LA PLUS GRANDE TAILLE QUI TIENNE, A L'ENTIER PRES. La regle ecrite dans
    # BoutonLangueNav.tsx ne dit pas seulement que le mot entre : elle dit que la ligne latine
    # prend TOUTE la place que le carre lui laisse. Sans ce second controle, la police pourrait
    # retomber a six points sans que rien ne s'allume.
    verifier(
        'et c est la plus grande taille entiere qui tienne',
        demande <= utile
        and len(MOT_LE_PLUS_LONG) * LARGEUR_LETTRE * (police + 1) > utile,
        'a %s points il en faudrait %.1f pour %.1f'
        % (police + 1, len(MOT_LE_PLUS_LONG) * LARGEUR_LETTRE * (police + 1), utile),
    )
# LES DEUX BOUTONS FONT LA MEME TAILLE — << Meme taille que btnDerija >>. Ils partagent le meme
# style, donc la seule facon de les desaccorder serait d'en ecrire un second : on verifie qu'il
# n'y en a pas.
verifier(
    'les deux boutons partagent le meme style, donc la meme taille',
    langue.count('width: LARGEUR') == 1 and langue.count('height: HAUTEUR') == 1,
    '<< Meme taille que btnDerija >>',
)
verifier(
    'les deux langues y sont, et le tamazight EN DESSOUS du derija',
    0 < langue.find("langue: 'dz'") < langue.find("langue: 'kab'"),
    '<< Carre Tamazight EN DESSOUS de Derija >>',
)
verifier(
    "chacun porte sa ligne latine et son ecriture native",
    "latin: 'Derija'" in langue
    and 'دارجة' in langue
    and "latin: 'Tamaziɣt'" in langue
    and 'ⵜⴰⵎⴰⵣⵉⵖⵜ' in langue,
    'phonetique latine en grand, ecriture native en dessous',
)
verifier(
    'le repli sur deux lignes est interdit',
    'numberOfLines={1}' in langue and 'numberOfLines={2}' not in langue,
    '<< afficher Tamazight sur UNE SEULE ligne >>',
)
# LE GARDE-FOU QUI EXPLIQUE CE QU'ON A VU SUR LE TELEPHONE. Le bouton est de taille FIXE : si
# le systeme a le droit de grossir la police (grande police d'accessibilite, x1,15 ou x1,3), le
# calcul ci-dessus tombe quelle que soit la valeur ecrite dans le fichier.
verifier(
    'et la police ne peut pas etre grossie par le systeme',
    'allowFontScaling={false}' in langue,
    'un bouton de taille fixe ne peut pas accueillir une police qui grandit',
)
verifier(
    'un dernier filet : la police se reduit plutot que de rogner le mot',
    'adjustsFontSizeToFit' in langue,
)

# << LA COLONNE GAUCHE EST EXCLUSIVEMENT RESERVEE A : DARJA + TAMAZIGHT >>. Le client a lu
# << FR >> sur ce bouton et l'a pris pour un bouton de francais qu'il n'avait pas demande.
verifier(
    'aucun sigle de langue n est ecrit en dur dans les boutons',
    "'FR'" not in langue and "'AR'" not in langue and "'EN'" not in langue,
    'la colonne est reservee au darija et au tamazight : aucun bouton FR, AR ou EN',
)

print('')
if fautes:
    print('A CORRIGER : %d verification(s) en echec.\n' % len(fautes))
    sys.exit(1)
print("Rien ne recouvre rien : la colonne s'empile seule, et les sous-categories respirent.\n")
