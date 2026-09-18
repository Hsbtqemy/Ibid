// ZOT-1 — rapatrier une source.
//
// Invariant 4 : Zotero fait foi pour les métadonnées bibliographiques, nous n'en
// tenons qu'un cache daté, en lecture seule, jamais réécrit vers lui. Ce module
// remplit ce cache et crée l'édition qui s'y adosse — rien de plus.
//
// Ce qu'il ne fait PAS, et volontairement : fusionner deux éditions qui désignent la
// même œuvre. Un item Zotero donne une édition et une œuvre ; rapprocher deux œuvres
// est le même geste humain que rapprocher deux passages, et il attend le même moment.

import type { DatabaseSync } from "node:sqlite";
import { ulid } from "../modele/id.ts";
import type { ClientZotero } from "./client.ts";

export type Source = { edition: string; work: string; label: string };

/** Le libellé qu'on affiche quand Zotero ne répond pas et que rien d'autre n'est là. */
export function libelle(d: Record<string, unknown>): string {
  const titre = typeof d.title === "string" && d.title ? d.title : "(sans titre)";
  const lieu = [d.publisher, d.date].filter((x) => typeof x === "string" && x).join(", ");
  return lieu ? `${titre} (${lieu})` : titre;
}

/** Crée l'édition et son cache, ou les met à jour. Idempotent : le même item Zotero
 *  rapatrié deux fois ne produit pas deux éditions. */
export function rapatrier(
  db: DatabaseSync, bibliotheque: string, source: "local" | "web", item: unknown,
): Source {
  const brut = item as { key?: string; version?: number; data?: Record<string, unknown> };
  const cle = brut.key ?? String(brut.data?.key ?? "");
  if (!cle) throw new Error("item Zotero sans clé");
  const d = brut.data ?? {};
  const etiquette = libelle(d);

  db.prepare(`
    INSERT INTO zotero_item_cache
      (zotero_library_id, zotero_item_key, zotero_item_version, fields_json, fetched_at)
    VALUES (?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    ON CONFLICT (zotero_library_id, zotero_item_key) DO UPDATE
       SET zotero_item_version = excluded.zotero_item_version,
           fields_json = excluded.fields_json,
           fetched_at = excluded.fetched_at,
           -- Un item revenu n'est plus disparu.
           disappeared_at = NULL`)
    .run(bibliotheque, cle, Number(brut.version ?? d.version ?? 0), JSON.stringify(d));

  const existante = db.prepare(
    "SELECT id, work_id FROM edition WHERE zotero_library_id = ? AND zotero_item_key = ?")
    .get(bibliotheque, cle) as { id?: string; work_id?: string } | undefined;
  if (existante?.id) {
    db.prepare("UPDATE edition SET label = ? WHERE id = ?").run(etiquette, existante.id);
    return { edition: existante.id, work: String(existante.work_id), label: etiquette };
  }

  const work = ulid(), edition = ulid();
  const titre = typeof d.title === "string" && d.title ? d.title : etiquette;
  db.prepare("INSERT INTO work (id, title, sort_title) VALUES (?,?,?)").run(work, titre, titre);
  db.prepare(`INSERT INTO edition (id, work_id, label, zotero_library_id, zotero_item_key)
              VALUES (?,?,?,?,?)`).run(edition, work, etiquette, bibliotheque, cle);
  return { edition, work, label: etiquette };
}

/** Va chercher un item précis chez Zotero et le rapatrie. */
export async function rapatrierParCle(
  db: DatabaseSync, client: ClientZotero, bibliotheque: string, cleItem: string,
): Promise<Source> {
  const item = await client.item(cleItem);
  return rapatrier(db, bibliotheque, await client.source(), item);
}
