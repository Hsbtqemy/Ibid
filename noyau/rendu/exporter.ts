// IHM-1 / REN-2 — le document d'un travail, en un fichier.
//
// Ce que `rendre --collection … --docx` faisait déjà, devenu une fonction pour que l'écran
// Chantiers l'appelle : le MÊME montage (`monter`), les MÊMES pages, le MÊME compte rendu.
// La commande se sert de `pagesDuDocument` et de `resumeDuDocument` ; deux assemblages
// parallèles n'auraient pas tardé à sortir deux documents différents.

import type { DatabaseSync } from "node:sqlite";
import type { Paragraphe } from "./docx.ts";
import type { Sortie } from "./sortie.ts";
import type { Profil } from "./profils.ts";
import type { Niveau } from "./passages-cites.ts";
import { parCollection } from "../modele/travail.ts";
import { collection } from "../modele/collections.ts";
import { Refusable } from "../refus.ts";

export class RienARendre extends Refusable {}

/** Les paragraphes d'un document : les citations, puis la bibliographie après un
 *  paragraphe vide, puis l'index — l'ordre d'une annexe. Pas de titre à la bibliographie :
 *  « Bibliographie » ou « Œuvres citées » appartient à qui écrit. */
export async function pagesDuDocument(sortie: Sortie, o: { index?: boolean } = {}): Promise<Paragraphe[]> {
  const pages = sortie.rendus.map((r) => r.paragraphe);
  const biblio = sortie.bibliographie;
  if (biblio?.entrees.length) {
    pages.push({ html: "", langue: biblio.langue });
    for (const e of biblio.entreesHtml) pages.push({ html: e, langue: biblio.langue });
  }
  // Construit par nous : l'index de Word trie sur ce qui s'affiche, et met « Rép. 10a »
  // avant « Rép. 9a ».
  if (o.index && sortie.cites?.length) {
    const { indexDuDocument } = await import("./passages-cites.ts");
    pages.push(...indexDuDocument(sortie.cites));
  }
  return pages;
}

/** Ce que le document contient, compté sur les CITATIONS et non sur les paragraphes —
 *  la bibliographie en ajoute, et l'annonce a menti deux fois là-dessus. */
export function resumeDuDocument(sortie: Sortie): { citations: number; phrase: string } {
  const citations = sortie.rendus.map((r) => r.paragraphe);
  const enNote = citations.filter((p) => p.note && p.placement !== "texte").length;
  const dansLeTexte = citations.filter((p) => p.note && p.placement === "texte").length;
  const ou = enNote ? `${enNote} en note de bas de page`
           : dansLeTexte ? `${dansLeTexte} avec leur référence dans le texte`
           : "sans référence";
  const nbBiblio = sortie.bibliographie?.entrees.length ?? 0;
  const suite = nbBiblio ? `, et ${nbBiblio} ouvrage(s) en bibliographie` : "";
  return { citations: citations.length, phrase: `${citations.length} citation(s), ${ou}${suite}` };
}

export type Export = {
  nom: string;
  type: string;
  octets: Uint8Array;
  phrase: string;
  avis: string[];
  /** Les usages qui n'ont aucun texte à rendre, et ne sont donc pas dans le document. */
  sansTexte: number;
};

/** Le document d'un travail : ses usages en jeu, dans l'ordre du travail. */
export async function exporterLeTravail(
  db: DatabaseSync, collectionId: string,
  o: { format: "docx" | "latex"; profil: Profil; styleXml: string | null; suite?: boolean;
       bibliographie?: boolean; index?: boolean; niveaux?: readonly Niveau[];
       /** Les usages des sous-travaux à la suite : la thèse entière, chapitre après chapitre. */
       sousTravaux?: boolean },
): Promise<Export> {
  const travail = collection(db, collectionId);
  const citees = parCollection(db, collectionId, { sousTravaux: o.sousTravaux });
  if (!citees.trouvees.length)
    throw new RienARendre(`« ${travail.label} » ne cite rien qui se rende : le document serait vide.`);
  const { monter } = await import("./sortie.ts");
  const sortie = await monter(db, citees.trouvees, {
    profil: o.profil, styleXml: o.styleXml, suite: Boolean(o.suite && o.styleXml),
    champs: o.format === "docx", bibliographie: Boolean(o.bibliographie && o.styleXml),
    index: Boolean(o.index), niveaux: o.niveaux ?? ["oeuvre"],
  });
  const pages = await pagesDuDocument(sortie, { index: o.index });
  const octets = o.format === "docx"
    ? (await import("./docx.ts")).docx(pages)
    : new TextEncoder().encode((await import("./latex.ts")).latex(pages));
  // Un nom de fichier qu'aucun système ne refuse : le libellé, sans ce qui sépare les
  // dossiers ni ce que Windows interdit.
  const nom = `${travail.label.replace(/[\\/:*?"<>|]+/g, "-").trim() || "chantier"}.${o.format === "docx" ? "docx" : "tex"}`;
  return {
    nom,
    type: o.format === "docx"
      ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      : "application/x-tex",
    octets,
    phrase: resumeDuDocument(sortie).phrase,
    // Une fois chacun : trois citations d'un même livre diraient trois fois la même phrase.
    avis: [...new Set(sortie.avis.map((a) => a.message))],
    sansTexte: citees.sansTexte.length,
  };
}
