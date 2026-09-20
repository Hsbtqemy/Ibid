// OCR-1 — le geste d'un seul tenant, joué en entier.
//
// L'exécutant de ce fichier est un vrai programme, et le « choix » est une vraie fonction
// qui reçoit ce que le moteur a rendu. Ce qui se prouve ici n'est pas que les morceaux
// existent — ils sont éprouvés ailleurs — mais que le mouvement TIENT : la page est encore
// là pendant qu'on choisit, rien n'entre en base quand on renonce, et l'atelier est vide
// après, quel que soit le chemin.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, existsSync, readdirSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { dossierTemporaire } from "../temporaire.ts";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { parVersion } from "../../noyau/modele/saisie.ts";
import { lecture } from "../../noyau/modele/ocr.ts";
import { validerExecutant, type Executant } from "../../outils/ocr/contrat.ts";
import {
  geste, proposition, numeroter, lireLignes, passage,
  RienAEnregistrer, ChoixInvalide, type Proposition, joindre,} from "../../noyau/modele/oceriser.ts";
import { adresseDemandee, rangs } from "../../noyau/modele/entree.ts";
import { plier } from "../../noyau/typo/regles.ts";
import { EditionInconnue } from "../../noyau/modele/saisie.ts";

const BOITE = dossierTemporaire("ibid-geste-");
const ATELIERS = join(BOITE, "ateliers");
mkdirSync(ATELIERS, { recursive: true });

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

/** Une page telle qu'un moteur la rend vraiment : en-tête courant, texte, appel de note,
 *  note, pagination. C'est ce qui rend le choix du passage nécessaire plutôt que poli. */
const PAGE = [
  "PLATON — LA RÉPUBLIQUE, LIVRE VII",
  "",
  "Μετὰ ταῦτα δή, εἶπον, ἀπείκασον τοιούτῳ πάθει τὴν",
  "ἡμετέραν φύσιν παιδείας τε πέρι καὶ ἀπαιδευσίας.",
  "",
  "1. Sur la valeur de σπηλαιώδης, voir Adam, ad loc.",
  "514",
].join("\n");

function executantQui(nom: string, corps: string, declare: Partial<Executant> = {}): Executant {
  const script = join(BOITE, `${nom}.mjs`);
  writeFileSync(script, `
import { readFileSync, writeFileSync } from "node:fs";
const travail = JSON.parse(readFileSync(process.argv[2], "utf8"));
const PAGE = ${JSON.stringify(PAGE)};
${corps}
`, "utf8");
  return validerExecutant({ nom, commande: [process.execPath, script], ...declare }, `<${nom}>`);
}

const rendLaPage = `
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "tesseract", version: "5.3.4" },
  pages: travail.pages.map((p, i) => ({ id: p.id, texte: PAGE, confiance: 0.9 - i * 0.2 })),
}));`;

const photo = (n = 1) => Array.from({ length: n }, (_, i) => ({
  id: `p${i + 1}`, nom: `page${i + 1}.png`, contenu: new Uint8Array([0x89, 0x50, i]),
}));

const ateliersRestants = () =>
  readdirSync(ATELIERS).filter((d) => d.startsWith("ibid-ocr-"));

describe("le mouvement tient d'un bout à l'autre", () => {
  test("la page est ENCORE LÀ pendant qu'on choisit le passage", (ctx) => {
    // Le point qui a décidé de la forme : l'océrisation ouvrait et refermait son propre
    // atelier, donc l'image partait avant qu'on ait choisi. On corrige un texte en
    // regardant la page — sans elle, on ne corrige rien, on devine.
    const db = neuve(ctx);
    const exe = executantQui("regarde", rendLaPage);
    let vue: string[] = [];
    geste(db, exe, { langue: "grc", pages: photo(2) }, (_p, atelier) => {
      vue = readdirSync(atelier.chemin);
      return "peu importe";
    }, { racine: ATELIERS });
    assert.ok(vue.includes("page1.png"), `l'atelier ne portait que ${vue.join(", ")}`);
    assert.ok(vue.includes("page2.png"));
    assert.deepEqual(ateliersRestants(), [], "et il est vide APRÈS");
  });

  test("sans écrire, rien n'entre en base", (ctx) => {
    const db = neuve(ctx);
    const exe = executantQui("annonce", rendLaPage);
    const fait = geste(db, exe, { langue: "grc", pages: photo() },
                       (p) => passage(p, lireLignes("3-4")), { racine: ATELIERS });
    assert.equal(fait.saisie, null);
    assert.match(fait.retenu, /^Μετὰ ταῦτα/);
    assert.equal(
      Number((db.prepare("SELECT count(*) AS n FROM text_version").get() as { n: number }).n), 0);
  });

  test("le passage choisi entre marqué, avec son moteur et sa confiance", (ctx) => {
    const db = neuve(ctx);
    const exe = executantQui("ecrit", rendLaPage);
    const fait = geste(db, exe, { langue: "grc", pages: photo() },
                       (p) => passage(p, lireLignes("3-4")), { racine: ATELIERS, ecrire: true });
    const v = fait.saisie!.version;
    assert.equal(parVersion(db, v)!.texte, fait.retenu);
    assert.equal(parVersion(db, v)!.aVerifier, true);
    const l = lecture(db, v)!;
    assert.equal(l.moteur, "tesseract");
    assert.equal(l.versionMoteur, "5.3.4");
    assert.equal(l.langue, "grc", "la langue DEMANDÉE au moteur, et non celle du texte");
    assert.equal(l.confiance, 0.9);
    // Et ce qu'on garde est le passage, pas la page : l'en-tête et la pagination sont
    // restés dehors.
    assert.doesNotMatch(fait.retenu, /RÉPUBLIQUE|514/);
  });

  test("la confiance retenue est la PLUS BASSE des pages, pas leur moyenne", (ctx) => {
    // Une moyenne cacherait la page douteuse derrière trois pages sûres, et c'est
    // exactement celle qu'on veut relire en premier.
    const db = neuve(ctx);
    const exe = executantQui("degressif", rendLaPage);
    const fait = geste(db, exe, { langue: "grc", pages: photo(3) },
                       (p) => p.lignes[2]!, { racine: ATELIERS, ecrire: true });
    assert.equal(lecture(db, fait.saisie!.version)!.confiance, 0.5);
  });

  test("plusieurs pages font un seul texte, numéroté d'un bout à l'autre", (ctx) => {
    const db = neuve(ctx);
    const exe = executantQui("deuxpages", rendLaPage);
    const fait = geste(db, exe, { langue: "grc", pages: photo(2) },
                       () => "", { racine: ATELIERS });
    const lignesParPage = PAGE.split("\n").length;
    assert.equal(fait.proposition.lignes.length, lignesParPage * 2 + 1,
                 "les deux pages, et la ligne vide qui les sépare");
    assert.match(numeroter(fait.proposition), /^ 1 │ PLATON/);
  });
});

describe("renoncer ne laisse rien", () => {
  test("un choix vide n'est pas une citation vide", (ctx) => {
    // On ferme l'éditeur sans rien garder. C'est un renoncement, et il ne doit laisser
    // ni citation vide, ni image.
    const db = neuve(ctx);
    const exe = executantQui("renonce", rendLaPage);
    assert.throws(() => geste(db, exe, { langue: "grc", pages: photo() },
                              () => "   \n  ", { racine: ATELIERS, ecrire: true }),
                  RienAEnregistrer);
    assert.equal(
      Number((db.prepare("SELECT count(*) AS n FROM text_version").get() as { n: number }).n), 0);
    assert.deepEqual(ateliersRestants(), []);
  });

  test("une page que le moteur n'a pas lue ne donne pas de citation", (ctx) => {
    const db = neuve(ctx);
    const exe = executantQui("aveugle", `
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "tesseract", version: "5.3.4" },
  pages: travail.pages.map((p) => ({ id: p.id, echec: "page trop floue" })),
}));`);
    assert.throws(() => geste(db, exe, { langue: "grc", pages: photo() },
                              () => "n'arrivera pas jusqu'ici", { racine: ATELIERS, ecrire: true }),
                  (e: unknown) => e instanceof RienAEnregistrer && /trop floue/.test(String(e)));
    assert.equal(
      Number((db.prepare("SELECT count(*) AS n FROM text_version").get() as { n: number }).n), 0);
    assert.deepEqual(ateliersRestants(), []);
  });

  test("une page illisible parmi d'autres est DITE, et ne bloque pas les autres", (ctx) => {
    // Une page manquante au milieu d'un passage en change le sens : la taire serait pire
    // que de refuser tout.
    const db = neuve(ctx);
    const exe = executantQui("boiteux", `
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "tesseract", version: "5.3.4" },
  pages: travail.pages.map((p, i) => i === 1
    ? ({ id: p.id, echec: "page trop floue" })
    : ({ id: p.id, texte: PAGE })),
}));`);
    const fait = geste(db, exe, { langue: "grc", pages: photo(3) },
                       (p) => p.lignes[2]!, { racine: ATELIERS, ecrire: true });
    assert.deepEqual(fait.proposition.echecs, [{ page: "p2", pourquoi: "page trop floue" }]);
    assert.ok(fait.saisie);
  });

  test("un exécutant en panne ne laisse ni base touchée ni atelier", (ctx) => {
    const db = neuve(ctx);
    const exe = executantQui("panne", "process.exit(3);");
    assert.throws(() => geste(db, exe, { langue: "grc", pages: photo() },
                              () => "x", { racine: ATELIERS, ecrire: true }));
    assert.equal(
      Number((db.prepare("SELECT count(*) AS n FROM text_version").get() as { n: number }).n), 0);
    assert.deepEqual(ateliersRestants(), []);
  });

  test("et le choix qui lève emporte tout avec lui", (ctx) => {
    const db = neuve(ctx);
    const exe = executantQui("leve", rendLaPage);
    assert.throws(() => geste(db, exe, { langue: "grc", pages: photo() },
                              () => { throw new ChoixInvalide("l'éditeur a échoué"); },
                              { racine: ATELIERS, ecrire: true }),
                  ChoixInvalide);
    assert.deepEqual(ateliersRestants(), []);
  });
});

describe("le fichier qu'on désigne n'est jamais touché", () => {
  test("on travaille sur une copie, et l'original reste", (ctx) => {
    const db = neuve(ctx);
    const photoAMoi = join(BOITE, "ma-photo.png");
    writeFileSync(photoAMoi, new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
    const exe = executantQui("designe", rendLaPage);
    geste(db, exe, { langue: "grc", pages: [{ id: "p1", chemin: photoAMoi }] },
          (p) => p.lignes[2]!, { racine: ATELIERS, ecrire: true });
    assert.ok(existsSync(photoAMoi));
    assert.equal(readFileSync(photoAMoi).length, 4);
    assert.deepEqual(ateliersRestants(), []);
  });
});

describe("choisir des lignes", () => {
  const p = (): Proposition => proposition({
    format: 1, moteur: { nom: "m", version: "1" },
    pages: [{ id: "p1", texte: "un\ndeux\ntrois\nquatre\ncinq" }],
  });

  test("elles se lisent comme on les écrit", () => {
    assert.deepEqual(lireLignes("2-4"), [{ de: 2, a: 4 }]);
    assert.deepEqual(lireLignes("2"), [{ de: 2, a: 2 }]);
    assert.deepEqual(lireLignes(" 1-2 , 4 "), [{ de: 1, a: 2 }, { de: 4, a: 4 }]);
  });

  test("et ce qui n'en est pas se refuse, plutôt que de s'interpréter", () => {
    // Une borne de travers enregistre un autre passage que celui qu'on voulait, et ça ne
    // se voit qu'en relisant la citation six mois plus tard.
    for (const faux of ["", "a", "4-", "-4", "4–9", "9-4", "2:5"])
      assert.throws(() => lireLignes(faux), ChoixInvalide, `« ${faux} » accepté à tort`);
  });

  test("le passage est exactement ce qu'on a désigné, et il se joint en prose", () => {
    // Décision du 20 septembre : une page porte les coupures de la COLONNE, pas celles du
    // texte. Depuis que le rendu respecte les sauts, les garder ferait sortir un
    // paragraphe de prose en colonne, dans Word comme à l'écran.
    assert.equal(passage(p(), lireLignes("2-3")), "deux trois");
    assert.equal(passage(p(), lireLignes("2-3"), true), "deux\ntrois", "--vers garde les lignes");
    // Deux intervalles disjoints gardent leur séparation : les joindre ferait passer pour
    // continu ce qui ne l'est pas.
    assert.equal(passage(p(), lireLignes("1,5")), "un\ncinq");
  });

  test("le tiret de fin de ligne reste, et c'est le seul choix qui ne détruit rien", () => {
    // « porte-\nparole » redevient « porte-parole » : juste, et irrattrapable autrement.
    // « Ἀχι-\nλῆος » devient « Ἀχι-λῆος » : faux, mais VISIBLE dans le texte qu'on a sous
    // les yeux au moment de le corriger. Retirer le tiret ferait l'inverse — juste pour la
    // césure, destructeur pour le mot composé, et sans trace.
    assert.equal(joindre(["un porte-", "parole"]), "un porte-parole");
    assert.equal(joindre(["Πηληϊά-", "δεω"]), "Πηληϊά-δεω");
    // Et la recherche ne s'en émeut pas : `plier` retire tous les tirets.
    assert.equal(plier("Πηληϊά-δεω"), plier("Πηληϊάδεω"));
  });

  test("une ligne vide sépare toujours : c'est un blanc de paragraphe", () => {
    assert.equal(joindre(["un", "deux", "", "trois"]), "un deux\n\ntrois");
  });

  test("des lignes hors du texte sont refusées, pas rognées", () => {
    assert.throws(() => passage(p(), lireLignes("4-9")), ChoixInvalide);
    assert.throws(() => passage(p(), lireLignes("0-2")), ChoixInvalide);
  });
});

describe("ce que la passe adverse a trouvé", () => {
  test("des intervalles qui reviennent en arrière sont refusés, pas recollés", () => {
    // « 1-5,3-4 » recopiait deux lignes en silence ; « 5,1 » rendait le passage à
    // l'envers. Deux citations d'allure parfaitement normale, et fausses. Un texte ne se
    // lit pas dans le désordre, et personne n'écrit « 5,1 » en voulant « 1,5 ».
    for (const faux of ["1-5,3-4", "5,1", "2,2", "1-3,3-4"])
      assert.throws(() => lireLignes(faux), ChoixInvalide, `« ${faux} » accepté à tort`);
    assert.deepEqual(lireLignes("1-3,5-7"), [{ de: 1, a: 3 }, { de: 5, a: 7 }]);
  });

  test("une édition qu'on nomme et qui n'existe pas se DIT", (ctx) => {
    // Elle sortait en violation de clé étrangère, trois lignes plus bas, sous une pile
    // d'appels. C'est la même erreur, et l'une des deux s'explique.
    const db = neuve(ctx);
    const exe = executantQui("edition", rendLaPage);
    assert.throws(
      () => geste(db, exe, { langue: "grc", pages: photo(),
                             citation: { edition: "PASNEXISTEPAS" } },
                  (p) => p.lignes[2]!, { racine: ATELIERS, ecrire: true }),
      EditionInconnue);
    assert.deepEqual(ateliersRestants(), []);
  });

  test("l'adresse se lit exactement comme dans `citer`", () => {
    // La règle vivait dans `citer` ; `oceriser`, écrite le même jour, s'en est refait une
    // copie qui ne coupait pas sur la virgule et exigeait un libellé. Deux copies d'une
    // règle divergent, toujours — celle-ci avait divergé avant même d'être poussée.
    const arg = (n: string) => ({ composantes: "514,a", systeme: "stephanus" }[n]);
    const lu = adresseDemandee(arg);
    assert.deepEqual(lu.adresse?.debut, [514, "a"]);
    assert.equal(lu.adresse?.libelle, "514 a", "le libellé se déduit quand on ne le donne pas");
    assert.deepEqual(rangs("1 1"), [1, 1]);
    assert.deepEqual(rangs("1,1"), [1, 1]);
    assert.deepEqual(rangs(undefined), []);
  });

  test("un locator vide n'est pas un locator", () => {
    // `||` et non `??` : une chaîne vide n'est pas `undefined`. `--page ""` posait un
    // locator vide avec son type absent, que la base refusait sur un CHECK.
    assert.equal(adresseDemandee(() => "").locator, undefined);
    assert.equal(adresseDemandee((n) => (n === "page" ? "76" : undefined)).locator, "76");
  });
});

