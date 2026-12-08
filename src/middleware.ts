import { defineMiddleware } from 'astro:middleware';
import { ajouterLiens } from './logos';
import { sources } from './contenu';

// Espaces insécables du français : « % ? ! : ; » € » ne passent jamais seuls à la ligne. Seulement dans le texte, pas dans les balises ni les scripts.
const espaces = (html: string) => html.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>|<[a-zA-Z/!](?:"[^"]*"|'[^']*'|[^>"'])*>|[^<]+/g, m => m[0] === '<' ? m
  : m.replace(/« /g, '«\u00a0').replace(/ (?=[»%?!:;€])/g, '\u00a0').replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0').replace(/(\d) (?=(Md€|millions?\b|milliards?\b|M€|ans?\b))/g, '$1\u00a0'));

// Numérote les appels de source dans l'ordre de la page et écrit la liste des références.
export const onRequest = defineMiddleware(async (_, next) => {
  const rep = await next();
  if (!rep.headers.get('content-type')?.includes('text/html')) return rep;
  const ordre: string[] = [];
  let html = await rep.text();
  // Le panneau ne garde que les définitions des termes présents sur la page. Les partis restent : une fiche de député peut tous les nommer.
  html = html.replace(/<article class="definition" id="def-([^"]+)"[\s\S]*?<\/article>/g, (def, id: string) => id.startsWith('parti-') || html.includes(`data-terme="${id}"`) ? def : '');
  // Les sources citées seulement dans les fiches et le panneau sont repliées, à la suite de celles du texte.
  const debutFiches = html.indexOf('<dialog id="glossaire"');
  let dansTexte = 0;
  html = html.replace(/<sup class="ref" data-ref="([^"]+)"(?: data-ancre(?:="([^"]*)")?)?[^>]*><\/sup>/g, (_m, id: string, ancre: string | undefined, place: number) => {
    const premier = !ordre.includes(id);
    if (premier) ordre.push(id);
    if (place < debutFiches) dansTexte = ordre.length;
    const n = ordre.indexOf(id) + 1;
    const url = (sources as any)[id].url + (ancre ? `#:~:text=${ancre}` : '');
    const nom = `${(sources as any)[id].nom}, ${(sources as any)[id].date}`.replace(/"/g, '&quot;');
    return `<sup class="ref"${premier ? ` id="appel-${n}"` : ''}><a href="${url}" data-n="${n}" target="_blank" rel="noopener" title="${nom}" aria-label="Source ${n} : ${nom} (nouvel onglet)">[${n}]</a></sup>`;
  });
  const liste = ordre.map((id, k) => {
    const s = (sources as any)[id];
    return `<li id="ref-${k + 1}"><a href="#appel-${k + 1}" aria-label="Revenir au texte">↑</a> <a href="${s.url}" target="_blank" rel="noopener">${s.nom}</a>, ${s.date}.</li>`;
  });
  const suite = liste.slice(dansTexte).join('');
  html = html.replace('<div id="references"></div>', liste.length ? `<section class="references" id="references" data-sans-source="references"><h2>Sources</h2>${dansTexte ? `<ol>${liste.slice(0, dansTexte).join('')}</ol>` : ''}${suite ? `<details><summary>Sources des fiches (partis, candidats, définitions)</summary><ol start="${dansTexte + 1}">${suite}</ol></details>` : ''}</section>` : '');
  html = espaces(ajouterLiens(html));
  return new Response(html, { status: rep.status, headers: rep.headers });
});
