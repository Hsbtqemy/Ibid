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

import { sqlMarques, trierMarques, type Marque } from "../modele/mise-en-forme.ts";
import type { DatabaseSync } from "node:sqlite";
import { plier, REGLE_VERSION } from "../typo/regles.ts";
import { abreger } from "../modele/oeuvres.ts";

export type Doublon = {
  version: string;
  passage: string;
  texte: string;
  langue: string;
  adresse: string | null;
  source: string | null;
  oeuvre: string | null;
  marques: Marque[];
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
           e.label AS source, w.title AS oeuvre, w.abbreviation AS abreviation, ${sqlMarques("v.id")} AS marques,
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
    marques: trierMarques(String(l.text_raw), l.marques).posees,
    langue: String(l.language), adresse: abreger(nul(l.adresse), nul(l.abreviation)), source: nul(l.source), oeuvre: nul(l.oeuvre),
    origine: String(l.origin), creeeLe: String(l.created_at),
    raison: String(l.fold_key).includes(debut) ? "mêmes premiers mots" : "texte contenu dans l'autre",
  }));
}

// ─── les tags qui se ressemblent (§14) ────────────────────────────────────────

export type PaireDeTags = {
  a: { id: string; label: string; citations: number };
  b: { id: string; label: string; citations: number };
  raison: "à l'accent ou à la casse près" | "l'un contient l'autre";
};

/** Les paires de tags qui se ressemblent, APPROCHANT comme les doublons de la saisie :
 *  c'est une question posée — « est-ce le même tag ? » —, pas un résultat. Deux règles,
 *  sur la forme pliée (accents, casse, ponctuation) : la même forme, ou l'une contenue
 *  dans l'autre mot pour mot (« caverne » et « allégorie de la caverne », pas « art » et
 *  « partage »). Les paires déclarées distinctes ne reviennent pas. Le plus porté de la
 *  paire vient en premier : c'est lui qu'on garde d'ordinaire. */
export function tagsQuiSeRessemblent(db: DatabaseSync): PaireDeTags[] {
  const tags = (db.prepare(`SELECT c.id, c.label,
                                   (SELECT count(*) FROM passage_concept pc WHERE pc.concept_id = c.id) AS n
                              FROM concept c ORDER BY c.id`).all() as Array<{ id: string; label: string; n: number }>)
    .map((t) => ({ id: String(t.id), label: String(t.label), citations: Number(t.n), pli: plier(String(t.label)) }));
  const ecartees = new Set((db.prepare("SELECT a_id, b_id FROM concept_distinct").all() as Array<{ a_id: string; b_id: string }>)
    .map((r) => `${r.a_id} ${r.b_id}`));
  const paires: PaireDeTags[] = [];
  for (let i = 0; i < tags.length; i++)
    for (let j = i + 1; j < tags.length; j++) {
      const x = tags[i]!, y = tags[j]!;
      if (ecartees.has(`${x.id} ${y.id}`) || !x.pli || !y.pli) continue;
      let raison: PaireDeTags["raison"] | null = null;
      if (x.pli === y.pli) raison = "à l'accent ou à la casse près";
      else {
        const [court, long] = x.pli.length < y.pli.length ? [x.pli, y.pli] : [y.pli, x.pli];
        if (court.length >= 3 && ` ${long} `.includes(` ${court} `)) raison = "l'un contient l'autre";
      }
      if (!raison) continue;
      const [a, b] = x.citations >= y.citations ? [x, y] : [y, x];
      paires.push({
        a: { id: a.id, label: a.label, citations: a.citations },
        b: { id: b.id, label: b.label, citations: b.citations },
        raison,
      });
    }
  return paires.sort((p, q) => (q.a.citations + q.b.citations) - (p.a.citations + p.b.citations));
}
