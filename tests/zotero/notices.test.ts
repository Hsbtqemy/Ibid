// IHM-1 — la recherche de notice Zotero à la saisie.
//
// Ce qu'on éprouve : qu'elle se sert de l'API locale quand elle répond, qu'elle se tait
// en phrase quand elle ne répond pas — sans jamais aller sur le web —, que chercher
// n'écrit rien, et que la notice choisie entre avec la citation, ou pas du tout.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { rapatrier } from "../../noyau/zotero/cache.ts";
import { chercherNotices, bibliothequeDeLaBase, bibliothequeEtProvenance, NOM_DE_LA_BIBLIOTHEQUE } from "../../noyau/zotero/notices.ts";
import { traiter } from "../../coques/web/api.ts";

const BIB = "2979700";

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const LIVRE = (key: string, title: string, nom: string, date: string, itemType = "book") => ({
  key, version: 10,
  data: { key, itemType, title, date, creators: [{ creatorType: "author", lastName: nom, firstName: "" }] },
  csljson: JSON.stringify([{ id: key, type: "book", title, author: [{ family: nom }] }]),
});

const BIBLIOTHEQUE = [
  LIVRE("REP1932", "La République", "Platon", "1932"),
  LIVRE("REP2002", "La République", "Platon", "2002"),
  LIVRE("NOTE1", "La République — notes de lecture", "", "", "note"),
];

/** Un faux Zotero sur la boucle locale : il répond à la sonde, à la recherche et à
 *  l'item, et note chaque requête. `refuser` lui fait répondre 403, comme une API
 *  locale désactivée. */
async function fauxZotero(ctx: TestContext, o: { refuser?: boolean } = {}) {
  const vues: string[] = [];
  const serveur = createServer((req: IncomingMessage, res: ServerResponse) => {
    vues.push(req.url ?? "");
    if (o.refuser) { res.writeHead(403); res.end(); return; }
    const url = new URL(req.url!, "http://x");
    const entetes = { "Content-Type": "application/json", "Last-Modified-Version": "42" };
    if (!url.pathname.startsWith(`/api/users/${BIB}/`)) { res.writeHead(400); res.end("bibliothèque"); return; }
    if (url.pathname.endsWith("/items/top") || url.pathname.endsWith("/items")) {
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      res.writeHead(200, entetes);
      res.end(JSON.stringify(BIBLIOTHEQUE.filter((i) => !q || i.data.title.toLowerCase().includes(q))));
      return;
    }
    const cle = decodeURIComponent(url.pathname.split("/").pop() ?? "");
    const item = BIBLIOTHEQUE.find((i) => i.key === cle);
    res.writeHead(item ? 200 : 404, entetes);
    res.end(JSON.stringify(item ?? {}));
  });
  const port = await new Promise<number>((ok) => serveur.listen(0, "127.0.0.1",
    () => ok((serveur.address() as { port: number }).port)));
  ctx.after(() => new Promise<void>((ok) => serveur.close(() => ok())));
  return { base: `http://127.0.0.1:${port}/api`, vues };
}

/** Un port où rien n'écoute : Zotero fermé. */
async function portFerme(): Promise<string> {
  const s = createServer();
  const port = await new Promise<number>((ok) => s.listen(0, "127.0.0.1",
    () => ok((s.address() as { port: number }).port)));
  await new Promise<void>((ok) => s.close(() => ok()));
  return `http://127.0.0.1:${port}/api`;
}

const compter = (db: ReturnType<typeof ouvrir>, table: string) =>
  (db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;

describe("quelle bibliothèque chercher", () => {
  test("la variable d'environnement d'abord, puis celle d'où viennent les éditions", (ctx) => {
    const db = neuve(ctx);
    assert.equal(bibliothequeDeLaBase(db, {}), null);
    db.prepare("INSERT INTO zotero_sync_state (zotero_library_id, source, zotero_library_version) VALUES ('111', 'local', 1)").run();
    assert.equal(bibliothequeDeLaBase(db, {}), "111");
    rapatrier(db, BIB, "local", BIBLIOTHEQUE[0]);
    assert.equal(bibliothequeDeLaBase(db, {}), BIB, "les éditions l'emportent sur l'état de synchronisation");
    assert.equal(bibliothequeDeLaBase(db, { [NOM_DE_LA_BIBLIOTHEQUE]: " 42 " }), "42");
    db.prepare("INSERT INTO base_setting (id, zotero_library_id) VALUES ('unique', '777')").run();
    assert.deepEqual(bibliothequeEtProvenance(db, {}), { bibliotheque: "777", provenance: "reglage" },
      "le réglage de l'écran Base l'emporte sur les éditions");
    assert.equal(bibliothequeEtProvenance(db, { [NOM_DE_LA_BIBLIOTHEQUE]: "42" })?.provenance, "environnement");
  });

  test("sans bibliothèque connue, la recherche le dit et ne sonde rien", async (ctx) => {
    const db = neuve(ctx);
    const z = await fauxZotero(ctx);
    const r = await chercherNotices(db, "république", { bibliotheque: null, baseLocale: z.base });
    assert.equal(r.etat, "inconnue");
    assert.match((r as { raison: string }).raison, /écran Base et sauvegarde/);
    assert.deepEqual(z.vues, []);
  });
});

describe("chercher dans Zotero quand il répond", () => {
  test("les notices viennent avec leur libellé, et sans les notes", async (ctx) => {
    const db = neuve(ctx);
    const z = await fauxZotero(ctx);
    const r = await chercherNotices(db, "république", { bibliotheque: BIB, baseLocale: z.base });
    assert.equal(r.etat, "repond");
    if (r.etat !== "repond") return;
    assert.deepEqual(r.notices.map((n) => [n.cle, n.annee, n.auteurs, n.edition]),
      [["REP1932", "1932", "Platon", null], ["REP2002", "2002", "Platon", null]]);
    assert.ok(r.notices.every((n) => n.libelle.includes("République")));
    const recherche = z.vues.find((u) => u.includes("/items/top"))!;
    assert.match(recherche, /qmode=titleCreatorYear/);
  });

  test("chercher n'écrit rien dans la base", async (ctx) => {
    const db = neuve(ctx);
    const z = await fauxZotero(ctx);
    await chercherNotices(db, "république", { bibliotheque: BIB, baseLocale: z.base });
    assert.equal(compter(db, "edition"), 0);
    assert.equal(compter(db, "zotero_item_cache"), 0);
  });

  test("une notice déjà rapatriée dit quelle édition la porte", async (ctx) => {
    const db = neuve(ctx);
    const z = await fauxZotero(ctx);
    const deja = rapatrier(db, BIB, "local", BIBLIOTHEQUE[0]);
    const r = await chercherNotices(db, "république", { bibliotheque: BIB, baseLocale: z.base });
    assert.equal(r.etat === "repond" && r.notices.find((n) => n.cle === "REP1932")?.edition, deja.edition);
  });
});

describe("quand Zotero ne répond pas", () => {
  test("fermé : une phrase, pas une erreur", async (ctx) => {
    const db = neuve(ctx);
    const r = await chercherNotices(db, "république", { bibliotheque: BIB, baseLocale: await portFerme() });
    assert.equal(r.etat, "muet");
    assert.match((r as { raison: string }).raison, /^Zotero ne répond pas — .*Zotero n'est pas lancé/);
  });

  test("API locale désactivée : on le dit, et on ne va pas sur le web", async (ctx) => {
    const db = neuve(ctx);
    const z = await fauxZotero(ctx, { refuser: true });
    const r = await chercherNotices(db, "république", { bibliotheque: BIB, baseLocale: z.base });
    assert.equal(r.etat, "muet");
    assert.match((r as { raison: string }).raison, /403/);
    assert.equal(z.vues.length, 1, "la sonde, et rien après");
  });
});

describe("la recherche et l'enregistrement, par la couture", () => {
  const get = (db: ReturnType<typeof ouvrir>, base: string, qs: string) => traiter(db,
    { methode: "GET", chemin: "/api/zotero/notices", parametres: new URLSearchParams(qs) },
    { zotero: { baseLocale: base, bibliotheque: BIB } });
  const citer = (db: ReturnType<typeof ouvrir>, base: string, corps: unknown) => traiter(db,
    { methode: "POST", chemin: "/api/citer", parametres: new URLSearchParams(), corps },
    { zotero: { baseLocale: base, bibliotheque: BIB } });

  test("la route répond 200 même Zotero fermé, et /api/saisie ne le sonde jamais", async (ctx) => {
    const db = neuve(ctx);
    const ferme = await portFerme();
    const r = await get(db, ferme, "q=république");
    assert.equal(r.statut, 200);
    assert.equal((r.corps as { etat: string }).etat, "muet");
    const z = await fauxZotero(ctx);
    await traiter(db, { methode: "GET", chemin: "/api/saisie", parametres: new URLSearchParams() },
      { zotero: { baseLocale: z.base, bibliotheque: BIB } });
    assert.deepEqual(z.vues, []);
  });

  test("la notice choisie entre avec la citation, et la traduction prend « le même livre »", async (ctx) => {
    const db = neuve(ctx);
    const z = await fauxZotero(ctx);
    const r = await citer(db, z.base, {
      texte: "Ἰδὲ γὰρ ἀνθρώπους", langue: "grc", zotero: "REP1932", "zotero-bibliotheque": BIB,
      traduction: { texte: "Représente-toi des hommes", langue: "fr", "meme-livre": true },
    });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    const editions = db.prepare("SELECT id, zotero_item_key FROM edition").all() as Array<{ id: string; zotero_item_key: string }>;
    assert.deepEqual(editions.map((e) => e.zotero_item_key), ["REP1932"]);
    const livres = db.prepare("SELECT DISTINCT edition_id FROM text_version").all() as Array<{ edition_id: string }>;
    assert.deepEqual(livres.map((l) => l.edition_id), [editions[0]!.id], "le texte et sa traduction dans le même livre");
  });

  test("l'aperçu rapatrie puis annule : rien ne reste", async (ctx) => {
    const db = neuve(ctx);
    const z = await fauxZotero(ctx);
    const r = await citer(db, z.base, { texte: "Ἰδὲ", langue: "grc", zotero: "REP2002", apercu: true });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    assert.equal(compter(db, "edition"), 0);
    assert.equal(compter(db, "zotero_item_cache"), 0);
  });

  test("Zotero fermé à l'enregistrement : un refus en phrase, et rien d'écrit", async (ctx) => {
    const db = neuve(ctx);
    const r = await citer(db, await portFerme(), { texte: "Ἰδὲ", langue: "grc", zotero: "ABSENTE1" });
    assert.equal(r.statut, 400);
    assert.match(String((r.corps as { erreur: string }).erreur), /n'a pas pu être rapatriée/);
    assert.equal(compter(db, "passage"), 0);
    assert.equal(compter(db, "edition"), 0);
  });

  test("un livre nommé à la main devient une édition sans notice", async (ctx) => {
    const db = neuve(ctx);
    const r = await citer(db, await portFerme(), { texte: "Un texte", langue: "fr", "livre-nomme": "Folio, 1993" });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    assert.deepEqual(db.prepare("SELECT label, zotero_item_key AS cle FROM edition").all().map((e) => ({ ...e })),
      [{ label: "Folio, 1993", cle: null }]);
  });

  test("deux livres à la fois sont refusés", async (ctx) => {
    const db = neuve(ctx);
    const r = await citer(db, await portFerme(), { texte: "Un texte", zotero: "REP1932", "livre-nomme": "Folio" });
    assert.equal(r.statut, 400);
    assert.match(String((r.corps as { erreur: string }).erreur), /un seul livre/);
  });
});
