import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { request } from "node:http";
import { demarrer, type Service } from "../../coques/web/service.ts";

/** Un service, sur une base en mémoire — donc sans verrou de fichier, et deux essais
 *  peuvent tourner côte à côte. */
const monter = async (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  saisir(db, { texte: "La mimèsis n'est pas une copie", langue: "fr" });
  saisir(db, { texte: "ἦθος ἀνθρώπῳ δαίμων", langue: "grc" });
  const service = await demarrer(db, { base: ":memory:" });
  ctx.after(async () => { await service.arreter(); db.close(); });
  return { db, service };
};

type Retour = { statut: number; corps: string; entetes: Record<string, string | string[] | undefined> };

/** Une requête brute, et non `fetch` : `Host` est un en-tête interdit côté client, donc
 *  `fetch` le laisse tomber en silence. Or c'est précisément l'en-tête qu'il faut
 *  pouvoir mentir pour éprouver la parade au réattachement de nom de domaine. */
const brut = (
  port: number, chemin: string, entetes: Record<string, string> = {}, methode = "GET",
): Promise<Retour> =>
  new Promise((ok, ko) => {
    const r = request({ host: "127.0.0.1", port, path: chemin, method: methode, headers: entetes },
      (res) => {
        let corps = "";
        res.setEncoding("utf8");
        res.on("data", (d) => { corps += d; });
        res.on("end", () => ok({ statut: res.statusCode ?? 0, corps, entetes: res.headers }));
      });
    r.on("error", ko);
    r.end();
  });

const avec = (s: Service, chemin: string, entetes: Record<string, string> = {}) =>
  brut(s.port, chemin, { "Sitacion-Jeton": s.jeton, ...entetes });

const json = (r: Retour): Record<string, any> => JSON.parse(r.corps);

describe("un service local est un service", () => {
  test("il n'écoute que sur la boucle locale", async (ctx) => {
    const { service } = await monter(ctx);
    // Écouter partout exposerait la base à tout le réseau local — sur un campus, à des
    // milliers de machines. On vérifie l'adresse effectivement liée, pas l'intention.
    const r = await avec(service, "/api/etat");
    assert.equal(r.statut, 200);
    // On ne peut pas éprouver sans réseau qu'aucune autre interface ne répond. Ce qu'on
    // peut éprouver, et qui est la parade réelle, c'est qu'un hôte annoncé autrement que
    // le nôtre est refusé.
    assert.equal((await avec(service, "/api/etat", { Host: "sitacion.example" })).statut, 403);
  });

  test("un hôte qui n'est pas le nôtre est refusé", async (ctx) => {
    const { service } = await monter(ctx);
    // Le réattachement de nom de domaine : rien n'empêche un attaquant de faire pointer
    // `mechant.example` vers 127.0.0.1. Le navigateur enverrait alors nos requêtes avec
    // ce `Host`, et considérerait la réponse comme venant de chez lui — donc sa page
    // pourrait la LIRE. Le jeton ne protège pas de ça ; seul ce refus le fait.
    for (const hote of ["mechant.example", "mechant.example:80", "192.168.1.9:1234"]) {
      assert.equal((await avec(service, "/api/etat", { Host: hote })).statut, 403, hote);
    }
    // Les nôtres passent, sur le bon port.
    for (const hote of [`127.0.0.1:${service.port}`, `localhost:${service.port}`]) {
      assert.equal((await avec(service, "/api/etat", { Host: hote })).statut, 200, hote);
    }
    // Le bon nom sur un autre port n'est pas nous non plus.
    assert.equal((await avec(service, "/api/etat", { Host: "127.0.0.1:1" })).statut, 403);
  });

  test("une origine qui n'est pas la nôtre est refusée", async (ctx) => {
    const { service } = await monter(ctx);
    assert.equal((await avec(service, "/api/etat",
      { Origin: "https://ailleurs.example" })).statut, 403);
    // La nôtre passe. Et l'absence d'origine aussi : ce n'est pas un navigateur, donc
    // ce n'est pas le geste dont on se protège ici.
    assert.equal((await avec(service, "/api/etat",
      { Origin: `http://127.0.0.1:${service.port}` })).statut, 200);
    assert.equal((await avec(service, "/api/etat")).statut, 200);
  });

  test("sans le bon jeton, rien ne répond", async (ctx) => {
    const { service } = await monter(ctx);
    assert.equal((await brut(service.port, "/api/etat")).statut, 403);
    assert.equal((await brut(service.port, "/api/etat", { "Sitacion-Jeton": "pas-le-bon" })).statut, 403);
    // Un jeton de la bonne longueur mais faux non plus — la comparaison est à temps
    // constant, elle n'est pas moins stricte pour autant.
    assert.equal((await brut(service.port, "/api/etat",
      { "Sitacion-Jeton": "x".repeat(service.jeton.length) })).statut, 403);
    // Par l'adresse : c'est ainsi que la page s'ouvre, et c'est le seul moment où le
    // navigateur n'a pas encore notre code.
    assert.equal((await brut(service.port, `/api/etat?jeton=${service.jeton}`)).statut, 200);
  });

  test("le jeton passe au cookie, sans quoi la page se charge sans son code", async (ctx) => {
    const { service } = await monter(ctx);
    // Le défaut ne s'est vu qu'en ouvrant un vrai navigateur : `curl` ne demande que ce
    // qu'on lui nomme, alors qu'un navigateur va chercher la feuille de style et les
    // modules TOUT SEUL — et n'y met aucun en-tête. Ils partaient donc sans jeton et se
    // faisaient refuser : la page s'affichait nue, sans un seul de ses gestes.
    const page = await brut(service.port, `/?jeton=${service.jeton}`);
    assert.equal(page.statut, 200);
    const pose = String(page.entetes["set-cookie"]);
    // Le nom porte le PORT : un cookie ignore le port, donc deux bases ouvertes en même
    // temps — ce que le verrou autorise, puisqu'il n'interdit que deux services sur la
    // MÊME base — se chassaient l'une l'autre. Une thèse et un cours côte à côte.
    assert.match(pose, new RegExp(`sitacion_${service.port}=`));
    // `SameSite=Strict` est ce qui rend le cookie sûr ici : un navigateur ne l'attache
    // jamais à une requête partie d'un autre site. `HttpOnly` interdit à un script de
    // le lire.
    assert.match(pose, /SameSite=Strict/);
    assert.match(pose, /HttpOnly/);

    // Et ce cookie suffit ensuite, comme le ferait le navigateur pour `/app.js`.
    const sousRessource = await brut(service.port, "/app.js",
                                     { Cookie: `sitacion_${service.port}=${service.jeton}` });
    assert.equal(sousRessource.statut, 200);
    // Un faux cookie ne suffit pas, évidemment.
    assert.equal((await brut(service.port, "/app.js",
                             { Cookie: `sitacion_${service.port}=pas-le-bon` })).statut, 403);
    // Et le cookie d'un AUTRE service, pourtant présent dans le même pot, n'ouvre rien.
    assert.equal((await brut(service.port, "/app.js",
                             { Cookie: `sitacion_9999=${service.jeton}` })).statut, 403);
    // Et le cookie n'est posé que lorsque l'adresse portait le jeton : un appel par
    // en-tête ne doit pas en semer un.
    assert.equal((await avec(service, "/api/etat")).entetes["set-cookie"], undefined);
  });

  test("on n'écrit pas par cette porte, et on ne sort pas du dossier public", async (ctx) => {
    const { service } = await monter(ctx);
    const poste = await brut(service.port, "/api/etat",
                             { "Sitacion-Jeton": service.jeton }, "POST");
    assert.equal(poste.statut, 405, "aucune route n'écrit encore : le dire vaut mieux que l'ignorer");

    // Sans la normalisation du chemin, ceci servait la base elle-même.
    for (const chemin of ["/..%2f..%2f..%2fsitacion.db", "/../../package.json"]) {
      const dehors = await avec(service, chemin);
      assert.ok(dehors.statut === 403 || dehors.statut === 404, `${chemin} → ${dehors.statut}`);
    }
  });

  test("rien n'est mis en cache, et aucune page ne nous encadre", async (ctx) => {
    const { service } = await monter(ctx);
    const r = await avec(service, "/api/etat");
    // Une adresse qui porte un jeton n'a rien à faire dans un cache, ni dans un
    // en-tête de provenance envoyé à un tiers.
    assert.equal(r.entetes["cache-control"], "no-store");
    assert.equal(r.entetes["x-frame-options"], "DENY");
    assert.equal(r.entetes["referrer-policy"], "no-referrer");
  });
});

describe("la couture", () => {
  test("elle rend l'état de la base, l'index périmé compris", async (ctx) => {
    const { db, service } = await monter(ctx);
    db.prepare("UPDATE text_version_fold SET rule_version = 0").run();
    const etat = json(await avec(service, "/api/etat"));
    // Tant que ce nombre n'est pas nul, aucune liste de cette base n'est entière :
    // c'est un fait d'invariant 7, pas une statistique.
    assert.equal(etat.perimees, 2);
    assert.ok(Array.isArray(etat.profils) && etat.profils.includes("francais"));
  });

  test("elle cherche, et rend ce que le noyau décide", async (ctx) => {
    const { service } = await monter(ctx);
    const r = json(await avec(service, "/api/chercher?texte=mimesis"));
    assert.equal(r.total, 1);
    assert.equal(r.trouvailles[0].langue, "fr");
    assert.equal(r.tronquee, false);
    // Le total est exact même quand la page est bornée — et c'est la couture qui le
    // transporte, pas l'écran qui le recalcule.
    const borne = json(await avec(service, "/api/chercher?texte=e&page=1"));
    assert.equal(borne.trouvailles.length, 1);
    assert.equal(borne.tronquee, borne.total > 1);
  });

  test("les refus du noyau arrivent lisibles, et pas en panne", async (ctx) => {
    const { service } = await monter(ctx);
    const vide = await avec(service, "/api/chercher");
    assert.equal(vide.statut, 400);
    assert.match(json(vide).erreur, /aucun critère/);

    // Un texte qui se replie sur rien : refusé, et nommé.
    const tiret = await avec(service, `/api/chercher?texte=${encodeURIComponent("—")}`);
    assert.equal(tiret.statut, 400);
    assert.match(json(tiret).erreur, /ne se cherche pas/);

    assert.equal((await avec(service, "/api/chercher?texte=a&page=abc")).statut, 400);
    assert.equal((await avec(service, "/api/rien")).statut, 404);
  });

  test("elle rend une citation prête à coller", async (ctx) => {
    const { db, service } = await monter(ctx);
    const version = String(db.prepare(
      "SELECT id FROM text_version WHERE language = 'fr'").get()!.id);
    const r = json(await avec(service, `/api/rendu?version=${version}`));
    assert.equal(r.rendus.length, 1);
    assert.match(r.rendus[0].plat, /^« La mimèsis/);
    assert.match(r.rendus[0].html, /^<p lang="fr">/);
    // Le montage vient du noyau : l'écran ne remonte pas une citation à sa façon.
    assert.equal(r.rendus[0].source, "La mimèsis n'est pas une copie");
    assert.deepEqual(r.avis, []);

    assert.equal((await avec(service, "/api/rendu?version=01INEXISTANT")).statut, 400);
    assert.equal((await avec(service, "/api/rendu")).statut, 400);
  });

  test("l'écran se sert, et il ne sert que lui", async (ctx) => {
    const { service } = await monter(ctx);
    const page = await brut(service.port, `/?jeton=${service.jeton}`);
    assert.equal(page.statut, 200);
    assert.match(String(page.entetes["content-type"]), /text\/html/);
    assert.match(page.corps, /<title>/);
  });
});
