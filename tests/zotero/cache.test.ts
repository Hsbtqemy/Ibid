// ZOT-1 — le cache, et ce que l'invariant 4 promet vraiment.
//
// « Nous en tenons un cache local, daté, en lecture seule, jamais réécrit vers Zotero et
// jamais promu en source de vérité — sans lui, une citation orpheline n'aurait plus de
// source à afficher, et la base serait muette chaque fois que Zotero est fermé hors
// ligne. »
//
// L'invariant énonce deux choses éprouvables, et ni l'une ni l'autre ne l'était : que la
// base parle sans Zotero, et que rien ne remonte vers lui. La seconde était une case
// cochée sur la foi d'une lecture du code.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { rapatrier, csl } from "../../noyau/zotero/cache.ts";
import { ecrireCitation, importer } from "../../noyau/zotero/importer.ts";
import { ClientZotero } from "../../noyau/zotero/client.ts";
import { parVersion } from "../../noyau/modele/saisie.ts";
import { monter } from "../../noyau/rendu/sortie.ts";
import { profil } from "../../noyau/rendu/profils.ts";
import type { Interpretation } from "../../noyau/zotero/annotations.ts";

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const NOTICE = {
  key: "ZHZ33PLC", version: 30,
  data: { key: "ZHZ33PLC", itemType: "book", title: "La République",
          publisher: "Les Belles Lettres", date: "1932" },
  csljson: JSON.stringify([{
    id: "http://zotero.org/users/2979700/items/ZHZ33PLC", type: "book",
    title: "La République", publisher: "Les Belles Lettres",
    issued: { "date-parts": [[1932]] }, author: [{ family: "Platon", given: "" }],
  }]),
};

const CITATION: Interpretation = {
  sorte: "citation", texte: "Représente-toi maintenant", forme: "highlight",
  provenance: "auteur", couleur: null, position: null, ordre: null, page: "76",
  commentaire: null,
};

const STYLE = `<?xml version="1.0" encoding="utf-8"?>
<style xmlns="http://purl.org/net/xbiblio/csl" class="note" version="1.0" default-locale="fr-FR">
  <info><title>Essai note</title><id>urn:essai</id><category citation-format="note"/></info>
  <citation><layout suffix=".">
    <names variable="author"><name and="text" name-as-sort-order="first"/></names>
    <text variable="title" prefix=", « " suffix=" »"/>
    <date variable="issued" prefix=", "><date-part name="year"/></date>
    <group prefix=", "><label variable="locator" form="short"/><text variable="locator" prefix=" "/></group>
  </layout></citation>
  <bibliography><layout><text variable="title"/></layout></bibliography>
</style>`;

describe("la base parle quand Zotero est fermé", () => {
  const avecUneCitation = (ctx: TestContext) => {
    const db = neuve(ctx);
    const { edition } = rapatrier(db, "2979700", "local", NOTICE);
    ecrireCitation(db, "2979700", "A1", CITATION, edition);
    const v = String((db.prepare("SELECT id FROM text_version").get() as { id: unknown }).id);
    return { db, trouvee: parVersion(db, v)! };
  };

  test("une citation nomme sa source sans qu'on ouvre Zotero", (ctx) => {
    const { trouvee } = avecUneCitation(ctx);
    // Aucun client, aucun réseau. C'est la situation que l'invariant nomme, et c'est
    // pour elle que le cache existe — pas pour la vitesse.
    assert.equal(trouvee.source, "La République (Les Belles Lettres, 1932)");
  });

  test("la référence CSL se compose depuis le seul cache", async (ctx) => {
    const { db, trouvee } = avecUneCitation(ctx);
    const sortie = await monter(db, [trouvee], { profil: profil("francais"), styleXml: STYLE });
    // L'auteur, le titre et l'année viennent de la forme CSL gardée au rapatriement.
    // Sans elle il faudrait redemander Zotero pour écrire une note de bas de page, et
    // « citer » deviendrait un geste qui dépend d'un logiciel ouvert.
    assert.match(sortie.rendus[0]!.plat, /Platon/);
    assert.match(sortie.rendus[0]!.plat, /La République/);
    assert.match(sortie.rendus[0]!.plat, /1932/);
    assert.match(sortie.rendus[0]!.plat, /p\. 76/);
    assert.deepEqual(sortie.avis, [], "rien à signaler : la référence est complète");
  });

  test("sans forme CSL, la référence est minimale et le DIT", async (ctx) => {
    const { db, trouvee } = avecUneCitation(ctx);
    db.prepare("UPDATE zotero_item_cache SET csljson = NULL").run();
    const sortie = await monter(db, [trouvee], { profil: profil("francais"), styleXml: STYLE });
    // Une référence appauvrie ne se distingue pas d'une complète à la lecture : c'est
    // l'avis qui fait la différence, et sans lui on citerait de travers sans le savoir.
    assert.equal(sortie.avis.length, 1);
    assert.match(sortie.avis[0]!.message, /n'a pas sa forme CSL en cache/);
  });

  test("un rapatriement sans CSL n'efface pas celui qu'on avait", (ctx) => {
    const db = neuve(ctx);
    rapatrier(db, "2979700", "local", NOTICE);
    // Le même item par un point d'entrée qui ne sert pas le CSL. L'absence vient de la
    // requête, pas de la notice : l'effacer rendrait la base muette pour rien.
    rapatrier(db, "2979700", "local", { key: "ZHZ33PLC", version: 31, data: NOTICE.data });
    assert.equal(csl(db, "2979700", "ZHZ33PLC")?.title, "La République");
    assert.equal(
      (db.prepare("SELECT zotero_item_version v FROM zotero_item_cache").get() as { v: number }).v,
      31, "le reste de la notice se rafraîchit quand même");
  });

  test("un item sans clé est refusé sans rien écrire", (ctx) => {
    const db = neuve(ctx);
    // Ce que cet essai prouve, et rien de plus : le refus tombe AVANT la première
    // écriture. Il passerait donc aussi sans la transaction — c'est dit ici parce qu'une
    // case cochée par un essai qui raisonne à côté est plus dangereuse qu'une case
    // ouverte : elle affirme qu'on a posé la question.
    //
    // Ce que la transaction protège vraiment — une coupure ENTRE l'œuvre et l'édition,
    // qui laisserait une œuvre que rien ne désigne — demande que le processus meure au
    // milieu, et aucun essai de ce dépôt n'y atteint. La garantie est structurelle : les
    // trois écritures sont dans un `BEGIN`, et c'est à la lecture qu'on le vérifie.
    assert.throws(() => rapatrier(db, "2979700", "local", { data: {} }));
    assert.equal((db.prepare("SELECT count(*) n FROM work").get() as { n: number }).n, 0);
    assert.equal((db.prepare("SELECT count(*) n FROM edition").get() as { n: number }).n, 0);
  });

  test("une œuvre et son édition arrivent ensemble, et se tiennent", (ctx) => {
    const db = neuve(ctx);
    const { edition, work } = rapatrier(db, "2979700", "local", NOTICE);
    const l = db.prepare("SELECT work_id w FROM edition WHERE id = ?").get(edition) as { w: string };
    assert.equal(String(l.w), work);
    assert.equal((db.prepare("SELECT count(*) n FROM work").get() as { n: number }).n, 1);
    // Et le second rapatriement du même item n'en crée pas une seconde paire.
    rapatrier(db, "2979700", "local", NOTICE);
    assert.equal((db.prepare("SELECT count(*) n FROM work").get() as { n: number }).n, 1);
    assert.equal((db.prepare("SELECT count(*) n FROM edition").get() as { n: number }).n, 1);
  });
});

/** Un Zotero d'essai qui NOTE la méthode de chaque requête. */
function zoteroQuiEcoute() {
  const methodes: string[] = [];
  const bib = [
    { key: "LIVRE", version: 1, data: { key: "LIVRE", itemType: "book", title: "La République" } },
    { key: "PDF", version: 1, data: { key: "PDF", itemType: "attachment", contentType: "application/pdf", parentItem: "LIVRE" } },
    { key: "A1", version: 1, data: { key: "A1", itemType: "annotation", parentItem: "PDF",
        annotationType: "highlight", annotationText: "un passage surligné", annotationPageLabel: "76" } },
  ];
  const serveur = createServer((req: IncomingMessage, res: ServerResponse) => {
    methodes.push(req.method ?? "?");
    const url = new URL(req.url!, "http://x");
    const entetes = { "Content-Type": "application/json", "Last-Modified-Version": "42" };
    if (url.pathname.endsWith("/items")) {
      const debut = Number(url.searchParams.get("start") ?? 0);
      res.writeHead(200, entetes);
      res.end(JSON.stringify(debut === 0 ? bib : []));
      return;
    }
    const cle = decodeURIComponent(url.pathname.split("/").pop() ?? "");
    const item = bib.find((i) => i.key === cle);
    res.writeHead(item ? 200 : 404, entetes);
    res.end(JSON.stringify(item ?? {}));
  });
  return new Promise<{ base: string; methodes: string[]; arreter: () => Promise<void> }>((ok) => {
    serveur.listen(0, "127.0.0.1", () => {
      const a = serveur.address() as { port: number };
      ok({ base: `http://127.0.0.1:${a.port}/api`, methodes,
           arreter: () => new Promise((r) => serveur.close(() => r())) });
    });
  });
}

describe("rien ne remonte vers Zotero", () => {
  test("un import entier ne fait que des GET", async (ctx) => {
    const db = neuve(ctx);
    const z = await zoteroQuiEcoute();
    ctx.after(() => z.arreter());

    const r = await importer(db, new ClientZotero({ bibliotheque: "1", baseLocale: z.base }),
                             "1", { ecrire: true });
    assert.equal(r.citations.creees, 1, "l'import a bien travaillé");

    // La case « aucune écriture n'est jamais faite dans Zotero » était cochée sur la foi
    // d'une lecture du code. Elle le reste maintenant sur la foi de ce que le serveur a
    // vu : c'est cet essai qui tombera le jour où quelqu'un ajoutera un POST pour une
    // bonne raison — écrire un tag en retour, par exemple — sans voir qu'il touche à
    // l'invariant 4.
    assert.ok(z.methodes.length > 0, "des requêtes ont bien eu lieu");
    assert.deepEqual([...new Set(z.methodes)], ["GET"], z.methodes.join(", "));
  });
});
