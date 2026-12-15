// RCH — le doublon probable, à la saisie.
//
// APPROCHANT, et ce module le dit dans son nom : l'invariant 7 veut qu'une découverte
// approchante ne se mêle jamais à une liste exhaustive. Ce qu'il rend n'est pas un
// résultat de recherche, n'entre dans aucun compte, et l'écran le montre à part, sous un
// filet pointillé, comme une question : « est-ce la même ? ».
//
// Le calcul se fait sur la clé de repli (`text_version_fold`) : deux copies du même
// passage, l'une collée d'un PDF et l'autre importée d'une liseuse, diffèrent par les
// espaces, la casse, les césures et la ponctuation — tout ce que le repli efface. Ce qui
// compte, ce sont les PREMIERS MOTS : on recopie rarement une citation entière deux fois,
// mais on la commence presque toujours au même endroit.

import type { DatabaseSync } from "node:sqlite";
import { plier, REGLE_VERSION } from "../typo/regles.ts";

export type Doublon = {
  version: string;
  passage: string;
  texte: string;
  langue: string;
  adresse: string | null;
  source: string | null;
  oeuvre: string | null;
  origine: string;
  creeeLe: string;
  raison: "mêmes premiers mots" | "texte contenu dans l'autre";
};

/** Combien de signes de la clé de repli suffisent pour parler de « mêmes premiers mots ».
 *  Moins, et « le » ou « et » rapprocheraient tout. */
export const PREMIERS_SIGNES = 24;

export function doublonsProbables(db: DatabaseSync, texte: string, limite = 3): Doublon[] {
  const cle = plier(texte);
  if (cle.length < PREMIERS_SIGNES) return [];
  const debut = cle.slice(0, Math.max(PREMIERS_SIGNES, Math.min(cle.length, 48)));
  const echappe = (s: string) => s.replace(/[\\%_]/g, "\\$&");
  const lignes = db.prepare(`
    SELECT v.id, v.passage_id, v.text_raw, v.language, v.origin, v.created_at, f.fold_key,
           e.label AS source, w.title AS oeuvre,
           (SELECT label FROM locus WHERE passage_id = v.passage_id ORDER BY is_preferred DESC LIMIT 1) AS adresse
      FROM text_version_fold f
      JOIN text_version v ON v.id = f.version_id
      JOIN passage p ON p.id = v.passage_id
 LEFT JOIN edition e ON e.id = v.edition_id
 LEFT JOIN work w ON w.id = p.work_id
     WHERE f.rule_version = ?
       AND (f.fold_key LIKE '%' || ? || '%' ESCAPE '\\'
            OR (length(f.fold_key) >= ? AND ? LIKE '%' || replace(replace(replace(f.fold_key, '\\', '\\\\'), '%', '\\%'), '_', '\\_') || '%' ESCAPE '\\'))
     ORDER BY v.created_at DESC
     LIMIT ?`).all(REGLE_VERSION, echappe(debut), PREMIERS_SIGNES, cle, limite) as Record<string, unknown>[];
  const nul = (v: unknown) => (v === null || v === undefined ? null : String(v));
  return lignes.map((l) => ({
    version: String(l.id), passage: String(l.passage_id), texte: String(l.text_raw),
    langue: String(l.language), adresse: nul(l.adresse), source: nul(l.source), oeuvre: nul(l.oeuvre),
    origine: String(l.origin), creeeLe: String(l.created_at),
    raison: String(l.fold_key).includes(debut) ? "mêmes premiers mots" : "texte contenu dans l'autre",
  }));
}
