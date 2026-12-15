// IHM-1 — ce qu'une ligne de la Bibliothèque montre d'un passage, au-delà de son texte.
//
// La table de la Bibliothèque a des colonnes : les langues du passage, ses tags, son
// œuvre et son auteur, et la traduction sous l'original. Rien de cela n'est un critère de
// recherche — c'est de la lecture, pour une page de résultats déjà découpée. D'où un
// module à part, qui ne touche ni au compte ni à l'ordre : il ne peut donc pas les
// fausser.
//
// Une requête par colonne pour toute la page, jamais une par ligne et par colonne.

import type { DatabaseSync } from "node:sqlite";
import { trier } from "../typo/collation.ts";

export type Apercu = {
  oeuvre: string | null;
  auteurs: string[];
  /** Les langues de toutes les versions du passage, la base d'abord. */
  langues: string[];
  /** Les libellés des tags du passage, rangés. */
  tags: string[];
  /** La première version qui n'est pas le texte de base — la traduction qu'on montre
   *  sous l'original. `null` pour un passage qui n'en a pas. */
  traduction: { version: string; texte: string; langue: string } | null;
};

const vide = (): Apercu => ({ oeuvre: null, auteurs: [], langues: [], tags: [], traduction: null });

export function apercus(db: DatabaseSync, passages: readonly string[], langue = "fr"): Map<string, Apercu> {
  const r = new Map<string, Apercu>(passages.map((p) => [p, vide()]));
  if (!passages.length) return r;
  const marques = passages.map(() => "?").join(",");
  const ids = passages as string[];

  for (const l of db.prepare(
    `SELECT p.id AS passage, w.title AS titre FROM passage p JOIN work w ON w.id = p.work_id
      WHERE p.id IN (${marques})`).all(...ids) as Array<{ passage: string; titre: string }>)
    r.get(String(l.passage))!.oeuvre = String(l.titre);

  for (const l of db.prepare(
    `SELECT p.id AS passage, pe.name AS nom FROM passage p
       JOIN work_creator wc ON wc.work_id = p.work_id AND wc.role = 'author'
       JOIN person pe ON pe.id = wc.person_id
      WHERE p.id IN (${marques}) ORDER BY wc.rank`).all(...ids) as Array<{ passage: string; nom: string }>)
    r.get(String(l.passage))!.auteurs.push(String(l.nom));

  for (const l of db.prepare(
    `SELECT passage_id AS passage, id, language, text_raw, is_base FROM text_version
      WHERE passage_id IN (${marques}) ORDER BY is_base DESC, created_at, id`)
    .all(...ids) as Array<Record<string, unknown>>) {
    const a = r.get(String(l.passage))!;
    const langue = String(l.language);
    if (!a.langues.includes(langue)) a.langues.push(langue);
    if (Number(l.is_base) !== 1 && !a.traduction)
      a.traduction = { version: String(l.id), texte: String(l.text_raw), langue };
  }

  // Rangés sur leur forme à trier, comme partout où les tags se listent.
  const tags = new Map<string, Array<{ label: string; tri: string }>>();
  for (const l of db.prepare(
    `SELECT pc.passage_id AS passage, c.label, c.sort_label FROM passage_concept pc
       JOIN concept c ON c.id = pc.concept_id
      WHERE pc.passage_id IN (${marques})`).all(...ids) as Array<Record<string, unknown>>) {
    const p = String(l.passage);
    tags.set(p, [...(tags.get(p) ?? []), { label: String(l.label), tri: String(l.sort_label) }]);
  }
  for (const [p, liste] of tags) r.get(p)!.tags = trier(liste, langue, (x) => x.tri).map((x) => x.label);

  return r;
}
