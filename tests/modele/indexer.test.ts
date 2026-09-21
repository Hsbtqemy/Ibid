import { after, before, describe, test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { dossierTemporaire, baseDEssai } from "../temporaire.ts";
import { join } from "node:path";
import { migrer, ouvrir } from "../../noyau/modele/migrer.ts";
import { charger } from "../../noyau/modele/jeu-essai.ts";
import { indexer, perimees, chercher, avertirIndex, muettes, estMuette } from "../../noyau/modele/indexer.ts";
import { saisir, retrouver } from "../../noyau/modele/saisie.ts";
import { corriger } from "../../noyau/modele/corriger.ts";
import { REGLE_VERSION } from "../../noyau/typo/regles.ts";
import { ulid } from "../../noyau/modele/id.ts";

const dossier = dossierTemporaire("ibid-idx-");

let db: ReturnType<typeof ouvrir>;
before(() => {
  db = baseDEssai(join(dossier, "idx.db"));
  migrer(db);
  charger(db);
});
// Windows ne supprime pas un fichier ouvert : sans cette fermeture, le ménage de
// fin de processus échouait et la suite entière passait pour en échec.
after(() => db.close());

describe("clés de rapprochement", () => {
  test("ce qui entre par les portes est DÉJÀ indexé, et l'indexeur n'a rien à faire", () => {
    // La prémisse a changé le 21 septembre, et c'est le résultat qu'on voulait : le jeu
    // d'essai passe maintenant par `saisir` et `versionner`, qui posent la clé AVEC le
    // texte. Une citation qu'on vient d'entrer et qu'aucun mot ne retrouve donne
    // l'impression que rien n'a été enregistré — l'indexeur ne rattrape plus ça, il n'a
    // plus à le rattraper.
    const total = db.prepare("SELECT count(*) n FROM text_version").get()!.n;
    assert.equal(perimees(db), 0, "le jeu entre par les portes, donc avec ses clés");
    assert.equal(indexer(db), 0, "rien à reprendre");

    // Ce que l'indexeur sert VRAIMENT : une règle de pliage qui a changé de version. Le
    // cas se produit à chaque fois que TYP-1 avance, et il s'est produit cinq fois.
    db.prepare("UPDATE text_version_fold SET rule_version = rule_version - 1").run();
    assert.equal(perimees(db), total, "une règle plus vieille périme tout");
    assert.equal(indexer(db), total);
    assert.equal(perimees(db), 0);
    assert.equal(indexer(db), 0, "rejouable sans rien refaire");
  });

  test("la recherche passe par la même règle des deux côtés", () => {
    // Le grec de la caverne s'écrit avec accents et esprits ; la requête, non.
    assert.equal(chercher(db, "μετα ταυτα").length, 1);
    // Le sigma final du texte rejoint le sigma médian de la requête.
    assert.ok(chercher(db, "ποταμοισι").length >= 1);
    // L'hébreu ponctué du Miserere se retrouve sans ses points-voyelles.
    assert.ok(chercher(db, "אלהים").length >= 1);
    assert.equal(chercher(db, "introuvable").length, 0);
  });

  test("un changement de règle rend les lignes périmées repérables", () => {
    assert.equal(perimees(db), 0);
    // On simule une règle plus ancienne sur une ligne : c'est exactement ce qu'on
    // verra le jour où le pliage s'améliore.
    const v = String(db.prepare("SELECT version_id FROM text_version_fold LIMIT 1").get()!.version_id);
    db.prepare("UPDATE text_version_fold SET rule_version = ? WHERE version_id = ?")
      .run(REGLE_VERSION - 1, v);
    assert.equal(perimees(db), 1);
    assert.equal(indexer(db), 1);
    assert.equal(perimees(db), 0);
  });

  test("recalculer une clé ne fait pas passer un texte pour modifié", () => {
    // C'est la raison d'être de la table séparée : sans elle, une amélioration de la
    // règle marquerait toute la base comme modifiée et forcerait une
    // resynchronisation de textes qui n'ont pas bougé d'un octet.
    const avant = db.prepare("SELECT id, updated_at FROM text_version ORDER BY id").all()
      .map((r) => [r.id, r.updated_at]);
    db.exec("UPDATE text_version_fold SET rule_version = 0");
    indexer(db);
    const apres = db.prepare("SELECT id, updated_at FROM text_version ORDER BY id").all()
      .map((r) => [r.id, r.updated_at]);
    assert.deepEqual(apres, avant);
  });

  test("une version nouvelle est vue comme à indexer, et sa clé suit son texte", () => {
    const p = String(db.prepare("SELECT id FROM passage LIMIT 1").get()!.id);
    const id = "01J0000000000000000000000X";
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin)
                VALUES (?,?,'translation','fr',?,'own','manual')`)
      .run(id, p, "L'ŒUVRE au noir");
    assert.equal(perimees(db), 1);
    indexer(db);
    assert.equal(db.prepare("SELECT fold_key FROM text_version_fold WHERE version_id = ?").get(id)!.fold_key,
                 "l oeuvre au noir");
    assert.ok(chercher(db, "oeuvre").includes(id));
    assert.ok(chercher(db, "ŒUVRE").includes(id));
  });
});

// Trouvés en relisant ce module : trois façons de rendre moins que ce qui existe,
// sans rien dire. C'est le défaut que la normalisation existe pour éliminer.
describe("ce que la relecture a fermé", () => {
  const version = (texte: string) => {
    const p = String(db.prepare("SELECT id FROM passage LIMIT 1").get()!.id);
    const id = ulid();
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority, origin)
                VALUES (?,?,'original','fr',?,'own','manual')`).run(id, p, texte);
    return id;
  };

  test("corriger un texte rend sa clé périmée, au lieu de la laisser mentir", () => {
    const id = version("le premier état du texte");
    indexer(db);
    assert.ok(chercher(db, "premier").includes(id));

    db.prepare("UPDATE text_version SET text_raw = ? WHERE id = ?").run("le second état du texte", id);
    // Sans le déclencheur, le compte restait à zéro, la clé restait celle de l'ancien
    // texte, et le mot nouveau devenait introuvable sans que rien ne le signale.
    assert.equal(perimees(db), 1);
    indexer(db);
    assert.ok(chercher(db, "second").includes(id));
    assert.ok(!chercher(db, "premier").includes(id));
  });

  test("chercher contre un index en retard est refusé, pas servi à moitié", () => {
    version("texte jamais indexé");
    assert.throws(() => chercher(db, "jamais"), /non indexée/);
    indexer(db);
    assert.equal(chercher(db, "jamais").length, 1);
  });

  test("les jokers de LIKE ne s'échappent pas dans la requête", () => {
    const souligne = version("a_b"), quelconque = version("axb");
    indexer(db);
    // `_` attrape n'importe quel caractère en LIKE : sans échappement, chercher
    // « a_b » remontait aussi « axb ».
    assert.deepEqual(chercher(db, "a_b"), [souligne]);
    assert.ok(!chercher(db, "a_b").includes(quelconque));
    // Et « % » ne veut pas dire « tout ».
    assert.deepEqual(chercher(db, "%"), []);
  });

  test("une requête vide ne veut pas dire « tout »", () => {
    assert.deepEqual(chercher(db, ""), []);
    assert.deepEqual(chercher(db, "   "), []);
  });

  test("l'indexation se fait par lots et reste juste au-delà d'un lot", () => {
    const attendus: string[] = [];
    for (let i = 0; i < 7; i++) attendus.push(version(`lot numéro ${i} ἀλήθεια`));
    const fait = indexer(db, 3); // trois lots pleins et un partiel
    assert.ok(fait >= 7);
    assert.equal(perimees(db), 0);
    for (const id of attendus) assert.ok(chercher(db, "αληθεια").includes(id));
  });
});

describe("une liste incomplète ne se donne jamais pour entière", () => {
  test("une clé périmée fait avertir, et l'indexation fait taire l'avertissement", (ctx) => {
    // L'invariant 7 est en jeu directement : une clé périmée est exclue des
    // recherches — c'est voulu, une clé d'une règle ancienne ne doit pas répondre pour
    // la nouvelle — mais alors la liste rendue est INCOMPLÈTE, et le taire la donnerait
    // pour entière. Le cas arrive à chaque amélioration de la règle : la version 2 a
    // périmé d'un coup toutes les clés de toutes les bases existantes.
    const db = ouvrir(":memory:");
    migrer(db);
    ctx.after(() => db.close());
    const p = ulid(), v = ulid();
    db.prepare("INSERT INTO passage (id) VALUES (?)").run(p);
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw,
                  authority, origin, is_base)
                VALUES (?,?,'original','fr','un texte','own','manual',1)`).run(v, p);

    assert.match(avertirIndex(db)!, /clé périmée/);
    assert.match(avertirIndex(db)!, /npm run indexer/);
    // Le nombre est celui des citations concernées, pas un simple « oui ».
    assert.match(avertirIndex(db)!, /^1 citation/);

    indexer(db);
    assert.equal(avertirIndex(db), null);

    // Et une clé posée par une règle ancienne rouvre l'avertissement.
    db.prepare("UPDATE text_version_fold SET rule_version = ?").run(REGLE_VERSION - 1);
    assert.match(avertirIndex(db)!, /clé périmée/);
  });
});

describe("les citations qu'aucun mot ne retrouve", () => {
  // Une base par essai, en mémoire : ceux-ci comptent des lignes et ne doivent pas voir
  // ce que les autres ont chargé.
  const neuve = (ctx: TestContext) => {
    const d = ouvrir(":memory:");
    migrer(d);
    ctx.after(() => d.close());
    return d;
  };

  test("une clé vide se compte, et ne se confond pas avec une clé périmée", (ctx) => {
    const db = neuve(ctx);
    // Un surlignage qui n'attrape qu'un cadratin, un clipping qui ne garde qu'un
    // ornement : le texte ne porte que des signes que la règle de pliage retire.
    const muette = saisir(db, { texte: "—", langue: "fr" });
    saisir(db, { texte: "une citation qui porte des mots", langue: "fr" });

    // La clé est À JOUR, elle est simplement vide. C'est ce qui rend le cas sournois :
    // aucun avertissement d'index ne le couvre, puisque rien n'est périmé.
    assert.equal(perimees(db), 0);
    assert.equal(avertirIndex(db), null);
    assert.equal(muettes(db), 1);
    assert.equal(estMuette(db, muette.version), true);
  });

  test("elle existe, elle se cite, et elle ne remonte d'aucune recherche par les mots", (ctx) => {
    const db = neuve(ctx);
    const { version } = saisir(db, { texte: "– – –", langue: "fr" });
    // On ne la refuse pas : l'invariant 1 dit que `text_raw` est ce que la source
    // portait, et perdre le geste serait pire que le garder muet.
    assert.ok(db.prepare("SELECT 1 x FROM text_version WHERE id = ?").get(version));
    assert.equal(retrouver(db, "—").length, 0);
    assert.equal(retrouver(db, "").length, 0);
  });

  test("recouper une citation peut la rendre muette, et le compte le voit", (ctx) => {
    const db = neuve(ctx);
    const { version } = saisir(db, { texte: "une citation qui porte des mots", langue: "fr" });
    assert.equal(muettes(db), 0);
    corriger(db, version, "– – –");
    assert.equal(muettes(db), 1, "le geste de recouper coupe parfois trop court");
    corriger(db, version, "un fragment qui porte des mots");
    assert.equal(muettes(db), 0, "et se rattrape en recoupant de nouveau");
  });

  test("un réindexage ne fabrique ni ne perd de muettes", (ctx) => {
    const db = neuve(ctx);
    saisir(db, { texte: "—", langue: "fr" });
    saisir(db, { texte: "des mots", langue: "fr" });
    db.exec("UPDATE text_version_fold SET rule_version = 0");
    assert.equal(muettes(db), 0, "périmées, elles ne comptent plus : elles ne sont plus à jour");
    indexer(db);
    assert.equal(muettes(db), 1);
  });
});
