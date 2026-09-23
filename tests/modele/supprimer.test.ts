import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir, retrouver } from "../../noyau/modele/saisie.ts";
import { supprimer, Introuvable } from "../../noyau/modele/supprimer.ts";
import { ulid } from "../../noyau/modele/id.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const uneCitation = (db: ReturnType<typeof ouvrir>) => saisir(db, {
  texte: "une citation saisie par erreur", langue: "fr", locator: "12", typeLocator: "page",
  adresse: { systeme: "book-line", libelle: "VII, 514", debut: [7, 514] },
});

describe("supprimer une citation", () => {
  test("un usage qui ne nomme aucune version la protège quand même", async (ctx) => {
    const db = monter(ctx);
    const { passage, version } = uneCitation(db);
    const { citer } = await import("../../noyau/modele/collections.ts");
    // La forme ORDINAIRE d'un usage : un claim, et pas de liste de versions — on
    // retombe sur le texte de base. Elle ne laisse aucune trace dans
    // `passage_use_version`, donc elle ne bloquait rien : la citation s'effaçait sous
    // le raisonnement qui l'employait, et le claim survivait en pointant un passage
    // devenu muet.
    citer(db, { passage, claim: "ce qu'elle sert à établir" });

    const c = supprimer(db, version, { ecrire: true });
    assert.equal(c.usages, 1);
    assert.equal(c.ecrit, false, "rien n'a été écrit");
    assert.equal(retrouver(db, "saisie par erreur").length, 1, "la citation est intacte");

    // Et une version qui n'est PAS le texte de base ne pose pas la question : un usage
    // qui retombe sur la base ne dépend pas d'elle.
    const autre = ulid();
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin)
                VALUES (?,?,'translation','fr',?,'published','manual')`)
      .run(autre, passage, "une traduction");
    assert.equal(supprimer(db, autre).usages, 0);
  });

  test("elle annonce ce qui partirait, et ne touche à rien", (ctx) => {
    const db = monter(ctx);
    const { version } = uneCitation(db);
    const c = supprimer(db, version);
    assert.equal(c.passage, true, "elle est la seule version de son passage");
    assert.equal(c.loci, 1);
    assert.equal(c.usages, 0);
    assert.equal(c.ecrit, false);
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM locus").get()!.n, 1);
  });

  test("avec --ecrire, la citation, son passage et ses adresses partent", (ctx) => {
    const db = monter(ctx);
    const { version } = uneCitation(db);
    const c = supprimer(db, version, { ecrire: true });
    assert.equal(c.ecrit, true);
    for (const t of ["text_version", "passage", "locus", "text_version_fold"])
      assert.equal(db.prepare(`SELECT count(*) n FROM ${t}`).get()!.n, 0, t);
    assert.equal(retrouver(db, "saisie par erreur").length, 0);
  });

  test("un passage qui porte encore une traduction reste", (ctx) => {
    const db = monter(ctx);
    const { passage, version } = uneCitation(db);
    // Le passage est un lieu dans l'œuvre, pas la propriété d'une version : emporter
    // la traduction avec l'original serait une cascade que rien ne justifie.
    const autre = ulid();
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw,
                  authority, origin, is_base)
                VALUES (?,?,'translation','fr','une traduction','own','manual',0)`)
      .run(autre, passage);

    const c = supprimer(db, version, { ecrire: true });
    assert.equal(c.passage, false);
    assert.equal(c.loci, 0);
    assert.equal(c.sansBase, true, "le passage perd son texte de base, et on le dit");
    assert.equal(db.prepare("SELECT count(*) n FROM passage").get()!.n, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM locus").get()!.n, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 1);
  });

  test("une citation employée dans un travail ne s'efface pas", (ctx) => {
    const db = monter(ctx);
    const { passage, version } = uneCitation(db);
    const usage = ulid();
    db.prepare("INSERT INTO passage_use (id, passage_id) VALUES (?,?)").run(usage, passage);
    db.prepare("INSERT INTO passage_use_version (use_id, version_id, passage_id, rank) VALUES (?,?,?,0)")
      .run(usage, version, passage);

    const c = supprimer(db, version, { ecrire: true });
    assert.equal(c.usages, 1);
    assert.equal(c.ecrit, false, "le refus n'est pas un avertissement : rien n'est écrit");
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 1);
  });

  test("un usage sur le passage empêche le passage de partir", (ctx) => {
    const db = monter(ctx);
    const { passage, version } = uneCitation(db);
    // Ce que cet essai affirmait jusqu'ici — « la version peut partir, le passage
    // non » — était faux, et c'est lui qui a fait passer le défaut : un usage qui ne
    // nomme aucune version rend le TEXTE DE BASE, le schéma le dit en toutes lettres.
    // Le laisser partir vidait la citation sous le raisonnement qui l'employait.
    db.prepare("INSERT INTO passage_use (id, passage_id) VALUES (?,?)").run(ulid(), passage);

    // Une AUTRE version, elle, part : l'usage retombe sur la base, qui reste.
    const traduction = ulid();
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin)
                VALUES (?,?,'translation','fr',?,'published','manual')`)
      .run(traduction, passage, "une traduction");

    const c = supprimer(db, traduction, { ecrire: true });
    assert.equal(c.usages, 0);
    assert.equal(c.passage, false, "le passage reste : il est ce que l'usage désigne");
    assert.equal(c.ecrit, true);
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM passage").get()!.n, 1);
    // Et la base, elle, ne part pas.
    assert.equal(supprimer(db, version, { ecrire: true }).ecrit, false);
  });

  test("elle annonce aussi ce que les chantiers suivants ont fait pendre d'elle", async (ctx) => {
    // MEM-1, OCR-1 et MOD-2 ont chacun fait pendre quelque chose d'une citation par
    // cascade, et l'annonce n'en disait rien : trois cartes, une lecture de moteur et
    // un tag partaient sans être nommés. « Effacer ne doit jamais être le moyen de
    // découvrir ce qu'on perdait » ne tenait plus que pour le schéma d'origine.
    const db = monter(ctx);
    const { creerCloze, creerSource, creerConfrontation } = await import("../../noyau/memo/cartes.ts");
    const { creer, affecter } = await import("../../noyau/modele/concepts.ts");
    const { passage, version } = saisir(db, {
      texte: "τὸ γὰρ αὐτὸ νοεῖν ἐστίν τε καὶ εἶναι", langue: "grc",
      ocr: { moteur: "tesseract", versionMoteur: "5.3.4", langue: "grc", confiance: 0.7 },
    });
    const autre = ulid();
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin)
                VALUES (?,?,'translation','fr',?,'own','manual')`)
      .run(autre, passage, "car c'est le même, penser et être");
    const quand = new Date("2026-09-22T09:00:00.000Z");
    creerCloze(db, version, [{ debut: 0, fin: 2 }], quand);
    creerSource(db, version, "quote_to_source", quand);
    creerConfrontation(db, version, autre, quand);
    // Une carte sur l'AUTRE version : elle ne part pas, et ne se compte pas.
    creerSource(db, autre, "source_to_quote", quand);
    affecter(db, passage, creer(db, "mimèsis").id);

    const c = supprimer(db, version);
    assert.equal(c.cartes, 3, "les deux cartes posées sur elle, et la confrontation qui la nomme");
    assert.equal(c.lecture, true);
    assert.equal(c.passage, false, "la traduction garde le passage");
    assert.equal(c.concepts, 0, "le passage reste, donc ses tags aussi");
    assert.equal(c.ecrit, false);

    // Retirer la traduction — et sa carte — puis compter de nouveau : le passage part
    // cette fois, et le tag avec lui.
    assert.equal(supprimer(db, autre, { ecrire: true }).cartes, 2,
      "sa carte, et la confrontation qui la nommait");
    const seule = supprimer(db, version);
    assert.equal(seule.passage, true);
    assert.equal(seule.cartes, 2);
    assert.equal(seule.concepts, 1);

    supprimer(db, version, { ecrire: true });
    for (const t of ["card", "card_cloze", "card_source", "card_confrontation", "ocr_reading",
                     "passage_concept"])
      assert.equal(db.prepare(`SELECT count(*) n FROM ${t}`).get()!.n, 0, t);
    // Le tag lui-même reste : c'est l'affectation qui pendait du passage, pas le concept.
    assert.equal(db.prepare("SELECT count(*) n FROM concept").get()!.n, 1);
  });

  test("une version dont une autre dérive ne s'efface pas, et le refus se lit", (ctx) => {
    // Le schéma le refusait déjà, par une clé différée : la suppression sortait en
    // « FOREIGN KEY constraint failed » à la validation, après une annonce qui disait
    // que tout partait. Le refus est maintenant compté, avant, comme celui d'un usage.
    const db = monter(ctx);
    const { passage, version } = saisir(db, { texte: "λόγος", langue: "grc" });
    const translitteration = ulid();
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority,
                  origin, derived_from_id)
                VALUES (?,?,'transliteration','grc-Latn','logos','own','manual',?)`)
      .run(translitteration, passage, version);

    const c = supprimer(db, version, { ecrire: true });
    assert.equal(c.derivees, 1);
    assert.equal(c.ecrit, false, "rien n'a été écrit, et rien n'a été jeté");
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 2);

    // La dérivée, elle, part sans question ; sa source la suit alors sans obstacle.
    assert.equal(supprimer(db, translitteration, { ecrire: true }).ecrit, true);
    assert.equal(supprimer(db, version, { ecrire: true }).ecrit, true);
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 0);
  });

  test("une citation qui n'existe pas se dit", (ctx) => {
    const db = monter(ctx);
    assert.throws(() => supprimer(db, "PAS_UN_IDENTIFIANT"), Introuvable);
  });
});
