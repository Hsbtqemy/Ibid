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
import { contenu, sousTravaux, type Usage } from "./collections.ts";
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
/** Le texte de base d'un passage : ce qu'un usage rend quand il n'a choisi aucune
 *  version. Une fonction, parce que la carte de l'écran Chantiers et le document doivent
 *  montrer le même texte. */
export function versionDeRepli(db: DatabaseSync, passage: string): string | null {
  const l = db.prepare(`SELECT id FROM text_version WHERE passage_id = ?
                         ORDER BY is_base DESC, created_at LIMIT 1`).get(passage) as { id?: unknown } | undefined;
  return l?.id === undefined || l.id === null ? null : String(l.id);
}

/** Les usages d'un travail, et, sur demande, ceux de ses sous-travaux à la suite : une
 *  thèse rend d'abord ce qu'elle tient en propre, puis chaque chapitre dans l'ordre des
 *  chapitres, à toute profondeur. Le choix de mettre la thèse en tête est celui d'un
 *  document qu'on lit : ce qu'aucun chapitre n'a pris encore est l'introduction ou le
 *  reste, et le mettre à la fin le ferait passer pour une conclusion. */
function usagesDuDocument(db: DatabaseSync, collectionId: string, avecSousTravaux: boolean): Usage[] {
  const ici = contenu(db, collectionId);
  if (!avecSousTravaux) return ici;
  return [...ici, ...sousTravaux(db, collectionId).flatMap((c) => usagesDuDocument(db, c.id, true))];
}

export function parCollection(db: DatabaseSync, collectionId: string, o: { sousTravaux?: boolean } = {}): Citees {
  const trouvees: Trouvee[] = [];
  const sansTexte: string[] = [];
  // Un usage ÉCARTÉ n'est pas dans le document : c'est ce qu'écarter veut dire.
  for (const u of usagesDuDocument(db, collectionId, Boolean(o.sousTravaux)).filter((x) => !x.ecarteLe)) {
    const repli = u.versions.length ? null : versionDeRepli(db, u.passage);
    const versions = u.versions.length ? u.versions : repli ? [repli] : [];
    const avant = trouvees.length;
    for (const v of versions) {
      const t = parVersion(db, v);
      if (t) trouvees.push(t);
    }
    if (trouvees.length === avant) sansTexte.push(u.id);
  }
  return { trouvees, sansTexte };
}
