// REN-1 — le document LaTeX.
//
// La même entrée que le docx — des `Paragraphe` —, et c'est le point : le montage d'une
// citation vit dans `sortie.ts`, une seule fois, et chaque format ne fait que le dire dans
// sa langue. Un bloc reste un bloc, la note reste une note, l'appel reste avant la
// ponctuation quand le profil le veut, et l'index garde NOTRE ordre avec les pages du
// moteur. Deux formats pour une règle, et non deux règles.
//
// CE QUE LE FICHIER DEMANDE pour compiler sans intervention : LuaLaTeX, et deux passes
// quand il porte un index — la première apprend les pages, la seconde les écrit, comme
// pour toute table des matières. C'est LuaLaTeX et non pdfLaTeX parce que nos textes sont
// en grec polytonique et en hébreu : pdfLaTeX ne lit pas l'Unicode sans une déclaration
// par écriture, et une citation de plus dans une langue de plus ferait échouer la
// compilation.
//
// CE QUI NE PASSE PAS, et pourquoi :
//
//   · le CHAMP Zotero d'une note. Il n'a pas d'équivalent ici : un document LaTeX ne
//     garde pas à côté de la référence de quoi la refaire. La note est donc le texte que
//     le style a produit, figé — ce qu'elle était dans le docx avant les champs ;
//   · les isolants directionnels. Ils servent un collage, où rien d'autre ne dit le sens
//     d'écriture ; ici, c'est babel qui le dit, et une police sans glyphe pour U+2066
//     sèmerait des carrés vides.
//
// Le préambule nomme ses polices sous condition. Une police absente ne doit pas faire
// échouer la compilation : elle laisse la police par défaut, et des glyphes manquants que
// LuaLaTeX signale dans son journal — un défaut visible, et non une erreur bloquante.

import { couperLaFinale, fragments, type Fragment, type Paragraphe } from "./docx.ts";
import { estDroiteAGauche } from "./typographie.ts";

/** Les caractères que TeX lit comme des commandes, et ce qu'ils doivent devenir pour être
 *  imprimés. La barre oblique inverse d'abord : la remplacer après coup reprendrait les
 *  barres que les autres remplacements viennent d'écrire. */
const SPECIAUX: Record<string, string> = {
  "\\": "\\textbackslash{}", "{": "\\{", "}": "\\}", "$": "\\$", "&": "\\&", "#": "\\#",
  "_": "\\_", "%": "\\%", "^": "\\textasciicircum{}", "~": "\\textasciitilde{}",
  // Les espaces du profil, dites dans la langue de TeX : l'insécable est le tilde, la
  // fine insécable est `\,`, qui ne coupe pas non plus. Laissés tels quels, ils
  // dépendraient d'un glyphe que toutes les polices n'ont pas.
  "\u00A0": "~", "\u202F": "\\,",
};

/** Ce que le format ne peut pas porter : les commandes de contrôle — la même garde que le
 *  docx, pour la même raison —, et les isolants directionnels, que babel remplace. */
const RETIRES = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u2066-\u2069\uFFFE\uFFFF]/g;

export const echapperTex = (s: string): string =>
  s.replace(RETIRES, "").replace(/[\\{}$&#_%^~\u00A0\u202F]/g, (c) => SPECIAUX[c]!)
    // Un saut de ligne de `text_raw` est un saut de ligne — décision du 20 septembre, ici
    // dans la langue de TeX. `\newline` et non `\\` : `\\` suivi d'un crochet lirait le
    // crochet comme une longueur, et un vers peut commencer par « [ ».
    .replace(/\n/g, "\\newline{}");

/** Un fragment, avec sa mise en forme. L'ordre des enveloppes n'importe pas à TeX ; il
 *  importe qu'aucune ne soit oubliée, sans quoi « nᵒ 23 » sortirait « no 23 ». */
function fragment(f: Fragment): string {
  let t = echapperTex(f.texte);
  if (!t) return "";
  if (f.exposant) t = `\\textsuperscript{${t}}`;
  if (f.indice) t = `\\textsubscript{${t}}`;
  if (f.petitesCapitales) t = `\\textsc{${t}}`;
  if (f.gras) t = `\\textbf{${t}}`;
  if (f.italique) t = `\\textit{${t}}`;
  return t;
}

const deFragments = (morceaux: readonly Fragment[]): string => morceaux.map(fragment).join("");

/** Les langues que le préambule sait déclarer à babel, par leur sous-étiquette primaire.
 *
 *  Une liste, et non la traduction automatique de n'importe quelle étiquette : une langue
 *  que babel ne connaît pas fait ÉCHOUER la compilation, et c'est précisément ce que la
 *  case interdit. Une langue hors de la liste se compose dans la langue du document — sa
 *  coupure des mots sera celle du français, ce qui est un défaut, pas une panne. */
const BABEL: Record<string, string> = {
  fr: "french", en: "english", de: "german", it: "italian", es: "spanish", pt: "portuguese",
  la: "latin", grc: "ancientgreek", el: "greek", he: "hebrew", hbo: "hebrew", ar: "arabic",
  nl: "dutch", ru: "russian",
};
const babelDe = (langue: string): string | null =>
  BABEL[langue.toLowerCase().split("-")[0]!] ?? null;

/** Les blocs Unicode des écritures de droite à gauche : hébreu, arabe, syriaque, thâna,
 *  n'ko, samaritain, mandéen, et les formes de présentation hébraïques et arabes. */
const DROITE_A_GAUCHE_ECRITE = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/u;

/** Le contenu d'un paragraphe, dans sa langue quand babel la connaît. */
function dansSaLangue(contenu: string, langue: string, principale: string): string {
  const nom = babelDe(langue);
  return nom && nom !== principale ? `\\foreignlanguage{${nom}}{${contenu}}` : contenu;
}

/** La ponctuation finale avant laquelle l'appel se glisse — sans le guillemet, que le
 *  paragraphe retire avant elle. */
const PONCTUATION_FINALE = /[\s\u00A0\u202F"\)\]\u2069.,;:!?…]+$/u;
/** Les guillemets que `sortie.ts` pose autour d'une citation intégrée. */
const OUVRANT = /^«[\u00A0\u202F ]?/u;
const FERMANT = /[\u00A0\u202F ]?»$/u;

/** Un nom de signet, rendu acceptable pour `\label`. Les signets viennent de nous, mais
 *  rien ne garantit qu'ils n'emprunteront jamais un caractère que TeX lit. */
const etiquette = (nom: string): string => `ibid:${nom.replace(/[^A-Za-z0-9:._-]/g, "-")}`;

/** Retire `motif` au début (`debut`) ou à la fin des fragments, et rend ce qui a été
 *  retiré. On coupe le TEXTE des fragments, jamais le balisage : une balise fermante
 *  traîne souvent après le dernier mot. */
function couper(morceaux: Fragment[], motif: RegExp, debut: boolean): string {
  const f = morceaux[debut ? 0 : morceaux.length - 1];
  const vu = f ? motif.exec(f.texte)?.[0] ?? "" : "";
  if (vu) f!.texte = debut ? f!.texte.slice(vu.length) : f!.texte.slice(0, f!.texte.length - vu.length);
  return vu;
}

function paragraphe(p: Paragraphe, principale: string): string {
  let morceaux = fragments(p.html).map((f) => ({ ...f }));
  const note = p.note ? deFragments(fragments(p.note)) : "";
  const enNote = Boolean(note) && p.placement !== "texte";

  // LES GUILLEMETS SONT CEUX DU DOCUMENT, PAS DE LA CITATION. Une citation hébraïque dans
  // un paragraphe français porte des guillemets français : les mettre dans le passage
  // en hébreu les ferait composer de droite à gauche, et « et » s'échangeraient de côté —
  // le défaut même que REN-1 poursuit dans Word. Seul le texte entre eux change de langue.
  // La note non plus n'entre pas dans la langue de la citation : une référence française
  // composée en hébreu passerait de l'autre côté de la ligne.
  const ouvre = couper(morceaux, OUVRANT, true);
  const ferme = ouvre ? couper(morceaux, FERMANT, false) : "";
  const dansLangue = (s: string) => dansSaLangue(s, p.langue, principale);

  let corps: string;
  if (enNote && p.appelAvantPonctuation) {
    // L'appel AVANT la ponctuation finale, comme dans le docx : « …positif\footnote{…}. »
    // et non « …positif. »\footnote{…}.
    const coupe = couperLaFinale(morceaux, PONCTUATION_FINALE);
    morceaux = coupe.avant;
    corps = echapperTex(ouvre) + dansLangue(deFragments(morceaux)) + `\\footnote{${note}}` +
      deFragments(coupe.finale) + echapperTex(ferme);
  } else {
    corps = echapperTex(ouvre) + dansLangue(deFragments(morceaux)) + echapperTex(ferme) +
      (enNote ? `\\footnote{${note}}` : note ? ` ${note}` : "");
  }

  // Le signet devient une étiquette, et les renvois des `\pageref`. Le second renvoi et
  // les suivants se taisent quand leur page est celle du précédent — ce que les champs
  // `IF` font dans Word, et pour la même raison : les renvois sont dans l'ordre du
  // document, donc deux pages égales sont voisines.
  if (p.signet) corps = `\\label{${etiquette(p.signet)}}${corps}`;
  const renvois = p.renvois ?? [];
  if (renvois.length)
    corps += "\\dotfill" + renvois.map((nom, i) => i === 0
      ? `\\pageref{${etiquette(nom)}}`
      : `\\ibidpage{${etiquette(nom)}}{${etiquette(renvois[i - 1]!)}}`).join("");

  // Les styles nommés de l'index ont leur équivalent : le titre, et l'étage. Comme dans
  // Word, c'est une forme NOMMÉE — une commande que le document d'accueil peut redéfinir —
  // et non une mise en forme posée à la main.
  const etage = /^Index(\d)$/.exec(p.style ?? "")?.[1];
  let sortie: string;
  if (p.style === "IndexHeading") sortie = `\\ibidtitreindex{${corps}}`;
  else if (etage) sortie = `\\ibidentree{${etage}}{${corps}}`;
  else if (p.retrait) sortie = `\\begin{quote}\n${corps}\n\\end{quote}`;
  else sortie = corps;
  return (p.sautDePage ? "\\clearpage\n" : "") + sortie;
}

/** Le document entier, prêt à passer à `lualatex`.
 *
 *  `principale` est la langue du document au sens de babel. Le défaut est le français,
 *  comme celui du profil : un document dont les guillemets sont français et la coupure
 *  anglaise se lirait de travers à chaque fin de ligne. */
export function latex(paragraphes: readonly Paragraphe[], principale = "french"): string {
  const langues = new Set<string>([principale]);
  for (const p of paragraphes) {
    const nom = babelDe(p.langue);
    if (nom) langues.add(nom);
  }
  const autres = [...langues].filter((l) => l !== principale).sort();
  // Le bidi s'allume sur ce que le texte CONTIENT, et pas seulement sur l'étiquette
  // qu'on lui a donnée. La passe adverse l'a montré à l'œil : un yiddish — que la liste de
  // babel ne connaît pas — et un mot hébreu dans une phrase française sortaient lettres à
  // l'envers, sans erreur ni avertissement. Avec `bidi=basic`, LuaTeX applique l'algorithme
  // bidirectionnel d'Unicode à toute écriture de droite à gauche, déclarée ou non.
  const rtl = paragraphes.some((p) =>
    estDroiteAGauche(p.langue) || DROITE_A_GAUCHE_ECRITE.test(p.html) ||
    DROITE_A_GAUCHE_ECRITE.test(p.note ?? ""));
  const corps = paragraphes.map((p) => paragraphe(p, principale))
    // Un paragraphe vide est le séparateur que la bibliographie laisse derrière les
    // citations : TeX l'écrit comme un blanc vertical.
    .map((s) => (s ? s : "\\bigskip")).join("\n\n");
  return [
    "% Produit par Ibid. À compiler avec LuaLaTeX : lualatex fichier.tex",
    "% Deux passes s'il porte un index : la première apprend les pages, la seconde les écrit.",
    "\\documentclass{article}",
    "\\usepackage{refcount}",
    // Chargé AVANT babel, qui s'en sert, et parce que le test d'existence d'une police
    // vient de lui.
    "\\usepackage{fontspec}",
    // Les langues par `\babelprovide`, la principale comprise, et non en option du
    // paquet : l'option demande le fichier de langue historique, qu'une installation
    // minimale n'a pas — « Unknown option 'french' », et rien ne compile. La description
    // `.ini` vient avec babel lui-même.
    `\\usepackage${rtl ? "[bidi=basic]" : ""}{babel}`,
    `\\babelprovide[import, main]{${principale}}`,
    ...autres.map((l) => `\\babelprovide[import]{${l}}`),
    // Une police qui couvre le latin, le grec et l'hébreu, si la machine en a une. Sinon
    // celle de TeX, et des glyphes manquants signalés au journal — pas une erreur.
    "\\IfFontExistsTF{Libertinus Serif}{\\babelfont{rm}{Libertinus Serif}}{%",
    "  \\IfFontExistsTF{Linux Libertine O}{\\babelfont{rm}{Linux Libertine O}}{}}",
    "\\newcommand\\ibidtitreindex[1]{\\section*{#1}}",
    "\\newcommand\\ibidentree[2]{\\par\\noindent\\hangindent=\\numexpr#1+1\\relax em",
    "  \\hspace*{\\numexpr#1-1\\relax em}#2\\par}",
    "% La page du renvoi, seulement si elle n'est pas celle du précédent.",
    "\\newcommand\\ibidpage[2]{\\ifnum\\getpagerefnumber{#1}=\\getpagerefnumber{#2}\\relax",
    "  \\else, \\pageref{#1}\\fi}",
    "\\begin{document}",
    "",
    corps,
    "",
    "\\end{document}",
    "",
  ].join("\n");
}
