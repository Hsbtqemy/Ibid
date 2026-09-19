// ZOT-2 — ce qu'une annotation devient.
//
// Raisonnement pur : aucune base, aucun réseau. Tout ce que ce module décide se
// vérifie sur un objet, ce qui est la seule façon de rendre la règle discutable.
//
// Ce que six annotations réelles ont établi, et qui corrige le cadrage :
//
//   · Toutes les annotations ne deviennent PAS des citations. Sur six — deux
//     surlignages, deux soulignements, une note, un texte — quatre seulement portent
//     un `annotationText`. Et c'est heureux : dans une note ou un texte, le contenu
//     est de la main du LECTEUR. En faire un `text_raw` mettrait ses mots dans la
//     bouche de l'auteur, ce que l'invariant 1 interdit dans son esprit.
//   · Le libellé de page est présent partout. C'est lui que la citation porte, et il
//     appartient à la version, jamais au passage.
//   · Deux champs que le cadrage ignorait sont portés par toutes : `annotationPosition`
//     — la page et les coordonnées, matière première de la lecture de la marge — et
//     `annotationSortIndex`, l'ordre de lecture dans le document, déjà calculé.

/** Les formes observées. Zotero peut en ajouter : ce qu'on ne connaît pas se range
 *  dans `inconnue` plutôt que d'être traité comme un surlignage par défaut. */
export type Forme = "highlight" | "underline" | "image" | "note" | "text" | "ink" | "inconnue";

/** De qui sont les mots. C'est LA question, et c'est la forme du geste qui y répond —
 *  pas la présence d'un champ.
 *
 *  Surligner et souligner prennent les mots de l'auteur. Poser une note ou écrire sur
 *  la page pose ceux du lecteur. Se fier au fait qu'un champ `annotationText` soit
 *  rempli marchait par corrélation : aujourd'hui le champ suit le geste. Une
 *  corrélation n'est pas une règle, et celle-ci porte sur la seule chose qu'il ne faut
 *  jamais confondre. */
export type Provenance = "auteur" | "lecteur" | "inconnue";

// `Object.create(null)` et non un objet littéral : `"toString" in { … }` rend VRAI,
// parce que l'opérateur `in` parcourt la chaîne de prototypes. Une annotation dont la
// forme s'appellerait « toString » passait donc la garde, et la recherche rendait
// `Object.prototype.toString` — une FONCTION là où le type promet « auteur », « lecteur »
// ou « inconnue ». Le `?? "inconnue"` juste en dessous ne se déclenchait jamais, une
// fonction n'étant pas nulle.
//
// L'interprétation retombait quand même sur « à confirmer », par accident : la fonction
// n'est égale à aucune des deux chaînes comparées. Un accident n'est pas une garantie, et
// le jour où « à confirmer » s'écrirait en base, c'est une fonction qui partirait dans une
// colonne sous CHECK.
//
// Un objet sans prototype n'a aucune clé héritée : la garde redevient ce qu'elle dit.
const PROVENANCES: Record<string, Provenance> = Object.assign(Object.create(null), {
  highlight: "auteur",
  underline: "auteur",
  // Une région de page. Ce qu'elle porte vient du document, océrisé ou non.
  image: "auteur",
  note: "lecteur",
  text: "lecteur",
  ink: "lecteur",
});

export type Interpretation =
  /** Des mots de l'auteur : ils deviennent une citation. */
  | { sorte: "citation"; provenance: "auteur"; texte: string; page: string | null;
      commentaire: string | null; couleur: string | null; position: string | null;
      ordre: string | null; forme: Forme }
  /** Des mots du lecteur posés sur la page : ils ne sont pas du texte cité. */
  | { sorte: "commentaire"; provenance: "lecteur"; commentaire: string; page: string | null;
      couleur: string | null; forme: Forme }
  /** Une forme que nous ne connaissons pas, porteuse d'un texte. Ni importée en
   *  silence, ni jetée en silence : montrée, pour qu'on tranche une fois. */
  | { sorte: "à confirmer"; provenance: "inconnue"; texte: string; page: string | null;
      commentaire: string | null; couleur: string | null; position: string | null;
      ordre: string | null; forme: Forme }
  /** Rien d'exploitable — une annotation vide, un trait de crayon. */
  | { sorte: "sans objet"; provenance: Provenance; forme: Forme; raison: string };

const chaine = (v: unknown): string | null =>
  typeof v === "string" && v.trim() !== "" ? v : null;

const forme = (v: unknown): Forme =>
  typeof v === "string" && v in PROVENANCES ? (v as Forme) : "inconnue";

/** Ce qu'une annotation Zotero devient chez nous. */
export function interpreter(donnees: Record<string, unknown>): Interpretation {
  const f = forme(donnees.annotationType);
  const provenance = PROVENANCES[f] ?? "inconnue";
  const texte = chaine(donnees.annotationText);
  const commentaire = chaine(donnees.annotationComment);
  const page = chaine(donnees.annotationPageLabel);
  const couleur = chaine(donnees.annotationColor);
  const commun = { page, couleur, forme: f,
                   position: chaine(donnees.annotationPosition),
                   ordre: chaine(donnees.annotationSortIndex) };

  // Les mots du lecteur ne deviennent jamais du texte cité, quel que soit le champ qui
  // les porte. Aucune interprétation de ce côté ne comporte de champ « texte » : une
  // règle qu'on peut enfreindre par inattention n'en est pas une.
  if (provenance === "lecteur") {
    const mots = commentaire ?? texte;
    return mots
      ? { sorte: "commentaire", provenance, commentaire: mots, page, couleur, forme: f }
      : { sorte: "sans objet", provenance, forme: f, raison: `${f} sans contenu` };
  }

  if (provenance === "auteur") {
    return texte
      ? { sorte: "citation", provenance, texte, commentaire, ...commun }
      : { sorte: "sans objet", provenance, forme: f,
          raison: f === "image" ? "une région de page sans texte" : "un geste sans texte" };
  }

  // Forme inconnue. Se taire des deux côtés serait une faute : l'importer d'office
  // risquerait d'attribuer à l'auteur des mots du lecteur, la jeter perdrait des
  // citations sans que rien ne le dise. On la montre, et on tranche une fois pour
  // toutes les suivantes.
  return texte
    ? { sorte: "à confirmer", provenance, texte, commentaire, ...commun }
    : { sorte: "sans objet", provenance, forme: f, raison: `forme inconnue « ${String(donnees.annotationType ?? "")} » sans texte` };
}

/** Le compte par sorte — ce qu'un import doit rendre avant d'écrire quoi que ce soit. */
export function repartir(lot: ReadonlyArray<Record<string, unknown>>) {
  const compte = { citation: 0, commentaire: 0, "à confirmer": 0, "sans objet": 0 };
  const formesAConfirmer = new Set<string>();
  for (const a of lot) {
    const i = interpreter(a);
    compte[i.sorte]++;
    if (i.sorte === "à confirmer") formesAConfirmer.add(String(a.annotationType ?? ""));
  }
  return { ...compte, formesAConfirmer: [...formesAConfirmer] };
}
