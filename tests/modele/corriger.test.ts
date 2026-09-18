import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir, retrouver } from "../../noyau/modele/saisie.ts";
import { corriger, Introuvable, RienAFaire } from "../../noyau/modele/corriger.ts";

const monter = () => {
  const db = ouvrir(":memory:");
  migrer(db);
  const { version } = saisir(db, {
    texte: "ns, il nous semble qu’elle révèl", langue: "fr", locator: "76",
    typeLocator: "page",
    // La page est déjà sur la version : l'adresse est un lieu dans l'œuvre, et
    // `page` n'est pas un système de référence — c'est l'invariant 3.
    adresse: { systeme: "book-line", libelle: "VII, 514", debut: [7, 514] },
  });
  return { db, version };
};

describe("recouper une citation", () => {
  test("le texte change, et la clé de repli suit", () => {
    const { db, version } = monter();
    const r = corriger(db, version, "Il nous semble qu’elle révèle aussi.");
    assert.equal(r.avant, "ns, il nous semble qu’elle révèl");
    assert.equal(r.apres, "Il nous semble qu’elle révèle aussi.");

    // La clé repose aussitôt : sans elle, recouper une citation la rendrait
    // introuvable par ses propres mots jusqu'à la prochaine indexation.
    assert.equal(retrouver(db, "révèle aussi").length, 1);
    assert.equal(retrouver(db, "ns, il nous").length, 0);
    db.close();
  });

  test("rien d'autre ne bouge — on recoupe une phrase, on ne la déplace pas", () => {
    const { db, version } = monter();
    const avant = db.prepare(`SELECT v.passage_id p, v.locator loc, v.language lg,
                                     (SELECT count(*) FROM locus l WHERE l.passage_id = v.passage_id) n
                                FROM text_version v WHERE v.id = ?`).get(version);
    corriger(db, version, "Il nous semble qu’elle révèle aussi.");
    const apres = db.prepare(`SELECT v.passage_id p, v.locator loc, v.language lg,
                                     (SELECT count(*) FROM locus l WHERE l.passage_id = v.passage_id) n
                                FROM text_version v WHERE v.id = ?`).get(version);
    assert.deepEqual(apres, avant);
    db.close();
  });

  test("une citation qui n'existe pas se dit, et n'écrit rien", () => {
    const { db } = monter();
    assert.throws(() => corriger(db, "PAS_UN_IDENTIFIANT", "x"), Introuvable);
    db.close();
  });

  test("un texte vide ou identique n'est pas une correction", () => {
    const { db, version } = monter();
    assert.throws(() => corriger(db, version, "   "), RienAFaire);
    assert.throws(() => corriger(db, version, "ns, il nous semble qu’elle révèl"), RienAFaire);
    // L'espace de bordure ne fait pas une différence : sinon toute recopie depuis un
    // PDF passerait pour une correction.
    assert.throws(() => corriger(db, version, "  ns, il nous semble qu’elle révèl  "), RienAFaire);
    db.close();
  });
});
