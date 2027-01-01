// IHM-1 / IHM-3 — les gestes ajoutés pour qu'Ibid se passe de terminal, par la couture.

import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { traiter, type Contexte } from "../../coques/web/api.ts";
import { messageSansTerminal, sansTerminal } from "../../coques/web/gestes.ts";
import * as v from "../../coques/web/public/vue.js";

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  const appel = async (chemin: string, corps?: unknown, params = "", c: Contexte = {}) => {
    const r = await traiter(db, { methode: corps === undefined ? "GET" : "POST", chemin,
      parametres: new URLSearchParams(params), ...(corps === undefined ? {} : { corps }) }, c);
    return { statut: r.statut, corps: r.corps as Record<string, any> };
  };
  return { db, appel };
};

test("d'une citation saisie à une carte notée, sans quitter l'écran", async (ctx) => {
  const { appel } = neuve(ctx);
  const { corps: cit } = await appel("/api/citer", { texte: "la caverne est une image", langue: "fr", "livre-nomme": "Platon 2002" });
  const { corps: ex } = await appel("/api/memo/exercices", undefined, `version=${cit.version}`);
  assert.deepEqual(ex.exercices.map((e: { cle: string }) => e.cle), ["cloze", "quote_to_source", "source_to_quote"]);
  assert.ok(ex.mots.length >= 4 && ex.proposes.length >= 1);
  assert.equal(v.exercicePropose(ex.exercices), "quote_to_source");
  const fait = await appel("/api/memo/apprendre", { version: cit.version, exercices: ["quote_to_source", "cloze"], trous: ex.proposes });
  assert.deepEqual(fait, { statut: 200, corps: { creees: 2, deja: 0, refaites: 0, total: 2 } });
  const apres = await appel("/api/memo/exercices", undefined, `version=${cit.version}`);
  assert.equal(v.exercicePropose(apres.corps.exercices), null, "rien n'est coché d'avance quand une carte existe");
  const { corps: c } = await appel("/api/memo/carte");
  assert.equal((await appel("/api/memo/repondre", { carte: c.carte.id, note: 3 })).statut, 200);
  const cote = await appel("/api/memo/cote", { carte: c.carte.id, oui: true });
  assert.equal(cote.corps.changee, true);
});

test("une demande de cartes mal formée se refuse en phrase", async (ctx) => {
  const { appel } = neuve(ctx);
  const { corps: cit } = await appel("/api/citer", { texte: "un texte", langue: "fr" });
  for (const corps of [{ version: cit.version, exercices: [] }, { version: cit.version, exercices: ["cloze"], trous: [null] },
                       { version: "01PASUNE", exercices: ["cloze"] }, { version: cit.version, exercices: ["cloze"], trous: [{ debut: 0, fin: 999 }] }])
    assert.equal((await appel("/api/memo/apprendre", corps)).statut, 400, JSON.stringify(corps));
  assert.equal((await appel("/api/memo/cote", { carte: "01PASUNE", oui: false })).statut, 400);
  assert.equal((await appel("/api/lot/apprendre", { versions: [cit.version], modes: ["cloze"] })).statut, 400);
  assert.equal((await appel("/api/lot/apprendre", { versions: [cit.version], modes: ["n'existe pas"] })).statut, 400);
});

test("la saisie rapide reprend le livre et la langue de la dernière saisie à la main", async (ctx) => {
  const { db, appel } = neuve(ctx);
  assert.deepEqual((await appel("/api/saisie/derniere")).corps, { langue: "fr", livre: null });
  await appel("/api/citer", { texte: "arma virumque cano", langue: "la", "livre-nomme": "Virgile 1981" });
  const importee = await appel("/api/citer", { texte: "importée après", langue: "de", "livre-nomme": "Autre" });
  db.prepare("UPDATE text_version SET origin = 'file_import', origin_key = 'k' WHERE id = ?").run(importee.corps.version);
  const { corps } = await appel("/api/saisie/derniere");
  assert.equal(corps.langue, "la");
  assert.equal(corps.livre.libelle, "Virgile 1981");
});

test("un conseil du noyau devient un geste, et le texte d'une citation n'est jamais touché", () => {
  assert.equal(messageSansTerminal("Non relue.\nLa relire : npm run corriger -- --version X --texte \"…\"\nL'accepter : npm run corriger -- --relu"),
    "Non relue.\nLa relire : « Modifier… », sur la fiche de la citation");
  assert.equal(messageSansTerminal("aucune édition.\n  Les lister : npm run editions\n  Les rapatrier de Zotero : npm run importer"),
    "aucune édition.\n  Les rapatrier de Zotero : « + Ajouter », « Importer »");
  assert.equal(messageSansTerminal("aucun style « x ». Les lister : npm run styles -- --liste"), "aucun style « x ».");
  assert.deepEqual(sansTerminal({ texte: "npm run importer", avis: [{ message: "a\nb : npm run styles" }] }),
    { texte: "npm run importer", avis: [{ message: "a" }] });
  // L'export d'un chantier rend ses avis en phrases nues.
  assert.deepEqual(sansTerminal({ avis: ["La rapatrier : npm run importer -- --ecrire"] }),
    { avis: ["La rapatrier : « + Ajouter », « Importer »"] });
});

test("dans l'appli, l'océrisation absente ne conseille pas une commande", async (ctx) => {
  const { appel } = neuve(ctx);
  assert.match((await appel("/api/ocr")).corps.sansMoteur, /npm run coque/);
  assert.doesNotMatch((await appel("/api/ocr", undefined, "", { appli: true })).corps.sansMoteur, /npm run/);
});

test("les phrases des cartes s'accordent", () => {
  assert.equal(v.boutonApprendre(1), "Créer 1 carte");
  assert.equal(v.phraseDesCartesCreees({ creees: 2, deja: 1, refaites: 0 }), "2 cartes créées, à réviser dès maintenant ; 1 carte existait déjà.");
  assert.equal(v.phraseDuLotDeCartes({ aPoser: 3, deja: 0, horsSujet: 1, ecrit: false }), "3 cartes à créer ; 1 citation sans rien à demander.");
  assert.doesNotMatch(v.etatDeFinDeSeance(null).phrase, /npm/);
});
