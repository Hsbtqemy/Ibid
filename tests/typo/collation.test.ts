import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { comparateur, trier } from "../../noyau/typo/collation.ts";
import { plier } from "../../noyau/typo/regles.ts";

describe("collation", () => {
  test("le suédois place « å » après « z », là où le pliage le rapproche de « a »", () => {
    const mots = ["zèbre", "åke", "ange"];
    assert.deepEqual(trier(mots, "sv", (m) => m), ["ange", "zèbre", "åke"]);
    assert.deepEqual(trier(mots, "fr", (m) => m), ["åke", "ange", "zèbre"]);
    // Et le pliage, lui, les rapproche — c'est bien deux artefacts distincts.
    assert.equal(plier("åke")[0], plier("ange")[0]);
  });

  test("la clé de pliage ne sait pas ordonner, et la collation ne sait pas rapprocher", () => {
    // Trier par la clé de pliage range « åke » avec les « a », puisque c'est
    // exactement ce que le pliage fait. L'ordre obtenu se trouve être celui du
    // français — et il reste faux en suédois, où « å » vient après « z ».
    const parPliage = ["zèbre", "åke", "ange"].sort((a, b) => (plier(a) < plier(b) ? -1 : 1));
    assert.deepEqual(parPliage, ["åke", "ange", "zèbre"]);
    assert.notDeepEqual(parPliage, trier(["zèbre", "åke", "ange"], "sv", (m) => m));
    // Et la collation stricte sépare ce que le pliage réunit.
    assert.notEqual(comparateur("fr")("œuvre", "oeuvre"), 0);
    assert.equal(plier("œuvre"), plier("oeuvre"));
  });

  test("les nombres se trient en nombres", () => {
    assert.deepEqual(trier(["chant 10", "chant 2"], "fr", (m) => m), ["chant 2", "chant 10"]);
  });
});
