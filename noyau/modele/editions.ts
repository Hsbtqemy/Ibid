// MOD — les éditions qu'on nomme soi-même.
//
// LE SIXIÈME CAS DE LA MÊME FAMILLE. Le schéma prévoyait une édition sans notice Zotero
// depuis le premier jour — `label` est NOT NULL, `zotero_item_key` est nullable, et la
// migration 015 l'écrit noir sur blanc : « une édition SANS notice Zotero — saisie à la
// main, déposée en PDF seul — doit pouvoir exister en nombre ». Aucune commande ne savait
// en produire une. Deux chemins seulement écrivaient dans `edition` : le cache Zotero, et
// le jeu d'essai en SQL direct.
//
// Et le produit s'était mis à démentir son propre schéma. Le refus de `versionner`
// disait : « Les éditions viennent de Zotero : les rapatrier avec npm run importer, ou
// ajouter la version sans édition. » C'était faux, et c'était la seule phrase qu'on
// pouvait lire sur le sujet. Quelqu'un qui cite une édition que Zotero ne connaît pas —
// une photocopie en salle de lecture, un tiré à part, une édition ancienne qu'aucune
// notice ne couvre — n'avait donc pas d'issue, et croyait le refus.
//
// ─── LA FRONTIÈRE, ET DE QUEL CÔTÉ TOMBE LE LIBELLÉ ───────────────────────────
//
// Invariant 4 : Zotero fait foi pour les métadonnées bibliographiques. Le libellé d'une
// édition rapatriée EST une métadonnée bibliographique — `libelles.ts` le recalcule
// depuis le cache à chaque import. Le renommer à la main ne produirait donc pas une
// erreur : ça produirait un silence, le nom tiendrait jusqu'au prochain import et
// disparaîtrait sans que rien ne le dise. C'est refusé ici, et nommé.
//
// Une édition SANS notice, elle, nous appartient en propre, comme les personnes et les
// œuvres. Personne d'autre ne l'écrit, donc personne d'autre ne l'écrase.
//
// ─── CE QUI RESTE OUVERT, ET QUI N'EST PAS ICI ────────────────────────────────
//
// Une édition nommée à la main aujourd'hui et rapatriée de Zotero demain fera deux lignes
// pour un même livre. Les rapprocher est une FUSION, et la fusion est MOD-3 : elle doit
// repointer les versions, garder les citations, et décider laquelle des deux notices fait
// foi. L'écrire à la va-vite ici, sur le seul cas de l'édition, c'est ce que le dépôt
// appelle une règle qui vit dans une fonction — elle tient jusqu'à la deuxième fonction.

import type { DatabaseSync } from "node:sqlite";
import { ulid } from "./id.ts";
import { Refusable } from "../refus.ts";
import { commencer } from "./transaction.ts";
import { auteurDeNom, reconnaitreLAuteur, nomEtPrenom, nomDeListe } from "./oeuvres.ts";
import { CHAMPS_DU_LIVRE, publicationDe, decrireLeLivre, lignePublication, type Publication } from "./publication.ts";

export class Introuvable extends Refusable {}
export class Ambigue extends Refusable {}
export class SousZotero extends Refusable {}
export class LibelleVide extends Refusable {}
export class AutreAuteur extends Refusable {}

export type Edition = {
  id: string;
  libelle: string;
  /** L'œuvre à laquelle elle se rattache, si on la lui a donnée. */
  oeuvre: string | null;
  oeuvreTitre: string | null;
  /** Vraie quand une notice Zotero la porte : son libellé ne nous appartient plus. */
  deZotero: boolean;
  /** Combien de versions la citent. Une édition à zéro version n'est encore rien. */
  versions: number;
};

const LECTURE = `
  SELECT e.id, e.label, e.work_id, w.title AS work_title, e.zotero_item_key,
         (SELECT count(*) FROM text_version v WHERE v.edition_id = e.id) AS n
    FROM edition e
    LEFT JOIN work w ON w.id = e.work_id
   ORDER BY e.label`;

const lire = (l: Record<string, unknown>): Edition => ({
  id: String(l.id),
  libelle: String(l.label),
  oeuvre: l.work_id == null ? null : String(l.work_id),
  oeuvreTitre: l.work_title == null ? null : String(l.work_title),
  deZotero: l.zotero_item_key != null,
  versions: Number(l.n),
});

/** Toutes les éditions, par libellé. */
export function editions(db: DatabaseSync): Edition[] {
  return (db.prepare(LECTURE).all() as Record<string, unknown>[]).map(lire);
}

/** L'édition de ce libellé exact, ou de cet identifiant. */
export function editionDeLibelle(db: DatabaseSync, libelle: string): Edition | null {
  return editions(db).find((e) => e.libelle === libelle || e.id === libelle) ?? null;
}

/** L'édition que ce fragment désigne, sans ambiguïté.
 *
 *  Le même geste que `designer` pour les citations : un identifiant est intenable à la
 *  main, et un fragment qui en désigne deux doit REFUSER en les nommant plutôt que d'en
 *  choisir une. Le libellé exact l'emporte sur le fragment : « Garnier » ne devient pas
 *  ambigu parce qu'une autre édition s'appelle « Garnier-Flammarion ». */
export function designerEdition(db: DatabaseSync, fragment: string): Edition {
  const propre = fragment.trim();
  // UNE DÉSIGNATION VIDE NE DÉSIGNE RIEN. `includes("")` est vrai de tout libellé : une
  // chaîne vide choisissait donc la seule édition de la base, ou refusait comme « ambiguë »
  // s'il y en avait deux. Mesuré le 23 septembre — `--edition=` a attaché une édition à
  // une version dont l'auteur venait de dire qu'elle n'en avait pas.
  if (!propre) throw new Introuvable(
    "aucune édition n'est désignée : la désignation est vide.");
  const exact = editionDeLibelle(db, fragment);
  if (exact) return exact;
  const cherche = fragment.toLocaleLowerCase();
  const vues = editions(db).filter((e) => e.libelle.toLocaleLowerCase().includes(cherche));
  if (vues.length === 1) return vues[0]!;
  if (vues.length === 0) throw new Introuvable(
    `aucune édition ne répond à « ${fragment} ».\n` +
    "  Les lister : npm run editions\n" +
    '  En nommer une : npm run editions -- --nommer "Les Belles Lettres, 1932"');
  throw new Ambigue(
    `« ${fragment} » désigne ${vues.length} éditions :\n` +
    vues.map((e) => `  ${e.libelle}`).join("\n") +
    "\nEn donner le libellé entier.");
}

/** Nomme une édition, et rend son identifiant. Celle qui porte déjà ce libellé est
 *  REPRISE plutôt que doublée — deux éditions du même nom répartiraient les citations
 *  d'un même livre entre elles, et « mes citations de ce livre » en montrerait la moitié
 *  sans que rien ne soit signalé. C'est le raisonnement de la migration 015, appliqué au
 *  libellé puisqu'il n'y a pas de notice pour le tenir.
 *
 *  `oeuvre` est facultative et se pose sur une édition déjà là : on nomme souvent
 *  l'édition avant de savoir à quelle œuvre on la rattachera. */
export function nommerEdition(
  db: DatabaseSync, libelle: string, oeuvre?: string | null,
): string {
  const propre = libelle.trim();
  if (!propre) throw new LibelleVide("une édition sans libellé n'en est pas une");
  const vue = editionDeLibelle(db, propre);
  if (vue) {
    if (oeuvre && oeuvre !== vue.oeuvre)
      db.prepare("UPDATE edition SET work_id = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?")
        .run(oeuvre, vue.id);
    return vue.id;
  }
  const id = ulid();
  db.prepare("INSERT INTO edition (id, work_id, label) VALUES (?,?,?)")
    .run(id, oeuvre ?? null, propre);
  return id;
}

/** L'auteur d'un LIVRE, quand on n'a pas nommé d'œuvre. Rend l'œuvre qui le porte.
 *
 *  Pour un livre courant, le livre et l'œuvre sont la même chose, et demander les deux
 *  était une question sans réponse. Un auteur s'attache pourtant toujours à une œuvre
 *  (`work_creator`) : on prend celle du livre, ou on lui en donne une à son titre.
 *
 *  L'œuvre neuve est NEUVE, jamais cherchée par son titre comme le fait `oeuvreDeTitre` :
 *  « Poésies » est un livre de Rimbaud et un livre de Mallarmé, et personne n'a dit ici
 *  que c'était la même œuvre.
 *
 *  Un livre qui a déjà un AUTRE auteur refuse : ajouter le second donnerait deux auteurs à
 *  toutes les citations déjà prises dans ce livre, sans un mot. */
export function auteurDuLivre(
  db: DatabaseSync, edition: string, auteurs: ReadonlyArray<{ nom: string; tri?: string }>,
): string {
  const e = editions(db).find((x) => x.id === edition);
  if (!e) throw new Introuvable(`aucune édition ${edition}`);
  let oeuvre = e.oeuvre;
  if (!oeuvre) {
    oeuvre = ulid();
    db.prepare("INSERT INTO work (id, title, sort_title) VALUES (?,?,?)")
      .run(oeuvre, e.libelle, e.libelle);
    db.prepare("UPDATE edition SET work_id = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?")
      .run(oeuvre, e.id);
  }
  const connus = (db.prepare(`
    SELECT pe.name AS nom FROM work_creator wc JOIN person pe ON pe.id = wc.person_id
     WHERE wc.work_id = ? AND wc.role = 'author' ORDER BY wc.rank`)
    .all(oeuvre) as Array<{ nom: string }>).map((x) => String(x.nom));
  // Un seul reconnu suffit : « Deleuze » déjà là, « Guattari » le rejoint.
  const nouveaux = auteurs.filter((a) => !reconnaitreLAuteur(db, oeuvre!, a));
  if (connus.length && auteurs.length && nouveaux.length === auteurs.length) throw new AutreAuteur(
    `« ${e.libelle} » est déjà enregistré avec pour auteur ${connus.join(", ")}.\n` +
    "Si c'est la même personne, l'écrire de la même façon. Si le texte vient d'un livre " +
    "à plusieurs auteurs, donner aussi son titre dans « œuvre ».");
  for (const a of nouveaux) auteurDeNom(db, oeuvre, a.nom, a.tri);
  return oeuvre;
}

/** Reprend le libellé d'une édition qui nous appartient.
 *
 *  Une édition rapatriée est REFUSÉE : son libellé se recalcule depuis le cache à chaque
 *  import, et le renommer ici tiendrait jusqu'au prochain `npm run importer`. Un nom qui
 *  disparaît sans que rien ne le dise est pire que le refus. */
export function renommerEdition(db: DatabaseSync, id: string, libelle: string): Edition {
  const propre = libelle.trim();
  if (!propre) throw new LibelleVide("une édition sans libellé n'en est pas une");
  const avant = editions(db).find((e) => e.id === id);
  if (!avant) throw new Introuvable(`aucune édition ${id}`);
  if (avant.deZotero) throw new SousZotero(
    `« ${avant.libelle} » vient d'une notice Zotero : son libellé s'y recalcule à chaque\n` +
    "import, et le reprendre ici tiendrait jusqu'au prochain — puis disparaîtrait sans\n" +
    "rien dire. C'est l'invariant 4 : Zotero fait foi pour les métadonnées.\n" +
    "  Le corriger DANS Zotero, puis : npm run importer -- --ecrire");
  const autre = editions(db).find((e) => e.libelle === propre && e.id !== id);
  if (autre) throw new Ambigue(
    `« ${propre} » est déjà le libellé d'une autre édition.\n` +
    "Deux éditions du même nom répartiraient les citations d'un même livre entre elles.");
  db.prepare("UPDATE edition SET label = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?")
    .run(propre, id);
  return editions(db).find((e) => e.id === id)!;
}

// ─── corriger un livre ────────────────────────────────────────────────────────
//
// Ce qu'un import a mal nommé se reprend ici : le titre, les auteurs, l'adresse. Une
// correction porte sur le LIVRE, donc sur toutes ses citations ; ranger une citation dans un
// autre livre est l'autre geste, `changerDeLivre`.

/** Les auteurs écrits d'un trait : « Deleuze, Gilles ; Guattari, Félix ». */
export const lireAuteurs = (texte: string): Array<{ nom: string; tri: string }> =>
  texte.split(";").map((x) => x.trim()).filter(Boolean).map((x) => nomEtPrenom(x));

/** L'œuvre qui porte les auteurs d'un livre : la sienne, ou celle que toutes ses citations
 *  partagent quand il n'en a pas. */
export function oeuvreDuLivre(db: DatabaseSync, edition: string): string | null {
  const l = db.prepare(`
    SELECT COALESCE(e.work_id, (SELECT max(p.work_id) FROM text_version v JOIN passage p ON p.id = v.passage_id
                                 WHERE v.edition_id = e.id HAVING count(DISTINCT p.work_id) = 1)) AS w
      FROM edition e WHERE e.id = ?`).get(edition) as { w: string | null } | undefined;
  return l?.w ?? null;
}

/** Les auteurs d'un livre, dans la forme que `lireAuteurs` relit. Vide quand il n'en a pas. */
export function auteursDuLivre(db: DatabaseSync, edition: string): string {
  const oeuvre = oeuvreDuLivre(db, edition);
  return oeuvre === null ? "" : (db.prepare(`
    SELECT pe.name AS nom, pe.sort_name AS tri FROM work_creator wc JOIN person pe ON pe.id = wc.person_id
     WHERE wc.work_id = ? AND wc.role = 'author' ORDER BY wc.rank`).all(oeuvre) as Array<{ nom: string; tri: string }>)
    .map((x) => nomDeListe(String(x.nom), String(x.tri))).join(" ; ");
}

export type CorrectionDeLivre = {
  titre?: string;
  /** TOUS les auteurs, d'un trait. Vide : le livre n'en a plus. */
  auteurs?: string;
  publication?: Partial<Publication>;
};

/** Corrige un livre à nous. Un champ absent ne bouge pas. Rend vrai si quelque chose a
 *  changé. À appeler dans une transaction. */
export function corrigerLeLivre(db: DatabaseSync, id: string, c: CorrectionDeLivre): boolean {
  const e = editions(db).find((x) => x.id === id);
  if (!e) throw new Introuvable(`aucune édition ${id}`);
  let change = false;
  if (c.titre !== undefined && c.titre.trim() !== e.libelle) {
    const apres = renommerEdition(db, id, c.titre);
    // L'œuvre née du titre de ce livre le suit ; une œuvre nommée à part garde le sien.
    db.prepare(`UPDATE work SET sort_title = CASE WHEN sort_title = title THEN ? ELSE sort_title END, title = ?
                 WHERE id = ? AND title = ?`).run(apres.libelle, apres.libelle, e.oeuvre, e.libelle);
    change = true;
  }
  if (c.auteurs !== undefined && c.auteurs.trim() !== auteursDuLivre(db, id)) {
    if (e.deZotero) throw new SousZotero(
      `« ${e.libelle} » vient d'une notice Zotero, qui fait foi : ses auteurs se corrigent dans\n` +
      "Zotero, puis :  npm run importer -- --ecrire");
    const auteurs = lireAuteurs(c.auteurs);
    const oeuvre = oeuvreDuLivre(db, id) ?? (auteurs.length ? auteurDuLivre(db, id, []) : null);
    if (oeuvre) {
      db.prepare("DELETE FROM work_creator WHERE work_id = ? AND role = 'author'").run(oeuvre);
      for (const a of auteurs) auteurDeNom(db, oeuvre, a.nom, a.tri === a.nom ? undefined : a.tri);
      db.prepare(`UPDATE passage SET work_id = ? WHERE work_id IS NULL
                     AND id IN (SELECT passage_id FROM text_version WHERE edition_id = ? AND is_base = 1)`).run(oeuvre, id);
      change = true;
    }
  }
  if (c.publication && decrireLeLivre(db, id, c.publication)) change = true;
  return change;
}

/** Range une version dans un autre livre. Rend faux quand elle y est déjà.
 *
 *  Une annotation Zotero est refusée : son livre est la notice dont elle pend, et l'import
 *  suivant l'y remettrait sans rien dire. */
export function changerDeLivre(db: DatabaseSync, version: string, edition: string): boolean {
  const v = db.prepare("SELECT passage_id, edition_id, origin, is_base FROM text_version WHERE id = ?").get(version) as
    { passage_id: string; edition_id: string | null; origin: string; is_base: number } | undefined;
  if (!v) throw new Introuvable(`aucune version ${version}`);
  if (v.edition_id === edition) return false;
  if (v.origin === "zotero_annotation") throw new SousZotero(
    "cette citation vient d'une annotation Zotero : son livre est la notice où elle a été\n" +
    "surlignée, et l'import suivant l'y remettrait. La déplacer dans Zotero.");
  const oeuvreDe = (id: string | null) => (id === null ? undefined : db.prepare(
    "SELECT e.work_id AS w, w.title = e.label AS sienne FROM edition e LEFT JOIN work w ON w.id = e.work_id WHERE e.id = ?")
    .get(id) as { w: string | null; sienne: number | null } | undefined);
  const nouveau = oeuvreDe(edition);
  if (!nouveau) throw new Introuvable(`aucune édition ${edition}`);
  const ancien = oeuvreDe(v.edition_id);
  db.prepare("UPDATE text_version SET edition_id = ? WHERE id = ?").run(edition, version);
  if (v.is_base) {
    // Le passage suit l'œuvre de son livre, et seulement elle : une œuvre qu'on lui a donnée
    // à part reste la sienne. Vers un livre sans œuvre, seule tombe l'œuvre née de l'ancien.
    const actuelle = (db.prepare("SELECT work_id AS w FROM passage WHERE id = ?").get(v.passage_id) as { w: string | null }).w;
    if (actuelle === null || (actuelle === ancien?.w && (nouveau.w !== null || ancien.sienne === 1)))
      db.prepare("UPDATE passage SET work_id = ? WHERE id = ?").run(nouveau.w, v.passage_id);
  }
  return true;
}

// ─── ligne de commande ────────────────────────────────────────────────────────
// « Tout dans le noyau s'exerce en ligne de commande. » Et ici c'est la porte elle-même :
// sans elle, une édition que Zotero ne connaît pas ne pouvait naître que d'un INSERT.

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("./migrer.ts");
  const { baseOuSortir, baseDemandee, OPTIONS_DE_LA_PORTE, lecteur, drapeau } = await import("./entree.ts");
  const { oeuvreDeTitre } = await import("./oeuvres.ts");

  const args = process.argv.slice(2);
  const arg = lecteur(args);

  const CONNUES = [...OPTIONS_DE_LA_PORTE, "nommer", "de", "renommer", "en",
                   "decrire", "titre", "auteurs", ...CHAMPS_DU_LIVRE,
                   "help", "aide"];
  const inconnues = args.filter((a) => a.startsWith("--"))
    .map((a) => a.replace(/^--/, "").split("=")[0]!)
    .filter((n) => !CONNUES.includes(n));
  if (inconnues.length) {
    console.error(
      `option inconnue : ${inconnues.map((n) => `--${n}`).join(", ")}\n` +
      "Ignorée, l'édition serait nommée SANS ce qu'elle porte.\n" +
      `Celles qui existent : ${CONNUES.map((n) => `--${n}`).join(" ")}`);
    process.exit(2);
  }

  if (drapeau(args, "help") || drapeau(args, "aide")) {
    console.error(
      "usage : editions\n" +
      "        editions --nommer \"Les Belles Lettres, 1932\" --de \"La République\"\n" +
      "        editions --renommer \"Belles Lettres\" --en \"Les Belles Lettres, 1932\"\n" +
      "        editions --decrire \"Mille plateaux\" --lieu Paris --editeur Minuit --date 1980\n\n" +
      "  Les éditions, et de quoi en nommer une que Zotero ne connaît pas : une\n" +
      "  photocopie de salle de lecture, un tiré à part, une édition ancienne. Celles\n" +
      "  qui viennent d'une notice portent leur libellé de Zotero, qui fait foi.\n\n" +
      "  (sans option)        les éditions, leur œuvre, ce qui les cite\n" +
      "  --nommer LIBELLÉ     nomme une édition, ou reprend celle qui porte ce libellé\n" +
      "  --de TITRE           l'œuvre à laquelle la rattacher (créée si besoin)\n" +
      "  --renommer LIBELLÉ   l'édition à reprendre, entière ou par un fragment\n" +
      "  --en LIBELLÉ         son nouveau libellé\n" +
      "  --decrire LIBELLÉ    le livre dont on donne l'adresse, entier ou par un fragment :\n" +
      "                       --lieu --editeur --date --collection --volume --mention --isbn ;\n" +
      "                       et --titre, --auteurs \"Deleuze, Gilles ; Guattari, Félix\" ;\n" +
      "                       une valeur vide efface\n" +
      "  --base FICHIER       défaut : ibid.db");
    process.exit(2);
  }

  // Une option que le MODE ne lit pas est refusée : `--de` ne vaut qu'avec `--nommer`,
  // et donné avec `--renommer` il serait accepté et ignoré.
  const MODES: Array<[string, string[]]> = [
    ["--nommer", ["de"]],
    ["--renommer", ["en"]],
    ["--decrire", ["titre", "auteurs", ...CHAMPS_DU_LIVRE]],
    ["(liste)", []],
  ];
  const mode = arg("nommer") !== undefined ? "--nommer"
    : arg("renommer") !== undefined ? "--renommer"
    : arg("decrire") !== undefined ? "--decrire" : "(liste)";
  const propres = new Set(MODES.flatMap(([, o]) => o));
  const permises = new Set(MODES.find(([m]) => m === mode)![1]);
  const hors = args.filter((a) => a.startsWith("--"))
    .map((a) => a.replace(/^--/, "").split("=")[0]!)
    .filter((n) => propres.has(n) && !permises.has(n));
  if (hors.length) {
    console.error(
      `${hors.map((n) => `--${n}`).join(", ")} ne vaut pas avec ${mode} : ` +
      "l'option serait ignorée sans un mot.\n" +
      `Avec ${mode} : ${[...permises].map((n) => `--${n}`).join(" ") || "aucune autre"}.`);
    process.exit(2);
  }
  if (arg("nommer") !== undefined && arg("renommer") !== undefined) {
    console.error("--nommer et --renommer sont deux gestes : en donner un seul.");
    process.exit(2);
  }

  const db = baseOuSortir(baseDemandee(arg("base")));
  migrer(db);
  const fin = (code = 0) => { db.close(); process.exit(code); };

  const nommee = arg("nommer");
  if (nommee !== undefined) {
    const titre = arg("de");
    try {
      const avant = editionDeLibelle(db, nommee.trim());
      const id = nommerEdition(db, nommee, titre ? oeuvreDeTitre(db, titre) : null);
      const e = editions(db).find((x) => x.id === id)!;
      console.log(`${avant ? "reprise" : "nommée"}  ${e.libelle}`);
      console.log(`  ${e.oeuvreTitre ? `de « ${e.oeuvreTitre} »` : "— sans œuvre"}`);
      if (!e.oeuvreTitre)
        console.log('  La rattacher : npm run editions -- --nommer "…" --de "titre"');
      console.log("\nLa citer : npm run versionner -- --trouve \"…\" --texte \"…\" " +
                  `--langue fr --edition "${e.libelle}"`);
    } catch (e) {
      if (!(e instanceof LibelleVide)) throw e;
      console.error((e as Error).message);
      fin(1);
    }
    fin();
  }

  const reprise = arg("renommer");
  if (reprise !== undefined) {
    const en = arg("en");
    if (!en) { console.error("--renommer veut --en \"nouveau libellé\"."); fin(2); }
    try {
      const cible = designerEdition(db, reprise);
      const apres = renommerEdition(db, cible.id, en!);
      console.log(`« ${cible.libelle} » → « ${apres.libelle} »`);
      console.log("Les versions pointent un identifiant : aucune n'a bougé.");
    } catch (e) {
      if (!(e instanceof Refusable)) throw e;
      console.error((e as Error).message);
      fin(1);
    }
    fin();
  }

  const decrite = arg("decrire");
  if (decrite !== undefined) {
    try {
      const e = designerEdition(db, decrite);
      const dits = Object.fromEntries(CHAMPS_DU_LIVRE.filter((c) => arg(c) !== undefined).map((c) => [c, arg(c)!]));
      const t = commencer(db);
      let change: boolean;
      try {
        change = corrigerLeLivre(db, e.id, {
          publication: dits,
          ...(arg("titre") !== undefined ? { titre: arg("titre")! } : {}),
          ...(arg("auteurs") !== undefined ? { auteurs: arg("auteurs")! } : {}),
        });
        t.valider();
      } catch (x) { t.annuler(); throw x; }
      console.log(`${change ? "décrit" : "inchangé"}  ${editions(db).find((x) => x.id === e.id)!.libelle}`);
      if (auteursDuLivre(db, e.id)) console.log(`  auteurs : ${auteursDuLivre(db, e.id)}`);
      for (const [c, v] of Object.entries(publicationDe(db, e.id))) if (v) console.log(`  ${c} : ${v}`);
    } catch (e) {
      if (!(e instanceof Refusable)) throw e;
      console.error((e as Error).message);
      fin(1);
    }
    fin();
  }

  const liste = editions(db);
  if (liste.length === 0) {
    console.log("Aucune édition. Elles viennent de Zotero — npm run importer — ou se" +
                "\nnomment ici :" +
                '\n  npm run editions -- --nommer "Les Belles Lettres, 1932"');
    fin();
  }
  for (const e of liste) {
    console.log(`${e.libelle}${e.deZotero ? "   [Zotero]" : ""}`);
    const adresse = lignePublication(publicationDe(db, e.id));
    if (adresse) console.log(`  ${adresse}`);
    console.log(`  ${e.oeuvreTitre ? `« ${e.oeuvreTitre} »` : "— sans œuvre"}` +
                ` · ${e.versions} version${e.versions > 1 ? "s" : ""}`);
  }
  fin();
}
