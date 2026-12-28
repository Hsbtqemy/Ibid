// IMP-1 — l'import des liseuses, éprouvé sur des fichiers fabriqués à la main.
//
// Écrit le 13 décembre AVANT les relevés sur fichiers réels, que la fiche demandait d'abord :
// la machine de l'auteur était éteinte, et l'import a été demandé quand même. Ces essais
// tiennent donc ce qui ne dépend pas du fichier réel — les garanties : rien sans
// `--ecrire`, rien de modifié à la source, rien de doublé, rien de retiré, la note hors du
// texte cité — et ils fixent la forme PUBLIQUE du format telle qu'on la connaît. Le
// relevé d'un vrai fichier dira ce qui manque ; ce qui ne se reconnaît pas est compté,
// jamais deviné.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { dossierTemporaire } from "../temporaire.ts";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { lireKindle, position, cleKindle } from "../../noyau/import/kindle.ts";
import { ouvrirCopieKobo, lireSurlignagesKobo, SchemaKoboInattendu } from "../../noyau/import/kobo.ts";
import {
  ecrireSurlignages, dejaEnBase, portee, reprendreSurlignage, listerSurlignagesEcartes, type Surlignage,
} from "../../noyau/import/liseuse.ts";
import { modifier } from "../../noyau/modele/modifier.ts";
import { lieuxDe } from "../../noyau/modele/lieux.ts";
import { supprimer } from "../../noyau/modele/supprimer.ts";
import { chercher } from "../../noyau/recherche/chercher.ts";
import { traiter } from "../../coques/web/api.ts";
import { appareilDuFichier } from "../../noyau/import/recueil.ts";
import { lignesDuRecueil, avisDuRecueil, type Recueil } from "../../coques/web/public/vue.js";
import { tmpdir } from "node:os";

const BOITE = dossierTemporaire("ibid-recueil-");
const S = "=".repeat(10);
const entree = (titre: string, meta: string, texte: string) => `${titre}\n${meta}\n\n${texte}\n${S}\n`;

const LIVRE = "La République (Platon)";
const FR = (pos: string, quand = "mardi 3 mars 2026 14:22:31") =>
  `- Votre surlignement sur la page 273 | emplacement ${pos} | Ajouté le ${quand}`;
const PASSAGE = "Représente-toi maintenant notre nature, selon qu'elle est ou n'est pas éclairée par l'éducation.";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const versSurlignages = (k: ReturnType<typeof lireKindle>): Surlignage[] => k.surlignages.map((s) => ({
  cle: s.cle, ouvrage: s.ouvrage, texte: s.texte, note: s.note, langue: null,
  page: s.page, emplacement: s.emplacement, position: null, ajouteLe: s.ajouteLe,
}));

describe("Kindle : la sorte et la position se lisent dans sept langues, et le reste se compte", () => {
  test("surlignage, note et signet sont distingués, et seul le premier devient une citation", () => {
    const k = lireKindle(
      entree(LIVRE, FR("4102-4104"), PASSAGE) +
      entree(LIVRE, "- Votre note sur la page 273 | emplacement 4104 | Ajouté le mardi 3 mars 2026 14:23:00", "ma note") +
      entree(LIVRE, "- Votre signet sur la page 280 | emplacement 4200 | Ajouté le mardi 3 mars 2026 14:30:00", ""));
    assert.equal(k.surlignages.length, 1);
    assert.equal(k.signets, 1);
    // La note se pose sur le surlignage qui FINIT là où elle est.
    assert.equal(k.surlignages[0]!.note, "ma note");
    assert.equal(k.surlignages[0]!.texte, PASSAGE, "la note n'entre jamais dans le texte");
    assert.equal(k.surlignages[0]!.emplacement, "4102-4104");
    assert.equal(k.surlignages[0]!.page, "273");
  });

  test("anglais, allemand, espagnol, italien, l'ancien « Loc. » abrégé et la page en romains", () => {
    assert.deepEqual(position("- Your Highlight on page 12 | Location 145-147 | Added on Tuesday, 3 March 2026 2:22:31 PM"),
                     { page: "12", debut: "145", fin: "147" });
    assert.deepEqual(position("- Ihre Markierung auf Seite 45 | Position 890-893 | Hinzugefügt am Montag, 9. März 2026 21:03:10"),
                     { page: "45", debut: "890", fin: "893" });
    assert.deepEqual(position("- Tu subrayado en la página 9 | posición 120-121 | Añadido el lunes, 2 de marzo de 2026 10:00:00"),
                     { page: "9", debut: "120", fin: "121" });
    assert.deepEqual(position("- La tua evidenziazione a pagina 3 | posizione 50-52 | Aggiunto in data lunedì 2 marzo 2026 10:00:00"),
                     { page: "3", debut: "50", fin: "52" });
    // « 1234-36 » veut dire 1234 à 1236 : l'ancien format abrège la borne haute.
    assert.deepEqual(position("- Highlight Loc. 1234-36 | Added on Monday, March 2, 2026, 10:00 AM"),
                     { page: null, debut: "1234", fin: "1236" });
    assert.deepEqual(position("- Your Highlight on page xii | Location 80-81 | Added on Monday, 2 March 2026 10:00:00"),
                     { page: "xii", debut: "80", fin: "81" });
  });

  test("une forme inconnue n'est ni devinée ni importée : elle est comptée, avec sa ligne", () => {
    const k = lireKindle(
      entree(LIVRE, "- Uw markeerding op pagina 3 | locatie 50 | Toegevoegd op maandag 2 maart 2026 10:00:00", "x") +
      entree(LIVRE, "- Your Highlight on page 3 | Spot 50 | Added on Monday, 2 March 2026 10:00:00", "y"));
    assert.equal(k.surlignages.length, 0);
    assert.equal(k.nonReconnues.length, 2);
    assert.match(k.nonReconnues[0]!.pourquoi, /sorte/);
    assert.match(k.nonReconnues[1]!.pourquoi, /nombre/);
  });

  test("la limite de l'éditeur n'est pas un texte cité", () => {
    const k = lireKindle(entree(LIVRE, FR("10-12"), "<You have reached the clipping limit for this item>"));
    assert.equal(k.surlignages.length, 0);
    assert.deepEqual(k.limites.map((l) => l.ouvrage), [LIVRE]);
  });

  test("un surlignage étendu : le plus récent l'emporte, et l'ancien est nommé", () => {
    const court = "Représente-toi maintenant notre nature, selon qu'elle est éclairée.";
    const k = lireKindle(
      entree(LIVRE, FR("4102-4103"), court) +
      entree(LIVRE, FR("4102-4104", "jeudi 5 mars 2026 09:11:02"), PASSAGE));
    assert.equal(k.surlignages.length, 1);
    assert.equal(k.surlignages[0]!.texte, PASSAGE);
    assert.equal(k.remplaces.length, 1);
    assert.equal(k.remplaces[0]!.cle, cleKindle(LIVRE, "4102", court));
  });

  test("deux surlignages DIFFÉRENTS au même emplacement restent deux", () => {
    const k = lireKindle(
      entree(LIVRE, FR("500-501"), "Une phrase qui commence d'une façon.") +
      entree(LIVRE, FR("500-502"), "Tout autre chose, au même endroit."));
    assert.equal(k.surlignages.length, 2);
    assert.equal(k.remplaces.length, 0);
  });

  test("un fichier en UTF-16 se lit comme un autre", () => {
    const octets = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(entree(LIVRE, FR("1-2"), PASSAGE), "utf16le")]);
    assert.equal(lireKindle(octets).surlignages.length, 1);
  });
});

describe("l'écriture : ce que l'import n'a pas le droit de faire", () => {
  const fichier = entree(LIVRE, FR("4102-4104"), PASSAGE) +
    entree(LIVRE, "- Votre note sur la page 273 | emplacement 4104 | Ajouté le mardi 3 mars 2026 14:23:00", "à relire") +
    entree("Ion (Platon)", FR("10-12"), "Ce n'est pas un art qui te fait parler, c'est une puissance divine.");
  const P = portee("kindle", "kindle");

  test("sans « écrire », rien n'est écrit — et l'annonce dit ce qui le serait", (ctx) => {
    const db = monter(ctx);
    const r = ecrireSurlignages(db, "kindle", P, versSurlignages(lireKindle(fichier)), { ecrire: false, langueParDefaut: "fr" });
    assert.equal(r.nouveaux, 2);
    assert.equal(r.ouvrages.nouveaux.length, 2);
    assert.equal(Number((db.prepare("SELECT count(*) AS n FROM text_version").get() as { n: number }).n), 0);
    assert.equal(Number((db.prepare("SELECT count(*) AS n FROM edition").get() as { n: number }).n), 0);
  });

  test("écrire, puis réécrire le même fichier : rien n'est doublé", (ctx) => {
    const db = monter(ctx);
    const liste = versSurlignages(lireKindle(fichier));
    ecrireSurlignages(db, "kindle", P, liste, { ecrire: true, langueParDefaut: "fr" });
    const r = ecrireSurlignages(db, "kindle", P, liste, { ecrire: true, langueParDefaut: "fr" });
    assert.equal(r.nouveaux, 0);
    assert.equal(r.inchanges, 2);
    assert.equal(Number((db.prepare("SELECT count(*) AS n FROM text_version").get() as { n: number }).n), 2);
    // Deux surlignages du même ouvrage ne font qu'une édition, et l'ouvrage la nomme.
    assert.equal(Number((db.prepare("SELECT count(*) AS n FROM edition").get() as { n: number }).n), 2);
  });

  test("la citation se retrouve par ses mots, porte son emplacement, et la note reste à côté", (ctx) => {
    const db = monter(ctx);
    ecrireSurlignages(db, "kindle", P, versSurlignages(lireKindle(fichier)), { ecrire: true, langueParDefaut: "fr" });
    assert.equal(chercher(db, { texte: "eclairee par l'education" }).total, 1);
    const v = db.prepare(`SELECT v.id, v.text_raw, v.language, rh.note, e.label
                            FROM text_version v JOIN reader_highlight rh ON rh.version_id = v.id
                            JOIN edition e ON e.id = v.edition_id WHERE rh.note IS NOT NULL`).get() as Record<string, unknown>;
    assert.equal(v.text_raw, PASSAGE);
    assert.equal(v.note, "à relire");
    assert.deepEqual(lieuxDe(db, String(v.id)), { page: "273", lecture: { type: "kindle_location", valeur: "4102-4104" } },
      "la page se cite, et l'emplacement ne sort jamais en fausse page");
    assert.equal(v.language, "fr");
    assert.equal(v.label, "La République", "l'auteur n'est plus collé au titre");
    assert.equal(chercher(db, { texte: "à relire" }).total, 0, "la note n'est pas cherchée comme texte cité");
  });

  test("une citation corrigée ici n'est pas écrasée par le texte de l'appareil", (ctx) => {
    const db = monter(ctx);
    const liste = versSurlignages(lireKindle(fichier));
    ecrireSurlignages(db, "kindle", P, liste, { ecrire: true, langueParDefaut: "fr" });
    db.prepare("UPDATE text_version SET text_raw = ? WHERE text_raw = ?").run(PASSAGE.replace("Représente", "Compare"), PASSAGE);
    const r = ecrireSurlignages(db, "kindle", P, liste, { ecrire: true, langueParDefaut: "fr" });
    assert.equal(r.preserves, 1);
    assert.ok(db.prepare("SELECT 1 FROM text_version WHERE text_raw LIKE 'Compare%'").get());
  });

  test("un emplacement corrigé et une page ajoutée survivent à un nouvel import", (ctx) => {
    const db = monter(ctx);
    const liste = versSurlignages(lireKindle(fichier));
    const importer = () => ecrireSurlignages(db, "kindle", P, liste, { ecrire: true, langueParDefaut: "fr" });
    importer();
    const { id } = db.prepare("SELECT id FROM text_version WHERE text_raw = ?").get(PASSAGE) as { id: string };
    modifier(db, id, { versions: [{ version: id, page: "275" }] });
    assert.equal(importer().pages, 0);
    assert.deepEqual(lieuxDe(db, id), { page: "275", lecture: { type: "kindle_location", valeur: "4102-4104" } });
    modifier(db, id, { versions: [{ version: id, emplacement: "4100-4104" }] });
    importer();
    importer();
    assert.deepEqual(lieuxDe(db, id), { page: "275", lecture: { type: "kindle_location", valeur: "4100-4104" } });
    modifier(db, id, { versions: [{ version: id, emplacement: "" }] });
    importer();
    assert.deepEqual(lieuxDe(db, id), { page: "275", lecture: null }, "retiré ici, il ne revient pas");
    modifier(db, id, { versions: [{ version: id, page: "" }] });
    assert.equal(importer().pages, 0);
    assert.equal(lieuxDe(db, id).page, null, "la page non plus");
  });

  test("une citation entrée sans sa page la reçoit à l'import suivant, sauf si on laisse le livre", (ctx) => {
    const db = monter(ctx);
    const liste = versSurlignages(lireKindle(fichier));
    const importer = (l: Surlignage[], o = {}) => ecrireSurlignages(db, "kindle", P, l, { ecrire: true, langueParDefaut: "fr", ...o });
    // L'état d'avant : la page du fichier était ignorée.
    importer(liste.map((s) => ({ ...s, page: null })));
    const { id } = db.prepare("SELECT id FROM text_version WHERE text_raw = ?").get(PASSAGE) as { id: string };
    const seul = { page: null, lecture: { type: "kindle_location", valeur: "4102-4104" } };
    assert.deepEqual(lieuxDe(db, id), seul);
    const annonce = importer(liste, { ecrire: false });
    assert.deepEqual([annonce.pages, annonce.parOuvrage[0]!.pages, annonce.nouveaux], [2, 1, 0]);
    assert.equal(importer(liste, { laisser: { [LIVRE]: true } }).pages, 1);
    assert.deepEqual(lieuxDe(db, id), seul, "l'annonce et le livre laissé n'écrivent rien");
    importer(liste);
    assert.deepEqual(lieuxDe(db, id), { ...seul, page: "273" });
    assert.equal(importer(liste).pages, 0, "une fois suffit");
  });

  test("un surlignage disparu du fichier laisse sa citation en place", (ctx) => {
    const db = monter(ctx);
    ecrireSurlignages(db, "kindle", P, versSurlignages(lireKindle(fichier)), { ecrire: true, langueParDefaut: "fr" });
    ecrireSurlignages(db, "kindle", P, versSurlignages(lireKindle(entree(LIVRE, FR("1-2"), "autre chose"))),
                      { ecrire: true, langueParDefaut: "fr" });
    assert.equal(Number((db.prepare("SELECT count(*) AS n FROM text_version").get() as { n: number }).n), 3);
  });

  test("une citation supprimée ici ne revient pas au recueil suivant, et se reprend", (ctx) => {
    const db = monter(ctx);
    const liste = versSurlignages(lireKindle(fichier));
    ecrireSurlignages(db, "kindle", P, liste, { ecrire: true, langueParDefaut: "fr" });
    const v = db.prepare("SELECT id FROM text_version WHERE text_raw = ?").get(PASSAGE) as { id: string };
    const annonce = supprimer(db, v.id);
    assert.ok(annonce.liseuse, "l'annonce sait que la citation vient d'une liseuse");
    assert.equal(annonce.liseuse!.note, true, "et qu'une note du lecteur part avec");
    const c = supprimer(db, v.id, { ecrire: true, raison: "doublon" });
    assert.equal(c.ecarte, true);
    assert.equal(c.origine, null, "ce n'est pas une annotation Zotero");

    const r = ecrireSurlignages(db, "kindle", P, liste, { ecrire: true, langueParDefaut: "fr" });
    assert.equal(r.ecartes, 1);
    assert.equal(r.nouveaux, 0);
    assert.equal(r.notes, 0, "la note d'un surlignage écarté n'est pas comptée comme gardée");
    assert.equal(chercher(db, { texte: "eclairee par l'education" }).total, 0);

    const [e] = listerSurlignagesEcartes(db);
    assert.equal(e!.origin_scope, P);
    assert.equal(e!.ouvrage, LIVRE);
    assert.equal(e!.raison, "doublon");
    assert.match(e!.extrait!, /^Représente-toi/);

    // Sous un AUTRE appareil, la décision ne vaut pas : la clé n'est unique que sous sa portée.
    const ailleurs = ecrireSurlignages(db, "kindle", portee("kindle", "Oasis"), liste,
                                       { ecrire: false, langueParDefaut: "fr" });
    assert.equal(ailleurs.ecartes, 0);

    assert.equal(reprendreSurlignage(db, e!.origin_key), true);
    assert.equal(reprendreSurlignage(db, e!.origin_key), false, "reprendre deux fois ne fait rien");
    const repris = ecrireSurlignages(db, "kindle", P, liste, { ecrire: true, langueParDefaut: "fr" });
    assert.equal(repris.nouveaux, 1);
    assert.equal(chercher(db, { texte: "eclairee par l'education" }).total, 1);
  });

  test("une citation saisie à la main n'écarte rien en partant", (ctx) => {
    const db = monter(ctx);
    db.prepare("INSERT INTO passage (id) VALUES ('P1')").run();
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin, is_base)
                VALUES ('V1','P1','original','fr','texte saisi','own','manual',1)`).run();
    const c = supprimer(db, "V1", { ecrire: true });
    assert.equal(c.liseuse, null);
    assert.equal(c.ecarte, false);
    assert.equal(listerSurlignagesEcartes(db).length, 0);
  });

  test("le même fichier sous deux appareils donne deux citations, et non une écrasée", (ctx) => {
    const db = monter(ctx);
    const liste = versSurlignages(lireKindle(fichier));
    ecrireSurlignages(db, "kindle", portee("kindle", "Paperwhite"), liste, { ecrire: true, langueParDefaut: "fr" });
    ecrireSurlignages(db, "kindle", portee("kindle", "Oasis"), liste, { ecrire: true, langueParDefaut: "fr" });
    assert.equal(Number((db.prepare("SELECT count(*) AS n FROM text_version").get() as { n: number }).n), 4);
  });

  test("l'ancienne forme d'un surlignage étendu, déjà en base, est comptée et jamais touchée", (ctx) => {
    const db = monter(ctx);
    const court = "Représente-toi maintenant notre nature, selon qu'elle est éclairée.";
    const avant = entree(LIVRE, FR("4102-4103"), court);
    ecrireSurlignages(db, "kindle", P, versSurlignages(lireKindle(avant)), { ecrire: true, langueParDefaut: "fr" });
    const k = lireKindle(avant + entree(LIVRE, FR("4102-4104", "jeudi 5 mars 2026 09:11:02"), PASSAGE));
    ecrireSurlignages(db, "kindle", P, versSurlignages(k), { ecrire: true, langueParDefaut: "fr" });
    assert.equal(dejaEnBase(db, P, k.remplaces.map((r) => r.cle)), 1);
    assert.ok(db.prepare("SELECT 1 FROM text_version WHERE text_raw = ?").get(court), "l'ancienne reste");
  });

  test("un ouvrage qui ressemble à une notice de Zotero est signalé, jamais rapproché", (ctx) => {
    const db = monter(ctx);
    db.prepare("INSERT INTO edition (id, label, zotero_library_type, zotero_library_id, zotero_item_key) VALUES ('E1','Platon, La République, GF, 2002','users','0','ABCD2345')").run();
    const r = ecrireSurlignages(db, "kindle", P, versSurlignages(lireKindle(fichier)), { ecrire: true, langueParDefaut: "fr" });
    assert.deepEqual(r.connusDeZotero.map((z) => z.ouvrage), [LIVRE]);
    assert.equal(Number((db.prepare("SELECT count(*) AS n FROM text_version WHERE edition_id = 'E1'").get() as { n: number }).n), 0);
  });
});

/** Une base qui ressemble à celle d'un Kobo, sur le schéma public connu. */
async function baseKobo(nom: string, o: { sansText?: boolean } = {}): Promise<string> {
  const { DatabaseSync } = await import("node:sqlite");
  const chemin = join(BOITE, `${nom}.sqlite`);
  const db = new DatabaseSync(chemin);
  db.exec(`CREATE TABLE Bookmark (BookmarkID TEXT PRIMARY KEY, VolumeID TEXT, ContentID TEXT,
    StartContainerPath TEXT, StartOffset INTEGER, EndContainerPath TEXT, EndOffset INTEGER,
    ${o.sansText ? "" : "Text TEXT,"} Annotation TEXT, Type TEXT, Hidden TEXT, DateCreated TEXT)`);
  db.exec(`CREATE TABLE content (ContentID TEXT, ContentType INTEGER, Title TEXT, Attribution TEXT, Language TEXT)`);
  if (o.sansText) { db.close(); return chemin; }
  db.prepare("INSERT INTO content VALUES ('file:///mnt/onboard/ion.epub', 6, 'Ion', 'Platon', 'fr')").run();
  const ins = db.prepare("INSERT INTO Bookmark VALUES (?,?,?,?,?,?,?,?,?,?,?,?)");
  ins.run("aaaa-1", "file:///mnt/onboard/ion.epub", "ch1", "span#kobo\\.3\\.1", 0, "span#kobo\\.3\\.1", 40,
          // Les blancs du XHTML autour du passage, que Kobo garde souvent.
          "\n    Ce n'est pas un art qui te fait parler.  \n", null, "highlight", "false", "2026-03-01T10:00:00Z");
  ins.run("aaaa-2", "file:///mnt/onboard/ion.epub", "ch1", "span#kobo\\.4\\.1", 0, "span#kobo\\.4\\.1", 30,
          "c'est une puissance divine", "Socrate ironise ?", "note", "false", "2026-03-01T10:05:00Z");
  ins.run("aaaa-3", "file:///mnt/onboard/ion.epub", "ch1", "span#kobo\\.5\\.1", 0, null, null,
          null, null, "dogear", "false", "2026-03-01T10:06:00Z");
  ins.run("aaaa-4", "file:///mnt/onboard/ion.epub", "ch1", "span#kobo\\.6\\.1", 0, null, null,
          "un passage effacé par le lecteur", null, "highlight", "true", "2026-03-01T10:07:00Z");
  db.close();
  return chemin;
}

describe("Kobo : une copie, l'identifiant donné, et la note à côté", () => {
  test("la base est lue sur une copie : l'original et son dossier n'ont pas bougé d'un octet", async () => {
    const chemin = await baseKobo("intacte");
    const empreinte = () => createHash("sha256").update(readFileSync(chemin)).digest("hex");
    const avant = empreinte(), fichiers = readdirSync(BOITE).sort();
    const { db, fermer } = await ouvrirCopieKobo(chemin);
    const lu = lireSurlignagesKobo(db);
    fermer();
    assert.equal(empreinte(), avant);
    assert.deepEqual(readdirSync(BOITE).sort(), fichiers, "aucun -shm, aucun -wal ne naît à côté");
    assert.equal(lu.surlignages.length, 2);
    assert.equal(lu.sansTexte, 1, "le marque-page n'est pas une citation");
    assert.equal(lu.caches, 1, "ce que le lecteur a effacé n'entre pas");
  });

  test("l'identifiant de Kobo sert d'identité, la langue vient du livre, la note reste à côté", async (ctx) => {
    const db = monter(ctx);
    const { db: k, fermer } = await ouvrirCopieKobo(await baseKobo("identite"));
    const lu = lireSurlignagesKobo(k);
    fermer();
    const P = portee("kobo", "kobo");
    ecrireSurlignages(db, "kobo", P, lu.surlignages, { ecrire: true, langueParDefaut: "und" });
    const r = ecrireSurlignages(db, "kobo", P, lu.surlignages, { ecrire: true, langueParDefaut: "und" });
    assert.equal(r.inchanges, 2);
    const v = db.prepare(`SELECT v.origin_key, v.language, v.locator, rh.note, rh.position_json, e.label
                            FROM text_version v JOIN reader_highlight rh ON rh.version_id = v.id
                            JOIN edition e ON e.id = v.edition_id WHERE v.origin_key = 'aaaa-2'`).get() as Record<string, unknown>;
    assert.equal(v.language, "fr");
    assert.equal(v.note, "Socrate ironise ?");
    assert.equal(v.label, "Ion");
    assert.equal(v.locator, null, "Kobo ne donne pas de page, et on n'en invente pas");
    assert.match(String(v.position_json), /kobo/);
    const t = db.prepare("SELECT text_raw FROM text_version WHERE origin_key = 'aaaa-1'").get() as { text_raw: string };
    assert.equal(t.text_raw, "Ce n'est pas un art qui te fait parler.", "les blancs de bord du XHTML partent");
  });

  test("une base sans la colonne du texte est refusée en la nommant", async () => {
    const { db, fermer } = await ouvrirCopieKobo(await baseKobo("sans-texte", { sansText: true }));
    try { assert.throws(() => lireSurlignagesKobo(db), (e: Error) => e instanceof SchemaKoboInattendu && /Text/.test(e.message)); }
    finally { fermer(); }
  });
});

describe("la commande", () => {
  test("le fichier lu n'est pas modifié, et sans --ecrire la base reste vide", async () => {
    const { execFileSync } = await import("node:child_process");
    const fichier = join(BOITE, "My Clippings.txt");
    writeFileSync(fichier, entree(LIVRE, FR("4102-4104"), PASSAGE));
    const avant = readFileSync(fichier);
    const base = join(BOITE, "commande.db");
    const cmd = (...a: string[]) => execFileSync(process.execPath,
      ["--disable-warning=ExperimentalWarning", "noyau/import/recueillir.ts", "--base", base, "--clippings", fichier, ...a],
      { encoding: "utf8" });
    assert.match(cmd(), /Rien n'a été écrit/);
    assert.match(cmd("--ecrire", "--langue", "grc"), /1 nouveau/);
    assert.match(cmd("--ecrire"), /0 nouveau\(x\), 1 déjà là/);
    assert.deepEqual(readFileSync(fichier), avant);
  });
});

describe("l'écran : le même recueil, sans la ligne de commande", () => {
  const poster = (db: ReturnType<typeof ouvrir>, octets: Uint8Array | undefined, params = "") =>
    traiter(db, { methode: "POST", chemin: "/api/recueillir", parametres: new URLSearchParams(params),
                  ...(octets ? { corps: octets } : {}) });
  const kindle = () => new Uint8Array(Buffer.from(
    entree(LIVRE, FR("4102-4104"), PASSAGE) +
    entree(LIVRE, "- Votre note sur la page 273 | emplacement 4104 | Ajouté le mardi 3 mars 2026 14:23:00", "ma note")));
  const compte = (db: ReturnType<typeof ouvrir>) =>
    Number((db.prepare("SELECT count(*) AS n FROM text_version").get() as { n: number }).n);

  test("annoncer n'écrit rien ; écrire écrit ; réécrire ne double rien", async (ctx) => {
    const db = monter(ctx);
    const vu = await poster(db, kindle(), "langue=fr");
    assert.equal(vu.statut, 200, JSON.stringify(vu.corps));
    const r = vu.corps as Recueil;
    assert.equal(r.lecture.appareil, "kindle");
    assert.equal(r.rapport.nouveaux, 1);
    assert.equal(r.rapport.ecrit, false);
    assert.equal(compte(db), 0);
    // Les surlignages eux-mêmes ne repartent pas vers l'écran.
    assert.ok(!("surlignages" in (r.lecture as object)));
    assert.deepEqual(r.rapport.parOuvrage.map((o) => [o.ouvrage, o.surlignages, o.nouveaux]), [[LIVRE, 1, 1]]);
    assert.equal(r.rapport.extraits, null, "les surlignages ne repartent que sur demande");

    const fait = await poster(db, kindle(), "langue=fr&ecrire=oui");
    assert.equal((fait.corps as Recueil).rapport.ecrit, true);
    assert.equal(compte(db), 1);
    const encore = (await poster(db, kindle(), "langue=fr&ecrire=oui")).corps as Recueil;
    assert.equal(encore.rapport.inchanges, 1);
    assert.equal(compte(db), 1);
  });

  test("le compte rendu ne nomme aucune option de ligne de commande", async (ctx) => {
    const db = monter(ctx);
    const r = (await poster(db, kindle())).corps as Recueil;
    const tout = [...lignesDuRecueil(r).flat(), ...avisDuRecueil(r)].join("\n");
    assert.doesNotMatch(tout, /--/);
    assert.match(tout, /und — non déterminée/);
    assert.ok(avisDuRecueil(r).some((a) => /Langue inconnue/.test(a)));
  });

  test("une base Kobo se reconnaît à sa signature, et sa copie ne survit pas à l'appel", async (ctx) => {
    const db = monter(ctx);
    const octets = new Uint8Array(readFileSync(await baseKobo("ecran")));
    assert.equal(appareilDuFichier(octets), "kobo");
    assert.equal(appareilDuFichier(kindle()), "kindle");
    const copies = () => readdirSync(tmpdir()).filter((f) => f.startsWith("ibid-kobo-")).length;
    const avant = copies();
    const r = await poster(db, octets, "ecrire=oui&nom=liseuse%20du%20bureau");
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    const c = r.corps as Recueil;
    assert.equal(c.lecture.appareil, "kobo");
    assert.equal(c.portee, "kobo:liseuse du bureau");
    assert.equal(c.rapport.nouveaux, 2);
    assert.equal(copies(), avant, "aucune copie temporaire ne reste");
  });

  test("ce que la route refuse, elle le dit — et n'écrit rien", async (ctx) => {
    const db = monter(ctx);
    const refus = async (octets: Uint8Array | undefined, params: string, motif: RegExp) => {
      const r = await poster(db, octets, params);
      assert.equal(r.statut, 400, `${params} : ${JSON.stringify(r.corps)}`);
      assert.match((r.corps as { erreur: string }).erreur, motif);
    };
    await refus(undefined, "", /aucun fichier reçu/);
    await refus(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "",
                /aucune entrée de liseuse/);
    await refus(kindle(), "ecrire=true", /« ecrire » se dit « oui »/);
    await refus(kindle(), "base=/tmp/x.db", /champ inconnu : base/);
    await refus(kindle(), "langue=fr_FR&ecrire=oui", /./);
    await refus(new Uint8Array(readFileSync(await baseKobo("ecran-sans-texte", { sansText: true }))),
                "ecrire=oui", /Bookmark/);
    assert.equal(compte(db), 0);
  });
});

describe("l'annonce, ouvrage par ouvrage (écran 2)", () => {
  const AUTRE = "Pensées (Pascal)";
  const deux = () => new Uint8Array(Buffer.from(
    entree(LIVRE, FR("4102-4104"), PASSAGE) +
    entree(AUTRE, FR("10-12"), "Le cœur a ses raisons que la raison ne connaît point.") +
    entree(AUTRE, FR("20-22"), "L'homme n'est qu'un roseau, le plus faible de la nature.")));
  const poster = (db: ReturnType<typeof ouvrir>, params: Record<string, string>) =>
    traiter(db, { methode: "POST", chemin: "/api/recueillir", parametres: new URLSearchParams(params), corps: deux() });

  test("chaque ouvrage a sa ligne, et chaque colonne retombe sur son total", async (ctx) => {
    const db = monter(ctx);
    const r = (await poster(db, { langue: "fr" })).corps as Recueil;
    assert.deepEqual(r.rapport.parOuvrage.map((o) => [o.ouvrage, o.surlignages, o.nouveaux, o.langue]),
                     [[LIVRE, 1, 1, "fr"], [AUTRE, 2, 2, "fr"]]);
    assert.equal(r.rapport.parOuvrage.reduce((n, o) => n + o.nouveaux, 0), r.rapport.nouveaux);
    assert.ok(r.rapport.parOuvrage.every((o) => o.source.nouvelle), "aucune édition n'existe encore");
    const ecrit = (await poster(db, { langue: "fr", ecrire: "oui" })).corps as Recueil;
    assert.ok(ecrit.rapport.parOuvrage.every((o) => !o.source.nouvelle && o.source.edition),
              "relue après l'écriture, la table ne dit plus « nouvelle »");
    const encore = (await poster(db, { langue: "fr" })).corps as Recueil;
    assert.deepEqual(encore.rapport.parOuvrage.map((o) => [o.inchanges, o.source.nouvelle]), [[1, false], [2, false]]);
  });

  test("une langue choisie pour un ouvrage l'emporte, et ne touche pas l'autre", async (ctx) => {
    const db = monter(ctx);
    const r = (await poster(db, { langue: "fr", langues: JSON.stringify({ [LIVRE]: "grc" }), ecrire: "oui" })).corps as Recueil;
    assert.deepEqual(r.rapport.parOuvrage.map((o) => o.langue), ["grc", "fr"]);
    const langues = db.prepare("SELECT language AS l, count(*) AS n FROM text_version GROUP BY language ORDER BY language")
      .all().map((l) => [String(l.l), Number(l.n)]);
    assert.deepEqual(langues, [["fr", 2], ["grc", 1]]);
  });

  test("la notice de Zotero est suggérée à part ; « Rattacher » y fait entrer, et le suivant s'en souvient", async (ctx) => {
    const db = monter(ctx);
    db.prepare("INSERT INTO edition (id, label, zotero_library_type, zotero_library_id, zotero_item_key) VALUES ('E1','Platon, La République, GF, 2002','users','0','ABCD2345')").run();
    const vu = (await poster(db, { langue: "fr" })).corps as Recueil;
    const ligne = vu.rapport.parOuvrage[0]!;
    assert.deepEqual(ligne.suggestion, { edition: "E1", libelle: "Platon, La République, GF, 2002" });
    assert.equal(ligne.source.nouvelle, true, "suggérée n'est pas appliquée");
    await poster(db, { langue: "fr", rattacher: JSON.stringify({ [LIVRE]: "E1" }), ecrire: "oui" });
    assert.equal(Number((db.prepare("SELECT count(*) AS n FROM text_version WHERE edition_id = 'E1'").get() as { n: number }).n), 1);
    const apres = (await poster(db, { langue: "fr" })).corps as Recueil;
    assert.deepEqual(apres.rapport.parOuvrage[0]!.source, { edition: "E1", libelle: "Platon, La République, GF, 2002", auteurs: "", deZotero: true, nouvelle: false });
    assert.equal(apres.rapport.parOuvrage[0]!.suggestion, null, "déjà rattaché : plus rien à suggérer");
  });

  test("les surlignages d'un seul ouvrage, sur demande, et rien d'écrit", async (ctx) => {
    const db = monter(ctx);
    const r = (await poster(db, { extraits: AUTRE })).corps as Recueil;
    assert.deepEqual(r.rapport.extraits!.map((e) => [e.issue, e.lieu]), [["nouveau", "p. 273 · empl. 10-12"], ["nouveau", "p. 273 · empl. 20-22"]]);
    assert.match(r.rapport.extraits![1]!.texte, /roseau/);
    assert.equal(Number((db.prepare("SELECT count(*) AS n FROM text_version").get() as { n: number }).n), 0);
  });

  test("ce qui ne désigne rien est refusé en le nommant", async (ctx) => {
    const db = monter(ctx);
    const refus = async (params: Record<string, string>, motif: RegExp) => {
      const r = await poster(db, params);
      assert.equal(r.statut, 400, JSON.stringify(r.corps));
      assert.match((r.corps as { erreur: string }).erreur, motif);
    };
    await refus({ langues: "{pas du json" }, /pas du JSON/);
    await refus({ langues: "[]" }, /attend un objet/);
    await refus({ langues: JSON.stringify({ [LIVRE]: 3 }) }, /pas une chaîne/);
    await refus({ langues: JSON.stringify({ "Un autre livre": "fr" }) }, /aucun ouvrage « Un autre livre »/);
    await refus({ langues: JSON.stringify({ [LIVRE]: "fr_FR" }), ecrire: "oui" }, /La République/);
    await refus({ rattacher: JSON.stringify({ [LIVRE]: "PASUNEEDITION" }), ecrire: "oui" }, /aucune édition/);
    await refus({ extraits: "Un autre livre" }, /aucun ouvrage/);
    assert.equal(Number((db.prepare("SELECT count(*) AS n FROM text_version").get() as { n: number }).n), 0);
  });
});
