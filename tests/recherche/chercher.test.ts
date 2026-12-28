import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { ulid } from "../../noyau/modele/id.ts";
import { creer, promouvoir, affecter } from "../../noyau/modele/concepts.ts";
import { creerCollection, citer } from "../../noyau/modele/collections.ts";
import { oeuvreDeTitre, auteurDeNom } from "../../noyau/modele/oeuvres.ts";
import { versionner as ajouterVersion } from "../../noyau/modele/versionner.ts";
import { chercher, conceptsPortes, manques, RechercheVide, AdresseIndicible } from "../../noyau/recherche/chercher.ts";
import { ManqueInconnu, TexteIndicible, normaliser, lire } from "../../noyau/recherche/predicat.ts";
import { nommerEdition, auteurDuLivre } from "../../noyau/modele/editions.ts";
import { rapatrier } from "../../noyau/zotero/cache.ts";
import { auteursCites } from "../../noyau/recherche/auteurs.ts";
import { champsDe } from "../../noyau/recherche/colonnes.ts";
import { plier, REGLE_VERSION } from "../../noyau/typo/regles.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

/** Une seconde version sur un passage existant — une traduction, avec sa clé de repli :
 *  c'est par elle que la recherche passe. */
const versionner = (
  db: ReturnType<typeof ouvrir>, passage: string, texte: string, langue: string,
) => {
  const id = ulid();
  db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin)
              VALUES (?,?,'translation',?,?,'published','manual')`)
    .run(id, passage, langue, texte);
  db.prepare("INSERT INTO text_version_fold (version_id, fold_key, rule_version) VALUES (?,?,?)")
    .run(id, plier(texte), REGLE_VERSION);
  return id;
};

describe("chercher ce que rien ne renseigne", () => {
  const corpus = (db: ReturnType<typeof ouvrir>) => {
    const swann = nommerEdition(db, "Du côté de chez Swann");
    auteurDuLivre(db, swann, [{ nom: "Marcel Proust", tri: "Proust, Marcel" }]);
    const notice = rapatrier(db, "1", "local", { key: "AAAA1111", version: 1, data: {
      key: "AAAA1111", itemType: "book", title: "Figures III",
      creators: [{ creatorType: "author", firstName: "Gérard", lastName: "Genette" }] } });
    return {
      complete: saisir(db, { texte: "longtemps", langue: "fr", edition: swann }),
      zotero: saisir(db, { texte: "le roman du roman", langue: "fr", edition: notice.edition }),
      sansAuteur: saisir(db, { texte: "un proverbe", langue: "fr", edition: nommerEdition(db, "Recueil anonyme") }),
      nue: saisir(db, { texte: "une phrase notée au vol", langue: "fr" }),
    };
  };
  const passages = (r: { trouvailles: Array<{ passage: string }> }) => r.trouvailles.map((t) => t.passage).sort();

  test("« sans auteur » rend les lignes dont la case est vide, notice Zotero comprise", (ctx) => {
    const db = monter(ctx);
    const c = corpus(db);
    const r = chercher(db, { sans: ["auteur"] });
    assert.deepEqual(passages(r), [c.sansAuteur.passage, c.nue.passage].sort());
    const vides = [...champsDe(db, Object.values(c).map((x) => x.version))].filter(([, l]) => !l.auteur).map(([v]) => v);
    assert.deepEqual(r.trouvailles.map((t) => t.version).sort(), vides.sort());
    assert.deepEqual(passages(chercher(db, { sans: ["titre"] })), [c.nue.passage]);
    assert.deepEqual(manques(db), { auteur: 2, titre: 1 });
  });

  test("une traduction dont le livre a un auteur suffit : la citation n'en manque pas", (ctx) => {
    const db = monter(ctx);
    const c = corpus(db);
    const swann = nommerEdition(db, "Du côté de chez Swann");
    const v = versionner(db, c.nue.passage, "a sentence", "en");
    db.prepare("UPDATE text_version SET edition_id = ? WHERE id = ?").run(swann, v);
    assert.deepEqual(manques(db), { auteur: 1, titre: 0 });
  });

  test("« sans tag », et les manques s'exigent ensemble", (ctx) => {
    const db = monter(ctx);
    const c = corpus(db);
    const tag = creer(db, "oral");
    promouvoir(db, tag.id);
    affecter(db, c.nue.passage, tag.id);
    assert.equal(chercher(db, { sans: ["tag"] }).total, 3);
    assert.deepEqual(passages(chercher(db, { sans: ["tag", "auteur"] })), [c.sansAuteur.passage]);
  });

  test("le manque s'enregistre, et un mot inventé est refusé", (ctx) => {
    const db = monter(ctx);
    assert.deepEqual(lire(JSON.stringify(normaliser({ sans: ["tag", "auteur", "tag"] }))), { sans: ["auteur", "tag"] });
    assert.throws(() => chercher(db, { sans: ["page"] }), ManqueInconnu);
  });
});

describe("les auteurs des notices Zotero se parcourent comme les nôtres", () => {
  const notice = (db: ReturnType<typeof ouvrir>, cle: string, title: string, noms: Array<[string, string, string?]>) =>
    rapatrier(db, "1", "local", { key: cle, version: 1, data: { key: cle, itemType: "book", title,
      creators: noms.map(([lastName, firstName, creatorType = "author"]) => ({ creatorType, firstName, lastName })) } });
  const comptes = (db: ReturnType<typeof ouvrir>) => auteursCites(db).map((a) => [a.tri, a.citations]);

  test("la liste les donne, et chaque compte est celui que le clic rend", (ctx) => {
    const db = monter(ctx);
    const figures = notice(db, "AAAA1111", "Figures III", [["Genette", "Gérard"], ["Untel", "Jean", "translator"]]).edition;
    const plateaux = notice(db, "BBBB2222", "Mille plateaux", [["Deleuze", "Gilles"], ["Guattari", "Félix"]]).edition;
    notice(db, "CCCC3333", "Jamais cité", [["Absent", "Paul"]]);
    saisir(db, { texte: "un", langue: "fr", edition: figures });
    saisir(db, { texte: "deux", langue: "fr", edition: figures });
    saisir(db, { texte: "trois", langue: "fr", edition: plateaux });
    assert.deepEqual(comptes(db), [["Deleuze, Gilles", 1], ["Genette, Gérard", 2], ["Guattari, Félix", 1]]);
    for (const a of auteursCites(db)) {
      const r = chercher(db, { auteurs: [a.id] });
      assert.equal(r.total, a.citations, a.nom);
      assert.equal(r.avertissement, null);
    }
    assert.equal(manques(db).auteur, 0);
  });

  test("le même nom chez nous et chez Zotero fait un seul auteur, et une recherche enregistrée le suit", (ctx) => {
    const db = monter(ctx);
    saisir(db, { texte: "un", langue: "fr", edition: notice(db, "AAAA1111", "Figures III", [["Genette", "Gérard"]]).edition });
    const avant = auteursCites(db)[0]!.id;
    const seuils = nommerEdition(db, "Seuils");
    auteurDuLivre(db, seuils, [{ nom: "Gérard Genette", tri: "Genette, Gérard" }]);
    saisir(db, { texte: "deux", langue: "fr", edition: seuils });
    assert.deepEqual(comptes(db), [["Genette, Gérard", 2]]);
    assert.equal(chercher(db, { auteurs: [auteursCites(db)[0]!.id] }).total, 2);
    assert.equal(chercher(db, { auteurs: [avant] }).total, 2);
  });

  test("l'auteur donné chez nous l'emporte sur la notice, comme dans la colonne", (ctx) => {
    const db = monter(ctx);
    const n = notice(db, "AAAA1111", "Platon, œuvres", [["Robin", "Léon"]]);
    auteurDeNom(db, n.work, "Platon");
    saisir(db, { texte: "un", langue: "fr", edition: n.edition });
    assert.deepEqual(comptes(db), [["Platon", 1]]);
  });

  test("un auteur corrigé dans Zotero change ici, et l'ancien s'annonce perdu", (ctx) => {
    const db = monter(ctx);
    saisir(db, { texte: "un", langue: "fr", edition: notice(db, "AAAA1111", "Figures III", [["Genete", "Gérard"]]).edition });
    const ancien = auteursCites(db)[0]!.id;
    notice(db, "AAAA1111", "Figures III", [["Genette", "Gérard"]]);
    assert.deepEqual(comptes(db), [["Genette, Gérard", 1]]);
    const r = chercher(db, { auteurs: [ancien] });
    assert.equal(r.total, 0);
    assert.match(r.avertissement ?? "", /auteur/);
  });
});

describe("chercher, accents exacts", () => {
  // Tranché le 13 décembre : le repli par défaut, la forme exacte au choix. Un helléniste
  // doit pouvoir séparer ce que seuls l'accent et l'esprit distinguent.
  test("ἤ ne rend plus ἥ, et le repli par défaut rend les deux", (ctx) => {
    const db = monter(ctx);
    // La même lettre, deux esprits : la conjonction « ou » et le relatif féminin.
    saisir(db, { texte: "ἤ τι ἄλλο", langue: "grc" });
    saisir(db, { texte: "ἥ τι ἄλλο", langue: "grc" });
    assert.equal(chercher(db, { texte: "ἤ τι" }).total, 2);
    assert.equal(chercher(db, { texte: "ἤ τι", accentsExacts: true }).total, 1);
    assert.equal(chercher(db, { texte: "ἥ τι", accentsExacts: true }).total, 1);
    assert.equal(chercher(db, { texte: "η τι", accentsExacts: true }).total, 0,
      "sans accent, la forme exacte n'en a aucun");
  });

  test("seuls les accents comptent : casse, composition, sigma final et ponctuation restent repliés", (ctx) => {
    const db = monter(ctx);
    // Précomposé dans la base, combinant dans la requête : la promesse de TYP-1 tient
    // aussi en mode exact, sinon l'option ferait taire une correspondance pour une
    // raison qui n'a rien à voir avec l'accent.
    saisir(db, { texte: "Ψυχὴ δέ, φησίν, ἀθάνατος.", langue: "grc" });
    const combinant = "ψυχὴ".normalize("NFD");
    assert.notEqual(combinant, "ψυχὴ");
    assert.equal(chercher(db, { texte: combinant, accentsExacts: true }).total, 1);
    assert.equal(chercher(db, { texte: "ΨΥΧῊ", accentsExacts: true }).total, 1, "la casse");
    assert.equal(chercher(db, { texte: "ψυχὴ δέ φησίν", accentsExacts: true }).total, 1, "la ponctuation");
    assert.equal(chercher(db, { texte: "ψυχή", accentsExacts: true }).total, 0, "l'aigu n'est pas le grave");
  });

  test("le total et la page restent d'accord, et la locution aussi", (ctx) => {
    const db = monter(ctx);
    for (let i = 0; i < 5; i++) saisir(db, { texte: `ἦ μήν ${i}`, langue: "grc" });
    for (let i = 0; i < 4; i++) saisir(db, { texte: `ἢ μήν ${i}`, langue: "grc" });
    const r = chercher(db, { texte: "ἦ μήν", accentsExacts: true }, { page: 3 });
    assert.equal(r.total, 5);
    assert.equal(r.trouvailles.length, 3);
    assert.ok(r.tronquee);
    const suite = chercher(db, { texte: "ἦ μήν", accentsExacts: true }, { page: 3, depuis: 3 });
    assert.equal(suite.trouvailles.length, 2);
    assert.ok(r.trouvailles.concat(suite.trouvailles).every((t) => t.texte.startsWith("ἦ")));
  });

  test("le français aussi : « pêche » n'est plus « péché »", (ctx) => {
    const db = monter(ctx);
    saisir(db, { texte: "la pêche", langue: "fr" });
    saisir(db, { texte: "le péché", langue: "fr" });
    assert.equal(chercher(db, { texte: "peche" }).total, 2);
    assert.equal(chercher(db, { texte: "pêche", accentsExacts: true }).total, 1);
  });
});

describe("chercher", () => {
  test("une requête sans accents remonte les formes accentuées", (ctx) => {
    const db = monter(ctx);
    saisir(db, { texte: "La mimèsis n'est pas une copie", langue: "fr" });
    // C'est la clé de repli qui le permet : sans accents, sans casse, et les mots coupés
    // en fin de ligne recollés. La recherche n'a rien à savoir de tout ça.
    assert.equal(chercher(db, { texte: "mimesis" }).total, 1);
    assert.equal(chercher(db, { texte: "MIMÈSIS" }).total, 1);
    assert.equal(chercher(db, { texte: "mimèsis" }).total, 1);
  });

  test("une expression cherche la locution exacte", (ctx) => {
    const db = monter(ctx);
    saisir(db, { texte: "une imitation qui n'est pas une copie", langue: "fr" });
    saisir(db, { texte: "une copie qui n'est pas une imitation", langue: "fr" });
    // Les deux portent les mêmes mots ; une seule porte la locution.
    assert.equal(chercher(db, { texte: "pas une copie" }).total, 1);
    assert.equal(chercher(db, { texte: "copie" }).total, 2);
  });

  test("le même passage ne sort pas deux fois parce qu'il est bilingue", (ctx) => {
    const db = monter(ctx);
    const { passage } = saisir(db, { texte: "μίμησις est le mot", langue: "grc" });
    versionner(db, passage, "mimèsis est le mot", "fr");
    saisir(db, { texte: "un autre passage sur le mot", langue: "fr" });

    const r = chercher(db, { texte: "le mot" });
    // L'unité de résultat est le PASSAGE. Deux lignes pour une citation fausseraient le
    // compte, donc la phrase « j'ai trente citations sur la mimèsis ».
    assert.equal(r.total, 2);
    assert.deepEqual(r.trouvailles.map((t) => t.passage).sort(), [passage, r.trouvailles[1]!.passage].sort());
    const bilingue = r.trouvailles.find((t) => t.passage === passage)!;
    assert.equal(bilingue.versions, 2, "mais on sait que deux versions répondent");
    assert.equal(bilingue.langue, "grc", "et c'est le texte de base qu'on montre");
  });

  test("une requête restreinte à une langue ignore les autres versions du passage", (ctx) => {
    const db = monter(ctx);
    const { passage } = saisir(db, { texte: "ἦθος ἀνθρώπῳ δαίμων", langue: "grc" });
    versionner(db, passage, "le caractère est le destin de l'homme", "fr");

    // Le piège multilingue, et c'est le cœur du module : les mots cherchés et la langue
    // demandée doivent être portés par UNE MÊME version. Les évaluer séparément —
    // « ce passage a une version française » ET « ce passage a une version qui porte
    // ces mots » — rendrait ce passage, à tort.
    assert.equal(chercher(db, { texte: "δαίμων", langues: ["fr"] }).total, 0);
    assert.equal(chercher(db, { texte: "δαίμων", langues: ["grc"] }).total, 1);
    assert.equal(chercher(db, { texte: "destin", langues: ["fr"] }).total, 1);
    // Et sans contrainte de langue, le passage répond par celle qui porte les mots.
    assert.equal(chercher(db, { texte: "destin" }).trouvailles[0]?.langue, "fr");
  });

  test("une langue se compare sur sa base", (ctx) => {
    const db = monter(ctx);
    saisir(db, { texte: "une citation d'ici", langue: "fr-CA" });
    assert.equal(chercher(db, { langues: ["fr"] }).total, 1);
    assert.equal(chercher(db, { langues: ["FR"] }).total, 1);
    assert.equal(chercher(db, { langues: ["grc"] }).total, 0);
  });

  test("les quatre axes se combinent dans une même requête", (ctx) => {
    const db = monter(ctx);
    const rhetorique = promouvoir(db, creer(db, "rhétorique").id);
    const metaphore = promouvoir(db, creer(db, "métaphore").id, rhetorique.id);
    const chapitre = creerCollection(db, "chapitre II");

    const vise = saisir(db, { texte: "la métaphore file et le style suit", langue: "fr" });
    affecter(db, vise.passage, metaphore.id);
    citer(db, { passage: vise.passage, collection: chapitre.id, claim: "le style est une signature" });

    // Trois leurres : chacun rate par un seul axe.
    const sansTag = saisir(db, { texte: "la métaphore file et le style suit", langue: "fr" });
    citer(db, { passage: sansTag.passage, collection: chapitre.id });
    const sansCollection = saisir(db, { texte: "la métaphore file et le style suit", langue: "fr" });
    affecter(db, sansCollection.passage, metaphore.id);
    const mauvaiseLangue = saisir(db, { texte: "la métaphore file et le style suit", langue: "grc" });
    affecter(db, mauvaiseLangue.passage, metaphore.id);
    citer(db, { passage: mauvaiseLangue.passage, collection: chapitre.id });

    const r = chercher(db, {
      texte: "la métaphore file", concepts: [rhetorique.id],
      collections: [chapitre.id], langues: ["fr"],
    });
    // Entre les axes, ET. Et le concept remonte par héritage : on a demandé
    // « rhétorique », le passage porte « métaphore ».
    assert.equal(r.total, 1);
    assert.equal(r.trouvailles[0]?.passage, vise.passage);

    // À l'intérieur d'un axe, OU : cocher deux cases d'une même liste élargit.
    assert.equal(chercher(db, { concepts: [metaphore.id], langues: ["fr", "grc"] }).total, 3);
    // « Tous » resserre au lieu d'élargir : chaque concept est exigé du même passage.
    const autre = creer(db, "autre tag");
    affecter(db, vise.passage, autre.id);
    assert.equal(chercher(db, { concepts: [autre.id, metaphore.id] }).total, 3);
    assert.equal(chercher(db, { concepts: [autre.id, metaphore.id], conceptsTous: true }).total, 1);
    // Les tags portés par une liste, par héritage, et leur compte est ce que la recherche rend.
    const portes = conceptsPortes(db, { concepts: [autre.id] });
    assert.deepEqual(new Set(portes.map((c) => c.id)), new Set([autre.id, metaphore.id, rhetorique.id]));
    for (const c of conceptsPortes(db, { tout: true }))
      assert.equal(c.passages, chercher(db, { concepts: [c.id] }).total);

    // Et « strict » rend l'autre réponse : ce qui est affecté ici, pas plus bas.
    assert.equal(chercher(db, { concepts: [rhetorique.id], conceptsStricts: true }).total, 0);
  });

  test("l'œuvre et l'auteur sont deux axes du passage, et non un seul", (ctx) => {
    // Ils étaient entrés ensemble et lus ensemble, et ni l'un ni l'autre ne se
    // cherchait. Deux tables, deux questions : « mes citations de Platon » et « mes
    // citations de la République » ne rendent pas la même liste.
    const db = monter(ctx);
    const republique = oeuvreDeTitre(db, "La République", "République, La");
    const lois = oeuvreDeTitre(db, "Les Lois", "Lois, Les");
    const platon = auteurDeNom(db, republique, "Platon");
    auteurDeNom(db, lois, "Platon");
    const iliade = oeuvreDeTitre(db, "Iliade");
    const homere = auteurDeNom(db, iliade, "Homère");

    const caverne = saisir(db, { texte: "Représente-toi", langue: "fr", oeuvre: republique });
    saisir(db, { texte: "le législateur", langue: "fr", oeuvre: lois });
    saisir(db, { texte: "Chante, déesse", langue: "fr", oeuvre: iliade });
    const orphelin = saisir(db, { texte: "sans œuvre connue", langue: "fr" });
    // La traduction de la caverne par Chambry : un TRADUCTEUR n'est pas un auteur, et
    // chercher « Chambry » comme auteur ne doit rien rendre.
    ajouterVersion(db, { passage: caverne.passage, texte: "Chambry le dit", langue: "fr",
                         derivedeDe: caverne.version, traducteur: "Émile Chambry" });
    const chambry = db.prepare("SELECT id FROM person WHERE name = 'Émile Chambry'").get()!.id as string;

    assert.equal(chercher(db, { oeuvres: [republique] }).total, 1);
    assert.equal(chercher(db, { auteurs: [platon] }).total, 2, "les deux œuvres de Platon");
    assert.equal(chercher(db, { auteurs: [homere] }).total, 1);
    assert.equal(chercher(db, { auteurs: [chambry] }).total, 0, "un traducteur n'est pas un auteur");
    // Mais il a SON axe, de version : ce qui répond est sa traduction, pas le grec.
    const trad = chercher(db, { traducteurs: [chambry] });
    assert.equal(trad.total, 1);
    assert.equal(trad.trouvailles[0]!.texte, "Chambry le dit");
    // Et LES DEUX VERSIONS : le texte de base vient avec la traduction qui a répondu.
    assert.deepEqual(trad.trouvailles[0]!.base,
                     { version: caverne.version, texte: "Représente-toi", langue: "fr", marques: [] });
    // Quand la base répond elle-même, rien à ajouter.
    assert.equal(chercher(db, { oeuvres: [republique] }).trouvailles[0]!.base, null);
    assert.equal(chercher(db, { traducteurs: [platon] }).total, 0, "Platon n'a rien traduit");
    // Et il se croise avec l'auteur : la traduction de Chambry, d'une œuvre de Platon.
    assert.equal(chercher(db, { traducteurs: [chambry], auteurs: [platon] }).total, 1);
    assert.equal(chercher(db, { traducteurs: [chambry], auteurs: [homere] }).total, 0);
    // À l'intérieur d'un axe, OU ; entre les axes, ET — comme partout.
    assert.equal(chercher(db, { auteurs: [platon, homere] }).total, 3);
    assert.equal(chercher(db, { auteurs: [platon], oeuvres: [republique] }).total, 1);
    assert.equal(chercher(db, { auteurs: [platon], oeuvres: [iliade] }).total, 0);
    assert.equal(chercher(db, { auteurs: [platon], texte: "législateur" }).total, 1);
    // Et la citation sans œuvre ne répond à aucun des deux : elle n'est pas de Platon
    // parce qu'on ne sait pas de qui elle est.
    assert.ok(!chercher(db, { auteurs: [platon, homere] }).trouvailles
      .some((t) => t.passage === orphelin.passage));
    // Une œuvre qui n'existe pas ne rend rien, et la réponse dit ce qui manque.
    const r = chercher(db, { oeuvres: ["PAS_UNE_OEUVRE"] });
    assert.equal(r.total, 0);
    assert.match(r.avertissement ?? "", /œuvre PAS_UNE_OEUVRE/);
  });

  test("« mes citations du livre VII, dans l'ordre » — l'adresse filtre ET ordonne", (ctx) => {
    // La phrase de l'invariant 6, et elle n'avait aucune porte : la clé de tri existait,
    // rien ne la comparait ni ne rangeait par elle.
    const db = monter(ctx);
    const pose = (texte: string, debut: Array<string | number>, fin?: Array<string | number>) =>
      saisir(db, { texte, langue: "grc",
                   adresse: { systeme: "stephanus", libelle: texte, debut, ...(fin ? { fin } : {}) } }).passage;
    // Entrés dans le désordre, exprès : l'ordre de création n'est pas celui du texte.
    const p517 = pose("Rép. 517a", [517, "a"]);
    const p514 = pose("Rép. 514a", [514, "a"]);
    const p10 = pose("Rép. 10a", [10, "a"]);
    const p600 = pose("Rép. 600b", [600, "b"]);
    // Un intervalle qui chevauche la borne demandée : il est du livre VII aussi.
    const pLong = pose("Rép. 540–560", [540], [560]);
    // Un AUTRE système sur le même livre ne répond pas : on a demandé Stephanus.
    saisir(db, { texte: "ailleurs", langue: "grc",
                 adresse: { systeme: "book-line", libelle: "VII, 514", debut: [7, 514] } });

    // De 514 à 550 : 514a, 517a, et l'intervalle qui commence à 540 — dans l'ordre du texte.
    const r = chercher(db, { adresse: { systeme: "stephanus", debut: [514], fin: [550] } });
    assert.deepEqual(r.trouvailles.map((t) => t.passage), [p514, p517, pLong]);
    assert.equal(r.total, 3);
    // Un point, fermé sur ses subdivisions : « 514 » contient 514a.
    assert.deepEqual(chercher(db, { adresse: { systeme: "stephanus", debut: [514] } })
      .trouvailles.map((t) => t.passage), [p514]);
    // Tout l'ouvrage, dans l'ordre du TEXTE : 10a avant 514a, et non l'ordre du dictionnaire.
    const tout = chercher(db, { adresse: { systeme: "stephanus", debut: [0], fin: [999] } });
    assert.deepEqual(tout.trouvailles.map((t) => t.passage), [p10, p514, p517, pLong, p600]);
    // Combiné avec le texte, comme tout axe.
    assert.equal(chercher(db, { adresse: { systeme: "stephanus", debut: [0], fin: [999] }, texte: "600" }).total, 1);

    // Les refus sont nommés, avant la requête.
    assert.throws(() => chercher(db, { adresse: { systeme: "bekker-inconnu", debut: [1] } }), AdresseIndicible);
    assert.throws(() => chercher(db, { adresse: { systeme: "stephanus" } }), AdresseIndicible);
    assert.throws(() => chercher(db, { adresse: { systeme: "stephanus", debut: ["514-517"] } }), AdresseIndicible);
  });

  test("« ce qu'il me reste à relire » et « ce que ce moteur a lu » sont deux questions", async (ctx) => {
    const db = monter(ctx);
    const { accepter } = await import("../../noyau/modele/ocr.ts");
    const ocr = (texte: string, moteur = "tesseract") =>
      saisir(db, { texte, langue: "grc", ocr: { moteur, versionMoteur: "5", langue: "grc" } });
    const aRelire = ocr("νοεῖν");
    const relue = ocr("εἶναι");
    accepter(db, relue.version);
    const autreMoteur = ocr("λόγος", "kraken");
    saisir(db, { texte: "à la main", langue: "grc" });

    assert.deepEqual(chercher(db, { aVerifier: true }).trouvailles.map((t) => t.passage).sort(),
                     [aRelire.passage, autreMoteur.passage].sort(), "relue et manuelle ne sont plus à vérifier");
    assert.deepEqual(chercher(db, { moteur: "tesseract" }).trouvailles.map((t) => t.passage).sort(),
                     [aRelire.passage, relue.passage].sort(), "le moteur, relu ou non");
    assert.equal(chercher(db, { moteur: "tesseract", aVerifier: true }).total, 1);
    assert.equal(chercher(db, { moteur: "abbyy" }).total, 0);
    assert.ok(chercher(db, { aVerifier: true }).trouvailles.every((t) => t.aVerifier),
              "ce qu'on filtre est ce qu'on voit marqué");
  });

  test("le claim se cherche : la citation par ce qu'elle a servi à établir", (ctx) => {
    const db = monter(ctx);
    const chapitre = creerCollection(db, "chapitre II");
    const mimesis = saisir(db, { texte: "les poètes mentent", langue: "fr" });
    citer(db, { passage: mimesis.passage, collection: chapitre.id, claim: "la Mimèsis comme tromperie" });
    const autre = saisir(db, { texte: "autre chose", langue: "fr" });
    citer(db, { passage: autre.passage, collection: chapitre.id, claim: "la vérité du mythe" });
    saisir(db, { texte: "sans usage", langue: "fr" });

    // Casse indifférente ; la locution cherche la locution ; les accents tels quels.
    assert.deepEqual(chercher(db, { claim: "mimèsis" }).trouvailles.map((t) => t.passage), [mimesis.passage]);
    assert.equal(chercher(db, { claim: "comme tromperie" }).total, 1);
    assert.equal(chercher(db, { claim: "mimesis" }).total, 0, "un claim n'a pas de clé de repli");
    assert.equal(chercher(db, { claim: "la" }).total, 2);
    // Et un joker de LIKE tapé dans le claim est un caractère, pas un joker.
    assert.equal(chercher(db, { claim: "%" }).total, 0);
    assert.equal(chercher(db, { claim: "mimèsis", collections: [chapitre.id], texte: "poètes" }).total, 1);
  });

  test("« mes traductions personnelles » : le rôle et l'autorité, sur le vocabulaire du schéma", async (ctx) => {
    const db = monter(ctx);
    const { RoleInconnue, AutoriteInconnue } = await import("../../noyau/modele/saisie.ts");
    const grec = saisir(db, { texte: "τὸ γὰρ αὐτὸ νοεῖν", langue: "grc" });
    ajouterVersion(db, { passage: grec.passage, texte: "ma traduction", langue: "fr", autorite: "own" });
    ajouterVersion(db, { passage: grec.passage, texte: "celle de Beaufret", langue: "fr", autorite: "published" });
    const perso = saisir(db, { texte: "un inédit à moi", langue: "fr", role: "translation", autorite: "own" });
    saisir(db, { texte: "un original publié", langue: "la", autorite: "published" });

    // Ce qui répond est LA version du rôle : la traduction, pas le grec.
    const miennes = chercher(db, { roles: ["translation"], autorites: ["own"] });
    assert.deepEqual(miennes.trouvailles.map((t) => [t.passage, t.texte]).sort(),
                     [[grec.passage, "ma traduction"], [perso.passage, "un inédit à moi"]].sort());
    assert.equal(chercher(db, { roles: ["translation"] }).total, 2);
    assert.equal(chercher(db, { roles: ["translation"], autorites: ["published"] }).total, 1);
    assert.equal(chercher(db, { roles: ["original"] }).total, 2);
    assert.equal(chercher(db, { autorites: ["own", "published"] }).total, 3, "OU dans l'axe");
    // Un mot inventé est REFUSÉ, nommément — pas une liste vide en silence.
    assert.throws(() => chercher(db, { roles: ["traduction"] }), RoleInconnue);
    assert.throws(() => chercher(db, { autorites: ["mine"] }), AutoriteInconnue);
  });

  test("une cote se cherche par son libellé, et refuse des rangs", (ctx) => {
    const db = monter(ctx);
    const p = saisir(db, { texte: "] ἀνδρὸς [", langue: "grc",
                           adresse: { systeme: "papyrus-inventory", libelle: "P.Oxy. 1234", debut: [] } }).passage;
    assert.deepEqual(chercher(db, { adresse: { systeme: "papyrus-inventory", libelle: "P.Oxy. 1234" } })
      .trouvailles.map((t) => t.passage), [p]);
    assert.equal(chercher(db, { adresse: { systeme: "papyrus-inventory", libelle: "P.Oxy. 9" } }).total, 0);
    assert.throws(() => chercher(db, { adresse: { systeme: "papyrus-inventory", debut: [1234] } }), AdresseIndicible);
    assert.throws(() => chercher(db, { adresse: { systeme: "papyrus-inventory" } }), AdresseIndicible);
  });

  test("l'édition est un axe de version, comme la langue", (ctx) => {
    const db = monter(ctx);
    const belles = ulid(), garnier = ulid();
    const editions: Array<[string, string]> = [[belles, "Les Belles Lettres, 1932"],
                                            [garnier, "Garnier, 1966"]];
    for (const [id, label] of editions)
      db.prepare("INSERT INTO edition (id, label) VALUES (?,?)").run(id, label);
    const a = saisir(db, { texte: "le même passage, une édition", langue: "fr", edition: belles });
    saisir(db, { texte: "le même passage, une autre édition", langue: "fr", edition: garnier });

    assert.equal(chercher(db, { editions: [belles] }).total, 1);
    assert.equal(chercher(db, { editions: [belles, garnier] }).total, 2, "OU dans un même axe");
    assert.equal(chercher(db, { texte: "autre édition", editions: [belles] }).total, 0,
                 "ET entre les axes, et sur la MÊME version");
    const r = chercher(db, { editions: [belles] });
    assert.equal(r.trouvailles[0]?.passage, a.passage);
    assert.equal(r.trouvailles[0]?.source, "Les Belles Lettres, 1932");
  });

  test("un concept qui n'existe plus ne rend rien, et surtout pas tout", (ctx) => {
    const db = monter(ctx);
    saisir(db, { texte: "une citation quelconque", langue: "fr" });
    // Le défaut qu'on redoute ici est l'inverse : un critère qui tombe et laisse passer
    // toute la base sous couleur de résultat filtré.
    assert.equal(chercher(db, { concepts: ["01INEXISTANT"] }).total, 0);
    assert.equal(chercher(db, { collections: ["01INEXISTANT"] }).total, 0);
    assert.equal(chercher(db, { editions: ["01INEXISTANT"] }).total, 0);
    assert.equal(chercher(db, { texte: "citation", concepts: ["01INEXISTANT"] }).total, 0);
  });

  test("une recherche sans aucun critère est refusée", (ctx) => {
    const db = monter(ctx);
    saisir(db, { texte: "une citation quelconque", langue: "fr" });
    // Rendre la base entière sous couleur de résultat, c'est le même mensonge qu'une
    // liste tronquée donnée pour entière.
    assert.throws(() => chercher(db, {}), RechercheVide);
    assert.throws(() => chercher(db, { texte: "   " }), RechercheVide);
  });

  test("un texte qui se replie sur rien est refusé, et n'élargit pas la liste", (ctx) => {
    const db = monter(ctx);
    saisir(db, { texte: "la mimèsis chez Aristote", langue: "fr" });
    saisir(db, { texte: "le style est l'homme même", langue: "fr" });

    // La règle de repli retire les tirets, les marques et les espaces. « — » se replie
    // donc sur rien — et le critère s'évaporait : il restait la langue, et la recherche
    // rendait TOUTES les citations françaises. Plus long que demandé, et plausible :
    // c'est la pire forme de faux résultat.
    assert.throws(() => chercher(db, { texte: "—", langues: ["fr"] }), TexteIndicible);
    assert.throws(() => chercher(db, { texte: "- -" }), TexteIndicible);
    // Et le refus nomme ce qu'il refuse, sinon il est indéchiffrable.
    let e: unknown;
    try { chercher(db, { texte: "—" }); } catch (x) { e = x; }
    assert.match((e as Error).message, /absence de requête/);
    // Le texte qui se replie sur QUELQUE CHOSE passe, évidemment.
    assert.equal(chercher(db, { texte: "mimèsis", langues: ["fr"] }).total, 1);
  });

  test("une borne qui n'est pas un nombre ne descend pas jusqu'à la base", (ctx) => {
    const db = monter(ctx);
    for (let i = 0; i < 3; i++) saisir(db, { texte: `citation ${i}`, langue: "fr" });
    // `Number("abc")` descendait jusqu'à SQLite, qui répondait « datatype mismatch ».
    // Une faute de frappe ne doit pas ressortir en message de moteur de base.
    assert.equal(chercher(db, { texte: "citation" }, { page: Number("abc") }).trouvailles.length, 3);
    assert.equal(chercher(db, { texte: "citation" }, { depuis: Number("abc") }).trouvailles.length, 3);
    assert.equal(chercher(db, { texte: "citation" }, { page: 1.7 }).trouvailles.length, 1);
    assert.equal(chercher(db, { texte: "citation" }, { page: -5 }).trouvailles.length, 1);
  });

  test("le total reste exact quand la page ne montre pas tout", (ctx) => {
    const db = monter(ctx);
    for (let i = 0; i < 7; i++) saisir(db, { texte: `citation numéro ${i}`, langue: "fr" });

    const r = chercher(db, { texte: "citation numéro" }, { page: 3 });
    // L'invariant 7 : ce qui est donné pour une liste l'est intégralement. On borne les
    // lignes, jamais le compte — et on dit qu'on les borne.
    assert.equal(r.total, 7);
    assert.equal(r.trouvailles.length, 3);
    assert.equal(r.tronquee, true);

    const suite = chercher(db, { texte: "citation numéro" }, { page: 3, depuis: 6 });
    assert.equal(suite.total, 7);
    assert.equal(suite.trouvailles.length, 1);
    assert.equal(suite.tronquee, false, "la dernière page ne se dit pas tronquée");
    // Les pages ne se recouvrent pas et ne sautent rien.
    const tous = [0, 3, 6].flatMap((d) =>
      chercher(db, { texte: "citation numéro" }, { page: 3, depuis: d }).trouvailles.map((t) => t.passage));
    assert.equal(new Set(tous).size, 7);
  });

  test("une clé périmée s'annonce, et seulement quand elle est en jeu", (ctx) => {
    const db = monter(ctx);
    const a = saisir(db, { texte: "une citation indexée", langue: "fr" });
    const b = saisir(db, { texte: "une citation dont la clé a vieilli", langue: "fr" });
    const tag = creer(db, "les deux");
    for (const p of [a.passage, b.passage]) affecter(db, p, tag.id);
    db.prepare("UPDATE text_version_fold SET rule_version = 0 WHERE version_id = ?").run(b.version);

    const parTexte = chercher(db, { texte: "une citation" });
    assert.equal(parTexte.total, 1, "la clé périmée ne répond pas, et c'est voulu");
    assert.match(parTexte.avertissement ?? "", /indexer/,
                 "donc la liste est incomplète, et elle le dit");

    // Une recherche par concept ne passe pas par l'index de repli : l'avertir ferait du
    // bruit, et un avertissement qu'on apprend à ignorer ne protège plus de rien.
    const parTag = chercher(db, { concepts: [tag.id] });
    assert.equal(parTag.total, 2);
    assert.equal(parTag.avertissement, null);
  });

  test("dix mille citations répondent en moins de cent millisecondes", (ctx) => {
    const db = monter(ctx);
    // Écrites au plus court : ce qui se mesure ici est la recherche, pas la saisie.
    const p = db.prepare("INSERT INTO passage (id) VALUES (?)");
    const v = db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin, is_base)
                          VALUES (?,?,'original','fr',?,'published','manual',1)`);
    const f = db.prepare("INSERT INTO text_version_fold (version_id, fold_key, rule_version) VALUES (?,?,?)");
    const MOTS = ("la mimèsis chez Aristote désigne une imitation qui n'est pas une copie mais " +
      "une reconfiguration du vraisemblable et du nécessaire tandis que la catharsis demeure " +
      "l'objet d'un débat interminable entre philologues").split(" ");
    db.exec("BEGIN");
    for (let i = 0; i < 10000; i++) {
      const t = Array.from({ length: 45 }, (_, k) => MOTS[(i * 7 + k * 13) % MOTS.length]).join(" ") +
        (i === 4242 ? " une aiguille dans la botte de foin" : "");
      const pid = ulid(), vid = ulid();
      p.run(pid); v.run(vid, pid, t); f.run(vid, plier(t), REGLE_VERSION);
    }
    db.exec("COMMIT");

    chercher(db, { texte: "aiguille dans la botte" });   // le premier tir chauffe
    // Le plus court de cinq tirs : sur une machine partagée, un tir seul mesure aussi ce que
    // les autres essais lui prennent. Une recherche devenue lente l'est aux cinq.
    let ms = Infinity;
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      const r = chercher(db, { texte: "aiguille dans la botte" });
      ms = Math.min(ms, performance.now() - t0);
      assert.equal(r.total, 1);
    }
    // Le seuil du cadrage : au-delà, une recherche cesse d'être un geste et devient une
    // attente. La mesure du 19 septembre donnait 4 ms sur disque ; la marge est là pour
    // une machine chargée, pas pour couvrir une régression d'un ordre de grandeur.
    assert.ok(ms < 100, `${ms.toFixed(1)} ms — le seuil du cadrage est 100 ms`);
  });
});
