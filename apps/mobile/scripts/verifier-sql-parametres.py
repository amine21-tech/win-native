# -*- coding: utf-8 -*-
"""
UN PARAMETRE SQL N'A PAS DE TYPE. CE SCRIPT CHERCHE LES ENDROITS OU CELA TUE LA REQUETE.

CE QUI EST ARRIVE LE 16 NOVEMBRE, ET QUI N'A ETE VU QUE LE 25.

Une valeur interpolee dans un gabarit `sql` de drizzle n'est pas ecrite dans la requete : elle
part comme PARAMETRE, et PostgreSQL la recoit de type `unknown`. Dans la plupart des contextes
il devine : `WHERE kind = $1` resout `unknown` en `text` sans rien demander.

MAIS PAS AVEC UN OPERATEUR. Quand une seule operande est `unknown`, PostgreSQL suppose qu'elle a
le type de l'autre. Pour `$1 * interval '1 day'` il cherche donc `interval * interval`, qui
n'existe pas, et il refuse LA REQUETE ENTIERE avec le code 42883. Le meme nombre ecrit en clair
dans la chaine aurait fonctionne. C'est tout l'ecart entre un `7` et un `${JOURS}` :

    sql`... ${JOURS} * interval '1 day'`              -> 42883, la requete ne part jamais
    sql`... ${JOURS}::double precision * interval ...` -> correcte

CE QUE CELA A COUTE. L'expression fautive etait dans le WHERE de GET /reports/nearby, la seule
route par laquelle l'application charge les symboles de la carte. Elle a repondu 500 pendant
neuf jours, pour tout le monde, partout. Le depot des signalements et les votes ne passent pas
par elle : la base s'est remplie normalement — cinquante-et-un dos d'ane, vingt-trois trous,
deux radars — pendant que la carte restait vide. Le client a rapporte << les symboles
n'apparaissent pas comme avant >>, et il avait exactement raison.

POURQUOI UN CONTROLE STATIQUE, ALORS QU'IL EXISTE UN CONTROLE EN LIGNE. Parce que celui en ligne
demande une machine allumee et un deploiement deja fait : il constate la panne, il ne l'empeche
pas. Celui-ci se lance sans reseau, avant le commit, et il nomme le fichier et la ligne.

Usage, depuis la racine du depot :
  python -I apps/mobile/scripts/verifier-sql-parametres.py
"""
import io
import os
import re
import sys

RACINE = os.path.join('apps', 'api', 'src')

fautes = []
lus = 0


def verifier(titre, vrai, pourquoi=''):
    print('  %s  %s%s' % ('ok  ' if vrai else 'FAUX', titre, '  - ' + pourquoi if pourquoi else ''))
    if not vrai:
        fautes.append(titre)


# UN PARAMETRE MULTIPLIE PAR UN INTERVAL, DANS LES DEUX SENS, SANS TRANSTYPAGE.
#
# `[^:]` avant le `*` : ce qui porte deja un `::quelque chose` est accepte. On regarde aussi
# `END *`, parce que le cas reel etait un CASE dont LES DEUX BRANCHES etaient des parametres —
# le resultat du CASE est alors `unknown` lui aussi, et l'operateur echoue de la meme facon.
PARAM_FOIS_INTERVAL = re.compile(r'\$\{[^}]*\}\s*\*\s*interval', re.I)
INTERVAL_FOIS_PARAM = re.compile(r"interval\s*'[^']*'\s*\*\s*\$\{", re.I)
CASE_DE_PARAMS_FOIS_INTERVAL = re.compile(
    r'CASE\b[^$]*\$\{[^}]*\}(?![^$]*::)[\s\S]{0,200}?END\s*\*\s*interval', re.I
)

print('')
print('============================================================')
print('AUCUN PARAMETRE NON TRANSTYPE MULTIPLIE PAR UN INTERVAL')
print('============================================================')

for dossier, _, fichiers in os.walk(RACINE):
    for nom in sorted(fichiers):
        if not nom.endswith('.ts'):
            continue
        chemin = os.path.join(dossier, nom)
        source = io.open(chemin, encoding='utf-8').read().replace('\r\n', '\n')
        lus += 1
        # Les commentaires CITENT la ligne fautive pour expliquer la panne : les retirer est
        # indispensable, sinon ce script se declencherait sur sa propre explication.
        code = re.sub(r'/\*[\s\S]*?\*/', ' ', source)
        code = re.sub(r'//[^\n]*', ' ', code)
        for numero, ligne in enumerate(code.split('\n'), start=1):
            for motif, quoi in (
                (PARAM_FOIS_INTERVAL, 'parametre * interval'),
                (INTERVAL_FOIS_PARAM, 'interval * parametre'),
            ):
                for trouve in motif.finditer(ligne):
                    # Le transtypage peut etre pose juste avant l'etoile : on regarde le
                    # fragment lui-meme plutot que de compliquer l'expression reguliere.
                    if '::' in trouve.group(0):
                        continue
                    fautes.append('%s:%d' % (chemin, numero))
                    print('  FAUX  %s:%d — %s' % (chemin, numero, quoi))
                    print('        %s' % ligne.strip()[:110])
        for trouve in CASE_DE_PARAMS_FOIS_INTERVAL.finditer(code):
            numero = code[: trouve.start()].count('\n') + 1
            fautes.append('%s:%d' % (chemin, numero))
            print('  FAUX  %s:%d — CASE de parametres * interval' % (chemin, numero))

verifier('%d fichier(s) du serveur relus' % lus, lus > 0)
verifier(
    'aucun parametre non transtype au contact d un interval',
    len([f for f in fautes if ':' in f]) == 0,
    'un seul suffit a faire repondre 500 a la route entiere',
)

# LA LIGNE QUI A CASSE LA CARTE N'EXISTE PLUS — ET L'AVERTISSEMENT, LUI, DOIT RESTER.
#
# Elle a disparu le 14 decembre avec la levee a l'anciennete : plus aucun delai n'est ajoute a
# `bloque_le`, donc plus aucun parametre ne touche un `interval` dans ces deux fichiers. Les
# trois controles qui la nommaient sont devenus faux de deux facons a la fois — l'un prouvait
# desormais le COMMENTAIRE qui cite la ligne morte, l'autre cherchait une expression supprimee.
#
# CE QUI LES REMPLACE. Le balayage ci-dessus reste la vraie garantie : il lit tout apps/api/src
# et attrapera la prochaine ligne fautive, ou qu'elle naisse. Ici on verifie seulement que le
# recit de la panne n'a pas ete emporte avec le code, parce que c'est lui qui previendra celui
# qui ecrira la prochaine.
reports = (
    io.open(os.path.join(RACINE, 'routes', 'reports.ts'), encoding='utf-8').read()
    + '\n'
    + io.open(os.path.join(RACINE, 'lib', 'blocagesSql.ts'), encoding='utf-8').read()
)
code = re.sub(r'/\*[\s\S]*?\*/', ' ', reports)
print('')
print('LA LIGNE QUI A VIDE LA CARTE PENDANT NEUF JOURS')
verifier(
    'plus aucun delai n est ajoute a bloque_le',
    'bloque_le +' not in code,
    'c etait la seule expression ou un parametre rencontrait un interval, et elle est partie',
)
verifier(
    "mais le recit de la panne est toujours la, pour la prochaine ligne",
    '42883' in reports and 'double precision' in reports,
    'un avertissement efface est un avertissement qui ne sert plus',
)
verifier(
    'et le seuil de deblocage est un entier declare',
    "${OUI_POUR_DEBLOQUER}::int" in code,
    'il est compare a un count(*)::int : autant le dire',
)

print("UN ENTIER NU DANS UN ORDER BY N'EST PAS UN NOMBRE : C'EST UN RANG")
"""
LE SECOND PIEGE DU MEME GENRE, TROUVE LE 21 DECEMBRE EN SONDANT LA PRODUCTION.

GET /places/search repondait 500 des que la saisie faisait moins de trois lettres. searchWords
ecarte les mots trop courts, si bien que << a >> ou << al >> laissait une constante seule dans
le tri du nom. Or PostgreSQL ne lit pas un entier nu d'un ORDER BY comme un nombre a trier : il
y voit un NUMERO DE COLONNE. Il repondait donc << ORDER BY position 0 is not in select list >>,
code 42P10, et refusait la requete entiere — les deux premieres frappes de chaque recherche
etaient perdues, pour tout le monde, depuis que ce tri existe.

CE N'EST PAS LE MEME DEFAUT QUE CELUI DU HAUT, et c'est pourquoi il a sa propre section : la,
un parametre manquait de type ; ici, une constante en avait un de trop — celui de rang. Les deux
se ressemblent sur un point qui compte : la requete ne part pas du tout, et la route rend 500
sans que rien dans le depot ne rougisse.
"""
# `code` ci-dessus ne contient que reports.ts : la section precedente ne regarde que lui. Ce
# balayage-ci doit voir TOUT apps/api/src, sinon il se felicite dans le vide — c'est exactement
# ce qu'il a fait au premier jet, en repondant << aucun entier nu >> apres avoir lu un fichier
# qui n'en contient pas.
ENTIER_NU = re.compile(r": sql`(\d+)`")
nus = []
for dossier, _, fichiers in os.walk(RACINE):
    for nom in sorted(fichiers):
        if not nom.endswith('.ts'):
            continue
        brut = io.open(os.path.join(dossier, nom), encoding='utf-8').read().replace('\r\n', '\n')
        propre = re.sub(r'//[^\n]*', ' ', re.sub(r'/\*[\s\S]*?\*/', ' ', brut))
        for trouve in ENTIER_NU.findall(propre):
            nus.append('%s: %s' % (nom, trouve))

verifier(
    'aucune branche de gabarit ne rend un entier nu',
    not nus,
    '; '.join(nus) if nus else 'un tel zero finit dans un ORDER BY, et y devient un rang',
)

recherche = io.open(os.path.join(RACINE, 'routes', 'places.ts'), encoding='utf-8').read()
verifier(
    'le tri du nom dans la recherche porte un type',
    'sql`0::int`' in recherche,
    "c'est la branche prise des que la saisie fait moins de trois lettres",
)
verifier(
    'et le recit de ce 500-la est garde avec lui',
    '42P10' in recherche,
    'le prochain qui touchera ce tri doit savoir ce qu il risque',
)

print('')
if fautes:
    print('A CORRIGER : %d probleme(s).' % len(fautes))
    print('')
    sys.exit(1)
print('Aucun parametre ne touche un interval sans dire son type.')
print('')
sys.exit(0)
