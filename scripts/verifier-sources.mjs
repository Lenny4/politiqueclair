// Règle d'or : bloque la génération si un texte affiché n'a pas de source.
// Un texte qui n'affirme rien (titre de page, consigne, règle du site) porte data-sans-source="raison".
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { parse } from 'node-html-parser';

const lire = f => JSON.parse(readFileSync(f, 'utf8'));
const sujets = readdirSync('src/data/sujets').filter(f => f.endsWith('.json')).map(f => lire(`src/data/sujets/${f}`));
const S = Object.assign({}, ...sujets.map(s => s.sources), lire('src/data/sources.json'));
const parUrl = Object.fromEntries(Object.values(S).map(s => [s.url, s]));
// Domaines autorisés. En ajouter un est une décision éditoriale : vérifier d'abord qui tient le site.
const DOMAINES = {
  officiel: ['cor-retraites.fr', 'ccomptes.fr', 'vie-publique.fr', 'service-public.gouv.fr', 'lassuranceretraite.fr', 'assemblee-nationale.fr', 'senat.fr', 'insee.fr', 'conseil-constitutionnel.fr', 'legifrance.gouv.fr', 'commission-des-sondages.fr',
    // gouv.fr est réservé à l'État ; les autres sont des institutions ou des établissements publics.
    'gouv.fr', 'europa.eu', 'nato.int', 'elysee.fr', 'banque-france.fr', 'ameli.fr', 'caf.fr', 'has-sante.fr', 'ined.fr', 'cnsa.fr', 'hcfp.fr', 'defenseurdesdroits.fr', 'cncdh.fr', 'francetravail.org', 'unedic.org', 'hautconseilclimat.fr', 'rte-france.com', 'cre.fr', 'ademe.fr', 'anses.fr', 'franceagrimer.fr', 'arcom.fr', 'arcep.fr', 'autorite-transports.fr', 'conseil-etat.fr', 'lecese.fr', 'banquedesterritoires.fr', 'anah.gouv.fr', 'urssaf.fr', 'hatvp.fr'],
  candidat: ['attalpresident.fr', 'edouardphilippe.fr', 'melenchon2027.fr', 'fabienroussel2027.fr', 'place-publique.eu', 'dupontaignan.fr', 'nathalie-arthaud.info', 'avecretailleau.fr', 'glucks2027.fr', 'lisnard2027.fr', 'marinelepen.com', 'ericzemmour.fr', 'parti-socialiste.fr', 'mouvementdemocrate.fr', 'udr.fr', 'alliancecentriste.fr', 'federation-rps.org', 'lutte-ouvriere.org', 'lesecologistes.fr', 'parti-renaissance.fr', 'debout-la-france.fr', 'rassemblementnational.fr', 'lafranceinsoumise.fr', 'horizonsleparti.fr', 'republicains.fr', 'pcf.fr', 'parti-reconquete.fr', 'unenouvelleenergie.fr', 'lafrancehumaniste.fr', 'npolony.fr', 'riner2027.fr', 'resistons-france.fr'],
  media: ['lcp.fr', 'publicsenat.fr', 'franceinfo.fr', 'europe1.fr'],
};
const images = JSON.parse(readFileSync('src/data/images.json', 'utf8'));
const imagesParFichier = Object.fromEntries([...Object.values(images.candidats), ...Object.values(images.partis)].map(i => [i.fichier, i]));
const BLOCS = 'p,li,dd,td,blockquote,output,tbody tr,option';
const erreurs = [];
const pages = readdirSync('dist', { recursive: true }).filter(f => f.endsWith('.html'));
for (const [id, s] of Object.entries(S)) {
  const hote = new URL(s.url).hostname;
  if (!DOMAINES[s.type]?.some(d => hote === d || hote.endsWith('.' + d))) erreurs.push(`source « ${id} » : ${hote} n'est pas autorisé comme « ${s.type} »`);
}
// Les liens des fiches de candidats suivent la même liste.
for (const c of JSON.parse(readFileSync('src/data/candidats.json', 'utf8'))) for (const url of [c.programme?.url, c.site].filter(Boolean)) {
  const hote = new URL(url).hostname;
  if (!DOMAINES.candidat.some(d => hote === d || hote.endsWith('.' + d))) erreurs.push(`fiche de ${c.nom} : ${hote} n'est pas autorisé`);
}
// Égalité : chaque sujet a les 16 candidats et les mêmes rubriques pour tous.
const ids = lire('src/data/candidats.json').map(c => images.candidats[c.nom].fichier.match(/([^/]+)\.\w+$/)[1]);
for (const s of sujets) for (const id of ids) {
  if (Object.keys(s.candidats).length !== ids.length || !s.candidats[id]) { erreurs.push(`${s.id} : candidat absent ou en trop (${id})`); continue; }
  if (Object.keys(s.candidats[id]).sort().join() !== s.rubriques.map(r => r[0]).sort().join()) erreurs.push(`${s.id} : rubriques différentes pour ${id}`);
}
const exempte = e => { for (let x = e; x; x = x.parentNode) if (x.getAttribute?.('data-sans-source')) return true; return false; };

for (const page of pages) {
  const main = parse(readFileSync(`dist/${page}`, 'utf8')).querySelector('main');
  if (!main) { erreurs.push(`${page} : pas de <main>`); continue; }
  for (const s of main.querySelectorAll('sup.ref')) if (!s.querySelector('a')) erreurs.push(`${page} : appel de source non numéroté`);
  // L'appel mène droit à la source, la même que celle de la liste en bas de page.
  for (const a of main.querySelectorAll('sup.ref a')) {
    const href = a.getAttribute('href'), url = main.querySelector(`#ref-${a.getAttribute('data-n')}`)?.querySelectorAll('a')[1]?.getAttribute('href');
    if (!url || href.split('#:~:')[0] !== url) erreurs.push(`${page} : référence absente ou différente ${href}`);
  }
  // Un média doit être nommé dans le texte qui le cite.
  for (const a of main.querySelectorAll('sup.ref a')) {
    const li = main.querySelector(`#ref-${a.getAttribute('data-n')}`);
    const s = parUrl[li?.querySelectorAll('a')[1]?.getAttribute('href')];
    if (s?.type !== 'media') continue;
    const bloc = a.closest('[data-selon]') ?? a.closest('.carte') ?? a.closest('p,li,dd');
    if (!(bloc.getAttribute('data-selon') ?? bloc.text).includes(s.court)) erreurs.push(`${page} : ${s.court} cité sans être nommé dans le texte`);
  }
  // Une image doit avoir son crédit dans la même carte ou fiche, et le fichier doit exister.
  for (const img of main.querySelectorAll('img')) {
    const src = img.getAttribute('src'), page_ = imagesParFichier[src]?.page;
    if (!existsSync(`dist${src}`)) erreurs.push(`${page} : image absente ${src}`);
    if (!page_ || !(img.classList.contains('logo-mini') ? main.querySelector('.credits-logos') : img.closest('article'))?.querySelectorAll('.credit a').some(a => a.getAttribute('href') === page_)) erreurs.push(`${page} : image sans crédit ${src}`);
  }
  for (const b of main.querySelectorAll(BLOCS)) {
    const texte = b.text.replace(/\s+/g, ' ').trim();
    if (!texte || exempte(b)) continue;
    if (b.tagName === 'TD' && b.closest('tr').querySelector('.ref')) continue;
    if (b.childNodes.length && b.querySelector('[data-sans-source]')?.text.trim() === texte) continue;
    if (!b.querySelector('.ref')) erreurs.push(`${page} : <${b.tagName.toLowerCase()}> sans source : « ${texte.slice(0, 80)} »`);
  }
}
if (erreurs.length) { console.error(`\n✗ Sources : ${erreurs.length} problème(s)\n` + erreurs.map(e => '  - ' + e).join('\n')); process.exit(1); }
console.log(`✓ Sources : ${pages.length} pages vérifiées`);
