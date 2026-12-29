// IHM-1 — l'écran Importer relit les annotations de Zotero (écran 2, et l'état « Zotero
// ne répond pas » de l'écran 8). La même lecture que `npm run importer`, éprouvée ici à
// travers la couture : annoncer n'écrit rien, écrire écrit, et Zotero fermé se dit.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { traiter, type Contexte } from "../../coques/web/api.ts";

const item = (data: Record<string, unknown>) => ({ key: data.key, version: 1, data });
const BIBLIOTHEQUE = [
  item({ key: "LIVRE", itemType: "book", title: "La République", publisher: "Les Belles Lettres", date: "1932" }),
  item({ key: "PDF", itemType: "attachment", contentType: "application/pdf", parentItem: "LIVRE" }),
  item({ key: "A1", itemType: "annotation", parentItem: "PDF", annotationType: "highlight",
         annotationText: "Μετὰ ταῦτα δή, εἶπον", annotationPageLabel: "273" }),
];

async function zotero(ctx: TestContext): Promise<string> {
  const s = createServer((req, res) => {
    const url = new URL(req.url!, "http://x");
    const seul = url.pathname.match(/\/items\/([A-Z0-9]+)$/);
    res.writeHead(200, { "Content-Type": "application/json", "Last-Modified-Version": "7" });
    if (seul) { res.end(JSON.stringify(BIBLIOTHEQUE.find((i) => i.key === seul[1]))); return; }
    const debut = Number(url.searchParams.get("start"));
    res.end(JSON.stringify(BIBLIOTHEQUE.slice(debut, debut + 100)));
  });
  await new Promise<void>((ok) => s.listen(0, "127.0.0.1", ok));
  ctx.after(() => new Promise<void>((r) => { s.closeAllConnections(); s.close(() => r()); }));
  return `http://127.0.0.1:${(s.address() as { port: number }).port}/api`;
}

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const poster = (db: ReturnType<typeof ouvrir>, corps: unknown, c: Contexte) =>
  traiter(db, { methode: "POST", chemin: "/api/zotero/importer", parametres: new URLSearchParams(), corps }, c);

describe("relire Zotero depuis l'écran Importer", () => {
  test("annoncer n'écrit rien, écrire écrit, et la carte date la lecture", async (ctx) => {
    const db = neuve(ctx);
    const c: Contexte = { zotero: { baseLocale: await zotero(ctx), bibliotheque: "1" } };
    const vu = await poster(db, {}, c);
    assert.equal(vu.statut, 200, JSON.stringify(vu.corps));
    const r = vu.corps as { rapport: { citations: { total: number }; ecrit: boolean }; source: string };
    assert.equal(r.rapport.citations.total, 1);
    assert.equal(r.rapport.ecrit, false);
    assert.equal(r.source, "local");
    assert.equal(Number((db.prepare("SELECT count(*) AS n FROM text_version").get() as { n: number }).n), 0);

    const fait = (await poster(db, { ecrire: true }, c)).corps as { rapport: { ecrit: boolean } };
    assert.equal(fait.rapport.ecrit, true);
    assert.equal(Number((db.prepare("SELECT count(*) AS n FROM text_version").get() as { n: number }).n), 1);

    const etat = (await traiter(db, { methode: "GET", chemin: "/api/importer", parametres: new URLSearchParams() })).corps as
      { zotero: { bibliotheque: string; derniere: string | null } };
    assert.equal(etat.zotero.bibliotheque, "1");
    assert.ok(etat.zotero.derniere, "la lecture écrite est datée");
  });

  test("Zotero fermé se dit en toutes lettres, avec la dernière lecture, et rien n'est écrit", async (ctx) => {
    const db = neuve(ctx);
    // Un port fermé : rien n'y écoute.
    const s = createServer();
    await new Promise<void>((ok) => s.listen(0, "127.0.0.1", ok));
    const port = (s.address() as { port: number }).port;
    await new Promise<void>((r) => s.close(() => r()));
    const ancienne = process.env.IBID_ZOTERO_KEY;
    delete process.env.IBID_ZOTERO_KEY;
    ctx.after(() => { if (ancienne !== undefined) process.env.IBID_ZOTERO_KEY = ancienne; });
    const r = await poster(db, {}, { zotero: { baseLocale: `http://127.0.0.1:${port}/api`, bibliotheque: "1" } });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    const c = r.corps as { injoignable: { constat: string; derniere: string | null } };
    assert.match(c.injoignable.constat, /Zotero n'est pas lancé/);
    assert.equal(c.injoignable.derniere, null);
  });

  test("ce que la route refuse, elle le nomme", async (ctx) => {
    const db = neuve(ctx);
    const ancienne = process.env.IBID_ZOTERO_BIBLIOTHEQUE;
    delete process.env.IBID_ZOTERO_BIBLIOTHEQUE;
    ctx.after(() => { if (ancienne !== undefined) process.env.IBID_ZOTERO_BIBLIOTHEQUE = ancienne; });
    const sans = await poster(db, {}, {});
    assert.equal(sans.statut, 400);
    assert.match((sans.corps as { erreur: string }).erreur, /écran Réglages/);
    const c: Contexte = { zotero: { bibliotheque: "1" } };
    assert.match(((await poster(db, { ecrire: "oui" }, c)).corps as { erreur: string }).erreur, /oui ou par non/);
    assert.match(((await poster(db, { rapide: true }, c)).corps as { erreur: string }).erreur, /champ inconnu : rapide/);
  });
});
