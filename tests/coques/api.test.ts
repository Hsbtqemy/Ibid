// IHM-1 — la couture, éprouvée sans navigateur.
//
// La fiche dit depuis le début que « la couture est une surface d'appel testable sans
// navigateur », et c'est vrai : `traiter` est une fonction de (requête → réponse). Elle
// n'était éprouvée qu'à travers le transport, et pour la moitié de ses routes — les
// facettes, que l'écran demande à chaque ouverture, n'étaient couvertes par rien.
//
// Testable et testé ne sont pas le même mot. C'est la troisième fois cette semaine qu'une
// propriété vraie de la CONCEPTION passe pour une propriété vérifiée du code.

import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { indexer } from "../../noyau/modele/indexer.ts";
import { creer, promouvoir, affecter } from "../../noyau/modele/concepts.ts";
import { creerCollection, citer } from "../../noyau/modele/collections.ts";
import { traiter, type Reponse } from "../../coques/web/api.ts";

const q = (chemin: string, params = "") =>
  ({ methode: "GET", chemin, parametres: new URLSearchParams(params) });

const neuve = (ctx: TestContext) => {
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return db;
};

const corps = (r: Reponse) => r.corps as Record<string, never>;

describe("les facettes que l'écran demande à chaque ouverture", () => {
  /** Un thésaurus et une collection, sur cinq citations. */
  const meuble = (db: ReturnType<typeof ouvrir>) => {
    const parent = promouvoir(db, creer(db, "rhétorique").id);
    const enfant = promouvoir(db, creer(db, "métaphore").id, parent.id);
    const passages: string[] = [], versions: string[] = [];
    for (let i = 0; i < 5; i++) {
      const s = saisir(db, { texte: `une citation numéro ${i}`, langue: "fr" });
      passages.push(s.passage); versions.push(s.version);
    }
    indexer(db);
    affecter(db, passages[0]!, parent.id);
    affecter(db, passages[1]!, parent.id);
    for (const i of [2, 3, 4]) affecter(db, passages[i]!, enfant.id);
    const chapitre = creerCollection(db, "chapitre I");
    citer(db, { collection: chapitre.id, passage: passages[0]!, claim: "un point",
                versions: [versions[0]!] });
    citer(db, { collection: chapitre.id, passage: passages[1]!, claim: "un autre",
                versions: [versions[1]!] });
    return { parent, enfant, chapitre, passages, versions };
  };

  test("le compte annoncé par une facette est celui qu'un clic dessus rend", async (ctx) => {
    const db = neuve(ctx);
    const { parent, enfant } = meuble(db);

    const facettes = (await traiter(db, q("/api/concepts"))).corps as
      Array<{ id: string; label: string; citations: number }>;
    const par = (id: string) => facettes.find((f) => f.id === id)!;
    // Le thésaurus compte les descendants : « rhétorique » porte ce qui est sous elle.
    assert.equal(par(parent.id).citations, 5);
    assert.equal(par(enfant.id).citations, 3);

    // Et c'est bien ce qu'un clic rend. Un nombre affiché à côté d'un tag qui ne serait
    // pas celui de la liste qu'il ouvre ferait douter de la liste, pas du nombre — et
    // l'invariant 7 vit autant dans cette concordance que dans le total d'une page.
    for (const c of [parent, enfant])
      assert.equal(corps(await traiter(db, q("/api/chercher", `tag=${c.id}`))).total,
                   par(c.id).citations, c.label);

    // En strict, le parent ne porte plus que le sien — et ça reste une autre question
    // que celle du compte affiché.
    assert.equal(corps(await traiter(db, q("/api/chercher", `tag=${parent.id}&strict=1`))).total, 2);
  });

  test("une collection annonce ses usages, et ils sont les siens", async (ctx) => {
    const db = neuve(ctx);
    const { chapitre } = meuble(db);
    const cols = (await traiter(db, q("/api/collections"))).corps as
      Array<{ id: string; label: string; usages: number }>;
    assert.equal(cols.length, 1);
    assert.equal(cols[0]!.label, "chapitre I");
    assert.equal(cols[0]!.usages, 2);
    assert.equal(corps(await traiter(db, q("/api/chercher", `collection=${chapitre.id}`))).total, 2);
  });

  test("une langue de tri mal formée ne fait pas tomber la liste", async (ctx) => {
    const db = neuve(ctx);
    meuble(db);
    // L'étiquette vient de l'URL, donc de personne en particulier. `Intl.Collator` lève
    // sur « français » comme sur la chaîne vide, et l'exception traversait la couture :
    // `?langue=` suffisait à rendre un 500 sans liste et sans explication.
    for (const params of ["langue=fr", "langue=français", "langue=fr_FR", "langue=", ""])
      for (const route of ["/api/concepts", "/api/collections"]) {
        const r = await traiter(db, q(route, params));
        assert.equal(r.statut, 200, `${route}?${params}`);
        assert.ok(Array.isArray(r.corps), `${route}?${params}`);
      }
  });

  test("une base vide rend des facettes vides, et non une panne", async (ctx) => {
    const db = neuve(ctx);
    assert.deepEqual((await traiter(db, q("/api/concepts"))).corps, []);
    assert.deepEqual((await traiter(db, q("/api/collections"))).corps, []);
    // L'écran s'ouvre sur une base neuve : c'est le premier écran que quelqu'un voit.
    assert.equal((await traiter(db, q("/api/etat"))).statut, 200);
  });

  test("les styles se disent absents plutôt que de rester muets", async (ctx) => {
    const db = neuve(ctx);
    // Un dossier qui n'est pas une installation Zotero. Pas de dossier trouvé n'est pas
    // une panne : on cite alors dans la forme minimale, et l'écran doit pouvoir le dire.
    const r = await traiter(db, q("/api/styles", "dossier=/nexiste/pas"));
    assert.equal(r.statut, 200);
    assert.deepEqual(corps(r).styles, []);
    assert.equal(corps(r).dossier, null);
  });
});

describe("ce que la couture rend d'une recherche", () => {
  const vingt = (db: ReturnType<typeof ouvrir>) => {
    for (let i = 0; i < 20; i++)
      saisir(db, { texte: `un passage commun numéro ${i}`, langue: "fr" });
    indexer(db);
  };

  test("la pagination ne saute ni ne répète aucune citation", async (ctx) => {
    const db = neuve(ctx);
    vingt(db);
    const tout = corps(await traiter(db, q("/api/chercher", "texte=commun&page=100")));
    assert.equal(tout.total as unknown as number, 20);

    // Une page qui saute une ligne est la sous-correspondance parfaite : rien ne
    // manque à l'écran, le total est juste, et une citation n'est jamais atteignable.
    for (const taille of [1, 3, 7]) {
      const vus: string[] = [];
      for (let d = 0; d < 40; d += taille) {
        const r = corps(await traiter(db, q("/api/chercher", `texte=commun&page=${taille}&depuis=${d}`)));
        const lot = r.trouvailles as unknown as Array<{ version: string }>;
        if (!lot.length) break;
        vus.push(...lot.map((t) => t.version));
      }
      assert.equal(new Set(vus).size, 20, `page ${taille} : ${vus.length} lignes vues`);
      assert.equal(vus.length, 20, `page ${taille} : des doublons`);
    }
  });

  test("une liste bornée le dit, une liste entière ne le dit pas", async (ctx) => {
    const db = neuve(ctx);
    vingt(db);
    const bornee = corps(await traiter(db, q("/api/chercher", "texte=commun&page=5")));
    assert.equal(bornee.total as unknown as number, 20, "le total reste exact");
    assert.equal((bornee.trouvailles as unknown as unknown[]).length, 5);
    assert.equal(bornee.tronquee as unknown as boolean, true);

    const entiere = corps(await traiter(db, q("/api/chercher", "texte=commun&page=20")));
    assert.equal(entiere.tronquee as unknown as boolean, false);
  });

  test("ce qui est refusé est nommé, ce qui est vide ne l'est pas", async (ctx) => {
    const db = neuve(ctx);
    vingt(db);
    // Les refus que le noyau nomme deviennent des réponses lisibles ; ce qui n'est pas
    // nommé remonterait, et c'est voulu.
    assert.equal((await traiter(db, q("/api/chercher"))).statut, 400);
    assert.equal((await traiter(db, q("/api/chercher", "texte=—"))).statut, 400);
    assert.equal((await traiter(db, q("/api/chercher", "page=-5&texte=a"))).statut, 400);
    assert.equal((await traiter(db, q("/api/rendu"))).statut, 400);
    assert.equal((await traiter(db, q("/api/rendu", "version=NEXISTEPAS"))).statut, 400);

    // Une recherche qui ne trouve rien n'est pas une erreur : c'est un résultat, et il
    // s'annonce comme tel — avec son total à zéro plutôt qu'un 400.
    const rien = await traiter(db, q("/api/chercher", "texte=introuvable"));
    assert.equal(rien.statut, 200);
    assert.equal(corps(rien).total as unknown as number, 0);

    // Et une référence à ce qui n'existe pas s'ANNONCE, au lieu de rendre une liste vide
    // qu'on prendrait pour un fait : c'est la différence entre « rien ne correspond » et
    // « ta question désigne une chose qui n'est pas là ».
    const fantome = corps(await traiter(db, q("/api/chercher", "tag=NEXISTEPAS")));
    assert.equal(fantome.total as unknown as number, 0);
    assert.match(String(fantome.avertissement), /que la base ne connaît pas|chose\(s\)/);
  });

  test("une méthode ou une adresse inconnue ne fait pas de dégât", async (ctx) => {
    const db = neuve(ctx);
    assert.equal((await traiter(db, { ...q("/api/chercher"), methode: "POST" })).statut, 404);
    assert.equal((await traiter(db, q("/api/nimporte"))).statut, 404);
  });
});
