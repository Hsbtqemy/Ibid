// IMP-1 — macOS protège les notes d'Apple Books : un état à l'écran, l'appli à autoriser
// nommée, et un bouton vers le réglage. Le refus de macOS est imité : un essai lancé en
// administrateur lit tout, et aucun droit de fichier ne le lui refuserait.

import { test, describe, mock, type TestContext } from "node:test";
import assert from "node:assert/strict";
import fs, { mkdirSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { dossierTemporaire } from "../temporaire.ts";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { basesAppleBooks, AppleBooksProtege } from "../../noyau/import/apple-books.ts";
import { traiter, type Contexte } from "../../coques/web/api.ts";
import { quiLit } from "../../coques/web/acces.ts";
import { etatDAppleBooksProtege } from "../../coques/web/public/vue.js";

function protege(ctx: TestContext): string {
  const d = join(dossierTemporaire("ibid-protege-"), "Documents");
  mkdirSync(join(d, "AEAnnotation"), { recursive: true });
  const m = mock.method(fs, "readdirSync", () => {
    throw Object.assign(new Error("EPERM: operation not permitted, scandir"), { code: "EPERM" });
  });
  syncBuiltinESMExports();
  ctx.after(() => { m.mock.restore(); syncBuiltinESMExports(); });
  return d;
}

const poster = (ctx: TestContext, chemin: string, parametres: Record<string, string>, c: () => Contexte) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return traiter(db, { methode: "POST", chemin, parametres: new URLSearchParams(parametres), corps: new Uint8Array(0) }, c());
};

describe("Apple Books protégé par macOS", () => {
  test("le noyau le dit sans code d'erreur ni chemin de dossier", async (ctx) => {
    const d = protege(ctx);
    await assert.rejects(basesAppleBooks(d), (e: Error) => {
      assert.ok(e instanceof AppleBooksProtege);
      assert.match(e.message, /Accès complet au disque/);
      assert.doesNotMatch(e.message, /EPERM|AEAnnotation/);
      return true;
    });
  });

  test("l'écran reçoit un état, avec l'appli à autoriser", async (ctx) => {
    const r = await poster(ctx, "/api/recueillir", { source: "apple-books" }, 
      // Après la base : ses migrations se lisent aussi dans un dossier.
      () => ({ appleBooks: protege(ctx), appli: true }));
    assert.equal(r.statut, 200);
    assert.deepEqual(r.corps, { protege: { appli: "Ibid" } });
  });

  test("l'appli installée, un terminal connu, un inconnu", () => {
    assert.equal(quiLit(true, { TERM_PROGRAM: "Apple_Terminal" }), "Ibid");
    assert.equal(quiLit(false, { TERM_PROGRAM: "Apple_Terminal" }), "Terminal");
    assert.equal(quiLit(false, { TERM_PROGRAM: "autre" }), null);
    assert.equal(quiLit(false, {}), null);
    assert.match(etatDAppleBooksProtege({ appli: "Ibid" }).phrase, /active « Ibid ».*Quitte ensuite Ibid/);
    assert.match(etatDAppleBooksProtege({ appli: "Terminal" }).phrase, /active « Terminal ».*Quitte ensuite « Terminal »/);
    assert.match(etatDAppleBooksProtege({ appli: null }).phrase, /l'appli d'où Ibid est lancé/);
  });

  test("le bouton ouvre le réglage", async (ctx) => {
    let ouvert = 0;
    const r = await poster(ctx, "/api/apple-books/reglage", {}, () => ({ ouvrirReglage: async () => { ouvert++; } }));
    assert.equal(r.statut, 200);
    assert.equal(ouvert, 1);
  });
});
