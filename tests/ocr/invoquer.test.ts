// OCR-1 — le contrat, éprouvé en LANÇANT de vrais exécutants.
//
// Un contrat qui ne s'éprouve que par ses types ne dit rien : ce qui casse, c'est le
// moment où un programme écrit ailleurs répond autre chose que prévu, ou ne répond pas.
// Les exécutants de ce fichier sont donc de vrais programmes, écrits sur le disque et
// lancés comme un utilisateur les lancerait — l'un rend du texte, un autre ment sur les
// pages, un autre ne rend rien, un autre ne finit jamais.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, readdirSync, existsSync, readFileSync, utimesSync }
  from "node:fs";
import { join } from "node:path";
import { dossierTemporaire } from "../temporaire.ts";
import { validerExecutant, ExecutantIllisible, ContratRompu, type Executant }
  from "../../outils/ocr/contrat.ts";
import {
  oceriser, parLot, ExecutantAbsent, LangueNonPrise, SortieNonConsentie, ExecutantEnPanne,
} from "../../outils/ocr/invoquer.ts";
import { balayer, ouvrirAtelier, dansUnAtelier, NomHorsAtelier, NomDejaPris, PEREMPTION_MS }
  from "../../outils/ocr/atelier.ts";

const BOITE = dossierTemporaire("ibid-ocr-essai-");
const ATELIERS = join(BOITE, "ateliers");
mkdirSync(ATELIERS, { recursive: true });

/** Écrit un vrai exécutant sur le disque, et rend de quoi l'invoquer. Le corps reçoit le
 *  travail lu et rend ce qu'il veut — y compris n'importe quoi. */
function executantQui(nom: string, corps: string, declare: Partial<Executant> = {}): Executant {
  const script = join(BOITE, `${nom}.mjs`);
  writeFileSync(script, `
import { readFileSync, writeFileSync } from "node:fs";
const travail = JSON.parse(readFileSync(process.argv[2], "utf8"));
${corps}
`, "utf8");
  return validerExecutant(
    { nom, commande: [process.execPath, script], ...declare }, `<${nom}>`);
}

const rendLeNomDuFichier = `
writeFileSync(travail.resultat, JSON.stringify({
  format: 1,
  moteur: { nom: "essai", version: "1.0" },
  pages: travail.pages.map((p) => ({ id: p.id, texte: "lu sur " + p.image.split(/[\\\\/]/).pop(), confiance: 0.9 })),
}));
`;

const pages = (n: number) => Array.from({ length: n }, (_, i) => ({
  id: `p${i + 1}`, nom: `page${i + 1}.png`, contenu: new Uint8Array([0x89, 0x50, i]),
}));

const ateliersRestants = () =>
  readdirSync(ATELIERS).filter((d) => d.startsWith("ibid-ocr-"));

describe("un exécutant rend ce qu'on lui demande", () => {
  test("le texte revient, page par page, avec le moteur qui l'a rendu", (ctx) => {
    void ctx;
    const exe = executantQui("simple", rendLeNomDuFichier);
    const r = oceriser(exe, "grc", pages(2), { racine: ATELIERS });
    assert.deepEqual(r.moteur, { nom: "essai", version: "1.0" });
    assert.equal(r.pages.length, 2);
    assert.deepEqual(r.pages.map((p) => p.id), ["p1", "p2"]);
    for (const p of r.pages) assert.ok("texte" in p && p.texte.startsWith("lu sur page"));
  });

  test("la langue attendue part avec le travail", (ctx) => {
    void ctx;
    // Aucun moteur ne devine le grec polytonique : la langue n'est pas un réglage, c'est
    // une partie de la demande, et l'essai le vérifie en la faisant renvoyer telle quelle.
    const exe = executantQui("langue", `
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "essai", version: "1.0" },
  pages: travail.pages.map((p) => ({ id: p.id, texte: "langue=" + travail.langue })),
}));`);
    const r = oceriser(exe, "grc", pages(1), { racine: ATELIERS });
    assert.equal((r.pages[0] as { texte: string }).texte, "langue=grc");
  });

  test("l'ordre des pages rendues n'importe pas : on recolle par identifiant", (ctx) => {
    void ctx;
    // Recoller sur la POSITION attribuerait des citations à la mauvaise page, ce qui ne
    // se voit pas — la pire des pannes pour un outil dont la raison d'être est la
    // référence.
    const exe = executantQui("melange", `
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "essai", version: "1.0" },
  pages: [...travail.pages].reverse().map((p) => ({ id: p.id, texte: "texte de " + p.id })),
}));`);
    const r = oceriser(exe, "fra", pages(3), { racine: ATELIERS });
    for (const p of r.pages) assert.equal((p as { texte: string }).texte, `texte de ${p.id}`);
  });

  test("une page illisible rend un échec nommé, et pas une citation vide", (ctx) => {
    void ctx;
    const exe = executantQui("mixte", `
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "essai", version: "1.0" },
  pages: [ { id: "p1", texte: "du texte" },
           { id: "p2", echec: "page trop floue" },
           { id: "p3", texte: "   " } ],
}));`);
    const r = oceriser(exe, "fra", pages(3), { racine: ATELIERS });
    assert.deepEqual(r.pages.map((p) => ("echec" in p ? "echec" : "texte")),
                     ["texte", "echec", "echec"]);
    // Un texte blanc n'est pas une océrisation : on le requalifie plutôt que de le
    // laisser entrer et passer pour une citation.
    assert.match((r.pages[2] as { echec: string }).echec, /n'a rien lu/);
  });
});

describe("ce que le contrat refuse", () => {
  const casse = (nom: string, corps: string, motif: RegExp) =>
    test(nom, () => {
      const exe = executantQui(nom.replace(/\W+/g, "-"), corps);
      assert.throws(() => oceriser(exe, "fra", pages(2), { racine: ATELIERS }),
                    (e: unknown) => e instanceof ContratRompu && motif.test(String(e)));
    });

  casse("un moteur qui ne se nomme pas", `
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, pages: travail.pages.map((p) => ({ id: p.id, texte: "x" })) }));`,
    /moteur doit être un objet/);

  casse("un moteur sans version", `
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "anonyme", version: "" },
  pages: travail.pages.map((p) => ({ id: p.id, texte: "x" })) }));`,
    /moteur\.version/);

  casse("une page qu'on n'avait pas demandée", `
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "e", version: "1" },
  pages: [...travail.pages.map((p) => ({ id: p.id, texte: "x" })), { id: "p99", texte: "y" }] }));`,
    /n'était pas demandée/);

  casse("une page demandée sans réponse", `
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "e", version: "1" },
  pages: [{ id: "p1", texte: "x" }] }));`,
    /sans réponse/);

  casse("la même page rendue deux fois", `
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "e", version: "1" },
  pages: [{ id: "p1", texte: "x" }, { id: "p1", texte: "y" }, { id: "p2", texte: "z" }] }));`,
    /deux fois/);

  casse("une confiance en pourcentage", `
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "e", version: "1" },
  pages: travail.pages.map((p) => ({ id: p.id, texte: "x", confiance: 87 })) }));`,
    /entre 0 et 1/);

  casse("un texte ET un échec sur la même page", `
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "e", version: "1" },
  pages: travail.pages.map((p) => ({ id: p.id, texte: "x", echec: "y" })) }));`,
    /à la fois un texte et un échec/);

  casse("une clé que le contrat ne connaît pas", `
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "e", version: "1" }, zones: [],
  pages: travail.pages.map((p) => ({ id: p.id, texte: "x" })) }));`,
    /clé inconnue/);

  casse("un format d'une autre version", `
writeFileSync(travail.resultat, JSON.stringify({
  format: 7, moteur: { nom: "e", version: "1" },
  pages: travail.pages.map((p) => ({ id: p.id, texte: "x" })) }));`,
    /format 7/);

  casse("un exécutant qui ne rend rien du tout", "", /sans écrire son résultat/);

  casse("un résultat qui n'est pas du JSON", `
writeFileSync(travail.resultat, "ce n'est pas du JSON");`, /pas du JSON/);
});

describe("un exécutant qui ne répond pas se dit, et ne jette pas sa pile", () => {
  test("absent : la manœuvre est nommée", (ctx) => {
    void ctx;
    const exe = validerExecutant(
      { nom: "fantome", commande: ["ocr-qui-nexiste-pas-du-tout"] }, "<fantome>");
    assert.throws(() => oceriser(exe, "fra", pages(1), { racine: ATELIERS }),
                  (e: unknown) => e instanceof ExecutantAbsent
                    && /introuvable : ocr-qui-nexiste-pas-du-tout/.test(String(e))
                    && /installé et dans le/.test(String(e)));
  });

  test("en panne : ce qu'il a dit sur sa sortie d'erreur est repris", (ctx) => {
    void ctx;
    const exe = executantQui("rale", `
process.stderr.write("le modèle de langue grc n'est pas installé");
process.exit(3);`);
    assert.throws(() => oceriser(exe, "fra", pages(1), { racine: ATELIERS }),
                  (e: unknown) => e instanceof ExecutantEnPanne
                    && /code 3/.test(String(e))
                    && /modèle de langue grc/.test(String(e)));
  });

  test("qui ne finit pas : il est arrêté, et aucune page n'est enregistrée", (ctx) => {
    void ctx;
    const exe = executantQui("eternel", "while (true) {}");
    assert.throws(() => oceriser(exe, "fra", pages(1), { racine: ATELIERS, patience: 700 }),
                  ExecutantEnPanne);
  });
});

describe("ce qui ne se fait pas sans qu'on le dise", () => {
  test("une langue que l'exécutant ne déclare pas savoir lire", (ctx) => {
    void ctx;
    // Le refus le plus utile du lot : un moteur qui lit du grec en croyant lire de
    // l'anglais ne se plaint pas, il rend du latin plausible.
    const exe = executantQui("anglophone", rendLeNomDuFichier, { langues: ["en", "fr"] });
    assert.throws(() => oceriser(exe, "grc", pages(1), { racine: ATELIERS }),
                  (e: unknown) => e instanceof LangueNonPrise && /ne déclare pas savoir lire grc/.test(String(e)));
    // Et l'étiquette se compare sur sa base : `fr-CA` passe là où `fr` est déclaré.
    assert.doesNotThrow(() => oceriser(exe, "fr-CA", pages(1), { racine: ATELIERS }));
    // Le piège qui attend tout le monde : déclarer les codes du MOTEUR au lieu des
    // étiquettes de la base. Le message le dit, parce que le refus seul ferait chercher.
    const troisLettres = executantQui("tesseractien", rendLeNomDuFichier, { langues: ["fra"] });
    assert.throws(() => oceriser(troisLettres, "fr", pages(1), { racine: ATELIERS }),
                  (e: unknown) => e instanceof LangueNonPrise && /BCP 47/.test(String(e)));
  });

  test("un exécutant distant, tant qu'on ne l'a pas accepté", (ctx) => {
    void ctx;
    const exe = executantQui("ailleurs", rendLeNomDuFichier, { distant: true });
    assert.throws(() => oceriser(exe, "fra", pages(1), { racine: ATELIERS }),
                  (e: unknown) => e instanceof SortieNonConsentie
                    && /ne se prend jamais tout seul/.test(String(e)));
    assert.doesNotThrow(
      () => oceriser(exe, "fra", pages(1), { racine: ATELIERS, jAccepteQueCaSorte: true }));
  });

  test("un exécutant local n'a rien à demander", (ctx) => {
    void ctx;
    const exe = executantQui("ici", rendLeNomDuFichier);
    assert.doesNotThrow(() => oceriser(exe, "fra", pages(1), { racine: ATELIERS }));
  });
});

describe("l'atelier ne laisse rien derrière lui", () => {
  test("ni après une réussite, ni après un échec, ni après une panne", (ctx) => {
    void ctx;
    const bon = executantQui("propre", rendLeNomDuFichier);
    const mauvais = executantQui("sale", `writeFileSync(travail.resultat, "{");`);
    const absent = validerExecutant({ nom: "x", commande: ["rien-du-tout-ici"] }, "<x>");

    oceriser(bon, "fra", pages(1), { racine: ATELIERS });
    assert.throws(() => oceriser(mauvais, "fra", pages(1), { racine: ATELIERS }));
    assert.throws(() => oceriser(absent, "fra", pages(1), { racine: ATELIERS }));

    assert.deepEqual(ateliersRestants(), [],
                     "une garantie qui ne vaut que dans le cas nominal n'en est pas une");
  });

  test("ni quand le corps de l'atelier lève", (ctx) => {
    void ctx;
    assert.throws(() => dansUnAtelier(() => { throw new Error("au milieu"); }, ATELIERS),
                  /au milieu/);
    assert.deepEqual(ateliersRestants(), []);
  });

  test("fermer deux fois n'est pas une erreur", (ctx) => {
    void ctx;
    const a = ouvrirAtelier(ATELIERS);
    a.fermer();
    assert.doesNotThrow(() => a.fermer());
    assert.throws(() => a.deposer("x.png", new Uint8Array([1])), /est fermé/);
  });

  test("le fichier qu'on DÉSIGNE n'est jamais touché", (ctx) => {
    void ctx;
    // La distinction qui commande tout : l'atelier retire ce qu'il a créé, et rien
    // d'autre. Supprimer le fichier de quelqu'un pour honorer une promesse qui ne le
    // concernait pas serait pire que de ne rien promettre.
    const photo = join(BOITE, "photo-a-moi.png");
    writeFileSync(photo, new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
    const exe = executantQui("designe", rendLeNomDuFichier);
    oceriser(exe, "fra", [{ id: "p1", chemin: photo }], { racine: ATELIERS });
    assert.ok(existsSync(photo), "le fichier d'origine a disparu");
    assert.equal(readFileSync(photo).length, 4, "et il n'a pas été modifié");
    assert.deepEqual(ateliersRestants(), []);
  });

  test("un atelier abandonné par un processus mort est balayé — par l'ÂGE", (ctx) => {
    void ctx;
    // Par l'âge et non par le pid : après un redémarrage, le système redistribue les
    // numéros, et un dossier abandonné se ferait passer pour vivant à cause d'un
    // processus qui n'a rien à voir. C'est la leçon du verrou de la coque, payée une fois.
    const vieux = ouvrirAtelier(ATELIERS);
    const frais = ouvrirAtelier(ATELIERS);
    const jadis = (Date.now() - PEREMPTION_MS - 60_000) / 1000;
    utimesSync(vieux.chemin, jadis, jadis);

    assert.equal(balayer(ATELIERS), 1);
    assert.ok(!existsSync(vieux.chemin), "l'abandonné devait partir");
    assert.ok(existsSync(frais.chemin), "le vivant devait rester");
    frais.fermer();
  });

  test("deux pages du même nom ne s'écrasent pas", (ctx) => {
    void ctx;
    // Deux pages prises dans deux dossiers s'appellent très souvent pareil. La première
    // version les écrasait l'une l'autre : les deux entrées du travail pointaient le même
    // fichier, et une page recevait le texte de l'autre — une citation attribuée à la
    // mauvaise page, par la porte que le recollement par identifiant devait fermer.
    const a = join(BOITE, "dossierA"); const b = join(BOITE, "dossierB");
    mkdirSync(a, { recursive: true }); mkdirSync(b, { recursive: true });
    writeFileSync(join(a, "page.png"), "AAA");
    writeFileSync(join(b, "page.png"), "BBB");

    dansUnAtelier((at) => {
      const x = at.copier(join(a, "page.png"));
      const y = at.copier(join(b, "page.png"));
      assert.notEqual(x, y);
      assert.equal(readFileSync(x, "utf8"), "AAA");
      assert.equal(readFileSync(y, "utf8"), "BBB");
    }, ATELIERS);

    // Et celui qu'on NOMME est refusé plutôt que renommé : c'est l'appelant qui a choisi
    // le nom, donc c'est lui qui se trompe.
    dansUnAtelier((at) => {
      at.deposer("page.png", new Uint8Array([1]));
      assert.throws(() => at.deposer("page.png", new Uint8Array([2])), NomDejaPris);
    }, ATELIERS);
  });

  test("le contrat refuse deux pages de même identifiant", (ctx) => {
    void ctx;
    const exe = executantQui("jumelles", rendLeNomDuFichier);
    assert.throws(() => oceriser(exe, "fra", [
      { id: "p1", nom: "a.png", contenu: new Uint8Array([1]) },
      { id: "p1", nom: "b.png", contenu: new Uint8Array([2]) },
    ], { racine: ATELIERS }), /même identifiant/);
  });

  test("un nom de fichier ne sort pas de l'atelier", (ctx) => {
    void ctx;
    dansUnAtelier((a) => {
      // Refusé, et non nettoyé : `basename("../dehors.png")` rend « dehors.png », donc un
      // nettoyage silencieux écrirait un fichier que l'appelant n'a pas demandé.
      for (const nom of ["../dehors.png", "/etc/passwd", "sous/dossier.png", "..", ".", ""])
        assert.throws(() => a.deposer(nom, new Uint8Array([1])), NomHorsAtelier,
                      `${nom} accepté à tort`);
      assert.doesNotThrow(() => a.deposer("page1.png", new Uint8Array([1])));
    }, ATELIERS);
  });
});

describe("la déclaration d'un exécutant", () => {
  test("une commande écrite comme une ligne à découper est refusée", () => {
    // Un chemin avec une espace, une apostrophe dans un nom de dossier, et une ligne
    // découpée sur les blancs invoque autre chose que ce qu'on croyait.
    assert.throws(
      () => validerExecutant({ nom: "x", commande: "python3 /chemin/ocr.py" }, "<x>"),
      (e: unknown) => e instanceof ExecutantIllisible && /LISTE d'arguments/.test(String(e)));
  });

  test("une clé mal tapée est refusée, pas ignorée", () => {
    // La leçon des profils de rendu : le module refusait les VALEURS fausses et acceptait
    // les NOMS faux, de sorte qu'une faute de frappe laissait le défaut s'appliquer
    // pendant que le fichier déclarait autre chose.
    assert.throws(() => validerExecutant({ nom: "x", commande: ["y"], langue: ["grc"] }, "<x>"),
                  (e: unknown) => e instanceof ExecutantIllisible && /clé inconnue — langue/.test(String(e)));
    assert.throws(() => validerExecutant({ nom: "x", commande: ["y"], distant: "oui" }, "<x>"),
                  ExecutantIllisible);
  });

  test("ce qui est bien formé passe, et ne gagne rien au passage", () => {
    assert.deepEqual(validerExecutant({ nom: "x", commande: ["y", "z"] }, "<x>"),
                     { nom: "x", commande: ["y", "z"] });
  });
});

describe("un lot reprend là où il s'est arrêté", () => {
  // Un moteur meurt sur une page — un JPEG tronqué, une image trop grande pour sa
  // mémoire — et l'invocation entière ne rend rien. Sur quarante pages photographiées en
  // salle de lecture, c'est trente-neuf pages perdues pour une.
  const tueSur = (nom: string, quelle: string) => executantQui(nom, `
if (travail.pages.some((p) => p.id === "${quelle}") && travail.pages.length > 1) process.exit(9);
if (travail.pages.some((p) => p.id === "${quelle}")) { process.stderr.write("JPEG tronqué"); process.exit(9); }
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "essai", version: "1.0" },
  pages: travail.pages.map((p) => ({ id: p.id, texte: "lu " + p.id })),
}));`);

  test("une page qui tue le moteur ne perd pas les autres", (ctx) => {
    void ctx;
    const r = parLot(tueSur("fragile", "p3"), "fra", pages(5), { racine: ATELIERS });
    assert.deepEqual(r.pages.map((p) => ("echec" in p ? "echec" : p.texte)),
                     ["lu p1", "lu p2", "echec", "lu p4", "lu p5"]);
    // L'échec est NOMMÉ : ce que l'exécutant a dit sur sa sortie d'erreur.
    assert.match((r.pages[2] as { echec: string }).echec, /JPEG tronqué/);
    assert.deepEqual(r.moteur, { nom: "essai", version: "1.0" });
    assert.deepEqual(ateliersRestants(), []);
  });

  test("le cas normal ne coûte qu'une invocation", (ctx) => {
    void ctx;
    // La reprise ne se paie que quand elle sert : un lot qui passe passe d'un coup.
    const compteur = join(BOITE, "invocations.txt");
    writeFileSync(compteur, "", "utf8");
    const exe = executantQui("compteur", `
import { appendFileSync } from "node:fs";
appendFileSync(${JSON.stringify(compteur)}, "x");
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "essai", version: "1.0" },
  pages: travail.pages.map((p) => ({ id: p.id, texte: "lu" })),
}));`);
    parLot(exe, "fra", pages(4), { racine: ATELIERS });
    assert.equal(readFileSync(compteur, "utf8").length, 1);
  });

  test("si rien ne passe, l'erreur d'origine remonte entière", (ctx) => {
    void ctx;
    // Quarante échecs identiques apprennent moins qu'une panne nommée une fois.
    const exe = executantQui("mort", `process.stderr.write("modèle absent"); process.exit(4);`);
    assert.throws(() => parLot(exe, "fra", pages(3), { racine: ATELIERS }),
                  (e: unknown) => e instanceof ExecutantEnPanne && /modèle absent/.test(String(e)));
    assert.deepEqual(ateliersRestants(), []);
  });

  test("ce qui est refusé AVANT l'invocation ne se rejoue pas page par page", (ctx) => {
    void ctx;
    // La langue, la sortie non consentie, l'exécutant absent valent pour toutes les
    // pages : les réessayer une à une serait quarante fois le même refus.
    const exe = executantQui("anglais", rendLeNomDuFichier, { langues: ["en"] });
    assert.throws(() => parLot(exe, "grc", pages(5), { racine: ATELIERS }), LangueNonPrise);
    const distant = executantQui("dehors", rendLeNomDuFichier, { distant: true });
    assert.throws(() => parLot(distant, "fra", pages(5), { racine: ATELIERS }), SortieNonConsentie);
    const absent = validerExecutant({ nom: "x", commande: ["rien-ici"] }, "<x>");
    assert.throws(() => parLot(absent, "fra", pages(5), { racine: ATELIERS }), ExecutantAbsent);
  });

  test("un exécutant qui change d'identité au milieu du lot est refusé", (ctx) => {
    void ctx;
    // « Un texte océrisé sans savoir par quoi est un texte qu'on ne saura jamais
    // réexaminer. » Deux moteurs dans un même lot rendraient ce savoir faux.
    const exe = executantQui("caméléon", `
if (travail.pages.length > 1) process.exit(9);
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "essai", version: travail.pages[0].id === "p2" ? "2.0" : "1.0" },
  pages: travail.pages.map((p) => ({ id: p.id, texte: "lu" })),
}));`);
    assert.throws(() => parLot(exe, "fra", pages(3), { racine: ATELIERS }),
                  (e: unknown) => e instanceof ContratRompu && /changé d'identité/.test(String(e)));
  });

  test("une reprise ne recopie pas les images déjà posées", (ctx) => {
    void ctx;
    // Vu en conduisant la commande, pas en relisant : les noms affichés sautaient de 003
    // à 004. La carte des images était créée au moment de la reprise, donc la première
    // tentative copiait dans son coin, et chaque page finissait DEUX fois dans l'atelier.
    let vues: string[] = [];
    const exe = executantQui("recopie", `
if (travail.pages.length > 1) process.exit(9);
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "essai", version: "1.0" },
  pages: [{ id: travail.pages[0].id, texte: travail.pages[0].image }],
}));`);
    const r = dansUnAtelier((a) => {
      const fait = parLot(exe, "fra", pages(3), { dans: a });
      vues = readdirSync(a.chemin).filter((f) => f.endsWith(".png"));
      return fait;
    }, ATELIERS);
    assert.equal(vues.length, 3, `l'atelier portait ${vues.join(", ")}`);
    // Et chaque page a bien été lue sur SON image.
    for (let i = 0; i < 3; i++)
      assert.match((r.pages[i] as { texte: string }).texte, new RegExp(`page${i + 1}\\.png$`));
  });

  test("une reprise ne mélange pas les résultats de deux invocations", (ctx) => {
    void ctx;
    // Le piège que la reprise crée, et qu'il fallait fermer avant de l'écrire : plusieurs
    // invocations dans le MÊME atelier. Avec un nom de fichier fixe, celle qui meurt sans
    // rien écrire laisse le résultat de la précédente en place, et la relecture le prend
    // pour le sien — une page recevrait le texte d'une autre.
    const exe = executantQui("muet", `
if (travail.pages.length > 1) process.exit(9);
if (travail.pages[0].id === "p2") process.exit(9);   // meurt SANS écrire
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "essai", version: "1.0" },
  pages: [{ id: travail.pages[0].id, texte: "texte de " + travail.pages[0].id }],
}));`);
    const r = parLot(exe, "fra", pages(3), { racine: ATELIERS });
    assert.equal((r.pages[0] as { texte: string }).texte, "texte de p1");
    assert.ok("echec" in r.pages[1]!, "p2 doit être un échec, pas le texte de p1");
    assert.equal((r.pages[2] as { texte: string }).texte, "texte de p3");
  });
});

