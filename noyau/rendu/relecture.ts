// IHM-1 — relire le document d'un travail : ce qui y est cité, ce qui l'est peut-être,
// ce qui y est cité sans être dans Ibid.
//
// L'écran Chantiers (spécification des écrans, §7) range les usages d'un travail en « À
// exploiter », « Citées » et « Écartées ». « Citées » se déduit du document : on relit ses
// champs Zotero (`relire.ts`), qui portent la référence — la notice et le lieu — et jamais
// le texte cité. Un usage est donc reconnu par SA NOTICE ET SON LIEU, et par rien d'autre.
//
// Invariant 7, ici au plus près : ce qui est donné pour cité l'est sûrement — même notice,
// même page. Ce qui s'en approche — même notice, autre page ou pas de page — se présente à
// part, « peut-être citée, à confirmer », et n'entre dans aucun compte.
//
// `relireLeTravail` n'écrit rien : c'est un regard. Ce qu'il a vu se GARDE ensuite, à part
// (`garderLaRelecture`, migration 034) — le document lui-même, jamais.

import type { DatabaseSync } from "node:sqlite";
import { contenu } from "../modele/collections.ts";
import { versionDeRepli } from "../modele/travail.ts";
import { parVersion } from "../modele/saisie.ts";
import { relire, ouvrages, rapprocher, lireUri, type Uri } from "./relire.ts";
import { commencer } from "../modele/transaction.ts";
import { Refusable } from "../refus.ts";

export type PeutEtreCitee = {
  usage: string;
  /** La page de la citation dans Ibid, `null` si elle n'en a pas. */
  page: string | null;
  /** Les lieux que le document cite pour cette notice. Vide quand il la cite sans lieu. */
  lieuxDuDocument: string[];
};

export type AbsenteDIbid = { titre: string; citations: number; uri?: Uri };

export type RelectureDuTravail = {
  /** Combien de citations Zotero le document porte, et ce qu'on n'a pas su lire. */
  champs: number;
  illisibles: number;
  /** Des citations rangées dans des signets, que la relecture ne lit pas : le dire. */
  signets: number;
  /** Les usages cités : même notice, même lieu. */
  citees: string[];
  /** Même notice, autre lieu ou sans lieu : à confirmer, hors des comptes. */
  peutEtre: PeutEtreCitee[];
  /** Les ouvrages que le document cite et dont Ibid n'a aucune citation. */
  absentes: AbsenteDIbid[];
};

/** Un lieu, comparable : « p. 274 », « 274 » et « pp. 274–275 » contre « 274-275 ». */
export function lieuComparable(lieu: string | null | undefined): string {
  return (lieu ?? "").toLowerCase()
    .replace(/\bp{1,2}\.\s*/g, "")
    .replace(/[‐-―−]/g, "-")
    .replace(/\s+/g, "");
}

/** Ce qui commence l'`id` d'un livre à nous, dans le CSL-JSON de nos exports. */
const A_NOUS = "ibid:";

const cleDe = (u: Uri): string => `${u.type}/${u.bibliotheque}/${u.cle}`;

/** L'identité Zotero d'un item de champ : ses `uris` quand Zotero les a écrites, sinon son
 *  `id` — nos propres exports mettent l'URI de la notice dans l'`id` du CSL-JSON. */
function uriDeLItem(i: { id: unknown; uris?: string[] }): Uri | null {
  for (const u of i.uris ?? []) { const lu = lireUri(u); if (lu) return lu; }
  return typeof i.id === "string" ? lireUri(i.id) : null;
}

export function relireLeTravail(db: DatabaseSync, collectionId: string, octets: Uint8Array): RelectureDuTravail {
  const releve = relire(octets);

  // Ce que le document cite, par notice : les lieux, comparables. Une notice citée sans
  // lieu y laisse une chaîne vide.
  const lieux = new Map<string, Set<string>>();
  const brutsParNotice = new Map<string, Set<string>>();
  for (const c of releve.citations)
    for (const i of c.items) {
      const u = uriDeLItem(i);
      // Un livre nommé à la main n'a pas d'URI : nos exports y mettent son édition
      // (`noticeDuLivre`), et c'est elle qui le reconnaît.
      const k = u ? cleDe(u) : typeof i.id === "string" && i.id.startsWith(A_NOUS) ? i.id : null;
      if (!k) continue;
      if (!lieux.has(k)) { lieux.set(k, new Set()); brutsParNotice.set(k, new Set()); }
      lieux.get(k)!.add(lieuComparable(i.locator));
      if (i.locator) brutsParNotice.get(k)!.add(i.locator);
    }

  const citees: string[] = [];
  const peutEtre: PeutEtreCitee[] = [];
  for (const u of contenu(db, collectionId)) {
    const v = u.versions[0] ?? versionDeRepli(db, u.passage);
    const t = v ? parVersion(db, v) : null;
    const k = t?.bibliotheque && t.cleItem ? `${t.typeBibliotheque ?? "users"}/${t.bibliotheque}/${t.cleItem}`
      : t?.edition ? A_NOUS + t.edition : null;
    if (!t || !k) continue;
    const cites = lieux.get(k);
    if (!cites) continue;
    const page = lieuComparable(t.locator);
    if (page && cites.has(page)) citees.push(u.id);
    else peutEtre.push({ usage: u.id, page: t.locator ?? null, lieuxDuDocument: [...brutsParNotice.get(k)!] });
  }

  // Les ouvrages cités dont la base n'a aucune citation : inconnus, ou connus sans texte.
  // Un ouvrage sans URI n'est rapproché de rien (`rapprocher` dit pourquoi) : il n'est
  // pas donné pour absent, puisqu'on n'a pas pu le chercher.
  const absentes = rapprocher(ouvrages(releve), db)
    .filter((o) => o.connue === false || (o.connue && !o.enBase))
    .map((o) => ({ titre: o.titre, citations: o.citations, ...(o.uri ? { uri: o.uri } : {}) }));

  return {
    champs: releve.citations.length, illisibles: releve.illisibles, signets: releve.signetsZotero,
    citees, peutEtre, absentes,
  };
}

// ─── la relecture gardée ──────────────────────────────────────────────────────

export type RelectureGardee = RelectureDuTravail & {
  nom: string;
  quand: string;
  /** Les usages « peut-être cités » qu'on a dits cités, et ceux qu'on a dits non. */
  confirmees: string[];
  refusees: string[];
};

/** Garde la relecture d'un travail, à la place de la précédente et de ses verdicts. */
export function garderLaRelecture(
  db: DatabaseSync, collectionId: string, nom: string, r: RelectureDuTravail,
): RelectureGardee {
  const t = commencer(db);
  try {
    db.prepare("DELETE FROM collection_reading WHERE collection_id = ?").run(collectionId);
    db.prepare(`INSERT INTO collection_reading
        (collection_id, document_name, field_count, unreadable_count, bookmark_count, result_json)
      VALUES (?, ?, ?, ?, ?, ?)`).run(collectionId, nom.trim() || "document", r.champs, r.illisibles, r.signets,
        JSON.stringify({ citees: r.citees, peutEtre: r.peutEtre, absentes: r.absentes }));
    t.valider();
  } catch (e) { t.annuler(); throw e; }
  return relectureGardee(db, collectionId)!;
}

/** La dernière relecture gardée de ce travail, ou `null`. */
export function relectureGardee(db: DatabaseSync, collectionId: string): RelectureGardee | null {
  const l = db.prepare(`SELECT document_name AS nom, read_at AS quand, field_count AS champs,
      unreadable_count AS illisibles, bookmark_count AS signets, result_json AS r
      FROM collection_reading WHERE collection_id = ?`).get(collectionId) as
    { nom: string; quand: string; champs: number; illisibles: number; signets: number; r: string } | undefined;
  if (!l) return null;
  const r = JSON.parse(l.r) as Pick<RelectureDuTravail, "citees" | "peutEtre" | "absentes">;
  const verdicts = db.prepare("SELECT use_id AS u, verdict AS v FROM collection_reading_verdict WHERE collection_id = ?")
    .all(collectionId) as Array<{ u: string; v: string }>;
  return {
    nom: l.nom, quand: l.quand, champs: l.champs, illisibles: l.illisibles, signets: l.signets,
    citees: r.citees ?? [], peutEtre: r.peutEtre ?? [], absentes: r.absentes ?? [],
    confirmees: verdicts.filter((x) => x.v === "cited").map((x) => x.u),
    refusees: verdicts.filter((x) => x.v === "not_cited").map((x) => x.u),
  };
}

export class RelectureAbsente extends Refusable {}

/** Tranche un usage « peut-être cité » : il l'est, ou il ne l'est pas. Seul l'approchant
 *  de la relecture gardée se tranche — un usage qu'elle donne pour cité, ou qu'elle n'a
 *  pas rapproché, n'a rien à trancher. */
export function trancherLApprochant(
  db: DatabaseSync, collectionId: string, usage: string, citee: boolean,
): RelectureGardee {
  const g = relectureGardee(db, collectionId);
  if (!g) throw new RelectureAbsente("ce chantier n'a pas de relecture : relire son document d'abord.");
  if (!g.peutEtre.some((p) => p.usage === usage))
    throw new RelectureAbsente("cette citation n'est pas parmi les « peut-être citées » de la dernière relecture.");
  db.prepare(`INSERT INTO collection_reading_verdict (collection_id, use_id, verdict) VALUES (?, ?, ?)
      ON CONFLICT (collection_id, use_id) DO UPDATE SET verdict = excluded.verdict,
         decided_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`)
    .run(collectionId, usage, citee ? "cited" : "not_cited");
  return relectureGardee(db, collectionId)!;
}

/** Oublie la relecture gardée, et ses verdicts. */
export function oublierLaRelecture(db: DatabaseSync, collectionId: string): void {
  db.prepare("DELETE FROM collection_reading WHERE collection_id = ?").run(collectionId);
}
