// ZOT-2 — tenir le registre des annotations qu'on refuse d'importer.
//
// Le pendant nécessaire de la suppression d'une citation importée : sans lui, l'import
// suivant la recrée et défait la décision sans le dire.
//
// Rien n'est jamais écrit dans Zotero. L'annotation y reste entière ; c'est notre
// lecture d'elle qui change.
//
// La décision porte sur (BIBLIOTHÈQUE, clé), et pas sur la clé seule. Une clé Zotero
// n'est unique que dans sa bibliothèque : écarter une annotation d'une bibliothèque
// écartait la même clé partout, donc une autre annotation, chez quelqu'un d'autre. Le
// défaut se manifestait au pire moment — en réparant un numéro fautif avec
// `oublier --avec-citations`, on écartait du même geste les annotations de la BONNE
// bibliothèque, et l'import suivant cessait de rafraîchir des citations valables.

import type { DatabaseSync } from "node:sqlite";

export type Ecartee = {
  origin_scope: string; origin_key: string; raison: string | null; ecartee_at: string;
};

/** Idempotent : écarter deux fois ne double pas la ligne et garde la première raison,
 *  qui est celle qu'on a prise la peine d'écrire. */
export function ecarter(
  db: DatabaseSync, bibliotheque: string, cleAnnotation: string, raison?: string,
): void {
  db.prepare(`INSERT INTO zotero_annotation_ecartee (origin_scope, origin_key, raison)
              VALUES (?, ?, ?)
              ON CONFLICT (origin_scope, origin_key) DO NOTHING`)
    .run(bibliotheque, cleAnnotation, raison ?? null);
}

/** Rend `true` si la ligne existait : reprendre ce qui n'avait pas été écarté n'est pas
 *  une erreur, mais l'appelant doit pouvoir le dire plutôt que d'annoncer un effet. */
/** Reprendre porte sur la CLÉ, toutes bibliothèques confondues, et c'est délibéré :
 *  celui qui tape « reprends A1 » désigne une annotation qu'il a sous les yeux, pas un
 *  couple. Les décisions d'avant la migration 014 n'ont d'ailleurs pas de bibliothèque à
 *  nommer. */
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
export function ecartees(db: DatabaseSync, bibliotheque: string): Set<string> {
  // La portée vide est acceptée : ce sont les décisions d'avant la migration 014, prises
  // quand une seule bibliothèque était connue. Les perdre reviendrait à réimporter ce
  // qu'on avait refusé, ce qui est exactement ce que ce registre existe pour empêcher.
  return new Set(db.prepare(
    "SELECT origin_key FROM zotero_annotation_ecartee WHERE origin_scope IN (?, '')")
    .all(bibliotheque).map((l) => String((l as { origin_key: unknown }).origin_key)));
}

export function listerEcartees(db: DatabaseSync): Ecartee[] {
  return db.prepare(
    `SELECT origin_scope, origin_key, raison, ecartee_at FROM zotero_annotation_ecartee
      ORDER BY ecartee_at`)
    .all().map((l) => {
      const r = l as Record<string, unknown>;
      return {
        origin_scope: String(r.origin_scope),
        origin_key: String(r.origin_key),
        raison: r.raison === null ? null : String(r.raison),
        ecartee_at: String(r.ecartee_at),
      };
    });
}
