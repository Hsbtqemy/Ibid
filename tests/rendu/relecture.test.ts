// IHM-1 — relire le document d'un travail.
//
// Ce qu'on éprouve : un usage est « cité » quand le document cite SA notice à SA page, et
// seulement alors ; même notice, autre page, il est « peut-être cité », à part ; et les
// ouvrages cités dont Ibid n'a rien sont nommés. Une notice de groupe ne se confond pas
// avec la même clé de la bibliothèque personnelle.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { creerCollection, citer } from "../../noyau/modele/collections.ts";
import { rapatrier } from "../../noyau/zotero/cache.ts";
import { nommerEdition } from "../../noyau/modele/editions.ts";
import { decrireLeLivre, noticeDuLivre } from "../../noyau/modele/publication.ts";
import { docx } from "../../noyau/rendu/docx.ts";
import { codeDeChamp } from "../../noyau/rendu/champ.ts";
import { relireLeTravail, lieuComparable, garderLaRelecture, relectureGardee, trancherLApprochant } from "../../noyau/rendu/relecture.ts";
import { traiter } from "../../coques/web/api.ts";

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const URI = (type: string, bib: string, cle: string) => `http://zotero.org/${type}/${bib}/items/${cle}`;
const NOTICE = (key: string, title: string) => ({ key, version: 1, data: { key, itemType: "book", title } });

/** Un champ comme nos exports l'écrivent : l'URI de la notice dans l'`id`. */
const champ = (n: number, uri: string, titre: string, locator?: string) => codeDeChamp({
  item: { id: uri, type: "book", title: titre }, ...(locator ? { locator, label: "page" } : {}),
  noteIndex: n, rtf: titre, texte: titre,
}, `c-${n}`);

/** Un travail de quatre usages : deux sur la République (p. 274 et p. 275), un sur les
 *  Lois du groupe (p. 12), un sans source. */
function travail(db: ReturnType<typeof ouvrir>) {
  const rep = rapatrier(db, "2979700", "local", NOTICE("REP1932", "La République"));
  const lois = rapatrier(db, "4321", "local", NOTICE("LOIS1951", "Les Lois"), "groups");
  const c = creerCollection(db, "Chapitre II");
  const usage = (texte: string, o: { edition?: string; page?: string } = {}) => {
    const s = saisir(db, { texte, langue: "fr", ...(o.edition ? { edition: o.edition } : {}),
      ...(o.page ? { locator: o.page, typeLocator: "page" as const } : {}) });
    return citer(db, { collection: c.id, passage: s.passage, versions: [s.version] }).id;
  };
  return {
    c,
    a274: usage("la caverne", { edition: rep.edition, page: "274" }),
    a275: usage("la ligne", { edition: rep.edition, page: "275" }),
    lois12: usage("les lois", { edition: lois.edition, page: "12" }),
    sans: usage("sans source"),
  };
}

describe("relire le document d'un travail", () => {
  test("même notice et même page : citée ; même notice, autre page : peut-être, à part", (ctx) => {
    const db = neuve(ctx);
    const t = travail(db);
    const octets = docx([
      { html: "un", langue: "fr", note: "Rép.", champ: champ(1, URI("users", "2979700", "REP1932"), "La République", "p. 274") },
      { html: "deux", langue: "fr", note: "Rép.", champ: champ(2, URI("users", "2979700", "REP1932"), "La République", "280") },
    ]);
    const r = relireLeTravail(db, t.c.id, octets);
    assert.equal(r.champs, 2);
    assert.deepEqual(r.citees, [t.a274]);
    assert.deepEqual(r.peutEtre.map((p) => [p.usage, p.page]), [[t.a275, "275"]]);
    assert.deepEqual(r.peutEtre[0]!.lieuxDuDocument.sort(), ["280", "p. 274"]);
    assert.deepEqual(r.absentes, []);
  });

  test("la même clé dans la bibliothèque personnelle ne cite pas la notice du groupe", (ctx) => {
    const db = neuve(ctx);
    const t = travail(db);
    const r = relireLeTravail(db, t.c.id, docx([
      { html: "x", langue: "fr", note: "Lois", champ: champ(1, URI("users", "4321", "LOIS1951"), "Les Lois", "12") },
    ]));
    assert.deepEqual(r.citees, []);
    assert.deepEqual(r.peutEtre, []);
    const r2 = relireLeTravail(db, t.c.id, docx([
      { html: "x", langue: "fr", note: "Lois", champ: champ(1, URI("groups", "4321", "LOIS1951"), "Les Lois", "12") },
    ]));
    assert.deepEqual(r2.citees, [t.lois12]);
  });

  test("un ouvrage cité dont Ibid n'a rien est nommé ; un ouvrage sans URI n'est pas donné pour absent", (ctx) => {
    const db = neuve(ctx);
    const t = travail(db);
    const r = relireLeTravail(db, t.c.id, docx([
      { html: "x", langue: "fr", note: "V.", champ: champ(1, URI("users", "2979700", "VER1965"), "Mythe et pensée", "12") },
      { html: "y", langue: "fr", note: "?", champ: codeDeChamp({ item: { id: 7, type: "book", title: "Sans URI" }, noteIndex: 2, rtf: "", texte: "" }, "c-2") },
    ]));
    assert.deepEqual(r.absentes.map((a) => a.titre), ["Mythe et pensée"]);
  });

  test("un livre nommé à la main se reconnaît dans le document qu'Ibid a exporté", async (ctx) => {
    const db = neuve(ctx);
    const livre = nommerEdition(db, "Du côté de chez Swann", null);
    decrireLeLivre(db, livre, { editeur: "Gallimard" });
    const c = creerCollection(db, "Chapitre I");
    const usage = (texte: string, page: string) => {
      const s = saisir(db, { texte, langue: "fr", edition: livre, locator: page, typeLocator: "page" });
      return citer(db, { collection: c.id, passage: s.passage, versions: [s.version] }).id;
    };
    const p3 = usage("Longtemps", "3"), p12 = usage("Une heure n'est pas qu'une heure", "12");
    const item = noticeDuLivre(db, livre)!;
    const r = relireLeTravail(db, c.id, docx([{ html: "x", langue: "fr", note: "Swann", champ: codeDeChamp({
      item, locator: "3", label: "page", noteIndex: 1, rtf: "", texte: "" }, "c-1") }]));
    assert.deepEqual(r.citees, [p3]);
    assert.deepEqual(r.peutEtre.map((p) => p.usage), [p12]);
    assert.deepEqual(r.absentes, []);
  });

  test("un lieu se compare sans « p. », sans espaces et quel que soit le tiret", () => {
    assert.equal(lieuComparable("p. 274"), "274");
    assert.equal(lieuComparable("pp. 274–275"), "274-275");
    assert.equal(lieuComparable(" 274 - 275 "), "274-275");
    assert.equal(lieuComparable(null), "");
  });
});

describe("la relecture par la couture", () => {
  const relire = (db: ReturnType<typeof ouvrir>, travail: string, corps: unknown, extra = "") => traiter(db, {
    methode: "POST", chemin: "/api/travail/relire",
    parametres: new URLSearchParams(`travail=${travail}${extra}`), corps,
  });

  test("le document arrive en octets, et la réponse dit ce qui est cité", async (ctx) => {
    const db = neuve(ctx);
    const t = travail(db);
    const r = await relire(db, t.c.id, docx([
      { html: "un", langue: "fr", note: "Rép.", champ: champ(1, URI("users", "2979700", "REP1932"), "La République", "274") },
    ]));
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    assert.deepEqual((r.corps as { citees: string[] }).citees, [t.a274]);
  });

  test("rien, un fichier qui n'est pas un .docx ou un champ inconnu : un refus en phrase", async (ctx) => {
    const db = neuve(ctx);
    const t = travail(db);
    assert.equal((await relire(db, t.c.id, new Uint8Array())).statut, 400);
    const pasUnDocx = await relire(db, t.c.id, new TextEncoder().encode("bonjour"));
    assert.equal(pasUnDocx.statut, 400);
    assert.match(JSON.stringify(pasUnDocx.corps), /document Word/);
    assert.equal((await relire(db, t.c.id, new Uint8Array([1]), "&ecrire=oui")).statut, 400);
    assert.equal((await relire(db, "inconnu", new Uint8Array([1]))).statut, 400);
  });
});

describe("la relecture gardée", () => {
  const poste = (db: ReturnType<typeof ouvrir>, chemin: string, corps: unknown) =>
    traiter(db, { methode: "POST", chemin, parametres: new URLSearchParams(), corps });
  const docRep = () => docx([
    { html: "un", langue: "fr", note: "Rép.", champ: champ(1, URI("users", "2979700", "REP1932"), "La République", "274") },
    { html: "deux", langue: "fr", note: "Rép.", champ: champ(2, URI("users", "2979700", "REP1932"), "La République", "280") },
  ]);

  test("relire la garde ; /api/travail la rend ; trancher et oublier passent la couture", async (ctx) => {
    const db = neuve(ctx);
    const t = travail(db);
    const r = await traiter(db, { methode: "POST", chemin: "/api/travail/relire",
      parametres: new URLSearchParams(`travail=${t.c.id}&nom=chapitre-II.docx`), corps: docRep() });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));

    const lu = async () => (await traiter(db, { methode: "GET", chemin: "/api/travail",
      parametres: new URLSearchParams(`id=${t.c.id}`) })).corps as { relecture: { nom: string; citees: string[]; peutEtre: Array<{ usage: string }>; confirmees: string[]; refusees: string[] } | null };
    const g = (await lu()).relecture!;
    assert.equal(g.nom, "chapitre-II.docx");
    assert.deepEqual(g.citees, [t.a274]);
    assert.deepEqual(g.peutEtre.map((p) => p.usage), [t.a275]);

    assert.equal((await poste(db, "/api/travail/trancher", { travail: t.c.id, usage: t.a275, citee: true })).statut, 200);
    assert.deepEqual((await lu()).relecture!.confirmees, [t.a275]);
    // On revient sur sa décision : le verdict se remplace, il ne s'ajoute pas.
    await poste(db, "/api/travail/trancher", { travail: t.c.id, usage: t.a275, citee: false });
    assert.deepEqual([(await lu()).relecture!.confirmees, (await lu()).relecture!.refusees], [[], [t.a275]]);

    // Ce qui n'est pas de l'approchant ne se tranche pas, et un verdict se dit.
    assert.equal((await poste(db, "/api/travail/trancher", { travail: t.c.id, usage: t.a274, citee: true })).statut, 400);
    assert.equal((await poste(db, "/api/travail/trancher", { travail: t.c.id, usage: t.a275 })).statut, 400);

    // Relire de nouveau emporte les verdicts.
    await traiter(db, { methode: "POST", chemin: "/api/travail/relire",
      parametres: new URLSearchParams(`travail=${t.c.id}&nom=v2.docx`), corps: docRep() });
    assert.deepEqual([(await lu()).relecture!.nom, (await lu()).relecture!.refusees], ["v2.docx", []]);

    assert.equal((await poste(db, "/api/travail/oublier-relecture", { travail: t.c.id })).statut, 200);
    assert.equal((await lu()).relecture, null);
    assert.equal((await poste(db, "/api/travail/trancher", { travail: t.c.id, usage: t.a275, citee: true })).statut, 400,
      "sans relecture, rien à trancher");
  });

  test("supprimer un usage emporte son verdict", (ctx) => {
    const db = neuve(ctx);
    const t = travail(db);
    garderLaRelecture(db, t.c.id, "x.docx", relireLeTravail(db, t.c.id, docRep()));
    trancherLApprochant(db, t.c.id, t.a275, true);
    db.prepare("DELETE FROM passage_use_version WHERE use_id = ?").run(t.a275);
    db.prepare("DELETE FROM passage_use WHERE id = ?").run(t.a275);
    assert.deepEqual(relectureGardee(db, t.c.id)!.confirmees, []);
  });
});
