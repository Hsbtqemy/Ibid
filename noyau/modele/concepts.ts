// MOD-2 — les tags libres et le thésaurus.
//
// Une seule table, deux natures. Un tag libre est ce qu'on saisit à 23 h sans rien
// valider ; un nœud de thésaurus est contrôlé et hiérarchique. Les promouvoir de l'un
// vers l'autre ne déplace AUCUNE donnée — c'est une colonne qui change sur une ligne,
// et les affectations, qui pointent un identifiant, n'ont aucune raison de bouger.
//
// La recherche par tag remonte les descendants : chercher « rhétorique » doit rendre ce
// qui porte « métaphore », sans quoi un thésaurus ne sert à rien.

import type { DatabaseSync } from "node:sqlite";
import { ulid } from "./id.ts";
import { trier } from "../typo/collation.ts";

export type Nature = "free" | "thesaurus";

export type Concept = {
  id: string;
  label: string;
  /** La forme sur laquelle on trie, quand elle diffère du libellé — « Rhétorique, La »
   *  pour « La Rhétorique ». Par défaut c'est le libellé lui-même.
   *
   *  Ce n'est PAS une clé de collation : JavaScript n'en produit pas, et SQLite ne sait
   *  pas appeler ICU. C'est une forme à trier, et l'ordre se fait dans le noyau, après
   *  lecture — comme le dit `noyau/typo/collation.ts`. Ordonner en SQL placerait
   *  « Étude » après « Zèbre ». */
  sortLabel: string;
  nature: Nature;
  parent: string | null;
};

export class Introuvable extends Error {}
export class DejaPris extends Error {}
export class CycleRefuse extends Error {}
export class NatureRefusee extends Error {}

const lire = (db: DatabaseSync, id: string): Concept | null => {
  const l = db.prepare(
    "SELECT id, label, sort_label, nature, parent_id FROM concept WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  return l
    ? { id: String(l.id), label: String(l.label), sortLabel: String(l.sort_label),
        nature: l.nature as Nature,
        parent: l.parent_id === null || l.parent_id === undefined ? null : String(l.parent_id) }
    : null;
};

export function concept(db: DatabaseSync, id: string): Concept {
  const c = lire(db, id);
  if (!c) throw new Introuvable(`aucun concept ${id}`);
  return c;
}

/** Le concept qui porte ce libellé, ou rien. Le libellé est unique : deux tags du même
 *  nom seraient deux tags que rien ne distingue. */
export function parLibelle(db: DatabaseSync, label: string): Concept | null {
  const l = db.prepare("SELECT id FROM concept WHERE label = ?").get(label.trim()) as
    { id?: string } | undefined;
  return l?.id ? concept(db, String(l.id)) : null;
}

/** Crée un tag, ou rend celui qui porte déjà ce libellé.
 *
 *  Idempotent à dessein : la saisie rapide est le cas d'usage du tag libre, et
 *  s'interrompre parce qu'il existe déjà serait un obstacle là où l'on veut une
 *  soupape. */
export function creer(
  db: DatabaseSync, label: string,
  o: { nature?: Nature; parent?: string | null; sortLabel?: string } = {},
): Concept {
  const propre = label.trim();
  if (!propre) throw new DejaPris("un concept sans libellé n'en est pas un");
  const deja = parLibelle(db, propre);
  if (deja) return deja;

  const nature = o.nature ?? "free";
  const parent = o.parent ?? null;
  if (parent && nature !== "thesaurus")
    throw new NatureRefusee("un tag libre n'a pas de parent : la hiérarchie est au thésaurus");
  if (parent) concept(db, parent);

  const id = ulid();
  db.prepare(`INSERT INTO concept (id, label, sort_label, nature, parent_id)
              VALUES (?, ?, ?, ?, ?)`)
    .run(id, propre, (o.sortLabel ?? propre).trim() || propre, nature, parent);
  return concept(db, id);
}

/** Renomme, sans toucher à rien d'autre.
 *
 *  Les affectations pointent l'identifiant : c'est ce qui fait que renommer ne casse
 *  rien, et ce n'est pas une précaution du code mais une propriété de la forme des
 *  données. */
export function renommer(
  db: DatabaseSync, id: string, label: string, sortLabel?: string,
): Concept {
  const propre = label.trim();
  if (!propre) throw new DejaPris("un concept sans libellé n'en est pas un");
  concept(db, id);
  const autre = parLibelle(db, propre);
  if (autre && autre.id !== id)
    throw new DejaPris(`« ${propre} » est déjà porté par un autre concept`);
  db.prepare("UPDATE concept SET label = ?, sort_label = ? WHERE id = ?")
    .run(propre, (sortLabel ?? propre).trim() || propre, id);
  return concept(db, id);
}

/** La chaîne des ancêtres, du parent immédiat à la racine. */
export function ancetres(db: DatabaseSync, id: string): string[] {
  return db.prepare(`
    WITH RECURSIVE remontee(id) AS (
      SELECT parent_id FROM concept WHERE id = ?
      UNION
      SELECT c.parent_id FROM concept c JOIN remontee r ON c.id = r.id
    )
    SELECT id FROM remontee WHERE id IS NOT NULL`)
    .all(id).map((l) => String((l as { id: unknown }).id));
}

/** Le concept et tous ses descendants. C'est ce qui rend un thésaurus utile : chercher
 *  « rhétorique » doit rendre ce qui porte « métaphore ». */
export function descendants(db: DatabaseSync, id: string): string[] {
  return db.prepare(`
    WITH RECURSIVE sous(id) AS (
      SELECT id FROM concept WHERE id = ?
      UNION
      SELECT c.id FROM concept c JOIN sous s ON c.parent_id = s.id
    )
    SELECT id FROM sous`)
    .all(id).map((l) => String((l as { id: unknown }).id));
}

/** Promeut un tag libre en nœud de thésaurus, ou déplace un nœud existant.
 *
 *  Aucune affectation ne bouge : elles pointent l'identifiant, qui ne change pas. C'est
 *  la raison d'être de la table unique — deux tables auraient obligé à recréer la ligne
 *  ailleurs et à repointer tout ce qui la vise, opération qui perd des données le jour
 *  où elle est interrompue. */
export function promouvoir(db: DatabaseSync, id: string, parent: string | null = null): Concept {
  concept(db, id);
  if (parent) {
    concept(db, parent);
    if (parent === id) throw new CycleRefuse("un concept ne peut pas être son propre parent");
    // Le cycle long ne se voit pas d'un CHECK : une contrainte de table ne regarde
    // qu'une ligne. C'est donc ici qu'il se refuse, et une case le vérifie.
    if (descendants(db, id).includes(parent))
      throw new CycleRefuse(
        `${parent} descend de ${id} : le rattacher fermerait une boucle`);
  }
  db.prepare("UPDATE concept SET nature = 'thesaurus', parent_id = ? WHERE id = ?")
    .run(parent, id);
  return concept(db, id);
}

/** Affecte un concept à un passage. Idempotent. */
export function affecter(db: DatabaseSync, passage: string, conceptId: string): void {
  concept(db, conceptId);
  db.prepare(`INSERT INTO passage_concept (passage_id, concept_id) VALUES (?, ?)
              ON CONFLICT (passage_id, concept_id) DO NOTHING`)
    .run(passage, conceptId);
}

export function retirer(db: DatabaseSync, passage: string, conceptId: string): void {
  db.prepare("DELETE FROM passage_concept WHERE passage_id = ? AND concept_id = ?")
    .run(passage, conceptId);
}

/** Les passages portant ce concept — et, par défaut, ses descendants.
 *
 *  Le défaut est l'héritage, parce que c'est ce qu'on veut en cherchant. `strict` rend
 *  l'autre réponse, qui sert à savoir ce qui est affecté ICI et non plus bas. */
export function passages(
  db: DatabaseSync, conceptId: string, o: { strict?: boolean } = {},
): string[] {
  const ids = o.strict ? [conceptId] : descendants(db, conceptId);
  if (!ids.length) return [];
  return db.prepare(`
    SELECT DISTINCT passage_id FROM passage_concept
     WHERE concept_id IN (${ids.map(() => "?").join(", ")})
     ORDER BY passage_id`)
    .all(...ids as never[]).map((l) => String((l as { passage_id: unknown }).passage_id));
}

/** Les concepts d'un passage, dans l'ordre alphabétique d'une langue.
 *
 *  Le tri se fait APRÈS lecture, et non par un `ORDER BY` : SQLite ne sait pas appeler
 *  ICU, et son ordre binaire placerait « Étude » après « Zèbre ». C'est la conséquence
 *  que `noyau/typo/collation.ts` annonce, et voici le premier endroit où elle se paie. */
export function conceptsDe(db: DatabaseSync, passage: string, langue = "fr"): Concept[] {
  const lus = db.prepare(`
    SELECT c.id FROM passage_concept pc JOIN concept c ON c.id = pc.concept_id
     WHERE pc.passage_id = ?`)
    .all(passage).map((l) => concept(db, String((l as { id: unknown }).id)));
  return trier(lus, langue, (c) => c.sortLabel);
}

/** Tous les concepts, dans l'ordre alphabétique. */
export function tous(db: DatabaseSync, langue = "fr"): Concept[] {
  const lus = db.prepare("SELECT id FROM concept")
    .all().map((l) => concept(db, String((l as { id: unknown }).id)));
  return trier(lus, langue, (c) => c.sortLabel);
}
