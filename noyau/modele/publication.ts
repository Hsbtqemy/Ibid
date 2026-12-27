// MOD-4 — ce qu'on sait d'un livre nommé à la main : éditeur, lieu, date, et le reste.
//
// Un livre de Zotero a sa notice, que Zotero tient (invariant 4) : rien ici ne l'écrit. Un
// livre nommé à la main est à nous, et sans ces champs aucun style ne pouvait le citer.
//
// Deux sorties. `lignePublication` est la forme courte, « Paris, Gallimard, 1949 », pour la
// fiche et pour la référence sans style. `noticeDuLivre` est la forme CSL, que le moteur lit
// comme celle de Zotero : la note et la bibliographie suivent alors le style choisi.

import type { DatabaseSync } from "node:sqlite";
import { Refusable } from "../refus.ts";

// Leurs propres refus, et non ceux d'`editions.ts` : cette commande importe ce module, et
// un module qui s'importe lui-même par un détour ne finit jamais de se charger.
export class LivreInconnu extends Refusable {}
export class LivreDeZotero extends Refusable {}

/** Les champs, et leur colonne. L'ordre est celui où l'on lit une adresse bibliographique. */
const COLONNES = {
  lieu: "publisher_place", editeur: "publisher", date: "issued",
  collection: "series", volume: "volume", mention: "edition_statement", isbn: "isbn",
} as const;

export type ChampDuLivre = keyof typeof COLONNES;
export type Publication = Record<ChampDuLivre, string | null>;
export const CHAMPS_DU_LIVRE = Object.keys(COLONNES) as ChampDuLivre[];

export function publicationDe(db: DatabaseSync, edition: string): Publication {
  const l = db.prepare(`SELECT ${CHAMPS_DU_LIVRE.map((c) => `${COLONNES[c]} AS ${c}`).join(", ")}
                          FROM edition WHERE id = ?`).get(edition) as Publication | undefined;
  if (!l) throw new LivreInconnu(`aucune édition ${edition}`);
  return { ...l };
}

/** Écrit ce qu'on sait d'un livre à nous. Un champ absent ne bouge pas, un champ vide
 *  s'efface. Rend vrai si quelque chose a changé. */
export function decrireLeLivre(db: DatabaseSync, edition: string, p: Partial<Publication>): boolean {
  const avant = publicationDe(db, edition);
  const neufs = CHAMPS_DU_LIVRE.filter((c) => p[c] !== undefined)
    .map((c) => [c, p[c]?.trim() || null] as const).filter(([c, v]) => v !== avant[c]);
  if (!neufs.length) return false;
  const e = db.prepare("SELECT label, zotero_item_key AS cle FROM edition WHERE id = ?").get(edition) as
    { label: string; cle: string | null };
  if (e.cle !== null) throw new LivreDeZotero(
    `« ${e.label} » vient d'une notice Zotero, qui fait foi : son éditeur, son lieu et sa\n` +
    "date se corrigent dans Zotero, puis :  npm run importer -- --ecrire");
  db.prepare(`UPDATE edition SET ${neufs.map(([c]) => `${COLONNES[c]} = ?`).join(", ")},
                updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`)
    .run(...neufs.map(([, v]) => v), edition);
  return true;
}

/** « Paris, Gallimard, 1949 », l'ordre de l'usage français. `null` quand on n'en sait rien. */
export const lignePublication = (p: Pick<Publication, "lieu" | "editeur" | "date">): string | null =>
  [p.lieu, p.editeur, p.date].filter(Boolean).join(", ") || null;

/** La date, comme CSL la veut : une année, un intervalle, un jour — ou ce qu'on a écrit. */
function dateCsl(date: string): Record<string, unknown> {
  const jour = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(date);
  if (jour && Number(jour[2]) >= 1 && Number(jour[2]) <= 12)
    return { "date-parts": [jour.slice(1).filter(Boolean).map(Number)] };
  const annees = /^(\d{4})(?:\s*[-–/]\s*(\d{4}))?$/.exec(date);
  return annees
    ? { "date-parts": annees.slice(1).filter(Boolean).map((a) => [Number(a)]) }
    : { literal: date };
}

/** Un nom, comme CSL le veut. La virgule de la forme à trier dit où s'arrête le nom. */
function nomCsl(nom: string, tri: string): Record<string, string> {
  const [family, given, ...reste] = tri.split(",").map((x) => x.trim());
  return family && given && !reste.length ? { family, given } : { literal: nom };
}

/** La notice d'un livre nommé à la main, en CSL-JSON, ou `null` quand son nom est tout ce
 *  qu'on en a : « Les Belles Lettres, 1932 » est un libellé, pas un titre, et une
 *  bibliographie qui le donnerait pour un ouvrage mentirait. Un livre dont l'œuvre porte le
 *  même titre, lui, est bien nommé par ce titre. */
export function noticeDuLivre(db: DatabaseSync, edition: string): Record<string, unknown> | null {
  const e = db.prepare(`
    SELECT e.label, e.zotero_item_key AS cle, w.title AS oeuvre,
           COALESCE(e.work_id, (SELECT max(p.work_id) FROM text_version v JOIN passage p ON p.id = v.passage_id
                                 WHERE v.edition_id = e.id HAVING count(DISTINCT p.work_id) = 1)) AS auteurs_de
      FROM edition e LEFT JOIN work w ON w.id = e.work_id WHERE e.id = ?`).get(edition) as
    { label: string; cle: string | null; oeuvre: string | null; auteurs_de: string | null } | undefined;
  if (!e || e.cle !== null) return null;
  const p = publicationDe(db, edition);
  if (e.oeuvre !== e.label && !CHAMPS_DU_LIVRE.some((c) => p[c])) return null;

  const noms = (sql: string, de: string | null) => (db.prepare(sql).all(de) as Array<{ nom: string; tri: string }>)
    .map((x) => nomCsl(String(x.nom), String(x.tri)));
  const author = noms(`SELECT pe.name AS nom, pe.sort_name AS tri FROM work_creator wc
      JOIN person pe ON pe.id = wc.person_id WHERE wc.work_id = ? AND wc.role = 'author' ORDER BY wc.rank`, e.auteurs_de);
  // Le traducteur pend de la version ; CSL le veut sur le livre. Tous ceux du livre, une fois.
  const translator = noms(`SELECT pe.name AS nom, pe.sort_name AS tri FROM text_version v
      JOIN text_version_creator tc ON tc.version_id = v.id JOIN person pe ON pe.id = tc.person_id
     WHERE v.edition_id = ? AND v.role = 'translation' GROUP BY pe.id ORDER BY min(tc.rank), pe.sort_name`, edition);
  return {
    // Une identité à nous, et surtout pas une URI de Zotero : le champ Word sort sans `uris`.
    id: `ibid:${edition}`, type: "book", title: e.label,
    ...(author.length ? { author } : {}),
    ...(translator.length ? { translator } : {}),
    ...(p.lieu ? { "publisher-place": p.lieu } : {}),
    ...(p.editeur ? { publisher: p.editeur } : {}),
    ...(p.date ? { issued: dateCsl(p.date) } : {}),
    ...(p.collection ? { "collection-title": p.collection } : {}),
    ...(p.volume ? { volume: p.volume } : {}),
    ...(p.mention ? { edition: p.mention } : {}),
    ...(p.isbn ? { ISBN: p.isbn } : {}),
  };
}
