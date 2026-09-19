// OCR-1 — la marque « à vérifier », contre la base réelle.
//
// Ce qui se prouve ici n'est pas que le code sait écrire une ligne, c'est que la marque
// naît et se lève aux bons moments — et surtout qu'elle ne peut pas ne pas naître. Un
// texte de machine qui passerait pour un texte d'humain est la seule chose que toute
// cette mécanique existe pour empêcher.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import type { DatabaseSync } from "node:sqlite";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { corriger, figer } from "../../noyau/modele/corriger.ts";
import { supprimer } from "../../noyau/modele/supprimer.ts";
import { sauvegarder, restaurer } from "../../noyau/modele/sauvegarde.ts";
import {
  lecture, aVerifier, accepter, restantAVerifier, parMoteur, moteurs, SansLecture,
} from "../../outils/ocr/lecture.ts";

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const MOTEUR = { moteur: "tesseract", versionMoteur: "5.3.4", langue: "grc" };

const ocerisee = (db: DatabaseSync, texte: string, confiance?: number) =>
  saisir(db, {
    texte, langue: "grc",
    ocr: { ...MOTEUR, ...(confiance !== undefined ? { confiance } : {}) },
  }).version;

describe("la marque naît avec le texte", () => {
  test("une citation océrisée porte son moteur, sa version et sa marque", (ctx) => {
    const db = neuve(ctx);
    const v = ocerisee(db, "τὸ γὰρ αὐτὸ νοεῖν", 0.82);
    const l = lecture(db, v)!;
    assert.equal(l.moteur, "tesseract");
    assert.equal(l.versionMoteur, "5.3.4");
    assert.equal(l.langue, "grc");
    assert.equal(l.confiance, 0.82);
    assert.equal(l.relueLe, null, "elle naît à vérifier");
    assert.equal(l.relecture, null);
    assert.equal(aVerifier(db, v), true);
  });

  test("elle naît DANS la même transaction que le texte", (ctx) => {
    // Le point qui a décidé de la forme de l'API. Entre un `saisir` et un second appel,
    // il y a un intervalle où la version existe SANS sa marque ; un processus qui meurt
    // là laisse un texte de machine passant pour un texte d'humain. L'essai le vérifie
    // par l'absurde : une saisie qui échoue ne laisse ni l'un ni l'autre.
    const db = neuve(ctx);
    assert.throws(() => saisir(db, {
      texte: "un texte", langue: "grc", locator: "12", // locator sans type : refusé
      ocr: MOTEUR,
    }));
    assert.equal(
      Number((db.prepare("SELECT count(*) AS n FROM ocr_reading").get() as { n: number }).n), 0);
    assert.equal(
      Number((db.prepare("SELECT count(*) AS n FROM text_version").get() as { n: number }).n), 0);
  });

  test("une citation saisie à la main n'a pas de marque à lever", (ctx) => {
    const db = neuve(ctx);
    const { version } = saisir(db, { texte: "tapé par un humain", langue: "fr" });
    assert.equal(lecture(db, version), null);
    assert.equal(aVerifier(db, version), false);
    assert.throws(() => accepter(db, version), SansLecture);
  });

  test("une confiance en pourcentage est refusée par la base elle-même", (ctx) => {
    const db = neuve(ctx);
    assert.throws(() => ocerisee(db, "un texte", 87), /CHECK constraint failed/);
  });

  test("un moteur qui ne chiffre rien laisse la confiance nulle, et non zéro", (ctx) => {
    // Zéro voudrait dire « le moteur est sûr de s'être trompé ». Ce n'est pas la même
    // chose que « il n'en dit rien », et beaucoup n'en disent rien.
    const db = neuve(ctx);
    assert.equal(lecture(db, ocerisee(db, "sans chiffre"))!.confiance, null);
  });
});

describe("la marque se lève par deux chemins, et pas par un", () => {
  test("corriger relit — et c'est la base qui le pose", (ctx) => {
    // Écrit en SQL NU, exprès : si l'essai passait par `corriger`, il prouverait que la
    // commande pense à lever la marque, pas que la base l'impose. C'est toute la
    // différence entre une garantie et une habitude.
    const db = neuve(ctx);
    const v = ocerisee(db, "τὸ γὰρ αὐτὸ νοεῖν");
    db.prepare("UPDATE text_version SET text_raw = ? WHERE id = ?")
      .run("τὸ γὰρ αὐτὸ νοεῖν ἐστίν", v);
    const l = lecture(db, v)!;
    assert.equal(l.relecture, "corrected");
    assert.ok(l.relueLe);
    assert.equal(aVerifier(db, v), false);
  });

  test("et par la commande de correction aussi, évidemment", (ctx) => {
    const db = neuve(ctx);
    const v = ocerisee(db, "τὸ γὰρ αὐτὸ νοεῖν");
    corriger(db, v, "τὸ γὰρ αὐτὸ νοεῖν ἐστίν τε");
    assert.equal(lecture(db, v)!.relecture, "corrected");
  });

  test("accepter tel quel lève la marque, et le dit autrement", (ctx) => {
    // Les deux ne se valent pas : « accepté sans y toucher » est ce qu'on rouvrira en
    // premier le jour où un moteur se révèle suspect.
    const db = neuve(ctx);
    const v = ocerisee(db, "un texte parfaitement lu");
    assert.equal(accepter(db, v), true);
    assert.equal(lecture(db, v)!.relecture, "accepted");
    assert.equal(accepter(db, v), false, "accepter deux fois n'est pas un effet");
  });

  test("une relecture déjà faite ne se réécrit pas", (ctx) => {
    // La date de la PREMIÈRE relecture est la vraie, et « accepté tel quel » ne devient
    // pas « corrigé » parce qu'on a retouché une virgule six mois plus tard.
    const db = neuve(ctx);
    const v = ocerisee(db, "un texte");
    accepter(db, v);
    const avant = lecture(db, v)!;
    corriger(db, v, "un texte, avec une virgule");
    const apres = lecture(db, v)!;
    assert.equal(apres.relecture, "accepted");
    assert.equal(apres.relueLe, avant.relueLe);
  });

  test("ce qui n'est pas le texte ne lève rien", (ctx) => {
    // Figer la typographie, poser un tag, citer : aucun de ces gestes n'est une lecture.
    const db = neuve(ctx);
    const v = ocerisee(db, "un texte");
    figer(db, v);
    db.prepare("UPDATE text_version SET locator = '12', locator_kind = 'page' WHERE id = ?").run(v);
    assert.equal(aVerifier(db, v), true);
  });
});

describe("retrouver ce qu'un moteur a écrit", () => {
  const corpus = (db: DatabaseSync) => {
    const a = ocerisee(db, "premier texte", 0.4);
    const b = ocerisee(db, "deuxième texte", 0.95);
    const c = ocerisee(db, "troisième texte");
    db.prepare("UPDATE ocr_reading SET engine = 'autre', engine_version = '1.0' WHERE version_id = ?")
      .run(c);
    return { a, b, c };
  };

  test("les moins sûres d'abord, et celles qu'on ne sait pas chiffrer après", (ctx) => {
    const db = neuve(ctx);
    const { a, b, c } = corpus(db);
    assert.deepEqual(restantAVerifier(db, 10).map((l) => l.version), [a, b, c]);
    accepter(db, a);
    assert.deepEqual(restantAVerifier(db, 10).map((l) => l.version), [b, c]);
  });

  test("la liste se borne, parce qu'une base de dix ans en a des milliers", (ctx) => {
    const db = neuve(ctx);
    corpus(db);
    assert.equal(restantAVerifier(db, 2).length, 2);
  });

  test("les citations d'un moteur se retrouvent — le geste que le cadrage garde", (ctx) => {
    // Sans l'image, une océrisation ne se refait pas. Le seul recours, le jour où un
    // moteur se révèle confondre deux caractères, est de rouvrir ce qu'il a écrit.
    const db = neuve(ctx);
    const { a, b, c } = corpus(db);
    assert.deepEqual(parMoteur(db, "tesseract").map((l) => l.version), [a, b]);
    assert.deepEqual(parMoteur(db, "autre").map((l) => l.version), [c]);
    assert.deepEqual(parMoteur(db, "tesseract", "0.0.1"), [],
                     "une livraison qu'on n'a pas employée ne rend rien");
    // Et retrouver n'est pas filtrer sur ce qui reste à vérifier : une citation relue
    // par un moteur suspect est exactement ce qu'on veut rouvrir.
    accepter(db, a);
    assert.equal(parMoteur(db, "tesseract").length, 2);
  });

  test("le recensement des moteurs dit combien reste à relire", (ctx) => {
    const db = neuve(ctx);
    const { a } = corpus(db);
    accepter(db, a);
    assert.deepEqual(moteurs(db), [
      { moteur: "autre", versionMoteur: "1.0", citations: 1, aVerifier: 1 },
      { moteur: "tesseract", versionMoteur: "5.3.4", citations: 2, aVerifier: 1 },
    ]);
  });
});

describe("ce que la lecture suit, et ce qu'elle ne survit pas", () => {
  test("une citation supprimée emporte sa lecture", (ctx) => {
    const db = neuve(ctx);
    const v = ocerisee(db, "un texte à supprimer");
    supprimer(db, v, { ecrire: true });
    assert.equal(lecture(db, v), null);
    assert.equal(
      Number((db.prepare("SELECT count(*) AS n FROM ocr_reading").get() as { n: number }).n), 0);
  });

  test("une sauvegarde emporte la marque, et la restauration la retrouve", (ctx) => {
    // Sans elle, une restauration rendrait des textes océrisés impossibles à distinguer
    // de textes relus : la base entière perdrait sa mémoire de ce qui est approchant.
    const db = neuve(ctx);
    const v = ocerisee(db, "τὸ γὰρ αὐτὸ νοεῖν", 0.71);
    const relu = ocerisee(db, "un autre texte");
    accepter(db, relu);

    const cible = neuve(ctx);
    const comptes = restaurer(cible, sauvegarder(db));

    assert.equal(comptes.ocr_reading, 2);
    assert.deepEqual(lecture(cible, v), lecture(db, v));
    assert.equal(aVerifier(cible, v), true);
    assert.equal(lecture(cible, relu)!.relecture, "accepted");
    assert.deepEqual(cible.prepare("PRAGMA foreign_key_check").all(), []);
  });
});
