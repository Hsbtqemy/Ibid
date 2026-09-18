import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dossierTemporaire } from "../temporaire.ts";
import { profil, valider, livres, ProfilIllisible } from "../../noyau/rendu/profils.ts";
import { espacer, isoler, enBloc, estDroiteAGauche } from "../../noyau/rendu/typographie.ts";

const FR = profil("francais");
const INS = profil("francais-insecables");
const RIEN = profil("aucun");

describe("l'espace avant les signes doubles", () => {
  test("la règle de l'Imprimerie nationale distingue la fine du deux-points", () => {
    // Fine insécable devant `; ! ?`, insécable ordinaire devant `:`.
    assert.equal(espacer("il dit: bonjour", FR), "il dit\u00A0: bonjour");
    assert.equal(espacer("Vraiment?", FR), "Vraiment\u202F?");
    assert.equal(espacer("ainsi; et donc", FR), "ainsi\u202F; et donc");
    assert.equal(espacer("Enfin!", FR), "Enfin\u202F!");
  });

  test("le tout-insécable ne se distingue que sur trois signes", () => {
    assert.equal(espacer("Vraiment?", INS), "Vraiment\u00A0?");
    // Le deux-points prend l'insécable ordinaire dans les DEUX réglages : c'est ce que
    // prescrit l'Imprimerie nationale, donc le seul signe qui met tout le monde
    // d'accord.
    assert.equal(espacer("il dit: bonjour", INS), espacer("il dit: bonjour", FR));
  });

  test("une espace déjà là est remplacée, pas doublée", () => {
    assert.equal(espacer("il dit : bonjour", FR), "il dit\u00A0: bonjour");
    assert.equal(espacer("il dit\u202F: bonjour", FR), "il dit\u00A0: bonjour");
    // Rejouer la règle ne change plus rien : elle est idempotente.
    assert.equal(espacer(espacer("il dit: bonjour", FR), FR), espacer("il dit: bonjour", FR));
  });

  test("ce que la garde protège, et c'est là qu'est tout le risque", () => {
    // Sans la garde, la règle censée embellir abîmait toute adresse citée.
    assert.equal(espacer("voir http://exemple.org/a", FR), "voir http://exemple.org/a");
    assert.equal(espacer("à 14:30", FR), "à 14:30");
    assert.equal(espacer("le ratio 3:1", FR), "le ratio 3:1");
    // Un deux-points collé à sa suite n'est pas une ponctuation de phrase.
    assert.equal(espacer("urn:x:y", FR), "urn:x:y");
  });

  test("le profil qui ne touche à rien ne touche à rien", () => {
    const source = "il dit: bonjour ! Et partit?";
    assert.equal(espacer(source, RIEN), source);
  });
});

describe("les isolants directionnels", () => {
  test("une version droite-à-gauche est encadrée", () => {
    // Collée dans un paragraphe français, une citation hébraïque voit sa ponctuation
    // finale sauter de l'autre côté. Trois caractères invisibles règlent ça.
    assert.equal(isoler("שלום", "he", FR), "\u2068שלום\u2069");
    assert.equal(isoler("سلام", "ar-EG", FR), "\u2068سلام\u2069");
  });

  test("le français ne l'est pas, et le profil peut refuser", () => {
    assert.equal(isoler("bonjour", "fr", FR), "bonjour");
    assert.equal(isoler("שלום", "he", RIEN), "שלום");
  });

  test("c'est la langue qui décide, pas les caractères", () => {
    // Une citation hébraïque peut commencer par un chiffre ou une référence latine.
    assert.ok(estDroiteAGauche("he"));
    assert.ok(estDroiteAGauche("HE-IL"));
    assert.ok(estDroiteAGauche("arc"), "araméen");
    assert.ok(!estDroiteAGauche("fr"));
    assert.ok(!estDroiteAGauche("grc"));
    assert.ok(!estDroiteAGauche(""));
  });
});

describe("le seuil de bloc", () => {
  test("il se compte en caractères, parce que « lignes » n'existe pas ici", () => {
    assert.equal(enBloc("x".repeat(321), FR), true);
    assert.equal(enBloc("x".repeat(320), FR), false);
  });

  test("un seuil nul le désactive", () => {
    assert.equal(enBloc("x".repeat(5000), RIEN), false);
  });
});

describe("les profils, qui sont des fichiers", () => {
  test("ceux qui sont livrés se désignent par leur nom", () => {
    assert.deepEqual(livres(), ["aucun", "francais", "francais-insecables"]);
    assert.equal(profil("francais").espaces, "imprimerie-nationale");
    assert.equal(profil("francais.json").nom, "francais");
  });

  test("un profil reçu d'ailleurs se désigne par le chemin de son fichier", () => {
    // C'est la raison d'être du choix des fichiers : un profil se partage. Un labo,
    // un directeur, une revue peuvent en faire circuler un.
    const d = dossierTemporaire("sitacion-profil-");
    const f = join(d, "revue-x.json");
    writeFileSync(f, JSON.stringify({ nom: "revue-x", espaces: "insecable", seuilBloc: 500 }));
    const p = profil(f);
    assert.equal(p.nom, "revue-x");
    assert.equal(p.espaces, "insecable");
    assert.equal(p.seuilBloc, 500);
    assert.equal(p.isolantsBidi, false, "absent vaut faux, et non « non déclaré »");
  });

  test("ce qu'un profil déclare de faux se dit, au lieu de rendre autrement", () => {
    // Un profil venu d'ailleurs est une ENTRÉE, pas du code : une valeur inconnue qui
    // retomberait en silence sur un défaut produirait un rendu différent de ce que le
    // fichier annonce, et personne ne saurait pourquoi.
    assert.throws(() => valider({ espaces: "fine-partout" }, "x"), (e: unknown) => {
      assert.ok(e instanceof ProfilIllisible);
      assert.match((e as Error).message, /imprimerie-nationale/);
      return true;
    });
    assert.throws(() => valider({ seuilBloc: -1 }, "x"), ProfilIllisible);
    assert.throws(() => valider({ seuilBloc: 3.5 }, "x"), ProfilIllisible);
    assert.throws(() => valider("une chaîne", "x"), ProfilIllisible);
    // `"isolantsBidi": "oui"` retombait en silence sur faux : une citation hébraïque
    // sortait sans isolants alors que le fichier disait le contraire.
    assert.throws(() => valider({ isolantsBidi: "oui" }, "x"), ProfilIllisible);
    assert.throws(() => valider({ isolantsBidi: 1 }, "x"), ProfilIllisible);
    // Absent reste licite, et vaut faux.
    assert.equal(valider({}, "x").isolantsBidi, false);
  });

  test("un nom inconnu renvoie à ce qui existe", () => {
    assert.throws(() => profil("chicago"), (e: unknown) => {
      assert.match((e as Error).message, /Livrés : aucun, francais/);
      return true;
    });
  });

  test("un JSON illisible nomme le fichier", () => {
    const d = dossierTemporaire("sitacion-profil-casse-");
    const f = join(d, "casse.json");
    writeFileSync(f, "{ ceci n'est pas du JSON");
    assert.throws(() => profil(f), (e: unknown) => {
      assert.ok(e instanceof ProfilIllisible);
      assert.match((e as Error).message, /casse\.json/);
      return true;
    });
  });
});
