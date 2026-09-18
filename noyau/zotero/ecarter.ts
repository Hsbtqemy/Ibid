// ZOT-2 — tenir le registre des annotations qu'on refuse d'importer.
//
// Le pendant nécessaire de la suppression d'une citation importée : sans lui, l'import
// suivant la recrée et défait la décision sans le dire.
//
// Rien n'est jamais écrit dans Zotero. L'annotation y reste entière ; c'est notre
// lecture d'elle qui change.

import type { DatabaseSync } from "node:sqlite";

export type Ecartee = { origin_key: string; raison: string | null; ecartee_at: string };

/** Idempotent : écarter deux fois ne double pas la ligne et garde la première raison,
 *  qui est celle qu'on a prise la peine d'écrire. */
export function ecarter(db: DatabaseSync, cleAnnotation: string, raison?: string): void {
  db.prepare(`INSERT INTO zotero_annotation_ecartee (origin_key, raison) VALUES (?, ?)
              ON CONFLICT (origin_key) DO NOTHING`)
    .run(cleAnnotation, raison ?? null);
}

/** Rend `true` si la ligne existait : reprendre ce qui n'avait pas été écarté n'est pas
 *  une erreur, mais l'appelant doit pouvoir le dire plutôt que d'annoncer un effet. */
export function reprendre(db: DatabaseSync, cleAnnotation: string): boolean {
  const avant = db.prepare(
    "SELECT count(*) AS n FROM zotero_annotation_ecartee WHERE origin_key = ?")
    .get(cleAnnotation) as { n: number };
  db.prepare("DELETE FROM zotero_annotation_ecartee WHERE origin_key = ?").run(cleAnnotation);
  return Number(avant.n) > 0;
}

/** L'ensemble des clés écartées. Chargé d'un coup : un import les consulte une fois par
 *  annotation, et une requête par annotation sur une grosse bibliothèque coûterait plus
 *  que la table entière. */
export function ecartees(db: DatabaseSync): Set<string> {
  return new Set(db.prepare("SELECT origin_key FROM zotero_annotation_ecartee")
    .all().map((l) => String((l as { origin_key: unknown }).origin_key)));
}

export function listerEcartees(db: DatabaseSync): Ecartee[] {
  return db.prepare(
    "SELECT origin_key, raison, ecartee_at FROM zotero_annotation_ecartee ORDER BY ecartee_at")
    .all().map((l) => {
      const r = l as Record<string, unknown>;
      return {
        origin_key: String(r.origin_key),
        raison: r.raison === null ? null : String(r.raison),
        ecartee_at: String(r.ecartee_at),
      };
    });
}
