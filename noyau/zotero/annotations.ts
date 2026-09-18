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
export type Forme = "highlight" | "underline" | "note" | "text" | "image" | "inconnue";

export type Interpretation =
  /** Un passage du texte source : il devient une citation. */
  | { sorte: "citation"; texte: string; page: string | null; commentaire: string | null;
      couleur: string | null; position: string | null; ordre: string | null; forme: Forme }
  /** Des mots du lecteur posés sur la page : ils ne sont pas du texte cité. */
  | { sorte: "commentaire"; commentaire: string; page: string | null; couleur: string | null; forme: Forme }
  /** Rien d'exploitable — une annotation vide, ou une image sans légende. */
  | { sorte: "sans objet"; forme: Forme; raison: string };

const chaine = (v: unknown): string | null =>
  typeof v === "string" && v.trim() !== "" ? v : null;

const FORMES = new Set<Forme>(["highlight", "underline", "note", "text", "image"]);
const forme = (v: unknown): Forme =>
  typeof v === "string" && FORMES.has(v as Forme) ? (v as Forme) : "inconnue";

/** Ce qu'une annotation Zotero devient chez nous. */
export function interpreter(donnees: Record<string, unknown>): Interpretation {
  const f = forme(donnees.annotationType);
  const texte = chaine(donnees.annotationText);
  const commentaire = chaine(donnees.annotationComment);
  const page = chaine(donnees.annotationPageLabel);
  const couleur = chaine(donnees.annotationColor);

  // Le texte de la source décide, et non la forme. Un surlignage sans texte n'a rien
  // à citer ; un type inconnu qui en porte un reste exploitable. Se fier à la forme
  // fermerait la porte à ce que Zotero ajoutera.
  if (texte) {
    return { sorte: "citation", texte, page, commentaire, couleur, forme: f,
             position: chaine(donnees.annotationPosition),
             ordre: chaine(donnees.annotationSortIndex) };
  }
  if (commentaire) return { sorte: "commentaire", commentaire, page, couleur, forme: f };
  return { sorte: "sans objet", forme: f,
           raison: f === "image" ? "une image sans légende" : "ni texte ni commentaire" };
}

/** Combien de citations attendre d'un lot d'annotations — ce que le cadrage croyait
 *  égal au nombre d'annotations. */
export const compterCitations = (lot: ReadonlyArray<Record<string, unknown>>): number =>
  lot.filter((a) => interpreter(a).sorte === "citation").length;
