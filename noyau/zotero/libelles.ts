// ZOT-1 — recalculer les libellés d'édition à partir du cache.
//
// Le libellé d'une édition est une fonction pure des champs que Zotero nous a donnés,
// et ces champs sont déjà en base : le cache existe pour ça. Quand la règle qui les
// met en forme change — « (2021-11-22) » devenu « (2021) » —, la corriger ne doit pas
// demander de relire Zotero.
//
// C'est l'invariant 4 pris au sérieux. On tient un cache local précisément pour que la
// base ne soit pas muette quand Zotero est fermé ; une correction d'affichage qui
// exige de rouvrir Zotero contredit la raison d'être de ce cache.
//
// Rien ici ne touche à Zotero, ni ne redemande quoi que ce soit au réseau.

import type { DatabaseSync } from "node:sqlite";
import { libelle } from "./cache.ts";
import { commencer } from "../modele/transaction.ts";

export type Changement = { edition: string; avant: string; apres: string };

/** Ce qui changerait, ou ce qui a changé. Sans `ecrire`, rien n'est touché. */
export function relibeller(
  db: DatabaseSync, options: { ecrire?: boolean } = {},
): Changement[] {
  const lignes = db.prepare(`
    SELECT e.id, e.label AS avant, c.fields_json AS champs
      FROM edition e
      JOIN zotero_item_cache c ON c.zotero_library_type = e.zotero_library_type
                              AND c.zotero_library_id = e.zotero_library_id
                              AND c.zotero_item_key = e.zotero_item_key`).all();

  const changements: Changement[] = [];
  for (const l of lignes as Array<{ id: string; avant: string; champs: string }>) {
    let champs: Record<string, unknown>;
    // Un cache illisible n'est pas une raison d'échouer sur toute la base : on passe,
    // et le prochain rapatriement le remplacera.
    try { champs = JSON.parse(l.champs) as Record<string, unknown>; } catch { continue; }
    const apres = libelle(champs);
    if (apres !== l.avant) changements.push({ edition: String(l.id), avant: String(l.avant), apres });
  }

  if (!options.ecrire || !changements.length) return changements;

  const transaction = commencer(db);
  try {
    const poser = db.prepare("UPDATE edition SET label = ? WHERE id = ?");
    for (const c of changements) poser.run(c.apres, c.edition);
    transaction.valider();
  } catch (e) {
    transaction.annuler();
    throw e;
  }
  return changements;
}

// ─── ligne de commande ────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("../modele/migrer.ts");

  const args = process.argv.slice(2);
  const { baseOuSortirNommee, lecteur, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE } = await import("../modele/entree.ts");
  refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE, "ecrire"],
    "les libellés auraient été recalculés ailleurs, ou pas du tout.");
  const arg = lecteur(args);
  if (drapeau(args, "help")) {
    console.error(
      "usage : relibeller [--ecrire] [--base FICHIER]\n\n" +
      "  Recalcule les libellés d'édition à partir du cache Zotero déjà en base.\n" +
      "  Sert quand la règle d'affichage a changé : inutile de rouvrir Zotero, les\n" +
      "  champs sont là.\n\n" +
      "  Sans --ecrire, rien n'est touché : la commande montre ce qu'elle changerait.\n" +
      "  Aucun accès au réseau, aucune écriture dans Zotero.");
    process.exit(2);
  }

  const db = baseOuSortirNommee(arg("base"));
  migrer(db);
  const c = relibeller(db, { ecrire: drapeau(args, "ecrire") });

  if (!c.length) console.log("Tous les libellés sont à jour.");
  else {
    for (const x of c) console.log(`  ${x.avant}\n→ ${x.apres}\n`);
    console.log(c.length === 1 ? "1 libellé." : `${c.length} libellés.`);
    console.log(drapeau(args, "ecrire") ? "Écrit." : "Rien n'a été écrit. Relancer avec --ecrire.");
  }
  db.close();
}
