// Fiche de député et circonscription du visiteur. Le choix reste dans son navigateur : rien n'est envoyé.
import { avecLiens } from '../logos';
export type Place = [number, number, string, string, string, string, string];
type Elu = [id: string, nom: string, civilite: string, groupe: string, parti: string];
export type Departement = [code: string, nom: string, elus: (Elu | null)[]];

const json = (url: string) => fetch(url).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
const uneFois = <T>(url: string) => { let p: Promise<T> | undefined; return () => p ??= json(url).catch(e => { p = undefined; throw e; }); };
export const charger = uneFois<Place[]>('/hemicycle.json');
export const circonscriptions = uneFois<Departement[]>('/circonscriptions.json');
const fiche = document.querySelector<HTMLDialogElement>('#depute')!;

// « 33-4 » : 4e circonscription de la Gironde. On garde la circonscription et non le nom : le député peut changer.
const CLE = 'circonscription';
export const lireChoix = () => { try { return localStorage.getItem(CLE); } catch { return null; } };
let mien: Elu | null = null, lieuMien = '';
export const estMien = (id: string) => mien?.[0] === id;
const titre = () => mien![2] === 'Mme' ? 'votre députée' : 'votre député';
export const nomMien = () => `${mien![1]}, ${titre()}`;
export const mention = () => el('span', titre(), { className: 'mention' });
export const ouvrirMien = () => mien ? (ouvrirFiche([0, 0, mien[0], mien[1], lieuMien, mien[3], mien[4]]), true) : false;
export const rang = (n: number) => n === 1 ? '1re' : `${n}e`;

export const enregistrer = async (choix: string | null) => {
  try { choix ? localStorage.setItem(CLE, choix) : localStorage.removeItem(CLE); } catch { /* navigation privée : valable pour cette page */ }
  await appliquer(choix);
};
export const appliquer = async (choix: string | null) => {
  let elu: Elu | null = null, lieu = '';
  if (choix) {
    const [code, n] = choix.split('-'), dep = (await circonscriptions()).find(d => d[0] === code);
    if (dep && +n >= 1 && +n <= dep[2].length) { elu = dep[2][+n - 1]; lieu = `${dep[1]}, ${rang(+n)} circonscription`; }
  }
  mien = elu; lieuMien = lieu;
  document.querySelectorAll<HTMLElement>('button.mon-depute').forEach(b => {
    b.textContent = mien ? `Votre ${mien[2] === 'Mme' ? 'députée' : 'député'} : ${mien[1]}` : lieu ? 'Votre circonscription' : 'Trouver mon député';
  });
  mentionner();
  document.dispatchEvent(new Event('mon-depute'));
};

// Ajoute la mention après chaque nom du député dans les textes de la page (sauf titres de sources et crédits).
const mentionner = () => {
  const main = document.querySelector('main')!;
  main.querySelectorAll('.mention').forEach(m => { const t = m.previousSibling, parent = m.parentNode!; m.remove(); if (t?.nodeType === 3 && t.textContent === ' ') t.remove(); parent.normalize(); });
  if (!mien) return;
  const nom = mien[1], textes: Text[] = [];
  const parcours = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  while (parcours.nextNode()) {
    const t = parcours.currentNode as Text;
    if (t.data.includes(nom) && !t.parentElement!.closest('.references,.lire,.credit,.mon-depute,#depute,#circo,script,style,svg,.ref,.bulle,.rep-mien')) textes.push(t);
  }
  for (let t of textes) for (let k = 0; (k = t.data.indexOf(nom, k)) >= 0;) {
    const fin = k + nom.length;
    if (/[\p{L}-]/u.test((t.data[k - 1] ?? ' ') + (t.data[fin] ?? ' '))) { k = fin; continue; }
    const suite = t.splitText(fin);
    t.after(' ', mention());
    t = suite; k = 0;
  }
};

// Contenu : public/deputes/, refait par scripts/maj-deputes.py. Chaque ligne renvoie à la page officielle qui contient l'information.
const el = (nom: string, texte = '', props: object = {}) => Object.assign(document.createElement(nom), { textContent: texte }, props);
const lien = (url: string, texte: string) => el('a', texte, { href: url, target: '_blank', rel: 'noopener' });
// Remplace le texte de la dernière ligne par le même, avec logos et noms cliquables.
const echappe = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const lier = (boite: Element) => { const t = boite.firstChild as Text, m = el('template') as HTMLTemplateElement; m.innerHTML = avecLiens(echappe(t.data)); t.replaceWith(m.content); };
let ouverte = '';
export const ouvrirFiche = async (p: Place) => {
  const page = `https://www.assemblee-nationale.fr/dyn/deputes/${ouverte = p[2]}`;
  const dl = fiche.querySelector('dl')!, etat = fiche.querySelector<HTMLElement>('.etat')!;
  const ligne = (titre: string, contenu?: string | string[] | HTMLElement, source: string | null = page) => {
    if (!contenu || (Array.isArray(contenu) && !contenu.length)) return;
    const dd = el('dd'), div = el('div');
    dd.append(...(contenu instanceof HTMLElement ? [contenu] : [contenu].flat().map(x => el('span', x))));
    if (source) { const sup = el('sup', '', { className: 'ref' }); const a = lien(source, '[source]'); a.setAttribute('aria-label', `Source : ${titre}, site de l’Assemblée nationale (nouvel onglet)`); sup.append(a); dd.lastElementChild!.append(sup); }
    div.append(el('dt', titre), dd); dl.append(div);
  };
  const h2 = fiche.querySelector('h2')!;
  h2.textContent = p[3];
  lier(h2); // le nom d'un candidat ouvre aussi sa fiche de candidat
  h2.append(...(estMien(p[2]) ? [' ', mention()] : []));
  fiche.querySelector<HTMLElement>('.changer')!.hidden = !estMien(p[2]);
  fiche.querySelector<HTMLAnchorElement>('.bouton')!.href = page;
  dl.replaceChildren();
  const photo = fiche.querySelector<HTMLElement>('.photo')!;
  photo.hidden = true; photo.replaceChildren();
  ligne('Lieu d’élection', p[4]);
  ligne('Groupe à l’Assemblée', p[5]);
  const groupe = dl.lastElementChild!.querySelector('dd span')!;
  lier(groupe);
  ligne('Parti déclaré pour le financement public', p[6] || 'Non indiqué');
  if (p[6]) lier(dl.lastElementChild!.querySelector('dd span')!);
  etat.hidden = false; etat.textContent = 'Chargement…';
  if (!fiche.open) fiche.showModal();
  fiche.scrollTop = 0;
  let d: any;
  try { const r = await fetch(`/deputes/${p[2]}.json`); if (!r.ok) throw r; d = await r.json(); }
  catch { if (ouverte === p[2]) etat.textContent = 'Le reste de la fiche n’a pas pu être chargé.'; return; }
  if (ouverte !== p[2]) return; // une autre fiche a été ouverte entre-temps
  etat.hidden = true;
  if (d.photo) {
    const legende = el('figcaption');
    legende.append(lien(d.photo.page, 'Photo'), ` : ${d.photo.auteur ?? 'Wikimedia Commons'}, `, d.photo.licenceUrl ? lien(d.photo.licenceUrl, d.photo.licence) : d.photo.licence, '.');
    photo.append(el('img', '', { src: `/images/deputes/${p[2]}.jpg`, alt: `Photo de ${p[3]}` }), legende);
    photo.hidden = false;
  }
  if (d.roleGroupe) groupe.lastElementChild!.before(` (${d.roleGroupe.toLowerCase()})`);
  ligne('Mandat en cours', d.depuis && `Depuis le ${d.depuis}`, `${page}/fonctions`);
  ligne('Commission', d.commission);
  ligne('Naissance', d.naissance);
  ligne('Profession', d.profession);
  ligne('Suppléance', d.suppleant);
  ligne('Permanence', d.adresses);
  if (d.fonctions) {
    const det = el('details');
    det.append(el('summary', 'Voir la liste'));
    for (const [type, liste] of Object.entries(d.fonctions) as [string, string[][]][]) {
      const ul = el('ul');
      ul.append(...liste.map(([nom, role]) => el('li', role ? `${nom} (${role.toLowerCase()})` : nom)));
      det.append(el('h3', type), ul);
    }
    ligne('Autres fonctions à l’Assemblée', det, null);
    const sup = el('sup', '', { className: 'ref' }); sup.append(lien(`${page}/fonctions`, '[source]')); det.parentElement!.append(sup);
  }
  const liens = Object.entries(d.liens ?? {}) as [string, string][];
  if (d.hatvp) liens.unshift(['Déclaration d’intérêts et d’activités', d.hatvp]);
  if (liens.length) {
    const div = el('div', '', { className: 'liens' });
    div.append(...liens.map(([nom, url]) => lien(url, nom)));
    ligne('Liens', div, page);
  }
};

fiche.querySelector('.fermer')!.addEventListener('click', () => fiche.close());
fiche.addEventListener('pointerdown', e => {
  const r = fiche.getBoundingClientRect();
  if (e.target === fiche && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) fiche.close();
});
