import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { comparateur, trier, etiquetteUtilisable, avertirEtiquette } from "../../noyau/typo/collation.ts";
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

describe("une étiquette de langue qui n'en est pas une", () => {
  test("le tri retombe au lieu de lever", () => {
    // `Intl.Collator` LÈVE sur une étiquette mal formée. L'étiquette vient d'une option
    // de ligne de commande ou d'un paramètre d'URL : ce n'est pas une donnée du domaine,
    // et faire échouer la liste entière pour une faute de frappe n'apprend rien.
    for (const l of ["français", "fr_FR", "", "x".repeat(50)]) {
      assert.doesNotThrow(() => comparateur(l), l);
      // Et il TRIE, plutôt que de rendre l'ordre d'arrivée.
      assert.deepEqual(trier(["b", "a", "c"], l, (x) => x), ["a", "b", "c"], l);
    }
  });

  test("une étiquette inconnue mais bien formée passe sans repli", () => {
    // « zz » n'est pas une langue connue, et `Intl` l'accepte : il retombe tout seul.
    assert.equal(etiquetteUtilisable("zz"), true);
    assert.equal(etiquetteUtilisable("fr-FR"), true);
    assert.equal(etiquetteUtilisable("grc"), true);
  });

  test("mais celui qui l'a tapée se le fait dire", () => {
    // Le tri se tait, la ligne de commande parle : qui vient d'écrire « --langue
    // français » a fait une faute, pas un choix, et la taire le laisserait croire que
    // son tri est celui qu'il demandait.
    assert.equal(avertirEtiquette("fr"), null);
    assert.equal(avertirEtiquette("zz"), null);
    assert.match(String(avertirEtiquette("français")), /n'est pas une étiquette de langue/);
    assert.match(String(avertirEtiquette("fr_FR")), /BCP 47/);
  });

  test("le repli ne change pas l'ordre des langues qui marchent", () => {
    // La garde ne doit pas dégrader le cas nominal : le suédois place « å » après « z »,
    // le français le range avec « a ». C'est toute la raison d'être de ce module.
    assert.deepEqual(trier(["åtta", "zèbre", "aube"], "sv", (x) => x), ["aube", "zèbre", "åtta"]);
    assert.deepEqual(trier(["åtta", "zèbre", "aube"], "fr", (x) => x), ["åtta", "aube", "zèbre"]);
  });
});
