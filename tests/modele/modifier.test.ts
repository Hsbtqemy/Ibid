// IHM-1 — modifier une citation, éprouvé. Deux règles : l'écran sait d'avance ce qu'une
// correction toucherait, et l'enregistrement est tout ou rien.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { lieuxDe } from "../../noyau/modele/lieux.ts";
import { chercher } from "../../noyau/recherche/chercher.ts";
import { parVersion, saisir } from "../../noyau/modele/saisie.ts";
import { versionner } from "../../noyau/modele/versionner.ts";
import { creer as creerTag, affecter, conceptsDe } from "../../noyau/modele/concepts.ts";
import { creer as creerDossier, dossiersDe } from "../../noyau/modele/dossiers.ts";
import { creerCloze, lire } from "../../noyau/memo/cartes.ts";
import { aModifier, modifier, VersionEtrangere } from "../../noyau/modele/modifier.ts";
import { traiter } from "../../coques/web/api.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const texteDe = (db: ReturnType<typeof ouvrir>, v: string) =>
  String((db.prepare("SELECT text_raw AS t FROM text_version WHERE id = ?").get(v) as { t: string }).t);

describe("ce que l'écran « Modifier » charge", () => {
  test("chaque version avec sa page, ses marques et ses cartes", (ctx) => {
    const db = monter(ctx);
    const s = saisir(db, { texte: "Ἰδὲ γὰρ ἀνθρώπους", langue: "grc", locator: "273", typeLocator: "page" });
    const tr = versionner(db, { passage: s.passage, texte: "Représente-toi des hommes", langue: "fr", role: "translation" });
    creerCloze(db, s.version, [{ debut: 0, fin: 3 }]);
    const c = aModifier(db, tr);
    assert.equal(c.passage, s.passage);
    assert.equal(c.version, tr);
    assert.deepEqual(c.versions.map((v) => [v.langue, v.base, v.page, v.cartes]), [["grc", true, "273", 1], ["fr", false, null, 0]]);
    assert.equal(c.versions[0]!.importe, null);
  });

  test("ce que Zotero avait donné ne s'affiche que s'il diffère", (ctx) => {
    const db = monter(ctx);
    const s = saisir(db, { texte: "nisi in caritate", langue: "la" });
    db.prepare(`INSERT INTO zotero_annotation (version_id, forme, provenance, texte_importe)
                VALUES (?, 'highlight', 'auteur', ?)`).run(s.version, "nisi in caritate");
    assert.equal(aModifier(db, s.version).versions[0]!.importe, null);
    modifier(db, s.version, { versions: [{ version: s.version, texte: "non intratur in veritatem nisi per caritatem" }] });
    assert.deepEqual(aModifier(db, s.version).versions[0]!.importe, { de: "zotero", texte: "nisi in caritate", marques: [] });
  });
});

describe("enregistrer une modification", () => {
  test("le texte, la langue, la page, les marques, les tags, les dossiers et la note, ensemble", (ctx) => {
    const db = monter(ctx);
    const s = saisir(db, { texte: "le soleil", langue: "fr", locator: "12", typeLocator: "page" });
    const vieux = creerTag(db, "lumière");
    affecter(db, s.passage, vieux.id);
    const d = creerDossier(db, "Platon");
    const r = modifier(db, s.version, {
      versions: [{ version: s.version, texte: "  le Soleil  ", page: "13", aVerifier: true, fige: true, langue: "fr" }],
      tagsAjoutes: ["Bien"], tagsRetires: [vieux.id], dossiersAjoutes: [d.id], note: "à relire",
    });
    assert.deepEqual(r.changements.map((c) => c.genre), ["texte", "page", "a-verifier", "fige", "tag", "dossier", "note"]);
    assert.equal(texteDe(db, s.version), "le Soleil");
    assert.deepEqual(conceptsDe(db, s.passage).map((c) => c.label), ["Bien"]);
    assert.equal(dossiersDe(db, s.passage).length, 1);
    const c = aModifier(db, s.version);
    assert.deepEqual([c.note, c.versions[0]!.page, c.versions[0]!.aVerifier, c.versions[0]!.fige], ["à relire", "13", true, true]);
  });

  test("ce qui est reposé à l'identique ne compte pas", (ctx) => {
    const db = monter(ctx);
    const s = saisir(db, { texte: "le soleil", langue: "fr" });
    assert.deepEqual(modifier(db, s.version, { versions: [{ version: s.version, texte: "le soleil", langue: "fr", page: "" }], note: "" }).changements, []);
  });

  test("tout ou rien : une langue malformée n'enregistre ni le texte ni la note", (ctx) => {
    const db = monter(ctx);
    const s = saisir(db, { texte: "le soleil", langue: "fr" });
    assert.throws(() => modifier(db, s.version, {
      versions: [{ version: s.version, texte: "la lune" }, { version: s.version, langue: "français" }], note: "x" }));
    assert.equal(texteDe(db, s.version), "le soleil");
    assert.equal(aModifier(db, s.version).note, null);
  });

  test("une version d'une autre citation est refusée", (ctx) => {
    const db = monter(ctx);
    const a = saisir(db, { texte: "le soleil", langue: "fr" });
    const b = saisir(db, { texte: "la lune", langue: "fr" });
    assert.throws(() => modifier(db, a.version, { versions: [{ version: b.version, texte: "x" }] }), VersionEtrangere);
  });

  test("corriger un texte sous une carte à trous la met à refaire, et l'écran l'avait dit", (ctx) => {
    const db = monter(ctx);
    const s = saisir(db, { texte: "le soleil se lève", langue: "fr" });
    const carte = creerCloze(db, s.version, [{ debut: 3, fin: 9 }]);
    assert.equal(aModifier(db, s.version).versions[0]!.cartes, 1);
    modifier(db, s.version, { versions: [{ version: s.version, texte: "le soleil se couche" }] });
    assert.equal(lire(db, carte).suspendue?.raison, "mask_stale");
    assert.equal(aModifier(db, s.version).versions[0]!.cartes, 0);
  });
});

describe("le repère et le traducteur, corrigés", () => {
  const caverne = (db: ReturnType<typeof ouvrir>) => {
    const s = saisir(db, { texte: "Ἰδὲ γὰρ ἀνθρώπους", langue: "grc",
      adresse: { systeme: "stephanus", libelle: "Rép. 514a", debut: [514, "a"] } });
    return { ...s, tr: versionner(db, { passage: s.passage, texte: "Vois des hommes", langue: "fr", traducteur: "Léon Robin", traducteurTri: "Robin, Léon" }) };
  };
  const tri = (db: ReturnType<typeof ouvrir>, p: string) =>
    db.prepare("SELECT system_id AS s, sort_start AS d, is_preferred AS p FROM locus WHERE passage_id = ? ORDER BY system_id").all(p).map((x) => ({ ...x }));

  test("un repère se relit comme on l'a tapé, se corrige, et sa clé de tri suit", (ctx) => {
    const db = monter(ctx);
    const s = caverne(db);
    const [a] = aModifier(db, s.version).adresses;
    assert.deepEqual([a!.systeme, a!.de, a!.a, a!.libelle, a!.preferee], ["stephanus", "514 a", "", "Rép. 514a", true]);
    const meme = { id: a!.id, systeme: "stephanus", libelle: "Rép. 514a", debut: [514, "a"], preferee: true };
    assert.deepEqual(modifier(db, s.version, { adresses: [meme] }).changements, []);
    modifier(db, s.version, { adresses: [{ ...meme, libelle: "Rép. 515b–517a", debut: [515, "b"], fin: [517, "a"] }] });
    const apres = aModifier(db, s.version).adresses[0]!;
    assert.deepEqual([apres.id, apres.de, apres.a], [a!.id, "515 b", "517 a"]);
    assert.deepEqual(tri(db, s.passage), [{ s: "stephanus", d: "00000515.b", p: 1 }]);
  });

  test("deux repères échangent leur système ; retirer celui qu'on affiche passe à l'autre", (ctx) => {
    const db = monter(ctx);
    const s = caverne(db);
    const id = aModifier(db, s.version).adresses[0]!.id;
    modifier(db, s.version, { adresses: [{ id, systeme: "stephanus", libelle: "x", debut: [1] },
      { systeme: "vulgate", libelle: "Ps 50, 1", debut: [50, 1], preferee: true }] });
    const deux = aModifier(db, s.version).adresses;
    assert.deepEqual(deux.map((x) => [x.systeme, x.preferee]), [["vulgate", true], ["stephanus", false]]);
    modifier(db, s.version, { adresses: [{ id: deux[0]!.id, systeme: "stephanus", libelle: "x", debut: [1] },
      { id: deux[1]!.id, systeme: "vulgate", libelle: "y", debut: [2] }] });
    modifier(db, s.version, { adresses: [{ id: deux[1]!.id, systeme: "vulgate", libelle: "y", debut: [2] }] });
    assert.deepEqual(tri(db, s.passage), [{ s: "vulgate", d: "00000002", p: 1 }]);
    modifier(db, s.version, { adresses: [] });
    assert.deepEqual(tri(db, s.passage), []);
  });

  test("un repère refusé ne change rien, pas même le texte corrigé avec lui", (ctx) => {
    const db = monter(ctx);
    const s = caverne(db);
    const avant = tri(db, s.passage);
    const bon = { systeme: "stephanus", libelle: "x", debut: [1] };
    for (const adresses of [[bon, bon], [{ ...bon, debut: [] }], [{ ...bon, systeme: "nulle-part" }], [{ ...bon, id: "PAS-LE-SIEN" }],
                            [{ ...bon, debut: [9], fin: [2] }]])
      assert.throws(() => modifier(db, s.version, { versions: [{ version: s.version, texte: "autre" }], adresses }));
    assert.deepEqual(tri(db, s.passage), avant);
    assert.equal(texteDe(db, s.version), "Ἰδὲ γὰρ ἀνθρώπους");
  });

  test("le traducteur se corrige, à plusieurs, s'efface, et suit le rôle", (ctx) => {
    const db = monter(ctx);
    const s = caverne(db);
    const lu = () => aModifier(db, s.version).versions.find((v) => v.version === s.tr)!.traducteur;
    const role = () => db.prepare("SELECT DISTINCT role AS r FROM text_version_creator WHERE version_id = ?").all(s.tr).map((x) => x.r);
    const poser = (v: object) => modifier(db, s.version, { versions: [{ version: s.tr, ...v }] }).changements.map((c) => c.genre);
    assert.equal(lu(), "Robin, Léon");
    assert.deepEqual(poser({ traducteur: "Robin, Léon" }), []);
    assert.deepEqual(poser({ traducteur: "Leroux, Georges ; Moreau, Joseph" }), ["traducteur"]);
    assert.equal(lu(), "Leroux, Georges ; Moreau, Joseph");
    poser({ role: "transliteration" });
    assert.deepEqual(role(), ["transliterator"]);
    assert.deepEqual(poser({ role: "original", traducteur: "" }), ["role", "traducteur"]);
    assert.equal(lu(), "");
    assert.throws(() => poser({ traducteur: "Robin, Léon" }), /original/);
  });

  test("par la couture : les rangs tapés, et un repère à moitié donné est refusé", async (ctx) => {
    const db = monter(ctx);
    const s = caverne(db);
    const poster = (adresses: unknown) => traiter(db, { methode: "POST", chemin: "/api/modifier", parametres: new URLSearchParams(), corps: { version: s.version, adresses } });
    assert.equal((await poster([{ systeme: "stephanus", composantes: "517 a", "jusqu-a": "", libelle: "" }])).statut, 200);
    assert.deepEqual(aModifier(db, s.version).adresses.map((a) => [a.de, a.libelle]), [["517 a", "517 a"]]);
    for (const x of [[{ composantes: "1" }], [{}], [{ systeme: "stephanus", rangs: "1" }], "x"])
      assert.equal((await poster(x)).statut, 400, JSON.stringify(x));
  });
});

describe("une page à côté de l'emplacement de la liseuse", () => {
  const kindle = (db: ReturnType<typeof ouvrir>, texte: string, locator: string, edition?: string) =>
    saisir(db, { texte, langue: "fr", locator, typeLocator: "kindle_location", ...(edition ? { edition } : {}) });

  test("la page devient le lieu cité, l'emplacement reste ; la page retirée, il revient", (ctx) => {
    const db = monter(ctx);
    const { version } = kindle(db, "le soleil", "4102-4104");
    const poser = (v: object) => modifier(db, version, { versions: [{ version, ...v }] }).changements.map((c) => c.genre);
    assert.deepEqual(aModifier(db, version).versions[0]!.lecture, { type: "kindle_location", valeur: "4102-4104" });
    assert.deepEqual(poser({ page: "273" }), ["page"]);
    const t = parVersion(db, version)!;
    assert.deepEqual([t.locator, t.typeLocator, t.lecture], ["273", "page", { locator: "4102-4104", type: "kindle_location" }]);
    assert.deepEqual(poser({ page: "273", emplacement: "4102-4104" }), []);
    assert.deepEqual(poser({ page: "274", emplacement: "4110" }), ["page", "emplacement"]);
    assert.deepEqual(poser({ page: "" }), ["page"]);
    assert.deepEqual(lieuxDe(db, version), { page: null, lecture: { type: "kindle_location", valeur: "4110" } });
    assert.equal(parVersion(db, version)!.locator, "4110");
    assert.deepEqual(poser({ emplacement: "" }), ["emplacement"]);
    assert.deepEqual(lieuxDe(db, version), { page: null, lecture: null });
  });

  test("un emplacement mal écrit est refusé, et une position EPUB ne se retape pas", (ctx) => {
    const db = monter(ctx);
    const { version } = kindle(db, "le soleil", "4102");
    for (const emplacement of ["empl. 4102", "chapitre 3"])
      assert.throws(() => modifier(db, version, { versions: [{ version, page: "9", emplacement }] }));
    assert.deepEqual(lieuxDe(db, version), { page: null, lecture: { type: "kindle_location", valeur: "4102" } });
    const epub = saisir(db, { texte: "la lune", langue: "fr", locator: "epubcfi(/6/14)", typeLocator: "epub_cfi" }).version;
    modifier(db, epub, { versions: [{ version: epub, page: "12" }] });
    assert.deepEqual(lieuxDe(db, epub), { page: "12", lecture: { type: "epub_cfi", valeur: "epubcfi(/6/14)" } });
    assert.throws(() => modifier(db, epub, { versions: [{ version: epub, emplacement: "12" }] }), /Kindle/);
  });

  test("dans un livre où une seule citation a sa page, l'ordre reste celui du livre", (ctx) => {
    const db = monter(ctx);
    db.prepare("INSERT INTO edition (id, label) VALUES ('E', 'La République')").run();
    const loin = kindle(db, "loin", "4102", "E"), pres = kindle(db, "près", "500", "E");
    modifier(db, loin.version, { versions: [{ version: loin.version, page: "273" }] });
    assert.deepEqual(chercher(db, { editions: ["E"] }, { ordre: "texte" }).trouvailles.map((t) => t.version), [pres.version, loin.version]);
  });

  test("par la couture : l'écran reçoit l'emplacement annoncé, la fiche montre les deux", async (ctx) => {
    const db = monter(ctx);
    const { version } = kindle(db, "le soleil", "4102");
    const appeler = async (methode: "GET" | "POST", chemin: string, corps?: unknown) =>
      (await traiter(db, { methode, chemin, parametres: new URLSearchParams({ version }), corps })) as { statut: number; corps: any };
    assert.equal((await appeler("POST", "/api/modifier", { version, versions: [{ version, page: "273", emplacement: "4103" }] })).statut, 200);
    assert.equal((await appeler("GET", "/api/modifier")).corps.versions[0].lecture.annonce, "empl. 4103");
    const v = (await appeler("GET", "/api/fiche")).corps.versions[0];
    assert.deepEqual([v.annonce, v.lecture], ["p. 273", "empl. 4103"]);
  });
});
