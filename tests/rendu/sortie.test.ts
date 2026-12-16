import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir, retrouver } from "../../noyau/modele/saisie.ts";
import { figer } from "../../noyau/modele/corriger.ts";
import { profil } from "../../noyau/rendu/profils.ts";
import { monter } from "../../noyau/rendu/sortie.ts";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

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
    db.prepare(`INSERT INTO edition (id, label, zotero_library_type, zotero_library_id, zotero_item_key)
                VALUES (?,?,'users',?,?)`).run(edition, "La République (1932)", "2979700", "ABCD1234");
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

describe("le montage en suite — les citations sont les notes d'un document", () => {
  const STYLE = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "reel", "le-lyonnais-ecrituresfr.csl"),
    "utf8");
  const ARTICLE = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "reel", "brean-2021.json"), "utf8");

  /** Une édition venue de Zotero, avec sa forme CSL au cache — ou sans. */
  const poserEdition = async (
    db: ReturnType<typeof ouvrir>, cle: string, etiquette: string, csljson: string | null,
  ) => {
    const { ulid } = await import("../../noyau/modele/id.ts");
    const edition = ulid();
    db.prepare(`INSERT INTO edition (id, label, zotero_library_type, zotero_library_id, zotero_item_key)
                VALUES (?,?,'users',?,?)`).run(edition, etiquette, "2979700", cle);
    if (csljson !== null)
      db.prepare(`INSERT INTO zotero_item_cache
                    (zotero_library_id, zotero_item_key, zotero_item_version,
                     fields_json, fetched_at, csljson)
                  VALUES (?,?,?,?,?,?)`)
        .run("2979700", cle, 1, "{}", "2026-09-20T00:00:00Z", csljson);
    return edition;
  };

  /** L'ordre du document, décidé par l'essai et non par l'horloge : trois saisies dans
   *  la même milliseconde ne s'ordonnent pas d'elles-mêmes. */
  const enOrdre = (db: ReturnType<typeof ouvrir>) =>
    trouver(db, "marqueur").sort((a, b) => a.texte.localeCompare(b.texte));

  test("la seconde citation du même ouvrage sort « Ibid. », et pas sans le mot",
    async (ctx) => {
      const db = monterBase(ctx);
      const edition = await poserEdition(db, "JV96PR7W", "Bréan (2021)", ARTICLE);
      saisir(db, { texte: "alpha marqueur", langue: "fr", edition,
                   locator: "80", typeLocator: "page" });
      saisir(db, { texte: "beta marqueur", langue: "fr", edition,
                   locator: "81", typeLocator: "page" });
      const trouvees = enOrdre(db);

      const enSuite = await monter(db, trouvees, { profil: FR, styleXml: STYLE, suite: true });
      assert.deepEqual(enSuite.avis, []);
      assert.match(enSuite.rendus[0]!.reference, /^Bréan Simon, «/);
      assert.match(enSuite.rendus[1]!.reference, /^Ibid\., p\.\u00A081/);

      // Sans le mot, chaque citation est rendue seule : un « Ibid. » dans un
      // presse-papier désignerait ce qui a été collé avant, que ce montage ne connaît
      // pas. Les deux régimes doivent donc différer, et différer ICI.
      const seules = await monter(db, trouvees, { profil: FR, styleXml: STYLE });
      assert.match(seules.rendus[1]!.reference, /^Bréan Simon, «/);
      for (const r of seules.rendus) assert.doesNotMatch(r.reference, /Ibid/);
    });

  test("une notice absente coupe la chaîne au lieu de l'enjamber", async (ctx) => {
    const db = monterBase(ctx);
    const avec = await poserEdition(db, "JV96PR7W", "Bréan (2021)", ARTICLE);
    const sans = await poserEdition(db, "ZZZZ0000", "La République (1932)", null);
    saisir(db, { texte: "alpha marqueur", langue: "fr", edition: avec,
                 locator: "80", typeLocator: "page" });
    saisir(db, { texte: "beta marqueur", langue: "fr", edition: sans });
    saisir(db, { texte: "gamma marqueur", langue: "fr", edition: avec,
                 locator: "82", typeLocator: "page" });

    const { rendus, avis } = await monter(db, enOrdre(db),
                                          { profil: FR, styleXml: STYLE, suite: true });

    assert.equal(avis.length, 1, "la notice absente se signale, comme ailleurs");
    assert.equal(rendus[1]!.parStyle, false, "elle sort en forme minimale");
    // Le cœur de l'essai. Si la chaîne enjambait le trou, la troisième note dirait
    // « Ibid. » — et le lecteur la rapporterait à la référence minimale qu'il vient de
    // lire, c'est-à-dire au MAUVAIS ouvrage. Un « Ibid. » faux ne se voit pas : il se
    // lit, et il se lit dans un travail publié.
    assert.doesNotMatch(rendus[2]!.reference, /Ibid/);
    assert.match(rendus[2]!.reference, /^Bréan Simon, «/);
  });
});

describe("le profil typographique atteint la référence", () => {
  const STYLE = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "reel", "le-lyonnais-ecrituresfr.csl"),
    "utf8");
  const ARTICLE = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "reel", "brean-2021.json"), "utf8");

  const citer = async (db: ReturnType<typeof ouvrir>) => {
    const { ulid } = await import("../../noyau/modele/id.ts");
    const edition = ulid();
    db.prepare(`INSERT INTO edition (id, label, zotero_library_type, zotero_library_id, zotero_item_key)
                VALUES (?,?,'users',?,?)`).run(edition, "Bréan (2021)", "2979700", "JV96PR7W");
    db.prepare(`INSERT INTO zotero_item_cache
                  (zotero_library_id, zotero_item_key, zotero_item_version,
                   fields_json, fetched_at, csljson)
                VALUES (?,?,?,?,?,?)`)
      .run("2979700", "JV96PR7W", 1, "{}", "2026-09-20T00:00:00Z", ARTICLE);
    saisir(db, { texte: "une citation marqueur", langue: "fr", edition,
                 locator: "80", typeLocator: "page" });
  };

  test("« francais-insecables » ne laisse aucune fine dans la référence", async (ctx) => {
    const db = monterBase(ctx);
    await citer(db);
    const { rendus } = await monter(db, trouver(db, "marqueur"),
      { profil: profil("francais-insecables"), styleXml: STYLE });
    const r = rendus[0]!;

    assert.equal(r.parStyle, true);
    // Le cœur de l'affaire. La notice porte « échecs : quels » avec une espace
    // ORDINAIRE ; c'est la locale française du moteur qui pose U+202F. Ce profil existe
    // pour les polices sans glyphe pour U+202F, où la fine sort en carré blanc — il ne
    // servait à rien tant qu'il n'atteignait pas la référence.
    assert.ok(!r.reference.includes("\u202F"), "aucune fine dans la référence en texte");
    assert.ok(!r.referenceHtml.includes("\u202F"), "ni dans la référence en HTML");
    assert.match(r.reference, /échecs\u00A0: quels/);
    // Et la mise en forme que le style demande survit au passage.
    assert.match(r.referenceHtml, /font-variant:small-caps;">Bréan<\/span>/);
    assert.match(r.referenceHtml, /<i>Revue critique/);
  });

  test("un titre qui porte du balisage ne garde pas la fine du moteur", async (ctx) => {
    // L'essai d'à côté passait sur l'article de Bréan — dont le titre est du texte nu.
    // Il donnait donc une confiance qu'il n'avait pas gagnée. Deux formes très
    // ordinaires en sciences humaines font survivre la fine du moteur : un titre avec
    // une italique juste avant le signe double, et des guillemets DANS le titre, que la
    // locale française espace et pour lesquels ce profil n'a aucune règle.
    const db = monterBase(ctx);
    const { ulid } = await import("../../noyau/modele/id.ts");
    const edition = ulid();
    db.prepare(`INSERT INTO edition (id, label, zotero_library_type, zotero_library_id, zotero_item_key)
                VALUES (?,?,'users',?,?)`).run(edition, "Platon", "2979700", "CRATYLE0");
    db.prepare(`INSERT INTO zotero_item_cache
                  (zotero_library_id, zotero_item_key, zotero_item_version,
                   fields_json, fetched_at, csljson)
                VALUES (?,?,?,?,?,?)`)
      .run("2979700", "CRATYLE0", 1, "{}", "2026-09-20T00:00:00Z", JSON.stringify({
        id: 42, type: "book", author: [{ family: "Platon" }],
        title: "Le <i>Cratyle</i> : il dit « ceci » ?",
        issued: { "date-parts": [["2000"]] },
      }));
    saisir(db, { texte: "une citation marqueur", langue: "fr", edition });

    const { rendus } = await monter(db, trouver(db, "marqueur"),
      { profil: profil("francais-insecables"), styleXml: STYLE });
    assert.equal(rendus[0]!.parStyle, true);
    assert.ok(!rendus[0]!.reference.includes("\u202F"), "aucune fine en texte");
    assert.ok(!rendus[0]!.referenceHtml.includes("\u202F"), "ni en HTML");
    // Et la balise du titre est toujours une balise.
    assert.match(rendus[0]!.referenceHtml, /<i>|font-style:normal/);
  });

  test("« aucun » laisse le moteur dire ce qu'il dit", async (ctx) => {
    const db = monterBase(ctx);
    await citer(db);
    const { rendus } = await monter(db, trouver(db, "marqueur"),
      { profil: profil("aucun"), styleXml: STYLE });
    // Ce profil ne touche à rien, et c'est à ça qu'il sert : vérifier qu'une règle est
    // bien la cause de ce qu'on voit. La fine posée par la locale française du moteur
    // doit donc rester.
    assert.ok(rendus[0]!.reference.includes("\u202F"));
  });

  test("un style anglais ne reçoit pas la règle française", async (ctx) => {
    const db = monterBase(ctx);
    await citer(db);
    // La langue de la RÉFÉRENCE est celle du style, pas celle de la citation : une
    // citation française dans un style `en-US` a une référence anglaise, où l'espace
    // avant les signes doubles n'a rien à faire.
    const anglais = STYLE.replace('default-locale="fr-FR"', 'default-locale="en-US"');
    const { rendus } = await monter(db, trouver(db, "marqueur"),
      { profil: profil("francais-insecables"), styleXml: anglais });
    assert.ok(!rendus[0]!.reference.includes("\u00A0: quels"),
              "la règle française ne s'applique pas à une référence anglaise");
  });
});

describe("le champ de citation, dans le document", () => {
  const STYLE = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "reel", "le-lyonnais-ecrituresfr.csl"),
    "utf8");
  const ARTICLE = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "reel", "brean-2021.json"), "utf8");

  const citer = async (db: ReturnType<typeof ouvrir>,
                       lieu: Pick<Parameters<typeof saisir>[1], "locator" | "typeLocator">) => {
    const { ulid } = await import("../../noyau/modele/id.ts");
    const edition = ulid();
    db.prepare(`INSERT INTO edition (id, label, zotero_library_type, zotero_library_id, zotero_item_key)
                VALUES (?,?,'users',?,?)`).run(edition, "Bréan (2021)", "2979700", "JV96PR7W");
    db.prepare(`INSERT INTO zotero_item_cache
                  (zotero_library_id, zotero_item_key, zotero_item_version,
                   fields_json, fetched_at, csljson)
                VALUES (?,?,?,?,?,?)`)
      .run("2979700", "JV96PR7W", 1, "{}", "2026-09-20T00:00:00Z", ARTICLE);
    saisir(db, { texte: "une citation marqueur", langue: "fr", edition, ...lieu });
  };

  test("demandé, il porte de quoi reconstruire la citation", async (ctx) => {
    const db = monterBase(ctx);
    await citer(db, { locator: "80", typeLocator: "page" });
    const { rendus } = await monter(db, trouver(db, "marqueur"),
      { profil: FR, styleXml: STYLE, champs: true });

    const { lireChamp } = await import("../../noyau/rendu/champ.ts");
    const lu = lireChamp(rendus[0]!.paragraphe.champ!);
    assert.ok(lu, "le champ se relit");
    assert.equal(lu.noteIndex, 1, "la PREMIÈRE note du document");
    assert.equal(lu.texte, rendus[0]!.reference, "ce que le champ dit est ce qu'on voit");
    assert.match(lu.rtf, /^\{\\scaps/, "et le RTF porte la mise en forme");
    assert.equal(lu.items[0]!.locator, "80");
  });

  test("le RTF du champ obéit au profil, comme le texte visible", async (ctx) => {
    // Sinon le document mentirait sur lui-même : Zotero compare ce qu'il voit à ce que
    // `formattedCitation` annonce, et conclurait que quelqu'un a modifié la citation
    // à la main.
    const db = monterBase(ctx);
    await citer(db, { locator: "80", typeLocator: "page" });
    const { rendus } = await monter(db, trouver(db, "marqueur"),
      { profil: profil("francais-insecables"), styleXml: STYLE, champs: true });
    const { lireChamp } = await import("../../noyau/rendu/champ.ts");
    const lu = lireChamp(rendus[0]!.paragraphe.champ!)!;
    // \u8239 est la fine, telle que le RTF l'écrit.
    assert.ok(!lu.rtf.includes("\\uc0\\u8239{}"), "aucune fine dans le RTF non plus");
    assert.ok(!rendus[0]!.reference.includes("\u202F"));
  });

  test("un locator que CSL ne sait pas nommer n'a pas de champ", async (ctx) => {
    // Le refus le plus intéressant. Un emplacement Kindle n'a pas d'étiquette CSL : le
    // moteur l'a laissé dehors, et le montage l'ajoute à la main après la référence. Un
    // champ prétendrait alors reconstruire un texte qu'il ne porte pas, et la première
    // mise à jour effacerait l'emplacement. Mieux vaut pas de champ qu'un champ qui ment.
    const db = monterBase(ctx);
    await citer(db, { locator: "4521", typeLocator: "kindle_location" });
    const { rendus } = await monter(db, trouver(db, "marqueur"),
      { profil: FR, styleXml: STYLE, champs: true });

    assert.equal(rendus[0]!.parStyle, true, "la référence vient bien du style");
    assert.match(rendus[0]!.reference, /empl\. 4521/, "et l'emplacement est dit");
    assert.equal(rendus[0]!.paragraphe.champ, undefined);
  });

  test("sans être demandé, aucun champ — et aucun RTF payé", async (ctx) => {
    const db = monterBase(ctx);
    await citer(db, { locator: "80", typeLocator: "page" });
    const { rendus } = await monter(db, trouver(db, "marqueur"),
      { profil: FR, styleXml: STYLE });
    assert.equal(rendus[0]!.paragraphe.champ, undefined);
  });

  test("la bibliographie ne porte que les ouvrages vraiment cités", async (ctx) => {
    // Une citation sortie en référence minimale n'a pas d'ouvrage à mettre dans une
    // bibliographie : sa notice n'était pas au cache, et l'avis l'a déjà dit.
    const db = monterBase(ctx);
    await citer(db, { locator: "80", typeLocator: "page" });
    const { ulid } = await import("../../noyau/modele/id.ts");
    const orpheline = ulid();
    db.prepare(`INSERT INTO edition (id, label, zotero_library_type, zotero_library_id, zotero_item_key)
                VALUES (?,?,'users',?,?)`).run(orpheline, "Sans notice", "2979700", "AAAA1111");
    saisir(db, { texte: "une autre marqueur", langue: "fr", edition: orpheline });

    const { bibliographie, avis } = await monter(db, trouver(db, "marqueur"),
      { profil: FR, styleXml: STYLE, bibliographie: true });
    assert.equal(avis.length, 1, "la notice absente s'est signalée");
    assert.equal(bibliographie!.entrees.length, 1);
    assert.match(bibliographie!.entrees[0]!, /^Bréan Simon/);
    assert.equal(bibliographie!.langue, "fr-FR", "la langue du STYLE, pas des citations");
  });

  test("la bibliographie passe par le profil, comme le reste", async (ctx) => {
    const db = monterBase(ctx);
    await citer(db, { locator: "80", typeLocator: "page" });
    const { bibliographie } = await monter(db, trouver(db, "marqueur"),
      { profil: profil("francais-insecables"), styleXml: STYLE, bibliographie: true });
    assert.ok(!bibliographie!.entrees[0]!.includes("\u202F"));
    assert.ok(!bibliographie!.entreesHtml[0]!.includes("\u202F"));
  });

  test("sans l'avoir demandée, aucune bibliographie", async (ctx) => {
    const db = monterBase(ctx);
    await citer(db, { locator: "80", typeLocator: "page" });
    const sortie = await monter(db, trouver(db, "marqueur"), { profil: FR, styleXml: STYLE });
    assert.equal(sortie.bibliographie, undefined);
  });

  test("c'est le STYLE qui décide où la référence se pose", async (ctx) => {
    // `styles.ts` le disait déjà dans son propre commentaire — « `note` veut des notes
    // de bas de page, `author-date` un appel dans le texte… ce n'est pas une nuance de
    // présentation ». Le module qui écrit le document ne le lui avait jamais demandé, et
    // sortait « (Bréan, 2021, p. 80) » au bas de la page.
    const EN_TEXTE = `<?xml version="1.0" encoding="utf-8"?>
<style xmlns="http://purl.org/net/xbiblio/csl" class="in-text" version="1.0" default-locale="fr-FR">
  <info><title>Essai</title><id>urn:e</id><category citation-format="author-date"/></info>
  <citation><layout prefix="(" suffix=")">
    <names variable="author"><name form="short"/></names>
    <date variable="issued" prefix=", "><date-part name="year"/></date>
  </layout></citation>
  <bibliography><layout><text variable="title"/></layout></bibliography>
</style>`;
    const db = monterBase(ctx);
    await citer(db, { locator: "80", typeLocator: "page" });

    const enTexte = await monter(db, trouver(db, "marqueur"),
      { profil: FR, styleXml: EN_TEXTE });
    assert.equal(enTexte.rendus[0]!.paragraphe.placement, "texte");
    assert.match(enTexte.rendus[0]!.reference, /^\(Bréan, 2021\)$/);

    const enNote = await monter(db, trouver(db, "marqueur"),
      { profil: FR, styleXml: STYLE });
    assert.equal(enNote.rendus[0]!.paragraphe.placement, "note");

    // Sans style, la note : c'est le cas de la forme minimale, et celui de la première
    // installation réelle.
    const sans = await monter(db, trouver(db, "marqueur"), { profil: FR });
    assert.equal(sans.rendus[0]!.paragraphe.placement, "note");
  });

  test("sans style, aucun champ : il n'y aurait rien à reconstruire", async (ctx) => {
    const db = monterBase(ctx);
    await citer(db, { locator: "80", typeLocator: "page" });
    const { rendus } = await monter(db, trouver(db, "marqueur"),
      { profil: FR, champs: true });
    assert.equal(rendus[0]!.paragraphe.champ, undefined);
  });
});
