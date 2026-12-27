// MOD-1 — la mise en forme d'une citation, à côté de son texte (migration 037).
//
// Quatre genres, et leur différence est toute l'affaire : `italic` et `bold` sont à
// l'auteur ; `emphasis_added` est l'italique de celui qui cite, et la référence doit le
// dire ; `highlight` est un repère de lecture, qui ne quitte pas Ibid.
//
// Tout se compte en POINTS DE CODE sur `text_raw`, fin exclue — comme les masques des
// cartes, et pour la même raison.

import type { DatabaseSync } from "node:sqlite";
import { commencer } from "./transaction.ts";
import { Refusable } from "../refus.ts";

export const GENRES_DE_MARQUE = ["italic", "bold", "emphasis_added", "highlight"] as const;
export type GenreDeMarque = (typeof GENRES_DE_MARQUE)[number];
export type Marque = { kind: GenreDeMarque; debut: number; fin: number };

export class MarqueInvalide extends Refusable {}

/** Refuse une marque impossible ; range les autres, et joint celles qui se touchent. Deux
 *  italiques bord à bord n'en font qu'un : sinon la même mise en forme s'écrirait de deux
 *  façons, et « a-t-elle changé ? » n'aurait pas de réponse. */
export function normaliserMarques(texte: string, marques: readonly Marque[]): Marque[] {
  const n = [...texte].length;
  for (const m of marques) {
    if (!GENRES_DE_MARQUE.includes(m.kind))
      throw new MarqueInvalide(`mise en forme inconnue : « ${String(m.kind)} » (${GENRES_DE_MARQUE.join(", ")})`);
    if (!Number.isInteger(m.debut) || !Number.isInteger(m.fin) || m.debut < 0 || m.fin <= m.debut || m.fin > n)
      throw new MarqueInvalide(`mise en forme hors du texte : [${m.debut}, ${m.fin}[ sur ${n} caractères`);
  }
  return GENRES_DE_MARQUE.flatMap((kind) => {
    const jointes: Marque[] = [];
    for (const m of marques.filter((x) => x.kind === kind).sort((a, b) => a.debut - b.debut)) {
      const d = jointes.at(-1);
      if (d && m.debut <= d.fin) d.fin = Math.max(d.fin, m.fin);
      else jointes.push({ kind, debut: m.debut, fin: m.fin });
    }
    return jointes;
  });
}

/** Le texte sans ses blancs de bord, et les marques recalées dessus. Les portes d'écriture
 *  rognent le texte ; sans ça, un saut de ligne en tête décalerait tout l'italique. */
export function rogner(texte: string, marques: readonly Marque[]): { texte: string; marques: Marque[] } {
  const rogne = texte.trim();
  const avant = [...texte.slice(0, texte.length - texte.trimStart().length)].length;
  const n = [...rogne].length;
  return {
    texte: rogne,
    marques: marques
      .map((m) => ({ ...m, debut: Math.max(0, m.debut - avant), fin: Math.min(n, m.fin - avant) }))
      .filter((m) => m.fin > m.debut),
  };
}

/** Une ligne de `text_format`, telle que les lectures la passent. */
export type LigneDeMarque = { kind: string; debut: number; fin: number; mots: string };

/** La même liste en une colonne JSON, pour les requêtes qui lisent une citation entière.
 *  `v` est l'expression SQL de l'identifiant de version. */
export const sqlMarques = (v: string): string =>
  `(SELECT json_group_array(json_object('kind', tf.kind, 'debut', tf.char_start,
                                        'fin', tf.char_end, 'mots', tf.words))
      FROM text_format tf WHERE tf.version_id = ${v})`;

/** Ce qui vaut encore, et ce que le texte a laissé derrière lui en changeant. */
export function trierMarques(texte: string, json: unknown): { posees: Marque[]; perdues: LigneDeMarque[] } {
  const lignes = json ? JSON.parse(String(json)) as LigneDeMarque[] : [];
  if (!lignes.length) return { posees: [], perdues: [] };
  const points = [...texte];
  const enPlace = (l: LigneDeMarque) => points.slice(l.debut, l.fin).join("") === l.mots;
  const perdues = lignes.filter((l) => !enPlace(l)).sort((a, b) => a.debut - b.debut);
  return {
    posees: normaliserMarques(texte, lignes.filter(enPlace)
      .map((l) => ({ kind: l.kind as GenreDeMarque, debut: l.debut, fin: l.fin }))),
    perdues,
  };
}

const lue = (db: DatabaseSync, version: string) =>
  db.prepare(`SELECT text_raw AS texte, ${sqlMarques("v.id")} AS marques FROM text_version v WHERE v.id = ?`)
    .get(version) as { texte: string; marques: string } | undefined;

export function marquesDe(db: DatabaseSync, version: string): { posees: Marque[]; perdues: LigneDeMarque[] } {
  const l = lue(db, version);
  if (!l) throw new MarqueInvalide(`aucune citation ne porte l'identifiant ${version}`);
  return trierMarques(l.texte, l.marques);
}

/** Remplace TOUTE la mise en forme d'une version, celle qui ne valait plus comprise. Rend
 *  vrai si quelque chose a changé. Les bornes valent sur le texte enregistré : poser après
 *  la correction, jamais avant. */
export function poserMarques(db: DatabaseSync, version: string, marques: readonly Marque[]): boolean {
  const l = lue(db, version);
  if (!l) throw new MarqueInvalide(`aucune citation ne porte l'identifiant ${version}`);
  const voulues = normaliserMarques(l.texte, marques);
  const avant = trierMarques(l.texte, l.marques);
  if (!avant.perdues.length && JSON.stringify(avant.posees) === JSON.stringify(voulues)) return false;
  const points = [...l.texte];
  const t = commencer(db);
  try {
    db.prepare("DELETE FROM text_format WHERE version_id = ?").run(version);
    const poser = db.prepare(
      "INSERT INTO text_format (version_id, kind, char_start, char_end, words) VALUES (?,?,?,?,?)");
    for (const m of voulues) poser.run(version, m.kind, m.debut, m.fin, points.slice(m.debut, m.fin).join(""));
    t.valider();
  } catch (e) { t.annuler(); throw e; }
  return true;
}

/** Les marques d'un texte, reportées sur le MÊME texte réparé ou aux lignes jointes.
 *
 *  Pour ces gestes-là seulement, qu'on fait à l'écran et qu'on relit aussitôt : les deux
 *  textes ne diffèrent que d'un blanc, d'un tiret ou d'une ligature. On avance de concert,
 *  et à chaque écart on cherche le plus petit saut après lequel les deux se retrouvent. */
export function reporter(avant: string, apres: string, marques: readonly Marque[]): Marque[] {
  const a = [...avant], b = [...apres];
  const vers = new Map<number, number>();
  const pareil = (i: number, j: number) => {
    for (let k = 0; k < 4; k++) {
      if (i + k >= a.length && j + k >= b.length) return true;
      if (a[i + k] !== b[j + k]) return false;
    }
    return true;
  };
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { vers.set(i++, j++); continue; }
    let saut: [number, number] | null = null;
    for (let d = 1; d <= 40 && !saut; d++)
      for (let x = 0; x <= d && !saut; x++) if (pareil(i + x, j + d - x)) saut = [x, d - x];
    if (!saut) break;
    i += saut[0]; j += saut[1];
  }
  return normaliserMarques(apres, marques.flatMap((m) => {
    let debut: number | undefined, fin: number | undefined;
    for (let k = m.debut; k < m.fin; k++) {
      const v = vers.get(k);
      if (v !== undefined) { debut ??= v; fin = v + 1; }
    }
    return debut === undefined ? [] : [{ kind: m.kind, debut, fin: fin! }];
  }));
}
