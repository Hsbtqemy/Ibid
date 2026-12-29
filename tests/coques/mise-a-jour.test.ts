// IHM-3 — la couture entre le bandeau et l'appli, sans l'appli.

import test from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { traiter, type Contexte } from "../../coques/web/api.ts";

const base = (t: test.TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  t.after(() => db.close());
  return db;
};
const requete = (corps?: unknown) => ({
  methode: corps === undefined ? "GET" : "POST", chemin: "/api/mise-a-jour", parametres: new URLSearchParams(), corps });

test("dans un navigateur, rien à annoncer et rien à faire", async (t) => {
  const db = base(t);
  assert.deepEqual(await traiter(db, requete(), {}), { statut: 200, corps: { etat: null } });
  assert.equal((await traiter(db, requete({ geste: "installer" }), {})).statut, 400);
});

test("dans l'appli, l'état se lit et seuls les gestes connus passent", async (t) => {
  const db = base(t);
  const faits: string[] = [];
  const miseAJour: Contexte["miseAJour"] = {
    etat: () => ({ etape: "proposee", numero: "1.2.0", actuelle: "1.1.0", taille: 1 }), faire: (g) => { faits.push(g); } };
  const lu = await traiter(db, requete(), { miseAJour });
  assert.equal((lu.corps as { etat: { numero: string } }).etat.numero, "1.2.0");
  assert.equal((await traiter(db, requete({ geste: "plus-tard" }), { miseAJour })).statut, 200);
  assert.equal((await traiter(db, requete({ geste: "effacer" }), { miseAJour })).statut, 400);
  assert.deepEqual(faits, ["plus-tard"]);
});
