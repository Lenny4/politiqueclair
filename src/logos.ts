// Noms de partis, de groupes et de candidats : logo devant le parti, et clic pour ouvrir sa fiche.
// Textes des pages : src/middleware.ts. Fiches de député et panneau : navigateur.
// Un groupe de l'Assemblée renvoie au parti de la plupart de ses membres. GDR et LIOT, partagés, ont leur propre fiche.
import images from './data/images.json';
const partis = images.partis as Record<string, { fichier: string }>;
const base = (fichier: string) => fichier.match(/([^/]+)\.\w+$/)![1];
/** Fiche d'un parti qui a un logo : « parti- » et le nom du fichier du logo (voir glossaire.json). */
export const idParti = (nom: string) => `parti-${base(partis[nom].fichier)}`;
export const idCandidat = (nom: string) => base((images.candidats as any)[nom].fichier);

// De la gauche vers la droite : [parti dans images.json, motif].
const AVEC_LOGO: [string, string][] = [
  ['Lutte ouvrière', 'Lutte ouvrière'],
  ['La France insoumise', 'La France [Ii]nsoumise|LFI'],
  ['Parti communiste français', 'Parti communiste français|(?<!dont )PCF'],
  ['Les Écologistes', '(?:[Ll]es )?Écologistes|Écologiste et Social'],
  ['Parti socialiste', 'Parti socialiste|Socialistes'],
  ['Place publique', 'Place publique'],
  ['Résistons', 'Résistons'],
  ['La France humaniste', 'La France [Hh]umaniste'],
  ['LIOT', 'LIOT|Libertés, Indépendants, Outre-mer et Territoires'],
  ['Mouvement démocrate', 'Mouvement démocrate|MoDem|Les Démocrates'],
  ['Renaissance', 'Renaissance|Ensemble pour la République'],
  ['Ensemble !', 'Ensemble !'],
  ['Alliance centriste', 'Alliance centriste'],
  ['Horizons', 'Horizons'],
  ['Les Républicains', '(?:[Ll]es )?Républicains|Droite [Rr]épublicaine'],
  ['Nouvelle Énergie', 'Nouvelle Énergie'],
  ['Debout la France', 'Debout la France'],
  ['Union des droites pour la République', '(?:UDR - )?Union des [Dd]roites(?: pour la République)?|UDR'],
  ['Rassemblement national', 'Rassemblement [Nn]ational'],
  ['Reconquête', 'Reconquête'],
];
/** Partis qui ont un logo, de la gauche vers la droite. */
export const cles = AVEC_LOGO.map(x => x[0]);
type Lien = { terme?: string; candidat?: string; logo?: string };
const GDR = 'Gauche [Dd]émocrate et [Rr]épublicaine';
const LIENS: [string, Lien][] = [
  ...Object.keys(images.candidats).map((nom): [string, Lien] => [nom, { candidat: idCandidat(nom) }]),
  [`${GDR}(?= \\(dont PCF\\))`, { terme: 'parti-gdr', logo: partis['Parti communiste français'].fichier }],
  [GDR, { terme: 'parti-gdr' }],
  ['(?<=dont )PCF', { terme: 'parti-pcf' }],
  ...AVEC_LOGO.map(([nom, motif]): [string, Lien] => [motif, { terme: idParti(nom), logo: partis[nom].fichier }]),
  // Partis sans logo, déclarés par quelques députés.
  ...Object.entries({
    'Régions et peuples solidaires': 'regions-et-peuples-solidaires', 'Union des démocrates européens, centristes et indépendants': 'udeci', 'Péyi-A': 'peyi-a',
    'Rézistan\'s Égalité 974': 'rezistans-egalite-974', 'Pour la Réunion': 'pour-la-reunion', 'Parti progressiste démocratique guadeloupéen': 'ppdg', 'Progrès-974': 'progres-974',
    'A here ia Porinetia': 'a-here-ia-porinetia', 'Archipel demain': 'archipel-demain', 'Association ambition Réunion': 'ambition-reunion', 'Tapura Huiraatira': 'tapura-huiraatira', 'Générations NC': 'generations-nc',
  }).map(([nom, id]): [string, Lien] => [nom, { terme: `parti-${id}` }]),
];
const motif = new RegExp(`(?<![\\p{L}-])(?:${LIENS.map(x => `(${x[0]})`).join('|')})(?![\\p{L}-])`, 'gu');
const lienDe = (groupes: (string | undefined)[]) => LIENS[groupes.findIndex(Boolean)][1];

/** Fichier du logo du premier parti nommé dans un texte. */
export const logoDe = (texte: string) => { const m = [...texte.matchAll(motif)][0]; return m && lienDe(m.slice(1)).logo; };
/** HTML d'un texte, avec les noms cliquables. Le texte reçu doit déjà être du HTML sûr. */
export const avecLiens = (texte: string) => texte.replace(motif, (mot, ...g) => {
  const { terme, candidat, logo } = lienDe(g.slice(0, LIENS.length));
  return `<button type="button" class="${candidat ? `lien-candidat" data-candidat="${candidat}` : `terme" data-terme="${terme}`}" aria-haspopup="dialog" title="Voir la fiche">${logo ? `<img class="logo-mini" src="${logo}" alt="">` : ''}${mot}</button>`;
});

const VIDES = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
const exclue = (balise: string) => /^<(script|style|svg|select|template|a|button|summary)\b/i.test(balise) || /class="[^"]*\b(references|lire|credit|credits-logos|identite|ref)\b/.test(balise);
/** Rend les noms cliquables dans le HTML de <main>, hors listes de sources, crédits, liens, et cartes qui ont déjà un grand logo. */
export const ajouterLiens = (html: string) => html.replace(/<main\b[\s\S]*<\/main>/, main => {
  let profondeur = 0; // > 0 : dans une partie exclue
  return main.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>|<(\/?)([a-zA-Z][\w-]*)(?:"[^"]*"|'[^']*'|[^>"'])*>|[^<]+/g, (m, brut, ferme, nom) => {
    if (brut || m.startsWith('<!--')) return m;
    if (nom) {
      if (ferme) { if (profondeur) profondeur--; }
      else if (!VIDES.test(nom) && !m.endsWith('/>') && (profondeur || exclue(m))) profondeur++;
      return m;
    }
    return profondeur ? m : avecLiens(m);
  });
});
