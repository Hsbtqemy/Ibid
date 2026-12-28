// RCH-1 — les champs d'une ligne de la Bibliothèque, et leur tri.
//
// Demandé par Hugo le 26 décembre : « tout est un champ à mettre en forme : auteur, titre,
// citation, date, lieu, maison d'édition… des colonnes à afficher ou non, et qui permettent
// de trier ». Un champ est donc défini UNE fois : la même expression SQL donne la valeur
// affichée et la clé qui la range. Deux définitions rangeraient un jour la liste selon
// autre chose que ce qu'elle montre.
//
// Tout se lit sur la version qui a répondu — `v` dans les expressions —, donc l'éditeur, la
// date et la page d'une ligne sont ceux du même livre (invariant 3). Pour un livre de
// Zotero, ils viennent du cache, lu et jamais écrit (invariant 4).

import type { DatabaseSync } from "node:sqlite";
import { plier } from "../typo/regles.ts";
import { nomDeListe } from "../modele/oeuvres.ts";
import { annee } from "../zotero/cache.ts";

type Nom = { nom: string; tri: string };

/** Un champ du livre : le nôtre, ou celui de la notice. Un livre de Zotero n'a jamais de
 *  colonne à nous remplie, les deux ne se contredisent donc pas. */
const duLivre = (expression: string) =>
  `(SELECT nullif(trim(${expression}), '') FROM edition e
      LEFT JOIN zotero_item_cache z ON z.zotero_library_type = e.zotero_library_type
           AND z.zotero_library_id = e.zotero_library_id AND z.zotero_item_key = e.zotero_item_key
     WHERE e.id = v.edition_id)`;
const notice = (champ: string) => `json_extract(z.fields_json, '$.${champ}')`;
const OEUVRE = `coalesce((SELECT work_id FROM passage WHERE id = v.passage_id),
                         (SELECT work_id FROM edition WHERE id = v.edition_id))`;
const noms = (de: string) =>
  `(SELECT json_group_array(json_object('nom', name, 'tri', sort_name)) FROM (${de}))`;

const VALEURS = {
  auteur: `ibid_noms(${noms(`SELECT pe.name, pe.sort_name FROM work_creator wc JOIN person pe ON pe.id = wc.person_id
              WHERE wc.work_id = ${OEUVRE} AND wc.role = 'author' ORDER BY wc.rank`)},
            ${duLivre("z.fields_json")}, 'author')`,
  titre: `coalesce((SELECT title FROM work WHERE id = ${OEUVRE}), ${duLivre("e.label")})`,
  date: `ibid_annee(${duLivre(`coalesce(e.issued, ${notice("date")})`)})`,
  lieu: duLivre(`coalesce(e.publisher_place, ${notice("place")})`),
  editeur: duLivre(`coalesce(e.publisher, ${notice("publisher")})`),
  collection: duLivre(`coalesce(e.series, ${notice("series")})`),
  // Un article ou un chapitre n'est pas le livre : le titre de la revue ou du recueil.
  "paru-dans": duLivre(`coalesce(${notice("publicationTitle")}, ${notice("bookTitle")})`),
  // Ceux du passage, quelle que soit la version : la ligne montre l'original ET sa traduction.
  traducteur: `ibid_noms(${noms(`SELECT pe.name, pe.sort_name FROM text_version tv
              JOIN text_version_creator tc ON tc.version_id = tv.id AND tc.role = 'translator'
              JOIN person pe ON pe.id = tc.person_id
              WHERE tv.passage_id = v.passage_id GROUP BY pe.id ORDER BY min(tc.rank), pe.sort_name`)},
            ${duLivre("z.fields_json")}, 'translator')`,
  livre: duLivre("e.label"),
  ajout: "(SELECT created_at FROM passage WHERE id = v.passage_id)",
} as const;

export type Champ = keyof typeof VALEURS;
export type Champs = Record<Champ, string | null>;
const CHAMPS = Object.keys(VALEURS) as Champ[];

/** Les clés de tri. Une colonne qui n'est pas ici se range sur sa valeur repliée. */
const CLES: Record<string, string> = {
  ...Object.fromEntries(CHAMPS.map((c) => [c, `nullif(ibid_plier(${VALEURS[c]}), '')`])),
  auteur: `ibid_cle_noms(${VALEURS.auteur})`,
  traducteur: `ibid_cle_noms(${VALEURS.traducteur})`,
  titre: `nullif(ibid_plier(coalesce((SELECT sort_title FROM work WHERE id = ${OEUVRE}), ${VALEURS.livre})), '')`,
  date: `ibid_cle_date(${VALEURS.date})`,
  ajout: VALEURS.ajout,
  citation: `nullif(ibid_plier((SELECT text_raw FROM text_version
               WHERE passage_id = v.passage_id ORDER BY is_base DESC, created_at, id LIMIT 1)), '')`,
  langues: `(SELECT language FROM text_version
               WHERE passage_id = v.passage_id ORDER BY is_base DESC, created_at, id LIMIT 1)`,
  tags: `(SELECT min(ibid_plier(c.sort_label)) FROM passage_concept pc JOIN concept c ON c.id = pc.concept_id
            WHERE pc.passage_id = v.passage_id)`,
};

/** Les colonnes par lesquelles une liste se range, en plus de l'ordre du texte. */
export const COLONNES_TRIABLES: readonly string[] = Object.keys(CLES);
export const cleDeColonne = (colonne: string): string | null =>
  Object.hasOwn(CLES, colonne) ? CLES[colonne]! : null;

/** Aucune version du passage de `v` n'a ce champ. Le détour par `passage` sépare le `v` du
 *  dehors de celui des expressions, qui porte le même nom. */
export const sansChamp = (champ: Champ): string =>
  `EXISTS (SELECT 1 FROM passage sc WHERE sc.id = v.passage_id AND NOT EXISTS (
     SELECT 1 FROM text_version v WHERE v.passage_id = sc.id AND ${VALEURS[champ]} IS NOT NULL))`;

const lire = <T>(json: unknown, sinon: T): T => {
  if (typeof json !== "string") return sinon;
  try { return JSON.parse(json) as T; } catch { return sinon; }
};

/** Nos personnes d'abord ; à défaut, les créateurs de la notice Zotero. */
function lesNoms(notres: unknown, fiche: unknown, role: string): Nom[] {
  const a = lire<Nom[]>(notres, []);
  if (a.length) return a;
  const createurs = lire<{ creators?: unknown }>(fiche, {}).creators;
  if (!Array.isArray(createurs)) return [];
  return (createurs as Array<Record<string, unknown>>).filter((c) => c?.creatorType === role).map((c) => {
    const [nom, prenom, entier] = [c.lastName, c.firstName, c.name].map((x) => String(x ?? "").trim());
    if (!nom) return { nom: entier!, tri: entier! };
    return { nom: [prenom, nom].filter(Boolean).join(" "), tri: [nom, prenom].filter(Boolean).join(", ") };
  }).filter((n) => n.nom);
}

/** Les auteurs qu'une notice donne, lus comme la colonne les lit. */
export const auteursDeNotice = (fiche: string): Nom[] => lesNoms(null, fiche, "author");

/** L'année qui range une date : « vers 1932 » et « 1932-1935 » à 1932, « s. d. » nulle part. */
export const cleDeDate = (date: string): string | null => /\d{4}/.exec(date)?.[0] ?? null;

const PRETES = new WeakSet<DatabaseSync>();
/** Les fonctions que ces expressions appellent. Une fois par connexion. */
export function fonctionsDesColonnes(db: DatabaseSync): void {
  if (PRETES.has(db)) return;
  const texte = (f: (t: string) => string | null) => (t: unknown) => (typeof t === "string" ? f(t) : null);
  db.function("ibid_plier", { deterministic: true }, texte(plier));
  db.function("ibid_annee", { deterministic: true }, texte(annee));
  db.function("ibid_cle_date", { deterministic: true }, texte(cleDeDate));
  db.function("ibid_noms", { deterministic: true }, (notres, fiche, role) => {
    const l = lesNoms(notres, fiche, String(role));
    return l.length ? JSON.stringify(l) : null;
  });
  db.function("ibid_cle_noms", { deterministic: true },
    texte((l) => lire<Nom[]>(l, []).map((n) => plier(n.tri)).join(" ; ") || null));
  PRETES.add(db);
}

/** Les champs de ces versions, d'une page déjà découpée. */
export function champsDe(db: DatabaseSync, versions: readonly string[]): Map<string, Champs> {
  if (!versions.length) return new Map();
  fonctionsDesColonnes(db);
  const lignes = db.prepare(
    `SELECT v.id, ${CHAMPS.map((c) => `${VALEURS[c]} AS "${c}"`).join(", ")}
       FROM text_version v WHERE v.id IN (${versions.map(() => "?").join(",")})`)
    .all(...versions as string[]) as Array<Record<string, string | null>>;
  const enListe = (json: string | null) =>
    lire<Nom[]>(json, []).map((n) => nomDeListe(n.nom, n.tri)).join(" ; ") || null;
  return new Map(lignes.map(({ id, ...l }) =>
    [String(id), { ...l, auteur: enListe(l.auteur!), traducteur: enListe(l.traducteur!) } as Champs]));
}
