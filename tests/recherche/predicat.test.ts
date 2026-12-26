import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { normaliser, lire, ecrire, vide } from "../../noyau/recherche/predicat.ts";

describe("le prédicat de recherche", () => {
  test("deux prédicats équivalents s'écrivent pareil", () => {
    // Sans forme canonique, deux recherches identiques se rangeraient côte à côte sans
    // qu'on puisse dire qu'elles le sont.
    const a = ecrire({ concepts: ["B", "A", "B"], langues: ["FR", "fr"], texte: "  mimèsis  " });
    const b = ecrire({ texte: "mimèsis", langues: ["fr"], concepts: ["A", "B"] });
    assert.equal(a, b);
  });

  test("ce qui ne dit rien disparaît", () => {
    assert.deepEqual(normaliser({ texte: "   ", concepts: [], langues: [""] }), {});
    // « strict » sans concepts ne qualifie rien : le garder ferait deux écritures d'un
    // même prédicat.
    assert.deepEqual(normaliser({ conceptsStricts: true }), {});
    assert.deepEqual(normaliser({ concepts: ["A"], conceptsTous: true }), { concepts: ["A"] });
    assert.deepEqual(lire(ecrire({ concepts: ["B", "A"], conceptsTous: true })), { concepts: ["A", "B"], conceptsTous: true });
    assert.deepEqual(normaliser({ concepts: ["A"], conceptsStricts: true }),
                     { concepts: ["A"], conceptsStricts: true });
  });

  test("« accents exacts » qualifie le texte, se relit, et n'existe pas sans lui", () => {
    assert.deepEqual(lire(ecrire({ texte: "ὅς", accentsExacts: true })), { texte: "ὅς", accentsExacts: true });
    // Sans texte, l'option ne qualifie rien : même règle que « strict » sans concepts.
    assert.deepEqual(normaliser({ accentsExacts: true }), {});
    assert.deepEqual(normaliser({ texte: "ὅς", accentsExacts: false }), { texte: "ὅς" });
    assert.throws(() => lire('{"texte":"x","accentsExacts":"oui"}'), /accentsExacts/);
  });

  test("l'œuvre et l'auteur s'écrivent, se relisent, et comptent comme critères", () => {
    const p = { auteurs: ["P2", "P1"], oeuvres: ["W1"], traducteurs: ["P3"] };
    assert.deepEqual(lire(ecrire(p)), { auteurs: ["P1", "P2"], oeuvres: ["W1"], traducteurs: ["P3"] });
    assert.equal(vide({ traducteurs: ["P3"] }), false);
    assert.equal(vide({ auteurs: ["P1"] }), false);
    assert.equal(vide({ oeuvres: [] }), true);
  });

  test("une adresse s'écrit et se relit, rangs et cote", () => {
    const p = { adresse: { systeme: "stephanus", debut: [514, "a"], fin: [517, "a"] } };
    assert.deepEqual(lire(ecrire(p)), p);
    assert.deepEqual(lire(ecrire({ adresse: { systeme: "papyrus-inventory", libelle: "P.Oxy. 1234" } })),
                     { adresse: { systeme: "papyrus-inventory", libelle: "P.Oxy. 1234" } });
    assert.equal(vide({ adresse: { systeme: "stephanus" } }), false);
    assert.deepEqual(normaliser({ adresse: { systeme: "  ", debut: [1] } }), {});
    assert.throws(() => lire(JSON.stringify({ adresse: { systeme: "stephanus", debut: [true] } })), TypeError);
  });

  test("la marque, le moteur et le claim s'écrivent, se relisent, et comptent", () => {
    const p = { aVerifier: true, moteur: " tesseract ", claim: " la mimèsis " };
    assert.deepEqual(lire(ecrire(p)), { aVerifier: true, moteur: "tesseract", claim: "la mimèsis" });
    assert.deepEqual(normaliser({ aVerifier: false, moteur: "  ", claim: "" }), {});
    assert.equal(vide({ aVerifier: true }), false);
    assert.equal(vide({ claim: "x" }), false);
    assert.throws(() => lire(JSON.stringify({ aVerifier: "oui" })), TypeError);
  });

  test("le rôle et l'autorité s'écrivent en listes, et comptent", () => {
    assert.deepEqual(lire(ecrire({ roles: ["translation", "translation"], autorites: [" own "] })),
                     { roles: ["translation"], autorites: ["own"] });
    assert.equal(vide({ roles: ["original"] }), false);
    assert.throws(() => lire(JSON.stringify({ roles: "translation" })), TypeError);
  });

  test("un prédicat sans critère se reconnaît", () => {
    assert.equal(vide({}), true);
    assert.equal(vide({ texte: "  " }), true);
    assert.equal(vide({ concepts: [] }), true);
    assert.equal(vide({ langues: ["fr"] }), false);
  });

  test("il se relit, et refuse ce qui n'en est pas un", () => {
    const p = { texte: "mimèsis", concepts: ["A"], conceptsStricts: true, langues: ["fr"] };
    assert.deepEqual(lire(ecrire(p)), p);
    // Une recherche traverse le temps, les sauvegardes et les versions du logiciel.
    // Accepter n'importe quelle forme ferait sortir l'erreur au moment de la rejouer,
    // c'est-à-dire devant une liste de résultats qu'on croit complète.
    assert.throws(() => lire('"une chaîne"'), TypeError);
    assert.throws(() => lire("[]"), TypeError);
    assert.throws(() => lire('{"texte": 12}'), TypeError);
    assert.throws(() => lire('{"concepts": "A"}'), TypeError);
    assert.throws(() => lire('{"concepts": [1, 2]}'), TypeError);
    assert.throws(() => lire('{"conceptsStricts": "oui"}'), TypeError);
    // Ce qu'on ne connaît pas est ignoré, et non refusé : une version plus ancienne du
    // logiciel doit pouvoir relire ce qu'une plus récente a écrit, en perdant ce qu'elle
    // ne sait pas faire plutôt qu'en refusant d'ouvrir.
    assert.deepEqual(lire('{"texte": "x", "inconnu": 42}'), { texte: "x" });
  });
});
