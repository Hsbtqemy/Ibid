// RCH — la graphie grecque d'une recherche tapée en lettres latines (écran 8, « recherche
// sans résultat »).
//
// La recherche ignore les accents et la casse, mais elle ne translittère pas : « apeikason »
// ne trouve pas « ἀπείκασον », et c'est voulu — une translittération silencieuse mêlerait à
// la liste des citations que les mots tapés ne contiennent pas, ce que l'invariant 7
// interdit. Ce module ne cherche donc rien à la place de personne : quand une recherche
// en lettres latines ne rend rien, il PROPOSE la graphie grecque, et dit combien elle
// rendrait. L'écran l'offre en bouton, à part de la liste.
//
// La correspondance est celle de l'usage savant le plus courant (« th », « ph », « ch »,
// « ps », « ē » et « ō » quand on les a). Elle est approchante par nature : « e » donne ε
// et jamais η, « o » donne ο et jamais ω — la recherche, elle, ne plie pas η sur ε. Une
// proposition qui ne rend rien ne se fait pas.

import type { DatabaseSync } from "node:sqlite";
import { chercher } from "./chercher.ts";
import type { Predicat } from "./predicat.ts";

const DIGRAMMES: Array<[string, string]> = [
  ["th", "θ"], ["ph", "φ"], ["ch", "χ"], ["kh", "χ"], ["ps", "ψ"], ["rh", "ρ"],
];
const LETTRES: Record<string, string> = {
  a: "α", b: "β", c: "κ", d: "δ", e: "ε", ē: "η", f: "φ", g: "γ", i: "ι", j: "ι", k: "κ",
  l: "λ", m: "μ", n: "ν", o: "ο", ō: "ω", p: "π", q: "κ", r: "ρ", s: "σ", t: "τ", u: "υ",
  v: "β", w: "ω", x: "ξ", y: "υ", z: "ζ",
};

/** Le mot en grec, ou `null` s'il porte autre chose que des lettres latines.
 *
 *  Le h initial est l'esprit rude : il tombe, puisque la recherche ignore les esprits. Le
 *  n devant g, k, x ou ch est le gamma nasal (« angelos » → αγγελος). Le sigma final se
 *  pose en fin de mot, par politesse — la recherche le plie de toute façon. */
export function motEnGrec(mot: string): string | null {
  // Les macrons comptent (ē, ō) ; les autres accents latins tombent.
  const propre = mot.toLowerCase().normalize("NFD")
    .replace(/ē/g, "ē").replace(/ō/g, "ō")
    .replace(/[̀-ͯ]/g, "");
  if (!/^[a-zēō]+$/.test(propre)) return null;
  let reste = propre.startsWith("h") ? propre.slice(1) : propre;
  let grec = "";
  while (reste) {
    const di = DIGRAMMES.find(([l]) => reste.startsWith(l));
    if (di) { grec += di[1]; reste = reste.slice(2); continue; }
    const c = reste[0]!;
    if (c === "n" && /^(g|k|x|ch)/.test(reste.slice(1))) { grec += "γ"; reste = reste.slice(1); continue; }
    // Un h au milieu d'un mot ne s'écrit pas en grec (il suit une consonne déjà prise par
    // un digramme, ou c'est une faute de frappe) : il tombe.
    if (c === "h") { reste = reste.slice(1); continue; }
    grec += LETTRES[c] ?? "";
    reste = reste.slice(1);
  }
  return grec ? grec.replace(/σ$/, "ς") : null;
}

/** La graphie grecque d'une recherche entière, ou `null` si elle ne s'y prête pas : un seul
 *  mot non latin, un chiffre, et rien n'est proposé. */
export function graphieGrecque(texte: string): string | null {
  const mots = texte.trim().split(/\s+/).filter(Boolean);
  if (!mots.length) return null;
  const grecs = mots.map(motEnGrec);
  return grecs.every((g): g is string => g !== null) ? grecs.join(" ") : null;
}

export type Suggestion = { texte: string; total: number };

/** Ce que la recherche sans résultat propose : la graphie grecque, si la base a du grec
 *  et si cette graphie rend quelque chose DANS LE MÊME LIEU. Approchant, hors de la liste. */
export function suggererGraphie(db: DatabaseSync, p: Predicat): Suggestion | null {
  if (!p.texte || p.accentsExacts) return null;
  const grec = graphieGrecque(p.texte);
  if (!grec) return null;
  const aDuGrec = db.prepare(
    "SELECT 1 FROM text_version WHERE language = 'grc' OR language LIKE 'grc-%' OR language = 'el' OR language LIKE 'el-%' LIMIT 1").get();
  if (!aDuGrec) return null;
  const total = chercher(db, { ...p, texte: grec }, { page: 1 }).total;
  return total ? { texte: grec, total } : null;
}
