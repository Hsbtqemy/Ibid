import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { rapatrier, extraireCsl, csl } from "../../noyau/zotero/cache.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

/** La forme EXACTE mesurée sur l'API locale de Zotero 10.0.3, pour un article de revue.
 *  Recopiée plutôt que reconstruite : c'est elle qu'on doit savoir lire, pas une idée
 *  de ce qu'elle devrait être. */
const REPONSE = {
  key: "ZHZ33PLC",
  version: 30,
  data: {
    key: "ZHZ33PLC", version: 30, itemType: "journalArticle",
    title: "Le sexe, le désir, le texte", language: "fr",
    publicationTitle: "Revue critique de fixxion française contemporaine",
    creators: [{ firstName: "Mathieu", lastName: "Riboulet", creatorType: "author" }],
    date: "2016/juin/15",
  },
  // Une chaîne, contenant un tableau, pour un item unique : les trois se mesurent, et
  // aucune ne se devine.
  csljson: JSON.stringify([{
    id: "http://zotero.org/users/2979700/items/ZHZ33PLC",
    type: "article-journal",
    "container-title": "Revue critique de fixxion française contemporaine",
    title: "Le sexe, le désir, le texte",
    author: [{ family: "Riboulet", given: "Mathieu" }],
    issued: { "date-parts": [["2016", 6]] },
  }]),
};

describe("la forme CSL-JSON d'une notice", () => {
  test("elle se sort de la chaîne, du tableau, et rien d'autre ne change", () => {
    const s = extraireCsl(REPONSE);
    assert.ok(s);
    const o = JSON.parse(s) as Record<string, unknown>;
    assert.equal(o.type, "article-journal");
    assert.equal(o["container-title"], "Revue critique de fixxion française contemporaine");
    assert.deepEqual(o.author, [{ family: "Riboulet", given: "Mathieu" }]);
    // L'`id` est une URI et non la clé : c'est pour ça qu'on passe par `include`, qui
    // garde la clé à côté, plutôt que par `format`, qui ne rend que ceci.
    assert.equal(o.id, "http://zotero.org/users/2979700/items/ZHZ33PLC");
    assert.deepEqual(o.issued, { "date-parts": [["2016", 6]] });
  });

  test("une annotation n'a pas de forme bibliographique, et ce n'est pas une panne", () => {
    // Zotero rend `"[]"` : la bonne réponse pour un objet qui n'est pas une source.
    assert.equal(extraireCsl({ csljson: "[]" }), null);
    assert.equal(extraireCsl({ csljson: "" }), null);
    assert.equal(extraireCsl({}), null);
    assert.equal(extraireCsl({ csljson: "{ pas du JSON" }), null);
    // Plusieurs éléments : on ne choisit pas à l'aveugle lequel est le bon.
    assert.equal(extraireCsl({ csljson: '[{"id":"a"},{"id":"b"}]' }), null);
  });

  test("le rapatriement la garde, et elle se relit prête pour le moteur", (ctx) => {
    const db = monter(ctx);
    rapatrier(db, "2979700", "local", REPONSE);
    const o = csl(db, "2979700", "ZHZ33PLC")!;
    assert.equal(o.type, "article-journal");
    // Et le schéma natif est toujours là, à côté : les deux servent à des choses
    // différentes, et jeter l'un obligerait à le redemander.
    const natif = db.prepare(`SELECT fields_json f FROM zotero_item_cache
                               WHERE zotero_item_key = 'ZHZ33PLC'`).get() as { f: string };
    assert.equal((JSON.parse(natif.f) as { itemType: string }).itemType, "journalArticle");
  });

  test("un rapatriement sans CSL-JSON n'efface pas celui qu'on avait", (ctx) => {
    const db = monter(ctx);
    rapatrier(db, "2979700", "local", REPONSE);
    // Le cas réel : un chemin de rapatriement qui n'a pas demandé `include`. L'absence
    // vient du point d'entrée employé, pas de la notice.
    rapatrier(db, "2979700", "local", { key: "ZHZ33PLC", version: 31, data: REPONSE.data });
    assert.equal(csl(db, "2979700", "ZHZ33PLC")!.type, "article-journal");
    assert.equal(db.prepare(`SELECT zotero_item_version v FROM zotero_item_cache
                              WHERE zotero_item_key = 'ZHZ33PLC'`).get()!.v, 31,
                 "le reste s'est bien rafraîchi");
  });

  test("une notice sans cache CSL se dit absente plutôt que de mentir", (ctx) => {
    const db = monter(ctx);
    assert.equal(csl(db, "2979700", "INCONNUE"), null);
    rapatrier(db, "2979700", "local", { key: "SANSCSL", version: 1, data: { key: "SANSCSL", itemType: "book", title: "x" } });
    assert.equal(csl(db, "2979700", "SANSCSL"), null);
  });
});
