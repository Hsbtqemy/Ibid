// REN-1 — le champ de citation.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { codeDeChamp, lireChamp } from "../../noyau/rendu/champ.ts";

const ARTICLE = {
  id: 1766,
  type: "article-journal",
  title: "Héroïsme contrarié",
  author: [{ family: "Bréan", given: "Simon" }],
  issued: { "date-parts": [["2021"]] },
};

const CITATION = {
  item: ARTICLE,
  locator: "80",
  label: "page",
  noteIndex: 3,
  rtf: "{\\scaps Br\\uc0\\u233{}an} Simon",
  texte: "Bréan Simon, p. 80",
};

describe("le champ de citation", () => {
  test("il s'écrit dans la forme que Zotero lit", () => {
    const code = codeDeChamp(CITATION, "essai-1");
    // Entouré d'espaces, comme Word écrit les siens : un lecteur qui s'ancre
    // strictement, comme le nôtre le faisait, ne lit que cette forme-là.
    assert.ok(code.startsWith(" ADDIN ZOTERO_ITEM CSL_CITATION {"));
    assert.ok(code.endsWith("} "));
    const d = JSON.parse(code.replace(/^\s*ADDIN ZOTERO_ITEM CSL_CITATION /, "")) as
      Record<string, any>;
    assert.equal(d.citationID, "essai-1");
    assert.equal(d.properties.noteIndex, 3);
    assert.equal(d.properties.formattedCitation, CITATION.rtf);
    assert.equal(d.properties.plainCitation, CITATION.texte);
    assert.match(String(d.schema), /csl-citation\.json$/);
    // La notice voyage ENTIÈRE avec le document : c'est ce qui le rend reconstructible
    // sans la bibliothèque qui l'a produit.
    assert.deepEqual(d.citationItems[0].itemData, ARTICLE);
    assert.equal(d.citationItems[0].id, 1766);
    assert.equal(d.citationItems[0].locator, "80");
    assert.equal(d.citationItems[0].label, "page");
  });

  const urisEcrites = (id: unknown) => (JSON.parse(
    codeDeChamp({ ...CITATION, item: { ...ARTICLE, id } }, "x")
      .replace(/^\s*ADDIN ZOTERO_ITEM CSL_CITATION /, "")) as Record<string, any>).citationItems[0].uris;

  test("il porte l'URI que Zotero a donnée, c'est par elle qu'il retrouve l'item", () => {
    for (const uri of ["http://zotero.org/users/2979700/items/ZHZ33PLC",
                       "http://zotero.org/groups/12345/items/ABCD1234",
                       "http://zotero.org/users/local/aB3dE/items/ABCD1234"])
      assert.deepEqual(urisEcrites(uri), [uri]);
  });

  test("sans URI connue, `uris` est une liste VIDE et jamais une absence", () => {
    // Zotero lit `uris.length` sans garde quand l'item n'est pas dans la bibliothèque :
    // une clé absente y fait échouer « Add/Edit Citation » sur tout le document.
    for (const id of [1766, "essai-1", "https://exemple.org/items/A", undefined])
      assert.deepEqual(urisEcrites(id), []);
  });

  test("sans locator, le champ n'en invente pas", () => {
    const d = JSON.parse(
      codeDeChamp({ ...CITATION, locator: null }, "x")
        .replace(/^\s*ADDIN ZOTERO_ITEM CSL_CITATION /, "")) as Record<string, any>;
    assert.equal("locator" in d.citationItems[0], false);
    assert.equal("label" in d.citationItems[0], false);
  });

  test("ce qu'on écrit se relit", () => {
    const lu = lireChamp(codeDeChamp(CITATION, "essai-2"));
    assert.ok(lu);
    assert.equal(lu.cle, "essai-2");
    assert.equal(lu.noteIndex, 3);
    assert.equal(lu.rtf, CITATION.rtf);
    assert.equal(lu.texte, CITATION.texte);
    assert.equal(lu.items[0]!.locator, "80");
    assert.deepEqual(lu.items[0]!.itemData, ARTICLE);
  });

  test("un champ qui n'est pas une citation n'est pas une panne", () => {
    // Un document porte des champs qui ne nous regardent pas : une table des matières,
    // un renvoi, un numéro de page. Ne pas reconnaître est un résultat.
    assert.equal(lireChamp("TOC \\o \"1-3\" \\h \\z \\u"), null);
    assert.equal(lireChamp("PAGE"), null);
    assert.equal(lireChamp(""), null);
    assert.equal(lireChamp("ADDIN ZOTERO_BIBL {}"), null);
  });

  test("un champ de citation illisible rend null, et ne devine rien", () => {
    // On ne sait pas le reconstruire. Le dire autrement serait prétendre savoir.
    assert.equal(lireChamp("ADDIN ZOTERO_ITEM CSL_CITATION {ceci n'est pas du JSON"), null);
    assert.equal(lireChamp("ADDIN ZOTERO_ITEM CSL_CITATION null"), null);
    assert.equal(lireChamp("ADDIN ZOTERO_ITEM CSL_CITATION 42"), null);
  });

  test("un champ sans citationItems se relit sans lever", () => {
    const lu = lireChamp('ADDIN ZOTERO_ITEM CSL_CITATION {"citationID":"a"}');
    assert.deepEqual(lu, { cle: "a", noteIndex: 0, rtf: "", texte: "", items: [] });
  });
});
