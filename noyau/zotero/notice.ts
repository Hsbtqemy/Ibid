// IHM-2 — ce qu'Ibid tient d'une notice Zotero.
//
// La question que pose le greffon quand on sélectionne un document dans Zotero : « qu'ai-je
// tiré de ce livre ? ». Elle est posée ici et non dans la coque, pour la même raison que
// toutes les autres : l'écran ne porte aucune décision, et l'ordre des citations en est
// une.
//
// L'ordre est celui du livre quand Zotero le connaît — l'index de tri de l'annotation, qui
// suit la page puis la position dans la page —, et celui de la saisie sinon. Une citation
// saisie à la main sur cette édition n'a pas d'index de tri : elle vient après, dans
// l'ordre où elle a été écrite, plutôt que de s'intercaler au hasard d'une page tapée en
// texte libre.

import type { TypeDeBibliotheque } from "./cache.ts";
import type { DatabaseSync } from "node:sqlite";
import { sqlMarques, trierMarques, type Marque } from "../modele/mise-en-forme.ts";

export type CitationDeNotice = {
  version: string;
  texte: string;
  marques: Marque[];
  langue: string;
  role: string;
  /** La page, telle que la version la porte (invariant 3). `null` pour un EPUB. */
  page: string | null;
  /** La note de lecture que le surlignage portait dans Zotero, gardée à côté. */
  commentaire: string | null;
  couleur: string | null;
  /** Vrai quand le texte a été corrigé ici depuis l'import. */
  corrigee: boolean;
};

/** Les citations d'une notice, dans l'ordre du livre.
 *
 *  `cle` est la clé de la NOTICE — l'item parent. Une pièce jointe ou une annotation
 *  remontent à leur notice avant d'appeler : c'est la notice qui porte l'édition. */
export function citationsDeLaNotice(
  db: DatabaseSync, bibliotheque: string, cle: string, type: TypeDeBibliotheque = "users",
): CitationDeNotice[] {
  const lignes = db.prepare(`
    SELECT v.id, v.text_raw, v.language, v.role, v.locator, v.locator_kind,
           za.commentaire, za.couleur, za.texte_importe, ${sqlMarques("v.id")} AS marques
      FROM edition e
      JOIN text_version v ON v.edition_id = e.id
      LEFT JOIN zotero_annotation za ON za.version_id = v.id
     WHERE e.zotero_library_type = ? AND e.zotero_library_id = ? AND e.zotero_item_key = ?
     ORDER BY za.ordre IS NULL, za.ordre, v.created_at, v.id`)
    .all(type, bibliotheque, cle) as Array<Record<string, string | null>>;
  return lignes.map((l) => ({
    version: String(l.id),
    texte: String(l.text_raw),
    marques: trierMarques(String(l.text_raw), l.marques).posees,
    langue: String(l.language),
    role: String(l.role),
    page: l.locator_kind === "page" ? l.locator ?? null : null,
    commentaire: l.commentaire ?? null,
    couleur: l.couleur ?? null,
    corrigee: l.texte_importe !== null && l.texte_importe !== undefined &&
              l.texte_importe !== l.text_raw,
  }));
}
