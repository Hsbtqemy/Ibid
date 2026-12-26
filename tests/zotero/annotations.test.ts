import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { denuder, interpreter, repartir } from "../../noyau/zotero/annotations.ts";

// Les six annotations réelles du 18 septembre 2026, dans leurs quatre formes.
const SIX = [
  { annotationType: "highlight", annotationText: "Μετὰ ταῦτα δή", annotationColor: "#ffd400",
    annotationPageLabel: "12", annotationPosition: '{"pageIndex":11}', annotationSortIndex: "00011|000000" },
  { annotationType: "highlight", annotationText: "un autre passage", annotationColor: "#e56eee",
    annotationPageLabel: "13", annotationComment: "à rapprocher de Rép. 514a" },
  { annotationType: "underline", annotationText: "souligné", annotationColor: "#f19837", annotationPageLabel: "14" },
  { annotationType: "underline", annotationText: "souligné encore", annotationColor: "#ff6666", annotationPageLabel: "15" },
  { annotationType: "note", annotationComment: "une remarque de moi", annotationColor: "#2ea8e5", annotationPageLabel: "16" },
  { annotationType: "text", annotationComment: "un mot posé sur la page", annotationColor: "#e56eee", annotationPageLabel: "17" },
];

describe("de qui sont les mots", () => {
  test("c'est le geste qui répond, et non la présence d'un champ", () => {
    assert.equal(interpreter({ annotationType: "highlight", annotationText: "x" }).provenance, "auteur");
    assert.equal(interpreter({ annotationType: "underline", annotationText: "x" }).provenance, "auteur");
    assert.equal(interpreter({ annotationType: "note", annotationComment: "x" }).provenance, "lecteur");
    assert.equal(interpreter({ annotationType: "text", annotationComment: "x" }).provenance, "lecteur");
  });

  test("les mots du lecteur ne deviennent pas du texte cité, même rangés ailleurs", () => {
    // Le cas qui a fait changer la règle : si Zotero mettait un jour le contenu d'une
    // note dans `annotationText`, une règle fondée sur ce champ en ferait une citation
    // et attribuerait à l'auteur les mots de son lecteur.
    const i = interpreter({ annotationType: "note", annotationText: "un mot de moi" });
    assert.equal(i.sorte, "commentaire");
    assert.ok(!("texte" in i), "aucun champ « texte » de ce côté, pas même vide");
    if (i.sorte === "commentaire") assert.equal(i.commentaire, "un mot de moi");
  });

  test("une forme inconnue porteuse d'un texte se montre au lieu de se décider seule", () => {
    // L'importer d'office risquerait d'attribuer à l'auteur des mots du lecteur ; la
    // jeter perdrait des citations sans rien dire. On tranche une fois, à la main.
    const i = interpreter({ annotationType: "surlignage-magique", annotationText: "un passage" });
    assert.equal(i.sorte, "à confirmer");
    assert.equal(i.provenance, "inconnue");
    assert.equal(i.forme, "inconnue");
  });

  test("un trait de crayon ne produit rien, et le dit", () => {
    const i = interpreter({ annotationType: "ink" });
    assert.equal(i.sorte, "sans objet");
    assert.equal(i.provenance, "lecteur");
  });
});

describe("ce que les six annotations réelles donnent", () => {
  test("quatre citations et deux commentaires, et non six citations", () => {
    const r = repartir(SIX);
    assert.equal(r.citation, 4);
    assert.equal(r.commentaire, 2);
    assert.equal(r["à confirmer"], 0);
    assert.deepEqual(r.formesAConfirmer, []);
  });

  test("un surlignage garde tout ce que Zotero en dit", () => {
    const i = interpreter(SIX[0]!);
    assert.equal(i.sorte, "citation");
    if (i.sorte !== "citation") return;
    assert.equal(i.texte, "Μετὰ ταῦτα δή");
    assert.equal(i.page, "12");
    // Conservés pour plus tard : la couleur deviendra un tag quand MOD-2 existera, la
    // position est la matière première de la lecture de la marge, et l'ordre de
    // lecture est déjà calculé — le recalculer serait refaire ce qui est donné.
    assert.equal(i.couleur, "#ffd400");
    assert.equal(i.position, '{"pageIndex":11}');
    assert.equal(i.ordre, "00011|000000");
    assert.equal(i.forme, "highlight");
  });

  test("le soulignement se distingue du surlignage, sans changer de statut", () => {
    const s = interpreter(SIX[2]!);
    assert.equal(s.sorte, "citation");
    assert.equal(s.forme, "underline");
    // Deux gestes différents, la même provenance : la nuance se garde, elle ne décide
    // de rien ici, et deviendra un tag ou une facette quand il y en aura.
    assert.equal(s.provenance, interpreter(SIX[0]!).provenance);
  });

  test("un import doit pouvoir annoncer sa répartition avant d'écrire", () => {
    const r = repartir([...SIX, { annotationType: "forme-inedite", annotationText: "x" }]);
    assert.equal(r["à confirmer"], 1);
    assert.deepEqual(r.formesAConfirmer, ["forme-inedite"]);
  });
});

describe("une forme qui porte le nom d'une propriété de prototype", () => {
  test("elle ne passe pas pour une forme connue", () => {
    // `"toString" in { … }` rend VRAI : l'opérateur `in` parcourt la chaîne de
    // prototypes. La garde laissait donc passer « toString », et la table rendait
    // `Object.prototype.toString` — une FONCTION là où le type promet une des trois
    // provenances. Le `?? "inconnue"` ne s'est jamais déclenché, une fonction n'étant
    // pas nulle.
    for (const nom of ["toString", "constructor", "hasOwnProperty", "valueOf", "__proto__"]) {
      const i = interpreter({ annotationType: nom, annotationText: "des mots" });
      assert.equal(typeof i.provenance, "string", nom);
      assert.equal(i.provenance, "inconnue", nom);
      assert.equal(i.sorte, "à confirmer", nom);
      assert.equal(i.forme, "inconnue", nom);
    }
  });

  test("et la sortie restait juste par accident, ce qui n'est pas une garantie", () => {
    // L'interprétation retombait sur « à confirmer » parce qu'une fonction n'est égale
    // à aucune des deux chaînes comparées. C'est le bon résultat pour la mauvaise
    // raison : le jour où « à confirmer » s'écrirait en base, une fonction partirait
    // dans une colonne sous CHECK.
    const r = repartir([
      { annotationType: "highlight", annotationText: "des mots de l'auteur" },
      { annotationType: "toString", annotationText: "des mots" },
    ]);
    assert.equal(r.citation, 1);
    assert.equal(r["à confirmer"], 1);
    assert.deepEqual(r.formesAConfirmer, ["toString"]);
  });

  test("les formes réelles ne bougent pas", () => {
    // La garde ne doit pas dégrader le cas nominal : c'est la forme du geste qui dit de
    // qui sont les mots, et cette règle-là est la plus importante du module.
    assert.equal(interpreter({ annotationType: "highlight", annotationText: "x" }).provenance,
                 "auteur");
    assert.equal(interpreter({ annotationType: "note", annotationComment: "x" }).provenance,
                 "lecteur");
    assert.equal(interpreter({ annotationType: "ink" }).sorte, "sans objet");
  });
});

describe("les balises que le lecteur de Zotero écrit dans le texte", () => {
  test("l'italique et le gras deviennent une mise en forme, le texte reste nu", () => {
    const i = interpreter({ annotationType: "highlight", annotationText: "le <i>Cratyle</i> de <b>Platon</b>, n<sup>o</sup> 2" });
    assert.ok(i.sorte === "citation");
    assert.equal(i.texte, "le Cratyle de Platon, no 2");
    assert.deepEqual(i.marques, [{ kind: "italic", debut: 3, fin: 10 }, { kind: "bold", debut: 14, fin: 20 }]);
  });

  test("un signe qui n'est pas une balise appariée reste du texte", () => {
    for (const t of ["a < b et c > d", "la balise <b> seule", "</i> au début", "une <em>autre</em>"])
      assert.deepEqual(denuder(t), { texte: t, marques: [] });
  });
});
