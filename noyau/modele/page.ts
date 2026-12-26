// MOD — l'ordre des pages dans un livre.
//
// Un locator est du TEXTE : « 9 » viendrait après « 12 ». L'usage de base est pourtant un
// livre cité à la page, et ses citations se lisent dans l'ordre du livre. Cette clé ne
// s'écrit nulle part : elle se calcule à la requête, et ne vaut qu'À L'INTÉRIEUR d'une
// édition — la page 12 de deux tirages n'est pas le même endroit (invariant 3).

import type { DatabaseSync } from "node:sqlite";

const VALEURS: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
const romain = (t: string): number =>
  [...t.toLowerCase()].reduce((n, c, i, tous) => {
    const v = VALEURS[c]!, suivant = VALEURS[tous[i + 1] ?? ""] ?? 0;
    return n + (v < suivant ? -v : v);
  }, 0);
const rang = (n: number | string, taille: number) => String(n).padStart(taille, "0");

/** « xiv » (une préface) avant « 1 », « 9 » avant « 12 », « II, 45 » au tome II. `null`
 *  pour ce qui n'a pas d'ordre lisible — une position EPUB, un mot. */
export function cleDePage(locator: string | null, type: string | null): string | null {
  if (!locator || (type !== "page" && type !== "kindle_location")) return null;
  const t = locator.trim();
  const tome = /^([ivxlcdm]+)\s*[,.:]\s*(\d+)(.*)$/i.exec(t);
  if (tome) return `${rang(romain(tome[1]!), 4)}.1.${rang(tome[2]!, 8)}${tome[3]}`;
  const page = /^(\d+)(.*)$/.exec(t);
  if (page) return `0000.1.${rang(page[1]!, 8)}${page[2]}`;
  const preface = /^([ivxlcdm]+)(?![\p{L}])/iu.exec(t);
  return preface ? `0000.0.${rang(romain(preface[1]!), 8)}` : null;
}

const AVEC_PAGE = new WeakSet<DatabaseSync>();
/** `ibid_page(locator, locator_kind)` dans une requête : la page se découpe en SQL, donc
 *  l'ordre doit y vivre aussi. Enregistrée une fois par connexion. */
export function fonctionPage(db: DatabaseSync): void {
  if (AVEC_PAGE.has(db)) return;
  db.function("ibid_page", { deterministic: true },
    (l, t) => cleDePage(typeof l === "string" ? l : null, typeof t === "string" ? t : null));
  AVEC_PAGE.add(db);
}
