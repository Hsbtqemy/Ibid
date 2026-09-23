// RCH-1 — l'exécution d'un prédicat.
//
// Trois choses tiennent ce module, et les trois viennent d'un invariant ou d'une mesure.
//
// **L'unité de résultat est le passage.** Un passage qui existe en grec et en traduction
// ne sort pas deux fois parce que les deux répondent. Ce que la fiche appelle le piège
// multilingue n'est pas une coquetterie d'affichage : deux lignes pour une citation
// faussent le compte, donc la phrase « j'ai trente citations sur la mimèsis ».
//
// **Le total est exact, même quand la page ne l'est pas.** C'est l'invariant 7 : ce qui
// est donné pour une liste de résultats l'est intégralement. On ne peut pas rendre cent
// mille lignes — la mesure ci-dessous le dit —, mais on peut toujours dire combien il y
// en a, et annoncer qu'on n'en montre qu'une partie. Ce qui est interdit, c'est de
// montrer cinquante lignes en laissant croire qu'il n'y en a que cinquante.
//
// **Une clé de repli périmée exclut une citation de toute recherche par le texte.** Donc
// la liste est incomplète, et se taire la donnerait pour entière. L'avertissement voyage
// avec la réponse, et seulement quand le prédicat cherche du texte : une recherche par
// concept ne touche pas l'index et n'a rien à annoncer.
//
// ─── Mesure du 19 septembre 2026 ─────────────────────────────────────────────
//
// Sur des citations d'environ 300 signes, base sur disque, médiane de sept tirs :
//
//   10 000 citations  ·  3 Mio de texte  ·  requête sélective     4 ms
//   100 000 citations · 29 Mio de texte  ·  requête sélective    43 ms
//
// Le seuil de 100 ms du cadrage est donc tenu par un balayage de la clé de repli, sans
// index inversé, jusqu'à environ deux cent mille citations. FTS5 n'est pas nécessaire
// aujourd'hui — et la case du cadrage ne pouvait de toute façon pas se cocher, deux des
// trois cibles n'ayant pas été vérifiées.
//
// Ce que la mesure a montré d'autre, et qu'aucun index ne réglerait : un mot présent
// partout met 1,1 s sur cent mille citations, et ce temps est celui de la FABRICATION
// des cent mille lignes, pas celui de la recherche. Le remède n'est pas un index, c'est
// une page bornée — d'où la forme de ce module.

import type { DatabaseSync } from "node:sqlite";
import { REGLE_VERSION } from "../typo/regles.ts";
import { base } from "../typo/langue.ts";
import { descendants } from "../modele/concepts.ts";
import { avertirIndex } from "../modele/indexer.ts";
import { sqlAVerifier } from "../modele/ocr.ts";
import { cleDeTexte, vide, type Predicat } from "./predicat.ts";
import { Refusable } from "../refus.ts";

export type Trouvaille = {
  passage: string;
  /** Celle qui a répondu. Quand plusieurs répondent, le texte de base d'abord : c'est
   *  celui qu'on reconnaît. */
  version: string;
  texte: string;
  langue: string;
  locator: string | null;
  typeLocator: string | null;
  adresse: string | null;
  source: string | null;
  /** Combien de versions de ce passage répondent. Deux ne font pas deux résultats, mais
   *  le savoir change la lecture : la citation est là dans deux langues. */
  versions: number;
  /** Ce texte vient d'une machine et personne ne l'a encore relu. La marque voyage avec
   *  le résultat, parce qu'une marque qu'il faut aller chercher est une marque qu'un
   *  écran sur deux oubliera. */
  aVerifier: boolean;
  /** LE TEXTE DE BASE du passage, quand ce n'est pas lui qui a répondu. Un axe de
   *  version — la langue, l'édition, le traducteur — fait répondre une traduction ; la
   *  citation, elle, est le passage, et le lecteur veut les deux : les mots de Chambry
   *  ET le grec qu'ils traduisent. `null` quand la base a répondu elle-même, ou quand le
   *  passage n'en a plus. */
  base: { version: string; texte: string; langue: string } | null;
};

export type Reponse = {
  /** Exact, toujours, et compté en PASSAGES. Même quand la page n'en montre qu'une
   *  partie : c'est ce qui permet de borner l'affichage sans mentir sur la liste. */
  total: number;
  trouvailles: Trouvaille[];
  /** La page ne montre pas tout. Le total, lui, reste juste. */
  tronquee: boolean;
  /** Ce qui manque à cette réponse et pourquoi — l'invariant 7 rendu visible. */
  avertissement: string | null;
};

export class RechercheVide extends Refusable {}

/** Les identifiants qu'un prédicat référence et que la base ne connaît plus.
 *
 *  Une recherche traverse le temps, et ce qu'elle désigne peut disparaître : un tag
 *  supprimé, une collection close. Le prédicat continue alors de s'exécuter, et rend
 *  une liste plus courte — ou vide — sans que rien ne le dise. C'est l'invariant 7 pris
 *  par l'autre bout : la liste n'est pas incomplète par accident d'index, elle est
 *  incomplète parce que la question a perdu un de ses mots.
 *
 *  Vérifié à chaque recherche, et non à l'enregistrement : c'est à l'exécution que la
 *  réponse est fausse, et un contrôle posé à l'écriture ne verrait pas la suppression
 *  qui vient après. */
export function manquants(db: DatabaseSync, p: Predicat): string[] {
  const absents = (ids: readonly string[] | undefined, table: string) => {
    if (!ids?.length) return [];
    const connus = new Set(db.prepare(
      `SELECT id FROM ${table} WHERE id IN (${ids.map(() => "?").join(", ")})`)
      .all(...ids as never[]).map((l) => String((l as { id: unknown }).id)));
    return ids.filter((i) => !connus.has(i));
  };
  return [
    ...absents(p.concepts, "concept").map((i) => `concept ${i}`),
    ...absents(p.collections, "collection").map((i) => `collection ${i}`),
    ...absents(p.editions, "edition").map((i) => `édition ${i}`),
    ...absents(p.oeuvres, "work").map((i) => `œuvre ${i}`),
    ...absents(p.auteurs, "person").map((i) => `auteur ${i}`),
    ...absents(p.traducteurs, "person").map((i) => `traducteur ${i}`),
  ];
}

/** La clause commune aux deux requêtes — le compte et la page —, pour qu'elles ne
 *  puissent pas diverger. Deux clauses écrites deux fois donneraient un jour un total
 *  qui ne correspond plus aux lignes. */
function clause(db: DatabaseSync, p: Predicat): { sql: string; valeurs: unknown[]; fold: boolean } {
  const ou: string[] = [];
  const valeurs: unknown[] = [];
  // `cleDeTexte` refuse un texte qui se replie sur rien plutôt que de le laisser
  // s'évaporer : sans lui, le critère disparaissait et les autres axes rendaient une
  // liste plus longue que demandée.
  const cle = p.texte?.trim() ? cleDeTexte(p.texte) : "";
  const fold = cle.length > 0;

  if (fold) {
    // Sur la clé de repli, donc sans accents ni casse, césures recollées. Et telle
    // quelle : une locution cherchée est une sous-chaîne, ce qui est exactement la
    // recherche d'expression exacte — elle ne coûte rien de plus que le mot seul.
    ou.push("f.fold_key LIKE '%' || ? || '%' ESCAPE '\\'");
    valeurs.push(cle.replace(/[\\%_]/g, "\\$&"));
  }

  if (p.langues?.length) {
    // Comparée sur sa base : `fr` rend aussi `fr-CA`. Un filtre qui exigerait
    // l'étiquette entière laisserait dehors la moitié d'une base réelle.
    const bases = [...new Set(p.langues.map(base).filter(Boolean))];
    if (!bases.length) return { sql: "0", valeurs: [], fold };
    ou.push(`(${bases.map(() => "lower(v.language) = ? OR lower(v.language) LIKE ? || '-%'").join(" OR ")})`);
    for (const b of bases) valeurs.push(b, b);
  }

  if (p.editions?.length) {
    ou.push(`v.edition_id IN (${p.editions.map(() => "?").join(", ")})`);
    valeurs.push(...p.editions);
  }

  if (p.traducteurs?.length) {
    // Un axe de VERSION, et c'est ce qui fait que la version qui répond est la
    // traduction elle-même, pas le texte de base du passage : « dans la traduction de
    // Chambry » rend les mots de Chambry. Tous les rôles d'une version — traduit,
    // translittéré, modernisé — : c'est « qui a fait ce texte » qu'on demande.
    ou.push(`v.id IN (SELECT version_id FROM text_version_creator
                       WHERE person_id IN (${p.traducteurs.map(() => "?").join(", ")}))`);
    valeurs.push(...p.traducteurs);
  }

  // ─── les axes du PASSAGE ───
  // Ils ne portent pas sur la version, donc ils s'expriment en sous-requête. C'est ce
  // qui permet aux axes de version — texte, langue, édition — d'être exigés d'UNE SEULE
  // version, ce que le piège multilingue rend nécessaire.
  if (p.concepts?.length) {
    // L'héritage est le défaut : chercher « rhétorique » rend ce qui porte
    // « métaphore ». Les descendants s'obtiennent dans le noyau, une fois, plutôt que
    // par un WITH RECURSIVE recopié ici.
    const ids = p.conceptsStricts
      ? [...p.concepts]
      : [...new Set(p.concepts.flatMap((c) => descendants(db, c)))];
    if (!ids.length) return { sql: "0", valeurs: [], fold };
    ou.push(`v.passage_id IN (SELECT passage_id FROM passage_concept
                               WHERE concept_id IN (${ids.map(() => "?").join(", ")}))`);
    valeurs.push(...ids);
  }

  if (p.collections?.length) {
    ou.push(`v.passage_id IN (SELECT passage_id FROM passage_use
                               WHERE collection_id IN (${p.collections.map(() => "?").join(", ")}))`);
    valeurs.push(...p.collections);
  }

  // L'ŒUVRE ET L'AUTEUR, deux axes et non un : ils étaient entrés ensemble, à la saisie,
  // et se lisaient ensemble, dans l'index locorum, mais ce sont deux tables, et « mes
  // citations de Platon » n'est pas « mes citations de la République ». Ni l'un ni
  // l'autre ne se cherchait jusqu'au 23 septembre.
  if (p.oeuvres?.length) {
    ou.push(`v.passage_id IN (SELECT id FROM passage
                               WHERE work_id IN (${p.oeuvres.map(() => "?").join(", ")}))`);
    valeurs.push(...p.oeuvres);
  }

  if (p.auteurs?.length) {
    // Par l'œuvre, et pour le rôle d'AUTEUR seulement : un éditeur scientifique n'est pas
    // l'auteur du texte cité, et le traducteur pend de la version, pas de l'œuvre.
    ou.push(`v.passage_id IN (SELECT p.id FROM passage p
                                JOIN work_creator wc ON wc.work_id = p.work_id
                               WHERE wc.role = 'author'
                                 AND wc.person_id IN (${p.auteurs.map(() => "?").join(", ")}))`);
    valeurs.push(...p.auteurs);
  }

  return { sql: ou.join("\n       AND "), valeurs, fold };
}

const DE = (fold: boolean) =>
  `FROM text_version v${fold ? "\n      JOIN text_version_fold f ON f.version_id = v.id AND f.rule_version = " + REGLE_VERSION : ""}`;

/** Exécute un prédicat. `page` borne les lignes rendues, jamais le total. */
export function chercher(
  db: DatabaseSync, p: Predicat, o: { page?: number; depuis?: number } = {},
): Reponse {
  // Une recherche sans critère rendrait la base entière sous couleur de résultat. Ce
  // n'est pas une recherche, et la refuser vaut mieux que de sortir dix mille lignes.
  if (vide(p)) throw new RechercheVide("une recherche sans aucun critère n'en est pas une");

  const { sql, valeurs, fold } = clause(db, p);
  // Un nombre qui n'en est pas un — `Number("abc")` — descendait jusqu'à SQLite, qui
  // répondait « datatype mismatch ». Une faute de frappe ne doit pas ressortir en
  // message de moteur de base de données.
  const entier = (v: number | undefined, defaut: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : defaut;
  const taille = Math.max(1, entier(o.page, 50));
  const depuis = Math.max(0, entier(o.depuis, 0));

  const total = Number((db.prepare(
    `SELECT count(DISTINCT v.passage_id) AS n ${DE(fold)} WHERE ${sql}`)
    .get(...valeurs as never[]) as { n: number }).n);

  // Les passages d'abord, la page ensuite : borner sur les VERSIONS donnerait des pages
  // de tailles variables, un passage bilingue mangeant deux places.
  const passages = db.prepare(
    `SELECT DISTINCT v.passage_id AS p ${DE(fold)} WHERE ${sql}
      ORDER BY v.passage_id LIMIT ? OFFSET ?`)
    .all(...valeurs as never[], taille, depuis)
    .map((l) => String((l as { p: unknown }).p));

  // Pour chaque passage, LA version qui a répondu. Le texte de base d'abord : c'est
  // celui qu'on reconnaît, et l'ordre doit être le même d'un appel à l'autre.
  const laVersion = db.prepare(
    `SELECT v.id, v.text_raw, v.language, v.locator, v.locator_kind, v.edition_id,
            ${sqlAVerifier("v.id")} AS a_verifier
       ${DE(fold)}
      WHERE ${sql} AND v.passage_id = ?
      ORDER BY v.is_base DESC, v.id LIMIT 1`);
  // Combien répondent, pour ce passage. Deux ne font pas deux résultats — mais le
  // savoir change la lecture : la citation est là dans deux langues.
  const combien = db.prepare(
    `SELECT count(*) AS n ${DE(fold)} WHERE ${sql} AND v.passage_id = ?`);
  const adresseDe = db.prepare(
    "SELECT label FROM locus WHERE passage_id = ? ORDER BY is_preferred DESC LIMIT 1");
  const sourceDe = db.prepare("SELECT label FROM edition WHERE id = ?");
  const baseDe = db.prepare(
    "SELECT id, text_raw, language FROM text_version WHERE passage_id = ? AND is_base = 1");

  const trouvailles = passages.map((passage) => {
    const l = laVersion.get(...valeurs as never[], passage) as Record<string, unknown>;
    const edition = l.edition_id === null || l.edition_id === undefined ? null : String(l.edition_id);
    const txt = (v: unknown) => (v === null || v === undefined ? null : String(v));
    return {
      passage,
      version: String(l.id),
      texte: String(l.text_raw),
      langue: String(l.language),
      locator: txt(l.locator),
      typeLocator: txt(l.locator_kind),
      adresse: txt((adresseDe.get(passage) as { label?: string } | undefined)?.label),
      source: edition
        ? txt((sourceDe.get(edition) as { label?: string } | undefined)?.label)
        : null,
      versions: Number((combien.get(...valeurs as never[], passage) as { n: number }).n),
      aVerifier: l.a_verifier === 1,
      base: (() => {
        const b = baseDe.get(passage) as Record<string, unknown> | undefined;
        if (!b || String(b.id) === String(l.id)) return null;
        return { version: String(b.id), texte: String(b.text_raw), langue: String(b.language) };
      })(),
    };
  });

  // Deux façons de rendre une liste incomplète, et les deux se disent. La première ne
  // concerne que les recherches par le texte : une recherche par concept ne passe pas
  // par l'index de repli et n'a rien à annoncer — avertir quand même ferait du bruit, et
  // un avertissement qu'on apprend à ignorer ne protège plus de rien.
  const dits = [
    ...(fold ? [avertirIndex(db)] : []),
    ...(() => {
      const perdus = manquants(db, p);
      return perdus.length
        ? [`Cette recherche désigne ${perdus.length} chose(s) que la base ne connaît ` +
           `plus : ${perdus.join(", ")}.\nLa liste répond donc à une question amputée.`]
        : [];
    })(),
  ].filter((x): x is string => Boolean(x));

  return {
    total,
    trouvailles,
    tronquee: depuis + trouvailles.length < total,
    avertissement: dits.length ? dits.join("\n\n") : null,
  };
}
