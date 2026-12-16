// ZOT-2 — ce qui a disparu côté Zotero.
//
// L'invariant 5 en toutes lettres : « Rien ne se supprime en cascade depuis une source
// externe. Un item disparu côté Zotero laisse ses citations orphelines, jamais
// détruites. »
//
// Ce module ne supprime donc rien. Il MARQUE, et le marquage se lève tout seul quand
// l'item revient — un item déplacé dans la corbeille de Zotero puis restauré ne doit rien
// coûter à personne.
//
// ─── Ce qui n'est pas supprimé, et pourquoi ──────────────────────────────────
//
// Ni la notice en cache, ni l'édition. Les effacer paraîtrait cohérent — l'item n'existe
// plus — et ce serait l'erreur : l'invariant 4 dit que sans le cache, « une citation
// orpheline n'aurait plus de source à afficher ». Une citation dont l'item a disparu doit
// continuer de dire d'où elle vient, et ajouter que sa source n'est plus chez Zotero. Le
// contraire ne serait pas de la propreté, ce serait une perte.
//
// `edition_orphaned_at`, lui, est un autre fait : il marque les versions quand une
// ÉDITION est supprimée chez nous. Les deux ne se confondent pas.

import type { DatabaseSync } from "node:sqlite";
import { commencer } from "../modele/transaction.ts";
import { Refusable } from "../refus.ts";
import { lirePortee, nomDeLaPortee } from "./cache.ts";

export type Disparition = {
  cle: string;
  libelle: string | null;
  /** Combien de citations perdent leur source. C'est ce chiffre qui rend l'annonce
   *  actionnable : « 3 notices disparues » n'apprend rien, « dont une qui porte
   *   47 citations » oblige à regarder. */
  citations: number;
};

export class LectureVide extends Refusable {}

/** Le type et le numéro d'une portée, dans l'ordre où les requêtes les attendent.
 *  `bibliotheque` est partout ici une portée : `2979700`, ou `groups/4321`. */
const lieu = (bibliotheque: string): [string, string] => {
  const p = lirePortee(bibliotheque);
  return [p.type, p.id];
};

function decrire(db: DatabaseSync, bibliotheque: string, cles: readonly string[]): Disparition[] {
  return cles.map((cle) => {
    const e = db.prepare(
      "SELECT id, label FROM edition WHERE zotero_library_type = ? AND zotero_library_id = ? AND zotero_item_key = ?")
      .get(...lieu(bibliotheque), cle) as { id?: string; label?: string } | undefined;
    return {
      cle,
      libelle: e?.label ? String(e.label) : null,
      citations: e?.id
        ? Number((db.prepare("SELECT count(*) AS n FROM text_version WHERE edition_id = ?")
            .get(String(e.id)) as { n: number }).n)
        : 0,
    };
  });
}

/** Ce qui a disparu, et ce qui est revenu — sans rien écrire.
 *
 *  `vues` est l'ensemble des clés que la lecture a réellement rencontrées. Il faut qu'il
 *  soit COMPLET : comparer à une lecture partielle marquerait disparu ce qui est encore
 *  là, et l'annonce serait fausse dans le sens le plus alarmant. */
export function comparer(
  db: DatabaseSync, bibliotheque: string, vues: ReadonlySet<string>,
): { disparus: Disparition[]; revenus: string[] } {
  const enCache = db.prepare(
    "SELECT zotero_item_key AS cle, disappeared_at AS disparu FROM zotero_item_cache WHERE zotero_library_type = ? AND zotero_library_id = ?")
    .all(...lieu(bibliotheque)) as Array<{ cle: string; disparu: string | null }>;

  // La garde la plus importante du module. Une lecture qui ne rend rien — API coupée en
  // route, clé sans droits, bibliothèque vidée par erreur — ferait marquer TOUTE la base
  // comme disparue. Ce n'est pas un état qu'on rattrape en relançant : l'utilisateur
  // verrait toutes ses sources signalées perdues, et n'aurait aucune raison de croire
  // que c'est l'outil qui se trompe.
  //
  // Une bibliothèque réellement vidée existe, mais elle est rarissime et se répare en un
  // import de plus. L'inverse ne se répare pas en confiance.
  if (vues.size === 0 && enCache.length > 0)
    throw new LectureVide(
      `la lecture n'a rencontré aucun item, alors que ${enCache.length} notice(s) sont en ` +
      "cache pour cette bibliothèque.\nRien n'a été marqué : une lecture vide ne veut pas " +
      "dire que tout a disparu.");

  return {
    disparus: decrire(db, bibliotheque,
                      enCache.filter((l) => !l.disparu && !vues.has(String(l.cle))).map((l) => String(l.cle))),
    revenus: enCache.filter((l) => l.disparu && vues.has(String(l.cle))).map((l) => String(l.cle)),
  };
}

/** Marque ce qui a disparu, lève la marque de ce qui est revenu. Rend ce qui a changé. */
export function marquer(
  db: DatabaseSync, bibliotheque: string, vues: ReadonlySet<string>,
): { disparus: Disparition[]; revenus: string[] } {
  const bilan = comparer(db, bibliotheque, vues);
  if (!bilan.disparus.length && !bilan.revenus.length) return bilan;

  const transaction = commencer(db);
  try {
    const perdu = db.prepare(`UPDATE zotero_item_cache
                                 SET disappeared_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
                               WHERE zotero_library_type = ? AND zotero_library_id = ? AND zotero_item_key = ?`);
    for (const d of bilan.disparus) perdu.run(...lieu(bibliotheque), d.cle);
    // Le retour se lève ici, et pas seulement au rapatriement d'une notice : on ne
    // redemande que les notices dont on a besoin, donc un item revenu sans annotation
    // resterait marqué à tort.
    const revenu = db.prepare(`UPDATE zotero_item_cache SET disappeared_at = NULL
                                WHERE zotero_library_type = ? AND zotero_library_id = ? AND zotero_item_key = ?`);
    for (const cle of bilan.revenus) revenu.run(...lieu(bibliotheque), cle);
    transaction.valider();
  } catch (e) {
    transaction.annuler();
    throw e;
  }
  return bilan;
}

/** Ce qui est marqué disparu aujourd'hui, avec ce que ça coûte. */
export function disparus(db: DatabaseSync, bibliotheque?: string): Disparition[] {
  const lignes = bibliotheque
    ? db.prepare(`SELECT zotero_library_type AS t, zotero_library_id AS b, zotero_item_key AS cle
                    FROM zotero_item_cache
                   WHERE disappeared_at IS NOT NULL AND zotero_library_type = ? AND zotero_library_id = ?
                   ORDER BY zotero_item_key`).all(...lieu(bibliotheque))
    : db.prepare(`SELECT zotero_library_type AS t, zotero_library_id AS b, zotero_item_key AS cle
                    FROM zotero_item_cache
                   WHERE disappeared_at IS NOT NULL
                   ORDER BY zotero_library_type DESC, zotero_library_id, zotero_item_key`).all();
  return lignes.flatMap((l) => {
    const r = l as { t: string; b: string; cle: string };
    return decrire(db, nomDeLaPortee({ type: r.t === "groups" ? "groups" : "users", id: String(r.b) }),
                   [String(r.cle)]);
  });
}
