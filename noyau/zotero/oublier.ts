// ZOT-1 — retirer une bibliothèque entrée sous un mauvais nom.
//
// Écrit pour réparer un dégât précis : un numéro de compte fautif avait rempli la base
// sous une identité qui n'existe nulle part. Une notice Zotero est identifiée par
// (bibliothèque, clé d'item) ; changer le premier terme crée une seconde œuvre, une
// seconde édition et un second cache pour le même livre, sans que rien ne s'en
// aperçoive.
//
// Le geste reste utile au-delà de ce dégât : une bibliothèque de groupe qu'on quitte,
// un compte qu'on abandonne. Mais il ne s'improvise pas en SQL, à cause de
// l'invariant 5 — rien ne se supprime en cascade depuis une source externe.
//
// D'où la règle de cette commande : elle REFUSE tant qu'une citation pend encore de
// ces éditions. Effacer ne doit jamais être le moyen de découvrir ce qu'on perdait.

import type { DatabaseSync } from "node:sqlite";

export type Bilan = {
  notices: number;
  editions: number;
  /** Les œuvres qui ne servaient qu'à ces éditions. Celles qu'un passage utilise
   *  encore ne sont jamais comptées ici : elles restent. */
  oeuvres: number;
  /** Ce qui bloque : des citations pendent encore de ces éditions. */
  citations: number;
  synchro: number;
  ecrit: boolean;
};

const compte = (db: DatabaseSync, sql: string, ...p: unknown[]): number =>
  Number((db.prepare(sql).get(...p as never[]) as { n: number }).n);

/** Ce qu'on retirerait, ou ce qu'on a retiré. Sans `ecrire`, rien n'est touché. */
export function oublier(
  db: DatabaseSync, bibliotheque: string, options: { ecrire?: boolean } = {},
): Bilan {
  const citations = compte(db, `
    SELECT count(*) AS n FROM text_version v JOIN edition e ON e.id = v.edition_id
     WHERE e.zotero_library_id = ?`, bibliotheque);

  // Une œuvre ne part que si elle ne sert plus à rien d'autre : aucun passage, et
  // aucune édition en dehors de celles qu'on retire.
  const oeuvresSql = `
    SELECT w.id FROM work w
     WHERE EXISTS (SELECT 1 FROM edition e WHERE e.work_id = w.id AND e.zotero_library_id = ?)
       AND NOT EXISTS (SELECT 1 FROM passage p WHERE p.work_id = w.id)
       AND NOT EXISTS (SELECT 1 FROM edition e WHERE e.work_id = w.id
                                             AND e.zotero_library_id IS NOT ?)`;

  const bilan: Bilan = {
    notices: compte(db, "SELECT count(*) AS n FROM zotero_item_cache WHERE zotero_library_id = ?", bibliotheque),
    editions: compte(db, "SELECT count(*) AS n FROM edition WHERE zotero_library_id = ?", bibliotheque),
    oeuvres: db.prepare(oeuvresSql).all(bibliotheque, bibliotheque).length,
    citations,
    synchro: compte(db, "SELECT count(*) AS n FROM zotero_sync_state WHERE zotero_library_id = ?", bibliotheque),
    ecrit: false,
  };

  // Le refus est le comportement par défaut, et il ne s'outrepasse pas par un drapeau :
  // la manœuvre à faire est de réimporter sous le bon nom, après quoi plus rien ne pend.
  if (!options.ecrire || citations > 0) return bilan;

  db.exec("BEGIN");
  try {
    const oeuvres = db.prepare(oeuvresSql).all(bibliotheque, bibliotheque)
      .map((l) => String((l as { id: unknown }).id));
    db.prepare("DELETE FROM edition WHERE zotero_library_id = ?").run(bibliotheque);
    for (const w of oeuvres) db.prepare("DELETE FROM work WHERE id = ?").run(w);
    db.prepare("DELETE FROM zotero_item_cache WHERE zotero_library_id = ?").run(bibliotheque);
    db.prepare("DELETE FROM zotero_sync_state WHERE zotero_library_id = ?").run(bibliotheque);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  bilan.ecrit = true;
  return bilan;
}

// ─── ligne de commande ────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { ouvrir, migrer } = await import("../modele/migrer.ts");

  const args = process.argv.slice(2);
  const arg = (n: string) => { const i = args.indexOf(`--${n}`); return i > -1 ? args[i + 1] : undefined; };
  const bibliotheque = arg("bibliotheque");
  if (!bibliotheque || args.includes("--help")) {
    console.error(
      "usage : oublier --bibliotheque ID [--ecrire] [--base FICHIER]\n\n" +
      "  Retire de la base les notices, éditions et œuvres d'une bibliothèque Zotero\n" +
      "  — par exemple une entrée sous un numéro fautif.\n\n" +
      "  Sans --ecrire, rien n'est touché : la commande dit ce qu'elle retirerait.\n" +
      "  Elle refuse tant qu'une citation pend encore de ces éditions : réimporter\n" +
      "  d'abord sous le bon numéro, les citations suivront, et il ne restera que\n" +
      "  les notices à retirer.\n\n" +
      "  Aucune écriture n'est faite dans Zotero, et aucune citation n'est jamais\n" +
      "  supprimée par cette commande.");
    process.exit(2);
  }

  const db = ouvrir(arg("base") ?? "sitacion.db");
  migrer(db);
  const b = oublier(db, bibliotheque, { ecrire: args.includes("--ecrire") });

  console.log([
    `Bibliothèque  ${bibliotheque}`,
    `  notices       ${b.notices}`,
    `  éditions      ${b.editions}`,
    `  œuvres        ${b.oeuvres}   — seulement celles qu'aucun passage n'utilise`,
    `  synchro       ${b.synchro}`,
    "",
  ].join("\n"));

  if (b.citations > 0) {
    console.error([
      `${b.citations} citation(s) pendent encore de ces éditions : rien n'a été retiré.`,
      "Les supprimer leur ferait perdre leur source, et l'invariant 5 l'interdit.",
      "Réimporter d'abord sous le bon numéro — les citations suivront les nouvelles",
      "notices —, puis relancer cette commande.",
    ].join("\n"));
    db.close();
    process.exit(1);
  }
  console.log(b.ecrit ? "Retiré." : "Rien n'a été retiré. Relancer avec --ecrire.");
  db.close();
}
