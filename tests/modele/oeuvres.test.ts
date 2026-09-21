// MOD — les œuvres et les personnes, et de quoi les corriger.
//
// Ce que ces essais gardent, au fond : une FORME À TRIER ne s'écrase pas en silence.
// C'est elle qui décide de la place d'une entrée dans un index, et on ne la découvre
// fausse qu'une fois l'index rendu — donc après la saisie, par définition.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import {
  oeuvreDeTitre, auteurDeNom, oeuvres, personnes, renommerOeuvre, renommerPersonne,
  detacherAuteur, oeuvreDeLibelle, Introuvable, DejaPris,
} from "../../noyau/modele/oeuvres.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

describe("les œuvres et leurs auteurs", () => {
  test("une œuvre naît de son titre, et ne naît qu'une fois", (ctx) => {
    const db = monter(ctx);
    const a = oeuvreDeTitre(db, "La République", "République, La");
    const b = oeuvreDeTitre(db, "La République");
    assert.equal(a, b, "le même titre désigne la même œuvre");
    // Et le second appel, sans forme à trier, n'écrase pas celle du premier.
    assert.equal(oeuvres(db)[0]!.tri, "République, La");
    assert.equal(oeuvres(db).length, 1);
  });

  test("un auteur s'attache, se détache, et survit au détachement", (ctx) => {
    const db = monter(ctx);
    const rep = oeuvreDeTitre(db, "La République");
    const lois = oeuvreDeTitre(db, "Les Lois");
    const platon = auteurDeNom(db, rep, "Platon");
    auteurDeNom(db, lois, "Platon");
    assert.equal(personnes(db).length, 1, "une seule personne pour deux œuvres");

    assert.equal(detacherAuteur(db, rep, platon), true);
    assert.deepEqual(oeuvreDeLibelle(db, "La République")!.auteurs, []);
    // La personne SURVIT : elle a d'autres œuvres, et de toute façon elle n'est pas une
    // ligne de liaison. C'est l'invariant 5, entre nos propres tables.
    assert.equal(personnes(db).length, 1);
    assert.deepEqual(oeuvreDeLibelle(db, "Les Lois")!.auteurs, ["Platon"]);
    // Détacher deux fois n'est pas une erreur, et se dit par un faux.
    assert.equal(detacherAuteur(db, rep, platon), false);
  });

  test("deux auteurs gardent l'ordre où on les a donnés", (ctx) => {
    const db = monter(ctx);
    const o = oeuvreDeTitre(db, "Dialectique négative");
    auteurDeNom(db, o, "Adorno");
    auteurDeNom(db, o, "Horkheimer");
    // Le rang, et non l'alphabet : « Adorno et Horkheimer » n'est pas interchangeable.
    assert.deepEqual(oeuvreDeLibelle(db, "Dialectique négative")!.auteurs,
                     ["Adorno", "Horkheimer"]);
  });

  test("une forme à trier DÉLIBÉRÉE survit au renommage", (ctx) => {
    // Le défaut : elle était écrasée par le nouveau titre, en silence. « La République »
    // rangée sous R redevenait rangée sous L au premier renommage, et l'index changeait
    // d'ordre sans que rien le dise.
    const db = monter(ctx);
    const id = oeuvreDeTitre(db, "La République", "République, La");
    const r = renommerOeuvre(db, id, "La République de Platon");
    assert.equal(r.titre, "La République de Platon");
    assert.equal(r.tri, "République, La", "la forme voulue a survécu");
    // Elle s'écrase quand on la donne, et là seulement.
    assert.equal(renommerOeuvre(db, id, "La République", "République, La (Platon)").tri,
                 "République, La (Platon)");
  });

  test("une forme à trier qui SUIVAIT le titre continue de le suivre", (ctx) => {
    // L'autre moitié de la règle : garder l'ancienne ferait ranger « Phèdre » sous B.
    const db = monter(ctx);
    const id = oeuvreDeTitre(db, "Le Banquet");
    assert.equal(oeuvres(db)[0]!.tri, "Le Banquet");
    assert.equal(renommerOeuvre(db, id, "Phèdre").tri, "Phèdre");
  });

  test("la même règle tient pour une personne", (ctx) => {
    const db = monter(ctx);
    const o = oeuvreDeTitre(db, "Revue critique");
    const id = auteurDeNom(db, o, "Simon Bréan", "Bréan, Simon");
    assert.equal(renommerPersonne(db, id, "Simon Bréan (dir.)").tri, "Bréan, Simon");
  });

  test("la liste se range par COLLATION, et non par code de caractère", (ctx) => {
    // `<` placerait « Éthique » après « Zohar ». Un titre est de la langue.
    const db = monter(ctx);
    for (const t of ["Zohar", "Éthique", "Apologie"]) oeuvreDeTitre(db, t);
    assert.deepEqual(oeuvres(db).map((o) => o.titre), ["Apologie", "Éthique", "Zohar"]);
  });

  test("un titre déjà pris est refusé, et une œuvre absente nommée", (ctx) => {
    const db = monter(ctx);
    const a = oeuvreDeTitre(db, "Le Banquet");
    oeuvreDeTitre(db, "Phèdre");
    assert.throws(() => renommerOeuvre(db, a, "Phèdre"), DejaPris);
    assert.throws(() => renommerOeuvre(db, "01INEXISTANT", "x"), Introuvable);
    // Et rien n'a bougé.
    assert.equal(oeuvreDeLibelle(db, "Le Banquet")!.id, a);
  });
});
