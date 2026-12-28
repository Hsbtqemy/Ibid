// MOD-4 — les deux lieux d'une version : la page qu'on cite, et l'endroit de la liseuse.
//
// Dans la base, `locator` est toujours le lieu CITÉ. Le lieu de lecture — un emplacement
// Kindle, une position EPUB — l'occupe tant qu'il est seul, et passe dans `reading_locator`
// dès qu'une page s'ajoute. Ce module est le seul à faire ce va-et-vient.

import type { DatabaseSync } from "node:sqlite";

export type LieuDeLecture = { type: "kindle_location" | "epub_cfi" | "other"; valeur: string };
export type Lieux = { page: string | null; lecture: LieuDeLecture | null };

export function lieuxDe(db: DatabaseSync, version: string): Lieux {
  const l = db.prepare(`SELECT locator, locator_kind AS genre, reading_locator AS lecture,
                               reading_locator_kind AS genre_lecture FROM text_version WHERE id = ?`)
    .get(version) as { locator: string | null; genre: string | null; lecture: string | null; genre_lecture: string | null };
  const [valeur, type] = l.genre === "page" ? [l.lecture, l.genre_lecture] : [l.locator, l.genre];
  return {
    page: l.genre === "page" ? l.locator : null,
    lecture: valeur !== null && type !== null ? { type: type as LieuDeLecture["type"], valeur } : null,
  };
}

export function poserLesLieux(db: DatabaseSync, version: string, { page, lecture }: Lieux): void {
  const cite = page ? { valeur: page, type: "page" } : lecture;
  const aCote = page ? lecture : null;
  db.prepare(`UPDATE text_version SET locator = ?, locator_kind = ?, reading_locator = ?, reading_locator_kind = ?
               WHERE id = ?`)
    .run(cite?.valeur ?? null, cite?.type ?? null, aCote?.valeur ?? null, aCote?.type ?? null, version);
}
