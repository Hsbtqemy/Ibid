// IHM-1 — changer de base depuis le bandeau, éprouvé sur de vrais fichiers.
//
// Tranché le 15 décembre : le service change de base SUR PLACE. Ce qui doit tenir, et
// que seuls de vrais fichiers montrent : le verrou passe d'une base à l'autre, un refus
// laisse l'ancienne ouverte, et « ouvrir » ne crée jamais rien.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { request } from "node:http";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { traiter, type Contexte } from "../../coques/web/api.ts";
import { demarrer, type Service } from "../../coques/web/service.ts";
import {
  registre, cheminDemande, fichierPourLeNom, nomDeBase, RECENTES_MAX, CheminRefuse,
} from "../../coques/web/bases.ts";
import { libelleDeLaBase, precisionDeBase } from "../../coques/web/public/vue.js";
import { dossierTemporaire } from "../temporaire.ts";

/** Une base dans un fichier, avec une citation pour la reconnaître. */
const fichier = (dossier: string, nom: string, texte: string) => {
  const chemin = join(dossier, nom);
  const db = ouvrir(chemin);
  migrer(db);
  saisir(db, { texte, langue: "fr" });
  db.close();
  return chemin;
};

const appel = (s: Service, chemin: string, corps?: unknown): Promise<{ statut: number; corps: any }> =>
  new Promise((ok, ko) => {
    const r = request({
      host: "127.0.0.1", port: s.port, path: chemin, method: corps === undefined ? "GET" : "POST",
      headers: { "Ibid-Jeton": s.jeton, ...(corps === undefined ? {} : { "Content-Type": "application/json" }) },
    }, (res) => {
      let texte = "";
      res.setEncoding("utf8");
      res.on("data", (d) => { texte += d; });
      res.on("end", () => ok({ statut: res.statusCode ?? 0, corps: JSON.parse(texte) }));
    });
    r.on("error", ko);
    r.end(corps === undefined ? undefined : JSON.stringify(corps));
  });

const lancer = async (ctx: TestContext, base: string, reg = registre(null),
  bureau?: Contexte["bureau"]) => {
  const db = ouvrir(base);
  migrer(db);
  const service = await demarrer(db, { base, registre: reg, ...(bureau ? { bureau } : {}) });
  ctx.after(async () => { const tenue = service.base().db; await service.arreter(); tenue.close(); });
  return service;
};

const texteDe = async (s: Service) =>
  (await appel(s, "/api/chercher?texte=citation")).corps.trouvailles.map((t: { texte: string }) => t.texte);

describe("changer de base sur place", () => {
  test("le verrou passe d'une base à l'autre, et l'écran lit la nouvelle", async (ctx) => {
    const d = dossierTemporaire("ibid-bases-");
    const a = fichier(d, "these.ibid.db", "citation de la thèse");
    const b = fichier(d, "cours.ibid.db", "citation du cours");
    const s = await lancer(ctx, a);
    assert.deepEqual(await texteDe(s), ["citation de la thèse"]);

    const r = await appel(s, "/api/bases/ouvrir", { chemin: b });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    assert.equal(r.corps.ouverte.nom, "cours");
    assert.deepEqual(await texteDe(s), ["citation du cours"]);
    assert.ok(!existsSync(`${a}.verrou`), "l'ancienne base est rendue");
    assert.equal(JSON.parse(readFileSync(`${b}.verrou`, "utf8")).port, s.port, "la nouvelle est tenue");

    // La première est dans les récentes, la base ouverte n'y est pas répétée.
    const etat = (await appel(s, "/api/bases")).corps;
    assert.deepEqual(etat.recentes.map((x: { nom: string }) => x.nom), ["these"]);
  });

  test("une base tenue par un autre service est refusée, et l'ancienne reste ouverte", async (ctx) => {
    const d = dossierTemporaire("ibid-bases-");
    const a = fichier(d, "a.db", "citation a");
    const b = fichier(d, "b.db", "citation b");
    const s = await lancer(ctx, a);
    const autre = await lancer(ctx, b);
    const r = await appel(s, "/api/bases/ouvrir", { chemin: b });
    assert.equal(r.statut, 400);
    // Le refus dit où est l'autre fenêtre.
    assert.match(r.corps.erreur, new RegExp(`127\\.0\\.0\\.1:${autre.port}`));
    assert.deepEqual(await texteDe(s), ["citation a"]);
    assert.ok(existsSync(`${a}.verrou`));
  });

  test("ouvrir ne crée rien ; créer refuse une base qui existe, et la pose à côté", async (ctx) => {
    const d = dossierTemporaire("ibid-bases-");
    const a = fichier(d, "a.db", "citation a");
    const s = await lancer(ctx, a);
    const absente = await appel(s, "/api/bases/ouvrir", { chemin: "nulle-part.db" });
    assert.equal(absente.statut, 400);
    assert.ok(!existsSync(join(d, "nulle-part.db")), "une faute de frappe ne crée pas de base vide");

    assert.equal((await appel(s, "/api/bases/creer", { chemin: "a.db" })).statut, 400);
    const neuve = await appel(s, "/api/bases/creer", { chemin: "cours-2027" });
    assert.equal(neuve.statut, 200, JSON.stringify(neuve.corps));
    assert.equal(neuve.corps.ouverte.chemin, join(d, "cours-2027.ibid.db"), "à côté, avec l'extension");
    assert.equal((await appel(s, "/api/dossiers")).corps.total, 0, "et elle est vide, migrée");
  });

  test("un fichier qui n'est pas une base est refusé sans perdre la base ouverte", async (ctx) => {
    const d = dossierTemporaire("ibid-bases-");
    const a = fichier(d, "a.db", "citation a");
    const faux = join(d, "notes.db");
    writeFileSync(faux, "ceci n'est pas une base SQLite, et de loin pas. ".repeat(50));
    const s = await lancer(ctx, a);
    const r = await appel(s, "/api/bases/ouvrir", { chemin: faux });
    assert.equal(r.statut, 400, JSON.stringify(r.corps));
    assert.ok(!existsSync(`${faux}.verrou`), "le verrou pris en route est rendu");
    assert.deepEqual(await texteDe(s), ["citation a"]);
  });

  test("créer par un nom : la base naît à côté de celle qui est ouverte", async (ctx) => {
    const d = dossierTemporaire("ibid-bases-");
    const s = await lancer(ctx, fichier(d, "a.ibid.db", "citation a"));
    assert.equal((await appel(s, "/api/bases/creer", { nom: "../dehors" })).statut, 400);
    const deja = await appel(s, "/api/bases/creer", { nom: "a" });
    assert.equal(deja.statut, 400);
    assert.match(deja.corps.erreur, /« a » existe déjà/);
    assert.deepEqual(await texteDe(s), ["citation a"]);
    const r = await appel(s, "/api/bases/creer", { nom: "Cours 2.0" });
    assert.equal(r.corps.ouverte?.chemin, join(d, "Cours 2.0.ibid.db"), JSON.stringify(r.corps));
    assert.equal(r.corps.ouverte.nom, "Cours 2.0");
  });

  test("dans l'appli, la fenêtre du système choisit ; refermée, rien ne change", async (ctx) => {
    const d = dossierTemporaire("ibid-bases-");
    const a = fichier(d, "a.db", "citation a"), b = fichier(d, "b.db", "citation b");
    let choix: string | null = null, montrees = 0;
    const s = await lancer(ctx, a, registre(null),
      { choisirUneBase: async () => choix, montrerLaBase: () => { montrees++; } });
    assert.equal((await appel(s, "/api/bases")).corps.bureau, true);
    assert.deepEqual((await appel(s, "/api/bases/choisir", {})).corps, { annule: true });
    assert.deepEqual(await texteDe(s), ["citation a"]);
    choix = b;
    assert.equal((await appel(s, "/api/bases/choisir", {})).corps.ouverte.nom, "b");
    assert.equal((await appel(s, "/api/bases/montrer", {})).statut, 200);
    assert.equal(montrees, 1);
    // Hors de l'appli, ces deux gestes se refusent.
    const web = await lancer(ctx, a);
    assert.equal((await appel(web, "/api/bases")).corps.bureau, false);
    for (const geste of ["choisir", "montrer"]) assert.equal((await appel(web, `/api/bases/${geste}`, {})).statut, 400);
  });

  test("une coque qui n'a qu'une base le dit", async () => {
    const seule = { chemin: "/ibid.db", nom: "essai" };
    const db = ouvrir(":memory:");
    const r = await traiter(db, { methode: "GET", chemin: "/api/bases", parametres: new URLSearchParams() },
      { bases: { ouverte: () => seule, recentes: () => [], changer() {}, oublier() {}, seule: true } });
    assert.equal((r.corps as { seule: boolean }).seule, true);
    db.close();
  });

  test("un champ inconnu est refusé, comme partout", async (ctx) => {
    const d = dossierTemporaire("ibid-bases-");
    const s = await lancer(ctx, fichier(d, "a.db", "citation a"));
    assert.equal((await appel(s, "/api/bases/ouvrir", { chemin: "x", creer: true })).statut, 400);
  });
});

describe("la liste des bases récentes", () => {
  test("la plus récente en tête, sans doublon, bornée, et dans un fichier hors des bases", () => {
    const d = dossierTemporaire("ibid-recentes-");
    const f = join(d, "conf", "ibid", "bases-recentes.json");
    const r = registre(f);
    for (let i = 0; i < RECENTES_MAX + 3; i++) r.noter(join(d, `b${i}.db`), new Date(2026, 0, 1 + i));
    r.noter(join(d, "b5.db"));
    const vues = r.lister();
    assert.equal(vues.length, RECENTES_MAX);
    assert.equal(vues[0]!.nom, "b5");
    assert.equal(vues.filter((x) => x.nom === "b5").length, 1);
    assert.equal(vues[0]!.existe, false, "le fichier n'existe pas : la liste le dit");
    r.oublier(join(d, "b5.db"));
    assert.ok(!registre(f).lister().some((x) => x.nom === "b5"), "relu du fichier");
  });

  test("un fichier de réglages illisible donne une liste vide, pas une panne", () => {
    const d = dossierTemporaire("ibid-recentes-");
    const f = join(d, "bases.json");
    writeFileSync(f, "{ pas du json");
    assert.deepEqual(registre(f).lister(), []);
  });

  test("le nom d'une base vient de son fichier", () => {
    assert.equal(nomDeBase("/x/these.ibid.db"), "these");
    assert.equal(nomDeBase("/x/ibid.db"), "ibid");
    assert.equal(nomDeBase("/x/cours"), "cours");
    assert.deepEqual(libelleDeLaBase({ nom: "Thèse" }), ["base ", "Thèse"]);
  });

  test("sous le nom : rien, sauf un fichier disparu ou deux bases du même nom", () => {
    const these = { nom: "Thèse", chemin: "/a/Thèse.ibid.db" };
    const autre = { nom: "Thèse", chemin: "C:\\b\\Thèse.ibid.db", existe: true };
    const cours = { nom: "Cours", chemin: "/a/Cours.ibid.db", existe: true };
    const toutes = [these, autre, cours];
    assert.deepEqual(toutes.map((b) => precisionDeBase(b, toutes)), ["/a", "C:\\b", ""]);
    assert.match(precisionDeBase({ ...cours, existe: false }, toutes), /introuvable/);
  });

  test("un nom n'est pas un chemin", () => {
    assert.equal(fichierPourLeNom("  Cours 2.0 "), "Cours 2.0.ibid.db", "un point dans le nom n'est pas une extension");
    assert.equal(fichierPourLeNom("these.ibid.db"), "these.ibid.db");
    for (const n of ["", "  ", "Cours 1/2", "a\\b", "a:b", "..", "~", ".cache", "x".repeat(101)])
      assert.throws(() => fichierPourLeNom(n), CheminRefuse, n);
  });

  test("un chemin vide, entre guillemets ou sous ~ se lit comme on l'a tapé", () => {
    const d = dossierTemporaire("ibid-chemin-");
    const a = fichier(d, "a.db", "x");
    assert.throws(() => cheminDemande("  ", { creer: false, aCoteDe: a }), CheminRefuse);
    assert.equal(cheminDemande(`"${a}"`, { creer: false, aCoteDe: a }), a);
    assert.equal(cheminDemande("a.db", { creer: false, aCoteDe: a }), a);
    assert.throws(() => cheminDemande("dossier-absent/x", { creer: true, aCoteDe: a }), /n'existe pas/);
  });
});
