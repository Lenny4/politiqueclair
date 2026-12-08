// Logo devant chaque parti ou groupe mentionné. Textes des pages : src/middleware.ts. Fiches et panneau : navigateur.
// Un groupe de l'Assemblée porte le logo du parti de la plupart de ses membres. Le groupe GDR, partagé, n'en a que là où le texte précise « dont PCF ».
import images from './data/images.json';
const partis = images.partis as Record<string, { fichier: string }>;
const NOMS: Record<string, string> = {
  'Lutte ouvrière': 'Lutte ouvrière',
  'La France insoumise': 'La France [Ii]nsoumise|LFI',
  'Parti communiste français': 'Parti communiste français|Gauche démocrate et républicaine \\(dont PCF\\)|PCF',
  'Les Écologistes': '[Ll]es Écologistes|Écologiste et Social',
  'Parti socialiste': 'Parti socialiste|Socialistes',
  'Place publique': 'Place publique',
  'LIOT': 'LIOT|Libertés, Indépendants, Outre-mer et Territoires',
  'Mouvement démocrate': 'MoDem|Les Démocrates',
  'Renaissance': 'Renaissance|Ensemble pour la République',
  'Ensemble !': 'Ensemble !',
  'Alliance centriste': 'Alliance centriste',
  'Horizons': 'Horizons',
  'Les Républicains': 'Les Républicains|Droite [Rr]épublicaine',
  'Nouvelle Énergie': 'Nouvelle Énergie',
  'Debout la France': 'Debout la France',
  'Union des droites pour la République': 'Union des [Dd]roites|UDR',
  'Rassemblement national': 'Rassemblement [Nn]ational',
  'Reconquête': 'Reconquête',
};
/** Partis qui ont un logo, de la gauche vers la droite. */
export const cles = Object.keys(NOMS).filter(p => p in partis);
const motif = new RegExp(`(?<![\\p{L}-])(?:${cles.map(p => `(${NOMS[p]})`).join('|')})(?![\\p{L}-])`, 'gu');
const partiDe = (groupes: (string | undefined)[]) => cles[groupes.findIndex(Boolean)];

/** Fichier du logo du premier parti nommé dans un texte. */
export const logoDe = (texte: string) => { const m = [...texte.matchAll(motif)][0]; return m && partis[partiDe(m.slice(1))].fichier; };

const VIDES = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
const exclue = (balise: string) => /^<(script|style|svg|select|template)\b/i.test(balise) || /class="[^"]*\b(references|lire|credit|credits-logos|identite|ref)\b/.test(balise);
/** Ajoute les logos dans le HTML de <main>, hors listes de sources, crédits et cartes qui ont déjà un grand logo. */
export const ajouterLogos = (html: string) => html.replace(/<main\b[\s\S]*<\/main>/, main => {
  let profondeur = 0; // > 0 : dans une partie exclue
  return main.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>|<(\/?)([a-zA-Z][\w-]*)(?:"[^"]*"|'[^']*'|[^>"'])*>|[^<]+/g, (m, brut, ferme, nom) => {
    if (brut || m.startsWith('<!--')) return m;
    if (nom) {
      if (ferme) { if (profondeur) profondeur--; }
      else if (!VIDES.test(nom) && !m.endsWith('/>') && (profondeur || exclue(m))) profondeur++;
      return m;
    }
    return profondeur ? m : m.replace(motif, (mot, ...g) => `<img class="logo-mini" src="${partis[partiDe(g.slice(0, cles.length))].fichier}" alt="">${mot}`);
  });
});
