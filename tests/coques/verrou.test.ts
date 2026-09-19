import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { writeFileSync, existsSync, readFileSync } from "node:fs";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { demarrer } from "../../coques/web/service.ts";
import { verrouiller, occupant, DejaOuverte } from "../../coques/web/verrou.ts";
import { dossierTemporaire } from "../temporaire.ts";

const dossier = dossierTemporaire("sitacion-verrou-");
let n = 0;
const uneBase = () => join(dossier, `base-${n++}.db`);

const servir = async (ctx: TestContext, base: string) => {
  const db = ouvrir(base);
  migrer(db);
  const service = await demarrer(db, { base });
  ctx.after(async () => { await service.arreter(); db.close(); });
  return service;
};

describe("un seul écrivain", () => {
  test("une seconde instance sur la même base est refusée, et elle dit où est l'autre", async (ctx) => {
    const base = uneBase();
    const premier = await servir(ctx, base);

    const db = ouvrir(base);
    ctx.after(() => db.close());
    // SQLite sait très bien gérer deux écrivains — c'est le piège. Nos invariants, eux,
    // vivent dans le noyau et pas dans le fichier : deux services écriraient des lignes
    // valides au regard du schéma et fausses au regard du domaine.
    let e: unknown;
    try { await demarrer(db, { base }); } catch (x) { e = x; }
    assert.ok(e instanceof DejaOuverte, "le second service est refusé");
    assert.equal(e.occupant.pid, process.pid);
    assert.equal(e.occupant.port, premier.port);
    // Le refus est actionnable : « c'est déjà ouvert, va voir là » vaut mieux que
    // « c'est déjà ouvert ».
    assert.match(e.message, new RegExp(String(premier.port)));
  });

  test("le port ne suffirait pas comme verrou", async (ctx) => {
    const base = uneBase();
    const premier = await servir(ctx, base);
    const db = ouvrir(base);
    ctx.after(() => db.close());
    // Le cas que le port laisse passer, et qui est celui qu'on fait vraiment : relancer
    // la commande en ayant oublié la première fenêtre. Un autre port, la même base.
    let e: unknown;
    try { await demarrer(db, { base, port: 0 }); } catch (x) { e = x; }
    assert.ok(e instanceof DejaOuverte);
    assert.equal(e.occupant.port, premier.port, "c'est bien l'autre service qu'on nomme");
  });

  test("le verrou se rend à l'arrêt", async (ctx) => {
    const base = uneBase();
    const db = ouvrir(base);
    migrer(db);
    const premier = await demarrer(db, { base });
    assert.ok(existsSync(`${base}.verrou`));
    await premier.arreter();
    assert.equal(existsSync(`${base}.verrou`), false);

    // Et la base se rouvre sans manœuvre : un verrou qui survit à son service
    // demanderait d'effacer un fichier à la main, ce que personne ne devine.
    const second = await demarrer(db, { base });
    ctx.after(async () => { await second.arreter(); db.close(); });
    assert.ok(second.port > 0);
  });

  test("un verrou abandonné par un processus mort se reprend", (ctx) => {
    const base = uneBase();
    // Un pid qui n'existe pas : une coupure de courant, un processus tué. Sans cette
    // reprise, la base resterait inouvrable jusqu'à ce que quelqu'un comprenne qu'il
    // faut effacer un fichier.
    writeFileSync(`${base}.verrou`, JSON.stringify({ pid: 2 ** 30, port: 4124, depuis: "" }));
    assert.equal(occupant(base), null, "personne ne le tient vraiment");
    const rendre = verrouiller(base, 9999);
    ctx.after(rendre);
    assert.equal(JSON.parse(readFileSync(`${base}.verrou`, "utf8")).pid, process.pid);
  });

  test("un verrou illisible ne tient personne", (ctx) => {
    const base = uneBase();
    // Tronqué par une coupure au milieu de l'écriture. Un verrou qu'on ne comprend pas
    // ne doit pas condamner la base.
    writeFileSync(`${base}.verrou`, '{"pid": 12');
    const rendre = verrouiller(base, 9999);
    ctx.after(rendre);
    assert.equal(occupant(base)?.pid, process.pid);
  });

  test("une base en mémoire n'a pas de verrou", () => {
    // Sans quoi deux essais qui tournent côte à côte se refuseraient l'un l'autre.
    const rendre = verrouiller(":memory:", 1);
    assert.equal(occupant(":memory:"), null);
    rendre();
    assert.equal(typeof verrouiller("", 1), "function");
  });
});
