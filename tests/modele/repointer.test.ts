// MOD-1 — un passage reste repointable.
//
// « MOD-3 doit pouvoir fusionner deux passages : toute référence doit rester repointable,
// donc aucune donnée de passage dénormalisée ailleurs, aucune clé naturelle, aucun
// identifiant gravé dans une chaîne. »
//
// La règle était écrite et tenue, et rien ne la vérifiait. Elle est de celles qui ne se
// démentent pas par un essai particulier mais par une ligne ajoutée un jour dans une autre
// table — d'où un essai GÉNÉRIQUE : on fait la fusion que MOD-3 fera, puis on balaie
// TOUTES les colonnes texte de TOUTES les tables à la recherche de l'identifiant retiré.
//
// Le balayage est ce qui compte. Une dénormalisation future — un libellé recopié, un
// identifiant glissé dans un JSON — tombera ici sans que personne ait pensé à l'y chercher.
//
// Écrire cet essai a montré que « repointable » ne veut pas dire « repointable par un
// UPDATE ». Trois index UNIQUE portent sur `passage_id` ; aucun n'est différable, parce
// qu'un index ne l'est pas. Un UPDATE nu échoue donc sèchement dès que les deux passages
// ont chacun leur texte de base, leur adresse préférée, ou deux adresses dans le même
// système. Les deux premiers se démotent ; le troisième est un arbitrage que MOD-3 doit
// prendre, et le dernier essai le fige noir sur blanc plutôt que de le laisser se
// découvrir en fusionnant pour de vrai.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import type { DatabaseSync } from "node:sqlite";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { ulid } from "../../noyau/modele/id.ts";
import { plier, REGLE_VERSION } from "../../noyau/typo/regles.ts";
import { creer, affecter } from "../../noyau/modele/concepts.ts";
import { creerCollection, citer } from "../../noyau/modele/collections.ts";
import { creerConfrontation } from "../../noyau/memo/cartes.ts";
import { creer as creerDossier, ranger, passages as dossierPassages } from "../../noyau/modele/dossiers.ts";

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

/** Un passage avec tout ce qui peut pendre de lui : deux versions, une adresse, un tag,
 *  un usage qui en cite les deux versions, et les clés de repli que la saisie pose. */
function apparat(db: DatabaseSync, texte: string, mot: string, systeme = "book-line") {
  const { passage, version } = saisir(db, {
    texte, langue: "grc", locator: "76", typeLocator: "page",
    adresse: { systeme, libelle: `Il. ${mot}`, debut: [1, 1], fin: [1, 7] },
  });
  // La deuxième version pend du MÊME passage — c'est tout l'intérêt de l'invariant 2, et
  // la saisie n'expose pas ce geste (elle ouvre toujours un passage). On l'écrit donc en
  // SQL, comme le fait déjà l'essai de migration.
  const autre = ulid();
  const traduit = `${texte} — traduit`;
  db.prepare(`INSERT INTO text_version
              (id, passage_id, role, language, text_raw, authority, origin, is_base)
              VALUES (?,?,'translation','fr',?,'published','manual',0)`)
    .run(autre, passage, traduit);
  db.prepare("INSERT INTO text_version_fold (version_id, fold_key, rule_version) VALUES (?,?,?)")
    .run(autre, plier(traduit), REGLE_VERSION);
  const t = creer(db, `tag ${mot}`);
  affecter(db, passage, t.id);
  ranger(db, passage, creerDossier(db, `dossier ${mot}`).id);
  const col = creerCollection(db, `collection ${mot}`);
  const u = citer(db, { collection: col.id, passage, claim: `ce que ${mot} établit`,
                        versions: [version, autre] });
  // Et une carte de confrontation, qui est la cinquième table à porter `passage_id` :
  // sans elle dans le décor, le balayage ne prouverait rien sur ce qu'a ajouté MEM-1.
  const carte = creerConfrontation(db, version, autre);
  return { passage, version, autre, usage: u.id, carte };
}

/** Toutes les valeurs texte de la base, colonne par colonne, avec leur provenance. */
function toutLeTexte(db: DatabaseSync): Array<{ table: string; colonne: string; valeur: string }> {
  const tables = db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all().map((l) => String((l as { name: unknown }).name));
  const tout: Array<{ table: string; colonne: string; valeur: string }> = [];
  for (const t of tables) {
    const colonnes = db.prepare(`PRAGMA table_info(${t})`).all()
      .map((c) => c as { name: string; type: string })
      .filter((c) => String(c.type).toUpperCase() === "TEXT")
      .map((c) => String(c.name));
    if (!colonnes.length) continue;
    for (const l of db.prepare(`SELECT ${colonnes.join(", ")} FROM ${t}`).all())
      for (const c of colonnes) {
        const v = (l as Record<string, unknown>)[c];
        if (typeof v === "string") tout.push({ table: t, colonne: c, valeur: v });
      }
  }
  return tout;
}

/** Les index UNIQUE qui portent sur `passage_id`, découverts et non listés à la main :
 *  ce sont eux qui décident si une fusion passe par un simple UPDATE. */
function unicitesSurPassage(db: DatabaseSync): string[] {
  const tables = db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all().map((l) => String((l as { name: unknown }).name));
  const trouves: string[] = [];
  for (const t of tables) {
    for (const i of db.prepare(`PRAGMA index_list(${t})`).all()) {
      const idx = i as { name: string; unique: number; partial: number };
      if (!Number(idx.unique)) continue;
      const colonnes = db.prepare(`PRAGMA index_info(${idx.name})`).all()
        .map((c) => String((c as { name: unknown }).name));
      if (!colonnes.includes("passage_id")) continue;
      trouves.push(`${t}(${colonnes.join(",")})${Number(idx.partial) ? " partiel" : ""}`);
    }
  }
  return trouves.sort();
}

/** Ce que le schéma impose AVANT de repointer quoi que ce soit.
 *
 *  `text_version_une_base` et `locus_une_preferee` sont des index UNIQUE partiels sur
 *  `passage_id`, et `passage_concept` a `(passage_id, concept_id)` pour clé primaire.
 *  Aucun index n'est différable : repointer les lignes du passage absorbé échoue dès
 *  l'UPDATE si son texte de base arrive sur un passage qui en a déjà un, si son adresse
 *  préférée en croise une autre, ou si les deux passages portent le même tag. Une fusion a
 *  donc une étape que « repointer les références » ne dit pas. Ici le survivant garde son
 *  texte de base et son adresse préférée, et un tag porté des deux côtés reste un tag —
 *  le fusionné en porte l'union, pas deux fois le même. */
function preparer(db: DatabaseSync, absorbe: string, survivant: string): void {
  db.prepare("UPDATE text_version SET is_base = 0 WHERE passage_id = ? AND is_base = 1")
    .run(absorbe);
  db.prepare("UPDATE locus SET is_preferred = 0 WHERE passage_id = ? AND is_preferred = 1")
    .run(absorbe);
  db.prepare(`DELETE FROM passage_concept WHERE passage_id = ? AND concept_id IN
                (SELECT concept_id FROM passage_concept WHERE passage_id = ?)`)
    .run(absorbe, survivant);
  // Le dossier, comme le tag : rangés des deux côtés, ils ne le sont qu'une fois après.
  db.prepare(`DELETE FROM folder_passage WHERE passage_id = ? AND folder_id IN
                (SELECT folder_id FROM folder_passage WHERE passage_id = ?)`)
    .run(absorbe, survivant);
}

/** Les tables qui portent une colonne `passage_id` — DÉCOUVERTES, et c'est le point.
 *
 *  La liste était écrite à la main, et elle a vieilli le jour même : `card_confrontation`
 *  est arrivée avec MEM-1 et n'y était pas. Une fusion qui oublie une table ne se plaint
 *  pas, elle laisse une ligne pointant un passage supprimé — ou, avec les clés étrangères
 *  actives, elle échoue sur une contrainte qui ne dit pas laquelle. Découvrir la liste
 *  fait qu'une table de demain est repointée sans que personne y pense. */
function referencesAuPassage(db: DatabaseSync): string[] {
  return db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all().map((l) => String((l as { name: unknown }).name))
    .filter((t) => db.prepare(`PRAGMA table_info(${t})`).all()
      .some((c) => String((c as { name: unknown }).name) === "passage_id"))
    .sort();
}

/** La fusion que MOD-3 fera : tout ce qui pointe `vieux` pointe `neuf`, puis `vieux` part. */
function fusionner(db: DatabaseSync, vieux: string, neuf: string,
                   ordre?: readonly string[]): void {
  const tables = ordre ?? referencesAuPassage(db);
  db.exec("BEGIN");
  try {
    preparer(db, vieux, neuf);
    for (const t of tables)
      db.prepare(`UPDATE ${t} SET passage_id = ? WHERE passage_id = ?`).run(neuf, vieux);
    db.prepare("DELETE FROM passage WHERE id = ?").run(vieux);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

describe("un passage se repointe, et rien ne garde son identifiant", () => {
  test("les unicités qui portent sur un passage sont celles qu'on croit", (ctx) => {
    // L'alarme. Ajouter demain un « un seul X par passage » change ce qu'une fusion doit
    // faire ; l'essai le dit ici plutôt qu'au premier vrai doublon.
    assert.deepEqual(unicitesSurPassage(neuve(ctx)), [
      "folder_passage(folder_id,passage_id)",  // un dossier une fois — union à la fusion
      "locus(passage_id) partiel",             // une seule adresse préférée
      "locus(passage_id,system_id)",           // une adresse par système — un ARBITRAGE
      "passage_concept(passage_id,concept_id)", // un tag une fois — union à la fusion
      // Ces deux-là ne peuvent pas entrer en conflit : elles portent `id`, qui est unique
      // à lui seul. Elles existent pour que `passage_use_version` puisse porter sa clé
      // étrangère composite — celle qui EXIGE qu'un usage ne rende que des versions du
      // passage qu'il cite. Les lister ici dit qu'on les a vues.
      "passage_use(id,passage_id)",
      "text_version(id,passage_id)",
      "text_version(passage_id) partiel",      // un seul texte de base
    ]);
  });

  test("après la fusion, l'ancien identifiant n'apparaît nulle part", (ctx) => {
    const db = neuve(ctx);
    const a = apparat(db, "μῆνιν ἄειδε θεά", "alpha");
    const b = apparat(db, "ἄνδρα μοι ἔννεπε", "beta", "stephanus");
    const avant = toutLeTexte(db).filter((x) => x.valeur.includes(a.passage));
    assert.ok(avant.length >= 5, `le passage doit être référencé, trouvé ${avant.length}`);

    fusionner(db, a.passage, b.passage);

    // LE contrôle. Un libellé recopié, un identifiant glissé dans un JSON, une clé
    // naturelle composée — tout cela laisserait une trace ici, et personne n'aurait eu
    // à penser à l'y chercher.
    const restes = toutLeTexte(db).filter((x) => x.valeur.includes(a.passage));
    assert.deepEqual(restes, [],
                     `l'identifiant retiré survit : ${restes.map((r) => `${r.table}.${r.colonne}`).join(", ")}`);
  });

  test("et rien ne se perd au passage", (ctx) => {
    const db = neuve(ctx);
    const a = apparat(db, "μῆνιν ἄειδε θεά", "alpha");
    const b = apparat(db, "ἄνδρα μοι ἔννεπε", "beta", "stephanus");
    const tables = [...referencesAuPassage(db), "text_version_fold", "card"];
    const compte = (t: string) => Number(
      (db.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n);
    const avant = tables.map(compte);

    fusionner(db, a.passage, b.passage);

    // Une fusion DÉPLACE : elle ne supprime que le passage vidé. Les quatre versions,
    // les deux adresses, les deux tags et les deux usages sont toujours là.
    assert.deepEqual(tables.map(compte), avant);
    assert.equal(compte("passage"), 1);
    assert.equal(
      Number((db.prepare("SELECT count(*) AS n FROM text_version WHERE passage_id = ?")
        .get(b.passage) as { n: number }).n), 4);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  });

  test("l'ordre des UPDATE n'importe pas, comme le schéma le promet", (ctx) => {
    // « Les deux clés sont différées pour qu'une fusion puisse repointer l'usage et ses
    // versions dans la même transaction sans que l'ordre des UPDATE importe. » C'est une
    // promesse du schéma, et elle se vérifie en prenant l'ordre le plus défavorable :
    // les versions rendues AVANT l'usage qui les rend.
    const db = neuve(ctx);
    const a = apparat(db, "μῆνιν ἄειδε θεά", "alpha");
    const b = apparat(db, "ἄνδρα μοι ἔννεπε", "beta", "stephanus");

    // L'ordre inverse de la découverte : `text_version` d'abord, donc les versions
    // rendues AVANT l'usage qui les rend, et les cartes de confrontation APRÈS les
    // versions qu'elles confrontent. Pris de la découverte plutôt qu'écrit à la main,
    // pour qu'une table de demain entre aussi dans le cas défavorable.
    fusionner(db, a.passage, b.passage, [...referencesAuPassage(db)].reverse());

    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    assert.deepEqual(toutLeTexte(db).filter((x) => x.valeur.includes(a.passage)), []);
  });

  test("un tag porté des deux côtés reste un tag", (ctx) => {
    // Celui-là n'est pas un arbitrage : deux passages qui deviennent un n'en portent pas
    // le tag deux fois. Mais un UPDATE nu échoue quand même — d'où la préparation.
    const db = neuve(ctx);
    const a = apparat(db, "μῆνιν ἄειδε θεά", "alpha");
    const b = apparat(db, "ἄνδρα μοι ἔννεπε", "beta", "stephanus");
    const commun = creer(db, "le commun");
    affecter(db, a.passage, commun.id);
    affecter(db, b.passage, commun.id);

    fusionner(db, a.passage, b.passage);

    assert.equal(
      Number((db.prepare(
        "SELECT count(*) AS n FROM passage_concept WHERE passage_id = ? AND concept_id = ?")
        .get(b.passage, commun.id) as { n: number }).n), 1);
    // Et les deux tags propres ont suivi : l'union, pas l'intersection.
    assert.equal(
      Number((db.prepare("SELECT count(*) AS n FROM passage_concept WHERE passage_id = ?")
        .get(b.passage) as { n: number }).n), 3);
    assert.deepEqual(toutLeTexte(db).filter((x) => x.valeur.includes(a.passage)), []);
  });

  test("un dossier où les deux étaient rangés ne les compte plus qu'une fois", (ctx) => {
    const db = neuve(ctx);
    const a = apparat(db, "μῆνιν ἄειδε θεά", "alpha");
    const b = apparat(db, "ἄνδρα μοι ἔννεπε", "beta", "stephanus");
    const commun = creerDossier(db, "le commun");
    ranger(db, a.passage, commun.id);
    ranger(db, b.passage, commun.id);

    fusionner(db, a.passage, b.passage);

    assert.deepEqual(dossierPassages(db, commun.id), [b.passage]);
    // Et les deux dossiers propres ont suivi : l'union, pas l'intersection.
    assert.equal(
      Number((db.prepare("SELECT count(*) AS n FROM folder_passage WHERE passage_id = ?")
        .get(b.passage) as { n: number }).n), 3);
  });

  test("deux adresses dans le même système : la base refuse, et c'est à MOD-3 de trancher", (ctx) => {
    // Pas un défaut : une décision qui manque. Deux passages adressés dans le même système
    // sont, en principe, le même lieu textuel — sauf qu'ils portent deux libellés et deux
    // clés de tri, et rien dans le schéma ne dit lequel gagne. MOD-3 doit le dire.
    // L'essai fige le refus pour qu'il se découvre ici et pas en fusionnant pour de vrai.
    const db = neuve(ctx);
    const a = apparat(db, "μῆνιν ἄειδε θεά", "alpha");
    const b = apparat(db, "ἄνδρα μοι ἔννεπε", "beta");

    assert.throws(() => fusionner(db, a.passage, b.passage),
                  /UNIQUE constraint failed: locus\.passage_id, locus\.system_id/);
    // Et la transaction a bien tout rendu : le passage absorbé est intact, base comprise.
    assert.equal(
      Number((db.prepare(
        "SELECT count(*) AS n FROM text_version WHERE passage_id = ? AND is_base = 1")
        .get(a.passage) as { n: number }).n), 1);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  });
});
