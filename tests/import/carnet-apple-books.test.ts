// IMP-1 — le carnet de l'appli Kindle et Apple Books, éprouvés sur des fichiers fabriqués.
//
// Écrit le 13 décembre, machine de l'auteur éteinte, comme le reste de l'import : ces
// fichiers suivent la forme PUBLIQUE des deux sources, telle que des outils tiers la
// lisent. Ils tiennent les garanties — rien sans `ecrire`, rien de modifié à la source,
// rien de doublé, rien qui revienne après suppression — et ils fixent ce qu'on suppose
// du format. Un vrai carnet et une vraie base Apple Books diront ce qui manque.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { dossierTemporaire } from "../temporaire.ts";
import { ouvrir, migrer, lireMigrations } from "../../noyau/modele/migrer.ts";
import { lireCarnetKindle, formeDuCarnet, lireEnTete, texteDuHtml, lignesCsv } from "../../noyau/import/carnet-kindle.ts";
import { lireAppleBooksDuDisque, AppleBooksIntrouvable } from "../../noyau/import/apple-books.ts";
import { lireClippings, lireCarnet, lireAppleBooks, lireDesOctets, recueillir } from "../../noyau/import/recueil.ts";
import { supprimer } from "../../noyau/modele/supprimer.ts";
import { voir } from "../../noyau/modele/voir.ts";
import { traiter } from "../../coques/web/api.ts";
import { lignesDuRecueil, avisDuRecueil, type Recueil } from "../../coques/web/public/vue.js";
import { ulid } from "../../noyau/modele/id.ts";

const BOITE = dossierTemporaire("ibid-carnet-");

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};
const compte = (db: DatabaseSync, sql = "SELECT count(*) AS n FROM text_version") =>
  Number((db.prepare(sql).get() as { n: number }).n);

// ─── le carnet de l'appli Kindle ─────────────────────────────────────────────

const PASSAGE = "Représente-toi maintenant notre nature, selon qu'elle est ou n'est pas éclairée par l'éducation.";
const AUTRE = "Le bien est au-delà de l'essence, & il la surpasse en dignité.";

/** La forme de l'export HTML de l'appli : des `div` à plat, repérés par leur classe. Le
 *  dernier en-tête se ferme par un `</h3>` — d'anciennes versions le faisaient. */
const carnetHtml = `<?xml version="1.0" encoding="UTF-8" ?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="UTF-8" />
<style>.noteHeading{margin-top:10px}</style><title></title></head>
<body><div class="bodyContainer">
<div class="notebookFor">Notebook Export</div>
<div class="bookTitle">La République
</div>
<div class="authors">Platon
</div>
<div class="citation">Platon. La République. GF, 2002.</div>
<hr />
<div class="sectionHeading">Livre VII</div>
<div class="noteHeading">Surlignement (<span class="highlight_yellow">jaune</span>) - Page 273 · Emplacement 4102
</div>
<div class="noteText">Représente-toi maintenant notre nature,
   selon qu'elle est ou n'est pas éclairée par l'éducation.
</div>
<div class="noteHeading">Note - Page 273 · Emplacement 4104
</div>
<div class="noteText">la caverne<br/>— à relire
</div>
<div class="noteHeading">Highlight(<span class="highlight_blue">blue</span>) - Livre VI, 509 &gt; Location 3900
</div>
<div class="noteText">Le bien est au-delà de l'essence, &amp; il la surpasse en dignité.
</div>
<div class="noteHeading">Bookmark - Location 4200
</div>
<div class="noteHeading">Clip étrange - Location 4300</div>
<div class="noteText">???</div>
<h3 class='noteHeading'>Highlight (pink) - Page xii · Location 80</h3>
<div class='noteText'>Préface.</h3>
</div></body></html>`;

describe("le carnet de l'appli Kindle, en HTML", () => {
  test("surlignages, note, signet et entrée non reconnue se distinguent", () => {
    const c = lireCarnetKindle(carnetHtml);
    assert.equal(c.format, "html");
    assert.deepEqual(c.ouvrages, ["La République (Platon)"]);
    assert.equal(c.surlignages.length, 3);
    assert.equal(c.signets, 1);
    assert.equal(c.nonReconnues.length, 1, JSON.stringify(c.nonReconnues));
    assert.match(c.nonReconnues[0]!.meta, /Clip étrange/);

    const [premier, deuxieme, troisieme] = c.surlignages;
    // Les blancs du source HTML se replient comme dans un navigateur : le texte est celui
    // qu'on lit à l'écran.
    assert.equal(premier!.texte, PASSAGE);
    assert.equal(premier!.page, "273");
    assert.equal(premier!.emplacement, "4102");
    assert.equal(premier!.note, "la caverne\n— à relire", "la note suit son surlignage, hors du texte");
    // Le nom de section, avant « > », ne passe pas pour une position.
    assert.equal(deuxieme!.texte, AUTRE, "les entités sont décodées");
    assert.equal(deuxieme!.emplacement, "3900");
    assert.equal(deuxieme!.page, null);
    // L'ancienne forme, `div` fermé par `</h3>`, et la page en chiffres romains.
    assert.equal(troisieme!.texte, "Préface.");
    assert.equal(troisieme!.page, "xii");
  });

  test("une note posée AVANT son surlignage, au même emplacement, lui revient", () => {
    // La forme du premier vrai carnet, exporté par l'appli Kindle du Mac en décembre 2026 :
    // la note vient avant le surlignage, les deux à l'emplacement 347. L'hypothèse « la
    // note suit son surlignage » la comptait sans surlignage, et elle était perdue.
    const c = lireCarnetKindle(`<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body>
<div class="bodyContainer"><div class="notebookFor">Export dans le Bloc-notes</div>
<div class="bookTitle">Un livre</div><div class="authors">Quelqu'un</div>
<div class="sectionHeading">1 Affect</div>
<div class="noteHeading">Surlignement(<span class="highlight_yellow">Jaune</span>) - Page 12 · Emplacement 200</div>
<div class="noteText">un autre passage</div>
<div class="noteHeading">Note - Page 28 · Emplacement 347</div>
<div class="noteText">à approfondir</div>
<div class="noteHeading">Surlignement(<span class="highlight_yellow">Jaune</span>) - Page 28 · Emplacement 347</div>
<div class="noteText">values, and objects’.</div>
</div></body></html>`);
    assert.equal(c.notesSansSurlignage, 0);
    assert.equal(c.surlignages.length, 2);
    assert.equal(c.surlignages[0]!.note, null, "pas sur le surlignage qui la précède");
    assert.equal(c.surlignages[1]!.note, "à approfondir");
  });

  test("l'en-tête : sorte avant le premier tiret, position après le dernier chevron", () => {
    assert.equal(lireEnTete("Highlight (yellow) - Part 1 - Intro > Location 38").champs, "Location 38");
    assert.equal(lireEnTete("Highlight (yellow) - Page 12 · Location 145").champs, "Page 12 | Location 145");
    assert.equal(lireEnTete("Note - Location 9").sorte, "note");
    assert.equal(texteDuHtml("a&#160;b &#x2014; c&nbsp;d"), "a b — c d");
  });

  test("le même surlignage, venu de la liseuse puis du carnet, ne fait qu'une citation", (ctx) => {
    const db = monter(ctx);
    const S = "=".repeat(10);
    const clippings = `La République (Platon)\n- Votre surlignement sur la page 273 | emplacement 4102-4104 | ` +
      `Ajouté le mardi 3 mars 2026 14:22:31\n\n${PASSAGE}\n${S}\n`;
    const a = recueillir(db, lireClippings(clippings), { langue: "fr", ecrire: true });
    assert.equal(a.rapport.nouveaux, 1);
    const b = recueillir(db, lireCarnet(carnetHtml), { langue: "fr", ecrire: true });
    assert.equal(b.portee, "kindle:kindle", "le carnet entre sous l'appareil kindle");
    assert.equal(b.rapport.inchanges, 1, "reconnu, pas doublé");
    assert.equal(b.rapport.nouveaux, 2);
    assert.equal(compte(db), 3);
    // La note du carnet arrive sur la citation déjà là.
    const note = db.prepare("SELECT note FROM reader_highlight rh JOIN text_version v ON v.id = rh.version_id " +
                            "WHERE v.text_raw = ?").get(PASSAGE) as { note: string };
    assert.equal(note.note, "la caverne\n— à relire");
    // Et une seconde fois, rien ne bouge.
    const c = recueillir(db, lireCarnet(carnetHtml), { langue: "fr", ecrire: true });
    assert.equal(c.rapport.inchanges, 3);
    assert.equal(compte(db), 3);
  });

  test("recueillir le carnet puis le My Clippings n'efface ni la note, ni la date, ni l'emplacement", (ctx) => {
    const db = monter(ctx);
    const S = "=".repeat(10);
    const clippings = `La République (Platon)\n- Votre surlignement sur la page 273 | emplacement 4102-4104 | ` +
      `Ajouté le mardi 3 mars 2026 14:22:31\n\n${PASSAGE}\n${S}\n`;
    recueillir(db, lireClippings(clippings), { langue: "fr", ecrire: true });
    recueillir(db, lireCarnet(carnetHtml), { langue: "fr", ecrire: true });
    recueillir(db, lireClippings(clippings), { langue: "fr", ecrire: true });
    const l = db.prepare(`SELECT rh.note, rh.ajoute_le, v.locator, v.reading_locator, v.id FROM reader_highlight rh
                            JOIN text_version v ON v.id = rh.version_id WHERE v.text_raw = ?`)
      .get(PASSAGE) as { note: string | null; ajoute_le: string | null; locator: string | null; reading_locator: string | null; id: string };
    assert.equal(l.note, "la caverne\n— à relire", "la note du carnet reste après le My Clippings");
    // Et elle se VOIT : gardée, elle n'était montrée nulle part.
    assert.equal(voir(db, l.id).note, "la caverne\n— à relire");
    assert.match(l.ajoute_le ?? "", /14:22:31/, "la date du My Clippings reste après le carnet");
    assert.deepEqual([l.locator, l.reading_locator], ["273", "4102-4104"]);
  });

  test("supprimé ici, un surlignage du carnet ne revient pas", (ctx) => {
    const db = monter(ctx);
    recueillir(db, lireCarnet(carnetHtml), { langue: "fr", ecrire: true });
    const v = db.prepare("SELECT id FROM text_version WHERE text_raw = ?").get(AUTRE) as { id: string };
    assert.equal(supprimer(db, v.id, { ecrire: true }).ecrit, true);
    const r = recueillir(db, lireCarnet(carnetHtml), { langue: "fr", ecrire: true });
    assert.equal(r.rapport.ecartes, 1);
    assert.equal(compte(db), 2);
  });
});

const carnetCsv = [
  `"Your Kindle Notes For:"`,
  `"La République"`,
  `"by Platon"`,
  `"Free Kindle instant preview:"`,
  `"https://amzn.eu/d/xxxx"`,
  `"----------------------------------------------"`,
  `""`,
  `"Annotation Type","Location","Starred?","Annotation"`,
  `"Highlight (Yellow)","Location 4102","","${PASSAGE}"`,
  `"Note","Location 4104","","une note, avec ""guillemets"""`,
  `"Highlight (Blue)","Page 12","","Sur deux`,
  `lignes."`,
  `"Bookmark","Location 4200","",""`,
  "",
].join("\r\n");

describe("le carnet de l'appli Kindle, en CSV", () => {
  test("l'en-tête nomme l'ouvrage, et chaque ligne se lit comme une entrée du HTML", () => {
    const c = lireCarnetKindle(carnetCsv);
    assert.equal(c.format, "csv");
    assert.deepEqual(c.ouvrages, ["La République (Platon)"]);
    assert.equal(c.surlignages.length, 2);
    assert.equal(c.signets, 1);
    assert.equal(c.surlignages[0]!.note, 'une note, avec "guillemets"');
    assert.equal(c.surlignages[1]!.texte, "Sur deux\r\nlignes.");
    assert.equal(c.surlignages[1]!.page, "12");
    // Même identité que le HTML pour le même surlignage : les deux formes se reconnaissent.
    assert.equal(c.surlignages[0]!.cle, lireCarnetKindle(carnetHtml).surlignages[0]!.cle);
  });

  test("un en-tête complété à quatre colonnes vides nomme encore l'ouvrage", () => {
    // La même forme, chaque ligne d'en-tête portant ses quatre colonnes — ce que font des
    // exports réels. Le premier jet prenait la toute première ligne pour les noms de
    // colonnes, et l'ouvrage devenait « (sans titre) ».
    const plein = carnetCsv.split("\r\n").map((l, i) => (i < 7 && l ? `${l},"","",""` : l)).join("\r\n");
    const c = lireCarnetKindle(plein);
    assert.equal(c.format, "csv");
    assert.deepEqual(c.ouvrages, ["La République (Platon)"]);
    assert.equal(c.surlignages.length, 2);
    assert.equal(c.nonReconnues.length, 0, JSON.stringify(c.nonReconnues));
    assert.equal(c.surlignages[0]!.cle, lireCarnetKindle(carnetCsv).surlignages[0]!.cle);
  });

  test("un en-tête séparé par « | » garde sa position", () => {
    const e = lireEnTete("Highlight (yellow) | Page 12 · Location 145");
    assert.equal(e.sorte, "surlignage");
    assert.equal(e.champs, "Page 12 | Location 145");
  });

  test("lignesCsv : les guillemets doublés et les sauts de ligne dans un champ", () => {
    assert.deepEqual(lignesCsv('"a","b ""c""",d\n"e\nf"'), [["a", 'b "c"', "d"], ["e\nf"]]);
  });

  test("la forme du fichier se reconnaît, et un My Clippings n'en est jamais un carnet", async () => {
    assert.equal(formeDuCarnet(carnetHtml), "html");
    assert.equal(formeDuCarnet(carnetCsv), "csv");
    assert.equal(formeDuCarnet(`"Titre entre guillemets"\n- Your Highlight | Location 1\n\nx\n${"=".repeat(10)}\n`), null);
    assert.equal((await lireDesOctets(Buffer.from(carnetHtml))).format, "carnet");
    assert.equal((await lireDesOctets(Buffer.from(carnetCsv))).format, "carnet");
  });
});

// ─── Apple Books ─────────────────────────────────────────────────────────────

/** Secondes depuis le 1er janvier 2001 — l'époque de Core Data. 2026-03-03T14:22:31Z. */
const DATE = Date.UTC(2026, 2, 3, 14, 22, 31) / 1000 - 978307200;

/** Un dossier `Documents` d'Apple Books, avec les noms à suffixe qu'on trouve sur un Mac. */
function appleBooks(nom: string, o: { sansBibliotheque?: boolean; sansUuid?: boolean } = {}): string {
  const racine = join(BOITE, nom);
  mkdirSync(join(racine, "AEAnnotation"), { recursive: true });
  const a = new DatabaseSync(join(racine, "AEAnnotation", "AEAnnotation_v10312011_1727_local.sqlite"));
  a.exec(`CREATE TABLE ZAEANNOTATION (Z_PK INTEGER PRIMARY KEY, ZANNOTATIONDELETED INTEGER,
            ZANNOTATIONSTYLE INTEGER, ZANNOTATIONTYPE INTEGER, ZPLLOCATIONRANGESTART INTEGER,
            ZANNOTATIONCREATIONDATE TIMESTAMP, ZANNOTATIONASSETID VARCHAR, ZANNOTATIONLOCATION VARCHAR,
            ZANNOTATIONNOTE VARCHAR, ZANNOTATIONSELECTEDTEXT VARCHAR, ZANNOTATIONREPRESENTATIVETEXT VARCHAR
            ${o.sansUuid ? "" : ", ZANNOTATIONUUID VARCHAR"})`);
  const ins = a.prepare(`INSERT INTO ZAEANNOTATION (ZANNOTATIONDELETED, ZANNOTATIONSTYLE, ZANNOTATIONTYPE,
    ZPLLOCATIONRANGESTART, ZANNOTATIONCREATIONDATE, ZANNOTATIONASSETID, ZANNOTATIONLOCATION, ZANNOTATIONNOTE,
    ZANNOTATIONSELECTEDTEXT${o.sansUuid ? "" : ", ZANNOTATIONUUID"}) VALUES (?,?,?,?,?,?,?,?,?${o.sansUuid ? "" : ",?"})`);
  const ligne = (...v: Array<string | number | null>) => ins.run(...(o.sansUuid ? v.slice(0, -1) : v));
  ligne(0, 3, 2, 12, DATE, "LIVRE-1", "epubcfi(/6/14[ch7]!/4/2,/1:0,/1:93)", "la caverne", PASSAGE, "UUID-A");
  ligne(0, 1, 2, 30, DATE + 60, "LIVRE-1", "epubcfi(/6/12[ch6]!/4/8,/1:0,/1:60)", null, AUTRE, "UUID-B");
  ligne(1, 1, 2, 31, DATE + 90, "LIVRE-1", "epubcfi(/6/12[ch6]!/4/9)", null, "supprimé dans Apple Books", "UUID-C");
  ligne(0, 0, 1, 40, DATE + 120, "LIVRE-1", "epubcfi(/6/16!/4/2)", null, null, "UUID-D");
  ligne(0, 2, 2, 5, DATE + 180, "LIVRE-INCONNU", "epubcfi(/6/4!/4/2)", null, "Un livre retiré de la bibliothèque.", "UUID-E");
  a.close();
  if (!o.sansBibliotheque) {
    mkdirSync(join(racine, "BKLibrary"), { recursive: true });
    const b = new DatabaseSync(join(racine, "BKLibrary", "BKLibrary-1-091020131601.sqlite"));
    b.exec(`CREATE TABLE ZBKLIBRARYASSET (Z_PK INTEGER PRIMARY KEY, ZASSETID VARCHAR, ZTITLE VARCHAR,
              ZAUTHOR VARCHAR, ZLANGUAGE VARCHAR)`);
    b.prepare("INSERT INTO ZBKLIBRARYASSET (ZASSETID, ZTITLE, ZAUTHOR, ZLANGUAGE) VALUES (?,?,?,?)")
      .run("LIVRE-1", "La République", "Platon", "fr");
    b.close();
  }
  return racine;
}

const empreinte = (dossier: string) => {
  const h = createHash("sha256");
  for (const sous of readdirSync(dossier).sort())
    for (const f of readdirSync(join(dossier, sous)).sort()) h.update(f).update(readFileSync(join(dossier, sous, f)));
  return h.digest("hex");
};

describe("Apple Books, lu sur le Mac", () => {
  test("les surlignages entrent avec leur livre, leur note, leur date et leur CFI", async () => {
    const lu = await lireAppleBooksDuDisque(appleBooks("lecture"));
    assert.equal(lu.lignes, 5);
    assert.equal(lu.supprimees, 1, "une annotation supprimée dans Apple Books est comptée, pas recueillie");
    assert.equal(lu.sansTexte, 1);
    assert.equal(lu.bibliotheque, true);
    assert.equal(lu.livresInconnus, 1);
    assert.deepEqual(lu.absentes, []);
    assert.equal(lu.surlignages.length, 3);
    const [a, b, e] = lu.surlignages;
    assert.equal(a!.cle, "UUID-A", "l'UUID d'Apple Books sert d'identité");
    assert.equal(a!.ouvrage, "La République (Platon)");
    assert.equal(a!.texte, PASSAGE);
    assert.equal(a!.note, "la caverne");
    assert.equal(a!.langue, "fr");
    assert.equal(a!.ajouteLe, "2026-03-03T14:22:31.000Z");
    assert.equal(a!.page, null, "aucune page inventée");
    assert.equal(JSON.parse(a!.position!).cfi, "epubcfi(/6/14[ch7]!/4/2,/1:0,/1:93)");
    assert.equal(b!.note, null);
    assert.equal(e!.ouvrage, "LIVRE-INCONNU");
  });

  test("sans bibliothèque, les ouvrages sont nommés par leur identifiant — et c'est dit", async () => {
    const lu = await lireAppleBooksDuDisque(appleBooks("sans-bibliotheque", { sansBibliotheque: true }));
    assert.equal(lu.bibliotheque, false);
    assert.equal(lu.surlignages[0]!.ouvrage, "LIVRE-1");
  });

  test("les bases ne sont pas touchées, et leur copie ne survit pas à la lecture", async () => {
    const d = appleBooks("intacte");
    const avant = empreinte(d);
    const copies = () => readdirSync(tmpdir()).filter((f) => f.startsWith("ibid-apple-books-")).length;
    const n = copies();
    await lireAppleBooksDuDisque(d);
    assert.equal(empreinte(d), avant);
    assert.equal(copies(), n);
    const a = new DatabaseSync(join(d, "AEAnnotation", "AEAnnotation_v10312011_1727_local.sqlite"), { readOnly: true });
    const tables = a.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((l) => l.name);
    a.close();
    assert.deepEqual(tables, ["ZAEANNOTATION"], "aucune de nos tables n'y est apparue");
  });

  test("recueillir : rien sans écrire, rien de doublé, rien qui revienne après suppression", async (ctx) => {
    const db = monter(ctx);
    const d = appleBooks("recueil");
    const annonce = recueillir(db, await lireAppleBooks(d), { ecrire: false });
    assert.equal(annonce.portee, "apple_books:apple_books");
    assert.equal(annonce.rapport.nouveaux, 3);
    assert.equal(compte(db), 0);

    const fait = recueillir(db, await lireAppleBooks(d), { ecrire: true, langue: "fr" });
    assert.equal(fait.rapport.nouveaux, 3);
    assert.equal(compte(db), 3);
    assert.equal(compte(db, "SELECT count(*) AS n FROM reader_highlight WHERE device = 'apple_books'"), 3);
    assert.equal(compte(db, "SELECT count(*) AS n FROM text_version WHERE locator IS NOT NULL"), 0);

    const v = db.prepare("SELECT version_id AS id FROM reader_highlight WHERE note = 'la caverne'").get() as { id: string };
    supprimer(db, v.id, { ecrire: true });
    const encore = recueillir(db, await lireAppleBooks(d), { ecrire: true, langue: "fr" });
    assert.equal(encore.rapport.ecartes, 1);
    assert.equal(encore.rapport.inchanges, 2);
    assert.equal(compte(db), 2);
  });

  test("ce qui manque se dit : pas de dossier, pas d'UUID", async () => {
    await assert.rejects(lireAppleBooksDuDisque(join(BOITE, "nulle-part")), AppleBooksIntrouvable);
    await assert.rejects(lireAppleBooksDuDisque(appleBooks("sans-uuid", { sansUuid: true })), /ZANNOTATIONUUID/);
  });

  test("la base d'annotations envoyée seule est renvoyée vers la lecture sur le Mac", async () => {
    const d = appleBooks("envoyee");
    const octets = readFileSync(join(d, "AEAnnotation", "AEAnnotation_v10312011_1727_local.sqlite"));
    await assert.rejects(lireDesOctets(octets), /Apple Books sur ce Mac/);
  });
});

describe("l'écran", () => {
  const poster = (db: DatabaseSync, params: string, corps: Uint8Array | undefined, appleBooksDir?: string) =>
    traiter(db, { methode: "POST", chemin: "/api/recueillir", parametres: new URLSearchParams(params),
                  ...(corps ? { corps } : {}) }, appleBooksDir ? { appleBooks: appleBooksDir } : {});

  test("Apple Books se lit sans fichier envoyé, et le compte rendu le dit", async (ctx) => {
    const db = monter(ctx);
    const d = appleBooks("ecran");
    const vu = await poster(db, "source=apple-books", undefined, d);
    assert.equal(vu.statut, 200, JSON.stringify(vu.corps));
    const r = vu.corps as Recueil;
    assert.equal(r.lecture.format, "apple_books");
    assert.equal(r.rapport.nouveaux, 3);
    const tout = [...lignesDuRecueil(r).flat(), ...avisDuRecueil(r)].join("\n");
    assert.match(tout, /Apple Books — 5 annotation/);
    assert.match(tout, /supprimées/);
    assert.doesNotMatch(tout, /--/);
    assert.equal(compte(db), 0);
    const fait = await poster(db, "source=apple-books&ecrire=oui", undefined, d);
    assert.equal((fait.corps as Recueil).rapport.ecrit, true);
    assert.equal(compte(db), 3);
  });

  test("le carnet se choisit comme un fichier, et l'avis dit qu'il rejoint la liseuse", async (ctx) => {
    const db = monter(ctx);
    const r = (await poster(db, "langue=fr", new Uint8Array(Buffer.from(carnetHtml)))).corps as Recueil;
    assert.equal(r.lecture.format, "carnet");
    const tout = [...lignesDuRecueil(r).flat(), ...avisDuRecueil(r)].join("\n");
    assert.match(tout, /carnet de l'appli Kindle \(html\)/);
    assert.match(tout, /depuis la liseuse/);
  });

  test("une source inconnue est refusée", async (ctx) => {
    const db = monter(ctx);
    const r = await poster(db, "source=kobo", undefined);
    assert.equal(r.statut, 400);
    assert.match((r.corps as { erreur: string }).erreur, /« source »/);
  });
});

describe("la migration 025", () => {
  test("les surlignages déjà recueillis passent, et apple_books devient un appareil", () => {
    const db = ouvrir(":memory:");
    migrer(db, lireMigrations().filter((m) => m.id < "025"));
    const passage = ulid(), version = ulid();
    db.prepare("INSERT INTO passage (id) VALUES (?)").run(passage);
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin,
                  origin_key, origin_scope, is_base)
                VALUES (?,?,'original','fr','x','published','file_import','K','kindle:kindle',1)`)
      .run(version, passage);
    db.prepare(`INSERT INTO reader_highlight (version_id, device, ouvrage, texte_importe, note)
                VALUES (?, 'kindle', 'Livre', 'x', 'ma note')`).run(version);
    const seconde = ulid();
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin,
                  origin_key, origin_scope, is_base)
                VALUES (?,?,'original','fr','y','published','file_import','U','apple_books:apple_books',0)`)
      .run(seconde, passage);
    const pose = () => db.prepare(`INSERT INTO reader_highlight (version_id, device, ouvrage, texte_importe)
                                   VALUES (?, 'apple_books', 'Livre', 'y')`).run(seconde);
    assert.throws(pose, /CHECK/, "avant 025, l'appareil est refusé");
    migrer(db);
    assert.deepEqual({ ...db.prepare("SELECT device, note FROM reader_highlight WHERE version_id = ?").get(version) },
                     { device: "kindle", note: "ma note" });
    pose();
    // La cascade depuis la version tient toujours.
    db.prepare("DELETE FROM text_version WHERE id = ?").run(version);
    assert.equal(compte(db, "SELECT count(*) AS n FROM reader_highlight"), 1);
    db.close();
  });
});
