#!/usr/bin/env python3
"""Refait public/deputes/*.json (contenu des fiches de députés), après scripts/maj-hemicycle.py et scripts/maj-circonscriptions.py : python3 scripts/maj-deputes.py [dossier de cache]
Lit la fiche officielle de chaque député (environ 4 minutes) et les données ouvertes de l'Assemblée pour ses fonctions.
Volontairement absents : adresses électroniques (l'Assemblée interdit d'en faire une base) et collaborateurs (personnes privées)."""
import html, io, json, os, re, shutil, subprocess, sys, zipfile
from concurrent.futures import ThreadPoolExecutor

ZIP = 'https://data.assemblee-nationale.fr/static/openData/repository/17/amo/deputes_actifs_mandats_actifs_organes/AMO10_deputes_actifs_mandats_actifs_organes.json.zip'
cache = sys.argv[1] if len(sys.argv) > 1 else None
MOIS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split()
TYPES = {'BUREAU': 'Bureau de l’Assemblée', 'COMNL': 'Autres commissions', 'DELEG': 'Délégations', 'OFFPAR': 'Offices parlementaires', 'CNPE': 'Commissions d’enquête',
         'CNPS': 'Commissions spéciales', 'MISINFO': 'Missions d’information', 'MISINFOPRE': 'Missions d’information', 'MISINFOCOM': 'Missions d’information',
         'GE': 'Groupes d’études', 'GEVI': 'Groupes d’études', 'GA': 'Groupes d’amitié avec un pays', 'API': 'Instances internationales', 'ORGEXTPARL': 'Organismes extérieurs à l’Assemblée'}
RESEAUX = {'twitter.com': 'X', 'x.com': 'X', 'facebook.com': 'Facebook', 'instagram.com': 'Instagram', 'linkedin.com': 'LinkedIn'}

def telecharger(url, nom):
    chemin = cache and os.path.join(cache, nom)
    if chemin and os.path.exists(chemin): return open(chemin, 'rb').read()
    b = subprocess.run(['curl', '-sfL', '--retry', '3', '-A', 'Mozilla/5.0', url], capture_output=True, check=True).stdout
    if chemin: os.makedirs(cache, exist_ok=True); open(chemin, 'wb').write(b)
    return b
propre = lambda t: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', t))).strip()
L = lambda x: x if isinstance(x, list) else [x] if x else []
def jour(d):
    a, m, j = d[:10].split('-')
    return f'{"1er" if j == "01" else int(j)} {MOIS[int(m) - 1]} {a}'

z = zipfile.ZipFile(io.BytesIO(telecharger(ZIP, 'amo.zip')))
acteurs = {n[12:-5]: json.loads(z.read(n))['acteur'] for n in z.namelist() if '/acteur/' in n}
organes = {n[12:-5]: json.loads(z.read(n))['organe'] for n in z.namelist() if '/organe/' in n}
photos = json.load(open('src/data/photos-deputes.json'))  # scripts/maj-photos.py
ids = [c[0] for _, _, l in json.load(open('public/circonscriptions.json')) for c in l if c]  # scripts/maj-circonscriptions.py

def fiche(a):
    h = telecharger(f'https://www.assemblee-nationale.fr/dyn/deputes/{a}', f'{a}.html').decode()
    corps = h[h.index('Mandat en cours'):h.index('En savoir plus', h.index('Mandat en cours'))]
    def rubrique(titre):
        m = re.search(rf'(?s)_colored-deputes">{titre}</span>(.*?)(?=<span class="h5|$)', corps)
        return m[1] if m else ''
    d = {}
    if m := re.search(r'(?s)<p>(.*?)</p>', rubrique('Biographie')):
        l = [propre(x) for x in re.split(r'<br\s*/?>', m[1])]
        l = [x for x in l if x]
        if l and re.match(r'Née? ', l[0]): d['naissance'] = l.pop(0)
        if l: d['profession'] = re.sub(r'^\(\d+\) - ', '', l[0])
    if m := re.search(r'(?s)<span>(.*?)</span>', rubrique('Suppléante?')): d['suppleant'] = propre(m[1])
    adr = []
    for li in re.findall(r'(?s)<li data-id=.*?</li>', rubrique('Adresse')):
        if 'En circonscription' not in li: continue
        t = propre(re.sub(r'(?s)<span class="_colored-deputes">.*?</span>', '', li))
        cle = lambda s: re.sub(r'\W', '', s).lower()
        if t and not any(cle(t) in cle(x) for x in adr): adr.append(t)
    if adr: d['adresses'] = adr
    liens = {}
    for u in re.findall(r'href="(https?://[^"]+)"', corps):
        u = html.unescape(u).strip(); hote = re.sub(r'^www\.', '', u.split('/')[2].lower())
        if hote == 'hatvp.fr': d['hatvp'] = u
        elif hote.endswith('assemblee-nationale.fr'): continue
        elif '.' in hote: liens.setdefault(RESEAUX.get(hote, 'Site internet'), u)
    if liens: d['liens'] = liens
    com, fonctions = [], {}
    for m in L(acteurs[a]['mandats']['mandat']) if a in acteurs else []:
        t, q = m['typeOrgane'], m['infosQualite']['libQualiteSex'] or 'Membre'
        if t == 'ASSEMBLEE':
            # La prise de fonction, pas la date d'élection : un suppléant arrive plus tard.
            d['depuis'] = f"{jour(m['mandature']['datePriseFonction'])} ({re.sub(r' prévue aux articles.*', '', m['election']['causeMandat'])})"
            continue
        if t == 'GP' and re.match('Président|Apparenté', q): d['roleGroupe'] = q.removesuffix(' du').removesuffix(' au')
        for ref in L(m['organes']['organeRef']):
            o = organes.get(ref)
            if not o or isinstance((o.get('viMoDe') or {}).get('dateFin'), str): continue
            nom = o['libelle'].strip()
            if t == 'BUREAU' and 'âge' in q: continue  # bureau provisoire du premier jour
            if t == 'BUREAU': nom, q = q, 'Membre'
            if t == 'COMPER': com.append((nom, q))
            elif t in TYPES: fonctions.setdefault(TYPES[t], {}).setdefault(nom, []).append(q)
    # Deux mandats dans la même instance (membre et vice-président) : on garde la fonction la plus précise.
    role = lambda qs: next((q for q in qs if q != 'Membre'), 'Membre')
    c = {}
    for nom, q in com: c.setdefault(nom, []).append(q)
    if c: d['commission'] = [f'{nom} ({role(qs).lower()})' for nom, qs in c.items()]
    if fonctions: d['fonctions'] = {t: sorted([nom] if role(qs) == 'Membre' else [nom, role(qs)] for nom, qs in fonctions[t].items()) for t in dict.fromkeys(TYPES.values()) if t in fonctions}
    if a in photos: d['photo'] = photos[a]
    return a, d

with ThreadPoolExecutor(3) as ex: res = dict(ex.map(fiche, ids))
shutil.rmtree('public/deputes', ignore_errors=True); os.makedirs('public/deputes')
for a, d in res.items():
    with open(f'public/deputes/{a}.json', 'w') as f: json.dump(d, f, ensure_ascii=False, separators=(',', ':'), sort_keys=False)
cles = sorted({k for d in res.values() for k in d})
print(len(res), 'fiches ;', {k: sum(k in d for d in res.values()) for k in cles})
