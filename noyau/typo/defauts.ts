// TYP-1 — les défauts d'un copier-coller depuis un PDF, et la langue d'un texte.
//
// Deux PROPOSITIONS, jamais des corrections. Le texte enregistré reste celui qu'on a sous
// les yeux (invariant 1) : ce module dit ce qu'il voit, et ne répare que ce qu'on lui
// demande de réparer, avant l'enregistrement. Un texte qu'on n'a pas touché sort intact.
//
// ─── Ce qu'un PDF laisse dans un texte copié ─────────────────────────────────
//
//   · la CÉSURE de fin de ligne : « ἑλώ-\nρια » ;
//   · les RETOURS À LA LIGNE de la composition, au milieu d'une phrase de prose ;
//   · les ESPACES EN DOUBLE, que la justification laisse ;
//   · les LIGATURES de présentation, « ﬁ », « ﬂ », qui ne sont pas des lettres et que
//     la recherche ne retrouverait pas sous « fi ».
//
// ─── Il ne faut jamais joindre des vers ──────────────────────────────────────
//
// Un retour à la ligne dans un poème est le texte même. La seule différence lisible entre
// un vers et une ligne de prose coupée par la colonne est la LONGUEUR : une ligne de PDF
// justifiée en fait soixante signes et plus, un hexamètre grec en fait quarante à
// cinquante, un alexandrin trente-cinq à quarante-cinq. Les retours ne se proposent donc
// que si la ligne médiane du texte est longue (`PROSE_DES`). Un vers très long passera
// pour de la prose, et c'est pour cela que la réparation ne s'applique jamais seule.

export type Genre = "cesure" | "retour" | "espaces" | "ligature";
export const GENRES: readonly Genre[] = ["cesure", "retour", "espaces", "ligature"];

export type Defaut = {
  genre: Genre;
  nombre: number;
  /** Quelques occurrences, telles qu'elles sont dans le texte, pour « voir où ». */
  exemples: string[];
};

/** La longueur médiane de ligne à partir de laquelle un texte se lit comme de la prose. */
export const PROSE_DES = 55;

const CESURE = /(\p{L})[-­‐]\n(\p{Ll})/gu;
const LIGATURES = /[ﬀ-ﬆ]/g;
const ESPACES = /(\S) {2,}(?=\S)/g;
// Une fin de ligne SANS ponctuation de fin de phrase, suivie d'une minuscule.
const RETOUR = /([^\s.!?;:»…”"')\]])\n(?=\p{Ll})/gu;

function mediane(texte: string): number {
  const l = texte.split("\n").map((x) => x.trim().length).filter((n) => n > 0).sort((a, b) => a - b);
  return l.length ? l[Math.floor(l.length / 2)]! : 0;
}

const voisinage = (texte: string, i: number, n: number) =>
  texte.slice(Math.max(0, i - 12), Math.min(texte.length, i + n + 12)).replace(/\n/g, "⏎");

function releve(texte: string, motif: RegExp, max = 3): { nombre: number; exemples: string[] } {
  const trouves = [...texte.matchAll(motif)];
  return {
    nombre: trouves.length,
    exemples: trouves.slice(0, max).map((m) => voisinage(texte, m.index!, m[0].length)),
  };
}

/** Ce qu'un PDF semble avoir laissé dans ce texte. Vide si rien. */
export function defautsDeCopie(texte: string): Defaut[] {
  const d: Defaut[] = [];
  const pousser = (genre: Genre, r: { nombre: number; exemples: string[] }) => {
    if (r.nombre) d.push({ genre, ...r });
  };
  pousser("cesure", releve(texte, CESURE));
  // Les retours : seulement en prose, et sans compter ceux que la césure explique déjà.
  if (mediane(texte) >= PROSE_DES) pousser("retour", releve(texte.replace(CESURE, "$1$2"), RETOUR));
  pousser("espaces", releve(texte, ESPACES));
  pousser("ligature", releve(texte, LIGATURES));
  return d;
}

/** Répare les défauts DEMANDÉS, et eux seuls. Ce qu'on ne demande pas reste tel quel. */
export function reparer(texte: string, genres: readonly Genre[]): string {
  let t = texte;
  const veut = (g: Genre) => genres.includes(g);
  // La césure d'abord : sans elle, le retour la prendrait pour une fin de ligne ordinaire
  // et laisserait « ἑλώ- ρια ».
  if (veut("cesure")) t = t.replace(CESURE, "$1$2");
  if (veut("retour") && mediane(texte) >= PROSE_DES) t = t.replace(RETOUR, "$1 ");
  if (veut("espaces")) t = t.replace(ESPACES, "$1 ");
  if (veut("ligature")) t = t.replace(LIGATURES, (c) => c.normalize("NFKC"));
  return t;
}

// ─── La langue, proposée ─────────────────────────────────────────────────────
//
// Par l'ÉCRITURE d'abord, qui ne trompe pas : du grec avec des esprits est du grec ancien,
// de l'hébreu avec des accents de cantillation est de l'hébreu biblique. En écriture
// latine, par quelques mots-outils, et seulement quand l'écart est net : mieux vaut ne rien
// proposer que proposer « latin » pour une phrase de Montaigne.

export type LangueProposee = { etiquette: string; libelle: string; par: "écriture" | "mots" };

const MOTS: Record<string, { libelle: string; mots: string[] }> = {
  fr: { libelle: "français", mots: ["le", "la", "les", "des", "est", "et", "que", "qui", "une", "dans", "pas", "du", "il", "ne", "se", "au", "son"] },
  la: { libelle: "latin", mots: ["et", "est", "in", "non", "ad", "cum", "quod", "sed", "ut", "enim", "quae", "qui", "esse", "atque", "autem", "nec"] },
  en: { libelle: "anglais", mots: ["the", "and", "of", "is", "that", "to", "in", "it", "which", "not", "be", "with", "as"] },
  de: { libelle: "allemand", mots: ["der", "die", "das", "und", "ist", "nicht", "zu", "den", "mit", "ein", "eine", "sich", "auch"] },
  it: { libelle: "italien", mots: ["il", "che", "di", "e", "la", "non", "per", "una", "è", "del", "della", "gli", "con"] },
};

export function langueProposee(texte: string): LangueProposee | null {
  const t = texte.normalize("NFD");
  const lettres = [...t].filter((c) => /\p{L}/u.test(c));
  if (lettres.length < 8) return null;
  const part = (re: RegExp) => lettres.filter((c) => re.test(c)).length / lettres.length;
  if (part(/\p{Script=Greek}/u) > 0.5) {
    // Esprits (U+0313, U+0314) et périspomène (U+0342) : le polytonique.
    return /[̓̔͂]/.test(t)
      ? { etiquette: "grc", libelle: "grec ancien, polytonique", par: "écriture" }
      : { etiquette: "el", libelle: "grec moderne, monotonique", par: "écriture" };
  }
  if (part(/\p{Script=Hebrew}/u) > 0.5)
    return /[֑-֯]/.test(t)
      ? { etiquette: "hbo", libelle: "hébreu biblique, cantillé", par: "écriture" }
      : { etiquette: "he", libelle: "hébreu", par: "écriture" };
  if (part(/\p{Script=Arabic}/u) > 0.5) return { etiquette: "ar", libelle: "arabe", par: "écriture" };
  if (part(/\p{Script=Latin}/u) < 0.8) return null;
  const mots = texte.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
  if (mots.length < 6) return null;
  const scores = Object.entries(MOTS)
    .map(([etiquette, l]) => ({ etiquette, libelle: l.libelle, n: mots.filter((m) => l.mots.includes(m)).length }))
    .sort((a, b) => b.n - a.n);
  const [premier, second] = scores;
  // Net, ou rien : au moins trois mots-outils, et le double du suivant.
  if (!premier || premier.n < 3 || premier.n < 2 * (second?.n ?? 0)) return null;
  return { etiquette: premier.etiquette, libelle: premier.libelle, par: "mots" };
}
