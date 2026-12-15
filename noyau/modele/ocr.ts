// OCR-1 — la marque « à vérifier », et ce qu'on en fait.
//
// Sous `noyau/modele/` et non sous `outils/ocr/`, bien que ce soit du travail d'OCR-1 :
// `outils/` est « ce qui s'invoque hors processus », et ce fichier-ci lit et écrit la
// base, en plein dans le processus du noyau. Le contrat, l'atelier et l'invocation
// restent là-bas, parce qu'ils parlent à un programme qui n'est pas nous. Le code suit le
// chantier, pas le chemin ; le chemin, lui, suit l'architecture.
//
// ─── Comment la marque se lève, et pourquoi par deux chemins ─────────────────
//
// Tranché le 19 septembre. `corrected` : le texte a été touché, donc lu — on ne corrige
// pas un texte qu'on n'a pas lu. C'est un DÉCLENCHEUR de la base qui le pose, de sorte
// qu'aucun chemin d'écriture n'y échappe, y compris ceux qu'on n'a pas encore écrits.
// `accepted` : accepté tel quel, par un geste qui le dit. Sans ce second chemin, un texte
// parfaitement océrisé garderait sa marque pour toujours et la marque finirait par ne plus
// rien vouloir dire — tout marqué, donc rien marqué.
//
// Les deux ne se valent pas à la relecture, et c'est pour ça qu'on les distingue :
// « accepté sans y toucher » est exactement ce qu'on rouvrira en premier le jour où un
// moteur se révèle suspect.

import type { DatabaseSync } from "node:sqlite";
import { Refusable } from "../refus.ts";

export class SansLecture extends Refusable {}
export class VersionInconnue extends Refusable {}

export type Lecture = {
  version: string;
  moteur: string;
  versionMoteur: string;
  langue: string;
  confiance: number | null;
  lueLe: string;
  /** `null` veut dire « à vérifier ». */
  relueLe: string | null;
  relecture: "corrected" | "accepted" | null;
};

const COLONNES = `SELECT version_id, engine, engine_version, language, confidence,
                         read_at, reviewed_at, review_kind FROM ocr_reading`;

const enLecture = (l: Record<string, unknown>): Lecture => ({
  version: String(l.version_id),
  moteur: String(l.engine),
  versionMoteur: String(l.engine_version),
  langue: String(l.language),
  confiance: l.confidence === null ? null : Number(l.confidence),
  lueLe: String(l.read_at),
  relueLe: l.reviewed_at === null ? null : String(l.reviewed_at),
  relecture: l.review_kind === null ? null : (String(l.review_kind) as "corrected" | "accepted"),
});

/** Ce qu'une machine a lu pour cette version, ou rien si elle n'en vient pas. */
export function lecture(db: DatabaseSync, version: string): Lecture | null {
  const l = db.prepare(`${COLONNES} WHERE version_id = ?`).get(version) as
    Record<string, unknown> | undefined;
  return l ? enLecture(l) : null;
}

/** Vrai si ce texte vient d'une machine et n'a pas encore été relu.
 *
 *  La question que toutes les sorties doivent savoir poser : un texte non vérifié ne se
 *  colle pas dans un travail sans que la marque soit dite. */
// Le fragment nomme la version DEUX fois : un `?` nu y ferait deux paramètres, dont le
// second, jamais lié, vaudrait NULL — la marque posée à la main (migration 027) passait
// alors inaperçue ici. `?1` répété est refusé par node:sqlite 22.18 (« column index out
// of range ») ; la version passe donc par une table d'une ligne, liée une seule fois.
export const aVerifier = (db: DatabaseSync, version: string): boolean =>
  (db.prepare(`WITH v(id) AS (SELECT ?) SELECT ${sqlAVerifier("v.id")} AS a FROM v`).get(version) as { a: unknown }).a === 1;

/** Poser ou lever « à vérifier » À LA MAIN sur une version (migration 027).
 *
 *  Ne touche pas à la lecture de machine : une page océrisée que personne n'a relue reste
 *  à vérifier tant qu'on ne l'a pas acceptée ou corrigée, quoi qu'on fasse de cette
 *  marque-ci. Rend vrai si la marque a changé. */
export function marquerAVerifier(db: DatabaseSync, version: string, oui: boolean): boolean {
  const existe = db.prepare("SELECT needs_review_at FROM text_version WHERE id = ?").get(version) as
    { needs_review_at: unknown } | undefined;
  if (!existe) throw new VersionInconnue(`aucune citation ne porte l'identifiant ${version}`);
  const posee = existe.needs_review_at !== null;
  if (posee === oui) return false;
  db.prepare(`UPDATE text_version SET needs_review_at = ${oui ? "strftime('%Y-%m-%dT%H:%M:%fZ','now')" : "NULL"}
               WHERE id = ?`).run(version);
  return true;
}

/** Accepter un texte tel quel. Rend `false` si la marque était déjà levée : accepter deux
 *  fois n'est pas une erreur, mais l'appelant doit pouvoir le dire plutôt que d'annoncer
 *  un effet qui n'a pas eu lieu. */
export function accepter(db: DatabaseSync, version: string): boolean {
  if (!lecture(db, version))
    throw new SansLecture(
      `la citation ${version} ne vient pas d'une océrisation : il n'y a pas de marque à lever`);
  return Number(db.prepare(
    `UPDATE ocr_reading SET reviewed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
                            review_kind = 'accepted'
      WHERE version_id = ? AND reviewed_at IS NULL`).run(version).changes) > 0;
}

/** Ce qui reste à relire, les moins sûres d'abord.
 *
 *  Aucun seuil dans le code — c'est l'humain qui avait la page sous les yeux —, mais de
 *  quoi trier : une confiance basse remonte, et celles qu'aucun moteur n'a chiffrées
 *  viennent après, parce qu'on ne peut rien en dire.
 *
 *  `limite` est obligatoire : une base de dix ans peut avoir des milliers de pages à
 *  relire, et un appelant qui demande « tout » n'en affichera jamais des milliers. */
export function restantAVerifier(db: DatabaseSync, limite: number): Lecture[] {
  return db.prepare(`${COLONNES} WHERE reviewed_at IS NULL
                      ORDER BY confidence IS NULL, confidence, read_at LIMIT ?`)
    .all(limite).map((l) => enLecture(l as Record<string, unknown>));
}

/** Les citations qu'un moteur a produites.
 *
 *  LE geste que le cadrage garde possible après avoir renoncé à l'image : le jour où l'on
 *  découvre qu'un moteur confond deux caractères du grec polytonique, on ne peut pas
 *  relancer la machine — il n'y a plus de pages —, mais on peut rouvrir ce qu'il a écrit.
 *  Une liste de textes à réexaminer vaut mieux que rien, et sans le nom du moteur on
 *  n'aurait même pas la liste.
 *
 *  Sans `versionMoteur`, toutes versions confondues : c'est le cas ordinaire, puisqu'on
 *  découvre un défaut du moteur et non d'une de ses livraisons. */
export function parMoteur(db: DatabaseSync, moteur: string, versionMoteur?: string): Lecture[] {
  const sql = `${COLONNES} WHERE engine = ?`
    + (versionMoteur === undefined ? "" : " AND engine_version = ?")
    + " ORDER BY read_at";
  const args = versionMoteur === undefined ? [moteur] : [moteur, versionMoteur];
  return db.prepare(sql).all(...args as never[])
    .map((l) => enLecture(l as Record<string, unknown>));
}

/** Les moteurs qui ont écrit dans cette base, et ce qu'ils ont laissé.
 *
 *  Le premier écran qu'on voudra le jour du doute : lequel a produit quoi, et combien
 *  n'ont jamais été relus. */
export function moteurs(db: DatabaseSync): Array<{
  moteur: string; versionMoteur: string; citations: number; aVerifier: number;
}> {
  return db.prepare(
    `SELECT engine, engine_version, count(*) AS n,
            sum(CASE WHEN reviewed_at IS NULL THEN 1 ELSE 0 END) AS reste
       FROM ocr_reading GROUP BY engine, engine_version ORDER BY engine, engine_version`)
    .all().map((l) => {
      const r = l as Record<string, unknown>;
      return {
        moteur: String(r.engine), versionMoteur: String(r.engine_version),
        citations: Number(r.n), aVerifier: Number(r.reste),
      };
    });
}

/** La sous-requête qui dit « ce texte vient d'une machine et personne ne l'a relu ».
 *
 *  Écrite ICI, et appelée par les deux formes de résultat que le noyau rend — celle de
 *  `saisie.ts` et celle de `chercher.ts`. Deux copies d'une règle divergent : ce dépôt
 *  l'a payé six fois en une semaine, dont une où l'annonce d'un locator vivait en deux
 *  exemplaires et où le second n'en tenait que la moitié.
 *
 *  `alias` est la façon dont la requête appelante nomme la version — « v.id » le plus
 *  souvent. */
// Deux sources, une marque : la lecture de machine que personne n'a relue, et la marque
// posée à la main (migration 027). 1 ou NULL, comme avant — les lecteurs comparent à 1.
export const sqlAVerifier = (alias: string): string =>
  `(CASE WHEN EXISTS (SELECT 1 FROM ocr_reading o WHERE o.version_id = ${alias} AND o.reviewed_at IS NULL)
          OR (SELECT needs_review_at FROM text_version tv WHERE tv.id = ${alias}) IS NOT NULL
         THEN 1 END)`;

/** Et celle qui nomme le moteur, quand il y en a un. */
export const sqlMoteur = (alias: string): string =>
  `(SELECT o.engine FROM ocr_reading o WHERE o.version_id = ${alias})`;
