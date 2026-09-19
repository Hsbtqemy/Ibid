import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { rapatrier } from "../../noyau/zotero/cache.ts";
import { ecrireCitation } from "../../noyau/zotero/importer.ts";
import { oublier } from "../../noyau/zotero/oublier.ts";
import type { Interpretation } from "../../noyau/zotero/annotations.ts";

const notice = (cle: string, titre: string) =>
  ({ key: cle, version: 1, data: { key: cle, itemType: "book", title: titre } });

const citation: Interpretation = {
  sorte: "citation", texte: "un passage surligné", forme: "highlight",
  provenance: "auteur", couleur: null, position: null, ordre: null, page: "76",
  commentaire: null,
};

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

describe("retirer une bibliothèque entrée sous un mauvais nom", () => {
  test("elle refuse tant qu'une citation pend de ses éditions", (ctx) => {
    const db = monter(ctx);
    const { edition } = rapatrier(db, "29797", "local", notice("ABCD", "La République"));
    ecrireCitation(db, "A1", citation, edition);

    const b = oublier(db, "29797", { ecrire: true });
    assert.equal(b.citations, 1);
    assert.equal(b.ecrit, false, "le refus n'est pas un avertissement : rien n'est écrit");
    // Et rien n'a bougé : l'invariant 5 interdit qu'une source externe emporte une
    // citation, fût-ce par une commande faite exprès pour nettoyer.
    assert.equal(db.prepare("SELECT count(*) n FROM edition").get()!.n, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 1);
  });

  test("une fois les citations reparties, elle retire tout le reste", (ctx) => {
    const db = monter(ctx);
    const faux = rapatrier(db, "29797", "local", notice("ABCD", "La République"));
    const vrai = rapatrier(db, "2979700", "local", notice("ABCD", "La République"));
    // Deux identités pour un même livre : c'est exactement le dégât qu'on répare.
    assert.notEqual(faux.edition, vrai.edition);
    ecrireCitation(db, "A1", citation, faux.edition);
    // La réimportation sous le bon numéro ramène la citation sur la bonne notice.
    ecrireCitation(db, "A1", citation, vrai.edition);

    const annonce = oublier(db, "29797");
    assert.equal(annonce.citations, 0);
    assert.equal(annonce.editions, 1);
    assert.equal(annonce.notices, 1);
    assert.equal(annonce.ecrit, false, "sans --ecrire, rien n'est touché");
    assert.equal(db.prepare("SELECT count(*) n FROM edition").get()!.n, 2);

    const b = oublier(db, "29797", { ecrire: true });
    assert.equal(b.ecrit, true);
    assert.equal(db.prepare("SELECT count(*) n FROM edition").get()!.n, 1);
    assert.equal(db.prepare("SELECT zotero_library_id b FROM edition").get()!.b, "2979700");
    assert.equal(db.prepare("SELECT count(*) n FROM zotero_item_cache").get()!.n, 1);
    // La citation est intacte, et sa source est la bonne.
    const v = db.prepare(`SELECT e.zotero_library_id b FROM text_version v
                            JOIN edition e ON e.id = v.edition_id`).get()!;
    assert.equal(v.b, "2979700");
  });

  test("le passage suit l'œuvre de sa nouvelle notice, et l'ancienne part", (ctx) => {
    // Le fil qui restait : la citation changeait d'édition à la réimportation, mais son
    // passage gardait l'œuvre créée sous le mauvais numéro. Deux œuvres pour un livre,
    // dont une que plus rien ne désigne — et « mes citations de ce livre » en aurait
    // manqué la moitié.
    const db = monter(ctx);
    const faux = rapatrier(db, "29797", "local", notice("ABCD", "La République"));
    ecrireCitation(db, "A1", citation, faux.edition);
    const vrai = rapatrier(db, "2979700", "local", notice("ABCD", "La République"));
    ecrireCitation(db, "A1", citation, vrai.edition);

    assert.equal(db.prepare("SELECT work_id w FROM passage").get()!.w, vrai.work);
    const b = oublier(db, "29797", { ecrire: true });
    assert.equal(b.oeuvres, 1, "l'œuvre de la mauvaise notice ne sert plus à rien");
    assert.equal(db.prepare("SELECT count(*) n FROM work").get()!.n, 1);
    assert.equal(db.prepare("SELECT id FROM work").get()!.id, vrai.work);
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 1);
  });

  test("une œuvre encore utilisée par un passage ne part pas", (ctx) => {
    const db = monter(ctx);
    const { edition, work } = rapatrier(db, "29797", "local", notice("ABCD", "La République"));
    // Un passage saisi à la main sur cette œuvre, qu'aucune citation Zotero ne porte :
    // l'œuvre n'est plus seulement celle de la notice, elle est devenue la nôtre.
    db.prepare("INSERT INTO passage (id, work_id) VALUES ('P1', ?)").run(work);

    const b = oublier(db, "29797", { ecrire: true });
    assert.equal(b.citations, 0, "aucune version ne pend de l'édition");
    assert.equal(b.oeuvres, 0, "l'œuvre est comptée comme gardée, pas comme retirée");
    assert.equal(b.ecrit, true);
    assert.equal(db.prepare("SELECT count(*) n FROM work WHERE id = ?").get(work)!.n, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM edition").get()!.n, 0);
    assert.equal(db.prepare("SELECT count(*) n FROM passage").get()!.n, 1);
  });

  test("les autres bibliothèques ne sont pas touchées", (ctx) => {
    const db = monter(ctx);
    rapatrier(db, "29797", "local", notice("ABCD", "La République"));
    rapatrier(db, "2979700", "local", notice("EFGH", "Le Banquet"));
    oublier(db, "29797", { ecrire: true });
    assert.equal(db.prepare("SELECT count(*) n FROM edition").get()!.n, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM work").get()!.n, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM zotero_item_cache").get()!.n, 1);
  });
});
