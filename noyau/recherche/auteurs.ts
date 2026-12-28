// RCH-1 — les auteurs qu'on parcourt : les nôtres, et ceux que donnent les notices Zotero.
//
// Un livre de Zotero n'a pas d'auteur À NOUS : la notice le porte, et la colonne « auteur » le
// lit dans le cache. La liste des auteurs, elle, ne connaissait que les nôtres, et une citation
// de Zotero n'y était nulle part. Ils se lisent ici de la même façon que dans la colonne, à
// chaque demande et sans rien recopier : le cache n'est pas une source de vérité
// (invariant 4), et un nom corrigé dans Zotero change ici au même moment.

import type { DatabaseSync } from "node:sqlite";
import { plier } from "../typo/regles.ts";
import { trier } from "../typo/collation.ts";
import { citationsParAuteur, personnes, type Personne } from "../modele/oeuvres.ts";
import { auteursDeNotice } from "./colonnes.ts";

/** Un auteur que seule une notice connaît se désigne par son nom replié : il n'a pas de
 *  personne chez nous. Le jour où il en a une, l'identifiant la retrouve. */
const PAR_NOM = "nom:";

/** Le passage de `v` n'a aucun auteur à nous : c'est alors la notice qui le nomme. */
const SANS_LES_NOTRES = `NOT EXISTS (
  SELECT 1 FROM work_creator wc WHERE wc.role = 'author' AND wc.work_id = coalesce(
    (SELECT work_id FROM passage WHERE id = v.passage_id), (SELECT work_id FROM edition WHERE id = v.edition_id)))`;

function lesNotices(db: DatabaseSync) {
  const gens = personnes(db);
  const parNom = new Map<string, Personne>();
  for (const p of gens) if (!parNom.has(plier(p.tri))) parNom.set(plier(p.tri), p);
  const deCle = (cle: string) => parNom.get(cle)?.id ?? PAR_NOM + cle;
  const noms = new Map<string, Personne>();
  const parEdition = new Map<string, Set<string>>();
  const lignes = db.prepare(`
    SELECT e.id, z.fields_json AS fiche FROM edition e JOIN zotero_item_cache z
        ON z.zotero_library_type = e.zotero_library_type AND z.zotero_library_id = e.zotero_library_id
       AND z.zotero_item_key = e.zotero_item_key`).all() as Array<{ id: string; fiche: string }>;
  for (const l of lignes)
    for (const n of auteursDeNotice(l.fiche)) {
      const cle = plier(n.tri);
      if (!cle) continue;
      const id = deCle(cle);
      if (id.startsWith(PAR_NOM) && !noms.has(id)) noms.set(id, { id, nom: n.nom, tri: n.tri });
      parEdition.set(l.id, (parEdition.get(l.id) ?? new Set()).add(id));
    }
  return { gens, noms, parEdition,
    resoudre: (id: string) => (id.startsWith(PAR_NOM) ? deCle(id.slice(PAR_NOM.length)) : id) };
}

/** Les auteurs d'au moins une citation, avec leur compte : celui qu'un clic rend. */
export function auteursCites(db: DatabaseSync, langue = "fr"): Array<Personne & { citations: number }> {
  const { gens, noms, parEdition } = lesNotices(db);
  const comptes = citationsParAuteur(db);
  const passages = new Map<string, Set<string>>();
  for (const l of db.prepare(`SELECT v.passage_id AS p, v.edition_id AS e FROM text_version v
      JOIN edition ed ON ed.id = v.edition_id
     WHERE ed.zotero_item_key IS NOT NULL AND ${SANS_LES_NOTRES}`).all() as Array<{ p: string; e: string }>)
    for (const id of parEdition.get(l.e) ?? [])
      passages.set(id, (passages.get(id) ?? new Set()).add(l.p));
  const compte = (id: string) => (comptes.get(id) ?? 0) + (passages.get(id)?.size ?? 0);
  return trier([...gens, ...noms.values()].map((x) => ({ ...x, citations: compte(x.id) }))
    .filter((x) => x.citations), langue, (x) => x.tri);
}

/** La condition « d'un de ces auteurs » sur la version `v`. */
export function sqlDesAuteurs(db: DatabaseSync, ids: readonly string[]): { sql: string; valeurs: string[] } {
  const { parEdition, resoudre } = lesNotices(db);
  const voulus = new Set(ids.map(resoudre));
  const editions = [...parEdition].filter(([, a]) => [...a].some((x) => voulus.has(x))).map(([e]) => e);
  const trous = (l: readonly unknown[]) => l.map(() => "?").join(", ");
  // Par l'œuvre, et pour le rôle d'AUTEUR seulement : un éditeur scientifique n'est pas
  // l'auteur du texte cité, et le traducteur pend de la version, pas de l'œuvre.
  const notres = `v.passage_id IN (SELECT p.id FROM passage p
                                JOIN work_creator wc ON wc.work_id = p.work_id
                               WHERE wc.role = 'author' AND wc.person_id IN (${trous([...voulus])}))`;
  // Le livre d'une AUTRE version de la citation compte aussi : l'auteur est au passage, et
  // un filtre de langue ne doit pas le lui ôter.
  const notices = `v.passage_id IN (SELECT v.passage_id FROM text_version v
                               WHERE v.edition_id IN (SELECT value FROM json_each(?)) AND ${SANS_LES_NOTRES})`;
  return editions.length
    ? { sql: `(${notres} OR ${notices})`, valeurs: [...voulus, JSON.stringify(editions)] }
    : { sql: notres, valeurs: [...voulus] };
}

/** Ceux de ces identifiants que ni nos personnes ni les notices ne connaissent plus. */
export function auteursPerdus(db: DatabaseSync, ids: readonly string[]): string[] {
  if (!ids.length) return [];
  const { gens, noms, resoudre } = lesNotices(db);
  const connus = new Set([...gens.map((p) => p.id), ...noms.keys()]);
  return ids.filter((i) => !connus.has(resoudre(i)));
}

/** L'auteur de ce nom, tel qu'il s'écrit dans la liste ou en toutes lettres. */
export const auteurDeLibelle = (db: DatabaseSync, nom: string): Personne | null =>
  auteursCites(db).find((a) => a.nom === nom || a.tri === nom || a.id === nom) ?? null;
