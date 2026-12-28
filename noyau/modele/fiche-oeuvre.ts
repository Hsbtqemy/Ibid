// IHM-1 / MOD — la page d'une œuvre (spécification des écrans, §15).
//
// « Lire toutes ses citations d'une œuvre dans l'ordre du texte. » Ce module rend ce que
// la page montre au-dessus de la table : les comptes, la frise, les groupes par livre,
// les livres d'où viennent les citations, les travaux où elles sont citées. La table
// elle-même vient de `chercher`, dans l'ordre du texte — une seule façon de lister.
//
// LE GROUPE PAR LIVRE se décide ainsi, et l'ordre compte :
//   1. si l'œuvre a un DÉCOUPAGE dans le système de l'adresse (migration 029), chaque
//      citation tombe dans la division qui contient sa clé de tri — une comparaison de
//      chaînes, parce que les clés s'ordonnent comme le texte (invariant 6) ;
//   2. sinon, pour un système hiérarchique (« livre et vers »), le premier rang de
//      l'adresse fait le groupe ;
//   3. sinon, toutes les citations placées forment un seul groupe, dans l'ordre du texte.
//   4. ce qui n'a pas d'adresse se groupe par ÉDITION, dans l'ordre des pages : c'est le
//      cas courant, un livre cité à la page.
// Ce qui n'a ni adresse ni page dans un livre forme un groupe à part, et la page le dit en
// ambre : ces citations ne s'ordonnent pas.

import type { DatabaseSync } from "node:sqlite";
import { ulid } from "./id.ts";
import { comparateur } from "../typo/collation.ts";
import { cleDePage } from "./page.ts";
import { annoncerLocator } from "../rendu/formes.ts";
import { encoderIntervalle, type Composante } from "./locus.ts";
import { SystemeInconnu } from "./saisie.ts";
import { commencer } from "./transaction.ts";
import { Refusable } from "../refus.ts";

export class OeuvreInconnue extends Refusable {}
export class DivisionInconnue extends Refusable {}

export type Division = { id: string; systeme: string; libelle: string; debut: string; fin: string };

export type Groupe = {
  /** La division, le premier rang, l'édition, ou rien pour le groupe unique. */
  libelle: string | null;
  division: string | null;
  /** Les adresses, ou les pages, de la première et de la dernière citation du groupe. */
  premiere: string | null;
  derniere: string | null;
  passages: string[];
};

export type FicheDOeuvre = {
  id: string;
  titre: string;
  auteurs: string[];
  abreviation: string | null;
  autresNoms: string[];
  /** Le système dans lequel l'œuvre se découpe : déclaré, ou à défaut le plus employé. */
  systeme: { id: string; libelle: string } | null;
  divisions: Division[];
  citations: number;
  /** Celles qui ont une place : une adresse, ou une page dans un livre. */
  placees: number;
  /** Groupes dans l'ordre du texte ; les passages de chacun aussi. */
  groupes: Groupe[];
  sansAdresse: string[];
  /** La frise : positions entre 0 et 1, calculées sur la clé de tri. */
  frise: {
    debut: string; fin: string;
    marques: Array<{ passage: string; position: number }>;
    divisions: Array<{ libelle: string; de: number; a: number }>;
  } | null;
  livres: Array<{ id: string; libelle: string; zotero: boolean; citations: number }>;
  travaux: Array<{ id: string; libelle: string; citations: number }>;
};

const existe = (db: DatabaseSync, id: string) => {
  const l = db.prepare("SELECT title, abbreviation, default_system_id FROM work WHERE id = ?").get(id) as
    { title: string; abbreviation: string | null; default_system_id: string | null } | undefined;
  if (!l) throw new OeuvreInconnue(`aucune œuvre ne porte l'identifiant ${id}`);
  return l;
};

/** Une valeur numérique approchée d'une clé de tri, pour PLACER un trait sur la frise.
 *  Jamais pour ordonner : l'ordre, c'est la chaîne. Le premier rang compte entier, le
 *  second en fraction — « 514 a » tombe avant « 514 e », et 514 avant 515. */
export function valeurDeCle(cle: string): number {
  const [premier, second] = cle.replace(/~$/, "").split(".");
  const n = Number(premier);
  if (!Number.isFinite(n)) return 0;
  if (!second) return n;
  if (/^\d+$/.test(second)) return n + Math.min(Number(second), 999) / 1000;
  const lettre = second.toLowerCase().charCodeAt(0) - 97;
  return n + Math.max(0, Math.min(lettre, 25)) / 26;
}

export function ficheDOeuvre(db: DatabaseSync, oeuvre: string): FicheDOeuvre {
  const w = existe(db, oeuvre);
  const auteurs = (db.prepare(`SELECT pe.name AS n FROM work_creator wc JOIN person pe ON pe.id = wc.person_id
                                WHERE wc.work_id = ? AND wc.role = 'author' ORDER BY wc.rank`).all(oeuvre) as
    Array<{ n: string }>).map((x) => String(x.n));
  const autresNoms = (db.prepare("SELECT name FROM work_alias WHERE work_id = ? ORDER BY created_at, name").all(oeuvre) as
    Array<{ name: string }>).map((x) => String(x.name));

  // Chaque passage et son adresse préférée.
  const lignes = db.prepare(`
    SELECT p.id AS passage, l.system_id AS systeme, l.form AS forme, l.label AS libelle, l.sort_start AS cle
      FROM passage p
      LEFT JOIN locus l ON l.passage_id = p.id AND l.is_preferred = 1
     WHERE p.work_id = ?
     ORDER BY l.sort_start IS NULL, l.sort_start, p.created_at`).all(oeuvre) as
    Array<{ passage: string; systeme: string | null; forme: string | null; libelle: string | null; cle: string | null }>;

  // Le système : celui qu'on a déclaré, sinon le plus employé par les adresses.
  const compte = new Map<string, number>();
  for (const l of lignes) if (l.systeme && l.cle) compte.set(l.systeme, (compte.get(l.systeme) ?? 0) + 1);
  const systemeId = w.default_system_id ?? [...compte].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const systeme = systemeId
    ? { id: systemeId, libelle: String((db.prepare("SELECT label FROM locus_system WHERE id = ?").get(systemeId) as { label: string }).label) }
    : null;
  const forme = systemeId
    ? String((db.prepare("SELECT form FROM locus_system WHERE id = ?").get(systemeId) as { form: string }).form) : null;

  const divisions = systemeId ? (db.prepare(`SELECT id, system_id, label, sort_start, sort_end FROM work_division
                                              WHERE work_id = ? AND system_id = ? ORDER BY sort_start`).all(oeuvre, systemeId) as
    Array<{ id: string; system_id: string; label: string; sort_start: string; sort_end: string }>)
    .map((d) => ({ id: String(d.id), systeme: String(d.system_id), libelle: String(d.label), debut: String(d.sort_start), fin: String(d.sort_end) }))
    : [];

  const placees = lignes.filter((l) => l.cle !== null && l.systeme === systemeId);
  // Une adresse dans un AUTRE système que celui de l'œuvre est placée, mais pas sur cette
  // frise : elle va dans son propre groupe, après, plutôt que d'être mêlée aux autres.
  const ailleurs = lignes.filter((l) => l.cle !== null && l.systeme !== systemeId);
  // Le livre et la page, de la même version (invariant 3), le texte de base d'abord.
  const pages = new Map((db.prepare(`
    SELECT v.passage_id AS passage, e.id AS edition, e.label AS livre, v.locator, v.locator_kind AS type,
           v.reading_locator AS lecture, v.reading_locator_kind AS type_lecture
      FROM text_version v JOIN passage p ON p.id = v.passage_id JOIN edition e ON e.id = v.edition_id
     WHERE p.work_id = ? AND v.locator IS NOT NULL
     ORDER BY v.is_base, v.id DESC`).all(oeuvre) as
    Array<{ passage: string; edition: string; livre: string; locator: string; type: string | null; lecture: string | null; type_lecture: string | null }>)
    .map((x) => [x.passage, { ...x, cle: cleDePage(x.lecture, x.type_lecture) ?? cleDePage(x.locator, x.type) }]));
  const comparer = comparateur("fr");
  const nues = lignes.filter((l) => l.cle === null);
  const sansAdresse = nues.filter((l) => !pages.has(l.passage)).map((l) => l.passage);
  const parPage = nues.flatMap((l) => pages.get(l.passage) ?? []).sort((a, b) =>
    comparer(a.livre, b.livre) || (a.edition < b.edition ? -1 : a.edition > b.edition ? 1 : 0) ||
    (a.cle === b.cle ? 0 : a.cle === null ? 1 : b.cle === null ? -1 : a.cle < b.cle ? -1 : 1));

  const groupes: Groupe[] = [];
  const pousser = (libelle: string | null, division: string | null, l: (typeof lignes)[number]) => {
    let g = groupes.find((x) => x.libelle === libelle && x.division === division);
    if (!g) { g = { libelle, division, premiere: null, derniere: null, passages: [] }; groupes.push(g); }
    g.passages.push(l.passage);
    g.premiere ??= l.libelle;
    g.derniere = l.libelle;
  };
  for (const l of placees) {
    const d = divisions.find((x) => l.cle! >= x.debut && l.cle! <= x.fin);
    if (d) pousser(d.libelle, d.id, l);
    else if (divisions.length) pousser("hors du découpage", null, l);
    else if (forme === "hierarchical") pousser(l.cle!.split(".")[0]!.replace(/^0+(?=\d)/, ""), null, l);
    else pousser(null, null, l);
  }
  for (const l of ailleurs) pousser(`autre système : ${l.systeme}`, null, l);

  const parEdition = new Map<string, Groupe>();
  for (const x of parPage) {
    let g = parEdition.get(x.edition);
    if (!g) {
      g = { libelle: x.livre, division: null, premiere: null, derniere: null, passages: [] };
      parEdition.set(x.edition, g);
      groupes.push(g);
    }
    g.passages.push(x.passage);
    if (x.cle !== null) { g.derniere = annoncerLocator(x.locator, x.type); g.premiere ??= g.derniere; }
  }

  // La frise : bornes du découpage s'il y en a un, sinon des citations elles-mêmes.
  let frise: FicheDOeuvre["frise"] = null;
  const cles = [...placees.map((l) => l.cle!), ...divisions.flatMap((d) => [d.debut, d.fin])];
  if (cles.length) {
    const debut = cles.reduce((a, b) => (a < b ? a : b));
    const fin = cles.reduce((a, b) => (a > b ? a : b));
    const v0 = valeurDeCle(debut), v1 = valeurDeCle(fin);
    const etendue = v1 - v0 || 1;
    const pos = (c: string) => Math.max(0, Math.min(1, (valeurDeCle(c) - v0) / etendue));
    frise = {
      debut, fin,
      marques: placees.map((l) => ({ passage: l.passage, position: pos(l.cle!) })),
      divisions: divisions.map((d) => ({ libelle: d.libelle, de: pos(d.debut), a: pos(d.fin) })),
    };
  }

  const livres = (db.prepare(`
    SELECT e.id, e.label, e.zotero_item_key AS cle, count(DISTINCT v.passage_id) AS n
      FROM text_version v JOIN passage p ON p.id = v.passage_id JOIN edition e ON e.id = v.edition_id
     WHERE p.work_id = ? GROUP BY e.id ORDER BY n DESC, e.label`).all(oeuvre) as
    Array<{ id: string; label: string; cle: string | null; n: number }>)
    .map((e) => ({ id: String(e.id), libelle: String(e.label), zotero: e.cle !== null, citations: Number(e.n) }));

  const travaux = (db.prepare(`
    SELECT c.id, c.label, count(DISTINCT u.passage_id) AS n
      FROM passage_use u JOIN passage p ON p.id = u.passage_id JOIN collection c ON c.id = u.collection_id
     WHERE p.work_id = ? GROUP BY c.id ORDER BY c.label`).all(oeuvre) as Array<{ id: string; label: string; n: number }>)
    .map((t) => ({ id: String(t.id), libelle: String(t.label), citations: Number(t.n) }));

  return {
    id: oeuvre, titre: w.title, auteurs, abreviation: w.abbreviation, autresNoms, systeme, divisions,
    citations: lignes.length, placees: placees.length + ailleurs.length + parPage.length,
    groupes, sansAdresse, frise, livres, travaux,
  };
}

/** Ce qu'on modifie de l'œuvre depuis sa page. `autresNoms` remplace la liste entière. */
export function decrireOeuvre(
  db: DatabaseSync, oeuvre: string,
  o: { abreviation?: string | null; autresNoms?: readonly string[]; systeme?: string | null },
): void {
  existe(db, oeuvre);
  const t = commencer(db);
  try {
    if (o.abreviation !== undefined)
      db.prepare("UPDATE work SET abbreviation = ? WHERE id = ?").run(o.abreviation?.trim() || null, oeuvre);
    if (o.systeme !== undefined) {
      if (o.systeme && !db.prepare("SELECT 1 FROM locus_system WHERE id = ?").get(o.systeme))
        throw new SystemeInconnu(`système de référence inconnu : ${o.systeme}`);
      db.prepare("UPDATE work SET default_system_id = ? WHERE id = ?").run(o.systeme || null, oeuvre);
    }
    if (o.autresNoms !== undefined) {
      db.prepare("DELETE FROM work_alias WHERE work_id = ?").run(oeuvre);
      for (const n of new Set(o.autresNoms.map((x) => x.trim()).filter(Boolean)))
        db.prepare("INSERT INTO work_alias (work_id, name) VALUES (?, ?)").run(oeuvre, n);
    }
    t.valider();
  } catch (e) {
    t.annuler();
    throw e;
  }
}

/** Pose une division — « Livre VII, de 514 a à 541 b » — dans le système donné. Les
 *  bornes s'encodent comme toute adresse (invariant 6). */
export function diviser(
  db: DatabaseSync, oeuvre: string,
  d: { systeme: string; libelle: string; debut: readonly Composante[]; fin: readonly Composante[] },
): string {
  existe(db, oeuvre);
  if (!db.prepare("SELECT 1 FROM locus_system WHERE id = ?").get(d.systeme))
    throw new SystemeInconnu(`système de référence inconnu : ${d.systeme}`);
  if (!d.libelle.trim()) throw new DivisionInconnue("une division se nomme : « Livre VII »");
  const i = encoderIntervalle(d.debut, d.fin);
  const id = ulid();
  db.prepare(`INSERT INTO work_division (id, work_id, system_id, label, sort_start, sort_end)
              VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT (work_id, system_id, label) DO UPDATE
                SET sort_start = excluded.sort_start, sort_end = excluded.sort_end`)
    .run(id, oeuvre, d.systeme, d.libelle.trim(), i.sort_start, i.sort_end);
  return String((db.prepare("SELECT id FROM work_division WHERE work_id = ? AND system_id = ? AND label = ?")
    .get(oeuvre, d.systeme, d.libelle.trim()) as { id: string }).id);
}

export function retirerDivision(db: DatabaseSync, division: string): void {
  if (!Number(db.prepare("DELETE FROM work_division WHERE id = ?").run(division).changes))
    throw new DivisionInconnue(`aucune division ${division}`);
}
