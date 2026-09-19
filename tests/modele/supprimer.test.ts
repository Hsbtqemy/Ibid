import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir, retrouver } from "../../noyau/modele/saisie.ts";
import { supprimer, Introuvable } from "../../noyau/modele/supprimer.ts";
import { ulid } from "../../noyau/modele/id.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const uneCitation = (db: ReturnType<typeof ouvrir>) => saisir(db, {
  texte: "une citation saisie par erreur", langue: "fr", locator: "12", typeLocator: "page",
  adresse: { systeme: "book-line", libelle: "VII, 514", debut: [7, 514] },
});

describe("supprimer une citation", () => {
  test("elle annonce ce qui partirait, et ne touche à rien", (ctx) => {
    const db = monter(ctx);
    const { version } = uneCitation(db);
    const c = supprimer(db, version);
    assert.equal(c.passage, true, "elle est la seule version de son passage");
    assert.equal(c.loci, 1);
    assert.equal(c.usages, 0);
    assert.equal(c.ecrit, false);
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM locus").get()!.n, 1);
  });

  test("avec --ecrire, la citation, son passage et ses adresses partent", (ctx) => {
    const db = monter(ctx);
    const { version } = uneCitation(db);
    const c = supprimer(db, version, { ecrire: true });
    assert.equal(c.ecrit, true);
    for (const t of ["text_version", "passage", "locus", "text_version_fold"])
      assert.equal(db.prepare(`SELECT count(*) n FROM ${t}`).get()!.n, 0, t);
    assert.equal(retrouver(db, "saisie par erreur").length, 0);
  });

  test("un passage qui porte encore une traduction reste", (ctx) => {
    const db = monter(ctx);
    const { passage, version } = uneCitation(db);
    // Le passage est un lieu dans l'œuvre, pas la propriété d'une version : emporter
    // la traduction avec l'original serait une cascade que rien ne justifie.
    const autre = ulid();
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw,
                  authority, origin, is_base)
                VALUES (?,?,'translation','fr','une traduction','own','manual',0)`)
      .run(autre, passage);

    const c = supprimer(db, version, { ecrire: true });
    assert.equal(c.passage, false);
    assert.equal(c.loci, 0);
    assert.equal(c.sansBase, true, "le passage perd son texte de base, et on le dit");
    assert.equal(db.prepare("SELECT count(*) n FROM passage").get()!.n, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM locus").get()!.n, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 1);
  });

  test("une citation employée dans un travail ne s'efface pas", (ctx) => {
    const db = monter(ctx);
    const { passage, version } = uneCitation(db);
    const usage = ulid();
    db.prepare("INSERT INTO passage_use (id, passage_id) VALUES (?,?)").run(usage, passage);
    db.prepare("INSERT INTO passage_use_version (use_id, version_id, passage_id, rank) VALUES (?,?,?,0)")
      .run(usage, version, passage);

    const c = supprimer(db, version, { ecrire: true });
    assert.equal(c.usages, 1);
    assert.equal(c.ecrit, false, "le refus n'est pas un avertissement : rien n'est écrit");
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 1);
  });

  test("un usage sur le passage empêche le passage de partir, pas la version", (ctx) => {
    const db = monter(ctx);
    const { passage, version } = uneCitation(db);
    // Un acte de citation qui vise le passage sans nommer cette version-ci : la
    // version peut partir, le passage non — il est ce que l'usage désigne.
    db.prepare("INSERT INTO passage_use (id, passage_id) VALUES (?,?)").run(ulid(), passage);

    const c = supprimer(db, version, { ecrire: true });
    assert.equal(c.usages, 0);
    assert.equal(c.passage, false);
    assert.equal(c.ecrit, true);
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 0);
    assert.equal(db.prepare("SELECT count(*) n FROM passage").get()!.n, 1);
  });

  test("une citation qui n'existe pas se dit", (ctx) => {
    const db = monter(ctx);
    assert.throws(() => supprimer(db, "PAS_UN_IDENTIFIANT"), Introuvable);
  });
});
