// ZOT-1 — rapatrier une source.
//
// Invariant 4 : Zotero fait foi pour les métadonnées bibliographiques, nous n'en
// tenons qu'un cache daté, en lecture seule, jamais réécrit vers lui. Ce module
// remplit ce cache et crée l'édition qui s'y adosse — rien de plus.
//
// Ce qu'il ne fait PAS, et volontairement : fusionner deux éditions qui désignent la
// même œuvre. Un item Zotero donne une édition et une œuvre ; rapprocher deux œuvres
// est le même geste humain que rapprocher deux passages, et il attend le même moment.

import type { DatabaseSync } from "node:sqlite";
import { ulid } from "../modele/id.ts";
import type { LecteurZotero } from "./lecteur.ts";
import type { Source as Voie } from "./etat.ts";
import { commencer } from "../modele/transaction.ts";

export type Source = { edition: string; work: string; label: string };

/** Le type d'une bibliothèque Zotero, tel que l'API l'écrit dans ses chemins : la
 *  bibliothèque personnelle d'un compte, ou celle d'un groupe. Un numéro seul ne dit
 *  pas laquelle — un compte et un groupe se numérotent chacun de leur côté. */
export type TypeDeBibliotheque = "users" | "groups";

/** La PORTÉE d'une bibliothèque : le nom sous lequel la base range ce qui en vient —
 *  `text_version.origin_scope`, `zotero_sync_state`, les annotations écartées.
 *
 *  La bibliothèque personnelle garde son numéro nu, `2979700`, comme avant que les
 *  groupes existent ici : ses lignes n'ont pas à changer de nom. Un groupe s'écrit
 *  `groups/4321`, comme dans le chemin de l'API, parce qu'un groupe et un compte se
 *  numérotent chacun de leur côté et qu'un numéro nu les confondrait. Le cache et les
 *  éditions, eux, portent le type dans sa propre colonne depuis la migration 032. */
export type Portee = { type: TypeDeBibliotheque; id: string };

export function nomDeLaPortee(p: Portee): string {
  return p.type === "groups" ? `groups/${p.id}` : p.id;
}

export function lirePortee(nom: string): Portee {
  const groupe = /^groups\/(.+)$/.exec(nom);
  return groupe ? { type: "groups", id: groupe[1]! } : { type: "users", id: nom };
}

/** Le CSL-JSON d'un item, extrait de la réponse de Zotero et rendu prêt à stocker.
 *
 *  Trois choses mesurées sur une réponse réelle, et dont aucune ne se devinait :
 *
 *    · `csljson` est une CHAÎNE contenant du JSON, pas un objet ;
 *    · elle contient un TABLEAU, même pour un item unique ;
 *    · l'`id` y est une URI — `http://zotero.org/users/2979700/items/ZHZ33PLC` — et
 *      non la clé nue. C'est pour ça qu'on passe par `include` : la clé reste à côté,
 *      dans la réponse, au lieu d'être à extraire d'une URI.
 *
 *  L'enveloppe de tableau ne se garde pas : la requête portait sur un item, le tableau
 *  est un artefact du point d'entrée. Un tableau qui n'a pas exactement un élément rend
 *  `null` — dont le cas normal est l'annotation, qui rend `[]` parce qu'elle n'a aucune
 *  forme bibliographique. */
export function extraireCsl(item: unknown): string | null {
  const brut = (item as { csljson?: unknown }).csljson;
  if (typeof brut !== "string" || !brut.trim()) return null;
  try {
    const lu: unknown = JSON.parse(brut);
    const un = Array.isArray(lu) ? (lu.length === 1 ? lu[0] : null) : lu;
    if (!un || typeof un !== "object") return null;
    return JSON.stringify(un);
  } catch {
    // Un CSL-JSON illisible n'empêche pas de rapatrier la notice : sans lui on ne sait
    // pas écrire la référence, avec rien du tout on ne sait même plus qui elle est.
    return null;
  }
}

/** Ce que Zotero a dit de cet item en CSL-JSON, prêt pour le moteur. */
export function csl(
  db: DatabaseSync, bibliotheque: string, cleItem: string, type: TypeDeBibliotheque = "users",
): Record<string, unknown> | null {
  const l = db.prepare(`SELECT csljson FROM zotero_item_cache
                         WHERE zotero_library_type = ? AND zotero_library_id = ? AND zotero_item_key = ?`)
    .get(type, bibliotheque, cleItem) as { csljson?: string | null } | undefined;
  if (!l?.csljson) return null;
  try { return JSON.parse(l.csljson) as Record<string, unknown>; } catch { return null; }
}

/** L'année d'une date de notice, quand la date en est une.
 *
 *  Une référence porte une année, jamais un jour : « (2021-11-22) » sous un titre
 *  d'article se lit comme une coquille. Mais Zotero laisse saisir ce qu'on veut dans
 *  ce champ — « vers 1932 », « s.d. », « 1932-1935 » —, et raboter tout ça à quatre
 *  chiffres perdrait ce que l'auteur de la notice a voulu dire. On ne normalise donc
 *  que ce qui est sans ambiguïté une date de machine. */
export function annee(date: string): string {
  const iso = /^(\d{4})-\d{2}(-\d{2})?$/.exec(date.trim());
  // Le groupe 1 participe toujours à une correspondance réussie.
  return iso ? iso[1]! : date.trim();
}

/** Le libellé qu'on affiche quand Zotero ne répond pas et que rien d'autre n'est là.
 *
 *  Ce n'est pas une référence bibliographique — celle-là viendra de REN-1 et de CSL.
 *  C'est de quoi reconnaître l'ouvrage d'un coup d'œil, et ça doit donc se lire. */
export function libelle(d: Record<string, unknown>): string {
  const titre = typeof d.title === "string" && d.title ? d.title : "(sans titre)";
  const date = typeof d.date === "string" && d.date ? annee(d.date) : "";
  const lieu = [typeof d.publisher === "string" ? d.publisher : "", date]
    .filter(Boolean).join(", ");
  return lieu ? `${titre} (${lieu})` : titre;
}

/** Crée l'édition et son cache, ou les met à jour. Idempotent : le même item Zotero
 *  rapatrié deux fois ne produit pas deux éditions.
 *
 *  Les trois écritures — le cache, l'œuvre, l'édition — tiennent dans une transaction,
 *  parce qu'aucune ne veut rien dire sans les deux autres. Sans elle, une coupure entre
 *  l'œuvre et l'édition laissait une œuvre que RIEN ne désigne : pas d'édition pour la
 *  retrouver, donc invisible à `oublier`, qui passe par les éditions, et impossible à
 *  distinguer d'une œuvre saisie à la main.
 *
 *  À appeler hors de toute transaction ouverte : SQLite ne les imbrique pas, et les deux
 *  appelants — l'import et la saisie — le font entre deux écritures, jamais pendant. */
export function rapatrier(
  // Pris et non stocké, comme le souligne le tiret bas — convention déjà employée par le
  // client. Une notice servie par l'API locale et la même servie par l'API web sont la
  // même notice : c'est le COMPTEUR DE VERSION qui diffère d'une source à l'autre, et il
  // vit dans `zotero_sync_state`, pas ici. L'argument reste dans la signature parce que
  // l'appelant l'a sous la main et que le jour où une divergence se mesurerait, c'est ici
  // qu'on voudrait la noter.
  db: DatabaseSync, bibliotheque: string, _source: Voie, item: unknown,
  type: TypeDeBibliotheque = "users",
): Source {
  const brut = item as { key?: string; version?: number; data?: Record<string, unknown> };
  const cle = brut.key ?? String(brut.data?.key ?? "");
  if (!cle) throw new Error("item Zotero sans clé");
  const d = brut.data ?? {};
  const etiquette = libelle(d);

  const transaction = commencer(db);
  try {
    const posee = poser(db, type, bibliotheque, cle, brut, d, etiquette, item);
    transaction.valider();
    return posee;
  } catch (e) {
    transaction.annuler();
    throw e;
  }
}

function poser(
  db: DatabaseSync, type: TypeDeBibliotheque, bibliotheque: string, cle: string,
  brut: { version?: number }, d: Record<string, unknown>, etiquette: string, item: unknown,
): Source {
  db.prepare(`
    INSERT INTO zotero_item_cache
      (zotero_library_type, zotero_library_id, zotero_item_key, zotero_item_version, fields_json,
       csljson, fetched_at)
    VALUES (?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    ON CONFLICT (zotero_library_type, zotero_library_id, zotero_item_key) DO UPDATE
       SET zotero_item_version = excluded.zotero_item_version,
           fields_json = excluded.fields_json,
           -- Un rapatriement qui n'a pas ramené de CSL-JSON ne doit pas effacer celui
           -- qu'on avait : l'absence vient du point d'entrée employé, pas de la notice.
           csljson = COALESCE(excluded.csljson, zotero_item_cache.csljson),
           fetched_at = excluded.fetched_at,
           -- Un item revenu n'est plus disparu.
           disappeared_at = NULL`)
    .run(type, bibliotheque, cle, Number(brut.version ?? d.version ?? 0), JSON.stringify(d),
         extraireCsl(item));

  const existante = db.prepare(
    `SELECT id, work_id FROM edition
      WHERE zotero_library_type = ? AND zotero_library_id = ? AND zotero_item_key = ?`)
    .get(type, bibliotheque, cle) as { id?: string; work_id?: string } | undefined;
  if (existante?.id) {
    db.prepare("UPDATE edition SET label = ? WHERE id = ?").run(etiquette, existante.id);
    return { edition: existante.id, work: String(existante.work_id), label: etiquette };
  }

  const work = ulid(), edition = ulid();
  const titre = typeof d.title === "string" && d.title ? d.title : etiquette;
  db.prepare("INSERT INTO work (id, title, sort_title) VALUES (?,?,?)").run(work, titre, titre);
  db.prepare(`INSERT INTO edition (id, work_id, label, zotero_library_type, zotero_library_id, zotero_item_key)
              VALUES (?,?,?,?,?,?)`).run(edition, work, etiquette, type, bibliotheque, cle);
  return { edition, work, label: etiquette };
}

/** Va chercher un item précis chez Zotero et le rapatrie. */
export async function rapatrierParCle(
  db: DatabaseSync, client: LecteurZotero, bibliotheque: string, cleItem: string,
  type: TypeDeBibliotheque = "users",
): Promise<Source> {
  const item = await client.item(cleItem);
  return rapatrier(db, bibliotheque, await client.source(), item, type);
}
