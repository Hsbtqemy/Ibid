import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { interpreter, compterCitations } from "../../noyau/zotero/annotations.ts";

// Les six annotations réelles du 18 septembre 2026, dans leurs quatre formes.
const SIX = [
  { annotationType: "highlight", annotationText: "Μετὰ ταῦτα δή", annotationColor: "#ffd400",
    annotationPageLabel: "12", annotationPosition: '{"pageIndex":11}', annotationSortIndex: "00011|000000" },
  { annotationType: "highlight", annotationText: "un autre passage", annotationColor: "#e56eee",
    annotationPageLabel: "13", annotationComment: "à rapprocher de Rép. 514a" },
  { annotationType: "underline", annotationText: "souligné", annotationColor: "#f19837", annotationPageLabel: "14" },
  { annotationType: "underline", annotationText: "souligné encore", annotationColor: "#ff6666", annotationPageLabel: "15" },
  { annotationType: "note", annotationComment: "une remarque de moi", annotationColor: "#2ea8e5", annotationPageLabel: "16" },
  { annotationType: "text", annotationComment: "un mot posé sur la page", annotationColor: "#e56eee", annotationPageLabel: "17" },
];

describe("ce qu'une annotation devient", () => {
  test("six annotations donnent quatre citations, et non six", () => {
    // La case du cadrage disait « N annotations produisent N versions de texte ».
    // Mesuré sur les six réelles : quatre.
    assert.equal(compterCitations(SIX), 4);
    assert.equal(SIX.filter((a) => interpreter(a).sorte === "commentaire").length, 2);
  });

  test("les mots du lecteur ne deviennent jamais du texte cité", () => {
    for (const a of SIX.filter((x) => !x.annotationText)) {
      const i = interpreter(a);
      assert.equal(i.sorte, "commentaire");
      // Rien dans cette interprétation ne peut arriver dans un `text_raw` : elle ne
      // porte pas de champ « texte » du tout.
      assert.ok(!("texte" in i), `la forme ${i.forme} ne doit pas porter de texte source`);
    }
  });

  test("un surlignage porte sa page, sa couleur, sa position et son ordre", () => {
    const i = interpreter(SIX[0]);
    assert.equal(i.sorte, "citation");
    if (i.sorte !== "citation") return;
    assert.equal(i.texte, "Μετὰ ταῦτα δή");
    assert.equal(i.page, "12");
    assert.equal(i.couleur, "#ffd400");
    assert.equal(i.position, '{"pageIndex":11}');
    assert.equal(i.ordre, "00011|000000");
    assert.equal(i.commentaire, null);
  });

  test("un surlignage commenté garde les deux, séparés", () => {
    const i = interpreter(SIX[1]);
    assert.equal(i.sorte, "citation");
    if (i.sorte !== "citation") return;
    assert.equal(i.texte, "un autre passage");
    assert.equal(i.commentaire, "à rapprocher de Rép. 514a");
  });

  test("c'est le texte qui décide, pas la forme", () => {
    // Une forme que Zotero ajouterait demain, mais qui porte un texte de la source,
    // reste exploitable. Se fier à la liste des formes fermerait cette porte.
    const inedite = interpreter({ annotationType: "surlignage-magique", annotationText: "un passage" });
    assert.equal(inedite.sorte, "citation");
    assert.equal(inedite.forme, "inconnue");
    // …et une forme connue sans texte ni commentaire ne produit rien.
    const vide = interpreter({ annotationType: "highlight", annotationText: "   " });
    assert.equal(vide.sorte, "sans objet");
  });

  test("une image sans légende le dit", () => {
    const i = interpreter({ annotationType: "image" });
    assert.equal(i.sorte, "sans objet");
    if (i.sorte !== "sans objet") return;
    assert.match(i.raison, /image/);
  });
});
