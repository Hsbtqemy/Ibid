import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server, type IncomingMessage, type ServerResponse } from "node:http";
import { ClientZotero, CleAbsente, Limiteur, DEFAUTS, BibliothequeMouvante, expliquer, verifierBibliotheque, BibliothequeInvalide } from "../../noyau/zotero/client.ts";
import { csljson, csljsonJoint } from "../../noyau/zotero/csljson.ts";
import { premier } from "../seul.ts";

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
const parametre = (req: IncomingMessage, nom: string) =>
  Number(new URL(req.url!, "http://x").searchParams.get(nom));

/** Une bibliothèque BORNÉE, paginée comme l'API réelle — qui sert au plus 100 items
 *  quoi qu'on demande, et une page vide une fois au bout. Un stub qui servirait
 *  toujours la même page ferait tourner le client sans fin, et c'est exactement ce que
 *  la vraie API ne fait pas. */
const bibliotheque = (total: number, version = 42) => (req: IncomingMessage, res: ServerResponse) => {
  const debut = parametre(req, "start");
  const demande = Math.min(parametre(req, "limit") || 100, 100);
  servir(res, items(Math.max(0, Math.min(demande, total - debut))), version);
};

describe("transport", () => {
  test("l'API locale visée est celle de Zotero, sur le port 23119", () => {
    // Le port n'est pas un réglage : c'est celui que le client de bureau expose.
    // 127.0.0.1 et non « localhost » : sur Windows celui-ci se résout d'abord en ::1,
    // et l'API locale de Zotero se perdait sans que rien ne dise pourquoi.
    assert.equal(DEFAUTS.baseLocale, "http://127.0.0.1:23119/api");
    assert.equal(DEFAUTS.baseWeb, "https://api.zotero.org");
    assert.equal(DEFAUTS.concurrence, 4);
  });

  test("l'API locale est utilisée quand elle répond", async () => {
    const z = await zoteroDEssai(bibliotheque(1));
    const c = new ClientZotero({ bibliotheque: "1", baseLocale: z.base, baseWeb: "http://127.0.0.1:1/api" });
    assert.equal(await c.source(), "local");
    await z.arreter();
  });

  test("Zotero fermé, le client bascule sur le web sans intervention", async () => {
    const z = await zoteroDEssai(bibliotheque(1));
    // Rien n'écoute sur la base locale : c'est ce que voit un poste où Zotero est fermé.
    const c = new ClientZotero({ bibliotheque: "1", cle: "k", baseLocale: "http://127.0.0.1:1/api", baseWeb: z.base });
    assert.equal(await c.source(), "web");
    const pages = [];
    for await (const p of c.items()) pages.push(p);
    assert.equal(premier(pages, "page").items.length, 1);
    await z.arreter();
  });

  test("l'API locale désactivée renvoie 403, traité comme une absence et non comme une panne", async () => {
    const locale = await zoteroDEssai((_q, res) => { res.writeHead(403); res.end(); });
    const web = await zoteroDEssai(bibliotheque(2));
    const c = new ClientZotero({ bibliotheque: "1", cle: "k", baseLocale: locale.base, baseWeb: web.base });
    assert.equal(await c.source(), "web", "un 403 local doit faire basculer, pas échouer");
    const pages = [];
    for await (const p of c.items()) pages.push(p);
    assert.equal(premier(pages, "page").items.length, 2);
    await locale.arreter(); await web.arreter();
  });

  test("une clé absente dit ce qui a été CONSTATÉ, pas une cause supposée", async () => {
    const c = new ClientZotero({ bibliotheque: "1", baseLocale: "http://127.0.0.1:59998/api", baseWeb: "http://127.0.0.1:59999/api" });
    await assert.rejects(async () => { for await (const _ of c.items()) break; }, (e: Error) => {
      assert.ok(e instanceof CleAbsente);
      assert.match(e.message, /rien n'écoute/, "le constat, pas une supposition");
      assert.match(e.message, /Zotero n'est pas lancé/);
      assert.match(e.message, /zotero\.org\/settings\/keys/, "puis la manœuvre");
      assert.match(e.message, /SITACION_ZOTERO_KEY/);
      assert.doesNotMatch(e.message, /undefined|\bat \b/, "pas de trace d'exception");
      return true;
    });
  });

  test("chaque façon de perdre l'API locale se dit différemment", async () => {
    const cas: Array<[string, (req: IncomingMessage, res: ServerResponse) => void, RegExp]> = [
      ["désactivée", (_q, res) => { res.writeHead(403); res.end(); }, /désactivée.*Paramètres/s],
      ["identifiant faux", (_q, res) => { res.writeHead(404); res.end(); }, /identifiant de bibliothèque/],
      ["port occupé", () => { /* accepte et se tait */ }, /ne répond pas.*autre programme/s],
    ];
    for (const [nom, gerer, attendu] of cas) {
      const z = await zoteroDEssai(gerer);
      const c = new ClientZotero({ bibliotheque: "1", baseLocale: z.base, delai: 300 });
      assert.equal(await c.source(), "web", nom);
      assert.match(expliquer(c.raison, c.baseLocale), attendu, nom);
      await z.arreter();
    }
  });

  test("la base ne porte aucune colonne pour la clé", async () => {
    const { ouvrir, migrer } = await import("../../noyau/modele/migrer.ts");
    const db = ouvrir(":memory:");
    migrer(db);
    const colonnes = db.prepare(
      "SELECT lower(group_concat(sql, ' ')) AS s FROM sqlite_master WHERE type = 'table'").get()!.s as string;
    for (const interdit of ["api_key", "apikey", "token", "secret", "password"])
      assert.ok(!colonnes.includes(interdit), `le schéma porte « ${interdit} »`);
    db.close();
  });
});

describe("synchronisation", () => {
  test("une seconde exécution reçoit un 304 et n'importe rien", async () => {
    const servirBibliotheque = bibliotheque(3);
    const z = await zoteroDEssai((req, res) => {
      if (req.headers["if-modified-since-version"] === "42") { res.writeHead(304); res.end(); return; }
      servirBibliotheque(req, res);
    });
    const c = new ClientZotero({ bibliotheque: "1", baseLocale: z.base });
    const premiere = [];
    for await (const p of c.items()) premiere.push(p);
    assert.equal(premier(premiere, "page").items.length, 3);
    assert.equal(premier(premiere, "page").version, 42);

    const seconde = [];
    for await (const p of c.items(premier(premiere, "page").version)) seconde.push(p);
    assert.deepEqual(seconde, [], "rien à importer, et un seul aller-retour pour le savoir");
    await z.arreter();
  });

  test("un 429 déclenche une temporisation et la reprise repart où elle en était", async () => {
    let refuses = 0;
    const servirBibliotheque = bibliotheque(105);
    const z = await zoteroDEssai((req, res) => {
      if (parametre(req, "start") === 100 && refuses < 1) {
        refuses++; res.writeHead(429, { "Retry-After": "1" }); res.end(); return;
      }
      servirBibliotheque(req, res);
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
    assert.equal(DEFAUTS.concurrence, 4);
  });

  test("une bibliothèque de 5 000 items se synchronise par lots", async () => {
    const TOTAL = 5_000, LOT = 100;
    const z = await zoteroDEssai(bibliotheque(TOTAL));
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
    assert.equal(db.prepare("SELECT zotero_library_version v FROM zotero_sync_state WHERE source='local'").get()!.v, 900);
    assert.equal(db.prepare("SELECT zotero_library_version v FROM zotero_sync_state WHERE source='web'").get()!.v, 12);
    assert.throws(() => poser("local", 901), /UNIQUE/i);
    assert.throws(() => poser("mobile", 1), /CHECK/i);
    db.close();
  });
});

// Trouvés en relisant le client : trois façons d'importer moins que la bibliothèque,
// ou de ne rien importer du tout, sans que rien ne le dise.
describe("ce que la relecture a fermé", () => {
  test("demander des lots plus gros que le plafond de l'API n'ampute plus la bibliothèque", async () => {
    const TOTAL = 450;
    const z = await zoteroDEssai(bibliotheque(TOTAL));
    // L'API sert au plus 100 items quoi qu'on demande. Le client s'arrêtait à la
    // première page « plus courte que demandé » : 450 items dans Zotero, 100 importés.
    const c = new ClientZotero({ bibliotheque: "1", baseLocale: z.base, lot: 500 });
    let vus = 0;
    for await (const p of c.items()) vus += p.items.length;
    assert.equal(vus, TOTAL);
    await z.arreter();
  });

  test("une bibliothèque qui bouge pendant la lecture fait recommencer, et ça se voit", async () => {
    let version = 100;
    const z = await zoteroDEssai((req, res) => {
      // Quelqu'un ajoute un item entre deux pages : les offsets ne désignent plus les
      // mêmes items, et la suite de la pagination sauterait des entrées.
      if (parametre(req, "start") === 100 && version === 100) version = 101;
      bibliotheque(250, version)(req, res);
    });
    const c = new ClientZotero({ bibliotheque: "1", baseLocale: z.base, lot: 100 });
    const pages = [];
    for await (const p of c.items()) pages.push(p);

    const reprises = Math.max(...pages.map((p) => p.reprise));
    assert.equal(reprises, 1, "la lecture a recommencé une fois");
    const derniere = pages.filter((p) => p.reprise === reprises);
    assert.equal(new Set(derniere.map((p) => p.version)).size, 1, "la passe retenue est cohérente");
    assert.equal(derniere.reduce((n, p) => n + p.items.length, 0), 250, "et complète");
    await z.arreter();
  });

  test("une bibliothèque qui bouge sans cesse est signalée plutôt que tronquée", async () => {
    let version = 100;
    const z = await zoteroDEssai((req, res) => {
      if (parametre(req, "start") === 100) version++;
      bibliotheque(250, version)(req, res);
    });
    const c = new ClientZotero({ bibliotheque: "1", baseLocale: z.base, lot: 100 });
    await assert.rejects(async () => { for await (const _ of c.items()) { /* vide */ } },
      (e: Error) => {
        assert.ok(e instanceof BibliothequeMouvante);
        assert.match(e.message, /réessayer/);
        return true;
      });
    await z.arreter();
  });

  test("un service muet sur le port local ne suspend pas la synchronisation", async () => {
    // Un autre programme peut écouter sur 23119, accepter la connexion et ne jamais
    // répondre. Sans délai de garde, la sonde pendait avant même le premier item.
    const muet = await zoteroDEssai(() => { /* accepte et se tait */ });
    const web = await zoteroDEssai(bibliotheque(2));
    const c = new ClientZotero({ bibliotheque: "1", cle: "k", baseLocale: muet.base, baseWeb: web.base, delai: 300 });
    const depart = Date.now();
    assert.equal(await c.source(), "web");
    assert.ok(Date.now() - depart < 3_000, "la bascule doit venir du délai de garde, pas d'un abandon");
    await muet.arreter(); await web.arreter();
  });

  test("un Retry-After démesuré est plafonné", async () => {
    let refuse = false;
    const servirBibliotheque = bibliotheque(2);
    const z = await zoteroDEssai((req, res) => {
      // Ne pas refuser la sonde de détection, qui demande un seul item : c'est la
      // première page réelle qu'on veut voir limitée.
      if (!refuse && parametre(req, "limit") > 1) {
        refuse = true; res.writeHead(429, { "Retry-After": "86400" }); res.end(); return;
      }
      servirBibliotheque(req, res);
    });
    const attentes: number[] = [];
    const c = new ClientZotero({ bibliotheque: "1", baseLocale: z.base, dormir: async (ms) => { attentes.push(ms); } });
    for await (const _ of c.items()) { /* vide */ }
    assert.deepEqual(attentes, [60_000], "une journée d'attente annoncée ne suspend pas la session pour la journée");
    await z.arreter();
  });

  test("le plafond de concurrence tient sur de vraies requêtes, pas seulement sur le limiteur", async () => {
    let enVol = 0, pic = 0;
    const z = await zoteroDEssai(async (req, res) => {
      pic = Math.max(pic, ++enVol);
      await new Promise((r) => setTimeout(r, 15));
      enVol--;
      bibliotheque(1)(req, res);
    });
    const c = new ClientZotero({ bibliotheque: "1", baseLocale: z.base });
    // Dix parcours en parallèle à travers le même client : c'est le limiteur partagé
    // qui doit tenir, pas la pagination qui est séquentielle par nature.
    await Promise.all(Array.from({ length: 10 }, async () => {
      for await (const _ of c.items()) { /* vide */ }
    }));
    assert.ok(pic <= 4, `pic observé côté serveur : ${pic}`);
    await z.arreter();
  });
});

describe("ce qu'une bibliothèque réelle a montré", () => {
  test("un compteur qui recule fait tout relire, au lieu de rendre le vide", async () => {
    // Mesuré : 8030, puis 24 après une mise à jour majeure de Zotero, qui migre la
    // base locale et redémarre son compteur. Ce n'est pas une anomalie : c'est ce qui
    // arrive à tout le monde à chaque mise à jour, et s'arrêter là coûterait des
    // citations là où relire ne coûte que du temps.
    const z = await zoteroDEssai(bibliotheque(3, 24));
    const c = new ClientZotero({ bibliotheque: "1", baseLocale: z.base });
    const pages = [];
    for await (const p of c.items(8030)) pages.push(p);

    assert.equal(pages.reduce((n, p) => n + p.items.length, 0), 3, "tout est relu");
    assert.ok(pages.every((p) => p.integral), "et la lecture se dit intégrale");
    assert.deepEqual(c.recul, { stocke: 8030, annonce: 24 });
    // Le curseur n'a servi qu'à une requête — celle qui a révélé le recul. Tout ce
    // qui suit relit sans lui. (Le premier appel est la sonde de détection.)
    assert.equal(z.appels.filter((u) => u.includes("since=")).length, 1);
    assert.ok(!z.appels.at(-1)!.includes("since="));
    await z.arreter();
  });

  test("un compteur qui avance, ou qui n'a pas bougé, reste normal", async () => {
    const z = await zoteroDEssai(bibliotheque(3, 8031));
    const c = new ClientZotero({ bibliotheque: "1", baseLocale: z.base });
    let vus = 0;
    for await (const p of c.items(8030)) { vus += p.items.length; assert.ok(!p.integral); }
    assert.equal(vus, 3);
    assert.equal(c.recul, null);
    await z.arreter();
  });
});

describe("l'identifiant de bibliothèque", () => {
  test("un identifiant qui n'est pas un nombre se refuse avant toute requête", () => {
    // Le cas vécu : un exemple copié tel quel. L'API locale répondait 400, ce qui
    // ressemblait à une API indisponible, et le message envoyait créer une clé web —
    // dont on n'a pas besoin, et qui n'aurait rien changé puisque zotero.org aurait
    // refusé le même identifiant.
    assert.equal(verifierBibliotheque("12345"), null);
    for (const mauvais of ["TON_ID", "", "12 345", "users/12345", "-1", "12.5"]) {
      const plainte = verifierBibliotheque(mauvais);
      assert.ok(plainte, `« ${mauvais} » aurait dû être refusé`);
      assert.match(plainte, /nombre/);
    }
    // `0` est un nombre, et c'est pourtant le piège : l'API locale n'accepte que lui
    // pour la bibliothèque personnelle, et zotero.org l'ignore. Accepté ici, il
    // marcherait Zotero ouvert et casserait la bascule web sans prévenir.
    const zero = verifierBibliotheque("0");
    assert.ok(zero);
    assert.match(zero, /numéro de compte/);
    // Un groupe garde son numéro des deux côtés : rien à traduire, rien à interdire.
    assert.equal(verifierBibliotheque("12345", "groups"), null);
  });

  test("le client refuse d'être construit dessus", () => {
    // Refuser à la construction et non à la première requête : sinon la panne
    // survient au milieu d'un parcours, loin de sa cause.
    assert.throws(() => new ClientZotero({ bibliotheque: "TON_ID" }), BibliothequeInvalide);
  });

  test("400 sur l'API locale n'est pas une absence d'API locale", () => {
    // L'API a répondu : c'est la requête qu'elle refuse. Dire « injoignable » ou
    // proposer une clé enverrait chercher au mauvais endroit.
    const m = expliquer({ type: "statut", code: 400 }, "http://127.0.0.1:23119/api");
    assert.match(m, /fonctionne/);
    assert.match(m, /refuse cette bibliothèque/);
  });
});

describe("une requête brute, pour les formats qu'on ne modélise pas", () => {
  test("elle passe par le limiteur et porte ses paramètres", async () => {
    const vus: string[] = [];
    const z = await zoteroDEssai((req, res) => {
      vus.push(req.url ?? "");
      res.writeHead(200, { "Content-Type": "application/json", "Last-Modified-Version": "1" });
      res.end(JSON.stringify([{ id: "ABCD", type: "book", title: "La République" }]));
    });
    const c = new ClientZotero({ bibliotheque: "2979700", baseLocale: z.base });
    const r = await csljson(c, "ABCD");
    assert.deepEqual(r, [{ id: "ABCD", type: "book", title: "La République" }]);
    assert.ok(vus.some((u) => u.includes("format=csljson")), `urls vues : ${vus}`);
    assert.ok(vus.some((u) => u.includes("/users/2979700/items/ABCD")), `urls vues : ${vus}`);
    // Le contournement du limiteur est le défaut qu'on a déjà payé une fois : une
    // requête qui ne passe pas par lui n'est pas comptée, et c'est toujours celle-là
    // qui fait dépasser le plafond.
    assert.ok(c.limiteur.pic <= 4, `pic : ${c.limiteur.pic}`);
    await z.arreter();
  });

  test("un refus se dit avec son code et son adresse", async () => {
    const z = await zoteroDEssai((req, res) => {
      // La sonde réussit, la requête brute échoue : c'est le cas d'un format que
      // l'API ne sait pas produire, et il ne doit pas passer pour une absence d'API.
      if (!req.url?.includes("format=")) {
        res.writeHead(200, { "Content-Type": "application/json", "Last-Modified-Version": "1" });
        res.end("[]");
        return;
      }
      res.writeHead(400, { "Content-Type": "text/plain" });
      res.end("Invalid format");
    });
    const c = new ClientZotero({ bibliotheque: "2979700", baseLocale: z.base });
    await assert.rejects(() => csljson(c, "ABCD"), /Zotero 400/);
    await z.arreter();
  });

  test("la voie jointe demande une NOTICE, pas le premier item venu", async () => {
    // Le premier essai réel est tombé sur une annotation : pas de forme
    // bibliographique, donc un CSL-JSON vide, donc un faux « ça ne marche pas ».
    const vus: string[] = [];
    const z = await zoteroDEssai((req, res) => {
      vus.push(new URL(req.url!, "http://x").pathname);
      res.writeHead(200, { "Content-Type": "application/json", "Last-Modified-Version": "1" });
      res.end("[]");
    });
    const c = new ClientZotero({ bibliotheque: "2979700", baseLocale: z.base });
    await csljsonJoint(c);
    assert.ok(vus.some((u) => u.endsWith("/items/top")), `chemins vus : ${vus}`);
    // Avec une clé, on demande exactement celle-là et rien d'autre.
    vus.length = 0;
    await csljsonJoint(c, "524CNHQ9");
    assert.ok(vus.some((u) => u.endsWith("/items/524CNHQ9")), `chemins vus : ${vus}`);
    await z.arreter();
  });

  test("sans clé, elle prend la première notice venue", async () => {
    const vus: string[] = [];
    const z = await zoteroDEssai((req, res) => {
      vus.push(req.url ?? "");
      res.writeHead(200, { "Content-Type": "application/json", "Last-Modified-Version": "1" });
      res.end("[]");
    });
    const c = new ClientZotero({ bibliotheque: "2979700", baseLocale: z.base });
    await csljson(c);
    // La question porte sur la FORME de la réponse : aller chercher une clé dans
    // Zotero pour l'obtenir était une friction sans objet.
    const q = vus.find((u) => u.includes("format=csljson"));
    assert.ok(q, `urls vues : ${vus}`);
    assert.ok(q.includes("limit=1"), q);
    assert.ok(!/items\/[A-Z0-9]+\?/.test(q), `une clé s'est glissée dans ${q}`);
    await z.arreter();
  });
});

describe("le nom de la bibliothèque dans l'URL", () => {
  test("c'est celui qu'on nous a donné, y compris en local", async () => {
    // Il a été traduit en `users/0` un moment, parce que l'API locale accepte ce nom.
    // C'était une faute : elle accepte aussi le vrai numéro et refuse tout autre,
    // donc elle VALIDE l'identifiant. Traduire, c'était lui retirer ce contrôle — et
    // une faute de frappe dans le numéro a effectivement rempli une base sous une
    // identité qui n'existait nulle part, sans que rien ne s'en aperçoive.
    const vus: string[] = [];
    const z = await zoteroDEssai((req, res) => {
      vus.push(new URL(req.url!, "http://x").pathname);
      res.writeHead(200, { "Content-Type": "application/json", "Last-Modified-Version": "1" });
      res.end("[]");
    });
    const c = new ClientZotero({ bibliotheque: "2979700", baseLocale: z.base });
    for await (const _ of c.items()) { /* une seule page, vide */ }
    assert.ok(vus.length > 0, "la sonde et la lecture sont bien passées");
    assert.ok(vus.every((p) => p.startsWith("/api/users/2979700/")), `chemins vus : ${vus}`);
    await z.arreter();
  });

  test("un groupe aussi", async () => {
    const vus: string[] = [];
    const z = await zoteroDEssai((req, res) => {
      vus.push(new URL(req.url!, "http://x").pathname);
      res.writeHead(200, { "Content-Type": "application/json", "Last-Modified-Version": "1" });
      res.end("[]");
    });
    const c = new ClientZotero({ bibliotheque: "12345", type: "groups", baseLocale: z.base });
    for await (const _ of c.items()) { /* idem */ }
    assert.ok(vus.every((p) => p.startsWith("/api/groups/12345/")), `chemins vus : ${vus}`);
    await z.arreter();
  });

  test("un 400 nomme la bibliothèque refusée, qui est la seule chose à corriger", () => {
    const m = expliquer({ type: "statut", code: 400 }, "http://x", { type: "users", bibliotheque: "29797" });
    assert.match(m, /29797/);
    assert.match(m, /zotero\.org\/settings\/keys/);
    // Et surtout plus de conseil de passer 0 : il cassait la bascule web.
    assert.doesNotMatch(m, /--bibliotheque 0/);
  });
});
