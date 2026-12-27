// Le greffon ASSEMBLÉ, chargé comme Zotero le charge.
//
// Les autres essais de ce dossier éprouvent les modules un par un, dans Node. Celui-ci
// prend le paquet tel qu'il partirait chez l'utilisateur — `bootstrap.js` et `ibid.js` —
// et l'exécute dans un contexte vide : ni `process`, ni `require`, ni `crypto`, ni rien
// de ce que Node fournit. C'est là qu'un `node:fs` oublié, un `await` de haut niveau ou
// un `process.argv` lu au chargement se voient, et nulle part ailleurs avant Zotero.

import { test, describe, before } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { readFile, writeFile, rm, access } from "node:fs/promises";
import { webcrypto } from "node:crypto";
import vm from "node:vm";
import { DatabaseSync } from "node:sqlite";
import { assembler, construire, manifeste, MISES_A_JOUR, ZOTERO_MAX, ZOTERO_MIN } from "../../../coques/zotero/construire.ts";
import { dessiner } from "../../../coques/zotero/greffon.ts";
import { lireZip } from "../../../noyau/rendu/zip.ts";
import { verrouiller, DejaOuverte } from "../../../coques/web/verrou.ts";
import { connexionMoz, fauxZotero, BIBLIOTHEQUE, type FausseConnexion, type FauxGroupe } from "./faux.ts";
import { dossierTemporaire } from "../../temporaire.ts";

const BOOTSTRAP = readFileSync(join(import.meta.dirname, "../../../coques/zotero/paquet/bootstrap.js"), "utf8");
let JS = "";
before(async () => { JS = await assembler(); });

/** Un élément de DOM réduit à ce que la section emploie. */
type Faux = {
  nom: string; textContent: string | null; className: string; attributs: Record<string, string>;
  enfants: Faux[]; ownerDocument: { createElementNS(ns: string, nom: string): Faux };
  setAttribute(n: string, v: string): void; append(...e: Faux[]): void; replaceChildren(...e: Faux[]): void;
};
const doc = { createElementNS: (_: string, nom: string) => element(nom) };
function element(nom: string): Faux {
  const e: Faux = {
    nom, textContent: null, className: "", attributs: {}, enfants: [], ownerDocument: doc,
    setAttribute(n, v) { e.attributs[n] = v; },
    append(...xs) { e.enfants.push(...xs); },
    replaceChildren(...xs) { e.enfants = xs; },
  };
  return e;
}
const texte = (e: Faux): string => [e.textContent ?? "", ...e.enfants.map(texte)].join(" ").trim();

/** Un Zotero entier, faux, et le contexte où le greffon s'exécute. */
function monter(options: { compte?: number | false; confirmer?: boolean; groupe?: FauxGroupe } = {}) {
  const dossier = dossierTemporaire("ibid-greffon-");
  const z = fauxZotero(BIBLIOTHEQUE, options.compte ?? 2979700, options.groupe);
  // La bibliothèque sélectionnée dans le panneau de Zotero ; l'essai la change.
  const selection: { libraryID: number; plusieurs?: number[]; ancien?: boolean } = { libraryID: 1 };
  const sections: Array<Record<string, any>> = [];
  const menus: Array<Record<string, any>> = [];
  const dits: string[] = [];
  const demandes: string[] = [];
  const connexions: FausseConnexion[] = [];
  const fenetre = { crypto: webcrypto, document: { querySelector: () => null },
                    MozXULElement: { insertFTLIfNeeded: (f: string) => { ftl.push(f); } } };
  const ftl: string[] = [];
  const contexte: Record<string, unknown> = {
    console,
    Zotero: {
      ...z,
      DataDirectory: { dir: dossier },
      File: { pathToFile: (chemin: string) => ({ chemin }) },
      Prefs: { get: () => "" },
      getMainWindow: () => fenetre,
      // Zotero 10 : le pluriel fait foi, le singulier lève dès que deux lignes sont prises.
      getActiveZoteroPane: () => ({
        ...(selection.ancien ? {} : { getSelectedLibraryIDs: () => selection.plusieurs ?? [selection.libraryID] }),
        getSelectedLibraryID: () => {
          if (selection.plusieurs) throw new Error("getSelectedLibraryID() was removed");
          return selection.libraryID;
        },
      }),
      getMainWindows: () => [fenetre],
      debug: () => {},
      logError: (e: unknown) => { dits.push(`ERREUR ${(e as Error).stack}`); },
      ItemPaneManager: {
        registerSection: (s: Record<string, unknown>) => { sections.push(s); return "section-1"; },
        unregisterSection: (id: string) => { assert.equal(id, "section-1"); sections.length = 0; },
      },
      MenuManager: {
        registerMenu: (m: Record<string, unknown>) => { menus.push(m); return "menu-1"; },
        unregisterMenu: (id: string) => { assert.equal(id, "menu-1"); menus.length = 0; },
      },
    },
    Services: {
      storage: { openDatabase: (f: { chemin: string }) => { const c = connexionMoz(f.chemin); connexions.push(c); return c; } },
      prompt: {
        BUTTON_POS_0: 1, BUTTON_POS_1: 256, BUTTON_TITLE_IS_STRING: 127, BUTTON_POS_1_DEFAULT: 256,
        alert: (_f: unknown, _t: string, x: string) => { dits.push(x); },
        confirmEx: (_f: unknown, _t: string, x: string) => { demandes.push(x); return options.confirmer === false ? 1 : 0; },
      },
      // Le pid de CE processus : l'écran vérifie que le processus qui tient un verrou
      // existe encore, et Zotero, lui, existe.
      appinfo: { processID: process.pid },
      scriptloader: {
        loadSubScriptWithOptions: (url: string, o: { target: Record<string, unknown>; allowUnsafeURL?: boolean }) => {
          assert.equal(url, "jar:file:///ibid.xpi!/ibid.js");
          assert.equal(o.allowUnsafeURL, true, "Zotero 11 refuse une adresse jar: sans l'option");
          vm.runInContext(JS, ctx, { filename: "ibid.js" });
          o.target.Ibid = (ctx as { Ibid?: unknown }).Ibid;
        },
      },
    },
    IOUtils: {
      exists: async (p: string) => access(p).then(() => true, () => false),
      readUTF8: (p: string) => readFile(p, "utf8"),
      writeUTF8: async (p: string, t: string, o?: { mode?: string }) => {
        await writeFile(p, t, { flag: o?.mode === "create" ? "wx" : "w" }); return t.length;
      },
      remove: (p: string, o?: { ignoreAbsent?: boolean }) => rm(p, { force: !!o?.ignoreAbsent }),
    },
    PathUtils: { join: (...m: string[]) => join(...m) },
  };
  const ctx = vm.createContext(contexte);
  vm.runInContext(BOOTSTRAP, ctx, { filename: "bootstrap.js" });
  const appeler = (nom: string, arg: unknown) =>
    (vm.runInContext(nom, ctx) as (a: unknown) => unknown)(arg);
  const base = join(dossier, "ibid.db");
  return { ctx, z, dossier, base, sections, menus, dits, demandes, connexions, ftl, appeler, selection };
}

async function demarrer(m: ReturnType<typeof monter>) {
  await m.appeler("startup", { id: "ibid@hsbtqemy.github.io", version: "0.1.0", rootURI: "jar:file:///ibid.xpi!/" });
}
async function cliquer(m: ReturnType<typeof monter>) {
  // Le menu lance le recueil sans l'attendre, comme Zotero l'appelle ; on attend qu'il
  // ait dit quelque chose.
  m.menus[0]!.menus[0].onCommand({ target: {} });
  for (let i = 0; i < 200 && !m.dits.length; i++) await new Promise((r) => setTimeout(r, 5));
}
async function afficher(m: ReturnType<typeof monter>, cle: string, duGroupe = false) {
  const corps = element("div");
  let resume = "";
  const item = (duGroupe ? m.z.duGroupe : m.z.parCle).get(cle);
  await m.sections[0]!.onAsyncRender({ body: corps, item, setSectionSummary: (s: string) => { resume = s; } });
  return { corps, resume };
}

describe("le greffon assemblé, chargé comme Zotero le charge", () => {
  test("le paquet ne contient rien que Zotero ne sache pas exécuter", () => {
    // Compilé comme un SCRIPT, et non comme un module : c'est ainsi que Zotero le charge,
    // et un `await` de haut niveau y est une erreur de syntaxe.
    assert.doesNotThrow(() => new vm.Script(JS, { filename: "ibid.js" }));
    assert.doesNotMatch(JS, /process\.argv/, "les blocs « ligne de commande » sont retirés");
    assert.doesNotMatch(JS, /import\.meta/);
    assert.match(JS, /^var Ibid = /m);
  });

  test("il démarre, inscrit sa section et son menu, et charge sa langue", async () => {
    const m = monter();
    await demarrer(m);
    assert.equal(m.sections.length, 1);
    assert.equal(m.sections[0]!.paneID, "ibid-citations");
    assert.equal(m.menus[0]!.target, "main/menubar/tools");
    assert.equal(m.menus[0]!.menus[0].l10nID, "ibid-menu-recueillir");
    assert.deepEqual(m.ftl, ["ibid.ftl"]);
    assert.equal(existsSync(m.base), false, "démarrer ne crée pas de base");
    await m.appeler("shutdown", {});
    assert.equal(m.sections.length, 0);
    assert.equal(m.menus.length, 0);
  });

  test("regarder un document sans base ne la crée pas, et dit quoi faire", async () => {
    const m = monter();
    await demarrer(m);
    const { corps } = await afficher(m, "LIVRE");
    assert.match(texte(corps), /Pas encore de base Ibid[\s\S]*Recueillir mes annotations/);
    assert.equal(existsSync(m.base), false);
    await m.appeler("shutdown", {});
  });

  test("le menu annonce, puis fait entrer ; la section montre alors les citations du document", async () => {
    const m = monter();
    await demarrer(m);
    await cliquer(m);
    assert.equal(m.demandes.length, 1);
    assert.match(m.demandes[0]!, /3 deviendraient des citations/);
    assert.match(m.dits[0]!, /^3 citations sont entrées dans Ibid/, m.dits.join("\n"));
    assert.ok(existsSync(`${m.base}.verrou`), "la base ouverte est verrouillée");

    // L'écran, lancé sur la même base pendant ce temps, refuse en nommant Zotero.
    assert.throws(() => verrouiller(m.base, 4123),
      (e: unknown) => e instanceof DejaOuverte && /par Zotero, avec le greffon Ibid/.test(e.message)
        && !/127\.0\.0\.1:0/.test(e.message));

    // Et les commandes lisent la base pendant que Zotero la tient : le verrou de la
    // coque arrête un second ÉCRIVAIN, pas un lecteur. Vu sur la machine de l'auteur :
    // en mode exclusif, `trouver` tombait sur « database is locked ».
    const lectrice = new DatabaseSync(m.base);
    try {
      assert.equal(lectrice.prepare("SELECT count(*) AS n FROM text_version").get()!.n, 3,
        "la base se lit pendant que le greffon la tient ouverte");
    } finally { lectrice.close(); }

    // Un second recueil annonce des mises à jour, pas trois citations de plus : la
    // première version redisait « 3 deviendraient des citations ».
    m.dits.length = 0;
    await cliquer(m);
    assert.match(m.demandes[1]!, /Les 3 citations, tirées de 1 document, sont déjà dans Ibid : elles seraient mises à jour/);
    assert.doesNotMatch(m.demandes[1]!, /deviendraient/);
    assert.match(m.dits[0]!, /^0 citations sont entrées dans Ibid, 3 ont été mises à jour/, m.dits[0]);

    // Depuis la notice, la pièce jointe ou une annotation : la même liste.
    for (const cle of ["LIVRE", "PDF", "A1"]) {
      const { corps, resume } = await afficher(m, cle);
      assert.equal(resume, "2");
      const citations = corps.enfants[0]!;
      assert.equal(citations.nom, "ol");
      assert.equal(citations.enfants.length, 2);
      const premiere = citations.enfants[0]!.enfants[0]!;
      assert.equal(texte(premiere), "Μετὰ ταῦτα δή, εἶπον");
      assert.equal(premiere.attributs.lang, "grc");
      assert.equal(premiere.attributs.dir, "auto");
      // Le retrait par défaut d'un `blockquote` décalait la page à gauche de sa citation.
      assert.match(premiere.attributs.style ?? "", /^margin: 0 /);
      assert.match(texte(citations.enfants[1]!), /p\. 274[\s\S]*à rapprocher du livre VI/);
    }
    assert.match(texte((await afficher(m, "ORPHELIN")).corps), /aucune citation/,
      "un PDF sans notice n'a pas de liste — sa citation est sans source");

    await m.appeler("shutdown", {});
    assert.equal(existsSync(`${m.base}.verrou`), false, "l'arrêt rend le verrou");
    assert.ok(m.connexions.every((c) => c.fermee), "et ferme la base, instructions finalisées");

    const relue = new DatabaseSync(m.base);
    try {
      assert.equal(relue.prepare("SELECT count(*) AS n FROM text_version").get()!.n, 3,
        "la base écrite par le greffon se lit par node:sqlite, donc par les commandes");
    } finally { relue.close(); }
  });

  test("une sélection qui ne désigne pas une bibliothèque se refuse, sans se rabattre sur la sienne", async () => {
    const m = monter();
    await demarrer(m);
    m.selection.libraryID = -1; // le titre « Bibliothèques de groupe »
    await cliquer(m);
    assert.match(m.dits[0]!, /« Bibliothèques de groupe » n'est pas un groupe/, m.dits[0]);
    m.selection.libraryID = 1;
    m.selection.plusieurs = [1, 5];
    m.dits.length = 0;
    await cliquer(m);
    assert.match(m.dits[0]!, /plusieurs bibliothèques/, m.dits[0]);
    assert.equal(m.demandes.length, 0, "rien n'a été annoncé");
    assert.equal(existsSync(m.base), false, "ni créé");

    // Avant Zotero 10, seul le singulier existe.
    delete m.selection.plusieurs;
    m.selection.ancien = true;
    m.dits.length = 0;
    await cliquer(m);
    assert.match(m.demandes[0]!, /dans ta bibliothèque/);
    await m.appeler("shutdown", {});
  });

  test("un groupe sélectionné dans Zotero se recueille sous son nom, à côté de la bibliothèque", async () => {
    const groupe = { libraryID: 5, id: 4321, nom: "Séminaire Platon",
                     items: BIBLIOTHEQUE.filter((i) => i.key !== "A2") };
    const m = monter({ groupe });
    await demarrer(m);
    m.selection.libraryID = 5;
    await cliquer(m);
    assert.match(m.demandes[0]!, /^Groupe « Séminaire Platon »\n\n3 annotations lues dans ce groupe/, m.demandes[0]);
    assert.match(m.dits[0]!, /^Groupe « Séminaire Platon »\n\n2 citations sont entrées/, m.dits[0]);

    // La bibliothèque personnelle, ensuite : ses citations sont NEUVES — les mêmes clés
    // dans un groupe ne sont pas les siennes.
    m.selection.libraryID = 1;
    m.dits.length = 0;
    await cliquer(m);
    assert.match(m.demandes[1]!, /^4 annotations lues dans ta bibliothèque\.\n3 deviendraient des citations/, m.demandes[1]);

    // Le panneau montre, sous chaque exemplaire, ses propres citations.
    assert.equal((await afficher(m, "LIVRE", true)).resume, "1");
    assert.equal((await afficher(m, "LIVRE")).resume, "2");
    await m.appeler("shutdown", {});

    const relue = new DatabaseSync(m.base);
    try {
      const portees = relue.prepare(`SELECT origin_scope AS p, count(*) AS n FROM text_version
                                       GROUP BY origin_scope ORDER BY origin_scope`).all().map((l) => `${l.p}:${l.n}`);
      assert.deepEqual(portees, ["2979700:3", "groups/4321:2"]);
    } finally { relue.close(); }
  });

  test("annuler l'annonce n'écrit rien", async () => {
    const m = monter({ confirmer: false });
    await demarrer(m);
    m.menus[0]!.menus[0].onCommand({ target: {} });
    for (let i = 0; i < 200 && !m.demandes.length; i++) await new Promise((r) => setTimeout(r, 5));
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(m.dits.length, 0);
    await m.appeler("shutdown", {});
    const relue = new DatabaseSync(m.base);
    try {
      assert.equal(relue.prepare("SELECT count(*) AS n FROM text_version").get()!.n, 0);
    } finally { relue.close(); }
  });

  test("une base tenue par l'écran est refusée, en le nommant", async () => {
    const m = monter();
    writeFileSync(`${m.base}.verrou`, JSON.stringify({ pid: 99, port: 4123, depuis: new Date().toISOString() }));
    await demarrer(m);
    await cliquer(m);
    assert.match(m.dits[0]!, /déjà ouverte ailleurs \(l'écran d'Ibid, processus 99, sur http:\/\/127\.0\.0\.1:4123\)/);
    assert.match(m.dits[0]!, /ibid\.db\.verrou/, "avec le fichier à effacer s'il est périmé");
    assert.doesNotMatch(m.dits[0]!, /ERREUR/);
    await m.appeler("shutdown", {});
    assert.ok(existsSync(`${m.base}.verrou`), "le verrou d'un autre n'est pas touché");
  });

  test("le verrou laissé par un Zotero précédent — un plantage — est repris", async () => {
    const m = monter();
    // Port nul : posé par le greffon ; pid d'un autre processus : une session de Zotero
    // qui n'a pas pu le rendre. Deux Zotero ne partagent pas un dossier de données.
    writeFileSync(`${m.base}.verrou`, JSON.stringify({ pid: 99, port: 0, depuis: "2026-01-01T00:00:00Z" }));
    await demarrer(m);
    await cliquer(m);
    assert.doesNotMatch(m.dits[0]!, /déjà ouverte ailleurs/, m.dits[0]);
    assert.match(readFileSync(`${m.base}.verrou`, "utf8"), new RegExp(`"pid": ${process.pid}`));
    await m.appeler("shutdown", {});
    assert.equal(existsSync(`${m.base}.verrou`), false);
  });

  test("un Zotero sans compte se fait dire pourquoi, sans base créée", async () => {
    const m = monter({ compte: false });
    await demarrer(m);
    await cliquer(m);
    assert.match(m.dits[0]!, /relié à aucun compte zotero\.org[\s\S]*Synchronisation/);
    assert.equal(existsSync(m.base), false);
    await m.appeler("shutdown", {});
  });
});

describe("le paquet .xpi", () => {
  test("il porte ce que Zotero exige, et les bornes de version", async () => {
    const { xpi, version } = await construire();
    const f = lireZip(xpi);
    for (const n of ["manifest.json", "bootstrap.js", "ibid.js", "prefs.js", "icone.svg", "LICENSE",
                     "locale/fr-FR/ibid.ftl", "locale/en-US/ibid.ftl"])
      assert.ok(f.has(n), `${n} manque au paquet`);
    const m = JSON.parse(new TextDecoder().decode(f.get("manifest.json")));
    assert.equal(m.version, version);
    assert.deepEqual(m.applications.zotero,
      { id: "ibid@hsbtqemy.github.io", strict_min_version: ZOTERO_MIN, strict_max_version: ZOTERO_MAX,
        update_url: MISES_A_JOUR });
    // Zotero refuse un greffon sans update_url, et ne dit que « peut-être incompatible ».
    // Le fichier qu'il désigne existe, et ne propose aucune version fausse.
    const maj = JSON.parse(readFileSync(join(import.meta.dirname, "../../../coques/zotero/mises-a-jour.json"), "utf8"));
    assert.ok(Array.isArray(maj.addons["ibid@hsbtqemy.github.io"].updates));
    assert.notEqual(ZOTERO_MAX, "*", "Zotero désactive à terme un greffon sans plafond");
    assert.equal(manifeste(version), new TextDecoder().decode(f.get("manifest.json")));
    const ftl = new TextDecoder().decode(f.get("locale/fr-FR/ibid.ftl"));
    for (const id of ["ibid-menu-recueillir", "ibid-section-entete", "ibid-section-nav"])
      assert.match(ftl, new RegExp(`^${id} =`, "m"));
  });
});

test("la section montre l'italique et le gras d'une citation, et tait le surlignage", () => {
  const corps = element("div");
  dessiner(corps as never, [{
    version: "V", texte: "le Cratyle de Platon", langue: "fr", role: "original", page: null,
    commentaire: null, couleur: null, corrigee: false,
    marques: [{ kind: "italic", debut: 3, fin: 10 }, { kind: "bold", debut: 14, fin: 20 }, { kind: "highlight", debut: 0, fin: 2 }],
  }]);
  const cite = corps.enfants[0]!.enfants[0]!.enfants[0]!;
  assert.deepEqual(cite.enfants.map((e) => [e.textContent, e.attributs.style]), [
    ["le ", ""], ["Cratyle", "font-style: italic;"], [" de ", ""], ["Platon", "font-weight: bold;"]]);
});
