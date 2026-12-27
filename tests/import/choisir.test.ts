// IMP-1 — choisir ce qu'on importe, et corriger un livre avant qu'il entre. Trois règles :
// ce qu'on laisse n'entre pas et revient à l'import suivant ; l'auteur que la liseuse donne
// devient celui du livre ; un livre déjà là se complète sans qu'on touche à ses citations.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import {
  ecrireSurlignages, auteursDeLiseuse, titreEtAuteurs, LivreDejaLa, type Surlignage,
} from "../../noyau/import/liseuse.ts";
import { auteursDuLivre, editions, nommerEdition } from "../../noyau/modele/editions.ts";
import { chercher } from "../../noyau/recherche/chercher.ts";
import { traiter } from "../../coques/web/api.ts";
import { type Recueil } from "../../coques/web/public/vue.js";

const monter = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};
type Base = ReturnType<typeof ouvrir>;

const REP = "La République (Platon)", PENSEES = "Pensées (Blaise Pascal)", SEUL = "Notes éparses";
const s = (cle: string, ouvrage: string, texte: string, auteur?: string | null): Surlignage => ({
  cle, ouvrage, texte, note: null, langue: "fr", page: null, emplacement: null, position: null, ajouteLe: null,
  ...(auteur === undefined ? {} : { auteur }),
});
const LISTE = [
  s("a1", REP, "la caverne", "Platon"), s("a2", REP, "le soleil", "Platon"),
  s("b1", PENSEES, "un roseau pensant", "Blaise Pascal"), s("c1", SEUL, "sans auteur", null),
];
const importer = (db: Base, o: Partial<Parameters<typeof ecrireSurlignages>[4]> = {}, liste = LISTE) =>
  ecrireSurlignages(db, "kindle", "kindle:essai", liste, { ecrire: true, langueParDefaut: "fr", ...o });
const livres = (db: Base) => editions(db).map((e) => [e.libelle, auteursDuLivre(db, e.id), e.versions]).sort();
const nVersions = (db: Base) => Number((db.prepare("SELECT count(*) AS n FROM text_version").get() as { n: number }).n);

describe("l'auteur que la liseuse donne", () => {
  test("les façons de l'écrire se ramènent à une", () => {
    assert.equal(auteursDeLiseuse("Proust, Marcel"), "Proust, Marcel");
    assert.equal(auteursDeLiseuse("Gilles Deleuze, Félix Guattari"), "Gilles Deleuze ; Félix Guattari");
    assert.equal(auteursDeLiseuse("Gilles Deleuze & Félix Guattari"), "Gilles Deleuze ; Félix Guattari");
    assert.equal(auteursDeLiseuse("Unknown Author"), "");
    assert.deepEqual(titreEtAuteurs({ ouvrage: REP }), { titre: "La République", auteurs: "Platon" });
    // L'appareil dit qu'il n'a pas d'auteur : la parenthèse est alors celle du titre.
    assert.deepEqual(titreEtAuteurs({ ouvrage: "Poésies (1870)", auteur: null }), { titre: "Poésies (1870)", auteurs: "" });
  });

  test("il devient l'auteur du livre, et la Bibliothèque le trouve", (ctx) => {
    const db = monter(ctx);
    importer(db);
    assert.deepEqual(livres(db), [["La République", "Platon", 2], ["Notes éparses", "", 1], ["Pensées", "Blaise Pascal", 1]]);
    const pascal = db.prepare("SELECT id FROM person WHERE name = 'Blaise Pascal'").get() as { id: string };
    assert.equal(chercher(db, { auteurs: [pascal.id] }).total, 1);
  });

  test("deux livres du même titre et d'auteurs différents restent deux livres", (ctx) => {
    const db = monter(ctx);
    importer(db, {}, [s("1", "Poésies (Rimbaud)", "x", "Rimbaud"), s("2", "Poésies (Mallarmé)", "y", "Mallarmé")]);
    assert.deepEqual(livres(db).map((l) => l[1]).sort(), ["Mallarmé", "Rimbaud"]);
  });

  test("un livre entré sans auteur le reçoit au recueil suivant, citations intactes", (ctx) => {
    const db = monter(ctx);
    // L'état d'avant : l'auteur collé au titre, et personne dans la base.
    importer(db, {}, [s("a1", REP, "la caverne", null), s("a2", REP, "le soleil", null)]);
    assert.deepEqual(livres(db), [[REP, "", 2]]);
    const avant = db.prepare("SELECT id, text_raw FROM text_version ORDER BY id").all();
    const annonce = importer(db, { ecrire: false }, LISTE.slice(0, 2));
    assert.equal(annonce.completes, 1);
    assert.equal(annonce.parOuvrage[0]!.aCompleter, "Platon");
    assert.deepEqual(livres(db), [[REP, "", 2]], "l'annonce n'écrit rien");
    importer(db, { laisser: { [REP]: true } }, LISTE.slice(0, 2));
    assert.deepEqual(livres(db), [[REP, "", 2]], "laissé : il reste comme il est");
    importer(db, {}, LISTE.slice(0, 2));
    assert.deepEqual(livres(db), [["La République", "Platon", 2]]);
    assert.deepEqual(db.prepare("SELECT id, text_raw FROM text_version ORDER BY id").all(), avant);
    assert.equal(importer(db, {}, LISTE.slice(0, 2)).completes, 0, "une fois suffit");
  });
});

describe("laisser de côté", () => {
  test("un livre, un surlignage : ils n'entrent pas, et reviennent la fois suivante", (ctx) => {
    const db = monter(ctx);
    const r = importer(db, { laisser: { [PENSEES]: true, [REP]: ["a2"] } });
    assert.equal(r.nouveaux, 2);
    assert.equal(r.laisses, 2);
    assert.equal(r.ecartes, 0, "laisser n'est pas écarter");
    assert.deepEqual(livres(db), [["La République", "Platon", 1], ["Notes éparses", "", 1]], "un livre laissé ne naît pas");
    const suivant = importer(db, { ecrire: false });
    assert.equal(suivant.nouveaux, 2);
    assert.equal(suivant.inchanges, 2);
  });

  test("ce qui est déjà là ne se laisse pas : le compte ne bouge pas", (ctx) => {
    const db = monter(ctx);
    importer(db);
    const r = importer(db, { laisser: { [REP]: true } });
    assert.equal(r.laisses, 0);
    assert.equal(r.inchanges, 4);
  });
});

describe("corriger avant d'écrire", () => {
  test("un livre neuf prend le titre et l'auteur corrigés, et le recueil suivant s'y retrouve", (ctx) => {
    const db = monter(ctx);
    const corriger = { [SEUL]: { titre: "Carnets", auteurs: "Weil, Simone" } };
    const vu = importer(db, { ecrire: false, corriger });
    const l = vu.parOuvrage.find((o) => o.ouvrage === SEUL)!;
    assert.deepEqual([l.source.libelle, l.source.auteurs], ["Carnets", "Weil, Simone"]);
    importer(db, { corriger });
    assert.ok(livres(db).some((x) => x[0] === "Carnets" && x[1] === "Weil, Simone"));
    assert.equal(importer(db).nouveaux, 0);
    assert.ok(livres(db).some((x) => x[0] === "Carnets"), "la correction tient à l'import suivant");
  });

  test("un livre déjà là ne se corrige pas dans l'import", (ctx) => {
    const db = monter(ctx);
    importer(db);
    assert.throws(() => importer(db, { corriger: { [REP]: { titre: "Autre" } } }), LivreDejaLa);
  });
});

describe("par la couture", () => {
  const E = (titre: string, pos: string, texte: string) =>
    `${titre}\n- Votre surlignement sur la page 2 | emplacement ${pos} | Ajouté le mardi 3 mars 2026 14:22:31\n\n${texte}\n==========\n`;
  const fichier = Buffer.from(E(REP, "10-12", "la caverne et l'ombre") + E(REP, "20-22", "le soleil visible") + E(PENSEES, "30-32", "un roseau pensant"));
  const poster = async (db: Base, choix: unknown, params: Record<string, string> = {}) => {
    const tete = choix === null ? Buffer.alloc(0) : Buffer.from(JSON.stringify(choix));
    const r = await traiter(db, { methode: "POST", chemin: "/api/recueillir", corps: new Uint8Array(Buffer.concat([tete, fichier])),
      parametres: new URLSearchParams({ langue: "fr", ...(choix === null ? {} : { choix: String(tete.length) }), ...params }) });
    return { statut: r.statut, corps: r.corps as Recueil & { erreur?: string } };
  };

  test("les choix en tête du corps, le fichier derrière", async (ctx) => {
    const db = monter(ctx);
    const vu = await poster(db, null, { extraits: REP });
    const cle = vu.corps.rapport.extraits![0]!.cle;
    const r = await poster(db, { laisser: { [REP]: [cle] }, corriger: { [PENSEES]: { auteurs: "Pascal, Blaise" } } }, { ecrire: "oui" });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    assert.equal(r.corps.rapport.nouveaux, 2);
    assert.equal(r.corps.rapport.laisses, 1);
    assert.deepEqual(livres(db), [["La République", "Platon", 1], ["Pensées", "Pascal, Blaise", 1]]);
  });

  test("un choix mal formé est refusé, et rien n'est écrit", async (ctx) => {
    const db = monter(ctx);
    for (const [choix, motif] of [
      [{ laisser: { "Un autre": true } }, /Un autre/], [{ laisser: { [REP]: "oui" } }, /liste de clés/],
      [{ autre: 1 }, /autre/], [{ corriger: { [REP]: { page: "3" } } }, /page/],
    ] as Array<[unknown, RegExp]>) {
      const r = await poster(db, choix, { ecrire: "oui" });
      assert.equal(r.statut, 400, JSON.stringify(choix));
      assert.match(r.corps.erreur!, motif);
    }
    assert.equal((await poster(db, null, { choix: "999999" })).statut, 400);
    assert.equal(nVersions(db), 0);
  });

  test("un titre déjà pris par un autre livre garde l'auteur dans le sien", (ctx) => {
    const db = monter(ctx);
    nommerEdition(db, "Pensées");
    importer(db, {}, [LISTE[2]!]);
    assert.ok(livres(db).some((l) => l[0] === "Pensées (Blaise Pascal)" && l[1] === "Blaise Pascal"));
  });
});
