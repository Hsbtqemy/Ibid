// IHM-1 — l'écran Chantiers : écarter un usage, ordonner un travail, exporter son document.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import {
  creerCollection, citer, contenu, ecarterUsage, ordonnerUsages, travaux, poserClaim, noterLaCopie, renommerCollection,
} from "../../noyau/modele/collections.ts";
import { parCollection } from "../../noyau/modele/travail.ts";
import { exporterLeTravail } from "../../noyau/rendu/exporter.ts";
import { profil } from "../../noyau/rendu/profils.ts";
import { traiter } from "../../coques/web/api.ts";

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

/** Un travail de trois usages, dans l'ordre A, B, C. */
function chapitre(db: ReturnType<typeof ouvrir>) {
  const c = creerCollection(db, "Chapitre II");
  const u = ["Premier texte", "Deuxième texte", "Troisième texte"].map((texte, i) => {
    const s = saisir(db, { texte, langue: "fr" });
    return citer(db, { passage: s.passage, collection: c.id, claim: `idée ${i + 1}` }).id;
  });
  return { c, u };
}

describe("écarter un usage", () => {
  test("il reste dans le travail, sort du document, et se reprend", (ctx) => {
    const db = neuve(ctx);
    const { c, u } = chapitre(db);
    const e = ecarterUsage(db, u[1]!);
    assert.ok(e.ecarteLe);
    assert.equal(e.claim, "idée 2", "le claim n'a pas bougé");
    assert.equal(contenu(db, c.id).length, 3);
    assert.deepEqual(parCollection(db, c.id).trouvees.map((t) => t.texte), ["Premier texte", "Troisième texte"]);
    assert.deepEqual(travaux(db), [{ id: c.id, libelle: "Chapitre II", parent: null, profondeur: 0, chemin: ["Chapitre II"], enJeu: 2, ecartes: 1 }]);
    assert.equal(ecarterUsage(db, u[1]!, false).ecarteLe, null);
    assert.equal(parCollection(db, c.id).trouvees.length, 3);
  });
});

describe("ordonner un travail", () => {
  test("l'ordre donné est celui du document, et un usage ajouté ensuite vient à la fin", (ctx) => {
    const db = neuve(ctx);
    const { c, u } = chapitre(db);
    ordonnerUsages(db, c.id, [u[2]!, u[0]!, u[1]!]);
    assert.deepEqual(parCollection(db, c.id).trouvees.map((t) => t.texte),
      ["Troisième texte", "Premier texte", "Deuxième texte"]);
    const s = saisir(db, { texte: "Quatrième texte", langue: "fr" });
    const d = citer(db, { passage: s.passage, collection: c.id }).id;
    assert.deepEqual(contenu(db, c.id).map((x) => x.id), [u[2], u[0], u[1], d]);
  });

  test("un ordre partiel ou répété est refusé, et rien ne bouge", (ctx) => {
    const db = neuve(ctx);
    const { c, u } = chapitre(db);
    assert.throws(() => ordonnerUsages(db, c.id, [u[1]!, u[0]!]), /exactement les 3/);
    assert.throws(() => ordonnerUsages(db, c.id, [u[1]!, u[1]!, u[0]!]), /exactement/);
    assert.deepEqual(contenu(db, c.id).map((x) => x.id), u);
  });
});

describe("le claim", () => {
  test("il se pose et se vide", (ctx) => {
    const db = neuve(ctx);
    const { u } = chapitre(db);
    assert.equal(poserClaim(db, u[0]!, "  Platon contre les poètes ").claim, "Platon contre les poètes");
    assert.equal(poserClaim(db, u[0]!, "").claim, null);
  });
});

describe("exporter le document d'un travail", () => {
  test("un docx, puis un LaTeX, des usages en jeu", async (ctx) => {
    const db = neuve(ctx);
    const { c, u } = chapitre(db);
    ecarterUsage(db, u[0]!);
    const e = await exporterLeTravail(db, c.id, { format: "docx", profil: profil("francais"), styleXml: null });
    assert.equal(e.nom, "Chapitre II.docx");
    assert.equal(String.fromCharCode(e.octets[0]!, e.octets[1]!), "PK", "un zip, donc un docx");
    assert.match(e.phrase, /^2 citation\(s\)/);
    const t = await exporterLeTravail(db, c.id, { format: "latex", profil: profil("francais"), styleXml: null });
    const tex = new TextDecoder().decode(t.octets);
    assert.match(tex, /Deuxième texte/);
    assert.doesNotMatch(tex, /Premier texte/, "l'usage écarté n'est pas dans le document");
  });

  test("un travail sans rien à rendre est refusé en phrase", async (ctx) => {
    const db = neuve(ctx);
    const c = creerCollection(db, "Vide");
    await assert.rejects(exporterLeTravail(db, c.id, { format: "docx", profil: profil("francais"), styleXml: null }),
      /ne cite rien qui se rende/);
  });
});

describe("l'écran Chantiers, par la couture", () => {
  const appel = (db: ReturnType<typeof ouvrir>, methode: string, chemin: string, corps?: unknown, qs = "") =>
    traiter(db, { methode, chemin, parametres: new URLSearchParams(qs), corps });

  test("la liste, un travail, ses gestes", async (ctx) => {
    const db = neuve(ctx);
    const { c, u } = chapitre(db);
    const liste = (await appel(db, "GET", "/api/travaux")).corps as { travaux: unknown[] };
    assert.equal(liste.travaux.length, 1);
    const t = (await appel(db, "GET", "/api/travail", undefined, `id=${c.id}`)).corps as { usages: Array<Record<string, unknown>> };
    assert.deepEqual(t.usages.map((x) => [x.claim, x.texte, x.ecarteLe]),
      [["idée 1", "Premier texte", null], ["idée 2", "Deuxième texte", null], ["idée 3", "Troisième texte", null]]);
    assert.equal((await appel(db, "POST", "/api/travail/ecarter", { usage: u[0], ecarter: true })).statut, 200);
    assert.equal((await appel(db, "POST", "/api/travail/ecarter", { usage: u[0], ecarter: "oui" })).statut, 400);
    assert.equal((await appel(db, "POST", "/api/travail/ordonner", { travail: c.id, ordre: [u[1], u[0]] })).statut, 400);
    assert.equal((await appel(db, "POST", "/api/travail/ordonner", { travail: c.id, ordre: [u[2], u[1], u[0]] })).statut, 200);
    const creer = await appel(db, "POST", "/api/travail/creer", { libelle: "Chapitre III" });
    assert.equal(creer.statut, 200);
    assert.equal((await appel(db, "POST", "/api/travail/creer", { libelle: "  " })).statut, 400);
  });

  test("l'export part en base64, et dit qu'un style manque quand on demande Ibid.", async (ctx) => {
    const db = neuve(ctx);
    const { c } = chapitre(db);
    const r = await appel(db, "POST", "/api/travail/exporter", { travail: c.id, format: "docx", suite: true });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    const corps = r.corps as { nom: string; base64: string; sansStyle: boolean; phrase: string };
    assert.equal(corps.nom, "Chapitre II.docx");
    assert.equal(Buffer.from(corps.base64, "base64").subarray(0, 2).toString(), "PK");
    assert.equal(corps.sansStyle, true);
    assert.equal((await appel(db, "POST", "/api/travail/exporter", { travail: c.id, format: "pdf" })).statut, 400);
  });
});

describe("la dernière copie d'un usage", () => {
  test("se note sans rien toucher d'autre, et passe la couture", async (ctx) => {
    const db = neuve(ctx);
    const { c, u } = chapitre(db);
    assert.equal(contenu(db, c.id)[0]!.copieeLe, null);
    const n = noterLaCopie(db, u[0]!);
    assert.ok(n.copieeLe);
    assert.equal(n.claim, "idée 1");
    assert.equal(n.ecarteLe, null);

    const r = await traiter(db, { methode: "POST", chemin: "/api/travail/copiee",
      parametres: new URLSearchParams(), corps: { usage: u[1]! } });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    const t = await traiter(db, { methode: "GET", chemin: "/api/travail", parametres: new URLSearchParams(`id=${c.id}`) });
    const usages = (t.corps as { usages: Array<{ id: string; copieeLe: string | null }> }).usages;
    assert.ok(usages.find((x) => x.id === u[1])!.copieeLe);
    assert.equal(usages.find((x) => x.id === u[2])!.copieeLe, null);

    for (const corps of [{ usage: "inconnu" }, { usage: u[0]!, quand: "hier" }])
      assert.equal((await traiter(db, { methode: "POST", chemin: "/api/travail/copiee",
        parametres: new URLSearchParams(), corps })).statut, 400);
  });
});

describe("renommer un travail", () => {
  test("la forme à trier suit le nom, sauf si elle avait été choisie", (ctx) => {
    const db = ouvrir(":memory:");
    migrer(db);
    ctx.after(() => db.close());
    const simple = creerCollection(db, "Chapitre II");
    assert.equal(renommerCollection(db, simple.id, "Chapitre deux").sortLabel, "Chapitre deux");
    const triee = creerCollection(db, "Chapitre III", { sortLabel: "chapitre 03" });
    const r = renommerCollection(db, triee.id, "Chapitre trois");
    assert.equal(r.label, "Chapitre trois");
    assert.equal(r.sortLabel, "chapitre 03", "un tri posé exprès reste");
    assert.throws(() => renommerCollection(db, triee.id, "Chapitre deux"), /déjà le nom/);
    assert.equal(renommerCollection(db, triee.id, "Chapitre trois").label, "Chapitre trois", "le même nom n'est pas un conflit");
  });
});
