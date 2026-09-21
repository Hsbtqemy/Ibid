import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { dossierTemporaire, baseDEssai } from "../temporaire.ts";
import { join } from "node:path";
import { migrer, ouvrir } from "../../noyau/modele/migrer.ts";
import { indexer } from "../../noyau/modele/indexer.ts";
import { ulid } from "../../noyau/modele/id.ts";

const dossier = dossierTemporaire("ibid-fid-");

let db: ReturnType<typeof ouvrir>;
let passage: string;
before(() => {
  db = baseDEssai(join(dossier, "fid.db"));
  migrer(db);
  passage = ulid();
  db.prepare("INSERT INTO passage (id) VALUES (?)").run(passage);
});
// Windows ne supprime pas un fichier ouvert : sans cette fermeture, le ménage de
// fin de processus échouait et la suite entière passait pour en échec.
after(() => db.close());

const allerRetour = (texte: string): string => {
  const id = ulid();
  db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin)
              VALUES (?,?,'original','grc',?,'published','manual')`).run(id, passage, texte);
  return String(db.prepare("SELECT text_raw FROM text_version WHERE id = ?").get(id)!.text_raw);
};

describe("fidélité de `text_raw`", () => {
  test("le texte revient identique octet pour octet", () => {
    for (const source of [
      "Μῆνιν ἄειδε, θεά, Πηληϊάδεω Ἀχιλῆος",
      "ἀλήθεια",     // décomposé, à laisser décomposé
      "בְרֵאשִׁית", // hébreu ponctué
      "œuvre, Straße, İstanbul, ﬁn",
      "a​b­c",                                             // liant de largeur nulle, trait conditionnel
    ]) {
      const relu = allerRetour(source);
      assert.deepEqual(
        Buffer.from(relu, "utf8"), Buffer.from(source, "utf8"),
        `altéré : ${JSON.stringify(source)} → ${JSON.stringify(relu)}`,
      );
    }
  });

  test("une chaîne contenant une fine insécable la conserve", () => {
    // U+202F est ce qui distingue un texte composé d'un texte tapé, et c'est aussi ce
    // que les chaînes de traitement remplacent le plus volontiers par une espace
    // ordinaire, sans rien dire.
    const source = "Socrate : la question !";
    const relu = allerRetour(source);
    assert.equal(relu, source);
    assert.ok(relu.includes(" "), "la fine insécable a été substituée");
    assert.equal(relu.indexOf(" "), source.indexOf(" "));
  });

  test("aucune règle typographique ne s'applique à l'entrée", () => {
    // Une espace ordinaire devant un signe double reste une espace ordinaire : la
    // typographie s'applique au RENDU, selon un profil, et jamais à l'enregistrement.
    const source = 'Il dit : "oui" -- et partit...';
    assert.equal(allerRetour(source), source);
  });

  test("la clé de rapprochement ne remonte pas dans le texte", () => {
    const source = "ΚΌΣΜΟΣ, Œuvre";
    const id = ulid();
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin)
                VALUES (?,?,'original','grc',?,'published','manual')`).run(id, passage, source);
    indexer(db);
    assert.equal(db.prepare("SELECT text_raw FROM text_version WHERE id = ?").get(id)!.text_raw, source);
    const cle = db.prepare("SELECT fold_key FROM text_version_fold WHERE version_id = ?").get(id)!.fold_key;
    assert.notEqual(cle, source);
    // La virgule est devenue une espace en version 5 : « chante, déesse » ne retrouvait
    // pas « chante déesse », et quatre façons normales de chercher sur cinq étaient
    // muettes. L'essai épingle la clé, donc il suit la règle.
    assert.equal(cle, "κοσμοσ oeuvre");
  });
});
