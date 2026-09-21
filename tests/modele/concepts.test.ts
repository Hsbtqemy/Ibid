import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import {
  creer, renommer, promouvoir, affecter, retirer, passages, conceptsDe, tous,
  descendants, ancetres, concept, parLibelle,
  Introuvable, DejaPris, CycleRefuse, NatureRefusee, NoeudPorteur, supprimer,
} from "../../noyau/modele/concepts.ts";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

/** Un thésaurus minuscule, et deux passages qui s'y accrochent. */
const jeu = (db: ReturnType<typeof ouvrir>) => {
  const rhetorique = creer(db, "rhétorique");
  const metaphore = creer(db, "métaphore");
  promouvoir(db, rhetorique.id);
  promouvoir(db, metaphore.id, rhetorique.id);
  const a = saisir(db, { texte: "une citation sur la métaphore", langue: "fr" });
  const b = saisir(db, { texte: "une citation sur la rhétorique en général", langue: "fr" });
  affecter(db, a.passage, metaphore.id);
  affecter(db, b.passage, rhetorique.id);
  return { rhetorique, metaphore, a, b };
};

describe("le thésaurus et les tags libres", () => {
  test("une recherche sur un parent remonte ce que portent ses descendants", (ctx) => {
    const db = monter(ctx);
    const { rhetorique, metaphore, a, b } = jeu(db);
    // C'est ce qui rend un thésaurus utile : chercher « rhétorique » doit rendre ce qui
    // porte « métaphore », sans quoi la hiérarchie ne sert à rien.
    assert.deepEqual(passages(db, rhetorique.id).sort(), [a.passage, b.passage].sort());
    // Et l'on peut demander l'autre réponse : ce qui est affecté ICI, pas plus bas.
    assert.deepEqual(passages(db, rhetorique.id, { strict: true }), [b.passage]);
    assert.deepEqual(passages(db, metaphore.id), [a.passage]);
  });

  test("promouvoir un tag libre conserve toutes ses affectations", (ctx) => {
    const db = monter(ctx);
    const soupape = creer(db, "capturé à 23 h");
    const { passage } = saisir(db, { texte: "une citation saisie vite", langue: "fr" });
    affecter(db, passage, soupape.id);
    assert.equal(soupape.nature, "free");

    const parent = promouvoir(db, creer(db, "concepts").id);
    const promu = promouvoir(db, soupape.id, parent.id);

    // L'identifiant ne change pas : c'est pour ça que rien ne bouge. Deux tables
    // auraient obligé à recréer la ligne ailleurs et à repointer ce qui la vise —
    // l'opération qui perd des données le jour où elle est interrompue.
    assert.equal(promu.id, soupape.id);
    assert.equal(promu.nature, "thesaurus");
    assert.deepEqual(passages(db, promu.id), [passage]);
    assert.deepEqual(passages(db, parent.id), [passage], "et le parent en hérite");
  });

  test("renommer ne casse aucune affectation, parce qu'elle pointe un identifiant", (ctx) => {
    const db = monter(ctx);
    const { metaphore, rhetorique, a } = jeu(db);
    renommer(db, metaphore.id, "figure de style");
    assert.equal(concept(db, metaphore.id).label, "figure de style");
    assert.deepEqual(passages(db, metaphore.id), [a.passage]);
    assert.deepEqual(passages(db, rhetorique.id).length, 2, "la hiérarchie tient aussi");
    // L'ancien libellé ne désigne plus rien : c'est le signe qu'il n'était pas la clé.
    assert.equal(parLibelle(db, "métaphore"), null);
  });

  test("deux concepts ne peuvent pas porter le même libellé", (ctx) => {
    const db = monter(ctx);
    // Deux tags du même nom seraient deux tags que rien ne distingue, et l'utilisateur
    // en affecterait un puis l'autre sans le voir.
    const a = creer(db, "mimèsis");
    assert.equal(creer(db, "mimèsis").id, a.id, "créer deux fois rend le même");
    assert.equal(creer(db, "  mimèsis  ").id, a.id, "les bords sont rognés");
    const b = creer(db, "diégèse");
    assert.throws(() => renommer(db, b.id, "mimèsis"), DejaPris);
  });

  test("un tag libre n'a pas de parent : la hiérarchie appartient au thésaurus", (ctx) => {
    const db = monter(ctx);
    const parent = promouvoir(db, creer(db, "un nœud").id);
    assert.throws(() => creer(db, "un libre", { parent: parent.id }), NatureRefusee);
    // Et la base le refuse aussi, pour qui passerait à côté du noyau.
    assert.throws(
      () => db.prepare(`INSERT INTO concept (id, label, sort_label, nature, parent_id)
                        VALUES ('X','x','x','free',?)`).run(parent.id),
      /CHECK/i);
  });

  test("une boucle est refusée, y compris celle que la base ne voit pas", (ctx) => {
    const db = monter(ctx);
    const haut = promouvoir(db, creer(db, "haut").id);
    const milieu = promouvoir(db, creer(db, "milieu").id, haut.id);
    const bas = promouvoir(db, creer(db, "bas").id, milieu.id);

    // La boucle courte se refuse d'un CHECK.
    assert.throws(() => promouvoir(db, haut.id, haut.id), CycleRefuse);
    // La longue ne se voit pas d'une contrainte de table — une contrainte ne regarde
    // qu'une ligne. C'est donc le noyau qui doit la refuser.
    assert.throws(() => promouvoir(db, haut.id, bas.id), CycleRefuse);
    // Et la hiérarchie est restée intacte.
    // DANS L'ORDRE : du parent immédiat à la racine. L'essai triait avant de comparer,
    // ce qui laissait passer n'importe quel ordre — et l'en-tête en promettait un. Un
    // index qui empile le thésaurus en paliers lit cette chaîne à l'envers : un ordre
    // faux y donnerait un arbre retourné.
    assert.deepEqual(ancetres(db, bas.id), [milieu.id, haut.id]);
  });

  test("supprimer un concept retire ses affectations et aucune citation", (ctx) => {
    const db = monter(ctx);
    const { metaphore, a } = jeu(db);
    db.prepare("DELETE FROM concept WHERE id = ?").run(metaphore.id);
    assert.equal(db.prepare("SELECT count(*) n FROM passage_concept").get()!.n, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM passage WHERE id = ?").get(a.passage)!.n, 1,
                 "la citation reste");
  });

  test("supprimer un nœud dont d'autres pendent est refusé", (ctx) => {
    const db = monter(ctx);
    const { rhetorique } = jeu(db);
    // Effacer une branche entière du thésaurus sur un seul geste n'est pas un geste.
    assert.throws(() => db.prepare("DELETE FROM concept WHERE id = ?").run(rhetorique.id),
                  /FOREIGN KEY/i);
  });

  test("la commande de suppression porte les mêmes garanties que la table", (ctx) => {
    const db = monter(ctx);
    const { rhetorique, metaphore, a } = jeu(db);
    // Les deux cases ci-dessus tenaient par les contraintes de la table, et rien ne les
    // exerçait par le geste qu'un humain fait. Une garantie qu'aucune commande ne porte
    // ne protège que les tests.
    assert.throws(() => supprimer(db, rhetorique.id), NoeudPorteur);
    assert.equal(supprimer(db, metaphore.id), 1, "le compte de ce qu'on perd, avant de perdre");
    assert.equal(db.prepare("SELECT count(*) n FROM passage WHERE id = ?").get(a.passage)!.n, 1,
                 "et la citation reste");
    // Le parent devient supprimable une fois son enfant parti.
    assert.equal(supprimer(db, rhetorique.id), 1);
    assert.throws(() => supprimer(db, "01INEXISTANT"), Introuvable);
  });

  test("l'ordre alphabétique est celui de la langue, et non celui des octets", (ctx) => {
    const db = monter(ctx);
    for (const l of ["zèbre", "étude", "abîme", "œuvre"]) creer(db, l);
    // En ordre binaire, « étude » et « œuvre » tomberaient après « zèbre ». Le tri se
    // fait donc dans le noyau, après lecture — c'est ce que la collation annonce.
    assert.deepEqual(tous(db).map((c) => c.label), ["abîme", "étude", "œuvre", "zèbre"]);
  });

  test("une forme de tri distincte du libellé se déclare", (ctx) => {
    const db = monter(ctx);
    creer(db, "La Rhétorique", { sortLabel: "Rhétorique, La" });
    creer(db, "Mimèsis");
    assert.deepEqual(tous(db).map((c) => c.label), ["Mimèsis", "La Rhétorique"]);
  });

  test("affecter est idempotent, et retirer ne laisse rien", (ctx) => {
    const db = monter(ctx);
    const { metaphore, a } = jeu(db);
    affecter(db, a.passage, metaphore.id);
    affecter(db, a.passage, metaphore.id);
    assert.deepEqual(conceptsDe(db, a.passage).map((c) => c.label), ["métaphore"]);
    retirer(db, a.passage, metaphore.id);
    assert.deepEqual(conceptsDe(db, a.passage), []);
    retirer(db, a.passage, metaphore.id);
  });

  test("affecter un concept qui n'existe pas se dit", (ctx) => {
    const db = monter(ctx);
    const { passage } = saisir(db, { texte: "x", langue: "fr" });
    assert.throws(() => affecter(db, passage, "PAS_UN_ID"), Introuvable);
  });

  test("supprimer un passage emporte ses affectations, et rien d'autre", (ctx) => {
    const db = monter(ctx);
    const { metaphore, a } = jeu(db);
    db.prepare("DELETE FROM passage WHERE id = ?").run(a.passage);
    assert.equal(db.prepare("SELECT count(*) n FROM passage_concept WHERE concept_id = ?")
                   .get(metaphore.id)!.n, 0);
    assert.ok(concept(db, metaphore.id), "le concept survit à la citation");
  });
});
