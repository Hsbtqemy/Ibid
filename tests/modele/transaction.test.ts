// MOD — les portes se composent, et un refus ne laisse rien d'ouvert.
//
// Seize fonctions ouvraient `BEGIN` à plat. Chacune marchait seule, aucune ne marchait
// dans une autre : SQLite refuse une transaction dans une transaction. Ce que ces essais
// gardent est donc une propriété qui n'existait pas — et le second garde une faute qui ne
// se voit qu'APRÈS avoir fermé la base, ce qui est la pire espèce.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir, retrouver } from "../../noyau/modele/saisie.ts";
import { versionner, versionsDe } from "../../noyau/modele/versionner.ts";
import { adresser, adressesDe } from "../../noyau/modele/adresser.ts";
import { nommerEdition } from "../../noyau/modele/editions.ts";
import { commencer } from "../../noyau/modele/transaction.ts";
import { dossierTemporaire } from "../temporaire.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

describe("une porte s'appelle depuis une transaction déjà ouverte", () => {
  test("quatre gestes, tout ou rien, et rien ne lève", (ctx) => {
    const db = monter(ctx);
    // Le geste que le jeu d'essai veut faire : poser un cas entier par les portes,
    // sous une seule transaction. Avant, la deuxième ligne levait.
    db.exec("BEGIN");
    const edition = nommerEdition(db, "Les Belles Lettres, 1932");
    const s = saisir(db, {
      texte: "Μετὰ ταῦτα δή", langue: "grc",
      adresse: { systeme: "stephanus", libelle: "Rép. 514a", debut: [514, "a"] },
    });
    versionner(db, { passage: s.passage, texte: "Représente-toi", langue: "fr", edition });
    adresser(db, { passage: s.passage, systeme: "book-line", libelle: "VII, 514a",
                   debut: [7, 514] });
    db.exec("COMMIT");

    assert.equal(versionsDe(db, s.passage).length, 2);
    assert.equal(adressesDe(db, s.passage).length, 2);
    assert.equal(retrouver(db, "μετα ταυτα").length, 1);
  });

  test("le refus d'une porte défait la SIENNE, et laisse l'englobante vivante", (ctx) => {
    const db = monter(ctx);
    const posee = saisir(db, { texte: "un premier texte", langue: "fr" });

    db.exec("BEGIN");
    const s = saisir(db, { texte: "un second texte", langue: "fr" });
    assert.throws(() => versionner(db, { passage: s.passage, texte: "   ", langue: "fr" }),
                  (e: unknown) => e instanceof Error);
    // L'englobante tient toujours : on continue d'y écrire après le refus rattrapé.
    versionner(db, { passage: s.passage, texte: "une vraie version", langue: "grc" });
    db.exec("COMMIT");

    assert.equal(versionsDe(db, s.passage).length, 2, "la version vide n'est pas entrée");
    assert.equal(versionsDe(db, posee.passage).length, 1);
  });

  test("et l'englobante peut tout défaire, portes comprises", (ctx) => {
    const db = monter(ctx);
    db.exec("BEGIN");
    const s = saisir(db, { texte: "un texte qui ne restera pas", langue: "fr" });
    versionner(db, { passage: s.passage, texte: "sa traduction", langue: "grc" });
    db.exec("ROLLBACK");
    assert.equal(retrouver(db, "texte qui ne restera pas").length, 0);
  });
});

describe("un refus ne laisse pas une transaction ouverte derrière lui", () => {
  test("ce qui est écrit après un point de reprise ANNULÉ survit à la fermeture", () => {
    // LA FAUTE QUE CET ESSAI GARDE, et elle a failli n'être gardée par rien. Revenir à un
    // point de reprise ne le retire PAS de la pile : sans le `RELEASE` qui suit, la
    // transaction ouverte reste ouverte. Tout ce qu'on écrit ensuite s'y écrit, la
    // commande dit que tout va bien, et la fermeture de la base défait le tout. Mesuré :
    // une ligne avant la fermeture, zéro après.
    //
    // Le premier essai écrit ici passait la faute présente — il annulait par une porte
    // qui refuse AVANT d'ouvrir sa transaction, donc n'en ouvrait aucune. C'est le
    // quatrième essai de cette session à ne rien prouver, et c'est en le retirant qu'on
    // l'a su. D'où l'appel direct au point de reprise : c'est là que vit la règle.
    const chemin = join(dossierTemporaire("ibid-tx-"), "t.db");
    const db = ouvrir(chemin);
    migrer(db);

    const t = commencer(db);
    db.prepare("INSERT INTO work (id, title, sort_title) VALUES ('01ANNULE','x','x')").run();
    t.annuler();

    saisir(db, { texte: "ce qui vient après l'annulation", langue: "fr" });
    db.close();

    const relu = ouvrir(chemin);
    try {
      assert.equal(retrouver(relu, "vient après l'annulation").length, 1,
                   "écrit après une annulation, et perdu à la fermeture");
      assert.equal(
        Number((relu.prepare("SELECT count(*) n FROM work WHERE id = '01ANNULE'")
          .get() as { n: number }).n), 0, "l'annulation n'a pas défait ce qu'elle devait");
    } finally { relu.close(); }
  });

  test("un point de reprise validé deux fois ne défait rien", (ctx) => {
    const db = monter(ctx);
    const t = commencer(db);
    db.prepare("INSERT INTO work (id, title, sort_title) VALUES ('01T','t','t')").run();
    t.valider();
    t.valider();
    t.annuler();
    assert.equal(
      Number((db.prepare("SELECT count(*) n FROM work").get() as { n: number }).n), 1);
  });
});
