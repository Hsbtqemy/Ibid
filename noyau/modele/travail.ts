// REN-2 — ce qu'un travail cite, dans l'ordre où il le cite.
//
// UN TROISIÈME MODULE, et pas par goût du rangement. `collections.ts` tient les usages,
// `saisie.ts` tient les versions et sait les rendre ; faire que l'un importe l'autre
// ferme un cycle — `collections.ts` charge `designer.ts` pour sa ligne de commande, et
// `designer.ts` charge `saisie.ts`. Le cycle ne se voit ni au typecheck ni dans les
// essais de fonctions : la commande `ranger` se contentait de ne jamais rendre la main,
// sur un « Detected unsettled top-level await ». C'est l'essai qui LANCE les seize
// commandes qui l'a attrapé.
//
// Cette fonction n'appartient donc à aucun des deux : elle les joint.

import type { DatabaseSync } from "node:sqlite";
import { contenu } from "./collections.ts";
import { parVersion, type Trouvee } from "./saisie.ts";

/** Ce qu'un TRAVAIL cite, dans l'ordre de ses usages. */
export type Citees = {
  trouvees: Trouvee[];
  /** Les usages qui n'ont aucun texte à rendre. Rendus à part plutôt que sautés : un
   *  document plus court que le travail qu'il prétend porter est exactement le silence
   *  que ce dépôt poursuit. */
  sansTexte: string[];
};

/** Ce qu'une collection cite, dans l'ordre de ses usages — un document, et non une
 *  recherche.
 *
 *  La différence porte tout l'index locorum. Une recherche rend un passage UNE FOIS par
 *  version : c'est ce qu'il faut pour coller une citation. Un travail le rend autant de
 *  fois qu'il le CITE, et « trois fois le même endroit de la République » n'existe que
 *  par cette porte. L'index construit sur une recherche ne pouvait donc pas montrer ce
 *  pour quoi il existe.
 *
 *  Un usage sans version rendue retombe sur le texte de base du passage, comme le
 *  prévoit le schéma de `passage_use_version` : « liste vide : on retombe sur le texte
 *  de base du passage ». */
export function parCollection(db: DatabaseSync, collectionId: string): Citees {
  const repli = db.prepare(`SELECT id FROM text_version WHERE passage_id = ?
                             ORDER BY is_base DESC, created_at LIMIT 1`);
  const trouvees: Trouvee[] = [];
  const sansTexte: string[] = [];
  for (const u of contenu(db, collectionId)) {
    const versions = u.versions.length
      ? u.versions
      : [(repli.get(u.passage) as { id?: unknown } | undefined)?.id]
          .filter((v) => v !== undefined && v !== null).map(String);
    const avant = trouvees.length;
    for (const v of versions) {
      const t = parVersion(db, v);
      if (t) trouvees.push(t);
    }
    if (trouvees.length === avant) sansTexte.push(u.id);
  }
  return { trouvees, sansTexte };
}
