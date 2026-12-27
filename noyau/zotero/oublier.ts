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
//
// ─── Ce que la migration 013 a changé ────────────────────────────────────────
//
// La manœuvre écrite ici disait : « réimporter sous le bon numéro, les citations
// suivront ». Elles suivaient parce que l'identité d'une citation importée ignorait sa
// bibliothèque — donc la réimportation RETROUVAIT la ligne du mauvais numéro et la
// déplaçait. C'était commode, et c'était le défaut : deux bibliothèques distinctes dont
// deux annotations partagent une clé s'écrasaient de la même façon, en silence.
//
// L'identité porte désormais la bibliothèque. La réimportation crée donc une citation
// NEUVE sous le bon numéro, et laisse l'ancienne là où elle est. Ce qui restait à faire
// se fait par un geste nommé : `--avec-citations` supprime les citations du mauvais
// numéro, une par une, en passant par `supprimer` — donc avec ses garanties, dont le
// refus de toucher à une citation employée dans un travail.
//
// Ce n'est pas une cascade : rien ne se déclenche depuis Zotero. C'est quelqu'un qui
// désigne une bibliothèque et dit qu'elle n'aurait jamais dû exister.

import type { DatabaseSync } from "node:sqlite";
import { oublierEtat } from "./etat.ts";
import { supprimer } from "../modele/supprimer.ts";
import { commencer } from "../modele/transaction.ts";
import { lirePortee } from "./cache.ts";

export type Bilan = {
  notices: number;
  editions: number;
  /** Les œuvres qui ne servaient qu'à ces éditions. Celles qu'un passage utilise
   *  encore ne sont jamais comptées ici : elles restent. */
  oeuvres: number;
  /** Ce qui bloque : des citations pendent encore de ces éditions. Avec
   *  `avecCitations`, ce n'est plus un blocage mais un compte de ce qui part. */
  citations: number;
  /** Celles que `supprimer` a refusé de toucher : un usage les emploie. Elles restent,
   *  et le reste de la bibliothèque aussi — on ne retire pas à moitié. */
  retenues: number;
  synchro: number;
  ecrit: boolean;
};

const compte = (db: DatabaseSync, sql: string, ...p: unknown[]): number =>
  Number((db.prepare(sql).get(...p as never[]) as { n: number }).n);

/** Ce qu'on retirerait, ou ce qu'on a retiré. Sans `ecrire`, rien n'est touché. */
export function oublier(
  db: DatabaseSync, bibliotheque: string,
  options: { ecrire?: boolean; avecCitations?: boolean } = {},
): Bilan {
  // `bibliotheque` est une portée : `2979700`, ou `groups/4321`. Les éditions et le cache
  // portent le type et le numéro chacun dans sa colonne ; l'état de synchronisation, la
  // portée entière.
  const { type, id } = lirePortee(bibliotheque);
  const citations = compte(db, `
    SELECT count(*) AS n FROM text_version v JOIN edition e ON e.id = v.edition_id
     WHERE e.zotero_library_type = ? AND e.zotero_library_id = ?`, type, id);

  // Une œuvre ne part que si elle ne sert plus à rien d'autre : aucun passage qui lui
  // survive, et aucune édition en dehors de celles qu'on retire.
  //
  // « qui lui survive » : avec `--avec-citations`, les passages dont TOUTES les versions
  // pendent de cette bibliothèque s'en vont avec elles. Les compter comme bloquants
  // ferait annoncer zéro œuvre libérée puis en libérer une — une annonce qui ne
  // ressemble pas à ce qui va se passer ne sert à rien.
  const oeuvresSql = `
    SELECT w.id FROM work w
     WHERE EXISTS (SELECT 1 FROM edition e WHERE e.work_id = w.id AND e.zotero_library_type = ? AND e.zotero_library_id = ?)
       AND NOT EXISTS (
             SELECT 1 FROM passage p
              WHERE p.work_id = w.id
                AND (? = 0
                     OR EXISTS (SELECT 1 FROM text_version v2
                                 WHERE v2.passage_id = p.id
                                   AND (v2.edition_id IS NULL
                                        OR v2.edition_id NOT IN (SELECT id FROM edition
                                                                  WHERE zotero_library_type = ? AND zotero_library_id IS ?)))))
       AND NOT EXISTS (SELECT 1 FROM edition e WHERE e.work_id = w.id
                                             AND NOT (e.zotero_library_type IS ? AND e.zotero_library_id IS ?))`;
  const avec = options.avecCitations ? 1 : 0;

  const bilan: Bilan = {
    notices: compte(db, "SELECT count(*) AS n FROM zotero_item_cache WHERE zotero_library_type = ? AND zotero_library_id = ?", type, id),
    editions: compte(db, "SELECT count(*) AS n FROM edition WHERE zotero_library_type = ? AND zotero_library_id = ?", type, id),
    oeuvres: db.prepare(oeuvresSql).all(type, id, avec, type, id, type, id).length,
    citations,
    retenues: 0,
    synchro: compte(db, "SELECT count(*) AS n FROM zotero_sync_state WHERE zotero_library_id = ?", bibliotheque),
    ecrit: false,
  };

  // Le refus reste le comportement par défaut. Ce qui l'outrepasse n'est pas un drapeau
  // de commodité : c'est un geste qui NOMME ce qu'il supprime, et qui passe par
  // `supprimer` pour ne perdre aucune de ses garanties.
  if (!options.ecrire || (citations > 0 && !options.avecCitations)) return bilan;

  if (citations > 0) {
    const versions = db.prepare(`
      SELECT v.id FROM text_version v JOIN edition e ON e.id = v.edition_id
       WHERE e.zotero_library_type = ? AND e.zotero_library_id = ?`).all(type, id)
      .map((l) => String((l as { id: unknown }).id));
    for (const v of versions) {
      const c = supprimer(db, v, { ecrire: true, raison: `bibliothèque ${bibliotheque} oubliée` });
      if (!c.ecrit) bilan.retenues++;
    }
    // Une seule citation retenue suffit à tout arrêter : retirer les éditions tout de
    // même la laisserait sans source, ce que l'invariant 4 refuse.
    if (bilan.retenues > 0) return bilan;
  }

  const transaction = commencer(db);
  try {
    // Recalculées ICI : les citations viennent de partir, donc des passages aussi, donc
    // des œuvres se sont libérées depuis le compte d'annonce.
    const oeuvres = db.prepare(oeuvresSql).all(type, id, 0, type, id, type, id)
      .map((l) => String((l as { id: unknown }).id));
    bilan.oeuvres = oeuvres.length;
    db.prepare("DELETE FROM edition WHERE zotero_library_type = ? AND zotero_library_id = ?").run(type, id);
    for (const w of oeuvres) db.prepare("DELETE FROM work WHERE id = ?").run(w);
    db.prepare("DELETE FROM zotero_item_cache WHERE zotero_library_type = ? AND zotero_library_id = ?").run(type, id);
    oublierEtat(db, bibliotheque);
    transaction.valider();
  } catch (e) {
    transaction.annuler();
    throw e;
  }
  bilan.ecrit = true;
  return bilan;
}

// ─── ligne de commande ────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("../modele/migrer.ts");

  const args = process.argv.slice(2);
  const { baseOuSortirNommee, lecteur, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE } = await import("../modele/entree.ts");
  refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE, "avec-citations", "bibliotheque", "groupe", "ecrire"],
    "l'oubli aurait visé une autre bibliothèque — et il détruit.");
  const arg = lecteur(args);
  const compteZ = arg("bibliotheque");
  const groupe = arg("groupe");
  if (compteZ && groupe) {
    console.error("--bibliotheque et --groupe s'excluent : une commande oublie une bibliothèque.");
    process.exit(2);
  }
  const { nomDeLaPortee } = await import("./cache.ts");
  const bibliotheque = groupe ? nomDeLaPortee({ type: "groups", id: groupe }) : compteZ;
  if (!bibliotheque || drapeau(args, "help")) {
    console.error(
      "usage : oublier --bibliotheque ID [--ecrire] [--base FICHIER]\n" +
      "        oublier --groupe ID [--ecrire] [--base FICHIER]\n\n" +
      "  Retire de la base les notices, éditions et œuvres d'une bibliothèque Zotero\n" +
      "  — par exemple une entrée sous un numéro fautif.\n\n" +
      "  Sans --ecrire, rien n'est touché : la commande dit ce qu'elle retirerait.\n" +
      "  Elle refuse tant qu'une citation pend encore de ces éditions.\n\n" +
      "  --avec-citations  supprime aussi ces citations, une par une, avec les\n" +
      "                    garanties de `supprimer` : une citation employée dans un\n" +
      "                    chantier arrête tout, et l'annotation d'origine est écartée\n" +
      "                    pour que l'import ne la ramène pas.\n" +
      "                    À réserver au numéro fautif, dont les citations existent\n" +
      "                    déjà en double sous le bon numéro.\n\n" +
      "  Aucune écriture n'est faite dans Zotero.");
    process.exit(2);
  }

  const db = baseOuSortirNommee(arg("base"));
  migrer(db);
  const b = oublier(db, bibliotheque, {
    ecrire: drapeau(args, "ecrire"), avecCitations: drapeau(args, "avec-citations"),
  });

  console.log([
    `Bibliothèque  ${bibliotheque}`,
    `  notices       ${b.notices}`,
    `  éditions      ${b.editions}`,
    `  œuvres        ${b.oeuvres}   — seulement celles que plus aucun passage n'utiliserait`,
    `  synchro       ${b.synchro}`,
    `  citations     ${b.citations}` +
      (b.citations && drapeau(args, "avec-citations")
        ? (b.ecrit ? "   — supprimées avec la bibliothèque, à la demande"
                   : "   — elles partiraient avec la bibliothèque, à la demande")
        : ""),
    "",
  ].join("\n"));

  if (b.retenues > 0) {
    console.error([
      `${b.retenues} citation(s) sont retenues : rien n'a été retiré.`,
      "Une citation qu'un usage emploie ne s'efface pas sous le chantier qui l'emploie,",
      "et une version dont une autre dérive ne s'efface pas sous sa dérivée.",
      "Les passer une à une par `npm run supprimer`, qui dit ce qui retient chacune.",
    ].join("\n"));
    db.close();
    process.exit(1);
  }

  if (b.citations > 0 && !drapeau(args, "avec-citations")) {
    console.error([
      `${b.citations} citation(s) pendent encore de ces éditions : rien n'a été retiré.`,
      "Les retirer leur ferait perdre leur source, et l'invariant 4 veut qu'une citation",
      "puisse toujours dire d'où elle vient.",
      "",
      "Si ce numéro est le fautif et que tu as déjà réimporté sous le bon, ces citations",
      "existent en double : les supprimer avec la bibliothèque se demande par",
      `    npm run oublier -- ${groupe ? `--groupe ${groupe}` : `--bibliotheque ${bibliotheque}`} --avec-citations --ecrire`,
    ].join("\n"));
    db.close();
    process.exit(1);
  }
  console.log(b.ecrit ? "Retiré." : "Rien n'a été retiré. Relancer avec --ecrire.");
  db.close();
}
