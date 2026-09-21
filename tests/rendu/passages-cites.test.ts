// REN-2 — l'index des passages cités.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { oeuvreDeTitre, auteurDeNom } from "../../noyau/modele/oeuvres.ts";
import {
  creerCollection, citer, supprimerCollection, Introuvable,
} from "../../noyau/modele/collections.ts";
import {
  passagesCites, rendreIndex, indexDuDocument, signetDeCitation, niveauxDemandes,
  NiveauInconnu, type Cite,
} from "../../noyau/rendu/passages-cites.ts";
import { creer, affecter, promouvoir } from "../../noyau/modele/concepts.ts";

/** Une base avec une œuvre, et de quoi lui accrocher des passages. */
const base = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const oeuvreDe = (db: ReturnType<typeof ouvrir>, titre: string, tri: string) => {
  const id = titre.replace(/\W/g, "");
  db.prepare("INSERT INTO work (id, title, sort_title) VALUES (?,?,?)").run(id, titre, tri);
  return id;
};

/** Un passage avec son locus, par le chemin de saisie normal. */
const passage = (db: ReturnType<typeof ouvrir>, o: {
  texte: string; oeuvre?: string; systeme?: string; libelle?: string;
  debut?: Array<string | number>;
}) => saisir(db, {
  texte: o.texte, langue: "grc",
  ...(o.oeuvre ? { oeuvre: o.oeuvre } : {}),
  ...(o.libelle
    ? { adresse: { systeme: o.systeme ?? "book-line", libelle: o.libelle, debut: o.debut ?? [1, 1] } }
    : {}),
}).passage;

describe("l'index des passages cités", () => {
  test("il est dans l'ordre du TEXTE, et groupé par œuvre", (ctx) => {
    const db = base(ctx);
    const iliade = oeuvreDe(db, "Iliade", "Iliade");
    const odyssee = oeuvreDe(db, "Odyssée", "Odyssee");
    // Saisis dans le DÉSORDRE : c'est la clé de tri du locus qui doit décider, pas
    // l'ordre de saisie ni celui des usages. C'est l'invariant 6, dont la justification
    // écrite est « mes citations du livre VII dans l'ordre ».
    const p3 = passage(db, { texte: "ἄνδρα μοι ἔννεπε", oeuvre: odyssee, libelle: "Od. I, 1", debut: [1, 1] });
    const p2 = passage(db, { texte: "μῆνιν ἄειδε", oeuvre: iliade, libelle: "Il. XXIV, 1", debut: [24, 1] });
    const p1 = passage(db, { texte: "οὐλομένην", oeuvre: iliade, libelle: "Il. I, 2", debut: [1, 2] });

    const ch = creerCollection(db, "Chapitre I");
    for (const p of [p3, p1, p2, p1]) citer(db, { collection: ch.id, passage: p });

    const index = passagesCites(db, ch.id);
    assert.deepEqual(index.map((e) => e.libelle),
                     ["Il. I, 2", "Il. XXIV, 1", "Od. I, 1"]);
    assert.deepEqual(index.map((e) => e.chemin.map((x) => x.libelle)),
                     [["Iliade"], ["Iliade"], ["Odyssée"]]);
    // Le passage cité deux fois porte ses deux occurrences, et leurs rangs.
    assert.deepEqual(index[0]!.occurrences.map((o) => o.rang), [2, 4]);
    assert.equal(index[1]!.occurrences.length, 1);
  });

  test("ce qui n'a pas de clé de tri ne se glisse pas dans la liste ordonnée", (ctx) => {
    // L'invariant 7 appliqué à un index : ce qui n'est pas ordonnable ne se mêle pas à
    // ce qui l'est. Un papyrus coté « P.Oxy. 1234 » ne se place pas dans l'ordre d'un
    // texte, et un passage sans locus non plus.
    const db = base(ctx);
    const oeuvre = oeuvreDe(db, "Fragments", "Fragments");
    const ordonne = passage(db, { texte: "avec locus", oeuvre, libelle: "fr. 12", debut: [12] });
    const sans = passage(db, { texte: "sans locus du tout", oeuvre });

    const ch = creerCollection(db, "Chapitre II");
    citer(db, { collection: ch.id, passage: sans });
    citer(db, { collection: ch.id, passage: ordonne });

    const index = passagesCites(db, ch.id);
    // Le sans-clé vient APRÈS, quoi qu'il en soit de l'ordre des usages.
    assert.deepEqual(index.map((e) => e.tri === null), [false, true]);
    assert.equal(index[1]!.libelle, null);
    assert.match(index[1]!.apercu, /^sans locus/);

    const rendu = rendreIndex(index, "« Chapitre II »");
    assert.match(rendu, /Hors de l'ordre du texte/);
    // Et il se reconnaît à son texte, puisqu'aucun locus ne le nomme.
    assert.match(rendu, /\(sans locus\) sans locus du tout/);
  });

  test("une collection qui ne cite rien le dit", (ctx) => {
    const db = base(ctx);
    const ch = creerCollection(db, "Vide");
    assert.deepEqual(passagesCites(db, ch.id), []);
    assert.match(rendreIndex([], "« Vide »"), /Rien n'est cité ici/);
    // Sans nommer une collection : le même rendu sert aux usages détachés, qui n'ont
    // plus de collection à nommer.
    assert.match(rendreIndex([], "les usages détachés"), /les usages détachés/);
  });

  test("le rendu dit que ses nombres ne sont pas des pages", (ctx) => {
    // Un renvoi de page faux est pire qu'un renvoi absent : personne ne le vérifie.
    const db = base(ctx);
    const ch = creerCollection(db, "Chapitre III");
    const p = passage(db, { texte: "un texte", libelle: "X, 1", debut: [10, 1] });
    citer(db, { collection: ch.id, passage: p });
    assert.match(rendreIndex(passagesCites(db, ch.id), "« Chapitre III »"),
                 /NON des pages/);
  });
});

describe("l'index du document : notre ordre, ses pages", () => {
  const cite = (o: Partial<Cite> & { passage: string; signet: string }): Cite => ({
    libelle: null, tri: null, chemins: [], apercu: "", ...o,
  });

  test("l'ordre est le nôtre, et Word ne pourrait pas le donner", () => {
    // Mesuré contre l'index que Word assemble : il trie alphabétiquement sur ce qui
    // s'affiche, donc « Rép. 10a » et « Rép. 514a » AVANT « Rép. 9a ». C'est exactement
    // la faute que l'invariant 6 existe pour empêcher.
    const pages = indexDuDocument([
      cite({ passage: "p2", signet: "s2", libelle: "Rép. 10a", tri: "00000010.a",
             chemins: [[{ axe: "oeuvre", libelle: "La République", tri: "Republique" }]] }),
      cite({ passage: "p1", signet: "s1", libelle: "Rép. 9a", tri: "00000009.a",
             chemins: [[{ axe: "oeuvre", libelle: "La République", tri: "Republique" }]] }),
      cite({ passage: "p3", signet: "s3", libelle: "Rép. 514a", tri: "00000514.a",
             chemins: [[{ axe: "oeuvre", libelle: "La République", tri: "Republique" }]] }),
    ]);
    const entrees = pages.map((p) => p.html).filter((h) => h.startsWith("Rép"));
    assert.deepEqual(entrees, ["Rép. 9a", "Rép. 10a", "Rép. 514a"]);
  });

  test("les œuvres suivent leur titre de TRI, pas leur titre", () => {
    // L'usage français ignore l'article initial : « La République » se range sous R.
    const pages = indexDuDocument([
      cite({ passage: "a", signet: "s1", libelle: "Rép. 1a", tri: "1",
             chemins: [[{ axe: "oeuvre", libelle: "La République", tri: "Republique" }]] }),
      cite({ passage: "b", signet: "s2", libelle: "Ps 1, 1", tri: "1",
             chemins: [[{ axe: "oeuvre", libelle: "Psaumes", tri: "Psaumes" }]] }),
    ]);
    const oeuvres = pages.map((p) => p.html).filter((h) => h.startsWith("<i>"));
    assert.deepEqual(oeuvres, ["<i>Psaumes</i>", "<i>La République</i>"]);
  });

  test("un passage cité trois fois porte ses trois renvois", () => {
    const pages = indexDuDocument([1, 2, 3].map((n) =>
      cite({ passage: "p", signet: signetDeCitation(n), libelle: "Rép. 514a",
             tri: "00000514.a", chemins: [[{ axe: "oeuvre", libelle: "La République", tri: "Republique" }]] })));
    const entree = pages.find((p) => p.html === "Rép. 514a");
    assert.deepEqual(entree!.renvois, ["ibid_cit_0001", "ibid_cit_0002", "ibid_cit_0003"]);
  });

  test("ce qui n'a pas de clé de tri est rendu à part", (ctx) => {
    void ctx;
    const pages = indexDuDocument([
      cite({ passage: "p1", signet: "s1", libelle: null, tri: null, apercu: "un texte nu" }),
      cite({ passage: "p2", signet: "s2", libelle: "Rép. 1a", tri: "1",
             chemins: [[{ axe: "oeuvre", libelle: "La République", tri: "Republique" }]] }),
    ]);
    const suite = pages.map((p) => p.html);
    assert.ok(suite.indexOf("Rép. 1a") < suite.findIndex((h) => h.includes("Hors de")));
    assert.ok(suite.some((h) => h.includes("(sans locus) un texte nu")));
  });

  test("dans le document aussi, les paliers s'empilent — et Word a un style par niveau", () => {
    const palier = (axe: "auteur" | "oeuvre" | "concept", libelle: string) =>
      ({ axe, libelle, tri: libelle });
    const pages = indexDuDocument([
      cite({ passage: "p1", signet: "s1", libelle: "Rép. 514a", tri: "00000514.a",
             chemins: [[palier("concept", "Mythe de la caverne"), palier("auteur", "Platon"),
                        palier("oeuvre", "La République")]] }),
      cite({ passage: "p2", signet: "s2", libelle: "Tim. 24e", tri: "00000024.e",
             chemins: [[palier("concept", "Mythe de l’Atlantide"), palier("auteur", "Platon"),
                        palier("oeuvre", "Timée")]] }),
      cite({ passage: "p3", signet: "s3", libelle: "Crit. 113c", tri: "00000113.c",
             chemins: [[palier("concept", "Mythe de l’Atlantide"), palier("auteur", "Platon"),
                        palier("oeuvre", "Critias")]] }),
    ]);

    // Un style par profondeur, et le feuillet un cran sous son dernier palier.
    assert.deepEqual(pages.slice(1).map((p) => [p.style, p.html]), [
      ["Index1", "Mythe de l’Atlantide"],
      ["Index2", "Platon"],
      ["Index3", "<i>Critias</i>"],
      ["Index4", "Crit. 113c"],
      ["Index3", "<i>Timée</i>"],
      ["Index4", "Tim. 24e"],
      ["Index1", "Mythe de la caverne"],
      ["Index2", "Platon"],
      ["Index3", "<i>La République</i>"],
      ["Index4", "Rép. 514a"],
    ]);
    // « Platon » ne se réécrit pas entre le Critias et le Timée ; il se réécrit sous
    // l'autre thème, parce qu'un palier plus haut a changé.
    assert.equal(pages.filter((p) => p.html === "Platon").length, 2);
    // L'italique est sur l'ŒUVRE seule : elle dit « titre d'ouvrage », pas « palier ».
    assert.ok(!pages.some((p) => p.html === "<i>Platon</i>"));
  });

  test("les paliers se rangent par COLLATION, et non par code de caractère", () => {
    // Un nom d'auteur, un titre, un thème sont de la langue : `<` place « Épicure »
    // après « Zénon ». `concept.sort_label` l'écrit dans son propre commentaire —
    // « ordonner en SQL placerait Étude après Zèbre » — et comparer par `<` ici faisait
    // exactement la même faute un étage plus haut.
    //
    // La preuve la plus nette n'est pas l'accent, c'est l'APOSTROPHE : par `<`, l'ordre
    // dépendait de la touche qu'on avait frappée. « Mythe de l'Atlantide » avec
    // l'apostrophe droite passait AVANT « Mythe de la caverne », et avec l'apostrophe
    // courbe APRÈS. Deux index différents pour le même corpus, selon le clavier.
    const theme = (libelle: string) => ({ axe: "concept" as const, libelle, tri: libelle });
    const rendu = (apostrophe: string) => indexDuDocument([
      cite({ passage: "p1", signet: "s1", libelle: "Tim. 24e", tri: "00000024.e",
             chemins: [[theme(`Mythe de l${apostrophe}Atlantide`)]] }),
      cite({ passage: "p2", signet: "s2", libelle: "Rép. 514a", tri: "00000514.a",
             chemins: [[theme("Mythe de la caverne")]] }),
    ]).filter((p) => p.style === "Index1").map((p) => p.html);

    for (const apostrophe of ["\u2019", "'"])
      assert.deepEqual(rendu(apostrophe),
                       [`Mythe de l${apostrophe}Atlantide`, "Mythe de la caverne"],
                       `l'ordre a changé avec l'apostrophe ${JSON.stringify(apostrophe)}`);

    // Et l'accent, tant qu'on y est.
    const auteurs = indexDuDocument(["Zénon", "Épicure"].map((nom, i) =>
      cite({ passage: `p${i}`, signet: `s${i}`, libelle: `L. ${i}`, tri: `0000000${i}`,
             chemins: [[{ axe: "auteur" as const, libelle: nom, tri: nom }]] })))
      .filter((p) => p.style === "Index1").map((p) => p.html);
    assert.deepEqual(auteurs, ["Épicure", "Zénon"]);
  });

  test("un passage sous deux thèmes porte ses renvois SOUS LES DEUX", () => {
    const theme = (libelle: string) => ({ axe: "concept" as const, libelle, tri: libelle });
    const pages = indexDuDocument([1, 2].map((n) =>
      cite({ passage: "p", signet: signetDeCitation(n), libelle: "Rép. 514a",
             tri: "00000514.a",
             chemins: [[theme("Critique de la mimèsis")], [theme("Mythe de la caverne")]] })));
    const feuillets = pages.filter((p) => p.html === "Rép. 514a");
    assert.equal(feuillets.length, 2, "une entrée par thème");
    // Et chacune porte les DEUX occurrences : l'entrée se dédouble, pas les renvois.
    for (const f of feuillets)
      assert.deepEqual(f.renvois, ["ibid_cit_0001", "ibid_cit_0002"]);
  });

  test("l'index nomme les styles d'index de Word, plutôt que de se mettre en forme", () => {
    // Nommer plutôt que dicter : collé dans une thèse qui définit son « Index 1 », le
    // paragraphe prend celui de la thèse. Le gras et le retrait posés à la main le lui
    // refusaient — c'est l'essai du 21 septembre qui a posé la question, en montrant que
    // le champ `INDEX` de Word appliquait ces styles-là.
    const pages = indexDuDocument([
      cite({ passage: "p", signet: "s1", libelle: "Rép. 514a", tri: "00000514.a",
             chemins: [[{ axe: "oeuvre", libelle: "La République", tri: "Republique" }]] }),
    ]);
    assert.deepEqual(pages.map((p) => p.style), ["IndexHeading", "Index1", "Index2"]);
    // Rien de posé à la main par-dessus : un retrait direct reprendrait au document
    // d'accueil ce que le style vient de lui laisser.
    assert.ok(pages.every((p) => !p.retrait));
    assert.ok(!pages.some((p) => p.html.includes("<b>")));
    // L'italique de l'œuvre RESTE : elle dit « titre d'ouvrage », pas « titre d'index ».
    assert.match(pages[1]!.html, /^<i>/);
    // Et l'annexe commence sur une page — une seule fois, au titre.
    assert.deepEqual(pages.map((p) => p.sautDePage === true), [true, false, false]);
  });

  test("une collection supprimée laisse ses usages, et ils restent lisibles", (ctx) => {
    // L'invariant 5 appliqué entre nos propres tables : ce qui contient ne détruit pas
    // ce qu'il contenait. La migration 009 le dit — « un claim est du travail de
    // chercheur ; il survit au chapitre qui l'a fait naître ».
    //
    // Mais une survie qu'aucune commande ne sait montrer est une survie nominale : le
    // raisonnement est dans la base et personne ne peut plus le lire. C'est la seconde
    // moitié de la règle, et elle manquait.
    const db = base(ctx);
    const oeuvre = oeuvreDe(db, "La République", "Republique");
    const p = passage(db, { texte: "Représente-toi maintenant", oeuvre,
                            systeme: "stephanus", libelle: "Rép. 514a", debut: [514] });
    const chapitre = creerCollection(db, "chapitre II");
    citer(db, { passage: p, collection: chapitre.id, claim: "ce que la caverne établit" });
    citer(db, { passage: p, collection: chapitre.id, claim: "et une seconde fois" });
    assert.equal(passagesCites(db, chapitre.id)[0]!.occurrences.length, 2);

    assert.equal(supprimerCollection(db, chapitre.id), 2, "deux usages détachés");
    // L'index de la collection n'est pas vide : il n'existe plus. Une liste vide donnée
    // pour entière est ce que l'invariant 7 interdit.
    assert.throws(() => passagesCites(db, chapitre.id), Introuvable);
    // Et les usages sont là, avec leurs claims, sous la porte des détachés.
    const detaches = passagesCites(db, null);
    assert.equal(detaches.length, 1);
    assert.deepEqual(detaches[0]!.occurrences.map((o) => o.claim),
                     ["ce que la caverne établit", "et une seconde fois"]);
  });

  test("les paliers s'empilent, et s'inversent sur les mêmes données", (ctx) => {
    // La demande : « niveau 1 auteur, niveau 2 œuvre, niveau 3 thème », ou l'inverse —
    // « Mythe de l'Atlantide », puis Platon, puis le Timée et le Critias. Le même
    // corpus, deux livres : l'un disperse ce que l'autre rassemble.
    //
    // Aucune migration : les trois axes existent depuis la première migration, et
    // chacun porte déjà sa forme à trier.
    const db = base(ctx);
    const rep = oeuvreDeTitre(db, "La République", "République, La");
    const tim = oeuvreDeTitre(db, "Timée");
    auteurDeNom(db, rep, "Platon");
    auteurDeNom(db, tim, "Platon");
    const caverne = passage(db, { texte: "une demeure souterraine", oeuvre: rep,
                                  systeme: "stephanus", libelle: "Rép. 514a", debut: [514] });
    const ile = passage(db, { texte: "les colonnes d’Héraclès", oeuvre: tim,
                              systeme: "stephanus", libelle: "Tim. 24e", debut: [24] });
    const atlantide = creer(db, "Mythe de l’Atlantide", { nature: "free" });
    const mimesis = creer(db, "Critique de la mimèsis", { nature: "free" });
    affecter(db, ile, atlantide.id);
    affecter(db, caverne, mimesis.id);

    const ch = creerCollection(db, "Chapitre III");
    citer(db, { collection: ch.id, passage: caverne });
    citer(db, { collection: ch.id, passage: ile });

    // Auteur › œuvre › thème. « La République » se range sous R, par sa forme à trier,
    // donc elle passe APRÈS le Timée ? Non : « République, La » vient avant « Timée ».
    const classique = passagesCites(db, ch.id, ["auteur", "oeuvre", "concept"]);
    assert.deepEqual(classique.map((e) => [...e.chemin.map((x) => x.libelle), e.libelle]), [
      ["Platon", "La République", "Critique de la mimèsis", "Rép. 514a"],
      ["Platon", "Timée", "Mythe de l’Atlantide", "Tim. 24e"],
    ]);

    // Et l'inverse, sur les mêmes lignes : thème › auteur › œuvre.
    const motifs = passagesCites(db, ch.id, ["concept", "auteur", "oeuvre"]);
    assert.deepEqual(motifs.map((e) => [...e.chemin.map((x) => x.libelle), e.libelle]), [
      ["Critique de la mimèsis", "Platon", "La République", "Rép. 514a"],
      ["Mythe de l’Atlantide", "Platon", "Timée", "Tim. 24e"],
    ]);

    // Le FEUILLET reste le passage, nommé par son locus, dans les deux formes : un
    // index dont la feuille serait un thème ne dirait plus OÙ.
    for (const forme of [classique, motifs])
      assert.deepEqual(forme.map((e) => e.libelle), ["Rép. 514a", "Tim. 24e"]);
  });

  test("le thésaurus déplie ses étages en autant de paliers", (ctx) => {
    // Un palier venu de la HIÉRARCHIE, et non du thème seul : « Mythes platoniciens ›
    // Mythe de l'Atlantide » est un chemin, pas une étiquette. `concept.parent_id` le
    // portait déjà ; l'index ne lisait que le thème affecté.
    const db = base(ctx);
    const tim = oeuvreDeTitre(db, "Timée");
    const p = passage(db, { texte: "les colonnes d’Héraclès", oeuvre: tim,
                            systeme: "stephanus", libelle: "Tim. 24e", debut: [24] });
    // TROIS étages, et pas deux : avec un seul ancêtre, la chaîne est de longueur un et
    // le sens de lecture ne se voit pas. Le premier essai écrit ici avait ce défaut —
    // retirer le renversement ne le faisait pas tomber.
    const racine = creer(db, "Mythes grecs", { nature: "thesaurus" });
    const milieu = creer(db, "Mythes platoniciens", { nature: "free" });
    promouvoir(db, milieu.id, racine.id);
    const feuille = creer(db, "Mythe de l’Atlantide", { nature: "free" });
    promouvoir(db, feuille.id, milieu.id);
    affecter(db, p, feuille.id);

    const ch = creerCollection(db, "Chapitre III");
    citer(db, { collection: ch.id, passage: p });

    // `concept` : le thème seul, comme avant.
    assert.deepEqual(
      passagesCites(db, ch.id, ["concept"])[0]!.chemin.map((x) => x.libelle),
      ["Mythe de l’Atlantide"]);
    // `thesaurus` : la chaîne, DE LA RACINE À LA FEUILLE. L'inverse donnerait un arbre
    // retourné, et `ancetres` rend du parent immédiat à la racine.
    assert.deepEqual(
      passagesCites(db, ch.id, ["thesaurus"])[0]!.chemin.map((x) => x.libelle),
      ["Mythes grecs", "Mythes platoniciens", "Mythe de l’Atlantide"]);
    // Et il s'empile avec les autres axes : un axe qui rend DEUX paliers ne doit pas
    // s'imbriquer dans le produit, sinon un palier porterait un tableau pour libellé.
    assert.deepEqual(
      passagesCites(db, ch.id, ["thesaurus", "oeuvre"])[0]!.chemin.map((x) => x.libelle),
      ["Mythes grecs", "Mythes platoniciens", "Mythe de l’Atlantide", "Timée"]);
  });

  test("un tag libre rend un seul palier : le thésaurus ne rend jamais moins", (ctx) => {
    // `thesaurus` est un `concept` qui déplie ce qu'il a AU-DESSUS de lui. Sans parent,
    // les deux axes donnent la même chose — sinon un corpus à moitié rangé sortirait
    // deux index de profondeurs incohérentes selon le tag.
    const db = base(ctx);
    const p = passage(db, { texte: "une demeure souterraine", systeme: "stephanus",
                            libelle: "Rép. 514a", debut: [514] });
    affecter(db, p, creer(db, "Mimèsis", { nature: "free" }).id);
    const ch = creerCollection(db, "Chapitre III");
    citer(db, { collection: ch.id, passage: p });
    for (const axe of ["concept", "thesaurus"] as const)
      assert.deepEqual(passagesCites(db, ch.id, [axe])[0]!.chemin.map((x) => x.libelle),
                       ["Mimèsis"]);
  });

  test("un passage à deux thèmes paraît sous les deux, et le total ne le compte qu'une fois", (ctx) => {
    const db = base(ctx);
    const rep = oeuvreDeTitre(db, "La République", "République, La");
    const p = passage(db, { texte: "une demeure souterraine", oeuvre: rep,
                            systeme: "stephanus", libelle: "Rép. 514a", debut: [514] });
    for (const nom of ["Mythe de la caverne", "Critique de la mimèsis"])
      affecter(db, p, creer(db, nom, { nature: "free" }).id);
    const ch = creerCollection(db, "Chapitre III");
    citer(db, { collection: ch.id, passage: p });

    // Deux entrées pour un passage : juste pour un index — on cherche par l'un OU par
    // l'autre —, mais l'index n'est donc pas une partition.
    const index = passagesCites(db, ch.id, ["concept"]);
    assert.equal(index.length, 2);
    assert.deepEqual(new Set(index.map((e) => e.passage)), new Set([p]));

    // Et le compte dit la vérité : UN passage, UNE occurrence, et le fait qu'une
    // entrée reparaît. Compter les entrées aurait annoncé deux passages.
    const rendu = rendreIndex(index, "« Chapitre III »");
    assert.match(rendu, /1 passage\(s\), 1 occurrence\(s\)/);
    assert.match(rendu, /1 entrée\(s\) reparaissent/);
  });

  test("un palier vide se DIT, au lieu de faire disparaître l'entrée", (ctx) => {
    // Un fragment adespote n'a pas d'auteur, et c'est un cas normal — la migration 001
    // le dit pour l'œuvre sans édition. Ranger sous rien le ferait disparaître de
    // l'index ; un « (sans) » qui trierait en tête le ferait passer pour premier.
    const db = base(ctx);
    const p = passage(db, { texte: "] ἀνδρὸς [", systeme: "diels-kranz",
                            libelle: "DK 22 B 12", debut: [22, "B", 12] });
    const ch = creerCollection(db, "Chapitre III");
    citer(db, { collection: ch.id, passage: p });

    const index = passagesCites(db, ch.id, ["auteur", "concept"]);
    assert.equal(index.length, 1);
    assert.deepEqual(index[0]!.chemin.map((x) => x.tri), [null, null], "les vides ne trient pas");
    const rendu = rendreIndex(index, "« Chapitre III »");
    assert.match(rendu, /\(sans auteur\)/);
    assert.match(rendu, /\(sans thème\)/);
    assert.match(rendu, /DK 22 B 12/);
  });

  test("un niveau qui n'existe pas est refusé, et nomme ceux qui existent", () => {
    assert.deepEqual(niveauxDemandes(undefined), ["oeuvre"]);
    assert.deepEqual(niveauxDemandes("concept, auteur"), ["concept", "auteur"]);
    // Deux fois le même axe ferait un palier qui se répète à l'identique.
    assert.deepEqual(niveauxDemandes("oeuvre,oeuvre"), ["oeuvre"]);
    assert.throws(() => niveauxDemandes("editeur"), (e: unknown) => {
      assert.ok(e instanceof NiveauInconnu);
      assert.match((e as Error).message, /auteur, oeuvre, concept/);
      return true;
    });
  });

  test("aucune citation, aucun index", () => {
    assert.deepEqual(indexDuDocument([]), []);
  });

  test("le nom d'un signet est dérivé du rang, donc stable", () => {
    assert.equal(signetDeCitation(1), "ibid_cit_0001");
    assert.equal(signetDeCitation(42), "ibid_cit_0042");
  });
});
