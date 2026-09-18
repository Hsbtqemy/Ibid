import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { enTexte, enHtml, reference } from "../../noyau/rendu/rendre.ts";
import type { Trouvee } from "../../noyau/modele/saisie.ts";

const t = (o: Partial<Trouvee> = {}): Trouvee => ({
  version: "V", texte: "Μετὰ ταῦτα δή", langue: "grc",
  locator: null, adresse: null, source: null, ...o,
});

describe("sortie d'une citation", () => {
  test("la référence se lit dans l'ordre : source, lieu, page", () => {
    assert.equal(
      reference(t({ source: "La République (Belles Lettres, 1932)", adresse: "Rép. 514a", locator: "273" })),
      "La République (Belles Lettres, 1932), Rép. 514a, p. 273");
    assert.equal(reference(t()), "");
  });

  test("une citation sans référence sort quand même citable", () => {
    assert.equal(enTexte(t()), "« Μετὰ ταῦτα δή »");
  });

  test("le texte sort tel qu'il est entré", () => {
    // Invariant 1 : `text_raw` est intouchable. Aucune règle typographique ne
    // s'applique ici — ni espace avant les signes doubles, ni rien : c'est un
    // arbitrage ouvert de REN-1, et l'appliquer d'autorité serait le trancher.
    const source = 'Il dit : "oui" ! Et partit...';
    assert.ok(enTexte(t({ texte: source })).includes(source));
    assert.ok(enHtml(t({ texte: source })).includes(" "));
  });

  test("le HTML échappe ce qui casserait un collage", () => {
    const h = enHtml(t({ texte: "a < b & c > d", source: "<script>" }));
    assert.ok(h.includes("a &lt; b &amp; c &gt; d"));
    assert.ok(!h.includes("<script>"));
    assert.ok(h.includes('lang="grc"'), "la langue voyage avec le texte");
  });

  test("les guillemets et leurs espaces sont des entités, qui traversent les collages", () => {
    const h = enHtml(t());
    assert.ok(h.includes("&#171;&#160;") && h.includes("&#160;&#187;"));
  });
});
