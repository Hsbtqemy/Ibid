import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { ClientZotero } from "../../noyau/zotero/client.ts";
import { importer } from "../../noyau/zotero/importer.ts";
import { etat, noter, joursDepuisIntegral } from "../../noyau/zotero/etat.ts";
import { retrouver } from "../../noyau/modele/saisie.ts";

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

describe("l'état d'une lecture, gardé d'une exécution à l'autre", () => {
  test("les deux sources ne partagent pas leur compteur", (ctx) => {
    const db = neuve(ctx);
    // Les compteurs de l'API locale et de l'API web n'ont AUCUN rapport depuis Zotero 10.
    // Repasser l'un à l'autre en `?since=` fait sauter des items sans que rien ne le dise
    // — le pire des deux sens, et celui qui ne se rattrape qu'en relisant tout.
    noter(db, "2979700", "local", 42, { integral: true });
    assert.equal(etat(db, "2979700", "local")?.version, 42);
    assert.equal(etat(db, "2979700", "web"), null, "le compteur local ne vaut pas pour le web");

    noter(db, "2979700", "web", 8030, { integral: true });
    assert.equal(etat(db, "2979700", "local")?.version, 42, "et il n'est pas écrasé par l'autre");
    assert.equal(etat(db, "2979700", "web")?.version, 8030);
  });

  test("une lecture incrémentale ne dédate pas la dernière lecture complète", (ctx) => {
    const db = neuve(ctx);
    noter(db, "1", "local", 42, { integral: true });
    const complete = etat(db, "1", "local")!.integralLe;
    assert.ok(complete, "une lecture intégrale se date");

    noter(db, "1", "local", 50, { integral: false });
    const apres = etat(db, "1", "local")!;
    assert.equal(apres.version, 50, "le compteur avance");
    assert.equal(apres.integralLe, complete,
                 "mais elle n'efface pas ce qu'une lecture complète avait établi");
  });

  test("« jamais de lecture complète » ne se dit pas « zéro jour »", (ctx) => {
    const db = neuve(ctx);
    assert.equal(joursDepuisIntegral(null), null);
    noter(db, "1", "local", 42, { integral: false });
    assert.equal(joursDepuisIntegral(etat(db, "1", "local")), null,
                 "une bibliothèque jamais relue entièrement n'a pas de date à porter");
    noter(db, "1", "local", 43, { integral: true });
    assert.equal(joursDepuisIntegral(etat(db, "1", "local")), 0);
  });
});

/** Un Zotero d'essai minimal : une bibliothèque de trois items, un 304 quand on repasse
 *  la version, et le compte des lectures réellement servies. */
function zoteroDEssai() {
  let servies = 0;
  const bib = [
    { key: "LIVRE", version: 1, data: { key: "LIVRE", itemType: "book", title: "La République" } },
    { key: "PDF", version: 1, data: { key: "PDF", itemType: "attachment", contentType: "application/pdf", parentItem: "LIVRE" } },
    { key: "A1", version: 1, data: { key: "A1", itemType: "annotation", parentItem: "PDF",
        annotationType: "highlight", annotationText: "un passage surligné", annotationPageLabel: "76" } },
  ];
  const serveur = createServer((req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url!, "http://x");
    if (req.headers["if-modified-since-version"] === "42") { res.writeHead(304); res.end(); return; }
    const entetes = { "Content-Type": "application/json", "Last-Modified-Version": "42" };
    if (url.pathname.endsWith("/items")) {
      // Seules les lectures paginées comptent : la détection de source et le comptage
      // déclaré passent aussi par `items`, sans `start`.
      const debut = Number(url.searchParams.get("start") ?? 0);
      if (url.searchParams.has("start") && debut === 0) servies++;
      res.writeHead(200, entetes);
      res.end(JSON.stringify(debut === 0 ? bib : []));
      return;
    }
    // `items/<cle>?include=data,csljson` : un item précis, rendu seul et non en tableau.
    const cle = decodeURIComponent(url.pathname.split("/").pop() ?? "");
    const item = bib.find((i) => i.key === cle);
    if (!item) { res.writeHead(404, entetes); res.end("{}"); return; }
    res.writeHead(200, entetes);
    res.end(JSON.stringify(item));
  });
  return new Promise<{ base: string; lectures: () => number; arreter: () => Promise<void> }>((ok) => {
    serveur.listen(0, "127.0.0.1", () => {
      const a = serveur.address() as { port: number };
      ok({
        base: `http://127.0.0.1:${a.port}/api`,
        lectures: () => servies,
        arreter: () => new Promise((r) => serveur.close(() => r())),
      });
    });
  });
}

describe("la seconde exécution, de bout en bout", () => {
  test("avec --rapide elle reçoit un 304 et ne relit rien", async (ctx) => {
    const db = neuve(ctx);
    const z = await zoteroDEssai();
    ctx.after(() => z.arreter());
    const client = () => new ClientZotero({ bibliotheque: "1", baseLocale: z.base });

    const premier = await importer(db, client(), "1", { ecrire: true });
    assert.equal(premier.citations.creees, 1);
    assert.equal(z.lectures(), 1);
    // Le compteur est noté : c'est ce qui manquait: la table existait, le client savait
    // s'en servir, et personne ne l'écrivait jamais. L'essai qui prouvait le 304 lui
    // passait la version à la main.
    assert.equal(etat(db, "1", "local")?.version, 42);

    const second = await importer(db, client(), "1", { ecrire: true, rapide: true });
    assert.equal(second.annotations, 0, "rien n'est servi, donc rien n'est relu");
    assert.match(second.disparitionsNonComparees ?? "", /rien n'a changé/);
    // Et le prix se dit, daté : sans ça, la détection des disparitions cesse de tourner
    // sans que personne l'ait décidé.
    assert.match(second.disparitionsNonComparees ?? "", /lecture complète date d'aujourd'hui/);
    assert.equal(retrouver(db, "un passage surligné").length, 1, "la citation est intacte");
  });

  test("sans --rapide elle relit tout, et c'est le défaut", async (ctx) => {
    const db = neuve(ctx);
    const z = await zoteroDEssai();
    ctx.after(() => z.arreter());
    const client = () => new ClientZotero({ bibliotheque: "1", baseLocale: z.base });

    await importer(db, client(), "1", { ecrire: true });
    const second = await importer(db, client(), "1", { ecrire: true });
    // La lecture intégrale est le défaut parce qu'elle seule peut conclure sur ce qui a
    // DISPARU de Zotero. La vitesse se demande ; la détection ne s'éteint pas toute seule.
    assert.equal(z.lectures(), 2);
    assert.equal(second.annotations, 1);
    assert.equal(second.disparitionsNonComparees, null, "les disparitions ont été comparées");
  });

  test("une annonce ne note aucun compteur", async (ctx) => {
    const db = neuve(ctx);
    const z = await zoteroDEssai();
    ctx.after(() => z.arreter());
    const client = new ClientZotero({ bibliotheque: "1", baseLocale: z.base });

    // Le défaut qu'il fallait éviter, et il tient à l'ordre seul : noter la version d'une
    // lecture qu'on n'a pas écrite fait repartir l'import suivant de ce point, et il ne
    // redemande JAMAIS ce qui n'a jamais été importé. Une sous-correspondance sans date de
    // péremption. Dans l'autre sens, l'échec est bénin : on relit ce qui était déjà là.
    const r = await importer(db, client, "1");
    assert.equal(r.ecrit, false);
    assert.equal(r.citations.total, 1, "l'annonce voit bien la citation");
    assert.equal(etat(db, "1", "local"), null, "et n'a rien noté");
  });
});
