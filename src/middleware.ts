import { defineMiddleware } from 'astro:middleware';
import sources from './data/sources.json';

// Numérote les appels de source dans l'ordre de la page et écrit la liste des références.
export const onRequest = defineMiddleware(async (_, next) => {
  const rep = await next();
  if (!rep.headers.get('content-type')?.includes('text/html')) return rep;
  const ordre: string[] = [];
  let html = await rep.text();
  // Le panneau ne garde que les définitions des termes présents sur la page, et disparaît s'il n'y en a aucune.
  html = html.replace(/<article class="definition" id="def-([^"]+)"[\s\S]*?<\/article>/g, (def, id: string) => html.includes(`data-terme="${id}"`) ? def : '');
  if (!html.includes('class="definition"')) html = html.replace(/<dialog id="glossaire"[\s\S]*?<\/dialog>\s*<dialog id="depute"[\s\S]*?<\/dialog>(\s*<script[\s\S]*?<\/script>)?/, '');
  // La fiche de député ne sert qu'avec un hémicycle.
  if (!html.includes('class="hemicycle"')) html = html.replace(/<dialog id="depute"[\s\S]*?<\/dialog>/, '');
  html = html.replace(/<sup class="ref" data-ref="([^"]+)"(?: data-ancre(?:="([^"]*)")?)?[^>]*><\/sup>/g, (_m, id: string, ancre?: string) => {
    const premier = !ordre.includes(id);
    if (premier) ordre.push(id);
    const n = ordre.indexOf(id) + 1;
    const url = (sources as any)[id].url + (ancre ? `#:~:text=${ancre}` : '');
    const nom = `${(sources as any)[id].nom}, ${(sources as any)[id].date}`.replace(/"/g, '&quot;');
    return `<sup class="ref"${premier ? ` id="appel-${n}"` : ''}><a href="${url}" data-n="${n}" target="_blank" rel="noopener" title="${nom}" aria-label="Source ${n} : ${nom} (nouvel onglet)">[${n}]</a></sup>`;
  });
  const liste = ordre.map((id, k) => {
    const s = (sources as any)[id];
    return `<li id="ref-${k + 1}"><a href="#appel-${k + 1}" aria-label="Revenir au texte">↑</a> <a href="${s.url}" target="_blank" rel="noopener">${s.nom}</a>, ${s.date}.</li>`;
  }).join('');
  html = html.replace('<div id="references"></div>', liste ? `<section class="references" id="references" data-sans-source="references"><h2>Sources</h2><ol>${liste}</ol></section>` : '');
  return new Response(html, { status: rep.status, headers: rep.headers });
});
