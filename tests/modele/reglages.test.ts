// IHM-1 — les réglages de la base, la sauvegarde et la restauration depuis l'écran.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import {
  reglages, poserBibliothequeZotero, dossierDeSauvegarde, sauvegardesFaites, sauvegarderMaintenant,
  restaurerDansUneBaseNeuve,
} from "../../noyau/modele/reglages.ts";
import { traiter } from "../../coques/web/api.ts";
import { dossierTemporaire } from "../temporaire.ts";

const dansUnFichier = (ctx: TestContext, dossier: string, nom = "these.ibid.db") => {
  const chemin = join(dossier, nom);
  const db = ouvrir(chemin);
  migrer(db);
  ctx.after(() => db.close());
  return { db, chemin };
};

const compter = (db: ReturnType<typeof ouvrir>, table: string) =>
  (db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;

describe("la bibliothèque Zotero de la base", () => {
  test("elle se pose, se refuse en phrase, et se retire", (ctx) => {
    const { db } = dansUnFichier(ctx, dossierTemporaire("ibid-reglages-"));
    assert.deepEqual(reglages(db), { bibliothequeZotero: null, dossierDeSauvegarde: null });
    assert.equal(poserBibliothequeZotero(db, " 2979700 ").bibliothequeZotero, "2979700");
    assert.throws(() => poserBibliothequeZotero(db, "0"), /API LOCALE/);
    assert.throws(() => poserBibliothequeZotero(db, "abc"), /C'est un nombre/);
    assert.equal(reglages(db).bibliothequeZotero, "2979700", "un refus ne touche à rien");
    assert.equal(poserBibliothequeZotero(db, "").bibliothequeZotero, null);
  });
});

describe("sauvegarder depuis l'écran", () => {
  test("le dossier par défaut est à côté de la base, et se crée", (ctx) => {
    const d = dossierTemporaire("ibid-sauver-");
    const { db, chemin } = dansUnFichier(ctx, d);
    saisir(db, { texte: "Un texte", langue: "fr" });
    assert.deepEqual(dossierDeSauvegarde(db, chemin), { dossier: join(d, "sauvegardes"), parDefaut: true });
    const quand = new Date(2026, 11, 16, 9, 5);
    const r = sauvegarderMaintenant(db, chemin, "these", { quand });
    assert.equal(r.fichier, join(d, "sauvegardes", "these-2026-12-16-09h05.json"));
    assert.equal(r.passages, 1);
    // Deux fois la même minute : deux fichiers, aucun écrasé.
    const r2 = sauvegarderMaintenant(db, chemin, "these", { quand });
    assert.equal(r2.fichier, join(d, "sauvegardes", "these-2026-12-16-09h05-2.json"));
    assert.equal(sauvegardesFaites(join(d, "sauvegardes"), "these").length, 2);
    assert.deepEqual(sauvegardesFaites(join(d, "sauvegardes"), "autre"), [], "les sauvegardes d'une autre base ne comptent pas");
  });

  test("un dossier choisi doit exister, puis il est retenu", (ctx) => {
    const d = dossierTemporaire("ibid-sauver-");
    const { db, chemin } = dansUnFichier(ctx, d);
    assert.throws(() => sauvegarderMaintenant(db, chemin, "these", { dossier: "nulle-part" }), /n'existe pas/);
    assert.equal(existsSync(join(d, "nulle-part")), false, "un chemin mal tapé ne sème pas de dossier");
    mkdirSync(join(d, "cle-usb"));
    sauvegarderMaintenant(db, chemin, "these", { dossier: "cle-usb" });
    assert.equal(reglages(db).dossierDeSauvegarde, join(d, "cle-usb"));
    sauvegarderMaintenant(db, chemin, "these");
    assert.equal(readdirSync(join(d, "cle-usb")).length, 2);
  });
});

describe("restaurer dans une base neuve", () => {
  test("la sauvegarde revient entière, sous le nom demandé, et jamais par-dessus", (ctx) => {
    const d = dossierTemporaire("ibid-restaurer-");
    const { db, chemin } = dansUnFichier(ctx, d);
    saisir(db, { texte: "Un texte", langue: "fr" });
    poserBibliothequeZotero(db, "2979700");
    const { fichier } = sauvegarderMaintenant(db, chemin, "these");
    const vers = join(d, "restauree.ibid.db");
    const comptes = restaurerDansUneBaseNeuve(fichier, vers);
    assert.equal(comptes.passage, 1);
    const neuve = ouvrir(vers);
    ctx.after(() => neuve.close());
    assert.equal(compter(neuve, "passage"), 1);
    assert.equal(reglages(neuve).bibliothequeZotero, "2979700", "le réglage voyage avec le corpus");
    assert.throws(() => restaurerDansUneBaseNeuve(fichier, chemin), /existe déjà/);
  });

  test("une restauration refusée ne laisse rien sous le nom demandé", (ctx) => {
    const d = dossierTemporaire("ibid-restaurer-");
    dansUnFichier(ctx, d);
    const faux = join(d, "pas-une-sauvegarde.json");
    writeFileSync(faux, JSON.stringify({ tables: {} }));
    const vers = join(d, "rate.ibid.db");
    assert.throws(() => restaurerDansUneBaseNeuve(faux, vers), /ne dit pas son format/);
    assert.equal(existsSync(vers), false);
    assert.deepEqual(readdirSync(d).filter((f) => f.includes("restauration")), []);
  });
});

describe("l'écran Réglages, par la couture", () => {
  const avecService = (ctx: TestContext) => {
    const d = dossierTemporaire("ibid-ecran-base-");
    const { db, chemin } = dansUnFichier(ctx, d);
    const changements: string[] = [];
    const bases = {
      ouverte: () => ({ chemin, nom: "these" }),
      recentes: () => [],
      changer: (c: string) => { changements.push(c); },
      oublier: () => {},
    };
    const appel = (methode: string, route: string, corps?: unknown) =>
      traiter(db, { methode, chemin: route, parametres: new URLSearchParams(), corps }, { bases });
    return { d, db, appel, changements };
  };

  test("l'état, puis une sauvegarde qui s'y voit", async (ctx) => {
    const { d, db, appel } = avecService(ctx);
    saisir(db, { texte: "Un texte", langue: "fr" });
    let etat = (await appel("GET", "/api/base")).corps as Record<string, any>;
    assert.equal(etat.base.nom, "these");
    assert.equal(etat.sauvegarde.derniere, null);
    assert.equal(etat.sauvegarde.dossier, join(d, "sauvegardes"));
    assert.equal(etat.recherche.versions, 1);
    assert.equal(etat.zotero.bibliotheque, null);
    const r = await appel("POST", "/api/base/sauvegarder", {});
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    etat = (await appel("GET", "/api/base")).corps as Record<string, any>;
    assert.equal(etat.sauvegarde.nombre, 1);
    assert.equal(etat.sauvegarde.derniere.fichier, (r.corps as { fichier: string }).fichier);
  });

  test("la bibliothèque Zotero se pose et se refuse par la couture", async (ctx) => {
    const { appel } = avecService(ctx);
    const r = await appel("POST", "/api/base/zotero", { bibliotheque: "2979700" });
    assert.deepEqual(r.corps, { bibliotheque: "2979700", provenance: "reglage", reglee: "2979700" });
    const refus = await appel("POST", "/api/base/zotero", { bibliotheque: "0" });
    assert.equal(refus.statut, 400);
    assert.equal((await appel("POST", "/api/base/zotero", { bibliotheque: "2979700", autre: 1 })).statut, 400);
  });

  test("restaurer crée la base neuve à côté, puis l'ouvre", async (ctx) => {
    const { d, appel, changements } = avecService(ctx);
    const { fichier } = (await appel("POST", "/api/base/sauvegarder", {})).corps as { fichier: string };
    const r = await appel("POST", "/api/base/restaurer", { depuis: fichier, vers: "copie" });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    assert.deepEqual(changements, [join(d, "copie.ibid.db")]);
    const encore = await appel("POST", "/api/base/restaurer", { depuis: fichier, vers: "copie" });
    assert.equal(encore.statut, 400, "une seconde fois : la base existe, on refuse");
  });

  test("sans service, la route le dit", async (ctx) => {
    const db = ouvrir(":memory:"); migrer(db); ctx.after(() => db.close());
    const r = await traiter(db, { methode: "GET", chemin: "/api/base", parametres: new URLSearchParams() });
    assert.equal(r.statut, 400);
  });
});
