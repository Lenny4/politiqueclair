// Contenus réunis : sources et glossaire communs, plus ceux de chaque sujet (src/data/sujets/*.json).
import communes from './data/sources.json';
import commun from './data/glossaire.json';
const fichiers = Object.values(import.meta.glob<{ default: any }>('./data/sujets/*.json', { eager: true })).map(m => m.default);
// Ordre d'affichage des sujets sur le site.
const ORDRE = ['pouvoir-achat', 'sante', 'securite', 'immigration', 'ecole', 'dette-impots', 'climat-energie', 'logement', 'travail', 'europe-defense', 'institutions', 'agriculture', 'grand-age-handicap', 'famille', 'egalite-droits', 'laicite', 'transports-services-publics'];
for (const f of fichiers) if (!ORDRE.includes(f.id)) throw new Error(`Sujet absent de ORDRE (src/contenu.ts) : ${f.id}`);
/** Les sujets décrits par un fichier JSON. Les retraites ont leur propre page. */
export const sujets: any[] = ORDRE.map(id => fichiers.find(f => f.id === id)).filter(Boolean);
/** Tous les sujets, pour les menus. */
export const menu: { id: string; titre: string; question: string }[] = [{ id: 'retraites', titre: 'Retraites', question: 'À quel âge partir, et qui paie ?' }, ...sujets.map(({ id, titre, question }) => ({ id, titre, question }))];
// Deux sujets peuvent définir le même mot : la première définition est gardée.
const reunir = (base: any, cle: string) => Object.assign({}, ...sujets.map(s => s[cle]).reverse(), base) as Record<string, any>;
export const sources = reunir(communes, 'sources');
export const glossaire = reunir(commun, 'glossaire');
for (const s of sujets) for (const [id, src] of Object.entries<any>(s.sources)) if (sources[id].url !== src.url) throw new Error(`Source « ${id} » définie deux fois (${s.id})`);
