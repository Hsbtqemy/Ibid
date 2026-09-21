// MOD-4 — ajouter une version à un passage déjà saisi.
//
// Le geste central de l'invariant 2, et il n'avait aucune porte : `saisir` crée toujours
// un passage neuf. Ce que ces essais gardent, c'est que les deux textes restent le MÊME
// lieu textuel — sinon un index locorum en compte deux, et l'appareil mentirait.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir, retrouver } from "../../noyau/modele/saisie.ts";
import {
  versionner, versionsDe, PassageInconnu, VersionEtrangere, TexteVide,
} from "../../noyau/modele/versionner.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

/** L'original grec, entré par la porte normale, avec son adresse. */
const original = (db: ReturnType<typeof ouvrir>) => saisir(db, {
  texte: "Μῆνιν ἄειδε, θεά", langue: "grc",
  adresse: { systeme: "book-line", libelle: "Il. I, 1–7", debut: [1, 1], fin: [1, 7] },
});

describe("une version s'ajoute à un passage", () => {
  test("les deux textes pendent du même passage, et la base ne change pas", (ctx) => {
    const db = monter(ctx);
    const o = original(db);
    const t = versionner(db, {
      passage: o.passage, texte: "Chante, déesse, la colère d'Achille", langue: "fr",
      derivedeDe: o.version,
    });

    const versions = versionsDe(db, o.passage);
    assert.equal(versions.length, 2);
    // La base d'abord, et elle reste celle par laquelle le passage est entré : le
    // schéma n'en admet qu'une, et ajouter ne la remplace pas.
    assert.deepEqual(versions.map((v) => [v.langue, v.role, v.base]), [
      ["grc", "original", true],
      ["fr", "translation", false],
    ]);
    // Et la version ajoutée est tirée de celle qu'on a désignée — « la traduction DE ce
    // texte-là ». `derived_from_id` était dans le schéma depuis la première migration
    // et rien ne l'avait jamais écrite.
    assert.equal(versions[1]!.tireeDe, o.version);
    assert.equal(versions[1]!.id, t);
  });

  test("la version ajoutée se retrouve par ses propres mots, tout de suite", (ctx) => {
    // Sans clé de pliage, elle serait dans la base et dans AUCUN résultat. C'est le
    // défaut que TYP-1 poursuit, et il se serait caché derrière un ajout réussi.
    const db = monter(ctx);
    const o = original(db);
    versionner(db, { passage: o.passage, texte: "Chante, déesse, la colère", langue: "fr" });
    // « la colère » et non « chante déesse » : la clé garde la virgule, donc deux mots
    // que le texte sépare d'une virgule ne se retrouvent pas côte à côte. Un défaut
    // trouvé en écrivant cet essai, et qui ne relève pas de ce chantier — voir TYP-1.
    const trouvees = retrouver(db, "la colère");
    assert.equal(trouvees.length, 1);
    assert.equal(trouvees[0]!.passage, o.passage, "le même passage, donc le même locus");
  });

  test("la page de la traduction est la SIENNE — invariant 3", (ctx) => {
    const db = monter(ctx);
    const o = original(db);
    versionner(db, {
      passage: o.passage, texte: "Chante, déesse", langue: "fr",
      locator: "31", typeLocator: "page",
    });
    const pages = db.prepare(
      "SELECT language, locator FROM text_version WHERE passage_id = ? ORDER BY is_base DESC")
      .all(o.passage) as Array<{ language: string; locator: string | null }>;
    // « Une traduction n'a pas la pagination de l'original » : l'original n'en a aucune,
    // et lui en donner une par ricochet serait la faute que l'invariant nomme.
    assert.deepEqual(pages.map((p) => [p.language, p.locator]), [["grc", null], ["fr", "31"]]);
  });

  test("une version tirée d'un AUTRE passage est refusée, et nommément", (ctx) => {
    const db = monter(ctx);
    const a = original(db);
    const b = saisir(db, { texte: "ἄνδρα μοι ἔννεπε", langue: "grc" });
    assert.throws(
      () => versionner(db, { passage: a.passage, texte: "Chante", langue: "fr",
                             derivedeDe: b.version }),
      (e: unknown) => {
        assert.ok(e instanceof VersionEtrangere, String(e));
        assert.match((e as Error).message, /invariant 3/);
        return true;
      });
    // Et rien n'a été écrit : un refus n'ajoute pas la moitié d'une version.
    assert.equal(versionsDe(db, a.passage).length, 1);
  });

  test("un texte vide et un passage inconnu se disent", (ctx) => {
    const db = monter(ctx);
    const o = original(db);
    assert.throws(() => versionner(db, { passage: o.passage, texte: "   ", langue: "fr" }),
                  TexteVide);
    assert.throws(() => versionner(db, { passage: "01INEXISTANT", texte: "x", langue: "fr" }),
                  PassageInconnu);
    assert.equal(versionsDe(db, o.passage).length, 1);
  });

  test("une version sans édition ne prétend pas être publiée", (ctx) => {
    // La même règle que `saisir`, et par le même code : une seconde copie aurait
    // divergé. Sans édition, on ne sait pas si c'est une traduction personnelle ou un
    // inédit reçu d'ailleurs, et `unpublished_other` est le seul qui ne prétende rien.
    const db = monter(ctx);
    const o = original(db);
    const id = versionner(db, { passage: o.passage, texte: "Chante", langue: "fr" });
    const l = db.prepare("SELECT authority FROM text_version WHERE id = ?").get(id) as
      { authority: string };
    assert.equal(l.authority, "unpublished_other");
  });
});
