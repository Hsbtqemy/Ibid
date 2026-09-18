// ZOT-2 — faire entrer les annotations.
//
// Remonter d'une annotation à sa source demande deux sauts : l'annotation pend de la
// pièce jointe, la pièce jointe pend de la notice. Ni l'un ni l'autre n'est garanti —
// une annotation peut pendre d'une pièce jointe sans notice, et il faut alors le dire
// plutôt que de rattacher au hasard.
//
// Sur la mémoire : on garde un index de filiation pour TOUS les items — deux chaînes
// par ligne, quelques centaines de kilo-octets sur une grosse bibliothèque —, mais on
// ne garde le contenu d'aucune notice. Celles dont on a besoin se redemandent une à
// une, et elles sont aussi peu nombreuses que les ouvrages annotés. Le coût suit ce
// qu'on annote, pas ce qu'on possède.

import type { DatabaseSync } from "node:sqlite";
import type { ClientZotero } from "./client.ts";
import { rapatrierParCle } from "./cache.ts";
import { interpreter, type Interpretation } from "./annotations.ts";
import { ulid } from "../modele/id.ts";
import { plier, REGLE_VERSION } from "../typo/regles.ts";

export type Rapport = {
  annotations: number;
  citations: { total: number; creees: number; majes: number };
  commentaires: number;
  aConfirmer: number;
  formesAConfirmer: string[];
  sansObjet: number;
  orphelines: number;
  sources: number;
  ecrit: boolean;
};

type Filiation = { type: string; parent: string | null };

/** Lit la bibliothèque et rend ce qu'on y trouverait, sans rien écrire par défaut :
 *  un import doit pouvoir annoncer sa répartition avant d'agir. */
export async function importer(
  db: DatabaseSync, client: ClientZotero, bibliotheque: string,
  options: { ecrire?: boolean } = {},
): Promise<Rapport> {
  const ecrire = options.ecrire ?? false;
  const filiation = new Map<string, Filiation>();
  let annotations: Array<Record<string, unknown>> = [];

  for await (const page of client.items()) {
    // Une reprise repart de zéro : la passe abandonnée portait sur un état de la
    // bibliothèque qui n'existe plus.
    if (page.reprise > 0 && annotations.length && page.items.length) {
      const premier = (page.items[0] as { data?: { key?: string } }).data?.key;
      if (premier && filiation.has(premier)) { filiation.clear(); annotations = []; }
    }
    for (const brut of page.items) {
      const item = brut as { data?: Record<string, unknown> };
      const d = item.data ?? {};
      const cle = typeof d.key === "string" ? d.key : null;
      if (!cle) continue;
      filiation.set(cle, {
        type: String(d.itemType ?? ""),
        parent: typeof d.parentItem === "string" ? d.parentItem : null,
      });
      if (d.itemType === "annotation") annotations.push(d);
    }
  }

  const rapport: Rapport = {
    annotations: annotations.length,
    citations: { total: 0, creees: 0, majes: 0 }, commentaires: 0, aConfirmer: 0,
    formesAConfirmer: [], sansObjet: 0, orphelines: 0, sources: 0, ecrit: ecrire,
  };
  const formes = new Set<string>();
  const notices = new Set<string>();         // les notices qui SERAIENT sollicitées
  const sources = new Map<string, string>(); // clé de notice → identifiant d'édition

  for (const a of annotations) {
    const i: Interpretation = interpreter(a);
    if (i.sorte === "commentaire") { rapport.commentaires++; continue; }
    if (i.sorte === "sans objet") { rapport.sansObjet++; continue; }
    if (i.sorte === "à confirmer") {
      rapport.aConfirmer++;
      formes.add(String(a.annotationType ?? ""));
      continue;
    }

    // Deux sauts jusqu'à la notice. Une pièce jointe sans notice — un PDF déposé seul
    // dans la bibliothèque — donne une citation orpheline de source, ce qui est un
    // état prévu par le modèle et non une erreur.
    // Compté dans les deux modes. Ne l'incrémenter qu'à l'écriture faisait annoncer
    // zéro citation au mode qui existe précisément pour les annoncer.
    rapport.citations.total++;

    const piece = typeof a.parentItem === "string" ? filiation.get(a.parentItem) : undefined;
    const cleNotice = piece?.parent ?? null;
    if (!cleNotice) rapport.orphelines++;
    else notices.add(cleNotice);

    if (!ecrire) continue;

    let edition: string | undefined;
    if (cleNotice) {
      let deja = sources.get(cleNotice);
      if (!deja) {
        deja = (await rapatrierParCle(db, client, bibliotheque, cleNotice)).edition;
        sources.set(cleNotice, deja);
      }
      edition = deja;
    }
    // Zotero ne dit pas la langue d'un surlignage, mais il dit souvent celle de
    // l'ouvrage. Un surlignage dans un texte grec est du grec ; s'en tenir à
    // « indéterminé » rendrait inutile, sur tout l'import, le filtre par langue que
    // RCH-1 exige.
    const issue = ecrireCitation(db, String(a.key ?? ""), i, edition, langueDe(db, edition));
    rapport.citations[issue === "creee" ? "creees" : "majes"]++;
  }

  rapport.formesAConfirmer = [...formes];
  // Le nombre de sources vaut dans les deux modes : l'annonce doit dire combien
  // d'ouvrages seraient sollicités, pas combien l'ont été.
  rapport.sources = notices.size;
  return rapport;
}

/** Écrit, ou met à jour, la citation d'une annotation. L'idempotence tient à la clé de
 *  l'annotation : c'est elle qui porte l'identité, et non une reconnaissance de texte. */
export function ecrireCitation(
  db: DatabaseSync, cleAnnotation: string, i: Interpretation, edition?: string,
  langue = "und",
): "creee" | "maj" {
  if (i.sorte !== "citation" && i.sorte !== "à confirmer")
    throw new Error("seule une citation s'écrit comme telle");

  const existante = db.prepare(
    "SELECT id, passage_id FROM text_version WHERE origin = 'zotero_annotation' AND origin_key = ?")
    .get(cleAnnotation) as { id?: string; passage_id?: string } | undefined;

  db.exec("BEGIN");
  try {
    let version: string;
    if (existante?.id) {
      version = existante.id;
      // Réimporter met à jour, sans toucher au passage ni à ce qui aura été ajouté
      // localement autour.
      // La langue se rafraîchit aussi : une règle d'attribution améliorée doit pouvoir
      // se propager par une simple réimportation, sans reprise à la main.
      db.prepare(`UPDATE text_version SET text_raw = ?, locator = ?, locator_kind = ?,
                                          language = ?, edition_id = COALESCE(?, edition_id)
                   WHERE id = ?`)
        .run(i.texte, i.page ?? null, i.page ? "page" : null, langue, edition ?? null, version);
    } else {
      const passage = ulid();
      version = ulid();
      db.prepare("INSERT INTO passage (id, work_id) VALUES (?, (SELECT work_id FROM edition WHERE id = ?))")
        .run(passage, edition ?? null);
      db.prepare(`INSERT INTO text_version
                  (id, passage_id, role, language, text_raw, authority, origin, origin_key,
                   edition_id, locator, locator_kind, is_base)
                  VALUES (?,?,'original',?,?,?, 'zotero_annotation', ?, ?, ?, ?, 1)`)
        .run(version, passage, langue, i.texte, edition ? "published" : "unpublished_other",
             cleAnnotation, edition ?? null, i.page ?? null, i.page ? "page" : null);
    }

    db.prepare(`INSERT INTO text_version_fold (version_id, fold_key, rule_version) VALUES (?,?,?)
                ON CONFLICT (version_id) DO UPDATE SET fold_key = excluded.fold_key,
                  rule_version = excluded.rule_version,
                  computed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`)
      .run(version, plier(i.texte), REGLE_VERSION);

    db.prepare(`INSERT INTO zotero_annotation
                (version_id, forme, provenance, couleur, position_json, ordre)
                VALUES (?,?,?,?,?,?)
                ON CONFLICT (version_id) DO UPDATE SET forme = excluded.forme,
                  provenance = excluded.provenance, couleur = excluded.couleur,
                  position_json = excluded.position_json, ordre = excluded.ordre`)
      .run(version, i.forme, i.provenance, i.couleur, i.position, i.ordre);

    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return existante?.id ? "maj" : "creee";
}

/** La langue déclarée par la notice, quand elle en déclare une. Zotero l'écrit telle
 *  que l'utilisateur l'a saisie — « fr », « French », « grc » — donc on ne garde que ce
 *  qui ressemble à une étiquette de langue, plutôt que de deviner. */
export function langueDe(db: DatabaseSync, edition?: string): string {
  if (!edition) return "und";
  const l = db.prepare(`
    SELECT c.fields_json AS champs FROM edition e
      JOIN zotero_item_cache c ON c.zotero_library_id = e.zotero_library_id
                              AND c.zotero_item_key = e.zotero_item_key
     WHERE e.id = ?`).get(edition) as { champs?: string } | undefined;
  if (!l?.champs) return "und";
  try {
    const brut = (JSON.parse(l.champs) as { language?: unknown }).language;
    if (typeof brut !== "string") return "und";
    const etiquette = brut.trim();
    return /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(etiquette) ? etiquette.toLowerCase() : "und";
  } catch { return "und"; }
}

/** Le lien qui rouvre l'annotation dans Zotero. Dérivé de la clé, donc rien à stocker. */
export const lienZotero = (cleAnnotation: string): string =>
  `zotero://select/library/items/${cleAnnotation}`;

// ─── ligne de commande ────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { ouvrir, migrer } = await import("../modele/migrer.ts");
  const { ClientZotero } = await import("./client.ts");

  const args = process.argv.slice(2);
  const arg = (n: string) => { const i = args.indexOf(`--${n}`); return i > -1 ? args[i + 1] : undefined; };
  const bibliotheque = arg("bibliotheque");
  if (!bibliotheque) {
    console.error(
      "usage : importer --bibliotheque ID [--ecrire] [--base FICHIER]\n\n" +
      "  Sans --ecrire, rien n'est enregistré : la commande annonce seulement ce\n" +
      "  qu'elle ferait. C'est le mode par défaut, et c'est voulu — un import qui\n" +
      "  écrit avant d'avoir dit ce qu'il fait ne se relit pas.\n\n" +
      "  Aucune écriture n'est jamais faite dans Zotero.");
    process.exit(2);
  }

  const db = ouvrir(arg("base") ?? "sitacion.db");
  migrer(db);
  const client = new ClientZotero({ bibliotheque, cle: process.env.SITACION_ZOTERO_KEY });
  const r = await importer(db, client, bibliotheque, { ecrire: args.includes("--ecrire") });

  console.log([
    `Source        ${await client.source()}${client.recul ? "  (compteur reculé : relecture intégrale)" : ""}`,
    `Annotations   ${r.annotations}`,
    "",
    `  citations     ${r.citations.total}` +
      (r.ecrit ? `   (${r.citations.creees} créée(s), ${r.citations.majes} mise(s) à jour)` : ""),
    `  commentaires  ${r.commentaires}   — les mots du lecteur, jamais du texte cité`,
    `  sans objet    ${r.sansObjet}`,
    `  à confirmer   ${r.aConfirmer}` +
      (r.formesAConfirmer.length ? `   formes : ${r.formesAConfirmer.join(", ")}` : ""),
    "",
    `  sans source   ${r.orphelines}   — pièce jointe sans notice`,
    `  sources       ${r.sources}`,
    "",
    r.ecrit ? "Écrit." : "Rien n'a été écrit. Relancer avec --ecrire.",
  ].join("\n"));
  db.close();
}
