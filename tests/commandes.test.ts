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
import { spawnSync } from "node:child_process";
import { writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { dossierTemporaire } from "./temporaire.ts";
import { readFileSync } from "node:fs";
import { lireZip } from "../noyau/rendu/zip.ts";
import { ouvrir, migrer } from "../noyau/modele/migrer.ts";
import { creerCloze } from "../noyau/memo/cartes.ts";
import { creerCollection, citer } from "../noyau/modele/collections.ts";

const passageDe = (db: ReturnType<typeof ouvrir>, version: string): string =>
  String((db.prepare("SELECT passage_id p FROM text_version WHERE id = ?")
    .get(version) as { p: string }).p);

const RACINE = resolve(import.meta.dirname, "..");

/** Une pile d'appels dans la sortie d'une commande : un outil qui jette ses entrailles
 *  n'apprend rien à qui s'en sert. */
const PILE = /^\s+at .*\(file:|^\s+at [A-Za-z]+ \(node:/m;

/** L'éditeur que la commande d'océrisation ouvrira. Posé dans l'environnement des
 *  sous-processus plutôt que dans celui-ci : un essai qui change `process.env` le change
 *  pour toute la suite, et la suite tourne en parallèle. */
const editeurPose: Record<string, string> = {};
/** Les drapeaux passés aux sous-processus. `--experimental-sqlite` et
 *  `--experimental-strip-types` n'y sont plus : sur le plancher annoncé — Node 22.18 —
 *  `node:sqlite` se charge et le TypeScript se dépouille sans eux. Un drapeau
 *  expérimental n'est pas gratuit quand il devient inutile : le jour où Node le retire,
 *  il ne devient pas sans effet, il devient `node: bad option` et la commande meurt
 *  avant d'avoir commencé. */
const NODE = ["--disable-warning=ExperimentalWarning"];

type Sortie = { code: number; texte: string };

/** Lance une commande du noyau et rend ce qu'elle a écrit, sans jamais lever : un code
 *  de retour non nul EST le résultat pour la moitié de ces cas. */
function commande(chemin: string, ...args: string[]): Sortie {
  // LES DEUX SORTIES, ET DANS LES DEUX CAS. La version d'avant se servait
  // d'`execFileSync`, qui ne rend que `stdout` quand la commande réussit : tout ce qu'une
  // commande dit à côté de son résultat — un avis, un avertissement, « cette base
  // n'existait pas » — était invisible d'ici. Le harnais couvrait donc exactement ce qui
  // échoue, et rien de ce qui alerte. Un avertissement qu'aucun essai ne peut voir est un
  // avertissement qu'on peut perdre sans s'en apercevoir, et c'est arrivé.
  //
  // `stderr` D'ABORD : c'est l'ordre où ça sort à l'écran, l'avis précédant le résultat
  // qu'il qualifie.
  const r = spawnSync(process.execPath, [...NODE, join(RACINE, chemin), ...args],
                      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
                        env: { ...process.env, ...editeurPose } });
  return { code: r.status ?? 1, texte: `${r.stderr ?? ""}${r.stdout ?? ""}` };
}

/** Une base chargée du jeu d'essai et indexée, faite une fois pour toute la suite. */
const base = (() => {
  const chemin = join(dossierTemporaire("ibid-cmd-"), "t.db");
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
      assert.doesNotMatch(r.texte, PILE, `${chemin} jette sa pile`);
    }
  });

  test("« relire » retrouve les citations d'un document, et refuse lisiblement", () => {
    const d = dossierTemporaire("ibid-relire-");
    const doc = join(d, "chapitre.docx");
    // Un document écrit par nous, relu par la commande : le tour complet, en processus.
    const r0 = commande("noyau/rendu/rendre.ts", "--base", base, "--docx", doc, "Représente");
    assert.equal(r0.code, 0, r0.texte);

    const r = commande("noyau/rendu/relire.ts", doc);
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /citation\(s\)/);
    assert.doesNotMatch(r.texte, PILE);

    // Sans style, la référence est minimale et ne porte aucun champ : le relevé doit le
    // dire par un compte nul, et non par une erreur.
    assert.match(r.texte, /0 citation\(s\)/);

    // Et un fichier qui n'est pas une archive se dit, sans pile d'appels.
    const pas = commande("noyau/rendu/relire.ts", join(RACINE, "package.json"));
    assert.equal(pas.code, 1);
    assert.match(pas.texte, /n'est pas une archive ZIP/);
    assert.doesNotMatch(pas.texte, PILE);

    // Sans argument, l'usage.
    const nu = commande("noyau/rendu/relire.ts");
    assert.equal(nu.code, 2);
    assert.match(nu.texte, /usage : relire/);
  });

  test("« --index » écrit une annexe dont chaque renvoi désigne un signet POSÉ", () => {
    // Le tour complet, en processus : trois modules se passent un nom de signet —
    // `sortie.ts` le donne à la citation, `docx.ts` le pose, `passages-cites.ts` le
    // vise —, et si l'un des trois change d'avis, Word écrit « Erreur ! Signet non
    // défini » sans que rien ici ne s'en aperçoive. Aucun essai ne tenait cette couture.
    const d = dossierTemporaire("ibid-index-");
    const doc = join(d, "annexe.docx");
    // « e » attrape cinq citations du jeu d'essai. Avant la version 5 de la règle de
    // pliage, cet essai cherchait « … », qui attrapait les trois versions de la
    // caverne ; la ponctuation étant devenue une espace, une requête faite de la seule
    // ponctuation ne cherche plus rien — et la commande le DIT désormais. Le cas du même
    // passage plusieurs fois est tenu par l'essai de `--collection`, plus haut, et par
    // les essais de fonctions.
    const r = commande("noyau/rendu/rendre.ts", "--base", base, "--index", "--docx", doc, "e");
    assert.equal(r.code, 0, r.texte);

    // Et la requête qui ne cherche rien se distingue de l'absence de résultat.
    const muette = commande("noyau/rendu/rendre.ts", "--base", base, "…");
    assert.notEqual(muette.code, 0);
    assert.match(muette.texte, /absence de requête/);
    assert.doesNotMatch(muette.texte, PILE);

    // Notre propre lecteur : ce qu'on éprouve ici est la COUTURE, pas le format — et un
    // essai sauté sur une machine sans `unzip` ne garde rien.
    const parties = lireZip(readFileSync(doc));
    const texte = (nom: string) =>
      new TextDecoder().decode(parties.get(nom) ?? new Uint8Array());
    const xml = texte("word/document.xml");
    const poses = [...xml.matchAll(/w:name="(ibid_cit_\d+)"/g)].map((m) => m[1]!);
    const vises = [...xml.matchAll(/PAGEREF (ibid_cit_\d+)/g)].map((m) => m[1]!);
    assert.ok(vises.length > 0, "aucun renvoi : l'annexe est vide");
    assert.deepEqual(vises.filter((n) => !poses.includes(n)), [],
                     "un renvoi désigne un signet que le document ne pose pas");

    // Autant de renvois AFFICHÉS que de citations dans le document. On compte ceux qui
    // portent `\h` : les renvois suivants sont des champs `IF` comparant deux pages, et
    // leurs opérandes sont des PAGEREF sans lien.
    assert.equal([...xml.matchAll(/PAGEREF \S+ \\h/g)].length, poses.length);

    // L'annexe commence sur une page, et tout style qu'elle nomme est défini.
    assert.match(xml, /<w:pageBreakBefore\/>/);
    const styles = texte("word/styles.xml");
    for (const nom of new Set([...xml.matchAll(/<w:pStyle w:val="([^"]+)"/g)].map((m) => m[1]!)))
      assert.match(styles, new RegExp(`w:styleId="${nom}"`), `« ${nom} » n'est pas défini`);
  });

  test("« --suite » sans style le dit, au lieu de ne rien faire", () => {
    // Le mot ne porte que sur la référence : sans style, il n'y a pas de référence à
    // reprendre, donc pas d'« Ibid. » possible. Demander une suite et recevoir des
    // citations indépendantes sans un mot, c'est le silence qu'on chasse partout
    // ailleurs — et il ne se voit qu'en TAPANT la commande.
    const r = commande("noyau/rendu/rendre.ts", "--base", base, "--suite", "Représente");
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /« --suite » demande un style/);
    assert.match(r.texte, /--style NOM/, "la manœuvre à faire est nommée");
    assert.match(r.texte, /Représente-toi/, "et la citation sort quand même");
    assert.doesNotMatch(r.texte, PILE);

    // Avec `--brut`, c'est l'autre mot qui explique : les deux s'excluent.
    const brut = commande("noyau/rendu/rendre.ts", "--base", base, "--suite", "--brut",
                          "Représente");
    assert.match(brut.texte, /« --brut » ne rend que le texte/);
  });

  test("un port qui n'en est pas un, et une sauvegarde absente", () => {
    const p = commande("coques/web/service.ts", "--base", base, "--port", "abc");
    assert.equal(p.code, 2);
    assert.match(p.texte, /n'est pas un port/);
    assert.doesNotMatch(p.texte, PILE);

    const s = commande("noyau/modele/sauvegarde.ts", "--base", base,
                       "--depuis", join(RACINE, "nexiste-pas.json"));
    assert.equal(s.code, 1);
    assert.match(s.texte, /aucune sauvegarde/);
    assert.doesNotMatch(s.texte, PILE);
  });
});

describe("créer une base ne se fait jamais en silence", () => {
  // Le défaut tel qu'il s'est produit, sur une vraie machine : `--base ibid.db` dans un
  // dossier où la base s'appelait encore `sitacion.db`. SQLite crée le fichier qu'on lui
  // nomme, la commande a répondu « 0 citation(s) », et huit citations dormaient à côté.
  // Pas d'erreur, pas de perte — seulement un outil qui a l'air de mentir.
  //
  // Le garde du renommage existait, et ne couvrait que le DÉFAUT ; l'avertissement pour
  // une base NOMMÉE existait aussi, et n'était porté que par neuf commandes sur dix-sept.
  // Une règle qui dépend de la porte empruntée n'est pas une règle.
  const salle = () => dossierTemporaire("ibid-neuve-");

  test("une base qui n'existait pas le dit, quelle que soit la commande", () => {
    const d = salle();
    const cas = [
      ["noyau/modele/sauvegarde.ts", "--vers", join(d, "s.json")],
      ["noyau/modele/trouver.ts", "quoi que ce soit"],
      ["noyau/modele/indexer.ts"],
    ] as const;
    for (const [i, [chemin, ...args]] of cas.entries()) {
      // Un nom par cas, et par son RANG : deux noms de commande de même longueur
      // donnaient le même fichier, le second trouvait la base du premier, et l'essai
      // tombait sur une faute qui était la sienne.
      const r = commande(chemin, "--base", join(d, `${i}.db`), ...args);
      assert.match(r.texte, /n'existait pas : une base VIDE/, chemin);
      assert.doesNotMatch(r.texte, PILE, chemin);
    }
  });

  test("et il nomme la manœuvre quand l'ancienne base est dans le même dossier", () => {
    const d = salle();
    writeFileSync(join(d, "sitacion.db"), "");
    const r = commande("noyau/modele/trouver.ts", "--base", join(d, "ibid.db"), "mimèsis");
    assert.match(r.texte, /sitacion\.db est dans ce dossier/);
    // Dans la langue du système : `mv` n'existe pas sous `cmd`, et c'est exactement là
    // que le cas s'est produit.
    assert.match(r.texte, process.platform === "win32"
      ? /ren sitacion\.db ibid\.db/ : /mv sitacion\.db ibid\.db/);
  });

  test("une base qui existe déjà ne dit rien", () => {
    const d = salle();
    const b = join(d, "t.db");
    commande("noyau/modele/saisie.ts", "--base", b, "--sans-source", "--texte", "un texte");
    const r = commande("noyau/modele/trouver.ts", "--base", b, "un texte");
    assert.doesNotMatch(r.texte, /n'existait pas/);
    assert.match(r.texte, /un texte/);
  });
});

describe("le chemin heureux des commandes qui écrivent", () => {
  test("« migrer » crée la base qu'on lui nomme, et le dit", () => {
    // La première commande du README. Un `await import` de haut niveau la faisait attendre
    // sur un module qui l'attendait : code 13, aucune base, et « unsettled top-level
    // await » pour seule explication — depuis le 19 septembre, sans qu'aucun essai le voie,
    // parce que toutes les autres commandes migrent d'elles-mêmes.
    const b = join(dossierTemporaire("ibid-migrer-"), "neuve.db");
    const r = commande("noyau/modele/migrer.ts", b);
    assert.equal(r.code, 0, r.texte);
    assert.ok(existsSync(b), "la base existe");
    assert.match(r.texte, /appliquées : 001-initial/);
    assert.match(commande("noyau/modele/migrer.ts", b).texte, /à jour, rien à faire/);
  });

  test("« migrer --help » donne le mode d'emploi, et ne crée aucune base", () => {
    // Trouvé sur la machine de l'auteur : la commande prenait « --help » pour rien, et
    // créait ibid.db dans le dossier courant sans le dire.
    const d = dossierTemporaire("ibid-migrer-aide-");
    const ici = (...a: string[]) => {
      const r = spawnSync(process.execPath, [...NODE, join(RACINE, "noyau/modele/migrer.ts"), ...a],
                          { encoding: "utf8", cwd: d });
      return { code: r.status ?? 1, texte: `${r.stderr ?? ""}${r.stdout ?? ""}` };
    };
    const r = ici("--help");
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /usage : migrer/);
    assert.deepEqual(readdirSync(d), []);
    const faute = ici("--bsae", join(d, "x.db"));
    assert.equal(faute.code, 2, faute.texte);
    assert.match(faute.texte, /option inconnue : --bsae/);
    assert.deepEqual(readdirSync(d), []);
    const b = join(d, "nommee.db");
    const n = commande("noyau/modele/migrer.ts", `--base=${b}`);
    assert.equal(n.code, 0, n.texte);
    assert.match(n.texte, /base créée/);
    assert.ok(existsSync(b));
  });

  test("saisir, retrouver, corriger, supprimer — de bout en bout", () => {
    const b = join(dossierTemporaire("ibid-cmd2-"), "t.db");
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

  test("ranger --retirer : le geste vers lequel supprimer renvoie existe, et annonce avant d'écrire", () => {
    const b = join(dossierTemporaire("ibid-cmd-retirer-"), "t.db");
    const ecrit = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                           "--texte", "une citation employée dans un travail", "--langue", "fr");
    assert.equal(ecrit.code, 0, ecrit.texte);
    const version = /version\s+(\S+)/.exec(ecrit.texte)?.[1]!;
    assert.equal(commande("noyau/modele/collections.ts", "--base", b, "--dans", "chapitre II",
                          "--version", version, "--claim", "ce qu'elle établit").code, 0);

    // Le refus de `supprimer` nomme le geste, et ce geste marche.
    const refus = commande("noyau/modele/supprimer.ts", "--base", b, "--version", version, "--ecrire");
    assert.equal(refus.code, 1, refus.texte);
    assert.match(refus.texte, /ranger -- --retirer/);

    const liste = commande("noyau/modele/collections.ts", "--base", b, "--usages", "--version", version);
    assert.equal(liste.code, 0, liste.texte);
    const usage = /^\s+(\S{26})\s+\[chapitre II\]/m.exec(liste.texte)?.[1];
    assert.ok(usage, `la liste porte l'identifiant à viser :\n${liste.texte}`);

    const annonce = commande("noyau/modele/collections.ts", "--base", b, "--retirer", usage!);
    assert.equal(annonce.code, 0, annonce.texte);
    assert.match(annonce.texte, /Partiraient avec l'usage/);
    assert.match(annonce.texte, /ce qu'elle établit/);
    assert.match(annonce.texte, /Rien n'a été retiré/);
    assert.match(commande("noyau/modele/collections.ts", "--base", b, "--contenu", "chapitre II").texte,
                 /1 usage\(s\)/);

    const retire = commande("noyau/modele/collections.ts", "--base", b, "--retirer", usage!, "--ecrire");
    assert.equal(retire.code, 0, retire.texte);
    assert.match(retire.texte, /Retiré\./);
    assert.match(commande("noyau/modele/collections.ts", "--base", b, "--contenu", "chapitre II").texte,
                 /0 usage\(s\)/);
    // Et la citation, libérée, se supprime.
    assert.equal(commande("noyau/modele/supprimer.ts", "--base", b, "--version", version, "--ecrire").code, 0);

    // Un identifiant inconnu se dit, sans pile, et nomme la liste où le trouver.
    const inconnu = commande("noyau/modele/collections.ts", "--base", b, "--retirer", "PAS_UN_USAGE");
    assert.equal(inconnu.code, 1);
    assert.match(inconnu.texte, /aucun usage PAS_UN_USAGE/);
    assert.match(inconnu.texte, /ranger --usages/);
    assert.doesNotMatch(inconnu.texte, PILE);
  });

  test("la traductrice entre par les deux portes, et sort avec la citation", () => {
    const b = join(dossierTemporaire("ibid-cmd-trad-"), "t.db");
    const grec = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--texte", "τὸ γὰρ αὐτὸ νοεῖν ἐστίν τε καὶ εἶναι", "--langue", "grc");
    assert.equal(grec.code, 0, grec.texte);
    const version = /version\s+(\S+)/.exec(grec.texte)?.[1]!;

    // Par `versionner` : la traduction du grec, avec qui l'a faite.
    const trad = commande("noyau/modele/versionner.ts", "--base", b, "--version", version,
                          "--langue", "fr", "--texte", "car c'est le même, penser et être",
                          "--traducteur", "Beaufret, Jean");
    assert.equal(trad.code, 0, trad.texte);
    assert.match(trad.texte, /trad\. Beaufret, Jean/);

    // Par `citer` : une traduction saisie seule, le cas courant.
    const seule = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                           "--texte", "une traduction entrée seule", "--langue", "fr",
                           "--role", "translation", "--traducteur", "Bréan, Simon",
                           "--traducteur-tri", "Bréan, Simon");
    assert.equal(seule.code, 0, seule.texte);
    assert.match(seule.texte, /^trad\.\s+Bréan, Simon$/m);

    // Et elle sort avec la citation, partout où la source s'affiche.
    commande("noyau/modele/indexer.ts", "--base", b);
    const lu = commande("noyau/modele/trouver.ts", "--base", b, "entrée seule");
    assert.match(lu.texte, /trad\. Bréan, Simon/);

    // Un original qui nommerait un traducteur est refusé, nommément, sans pile.
    const refus = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                           "--texte", "un original", "--langue", "grc", "--traducteur", "X");
    assert.notEqual(refus.code, 0);
    assert.match(refus.texte, /un original n'a pas de traducteur/);
    assert.doesNotMatch(refus.texte, PILE);
  });

  test("chercher par auteur et par œuvre, séparément, sur le jeu d'essai", () => {
    // Platon a une œuvre au jeu d'essai, Homère une autre : deux questions, deux listes.
    const platon = commande("noyau/recherche/rechercher.ts", "--base", base, "--auteur", "Platon");
    assert.equal(platon.code, 0, platon.texte);
    assert.match(platon.texte, /Μετὰ ταῦτα δή/);
    assert.match(platon.texte, /1 citation\(s\) pour auteur Platon/);
    const homere = commande("noyau/recherche/rechercher.ts", "--base", base, "--auteur", "Homère");
    assert.match(homere.texte, /Μῆνιν ἄειδε/);
    assert.doesNotMatch(homere.texte, /Μετὰ ταῦτα δή/);
    const rep = commande("noyau/recherche/rechercher.ts", "--base", base, "--oeuvre", "La République");
    assert.match(rep.texte, /1 citation\(s\) pour œuvre La République/);
    // Les deux ensemble se croisent, et une œuvre inconnue se dit avec la manœuvre.
    const croise = commande("noyau/recherche/rechercher.ts", "--base", base,
                            "--auteur", "Homère", "--oeuvre", "La République");
    assert.match(croise.texte, /Rien pour/);
    // Le traducteur rend SA version : les mots de Chambry, pas le grec de la base.
    const chambry = commande("noyau/recherche/rechercher.ts", "--base", base, "--traducteur", "Émile Chambry");
    assert.equal(chambry.code, 0, chambry.texte);
    assert.match(chambry.texte, /Représente-toi maintenant/);
    // Et le grec vient DESSOUS, marqué comme texte de base : les deux versions.
    assert.match(chambry.texte, /^  = Μετὰ ταῦτα δή.*\[grc\]$/m);
    assert.match(chambry.texte, /1 citation\(s\) pour traduction de Émile Chambry/);
    const inconnue = commande("noyau/recherche/rechercher.ts", "--base", base, "--oeuvre", "Le Banquet");
    assert.notEqual(inconnue.code, 0);
    assert.match(inconnue.texte, /Aucune œuvre « Le Banquet ».*npm run oeuvres/);
  });

  test("chercher par lieu dans l'œuvre : l'invariant 6 a sa porte", () => {
    const rep = commande("noyau/recherche/rechercher.ts", "--base", base,
                         "--systeme", "stephanus", "--composantes", "500", "--jusqu-a", "520");
    assert.equal(rep.code, 0, rep.texte);
    assert.match(rep.texte, /Μετὰ ταῦτα δή/);
    assert.match(rep.texte, /1 citation\(s\) pour en stephanus 500–520/);
    // Hors de l'intervalle : rien, et non tout.
    assert.match(commande("noyau/recherche/rechercher.ts", "--base", base,
                          "--systeme", "stephanus", "--composantes", "600").texte, /Rien pour/);
    // Une cote, par son libellé.
    assert.match(commande("noyau/recherche/rechercher.ts", "--base", base,
                          "--systeme", "papyrus-inventory", "--libelle", "P.Oxy. 1234").texte, /ἀνδρὸς/);
    // Les refus se lisent : rangs sans système, intervalle en une composante, système inconnu.
    for (const [args, motif] of [
      [["--composantes", "514 a"], /le système manque/],
      [["--systeme", "stephanus", "--composantes", "514-517"], /rangerait après tous les rangs/],
      [["--systeme", "bekker-x", "--composantes", "1"], /système de référence inconnu/],
    ] as const) {
      const r = commande("noyau/recherche/rechercher.ts", "--base", base, ...args);
      assert.notEqual(r.code, 0, r.texte);
      assert.match(r.texte, motif);
      assert.doesNotMatch(r.texte, PILE);
    }
  });

  test("chercher --a-verifier, --moteur et --claim, sur une base qui les distingue", () => {
    const b = join(dossierTemporaire("ibid-cmd-axes-"), "t.db");
    const grec = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--texte", "τὸ γὰρ αὐτὸ νοεῖν", "--langue", "grc");
    assert.equal(grec.code, 0, grec.texte);
    const version = /version\s+(\S+)/.exec(grec.texte)?.[1]!;
    // La marque « à vérifier » ne se pose que par l'océrisation, hors de portée d'une
    // commande : on la pose ici comme une fixture le fait, pour éprouver l'axe.
    const db = ouvrir(b);
    db.prepare("INSERT INTO ocr_reading (version_id, engine, engine_version, language) VALUES (?,?,?,?)")
      .run(version, "tesseract", "5", "grc");
    db.close();
    assert.equal(commande("noyau/modele/collections.ts", "--base", b, "--dans", "chapitre II",
                          "--version", version, "--claim", "l'identité du penser et de l'être").code, 0);
    commande("noyau/modele/indexer.ts", "--base", b);

    for (const [args, motif] of [
      [["--a-verifier"], /1 citation\(s\) pour à vérifier/],
      [["--moteur", "tesseract"], /1 citation\(s\) pour lu par tesseract/],
      [["--moteur", "abbyy"], /Rien pour lu par abbyy/],
      [["--claim", "Penser"], /1 citation\(s\) pour claim « Penser »/],
      [["--claim", "penser", "--a-verifier", "--moteur", "tesseract"], /1 citation\(s\)/],
    ] as const) {
      const r = commande("noyau/recherche/rechercher.ts", "--base", b, ...args);
      assert.equal(r.code, 0, r.texte);
      assert.match(r.texte, motif);
    }
    // Et la marque est sur la ligne du résultat, comme partout où le texte s'affiche.
    assert.match(commande("noyau/recherche/rechercher.ts", "--base", b, "--a-verifier").texte, /· à vérifier/);
  });

  test("chercher --role et --autorite : mes traductions personnelles, sur le jeu d'essai", () => {
    // Héraclite y a une traduction personnelle, et elle seule est `own`.
    const miennes = commande("noyau/recherche/rechercher.ts", "--base", base,
                             "--role", "translation", "--autorite", "own");
    assert.equal(miennes.code, 0, miennes.texte);
    assert.match(miennes.texte, /À ceux qui descendent/);
    assert.match(miennes.texte, /1 citation\(s\) pour rôle translation, autorité own/);
    // Ce qui sort est la version du rôle, et le grec vient dessous comme texte de base.
    assert.match(miennes.texte, /^  = ποταμοῖσι.*\[grc\]$/m);
    const faux = commande("noyau/recherche/rechercher.ts", "--base", base, "--role", "traduction");
    assert.notEqual(faux.code, 0);
    assert.match(faux.texte, /rôle inconnu : traduction/);
    assert.match(faux.texte, /original, translation, transliteration, modernized/);
    assert.doesNotMatch(faux.texte, PILE);
  });

  test("voir : tout ce qui pend d'une citation, sans avoir à menacer de la supprimer", () => {
    const r = commande("noyau/modele/voir.ts", "--base", base, "--trouve", "Représente");
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /trad\. Émile Chambry/, "le jeu d'essai nomme ses traducteurs");
    assert.match(r.texte, /^rôle\s+translation/m);
    assert.match(r.texte, /^œuvre\s+La République — Platon/m);
    assert.match(r.texte, /^adresses\s+.*stephanus.*★/m);
    assert.match(r.texte, /^versions\s+3 sur ce passage/m);
    assert.match(r.texte, /Benjamin Jowett/);
    assert.match(r.texte, /^usages\s+aucun/m);
    assert.match(r.texte, /^cartes\s+aucune/m);
    // Et rien n'est écrit : c'est une lecture.
    const encore = commande("noyau/modele/voir.ts", "--base", base, "--trouve", "Représente");
    assert.equal(encore.texte, r.texte);
    // Une désignation ambiguë se refuse comme partout, et sans pile.
    const flou = commande("noyau/modele/voir.ts", "--base", base, "--trouve", "grc");
    assert.notEqual(flou.code, 0);
    assert.doesNotMatch(flou.texte, PILE);
  });

  test("une adresse à moitié donnée arrête la commande au lieu d'être avalée", () => {
    // Le défaut tel qu'il était : `--composantes "514 a" --libelle "Rép. 514a"` sans
    // `--systeme` rendait « adresse aucune » et sortait sur zéro. La citation entrait
    // sans clé de tri — invariant 6 perdu —, et rien ne le disait.
    const b = join(dossierTemporaire("ibid-cmd3-"), "t.db");
    for (const [moitie, motif] of [
      [["--composantes", "514 a", "--libelle", "Rép. 514a"], /le système manque/],
      [["--systeme", "stephanus"], /les rangs manquent/],
      [["--jusqu-a", "1 7"], /adresse incomplète/],
    ] as const) {
      const r = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                         "--texte", "un texte", ...moitie);
      assert.notEqual(r.code, 0, r.texte);
      assert.match(r.texte, motif);
      assert.doesNotMatch(r.texte, PILE);
    }
    // Et rien n'est entré : un refus n'écrit pas la moitié de ce qu'on demandait.
    assert.doesNotMatch(commande("noyau/modele/trouver.ts", "--base", b, "un texte").texte,
                        /un texte/);
  });

  test("« versionner » ajoute une traduction au passage de l'original", () => {
    // Le geste central de l'invariant 2, et il n'avait aucune porte : `saisir` crée
    // toujours un passage neuf. Le tour complet, en processus, parce que c'est la
    // désignation de la citation d'accueil qui pouvait mal tourner.
    const b = join(dossierTemporaire("ibid-cmd-version-"), "t.db");
    const pose = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--langue", "grc", "--texte", "Μῆνιν ἄειδε, θεά",
                          "--systeme", "book-line", "--composantes", "1 1",
                          "--jusqu-a", "1 7", "--libelle", "Il. I, 1–7");
    assert.equal(pose.code, 0, pose.texte);

    const ajout = commande("noyau/modele/versionner.ts", "--base", b,
                           "--trouve", "Μῆνιν", "--langue", "fr", "--page", "31",
                           "--texte", "Chante la colère d’Achille");
    assert.equal(ajout.code, 0, ajout.texte);
    // La commande MONTRE ce que le passage porte : ajouter sans montrer laisse deviner.
    assert.match(ajout.texte, /grc\s+original/);
    assert.match(ajout.texte, /fr\s+translation/);
    assert.doesNotMatch(ajout.texte, PILE);

    // La traduction se retrouve par ses propres mots, et porte SA page — invariant 3.
    const trouve = commande("noyau/modele/trouver.ts", "--base", b, "colère d’Achille");
    assert.match(trouve.texte, /Il\. I, 1–7/);
    assert.match(trouve.texte, /p\. 31/);

    // Et une langue oubliée se dit, plutôt que d'entrer une version qu'aucune requête
    // par langue ne retrouvera.
    const sansLangue = commande("noyau/modele/versionner.ts", "--base", b,
                                "--trouve", "Μῆνιν", "--texte", "autre chose");
    assert.notEqual(sansLangue.code, 0);
    assert.match(sansLangue.texte, /--langue manque/);

    // Une SECONDE traduction dans la même langue est permise : deux traducteurs ne
    // rendent pas le même vers pareil, et le schéma n'a jamais interdit deux versions
    // d'une même langue sur un passage.
    const seconde = commande("noyau/modele/versionner.ts", "--base", b,
                             "--trouve", "Μῆνιν", "--langue", "fr",
                             "--texte", "Déesse, chante-nous la colère funeste");
    assert.equal(seconde.code, 0, seconde.texte);
    assert.equal((seconde.texte.match(/fr\s+translation/g) ?? []).length, 2);

    // Une désignation ambiguë nomme les candidates, au lieu de choisir pour nous — et
    // « colère » répond maintenant deux fois.
    const ambigue = commande("noyau/modele/versionner.ts", "--base", b,
                             "--trouve", "colère", "--langue", "fr", "--texte", "x");
    assert.notEqual(ambigue.code, 0);
    assert.match(ambigue.texte, /Préciser --version/);
    assert.doesNotMatch(ambigue.texte, PILE);

    // Et un rôle qui n'existe pas nomme ceux qui existent.
    const role = commande("noyau/modele/versionner.ts", "--base", b, "--trouve", "Μῆνιν",
                          "--langue", "fr", "--role", "paraphrase", "--texte", "x");
    assert.notEqual(role.code, 0);
    assert.match(role.texte, /transliteration/);

    // Les deux valeurs que la BASE contrôle sortaient en ERR_SQLITE_ERROR
    // « constraint failed », avec la pile. `saisir` nommait déjà l'édition ; cette
    // porte, écrite après, l'avait oublié — et n'avait jamais contrôlé l'autorité.
    for (const [option, valeur, motif] of [
      ["--edition", "pas-une-edition", /aucune édition/],
      ["--autorite", "peut-etre", /autorité inconnue/],
    ] as const) {
      const r = commande("noyau/modele/versionner.ts", "--base", b, "--trouve", "Μῆνιν",
                         "--langue", "fr", option, valeur, "--texte", "x");
      assert.notEqual(r.code, 0, r.texte);
      assert.match(r.texte, motif);
      assert.doesNotMatch(r.texte, PILE, `${option} jette sa pile`);
      assert.doesNotMatch(r.texte, /ERR_SQLITE/, `${option} laisse parler SQLite`);
    }
  });

  test("une édition que Zotero ne connaît pas se nomme, et les deux portes la prennent", () => {
    // Sixième cas de la famille « le schéma le prévoyait, aucune commande ne savait le
    // produire ». Et le refus de `versionner` DÉMENTAIT le schéma : « les éditions
    // viennent de Zotero ». Quelqu'un qui cite une photocopie de salle de lecture
    // croyait donc n'avoir aucune issue.
    const b = join(dossierTemporaire("ibid-cmd-edition-"), "t.db");
    const nommee = commande("noyau/modele/editions.ts", "--base", b,
                            "--nommer", "Photocopie, salle Labrouste", "--de", "La République");
    assert.equal(nommee.code, 0, nommee.texte);
    assert.match(nommee.texte, /nommée/);

    // LA LIGNE QUE LA COMMANDE CONSEILLE, TAPÉE TELLE QUELLE. Le garde-fou d'hier
    // conseillait un remède que le code refusait ; ici le conseil est `--edition
    // "libellé"`, et `versionner` ne prenait qu'un identifiant. On le vérifie en le
    // faisant, pas en le relisant.
    const conseil = nommee.texte.match(/--edition "([^"]+)"/);
    assert.ok(conseil, `la commande ne conseille plus d'édition :\n${nommee.texte}`);

    // La citation entre AVEC son édition, et sans `--sans-source` : elle a une source,
    // elle n'est simplement pas dans Zotero.
    const cite = commande("noyau/modele/saisie.ts", "--base", b,
                          "--edition", conseil![1]!, "--langue", "grc",
                          "--texte", "Κατέβην χθὲς εἰς Πειραιᾶ", "--page", "327");
    assert.equal(cite.code, 0, cite.texte);
    assert.match(cite.texte, /Photocopie, salle Labrouste/);

    // L'œuvre vient de l'édition, sans qu'on la redonne : `saisir` la lisait déjà, et
    // aucune édition saisissable à la main n'existait pour l'atteindre.
    const oeuvres = commande("noyau/modele/oeuvres.ts", "--base", b, "--liste");
    assert.match(oeuvres.texte, /La République/);

    const trad = commande("noyau/modele/versionner.ts", "--base", b,
                          "--trouve", "Κατέβην", "--langue", "fr",
                          "--edition", conseil![1]!, "--page", "1",
                          "--texte", "Je descendis hier au Pirée");
    assert.equal(trad.code, 0, trad.texte);

    const liste = commande("noyau/modele/editions.ts", "--base", b);
    assert.match(liste.texte, /2 versions/);
    assert.doesNotMatch(liste.texte, /\[Zotero\]/, "rien ici ne vient d'une notice");
  });

  test("un fragment qui désigne deux éditions refuse, au lieu d'en choisir une", () => {
    const b = join(dossierTemporaire("ibid-cmd-edition2-"), "t.db");
    for (const l of ["Garnier frères, 1873", "Garnier-Flammarion, 1966"])
      assert.equal(commande("noyau/modele/editions.ts", "--base", b, "--nommer", l).code, 0);
    assert.equal(commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--texte", "un texte", "--langue", "fr").code, 0);
    const r = commande("noyau/modele/versionner.ts", "--base", b, "--trouve", "un texte",
                       "--langue", "grc", "--edition", "Garnier", "--texte", "x");
    assert.notEqual(r.code, 0, r.texte);
    assert.match(r.texte, /Garnier frères, 1873/);
    assert.match(r.texte, /Garnier-Flammarion, 1966/);
    assert.doesNotMatch(r.texte, PILE);
  });

  test("deux sources pour une citation se refusent, au lieu que l'une écrase l'autre", () => {
    const b = join(dossierTemporaire("ibid-cmd-edition3-"), "t.db");
    assert.equal(commande("noyau/modele/editions.ts", "--base", b, "--nommer", "Budé").code, 0);
    // `--source` rapatrie une notice, `--edition` désigne la nôtre. Le refus tombe AVANT
    // le moindre aller-retour réseau : cet essai le prouve en n'ayant pas de réseau.
    const r = commande("noyau/modele/saisie.ts", "--base", b, "--source", "ABCD1234",
                       "--bibliotheque", "2979700", "--edition", "Budé",
                       "--texte", "un texte", "--langue", "fr");
    assert.equal(r.code, 2, r.texte);
    assert.match(r.texte, /n'en donner qu'une/);
    assert.doesNotMatch(r.texte, PILE);
  });

  test("toutes les commandes refusent une base dans un dossier synchronisé", () => {
    // La porte est UNE : `baseOuSortir`. Son propre commentaire dit pourquoi
    // l'avertissement du renommage y est descendu — « une règle qui dépend de la porte
    // empruntée n'est pas une règle ». Le garde-fou y vit pour la même raison, et cet
    // essai vérifie qu'il vaut pour les commandes qui écrivent ET pour celles qui lisent.
    const d = dossierTemporaire("ibid-cmd-synchro-");
    const dans = join(d, "Dropbox", "Thèse");
    mkdirSync(dans, { recursive: true });
    const base = join(dans, "ibid.db");
    let sortie = "";

    // Les arguments propres à chaque commande : une commande qui ne sait pas quoi faire
    // imprime son usage AVANT d'ouvrir la base, et c'est juste — mais il faut alors lui
    // donner de quoi aller jusqu'à la porte.
    for (const [chemin, ...args] of [
      ["noyau/modele/saisie.ts", "--sans-source", "--texte", "x"],
      ["noyau/modele/trouver.ts", "x"],
      ["noyau/rendu/rendre.ts", "x"],
      ["noyau/modele/collections.ts", "--liste"],
      ["noyau/rendu/passages-cites.ts", "--detaches"],
      ["noyau/modele/versionner.ts", "--trouve", "x", "--langue", "fr", "--texte", "y"],
      ["noyau/modele/oeuvres.ts", "--liste"],
    ] as const) {
      const r = commande(chemin, "--base", base, ...args);
      assert.notEqual(r.code, 0, `${chemin} a laissé passer`);
      assert.match(r.texte, /synchronisé par Dropbox/, chemin);
      // Le refus est ACTIONNABLE : il nomme les deux issues.
      assert.match(r.texte, /npm run sauvegarder/, chemin);
      assert.match(r.texte, /--malgre-la-synchro/, chemin);
      assert.doesNotMatch(r.texte, PILE, chemin);
      sortie = r.texte;
    }

    // Et rien n'a été créé : un refus n'ouvre pas la base qu'il refuse.
    assert.ok(!existsSync(base), "la base refusée ne doit pas exister");

    // Le mot de passage lève le refus — la reconnaissance est une heuristique, et un
    // dossier peut s'appeler Dropbox sans l'être. Il est arrivé refusé par les quatre
    // commandes qui tiennent une liste de noms d'options connus : un garde-fou global
    // refusé par un garde-fou local, le jour même. Les listes reprennent maintenant
    // celle de la porte.
    for (const [chemin, ...args] of [
      ["noyau/modele/saisie.ts", "--sans-source", "--texte", "malgré tout"],
      ["noyau/modele/oeuvres.ts", "--liste"],
    ] as const) {
      const outre = commande(chemin, "--base", base, "--malgre-la-synchro", ...args);
      assert.equal(outre.code, 0, `${chemin} : ${outre.texte}`);
      assert.doesNotMatch(outre.texte, /option inconnue/, chemin);
    }
    assert.ok(existsSync(base));

    // ─── L'ISSUE DE SECOURS DOIT S'OUVRIR D'ICI ────────────────────────────────
    //
    // Le refus conseille « transporter le travail par npm run sauvegarder ». Cette
    // commande-là était refusée comme les autres : le message envoyait vers une porte
    // qu'il venait de fermer, et enfermait exactement les gens pour qui le garde-fou
    // existe. Le pire cas possible — un message qui conseille un remède que le code
    // refuse.
    assert.match(sortie, /npm run sauvegarder/, "le refus doit nommer la sortie");
    const dehors = join(d, "dehors.json");
    const sort = commande("noyau/modele/sauvegarde.ts", "--base", base, "--vers", dehors);
    assert.equal(sort.code, 0, sort.texte);
    // Et elle le DIT : l'issue de secours informe, elle ne dissimule pas.
    assert.match(sort.texte, /synchronisé par Dropbox/);
    assert.ok(existsSync(dehors));

    // Le tour complet : ce qui sort de Dropbox se relit dans un dossier sain.
    const sain = join(d, "au sec");
    mkdirSync(sain, { recursive: true });
    const rentre = commande("noyau/modele/sauvegarde.ts",
                            "--base", join(sain, "ibid.db"), "--depuis", dehors);
    assert.equal(rentre.code, 0, rentre.texte);
    assert.match(rentre.texte, /Restauré/);
  });

  test("un style CSL se rend par le CHEMIN de son fichier, sans Zotero", () => {
    // La question qui a trouvé le défaut : « on peut constituer sa base avec ou sans
    // Zotero ? ». Pour la base, oui. Pour le rendu en style CSL, non : `--style` exigeait
    // une installation de Zotero, et rendait « aucun dossier de données Zotero trouvé »
    // devant un fichier `.csl` qu'on avait sous la main.
    //
    // Or l'invariant 4 donne à Zotero les MÉTADONNÉES ; il ne dit rien des styles, qui
    // sont des fichiers publics. Et `profils.ts` suivait déjà la convention : « un profil
    // reçu d'ailleurs se désigne par le chemin de son fichier ».
    const b = join(dossierTemporaire("ibid-cmd-style-"), "t.db");
    commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
             "--texte", "Philosopher, c’est apprendre à mourir",
             "--systeme", "book-verse", "--composantes", "1 20",
             "--libelle", "Essais, I, 20");
    const csl = join(RACINE, "tests", "rendu", "reel", "le-lyonnais-ecrituresfr.csl");

    const r = commande("noyau/rendu/rendre.ts", "--base", b, "--style", csl, "Philosopher");
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /Philosopher/);
    assert.doesNotMatch(r.texte, /dossier de données Zotero/,
                        "un fichier sous la main n'a pas à demander Zotero");

    // Un chemin qui finit en .csl et qui manque n'est PAS pris pour un style installé :
    // le dire vaut mieux que d'aller chercher un style qui ne s'appelle pas comme ça.
    const absent = commande("noyau/rendu/rendre.ts", "--base", b,
                            "--style", join(RACINE, "pas-un-style.csl"), "Philosopher");
    assert.notEqual(absent.code, 0);
    assert.match(absent.texte, /ne se lit pas/);
    assert.doesNotMatch(absent.texte, PILE);
  });

  test("« adresser » donne au même passage l'adresse d'un autre système", () => {
    // Le tour complet, en processus : le psaume 51 de l'hébreu est le 50 de la Vulgate,
    // et c'est le même lieu textuel.
    const b = join(dossierTemporaire("ibid-cmd-adr-"), "t.db");
    const pose = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--langue", "hbo", "--texte", "חָנֵּנִי אֱלֹהִים",
                          "--systeme", "masoretic", "--composantes", "51 1",
                          "--libelle", "Ps 51, 1");
    assert.equal(pose.code, 0, pose.texte);

    const ajout = commande("noyau/modele/adresser.ts", "--base", b, "--trouve", "חָנֵּנִי",
                           "--systeme", "vulgate", "--libelle", "Ps 50, 1",
                           "--composantes", "50 1");
    assert.equal(ajout.code, 0, ajout.texte);
    assert.match(ajout.texte, /masoretic\s+Ps 51, 1/);
    assert.match(ajout.texte, /vulgate\s+Ps 50, 1/);
    assert.doesNotMatch(ajout.texte, PILE);

    // Le même système deux fois : refusé, en nommant l'existante.
    const deux = commande("noyau/modele/adresser.ts", "--base", b, "--trouve", "חָנֵּנִי",
                          "--systeme", "vulgate", "--libelle", "Ps 50, 2",
                          "--composantes", "50 2");
    assert.notEqual(deux.code, 0);
    assert.match(deux.texte, /déjà une adresse en « vulgate »/);
    assert.doesNotMatch(deux.texte, PILE);

    // Un libellé oublié se dit : une adresse sans écriture, aucun rendu ne la montre.
    const nu = commande("noyau/modele/adresser.ts", "--base", b, "--trouve", "חָנֵּנִי",
                        "--systeme", "septuagint", "--composantes", "50 1");
    assert.notEqual(nu.code, 0);
    assert.match(nu.texte, /--libelle manque/);
  });

  test("une personne sans œuvre reste visible, y compris quand la dernière œuvre a disparu", () => {
    // La survie nominale, reparue dans la commande écrite pour la corriger : le
    // raccourci « aucune œuvre, on sort » rendait invisible toute personne restante.
    //
    // ET L'ÉTAT EST ATTEIGNABLE, ce qu'il a fallu vérifier avant de croire le défaut
    // réel : `npm run oublier` supprime les œuvres d'une bibliothèque Zotero, et
    // `work_creator` part en CASCADE avec elles tandis que les personnes SURVIVENT
    // — `person_id` est en RESTRICT. Oublier une bibliothèque laissait donc tous ses
    // auteurs invisibles.
    const b = join(dossierTemporaire("ibid-cmd-orphe-"), "t.db");
    commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
             "--texte", "une demeure souterraine", "--oeuvre", "Les Lois", "--auteur", "Platon");

    // D'abord le cas doux : la personne n'est plus auteur, l'œuvre reste.
    const det = commande("noyau/modele/oeuvres.ts", "--base", b,
                         "--auteur", "Platon", "--a", "Les Lois", "--retirer");
    assert.equal(det.code, 0, det.texte);
    const avec = commande("noyau/modele/oeuvres.ts", "--base", b, "--liste");
    assert.match(avec.texte, /Personnes sans œuvre : Platon/);
    assert.match(avec.texte, /sans auteur/, "et l'œuvre dit qu'elle n'en a plus");

    // Puis le cas dur : PLUS AUCUNE œuvre. Posé en SQL parce que c'est une AUTRE
    // commande qui le produit — `oublier`, qui demande une bibliothèque Zotero — et
    // parce que le dire vaut mieux que de le cacher : une fixture qui contourne la
    // porte d'entrée n'éprouve pas la porte d'entrée, mais elle éprouve celle-ci.
    const db = ouvrir(b);
    migrer(db);
    db.prepare("UPDATE passage SET work_id = NULL").run();
    db.prepare("DELETE FROM work").run();
    db.close();

    const sans = commande("noyau/modele/oeuvres.ts", "--base", b, "--liste");
    assert.equal(sans.code, 0, sans.texte);
    assert.match(sans.texte, /Aucune œuvre/);
    assert.match(sans.texte, /Personnes sans œuvre : Platon/,
                 "la personne a survécu à l'œuvre, et doit rester lisible");
  });

  test("une option que le MODE ne lit pas est refusée, et pas seulement un nom inconnu", () => {
    // Le défaut, reparu l'après-midi dans une commande écrite après celle du matin :
    // `--tri` EXISTE, mais il ne vaut que pour `--renommer`. Donné avec `--auteur`, il
    // était accepté et ignoré. Une liste de noms connus protège de la faute de frappe,
    // pas du malentendu.
    const b = join(dossierTemporaire("ibid-cmd-mode-"), "t.db");
    commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
             "--texte", "une demeure souterraine", "--oeuvre", "La République");
    const r = commande("noyau/modele/oeuvres.ts", "--base", b,
                       "--auteur", "Platon", "--a", "La République", "--tri", "x");
    assert.notEqual(r.code, 0, r.texte);
    assert.match(r.texte, /ne vaut pas avec --auteur/);
    // Et elle dit laquelle prend sa place : un refus qui laisse chercher se paie.
    assert.match(r.texte, /--auteur-tri/);
    assert.doesNotMatch(r.texte, PILE);

    // Deux MODES à la fois, même chose : l'index sortait celui de la collection sous un
    // titre qui n'était pas le sien.
    const deux = commande("noyau/rendu/passages-cites.ts", "--base", b,
                          "--collection", "x", "--detaches");
    assert.notEqual(deux.code, 0);
    assert.match(deux.texte, /ne vont pas ensemble/);
    assert.doesNotMatch(deux.texte, PILE);
  });

  test("une option inconnue est REFUSÉE, au lieu d'emporter ce qu'elle portait", () => {
    // Le défaut tel qu'il s'est montré : `citer --oeuvre "La République"` — une option
    // qui n'existait pas — a entré quatre passages SANS œuvre, en annonçant que tout
    // allait bien. La donnée n'entre pas, la commande sort sur zéro, et rien ne le dit.
    // La famille habituelle, dans la porte d'entrée elle-même.
    const b = join(dossierTemporaire("ibid-cmd-option-"), "t.db");
    const r = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                       "--texte", "un texte", "--libellé", "Rép. 514a");
    assert.notEqual(r.code, 0, r.texte);
    assert.match(r.texte, /option inconnue : --libellé/);
    // Et elle nomme celles qui existent : un refus qui laisse chercher se paie en
    // allers-retours.
    assert.match(r.texte, /--libelle/);
    assert.doesNotMatch(r.texte, PILE);
    // Rien n'est entré : un refus n'écrit pas la moitié de ce qu'on demandait.
    assert.doesNotMatch(commande("noyau/modele/trouver.ts", "--base", b, "un texte").texte,
                        /un texte/);
  });

  test("« oeuvres » reprend une forme à trier découverte fausse, sans SQL", () => {
    // La forme à trier ne se découvre fausse qu'une fois l'index rendu — donc après la
    // saisie, par définition. Sans cette commande, la seule issue était d'ouvrir le SQL
    // ou de saisir une autre citation.
    const b = join(dossierTemporaire("ibid-cmd-oeuvres-"), "t.db");
    const pose = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--texte", "une demeure souterraine", "--oeuvre", "La République");
    assert.equal(pose.code, 0, pose.texte);
    // Le titre sert de forme à trier, et la saisie l'a dit.
    assert.match(pose.texte, /se rangera sous « L »/);

    const repris = commande("noyau/modele/oeuvres.ts", "--base", b,
                            "--renommer", "La République", "--tri", "République, La");
    assert.equal(repris.code, 0, repris.texte);
    assert.match(repris.texte, /rangée sous « République, La »/);
    assert.match(repris.texte, /aucun n'a bougé/);

    const liste = commande("noyau/modele/oeuvres.ts", "--base", b, "--liste");
    assert.match(liste.texte, /rangée sous « République, La »/);
    assert.match(liste.texte, /sans auteur/, "et l'absence d'auteur se dit");

    // Un auteur s'attache après coup, et se détache sans emporter la personne.
    const att = commande("noyau/modele/oeuvres.ts", "--base", b,
                         "--auteur", "Platon", "--a", "La République");
    assert.equal(att.code, 0, att.texte);
    assert.match(att.texte, /Platon/);
    const det = commande("noyau/modele/oeuvres.ts", "--base", b,
                         "--auteur", "Platon", "--a", "La République", "--retirer");
    assert.match(det.texte, /La personne existe toujours/);

    // Et une œuvre qu'on ne connaît pas se dit, avec le geste pour les lister.
    const absente = commande("noyau/modele/oeuvres.ts", "--base", b,
                             "--renommer", "Le Banquet", "--tri", "Banquet, Le");
    assert.notEqual(absente.code, 0);
    assert.match(absente.texte, /Ni œuvre ni personne/);
    assert.match(absente.texte, /--liste/);
    assert.doesNotMatch(absente.texte, PILE);
  });

  test("« classer » donne une forme à trier à un thème, et ne l'écrase plus", () => {
    // Un thème sans forme à trier se range sous son article, comme une œuvre. Et
    // renommer l'écrasait en silence : l'index changeait d'ordre sans un mot.
    const b = join(dossierTemporaire("ibid-cmd-classer-"), "t.db");
    commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
             "--texte", "une demeure souterraine");
    const pose = commande("noyau/modele/concepts.ts", "--base", b,
                          "--tag", "La Rhétorique", "--tri", "Rhétorique, La",
                          "--trouve", "demeure souterraine");
    assert.equal(pose.code, 0, pose.texte);

    const renomme = commande("noyau/modele/concepts.ts", "--base", b,
                             "--renommer", "La Rhétorique", "--en", "La Rhétorique d’Aristote");
    assert.equal(renomme.code, 0, renomme.texte);
    assert.match(renomme.texte, /Rangé sous « Rhétorique, La »/);
    assert.match(renomme.texte, /forme conservée du libellé précédent/);
  });

  test("une œuvre et son auteur entrent par la commande, et l'index les groupe", () => {
    // `work` et `work_creator` n'étaient écrites que par le jeu d'essai : un passage
    // saisi à la main n'avait aucune œuvre, et l'index par ouvrage ne pouvait rien
    // grouper. Le rôle compte — `author`, et non l'éditeur scientifique.
    const b = join(dossierTemporaire("ibid-cmd-oeuvre-"), "t.db");
    const pose = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--texte", "une demeure souterraine",
                          "--oeuvre", "La République", "--oeuvre-tri", "République, La",
                          "--auteur", "Platon",
                          "--systeme", "stephanus", "--libelle", "Rép. 514a",
                          "--composantes", "514 a");
    assert.equal(pose.code, 0, pose.texte);

    const db = ouvrir(b);
    migrer(db);
    const col = creerCollection(db, "chapitre III");
    const p = String((db.prepare(
      "SELECT passage_id x FROM locus WHERE label = 'Rép. 514a'").get() as { x: string }).x);
    citer(db, { collection: col.id, passage: p });
    db.close();

    const r = commande("noyau/rendu/passages-cites.ts", "--base", b,
                       "--collection", "chapitre III", "--niveaux", "auteur,oeuvre");
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /Platon/);
    assert.match(r.texte, /La République/);
    assert.match(r.texte, /Rép\. 514a/);
    assert.doesNotMatch(r.texte, /\(sans auteur\)/);
  });

  test("un titre à article initial le DIT, plutôt que de se ranger sous son article", () => {
    // Le défaut qu'on vient de corriger dans Word, posé une bonne fois à la saisie :
    // « La République » se range sous R en usage français, et le titre seul la met
    // sous L. Deviner l'article casserait l'anglais et l'allemand — alors on le dit.
    const b = join(dossierTemporaire("ibid-cmd-article-"), "t.db");
    const r = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                       "--texte", "une demeure souterraine", "--oeuvre", "La République");
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /se rangera sous « L »/);
    assert.match(r.texte, /--oeuvre-tri/);
  });

  test("une cote de papyrus s'entre sans rangs, et un lieu du texte les réclame", () => {
    // Deux refus différents là où il n'y en avait qu'un, faux pour la moitié des cas :
    // la commande exigeait les rangs de tout le monde, y compris d'un système dont la
    // base dit qu'il n'a AUCUN ordre textuel à retrouver.
    const b = join(dossierTemporaire("ibid-cmd-opaque-"), "t.db");
    const pose = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--texte", "un jour intercalaire",
                          "--systeme", "papyrus-inventory", "--libelle", "P.Oxy. 1234");
    assert.equal(pose.code, 0, pose.texte);
    assert.match(commande("noyau/modele/trouver.ts", "--base", b, "intercalaire").texte,
                 /P\.Oxy\. 1234/);

    // L'inverse : un système ordonnable sans ses rangs. Le refus nomme le système et la
    // raison, là où la base rendait une violation de CHECK en erreur SQL brute.
    const refus = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                           "--texte", "autre chose",
                           "--systeme", "stephanus", "--libelle", "Rép. 514a");
    assert.notEqual(refus.code, 0, refus.texte);
    assert.match(refus.texte, /demande ses rangs/);
    assert.doesNotMatch(refus.texte, PILE);
  });
});

// La citation se saisit par la COMMANDE — c'est elle qui doit produire un locator nu
// et une adresse triable. La carte, elle, se pose en direct : « une carte se crée par
// un geste, par lot, ou les deux » est un arbitrage ouvert, et `reviser` n'a donc
// délibérément pas de `--creer`.
const carte = (() => {
  const chemin = join(dossierTemporaire("ibid-memo-"), "t.db");
  const r = commande("noyau/modele/saisie.ts", "--base", chemin, "--sans-source",
                     "--langue", "fr",
                     "--texte", "Qui suis-je? Un homme: rien de plus.",
                     "--page", "76", "--systeme", "stephanus",
                     "--composantes", "514 a", "--libelle", "Rép. 514a");
  assert.equal(r.code, 0, r.texte);
  const version = /version\s+([0-9A-Z]{26})/.exec(r.texte)?.[1];
  assert.ok(version, `la saisie n'a pas rendu d'identifiant :\n${r.texte}`);
  const db = ouvrir(chemin);
  migrer(db);
  const id = creerCloze(db, version!, [{ debut: 23, fin: 27 }]);
  const col = creerCollection(db, "chapitre II");
  citer(db, { collection: col.id, passage: passageDe(db, version!),
              claim: "ce que ce fragment établit", versions: [version!] });
  db.close();
  return { chemin, id, version: version!, collection: col.id };
})();

/** Un travail qui cite DEUX FOIS le même passage : ce que l'index locorum existe pour
 *  montrer, et que le résultat d'une recherche ne peut pas produire. */
const travail = (() => {
  const chemin = join(dossierTemporaire("ibid-travail-"), "t.db");
  commande("noyau/modele/jeu-essai.ts", chemin);
  commande("noyau/modele/indexer.ts", "--base", chemin);
  const db = ouvrir(chemin);
  migrer(db);
  const caverne = String((db.prepare(
    "SELECT passage_id p FROM locus WHERE label = 'Rép. 514a'").get() as { p: string }).p);
  const iliade = String((db.prepare(
    "SELECT passage_id p FROM locus WHERE label = 'Il. I, 1–7'").get() as { p: string }).p);
  const col = creerCollection(db, "chapitre d’épreuve");
  citer(db, { collection: col.id, passage: caverne, claim: "une première fois" });
  citer(db, { collection: col.id, passage: iliade });
  citer(db, { collection: col.id, passage: caverne, claim: "et une seconde, autrement" });
  db.close();
  return chemin;
})();

describe("le document d'un travail", () => {
  test("« --collection » rend un passage autant de fois qu'il est cité", () => {
    const doc = join(dossierTemporaire("ibid-travail-doc-"), "chapitre.docx");
    const r = commande("noyau/rendu/rendre.ts", "--base", travail,
                       "--collection", "chapitre d’épreuve", "--index", "--docx", doc);
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /3 citation\(s\)/);

    const xml = new TextDecoder().decode(
      lireZip(readFileSync(doc)).get("word/document.xml")!);
    // Trois citations, donc trois signets — et UNE entrée d'index pour la caverne, qui
    // porte deux renvois.
    assert.equal([...xml.matchAll(/w:name="ibid_cit_\d+"/g)].length, 3);
    const entree = /Rép\. 514a<\/w:t>(.*?)<\/w:p>/s.exec(xml)?.[1] ?? "";
    assert.equal([...entree.matchAll(/PAGEREF \S+ \\h/g)].length, 2, entree);

    // Et le contraste qui justifie la porte : la MÊME citation, cherchée, ne sort
    // qu'une fois. Un index bâti là-dessus ne montrerait jamais deux occurrences.
    const cherchee = commande("noyau/rendu/rendre.ts", "--base", travail,
                              "--docx", join(dossierTemporaire("ibid-cherche-"), "c.docx"),
                              "Représente");
    assert.match(cherchee.texte, /1 citation\(s\)/);
  });

  test("une collection inconnue se dit, et dit comment les lister", () => {
    const r = commande("noyau/rendu/rendre.ts", "--base", travail,
                       "--collection", "chapitre XVIII");
    assert.notEqual(r.code, 0);
    assert.match(r.texte, /aucune collection ne répond à/i);
    assert.match(r.texte, /ranger -- --liste/);
    assert.doesNotMatch(r.texte, PILE);
  });
});

describe("réviser se pilote en trois gestes", () => {
  // MEM-1. Une séance se prête mal à une commande, et c'est pour ça qu'il en faut une :
  // sans elle, la première coque découvrirait les manques. Ce qui est éprouvé ici n'est
  // pas l'ordonnancement — il l'est ailleurs — mais le fait que les trois gestes
  // s'enchaînent et que la sortie de l'un donne l'invitation à taper le suivant.

  test("la séance annonce ce qui est dû, puis montre un recto troué", () => {
    const r = commande("noyau/memo/reviser.ts", "--base", carte.chemin);
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /1 carte\(s\) due\(s\)/);
    assert.match(r.texte, /texte à trous/);
    // Le trou est au bon endroit ET la typographie est celle du rendu : les deux d'un
    // seul coup, ce qu'aucun essai de fonction ne montre ensemble.
    assert.match(r.texte, /Qui suis-je \? Un homme : \[…\] de plus\./);
    assert.match(r.texte, /— Rép\. 514a, p\. 76/);
    assert.match(r.texte, /--verso/);
  });

  test("le verso rend la formulation exacte", () => {
    const r = commande("noyau/memo/reviser.ts", "--base", carte.chemin,
                       "--carte", carte.id, "--verso");
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /Qui suis-je \? Un homme : rien de plus\./);
    assert.match(r.texte, /--note bien/);
  });

  test("noter programme la suivante, et l'annonce", () => {
    const r = commande("noyau/memo/reviser.ts", "--base", carte.chemin,
                       "--carte", carte.id, "--note", "bien");
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /Noté « bien »/);
    assert.match(r.texte, /due le\s+20\d\d-/);
    assert.match(r.texte, /Rien n'est dû\./);
  });

  test("une note inconnue se refuse en nommant celles qui existent", () => {
    const r = commande("noyau/memo/reviser.ts", "--base", carte.chemin,
                       "--carte", carte.id, "--note", "bof");
    assert.notEqual(r.code, 0);
    assert.match(r.texte, /encore · difficile · bien · facile/);
    assert.doesNotMatch(r.texte, PILE);
  });

  test("le paramétrage se lit et se fixe sans toucher au code", () => {
    const avant = commande("noyau/memo/reviser.ts", "--base", carte.chemin, "--reglage");
    assert.equal(avant.code, 0, avant.texte);
    assert.match(avant.texte, /Réglage d'origine/);

    const fixe = commande("noyau/memo/reviser.ts", "--base", carte.chemin,
                          "--retention", "0.85", "--paliers", "1,10,25");
    assert.equal(fixe.code, 0, fixe.texte);
    assert.match(fixe.texte, /Réglage de cette base/);
    assert.match(fixe.texte, /rétention visée\s+0\.85/);
    assert.match(fixe.texte, /paliers\s+1, 10, 25 min/);

    const oubli = commande("noyau/memo/reviser.ts", "--base", carte.chemin, "--reglage-defaut");
    assert.equal(oubli.code, 0, oubli.texte);
    assert.match(oubli.texte, /Réglage oublié/);
    assert.match(oubli.texte, /rétention visée\s+0\.9/);
  });

  test("une rétention impossible se refuse sans pile d'appels", () => {
    const r = commande("noyau/memo/reviser.ts", "--base", carte.chemin, "--retention", "1.4");
    assert.notEqual(r.code, 0);
    assert.doesNotMatch(r.texte, PILE);
  });
});

describe("poser des cartes : par lot ou par un geste", () => {
  // L'arbitrage du 19 septembre, vu depuis la ligne de commande. Ce qui est éprouvé ici,
  // c'est qu'un lot ANNONCE avant d'écrire — comme `importer` et `supprimer` — et qu'un
  // masque se propose avant d'être posé.
  test("un lot annonce, puis écrit, puis ne double pas", () => {
    const vu = commande("noyau/memo/reviser.ts", "--base", carte.chemin,
                        "--creer", "source_to_quote", "--collection", carte.collection);
    assert.equal(vu.code, 0, vu.texte);
    assert.match(vu.texte, /1 carte\(s\) à poser/);
    assert.match(vu.texte, /ajouter --ecrire/);

    const fait = commande("noyau/memo/reviser.ts", "--base", carte.chemin,
                          "--creer", "source_to_quote", "--collection", carte.collection,
                          "--ecrire");
    assert.equal(fait.code, 0, fait.texte);
    assert.match(fait.texte, /1 carte\(s\) posée\(s\)/);

    const encore = commande("noyau/memo/reviser.ts", "--base", carte.chemin,
                            "--creer", "source_to_quote", "--collection", carte.collection,
                            "--ecrire");
    assert.match(encore.texte, /0 carte\(s\) posée\(s\)/);
    assert.match(encore.texte, /1 en avaient déjà une/);
  });

  test("un texte à trous se propose, et refuse le lot en disant pourquoi", () => {
    const propose = commande("noyau/memo/reviser.ts", "--base", carte.chemin,
                             "--creer", "cloze", "--version", carte.version);
    assert.equal(propose.code, 0, propose.texte);
    assert.match(propose.texte, /Masque proposé/);
    // Le texte montré est le BRUT : c'est là que les bornes se comptent, et les montrer
    // sur un texte espacé donnerait des nombres qui ne se retapent pas.
    assert.match(propose.texte, /Qui \[…\]\? Un homme: rien de plus\./);
    assert.match(propose.texte, /--trous "4-11" --ecrire/);

    const lot = commande("noyau/memo/reviser.ts", "--base", carte.chemin,
                         "--creer", "cloze", "--collection", carte.collection);
    assert.notEqual(lot.code, 0);
    assert.match(lot.texte, /ne se pose pas par lot/);
    assert.doesNotMatch(lot.texte, PILE);
  });
});

describe("réviser refuse lisiblement ce qu'on tape de travers", () => {
  // Quatre refus, tous trouvés en TAPANT la commande, aucun par relecture. Trois sont de
  // la même famille : une entrée fausse qui ne produit pas une erreur mais un silence.
  test("un mode mal tapé n'est pas une séance vide", () => {
    // Le pire des silences : « rien n'est dû » ressemble à une bonne nouvelle. Avant, un
    // `--mode cloz` rendait la répartition entière comme si tout allait bien.
    const r = commande("noyau/memo/reviser.ts", "--base", carte.chemin, "--mode", "cloz");
    assert.notEqual(r.code, 0);
    assert.match(r.texte, /mode inconnu : cloz/);
    assert.match(r.texte, /version_confrontation/);
    assert.doesNotMatch(r.texte, PILE);
  });

  test("une collection inconnue se dit, et ne jette pas sa pile", () => {
    // `collections.ts` a SA propre classe `Introuvable`, homonyme et distincte de celle
    // de `cartes.ts` : la liste des erreurs dicibles n'en connaissait qu'une des deux.
    // Le message vient désormais de la désignation partagée par les quatre portes, et
    // dit AUSSI comment lister — ce que celui-ci ne faisait pas.
    const r = commande("noyau/memo/reviser.ts", "--base", carte.chemin,
                       "--creer", "quote_to_source", "--collection", "PASNEXISTEPAS");
    assert.notEqual(r.code, 0);
    assert.match(r.texte, /aucune collection ne répond à « PASNEXISTEPAS »/);
    assert.match(r.texte, /ranger -- --liste/);
    assert.doesNotMatch(r.texte, PILE);
  });

  test("une note prise dans la chaîne de prototypes n'en est pas une", () => {
    // `NOTES["constructor"]` rendait une FONCTION, la garde `if (!n)` la laissait passer,
    // et l'utilisateur recevait une erreur interne au lieu de la liste des notes. Le même
    // piège s'était déjà refermé sur le recensement des provenances d'annotation.
    for (const note of ["constructor", "toString", "__proto__"]) {
      const r = commande("noyau/memo/reviser.ts", "--base", carte.chemin,
                         "--carte", carte.id, "--note", note);
      assert.notEqual(r.code, 0, note);
      assert.match(r.texte, /note inconnue/, note);
      assert.doesNotMatch(r.texte, PILE, note);
    }
  });

  test("un mode de création pris dans la chaîne de prototypes non plus", () => {
    const r = commande("noyau/memo/reviser.ts", "--base", carte.chemin,
                       "--creer", "toString", "--collection", carte.collection);
    assert.notEqual(r.code, 0);
    assert.match(r.texte, /mode inconnu : toString/);
    assert.doesNotMatch(r.texte, PILE);
  });
});

describe("un masque périmé se refait par la commande", () => {
  test("la carte refuse de se présenter, puis repart une fois le masque refait", () => {
    const chemin = join(dossierTemporaire("ibid-masque-"), "t.db");
    const r = commande("noyau/modele/saisie.ts", "--base", chemin, "--sans-source",
                       "--langue", "fr", "--texte", "Qui suis-je? Un homme: rien de plus.");
    const version = /version\s+([0-9A-Z]{26})/.exec(r.texte)?.[1];
    assert.ok(version, r.texte);
    const db = ouvrir(chemin);
    migrer(db);
    const id = creerCloze(db, version!, [{ debut: 23, fin: 27 }]);
    db.close();

    const corrige = commande("noyau/modele/corriger.ts", "--base", chemin,
                             "--version", version!, "--texte", "Je suis un homme, rien de plus.");
    assert.equal(corrige.code, 0, corrige.texte);

    const perimee = commande("noyau/memo/reviser.ts", "--base", chemin, "--carte", id);
    assert.notEqual(perimee.code, 0);
    assert.match(perimee.texte, /masque/);
    assert.doesNotMatch(perimee.texte, PILE);

    // Reprendre ne suffit pas : les mots ont bougé, le masque ne se replace pas seul.
    const reprise = commande("noyau/memo/reviser.ts", "--base", chemin,
                             "--carte", id, "--reprendre");
    assert.notEqual(reprise.code, 0);
    assert.match(reprise.texte, /ne peut pas se replacer tout seul/);

    const refait = commande("noyau/memo/reviser.ts", "--base", chemin,
                            "--carte", id, "--trous", "18-22");
    assert.equal(refait.code, 0, refait.texte);
    assert.match(refait.texte, /Masque refait/);
    assert.match(refait.texte, /Je suis un homme, \[…\] de plus\./);

    const revue = commande("noyau/memo/reviser.ts", "--base", chemin);
    assert.equal(revue.code, 0, revue.texte);
    assert.match(revue.texte, /1 carte\(s\) due\(s\)/);
  });
});

describe("le geste d'un seul tenant, tapé comme on le tape", () => {
  // OCR-1. Une commande qui ouvre un éditeur ne s'éprouve qu'en la LANÇANT : ce qui
  // compte ici est que le mouvement entier — lire la page, ouvrir le texte proposé,
  // garder ce qu'on y a laissé — tienne dans une seule invocation.
  const salle = (() => {
    const d = dossierTemporaire("ibid-salle-");
    const moteur = join(d, "moteur.mjs");
    writeFileSync(moteur, `
import { readFileSync, writeFileSync } from "node:fs";
const t = JSON.parse(readFileSync(process.argv[2], "utf8"));
const page = ["EN-TÊTE COURANT", "", "Μετὰ ταῦτα δή, εἶπον", "ἀπείκασον τοιούτῳ πάθει¹", "", "1. note", "514"].join("\\n");
writeFileSync(t.resultat, JSON.stringify({
  format: 1, moteur: { nom: "tesseract", version: "5.3.4" },
  pages: t.pages.map((p) => ({ id: p.id, texte: page, confiance: 0.78 })),
}));`, "utf8");
    const exe = join(d, "tesseract.json");
    writeFileSync(exe, JSON.stringify({
      nom: "tesseract-local", commande: [process.execPath, moteur], langues: ["grc", "fr"],
    }), "utf8");
    // Un « éditeur » qui fait ce qu'un humain ferait : garde le passage, retire l'appel
    // de note. Cette correction EST la relecture, et la commande doit le savoir.
    const editeur = join(d, "editeur.mjs");
    writeFileSync(editeur, `
import { readFileSync, writeFileSync } from "node:fs";
const lignes = readFileSync(process.argv[2], "utf8").split("\\n");
writeFileSync(process.argv[2], lignes.slice(2, 4).join("\\n").replace("¹", ""), "utf8");`, "utf8");
    writeFileSync(join(d, "photo.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    // `EDITOR` doit être un exécutable ; le nôtre est un module, donc on passe par Node.
    // Un script shell ne marcherait pas sous Windows, où cette suite tourne aussi.
    const lanceur = join(d, process.platform === "win32" ? "editeur.cmd" : "editeur.sh");
    writeFileSync(lanceur, process.platform === "win32"
      ? `@echo off\r\n"${process.execPath}" "${editeur}" %~1\r\n`
      : `#!/bin/sh\nexec "${process.execPath}" "${editeur}" "$1"\n`, { mode: 0o755 });
    editeurPose.EDITOR = lanceur;
    delete editeurPose.VISUAL;
    return { d, exe, editeur, photo: join(d, "photo.png"), base: join(d, "ibid.db") };
  })();

  const oceriser = (...a: string[]) =>
    commande("noyau/modele/oceriser.ts", "--base", salle.base, "--executant", salle.exe,
             "--langue", "grc", "--image", salle.photo, ...a);

  test("l'annonce numérote le texte et n'écrit rien", () => {
    const r = oceriser();
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /Lu par tesseract 5\.3\.4 · confiance 0\.78/);
    assert.match(r.texte, /1 │ EN-TÊTE COURANT/);
    assert.match(r.texte, /3 │ Μετὰ ταῦτα/);
    assert.match(r.texte, /Choisir le passage/);
  });

  test("écrire sans choisir est refusé, et la phrase dit pourquoi", () => {
    const r = oceriser("--ecrire");
    assert.notEqual(r.code, 0);
    assert.match(r.texte, /son en-tête, sa pagination/);
    assert.doesNotMatch(r.texte, PILE);
  });

  test("le geste entier : lire, corriger dans l'éditeur, enregistrer", () => {
    const r = commande("noyau/modele/oceriser.ts", "--base", salle.base,
                       "--executant", salle.exe, "--langue", "grc", "--image", salle.photo,
                       "--rediger", "--ecrire", "--page", "514");
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /Enregistrée, marquée à vérifier/);
    // Ce qui est enregistré est ce que l'éditeur a laissé : le passage, sans l'en-tête,
    // sans la note, et sans l'appel de note que l'humain a retiré.
    assert.match(r.texte, /Μετὰ ταῦτα δή, εἶπον\nἀπείκασον τοιούτῳ πάθει\n/);
    assert.doesNotMatch(r.texte, /EN-TÊTE COURANT/);
    assert.doesNotMatch(r.texte, /πάθει¹/);
    assert.match(r.texte, /--relu/);

    // Et la marque se voit là où on cherchera la citation.
    const vu = commande("noyau/modele/trouver.ts", "--base", salle.base, "ἀπείκασον");
    assert.equal(vu.code, 0, vu.texte);
    assert.match(vu.texte, /à vérifier \(tesseract\)/);
  });

  test("un exécutant absent se dit, et ne jette pas sa pile", () => {
    const r = commande("noyau/modele/oceriser.ts", "--base", salle.base,
                       "--executant", join(salle.d, "nexiste-pas.json"),
                       "--langue", "grc", "--image", salle.photo);
    assert.notEqual(r.code, 0);
    assert.match(r.texte, /exécutant introuvable/);
    assert.doesNotMatch(r.texte, PILE);
  });

  test("deux façons de choisir données ensemble : refus, pas de préséance muette", () => {
    // L'une l'emportait en silence — trois instructions contradictoires, une retenue
    // sans un mot, et le passage enregistré n'était pas celui qu'on croyait demander.
    const r = oceriser("--lignes", "1", "--rediger", "--tout", "--ecrire");
    assert.notEqual(r.code, 0);
    assert.match(r.texte, /--lignes et --rediger et --tout/);
    assert.doesNotMatch(r.texte, PILE);
  });

  test("rédiger sans écrire jetterait le travail : refusé, et le dit", () => {
    const r = oceriser("--rediger");
    assert.notEqual(r.code, 0);
    assert.match(r.texte, /jetterait ce que vous venez de couper/);
    assert.doesNotMatch(r.texte, PILE);
  });

  test("un éditeur qui n'attend pas n'enregistre PAS la page entière", () => {
    // Le piège de tous les outils qui ouvrent un éditeur, et le plus discret : `code`
    // sans `--wait` rend la main aussitôt, le fichier est intact, et la page entière —
    // en-tête, note, pagination — entrait en base comme si on l'avait choisie. Git s'y
    // est cassé les dents pendant des années.
    const rien = join(salle.d, process.platform === "win32" ? "rien.cmd" : "rien.sh");
    writeFileSync(rien, process.platform === "win32" ? "@echo off\r\n" : "#!/bin/sh\nexit 0\n",
                  { mode: 0o755 });
    const avant = editeurPose.EDITOR;
    editeurPose.EDITOR = rien;
    try {
      const r = oceriser("--rediger", "--ecrire");
      assert.notEqual(r.code, 0);
      assert.match(r.texte, /n'a pas été touché/);
      assert.match(r.texte, /--wait/);
      assert.match(r.texte, /--tout/);
      assert.doesNotMatch(r.texte, PILE);
    } finally { editeurPose.EDITOR = avant!; }
  });

  test("un éditeur qu'on quitte sur un refus est un renoncement, pas une panne", () => {
    // `:cq` sous vim : le geste par lequel on dit « laisse tomber ». Une pile d'appels
    // serait la pire des réponses.
    const cq = join(salle.d, process.platform === "win32" ? "cq.cmd" : "cq.sh");
    writeFileSync(cq, process.platform === "win32" ? "@echo off\r\nexit /b 1\r\n"
                                                  : "#!/bin/sh\nexit 1\n", { mode: 0o755 });
    const avant = editeurPose.EDITOR;
    editeurPose.EDITOR = cq;
    try {
      const r = oceriser("--rediger", "--ecrire");
      assert.notEqual(r.code, 0);
      assert.match(r.texte, /rien n'est enregistré/);
      assert.doesNotMatch(r.texte, PILE);
    } finally { editeurPose.EDITOR = avant!; }
  });

  test("un éditeur qui ne se lance pas n'est pas un renoncement", () => {
    // Trouvé par l'intégration continue, sous Windows, et c'était un vrai défaut du
    // produit : `code` EST `code.cmd` là-bas, et Node refuse depuis 2024 de lancer un
    // `.cmd` sans shell. L'éditeur le plus répandu du monde aurait donc rendu « vous
    // avez renoncé » à tout utilisateur de Windows. On passe par le shell, et un
    // lancement qui échoue se distingue d'un refus.
    const avant = editeurPose.EDITOR;
    editeurPose.EDITOR = "cet-editeur-nexiste-pas-du-tout";
    try {
      const r = oceriser("--rediger", "--ecrire");
      assert.notEqual(r.code, 0);
      assert.match(r.texte, /ne s'est pas lancé/);
      assert.doesNotMatch(r.texte, /renoncé|refus/);
      assert.doesNotMatch(r.texte, PILE);
    } finally { editeurPose.EDITOR = avant!; }
  });

  test("EDITOR est une ligne de commande, pas un chemin", () => {
    // « code --wait », « emacsclient -nw » sont ce que les gens y écrivent, et c'est ce
    // que git accepte depuis toujours. Sans shell, on cherchait un exécutable nommé
    // « code --wait ».
    const avant = editeurPose.EDITOR;
    // Un « éditeur » à arguments : il garde les lignes 3 et 4, comme un humain le ferait.
    // Node partout, et non `sed -i` : le sed de macOS lit « -i -n » comme un suffixe de
    // sauvegarde nommé « -n », et garde tout le texte en doublant les lignes 3 et 4.
    editeurPose.EDITOR =
      `"${process.execPath}" -e "const f=process.argv[1];const{readFileSync,writeFileSync}=require('fs');writeFileSync(f,readFileSync(f,'utf8').split('\\n').slice(2,4).join('\\n'))"`;
    try {
      const r = oceriser("--rediger", "--ecrire");
      assert.equal(r.code, 0, r.texte);
      assert.match(r.texte, /Enregistrée, marquée à vérifier/);
      assert.doesNotMatch(r.texte, /EN-TÊTE COURANT/);
    } finally { editeurPose.EDITOR = avant!; }
  });

  test("une image qui n'existe pas se dit, au lieu de jeter node:fs", () => {
    // MESURÉ le 22 septembre : `copyFileSync` sur un chemin mal tapé rendait neuf lignes
    // de pile — et le chemin de l'atelier temporaire dedans — à quelqu'un qui vient de
    // photographier une page en salle de lecture. C'est le balayage de la surface
    // d'entrée du 19 septembre, que le chemin d'une image avait échappé.
    const seule = commande("noyau/modele/oceriser.ts", "--base", salle.base,
                           "--executant", salle.exe, "--langue", "grc",
                           "--image", join(salle.d, "pas-de-photo.png"));
    assert.notEqual(seule.code, 0, seule.texte);
    assert.match(seule.texte, /aucune image à cet endroit/);
    assert.doesNotMatch(seule.texte, PILE);
    assert.doesNotMatch(seule.texte, /ENOENT|copyfile/);
  });

  test("et dans un lot, elle est nommée SUR SA PAGE sans emporter les autres", () => {
    // Le premier essai écrit ici tenait la mauvaise propriété : il passait une image
    // absente EN PLUS de la bonne, donc un lot de deux — et attendait un échec. Le lot
    // survit à une page perdue, c'est la promesse du README, et c'est ça qu'il fallait
    // éprouver. Su en le lançant.
    const r = oceriser("--image", join(salle.d, "pas-de-photo.png"));
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /page p2 non lue : aucune image à cet endroit/);
    assert.match(r.texte, /Μετὰ ταῦτα δή/, "la page lisible est lue quand même");
    assert.doesNotMatch(r.texte, PILE);
  });

  test("l'édition se donne par son LIBELLÉ ici aussi, et l'œuvre s'y attache", () => {
    // La troisième porte prenait l'édition par son identifiant — un ULID, qu'on ne tape
    // pas, en salle de lecture moins qu'ailleurs — et ne demandait ni l'œuvre, ni son
    // auteur, ni le rôle, que les deux autres demandent. C'est pourtant la porte où
    // l'œuvre est le plus évidente : on photographie un ouvrage qu'on a sous les yeux.
    assert.equal(commande("noyau/modele/editions.ts", "--base", salle.base,
                          "--nommer", "Les Belles Lettres, 1932").code, 0);
    const r = oceriser("--langue", "grc", "--image", salle.photo, "--tout", "--ecrire",
                       "--edition", "Belles Lettres", "--oeuvre", "La République",
                       "--oeuvre-tri", "République, La", "--auteur", "Platon");
    assert.equal(r.code, 0, r.texte);
    const oeuvres = commande("noyau/modele/oeuvres.ts", "--base", salle.base, "--liste");
    assert.match(oeuvres.texte, /La République/);
    assert.match(oeuvres.texte, /rangée sous « République, La »/);
    assert.match(oeuvres.texte, /Platon/);
  });

  test("un refus au moment d'écrire ne laisse pas l'œuvre derrière lui", () => {
    // L'œuvre se résout DANS l'écriture, et non avant l'océrisation : avant, le point de
    // reprise aurait couvert l'appel au moteur, donc gardé le verrou d'écriture pendant
    // toute la lecture — ce que « les commandes restent libres pendant que l'écran est
    // ouvert » interdit.
    const b = join(dossierTemporaire("ibid-ocr-orph-"), "t.db");
    const r = oceriser("--base", b, "--langue", "grc", "--image", salle.photo,
                       "--tout", "--ecrire", "--oeuvre", "Œuvre fantôme",
                       "--auteur", "Auteur fantôme", "--role", "paraphrase");
    assert.notEqual(r.code, 0, r.texte);
    assert.match(r.texte, /rôle inconnu/);
    const liste = commande("noyau/modele/oeuvres.ts", "--base", b, "--liste");
    assert.doesNotMatch(liste.texte, /fantôme/i);
  });

  test("un auteur sans œuvre est refusé AVANT que le moteur ne tourne", () => {
    const r = oceriser("--langue", "grc", "--image", salle.photo, "--auteur", "Platon");
    assert.notEqual(r.code, 0, r.texte);
    assert.match(r.texte, /s'attache à une œuvre/);
    // Le moteur n'a rien lu : sa ligne d'en-tête n'apparaît pas.
    assert.doesNotMatch(r.texte, /Lu par tesseract/);
  });

  test("la langue n'a pas de défaut, et c'est la seule option qui n'en a pas", () => {
    // Un défaut la devinerait à la place du moteur, et une page de grec lue en croyant
    // lire du français ne rend pas d'erreur : elle rend du latin plausible.
    const r = commande("noyau/modele/oceriser.ts", "--base", salle.base,
                       "--executant", salle.exe, "--image", salle.photo);
    assert.notEqual(r.code, 0);
    assert.match(r.texte, /usage : oceriser/);
  });

  test("une langue que le moteur ne déclare pas se dit avant de dépenser une seconde", () => {
    const r = commande("noyau/modele/oceriser.ts", "--base", salle.base,
                       "--executant", salle.exe, "--langue", "he", "--image", salle.photo);
    assert.notEqual(r.code, 0);
    assert.match(r.texte, /ne déclare pas savoir lire he/);
    assert.doesNotMatch(r.texte, PILE);
  });
});


describe("une option sans valeur n'avale pas la suivante", () => {
  // LE DÉFAUT, ET SON COÛT. Vingt-deux commandes définissaient chacune son lecteur
  // d'options, et toutes la même ligne : la valeur, c'est « le mot d'après ». Donc
  // `citer --texte --langue fr` enregistrait une citation dont le TEXTE était
  // « --langue », en annonçant que tout allait bien. Et `--langue` en dernière position
  // ne rendait rien, donc le défaut s'appliquait : une citation grecque entrait en
  // français, sans un mot. Une faute de frappe écrivait du faux dans la base.

  test("la valeur qui est une autre option est refusée, et rien n'est écrit", () => {
    const b = join(dossierTemporaire("ibid-cmd-opt-"), "t.db");
    const r = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                       "--texte", "--langue", "fr");
    assert.equal(r.code, 2, r.texte);
    assert.match(r.texte, /--texte attend une valeur/);
    assert.doesNotMatch(r.texte, PILE);
    // Ce que l'essai garde vraiment : la base ne porte pas une citation « --langue ».
    const apres = commande("noyau/modele/trouver.ts", "--base", b, "langue");
    assert.doesNotMatch(apres.texte, /--langue/);
  });

  test("une option en dernière position ne retombe pas sur son défaut", () => {
    const b = join(dossierTemporaire("ibid-cmd-opt2-"), "t.db");
    // `--langue` a un défaut, « fr ». C'est ce qui rendait le cas muet : la citation
    // entrait, dans la mauvaise langue, et la commande disait que tout allait bien.
    const r = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                       "--texte", "Μῆνιν ἄειδε", "--langue");
    assert.equal(r.code, 2, r.texte);
    assert.match(r.texte, /il n'y a rien après/);
    assert.match(r.texte, /en silence/);
  });

  test("la forme collée est lue, et elle est l'issue pour une vraie valeur en deux tirets", () => {
    const b = join(dossierTemporaire("ibid-cmd-opt3-"), "t.db");
    const r = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                       "--texte=--langue", "--langue=grc");
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /^texte\s+--langue$/m);
    assert.match(r.texte, /^langue\s+grc$/m);
  });

  test("et la règle vaut pour les vingt-deux portes, pas pour celle qu'on a corrigée", () => {
    // Une règle appliquée à une porte sur vingt-deux n'est pas une règle — c'est ce que
    // cette session a réappris trois fois. Le lecteur est UN, et cet essai le vérifie
    // depuis une autre commande que celle qui a révélé le défaut.
    const b = join(dossierTemporaire("ibid-cmd-opt4-"), "t.db");
    const r = commande("noyau/modele/editions.ts", "--base", b, "--nommer", "--de", "x");
    assert.equal(r.code, 2, r.texte);
    assert.match(r.texte, /--nommer attend une valeur, et la suivante est --de/);
    assert.match(r.texte, /--nommer=--de/);
    assert.equal(commande("noyau/modele/editions.ts", "--base", b).texte.includes("--de"),
                 false, "une édition nommée « --de » est entrée");
  });

  test("trois façons de dire d'où vient la source s'excluent, avant toute base", () => {
    const d = dossierTemporaire("ibid-cmd-opt5-");
    const b = join(d, "jamais-creee.db");
    for (const [a, motif] of [
      [["--sans-source", "--edition", "Budé"], /se contredisent/],
      [["--source", "ABCD", "--bibliotheque", "1", "--edition", "Budé"], /n'en donner qu'une/],
      [["--source", "ABCD", "--bibliotheque", "1", "--sans-source"], /N'en donner qu'un\./],
    ] as const) {
      const r = commande("noyau/modele/saisie.ts", "--base", b, ...a,
                         "--texte", "un texte", "--langue", "fr");
      assert.equal(r.code, 2, r.texte);
      assert.match(r.texte, motif);
    }
    // Et rien n'a été créé : une ligne de commande qui se contredit ne doit pas laisser
    // une base neuve derrière elle, que son auteur retrouvera vide en se demandant où
    // sont ses citations.
    assert.equal(existsSync(b), false, "une base neuve est restée");
  });
});

describe("les dossiers se tiennent au terminal", () => {
  test("créer, ranger par le chemin, lister, supprimer en deux temps", () => {
    const b = join(dossierTemporaire("ibid-cmd-dossiers-"), "t.db");
    assert.equal(commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--texte", "la caverne et ses ombres", "--langue", "fr").code, 0);
    const d = (...a: string[]) => commande("noyau/modele/dossiers.ts", "--base", b, ...a);
    assert.equal(d("--creer", "Platon").code, 0);
    assert.match(d("--creer", "Livre VII", "--sous", "Platon").texte, /Platon › Livre VII/);
    const range = d("--ranger", "Platon > Livre VII", "--trouve", "caverne");
    assert.equal(range.code, 0, range.texte);
    assert.match(range.texte, /Rangée dans « Platon › Livre VII »/);
    const liste = d("--liste");
    assert.match(liste.texte, /non classées : 0/);
    assert.match(liste.texte, /Platon {2}\(0, 1 avec les sous-dossiers\)/);
    // Supprimer annonce d'abord, et un dossier qui en porte d'autres se refuse lisiblement.
    assert.match(d("--supprimer", "Platon").texte, /Rien n'a été supprimé/);
    const refus = d("--supprimer", "Platon", "--ecrire");
    assert.equal(refus.code, 1, refus.texte);
    assert.match(refus.texte, /les déplacer ou les supprimer d'abord/);
    assert.doesNotMatch(refus.texte, PILE);
    assert.match(d("--supprimer", "Livre VII", "--ecrire").texte, /aucune citation/);
    assert.match(d("--liste").texte, /non classées : 1/);
  });
});

describe("une option que la commande ne connaît pas n'entre pas dans la requête", () => {
  // CINQ COMMANDES SUR VINGT-CINQ refusaient une option inconnue. Les vingt autres ne se
  // contentaient pas de l'ignorer : elles en avalaient la VALEUR. `rendre --stlye chicago
  // "Chante"` cherchait « chicago Chante » et répondait « rien » ; `chercher --lange fr`
  // cherchait « fr ». La réponse est vide, elle est plausible, et rien ne distingue
  // « votre citation n'y est pas » de « votre option est mal tapée ».

  test("la valeur d'une option mal tapée ne devient pas un mot de la requête", () => {
    const b = join(dossierTemporaire("ibid-cmd-inc-"), "t.db");
    assert.equal(commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--texte", "Chante, déesse", "--langue", "fr").code, 0);
    for (const [fichier, args] of [
      ["noyau/rendu/rendre.ts", ["--stlye", "chicago", "--brut", "Chante"]],
      ["noyau/recherche/rechercher.ts", ["--texte", "Chante", "--lange", "fr"]],
    ] as const) {
      const r = commande(fichier, "--base", b, ...args);
      assert.equal(r.code, 2, r.texte);
      assert.match(r.texte, /option inconnue/);
      // Ce qui compte : le refus dit pourquoi ça se voyait si mal.
      assert.match(r.texte, /question que vous n'avez pas posée/);
      assert.doesNotMatch(r.texte, PILE);
    }
  });

  test("un drapeau ne prend pas de valeur, plutôt que de n'être vu par personne", () => {
    // `--ecrire=oui` passait le contrôle des options — le nom est connu — puis n'était vu
    // par personne, un drapeau se lisant par présence. La commande annonçait donc ce
    // qu'elle FERAIT, à qui venait de demander qu'elle le fasse.
    const b = join(dossierTemporaire("ibid-cmd-drap-"), "t.db");
    assert.equal(commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--texte", "à supprimer", "--langue", "fr").code, 0);
    const r = commande("noyau/modele/supprimer.ts", "--base", b, "--trouve", "supprimer",
                       "--ecrire=oui");
    assert.equal(r.code, 2, r.texte);
    assert.match(r.texte, /ne prend pas de valeur/);
    // Et la citation est toujours là : le refus n'a pas fait à moitié ce qu'il refuse.
    assert.match(commande("noyau/modele/trouver.ts", "--base", b, "supprimer").texte,
                 /à supprimer/);
  });

  test("le locator se donne nu, aux DEUX portes, et le refus montre le doublon", () => {
    // Le 19 septembre, le jeu d'essai stockait « p. 273 » et toute référence sortait
    // « p. p. 273 ». La fixture a été corrigée, la convention écrite là où l'on saisit,
    // et la porte a continué d'accepter la forme fautive pendant trois jours.
    const b = join(dossierTemporaire("ibid-cmd-loc-"), "t.db");
    const r = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                       "--texte", "un texte", "--langue", "fr", "--page", "p. 273");
    assert.equal(r.code, 1, r.texte);
    assert.match(r.texte, /« p\. p\. 273 »/, "le refus montre ce qui serait sorti");
    assert.doesNotMatch(r.texte, PILE);

    assert.equal(commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--texte", "un texte", "--langue", "fr", "--page", "273").code, 0);
    const v = commande("noyau/modele/versionner.ts", "--base", b, "--trouve", "un texte",
                       "--texte", "sa traduction", "--langue", "grc", "--page", "pp. 12-14");
    assert.equal(v.code, 1, v.texte);
    assert.match(v.texte, /se donne NU/);
  });
});

describe("les deux écritures d'une option disent la même chose", () => {
  // LA FORME COLLÉE A ÉTÉ AJOUTÉE LE 22 SEPTEMBRE, et trois lecteurs faits à la main ne
  // la voyaient pas. Le pire : `chercher "e" --tag=X` rendait QUATRE citations au lieu
  // d'une — le critère disparaissait, et l'en-tête ne mentionnait même pas le tag, donc
  // la liste était cohérente avec une question qu'on n'avait pas posée. Rendre PLUS que
  // ce qu'on demande, en silence, est ce que l'invariant 7 interdit.

  const monterLaBase = (nom: string) => {
    const b = join(dossierTemporaire(nom), "t.db");
    assert.equal(commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--texte", "Chante, déesse", "--langue", "fr").code, 0);
    assert.equal(commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--texte", "une autre citation", "--langue", "fr").code, 0);
    assert.equal(commande("noyau/modele/concepts.ts", "--base", b, "--tag", "mimèsis",
                          "--trouve", "Chante").code, 0);
    return b;
  };

  test("un axe répétable restreint autant collé qu'espacé", () => {
    const b = monterLaBase("ibid-cmd-colle-");
    const espace = commande("noyau/recherche/rechercher.ts", "--base", b, "citation",
                            "--tag", "mimèsis");
    const colle = commande("noyau/recherche/rechercher.ts", "--base", b, "citation",
                           "--tag=mimèsis");
    // Le même compte, et pas seulement « ça marche » : c'est l'écart entre les deux qui
    // était le défaut, et il était muet.
    const compte = (t: string) => t.match(/(\d+) citation\(s\)/)?.[1];
    assert.equal(compte(colle.texte), compte(espace.texte), colle.texte);
    assert.match(colle.texte, /tag mimèsis/, "le tag doit être annoncé");
    // Et il RESTREINT : sans lui, « citation » en ramène davantage.
    const sans = commande("noyau/recherche/rechercher.ts", "--base", b, "citation");
    assert.notEqual(compte(sans.texte), compte(colle.texte),
                    "le tag ne restreint rien : il a disparu");
  });

  test("« --base=fichier » ouvre CETTE base, et n'en crée pas une vide à côté", () => {
    const b = monterLaBase("ibid-cmd-colle2-");
    const r = commande("noyau/modele/trouver.ts", `--base=${b}`, "Chante");
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /Chante, déesse/);
    // La boucle d'avant ne voyait pas cette forme : elle ouvrait `ibid.db` du dossier
    // courant, en créait un vide au passage, et annonçait « Aucune citation dans
    // undefined » — une valeur de JavaScript à l'écran.
    assert.doesNotMatch(r.texte, /ibid\.db n'existait pas/);
    assert.doesNotMatch(r.texte, /undefined/);
  });

  test("un DRAPEAU n'avale pas le mot qui le suit", () => {
    // La correction de la forme collée a failli poser ce défaut-là : sauter le mot
    // d'après une option vaut pour celles qui prennent une valeur, et
    // `--malgre-la-synchro` n'en prend pas. Le premier mot de la requête y passait.
    const b = monterLaBase("ibid-cmd-colle3-");
    const r = commande("noyau/modele/trouver.ts", "--base", b, "--malgre-la-synchro",
                       "Chante");
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /Chante, déesse/);
  });

  test("« --style=nom » est lu comme « --style nom »", () => {
    const b = monterLaBase("ibid-cmd-colle4-");
    const espace = commande("noyau/rendu/rendre.ts", "--base", b, "--style",
                            "nimportequoi", "Chante");
    const colle = commande("noyau/rendu/rendre.ts", "--base", b, "--style=nimportequoi",
                           "Chante");
    // Sans le style, la commande rendrait le texte SANS référence et sans se plaindre :
    // un texte nu qu'on colle dans un mémoire en croyant qu'il porte sa source.
    assert.equal(colle.code, espace.code, colle.texte);
    // Le refus dépend de la machine : sans Zotero, pas de dossier de styles ; avec, le
    // style manque dans ce dossier.
    assert.match(colle.texte, /n'est pas un chemin de fichier|style introuvable|aucun style « nimportequoi »/);
  });
});

describe("une base qu'un autre programme garde pour lui", () => {
  test("se dit, en nommant Zotero, au lieu d'une pile « database is locked »", async () => {
    // Trouvé sur la machine de l'auteur : le premier greffon ouvrait la base en mode
    // exclusif, et `trouver` comme l'écran jetaient une pile d'appels.
    const b = join(dossierTemporaire("ibid-cmd-tenue-"), "t.db");
    const neuve = ouvrir(b); migrer(neuve); neuve.close();
    const { DatabaseSync } = await import("node:sqlite");
    const tenante = new DatabaseSync(b);
    try {
      tenante.exec("PRAGMA locking_mode = EXCLUSIVE");
      tenante.exec("CREATE TABLE IF NOT EXISTS t (x); INSERT INTO t VALUES (1)");
      writeFileSync(`${b}.verrou`, JSON.stringify({ pid: process.pid, port: 0, depuis: new Date().toISOString() }));
      for (const [chemin, ...a] of [["noyau/modele/trouver.ts", "Chante"],
                                    ["coques/web/service.ts"]]) {
        const r = commande(chemin!, "--base", b, ...a);
        assert.equal(r.code, 1, r.texte);
        assert.match(r.texte, /tenue par Zotero, avec le greffon Ibid/);
        assert.doesNotMatch(r.texte, PILE);
      }
    } finally { tenante.close(); }
  });
});

describe("la langue est une étiquette, et les trois portes le tiennent", () => {
  test("« Grec ancien » est refusé à la saisie comme au versionnement", () => {
    // Mesuré le 22 septembre : n'importe quelle chaîne entrait. « fr » et « francais »
    // faisaient deux langues, et une recherche restreinte à `fr` rendait MOINS que ce
    // qu'on demandait, sans le dire.
    const b = join(dossierTemporaire("ibid-cmd-lang-"), "t.db");
    const r = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                       "--texte", "un texte", "--langue", "Grec ancien");
    assert.equal(r.code, 1, r.texte);
    assert.match(r.texte, /n'est pas une étiquette de langue/);
    assert.doesNotMatch(r.texte, PILE);

    assert.equal(commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--texte", "un texte", "--langue", "grc").code, 0);
    const v = commande("noyau/modele/versionner.ts", "--base", b, "--trouve", "un texte",
                       "--texte", "sa traduction", "--langue", "fr_FR");
    assert.equal(v.code, 1, v.texte);
    assert.match(v.texte, /n'est pas une étiquette de langue/);
  });

  test("une étiquette qu'ICU ignore passe, et se signale UNE fois", () => {
    // `hbo` est juste. L'avis sert la première fois ; répété à chaque citation d'un
    // corpus d'hébreu, il deviendrait un avis qu'on apprend à ne plus lire — et il
    // couvrirait alors la fois où il aurait servi.
    const b = join(dossierTemporaire("ibid-cmd-lang2-"), "t.db");
    const un = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                        "--texte", "un psaume", "--langue", "hbo");
    assert.equal(un.code, 0, un.texte);
    assert.match(un.texte, /aucune langue connue n'y répond/);
    const deux = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--texte", "un autre psaume", "--langue", "hbo");
    assert.equal(deux.code, 0, deux.texte);
    assert.doesNotMatch(deux.texte, /aucune langue connue/);
  });
});

describe("ce qu'une citation dit d'elle-même à la saisie", () => {
  test("une traduction saisie SEULE le dit, au lieu d'être l'original du passage", () => {
    // LE TROU. `versionner` sait poser un rôle depuis qu'il existe ; `citer` non. Toute
    // citation entrée était donc « original » — et entrer d'abord la traduction
    // française d'un texte grec est le cas courant, pas l'exception.
    const b = join(dossierTemporaire("ibid-cmd-role-"), "t.db");
    const r = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                       "--texte", "Je descendis hier au Pirée", "--langue", "fr",
                       "--role", "translation");
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /^rôle\s+translation$/m);

    // Et le défaut ne s'affiche pas : une ligne « rôle original » sur toutes les
    // citations serait du bruit, et le bruit couvre ce qui compte.
    const o = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                       "--texte", "Κατέβην χθὲς", "--langue", "grc");
    assert.doesNotMatch(o.texte, /rôle/);
  });

  test("le reçu relit le rôle DE LA BASE, et non de ce qu'on a tapé", () => {
    // Premier jet de cette ligne : elle affichait l'argument. C'est « rendre compte de ce
    // qu'on croit avoir demandé », ce que l'en-tête du reçu interdit — un rôle refusé
    // plus loin dans la chaîne se serait affiché quand même.
    const b = join(dossierTemporaire("ibid-cmd-role2-"), "t.db");
    const r = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                       "--texte", "un texte", "--langue", "fr", "--role", "paraphrase");
    assert.notEqual(r.code, 0, r.texte);
    assert.match(r.texte, /rôle inconnu : paraphrase/);
    assert.doesNotMatch(r.texte, PILE);
  });

  test("une saisie refusée ne laisse derrière elle ni œuvre ni auteur", () => {
    // L'œuvre s'écrit AVANT la citation — `saisir` attend un identifiant qui existe déjà.
    // Un refus après coup laissait donc les deux en base, sans aucun passage, invisibles
    // jusqu'à ce qu'on liste les œuvres.
    const b = join(dossierTemporaire("ibid-cmd-orph-"), "t.db");
    const r = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                       "--oeuvre", "Œuvre fantôme", "--auteur", "Auteur fantôme",
                       "--texte", "x", "--langue", "Grec ancien");
    assert.notEqual(r.code, 0, r.texte);
    const liste = commande("noyau/modele/oeuvres.ts", "--base", b, "--liste");
    assert.doesNotMatch(liste.texte, /fantôme/i, "une œuvre orpheline est restée");
  });

  test("l'œuvre entrée à la saisie paraît au reçu, avec sa forme à trier", () => {
    const b = join(dossierTemporaire("ibid-cmd-oeuvre-"), "t.db");
    const r = commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                       "--texte", "un texte", "--langue", "fr",
                       "--oeuvre", "La République", "--oeuvre-tri", "République, La",
                       "--auteur", "Platon");
    assert.equal(r.code, 0, r.texte);
    assert.match(r.texte, /œuvre\s+La République\s+\[rangée sous « République, La »\]/);
    assert.match(r.texte, /^auteur\s+Platon$/m);
  });
});

describe("une collection se désigne pareil aux quatre portes", () => {
  // MESURÉ le 23 septembre, en refaisant le parcours entier d'un utilisateur : quatre
  // portes prennent une collection, et elles se comportaient de trois façons.
  // `chercher --dans` ne prenait que le libellé ; `reviser --creer --collection` que
  // l'identifiant — un ULID, qu'on ne tape pas — et répondait « aucune collection
  // chapitre I » à qui venait de la créer sous ce nom ; `rendre` et `passages` les deux,
  // par un idiome recopié à l'identique dans les deux fichiers. Aucune ne prenait un
  // fragment.

  const monter = (nom: string) => {
    const b = join(dossierTemporaire(nom), "t.db");
    assert.equal(commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--texte", "Chante, déesse", "--langue", "fr").code, 0);
    assert.equal(commande("noyau/modele/collections.ts", "--base", b,
                          "--dans", "chapitre I", "--trouve", "Chante").code, 0);
    return b;
  };

  test("les quatre prennent le libellé, l'identifiant et un fragment", () => {
    const b = monter("ibid-cmd-col-");
    const id = commande("noyau/modele/collections.ts", "--base", b, "--liste").texte
      .match(/[0-9A-HJKMNP-TV-Z]{26}/)?.[0]
      ?? (() => {
        // La liste montre le libellé, pas l'identifiant : on le prend par `voir`.
        const v = commande("noyau/rendu/passages-cites.ts", "--base", b,
                           "--collection", "chapitre I", "--json").texte;
        return JSON.parse(v).collection as string;
      })();

    for (const [fichier, avant, apres] of [
      ["noyau/recherche/rechercher.ts", ["--dans"], []],
      ["noyau/rendu/rendre.ts", ["--brut", "--collection"], []],
      ["noyau/rendu/passages-cites.ts", ["--collection"], []],
      ["noyau/memo/reviser.ts", ["--creer", "quote_to_source", "--collection"], []],
    ] as const)
      for (const designation of ["chapitre I", id, "chapitre"]) {
        const r = commande(fichier, "--base", b, ...avant, designation, ...apres);
        assert.doesNotMatch(r.texte, /aucune collection|se pose par lot/i,
                            `${fichier} refuse « ${designation} »`);
      }
  });

  test("un fragment qui en désigne deux refuse, en les nommant", () => {
    // Se tromper de travail, c'est écrire dans le mauvais chapitre : la porte nomme les
    // candidates plutôt que d'en choisir une.
    const b = monter("ibid-cmd-col2-");
    assert.equal(commande("noyau/modele/collections.ts", "--base", b,
                          "--dans", "chapitre II", "--trouve", "Chante").code, 0);
    const r = commande("noyau/rendu/rendre.ts", "--base", b, "--brut",
                       "--collection", "chapitre");
    assert.notEqual(r.code, 0, r.texte);
    assert.match(r.texte, /chapitre I/);
    assert.match(r.texte, /chapitre II/);
    assert.doesNotMatch(r.texte, PILE);
  });

  test("le libellé EXACT l'emporte sur le fragment", () => {
    // Sans cette priorité, une collection dont le nom est le préfixe d'une autre devient
    // indésignable : « chapitre » serait ambigu pour la collection qui s'appelle
    // exactement « chapitre ».
    const b = monter("ibid-cmd-col3-");
    assert.equal(commande("noyau/modele/collections.ts", "--base", b,
                          "--dans", "chapitre", "--trouve", "Chante").code, 0);
    const r = commande("noyau/rendu/passages-cites.ts", "--base", b,
                       "--collection", "chapitre");
    assert.equal(r.code, 0, r.texte);
    assert.doesNotMatch(r.texte, /désigne 2/);
  });
});

describe("une désignation vide ne désigne rien", () => {
  // MA FAUTE, du 22 puis du 23 septembre, trouvée en sondant mes propres corrections.
  // Les deux désignations — l'édition, la collection — cherchent un fragment par
  // `includes`, et `includes("")` est vrai de TOUT libellé. Une chaîne vide choisissait
  // donc la seule édition de la base, ou refusait comme « ambiguë » s'il y en avait deux.
  //
  // Le cas de l'édition ÉCRIT : mesuré, `--edition=` a attaché « Budé » à une version
  // dont l'auteur venait de dire qu'elle n'avait pas d'édition. Une source fausse portée
  // par une citation est ce que tout l'appareil existe pour empêcher.

  test("« --edition= » n'attache pas la seule édition de la base", () => {
    const b = join(dossierTemporaire("ibid-cmd-vide-"), "t.db");
    assert.equal(commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--texte", "un texte", "--langue", "fr").code, 0);
    assert.equal(commande("noyau/modele/editions.ts", "--base", b, "--nommer", "Budé").code, 0);
    const r = commande("noyau/modele/versionner.ts", "--base", b, "--trouve", "un texte",
                       "--texte", "sa traduction", "--langue", "grc", "--edition=");
    assert.notEqual(r.code, 0, r.texte);
    assert.match(r.texte, /la désignation est vide/);
    // Et RIEN n'est entré : le refus ne laisse pas la moitié du geste.
    assert.doesNotMatch(commande("noyau/modele/trouver.ts", "--base", b, "traduction").texte,
                        /sa traduction/);
  });

  test("une collection vide est refusée, au lieu de prendre la seule qui existe", () => {
    const b = join(dossierTemporaire("ibid-cmd-vide2-"), "t.db");
    assert.equal(commande("noyau/modele/saisie.ts", "--base", b, "--sans-source",
                          "--texte", "un texte", "--langue", "fr").code, 0);
    assert.equal(commande("noyau/modele/collections.ts", "--base", b,
                          "--dans", "chapitre I", "--trouve", "un texte").code, 0);
    // UNE ESPACE, ET NON LA CHAÎNE VIDE : le premier jet de cet essai passait
    // `--collection=`, que la commande tient pour absente et qui n'atteint donc jamais la
    // désignation — il passait sans le garde, pour la mauvaise raison. Une espace est
    // une valeur, et c'est elle qui choisissait la seule collection de la base.
    const r = commande("noyau/rendu/rendre.ts", "--base", b, "--brut", "--collection", " ");
    assert.notEqual(r.code, 0, r.texte);
    assert.match(r.texte, /la désignation est vide/);
    assert.doesNotMatch(r.texte, PILE);
  });
});

describe("ce que les commandes demandent à Node", () => {
  // Le 21 septembre, en mesurant ce qu'il faut sur une machine nue pour monter Ibid :
  // vingt-quatre scripts de `package.json` passaient `--experimental-sqlite`, et deux
  // harnais d'essais le passaient à leur tour aux sous-processus. Vingt-six copies d'une
  // même connaissance — et la connaissance était fausse depuis le plancher annoncé.
  //
  // Un drapeau expérimental devenu inutile n'est pas inerte. Node ne l'ignore pas quand
  // il le retire : il sort sur « node: bad option: --experimental-sqlite », avant
  // d'exécuter la moindre ligne. Le jour venu, TOUTES les commandes meurent d'un coup,
  // sur un message qui nomme Node et pas Ibid, chez quelqu'un dont le `engines` du dépôt
  // invite précisément la version récente qui vient de le retirer.
  //
  // D'où les deux essais ci-dessous. Le premier tient la promesse sur la machine qui
  // tourne — et l'intégration continue en fait tourner une au plancher exactement, 22.18,
  // ce qui est le seul endroit où la mesure compte. Le second interdit que la copie
  // revienne.

  test("`node:sqlite` et le TypeScript n'exigent aucun drapeau", async () => {
    const { DatabaseSync } = await import("node:sqlite");
    const d = new DatabaseSync(":memory:");
    try {
      d.exec("CREATE TABLE t(a)");
      // Et ce fichier-ci est du TypeScript, exécuté sans `--experimental-strip-types`
      // puisque `npm test` ne le passe plus : l'essai qui tourne EST la preuve.
      const typé: number = 1;
      assert.equal(typé, 1);
    } finally { d.close(); }
  });

  test("toute commande que le README montre existe vraiment", () => {
    // Le 21 septembre, `npm start` a été écrit dans le README et répondu « Missing
    // script » sur la machine de l'auteur : sa copie était sur `main`, que le README
    // décrivant `dev` ne peut pas connaître. La cause était la topologie des branches, et
    // aucun essai ne l'aurait attrapée — mais la FORME, elle, se garde : un mode d'emploi
    // qui montre une commande absente donne un refus de npm, pas une erreur d'Ibid, et
    // c'est la première chose que voit quelqu'un qui monte l'outil.
    const paquet = JSON.parse(readFileSync(join(RACINE, "package.json"), "utf8")) as
      { scripts: Record<string, string> };
    const readme = readFileSync(join(RACINE, "README.md"), "utf8");
    const montrées = new Set<string>();
    for (const m of readme.matchAll(/\bnpm run ([a-z-]+)/g)) montrées.add(m[1]!);
    if (/\bnpm start\b/.test(readme)) montrées.add("start");
    assert.ok(montrées.size > 15, `le README ne montre que ${montrées.size} commandes`);
    const absentes = [...montrées].filter((n) => !(n in paquet.scripts));
    assert.deepEqual(absentes, [], `montrées par le README, absentes des scripts : ${absentes}`);
  });

  test("aucun script du dépôt ne passe de drapeau expérimental", () => {
    const paquet = JSON.parse(readFileSync(join(RACINE, "package.json"), "utf8")) as
      { scripts: Record<string, string> };
    const fautifs = Object.entries(paquet.scripts)
      .filter(([, ligne]) => ligne.includes("--experimental-"))
      .map(([nom]) => nom);
    assert.deepEqual(fautifs, [],
      `drapeau expérimental dans : ${fautifs.join(", ")} — inutile depuis le plancher ` +
      `annoncé, et fatal le jour où Node le retire.`);

    // Le harnais de cette suite non plus : c'est lui qui lance les commandes, et une
    // commande lancée ici avec un drapeau que l'utilisateur n'a pas ne prouve rien de
    // ce que l'utilisateur vivra.
    assert.deepEqual(NODE.filter((d) => d.startsWith("--experimental-")), []);
  });
});
