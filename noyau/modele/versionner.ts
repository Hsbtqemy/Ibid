// MOD-4 — ajouter une version à un passage déjà saisi.
//
// LE GESTE CENTRAL DE L'INVARIANT 2, et il n'avait aucune porte. « Les versions
// (original, traductions, translittération) pendent du passage » — le schéma le tient
// depuis la première migration, le jeu d'essai pose trois versions sur la caverne, et
// `saisir` crée TOUJOURS un passage neuf. Entrer l'original grec puis sa traduction
// demandait donc d'ouvrir le SQL.
//
// C'est le cinquième cas trouvé le 21 septembre de la même forme : le schéma prévoit,
// aucune commande ne sait produire, et la fixture écrit en SQL direct. MOD-4 en fait une
// règle — quand un cas du schéma n'existe que dans la fixture, vérifier qu'une commande
// sait le produire.
//
// ─── Comment on désigne le passage d'accueil ─────────────────────────────────
//
// Par `designer`, comme `classer`, `corriger` et `oceriser` : `--trouve "mots"` ou
// `--version IDENT`, avec un refus qui nomme les candidates quand il y en a plusieurs.
// L'arbitrage que la fiche laissait ouvert se répondait donc tout seul, et il valait
// mieux le vérifier que le trancher.
//
// Et une conséquence heureuse : on désigne une VERSION, pas un passage. `derived_from_id`
// — encore une colonne que rien n'avait jamais écrite — devient une évidence plutôt
// qu'une supposition : « j'ajoute la traduction DE CE texte-là ».

import type { DatabaseSync } from "node:sqlite";
import { ulid } from "./id.ts";
import { plier, REGLE_VERSION } from "../typo/regles.ts";
import {
  autoriteParDefaut, EditionInconnue, ROLES, AUTORITES, RoleInconnue, AutoriteInconnue,
  verifierVocabulaire,
} from "./saisie.ts";
import { commencer } from "./transaction.ts";
import { plainteDuLocator } from "../rendu/formes.ts";
import { LocatorEtiquete } from "./saisie.ts";
import { plainteDeLangue, LangueMalformee } from "../typo/langue.ts";
import { traducteurDeNom, traducteursDe } from "./oeuvres.ts";

// Ré-exportés : le vocabulaire d'une version vit à la porte principale, mais il est
// légitime de le demander à celle-ci.
export { ROLES, AUTORITES, RoleInconnue, AutoriteInconnue };
import { avisDeLangueNeuve } from "./saisie.ts";
import { rogner, poserMarques, type Marque } from "./mise-en-forme.ts";
import { Refusable } from "../refus.ts";

export class PassageInconnu extends Refusable {}
export class VersionEtrangere extends Refusable {}
export class TexteVide extends Refusable {}

export type Role = (typeof ROLES)[number];

export type Ajout = {
  passage: string;
  texte: string;
  langue: string;
  role?: Role;
  autorite?: "published" | "own" | "unpublished_other";
  edition?: string | null;
  locator?: string | null;
  typeLocator?: "page" | "epub_cfi" | "kindle_location" | "other" | null;
  /** La version dont celle-ci est tirée. Doit appartenir au MÊME passage : la base
   *  l'exige par une clé composée, et on le dit ici plutôt que de laisser sortir une
   *  erreur de contrainte. */
  derivedeDe?: string | null;
  /** Qui a fait cette version — traduit, translittéré, modernisé. Une personne à nous
   *  (invariant 4), créée si elle manque ; `traducteurTri` est la forme sous laquelle on
   *  la RANGE. */
  traducteur?: string | null;
  traducteurTri?: string | null;
  /** La mise en forme, comptée sur `texte` tel qu'il est donné ici. */
  marques?: readonly Marque[];
};

/** Ajoute une version à un passage existant, et rend son identifiant.
 *
 *  `is_base` reste à 0, toujours : le schéma n'admet qu'une base par passage
 *  (`text_version_une_base`), et la base est le texte par lequel le passage est entré.
 *  Changer de base est un autre geste, qui n'existe pas encore — et le dire vaut mieux
 *  que laisser une contrainte parler à notre place. */
export function versionner(db: DatabaseSync, a: Ajout): string {
  const texte = a.texte.trim();
  if (!texte) throw new TexteVide("une version sans texte n'en est pas une");

  // La MÊME règle qu'à la saisie, par les mêmes fonctions : une règle tenue à une porte
  // sur deux n'est pas une règle.
  const langueFautive = plainteDeLangue(a.langue);
  if (langueFautive) throw new LangueMalformee(langueFautive);

  const etiquete = a.locator ? plainteDuLocator(a.locator, a.typeLocator ?? null) : null;
  if (etiquete) throw new LocatorEtiquete(etiquete);

  const existe = db.prepare("SELECT 1 FROM passage WHERE id = ?").get(a.passage);
  if (!existe) throw new PassageInconnu(`aucun passage ${a.passage}`);

  // Les deux valeurs que la BASE contrôle, contrôlées ici pour être NOMMÉES. Sans ça,
  // une édition inconnue et une autorité inventée sortaient en `ERR_SQLITE_ERROR`
  // « constraint failed », avec la pile — ce que la règle du dépôt refuse : « les refus
  // que le noyau nomme deviennent des réponses lisibles ». `saisir` le faisait déjà pour
  // l'édition ; cette porte-ci, écrite après, l'avait oublié.
  if (a.edition) {
    const l = db.prepare("SELECT 1 FROM edition WHERE id = ?").get(a.edition);
    if (!l) throw new EditionInconnue(
      `aucune édition ne porte l'identifiant ${a.edition}.\n` +
      "  Les lister : npm run editions\n" +
      "  Les rapatrier de Zotero : npm run importer\n" +
      '  En nommer une que Zotero ne connaît pas : npm run editions -- --nommer "…"');
  }
  // Le MÊME contrôle qu'à la saisie, par la même fonction. Il vivait ici seulement, et
  // le commentaire de `ROLES` prétendait déjà que « toutes les portes en héritent » —
  // ce qui était faux de la porte principale.
  verifierVocabulaire(a.role, a.autorite);

  if (a.derivedeDe) {
    const d = db.prepare("SELECT passage_id FROM text_version WHERE id = ?")
      .get(a.derivedeDe) as { passage_id?: unknown } | undefined;
    if (!d?.passage_id) throw new VersionEtrangere(`aucune version ${a.derivedeDe}`);
    if (String(d.passage_id) !== a.passage)
      throw new VersionEtrangere(
        "cette version appartient à un autre passage.\n" +
        "Une version ne peut être tirée que d'une version du MÊME passage : sinon la " +
        "page citée suivrait un texte qu'on ne cite pas — c'est l'invariant 3.");
  }

  const id = ulid();
  const transaction = commencer(db);
  try {
    db.prepare(`INSERT INTO text_version
                (id, passage_id, role, language, text_raw, authority, origin,
                 edition_id, locator, locator_kind, derived_from_id, is_base)
                VALUES (?,?,?,?,?,?,'manual',?,?,?,?,0)`)
      .run(id, a.passage, a.role ?? "translation", a.langue, texte,
           a.autorite ?? autoriteParDefaut(a.edition),
           a.edition ?? null, a.locator ?? null, a.typeLocator ?? null,
           a.derivedeDe ?? null);
    // La clé de pliage AVEC le texte, et non à un passage d'indexeur plus tard : une
    // version qu'on vient d'ajouter et qu'aucun mot ne retrouve donne l'impression que
    // rien n'a été enregistré. C'est le défaut que TYP-1 poursuit.
    db.prepare("INSERT INTO text_version_fold (version_id, fold_key, rule_version) VALUES (?,?,?)")
      .run(id, plier(texte), REGLE_VERSION);
    if (a.marques?.length) poserMarques(db, id, rogner(a.texte, a.marques).marques);
    // DANS la transaction : une version refusée pour son traducteur — un original qui en
    // nommerait un — ne doit pas rester en base sans lui.
    if (a.traducteur?.trim())
      traducteurDeNom(db, id, a.traducteur.trim(), a.traducteurTri?.trim() || undefined);
    transaction.valider();
  } catch (e) {
    transaction.annuler();
    throw e;
  }
  return id;
}

/** Les versions d'un passage, la base d'abord. Sert à montrer ce que le passage porte
 *  désormais : une commande qui ajoute sans montrer laisse deviner. */
export function versionsDe(db: DatabaseSync, passage: string): Array<{
  id: string; role: string; langue: string; texte: string; base: boolean;
  tireeDe: string | null;
  /** Qui l'a faite : traducteur, translittérateur, moderniseur. Vide pour un original. */
  traducteurs: string[];
}> {
  return (db.prepare(`SELECT id, role, language, text_raw, is_base, derived_from_id
                        FROM text_version WHERE passage_id = ?
                       ORDER BY is_base DESC, created_at`).all(passage) as Record<string, unknown>[])
    .map((l) => ({
      id: String(l.id), role: String(l.role), langue: String(l.language),
      texte: String(l.text_raw), base: Number(l.is_base) === 1,
      tireeDe: l.derived_from_id === null || l.derived_from_id === undefined
        ? null : String(l.derived_from_id),
      traducteurs: traducteursDe(db, String(l.id)),
    }));
}

// ─── ligne de commande ────────────────────────────────────────────────────────

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("./migrer.ts");
  const { baseOuSortir, baseDemandee, texteEntrant, EntreeIllisible, lecteur } =
    await import("./entree.ts");
  const { designer, expliquer } = await import("./designer.ts");
  const ed = await import("./editions.ts");

  const args = process.argv.slice(2);
  const arg = lecteur(args);

  const { OPTIONS_DE_LA_PORTE, drapeau } = await import("./entree.ts");
  const CONNUES = [...OPTIONS_DE_LA_PORTE, "trouve", "version", "texte", "fichier",
                   "langue", "role", "page", "edition", "autorite", "sans-source",
                   "traducteur", "traducteur-tri", "help", "aide"];
  const inconnues = args.filter((a) => a.startsWith("--"))
    .map((a) => a.replace(/^--/, "").split("=")[0]!)
    .filter((n) => !CONNUES.includes(n));
  if (inconnues.length) {
    console.error(
      `option inconnue : ${inconnues.map((n) => `--${n}`).join(", ")}\n` +
      "Ignorée, la version serait entrée SANS ce qu'elle porte.\n" +
      `Celles qui existent : ${CONNUES.map((n) => `--${n}`).join(" ")}`);
    process.exit(2);
  }

  let texte = "";
  try { texte = texteEntrant(arg); } catch (e) {
    if (!(e instanceof EntreeIllisible)) throw e;
    console.error((e as Error).message);
    process.exit(1);
  }

  if (drapeau(args, "help") || drapeau(args, "aide") || !texte
      || (!arg("trouve") && !arg("version"))) {
    console.error(
      "usage : versionner --trouve \"mots de la citation\" --texte \"…\" --langue fr\n\n" +
      "  Ajoute une VERSION à un passage déjà saisi : l'original grec est entré, on y\n" +
      "  ajoute sa traduction. Les deux pendent du même passage, donc du même lieu\n" +
      "  textuel — c'est l'invariant 2, et c'est ce qui fait qu'un index locorum les\n" +
      "  compte comme deux occurrences du MÊME endroit.\n\n" +
      "  La version ajoutée est tirée de celle qu'on désigne : « la traduction DE ce\n" +
      "  texte-là ». Rien n'est supposé.\n\n" +
      "  --trouve \"mots\"      la citation d'accueil\n" +
      "  --version IDENT      la même, désignée sans ambiguïté\n" +
      "  --texte \"…\"          le texte de la version, ou --fichier <chemin>\n" +
      `  --langue <étiquette> fr, grc, la…  (obligatoire : sans elle, « une requête\n` +
      "                       restreinte à une langue ignore les autres versions »)\n" +
      `  --role <${ROLES.join("|")}>\n` +
      "                       défaut : translation\n" +
      "  --page \"273\"         la page de CETTE version — invariant 3 : une traduction\n" +
      "                       n'a pas la pagination de l'original\n" +
      "  --edition LIBELLÉ    l'édition d'où elle vient — npm run editions les liste,\n" +
      "                       et en nomme une que Zotero ne connaît pas\n" +
      "  --autorite <published|own|unpublished_other>\n" +
      "  --traducteur \"Nom\"   qui a fait cette version — traduit, translittéré,\n" +
      "                       modernisé. Une personne à nous, créée au besoin\n" +
      "  --traducteur-tri \"Bréan, Simon\"  la forme sous laquelle on le RANGE\n" +
      "  --base FICHIER       défaut : ibid.db");
    process.exit(2);
  }

  const langue = arg("langue");
  if (!langue) {
    console.error("--langue manque. Une version sans langue rend infaisable « une requête\n" +
                  "restreinte à une langue ignore les autres versions du passage ».");
    process.exit(2);
  }

  const db = baseOuSortir(baseDemandee(arg("base")));
  migrer(db);
  const fin = (code = 0) => { db.close(); process.exit(code); };

  // L'édition se donne par son LIBELLÉ, pas par son identifiant. Un ULID ne se tape pas,
  // et la commande qui nomme une édition annonçait justement `--edition "libellé"` :
  // conseiller un remède que le code refuse est le défaut du garde-fou, repris ici avant
  // qu'il n'atteigne personne.
  let edition: string | undefined;
  if (arg("edition") !== undefined) {
    try { edition = ed.designerEdition(db, arg("edition")!).id; }
    catch (e) {
      if (!(e instanceof ed.Introuvable) && !(e instanceof ed.Ambigue)) throw e;
      console.error((e as Error).message);
      fin(1);
    }
  }

  let d;
  try { d = designer(db, { trouve: arg("trouve"), version: arg("version") },
                     (m) => console.error(`${m}\n`)); }
  catch (e) { console.error(expliquer(e)); fin(1); }

  let ajoutee;
  try {
    ajoutee = versionner(db, {
      passage: d!.passage, texte, langue,
      ...(arg("role") ? { role: arg("role") as Role } : {}),
      ...(edition ? { edition } : {}),
      ...(arg("page") ? { locator: arg("page"), typeLocator: "page" as const } : {}),
      ...(arg("autorite") ? { autorite: arg("autorite") as Ajout["autorite"] } : {}),
      ...(arg("traducteur") ? { traducteur: arg("traducteur"), traducteurTri: arg("traducteur-tri") } : {}),
      // Tirée de la version DÉSIGNÉE : c'est ce que le geste dit, et non une supposition.
      derivedeDe: d!.version,
    });
  } catch (e) {
    // TOUT REFUS NOMMÉ. La liste d'avant a été rallongée trois fois en deux jours, et
    // chaque oubli sortait avec sa pile.
    if (!(e instanceof Refusable)) throw e;
    console.error((e as Error).message);
    fin(1);
  }

  console.log(`version  ${ajoutee}`);
  console.log(`ajoutée au passage de : ${d!.texte.slice(0, 60)}${d!.texte.length > 60 ? "…" : ""}`);
  console.log("\nCe passage porte maintenant :");
  for (const v of versionsDe(db, d!.passage))
    console.log(`  ${v.base ? "★" : " "} ${v.langue.padEnd(4)} ${v.role.padEnd(15)} ` +
                `${v.texte.slice(0, 44)}${v.texte.length > 44 ? "…" : ""}` +
                (v.traducteurs.length ? `  — trad. ${v.traducteurs.join(", ")}` : ""));
  console.log("\n★ la base — le texte par lequel le passage est entré. Changer de base est" +
              "\n  un autre geste, qui n'existe pas encore.");
  const avis = avisDeLangueNeuve(db, langue);
  if (avis) console.log(`\n${avis}`);
  fin();
}
