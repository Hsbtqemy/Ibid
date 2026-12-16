import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { habiller } from "../../../coques/zotero/base.ts";
import { LecteurInterne, compteZotero, bibliothequeVisee } from "../../../coques/zotero/lecteur-interne.ts";
import { resumer } from "../../../coques/zotero/resume.ts";
import { migrer, lireMigrations } from "../../../noyau/modele/migrer.ts";
import { importer } from "../../../noyau/zotero/importer.ts";
import { citationsDeLaNotice } from "../../../noyau/zotero/notice.ts";
import { connexionMoz, fauxZotero, BIBLIOTHEQUE } from "./faux.ts";

const COMPTE = "2979700";

/** Le chemin complet du greffon, sans le greffon : le noyau sur mozStorage, lisant un
 *  Zotero par l'intérieur. */
function monter(items = BIBLIOTHEQUE) {
  const db = habiller(connexionMoz(":memory:"));
  db.exec("PRAGMA foreign_keys = ON");
  migrer(db, lireMigrations());
  const z = fauxZotero(items);
  return { db, z, lecteur: new LecteurInterne(z, COMPTE) };
}

describe("lire Zotero de l'intérieur", () => {
  test("l'annonce compte ce que compte l'import par l'API, sans rien écrire", async () => {
    const { db, lecteur } = monter();
    try {
      const r = await importer(db, lecteur, COMPTE);
      // Les mêmes nombres que `tests/zotero/importer.test.ts`, sur les mêmes items :
      // l'import ne doit pas savoir par où il lit.
      assert.equal(r.annotations, 4);
      assert.equal(r.citations.total, 3);
      assert.equal(r.commentaires, 1);
      assert.equal(r.orphelines, 1);
      assert.equal(r.sources, 1);
      assert.equal(r.ecrit, false);
      assert.equal(db.prepare("SELECT count(*) AS n FROM text_version").get()!.n, 0);
      assert.match(resumer(r), /4 annotations lues[\s\S]*3 deviendraient des citations[\s\S]*Rien n'a encore été écrit/);
    } finally { db.close(); }
  });

  test("l'écriture fait entrer les citations, la notice et sa forme CSL", async () => {
    const { db, lecteur } = monter();
    try {
      const r = await importer(db, lecteur, COMPTE, { ecrire: true });
      assert.equal(r.citations.creees, 3);
      assert.equal(r.csl, 1, "la forme CSL de la notice est en cache");
      assert.match(resumer(r), /^3 citations sont entrées dans Ibid/);

      const cache = db.prepare("SELECT csljson FROM zotero_item_cache WHERE zotero_item_key = 'LIVRE'").get()!;
      const csl = JSON.parse(String(cache.csljson));
      assert.equal(csl.id, `http://zotero.org/users/${COMPTE}/items/LIVRE`,
        "l'id est l'URI de l'item, comme l'API le pose — pas le numéro de ligne de Zotero");
      assert.equal(csl.title, "La République");

      const etat = db.prepare("SELECT source, zotero_library_version AS v, integral_at FROM zotero_sync_state").all();
      assert.equal(etat.length, 1);
      assert.equal(etat[0]!.source, "interne", "le compteur va dans sa propre partition");
      assert.ok(etat[0]!.integral_at, "une lecture interne est toujours intégrale");

      const cs = citationsDeLaNotice(db, COMPTE, "LIVRE");
      assert.deepEqual(cs.map((c) => [c.texte, c.page]),
        [["Μετὰ ταῦτα δή, εἶπον", "273"], ["ἀπείκασον", "274"]], "dans l'ordre du livre");
      assert.equal(cs[1]!.commentaire, "à rapprocher du livre VI");
      assert.equal(cs[0]!.langue, "grc", "la langue de l'ouvrage");
      assert.equal(cs[0]!.corrigee, false);
      assert.deepEqual(citationsDeLaNotice(db, COMPTE, "INCONNU"), []);
      assert.deepEqual(citationsDeLaNotice(db, "autre", "LIVRE"), [], "la portée est la bibliothèque");

      const encore = await importer(db, lecteur, COMPTE, { ecrire: true });
      assert.equal(encore.citations.creees, 0, "idempotent");
      assert.equal(encore.citations.majes, 3);
    } finally { db.close(); }
  });

  test("un document mis à la corbeille compte pour disparu, et ses citations restent", async () => {
    const { db, lecteur } = monter();
    try {
      await importer(db, lecteur, COMPTE, { ecrire: true });
      const sans = BIBLIOTHEQUE.filter((i) => !["LIVRE", "PDF", "A1", "A2", "A3"].includes(i.key));
      const r = await importer(db, new LecteurInterne(fauxZotero(sans), COMPTE), COMPTE, { ecrire: true });
      assert.equal(r.disparues.length, 1);
      assert.equal(r.disparues[0]!.cle, "LIVRE");
      assert.match(resumer(r), /1 document n'est plus dans la bibliothèque : marqué disparu\. Rien n'est supprimé : 2 citations restent/);
      assert.equal(citationsDeLaNotice(db, COMPTE, "LIVRE").length, 2, "invariant 5 : rien ne part en cascade");
    } finally { db.close(); }
  });

  test("un Zotero relié à aucun compte n'a pas de nom de bibliothèque", () => {
    assert.equal(compteZotero(fauxZotero([], false)), null);
    assert.equal(compteZotero(fauxZotero([], 2979700)), "2979700");
  });
});

describe("lire un groupe de l'intérieur", () => {
  const GROUPE = { libraryID: 5, id: 4321, nom: "Séminaire Platon", items: BIBLIOTHEQUE };

  test("la bibliothèque sélectionnée désigne le groupe ; le reste, la sienne", () => {
    const z = fauxZotero(BIBLIOTHEQUE, 2979700, GROUPE);
    assert.deepEqual(bibliothequeVisee(z, COMPTE, 5),
      { libraryID: 5, type: "groups", id: "4321", nom: "Séminaire Platon" });
    for (const rien of [undefined, null, 1, 99])
      assert.deepEqual(bibliothequeVisee(z, COMPTE, rien),
        { libraryID: 1, type: "users", id: COMPTE, nom: null }, `sélection ${rien}`);
  });

  test("les citations d'un groupe se rangent sous groups/<id>, sans toucher celles du compte", async () => {
    const db = habiller(connexionMoz(":memory:"));
    db.exec("PRAGMA foreign_keys = ON");
    migrer(db, lireMigrations());
    try {
      const z = fauxZotero(BIBLIOTHEQUE, 2979700, GROUPE);
      await importer(db, new LecteurInterne(z, COMPTE), COMPTE, { ecrire: true });
      const visee = bibliothequeVisee(z, COMPTE, 5);
      const r = await importer(db, new LecteurInterne(z, COMPTE, visee), "groups/4321", { ecrire: true });
      assert.equal(r.citations.creees, 3, "les mêmes clés, mais un autre exemplaire");
      assert.equal(citationsDeLaNotice(db, "4321", "LIVRE", "groups").length, 2);
      assert.equal(citationsDeLaNotice(db, COMPTE, "LIVRE").length, 2);
      // Le CSL du groupe porte l'URI du groupe : la relecture d'un document la reconnaîtra.
      const csl = db.prepare(`SELECT csljson FROM zotero_item_cache
                               WHERE zotero_library_type = 'groups' AND zotero_item_key = 'LIVRE'`).get()!;
      assert.match(String(csl.csljson), /zotero\.org\/groups\/4321\/items\/LIVRE/);
      assert.match(resumer(r, [], "Séminaire Platon"), /^Groupe « Séminaire Platon »/);
      const annonce = await importer(db, new LecteurInterne(z, COMPTE, visee), "groups/4321");
      assert.match(resumer(annonce, [], "Séminaire Platon"), /annotations lues dans ce groupe/);
    } finally { db.close(); }
  });
});
