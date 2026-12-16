// IHM-1 — les réglages de la base, et ce que l'écran « Base et sauvegarde » en fait.
//
// Deux réglages, une ligne (`base_setting`, migration 030), et trois gestes qui
// existaient déjà en ligne de commande et que l'écran n'avait pas : sauvegarder,
// restaurer dans une base neuve, recalculer l'index. Ce module ne fait que les mettre à
// portée ; la sauvegarde elle-même reste celle de `sauvegarde.ts`, et ses refus aussi.

import type { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve, basename } from "node:path";
import { Refusable } from "../refus.ts";
import { verifierBibliotheque } from "../zotero/client.ts";
import { sauvegarder, ecrire, lire, restaurer } from "./sauvegarde.ts";
import { ouvrir, migrer } from "./migrer.ts";

export type Reglages = {
  /** Le numéro de la bibliothèque Zotero, quand on l'a donné. NULL : déduit des éditions. */
  bibliothequeZotero: string | null;
  /** Le dossier des sauvegardes, quand on l'a choisi. NULL : « sauvegardes » à côté de
   *  la base. */
  dossierDeSauvegarde: string | null;
};

export class ReglageRefuse extends Refusable {}
export class RestaurationRefusee extends Refusable {}

export function reglages(db: DatabaseSync): Reglages {
  const l = db.prepare("SELECT zotero_library_id AS b, backup_folder AS d FROM base_setting WHERE id = 'unique'")
    .get() as { b?: string | null; d?: string | null } | undefined;
  return { bibliothequeZotero: l?.b ?? null, dossierDeSauvegarde: l?.d ?? null };
}

function poser(db: DatabaseSync, colonne: "zotero_library_id" | "backup_folder", valeur: string | null) {
  db.prepare(`
    INSERT INTO base_setting (id, ${colonne}) VALUES ('unique', ?)
    ON CONFLICT (id) DO UPDATE SET ${colonne} = excluded.${colonne},
      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`).run(valeur);
}

/** Pose la bibliothèque Zotero de cette base, ou la retire (`null` ou vide) pour revenir
 *  à celle que les éditions désignent. Le contrôle est celui du client : un numéro, et
 *  pas `0`, que seule l'API locale comprend. */
export function poserBibliothequeZotero(db: DatabaseSync, id: string | null): Reglages {
  const propre = id?.trim() || null;
  if (propre) {
    const plainte = verifierBibliotheque(propre);
    if (plainte) throw new ReglageRefuse(plainte);
  }
  poser(db, "zotero_library_id", propre);
  return reglages(db);
}

/** Le dossier où vont les sauvegardes de cette base. */
export function dossierDeSauvegarde(db: DatabaseSync, base: string): { dossier: string; parDefaut: boolean } {
  const regle = reglages(db).dossierDeSauvegarde;
  if (regle) return { dossier: regle, parDefaut: false };
  return { dossier: join(dirname(resolve(base)), "sauvegardes"), parDefaut: true };
}

/** Ce que l'écran Base compte : les versions, et ce qui vient de Zotero. */
export function comptesDeLaBase(db: DatabaseSync): {
  versions: number; editionsZotero: number; annotations: number;
  lectures: Array<{ bibliotheque: string; source: string; le: string }>;
} {
  const n = (sql: string) => Number((db.prepare(sql).get() as { n: number }).n);
  return {
    versions: n("SELECT count(*) AS n FROM text_version"),
    editionsZotero: n("SELECT count(*) AS n FROM edition WHERE zotero_item_key IS NOT NULL"),
    annotations: n("SELECT count(*) AS n FROM zotero_annotation"),
    lectures: (db.prepare(`SELECT zotero_library_id AS b, source, last_sync_at AS le
                             FROM zotero_sync_state ORDER BY last_sync_at DESC`).all() as Array<Record<string, unknown>>)
      .map((l) => ({ bibliotheque: String(l.b), source: String(l.source), le: String(l.le) })),
  };
}

export type SauvegardeFaite = { fichier: string; le: string; octets: number };

/** Les sauvegardes de cette base dans ce dossier, la plus récente d'abord. Lues sur le
 *  disque, et non tenues dans la base : la base ne peut pas savoir qu'un fichier a été
 *  déplacé ou effacé, le dossier si. */
export function sauvegardesFaites(dossier: string, nom: string): SauvegardeFaite[] {
  if (!existsSync(dossier)) return [];
  const prefixe = `${nom}-`;
  return readdirSync(dossier)
    .filter((f) => f.startsWith(prefixe) && f.endsWith(".json"))
    .map((f) => {
      const s = statSync(join(dossier, f));
      return { fichier: join(dossier, f), le: s.mtime.toISOString(), octets: s.size };
    })
    .sort((a, b) => b.le.localeCompare(a.le));
}

const deux = (n: number) => String(n).padStart(2, "0");

/** Sauvegarde maintenant. `dossier` donné : il est retenu pour les prochaines fois, et
 *  il doit exister — un chemin mal tapé ne doit pas semer des dossiers. Le dossier par
 *  défaut, lui, se crée : c'est le nôtre. */
export function sauvegarderMaintenant(
  db: DatabaseSync, base: string, nom: string, o: { dossier?: string; quand?: Date } = {},
): { fichier: string; passages: number } {
  if (base === ":memory:") throw new ReglageRefuse("une base en mémoire n'a pas de dossier où sauvegarder.");
  const demande = o.dossier?.trim();
  if (demande) {
    const absolu = resolve(dirname(resolve(base)), demande);
    if (!existsSync(absolu) || !statSync(absolu).isDirectory())
      throw new ReglageRefuse(`le dossier ${absolu} n'existe pas.`);
    poser(db, "backup_folder", absolu);
  }
  const { dossier, parDefaut } = dossierDeSauvegarde(db, base);
  if (parDefaut) mkdirSync(dossier, { recursive: true });
  else if (!existsSync(dossier))
    throw new ReglageRefuse(`le dossier des sauvegardes, ${dossier}, n'existe plus. En choisir un autre.`);
  const q = o.quand ?? new Date();
  const horodatage = `${q.getFullYear()}-${deux(q.getMonth() + 1)}-${deux(q.getDate())}-${deux(q.getHours())}h${deux(q.getMinutes())}`;
  let fichier = join(dossier, `${nom}-${horodatage}.json`);
  for (let i = 2; existsSync(fichier); i++) fichier = join(dossier, `${nom}-${horodatage}-${i}.json`);
  const s = sauvegarder(db);
  ecrire(fichier, s, base);
  return { fichier, passages: s.tables.passage?.length ?? 0 };
}

/** Restaure une sauvegarde DANS UNE BASE NEUVE, jamais par-dessus une base existante.
 *
 *  La base se monte sous un nom provisoire et ne prend son vrai nom qu'une fois la
 *  restauration finie : une restauration interrompue ne laisse jamais, sous le nom
 *  demandé, une base à moitié pleine qu'on prendrait pour la bonne. */
export function restaurerDansUneBaseNeuve(depuis: string, vers: string): Record<string, number> {
  if (existsSync(vers)) throw new RestaurationRefusee(`${vers} existe déjà : on ne restaure que dans une base neuve.`);
  const s = lire(depuis);
  const provisoire = join(dirname(vers), `.${basename(vers)}.restauration`);
  const effacer = () => { for (const f of [provisoire, `${provisoire}-wal`, `${provisoire}-shm`]) rmSync(f, { force: true }); };
  effacer();
  const db = ouvrir(provisoire);
  let comptes: Record<string, number>;
  try {
    migrer(db);
    comptes = restaurer(db, s);
    db.close();
  } catch (e) {
    try { db.close(); } catch { /* déjà fermée */ }
    effacer();
    throw e;
  }
  for (const suffixe of ["-wal", "-shm"]) if (existsSync(provisoire + suffixe)) renameSync(provisoire + suffixe, vers + suffixe);
  renameSync(provisoire, vers);
  return comptes;
}
