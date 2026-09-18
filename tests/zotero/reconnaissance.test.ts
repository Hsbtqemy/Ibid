import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { reconnaitre } from "../../noyau/zotero/reconnaissance.ts";

function zoteroDEssai(gerer: (req: IncomingMessage, res: ServerResponse) => void) {
  const s = createServer(gerer);
  return new Promise<{ base: string; arreter: () => Promise<void> }>((ok) =>
    s.listen(0, "127.0.0.1", () => ok({
      base: `http://127.0.0.1:${(s.address() as { port: number }).port}/api`,
      arreter: () => new Promise((r) => { s.closeAllConnections(); s.close(() => r()); }),
    })));
}

const item = (data: Record<string, unknown>) => ({ key: "K", version: 1, data });
const bibliotheque = (tous: unknown[], declare?: (filtre: string | null) => number) =>
  (req: IncomingMessage, res: ServerResponse) => {
    const p = new URL(req.url!, "http://x").searchParams;
    const debut = Number(p.get("start")), lot = Math.min(Number(p.get("limit")) || 100, 100);
    const entetes: Record<string, string> = {
      "Content-Type": "application/json", "Last-Modified-Version": "7",
    };
    if (declare) entetes["Total-Results"] = String(declare(p.get("itemType")));
    const filtre = p.get("itemType");
    const vus = filtre
      ? tous.filter((i) => (i as { data: { itemType: string } }).data.itemType === filtre)
      : tous;
    res.writeHead(200, entetes);
    res.end(JSON.stringify(vus.slice(debut, debut + lot)));
  };

describe("reconnaissance", () => {
  test("elle compte ce qui décidera de ZOT-2 et de MOD-3", async () => {
    const z = await zoteroDEssai(bibliotheque([
      item({ itemType: "book", title: "La République" }),
      item({ itemType: "attachment", contentType: "application/pdf" }),
      item({ itemType: "attachment", contentType: "application/epub+zip" }),
      item({ itemType: "annotation", annotationType: "highlight", annotationText: "Μετὰ ταῦτα",
             annotationColor: "#ffd400", annotationPageLabel: "273" }),
      item({ itemType: "annotation", annotationType: "highlight", annotationText: "autre",
             annotationColor: "#ffd400", annotationComment: "à vérifier" }),
      item({ itemType: "annotation", annotationType: "note", annotationComment: "note seule",
             annotationColor: "#a28ae5" }),
    ]));
    const c = await reconnaitre({ bibliotheque: "1", baseLocale: z.base });

    assert.equal(c.source, "local");
    assert.equal(c.version, 7);
    assert.equal(c.items, 6);
    assert.equal(c.parType.annotation, 3);
    assert.equal(c.annotations.avecTexte, 2);
    assert.equal(c.annotations.avecLibellePage, 1);
    assert.equal(c.annotations.avecCommentaire, 2);
    assert.equal(c.annotations.couleurs["#ffd400"], 2);
    assert.equal(c.pieces.parFormat["application/pdf"], 1);
    assert.equal(c.annotations.inattendues, 0);
    await z.arreter();
  });

  test("elle compte ce qu'elle ne reconnaît pas, ce qui est le chiffre utile", async () => {
    // Un champ renommé passerait inaperçu si on ne comptait que ce qu'on attend :
    // le mapping serait faux et le compte rendu rassurant.
    const z = await zoteroDEssai(bibliotheque([
      item({ itemType: "annotation", annotationType: "highlight", annotationText: "connue" }),
      item({ itemType: "annotation", highlightText: "champ d'un autre nom" }),
    ]));
    const c = await reconnaitre({ bibliotheque: "1", baseLocale: z.base });
    assert.equal(c.annotations.total, 2);
    assert.equal(c.annotations.inattendues, 1);
    await z.arreter();
  });

  test("une reprise repart de zéro plutôt que d'additionner deux états", async () => {
    let version = 10;
    const tous = Array.from({ length: 250 }, () => item({ itemType: "book" }));
    const z = await zoteroDEssai((req, res) => {
      if (Number(new URL(req.url!, "http://x").searchParams.get("start")) === 100 && version === 10) version = 11;
      const p = new URL(req.url!, "http://x").searchParams;
      const debut = Number(p.get("start")), lot = Math.min(Number(p.get("limit")) || 100, 100);
      res.writeHead(200, { "Content-Type": "application/json", "Last-Modified-Version": String(version) });
      res.end(JSON.stringify(tous.slice(debut, debut + lot)));
    });
    const c = await reconnaitre({ bibliotheque: "1", baseLocale: z.base });
    assert.equal(c.reprises, 1);
    // Sans remise à zéro, la passe abandonnée s'ajoutait à la bonne et le compte
    // rendu annonçait plus d'items que la bibliothèque n'en contient.
    assert.equal(c.items, 250);
    await z.arreter();
  });
});

describe("ce que l'API déclare", () => {
  test("le compte déclaré distingue « la bibliothèque n'en a pas » de « on n'en voit pas »", async () => {
    const tous = [
      item({ itemType: "book" }),
      item({ itemType: "annotation", annotationType: "highlight", annotationText: "x" }),
    ];
    const z = await zoteroDEssai(bibliotheque(tous, (f) => (f === "annotation" ? 1 : 2)));
    const c = await reconnaitre({ bibliotheque: "1", baseLocale: z.base });
    assert.equal(c.declare.items, 2);
    assert.equal(c.declare.annotations, 1);
    assert.equal(c.annotations.total, c.declare.annotations);
    await z.arreter();
  });

  test("une lecture incomplète se voit, au lieu de passer pour un compte juste", async () => {
    // L'API déclare plus d'items que la pagination n'en a rendus : c'est le seul
    // moyen de distinguer une bibliothèque courte d'une lecture tronquée.
    const z = await zoteroDEssai(bibliotheque([item({ itemType: "book" })], () => 99));
    const c = await reconnaitre({ bibliotheque: "1", baseLocale: z.base });
    assert.equal(c.items, 1);
    assert.equal(c.declare.items, 99);
    assert.notEqual(c.items, c.declare.items);
    await z.arreter();
  });
});
