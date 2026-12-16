import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { retrouver } from "../../noyau/modele/saisie.ts";
import { rapatrier } from "../../noyau/zotero/cache.ts";
import { ecrireCitation } from "../../noyau/zotero/importer.ts";
import { oublier } from "../../noyau/zotero/oublier.ts";
import { ecartees, listerEcartees } from "../../noyau/zotero/ecarter.ts";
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
    ecrireCitation(db, "2979700", "A1", citation, edition);

    const b = oublier(db, "29797", { ecrire: true });
    assert.equal(b.citations, 1);
    assert.equal(b.ecrit, false, "le refus n'est pas un avertissement : rien n'est écrit");
    // Et rien n'a bougé : l'invariant 5 interdit qu'une source externe emporte une
    // citation, fût-ce par une commande faite exprès pour nettoyer.
    assert.equal(db.prepare("SELECT count(*) n FROM edition").get()!.n, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 1);
  });

  test("les citations du mauvais numéro s'en vont avec lui, à la demande", (ctx) => {
    const db = monter(ctx);
    const faux = rapatrier(db, "29797", "local", notice("ABCD", "La République"));
    const vrai = rapatrier(db, "2979700", "local", notice("ABCD", "La République"));
    // Deux identités pour un même livre : c'est exactement le dégât qu'on répare.
    assert.notEqual(faux.edition, vrai.edition);
    ecrireCitation(db, "29797", "A1", citation, faux.edition);
    // Depuis la migration 013, l'identité d'une citation importée porte sa bibliothèque.
    // La réimportation sous le bon numéro ne DÉPLACE donc plus l'ancienne : elle en crée
    // une neuve, et l'ancienne reste à réparer. C'était le prix à payer pour que deux
    // bibliothèques distinctes cessent de s'écraser.
    ecrireCitation(db, "2979700", "A1", citation, vrai.edition);
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 2);

    // Sans le geste nommé, le refus tient : effacer ne doit pas être le moyen de
    // découvrir ce qu'on perdait.
    assert.equal(oublier(db, "29797", { ecrire: true }).ecrit, false);
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 2);

    const annonce = oublier(db, "29797");
    assert.equal(annonce.citations, 1);
    assert.equal(annonce.editions, 1);
    assert.equal(annonce.notices, 1);
    assert.equal(annonce.ecrit, false, "sans --ecrire, rien n'est touché");
    assert.equal(db.prepare("SELECT count(*) n FROM edition").get()!.n, 2);

    const b = oublier(db, "29797", { ecrire: true, avecCitations: true });
    assert.equal(b.ecrit, true);
    assert.equal(b.retenues, 0);
    assert.equal(db.prepare("SELECT count(*) n FROM edition").get()!.n, 1);
    assert.equal(db.prepare("SELECT zotero_library_id b FROM edition").get()!.b, "2979700");
    assert.equal(db.prepare("SELECT count(*) n FROM zotero_item_cache").get()!.n, 1);
    // Il reste UNE citation, celle du bon numéro, avec la bonne source.
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 1);
    const v = db.prepare(`SELECT e.zotero_library_id b FROM text_version v
                            JOIN edition e ON e.id = v.edition_id`).get()!;
    assert.equal(v.b, "2979700");
  });

  test("une citation employée dans un travail arrête tout", (ctx) => {
    const db = monter(ctx);
    const faux = rapatrier(db, "29797", "local", notice("ABCD", "La République"));
    ecrireCitation(db, "29797", "A1", citation, faux.edition);
    const version = String(db.prepare("SELECT id FROM text_version").get()!.id);
    const passage = String(db.prepare("SELECT passage_id FROM text_version").get()!.passage_id);
    db.prepare("INSERT INTO passage_use (id, passage_id, claim) VALUES ('U1', ?, 'un raisonnement')")
      .run(passage);

    // Le geste nommé ne lève pas les garanties de `supprimer` : une seule citation
    // retenue suffit à tout arrêter, sinon on retirerait l'édition en laissant la
    // citation sans source.
    const b = oublier(db, "29797", { ecrire: true, avecCitations: true });
    assert.equal(b.ecrit, false);
    assert.equal(b.retenues, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM edition").get()!.n, 1);
    assert.ok(db.prepare("SELECT 1 x FROM text_version WHERE id = ?").get(version));
  });

  test("le passage suit l'œuvre de sa nouvelle notice, et l'ancienne part", (ctx) => {
    // Le fil qui restait : la citation changeait d'édition à la réimportation, mais son
    // passage gardait l'œuvre créée sous le mauvais numéro. Deux œuvres pour un livre,
    // dont une que plus rien ne désigne — et « mes citations de ce livre » en aurait
    // manqué la moitié.
    const db = monter(ctx);
    const faux = rapatrier(db, "29797", "local", notice("ABCD", "La République"));
    ecrireCitation(db, "29797", "A1", citation, faux.edition);
    const vrai = rapatrier(db, "2979700", "local", notice("ABCD", "La République"));
    ecrireCitation(db, "2979700", "A1", citation, vrai.edition);

    const b = oublier(db, "29797", { ecrire: true, avecCitations: true });
    assert.equal(b.oeuvres, 1, "l'œuvre de la mauvaise notice ne sert plus à rien");
    assert.equal(db.prepare("SELECT count(*) n FROM work").get()!.n, 1);
    assert.equal(db.prepare("SELECT id FROM work").get()!.id, vrai.work);
    // Celle du bon numéro reste, avec son passage accroché à la bonne œuvre.
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 1);
    assert.equal(db.prepare("SELECT work_id w FROM passage").get()!.w, vrai.work);
  });

  test("réparer un mauvais numéro ne ferme pas les annotations du bon", (ctx) => {
    // `--avec-citations` supprime, donc ÉCARTE : c'est ce qui empêche l'import suivant de
    // ramener ce qu'on vient de retirer. Tant que le registre ne retenait que la clé, le
    // même geste fermait la porte aux annotations de la BONNE bibliothèque — on réparait
    // une chose en en cassant une autre, et l'import cessait de rafraîchir des citations
    // parfaitement valables sans qu'aucune erreur ne se produise.
    const db = monter(ctx);
    const faux = rapatrier(db, "29797", "local", notice("ABCD", "La République"));
    const vrai = rapatrier(db, "2979700", "local", notice("ABCD", "La République"));
    ecrireCitation(db, "29797", "A1", citation, faux.edition);
    ecrireCitation(db, "2979700", "A1", citation, vrai.edition);

    assert.equal(oublier(db, "29797", { ecrire: true, avecCitations: true }).ecrit, true);

    assert.ok(ecartees(db, "29797").has("A1"),
              "la citation du mauvais numéro ne doit pas revenir au prochain import");
    assert.equal(ecartees(db, "2979700").has("A1"), false,
                 "celle du bon numéro n'a rien à voir avec cette réparation");
    assert.deepEqual(listerEcartees(db).map((e) => e.origin_scope), ["29797"]);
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

describe("l'identité d'une citation importée porte sa bibliothèque", () => {
  test("deux bibliothèques dont deux annotations partagent une clé donnent deux citations", (ctx) => {
    const db = monter(ctx);
    // Une clé Zotero fait huit caractères en base 32 : entre deux bibliothèques de six
    // mille items, la collision est de l'ordre d'une chance sur trente mille. Rare et
    // silencieuse — le pire profil pour être découvert au bon moment.
    const these = rapatrier(db, "2979700", "local", notice("ABCD", "La République"));
    const cours = rapatrier(db, "5551234", "local", notice("WXYZ", "Le Banquet"));

    ecrireCitation(db, "2979700", "COLLISION", citation, these.edition);
    ecrireCitation(db, "5551234", "COLLISION",
                   { ...citation, texte: "un tout autre passage" }, cours.edition);

    // Avant la migration 013, la seconde ÉCRASAIT la première : son texte, sa page et
    // son édition étaient réécrits, et la citation d'origine disparaissait sans
    // qu'aucune erreur ne se produise.
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 2);
    assert.equal(retrouver(db, "un passage surligné").length, 1);
    assert.equal(retrouver(db, "un tout autre passage").length, 1);

    // Et chacune reste chez elle.
    const portees = db.prepare(`SELECT e.zotero_library_id b FROM text_version v
                                  JOIN edition e ON e.id = v.edition_id ORDER BY b`)
      .all().map((l) => String((l as { b: unknown }).b));
    assert.deepEqual(portees, ["2979700", "5551234"]);
  });

  test("la même clé dans la même bibliothèque reste une seule citation", (ctx) => {
    const db = monter(ctx);
    const e = rapatrier(db, "2979700", "local", notice("ABCD", "La République"));
    ecrireCitation(db, "2979700", "A1", citation, e.edition);
    ecrireCitation(db, "2979700", "A1", citation, e.edition);
    // L'idempotence de ZOT-2 tient toujours : c'est la portée qui a changé, pas la clé.
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 1);
  });

  test("une ligne d'avant la migration est adoptée par la bibliothèque qui la relit", (ctx) => {
    const db = monter(ctx);
    const e = rapatrier(db, "2979700", "local", notice("ABCD", "La République"));
    ecrireCitation(db, "2979700", "A1", citation, e.edition);
    // On la ramène à l'état d'avant : portée vide, comme une citation importée sans
    // notice avant la migration 013.
    db.prepare("UPDATE text_version SET origin_scope = ''").run();

    ecrireCitation(db, "2979700", "A1", citation, e.edition);
    // Adoptée, pas dupliquée : elle cesse d'être ambiguë sans que personne ait à
    // s'en occuper.
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 1);
    assert.equal(db.prepare("SELECT origin_scope s FROM text_version").get()!.s, "2979700");
  });
});

describe("oublier un groupe", () => {
  test("il ne retire que le groupe, même quand un compte porte le même numéro", (ctx) => {
    const db = monter(ctx);
    const perso = rapatrier(db, "4321", "web", notice("ABCD", "La République"));
    const groupe = rapatrier(db, "4321", "web", notice("ABCD", "La République"), "groups");
    assert.notEqual(perso.edition, groupe.edition);
    ecrireCitation(db, "4321", "A1", citation, perso.edition);
    db.prepare(`INSERT INTO zotero_sync_state (zotero_library_id, source, zotero_library_version, last_sync_at)
                VALUES ('groups/4321', 'web', 3, 'now'), ('4321', 'web', 9, 'now')`).run();

    const annonce = oublier(db, "groups/4321");
    assert.equal(annonce.notices, 1);
    assert.equal(annonce.editions, 1);
    assert.equal(annonce.citations, 0, "la citation du compte n'est pas comptée au groupe");
    assert.equal(annonce.synchro, 1);

    const b = oublier(db, "groups/4321", { ecrire: true });
    assert.equal(b.ecrit, true);
    const restent = db.prepare("SELECT zotero_library_type AS t FROM edition").all().map((l) => l.t);
    assert.deepEqual(restent, ["users"]);
    assert.equal(db.prepare("SELECT count(*) n FROM zotero_item_cache WHERE zotero_library_type = 'users'").get()!.n, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM zotero_item_cache WHERE zotero_library_type = 'groups'").get()!.n, 0);
    assert.deepEqual(db.prepare("SELECT zotero_library_id AS b FROM zotero_sync_state").all().map((l) => l.b), ["4321"]);
    assert.equal(retrouver(db, "un passage surligné").length, 1);
  });

  test("il refuse tant qu'une citation du groupe en pend", (ctx) => {
    const db = monter(ctx);
    const groupe = rapatrier(db, "4321", "web", notice("ABCD", "La République"), "groups");
    ecrireCitation(db, "groups/4321", "A1", citation, groupe.edition);
    const b = oublier(db, "groups/4321", { ecrire: true });
    assert.equal(b.citations, 1);
    assert.equal(b.ecrit, false);
  });
});
