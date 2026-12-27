// CON-1 — les travaux s'emboîtent : une thèse porte ses chapitres (migration 035).

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { ouvrir, migrer, lireMigrations } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import {
  creerCollection, citer, collection, parLibelle, designerCollection, deplacerCollection,
  supprimerCollection, sousTravaux, ordonnerSousTravaux, arbreDesTravaux, travaux, renommerCollection,
  cheminDuTravail, Ambigu, CycleRefuse, TravailPorteur, DejaPris,
} from "../../noyau/modele/collections.ts";
import { parCollection } from "../../noyau/modele/travail.ts";
import { traiter } from "../../coques/web/api.ts";
import { ciblesDuDeplacement, caseDesSousTravaux } from "../../coques/web/public/vue.js";

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

describe("une thèse et ses chapitres", () => {
  test("deux thèses ont chacune leur « Chapitre I », et le nom nu refuse en donnant les chemins", (ctx) => {
    const db = neuve(ctx);
    const a = creerCollection(db, "Thèse");
    const b = creerCollection(db, "Article");
    const ia = creerCollection(db, "Chapitre I", { parent: a.id });
    const ib = creerCollection(db, "Chapitre I", { parent: b.id });
    assert.notEqual(ia.id, ib.id);
    assert.equal(parLibelle(db, "Thèse › Chapitre I")!.id, ia.id);
    assert.equal(parLibelle(db, "Article > Chapitre I")!.id, ib.id);
    assert.throws(() => parLibelle(db, "Chapitre I"), (e: Error) =>
      e instanceof Ambigu && e.message.includes("Article › Chapitre I") && e.message.includes("Thèse › Chapitre I"));
    assert.throws(() => designerCollection(db, "Chapitre I"), Ambigu);
    assert.equal(designerCollection(db, "Thèse › Chapitre I").id, ia.id);
  });

  test("le même nom deux fois sous le même parent, ou deux fois à la racine, est refusé", (ctx) => {
    const db = neuve(ctx);
    const t = creerCollection(db, "Thèse");
    const i = creerCollection(db, "Chapitre I", { parent: t.id });
    // Créer rend celui qui existe, comme avant.
    assert.equal(creerCollection(db, "Chapitre I", { parent: t.id }).id, i.id);
    assert.throws(() => db.prepare("INSERT INTO collection (id, label, sort_label) VALUES ('x', 'Thèse', 'Thèse')").run());
    const ii = creerCollection(db, "Chapitre II", { parent: t.id });
    assert.throws(() => renommerCollection(db, ii.id, "Chapitre I"), DejaPris);
  });

  test("un nom tapé sans parent vise le travail qui le porte, où qu'il soit", (ctx) => {
    const db = neuve(ctx);
    const t = creerCollection(db, "Thèse");
    const ii = creerCollection(db, "Chapitre II", { parent: t.id });
    assert.equal(creerCollection(db, "Chapitre II").id, ii.id);
    // Un chemin crée ce qui manque, étage par étage.
    const iii = creerCollection(db, "Thèse › Chapitre III");
    assert.equal(iii.parent, t.id);
    const neuf = creerCollection(db, "Livre › Partie 1");
    assert.deepEqual(cheminDuTravail(db, neuf.id), ["Livre", "Partie 1"]);
  });

  test("l'arbre se lit thèse puis chapitres ; le rang l'emporte sur l'alphabet", (ctx) => {
    const db = neuve(ctx);
    const t = creerCollection(db, "Thèse");
    const v = creerCollection(db, "Chapitre V", { parent: t.id });
    const ix = creerCollection(db, "Chapitre IX", { parent: t.id });
    creerCollection(db, "Article");
    assert.deepEqual(arbreDesTravaux(db).map((c) => c.chemin.join(" › ")),
      ["Article", "Thèse", "Thèse › Chapitre IX", "Thèse › Chapitre V"]);
    ordonnerSousTravaux(db, t.id, [v.id, ix.id]);
    assert.deepEqual(sousTravaux(db, t.id).map((c) => c.label), ["Chapitre V", "Chapitre IX"]);
    assert.deepEqual(travaux(db).map((c) => [c.libelle, c.profondeur]),
      [["Article", 0], ["Thèse", 0], ["Chapitre V", 1], ["Chapitre IX", 1]]);
    assert.throws(() => ordonnerSousTravaux(db, t.id, [v.id]));
  });

  test("déplacer : sous un autre, à la racine, jamais dans sa propre branche", (ctx) => {
    const db = neuve(ctx);
    const t = creerCollection(db, "Thèse");
    const i = creerCollection(db, "Chapitre I", { parent: t.id });
    const s = creerCollection(db, "Section 1", { parent: i.id });
    assert.throws(() => deplacerCollection(db, t.id, s.id), CycleRefuse);
    assert.throws(() => deplacerCollection(db, t.id, t.id), CycleRefuse);
    assert.equal(deplacerCollection(db, s.id, null).parent, null);
    creerCollection(db, "Chapitre I", { parent: null });
    assert.throws(() => deplacerCollection(db, i.id, null), DejaPris);
  });

  test("une thèse qui porte des chapitres ne se supprime pas d'un geste ; ses usages restent", (ctx) => {
    const db = neuve(ctx);
    const t = creerCollection(db, "Thèse");
    const i = creerCollection(db, "Chapitre I", { parent: t.id });
    const p = saisir(db, { texte: "Texte cité", langue: "fr" }).passage;
    const u = citer(db, { passage: p, collection: i.id });
    assert.throws(() => supprimerCollection(db, t.id), TravailPorteur);
    assert.equal(supprimerCollection(db, i.id), 1);
    assert.equal(supprimerCollection(db, t.id), 0);
    assert.equal((db.prepare("SELECT collection_id AS c FROM passage_use WHERE id = ?").get(u.id) as { c: unknown }).c, null);
  });

  test("le document de la thèse : ses usages, puis ceux de chaque chapitre dans l'ordre", (ctx) => {
    const db = neuve(ctx);
    const t = creerCollection(db, "Thèse");
    const ii = creerCollection(db, "Chapitre II", { parent: t.id });
    const i = creerCollection(db, "Chapitre I", { parent: t.id });
    const ranger = (texte: string, c: string) =>
      citer(db, { passage: saisir(db, { texte, langue: "fr" }).passage, collection: c });
    ranger("dans la thèse", t.id);
    ranger("dans le deux", ii.id);
    ranger("dans le un", i.id);
    const textes = (o?: { sousTravaux?: boolean }) => parCollection(db, t.id, o).trouvees.map((x) => x.texte);
    assert.deepEqual(textes(), ["dans la thèse"]);
    assert.deepEqual(textes({ sousTravaux: true }), ["dans la thèse", "dans le un", "dans le deux"]);
    ordonnerSousTravaux(db, t.id, [ii.id, i.id]);
    assert.deepEqual(textes({ sousTravaux: true }), ["dans la thèse", "dans le deux", "dans le un"]);
  });
});

describe("depuis l'écran", () => {
  const appel = (db: ReturnType<typeof ouvrir>, methode: string, chemin: string, corps?: unknown, qs = "") =>
    traiter(db, { methode, chemin, parametres: new URLSearchParams(qs), corps });

  test("créer sous, lire la place, ordonner, déplacer, exporter la thèse entière", async (ctx) => {
    const db = neuve(ctx);
    const t = (await appel(db, "POST", "/api/travail/creer", { libelle: "Thèse" })).corps as { id: string };
    const i = (await appel(db, "POST", "/api/travail/creer", { libelle: "Chapitre I", parent: t.id })).corps as { id: string; parent: string };
    assert.equal(i.parent, t.id);
    // Sans parent, l'écran crée à la racine : un homonyme d'un chapitre ne rend pas le chapitre.
    const racine = (await appel(db, "POST", "/api/travail/creer", { libelle: "Chapitre I" })).corps as { id: string; parent: null };
    assert.notEqual(racine.id, i.id);
    assert.equal(racine.parent, null);
    const ii = (await appel(db, "POST", "/api/travail/creer", { libelle: "Chapitre II", parent: t.id })).corps as { id: string };
    citer(db, { passage: saisir(db, { texte: "Dans le chapitre", langue: "fr" }).passage, collection: ii.id });

    const lu = (await appel(db, "GET", "/api/travail", undefined, `id=${ii.id}`)).corps as { chemin: string[]; parent: string };
    assert.deepEqual(lu.chemin, ["Thèse", "Chapitre II"]);
    const these = (await appel(db, "GET", "/api/travail", undefined, `id=${t.id}`)).corps as
      { sousTravaux: Array<{ id: string; libelle: string; enJeu: number }> };
    assert.deepEqual(these.sousTravaux.map((x) => [x.libelle, x.enJeu]), [["Chapitre I", 0], ["Chapitre II", 1]]);

    await appel(db, "POST", "/api/travail/ordonner-sous-travaux", { travail: t.id, ordre: [ii.id, i.id] });
    const liste = ((await appel(db, "GET", "/api/travaux")).corps as { travaux: Array<{ libelle: string; profondeur: number }> }).travaux;
    assert.deepEqual(liste.map((x) => `${x.profondeur}${x.libelle}`), ["0Chapitre I", "0Thèse", "1Chapitre II", "1Chapitre I"]);

    const refus = await appel(db, "POST", "/api/travail/deplacer", { travail: t.id, parent: ii.id });
    assert.equal(refus.statut, 400);
    const sorti = (await appel(db, "POST", "/api/travail/deplacer", { travail: i.id, parent: null })).corps as { parent: null } | { erreur: string };
    assert.ok("erreur" in sorti, "un « Chapitre I » est déjà à la racine");

    const seule = await appel(db, "POST", "/api/travail/exporter", { travail: t.id, format: "latex" });
    assert.equal(seule.statut, 400, "la thèse seule ne cite rien");
    const entiere = await appel(db, "POST", "/api/travail/exporter", { travail: t.id, format: "latex", sousTravaux: true });
    assert.equal(entiere.statut, 200);
    assert.match(Buffer.from((entiere.corps as { base64: string }).base64, "base64").toString(), /Dans le chapitre/);
  });

  test("les cibles d'un déplacement excluent sa propre branche ; la case dit ce qu'elle ajoute", () => {
    const liste = [
      { id: "t", libelle: "Thèse", chemin: ["Thèse"] },
      { id: "i", libelle: "Chapitre I", chemin: ["Thèse", "Chapitre I"] },
      { id: "s", libelle: "Section", chemin: ["Thèse", "Chapitre I", "Section"] },
      { id: "a", libelle: "Article", chemin: ["Article"] },
    ];
    assert.deepEqual(ciblesDuDeplacement(liste, "i").map((c) => c.nom), ["à la racine", "Thèse", "Article"]);
    assert.deepEqual(ciblesDuDeplacement(liste, "a").map((c) => c.id), ["", "t", "i", "s"]);
    assert.equal(caseDesSousTravaux([]), null);
    assert.equal(caseDesSousTravaux([{ enJeu: 2 }, { enJeu: 1 }]), "avec ses 2 sous-chantiers (3 citations de plus), à la suite");
    assert.equal(caseDesSousTravaux([{ enJeu: 0 }]), "avec son sous-chantier, à la suite");
  });
});

describe("la migration 035 reconstruit la table sans rien perdre", () => {
  test("usages et relectures gardent leur travail", (ctx) => {
    const db = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON");
    ctx.after(() => db.close());
    const toutes = lireMigrations();
    const avant = toutes.filter((m) => m.id < "035");
    migrer(db, avant);
    const c = creerCollectionBrute(db);
    const p = saisir(db, { texte: "Gardé", langue: "fr" }).passage;
    db.prepare("INSERT INTO passage_use (id, passage_id, collection_id) VALUES ('u1', ?, ?)").run(p, c);
    db.prepare("INSERT INTO collection_reading (collection_id, document_name, field_count, unreadable_count, bookmark_count, result_json) VALUES (?, 'd.docx', 0, 0, 0, '{}')").run(c);
    assert.deepEqual(migrer(db, toutes.filter((m) => m.id < "036")), ["035-travaux-emboites"]);
    assert.equal((db.prepare("SELECT collection_id AS c FROM passage_use WHERE id = 'u1'").get() as { c: string }).c, c);
    assert.equal(Number((db.prepare("SELECT count(*) AS n FROM collection_reading").get() as { n: number }).n), 1);
    assert.equal(collection(db, c).parent, null);
    assert.equal(Number((db.prepare("PRAGMA foreign_keys").get() as { foreign_keys: number }).foreign_keys), 1);
  });
});

function creerCollectionBrute(db: DatabaseSync): string {
  db.prepare("INSERT INTO collection (id, label, sort_label) VALUES ('c1', 'Chapitre II', 'Chapitre II')").run();
  return "c1";
}
