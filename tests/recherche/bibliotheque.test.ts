// IHM-1 — la Bibliothèque : toute la base, par pages, dans l'ordre du texte ou de l'ajout.
import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { oeuvreDeTitre, auteurDeNom } from "../../noyau/modele/oeuvres.ts";
import { creer, affecter } from "../../noyau/modele/concepts.ts";
import { versionner } from "../../noyau/modele/versionner.ts";
import { nommerEdition } from "../../noyau/modele/editions.ts";
import { cleDePage } from "../../noyau/modele/page.ts";
import { chercher, RechercheVide, OrdreInconnu } from "../../noyau/recherche/chercher.ts";
import { apercus } from "../../noyau/recherche/apercu.ts";
import { normaliser, lire, vide } from "../../noyau/recherche/predicat.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

/** Trois œuvres, des adresses entrées dans le désordre, et un passage sans œuvre. */
const peupler = (db: ReturnType<typeof ouvrir>) => {
  const rep = oeuvreDeTitre(db, "La République", "République, La");
  const eth = oeuvreDeTitre(db, "Éthique à Nicomaque", "Éthique à Nicomaque");
  const pose = (texte: string, oeuvre: string | undefined, debut?: Array<string | number>) =>
    saisir(db, { texte, langue: "grc", ...(oeuvre ? { oeuvre } : {}),
                 ...(debut ? { adresse: { systeme: "stephanus", libelle: texte, debut } } : {}) }).passage;
  const r517 = pose("Rép. 517a", rep, [517, "a"]);
  const sans = pose("sans œuvre", undefined);
  const r514 = pose("Rép. 514a", rep, [514, "a"]);
  const e1 = pose("EN 1094a", eth, [1094, "a"]);
  const rSansAdresse = pose("Rép. sans adresse", rep);
  return { rep, eth, r517, sans, r514, e1, rSansAdresse };
};

describe("toute la base", () => {
  test("demandée, elle se liste par pages avec son total exact ; oubliée, elle reste refusée", (ctx) => {
    const db = monter(ctx);
    peupler(db);
    assert.throws(() => chercher(db, {}), RechercheVide, "rien n'est pas tout");
    const r = chercher(db, { tout: true }, { page: 2 });
    assert.equal(r.total, 5);
    assert.equal(r.trouvailles.length, 2);
    const suite = chercher(db, { tout: true }, { page: 10, depuis: 2 });
    assert.equal(suite.trouvailles.length, 3);
  });

  test("« tout » ne se garde que seul, et se relit", () => {
    assert.deepEqual(normaliser({ tout: true }), { tout: true });
    assert.deepEqual(normaliser({ tout: true, texte: "x" }), { texte: "x" });
    assert.equal(vide({ tout: true }), false);
    assert.deepEqual(lire('{"tout":true}'), { tout: true });
    assert.throws(() => lire('{"tout":"oui"}'), TypeError);
  });
});

describe("l'ordre de la liste", () => {
  test("ordre du texte : œuvre par œuvre (titre replié), puis la clé de tri ; sans place, après", (ctx) => {
    const db = monter(ctx);
    const d = peupler(db);
    const r = chercher(db, { tout: true }, { ordre: "texte" });
    // « Éthique » se range parmi les E, avant « République » ; 514a avant 517a malgré
    // l'ordre d'entrée ; le passage sans adresse après ceux qui en ont ; sans œuvre, à la fin.
    assert.deepEqual(r.trouvailles.map((t) => t.passage), [d.e1, d.r514, d.r517, d.rSansAdresse, d.sans]);
  });

  test("un livre cité à la page se lit dans l'ordre des pages, édition par édition", (ctx) => {
    const db = monter(ctx);
    const swann = oeuvreDeTitre(db, "Du côté de chez Swann");
    const folio = nommerEdition(db, "Folio", swann), pleiade = nommerEdition(db, "Pléiade", swann);
    const seul = nommerEdition(db, "Écrits");
    const pose = (edition: string | undefined, page?: string) =>
      saisir(db, { texte: `${edition} ${page}`, langue: "fr", ...(edition ? { edition } : {}),
                   ...(page ? { locator: page, typeLocator: "page" as const } : {}) }).passage;
    const p5 = pose(pleiade, "5"), f12 = pose(folio, "12"), f9 = pose(folio, "9-10"), preface = pose(folio, "xiv"),
          rien = pose(undefined), nu = pose(folio), e3 = pose(seul, "3");
    const ordre = chercher(db, { tout: true }, { ordre: "texte" }).trouvailles.map((t) => t.passage);
    // « 9 » avant « 12 », la préface avant la page 1, un livre sans œuvre à son titre.
    assert.deepEqual(ordre, [preface, f9, f12, nu, p5, e3, rien]);
    assert.deepEqual(chercher(db, { editions: [folio] }, { ordre: "texte" }).trouvailles.map((t) => t.passage),
                     [preface, f9, f12, nu]);
  });

  test("le livre demandé donne la page, même quand le texte de base en a une autre", (ctx) => {
    const db = monter(ctx);
    const vo = nommerEdition(db, "VO"), vf = nommerEdition(db, "VF");
    const pose = (a: string, b: string) => {
      const s = saisir(db, { texte: a, langue: "en", edition: vo, locator: a, typeLocator: "page" });
      versionner(db, { passage: s.passage, texte: b, langue: "fr", role: "translation", edition: vf, locator: b, typeLocator: "page" });
      return s.passage;
    };
    const x = pose("1", "80"), y = pose("2", "70");
    assert.deepEqual(chercher(db, { editions: [vo] }, { ordre: "texte" }).trouvailles.map((t) => t.passage), [x, y]);
    assert.deepEqual(chercher(db, { editions: [vf] }, { ordre: "texte" }).trouvailles.map((t) => t.passage), [y, x]);
  });

  test("la clé d'une page : romains, tomes, suffixes, et ce qui n'en a pas", () => {
    const cles = ["xiv", "9", "12", "12v", "II, 4"].map((x) => cleDePage(x, "page")!);
    assert.deepEqual([...cles].sort(), cles);
    assert.equal(cleDePage("epubcfi(/6/4)", "epub_cfi"), null);
    assert.equal(cleDePage("couverture", "page"), null);
  });

  test("ajout récent : le dernier entré d'abord", (ctx) => {
    const db = monter(ctx);
    const d = peupler(db);
    // Les dates à la milliseconde peuvent coïncider : on les pose.
    const dater = (p: string, quand: string) =>
      db.prepare("UPDATE passage SET created_at = ? WHERE id = ?").run(quand, p);
    dater(d.r517, "2026-01-01T00:00:00.000Z");
    dater(d.sans, "2026-01-02T00:00:00.000Z");
    dater(d.r514, "2026-01-03T00:00:00.000Z");
    dater(d.e1, "2026-01-04T00:00:00.000Z");
    dater(d.rSansAdresse, "2026-01-05T00:00:00.000Z");
    assert.deepEqual(chercher(db, { tout: true }, { ordre: "recent" }).trouvailles.map((t) => t.passage),
      [d.rSansAdresse, d.e1, d.r514, d.sans, d.r517]);
  });

  test("l'ordre du texte se combine avec un critère, et la page suit l'ordre", (ctx) => {
    const db = monter(ctx);
    const d = peupler(db);
    const r = chercher(db, { oeuvres: [d.rep] }, { ordre: "texte", page: 2 });
    assert.equal(r.total, 3);
    assert.deepEqual(r.trouvailles.map((t) => t.passage), [d.r514, d.r517]);
    assert.deepEqual(chercher(db, { oeuvres: [d.rep] }, { ordre: "texte", page: 2, depuis: 2 })
      .trouvailles.map((t) => t.passage), [d.rSansAdresse]);
  });

  test("un ordre inconnu est refusé, nommément", (ctx) => {
    const db = monter(ctx);
    peupler(db);
    assert.throws(() => chercher(db, { tout: true }, { ordre: "alpha" as never }), OrdreInconnu);
  });
});

describe("l'aperçu d'une ligne", () => {
  test("langues, tags rangés, œuvre, auteur et première traduction — pour toute la page", (ctx) => {
    const db = monter(ctx);
    const d = peupler(db);
    auteurDeNom(db, d.rep, "Platon");
    versionner(db, { passage: d.r514, texte: "Rép. 514a, en français", langue: "fr" });
    affecter(db, d.r514, creer(db, "mimèsis").id);
    affecter(db, d.r514, creer(db, "caverne").id);
    const a = apercus(db, [d.r514, d.sans]);
    const l = a.get(d.r514)!;
    assert.equal(l.oeuvre, "La République");
    assert.deepEqual(l.auteurs, ["Platon"]);
    assert.deepEqual(l.langues, ["grc", "fr"]);
    assert.deepEqual(l.tags, ["caverne", "mimèsis"]);
    assert.equal(l.traduction?.texte, "Rép. 514a, en français");
    assert.deepEqual(a.get(d.sans), { oeuvre: null, auteurs: [], nomsCourts: [], plusieursLivres: [], langues: ["grc"], tags: [], traduction: null });
    assert.equal(apercus(db, []).size, 0);
  });
});
