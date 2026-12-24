// OCR-1 — l'exécutant livré : sa déclaration, sa table des langues, et ce qu'il fait du
// tableau de Tesseract.
//
// Les moteurs eux-mêmes ne sont pas ici : ils pèsent des centaines de mégaoctets et
// l'intégration continue ne les a pas. Ce qui s'éprouve sans eux est ce qui casserait en
// silence — une langue déclarée que la table ne connaît pas, un mot rangé sur la mauvaise
// ligne, une panne rendue en trace d'exception.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { executant } from "../../outils/ocr/contrat.ts";
import { oceriser, ExecutantEnPanne } from "../../outils/ocr/invoquer.ts";
import { dossierTemporaire } from "../temporaire.ts";

const MOTEURS = join(import.meta.dirname, "../../outils/ocr/moteurs");
const exe = executant(join(MOTEURS, "ibid-ocr.json"));

const PYTHON = ["python3", "python"].find(
  (p) => spawnSync(p, ["-c", "import sys; assert sys.version_info >= (3, 10)"]).status === 0);

/** Python manque sur un poste qui n'océrise pas, et ce n'est pas une faute. En intégration
 *  continue, un essai sauté serait un essai perdu sans qu'on le sache. */
function python(ctx: TestContext): string | null {
  if (PYTHON) return PYTHON;
  assert.ok(!process.env["CI"], "Python 3.10 ou plus récent manque à l'intégration continue");
  ctx.skip("Python 3.10 ou plus récent n'est pas installé");
  return null;
}

/** Évalue une expression dans les modules de l'exécutant, et rend sa valeur. */
function evaluer(py: string, programme: string, donnee: unknown): unknown {
  const r = spawnSync(py, ["-B", "-X", "utf8", "-c",
    `import json, sys\nsys.path.insert(0, sys.argv[1])\nd = json.loads(sys.argv[2])\n${programme}`,
    MOTEURS, JSON.stringify(donnee)], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

describe("l'exécutant livré", () => {
  test("se déclare local, et la table connaît exactement les langues qu'il déclare", (ctx) => {
    const py = python(ctx);
    if (!py) return;
    assert.equal(exe.distant, false);
    const table = evaluer(py,
      "from langues import RAPIDOCR, TESSERACT\nprint(json.dumps([*RAPIDOCR, *TESSERACT]))", null) as string[];
    assert.equal(new Set(table).size, table.length, "une langue est dans les deux listes");
    assert.deepEqual([...exe.langues!].sort(), [...table].sort());
  });

  test("choisit le moteur d'après la langue, région et écriture comprises", (ctx) => {
    const py = python(ctx);
    if (!py) return;
    const choix = evaluer(py,
      "from langues import moteur_pour\nprint(json.dumps([moteur_pour(x) for x in d]))",
      ["fr", "en-GB", "de-AT", "de-Latf", "tr", "grc", "sr", "sr-Latn"]);
    assert.deepEqual(choix, [
      ["rapidocr", null], ["rapidocr", null], ["rapidocr", null],
      ["tesseract", "frk+script/Fraktur"], ["tesseract", "tur"], ["tesseract", "grc+lat"],
      ["tesseract", "srp"], ["rapidocr", null],
    ]);
  });

  test("lit deux colonnes l'une après l'autre, et ne touche pas à une seule", (ctx) => {
    const py = python(ctx);
    if (!py) return;
    const ordre = (boites: number[][]) => evaluer(py,
      "from moteur_rapidocr import ordre_de_lecture\nprint(json.dumps(ordre_de_lecture(d)))", boites);
    // [gauche, haut, droite, bas] ; les lignes arrivent de haut en bas, comme RapidOCR les rend.
    const ligne = (n: number, g: number, d: number) => [g, n * 30, d, n * 30 + 20];
    const paire = (n: number) => [ligne(n, 0, 480), ligne(n, 520, 1000)];
    // Un titre, quatre rangées, un titre au milieu, deux rangées : le second titre ferme
    // les colonnes du dessus.
    assert.deepEqual(
      ordre([ligne(0, 300, 700), ...[1, 2, 3, 4].flatMap(paire), ligne(5, 300, 700), ...[6, 7].flatMap(paire)]),
      [0, 1, 3, 5, 7, 2, 4, 6, 8, 9, 10, 12, 11, 13]);
    // Une colonne, avec quelques lignes que RapidOCR a coupées en deux.
    const coupees = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((n) =>
      n % 2 ? [ligne(n, 0, 400), ligne(n, 410, 1000)] : [ligne(n, 0, 1000)]);
    assert.deepEqual(ordre(coupees), coupees.map((_, i) => i));
    // Une table des matières : chaque numéro de page reste au bout de sa ligne.
    const table = [0, 1, 2, 3, 4, 5].flatMap((n) => [ligne(n, 0, 900), ligne(n, 950, 1000)]);
    assert.deepEqual(ordre(table), table.map((_, i) => i));
    assert.deepEqual(ordre([]), []);
  });

  test("range les mots de Tesseract par ligne, avec une confiance de 0 à 1", (ctx) => {
    const py = python(ctx);
    if (!py) return;
    const entete = "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext";
    const mot = (bloc: number, ligne: number, rang: number, conf: number, texte: string) =>
      `5\t1\t${bloc}\t1\t${ligne}\t${rang}\t0\t0\t1\t1\t${conf}\t${texte}`;
    // Le guillemet ouvert et jamais refermé avalerait la suite du tableau si on le lisait
    // comme un CSV ordinaire.
    const tableau = [entete, "4\t1\t1\t1\t1\t0\t0\t0\t1\t1\t-1\t",
      mot(1, 1, 1, 90, '"Все'), mot(1, 1, 2, 80, "люди"), mot(1, 2, 1, 100, "рождаются"),
      mot(2, 1, 1, 50, "12"), mot(2, 1, 2, 95, " ")].join("\n") + "\n";
    const [lignes, confiance] = evaluer(py,
      "from moteur_tesseract import lignes_du_tableau\nprint(json.dumps(lignes_du_tableau(d)))",
      tableau) as [string[], number];
    assert.deepEqual(lignes, ['"Все люди', "рождаются", "12"]);
    assert.ok(Math.abs(confiance - 0.8) < 1e-9);
  });

  test("dit une panne en clair, jamais par une trace d'exception", (ctx) => {
    const py = python(ctx);
    if (!py) return;
    // Sans `langues` déclarées, le noyau laisse passer : c'est l'exécutant qui refuse.
    const sansGarde = { nom: "livré", commande: [py, "-B", join(MOTEURS, "oceriser.py")] };
    assert.throws(
      () => oceriser(sansGarde, "zzz", [{ id: "p1", nom: "p.png", contenu: new Uint8Array([1]) }],
                     { racine: dossierTemporaire("ibid-ocr-moteurs-") }),
      (e: Error) => e instanceof ExecutantEnPanne
        && /aucun moteur n'est réglé pour la langue « zzz »/.test(e.message)
        && !/Traceback/.test(e.message));
  });
});
