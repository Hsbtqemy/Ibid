// IHM-1 — agir sur plusieurs citations à la fois (spécification des écrans, §12).
//
// Ce qui arrive en nombre — 471 surlignages Apple Books — se classe en nombre. Chaque
// geste porte sur une LISTE de citations, et chaque geste est UNE transaction : tout ou
// rien. Un lot qui échouerait à la deux-cent-troisième citation en laisserait deux cent
// deux classées et le reste non, sans qu'on sache où reprendre.
//
// L'unité est la citation — le passage —, comme dans la liste : on coche des lignes, et
// une ligne est un passage, original et traduction ensemble. Les tags et les dossiers
// pendent du passage ; « à vérifier » pend de la version qu'on voit dans la ligne.

import type { DatabaseSync } from "node:sqlite";
import { commencer } from "./transaction.ts";
import { affecter, retirer, creer as creerConcept, conceptsDe } from "./concepts.ts";
import { ranger, sortir, dossiersDe } from "./dossiers.ts";
import { citer, creerCollection } from "./collections.ts";
import { marquerAVerifier, aVerifier as estAVerifier } from "./ocr.ts";
import { supprimer } from "./supprimer.ts";
import { Refusable } from "../refus.ts";
import { trier } from "../typo/collation.ts";

export class LotVide extends Refusable {}
export class LotBloque extends Refusable {}

export type Cochee = { passage: string; version: string };

/** Ce que la sélection porte : chaque tag et chaque dossier, avec sa part. */
export type EtatDuLot = {
  citations: number;
  tags: Array<{ id: string; label: string; n: number }>;
  dossiers: Array<{ id: string; chemin: string[]; n: number }>;
  aVerifier: number;
};

function sansDoublon(cochees: readonly Cochee[]): Cochee[] {
  if (!cochees.length) throw new LotVide("aucune citation cochée");
  const vus = new Set<string>();
  return cochees.filter((c) => (vus.has(c.passage) ? false : (vus.add(c.passage), true)));
}

/** Tout ou rien : le geste s'applique à chaque citation dans UNE transaction. */
function enLot<T>(db: DatabaseSync, geste: () => T): T {
  const t = commencer(db);
  try {
    const r = geste();
    t.valider();
    return r;
  } catch (e) {
    t.annuler();
    throw e;
  }
}

export function etatDuLot(db: DatabaseSync, cochees: readonly Cochee[], langue = "fr"): EtatDuLot {
  const liste = sansDoublon(cochees);
  const tags = new Map<string, { id: string; label: string; tri: string; n: number }>();
  const dossiers = new Map<string, { id: string; chemin: string[]; n: number }>();
  for (const c of liste) {
    for (const t of conceptsDe(db, c.passage)) {
      const x = tags.get(t.id) ?? { id: t.id, label: t.label, tri: t.sortLabel, n: 0 };
      x.n++;
      tags.set(t.id, x);
    }
    for (const d of dossiersDe(db, c.passage, langue)) {
      const x = dossiers.get(d.id) ?? { id: d.id, chemin: d.chemin, n: 0 };
      x.n++;
      dossiers.set(d.id, x);
    }
  }
  const aVerifier = liste.filter((c) => estAVerifier(db, c.version)).length;
  return {
    citations: liste.length,
    // Les plus partagés d'abord, puis dans l'ordre de leur forme à trier.
    tags: trier([...tags.values()], langue, (t) => t.tri).sort((a, b) => b.n - a.n)
      .map(({ id, label, n }) => ({ id, label, n })),
    dossiers: [...dossiers.values()].sort((a, b) => b.n - a.n),
    aVerifier,
  };
}

/** Pose un tag sur chaque citation ; le tag naît s'il n'existe pas. Rend combien l'ont reçu. */
export function classerLot(db: DatabaseSync, cochees: readonly Cochee[], tag: string): number {
  const liste = sansDoublon(cochees);
  return enLot(db, () => {
    const c = creerConcept(db, tag);
    let n = 0;
    for (const x of liste) {
      const avant = conceptsDe(db, x.passage).some((t) => t.id === c.id);
      affecter(db, x.passage, c.id);
      if (!avant) n++;
    }
    return n;
  });
}

export function declasserLot(db: DatabaseSync, cochees: readonly Cochee[], conceptId: string): number {
  const liste = sansDoublon(cochees);
  return enLot(db, () => {
    let n = 0;
    for (const x of liste) {
      const avant = conceptsDe(db, x.passage).some((t) => t.id === conceptId);
      retirer(db, x.passage, conceptId);
      if (avant) n++;
    }
    return n;
  });
}

export function rangerLot(db: DatabaseSync, cochees: readonly Cochee[], dossier: string): number {
  const liste = sansDoublon(cochees);
  return enLot(db, () => liste.filter((x) => ranger(db, x.passage, dossier)).length);
}

export function sortirLot(db: DatabaseSync, cochees: readonly Cochee[], dossier: string): number {
  const liste = sansDoublon(cochees);
  return enLot(db, () => liste.filter((x) => sortir(db, x.passage, dossier)).length);
}

/** Un usage par citation dans le travail, qui naît s'il n'existe pas. */
export function travailLot(
  db: DatabaseSync, cochees: readonly Cochee[], travail: string, claim?: string,
): { collection: string; usages: number } {
  const liste = sansDoublon(cochees);
  return enLot(db, () => {
    const col = creerCollection(db, travail);
    for (const x of liste)
      citer(db, { passage: x.passage, collection: col.id, ...(claim ? { claim } : {}), versions: [x.version] });
    return { collection: col.label, usages: liste.length };
  });
}

export function aVerifierLot(db: DatabaseSync, cochees: readonly Cochee[], oui: boolean): number {
  const liste = sansDoublon(cochees);
  return enLot(db, () => liste.filter((x) => marquerAVerifier(db, x.version, oui)).length);
}

/** Ce que la suppression des citations cochées emporterait — toutes leurs versions —, ou
 *  ce qu'elle a emporté. Sans `ecrire`, rien n'est touché. Une seule citation employée
 *  dans un travail bloque TOUT le lot : on n'efface pas la moitié d'une sélection. */
export function supprimerLot(
  db: DatabaseSync, cochees: readonly Cochee[], o: { ecrire?: boolean } = {},
): { citations: number; versions: number; usages: number; cartes: number; bloquees: number; ecrit: boolean } {
  const liste = sansDoublon(cochees);
  const versionsDe = (p: string) => (db.prepare("SELECT id FROM text_version WHERE passage_id = ?").all(p) as
    Array<{ id: unknown }>).map((l) => String(l.id));
  let versions = 0, usages = 0, cartes = 0, bloquees = 0;
  for (const x of liste) {
    const vs = versionsDe(x.passage);
    versions += vs.length;
    // Les usages du passage, quelle que soit la version qu'ils nomment.
    const u = Number((db.prepare("SELECT count(*) AS n FROM passage_use WHERE passage_id = ?").get(x.passage) as { n: number }).n);
    usages += u;
    if (u) bloquees++;
    for (const v of vs) cartes += supprimer(db, v).cartes;
  }
  const annonce = { citations: liste.length, versions, usages, cartes, bloquees };
  if (!o.ecrire) return { ...annonce, ecrit: false };
  if (bloquees)
    throw new LotBloque(
      `${bloquees} citation(s) cochée(s) sont employées dans un chantier : rien n'a été supprimé.\n` +
      "Retirer d'abord ces usages, ou décocher ces citations.");
  return enLot(db, () => {
    for (const x of liste) {
      // Les versions tirées d'une autre d'abord : une source ne part pas avant ce qui en
      // dérive. On retire ce qui ne retient rien, jusqu'à ce qu'il n'y ait plus rien.
      let restantes = versionsDe(x.passage);
      while (restantes.length) {
        const libres = restantes.filter((v) =>
          !(db.prepare("SELECT 1 FROM text_version WHERE derived_from_id = ?").get(v)));
        if (!libres.length) throw new LotBloque(`les versions du passage ${x.passage} se retiennent l'une l'autre`);
        for (const v of libres) {
          const c = supprimer(db, v, { ecrire: true });
          if (!c.ecrit) throw new LotBloque(`la version ${v} n'a pas pu être supprimée`);
        }
        restantes = versionsDe(x.passage);
      }
    }
    return { ...annonce, ecrit: true };
  });
}
