// MOD-4 — ajouter une adresse à un passage déjà saisi.
//
// « Le psaume 51 de l'hébreu est le 50 de la Vulgate » : c'est la raison pour laquelle
// `locus` est une TABLE, écrite dans la migration 001, et `saisir` n'en prenait qu'une.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir, SystemeInconnu, LocusSansOrdre } from "../../noyau/modele/saisie.ts";
import { PassageInconnu } from "../../noyau/modele/versionner.ts";
import {
  adresser, adressesDe, AdresseDejaPrise,
} from "../../noyau/modele/adresser.ts";
import { passagesCites } from "../../noyau/rendu/passages-cites.ts";
import { creerCollection, citer } from "../../noyau/modele/collections.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const psaume = (db: ReturnType<typeof ouvrir>) => saisir(db, {
  texte: "חָנֵּנִי אֱלֹהִים", langue: "hbo",
  adresse: { systeme: "masoretic", libelle: "Ps 51, 1", debut: [51, 1] },
});

describe("une adresse s'ajoute à un passage", () => {
  test("le même passage porte deux systèmes, et la préférée reste la première", (ctx) => {
    const db = monter(ctx);
    const p = psaume(db);
    const pose = adresser(db, {
      passage: p.passage, systeme: "vulgate", libelle: "Ps 50, 1", debut: [50, 1],
    });
    assert.equal(pose.demise, null, "personne n'a cédé la préférence");
    assert.deepEqual(adressesDe(db, p.passage).map((a) => [a.systeme, a.libelle, a.preferee]), [
      ["masoretic", "Ps 51, 1", true],
      ["vulgate", "Ps 50, 1", false],
    ]);
  });

  test("« --preferee » DÉPLACE la préférence, et dit laquelle a cédé", (ctx) => {
    // La base n'en admet qu'une (`locus_une_preferee`). Refuser aurait obligé à un
    // détour par une commande qui n'existe pas ; déplacer en silence aurait changé ce
    // que tout rendu affiche.
    const db = monter(ctx);
    const p = psaume(db);
    const pose = adresser(db, {
      passage: p.passage, systeme: "vulgate", libelle: "Ps 50, 1", debut: [50, 1],
      preferee: true,
    });
    assert.equal(pose.demise, "Ps 51, 1");
    assert.deepEqual(adressesDe(db, p.passage).map((a) => [a.libelle, a.preferee]), [
      ["Ps 50, 1", true],
      ["Ps 51, 1", false],
    ]);
  });

  test("et l'index suit la préférée : déplacer la préférence change ce qu'il montre", (ctx) => {
    // La conséquence qui donne son prix au geste. `passagesCites` lit le locus préféré ;
    // l'adresse sous laquelle une citation paraît dans un index locorum se décide donc
    // ici, et nulle part ailleurs.
    const db = monter(ctx);
    const p = psaume(db);
    const ch = creerCollection(db, "Chapitre I");
    citer(db, { collection: ch.id, passage: p.passage });
    assert.equal(passagesCites(db, ch.id)[0]!.libelle, "Ps 51, 1");

    adresser(db, { passage: p.passage, systeme: "vulgate", libelle: "Ps 50, 1",
                   debut: [50, 1], preferee: true });
    assert.equal(passagesCites(db, ch.id)[0]!.libelle, "Ps 50, 1");
  });

  test("deux adresses dans le même système sont refusées, en nommant l'existante", (ctx) => {
    const db = monter(ctx);
    const p = psaume(db);
    assert.throws(
      () => adresser(db, { passage: p.passage, systeme: "masoretic",
                           libelle: "Ps 51, 2", debut: [51, 2] }),
      (e: unknown) => {
        assert.ok(e instanceof AdresseDejaPrise, String(e));
        assert.match((e as Error).message, /« Ps 51, 1 »/);
        return true;
      });
    assert.equal(adressesDe(db, p.passage).length, 1, "et rien n'a été écrit");
  });

  test("les mêmes règles de rangs que la saisie, par les mêmes mots", (ctx) => {
    const db = monter(ctx);
    const p = psaume(db);
    // Une cote ne prend pas de rangs ; un lieu du texte les exige.
    assert.throws(() => adresser(db, { passage: p.passage, systeme: "papyrus-inventory",
                                       libelle: "P.Bodmer 24", debut: [24] }), LocusSansOrdre);
    assert.throws(() => adresser(db, { passage: p.passage, systeme: "vulgate",
                                       libelle: "Ps 50, 1", debut: [] }), LocusSansOrdre);
    // Et une cote SANS rangs entre, sans clé de tri.
    const pose = adresser(db, { passage: p.passage, systeme: "papyrus-inventory",
                                libelle: "P.Bodmer 24", debut: [] });
    assert.ok(pose.locus);
    assert.equal(adressesDe(db, p.passage).find((a) => a.libelle === "P.Bodmer 24")!.tri, null);
  });

  test("un système inconnu et un passage inconnu se disent", (ctx) => {
    const db = monter(ctx);
    const p = psaume(db);
    assert.throws(() => adresser(db, { passage: p.passage, systeme: "zzz",
                                       libelle: "x", debut: [1] }), SystemeInconnu);
    assert.throws(() => adresser(db, { passage: "01INEXISTANT", systeme: "vulgate",
                                       libelle: "x", debut: [1] }), PassageInconnu);
    assert.equal(adressesDe(db, p.passage).length, 1);
  });
});
