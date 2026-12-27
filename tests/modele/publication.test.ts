// MOD-4 — éditeur, lieu et date d'un livre nommé à la main (migration 036).

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir, parVersion } from "../../noyau/modele/saisie.ts";
import { nommerEdition, auteurDuLivre } from "../../noyau/modele/editions.ts";
import {
  decrireLeLivre, noticeDuLivre, publicationDe, lignePublication, LivreDeZotero, LivreInconnu,
} from "../../noyau/modele/publication.ts";
import { sauvegarder, restaurer } from "../../noyau/modele/sauvegarde.ts";
import { monter } from "../../noyau/rendu/sortie.ts";
import { profil } from "../../noyau/rendu/profils.ts";

const STYLE = readFileSync(join(dirname(fileURLToPath(import.meta.url)),
  "..", "rendu", "reel", "le-lyonnais-ecrituresfr.csl"), "utf8");

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

describe("ce qu'on sait d'un livre nommé à la main", () => {
  test("un champ absent ne bouge pas, un champ vide s'efface", (ctx) => {
    const db = neuve(ctx);
    const e = nommerEdition(db, "Mille plateaux");
    assert.equal(decrireLeLivre(db, e, { lieu: "Paris", editeur: " Minuit ", date: "1980" }), true);
    assert.equal(lignePublication(publicationDe(db, e)), "Paris, Minuit, 1980");
    assert.equal(decrireLeLivre(db, e, { editeur: "Minuit" }), false);
    assert.equal(decrireLeLivre(db, e, { lieu: "" }), true);
    assert.equal(lignePublication(publicationDe(db, e)), "Minuit, 1980");
    assert.throws(() => decrireLeLivre(db, "rien", { lieu: "x" }), LivreInconnu);
  });

  test("un livre de Zotero ne se décrit pas ici (invariant 4)", (ctx) => {
    const db = neuve(ctx);
    db.prepare(`INSERT INTO edition (id, label, zotero_library_type, zotero_library_id, zotero_item_key)
                VALUES ('E', 'Swann (Gallimard, 1988)', 'users', '1', 'K')`).run();
    assert.throws(() => decrireLeLivre(db, "E", { lieu: "Paris" }), LivreDeZotero);
    assert.equal(noticeDuLivre(db, "E"), null);
  });

  test("un libellé seul n'est pas un titre : pas de notice", (ctx) => {
    const db = neuve(ctx);
    const e = nommerEdition(db, "Les Belles Lettres, 1932");
    assert.equal(noticeDuLivre(db, e), null);
    auteurDuLivre(db, e, [{ nom: "Platon" }]);
    assert.deepEqual(noticeDuLivre(db, e)!.author, [{ literal: "Platon" }]);
  });

  test("les dates : une année, un intervalle, un jour, ou ce qu'on a écrit", (ctx) => {
    const db = neuve(ctx);
    const e = nommerEdition(db, "Recherche");
    const date = (d: string) => { decrireLeLivre(db, e, { date: d }); return noticeDuLivre(db, e)!.issued; };
    assert.deepEqual(date("1949"), { "date-parts": [[1949]] });
    assert.deepEqual(date("1913-1927"), { "date-parts": [[1913], [1927]] });
    assert.deepEqual(date("2021-11-22"), { "date-parts": [[2021, 11, 22]] });
    assert.deepEqual(date("vers 1890"), { literal: "vers 1890" });
  });

  test("la note et la bibliographie suivent le style, traducteur compris", async (ctx) => {
    const db = neuve(ctx);
    const e = nommerEdition(db, "La Montagne magique");
    auteurDuLivre(db, e, [{ nom: "Thomas Mann", tri: "Mann, Thomas" }]);
    decrireLeLivre(db, e, { lieu: "Paris", editeur: "Fayard", date: "1931" });
    const v = saisir(db, { texte: "Un simple jeune homme", langue: "fr", edition: e, role: "translation",
      traducteur: "Maurice Betz", traducteurTri: "Betz, Maurice", locator: "7", typeLocator: "page" }).version;
    const r = await monter(db, [parVersion(db, v)!],
      { profil: profil("francais")!, styleXml: STYLE, champs: true, bibliographie: true });
    assert.deepEqual(r.avis, []);
    const note = r.rendus[0]!.reference.replace(/\u00a0|\u202f/g, " ");
    for (const mot of ["Mann Thomas", "La Montagne magique", "Paris", "Fayard", "1931", "Betz", "p. 7"])
      assert.ok(note.includes(mot), `${mot} manque dans : ${note}`);
    assert.equal(r.bibliographie!.entrees.length, 1);
    assert.match(r.bibliographie!.entrees[0]!, /Mann Thomas.*Fayard/);
    // Le champ Word porte la notice, et aucune URI de Zotero qui n'existerait pas.
    assert.match(r.rendus[0]!.paragraphe.champ!, /"uris":\[\].*"publisher":"Fayard"/);
  });

  test("la sauvegarde les emporte", (ctx) => {
    const db = neuve(ctx);
    const e = nommerEdition(db, "Swann");
    decrireLeLivre(db, e, { editeur: "Grasset", isbn: "2070724905" });
    const b = neuve(ctx);
    restaurer(b, JSON.parse(JSON.stringify(sauvegarder(db))));
    assert.deepEqual(publicationDe(b, e), publicationDe(db, e));
  });
});
