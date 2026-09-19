import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir, retrouver } from "../../noyau/modele/saisie.ts";
import { figer } from "../../noyau/modele/corriger.ts";
import { profil } from "../../noyau/rendu/profils.ts";
import { monter } from "../../noyau/rendu/sortie.ts";

const FR = profil("francais");

const monterBase = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const trouver = (db: ReturnType<typeof ouvrir>, mots: string) => retrouver(db, mots);

describe("le montage d'une citation", () => {
  test("sans style, la référence est la forme minimale, et elle est là", async (ctx) => {
    const db = monterBase(ctx);
    saisir(db, {
      texte: "Il dit: quelque chose", langue: "fr", locator: "76", typeLocator: "page",
      adresse: { systeme: "book-line", libelle: "VII, 514", debut: [7, 514] },
    });
    const { rendus, avis } = await monter(db, trouver(db, "quelque chose"), { profil: FR });
    const r = rendus[0]!;

    assert.deepEqual(avis, [], "rien à signaler : aucun style n'a été demandé");
    assert.equal(r.parStyle, false);
    assert.match(r.reference, /VII, 514/);
    assert.match(r.reference, /p\. 76/, "un locator s'annonce pour ce qu'il est");
    assert.match(r.plat, /^« /);
    assert.match(r.plat, /VII, 514/, "la référence suit la citation, pas seulement le rendu HTML");
  });

  test("le texte source traverse le montage sans changer", async (ctx) => {
    const db = monterBase(ctx);
    const source = "Il dit: quelque chose";
    saisir(db, { texte: source, langue: "fr" });
    const { rendus } = await monter(db, trouver(db, "quelque chose"), { profil: FR });

    // L'invariant 1 : `text_raw` est intouchable. Le rendu applique le profil — ici
    // l'espace avant le deux-points —, et la source reste ce qui a été enregistré.
    assert.equal(rendus[0]!.source, source);
    assert.notEqual(rendus[0]!.texte, source, "le profil français a bien agi");
    // L'Imprimerie nationale veut une insécable pleine devant le deux-points, et une
    // fine devant les autres signes doubles. Ce qui compte ici : ce n'est pas une
    // espace ordinaire, sinon le mot et son signe se sépareraient en fin de ligne.
    assert.match(rendus[0]!.texte, /dit[\u00a0\u202f]:/);
    assert.equal(db.prepare("SELECT text_raw t FROM text_version").get()!.t, source);
  });

  test("une version figée échappe à l'espacement, mais pas aux isolants", async (ctx) => {
    const db = monterBase(ctx);
    const { version } = saisir(db, { texte: "Il dit: quelque chose", langue: "fr" });
    figer(db, version);
    const { rendus } = await monter(db, trouver(db, "quelque chose"), { profil: FR });
    // Son espacement EST son texte : la règle française ne doit pas y toucher.
    assert.equal(rendus[0]!.texte, "Il dit: quelque chose");
  });

  test("au-delà du seuil, la citation passe en bloc et perd ses guillemets", async (ctx) => {
    const db = monterBase(ctx);
    const long = "une phrase assez longue pour franchir le seuil du profil ".repeat(8);
    saisir(db, { texte: long.trim(), langue: "fr", locator: "12", typeLocator: "page" });
    const { rendus } = await monter(db, trouver(db, "franchir le seuil"), { profil: FR });
    const r = rendus[0]!;

    assert.equal(r.bloc, true);
    assert.equal(r.plat.includes("«"), false, "le bloc n'a pas de guillemets : c'est la règle");
    assert.match(r.html, /^<blockquote/);
    // La référence ne se perd pas dans le bloc — c'est le défaut qu'une relecture
    // précédente avait trouvé dans la sortie HTML, et il vaut pour les deux.
    assert.match(r.plat, /p\. 12/);
    assert.match(r.html, /p\. 12/);
    assert.equal(r.paragraphe.retrait, true);
  });

  test("le paragraphe docx porte la règle d'appel de note du profil", async (ctx) => {
    const db = monterBase(ctx);
    saisir(db, { texte: "une citation courte", langue: "fr" });
    const avant = await monter(db, trouver(db, "citation courte"), { profil: FR });
    assert.equal(avant.rendus[0]!.paragraphe.appelAvantPonctuation,
                 FR.appelDeNote === "avant-ponctuation");
    // Ce que le profil décide, le montage le transmet — il ne le redécide pas.
    const rien = await monter(db, trouver(db, "citation courte"), { profil: profil("aucun") });
    assert.equal(rien.rendus[0]!.paragraphe.appelAvantPonctuation,
                 profil("aucun").appelDeNote === "avant-ponctuation");
  });

  test("une source sans forme CSL en cache le dit, et rend quand même", async (ctx) => {
    const db = monterBase(ctx);
    // Une édition qui vient de Zotero, mais dont la forme CSL n'a pas été rapatriée.
    const { ulid } = await import("../../noyau/modele/id.ts");
    const edition = ulid();
    db.prepare(`INSERT INTO edition (id, label, zotero_library_id, zotero_item_key)
                VALUES (?,?,?,?)`).run(edition, "La République (1932)", "2979700", "ABCD1234");
    saisir(db, { texte: "une citation venue de Zotero", langue: "fr", edition });

    const { rendus, avis } = await monter(db, trouver(db, "venue de Zotero"),
                                          { profil: FR, styleXml: "<style/>" });
    // Une référence appauvrie ne se distingue pas d'une complète à la lecture : elle
    // doit donc s'annoncer, et l'avis voyage avec le rendu plutôt que de s'imprimer
    // au passage — une coque n'a pas d'erreur standard.
    assert.equal(avis.length, 1);
    assert.match(avis[0]!.message, /forme CSL/);
    assert.equal(avis[0]!.version, rendus[0]!.version);
    assert.equal(rendus[0]!.parStyle, false);
    assert.match(rendus[0]!.reference, /La République/, "la forme minimale prend le relais");
  });
});
