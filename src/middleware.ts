import { defineMiddleware } from 'astro:middleware';
import sources from './data/sources.json';

// Numérote les appels de source dans l'ordre de la page et écrit la liste des références.
export const onRequest = defineMiddleware(async (_, next) => {
  const rep = await next();
  if (!rep.headers.get('content-type')?.includes('text/html')) return rep;
  const ordre: string[] = [];
  let html = (await rep.text()).replace(/<sup class="ref" data-ref="([^"]+)"[^>]*><\/sup>/g, (_m, id: string) => {
    const premier = !ordre.includes(id);
    if (premier) ordre.push(id);
    const n = ordre.indexOf(id) + 1;
    const nom = `${(sources as any)[id].nom}, ${(sources as any)[id].date}`.replace(/"/g, '&quot;');
    return `<sup class="ref"${premier ? ` id="appel-${n}"` : ''}><a href="#ref-${n}" title="${nom}" aria-label="Source ${n}">[${n}]</a></sup>`;
  });
  const liste = ordre.map((id, k) => {
    const s = (sources as any)[id];
    return `<li id="ref-${k + 1}"><a href="#appel-${k + 1}" aria-label="Revenir au texte">↑</a> <a href="${s.url}">${s.nom}</a>, ${s.date}.</li>`;
  }).join('');
  html = html.replace('<div id="references"></div>', liste ? `<section class="references" id="references" data-sans-source="references"><h2>Sources</h2><ol>${liste}</ol></section>` : '');
  return new Response(html, { status: rep.status, headers: rep.headers });
});
