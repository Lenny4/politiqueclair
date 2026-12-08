#!/usr/bin/env python3
"""Refait src/data/hemicycle.json et public/hemicycle.json depuis le site de l'Assemblée : python3 scripts/maj-hemicycle.py
À relancer quand des députés changent. Ensuite : lancer maj-circonscriptions.py et maj-deputes.py, mettre à jour les dates dans sources.json et relire les légendes « hemicycle » de glossaire.json."""
import html, json, math, re, subprocess
from collections import Counter, defaultdict

ANNEE = 2027  # année des déclarations de rattachement
# Rattachement déclaré. Exceptions : Renaissance et le MoDem (étiquette commune), Place publique (liste de son site), et les groupes qui ne sont pas des partis.
# Un nouveau parti s'ajoute aussi dans src/data/glossaire.json et src/logos.ts.
PARTIS = {'rassemblement-national': 'Rassemblement national', 'la-france-insoumise': 'La France Insoumise', 'les-republicains': 'Les Républicains',
          'horizons': 'Horizons', 'les-ecologistes': 'Les Écologistes', 'pcf': 'Parti communiste français', 'debout-la-france': 'Debout la France',
          'parti-socialiste': 'Parti socialiste',
          'udr': 'UDR - Union des Droites pour la République',
          'alliance-centriste': 'Alliance centriste',
          'ensemble': 'Ensemble ! (majorité présidentielle)',
          'regions-et-peuples-solidaires': 'Régions et peuples solidaires',
          'udeci': 'Union des démocrates européens, centristes et indépendants',
          'peyi-a': 'Péyi-A',
          'rezistans-egalite-974': "Rézistan's Égalité 974",
          'pour-la-reunion': 'Pour la Réunion',
          'ppdg': 'Parti progressiste démocratique guadeloupéen',
          'progres-974': 'Progrès-974',
          'a-here-ia-porinetia': 'A here ia Porinetia',
          'archipel-demain': 'Archipel demain',
          'ambition-reunion': 'Association ambition Réunion',
          'tapura-huiraatira': 'Tapura Huiraatira',
          'generations-nc': 'Générations NC'}
GROUPES = {'renaissance': 'Ensemble pour la République', 'modem': 'Les Démocrates', 'liot': 'Libertés, Indépendants, Outre-mer et Territoires', 'gdr': 'Gauche Démocrate et Républicaine'}
PLACE_PUBLIQUE = {'PA826635', 'PA722150'}  # Aurélien Rousseau, Sacha Houlié

def lire(url):
    return subprocess.run(['curl', '-sfL', '-A', 'Mozilla/5.0', url], capture_output=True, text=True, check=True).stdout
def propre(t):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', t))).strip()
def lignes(page):
    for r in re.findall(r'(?s)<tr\b.*?</tr>', page):
        m = re.search(r'OMC_(PA\d+)"', r)
        if m: yield m[1], [propre(c) for c in re.findall(r'(?s)<td.*?</td>', r)]
def centre(d):
    x = y = 0; pts = []
    for c, a in re.findall(r'([a-zA-Z])([^a-zA-Z]*)', d):
        n = [float(v) for v in re.findall(r'-?(?:\d+\.\d+|\.\d+|\d+)', a)]
        if c in 'zZ':
            if pts: break
            continue
        if c in 'Hh': pas = [(v, 0 if c == 'h' else y) for v in n]
        elif c in 'Vv': pas = [(0 if c == 'v' else x, v) for v in n]
        elif c in 'MmLl': pas = list(zip(n[::2], n[1::2]))
        elif c == 'c': pas = [(n[i + 4], n[i + 5]) for i in range(0, len(n), 6)]
        else: raise ValueError(f'tracé inconnu : {c} dans {d}')
        for a1, b1 in pas:
            x, y = (a1, b1) if c.isupper() else (x + a1, y + b1)
            pts.append((x, y))
    xs, ys = zip(*pts)
    return round((min(xs) + max(xs)) / 2), round((min(ys) + max(ys)) / 2)

plan = lire('https://www.assemblee-nationale.fr/dyn/vos-deputes/hemicycle')
rattach = {a: (c[1], c[2] if len(c) > 2 else '') for a, c in lignes(lire(f'https://www2.assemblee-nationale.fr/deputes/liste/partis-politiques?annee={ANNEE}'))}
liste = {a: (re.sub(r'^(M\.|Mme) ', '', c[0]), c[-2], c[-1]) for a, c in lignes(lire('https://www2.assemblee-nationale.fr/deputes/liste/tableau'))}
sieges = {k: (v['tooltipUrl'].split('/')[-1], v['couleur']) for k, v in json.loads(html.unescape(re.search(r'data-siegeData="(.*?)"', plan, re.S)[1])).items()}
pos = {k: centre(d) for d, k in re.findall(r'd="([^"]*)"\s*class="place" id="p(\d+)"', plan)}
# Le groupe vient de la couleur du siège, plus à jour que le tableau des rattachements.
votes = defaultdict(Counter)
for a, coul in sieges.values():
    if a in rattach: votes[coul][rattach[a][0]] += 1
groupe = {c: v.most_common(1)[0][0] for c, v in votes.items()}

places, partis = [], defaultdict(list)
# De gauche à droite, pour le parcours au clavier.
for k, (x, y) in sorted(pos.items(), key=lambda p: -math.atan2(455 - p[1][1], p[1][0] - 423)):
    if k not in sieges: places.append([x, y]); continue
    a, coul = sieges[k]
    nom, dep, circ = liste[a]
    parti = rattach.get(a, ('', ''))[1]
    places.append([x, y, a, nom, f'{dep}, {circ}{"re" if circ == "1" else "e"} circonscription', groupe[coul], parti])
    for p, n in PARTIS.items():
        if parti == n: partis[p].append((x, y))
    for p, n in GROUPES.items():
        if groupe[coul] == n: partis[p].append((x, y))
    if a in PLACE_PUBLIQUE: partis['place-publique'].append((x, y))

trace = lambda l: ''.join(f'M{x} {y}h0' for x, y in sorted(l))
with open('src/data/hemicycle.json', 'w') as f:
    json.dump({'toutes': trace(pos.values()), 'partis': {'parti-' + p: {'n': len(l), 'trace': trace(l)} for p, l in sorted(partis.items())}}, f, indent=2); f.write('\n')
with open('public/hemicycle.json', 'w') as f:
    json.dump(places, f, ensure_ascii=False, separators=(',', ':')); f.write('\n')
print({p: len(l) for p, l in partis.items()}, f'{sum(len(p) > 2 for p in places)} députés placés')
