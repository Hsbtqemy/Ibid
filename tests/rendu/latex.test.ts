import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { dossierTemporaire } from "../temporaire.ts";
import { latex, echapperTex } from "../../noyau/rendu/latex.ts";
import type { Paragraphe } from "../../noyau/rendu/docx.ts";

// Le seul contrôle qui vaille pour la case de REN-1 — « un fichier qui compile sans
// intervention » — est qu'un vrai LuaLaTeX le compile. Sans lui ici, l'essai le dit au lieu
// de passer pour vert.
const lualatex = spawnSync("lualatex", ["--version"], { encoding: "utf8" }).status === 0;

const GUILLEMETS = (t: string) => `&#171;&#160;${t}&#160;&#187;`;

describe("le document LaTeX", () => {
  test("les caractères que TeX lit comme des commandes s'impriment", () => {
    assert.equal(echapperTex("50 % de $ & # _ ^ ~ \\ { }"),
      "50 \\% de \\$ \\& \\# \\_ \\textasciicircum{} \\textasciitilde{} \\textbackslash{} \\{ \\}");
  });

  test("les espaces du profil deviennent celles de TeX, et un vers reste un vers", () => {
    assert.equal(echapperTex("dit\u00A0: oui\u202F!"), "dit~: oui\\,!");
    // `\newline` et non `\\` : un vers qui commence par un crochet serait lu comme une
    // longueur.
    assert.equal(echapperTex("premier vers\n[second]"), "premier vers\\newline{}[second]");
  });

  test("les isolants directionnels et les caractères de contrôle ne passent pas", () => {
    assert.equal(echapperTex("\u2067שלום\u2069 et\u000C fin"), "שלום et fin");
  });

  test("la mise en forme de la référence survit — italique, petites capitales, exposant", () => {
    const t = latex([{ html: GUILLEMETS("texte"), langue: "fr", placement: "note",
      note: 'n<sup>o</sup> 23, <span style="font-variant:small-caps;">Bréan</span>, <i>Titre</i>' }]);
    assert.match(t, /\\footnote\{n\\textsuperscript\{o\} 23, \\textsc\{Bréan\}, \\textit\{Titre\}\}/);
  });

  test("l'appel se pose avant la ponctuation finale quand le profil le veut", () => {
    const p: Paragraphe = { html: GUILLEMETS("positif."), langue: "fr", note: "Réf.",
                            placement: "note", appelAvantPonctuation: true };
    assert.match(latex([p]), /«~positif\\footnote\{Réf\.\}\.~»/);
    assert.match(latex([{ ...p, appelAvantPonctuation: false }]), /«~positif\.~»\\footnote\{Réf\.\}/);
  });

  test("seul le texte cité change de langue — ni les guillemets, ni la référence", () => {
    // Des guillemets français dans un passage en hébreu se composeraient de droite à
    // gauche et changeraient de côté ; une référence française aussi.
    const t = latex([{ html: GUILLEMETS("בְּרֵאשִׁית"), langue: "he", note: "(Gn 1,1)",
                       placement: "texte" }]);
    assert.match(t, /«~\\foreignlanguage\{hebrew\}\{בְּרֵאשִׁית\}~» \(Gn 1,1\)/);
    assert.match(t, /\\usepackage\[bidi=basic\]\{babel\}/);
    assert.match(t, /\\babelprovide\[import\]\{hebrew\}/);
  });

  test("une langue que babel ne connaît pas se compose dans celle du document", () => {
    // La déclarer ferait échouer la compilation : c'est ce que la case interdit.
    const t = latex([{ html: GUILLEMETS("x"), langue: "zzz-x-foo" }]);
    assert.doesNotMatch(t, /zzz|foreignlanguage/);
    assert.doesNotMatch(t, /bidi=basic/, "aucune écriture de droite à gauche, aucun bidi");
  });

  test("une écriture de droite à gauche allume le bidi, même sous une étiquette inconnue", () => {
    // Sans lui, LuaTeX compose l'hébreu dans l'ordre de saisie — à l'envers, sans erreur.
    // Vu à l'œil sur un yiddish, que la liste de babel ne connaît pas, et sur un mot hébreu
    // dans une phrase française.
    assert.match(latex([{ html: GUILLEMETS("אַ ייִדיש ליד"), langue: "yi" }]), /\[bidi=basic\]/);
    assert.match(latex([{ html: "Il écrit שָׁלוֹם ici.", langue: "fr" }]), /\[bidi=basic\]/);
    assert.match(latex([{ html: "x", langue: "fr", note: "cf. שָׁלוֹם", placement: "note" }]),
      /\[bidi=basic\]/);
  });

  test("un bloc est une citation détachée, sans guillemets à retirer", () => {
    const t = latex([{ html: "un long passage", langue: "fr", retrait: true }]);
    assert.match(t, /\\begin\{quote\}\nun long passage\n\\end\{quote\}/);
  });

  test("l'index garde notre ordre, et tait la page qui répète la précédente", () => {
    const t = latex([
      { html: "a", langue: "fr", signet: "c1" },
      { html: "b", langue: "fr", signet: "c 2" },
      { html: "Index", langue: "und", style: "IndexHeading", sautDePage: true },
      { html: "Rép. 514a", langue: "und", style: "Index2", renvois: ["c1", "c 2"] },
    ]);
    assert.match(t, /\\label\{ibid:c1\}a/);
    // Un signet qui porterait un caractère que TeX lit est rendu acceptable, des deux côtés.
    assert.match(t, /\\label\{ibid:c-2\}b/);
    assert.match(t, /\\clearpage\n\\ibidtitreindex\{Index\}/);
    assert.match(t, /\\ibidentree\{2\}\{Rép\. 514a\\dotfill\\pageref\{ibid:c1\}\\ibidpage\{ibid:c-2\}\{ibid:c1\}\}/);
  });

  test("il compile sans intervention, grec, hébreu, bloc, notes et index compris",
       { skip: !lualatex && "LuaLaTeX absent : la case de REN-1 ne se prouve qu'avec lui" }, () => {
    const d = dossierTemporaire("ibid-latex-");
    const f = join(d, "c.tex");
    writeFileSync(f, latex([
      { html: GUILLEMETS("Μετὰ ταῦτα δή, εἶπον"), langue: "grc", signet: "c1",
        note: "Platon, <i>La République</i>, VII, 514a, p.&#160;273.", placement: "note",
        appelAvantPonctuation: true },
      { html: "Un bloc à 50 % avec $ & # _ ^ ~ \\ { }\n[un vers]", langue: "fr", retrait: true,
        signet: "c2", note: "Ibid.", placement: "note" },
      { html: GUILLEMETS("בְּרֵאשִׁית בָּרָא אֱלֹהִים"), langue: "he", signet: "c3",
        note: "(Gn 1,1)", placement: "texte" },
      { html: "", langue: "fr" },
      { html: "Index des passages cités", langue: "und", style: "IndexHeading", sautDePage: true },
      { html: "Platon", langue: "und", style: "Index1" },
      { html: "Rép. 514a", langue: "und", style: "Index2", renvois: ["c1", "c2", "c3"] },
    ]));
    // DEUX passes, comme le dit l'en-tête du fichier : la première apprend les pages.
    for (const passe of [1, 2]) {
      const r = spawnSync("lualatex", ["-interaction=nonstopmode", "-halt-on-error", "c.tex"],
                          { cwd: d, encoding: "utf8" });
      assert.equal(r.status, 0, `passe ${passe} :\n${r.stdout.slice(-2000)}`);
    }
    assert.ok(existsSync(join(d, "c.pdf")));
    // Après la seconde passe, aucun renvoi ne reste indéfini.
    assert.doesNotMatch(readFileSync(join(d, "c.log"), "utf8"), /undefined references/);
  });
});
