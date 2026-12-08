#!/usr/bin/env python3
"""Photos des députés : public/images/deputes/*.jpg et src/data/photos-deputes.json. Puis relancer scripts/maj-deputes.py, qui recopie les crédits dans les fiches.
Source : Wikimedia Commons (photo de l'élément Wikidata portant l'identifiant de l'Assemblée). Les portraits officiels sont interdits de reprise sans accord de l'Assemblée."""
import html, json, os, re, subprocess, time, urllib.parse

UA = 'politique-portraits/1.0'
def curl(*a):
    for essai in range(5):
        r = subprocess.run(['curl', '-sfL', '-m', '60', '-A', UA, *a], capture_output=True)
        if r.returncode == 0: return r.stdout
        time.sleep(5 * (essai + 1))
    raise RuntimeError(a[-1])
texte = lambda t: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', t or ''))).strip()

ids = [p[2] for p in json.load(open('public/hemicycle.json')) if len(p) > 2]
wd = json.loads(curl('-G', 'https://query.wikidata.org/sparql', '-H', 'Accept: application/json', '--data-urlencode', 'query=SELECT ?id ?img WHERE { ?p wdt:P4123 ?id ; wdt:P18 ?img }'))
fichiers = {}
for b in wd['results']['bindings']:
    a = 'PA' + b['id']['value']
    if a in ids: fichiers.setdefault(a, urllib.parse.unquote(b['img']['value'].split('/')[-1]).replace('_', ' '))
infos, titres = {}, sorted(set(fichiers.values()))
for i in range(0, len(titres), 40):
    d = json.loads(curl('-X', 'POST', 'https://commons.wikimedia.org/w/api.php', '--data-urlencode', 'titles=' + '|'.join('File:' + t for t in titres[i:i + 40]),
        '-d', 'action=query&format=json&formatversion=2&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=250'))
    noms = {n['to']: n['from'] for n in d['query'].get('normalized', [])}
    for p in d['query']['pages']:
        if 'imageinfo' in p: infos[noms.get(p['title'], p['title'])[5:]] = p['imageinfo'][0]
    time.sleep(1)
os.makedirs('public/images/deputes', exist_ok=True)
credits = {}
for a, f in sorted(fichiers.items()):
    i = infos.get(f)
    if not i: print('sans fiche Commons', a, f); continue
    m = {k: v['value'] for k, v in i['extmetadata'].items()}
    licence, auteur = texte(m.get('LicenseShortName')), texte(m.get('Attribution') or m.get('Artist'))
    if not licence or (not auteur and not re.match('CC0|Public', licence)): print('crédit incomplet', a, f, licence); continue
    dest = f'public/images/deputes/{a}.jpg'
    if not os.path.exists(dest):
        brut = curl(i['thumburl'])
        subprocess.run(['convert', '-', '-auto-orient', '-colorspace', 'sRGB', '-background', 'white', '-flatten', '-strip', '-resize', '240x>', '-quality', '78', dest], input=brut, check=True)
        time.sleep(.4)
    credits[a] = {k: v for k, v in dict(page=i['descriptionurl'], auteur=auteur[:120], licence=licence, licenceUrl=m.get('LicenseUrl')).items() if v}
for n in os.listdir('public/images/deputes'):
    if n[:-4] not in credits: os.remove(f'public/images/deputes/{n}')
with open('src/data/photos-deputes.json', 'w') as f: json.dump(credits, f, ensure_ascii=False, indent=1); f.write('\n')
print(len(credits), 'photos sur', len(ids))
