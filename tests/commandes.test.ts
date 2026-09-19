// INF-1 — les commandes, lancées pour de bon.
//
// Tous les autres essais de ce dépôt portent sur des FONCTIONS. C'est ce qu'il faut, et
// c'est ce qui a permis d'éprouver le noyau avant qu'aucun écran n'existe — mais ça
// laisse un trou, et le 19 septembre l'a montré deux fois dans la même heure.
//
// Le jeu d'essai stockait « p. 273 » là où la convention veut « 273 », et le rendu
// ajoutait son étiquette par-dessus : toute référence sortait « p. p. 273 ». Puis, en
// corrigeant ça, on a vu que ni `trouver` ni `chercher` n'appelaient `annoncerLocator` —
// un emplacement Kindle et une position EPUB sortaient sans dire ce qu'ils étaient.
//
// Aucun des deux ne se voyait autrement qu'en TAPANT la commande et en lisant sa sortie.
// Les fonctions étaient justes ; c'est ce que les commandes en faisaient qui ne l'était
// pas. D'où cette suite, qui les lance comme un utilisateur les lance.
//
// Elle reste volontairement courte : un processus par cas coûte, et ce qu'on cherche ici
// n'est pas la logique — elle est éprouvée ailleurs — mais le fait que la commande
// marche, qu'elle imprime ce qu'elle promet, et qu'elle refuse lisiblement.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { dossierTemporaire } from "./temporaire.ts";

const RACINE = resolve(import.meta.dirname, "..");
const NODE = [
  "--experimental-sqlite", "--disable-warning=ExperimentalWarning",
  "--experimental-strip-types",
];

type Sortie = { code: number; texte: string };

/** Lance une commande du noyau et rend ce qu'elle a écrit, sans jamais lever : un code
 *  de retour non nul EST le résultat pour la moitié de ces cas. */
function commande(chemin: string, ...args: string[]): Sortie {
  try {
    const texte = execFileSync(process.execPath, [...NODE, join(RACINE, chemin), ...args],
                               { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return { code: 0, texte };
  } catch (e) {
    const x = e as { status?: number; stdout?: string; stderr?: string };
    return { code: x.status ?? 1, texte: `${x.stdout ?? ""}${x.stderr ?? ""}` };
  }
}

/** Une base chargée du jeu d'essai et indexée, faite une fois pour toute la suite. */
const base = (() => {
  const chemin = join(dossierTemporaire("sitacion-cmd-"), "t.db");
  commande("noyau/modele/jeu-essai.ts", chemin);
  commande("noyau/modele/indexer.ts", "--base", chemin);
  return chemin;
})();

describe("les commandes de lecture disent ce qu'un locator EST", () => {
  // Le défaut qui a fait écrire cette suite, et le détail qui explique qu'il ait tenu si
  // longtemps : les DEUX fautes s'annulaient dans le seul cas qu'on regarde.
  //
  // Le jeu d'essai stockait « p. 273 » au lieu de « 273 » ; `trouver` affichait le
  // locator nu au lieu de l'annoncer. Une page en sortait donc « p. 273 », juste. Le
  // pendant de cette suite, dans `jeu-essai.test.ts`, épingle la forme STOCKÉE : les
  // deux ensemble sont décisifs, aucun ne l'est seul.
  //
  // Reprendre l'ancien code fait tomber trois de ces quatre cases, et la quatrième est
  // celle-là.
  for (const [nom, chemin] of [
    ["trouver", "noyau/modele/trouver.ts"],
    ["chercher", "noyau/recherche/rechercher.ts"],
  ] as const) {
    test(`${nom} annonce une page « p. », une fois et pas deux`, () => {
      const r = commande(chemin, "--base", base,
                         ...(nom === "chercher" ? ["--texte", "Représente"] : ["Représente"]));
      assert.equal(r.code, 0, r.texte);
      assert.match(r.texte, /p\. 273/);
      assert.doesNotMatch(r.texte, /p\. p\./, "l'étiquette s'ajoute au rendu, pas au stockage");
    });

    test(`${nom} annonce une position EPUB pour ce qu'elle est`, () => {
      const r = commande(chemin, "--base", base,
                         ...(nom === "chercher" ? ["--texte", "calendrier"] : ["calendrier"]));
      assert.equal(r.code, 0, r.texte);
      // Nu, un CFI ressemble à du bruit ; annoncé « p. », il ressemble à une page qu'on
      // ne trouvera jamais. Les deux défauts existaient, un par commande.
      assert.match(r.texte, /EPUB epubcfi/);
      assert.doesNotMatch(r.texte, /p\. epubcfi/);
    });
  }
});

describe("une commande refuse lisiblement, et jamais par une pile d'appels", () => {
  const pile = /^\s+at .*\(file:|^\s+at [A-Za-z]+ \(node:/m;

  test("une base qui ne s'ouvre pas : les seize commandes passent par le même chemin", () => {
    // `baseOuSortir` est ce qui rend ça vrai partout. Il sort du processus, donc il ne
    // s'éprouve qu'en lançant un processus — c'est l'autre raison d'être de cette suite.
    for (const chemin of [
      "noyau/modele/indexer.ts", "noyau/modele/trouver.ts", "noyau/recherche/rechercher.ts",
      "noyau/modele/concepts.ts", "noyau/modele/collections.ts", "noyau/rendu/rendre.ts",
    ]) {
      const r = commande(chemin, "--base", RACINE, "x");
      assert.equal(r.code, 1, `${chemin} : ${r.texte}`);
      assert.match(r.texte, /ne s'ouvre pas comme une base/, chemin);
      assert.doesNotMatch(r.texte, pile, `${chemin} jette sa pile`);
    }
  });

  test("un port qui n'en est pas un, et une sauvegarde absente", () => {
    const p = commande("coques/web/service.ts", "--base", base, "--port", "abc");
    assert.equal(p.code, 2);
    assert.match(p.texte, /n'est pas un port/);
    assert.doesNotMatch(p.texte, pile);

    const s = commande("noyau/modele/sauvegarde.ts", "--base", base,
                       "--depuis", join(RACINE, "nexiste-pas.json"));
    assert.equal(s.code, 1);
    assert.match(s.texte, /aucune sauvegarde/);
    assert.doesNotMatch(s.texte, pile);
  });
});

describe("le chemin heureux des commandes qui écrivent", () => {
  test("saisir, retrouver, corriger, supprimer — de bout en bout", () => {
    const b = join(dossierTemporaire("sitacion-cmd2-"), "t.db");
    const ecrit = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                           "--texte", "une citation saisie par la commande", "--page", "76");
    assert.equal(ecrit.code, 0, ecrit.texte);
    const version = /version\s+(\S+)/.exec(ecrit.texte)?.[1];
    assert.ok(version, ecrit.texte);

    commande("noyau/modele/indexer.ts", "--base", b);
    const lu = commande("noyau/modele/trouver.ts", "--base", b, "saisie par la commande");
    assert.equal(lu.code, 0, lu.texte);
    assert.match(lu.texte, /p\. 76/);

    const corrige = commande("noyau/modele/corriger.ts", "--base", b, "--version", version!,
                             "--texte", "une citation recoupée par la commande");
    assert.equal(corrige.code, 0, corrige.texte);
    assert.match(corrige.texte, /recoupée par la commande/);

    // Sans `--ecrire`, rien ne part : c'est le mode par défaut, et il vaut d'être tenu.
    const annonce = commande("noyau/modele/supprimer.ts", "--base", b, "--version", version!);
    assert.equal(annonce.code, 0, annonce.texte);
    assert.match(commande("noyau/modele/trouver.ts", "--base", b, "recoupée").texte, /recoupée/);

    const efface = commande("noyau/modele/supprimer.ts", "--base", b, "--version", version!,
                            "--ecrire");
    assert.equal(efface.code, 0, efface.texte);
    assert.doesNotMatch(commande("noyau/modele/trouver.ts", "--base", b, "recoupée").texte,
                        /recoupée par la commande/);
  });
});
