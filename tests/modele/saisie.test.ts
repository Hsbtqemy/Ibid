import { test, describe, before } from "node:test";
import assert from "node:assert/strict";
import { migrer, ouvrir } from "../../noyau/modele/migrer.ts";
import { saisir, retrouver } from "../../noyau/modele/saisie.ts";
import { rapatrier, libelle } from "../../noyau/zotero/cache.ts";
import { seul } from "../seul.ts";

let db: ReturnType<typeof ouvrir>;
before(() => { db = ouvrir(":memory:"); migrer(db); });

const item = (data: Record<string, unknown>, key = "ABCD1234", version = 42) =>
  ({ key, version, data });

describe("rapatrier une source", () => {
  test("un item Zotero donne une édition, une œuvre et un cache", () => {
    const s = rapatrier(db, "279", "local",
      item({ itemType: "book", title: "La République", publisher: "Les Belles Lettres", date: "1932" }));
    assert.equal(s.label, "La République (Les Belles Lettres, 1932)");
    const cache = db.prepare("SELECT * FROM zotero_item_cache WHERE zotero_item_key = 'ABCD1234'").get()!;
    assert.equal(cache.zotero_item_version, 42);
    assert.equal(JSON.parse(String(cache.fields_json)).title, "La République");
    assert.ok(cache.fetched_at);
    assert.equal(cache.disappeared_at, null);
  });

  test("le même item rapatrié deux fois ne fait pas deux éditions", () => {
    const a = rapatrier(db, "279", "local", item({ itemType: "book", title: "La République" }, "REPEAT"));
    const b = rapatrier(db, "279", "local", item({ itemType: "book", title: "La République, 2e éd." }, "REPEAT", 43));
    assert.equal(a.edition, b.edition);
    assert.equal(a.work, b.work);
    // …et le cache suit l'item plutôt que de rester sur la première version vue.
    assert.equal(
      db.prepare("SELECT zotero_item_version v FROM zotero_item_cache WHERE zotero_item_key='REPEAT'").get()!.v, 43);
    assert.equal(db.prepare("SELECT count(*) n FROM edition WHERE zotero_item_key='REPEAT'").get()!.n, 1);
  });

  test("un item revenu n'est plus marqué disparu", () => {
    rapatrier(db, "279", "local", item({ itemType: "book", title: "Revenant" }, "GONE"));
    db.prepare("UPDATE zotero_item_cache SET disappeared_at = '2026-01-01' WHERE zotero_item_key='GONE'").run();
    rapatrier(db, "279", "local", item({ itemType: "book", title: "Revenant" }, "GONE", 44));
    assert.equal(
      db.prepare("SELECT disappeared_at d FROM zotero_item_cache WHERE zotero_item_key='GONE'").get()!.d, null);
  });

  test("un item sans titre reste affichable", () => {
    assert.equal(libelle({}), "(sans titre)");
    assert.equal(libelle({ title: "Fragments" }), "Fragments");
    // Une référence porte une année, jamais un jour : « (2021-11-22) » sous un titre
    // d'article se lit comme une coquille, et c'est ce qu'affichait la première
    // citation importée d'une bibliothèque réelle.
    assert.equal(libelle({ title: "Héroïsme contrarié", date: "2021-11-22" }),
                 "Héroïsme contrarié (2021)");
    assert.equal(libelle({ title: "La République", publisher: "Les Belles Lettres", date: "1932" }),
                 "La République (Les Belles Lettres, 1932)");
    // Ce que Zotero laisse saisir n'est pas toujours une date : raboter à quatre
    // chiffres perdrait ce que l'auteur de la notice a voulu dire.
    for (const brute of ["vers 1932", "s.d.", "1932-1935", "IIe siècle"])
      assert.equal(libelle({ title: "T", date: brute }), `T (${brute})`);
  });
});

describe("saisir une citation", () => {
  test("elle est retrouvable aussitôt, et par une requête sans accents", () => {
    const s = rapatrier(db, "279", "local",
      item({ itemType: "book", title: "La République", publisher: "Les Belles Lettres", date: "1932" }, "PLATON"));
    const { passage, version, locus } = saisir(db, {
      edition: s.edition, langue: "grc", texte: "Μετὰ ταῦτα δή, εἶπον, ἀπείκασον",
      locator: "273", typeLocator: "page",
      adresse: { systeme: "stephanus", libelle: "Rép. 514a", debut: [514, "a"] },
    });
    assert.ok(passage && version && locus);

    const t = seul(retrouver(db, "μετα ταυτα"), "citation");
    assert.equal(t.version, version);
    assert.equal(t.adresse, "Rép. 514a");
    assert.equal(t.locator, "273");
    assert.equal(t.source, "La République (Les Belles Lettres, 1932)");
    // Le passage hérite de l'œuvre de son édition, sans qu'on ait à la nommer.
    assert.equal(db.prepare("SELECT work_id w FROM passage WHERE id = ?").get(passage)!.w, s.work);
    // Et c'est le texte de base : il n'y en a qu'un, la base le garantit.
    assert.equal(db.prepare("SELECT is_base b FROM text_version WHERE id = ?").get(version)!.b, 1);
  });

  test("une citation sans source s'enregistre et reste retrouvable", () => {
    const { version } = saisir(db, { langue: "fr", texte: "On ne se baigne jamais deux fois" });
    const t = seul(retrouver(db, "jamais deux fois"), "citation");
    assert.equal(t.version, version);
    assert.equal(t.source, null);
    assert.equal(t.adresse, null);
    assert.equal(
      db.prepare("SELECT authority a FROM text_version WHERE id = ?").get(version)!.a, "unpublished_other");
  });

  test("ce qui ne serait pas une citation est refusé, et ne laisse rien derrière", () => {
    const avant = db.prepare("SELECT count(*) n FROM passage").get()!.n;
    assert.throws(() => saisir(db, { langue: "fr", texte: "   " }), /sans texte/);
    assert.throws(() => saisir(db, { langue: "fr", texte: "x", locator: "273" }), /sans son type/);
    // Un système inconnu tombe APRÈS la création du passage : c'est la transaction
    // qui doit le rattraper, sinon la base garde un passage orphelin à chaque faute
    // de frappe.
    assert.throws(() => saisir(db, {
      langue: "fr", texte: "x",
      adresse: { systeme: "stephanous", libelle: "coquille", debut: [1] },
    }), /système de référence inconnu/);
    assert.equal(db.prepare("SELECT count(*) n FROM passage").get()!.n, avant);
  });

  test("une requête vide ne rend pas toute la base", () => {
    assert.deepEqual(retrouver(db, ""), []);
    assert.deepEqual(retrouver(db, "  "), []);
  });
});

describe("la traductrice à la porte principale", () => {
  test("une traduction saisie seule nomme sa traductrice, et le reçu la relit", async (ctx) => {
    const db = ouvrir(":memory:"); migrer(db); ctx.after(() => db.close());
    const { recu } = await import("../../noyau/modele/saisie.ts");
    const { traducteursDe, SansTraducteur } = await import("../../noyau/modele/oeuvres.ts");
    const s = saisir(db, {
      texte: "car c'est le même, penser et être", langue: "fr", role: "translation",
      traducteur: "Beaufret, Jean",
    });
    assert.deepEqual(traducteursDe(db, s.version), ["Beaufret, Jean"]);
    assert.deepEqual(recu(db, s).traducteurs, ["Beaufret, Jean"]);
    // Sans --role, la citation est un original, et un original n'a pas de traducteur :
    // le refus le dit, et ne laisse ni passage ni personne derrière lui.
    const avant = db.prepare("SELECT count(*) n FROM passage").get()!.n;
    assert.throws(() => saisir(db, { texte: "un texte", langue: "fr", traducteur: "X" }),
                  SansTraducteur);
    assert.equal(db.prepare("SELECT count(*) n FROM passage").get()!.n, avant);
    assert.equal(db.prepare("SELECT count(*) n FROM person").get()!.n, 1);
  });
});
