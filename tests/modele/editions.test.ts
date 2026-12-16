// MOD-4 — nommer une édition que Zotero ne connaît pas.
//
// Sixième cas de la même famille : le schéma le prévoyait depuis le premier jour, aucune
// commande ne savait le produire. Ce que ces essais gardent n'est pas la création — elle
// est triviale — mais la FRONTIÈRE de l'invariant 4 : ce qui vient d'une notice porte un
// libellé qui appartient à Zotero, ce qu'on a nommé soi-même nous appartient. Confondre
// les deux ne rend pas d'erreur : ça rend un nom qui disparaît au prochain import.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { versionner } from "../../noyau/modele/versionner.ts";
import {
  editions, editionDeLibelle, designerEdition, nommerEdition, renommerEdition,
  Introuvable, Ambigue, SousZotero, LibelleVide,
} from "../../noyau/modele/editions.ts";
import { oeuvreDeTitre } from "../../noyau/modele/oeuvres.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

/** Une édition rapatriée, posée comme le cache la pose. Écrite en SQL À DESSEIN : c'est
 *  l'état que `rapatrier` produit, et l'essai porte sur ce qu'on a le droit d'en faire. */
const deZotero = (db: ReturnType<typeof ouvrir>, libelle: string) => {
  const id = "01ZOTERO" + libelle.length.toString().padStart(2, "0") + "0000000000000000";
  db.prepare(`INSERT INTO edition (id, label, zotero_library_type, zotero_library_id, zotero_item_key)
              VALUES (?,?,'users','2979700',?)`).run(id, libelle, `K${libelle.length}`);
  return id;
};

describe("une édition se nomme, et ne se double pas", () => {
  test("le même libellé donné deux fois rend la MÊME édition", (t) => {
    const db = monter(t);
    const a = nommerEdition(db, "Les Belles Lettres, 1932");
    const b = nommerEdition(db, "Les Belles Lettres, 1932");
    // Deux lignes pour un même livre répartiraient ses citations entre elles, et
    // « mes citations de ce livre » en montrerait la moitié sans rien signaler.
    assert.equal(b, a);
    assert.equal(editions(db).length, 1);
  });

  test("l'œuvre se pose sur une édition déjà nommée", (t) => {
    const db = monter(t);
    const id = nommerEdition(db, "Garnier, 1873");
    assert.equal(editions(db)[0]!.oeuvre, null);
    const oeuvre = oeuvreDeTitre(db, "La République");
    assert.equal(nommerEdition(db, "Garnier, 1873", oeuvre), id);
    assert.equal(editionDeLibelle(db, "Garnier, 1873")!.oeuvreTitre, "La République");
  });

  test("un libellé vide n'est pas une édition", (t) => {
    const db = monter(t);
    assert.throws(() => nommerEdition(db, "   "), LibelleVide);
    assert.equal(editions(db).length, 0);
  });

  test("la liste dit ce qui vient de Zotero, et ce qui cite l'édition", (t) => {
    const db = monter(t);
    const nôtre = nommerEdition(db, "Photocopie, salle Labrouste");
    deZotero(db, "Platon, Œuvres complètes");
    const s = saisir(db, { texte: "Κατέβην χθὲς", langue: "grc", edition: nôtre });
    versionner(db, { passage: s.passage, texte: "Je descendis hier", langue: "fr",
                     edition: nôtre });
    const vues = editions(db);
    assert.deepEqual(vues.map((e) => [e.libelle, e.deZotero, e.versions]), [
      ["Photocopie, salle Labrouste", false, 2],
      ["Platon, Œuvres complètes", true, 0],
    ]);
  });
});

describe("le libellé d'une édition rapatriée appartient à Zotero", () => {
  test("la renommer est REFUSÉ, et le refus dit où la corriger", (t) => {
    const db = monter(t);
    const id = deZotero(db, "Platon, Œuvres complètes");
    // Sans ce refus, rien ne casse : le nom tient, et disparaît au prochain import.
    // C'est l'invariant 4, et c'est exactement la famille du silence que ce dépôt
    // poursuit — une écriture acceptée dont l'effet s'annule plus tard, sans un mot.
    assert.throws(() => renommerEdition(db, id, "Platon, Budé"), (e: unknown) => {
      assert.ok(e instanceof SousZotero, String(e));
      assert.match((e as Error).message, /invariant 4/);
      assert.match((e as Error).message, /npm run importer/);
      return true;
    });
    assert.equal(editionDeLibelle(db, "Platon, Œuvres complètes")!.id, id);
  });

  test("celle qu'on a nommée, elle, se reprend", (t) => {
    const db = monter(t);
    const id = nommerEdition(db, "Belles Lettres");
    const après = renommerEdition(db, id, "Les Belles Lettres, 1932");
    assert.equal(après.libelle, "Les Belles Lettres, 1932");
    assert.equal(après.id, id, "les versions pointent l'identifiant : il ne bouge pas");
  });

  test("renommer vers un libellé déjà pris est refusé", (t) => {
    const db = monter(t);
    nommerEdition(db, "Garnier, 1873");
    const autre = nommerEdition(db, "Belles Lettres, 1932");
    assert.throws(() => renommerEdition(db, autre, "Garnier, 1873"), Ambigue);
  });
});

describe("désigner une édition sans taper son identifiant", () => {
  test("le libellé EXACT l'emporte sur le fragment", (t) => {
    const db = monter(t);
    const court = nommerEdition(db, "Garnier");
    nommerEdition(db, "Garnier-Flammarion");
    // Sans cette priorité, une édition dont le nom est le préfixe d'une autre devient
    // indésignable : « Garnier » rendrait « ambigu » pour l'édition qui s'appelle
    // exactement Garnier.
    assert.equal(designerEdition(db, "Garnier").id, court);
  });

  test("un fragment qui en désigne deux refuse, en les nommant", (t) => {
    const db = monter(t);
    nommerEdition(db, "Garnier frères, 1873");
    nommerEdition(db, "Garnier-Flammarion");
    assert.throws(() => designerEdition(db, "Garnier"), (e: unknown) => {
      assert.ok(e instanceof Ambigue, String(e));
      assert.match((e as Error).message, /Garnier frères, 1873/);
      assert.match((e as Error).message, /Garnier-Flammarion/);
      return true;
    });
  });

  test("aucune édition : le refus dit comment en nommer une", (t) => {
    const db = monter(t);
    // Le refus du garde-fou conseillait un remède que le code refusait. Celui-ci est
    // vérifié par l'essai de commande, qui tape la ligne qu'il propose.
    assert.throws(() => designerEdition(db, "Budé"), (e: unknown) => {
      assert.ok(e instanceof Introuvable, String(e));
      assert.match((e as Error).message, /--nommer/);
      return true;
    });
  });

  test("un identifiant reste accepté : une coque en tient", (t) => {
    const db = monter(t);
    const id = nommerEdition(db, "Budé");
    assert.equal(designerEdition(db, id).id, id);
  });
});
