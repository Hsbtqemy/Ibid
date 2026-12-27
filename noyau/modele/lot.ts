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
import { plainteDeLangue, LangueMalformee } from "../typo/langue.ts";
import { publicationDe, type Publication } from "./publication.ts";
import { auteursDuLivre, changerDeLivre, corrigerLeLivre, editionDeLibelle, nommerEdition, type CorrectionDeLivre } from "./editions.ts";

export class LotVide extends Refusable {}
export class LotBloque extends Refusable {}

export type Cochee = { passage: string; version: string };

/** Ce que la sélection porte : chaque tag et chaque dossier, avec sa part. */
export type EtatDuLot = {
  citations: number;
  tags: Array<{ id: string; label: string; n: number }>;
  dossiers: Array<{ id: string; chemin: string[]; n: number }>;
  aVerifier: number;
  /** Les livres des citations cochées. `citations` compte TOUTES celles du livre : le
   *  corriger les touche toutes, cochées ou non, et l'écran le dit. */
  livres: LivreDuLot[];
  sansLivre: number;
  /** Les langues des versions cochées, les plus nombreuses d'abord. */
  langues: Array<{ langue: string; n: number }>;
};

export type LivreDuLot = {
  edition: string; libelle: string; deZotero: boolean; cochees: number; citations: number;
  auteurs: string; publication: Publication;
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

/** Les livres des versions cochées, et combien n'en ont pas. */
function livresDuLot(db: DatabaseSync, liste: readonly Cochee[]): { livres: LivreDuLot[]; sansLivre: number } {
  const deLaVersion = db.prepare("SELECT edition_id AS e FROM text_version WHERE id = ?");
  const parLivre = new Map<string, number>();
  let sansLivre = 0;
  for (const c of liste) {
    const e = (deLaVersion.get(c.version) as { e: string | null }).e;
    if (e === null) sansLivre++; else parLivre.set(e, (parLivre.get(e) ?? 0) + 1);
  }
  const lire = db.prepare(`SELECT label, zotero_item_key AS cle,
      (SELECT count(DISTINCT passage_id) FROM text_version WHERE edition_id = edition.id) AS n FROM edition WHERE id = ?`);
  const livres = [...parLivre].map(([edition, cochees]) => {
    const l = lire.get(edition) as { label: string; cle: string | null; n: number };
    return { edition, libelle: String(l.label), deZotero: l.cle !== null, cochees, citations: Number(l.n),
             auteurs: l.cle === null ? auteursDuLivre(db, edition) : "", publication: publicationDe(db, edition) };
  });
  return { livres: livres.sort((a, b) => b.cochees - a.cochees), sansLivre };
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
  const langueDe = db.prepare("SELECT language AS l FROM text_version WHERE id = ?");
  const langues = new Map<string, number>();
  for (const c of liste) {
    const l = String((langueDe.get(c.version) as { l: string }).l);
    langues.set(l, (langues.get(l) ?? 0) + 1);
  }
  return {
    ...livresDuLot(db, liste),
    langues: [...langues].map(([l, n]) => ({ langue: l, n })).sort((a, b) => b.n - a.n),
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

export type CorrectionDuLot = CorrectionDeLivre & {
  /** Le livre où ranger les citations cochées : un livre de la base, ou un nom neuf. */
  livre?: string;
  /** La langue des versions cochées. */
  langue?: string;
};

/** Corrige les métadonnées des citations cochées, tout ou rien.
 *
 *  Deux portées, et c'est le compte rendu qui les distingue : `livre` et `langue` ne touchent
 *  que les citations cochées ; le titre, les auteurs et l'adresse sont ceux du LIVRE, et le
 *  corriger touche toutes ses citations. Le changement de livre passe d'abord : ce qu'on
 *  corrige ensuite est le livre où elles viennent d'arriver. */
export function corrigerLot(
  db: DatabaseSync, cochees: readonly Cochee[], c: CorrectionDuLot,
): { deplacees: number; livres: number; langue: number; sansLivre: number } {
  const liste = sansDoublon(cochees);
  return enLot(db, () => {
    let deplacees = 0, corriges = 0, langue = 0;
    if (c.livre?.trim()) {
      const nom = c.livre.trim();
      const edition = editionDeLibelle(db, nom)?.id ?? nommerEdition(db, nom);
      for (const x of liste) if (changerDeLivre(db, x.version, edition)) deplacees++;
    }
    const { livres, sansLivre } = livresDuLot(db, liste);
    const duLivre = c.titre !== undefined || c.auteurs !== undefined || Object.keys(c.publication ?? {}).length > 0;
    if (duLivre) {
      if (!livres.length) throw new LotBloque(
        "aucune des citations cochées n'a de livre : leur en donner un d'abord, l'auteur et le reste s'y attachent.");
      if (c.titre !== undefined && livres.length > 1) throw new LotBloque(
        `les citations cochées viennent de ${livres.length} livres : un titre se corrige un livre à la fois.`);
      const zotero = livres.filter((l) => l.deZotero);
      if (zotero.length) throw new LotBloque(
        `${zotero.map((l) => `« ${l.libelle} »`).slice(0, 3).join(", ")}${zotero.length > 3 ? "…" : ""} : ` +
        "Zotero fait foi pour ce livre. Le corriger dans Zotero, ou décocher ses citations. Rien n'a été changé.");
      for (const l of livres) if (corrigerLeLivre(db, l.edition, c)) corriges++;
    }
    if (c.langue !== undefined) {
      const plainte = plainteDeLangue(c.langue);
      if (plainte) throw new LangueMalformee(plainte);
      const poser = db.prepare("UPDATE text_version SET language = ? WHERE id = ? AND language <> ?");
      for (const x of liste) langue += Number(poser.run(c.langue, x.version, c.langue).changes);
    }
    return { deplacees, livres: corriges, langue, sansLivre };
  });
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
