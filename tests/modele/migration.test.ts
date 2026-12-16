import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { dossierTemporaire, baseDEssai } from "../temporaire.ts";
import { execFileSync } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { migrer, ouvrir, lireMigrations } from "../../noyau/modele/migrer.ts";
import { ulid } from "../../noyau/modele/id.ts";

const dossier = dossierTemporaire("ibid-");

const neuve = (nom: string) => {
  const db = baseDEssai(join(dossier, nom));
  migrer(db);
  return db;
};

// Le client `sqlite3` peut manquer sur une machine de passage : on le dit plutôt que
// de faire croire que le test est passé.
const aSqlite3 = (() => {
  try { execFileSync("sqlite3", ["--version"], { stdio: "pipe" }); return true; }
  catch { return false; }
})();
const sqlite3 = (base: string, ...args: string[]) =>
  execFileSync("sqlite3", [base, ...args], { encoding: "utf8", maxBuffer: 64 << 20 });

describe("migrations", () => {
  test("s'applique sur une base vide", () => {
    const db = baseDEssai(join(dossier, "vide.db"));
    const jouees = migrer(db);
    assert.deepEqual(jouees, lireMigrations().map((m) => m.id));
    assert.ok(Number(db.prepare("SELECT count(*) n FROM locus_system").get()!.n) > 0);
    db.close();
  });

  test("se rejoue sans erreur et sans rien refaire", () => {
    const db = neuve("rejeu.db");
    assert.deepEqual(migrer(db), []);
    assert.deepEqual(migrer(db), []);
    db.close();
  });

  test("les clés étrangères sont actives sur une connexion ouverte par le noyau", () => {
    const db = neuve("fk.db");
    assert.equal(db.prepare("PRAGMA foreign_keys").get()!.foreign_keys, 1);
    assert.throws(
      () => db.prepare("INSERT INTO passage (id, work_id) VALUES (?, ?)").run(ulid(), "inexistant"),
      /FOREIGN KEY/i,
    );
    db.close();
  });

  test("le schéma se dumpe et se recharge à l'identique, avec sqlite3 seul", { skip: !aSqlite3 && "client sqlite3 absent" }, () => {
    const a = join(dossier, "dump-a.db"), b = join(dossier, "dump-b.db"), f = join(dossier, "d.sql");
    const db = neuve("dump-a.db"); db.close();

    writeFileSync(f, sqlite3(a, ".dump"));
    execFileSync("sqlite3", [b], { input: readFileSync(f, "utf8"), stdio: ["pipe", "pipe", "pipe"] });

    // Le rechargement a lieu dans un client qui n'a AUCUNE fonction applicative
    // enregistrée : c'est précisément ce que cette case vérifie.
    // Les retours chariot sont neutralisés avant comparaison. Sous Windows, le client
    // `sqlite3` écrit sa sortie en mode texte : les sauts de ligne INTERNES à un
    // `CREATE TABLE` — ceux de nos migrations — ressortent en CRLF, et un aller-retour
    // en ajoute un de plus. Ce que cette case affirme, c'est que le schéma se recharge
    // à l'identique, pas que le client préserve les octets de fin de ligne.
    const objets = (base: string) =>
      sqlite3(base, "SELECT type||' '||name||' '||coalesce(sql,'') FROM sqlite_master ORDER BY 1")
        .replace(/\r/g, "");
    // L'ordre de `sqlite_master` suit l'ordre de création, et un dump recrée les
    // index après les tables : on compare des ENSEMBLES d'objets, pas une suite.
    assert.equal(objets(b), objets(a));

    // Et le dump est son propre point fixe : recharger puis redumper ne dérive pas.
    const c = join(dossier, "dump-c.db");
    execFileSync("sqlite3", [c], { input: sqlite3(b, ".dump"), stdio: ["pipe", "pipe", "pipe"] });
    const dump = (base: string) => sqlite3(base, ".dump").replace(/\r/g, "");
    assert.equal(dump(c), dump(b));
  });
});

describe("ce que la base garantit elle-même", () => {
  const poser = (db: ReturnType<typeof ouvrir>) => {
    const w = ulid(), p = ulid();
    db.prepare("INSERT INTO work (id, title, sort_title) VALUES (?, ?, ?)").run(w, "La République", "republique");
    db.prepare("INSERT INTO passage (id, work_id) VALUES (?, ?)").run(p, w);
    return { w, p };
  };
  const version = (db: ReturnType<typeof ouvrir>, p: string, o: Record<string, unknown> = {}) => {
    const id = ulid();
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin, is_base, edition_id, locator, locator_kind)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, p, String(o.role ?? "original"), String(o.language ?? "grc"), String(o.text_raw ?? "…"),
           String(o.authority ?? "published"), String(o.origin ?? "manual"), Number(o.is_base ?? 0),
           (o.edition_id ?? null) as string | null, (o.locator ?? null) as string | null,
           (o.locator_kind ?? null) as string | null);
    return id;
  };

  test("au plus un texte de base par passage", () => {
    const db = neuve("base.db"); const { p } = poser(db);
    version(db, p, { is_base: 1 });
    assert.throws(() => version(db, p, { is_base: 1, role: "translation", language: "fr" }), /UNIQUE/i);
    // …mais autant de versions non marquées qu'on veut, et plusieurs originaux :
    // le grec perdu conservé en syriaque et en arménien n'est pas une anomalie.
    version(db, p, { role: "original", language: "syr" });
    version(db, p, { role: "original", language: "hye" });
    assert.equal(db.prepare("SELECT count(*) n FROM text_version WHERE passage_id = ?").get(p)!.n, 3);
    db.close();
  });

  test("un locus refuse un intervalle à l'envers, et n'exige de tri que là où il y en a un", () => {
    const db = neuve("locus.db"); const { p } = poser(db);
    const pose = (o: Record<string, unknown>) =>
      db.prepare("INSERT INTO locus (id, passage_id, system_id, form, label, sort_start, sort_end) VALUES (?,?,?,?,?,?,?)")
        .run(ulid(), p, String(o.system_id ?? "stephanus"), String(o.form ?? "canonical"),
             String(o.label ?? "Rép. 514a"), (o.sort_start ?? null) as string | null, (o.sort_end ?? null) as string | null);

    assert.throws(() => pose({ sort_start: "00000517.a", sort_end: "00000514.a" }), /CHECK/i);
    assert.throws(() => pose({ sort_start: null, sort_end: null }), /CHECK/i);
    assert.throws(
      () => pose({ system_id: "papyrus-inventory", form: "opaque", sort_start: "0001", sort_end: "0001" }),
      /CHECK/i,
    );
    pose({ system_id: "papyrus-inventory", form: "opaque", label: "P.Oxy. 1234" });
    db.close();
  });

  test("une adresse ne peut pas contredire la forme de son système", () => {
    const db = neuve("forme.db"); const { p } = poser(db);
    // Stephanus s'écrit en canonique. Déclarer la même adresse en hiérarchique n'est
    // pas une variante, c'est une donnée fausse — et c'est la base qui le dit.
    assert.throws(
      () => db.prepare("INSERT INTO locus (id, passage_id, system_id, form, label, sort_start, sort_end) VALUES (?,?,'stephanus','hierarchical',?,?,?)")
              .run(ulid(), p, "Rép. 514a", "00000514.00000001", "00000514.00000001"),
      /FOREIGN KEY/i,
    );
    db.prepare("INSERT INTO locus (id, passage_id, system_id, form, label, sort_start, sort_end) VALUES (?,?,'stephanus','canonical',?,?,?)")
      .run(ulid(), p, "Rép. 514a", "00000514.a", "00000514.a");
    db.close();
  });

  test("un passage porte deux adresses dans deux systèmes et se retrouve par les deux", () => {
    const db = neuve("bilingue.db"); const { p } = poser(db);
    db.prepare("INSERT INTO locus (id, passage_id, system_id, form, label, sort_start, sort_end, is_preferred) VALUES (?,?,?,?,?,?,?,1)")
      .run(ulid(), p, "masoretic", "hierarchical", "Ps 51, 1", "00000051.00000001", "00000051.00000001");
    db.prepare("INSERT INTO locus (id, passage_id, system_id, form, label, sort_start, sort_end) VALUES (?,?,?,?,?,?,?)")
      .run(ulid(), p, "vulgate", "hierarchical", "Ps 50, 1", "00000050.00000001", "00000050.00000001");

    const par = (label: string) =>
      db.prepare("SELECT passage_id FROM locus WHERE label = ?").get(label)?.passage_id;
    assert.equal(par("Ps 51, 1"), p);
    assert.equal(par("Ps 50, 1"), p);
    // Une seule adresse préférée, tenue par la base.
    assert.throws(
      () => db.prepare("UPDATE locus SET is_preferred = 1 WHERE passage_id = ?").run(p),
      /UNIQUE/i,
    );
    db.close();
  });

  test("une notice Zotero ne désigne qu'une édition, et le schéma le tient", () => {
    const db = neuve("edition-unique.db");
    const pose = (o: Record<string, unknown> = {}) =>
      db.prepare("INSERT INTO edition (id, label, zotero_library_type, zotero_library_id, zotero_item_key) VALUES (?,?,?,?,?)")
        .run(ulid(), String(o.label ?? "Les Belles Lettres, 1932"),
             o.b ? "users" : null, (o.b ?? null) as string | null, (o.cle ?? null) as string | null);

    pose({ b: "2979700", cle: "ABCD" });
    // Deux éditions pour une notice : les citations se répartiraient entre elles, et
    // « mes citations de ce livre » en montrerait la moitié sans que rien ne le dise.
    assert.throws(() => pose({ b: "2979700", cle: "ABCD", label: "une seconde entrée" }),
                  /UNIQUE/i);
    // La même clé dans une autre bibliothèque reste licite : une clé Zotero n'est
    // unique que chez elle, et c'est déjà le couple qui fait l'identité ici.
    pose({ b: "5551234", cle: "ABCD" });
    // Et les éditions SANS notice — saisies à la main, PDF déposé seul — coexistent en
    // nombre : dans un index unique SQLite, NULL n'est égal à rien, pas même à un autre
    // NULL, et la clause partielle le dit plutôt que de le subir.
    pose(); pose(); pose();
    assert.equal(db.prepare("SELECT count(*) n FROM edition").get()!.n, 5);
    db.close();
  });

  test("supprimer une édition laisse les passages en place et marque les versions orphelines", () => {
    const db = neuve("orphelin.db"); const { p } = poser(db);
    const e = ulid();
    db.prepare("INSERT INTO edition (id, label) VALUES (?, ?)").run(e, "Les Belles Lettres, 1932");
    const v = version(db, p, { edition_id: e, locator: "273", locator_kind: "page" });
    const perso = version(db, p, { role: "translation", language: "fr", authority: "own" });

    db.prepare("DELETE FROM edition WHERE id = ?").run(e);

    const apres = db.prepare("SELECT edition_id, edition_orphaned_at FROM text_version WHERE id = ?").get(v)!;
    assert.equal(apres.edition_id, null);
    assert.ok(apres.edition_orphaned_at, "l'orphelinat doit se distinguer de l'absence d'édition");
    // La traduction personnelle n'a jamais eu d'édition : elle ne devient pas orpheline.
    assert.equal(db.prepare("SELECT edition_orphaned_at FROM text_version WHERE id = ?").get(perso)!.edition_orphaned_at, null);
    assert.equal(db.prepare("SELECT count(*) n FROM passage WHERE id = ?").get(p)!.n, 1);
    db.close();
  });

  test("une citation dont la source n'est pas identifiée s'enregistre et reste retrouvable", () => {
    const db = neuve("sans-source.db");
    const p = ulid();
    db.prepare("INSERT INTO passage (id) VALUES (?)").run(p);
    const v = version(db, p, { text_raw: "On ne se baigne jamais deux fois…", authority: "unpublished_other" });
    assert.equal(db.prepare("SELECT passage_id FROM text_version WHERE id = ?").get(v)!.passage_id, p);
    assert.equal(db.prepare("SELECT count(*) n FROM locus WHERE passage_id = ?").get(p)!.n, 0);
    db.close();
  });

  test("le grec et deux traductions se retrouvent par « Rép. 514a », sans qu'aucune édition soit connue", () => {
    const db = neuve("trois.db"); const { p } = poser(db);
    db.prepare("INSERT INTO locus (id, passage_id, system_id, form, label, sort_start, sort_end) VALUES (?,?,?,?,?,?,?)")
      .run(ulid(), p, "stephanus", "canonical", "Rép. 514a", "00000514.a", "00000514.a");
    version(db, p, { role: "original", language: "grc", is_base: 1 });
    version(db, p, { role: "translation", language: "fr", locator: "273", locator_kind: "page" });
    version(db, p, { role: "translation", language: "en", locator: "193", locator_kind: "page" });

    const trouve = db.prepare(`
      SELECT v.language, v.locator FROM locus l
        JOIN text_version v ON v.passage_id = l.passage_id
       WHERE l.label = ? ORDER BY v.language`).all("Rép. 514a");
    assert.deepEqual(trouve.map((r) => r.language), ["en", "fr", "grc"]);
    // Deux traductions du même passage portent des numéros de page différents, et la
    // requête les distingue : la page appartient à la version, jamais au passage.
    assert.deepEqual(trouve.map((r) => r.locator), ["193", "273", null]);
    assert.equal(db.prepare("SELECT count(*) n FROM edition").get()!.n, 0);
    db.close();
  });

  test("une translittération pend de la version qu'elle translittère, et non du passage", () => {
    const db = neuve("derive.db"); const { p } = poser(db);
    const grec = version(db, p, { role: "original", language: "grc", is_base: 1 });
    const autre = version(db, p, { role: "original", language: "syr" });
    const translit = ulid();
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin, derived_from_id)
                VALUES (?,?,?,?,?,?,?,?)`)
      .run(translit, p, "transliteration", "grc-Latn", "alētheia", "own", "manual", grec);
    assert.equal(db.prepare("SELECT derived_from_id FROM text_version WHERE id = ?").get(translit)!.derived_from_id, grec);
    assert.notEqual(grec, autre); // deux originaux coexistent, la dérivation dit duquel on part
    db.close();
  });
});

describe("l'acte de citer", () => {
  test("un usage cite deux versions du même passage en un seul acte", () => {
    const db = neuve("usage.db");
    const w = ulid(), p = ulid();
    db.prepare("INSERT INTO work (id, title, sort_title) VALUES (?,?,?)").run(w, "La République", "republique");
    db.prepare("INSERT INTO passage (id, work_id) VALUES (?,?)").run(p, w);
    const mk = (role: string, lang: string, loc: string | null) => {
      const id = ulid();
      db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin, locator, locator_kind)
                  VALUES (?,?,?,?,?,?,?,?,?)`)
        .run(id, p, role, lang, "…", "published", "manual", loc, loc ? "page" : null);
      return id;
    };
    const grec = mk("original", "grc", null), fr = mk("translation", "fr", "273");

    const u = ulid();
    db.prepare("INSERT INTO passage_use (id, passage_id, claim) VALUES (?,?,?)")
      .run(u, p, "L'allégorie pose la question de l'éducation, pas celle de la connaissance.");
    for (const [rang, v] of [grec, fr].entries())
      db.prepare("INSERT INTO passage_use_version (use_id, version_id, passage_id, rank) VALUES (?,?,?,?)").run(u, v, p, rang);

    const rendu = db.prepare(`
      SELECT v.language, v.locator FROM passage_use_version uv
        JOIN text_version v ON v.id = uv.version_id
       WHERE uv.use_id = ? ORDER BY uv.rank`).all(u);
    assert.deepEqual(rendu.map((r) => r.language), ["grc", "fr"]);
    // Le locator cité vient des versions rendues, jamais de l'usage : la table
    // `passage_use` n'a aucune colonne de pagination, et c'est délibéré.
    assert.deepEqual(rendu.map((r) => r.locator), [null, "273"]);
    db.close();
  });

  test("un passage cité ne se supprime pas à la légère : la référence doit d'abord être repointée", () => {
    const db = neuve("repointer.db");
    const p = ulid(), u = ulid();
    db.prepare("INSERT INTO passage (id) VALUES (?)").run(p);
    db.prepare("INSERT INTO passage_use (id, passage_id) VALUES (?,?)").run(u, p);
    assert.throws(() => db.prepare("DELETE FROM passage WHERE id = ?").run(p), /FOREIGN KEY/i);
    db.close();
  });
});

// Trouvés en relisant le schéma à froid : trois choses que la base laissait passer
// et qu'elle refuse désormais elle-même.
describe("ce que la relecture a fermé", () => {
  const deuxPassages = (db: ReturnType<typeof ouvrir>) => {
    const a = ulid(), b = ulid();
    db.prepare("INSERT INTO passage (id) VALUES (?)").run(a);
    db.prepare("INSERT INTO passage (id) VALUES (?)").run(b);
    const v = (p: string, role = "original") => {
      const id = ulid();
      db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin)
                  VALUES (?,?,?,?,?,?,?)`).run(id, p, role, "grc", "…", "published", "manual");
      return id;
    };
    return { a, b, vA: v(a), vB: v(b), v };
  };

  test("un usage ne peut pas rendre la version d'un autre passage", () => {
    const db = neuve("croise-usage.db");
    const { a, vA, vB } = deuxPassages(db);
    const u = ulid();
    db.prepare("INSERT INTO passage_use (id, passage_id) VALUES (?,?)").run(u, a);
    const lier = (v: string) =>
      db.prepare("INSERT INTO passage_use_version (use_id, version_id, passage_id, rank) VALUES (?,?,?,0)").run(u, v, a);
    assert.throws(() => lier(vB), /FOREIGN KEY/i);
    lier(vA); // la version du bon passage passe
    db.close();
  });

  test("une version ne peut pas dériver de la version d'un autre passage", () => {
    const db = neuve("croise-derive.db");
    const { a, vA, vB } = deuxPassages(db);
    const derive = (source: string) =>
      db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin, derived_from_id)
                  VALUES (?,?,?,?,?,?,?,?)`).run(ulid(), a, "transliteration", "grc-Latn", "alētheia", "own", "manual", source);
    assert.throws(() => derive(vB), /FOREIGN KEY/i);
    derive(vA);
    db.close();
  });

  test("supprimer une version dont une autre dérive est refusé, mais effacer le passage entier passe", () => {
    const db = neuve("derive-suppr.db");
    const { a, vA } = deuxPassages(db);
    const t = ulid();
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin, derived_from_id)
                VALUES (?,?,?,?,?,?,?,?)`).run(t, a, "transliteration", "grc-Latn", "alētheia", "own", "manual", vA);
    // Contrôle différé : il tombe à la validation, pas à l'instruction.
    assert.throws(() => {
      db.exec("BEGIN");
      db.prepare("DELETE FROM text_version WHERE id = ?").run(vA);
      db.exec("COMMIT");
    }, /FOREIGN KEY/i);
    db.exec("ROLLBACK");
    // …alors que l'effacement du passage emporte les deux d'un coup, dans un ordre
    // que SQLite ne garantit pas : c'est exactement ce que le report achète.
    db.prepare("DELETE FROM passage WHERE id = ?").run(a);
    assert.equal(db.prepare("SELECT count(*) n FROM text_version WHERE passage_id = ?").get(a)!.n, 0);
    db.close();
  });

  test("`updated_at` bouge, sans écraser une date posée par l'appelant", () => {
    const db = neuve("touche.db");
    const p = ulid();
    db.prepare("INSERT INTO passage (id) VALUES (?)").run(p);
    const lu = () => String(db.prepare("SELECT updated_at FROM passage WHERE id = ?").get(p)!.updated_at);
    // Poser d'abord une date ancienne. Sans ça, l'insertion et la mise à jour tombent
    // dans la même milliseconde et le test échoue sur l'horloge plutôt que sur le
    // déclencheur — il passait par chance, ce qui est pire que ne pas exister.
    db.prepare("UPDATE passage SET updated_at = ? WHERE id = ?").run("2001-01-01T00:00:00.000Z", p);
    const avant = lu();
    assert.equal(avant, "2001-01-01T00:00:00.000Z", "une date posée explicitement n'est pas écrasée");

    db.prepare("UPDATE passage SET note = ? WHERE id = ?").run("modifié", p);
    assert.notEqual(lu(), avant);
    assert.ok(lu() > avant, "et elle avance, elle ne recule pas");
    // Une date explicite est respectée : la synchronisation devra pouvoir en poser une.
    db.prepare("UPDATE passage SET note = ?, updated_at = ? WHERE id = ?").run("re", "2001-01-01T00:00:00.000Z", p);
    assert.equal(lu(), "2001-01-01T00:00:00.000Z");
    db.close();
  });

  test("une œuvre sans édition connue s'enregistre sans qu'aucun champ obligatoire reste vide", () => {
    const db = neuve("oeuvre-nue.db");
    const w = ulid();
    // Titre et clé de tri, rien d'autre : pas d'édition, pas d'auteur, pas de date.
    db.prepare("INSERT INTO work (id, title, sort_title) VALUES (?,?,?)").run(w, "Fragments", "fragments");
    const lue = db.prepare("SELECT * FROM work WHERE id = ?").get(w)!;
    for (const [col, val] of Object.entries(lue)) assert.notEqual(val, "", `\`${col}\` est vide`);
    assert.equal(db.prepare("SELECT count(*) n FROM edition").get()!.n, 0);
    const p = ulid();
    db.prepare("INSERT INTO passage (id, work_id) VALUES (?,?)").run(p, w);
    assert.equal(db.prepare("SELECT work_id FROM passage WHERE id = ?").get(p)!.work_id, w);
    db.close();
  });
});

describe("le rattrapage d'une base déjà peuplée", () => {
  test("une citation importée avant le marqueur adopte son texte pour base", () => {
    // Le cas réel : quatre citations étaient déjà entrées quand la colonne est apparue.
    // Les laisser sans base les aurait rendues signalables à vie — ou, pire, réécrites.
    const toutes = lireMigrations();
    const avant = toutes.filter((m) => m.id < "004");
    assert.ok(avant.length < toutes.length, "il y a bien des migrations après 003");

    const db = baseDEssai(join(dossier, "rattrapage.db"));
    migrer(db, avant);
    const version = ulid(), passage = ulid();
    db.prepare("INSERT INTO passage (id) VALUES (?)").run(passage);
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw,
                  authority, origin, origin_key, is_base)
                VALUES (?,?,'original','fr',?, 'unpublished_other', 'zotero_annotation', 'A1', 1)`)
      .run(version, passage, "ns, il nous semble qu'elle révèl");
    db.prepare(`INSERT INTO zotero_annotation (version_id, forme, provenance)
                VALUES (?, 'highlight', 'auteur')`).run(version);

    migrer(db);
    assert.equal(
      db.prepare("SELECT texte_importe t FROM zotero_annotation").get()!.t,
      "ns, il nous semble qu'elle révèl",
    );
    db.close();
  });
});

describe("le rattrapage d'une base importée avant la portée", () => {
  test("une citation prend la bibliothèque de son édition, et l'écartée suit", () => {
    // Le cas réel : une base déjà remplie par un import, à qui les migrations 013 et 014
    // ajoutent la portée. Ce qui peut se retrouver se retrouve ; le reste attend le
    // prochain import, qui l'adoptera.
    const toutes = lireMigrations();
    const avant = toutes.filter((m) => m.id < "013");
    assert.ok(avant.length < toutes.length, "il y a bien des migrations après 012");

    const db = baseDEssai(join(dossier, "portee.db"));
    migrer(db, avant);

    const oeuvre = ulid(), edition = ulid();
    db.prepare("INSERT INTO work (id, title, sort_title) VALUES (?,?,?)")
      .run(oeuvre, "La République", "republique");
    db.prepare(`INSERT INTO edition (id, work_id, label, zotero_library_id, zotero_item_key)
                VALUES (?,?,?,?,?)`).run(edition, oeuvre, "La République (1932)", "2979700", "ABCD");

    const avecSource = ulid(), sansSource = ulid(), p1 = ulid(), p2 = ulid();
    for (const [v, p, e, cle] of [[avecSource, p1, edition, "A1"], [sansSource, p2, null, "A2"]] as const) {
      db.prepare("INSERT INTO passage (id, work_id) VALUES (?,?)").run(p, e ? oeuvre : null);
      db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority,
                    origin, origin_key, edition_id, is_base)
                  VALUES (?,?,'original','fr',?, 'published', 'zotero_annotation', ?, ?, 1)`)
        .run(v, p, `citation ${cle}`, cle, e);
    }
    db.prepare("INSERT INTO zotero_annotation_ecartee (origin_key, raison) VALUES ('A1', 'un motif')")
      .run();

    migrer(db);

    // Ce qui a une édition prend sa bibliothèque : c'est un fait, pas une supposition.
    assert.equal(db.prepare("SELECT origin_scope s FROM text_version WHERE id = ?")
      .get(avecSource)!.s, "2979700");
    // Un PDF déposé seul n'a pas d'édition d'où la tirer : portée vide, et le prochain
    // import l'adopte. La perdre serait pire que l'attendre.
    assert.equal(db.prepare("SELECT origin_scope s FROM text_version WHERE id = ?")
      .get(sansSource)!.s, "");
    // L'écartée retrouve la sienne par la citation qui porte la même clé.
    const e = db.prepare("SELECT origin_scope s, raison r FROM zotero_annotation_ecartee").get()!;
    assert.equal(e.s, "2979700");
    assert.equal(e.r, "un motif", "et la décision garde son motif");
    db.close();
  });
});

describe("le type de la bibliothèque Zotero (032)", () => {
  test("ce que la base tenait vient de la bibliothèque personnelle, et la clé distingue les groupes", () => {
    const toutes = lireMigrations();
    const avant = toutes.filter((m) => m.id < "032");
    const db = baseDEssai(join(dossier, "type-bibliotheque.db"));
    migrer(db, avant);
    db.prepare(`INSERT INTO edition (id, label, zotero_library_id, zotero_item_key)
                VALUES ('E1', 'La République (1932)', '2979700', 'ABCD')`).run();
    db.prepare(`INSERT INTO zotero_item_cache (zotero_library_id, zotero_item_key, zotero_item_version,
                fields_json, fetched_at, csljson) VALUES ('2979700', 'ABCD', 3, '{}', '2026-12-01', '{"id":"x"}')`).run();

    migrer(db);
    const e = db.prepare("SELECT zotero_library_type AS t FROM edition WHERE id = 'E1'").get()!;
    assert.equal(e.t, "users");
    const c = db.prepare("SELECT zotero_library_type AS t, csljson FROM zotero_item_cache").get()!;
    assert.equal(c.t, "users");
    assert.equal(c.csljson, '{"id":"x"}', "le cache reconstruit garde ce qu'il tenait");

    // Même numéro, même clé, l'autre type : une autre notice, une autre édition.
    db.prepare(`INSERT INTO edition (id, label, zotero_library_type, zotero_library_id, zotero_item_key)
                VALUES ('E2', 'autre', 'groups', '2979700', 'ABCD')`).run();
    assert.throws(() => db.prepare(`INSERT INTO edition (id, label, zotero_library_type, zotero_library_id, zotero_item_key)
                VALUES ('E3', 'doublon', 'groups', '2979700', 'ABCD')`).run(), /UNIQUE/);
    // Le type va avec le numéro, et ne prend que deux valeurs.
    assert.throws(() => db.prepare(`INSERT INTO edition (id, label, zotero_library_id, zotero_item_key)
                VALUES ('E4', 'sans type', '1', 'K')`).run(), /go together/);
    assert.throws(() => db.prepare(`INSERT INTO edition (id, label, zotero_library_type, zotero_library_id, zotero_item_key)
                VALUES ('E5', 'mauvais type', 'group', '1', 'K')`).run(), /CHECK/);
    assert.throws(() => db.prepare(`INSERT INTO edition (id, label, zotero_library_type)
                VALUES ('E6', 'type sans numéro', 'users')`).run(), /go together/);
    assert.throws(() => db.prepare("UPDATE edition SET zotero_library_type = NULL WHERE id = 'E1'").run(), /go together/);
    db.close();
  });
});
