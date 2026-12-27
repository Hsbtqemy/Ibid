// IMP-1 — relever une base de liseuse Kobo, sans y écrire un octet.
//
// Le cas facile des deux, et il le sera d'autant plus qu'on aura regardé avant : Kobo tient
// ses surlignages dans une base SQLite, avec un identifiant par surlignage. L'identité est
// DONNÉE, comme la clé d'une annotation Zotero — mais la fiche demande de relever le schéma
// réel plutôt que de le supposer, et elle a raison de le demander : ce dépôt a déjà
// découvert, contre un Zotero réel, que deux API n'appellent pas la bibliothèque
// personnelle par le même nom.
//
// ─── Deux dangers, et le second est le pire ───────────────────────────────────
//
// LE PREMIER : `ouvrir()` de ce dépôt applique nos migrations. Appliqué à la base d'un
// Kobo, il y créerait nos tables — dans la base d'un appareil qui n'est pas le nôtre, et
// que son propre logiciel relira. Ce module ouvre donc `node:sqlite` DIRECTEMENT, en
// lecture seule, et ne passe par aucune aide de `modele/`. Le commentaire est ici parce
// que l'erreur serait invisible : nos migrations s'appliquent sans bruit.
//
// LE SECOND : la base d'un Kobo branché est la base d'un logiciel qui tourne. La règle du
// mono-écrivain vaut pour la NÔTRE ; celle de Kobo n'est pas la nôtre du tout, et c'est
// une raison de plus de n'y rien écrire. Lire en place ou sur une copie reste un arbitrage
// ouvert de la fiche ; ce relevé, lui, se contente d'une ouverture en lecture seule, qui
// est ce qu'on peut garantir sans trancher.
//
// ─── Ce qui ne sort pas ───────────────────────────────────────────────────────
//
// Aucun texte surligné. Des noms de colonnes, des comptes, des taux de remplissage, et la
// FORME des valeurs de position — jamais une valeur de texte. Le relevé d'une liseuse est
// le relevé d'une lecture.

import type { DatabaseSync } from "node:sqlite";
import { Refusable } from "../refus.ts";

export class BaseKoboIllisible extends Refusable {}

export type Colonne = {
  nom: string;
  type: string;
  /** Combien de lignes portent une valeur non nulle. Un champ toujours nul est un champ
   *  que l'appareil n'emploie pas, et c'est ce qu'on veut savoir avant d'y compter. */
  remplies: number;
  /** Combien de valeurs DISTINCTES. Égal au nombre de lignes : candidat à l'identité. */
  distinctes: number;
  /** Les valeurs, quand il y en a peu ET qu'aucune n'est de la prose — un champ de type,
   *  un drapeau. Sinon rien : une colonne de passages n'est pas une énumération, même
   *  quand elle n'en porte que huit. */
  valeurs: string[] | null;
  /** La FORME des valeurs, chiffres masqués, quand la colonne ressemble à une position.
   *  C'est ce qui dit si le retour au texte pourra s'en servir. */
  formes: Array<{ forme: string; combien: number }> | null;
  /** Des longueurs, pour les colonnes de texte : jamais leur contenu. */
  longueurs: { min: number; max: number } | null;
};

export type Table = { nom: string; lignes: number; colonnes: Colonne[] };

export type ReleveKobo = {
  fichier: string;
  /** Toutes les tables, la plus fournie d'abord. Le relevé ne devine pas laquelle porte
   *  les signets : il les montre toutes, et l'humain lit. */
  tables: Table[];
  /** Ce que SQLite dit de lui-même, utile quand une version change la forme. */
  version: string;
};

/** Combien de valeurs distinctes on accepte d'énumérer. Au-delà, on ne rend que la forme. */
const ENUMERABLE = 12;
/** Au-delà, une valeur n'est plus une position ni un identifiant. */
const LONG = 60;
/** Au-delà de trois mots, une valeur est de la PROSE, et la prose ne sort jamais.
 *
 *  C'EST LA GARDE QUI MANQUAIT, et le relevé d'une base fabriquée l'a montré tout de suite :
 *  la promesse du module — « aucun texte surligné ne sort » — était fondée sur la LONGUEUR.
 *  Un surlignage de cinquante-sept caractères passait donc sous le plafond et sortait, à
 *  peine masqué de ses chiffres. Un vrai Kobo en porte des centaines.
 *
 *  La longueur était le mauvais critère. Ce qui distingue une position d'un passage n'est
 *  pas sa taille, c'est sa STRUCTURE : une position, un chemin, un identifiant, une date
 *  ne portent pas d'espaces entre des mots. « span#kobo.12.1 » fait un mot,
 *  « 2026-03-01T10:00:00Z » fait un mot, et « un passage surligné qui… » en fait dix.
 *
 *  Un seul mot de trop suffit à taire la colonne entière : c'est le sens sûr de l'erreur.
 *  Une position qu'on ne montre pas coûte un relevé moins riche ; un passage qu'on montre
 *  coûte la lecture de quelqu'un. */
const MOTS_MAX = 3;
const estDeLaProse = (v: string): boolean =>
  v.trim().split(/\s+/).filter(Boolean).length > MOTS_MAX;

const masquer = (v: string): string =>
  v.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, "<uuid>").replace(/\d+/g, "#").slice(0, 80);

/** Ouvre la base d'un appareil EN LECTURE SEULE, sans jamais passer par `ouvrir()`. */
export async function ouvrirKobo(chemin: string): Promise<DatabaseSync> {
  const { DatabaseSync: S } = await import("node:sqlite");
  try {
    const db = new S(chemin, { readOnly: true });
    // UNE LECTURE POUR PROUVER QUE C'EN EST UNE. Ouvrir ne suffit pas : SQLite n'ouvre
    // vraiment le fichier qu'à la première requête, et un fichier qui n'est pas une base
    // passait donc l'ouverture sans un mot pour échouer plus loin — là où le message ne
    // parle plus du fichier qu'on a nommé. Mon propre essai l'a trouvé.
    db.prepare("SELECT count(*) FROM sqlite_master").get();
    return db;
  } catch (e) {
    throw new BaseKoboIllisible(
      `${chemin} ne s'ouvre pas en lecture seule comme une base SQLite.\n` +
      "Sur un Kobo branché, le fichier est dans « .kobo/KoboReader.sqlite » à la racine\n" +
      "du volume. Un dossier caché : il faut demander à le voir.\n" +
      `(${(e as Error).message})`);
  }
}

const compte = (db: DatabaseSync, sql: string): number =>
  Number((db.prepare(sql).get() as { n: unknown }).n);

export function relever(db: DatabaseSync, fichier: string): ReleveKobo {
  const version = String((db.prepare("SELECT sqlite_version() AS v").get() as { v: unknown }).v);
  const noms = db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all().map((l) => String((l as { name: unknown }).name));

  const tables: Table[] = [];
  for (const nom of noms) {
    // Le nom vient de `sqlite_master`, donc de la base elle-même, et il est cité : une
    // table nommée par un appareil n'a pas à respecter nos habitudes.
    const cite = `"${nom.replace(/"/g, '""')}"`;
    const lignes = compte(db, `SELECT count(*) AS n FROM ${cite}`);
    const colonnes: Colonne[] = [];
    for (const c of db.prepare(`PRAGMA table_info(${cite})`).all()) {
      const r = c as { name: unknown; type: unknown };
      const cn = String(r.name);
      const cc = `"${cn.replace(/"/g, '""')}"`;
      const remplies = lignes ? compte(db, `SELECT count(${cc}) AS n FROM ${cite}`) : 0;
      const distinctes = lignes ? compte(db, `SELECT count(DISTINCT ${cc}) AS n FROM ${cite}`) : 0;
      let valeurs: string[] | null = null;
      let formes: Colonne["formes"] = null;
      let longueurs: Colonne["longueurs"] = null;
      if (remplies) {
        const l = db.prepare(
          `SELECT min(length(${cc})) AS mn, max(length(${cc})) AS mx FROM ${cite} WHERE ${cc} IS NOT NULL`)
          .get() as { mn: unknown; mx: unknown };
        longueurs = { min: Number(l.mn), max: Number(l.mx) };
        // L'échantillon sert aux DEUX branches, et la garde de prose se pose une fois
        // pour les deux : le premier jet ne la posait sur aucune, et une énumération de
        // huit surlignages les aurait rendus mot pour mot.
        const echantillon = longueurs.max > LONG ? [] : db.prepare(
          `SELECT ${cc} AS v FROM ${cite} WHERE ${cc} IS NOT NULL LIMIT 2000`)
          .all().map((x) => String((x as { v: unknown }).v));
        const prose = echantillon.some(estDeLaProse);
        if (!prose && echantillon.length) {
          if (distinctes <= ENUMERABLE) {
            valeurs = [...new Set(echantillon)].sort().slice(0, ENUMERABLE);
          } else {
            // Ni énumérable ni de la prose : une position, un chemin, un identifiant, une
            // date. C'est exactement ce dont la fiche demande la forme.
            const par = new Map<string, number>();
            for (const v of echantillon) {
              const f = masquer(v);
              par.set(f, (par.get(f) ?? 0) + 1);
            }
            formes = [...par.entries()].map(([forme, combien]) => ({ forme, combien }))
              .sort((a, b) => b.combien - a.combien).slice(0, 6);
          }
        }
      }
      colonnes.push({ nom: cn, type: String(r.type) || "—", remplies, distinctes,
                      valeurs, formes, longueurs });
    }
    tables.push({ nom, lignes, colonnes });
  }
  return { fichier, tables: tables.sort((a, b) => b.lignes - a.lignes), version };
}

/** Les colonnes qui pourraient porter l'identité : remplies partout, et toutes distinctes.
 *
 *  Rendu comme une LISTE DE CANDIDATS et non comme une réponse. « Ce qui fait identité »
 *  est une question de la fiche, et c'est un humain qui la tranche — l'instrument dit
 *  seulement lesquelles en ont la propriété. */
export const candidatsIdentite = (t: Table): string[] =>
  t.lignes === 0 ? []
    : t.colonnes.filter((c) => c.remplies === t.lignes && c.distinctes === t.lignes)
        .map((c) => c.nom);

// ─── L'import ────────────────────────────────────────────────────────────────
//
// Tranché le 13 décembre, sans base réelle sous les yeux : LA BASE SE LIT SUR UNE COPIE.
// Ouvrir en lecture seule ne suffit pas à n'y rien écrire : une base en mode WAL dont le
// journal n'est pas vide demande, même en lecture, un fichier `-shm` à côté d'elle — donc
// une écriture dans le dossier de l'appareil. La copie, dans un dossier temporaire, rend
// la garantie vraie au lieu de probable. Elle coûte quelques mégaoctets et une seconde.
//
// Le schéma supposé est celui que Kobo emploie depuis des années, et qu'on lit partout :
// une table `Bookmark` avec `BookmarkID`, `VolumeID`, `Text`, `Annotation`, `Type`,
// `Hidden`, `StartContainerPath`… et une table `content` pour le titre. Une colonne
// INDISPENSABLE qui manque fait refuser l'import en la nommant ; une colonne facultative
// qui manque se passe. Le relevé d'une vraie base dira si la liste est juste.

import type { Surlignage } from "./liseuse.ts";

export class SchemaKoboInattendu extends Refusable {}

/** Copie la base (et son journal) dans un dossier temporaire, l'ouvre en lecture seule, et
 *  rend de quoi tout effacer ensuite. */
export async function ouvrirCopieKobo(chemin: string): Promise<{ db: DatabaseSync; fermer: () => void }> {
  const { mkdtempSync, copyFileSync, existsSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  if (!existsSync(chemin)) throw new BaseKoboIllisible(`${chemin} n'existe pas.`);
  const dossier = mkdtempSync(join(tmpdir(), "ibid-kobo-"));
  const copie = join(dossier, "KoboReader.sqlite");
  try {
    copyFileSync(chemin, copie);
    for (const suffixe of ["-wal", "-shm"])
      if (existsSync(chemin + suffixe)) copyFileSync(chemin + suffixe, copie + suffixe);
    const db = await ouvrirKobo(copie);
    return { db, fermer: () => { db.close(); rmSync(dossier, { recursive: true, force: true }); } };
  } catch (e) {
    rmSync(dossier, { recursive: true, force: true });
    throw e;
  }
}

const colonnesDe = (db: DatabaseSync, table: string): Set<string> =>
  new Set(db.prepare(`PRAGMA table_info("${table.replace(/"/g, '""')}")`).all()
    .map((c) => String((c as { name: unknown }).name)));

export type LectureKobo = {
  lignes: number;
  surlignages: Surlignage[];
  /** Les marque-pages et les lignes sans texte : pas des citations. */
  sansTexte: number;
  /** Les surlignages que Kobo garde mais n'affiche plus — effacés par le lecteur. */
  caches: number;
  /** Les colonnes facultatives absentes : ce que l'import n'a pas pu garder. */
  absentes: string[];
};

export function lireSurlignagesKobo(db: DatabaseSync): LectureKobo {
  const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
    .map((l) => String((l as { name: unknown }).name)));
  if (!tables.has("Bookmark"))
    throw new SchemaKoboInattendu(
      "cette base n'a pas de table « Bookmark », où Kobo range ses surlignages.\n" +
      "Le relevé montre ce qu'elle contient :  npm run relever -- --kobo FICHIER");
  const b = colonnesDe(db, "Bookmark");
  const manquent = ["BookmarkID", "VolumeID", "Text"].filter((c) => !b.has(c));
  if (manquent.length)
    throw new SchemaKoboInattendu(
      `la table « Bookmark » n'a pas ${manquent.join(", ")} — l'import ne sait pas lire ` +
      "cette version de Kobo.\nLe relevé montre ce qu'elle contient :  npm run relever -- --kobo FICHIER");
  const facultatives = ["Annotation", "Type", "Hidden", "StartContainerPath", "StartOffset",
                        "EndContainerPath", "EndOffset", "ContentID", "DateCreated"];
  const absentes = facultatives.filter((c) => !b.has(c));
  const col = (c: string) => (b.has(c) ? `b."${c}"` : "NULL");
  const c = tables.has("content") ? colonnesDe(db, "content") : new Set<string>();
  const ccol = (x: string) => (c.has(x) ? `c."${x}"` : "NULL");
  const joint = c.has("ContentID") ? `LEFT JOIN content c ON c.ContentID = b.VolumeID` : "";

  const lignes = db.prepare(`
    SELECT b.BookmarkID AS id, b.VolumeID AS volume, b.Text AS texte,
           ${col("Annotation")} AS note, ${col("Type")} AS sorte, ${col("Hidden")} AS cache,
           ${col("StartContainerPath")} AS de, ${col("StartOffset")} AS de_decalage,
           ${col("EndContainerPath")} AS a, ${col("EndOffset")} AS a_decalage,
           ${col("ContentID")} AS chapitre, ${col("DateCreated")} AS date,
           ${joint ? ccol("Title") : "NULL"} AS titre, ${joint ? ccol("Attribution") : "NULL"} AS auteur,
           ${joint ? ccol("Language") : "NULL"} AS langue
      FROM Bookmark b ${joint}
     ORDER BY ${col("DateCreated")}, b.BookmarkID`).all() as Array<Record<string, unknown>>;

  const r: LectureKobo = { lignes: lignes.length, surlignages: [], sansTexte: 0, caches: 0, absentes };
  const vus = new Set<string>();
  for (const l of lignes) {
    // Les blancs de bord partent : Kobo garde souvent le saut de ligne et l'indentation
    // du XHTML autour du passage surligné. Le My Clippings.txt est rogné de même.
    const texte = l.texte === null || l.texte === undefined ? "" : String(l.texte).trim();
    // Le titre de la table `content` peut se répéter une ligne par chapitre : on ne garde
    // qu'une ligne par signet.
    const id = String(l.id);
    if (vus.has(id)) continue;
    vus.add(id);
    if (!texte.trim() || String(l.sorte ?? "") === "dogear") { r.sansTexte++; continue; }
    if (String(l.cache ?? "").toLowerCase() === "true" || l.cache === 1) { r.caches++; continue; }
    const titre = l.titre ? String(l.titre) : String(l.volume);
    const ouvrage = l.auteur ? `${titre} (${String(l.auteur)})` : titre;
    const pos = { chapitre: l.chapitre ?? null, de: l.de ?? null, deDecalage: l.de_decalage ?? null,
                  a: l.a ?? null, aDecalage: l.a_decalage ?? null };
    r.surlignages.push({
      cle: id, ouvrage, auteur: l.auteur ? String(l.auteur) : null, texte,
      note: l.note && String(l.note).trim() ? String(l.note) : null,
      langue: l.langue && String(l.langue).trim() ? String(l.langue).trim() : null,
      page: null, emplacement: null,
      position: Object.values(pos).some((v) => v !== null) ? JSON.stringify(pos) : null,
      ajouteLe: l.date ? String(l.date) : null,
    });
  }
  return r;
}
