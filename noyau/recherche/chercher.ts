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

import { fonctionPage } from "../modele/page.ts";
import type { DatabaseSync } from "node:sqlite";
import { REGLE_VERSION, plierAccents, plier } from "../typo/regles.ts";
import { base } from "../typo/langue.ts";
import { descendants } from "../modele/concepts.ts";
import { descendants as sousDossiers } from "../modele/dossiers.ts";
import { avertirIndex } from "../modele/indexer.ts";
import { sqlAVerifier } from "../modele/ocr.ts";
import { cleDeTexte, verifierManque, vide, type Predicat } from "./predicat.ts";
import { encoderIntervalle } from "../modele/locus.ts";
import { verifierVocabulaire } from "../modele/saisie.ts";
import { sqlMarques, trierMarques, type Marque } from "../modele/mise-en-forme.ts";
import { Refusable } from "../refus.ts";
import { abreger, sqlAbreviation } from "../modele/oeuvres.ts";
import { COLONNES_TRIABLES, cleDeColonne, fonctionsDesColonnes, sansChamp } from "./colonnes.ts";

/** Une adresse qu'on ne peut pas comparer : un système inconnu, des rangs sur une cote,
 *  ou une cote sans libellé. Dit AVANT la requête, avec la manœuvre. */
export class AdresseIndicible extends Refusable {}

/** « Dans ce dossier » ET « dans aucun dossier » : une question sans réponse possible.
 *  La liste vide qu'elle rendrait passerait pour un fait sur la base. */
export class DossiersContradictoires extends Refusable {}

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
  /** Sa mise en forme, surlignage compris : c'est un écran d'Ibid. */
  marques: Marque[];
  /** LE TEXTE DE BASE du passage, quand ce n'est pas lui qui a répondu. Un axe de
   *  version — la langue, l'édition, le traducteur — fait répondre une traduction ; la
   *  citation, elle, est le passage, et le lecteur veut les deux : les mots de Chambry
   *  ET le grec qu'ils traduisent. `null` quand la base a répondu elle-même, ou quand le
   *  passage n'en a plus. */
  base: { version: string; texte: string; langue: string; marques: Marque[] } | null;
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

/** Ce que l'axe d'adresse compare, une fois le système lu. Les bornes sont des clés de
 *  tri — les mêmes que la base range —, ou un libellé pour une cote. */
function adresseComparable(db: DatabaseSync, a: NonNullable<Predicat["adresse"]>):
  { systeme: string; sort_start: string; sort_end: string } | { systeme: string; libelle: string } {
  const s = db.prepare("SELECT form FROM locus_system WHERE id = ?").get(a.systeme) as
    { form?: string } | undefined;
  if (!s?.form)
    throw new AdresseIndicible(
      `système de référence inconnu : ${a.systeme}\n` +
      "Ceux que la base connaît : " +
      (db.prepare("SELECT id FROM locus_system ORDER BY id").all() as Array<{ id: string }>)
        .map((x) => x.id).join(", "));
  if (s.form === "opaque") {
    if (a.debut?.length)
      throw new AdresseIndicible(
        `« ${a.systeme} » est une cote, pas un lieu du texte : elle ne prend pas de rangs.\n` +
        "La chercher par son libellé, à l'identique.");
    if (!a.libelle?.trim())
      throw new AdresseIndicible(`« ${a.systeme} » est une cote : donner son libellé.`);
    return { systeme: a.systeme, libelle: a.libelle.trim() };
  }
  if (!a.debut?.length)
    throw new AdresseIndicible(
      `« ${a.systeme} » est un lieu du texte : il demande ses rangs — « 514 a », « 7 »…`);
  try {
    // La MÊME clé qu'à la saisie, par la même fonction : la base compare ce qu'elle range.
    // La borne haute porte son terminateur, donc « livre VII » couvre VII, 514a et tout ce
    // qui s'y subdivise ; sans borne haute, c'est le point, fermé sur ses subdivisions.
    return { systeme: a.systeme, ...encoderIntervalle(a.debut, a.fin ?? a.debut) };
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    throw new AdresseIndicible(e.message);
  }
}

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
    ...(p.adresse?.systeme && !db.prepare("SELECT 1 FROM locus_system WHERE id = ?").get(p.adresse.systeme)
      ? [`système ${p.adresse.systeme}`] : []),
    ...absents(p.concepts, "concept").map((i) => `concept ${i}`),
    ...absents(p.collections, "collection").map((i) => `collection ${i}`),
    ...absents(p.dossiers, "folder").map((i) => `dossier ${i}`),
    ...absents(p.editions, "edition").map((i) => `édition ${i}`),
    ...absents(p.oeuvres, "work").map((i) => `œuvre ${i}`),
    ...absents(p.auteurs, "person").map((i) => `auteur ${i}`),
    ...absents(p.traducteurs, "person").map((i) => `traducteur ${i}`),
  ];
}

/** La forme accentuée se calcule à la requête, par une fonction de l'application : elle
 *  n'est écrite dans aucune colonne, donc le schéma reste lisible par `sqlite3` seul —
 *  c'est la raison pour laquelle la clé de repli n'est PAS une colonne générée. Une
 *  fonction de requête n'a pas ce défaut : sans elle, c'est la requête qui échoue, pas
 *  le fichier qui devient illisible. Enregistrée une fois par connexion. */
const AVEC_ACCENTS = new WeakSet<DatabaseSync>();
function fonctionAccents(db: DatabaseSync): void {
  if (AVEC_ACCENTS.has(db)) return;
  db.function("ibid_plier_accents", { deterministic: true },
    (t) => (typeof t === "string" ? plierAccents(t) : null));
  AVEC_ACCENTS.add(db);
}

/** Le titre d'œuvre, replié, pour ranger les œuvres entre elles dans la requête même :
 *  la page se découpe en SQL, donc l'ordre doit y vivre aussi. Ce n'est pas la collation
 *  de `trier()` — celle-là ne s'enregistre pas dans SQLite —, c'est la clé de repli :
 *  sans casse ni accents, ce qui suffit à ranger « Éthique » parmi les E. */
const AVEC_PLI = new WeakSet<DatabaseSync>();
function fonctionPli(db: DatabaseSync): void {
  if (AVEC_PLI.has(db)) return;
  db.function("ibid_plier", { deterministic: true },
    (t) => (typeof t === "string" ? plier(t) : null));
  AVEC_PLI.add(db);
}

/** Comment ranger une liste qui n'a pas d'adresse pour la ranger d'elle-même.
 *
 *  - `texte` : l'ordre du texte, œuvre par œuvre — le titre replié —, puis la clé de tri
 *    de l'adresse préférée (invariant 6), puis LE LIVRE ET LA PAGE, qui sont le cas
 *    courant. La page ne se compare que dans son édition. Ce qui n'a ni l'un ni l'autre
 *    vient après : le mettre devant le donnerait pour le premier.
 *  - `recent` : l'ajout le plus récent d'abord, par la date du passage.
 *  - une colonne de la Bibliothèque (`colonnes.ts`) : sa valeur, puis l'ordre du texte entre
 *    les lignes qui ont la même. Une case vide vient après, dans les deux sens.
 *
 *  Sans ordre demandé, la liste garde le sien : celui de l'adresse quand il y en a une,
 *  celui des identifiants sinon. */
export type Ordre = string;
export type Sens = "asc" | "desc";
export const ORDRES: readonly Ordre[] = ["texte", "recent", ...COLONNES_TRIABLES];
export class OrdreInconnu extends Refusable {}

type Cle = { sql: string; valeurs: unknown[]; sens?: "DESC" };

function clesDOrdre(db: DatabaseSync, ordre: Ordre | undefined, sens: Sens | undefined, adresse: Cle | null,
                    editions: readonly string[] = []): Cle[] {
  if (ordre !== undefined && !ORDRES.includes(ordre))
    throw new OrdreInconnu(`ordre inconnu : « ${ordre} ». Ceux qui existent : ${ORDRES.join(", ")}.`);
  if (sens !== undefined && sens !== "asc" && sens !== "desc")
    throw new OrdreInconnu(`sens inconnu : « ${sens} ». Ceux qui existent : asc, desc.`);
  if (sens !== undefined && (ordre === undefined || ordre === "recent"))
    throw new OrdreInconnu("un sens va avec un ordre qui en a deux : « texte », ou une colonne.");
  const inverse = (c: Cle): Cle => (sens === "desc" ? { ...c, sens: "DESC" } : c);
  if (ordre === "recent") return [{ sql: cleDeColonne("ajout")!, valeurs: [], sens: "DESC" }];
  if (ordre === undefined) return adresse ? [adresse] : [];
  if (ordre === "texte") return clesDuTexte(db, adresse, editions).map(inverse);
  fonctionsDesColonnes(db);
  return [inverse({ sql: cleDeColonne(ordre)!, valeurs: [] }), ...clesDuTexte(db, adresse, editions)];
}

function clesDuTexte(db: DatabaseSync, adresse: Cle | null, editions: readonly string[]): Cle[] {
  fonctionPli(db);
  fonctionPage(db);
  // Le livre et la page viennent de la MÊME version (invariant 3) : celle du livre demandé
  // quand on en a demandé un, sinon le texte de base, pourvu qu'il ait une page.
  const laPage = (colonne: string): Cle => ({
    sql: `(SELECT ${colonne} FROM text_version vp LEFT JOIN edition e ON e.id = vp.edition_id
            WHERE vp.passage_id = v.passage_id
            ORDER BY ${editions.length ? `vp.edition_id IN (${editions.map(() => "?").join(", ")}) DESC, ` : ""}
                     vp.edition_id IS NULL, vp.locator IS NULL, vp.is_base DESC, vp.id LIMIT 1)`,
    valeurs: [...editions],
  });
  return [
    // L'adresse demandée d'abord : elle ordonne dans SON système, ce qui est plus sûr que
    // l'adresse préférée de chaque passage.
    ...(adresse ? [adresse] : []),
    // Un livre sans œuvre se range à son propre titre, parmi les autres.
    { sql: `coalesce((SELECT ibid_plier(w.sort_title) FROM passage pp JOIN work w ON w.id = pp.work_id
              WHERE pp.id = v.passage_id), ${laPage("ibid_plier(e.label)").sql})`, valeurs: [...editions] },
    { sql: `(SELECT sort_start FROM locus WHERE passage_id = v.passage_id
              ORDER BY is_preferred DESC, sort_start LIMIT 1)`, valeurs: [] },
    laPage("ibid_plier(e.label)"),
    laPage("vp.edition_id"),
    // L'emplacement d'abord : dans un livre Kindle dont quelques citations seulement ont une
    // page, « 273 » se rangerait avant « 500 » alors qu'il est à l'emplacement 4102.
    laPage("coalesce(ibid_page(vp.reading_locator, vp.reading_locator_kind), ibid_page(vp.locator, vp.locator_kind))"),
  ];
}

/** La clause commune aux deux requêtes — le compte et la page —, pour qu'elles ne
 *  puissent pas diverger. Deux clauses écrites deux fois donneraient un jour un total
 *  qui ne correspond plus aux lignes. */
function clause(db: DatabaseSync, p: Predicat):
  { sql: string; valeurs: unknown[]; fold: boolean; ordre: { sql: string; valeurs: unknown[] } | null } {
  const ou: string[] = [];
  const valeurs: unknown[] = [];
  let ordre: { sql: string; valeurs: unknown[] } | null = null;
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
    // ACCENTS EXACTS : un second filtre, jamais un remplaçant. La clé de repli trie
    // d'abord ; la forme accentuée ne se calcule que sur ce qui a passé.
    // Et le critère reste DANS la clause commune : le total et la page ne peuvent donc
    // pas diverger, ce qu'un tri après coup en JavaScript aurait cassé.
    if (p.accentsExacts) {
      fonctionAccents(db);
      ou.push("ibid_plier_accents(v.text_raw) LIKE '%' || ? || '%' ESCAPE '\\'");
      valeurs.push(plierAccents(p.texte!).replace(/[\\%_]/g, "\\$&"));
    }
  }

  if (p.langues?.length) {
    // Comparée sur sa base : `fr` rend aussi `fr-CA`. Un filtre qui exigerait
    // l'étiquette entière laisserait dehors la moitié d'une base réelle.
    const bases = [...new Set(p.langues.map(base).filter(Boolean))];
    if (!bases.length) return { sql: "0", valeurs: [], fold, ordre };
    ou.push(`(${bases.map(() => "lower(v.language) = ? OR lower(v.language) LIKE ? || '-%'").join(" OR ")})`);
    for (const b of bases) valeurs.push(b, b);
  }

  if (p.editions?.length) {
    ou.push(`v.edition_id IN (${p.editions.map(() => "?").join(", ")})`);
    valeurs.push(...p.editions);
  }

  // LA MARQUE « À VÉRIFIER » et LE MOTEUR : deux axes de version. La marque se voyait
  // partout, comme OCR-1 le promet, et rien ne la listait — `restantAVerifier` existait
  // dans le noyau, aucune commande ne l'appelait. La même sous-requête que l'affichage,
  // pour que ce qu'on filtre soit exactement ce qu'on voit marqué.
  if (p.aVerifier) ou.push(`${sqlAVerifier("v.id")} = 1`);
  if (p.moteur?.trim()) {
    ou.push("v.id IN (SELECT version_id FROM ocr_reading WHERE engine = ?)");
    valeurs.push(p.moteur.trim());
  }

  // LE RÔLE ET L'AUTORITÉ : le vocabulaire fermé du schéma, contrôlé par la même
  // fonction qu'aux portes de saisie — un mot inventé rendrait une liste vide en
  // silence, et « rien » voudrait dire « rien pour une question mal posée ».
  if (p.roles?.length) {
    for (const r of p.roles) verifierVocabulaire(r, undefined);
    ou.push(`v.role IN (${p.roles.map(() => "?").join(", ")})`);
    valeurs.push(...p.roles);
  }
  if (p.autorites?.length) {
    for (const a of p.autorites) verifierVocabulaire(undefined, a);
    ou.push(`v.authority IN (${p.autorites.map(() => "?").join(", ")})`);
    valeurs.push(...p.autorites);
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
    const branche = (c: string) => (p.conceptsStricts ? [c] : descendants(db, c));
    // Un groupe : l'un OU l'autre. « Tous » fait un groupe par concept demandé.
    const groupes = p.conceptsTous ? p.concepts.map(branche) : [[...new Set(p.concepts.flatMap(branche))]];
    for (const ids of groupes) {
      if (!ids.length) return { sql: "0", valeurs: [], fold, ordre };
      ou.push(`v.passage_id IN (SELECT passage_id FROM passage_concept
                                 WHERE concept_id IN (${ids.map(() => "?").join(", ")}))`);
      valeurs.push(...ids);
    }
  }

  if (p.collections?.length) {
    ou.push(`v.passage_id IN (SELECT passage_id FROM passage_use
                               WHERE collection_id IN (${p.collections.map(() => "?").join(", ")}))`);
    valeurs.push(...p.collections);
  }

  // LES DOSSIERS, un axe du passage, avec l'héritage par défaut comme les concepts :
  // la case « avec les sous-dossiers » est cochée d'office, parce que c'est ce qu'on veut
  // en cliquant sur « Platon » quand on a rangé sous « Platon › République ».
  if (p.dossiers?.length && p.nonClasses)
    throw new DossiersContradictoires(
      "« dans ce dossier » et « non classées » ne peuvent pas être demandés ensemble : " +
      "aucune citation ne répond aux deux.");
  if (p.dossiers?.length) {
    const ids = p.dossiersStricts
      ? [...p.dossiers]
      : [...new Set(p.dossiers.flatMap((d) => sousDossiers(db, d)))];
    if (!ids.length) return { sql: "0", valeurs: [], fold, ordre };
    ou.push(`v.passage_id IN (SELECT passage_id FROM folder_passage
                               WHERE folder_id IN (${ids.map(() => "?").join(", ")}))`);
    valeurs.push(...ids);
  }
  if (p.nonClasses)
    ou.push("NOT EXISTS (SELECT 1 FROM folder_passage WHERE passage_id = v.passage_id)");

  // CE QUE RIEN NE RENSEIGNE. L'auteur et le titre se lisent par l'expression de la colonne :
  // « sans auteur » rend exactement les lignes dont la case est vide, notice Zotero comprise.
  for (const m of new Set(p.sans ?? [])) {
    const manque = verifierManque(m);
    if (manque !== "tag") fonctionsDesColonnes(db);
    ou.push(manque === "tag"
      ? "NOT EXISTS (SELECT 1 FROM passage_concept WHERE passage_id = v.passage_id)"
      : sansChamp(manque));
  }

  if (p.claim?.trim()) {
    // Dans les mots du CLAIM, tous travaux confondus : ce que la citation a servi à
    // établir, quelque part. Casse indifférente ; les accents tels quels, parce qu'un
    // claim n'a pas de clé de repli — c'est du texte à nous, et il se cherche comme on
    // l'a écrit. Une locution cherche la locution.
    ou.push(`v.passage_id IN (SELECT passage_id FROM passage_use
                               WHERE lower(claim) LIKE '%' || lower(?) || '%' ESCAPE '\\')`);
    valeurs.push(p.claim.trim().replace(/[\\%_]/g, "\\$&"));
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

  if (p.adresse?.systeme?.trim()) {
    // « MES CITATIONS DU LIVRE VII, DANS L'ORDRE » — la phrase de l'invariant 6, et
    // elle n'avait aucune porte : la clé de tri existait, rien ne la comparait ni ne
    // rangeait par elle. Une citation répond si son adresse dans ce système CHEVAUCHE
    // l'intervalle demandé : celle qui va de VII, 514 à VIII, 2 est du livre VII aussi.
    const a = adresseComparable(db, p.adresse);
    if ("libelle" in a) {
      ou.push(`v.passage_id IN (SELECT passage_id FROM locus
                                 WHERE system_id = ? AND label = ?)`);
      valeurs.push(a.systeme, a.libelle);
    } else {
      ou.push(`v.passage_id IN (SELECT passage_id FROM locus
                                 WHERE system_id = ? AND sort_start <= ? AND sort_end >= ?)`);
      valeurs.push(a.systeme, a.sort_end, a.sort_start);
    }
    // Et l'ORDRE DU TEXTE, par la clé de tri du locus dans ce système : c'est le seul
    // axe qui ordonne, parce que c'est le seul dont l'ordre veut dire quelque chose.
    ordre = {
      sql: "(SELECT sort_start FROM locus WHERE passage_id = v.passage_id AND system_id = ?)",
      valeurs: [a.systeme],
    };
  }

  // « Toute la base » n'a aucune condition : la clause est alors vraie, et c'est la
  // seule façon d'y arriver — `vide()` a refusé plus haut le prédicat qui n'a rien.
  return { sql: ou.length ? ou.join("\n       AND ") : "1", valeurs, fold, ordre };
}

const DE = (fold: boolean) =>
  `FROM text_version v${fold ? "\n      JOIN text_version_fold f ON f.version_id = v.id AND f.rule_version = " + REGLE_VERSION : ""}`;

/** Exécute un prédicat. `page` borne les lignes rendues, jamais le total. */
export function chercher(
  db: DatabaseSync, p: Predicat, o: { page?: number; depuis?: number; ordre?: Ordre; sens?: Sens } = {},
): Reponse {
  // Une recherche sans critère rendrait la base entière sous couleur de résultat. Ce
  // n'est pas une recherche, et la refuser vaut mieux que de sortir dix mille lignes.
  if (vide(p)) throw new RechercheVide("une recherche sans aucun critère n'en est pas une");

  const { sql, valeurs, fold, ordre } = clause(db, p);
  const cles = clesDOrdre(db, o.ordre, o.sens, ordre, p.editions);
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
  // Dans l'ordre du texte quand une adresse est demandée, sinon dans celui des
  // identifiants — stable d'un appel à l'autre, ce que la pagination exige.
  // Chaque clé est une colonne nommée du SELECT, rangée sans valeur après celles qui en
  // ont : un passage sans adresse n'a pas de place dans l'ordre du texte, il vient après.
  // Les clés se lisent sur la version que la ligne montrera, choisie comme plus bas.
  const passages = db.prepare(
    `WITH r AS (SELECT v.id, row_number() OVER (PARTITION BY v.passage_id ORDER BY v.is_base DESC, v.id) AS n
                  ${DE(fold)} WHERE ${sql})
     SELECT v.passage_id AS p${cles.map((c, i) => `, ${c.sql} AS o${i}`).join("")}
       FROM r JOIN text_version v ON v.id = r.id WHERE r.n = 1
      ORDER BY ${cles.map((c, i) => `o${i} ${c.sens ?? "ASC"} NULLS LAST, `).join("")}v.passage_id
      LIMIT ? OFFSET ?`)
    // Dans l'ordre où ils s'écrivent : la clause, puis les clés.
    .all(...valeurs as never[], ...cles.flatMap((c) => c.valeurs) as never[], taille, depuis)
    .map((l) => String((l as { p: unknown }).p));

  // Pour chaque passage, LA version qui a répondu. Le texte de base d'abord : c'est
  // celui qu'on reconnaît, et l'ordre doit être le même d'un appel à l'autre.
  const laVersion = db.prepare(
    `SELECT v.id, v.text_raw, v.language, v.locator, v.locator_kind, v.edition_id,
            ${sqlAVerifier("v.id")} AS a_verifier, ${sqlMarques("v.id")} AS marques
       ${DE(fold)}
      WHERE ${sql} AND v.passage_id = ?
      ORDER BY v.is_base DESC, v.id LIMIT 1`);
  // Combien répondent, pour ce passage. Deux ne font pas deux résultats — mais le
  // savoir change la lecture : la citation est là dans deux langues.
  const combien = db.prepare(
    `SELECT count(*) AS n ${DE(fold)} WHERE ${sql} AND v.passage_id = ?`);
  // Le passage se lit dans la ligne du locus, pas dans un second paramètre : `?1` répété
  // est refusé par node:sqlite 22.18 (« column index out of range »).
  const adresseDe = db.prepare(
    `SELECT l.label, ${sqlAbreviation("l.passage_id")} AS abreviation FROM locus l
      WHERE l.passage_id = ? ORDER BY l.is_preferred DESC LIMIT 1`);
  const sourceDe = db.prepare("SELECT label FROM edition WHERE id = ?");
  const baseDe = db.prepare(
    `SELECT id, text_raw, language, ${sqlMarques("text_version.id")} AS marques
       FROM text_version WHERE passage_id = ? AND is_base = 1`);

  const trouvailles = passages.map((passage) => {
    const l = laVersion.get(...valeurs as never[], passage) as Record<string, unknown>;
    const edition = l.edition_id === null || l.edition_id === undefined ? null : String(l.edition_id);
    const txt = (v: unknown) => (v === null || v === undefined ? null : String(v));
    return {
      passage,
      version: String(l.id),
      texte: String(l.text_raw),
      marques: trierMarques(String(l.text_raw), l.marques).posees,
      langue: String(l.language),
      locator: txt(l.locator),
      typeLocator: txt(l.locator_kind),
      adresse: (() => {
        const a = adresseDe.get(passage) as { label?: string; abreviation?: string | null } | undefined;
        return abreger(txt(a?.label), a?.abreviation ?? null);
      })(),
      source: edition
        ? txt((sourceDe.get(edition) as { label?: string } | undefined)?.label)
        : null,
      versions: Number((combien.get(...valeurs as never[], passage) as { n: number }).n),
      aVerifier: l.a_verifier === 1,
      base: (() => {
        const b = baseDe.get(passage) as Record<string, unknown> | undefined;
        if (!b || String(b.id) === String(l.id)) return null;
        return { version: String(b.id), texte: String(b.text_raw), langue: String(b.language),
                 marques: trierMarques(String(b.text_raw), b.marques).posees };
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

/** Combien de citations n'ont ni auteur, ni titre : les entrées « Sans auteur » et « Sans
 *  œuvre ni livre » de la barre latérale. Par la recherche, donc le compte est celui de la
 *  liste qu'un clic ouvre. */
export function manques(db: DatabaseSync): { auteur: number; titre: number } {
  const compte = (m: string) => chercher(db, { sans: [m] }, { page: 1 }).total;
  return { auteur: compte("auteur"), titre: compte("titre") };
}

/** Les tags que portent les passages d'une recherche, et combien de ces passages chacun
 *  rendrait si on l'y ajoutait. Par héritage, comme la recherche : un passage qui porte
 *  « métaphore » compte aussi pour « rhétorique ». La liste est entière, jamais une page. */
export function conceptsPortes(db: DatabaseSync, p: Predicat): Array<{ id: string; passages: number }> {
  if (vide(p)) throw new RechercheVide("une recherche sans aucun critère n'en est pas une");
  const { sql, valeurs, fold } = clause(db, p);
  return db.prepare(
    `WITH RECURSIVE porte(passage_id, concept_id) AS (
       SELECT passage_id, concept_id FROM passage_concept
        WHERE passage_id IN (SELECT v.passage_id ${DE(fold)} WHERE ${sql})
       UNION
       SELECT porte.passage_id, c.parent_id FROM porte JOIN concept c ON c.id = porte.concept_id
        WHERE c.parent_id IS NOT NULL)
     SELECT concept_id AS id, count(*) AS n FROM porte GROUP BY concept_id ORDER BY concept_id`)
    .all(...valeurs as never[])
    .map((l) => ({ id: String((l as { id: unknown }).id), passages: Number((l as { n: unknown }).n) }));
}
