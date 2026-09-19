// MEM-1 — ce qu'une carte montre.
//
// L'essai décisif de ce fichier est le premier : le masque s'applique AVANT la
// typographie. Il ne se déduit pas d'une lecture du code — les deux ordres produisent un
// texte troué d'apparence normale, et seul l'un des deux troue le bon mot. Le texte
// d'épreuve est choisi pour que la règle de l'Imprimerie nationale insère exactement deux
// caractères invisibles avant le mot masqué : dans le mauvais ordre, le trou glisse de
// deux crans et mange la fin du mot précédent.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import type { DatabaseSync } from "node:sqlite";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { corriger } from "../../noyau/modele/corriger.ts";
import { ulid } from "../../noyau/modele/id.ts";
import { creerCollection, citer } from "../../noyau/modele/collections.ts";
import { plier, REGLE_VERSION } from "../../noyau/typo/regles.ts";
import { profil } from "../../noyau/rendu/profils.ts";
import {
  creerCloze, creerClaim, creerSource, creerConfrontation, suspendre, lire,
} from "../../noyau/memo/cartes.ts";
import {
  presenter, prochaine, modesPossibles, trouer, Perimee, TROU, type Bloc,
} from "../../noyau/memo/seance.ts";

const T0 = new Date("2026-09-19T09:00:00.000Z");
const FRANCAIS = profil("francais");
const AUCUN = profil("aucun");
const FINE = " ", INSEC = " ";

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

/** De quoi donner une source à demander, quand l'essai porte sur autre chose. */
const SITUEE = {
  adresse: { systeme: "stephanus", libelle: "Rép. 514a", debut: [514, 1] },
};

const textes = (f: Bloc[]) => f.map((b) => b.texte);
const seulement = (f: Bloc[], quoi: Bloc["quoi"]) =>
  f.filter((b) => b.quoi === quoi).map((b) => b.texte);

describe("le masque s'applique avant la typographie", () => {
  // Le texte est tapé SANS espace devant les signes doubles — la forme la plus ordinaire
  // d'un texte extrait d'un PDF, et la seule où la règle française AJOUTE un caractère au
  // lieu d'en remplacer un. Deux signes avant le mot masqué, donc deux caractères d'écart
  // entre le texte brut et le texte rendu.
  const TEXTE = "Qui suis-je? Un homme: rien de plus.";
  const TROUS = [{ debut: 23, fin: 27 }];
  const RENDU = `Qui suis-je${FINE}? Un homme${INSEC}: rien de plus.`;

  test("le trou tombe sur le mot voulu, et non deux crans plus loin", (ctx) => {
    const db = neuve(ctx);
    assert.equal([...TEXTE].slice(23, 27).join(""), "rien", "le repère du texte d'épreuve");
    assert.equal([...RENDU].length, [...TEXTE].length + 2,
                 "la règle ajoute bien deux caractères avant le mot masqué");
    const { version } = saisir(db, { texte: TEXTE, langue: "fr" });
    const carte = creerCloze(db, version, TROUS, T0);

    const p = presenter(db, carte, FRANCAIS);
    const recto = textes(p.recto)[0]!;

    assert.equal(recto, `Qui suis-je${FINE}? Un homme${INSEC}: ${TROU} de plus.`);
    // Et la démonstration par l'absurde : dans l'autre ordre, le trou tombait sur
    // « : ri » et laissait « en de plus. » — un texte d'allure parfaitement normale,
    // et faux.
    const aLenvers = (() => {
      const pts = [...RENDU];
      return pts.slice(0, 23).join("") + TROU + pts.slice(27).join("");
    })();
    assert.notEqual(recto, aLenvers);
    assert.equal(aLenvers, `Qui suis-je${FINE}? Un homme${INSEC}${TROU}en de plus.`);
  });

  test("le verso restitue la formulation exacte, mot pour mot", (ctx) => {
    const db = neuve(ctx);
    const { version } = saisir(db, { texte: TEXTE, langue: "fr" });
    const carte = creerCloze(db, version, TROUS, T0);
    const p = presenter(db, carte, FRANCAIS);
    const verso = p.verso.find((b) => b.quoi === "citation")!;
    assert.equal(verso.texte, RENDU);
    assert.deepEqual(verso.reponses, ["rien"]);
    // Et le texte de la base n'a pas bougé d'un caractère.
    assert.equal(
      String((db.prepare("SELECT text_raw t FROM text_version WHERE id = ?")
        .get(version) as { t: string }).t), TEXTE);
  });

  test("plusieurs trous, dans l'ordre, sans se marcher dessus", () => {
    const { troue, reponses } = trouer("alpha beta gamma delta", [
      { debut: 0, fin: 5 }, { debut: 11, fin: 16 },
    ]);
    assert.equal(troue, `${TROU} beta ${TROU} delta`);
    assert.deepEqual(reponses, ["alpha", "gamma"]);
  });

  test("le trou ne dit ni la longueur du mot ni le nombre de mots", () => {
    const court = trouer("a b", [{ debut: 0, fin: 1 }]).troue;
    const long = trouer("abcdefghij b", [{ debut: 0, fin: 10 }]).troue;
    assert.equal(court.split(" ")[0], long.split(" ")[0]);
  });
});

describe("les cinq modes montrent ce qu'il faut", () => {
  function fixture(db: DatabaseSync) {
    const { passage, version } = saisir(db, {
      texte: "τὸ γὰρ αὐτὸ νοεῖν ἐστίν τε καὶ εἶναι", langue: "grc",
      locator: "76", typeLocator: "page",
      adresse: { systeme: "diels-kranz", libelle: "DK 28 B3", debut: [28, 3] },
    });
    const autre = ulid();
    const traduit = "car c'est le même, penser et être";
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw,
                                          authority, origin, is_base)
                VALUES (?,?,'translation','fr',?,'own','manual',0)`)
      .run(autre, passage, traduit);
    db.prepare("INSERT INTO text_version_fold (version_id, fold_key, rule_version) VALUES (?,?,?)")
      .run(autre, plier(traduit), REGLE_VERSION);
    const col = creerCollection(db, "essai");
    const u = citer(db, { collection: col.id, passage,
                          claim: "l'identité de la pensée et de l'être",
                          versions: [version] });
    return { passage, version, autre, usage: u.id };
  }

  test("le thème au recto donne la citation au verso", (ctx) => {
    const db = neuve(ctx);
    const f = fixture(db);
    const p = presenter(db, creerClaim(db, f.usage, T0), FRANCAIS);
    assert.deepEqual(p.recto, [{ quoi: "theme", texte: "l'identité de la pensée et de l'être" }]);
    assert.deepEqual(seulement(p.verso, "citation"), ["τὸ γὰρ αὐτὸ νοεῖν ἐστίν τε καὶ εἶναι"]);
    assert.deepEqual(seulement(p.verso, "reference"), ["DK 28 B3, p. 76"]);
    // Et surtout : le thème n'apparaît pas au verso, la citation pas au recto.
    assert.equal(seulement(p.recto, "citation").length, 0);
  });

  test("la citation au recto donne sa source au verso, et rien avant", (ctx) => {
    const db = neuve(ctx);
    const f = fixture(db);
    const p = presenter(db, creerSource(db, f.version, "quote_to_source", T0), FRANCAIS);
    assert.deepEqual(seulement(p.recto, "citation"), ["τὸ γὰρ αὐτὸ νοεῖν ἐστίν τε καὶ εἶναι"]);
    assert.deepEqual(seulement(p.recto, "reference"), [],
                     "donner la référence au recto donnerait la réponse");
    assert.deepEqual(textes(p.verso), ["DK 28 B3, p. 76"]);
  });

  test("la source au recto donne la citation au verso — le miroir exact", (ctx) => {
    const db = neuve(ctx);
    const f = fixture(db);
    const aller = presenter(db, creerSource(db, f.version, "quote_to_source", T0), FRANCAIS);
    const retour = presenter(db, creerSource(db, f.version, "source_to_quote", T0), FRANCAIS);
    assert.deepEqual(retour.recto, aller.verso);
    assert.deepEqual(retour.verso, aller.recto);
    assert.notEqual(retour.carte, aller.carte);
  });

  test("une version contre une autre, sans qu'aucun thème soit formulé", (ctx) => {
    const db = neuve(ctx);
    const f = fixture(db);
    const p = presenter(db, creerConfrontation(db, f.version, f.autre, T0), FRANCAIS);
    assert.deepEqual(seulement(p.recto, "citation"), ["τὸ γὰρ αὐτὸ νοεῖν ἐστίν τε καὶ εἶναι"]);
    assert.deepEqual(seulement(p.verso, "citation"), ["car c'est le même, penser et être"]);
    assert.equal(p.recto.filter((b) => b.quoi === "theme").length, 0);
    // Les deux faces annoncent leur langue : une coque doit pouvoir changer de fonte.
    assert.equal((p.recto[0] as { langue: string }).langue, "grc");
    assert.equal((p.verso[0] as { langue: string }).langue, "fr");
  });

  test("un thème dont l'usage ne nomme aucune version retombe sur le texte de base", (ctx) => {
    const db = neuve(ctx);
    const f = fixture(db);
    const col = creerCollection(db, "autre");
    const u = citer(db, { collection: col.id, passage: f.passage, claim: "le même thème" });
    const p = presenter(db, creerClaim(db, u.id, T0), FRANCAIS);
    assert.deepEqual(seulement(p.verso, "citation"), ["τὸ γὰρ αὐτὸ νοεῖν ἐστίν τε καὶ εἶναι"]);
  });
});

describe("la typographie est celle du rendu, jamais une forme à nous", () => {
  test("le profil décide, et un autre profil donne un autre texte", (ctx) => {
    const db = neuve(ctx);
    const { version } = saisir(db, { texte: "Alors : quoi ?", langue: "fr", ...SITUEE });
    const carte = creerSource(db, version, "quote_to_source", T0);
    assert.equal(textes(presenter(db, carte, AUCUN).recto)[0], "Alors : quoi ?");
    assert.equal(textes(presenter(db, carte, FRANCAIS).recto)[0],
                 `Alors${INSEC}: quoi${FINE}?`);
  });

  test("une version figée traverse telle quelle", (ctx) => {
    const db = neuve(ctx);
    const { version } = saisir(db, { texte: "Alors : quoi ?", langue: "fr", ...SITUEE });
    db.prepare("UPDATE text_version SET typography_frozen = 1 WHERE id = ?").run(version);
    const carte = creerSource(db, version, "quote_to_source", T0);
    assert.equal(textes(presenter(db, carte, FRANCAIS).recto)[0], "Alors : quoi ?");
  });

  test("une citation en grec n'hérite pas de la règle française", (ctx) => {
    const db = neuve(ctx);
    const { version } = saisir(db, { texte: "τί ἐστιν;", langue: "grc", ...SITUEE });
    const carte = creerSource(db, version, "quote_to_source", T0);
    assert.equal(textes(presenter(db, carte, FRANCAIS).recto)[0], "τί ἐστιν;");
  });
});

describe("ce qui ne se présente pas", () => {
  test("une carte dont le masque a péri refuse, et dit pourquoi", (ctx) => {
    const db = neuve(ctx);
    const { version } = saisir(db, { texte: "Qui suis-je ? Un homme.", langue: "fr" });
    const carte = creerCloze(db, version, [{ debut: 14, fin: 16 }], T0);
    assert.doesNotThrow(() => presenter(db, carte, FRANCAIS));
    corriger(db, version, "Qui suis-je ? Un homme, rien de plus.");
    assert.throws(() => presenter(db, carte, FRANCAIS),
                  (e: unknown) => e instanceof Perimee && /masque/.test(String(e)));
  });

  test("l'empreinte refuse la présentation, même déclencheur contourné", (ctx) => {
    // Le contrôle qui attrape TOUT. L'empreinte était calculée et laissée de côté : le
    // module annonçait une seconde ligne de défense qui ne défendait rien, et la seule
    // chose qui empêchait vraiment de présenter un masque périmé était le déclencheur —
    // donc rien, dès qu'on le contournait, par une main sur `sqlite3` ou par un chemin
    // d'écriture futur.
    const db = neuve(ctx);
    const { version } = saisir(db, { texte: "Qui suis-je? Un homme.", langue: "fr" });
    const carte = creerCloze(db, version, [{ debut: 13, fin: 15 }], T0);
    assert.doesNotThrow(() => presenter(db, carte, FRANCAIS));

    db.exec("DROP TRIGGER card_cloze_perime");
    db.prepare("UPDATE text_version SET text_raw = ? WHERE id = ?")
      .run("Je suis un homme, rien de plus.", version);

    assert.equal(lire(db, carte).suspendue, null, "le déclencheur est bien hors jeu");
    assert.throws(() => presenter(db, carte, FRANCAIS), Perimee);
  });

  test("une carte mise de côté à la main refuse aussi", (ctx) => {
    const db = neuve(ctx);
    const { version } = saisir(db, { texte: "une phrase", langue: "fr" });
    const carte = creerSource(db, version, "quote_to_source", T0);
    // Elle n'a pas de source : ce mode n'aurait pas dû être proposé, et la présentation
    // le dit plutôt que de montrer un verso vide.
    assert.throws(() => presenter(db, carte, FRANCAIS), /plus de source à demander/);
    suspendre(db, carte);
    assert.throws(() => presenter(db, carte, FRANCAIS), Perimee);
  });
});

describe("un mode qui ne s'applique pas n'est jamais proposé", () => {
  test("une citation sans source ne propose pas de demander sa source", (ctx) => {
    const db = neuve(ctx);
    const { version } = saisir(db, { texte: "une phrase orpheline", langue: "fr" });
    assert.deepEqual(modesPossibles(db, version), ["cloze"]);
  });

  test("une adresse suffit à donner une source à demander", (ctx) => {
    const db = neuve(ctx);
    const { version } = saisir(db, {
      texte: "une phrase située", langue: "fr",
      adresse: { systeme: "stephanus", libelle: "Rép. 514a", debut: [514, 1] },
    });
    assert.deepEqual(modesPossibles(db, version),
                     ["cloze", "quote_to_source", "source_to_quote"]);
  });

  test("un passage d'une seule version n'a rien à confronter", (ctx) => {
    const db = neuve(ctx);
    const { passage, version } = saisir(db, { texte: "seule", langue: "grc" });
    assert.ok(!modesPossibles(db, version).includes("version_confrontation"));
    const autre = ulid();
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw,
                                          authority, origin) VALUES (?,?,'translation','fr','seule',
                                          'own','manual')`).run(autre, passage);
    assert.ok(modesPossibles(db, version).includes("version_confrontation"));
  });

  test("un thème n'est proposé que si un usage en formule un", (ctx) => {
    const db = neuve(ctx);
    const { passage, version } = saisir(db, { texte: "une phrase", langue: "fr" });
    const col = creerCollection(db, "essai");
    const sansTheme = citer(db, { collection: col.id, passage });
    assert.ok(!modesPossibles(db, version).includes("claim_to_quote"));
    void sansTheme;
    citer(db, { collection: col.id, passage, claim: "un thème enfin" });
    assert.ok(modesPossibles(db, version).includes("claim_to_quote"));
  });

  test("ce que les modes possibles promettent, la présentation le tient", (ctx) => {
    // Le lien entre les deux fonctions, et c'est lui qui compte : un mode proposé doit
    // donner une carte qui se présente. Sans cet essai, les deux listes divergeraient.
    const db = neuve(ctx);
    const { passage, version } = saisir(db, {
      texte: "τὸ αὐτὸ νοεῖν", langue: "grc", locator: "76", typeLocator: "page",
      adresse: { systeme: "diels-kranz", libelle: "DK 28 B3", debut: [28, 3] },
    });
    const autre = ulid();
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw,
                                          authority, origin) VALUES (?,?,'translation','fr',
                                          'le même, penser', 'own','manual')`)
      .run(autre, passage);
    const col = creerCollection(db, "essai");
    const u = citer(db, { collection: col.id, passage, claim: "un thème" });

    for (const mode of modesPossibles(db, version)) {
      const carte =
        mode === "cloze" ? creerCloze(db, version, [{ debut: 0, fin: 2 }], T0)
        : mode === "claim_to_quote" ? creerClaim(db, u.id, T0)
        : mode === "version_confrontation" ? creerConfrontation(db, version, autre, T0)
        : creerSource(db, version, mode, T0);
      const p = presenter(db, carte, FRANCAIS);
      assert.ok(p.recto.length > 0 && p.verso.length > 0, `${mode} : une face est vide`);
    }
  });
});

describe("une carte cassée n'éteint pas la séance", () => {
  test("la séance enjambe ce qui ne se présente pas, et le nomme", (ctx) => {
    // Trouvé en tapant la commande, pas en relisant le code : une carte de thème dont
    // l'usage avait perdu son `claim` refusait de se présenter — correctement — et la
    // séance s'arrêtait là. À chaque appel la même carte revenait la première, et les
    // cartes saines derrière elle étaient inatteignables. UNE citation corrigée pouvait
    // éteindre toute la révision.
    const db = neuve(ctx);
    const { passage, version } = saisir(db, {
      texte: "la première citation", langue: "fr", ...SITUEE,
    });
    const col = creerCollection(db, "essai");
    const u = citer(db, { collection: col.id, passage, claim: "un thème" });
    const cassee = creerClaim(db, u.id, T0);
    const saine = creerSource(db, version, "quote_to_source", T0);
    db.prepare("UPDATE passage_use SET claim = NULL WHERE id = ?").run(u.id);

    const { presentation, ecartees } = prochaine(db, T0, FRANCAIS);

    assert.equal(presentation?.carte, saine, "la carte saine est atteinte");
    assert.equal(ecartees.length, 1);
    assert.equal(ecartees[0]!.carte, cassee);
    assert.match(ecartees[0]!.pourquoi, /plus de thème/);
    // Et rien n'a été écrit : on ne met pas une carte de côté à la place de l'utilisateur.
    assert.equal(lire(db, cassee).suspendue, null);
  });

  test("toutes cassées : la séance le dit au lieu de faire semblant", (ctx) => {
    const db = neuve(ctx);
    const { passage } = saisir(db, { texte: "une citation", langue: "fr" });
    const col = creerCollection(db, "essai");
    const u = citer(db, { collection: col.id, passage, claim: "un thème" });
    creerClaim(db, u.id, T0);
    db.prepare("UPDATE passage_use SET claim = NULL WHERE id = ?").run(u.id);
    const { presentation, ecartees } = prochaine(db, T0, FRANCAIS);
    assert.equal(presentation, null);
    assert.equal(ecartees.length, 1);
  });

  test("une base cassée arrête la séance, elle ne la fait pas boiter", (ctx) => {
    // Seuls les refus qui portent sur UNE carte s'enjambent. Un profil illisible, une
    // table disparue, doivent remonter — sinon la séance avancerait en silence sur une
    // base qui ne tient plus.
    const db = neuve(ctx);
    const { version } = saisir(db, { texte: "une citation", langue: "fr", ...SITUEE });
    creerSource(db, version, "quote_to_source", T0);
    db.exec("DROP TABLE card_source");
    assert.throws(() => prochaine(db, T0, FRANCAIS), /no such table/);
  });
});
