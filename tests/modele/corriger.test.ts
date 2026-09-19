import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir, retrouver } from "../../noyau/modele/saisie.ts";
import { corriger, figer, Introuvable, RienAFaire } from "../../noyau/modele/corriger.ts";
import { seul } from "../seul.ts";

/** `ctx` n'est pas décoratif : c'est lui qui referme la base quoi qu'il arrive, y
 *  compris quand un `assert` saute les lignes qui suivent. La moitié des essais le
 *  passaient déjà — à une aide qui ne le prenait pas, donc sans effet, et sans que rien
 *  ne le dise. C'est le contrôle de types qui l'a vu. */
const monter = (ctx?: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx?.after(() => db.close());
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
  test("le texte change, et la clé de repli suit", (ctx) => {
    const { db, version } = monter(ctx);
    const r = corriger(db, version, "Il nous semble qu’elle révèle aussi.");
    assert.equal(r.avant, "ns, il nous semble qu’elle révèl");
    assert.equal(r.apres, "Il nous semble qu’elle révèle aussi.");

    // La clé repose aussitôt : sans elle, recouper une citation la rendrait
    // introuvable par ses propres mots jusqu'à la prochaine indexation.
    assert.equal(retrouver(db, "révèle aussi").length, 1);
    assert.equal(retrouver(db, "ns, il nous").length, 0);
  });

  test("rien d'autre ne bouge — on recoupe une phrase, on ne la déplace pas", (ctx) => {
    const { db, version } = monter(ctx);
    const avant = db.prepare(`SELECT v.passage_id p, v.locator loc, v.language lg,
                                     (SELECT count(*) FROM locus l WHERE l.passage_id = v.passage_id) n
                                FROM text_version v WHERE v.id = ?`).get(version)!;
    corriger(db, version, "Il nous semble qu’elle révèle aussi.");
    const apres = db.prepare(`SELECT v.passage_id p, v.locator loc, v.language lg,
                                     (SELECT count(*) FROM locus l WHERE l.passage_id = v.passage_id) n
                                FROM text_version v WHERE v.id = ?`).get(version)!;
    assert.deepEqual(apres, avant);
  });

  test("une citation qui n'existe pas se dit, et n'écrit rien", (ctx) => {
    const { db } = monter(ctx);
    assert.throws(() => corriger(db, "PAS_UN_IDENTIFIANT", "x"), Introuvable);
  });

  test("un texte vide ou identique n'est pas une correction", (ctx) => {
    const { db, version } = monter(ctx);
    assert.throws(() => corriger(db, version, "   "), RienAFaire);
    assert.throws(() => corriger(db, version, "ns, il nous semble qu’elle révèl"), RienAFaire);
    // L'espace de bordure ne fait pas une différence : sinon toute recopie depuis un
    // PDF passerait pour une correction.
    assert.throws(() => corriger(db, version, "  ns, il nous semble qu’elle révèl  "), RienAFaire);
  });
});

describe("la typographie figée", () => {
  test("le rendu laisse une version figée telle quelle", async (ctx) => {
    const { db, version } = monter(ctx);
    const { retrouver } = await import("../../noyau/modele/saisie.ts");
    const { profil } = await import("../../noyau/rendu/profils.ts");
    const { espacer } = await import("../../noyau/rendu/typographie.ts");
    const fr = profil("francais");

    corriger(db, version, "Il dit: ceci ! cela?");
    const avant = seul(retrouver(db, "ceci"), "citation");
    assert.equal(avant.figee, false);
    // Non figée, la règle s'applique.
    assert.equal(espacer(avant.texte, fr, avant.langue), "Il dit\u00A0: ceci\u202F! cela\u202F?");

    assert.equal(figer(db, version), true);
    const apres = seul(retrouver(db, "ceci"), "citation");
    assert.equal(apres.figee, true);
    // Et c'est le RENDU qui doit s'en abstenir : la fonction d'espacement, elle, ne
    // connaît pas les versions. Le contrôle porte donc sur ce que la citation déclare.
    assert.equal(apres.texte, "Il dit: ceci ! cela?", "le texte n'a jamais bougé");
  });

  test("figer ce qui l'est déjà se dit, sans prétendre à un effet", (ctx) => {
    const { db, version } = monter(ctx);
    assert.equal(figer(db, version), true);
    assert.equal(figer(db, version), false);
    assert.equal(figer(db, version, false), true);
    assert.equal(figer(db, version, false), false);
  });

  test("une version qui n'existe pas se dit", (ctx) => {
    const { db } = monter(ctx);
    assert.throws(() => figer(db, "PAS_UN_IDENTIFIANT"), Introuvable);
  });

  test("le gel ne touche pas au texte, ni la correction au gel", (ctx) => {
    const { db, version } = monter(ctx);
    figer(db, version);
    const avant = db.prepare("SELECT text_raw t FROM text_version WHERE id = ?").get(version)!;
    figer(db, version, false);
    figer(db, version, true);
    assert.equal(db.prepare("SELECT text_raw t FROM text_version WHERE id = ?").get(version)!.t, avant!.t);
    // Et corriger une citation figée la corrige : le gel parle du RENDU, pas de
    // l'écriture. `text_raw` restait déjà intouchable au sens de l'invariant 1.
    corriger(db, version, "un autre texte");
    assert.equal(db.prepare("SELECT typography_frozen f FROM text_version WHERE id = ?").get(version)!.f, 1);
  });
});
