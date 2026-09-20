// IMP-1 — le relevé, éprouvé sur des fichiers fabriqués à la main.
//
// L'instrument précède l'import, et ces essais précèdent l'instrument pour la seule chose
// qu'il promet vraiment : NE RIEN FAIRE SORTIR. Le relevé d'une liseuse est le relevé
// d'une lecture ; ce que quelqu'un a surligné dans dix ans de livres dit de lui plus qu'il
// ne l'imagine.
//
// Les fichiers sont fabriqués parce que la fiche demande le contraire, et les deux se
// tiennent : les RELEVÉS se font sur des fichiers réels — c'est une zone entière de la
// fiche et elle attend la machine de l'auteur —, mais l'instrument qui les fait doit être
// juste avant d'y toucher. On éprouve donc ici qu'il compte ce qu'il voit, qu'il nomme ce
// qu'il ne reconnaît pas, et qu'il se taise sur le reste.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { dossierTemporaire } from "../temporaire.ts";
import { decouper, forme, nombres, relever, longueurDuDebutCommun, DEBUT_COMMUN }
  from "../../noyau/import/clippings.ts";
import { relever as releverKobo, candidatsIdentite, ouvrirKobo, BaseKoboIllisible }
  from "../../noyau/import/kobo.ts";

const BOITE = dossierTemporaire("ibid-imp-");
const S = "=".repeat(10);

const entree = (titre: string, meta: string, texte: string) =>
  `${titre}\n${meta}\n\n${texte}\n${S}\n`;

/** Les métadonnées telles que trois appareils les écrivent vraiment, dans trois langues. */
const FR = "- Votre surlignement sur la page 273 | emplacement 4102-4104 | Ajouté le mardi 3 mars 2026 14:22:31";
const FR_AUTRE_JOUR = "- Votre surlignement sur la page 273 | emplacement 4102-4104 | Ajouté le jeudi 5 mars 2026 09:11:02";
const DE = "- Ihre Markierung auf Seite 45 | Position 890-893 | Hinzugefügt am Montag, 9. März 2026 21:03:10";
const EN = "- Your Highlight on page 12 | Location 145-147 | Added on Tuesday, 3 March 2026 2:22:31 PM";

describe("la ligne de métadonnées se lit sans connaître la langue de l'appareil", () => {
  test("le jour de la semaine disparaît, et une tournure ne fait qu'une forme", () => {
    // Sans ça, « Ajouté le mardi » et « Ajouté le jeudi » faisaient deux formes, et une
    // seule tournure s'en présentait sept. L'instrument promettait de résumer trois mille
    // entrées à trois ou quatre formes, et n'en faisait rien.
    assert.equal(forme(FR), forme(FR_AUTRE_JOUR));
    assert.match(forme(FR), /\| <date>$/);
  });

  test("trois langues donnent trois formes, et aucune n'est reconnue par ses mots", () => {
    const formes = new Set([forme(FR), forme(DE), forme(EN)]);
    assert.equal(formes.size, 3);
    // La tournure de l'appareil apparaît telle quelle — c'est ce qu'on veut LIRE — et
    // aucune n'a servi à décider quoi que ce soit.
    assert.match(forme(DE), /^- Ihre Markierung auf Seite \| Position \| <date>$/);
    assert.match(forme(EN), /^- Your Highlight on page \| Location \| <date>$/);
  });

  test("les chiffres de la DATE ne sont pas une position", () => {
    // Le défaut du premier jet, et il rendait muets les comptes de l'arbitrage : la date
    // porte des chiffres, donc deux surlignages du même emplacement ajoutés deux jours
    // différents avaient deux positions distinctes.
    assert.deepEqual(nombres(FR), [273, 4102, 4104]);
    assert.deepEqual(nombres(FR), nombres(FR_AUTRE_JOUR));
    // Et une entrée sans page ni emplacement n'en porte aucune, malgré sa date.
    assert.deepEqual(nombres("- Votre surlignement | Ajouté le vendredi 6 mars 2026 08:00:00"), []);
  });
});

describe("le découpage nomme ce qu'il ne reconnaît pas", () => {
  test("une entrée sans ligne vide est comptée, et gardée quand même", () => {
    const { entrees, malformees } = decouper(
      entree("Un livre", FR, "un passage") +
      `Un autre\n${FR}\ncollé à sa métadonnée\n${S}\n`);
    assert.equal(entrees.length, 2, "rien n'est jeté");
    assert.equal(malformees.length, 1);
    assert.match(malformees[0]!.pourquoi, /ligne vide/);
  });

  test("un bloc sans métadonnée se dit, et deux séparateurs de suite ne sont rien", () => {
    const { entrees, malformees } = decouper(`Seul un titre\n${S}\n${S}\n${S}\n`);
    assert.equal(entrees.length, 1);
    assert.match(malformees[0]!.pourquoi, /métadonnées/);
  });

  test("le BOM ne colle pas au premier titre", () => {
    // Laissé en place, il ferait du premier ouvrage un livre distinct de tous les autres
    // du même nom — et le relevé annoncerait un ouvrage de trop, sans dire pourquoi.
    const r = relever("﻿" + entree("Un livre", FR, "a") + entree("Un livre", DE, "b"), "f");
    assert.equal(r.ouvrages.distincts, 1);
    assert.equal(r.encodage.bom, true);
  });
});

describe("les comptes de l'arbitrage disent ce que l'identité devra affronter", () => {
  const fichier =
    entree("La République (Platon)", FR, "Après cela, dis-je, compare notre nature") +
    // Le même surlignage, ÉTENDU : même position, texte plus long, et la ponctuation a
    // bougé parce que le texte est réextrait du livre.
    entree("La République (Platon)", FR_AUTRE_JOUR,
           "Après cela, dis-je, compare notre nature du côté de l'éducation") +
    // Un doublon rigoureusement identique : fichier concaténé deux fois.
    entree("La République (Platon)", FR, "Après cela, dis-je, compare notre nature") +
    entree("Sans position", "- Votre surlignement | Ajouté le vendredi 6 mars 2026 08:00:00", "x");

  test("le doublon strict, la même position, et le début commun", () => {
    const r = relever(fichier, "f");
    assert.equal(r.identite.identiques, 1);
    assert.equal(r.identite.memePositionTextesDifferents, 1);
    assert.equal(r.identite.debutCommun, 1);
    assert.equal(r.identite.sansPosition, 1);
  });

  test("le début commun se mesure, il ne se suppose pas préfixe strict", () => {
    // Le premier jet cherchait un préfixe STRICT et rendait zéro sur ce cas : un surlignage
    // étendu est réextrait du livre, et « …notre nature. » n'est pas un préfixe de
    // « …notre nature du côté… ».
    const a = "Après cela, dis-je, compare notre nature.";
    const b = "Après cela, dis-je, compare notre nature du côté de l'éducation.";
    assert.equal(a.length < b.length && b.startsWith(a), false, "aucun préfixe strict");
    assert.ok(longueurDuDebutCommun(a, b) >= DEBUT_COMMUN, "mais un long début commun");
  });

  test("un décodage manqué se signale, parce qu'il invalide tout le reste", () => {
    const r = relever(entree("Un livre", FR, "un texte ab�m�"), "f");
    assert.equal(r.encodage.remplacements, 2);
  });
});

describe("AUCUN TEXTE SURLIGNÉ NE SORT DU RELEVÉ", () => {
  test("ni dans les formes, ni dans les exemples, ni nulle part", () => {
    // La promesse la plus forte de ce module, donc celle qui mérite l'essai le plus bête :
    // on met une phrase reconnaissable dans le texte, et on cherche cette phrase dans tout
    // ce que le relevé rend.
    const SECRET = "ceci est ce que quelqu'un a surligné et cela ne regarde personne";
    const r = relever(entree("Un livre (Auteur)", FR, SECRET), "f");
    const tout = JSON.stringify(r);
    assert.doesNotMatch(tout, /surligné et cela ne regarde/);
    // Mais le relevé dit bien quelque chose : le titre sort — sans lui il ne dirait pas
    // sur quoi il porte —, la longueur sort, la tournure sort.
    assert.match(tout, /Un livre \(Auteur\)/);
    assert.equal(r.texte.longueurMax, SECRET.length);
    assert.match(tout, /Votre surlignement sur la page/);
  });
});

// ─── Kobo ─────────────────────────────────────────────────────────────────────

const PASSAGE = "ceci est un passage surligné que personne d'autre ne doit lire";

/** Une base qui RESSEMBLE à celle d'un Kobo, sans prétendre être la vraie : ce qu'on
 *  éprouve est que l'instrument rend compte de ce qu'il TROUVE, pas qu'il reconnaisse un
 *  schéma qu'on aurait devine. Le schéma réel se relèvera sur un appareil réel — c'est
 *  précisément la case ouverte de la fiche. */
async function baseKobo(nom: string, courts = false): Promise<string> {
  const { DatabaseSync } = await import("node:sqlite");
  const chemin = join(BOITE, `${nom}.sqlite`);
  const db = new DatabaseSync(chemin);
  db.exec(`CREATE TABLE Bookmark (
    BookmarkID TEXT PRIMARY KEY, VolumeID TEXT, StartContainerPath TEXT,
    Text TEXT, Annotation TEXT, Type TEXT, DateCreated TEXT)`);
  db.exec("CREATE TABLE Vide (Id TEXT)");
  const ins = db.prepare("INSERT INTO Bookmark VALUES (?,?,?,?,?,?,?)");
  // `courts` : des passages COURTS, sous l'ancien plafond de soixante caractères. C'est le
  // cas qui faisait fuir le texte, et il n'a rien d'exotique — un vrai Kobo en porte des
  // centaines.
  for (let i = 0; i < 20; i++)
    ins.run(`b-${1000 + i}-aaaa-bbbb-cccccccccccc`, "file:///mnt/onboard/livre.epub",
            `span#kobo\\.${i % 3}\\.1`,
            courts ? `${PASSAGE.slice(0, 40)} ${i}` : `${PASSAGE} — ${i}`,
            i % 4 === 0 ? "ma note de lecture à moi" : null,
            i % 7 === 0 ? "note" : "highlight",
            `2026-03-0${(i % 9) + 1}T10:0${i % 6}:00Z`);
  db.close();
  return chemin;
}

describe("la base d'une liseuse se relève sans qu'on y écrive", () => {
  test("elle s'ouvre en LECTURE SEULE, et une écriture y est refusée", async (ctx) => {
    // La base d'un Kobo branché est la base d'un logiciel qui tourne, et ce n'est pas la
    // nôtre. Plus grave encore : `ouvrir()` de ce dépôt applique nos migrations — appliqué
    // ici, il créerait nos tables dans l'appareil de quelqu'un, sans bruit.
    const chemin = await baseKobo("lecture-seule");
    const db = await ouvrirKobo(chemin);
    ctx.after(() => db.close());
    assert.throws(() => db.exec("CREATE TABLE ibid_ne_doit_pas_exister (x TEXT)"));
    assert.throws(() => db.exec("DELETE FROM Bookmark"));
    // Et nos tables n'y sont pas : aucune migration ne s'est appliquée au passage.
    const noms = db.prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all().map((l) => String((l as { name: unknown }).name));
    assert.deepEqual(noms.filter((n) => /passage|text_version|schema_migration/.test(n)), []);
  });

  test("un fichier qui n'est pas une base le dit, et nomme où chercher la vraie", async () => {
    const pas = join(BOITE, "pas-une-base.sqlite");
    writeFileSync(pas, "ceci n'est pas du SQLite");
    await assert.rejects(() => ouvrirKobo(pas),
      (e: unknown) => e instanceof BaseKoboIllisible && /\.kobo/.test(String(e)));
  });

  test("toutes les tables sont rendues, et les candidats à l'identité nommés", async (ctx) => {
    const db = await ouvrirKobo(await baseKobo("schema"));
    ctx.after(() => db.close());
    const r = releverKobo(db, "k");
    // Le relevé ne devine pas laquelle porte les signets : il les montre toutes, la plus
    // fournie d'abord, et une table vide en fait partie.
    assert.deepEqual(r.tables.map((t) => t.nom), ["Bookmark", "Vide"]);
    const b = r.tables[0]!;
    assert.equal(b.lignes, 20);
    assert.ok(candidatsIdentite(b).includes("BookmarkID"));
    // Le taux de remplissage est ce qui dit qu'un champ existe sans être employé.
    const annot = b.colonnes.find((c) => c.nom === "Annotation")!;
    assert.equal(annot.remplies, 5);
    // Une énumération sort — c'est ce qu'on veut savoir d'un champ de type.
    assert.deepEqual(b.colonnes.find((c) => c.nom === "Type")!.valeurs, ["highlight", "note"]);
    // La forme d'une position et d'une date sortent : c'est ce dont la fiche demande la
    // forme, pour savoir si le retour au texte pourra s'en servir.
    assert.match(b.colonnes.find((c) => c.nom === "DateCreated")!.formes![0]!.forme,
                 /#-#-#T#:#:#Z/);
  });

  test("AUCUN PASSAGE NE SORT, même court, même peu nombreux", async (ctx) => {
    // Le défaut vu au premier relevé d'une base fabriquée : la garde était fondée sur la
    // LONGUEUR, et un surlignage de cinquante-sept caractères passait sous le plafond.
    // La longueur était le mauvais critère — c'est la structure qui distingue une position
    // d'un passage : une position ne porte pas d'espaces entre des mots.
    for (const courts of [false, true]) {
      const db = await ouvrirKobo(await baseKobo(`secret-${courts}`, courts));
      ctx.after(() => db.close());
      const tout = JSON.stringify(releverKobo(db, "k"));
      assert.doesNotMatch(tout, /surligné que personne/, `courts=${courts}`);
      assert.doesNotMatch(tout, /ma note de lecture/, `l'annotation du lecteur non plus`);
      // Mais les longueurs sortent, et c'est elles qui servent au cadrage.
      const r = releverKobo(db, "k");
      assert.ok(r.tables[0]!.colonnes.find((c) => c.nom === "Text")!.longueurs!.max > 0);
    }
  });
});
