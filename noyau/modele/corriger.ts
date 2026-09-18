// MOD-1 — recouper une citation.
//
// Le geste que la première citation importée a réclamé sur-le-champ : un surlignage
// de PDF commence et finit là où la souris a relâché, très souvent au milieu d'un
// mot. Le texte est fidèle au geste ; il n'est pas citable pour autant.
//
// Une commande plutôt qu'un `UPDATE` à la main, pour trois raisons qui sont les
// mêmes que celles de la saisie : la clé de repli doit se recalculer dans la foulée,
// sans quoi la citation devient introuvable par ses propres mots ; sous `cmd`, une
// longue phrase accentuée passe mal en argument et bien par un fichier ou l'entrée
// standard ; et tout ce qui est dans le noyau s'exerce en ligne de commande.
//
// Ce que la commande NE touche pas : `zotero_annotation.texte_importe`, qui garde ce
// que Zotero avait donné. C'est précisément ce qui fait qu'une réimportation
// reconnaîtra la correction au lieu de l'écraser.

import type { DatabaseSync } from "node:sqlite";
import { plier, REGLE_VERSION } from "../typo/regles.ts";

export type Correction = { avant: string; apres: string; importe: string | null };

export class Introuvable extends Error {}
export class RienAFaire extends Error {}

/** Ce que Zotero avait donné pour cette version, ou rien si elle n'en vient pas. */
export function texteImporte(db: DatabaseSync, version: string): string | null {
  const l = db.prepare("SELECT texte_importe t FROM zotero_annotation WHERE version_id = ?")
    .get(version) as { t?: string | null } | undefined;
  return l?.t ?? null;
}

/** Réécrit le texte d'une version et recalcule sa clé de repli. Le reste de la
 *  citation — passage, adresse, page, source — n'est pas concerné : on recoupe une
 *  phrase, on ne la déplace pas. */
export function corriger(db: DatabaseSync, version: string, texte: string): Correction {
  const nouveau = texte.trim();
  if (!nouveau) throw new RienAFaire("un texte vide n'est pas une correction");

  const ligne = db.prepare(`
    SELECT v.text_raw AS avant, za.texte_importe AS importe
      FROM text_version v
      LEFT JOIN zotero_annotation za ON za.version_id = v.id
     WHERE v.id = ?`).get(version) as { avant?: string; importe?: string | null } | undefined;
  if (!ligne) throw new Introuvable(`aucune citation ne porte l'identifiant ${version}`);
  if (ligne.avant === nouveau) throw new RienAFaire("le texte est déjà celui-là");

  db.exec("BEGIN");
  try {
    db.prepare("UPDATE text_version SET text_raw = ? WHERE id = ?").run(nouveau, version);
    // Le déclencheur a effacé la clé au changement du texte ; on la repose aussitôt,
    // pour que la citation reste retrouvable sans attendre une passe d'indexation.
    db.prepare(`INSERT INTO text_version_fold (version_id, fold_key, rule_version) VALUES (?,?,?)
                ON CONFLICT (version_id) DO UPDATE SET fold_key = excluded.fold_key,
                  rule_version = excluded.rule_version,
                  computed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`)
      .run(version, plier(nouveau), REGLE_VERSION);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return { avant: String(ligne.avant), apres: nouveau, importe: ligne.importe ?? null };
}

// ─── ligne de commande ────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { ouvrir, migrer } = await import("./migrer.ts");
  const { retrouver } = await import("./saisie.ts");
  const { texteEntrant, EntreeIllisible } = await import("./entree.ts");

  const args = process.argv.slice(2);
  const arg = (n: string) => { const i = args.indexOf(`--${n}`); return i > -1 ? args[i + 1] : undefined; };

  const base = arg("base") ?? "sitacion.db";
  const version = arg("version");
  const trouve = arg("trouve");
  const revenir = args.includes("--depuis-zotero");
  let texte = "";
  let plainte: string | null = null;
  // `--depuis-zotero` fournit son propre texte : ne rien lire, et surtout pas
  // l'entrée standard.
  if (!revenir && (version || trouve) && !args.includes("--help")) {
    try { texte = texteEntrant(arg); }
    catch (e) {
      if (!(e instanceof EntreeIllisible)) throw e;
      plainte = e.message;
    }
  }

  if (plainte) { console.error(plainte); process.exit(2); }
  if ((!version && !trouve) || (!texte && !revenir) || args.includes("--help")) {
    console.error(
      // Pas de chevrons dans les exemples : sous `cmd`, « < » et « > » sont des
      // redirections, et un exemple copié tel quel va chercher un fichier.
      "usage : corriger --trouve \"mots\" --texte \"la phrase recoupée\"\n" +
      "        corriger --version IDENTIFIANT [options]\n\n" +
      "  Recoupe le texte d'une citation. Un surlignage de PDF s'arrête là où la\n" +
      "  souris a relâché ; c'est ici qu'on lui rend ses limites de phrase.\n\n" +
      "  --trouve \"mots\"   désigne la citation comme `trouver` ; refuse si plusieurs\n" +
      "                    répondent, et les liste avec leur identifiant\n" +
      "  --version ID      la désigne sans ambiguïté\n" +
      "  --texte \"...\"     le nouveau texte ; sinon --fichier CHEMIN, sinon l'entrée\n" +
      "                    standard — préférable pour une longue phrase accentuée\n" +
      "  --depuis-zotero   remet le texte que Zotero avait donné, et lève le\n" +
      "                    signalement s'il y en avait un ; annule donc la correction\n" +
      "  --base FICHIER    défaut : sitacion.db\n\n" +
      "  Rien n'est écrit dans Zotero, et ce que Zotero avait donné reste gardé : la\n" +
      "  réimportation reconnaîtra la correction au lieu de l'écraser.");
    process.exit(2);
  }

  const db = ouvrir(base);
  migrer(db);

  let cible = version;
  if (!cible) {
    // Une liste incomplète donnée pour entière est ce que l'invariant 7 interdit.
    const alerte = (await import("./indexer.ts")).avertirIndex(db);
    if (alerte) console.error(`${alerte}\n`);
    const candidates = retrouver(db, trouve!);
    if (candidates.length === 0) {
      console.error(`Rien pour « ${trouve} ».`);
      process.exit(1);
    }
    if (candidates.length > 1) {
      // Corriger « la première qui répond » écraserait la mauvaise sans le dire.
      console.error(`${candidates.length} citations répondent à « ${trouve} ». Préciser --version :\n`);
      // Le « … » ne se met que s'il y a vraiment une suite : une citation courte
      // affichée comme tronquée ferait chercher un texte qui n'existe pas.
      for (const c of candidates)
        console.error(`  ${c.version}  ${c.texte.slice(0, 70)}${c.texte.length > 70 ? "…" : ""}`);
      process.exit(1);
    }
    cible = candidates[0].version;
  }

  let voulu = texte;
  if (revenir) {
    const donne = texteImporte(db, cible);
    if (donne === null) {
      console.error("cette citation ne vient pas d'une annotation Zotero : rien à remettre.");
      process.exit(1);
    }
    voulu = donne;
  }

  try {
    const { avant, apres, importe } = corriger(db, cible, voulu);
    console.log([
      `avant   ${avant}`,
      `après   ${apres}`,
      ...(importe === null ? []
        : importe === apres
        ? ["", "C'est de nouveau le texte de Zotero : la réimportation reprend la main."]
        : ["", `Zotero avait donné : ${importe}`,
           "Gardé tel quel. La réimportation laissera ta version, et signalera si",
           "l'annotation change de son côté.",
           "Revenir à celui de Zotero : rejouer avec --depuis-zotero."]),
    ].join("\n"));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
  db.close();
}
