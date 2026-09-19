// ZOT-2 — la note de lecture d'une citation importée.
//
// Le commentaire que le lecteur a posé sur son annotation. Il était calculé par
// l'interprétation, compté par l'import, et écrit nulle part — la moitié d'une case était
// fausse depuis le début.
//
// Il vit dans `zotero_annotation`, avec la forme, la couleur et la position : c'est une
// observation sur la façon dont quelqu'un a lu, et cette table dit exactement qu'elle
// garde ça sans prétendre que c'est à nous. La migration 012 explique pourquoi ni
// `passage.note` ni `passage_use.claim` ne convenaient.
//
// Deux choses qu'il ne fait jamais, et qui sont la même :
//
//   · il n'entre pas dans `text_raw` — ce sont les mots du LECTEUR, et les mettre dans
//     la bouche du texte cité est ce que l'invariant 1 interdit dans son esprit ;
//   · il ne part pas dans un rendu. Ce qu'on colle dans un chapitre est la citation et
//     sa référence, pas ce qu'on avait griffonné en marge.
//
// Il s'affiche À CÔTÉ, et il est souvent le début d'un `claim` — que MOD-2 sait
// accueillir, par un geste délibéré et jamais par promotion automatique.

import type { DatabaseSync } from "node:sqlite";

export function noteDeLecture(db: DatabaseSync, version: string): string | null {
  const l = db.prepare("SELECT commentaire FROM zotero_annotation WHERE version_id = ?")
    .get(version) as { commentaire?: string | null } | undefined;
  return l?.commentaire ? String(l.commentaire) : null;
}

/** Les notes de plusieurs citations d'un coup — une requête, pas une par ligne. */
export function notesDeLecture(
  db: DatabaseSync, versions: readonly string[],
): Map<string, string> {
  if (!versions.length) return new Map();
  const lignes = db.prepare(
    `SELECT version_id AS v, commentaire AS c FROM zotero_annotation
      WHERE commentaire IS NOT NULL AND version_id IN (${versions.map(() => "?").join(", ")})`)
    .all(...versions as never[]) as Array<{ v: string; c: string }>;
  return new Map(lignes.map((l) => [String(l.v), String(l.c)]));
}
