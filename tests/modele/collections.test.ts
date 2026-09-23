import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir, retrouver } from "../../noyau/modele/saisie.ts";
import { parCollection } from "../../noyau/modele/travail.ts";
import { ulid } from "../../noyau/modele/id.ts";
import { creer, affecter, passages } from "../../noyau/modele/concepts.ts";
import {
  creerCollection, collections, collection, parLibelle, supprimerCollection,
  citer, usage, usagesDe, contenu, passagesDe, versionsEnLangue, retirerUsage,
  Introuvable, DejaPris, HorsDuPassage,
} from "../../noyau/modele/collections.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

/** Pose une seconde version sur un passage existant : une traduction, pour vérifier
 *  qu'un usage rend plusieurs versions du MÊME passage et refuse celles des autres. */
const versionner = (
  db: ReturnType<typeof ouvrir>,
  passage: string,
  texte: string,
  langue: string,
) => {
  const id = ulid();
  db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin)
              VALUES (?,?,'translation',?,?,'published','manual')`)
    .run(id, passage, langue, texte);
  return id;
};

describe("les collections", () => {
  test("une citation appartient à plusieurs collections sans être dupliquée", (ctx) => {
    const db = monter(ctx);
    const { passage } = saisir(db, { texte: "le style est l'homme même", langue: "fr" });
    const chapitre = creerCollection(db, "chapitre II");
    const seminaire = creerCollection(db, "séminaire du jeudi");

    citer(db, { passage, collection: chapitre.id, claim: "le style est une signature" });
    citer(db, { passage, collection: seminaire.id, claim: "Buffon lu contre Barthes" });

    // Les deux collections tiennent la même citation…
    assert.deepEqual(passagesDe(db, chapitre.id), [passage]);
    assert.deepEqual(passagesDe(db, seminaire.id), [passage]);
    // …et pourtant il n'y a toujours qu'un passage et qu'une version dans la base.
    // C'est la case : appartenir à deux endroits n'est pas être copié deux fois.
    const compter = (t: string) =>
      Number((db.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n);
    assert.equal(compter("passage"), 1);
    assert.equal(compter("text_version"), 1);
  });

  test("la même citation portée par deux collections y porte deux claim distincts", (ctx) => {
    const db = monter(ctx);
    const { passage } = saisir(db, { texte: "le style est l'homme même", langue: "fr" });
    const chapitre = creerCollection(db, "chapitre II");
    const seminaire = creerCollection(db, "séminaire du jeudi");

    const a = citer(db, { passage, collection: chapitre.id, claim: "le style est une signature" });
    const b = citer(db, { passage, collection: seminaire.id, claim: "Buffon lu contre Barthes" });

    // C'est ici que se joue le choix de forme : ce qu'une collection contient est
    // l'ACTE de citer, pas le texte cité. Si la collection tenait la citation, les
    // deux raisonnements devraient cohabiter sur une seule ligne — ou se perdre.
    assert.notEqual(a.id, b.id);
    assert.equal(a.passage, b.passage);
    assert.equal(a.claim, "le style est une signature");
    assert.equal(b.claim, "Buffon lu contre Barthes");
    assert.deepEqual(usagesDe(db, passage).map((u) => u.id), [a.id, b.id]);
    assert.deepEqual(contenu(db, chapitre.id).map((u) => u.claim), [a.claim]);
    assert.deepEqual(contenu(db, seminaire.id).map((u) => u.claim), [b.claim]);
  });

  test("supprimer une collection ne supprime aucune citation", (ctx) => {
    const db = monter(ctx);
    const { passage, version } = saisir(db, { texte: "le style est l'homme même", langue: "fr" });
    const chapitre = creerCollection(db, "chapitre II");
    const seminaire = creerCollection(db, "séminaire du jeudi");
    const a = citer(db, { passage, collection: chapitre.id, claim: "le style est une signature" });
    const b = citer(db, { passage, collection: seminaire.id, claim: "Buffon lu contre Barthes" });

    assert.equal(supprimerCollection(db, chapitre.id), 1, "un usage détaché");

    // Le texte reste, évidemment…
    assert.equal(retrouver(db, "le style est l'homme même").length, 1);
    assert.deepEqual(retrouver(db, "le style")[0]?.version, version);
    // …mais l'usage aussi, et avec son claim. Un raisonnement de chercheur survit au
    // chapitre qui l'a fait naître : la collection meurt, le travail se rattache.
    // C'est l'invariant 5 appliqué entre nos propres tables.
    const survivant = usage(db, a.id);
    assert.equal(survivant.collection, null);
    assert.equal(survivant.claim, "le style est une signature");
    // Et la collection voisine n'a pas bougé.
    assert.deepEqual(contenu(db, seminaire.id).map((u) => u.id), [b.id]);
    assert.throws(() => collection(db, chapitre.id), Introuvable);
  });

  test("une citation sans aucun usage déclaré reste retrouvable", (ctx) => {
    const db = monter(ctx);
    const { passage, version } = saisir(db, { texte: "une note prise à 23 h", langue: "fr" });

    // Rien n'est déclaré : ni collection, ni claim, ni concept. C'est le cas normal de
    // la capture rapide, et il ne doit rien coûter. Une base qui exigerait de ranger
    // avant d'enregistrer ferait perdre la citation qu'on n'a pas le temps de classer.
    assert.deepEqual(usagesDe(db, passage), []);
    const trouvees = retrouver(db, "note prise");
    assert.equal(trouvees.length, 1);
    assert.equal(trouvees[0]?.version, version);
  });

  test("créer deux fois le même libellé rend la même collection", (ctx) => {
    const db = monter(ctx);
    const a = creerCollection(db, "chapitre II", { note: "le style" });
    const b = creerCollection(db, "  chapitre II  ");
    assert.equal(b.id, a.id);
    assert.equal(b.note, "le style", "et la note posée d'abord n'est pas écrasée");
    assert.equal(parLibelle(db, " chapitre II ")?.id, a.id);
    assert.equal(parLibelle(db, "chapitre III"), null);
    assert.throws(() => creerCollection(db, "   "), DejaPris);
  });

  test("l'ordre des collections est celui de la langue, et non celui des octets", (ctx) => {
    const db = monter(ctx);
    for (const l of ["zèbre", "étude", "œuvre", "Antiquité"]) creerCollection(db, l);
    // En ordre binaire, « étude » et « œuvre » tomberaient après « zèbre ».
    assert.deepEqual(collections(db, "fr").map((c) => c.label),
                     ["Antiquité", "étude", "œuvre", "zèbre"]);
    // `sort_label` est une forme à trier, pas une clé de collation : elle sert quand
    // elle diffère du libellé.
    creerCollection(db, "La Rhétorique", { sortLabel: "Rhétorique, La" });
    assert.deepEqual(collections(db, "fr").map((c) => c.label),
                     ["Antiquité", "étude", "œuvre", "La Rhétorique", "zèbre"]);
  });
});

describe("l'acte de citer", () => {
  test("un usage rend les versions du passage cité, dans l'ordre", (ctx) => {
    const db = monter(ctx);
    const { passage, version } = saisir(db, { texte: "ἦθος ἀνθρώπῳ δαίμων", langue: "grc" });
    const traduction = versionner(db, passage, "le caractère est le destin de l'homme", "fr");

    const u = citer(db, { passage, claim: "l'original et sa traduction en regard",
                          versions: [version, traduction] });
    assert.deepEqual(u.versions, [version, traduction]);
    assert.deepEqual(usage(db, u.id).versions, [version, traduction]);
    // L'ordre est celui qui a été demandé, pas celui de la base : c'est lui qui décide
    // laquelle se lit d'abord dans un rendu en regard.
    const inverse = citer(db, { passage, versions: [traduction, version] });
    assert.deepEqual(inverse.versions, [traduction, version]);
    // Deux fois la même version n'est pas un ordre, c'est une faute de frappe : la
    // clé composée l'interdit déjà, mais elle sortirait au COMMIT, loin du geste.
    assert.throws(() => citer(db, { passage, versions: [version, version] }), DejaPris);
  });

  test("un usage ne peut pas rendre la version d'un autre passage", (ctx) => {
    const db = monter(ctx);
    const a = saisir(db, { texte: "le style est l'homme même", langue: "fr" });
    const b = saisir(db, { texte: "une autre citation", langue: "fr" });

    // La base l'exige déjà par sa clé composée ; on le dit ici plutôt que de laisser
    // sortir une erreur de contrainte. Sans cette règle, l'invariant 3 sauterait : la
    // page citée suit la version rendue, donc rendre la version d'un autre passage
    // afficherait la pagination d'un texte qu'on ne cite pas.
    assert.throws(() => citer(db, { passage: a.passage, versions: [b.version] }), HorsDuPassage);
    // Et rien n'a été écrit au passage.
    assert.deepEqual(usagesDe(db, a.passage), []);
  });

  test("citer ce qui n'existe pas est refusé, et nommément", (ctx) => {
    const db = monter(ctx);
    const { passage } = saisir(db, { texte: "le style est l'homme même", langue: "fr" });
    assert.throws(() => citer(db, { passage: "01INEXISTANT" }), Introuvable);
    assert.throws(() => citer(db, { passage, collection: "01INEXISTANT" }), Introuvable);
    assert.throws(() => citer(db, { passage, versions: ["01INEXISTANT"] }), Introuvable);
    assert.throws(() => usage(db, "01INEXISTANT"), Introuvable);
    assert.throws(() => contenu(db, "01INEXISTANT"), Introuvable);
    assert.deepEqual(usagesDe(db, passage), [], "et aucun usage à moitié écrit");
  });

  test("un passage cité deux fois dans la même collection n'y figure qu'une fois", (ctx) => {
    const db = monter(ctx);
    const { passage } = saisir(db, { texte: "le style est l'homme même", langue: "fr" });
    const chapitre = creerCollection(db, "chapitre II");
    citer(db, { passage, collection: chapitre.id, claim: "une première fois" });
    citer(db, { passage, collection: chapitre.id, claim: "et une seconde, autrement" });
    // Ce sont les usages qui se comptent, pas les textes.
    assert.equal(contenu(db, chapitre.id).length, 2);
    assert.deepEqual(passagesDe(db, chapitre.id), [passage]);
  });
});

describe("retirer un usage", () => {
  test("il annonce ce qui part, puis emporte le claim et sa carte de thème, jamais la citation", async (ctx) => {
    // Le geste vers lequel `supprimer` et `oublier` renvoyaient — « retirer l'usage
    // d'abord » — sans qu'il existe : supprimer une collection DÉTACHE ses usages, et
    // c'était la seule chose qui les touchait. Une citation citée une fois était donc
    // ineffaçable.
    const db = monter(ctx);
    const { creerClaim, repondre } = await import("../../noyau/memo/cartes.ts");
    const { BIEN } = await import("../../noyau/memo/fsrs.ts");
    const { passage, version } = saisir(db, { texte: "une citation employée", langue: "fr" });
    const col = creerCollection(db, "chapitre II");
    const u = citer(db, { passage, collection: col.id, claim: "ce qu'elle établit", versions: [version] });
    const quand = new Date("2026-09-22T09:00:00.000Z");
    repondre(db, creerClaim(db, u.id, quand), BIEN, quand);

    const annonce = retirerUsage(db, u.id);
    assert.equal(annonce.claim, "ce qu'elle établit");
    assert.equal(annonce.collection, "chapitre II");
    assert.equal(annonce.versions, 1);
    assert.equal(annonce.carte, true);
    assert.equal(annonce.ecrit, false);
    assert.equal(usage(db, u.id).id, u.id, "rien n'a été touché");

    const fait = retirerUsage(db, u.id, { ecrire: true });
    assert.equal(fait.ecrit, true);
    assert.throws(() => usage(db, u.id), Introuvable);
    for (const t of ["passage_use_version", "card_claim", "card"])
      assert.equal(db.prepare(`SELECT count(*) n FROM ${t}`).get()!.n, 0, t);
    // Le journal de la carte survit, comme à la suppression d'une citation.
    assert.equal(db.prepare("SELECT count(*) n FROM card_review").get()!.n, 1);
    // Et la citation est entière, avec son passage : c'est l'acte qui part, pas le texte.
    assert.equal(retrouver(db, "employée").length, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM passage").get()!.n, 1);
    // Le travail aussi : on retire un usage d'un chapitre, pas le chapitre.
    assert.equal(collection(db, col.id).label, "chapitre II");
  });

  test("une fois l'usage retiré, la citation qu'il protégeait se supprime", async (ctx) => {
    const db = monter(ctx);
    const { supprimer } = await import("../../noyau/modele/supprimer.ts");
    const { passage, version } = saisir(db, { texte: "une citation employée", langue: "fr" });
    const u = citer(db, { passage, claim: "un claim" });
    assert.equal(supprimer(db, version, { ecrire: true }).usages, 1);
    retirerUsage(db, u.id, { ecrire: true });
    assert.equal(supprimer(db, version, { ecrire: true }).ecrit, true);
  });

  test("retirer ce qui n'existe pas se dit", (ctx) => {
    const db = monter(ctx);
    assert.throws(() => retirerUsage(db, "PAS_UN_USAGE", { ecrire: true }), Introuvable);
  });
});

describe("le document d'un travail", () => {
  // REN-2. Une recherche rend un passage UNE FOIS par version ; un travail le rend
  // autant de fois qu'il le CITE. La différence porte tout l'index locorum : l'index
  // construit sur une recherche ne pouvait pas montrer ce pour quoi il existe.
  test("un passage cité trois fois est rendu trois fois, dans l'ordre des usages", (ctx) => {
    const db = monter(ctx);
    const { passage } = saisir(db, { texte: "Représente-toi maintenant", langue: "fr" });
    const autre = saisir(db, { texte: "une autre citation", langue: "fr" });
    const chapitre = creerCollection(db, "chapitre II");
    citer(db, { passage, collection: chapitre.id, claim: "une première fois" });
    citer(db, { passage: autre.passage, collection: chapitre.id });
    citer(db, { passage, collection: chapitre.id, claim: "et une seconde" });
    citer(db, { passage, collection: chapitre.id, claim: "et encore" });

    const { trouvees, sansTexte } = parCollection(db, chapitre.id);
    assert.deepEqual(sansTexte, []);
    assert.equal(trouvees.length, 4);
    // L'ordre est celui des usages, et non celui des passages : c'est l'ordre du
    // chapitre qu'on écrit.
    assert.deepEqual(trouvees.map((t) => t.passage),
                     [passage, autre.passage, passage, passage]);
    // Là où la recherche, elle, ne le rend qu'une fois.
    assert.equal(retrouver(db, "Représente-toi").length, 1);
  });

  test("un usage sans version rendue retombe sur le texte de base", (ctx) => {
    const db = monter(ctx);
    const { passage, version } = saisir(db, { texte: "ἦθος ἀνθρώπῳ δαίμων", langue: "grc" });
    const traduction = versionner(db, passage, "le caractère est le destin", "fr");
    const chapitre = creerCollection(db, "chapitre II");
    // Sans versions : le schéma dit « on retombe sur le texte de base du passage ».
    citer(db, { passage, collection: chapitre.id });
    // Avec : celles-là, dans l'ordre demandé.
    citer(db, { passage, collection: chapitre.id, versions: [traduction, version] });

    const { trouvees } = parCollection(db, chapitre.id);
    assert.deepEqual(trouvees.map((t) => t.version), [version, traduction, version]);
  });

  test("un usage qui n'a aucun texte à rendre se DIT, au lieu de raccourcir le document", (ctx) => {
    // Le silence qu'on refuse : un document plus court que le travail qu'il prétend
    // porter, et rien pour le signaler.
    const db = monter(ctx);
    const { passage, version } = saisir(db, { texte: "le style est l'homme même", langue: "fr" });
    const chapitre = creerCollection(db, "chapitre II");
    const u = citer(db, { passage, collection: chapitre.id });
    db.prepare("DELETE FROM text_version_fold WHERE version_id = ?").run(version);
    db.prepare("DELETE FROM text_version WHERE id = ?").run(version);

    const { trouvees, sansTexte } = parCollection(db, chapitre.id);
    assert.deepEqual(trouvees, []);
    assert.deepEqual(sansTexte, [u.id]);
  });
});

describe("les facettes", () => {
  test("les facettes se filtrent sans passer par le nuage de tags", (ctx) => {
    const db = monter(ctx);
    const grec = saisir(db, { texte: "ἦθος ἀνθρώπῳ δαίμων", langue: "grc" });
    const traduction = versionner(db, grec.passage, "le caractère est le destin", "fr");
    const quebec = saisir(db, { texte: "une citation d'ici", langue: "fr-CA" });

    // La langue vit dans une colonne de la version. Elle se filtre sans thésaurus,
    // sans affectation, sans qu'un tag ait jamais été posé — c'est ce qui en fait une
    // facette et non un tag, et c'est la seule que les invariants imposent.
    assert.deepEqual(versionsEnLangue(db, "grc"), [grec.version]);
    assert.equal(
      db.prepare("SELECT count(*) AS n FROM passage_concept").get()!.n, 0,
      "et rien n'a été affecté");

    // L'étiquette se compare sur sa base : demander « fr » rend aussi le québécois.
    const fr = versionsEnLangue(db, "fr");
    assert.deepEqual(fr.sort(), [traduction, quebec.version].sort());
    // Mais « fr » ne rend pas « grc » : la base n'est pas un préfixe libre.
    assert.equal(fr.includes(grec.version), false);
    assert.deepEqual(versionsEnLangue(db, "FR-ca").sort(), fr.sort(),
                     "et la casse de l'étiquette n'est pas une donnée");
    assert.deepEqual(versionsEnLangue(db, ""), []);
  });

  test("une facette et un tag se posent sur des objets différents", (ctx) => {
    const db = monter(ctx);
    const grec = saisir(db, { texte: "ἦθος ἀνθρώπῳ δαίμων", langue: "grc" });
    const traduction = versionner(db, grec.passage, "le caractère est le destin", "fr");
    const ethos = creer(db, "éthos");
    affecter(db, grec.passage, ethos.id);

    // L'affectation porte sur le PASSAGE — le thème qualifie ce que le passage dit,
    // pas la traduction par laquelle on le lit (invariant 2). La langue, elle, porte
    // sur la VERSION : le même passage est grec et français à la fois. Les mélanger
    // rendrait « mes citations grecques sur l'éthos » indécidable.
    assert.deepEqual(passages(db, ethos.id), [grec.passage]);
    assert.deepEqual(versionsEnLangue(db, "grc"), [grec.version]);
    assert.deepEqual(versionsEnLangue(db, "fr"), [traduction]);
  });
});
