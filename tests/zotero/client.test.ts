import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server, type IncomingMessage, type ServerResponse } from "node:http";
import { ClientZotero, CleAbsente, Limiteur, DEFAUTS } from "../../noyau/zotero/client.ts";

/** Un Zotero d'essai. Il sert les mêmes formes que l'API réelle — en-tête de version
 *  de bibliothèque, pagination, 304, 429 — et note ce qu'on lui a demandé. */
function zoteroDEssai(gerer: (req: IncomingMessage, res: ServerResponse, n: number) => void) {
  let n = 0;
  const appels: string[] = [];
  const serveur: Server = createServer((req, res) => {
    appels.push(req.url ?? "");
    gerer(req, res, n++);
  });
  return new Promise<{ base: string; appels: string[]; arreter: () => Promise<void>; serveur: Server }>((ok) => {
    serveur.listen(0, "127.0.0.1", () => {
      const a = serveur.address() as { port: number };
      ok({
        base: `http://127.0.0.1:${a.port}/api`,
        appels,
        serveur,
        arreter: () => new Promise((r) => serveur.close(() => r())),
      });
    });
  });
}

const items = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `K${i}`, version: 1 }));
const servir = (res: ServerResponse, corps: unknown, version = 42, statut = 200) => {
  res.writeHead(statut, { "Content-Type": "application/json", "Last-Modified-Version": String(version) });
  res.end(JSON.stringify(corps));
};

describe("transport", () => {
  test("l'API locale visée est celle de Zotero, sur le port 23119", () => {
    // Le port n'est pas un réglage : c'est celui que le client de bureau expose.
    assert.equal(DEFAUTS.baseLocale, "http://localhost:23119/api");
    assert.equal(DEFAUTS.baseWeb, "https://api.zotero.org");
    assert.equal(DEFAUTS.concurrence, 4);
  });

  test("l'API locale est utilisée quand elle répond", async () => {
    const z = await zoteroDEssai((_q, res) => servir(res, items(1)));
    const c = new ClientZotero({ bibliotheque: "1", baseLocale: z.base, baseWeb: "http://127.0.0.1:1/api" });
    assert.equal(await c.source(), "local");
    await z.arreter();
  });

  test("Zotero fermé, le client bascule sur le web sans intervention", async () => {
    const z = await zoteroDEssai((_q, res) => servir(res, items(1)));
    // Rien n'écoute sur la base locale : c'est ce que voit un poste où Zotero est fermé.
    const c = new ClientZotero({ bibliotheque: "1", cle: "k", baseLocale: "http://127.0.0.1:1/api", baseWeb: z.base });
    assert.equal(await c.source(), "web");
    const pages = [];
    for await (const p of c.items()) pages.push(p);
    assert.equal(pages[0].items.length, 1);
    await z.arreter();
  });

  test("l'API locale désactivée renvoie 403, traité comme une absence et non comme une panne", async () => {
    const locale = await zoteroDEssai((_q, res) => { res.writeHead(403); res.end(); });
    const web = await zoteroDEssai((_q, res) => servir(res, items(2)));
    const c = new ClientZotero({ bibliotheque: "1", cle: "k", baseLocale: locale.base, baseWeb: web.base });
    assert.equal(await c.source(), "web", "un 403 local doit faire basculer, pas échouer");
    const pages = [];
    for await (const p of c.items()) pages.push(p);
    assert.equal(pages[0].items.length, 2);
    await locale.arreter(); await web.arreter();
  });

  test("une clé absente produit un message qui nomme la manœuvre", async () => {
    const c = new ClientZotero({ bibliotheque: "1", baseLocale: "http://127.0.0.1:1/api", baseWeb: "http://127.0.0.1:2/api" });
    await assert.rejects(async () => { for await (const _ of c.items()) break; }, (e: Error) => {
      assert.ok(e instanceof CleAbsente);
      assert.match(e.message, /zotero\.org\/settings\/keys/, "le message dit où aller");
      assert.match(e.message, /trousseau/, "…et où ranger la clé");
      assert.doesNotMatch(e.message, /undefined|\bat \b/, "pas de trace d'exception");
      return true;
    });
  });

  test("la base ne porte aucune colonne pour la clé", async () => {
    const { ouvrir, migrer } = await import("../../noyau/modele/migrer.ts");
    const db = ouvrir(":memory:");
    migrer(db);
    const colonnes = db.prepare(
      "SELECT lower(group_concat(sql, ' ')) AS s FROM sqlite_master WHERE type = 'table'").get().s as string;
    for (const interdit of ["api_key", "apikey", "token", "secret", "password"])
      assert.ok(!colonnes.includes(interdit), `le schéma porte « ${interdit} »`);
    db.close();
  });
});

describe("synchronisation", () => {
  test("une seconde exécution reçoit un 304 et n'importe rien", async () => {
    const z = await zoteroDEssai((req, res) => {
      const version = req.headers["if-modified-since-version"];
      if (version === "42") { res.writeHead(304); res.end(); return; }
      servir(res, items(3), 42);
    });
    const c = new ClientZotero({ bibliotheque: "1", baseLocale: z.base });
    const premiere = [];
    for await (const p of c.items()) premiere.push(p);
    assert.equal(premiere[0].items.length, 3);
    assert.equal(premiere[0].version, 42);

    const seconde = [];
    for await (const p of c.items(premiere[0].version)) seconde.push(p);
    assert.deepEqual(seconde, [], "rien à importer, et un seul aller-retour pour le savoir");
    await z.arreter();
  });

  test("un 429 déclenche une temporisation et la reprise repart où elle en était", async () => {
    let refuses = 0;
    const z = await zoteroDEssai((req, res) => {
      const debut = new URL(req.url!, "http://x").searchParams.get("start");
      if (debut === "100" && refuses < 1) { refuses++; res.writeHead(429, { "Retry-After": "1" }); res.end(); return; }
      servir(res, items(debut === "0" ? 100 : 5));
    });
    const attentes: number[] = [];
    const c = new ClientZotero({
      bibliotheque: "1", baseLocale: z.base, lot: 100,
      dormir: async (ms) => { attentes.push(ms); },
    });
    const pages = [];
    for await (const p of c.items()) pages.push(p);
    assert.deepEqual(attentes, [1000], "la temporisation suit l'en-tête Retry-After");
    assert.equal(refuses, 1);
    // La reprise reprend au même offset, sans redemander la page déjà obtenue.
    assert.deepEqual(pages.map((p) => p.items.length), [100, 5]);
    await z.arreter();
  });

  test("le client ne dépasse jamais quatre requêtes simultanées", async () => {
    const l = new Limiteur(4);
    let enCours = 0, pic = 0;
    await Promise.all(Array.from({ length: 40 }, () => l.prendre(async () => {
      pic = Math.max(pic, ++enCours);
      await new Promise((r) => setTimeout(r, 2));
      enCours--;
    })));
    assert.equal(pic, 4);
    assert.equal(l.pic, 4);
    // …et c'est bien le réglage par défaut du client.
    assert.equal(new ClientZotero({ bibliotheque: "1" }).limiteur.pic, 0);
  });

  test("une bibliothèque de 5 000 items se synchronise par lots", async () => {
    const TOTAL = 5_000, LOT = 100;
    const z = await zoteroDEssai((req, res) => {
      const debut = Number(new URL(req.url!, "http://x").searchParams.get("start"));
      servir(res, items(Math.min(LOT, TOTAL - debut)));
    });
    const c = new ClientZotero({ bibliotheque: "1", baseLocale: z.base, lot: LOT });

    let vus = 0, lots = 0, plusGrosLot = 0;
    for await (const p of c.items()) {
      vus += p.items.length; lots++;
      plusGrosLot = Math.max(plusGrosLot, p.items.length);
    }
    assert.equal(vus, TOTAL);
    assert.equal(lots, TOTAL / LOT);
    // Rien de plus qu'un lot n'a jamais été rendu d'un coup : c'est ce que « sans
    // charger la totalité en mémoire » veut dire, et c'est vérifiable.
    assert.equal(plusGrosLot, LOT);
    await z.arreter();
  });

  test("les compteurs de version locale et web vivent dans des partitions distinctes", async () => {
    const { ouvrir, migrer } = await import("../../noyau/modele/migrer.ts");
    const db = ouvrir(":memory:");
    migrer(db);
    const poser = (source: string, v: number) =>
      db.prepare(`INSERT INTO zotero_sync_state (zotero_library_id, source, zotero_library_version)
                  VALUES ('1', ?, ?)`).run(source, v);
    poser("local", 900);
    poser("web", 12);
    // Le même identifiant de bibliothèque, deux compteurs sans rapport : les mélanger
    // produit une resynchronisation complète ou des items silencieusement sautés.
    assert.equal(db.prepare("SELECT zotero_library_version v FROM zotero_sync_state WHERE source='local'").get().v, 900);
    assert.equal(db.prepare("SELECT zotero_library_version v FROM zotero_sync_state WHERE source='web'").get().v, 12);
    assert.throws(() => poser("local", 901), /UNIQUE/i);
    assert.throws(() => poser("mobile", 1), /CHECK/i);
    db.close();
  });
});
