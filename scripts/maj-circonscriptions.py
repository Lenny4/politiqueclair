#!/usr/bin/env python3
"""Refait public/circonscriptions.json et public/communes/ (choix de « mon député ») : python3 scripts/maj-circonscriptions.py
À lancer après maj-hemicycle.py et avant maj-deputes.py. Députés : site de l'Assemblée. Communes : table de l'Insee.
Une circonscription absente de la liste de l'Assemblée n'a pas de député en ce moment : null."""
import html, io, json, os, re, shutil, subprocess, unicodedata, zipfile

ANNEE = 2027  # année des déclarations de rattachement
INSEE = 'https://www.insee.fr/fr/statistiques/fichier/6436476/circo_composition.xlsx'
HORS = 'Français établis hors de France'
# Noms qui diffèrent entre l'Insee et l'Assemblée.
NOMS = {'975': 'Saint-Pierre-et-Miquelon', '977': 'Saint-Barthélemy et Saint-Martin', '978': 'Saint-Barthélemy et Saint-Martin', '974': 'Réunion', '988': 'Nouvelle-Calédonie', '987': 'Polynésie Française'}

def lire(url):
    return subprocess.run(['curl', '-sfL', '--retry', '3', '-A', 'Mozilla/5.0', url], capture_output=True, check=True).stdout
def propre(t):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', t))).strip()
def lignes(page):
    for r in re.findall(r'(?s)<tr\b.*?</tr>', page):
        m = re.search(r'OMC_(PA\d+)"', r)
        if m: yield m[1], [propre(c) for c in re.findall(r'(?s)<td.*?</td>', r)]
def feuilles(xlsx):
    z = zipfile.ZipFile(io.BytesIO(xlsx))
    textes = [html.unescape(''.join(re.findall(r'(?s)<t[^>]*>(.*?)</t>', s))) for s in re.findall(r'(?s)<si>(.*?)</si>', z.read('xl/sharedStrings.xml').decode())]
    for n in z.namelist():
        if 'worksheets/sheet' not in n: continue
        for r in re.findall(r'(?s)<row .*?</row>', z.read(n).decode()):
            yield [textes[int(v)] if 't="s"' in a else v for a, v in re.findall(r'(?s)<c ([^>]*)><v>(.*?)</v>', r)]
cle = lambda s: re.sub(r'[^a-z]', '', unicodedata.normalize('NFD', s.lower()))

assis = {p[2]: p for p in json.load(open('public/hemicycle.json')) if len(p) > 2}
rattach = {a: (c[1], c[2] if len(c) > 2 else '') for a, c in lignes(lire(f'https://www2.assemblee-nationale.fr/deputes/liste/partis-politiques?annee={ANNEE}').decode())}
deps, code_de = {}, {}
for a, c in lignes(lire('https://www2.assemblee-nationale.fr/deputes/liste/tableau').decode()):
    civ, nom = c[0].split(' ', 1)
    # Le groupe vient de l'hémicycle, plus à jour. La présidente de l'Assemblée n'y a pas de place.
    groupe, parti = (assis[a][5], assis[a][6]) if a in assis else rattach[a]
    assert civ in ('M.', 'Mme') and groupe, (a, c)
    deps.setdefault(cle(c[-2]), (c[-2], {}))[1][int(c[-1])] = [a, nom, civ, groupe, parti]

nb, communes = {}, {}
for r in feuilles(lire(INSEE)):
    if len(r) == 8: code, dep, com, circ = r[0], r[1], r[5], r[6]
    elif len(r) == 6 and re.fullmatch(r'9\d\d\w\d', r[4]): code, dep, com, circ = r[0], r[1], r[3], r[4]
    else: continue  # titres, et communes détruites en 1916, sans circonscription
    if code == 'DEP': continue
    k = cle(NOMS.get(code, dep))
    code_de.setdefault(k, code)
    n = int(circ[3:])
    # Quatre communes nouvelles débordent sur le département voisin : « 14-6 » au lieu d'un simple numéro.
    if len(r) == 8 and circ[:2] != code[:2]: n = f'{circ[:2]}-{n}'
    else: nb[k] = max(nb.get(k, 0), n)
    communes.setdefault(k, {}).setdefault(r[4] if len(r) == 8 else r[2], (com, []))[1].append(n)
code_de[cle(HORS)], nb[cle(HORS)] = 'hors', 11
assert set(deps) <= set(nb), set(deps) - set(nb)
assert sum(nb.values()) == 577 and all(max(d) <= nb[k] for k, (_, d) in deps.items()), nb

noms = {cle(NOMS.get(r, r)): r for r in NOMS.values()}
res = [[code_de[k], deps[k][0] if k in deps else noms[k], [deps[k][1].get(i + 1) if k in deps else None for i in range(nb[k])]] for k in sorted(nb, key=lambda k: (code_de[k] == 'hors', code_de[k]))]
with open('public/circonscriptions.json', 'w') as f: json.dump(res, f, ensure_ascii=False, separators=(',', ':')); f.write('\n')
shutil.rmtree('public/communes', ignore_errors=True); os.makedirs('public/communes')
for k, l in communes.items():
    if nb[k] == 1: continue
    with open(f'public/communes/{code_de[k]}.json', 'w') as f: json.dump(sorted(([n, *sorted(c, key=lambda x: (isinstance(x, str), x))] for n, c in l.values()), key=lambda x: cle(x[0])), f, ensure_ascii=False, separators=(',', ':'))
print(sum(map(len, communes.values())), 'communes ; sans député :', [f'{d} {i + 1}' for _, d, l in res for i, x in enumerate(l) if not x])
