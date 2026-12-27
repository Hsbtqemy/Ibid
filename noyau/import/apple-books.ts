// IMP-1 — les surlignages d'Apple Books, lus sur le Mac.
//
// Apple Books ne propose aucun export. Sur un Mac, il tient tout dans deux bases SQLite
// (Core Data), dans le conteneur de l'appli :
//
//   ~/Library/Containers/com.apple.iBooksX/Data/Documents/
//     AEAnnotation/AEAnnotation_v…_local.sqlite   — les annotations, table ZAEANNOTATION
//     BKLibrary/BKLibrary-1-….sqlite              — les livres, table ZBKLIBRARYASSET
//
// Les suffixes changent d'une version de macOS à l'autre : on prend le seul `.sqlite` de
// chaque dossier qui commence par le bon nom, et on refuse s'il y en a plusieurs plutôt
// que d'en choisir un. Les deux se rejoignent par l'identifiant du livre
// (`ZANNOTATIONASSETID` = `ZASSETID`).
//
// ─── Ce qui a été tranché le 13 décembre, sans base réelle ──────────────────────
//
// Écrit, comme le reste de l'import, machine éteinte, sur la forme que des outils tiers
// lisent depuis des années. Les mêmes garanties que pour Kobo :
//
//   · LES DEUX BASES SONT COPIÉES avant d'être ouvertes, avec leur journal, et ouvertes
//     en lecture seule — jamais par `ouvrir()`, qui y jouerait nos migrations. Apple Books
//     tourne peut-être au même moment, et ses bases ne sont pas les nôtres.
//   · L'IDENTITÉ est DONNÉE : `ZANNOTATIONUUID`, un UUID par annotation. Comme la clé
//     d'une annotation Zotero ou le `BookmarkID` de Kobo.
//   · UNE ANNOTATION SUPPRIMÉE reste dans la base avec `ZANNOTATIONDELETED = 1`. Elle est
//     comptée, jamais recueillie — et une citation déjà recueillie ne part pas pour autant
//     (invariant 5).
//   · LA POSITION est un EPUB CFI (`ZANNOTATIONLOCATION`), gardé tel quel dans
//     `position_json` : aucune page, et on n'en invente pas.
//   · LA DATE est en secondes depuis le 1er janvier 2001 (l'époque de Core Data). La
//     conversion est exacte, pas une interprétation : elle entre en ISO 8601.
//   · LES COLONNES FACULTATIVES absentes sont nommées, comme pour Kobo. Les trois sans
//     lesquelles rien ne se lit — l'UUID, le livre, le texte — font refuser la base.
//
// Ce que ce module ne sait pas faire : lire les surlignages faits sur un iPhone seul.
// Ils n'arrivent sur le Mac que si la synchronisation iCloud de Books est active.

import type { DatabaseSync } from "node:sqlite";
import { Refusable } from "../refus.ts";
import { ouvrirKobo, BaseKoboIllisible } from "./kobo.ts";
import type { Surlignage } from "./liseuse.ts";

export class AppleBooksIntrouvable extends Refusable {}
export class SchemaAppleBooksInattendu extends Refusable {}

/** macOS refuse à l'appli qui lance ibid de lire le dossier d'une autre appli. Une classe à
 *  elle : l'écran en fait un état, avec un bouton vers le réglage. */
export class AppleBooksProtege extends AppleBooksIntrouvable {
  constructor() {
    super("macOS protège les notes d'Apple Books.\n" +
      "Dans Réglages Système › Confidentialité et sécurité › Accès complet au disque, activer\n" +
      "l'appli d'où part cette commande (Terminal, le plus souvent), la quitter, puis recommencer.");
  }
}
const estProtege = (e: unknown): boolean =>
  ["EPERM", "EACCES"].includes((e as NodeJS.ErrnoException)?.code ?? "");

/** Le dossier d'Apple Books sur ce Mac, ou `null` hors de macOS. */
export async function dossierAppleBooksParDefaut(): Promise<string | null> {
  const { homedir, platform } = await import("node:os");
  const { join } = await import("node:path");
  if (platform() !== "darwin") return null;
  return join(homedir(), "Library", "Containers", "com.apple.iBooksX", "Data", "Documents");
}

/** Les deux bases sous un dossier `Documents` d'Apple Books. La bibliothèque est
 *  facultative : sans elle, les surlignages entrent, nommés par l'identifiant du livre. */
export async function basesAppleBooks(dossier: string): Promise<{ annotations: string; bibliotheque: string | null }> {
  const { readdirSync, existsSync } = await import("node:fs");
  const { join } = await import("node:path");
  const une = (sous: string, prefixe: string): string | null => {
    const d = join(dossier, sous);
    if (!existsSync(d)) return null;
    let noms: string[];
    try { noms = readdirSync(d); }
    catch (e) {
      if (estProtege(e)) throw new AppleBooksProtege();
      throw new AppleBooksIntrouvable(`${d} ne se lit pas.\n(${(e as Error).message})`);
    }
    const trouves = noms.filter((n) => n.startsWith(prefixe) && n.endsWith(".sqlite"));
    if (trouves.length > 1)
      throw new AppleBooksIntrouvable(
        `${d} porte plusieurs bases (${trouves.join(", ")}) : ibid ne choisit pas à votre place.\n` +
        "Nommer celle à lire en passant son dossier, ou signaler le cas.");
    return trouves[0] ? join(d, trouves[0]) : null;
  };
  const annotations = une("AEAnnotation", "AEAnnotation");
  if (!annotations)
    throw new AppleBooksIntrouvable(
      `aucune base d'annotations Apple Books sous ${dossier}.\n` +
      "Sur un Mac, elle est dans « ~/Library/Containers/com.apple.iBooksX/Data/Documents/\n" +
      "AEAnnotation/ ». Apple Books doit avoir été ouvert au moins une fois sur ce Mac.");
  return { annotations, bibliotheque: une("BKLibrary", "BKLibrary") };
}

/** Copie une base (et son journal) dans un dossier temporaire, et l'ouvre en lecture seule. */
async function ouvrirCopie(chemin: string, dossier: string, nom: string): Promise<DatabaseSync> {
  const { copyFileSync, existsSync } = await import("node:fs");
  const { join } = await import("node:path");
  const copie = join(dossier, nom);
  try {
    copyFileSync(chemin, copie);
    for (const suffixe of ["-wal", "-shm"])
      if (existsSync(chemin + suffixe)) copyFileSync(chemin + suffixe, copie + suffixe);
  } catch (e) {
    throw estProtege(e) ? new AppleBooksProtege() : e;
  }
  try {
    return await ouvrirKobo(copie);
  } catch (e) {
    if (!(e instanceof BaseKoboIllisible)) throw e;
    throw new SchemaAppleBooksInattendu(`${chemin} ne s'ouvre pas comme une base SQLite.`);
  }
}

const colonnesDe = (db: DatabaseSync, table: string): Set<string> =>
  new Set(db.prepare(`PRAGMA table_info("${table.replace(/"/g, '""')}")`).all()
    .map((c) => String((c as { name: unknown }).name)));

const tablesDe = (db: DatabaseSync): Set<string> =>
  new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
    .map((l) => String((l as { name: unknown }).name)));

/** Une base porte-t-elle les annotations d'Apple Books ? Pour distinguer d'un Kobo. */
export const estAppleBooks = (db: DatabaseSync): boolean => tablesDe(db).has("ZAEANNOTATION");

/** L'époque de Core Data : 2001-01-01T00:00:00Z, en secondes Unix. */
const EPOQUE_CORE_DATA = 978307200;

export type LectureAppleBooks = {
  lignes: number;
  surlignages: Surlignage[];
  /** Les signets et les lignes sans texte : pas des citations. */
  sansTexte: number;
  /** Les annotations supprimées dans Apple Books, qu'il garde marquées. */
  supprimees: number;
  /** Les colonnes facultatives absentes : ce que l'import n'a pas pu garder. */
  absentes: string[];
  /** La bibliothèque a-t-elle été lue ? Sans elle, les ouvrages sont nommés par leur identifiant. */
  bibliotheque: boolean;
  /** Les livres que la bibliothèque ne connaît pas. */
  livresInconnus: number;
};

type Livre = { titre: string; auteur: string | null; langue: string | null };

function lireLivres(db: DatabaseSync | null): Map<string, Livre> | null {
  if (!db) return null;
  if (!tablesDe(db).has("ZBKLIBRARYASSET")) return null;
  const c = colonnesDe(db, "ZBKLIBRARYASSET");
  if (!c.has("ZASSETID") || !c.has("ZTITLE")) return null;
  const col = (x: string) => (c.has(x) ? `"${x}"` : "NULL");
  const livres = new Map<string, Livre>();
  for (const l of db.prepare(
    `SELECT ZASSETID AS id, ZTITLE AS titre, ${col("ZAUTHOR")} AS auteur, ${col("ZLANGUAGE")} AS langue
       FROM ZBKLIBRARYASSET WHERE ZASSETID IS NOT NULL`).all() as Array<Record<string, unknown>>) {
    const texte = (v: unknown) => (v === null || v === undefined || !String(v).trim() ? null : String(v).trim());
    livres.set(String(l.id), { titre: texte(l.titre) ?? String(l.id), auteur: texte(l.auteur), langue: texte(l.langue) });
  }
  return livres;
}

export function lireSurlignagesAppleBooks(
  annotations: DatabaseSync, bibliotheque: DatabaseSync | null,
): LectureAppleBooks {
  if (!tablesDe(annotations).has("ZAEANNOTATION"))
    throw new SchemaAppleBooksInattendu(
      "cette base n'a pas de table « ZAEANNOTATION », où Apple Books range ses annotations.\n" +
      "Est-ce bien le fichier du dossier « AEAnnotation » ?");
  const a = colonnesDe(annotations, "ZAEANNOTATION");
  const manquent = ["ZANNOTATIONUUID", "ZANNOTATIONASSETID", "ZANNOTATIONSELECTEDTEXT"].filter((c) => !a.has(c));
  if (manquent.length)
    throw new SchemaAppleBooksInattendu(
      `la table « ZAEANNOTATION » n'a pas ${manquent.join(", ")} — l'import ne sait pas lire ` +
      "cette version d'Apple Books.\nLe relevé montre ce qu'elle contient :  npm run relever -- --kobo FICHIER");
  const facultatives = ["ZANNOTATIONNOTE", "ZANNOTATIONDELETED", "ZANNOTATIONLOCATION",
                        "ZANNOTATIONCREATIONDATE", "ZANNOTATIONSTYLE", "ZPLLOCATIONRANGESTART"];
  const absentes = facultatives.filter((c) => !a.has(c));
  const col = (c: string) => (a.has(c) ? `"${c}"` : "NULL");

  const livres = lireLivres(bibliotheque);
  const lignes = annotations.prepare(`
    SELECT ZANNOTATIONUUID AS id, ZANNOTATIONASSETID AS livre, ZANNOTATIONSELECTEDTEXT AS texte,
           ${col("ZANNOTATIONNOTE")} AS note, ${col("ZANNOTATIONDELETED")} AS supprimee,
           ${col("ZANNOTATIONLOCATION")} AS cfi, ${col("ZANNOTATIONCREATIONDATE")} AS date,
           ${col("ZANNOTATIONSTYLE")} AS style, ${col("ZPLLOCATIONRANGESTART")} AS debut
      FROM ZAEANNOTATION
     ORDER BY ${col("ZANNOTATIONCREATIONDATE")}, ZANNOTATIONUUID`).all() as Array<Record<string, unknown>>;

  const r: LectureAppleBooks = {
    lignes: lignes.length, surlignages: [], sansTexte: 0, supprimees: 0, absentes,
    bibliotheque: livres !== null, livresInconnus: 0,
  };
  const inconnus = new Set<string>();
  const vus = new Set<string>();
  for (const l of lignes) {
    const texte = l.texte === null || l.texte === undefined ? "" : String(l.texte);
    if (l.id === null || l.id === undefined || !texte.trim()) { r.sansTexte++; continue; }
    if (Number(l.supprimee ?? 0) === 1) { r.supprimees++; continue; }
    const id = String(l.id);
    if (vus.has(id)) continue;
    vus.add(id);
    const livre = String(l.livre ?? "");
    const connu = livres?.get(livre);
    if (livres && !connu) inconnus.add(livre);
    const ouvrage = connu ? (connu.auteur ? `${connu.titre} (${connu.auteur})` : connu.titre) : livre || "(livre inconnu)";
    const pos = { livre, cfi: l.cfi ?? null, debut: l.debut ?? null, style: l.style ?? null };
    const date = typeof l.date === "number" || (typeof l.date === "string" && l.date.trim() && Number.isFinite(Number(l.date)))
      ? new Date((Number(l.date) + EPOQUE_CORE_DATA) * 1000).toISOString() : null;
    r.surlignages.push({
      cle: id, ouvrage, auteur: connu?.auteur ?? null, texte,
      note: l.note && String(l.note).trim() ? String(l.note) : null,
      langue: connu?.langue ?? null,
      page: null, emplacement: null,
      position: JSON.stringify(pos),
      ajouteLe: date,
    });
  }
  r.livresInconnus = inconnus.size;
  return r;
}

/** Lit Apple Books sous un dossier `Documents` — par défaut, celui de ce Mac. Les deux
 *  bases sont copiées avant d'être ouvertes, et la copie est effacée ensuite. */
export async function lireAppleBooksDuDisque(dossier?: string): Promise<LectureAppleBooks> {
  const d = dossier ?? await dossierAppleBooksParDefaut();
  if (!d)
    throw new AppleBooksIntrouvable(
      "Apple Books ne se lit que sur un Mac : ses surlignages sont dans une base locale du Mac,\n" +
      "et ibid ne tourne pas ici sur macOS.");
  const { annotations, bibliotheque } = await basesAppleBooks(d);
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const travail = mkdtempSync(join(tmpdir(), "ibid-apple-books-"));
  const ouvertes: DatabaseSync[] = [];
  try {
    const a = await ouvrirCopie(annotations, travail, "AEAnnotation.sqlite");
    ouvertes.push(a);
    const b = bibliotheque ? await ouvrirCopie(bibliotheque, travail, "BKLibrary.sqlite") : null;
    if (b) ouvertes.push(b);
    return lireSurlignagesAppleBooks(a, b);
  } finally {
    for (const db of ouvertes) db.close();
    rmSync(travail, { recursive: true, force: true });
  }
}
