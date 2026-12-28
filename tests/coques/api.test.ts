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
import { oeuvreDeTitre } from "../../noyau/modele/oeuvres.ts";
import { indexer } from "../../noyau/modele/indexer.ts";
import { creer, promouvoir, affecter } from "../../noyau/modele/concepts.ts";
import { creerCollection, citer, collections } from "../../noyau/modele/collections.ts";
import { creerCloze, creerClaim, creerSource, lire } from "../../noyau/memo/cartes.ts";
import { traiter, type Reponse } from "../../coques/web/api.ts";
import { creerAttente } from "../../noyau/modele/oceriser.ts";
import { validerExecutant, type Executant } from "../../outils/ocr/contrat.ts";
import { dossierTemporaire } from "../temporaire.ts";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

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

  test("l'auteur et l'œuvre sont deux facettes, et leurs comptes sont ceux qu'un clic rend", async (ctx) => {
    const db = neuve(ctx);
    const { oeuvreDeTitre, auteurDeNom } = await import("../../noyau/modele/oeuvres.ts");
    const { versionner } = await import("../../noyau/modele/versionner.ts");
    const rep = oeuvreDeTitre(db, "La République", "République, La");
    const lois = oeuvreDeTitre(db, "Les Lois", "Lois, Les");
    const platon = auteurDeNom(db, rep, "Platon");
    auteurDeNom(db, lois, "Platon");
    const c = saisir(db, { texte: "la caverne", langue: "fr", oeuvre: rep });
    saisir(db, { texte: "le législateur", langue: "fr", oeuvre: lois });
    // Un traducteur est une personne, mais pas une facette d'auteur : il ne rendrait rien.
    versionner(db, { passage: c.passage, texte: "the cave", langue: "en", traducteur: "Benjamin Jowett" });

    const auteurs = (await traiter(db, q("/api/auteurs"))).corps as Array<{ id: string; nom: string; enListe: string; citations: number }>;
    assert.deepEqual(auteurs.map((a) => [a.nom, a.enListe, a.citations]), [["Platon", "Platon", 2]]);
    const oeuvres = (await traiter(db, q("/api/oeuvres"))).corps as Array<{ id: string; titre: string; citations: number }>;
    // Dans l'ordre de la forme à trier : « Les Lois » sous L, « La République » sous R.
    assert.deepEqual(oeuvres.map((o) => [o.titre, o.citations]), [["Les Lois", 1], ["La République", 1]]);

    assert.equal(corps(await traiter(db, q("/api/chercher", `auteur=${platon}`))).total, 2);
    assert.equal(corps(await traiter(db, q("/api/chercher", `oeuvre=${rep}`))).total, 1);
    assert.equal(corps(await traiter(db, q("/api/chercher", `oeuvre=${rep}&auteur=${platon}`))).total, 1);

    // Le traducteur a sa facette, et ce qu'un clic rend est SA version.
    const traducteurs = (await traiter(db, q("/api/traducteurs"))).corps as Array<{ id: string; nom: string; citations: number }>;
    assert.deepEqual(traducteurs.map((t) => [t.nom, t.citations]), [["Benjamin Jowett", 1]]);
    const r = corps(await traiter(db, q("/api/chercher", `traducteur=${traducteurs[0]!.id}`)));
    assert.equal(r.total, 1);
    const t = (r.trouvailles as unknown as Array<{ texte: string; base: { texte: string; langue: string; sens: string } | null }>)[0]!;
    assert.equal(t.texte, "the cave");
    // Les deux versions, et le sens du texte de base vient du noyau comme l'autre.
    assert.deepEqual(t.base, { version: c.version, texte: "la caverne", langue: "fr", sens: "ltr", marques: [] });
  });

  test("un lieu dans l'œuvre se cherche par les mêmes champs qu'à la saisie, et la liste sort dans l'ordre du texte", async (ctx) => {
    const db = neuve(ctx);
    const b = saisir(db, { texte: "second", langue: "grc",
                           adresse: { systeme: "stephanus", libelle: "Rép. 517a", debut: [517, "a"] } });
    const a = saisir(db, { texte: "premier", langue: "grc",
                           adresse: { systeme: "stephanus", libelle: "Rép. 514a", debut: [514, "a"] } });
    const r = corps(await traiter(db, q("/api/chercher", "systeme=stephanus&composantes=514+a&jusqu-a=517+a")));
    assert.equal(r.total, 2);
    assert.deepEqual((r.trouvailles as unknown as Array<{ passage: string }>).map((t) => t.passage),
                     [a.passage, b.passage]);
    // Un refus nommé du noyau devient une réponse, jamais une sortie du service.
    const refus = await traiter(db, q("/api/chercher", "systeme=stephanus"));
    assert.equal(refus.statut, 400);
    assert.match((refus.corps as { erreur: string }).erreur, /demande ses rangs/);
  });

  test("« à vérifier » et le claim se demandent depuis l'écran", async (ctx) => {
    const db = neuve(ctx);
    const lue = saisir(db, { texte: "νοεῖν", langue: "grc",
                             ocr: { moteur: "tesseract", versionMoteur: "5", langue: "grc" } });
    const main = saisir(db, { texte: "à la main", langue: "fr" });
    const col = creerCollection(db, "chapitre I");
    citer(db, { passage: main.passage, collection: col.id, claim: "la vérité du mythe" });
    const marquees = corps(await traiter(db, q("/api/chercher", "a-verifier=1")));
    assert.deepEqual((marquees.trouvailles as unknown as Array<{ passage: string }>).map((t) => t.passage), [lue.passage]);
    const claim = corps(await traiter(db, q("/api/chercher", "claim=MYTHE")));
    assert.deepEqual((claim.trouvailles as unknown as Array<{ passage: string }>).map((t) => t.passage), [main.passage]);
  });

  test("le rôle et l'autorité se demandent depuis l'écran, et un mot inventé est une réponse", async (ctx) => {
    const db = neuve(ctx);
    saisir(db, { texte: "un original", langue: "grc" });
    const mienne = saisir(db, { texte: "ma traduction", langue: "fr", role: "translation", autorite: "own" });
    const r = corps(await traiter(db, q("/api/chercher", "role=translation&autorite=own")));
    assert.deepEqual((r.trouvailles as unknown as Array<{ passage: string }>).map((t) => t.passage), [mienne.passage]);
    // Et la liste que l'écran propose est celle du noyau.
    const s = corps(await traiter(db, q("/api/saisie")));
    assert.deepEqual(s.autorites, ["published", "own", "unpublished_other"]);
    const refus = await traiter(db, q("/api/chercher", "role=traduction"));
    assert.equal(refus.statut, 400);
    assert.match((refus.corps as { erreur: string }).erreur, /rôle inconnu : traduction/);
  });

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

describe("réviser depuis l'écran", () => {
  // MEM-1 vu par la coque, et la PREMIÈRE écriture qu'un écran fasse. Ce qui se vérifie
  // ici est que la couture ne décide de rien : l'ordre des cartes, le contenu du recto,
  // la typographie et la prochaine échéance viennent tous du noyau.
  const avecDesCartes = (ctx: TestContext) => {
    const db = neuve(ctx);
    const { passage, version } = saisir(db, {
      texte: "Μετὰ ταῦτα δή, εἶπον", langue: "grc",
      locator: "514", typeLocator: "page",
      adresse: { systeme: "stephanus", libelle: "Rép. 514a", debut: [514, 1] },
    });
    const col = creerCollection(db, "chapitre II");
    const u = citer(db, { collection: col.id, passage, claim: "l'allégorie", versions: [version] });
    return {
      db,
      cloze: creerCloze(db, version, [{ debut: 0, fin: 5 }]),
      theme: creerClaim(db, u.id),
      source: creerSource(db, version, "quote_to_source"),
    };
  };

  test("l'état dit ce qui est dû, et par mode", async (ctx) => {
    const { db } = avecDesCartes(ctx);
    const r = await traiter(db, q("/api/memo/etat"));
    assert.equal(r.statut, 200);
    const c = r.corps as { total: number; parMode: Array<{ mode: string; libelle: string }> };
    assert.equal(c.total, 3);
    // Les libellés viennent du noyau : la commande et l'écran nomment les modes pareil.
    assert.deepEqual(c.parMode.map((m) => m.libelle).sort(),
                     ["citation → source", "texte à trous", "thème → citation"]);
  });

  test("une carte arrive avec son recto ET son verso", async (ctx) => {
    // Les deux ensemble, et ce n'est pas une optimisation : demander le verso séparément
    // relancerait `prochaine`, qui pourrait rendre une AUTRE carte — une minute a passé,
    // une échéance est tombée — et l'on retournerait une carte qu'on ne regarde pas.
    const { db } = avecDesCartes(ctx);
    const r = await traiter(db, q("/api/memo/carte", "mode=quote_to_source"));
    assert.equal(r.statut, 200);
    const c = (r.corps as { carte: Record<string, any> }).carte;
    assert.equal(c.mode, "quote_to_source");
    assert.equal(c.libelle, "citation → source");
    assert.equal(c.recto[0].quoi, "citation");
    // Le sens d'écriture vient du noyau : le navigateur devinerait d'après les
    // caractères, et une citation hébraïque peut commencer par un chiffre.
    assert.equal(c.recto[0].sens, "ltr");
    assert.equal(c.verso[0].quoi, "reference");
    assert.match(c.verso[0].texte, /Rép\. 514a/);
  });

  test("un mode inconnu se refuse plutôt que de rendre une séance vide", async (ctx) => {
    // Le silence le plus trompeur : « rien n'est dû » ressemble à une bonne nouvelle.
    const { db } = avecDesCartes(ctx);
    const r = await traiter(db, q("/api/memo/carte", "mode=cloz"));
    assert.equal(r.statut, 400);
    assert.match((r.corps as { erreur: string }).erreur, /mode inconnu/);
  });

  test("répondre écrit, et rend ce que le noyau a décidé", async (ctx) => {
    const { db, source } = avecDesCartes(ctx);
    const r = await traiter(db, {
      methode: "POST", chemin: "/api/memo/repondre", parametres: new URLSearchParams(),
      corps: { carte: source, note: 3 },
    });
    assert.equal(r.statut, 200);
    const c = r.corps as { due: string; etat: string; total: number };
    assert.equal(c.etat, "learning");
    assert.ok(new Date(c.due).getTime() > Date.now());
    assert.equal(c.total, 2, "la carte notée n'est plus due");
    // Et la base porte bien la réponse, pas seulement l'écran.
    assert.equal(lire(db, source).etat.reviewed_at !== null, true);
  });

  test("une note ou une carte de travers se refuse, et le dit", async (ctx) => {
    const { db, source } = avecDesCartes(ctx);
    const poste = (corps: unknown) => traiter(db, {
      methode: "POST", chemin: "/api/memo/repondre", parametres: new URLSearchParams(), corps,
    });
    for (const [corps, motif] of [
      [{ carte: source, note: 7 }, /note inconnue/],
      [{ carte: source, note: "bien" }, /note inconnue/],
      [{ carte: "", note: 3 }, /aucune carte/],
      [{ carte: "PASNEXISTEPAS", note: 3 }, /aucune carte ne porte/],
      [{}, /aucune carte/],
    ] as const) {
      const r = await poste(corps);
      assert.equal(r.statut, 400, JSON.stringify(corps));
      assert.match((r.corps as { erreur: string }).erreur, motif);
    }
  });

  test("le filtre « chantier » restreint la séance aux passages qu'il cite (écran 5)", async (ctx) => {
    const { db } = avecDesCartes(ctx);
    // Un second passage, hors de tout travail, avec sa carte.
    const autre = saisir(db, { texte: "ἀπείκασον", langue: "grc" });
    creerCloze(db, autre.version, [{ debut: 0, fin: 3 }]);
    const chapitre = collections(db).find((c) => c.label === "chapitre II")!;
    const tout = corps(await traiter(db, q("/api/memo/etat")));
    assert.equal(tout.total, 4);
    const c = corps(await traiter(db, q("/api/memo/etat", `travail=${chapitre.id}`))) as unknown as
      { total: number; travaux: Array<{ libelle: string; dues: number }>; prochaine: unknown };
    assert.equal(c.total, 3, "le passage hors du travail n'y est pas");
    assert.deepEqual(c.travaux.map((t) => [t.libelle, t.dues]), [["chapitre II", 3]]);
    assert.equal(c.prochaine, null, "il reste du dû : rien à annoncer");
    const carte = (await traiter(db, q("/api/memo/carte", `travail=${chapitre.id}&mode=cloze`))).corps as
      { carte: { recto: Array<{ texte: string }> } };
    assert.match(carte.carte.recto[0]!.texte, /ταῦτα/, "la carte vient du travail, pas de l'autre passage");
    const refus = await traiter(db, q("/api/memo/etat", "travail=PASUNTRAVAIL"));
    assert.equal(refus.statut, 400);
    assert.match((refus.corps as { erreur: string }).erreur, /aucun chantier/);
  });

  test("rien n'est dû : l'état dit quand tombe la suivante, et où", async (ctx) => {
    const { db, cloze, theme, source } = avecDesCartes(ctx);
    for (const carte of [cloze, theme, source])
      await traiter(db, { methode: "POST", chemin: "/api/memo/repondre", parametres: new URLSearchParams(),
                          corps: { carte, note: 4 } });
    const c = corps(await traiter(db, q("/api/memo/etat"))) as unknown as
      { total: number; prochaine: { due: string; lieu: string } };
    assert.equal(c.total, 0);
    assert.ok(new Date(c.prochaine.due).getTime() > Date.now());
    assert.equal(c.prochaine.lieu, "Rép. 514a", "l'adresse dans l'œuvre, comme la carte la dit");
  });

  test("une carte cassée est enjambée et NOMMÉE, pas tue", async (ctx) => {
    const { db, theme } = avecDesCartes(ctx);
    db.prepare("UPDATE passage_use SET claim = NULL WHERE id = (SELECT use_id FROM card_claim WHERE card_id = ?)")
      .run(theme);
    const r = await traiter(db, q("/api/memo/carte", "mode=claim_to_quote"));
    assert.equal(r.statut, 200);
    const c = r.corps as { carte: unknown; ecartees: Array<{ libelle: string; pourquoi: string }> };
    assert.equal(c.carte, null);
    assert.equal(c.ecartees.length, 1);
    assert.equal(c.ecartees[0]!.libelle, "thème → citation");
    assert.match(c.ecartees[0]!.pourquoi, /plus de thème/);
  });
});

describe("saisir une citation depuis l'écran", () => {
  const poste = (db: ReturnType<typeof ouvrir>, corps: unknown) => traiter(db, {
    methode: "POST", chemin: "/api/citer", parametres: new URLSearchParams(), corps,
  });

  test("ce qu'on propose à l'écran est ce que la base connaît", async (ctx) => {
    const db = neuve(ctx);
    const r = await traiter(db, q("/api/saisie"));
    assert.equal(r.statut, 200);
    const c = r.corps as {
      systemes: Array<{ id: string; libelle: string; forme: string }>;
      editions: Array<{ id: string }>;
    };
    // La liste EST le refus, en positif : qui choisit dedans ne peut pas se tromper de
    // système. Elle doit donc être exactement celle que `saisir` accepte.
    assert.ok(c.systemes.some((s) => s.id === "stephanus" && s.forme === "canonical"));
    assert.ok(c.systemes.every((s) => s.libelle));
    // Une base neuve n'a rapatrié aucune source, et ce n'est pas une panne.
    assert.deepEqual(c.editions, []);
  });

  test("une citation entre avec son adresse, et le reçu montre la clé de tri", async (ctx) => {
    const db = neuve(ctx);
    const r = await poste(db, {
      texte: "μῆνιν ἄειδε θεά", langue: "grc",
      systeme: "book-line", composantes: "1 1", "jusqu-a": "1 7",
    });
    assert.equal(r.statut, 200);
    const c = r.corps as Record<string, string | null>;
    // Le libellé se DÉDUIT quand on ne le donne pas — la même règle que la commande,
    // parce que c'est le même code.
    assert.equal(c.adresse, "1 1–1 7");
    assert.equal(c.systeme, "book-line");
    assert.equal(c.debut, "00000001.00000001");
    assert.match(String(c.fin), /^00000001\.00000007/);
    assert.equal(c.repli, "μηνιν αειδε θεα");
    assert.equal(c.avisMuette, null);
    // Et la citation est VRAIMENT là : le reçu relit la base, il ne réécrit pas la demande.
    assert.equal(parVersionDeTest(db, String(c.version)), "μῆνιν ἄειδε θεά");
  });

  test("le traducteur entre par l'écran, et le reçu le relit", async (ctx) => {
    const db = neuve(ctx);
    const r = await poste(db, {
      texte: "car c'est le même, penser et être", langue: "fr", role: "translation",
      traducteur: "Beaufret, Jean", "traducteur-tri": "Beaufret, Jean",
    });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    assert.deepEqual((r.corps as { traducteurs: string[] }).traducteurs, ["Beaufret, Jean"]);
    // Un original qui nommerait un traducteur : le refus du noyau, en phrase, et rien
    // d'écrit — ni passage, ni personne.
    const refus = await poste(db, { texte: "un original", langue: "grc", traducteur: "X" });
    assert.equal(refus.statut, 400);
    assert.match((refus.corps as { erreur: string }).erreur, /un original n'a pas de traducteur/);
    assert.equal(db.prepare("SELECT count(*) n FROM passage").get()!.n, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM person").get()!.n, 1);
  });

  const parVersionDeTest = (db: ReturnType<typeof ouvrir>, id: string) =>
    String((db.prepare("SELECT text_raw FROM text_version WHERE id = ?").get(id) as
      { text_raw: string }).text_raw);

  test("une adresse à moitié donnée est REFUSÉE, jamais avalée en silence", async (ctx) => {
    const db = neuve(ctx);
    // Le défaut que cet écran a rendu visible : sur un formulaire, on remplit les rangs
    // et on oublie le système. La citation entrait alors sans adresse et sans clé de
    // tri — invariant 6 perdu, et rien ne le disait.
    for (const [champs, motif] of [
      [{ texte: "x", composantes: "514 a" }, /le système manque/],
      [{ texte: "x", systeme: "stephanus" }, /les rangs manquent/],
      [{ texte: "x", libelle: "Rép. 514a" }, /adresse incomplète/],
      [{ texte: "x", "jusqu-a": "1 7" }, /adresse incomplète/],
    ] as const) {
      const r = await poste(db, champs);
      assert.equal(r.statut, 400, JSON.stringify(champs));
      assert.match((r.corps as { erreur: string }).erreur, motif);
    }
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 0,
                 "un refus n'écrit rien");
  });

  test("les refus du noyau arrivent en phrases, et non en 500", async (ctx) => {
    const db = neuve(ctx);
    // Ces trois-là étaient des `Error` nues : devant un terminal une commande les
    // arrêtait avant `saisir`, depuis un écran elles seraient sorties en pile d'appels.
    for (const [champs, motif] of [
      [{ texte: "   " }, /sans texte/],
      [{ texte: "x", systeme: "pas-un-systeme", composantes: "1" }, /système de référence inconnu/],
      [{ texte: "x", edition: "PASUNEEDITION" }, /aucune édition/],
      [{ texte: "x", systeme: "book-line", composantes: "1 7", "jusqu-a": "1 1" }, /à l'envers/],
    ] as const) {
      const r = await poste(db, champs);
      assert.equal(r.statut, 400, JSON.stringify(champs));
      assert.match((r.corps as { erreur: string }).erreur, motif);
    }
  });

  test("une citation qu'aucun mot ne retrouvera le dit au moment où on la saisit", async (ctx) => {
    const db = neuve(ctx);
    // Un texte qui ne porte que des signes que la règle de rapprochement retire — ici
    // des tirets. C'est le seul instant où l'auteur a encore le texte sous les yeux et
    // peut le recouper.
    const r = await poste(db, { texte: "— — —", langue: "fr" });
    assert.equal(r.statut, 200);
    const c = r.corps as { repli: string; avisMuette: string | null };
    assert.equal(c.repli, "");
    assert.ok(c.avisMuette, "l'avis est dit, et non déduit par l'écran");
  });

  test("une page sans adresse reste une page, et appartient à la version", async (ctx) => {
    const db = neuve(ctx);
    const r = await poste(db, { texte: "un texte", langue: "fr", page: "273" });
    assert.equal(r.statut, 200);
    const c = r.corps as Record<string, string | null>;
    assert.equal(c.page, "273", "nue : l'étiquette « p. » s'ajoute au rendu");
    assert.equal(c.adresse, null);
    // Invariant 3 : la page est sur la version, jamais sur le passage.
    assert.equal(db.prepare("SELECT locator FROM text_version WHERE id = ?")
      .get(String(c.version))!.locator, "273");
  });

  test("le sens d'écriture vient du noyau, y compris pour l'hébreu du projet", async (ctx) => {
    const db = neuve(ctx);
    // `hbo` — l'hébreu biblique, celui du jeu d'essai et des deux aides en ligne. Il
    // manquait à la liste des écritures droite-à-gauche : le reçu montrait à l'envers le
    // texte qu'on venait d'entrer, au seul instant où l'on regarde s'il est entré comme
    // il faut.
    const heb = await poste(db, { texte: "חָנֵּנִי אֱלֹהִים כְּחַסְדֶּךָ", langue: "hbo" });
    assert.equal((heb.corps as { sens: string }).sens, "rtl");
    const grec = await poste(db, { texte: "ἀλλὰ δή", langue: "grc" });
    assert.equal((grec.corps as { sens: string }).sens, "ltr");
  });

  test("une page laissée vide n'est pas une page", async (ctx) => {
    const db = neuve(ctx);
    // `??` s'arrête sur la chaîne vide ; c'est le piège qui a mordu trois fois cette
    // semaine, et sur un formulaire un champ vide est le cas NORMAL.
    const r = await poste(db, { texte: "un texte", langue: "fr", page: "" });
    assert.equal(r.statut, 200);
    assert.equal((r.corps as Record<string, string | null>).page, null);
  });
});

describe("océriser depuis l'écran", () => {
  const BOITE = dossierTemporaire("ibid-coque-ocr-");

  /** Un vrai programme sur le disque, lancé comme l'utilisateur le lancerait. */
  const moteurQui = (nom: string, rend: string, declare: Partial<Executant> = {}): Executant => {
    const script = join(BOITE, `${nom}.mjs`);
    writeFileSync(script, `
import { readFileSync, writeFileSync } from "node:fs";
const travail = JSON.parse(readFileSync(process.argv[2], "utf8"));
${rend}
`, "utf8");
    return validerExecutant({ nom, commande: [process.execPath, script], ...declare }, `<${nom}>`);
  };

  const LIT = `
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "essai", version: "1.0" },
  pages: travail.pages.map((p) => ({
    id: p.id, texte: "EN-TÊTE COURANT\\nμῆνιν ἄειδε θεά\\nοὐλομένην\\n514", confiance: 0.82 })),
}));
`;

  const image = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

  const avecMoteur = (ctx: TestContext, exe?: Executant) => {
    const db = neuve(ctx);
    const ctxService = { executant: exe ?? moteurQui(`m${Math.random().toString(36).slice(2)}`, LIT),
                         attente: creerAttente() };
    return { db, ctxService };
  };

  const lire = (db: ReturnType<typeof ouvrir>, c: object, corps: unknown, params = "langue=grc") =>
    traiter(db, { methode: "POST", chemin: "/api/ocr/lire",
                  parametres: new URLSearchParams(params), corps }, c);

  const citer = (db: ReturnType<typeof ouvrir>, c: object, corps: unknown) =>
    traiter(db, { methode: "POST", chemin: "/api/citer",
                  parametres: new URLSearchParams(), corps }, c);

  test("sans exécutant, l'écran le dit et nomme la manœuvre", async (ctx) => {
    const db = neuve(ctx);
    const r = await traiter(db, q("/api/ocr"), {});
    assert.equal(r.statut, 200);
    const c = r.corps as { executant: null; sansMoteur: string };
    assert.equal(c.executant, null);
    assert.match(c.sansMoteur, /--executant/);
    // Et la lecture refuse, plutôt que de tomber.
    const l = await lire(db, {}, image());
    assert.equal(l.statut, 400);
    assert.match((l.corps as { erreur: string }).erreur, /aucun exécutant/);
  });

  test("le geste en deux temps : l'image d'un côté, le passage de l'autre", async (ctx) => {
    const { db, ctxService } = avecMoteur(ctx);
    const l = await lire(db, ctxService, image());
    assert.equal(l.statut, 200);
    const lu = l.corps as { lecture: string; texte: string; lignes: string[]; confiance: number };
    assert.ok(lu.lecture, "la lecture est retenue, et désignée par un jeton");
    assert.equal(lu.lignes.length, 4);
    assert.equal(lu.confiance, 0.82);

    // Le passage retenu : on coupe l'en-tête courant et la pagination, ce qui EST la
    // relecture.
    const r = await citer(db, ctxService, {
      lecture: lu.lecture, texte: "μῆνιν ἄειδε θεά\nοὐλομένην",
      systeme: "book-line", composantes: "1 1", "jusqu-a": "1 2",
    });
    assert.equal(r.statut, 200);
    const ecrit = r.corps as Record<string, string>;
    assert.equal(ecrit.texte, "μῆνιν ἄειδε θεά\nοὐλομένην");
    assert.equal(ecrit.adresse, "1 1–1 2");

    // La PROVENANCE est celle du moteur qui a lu, et la marque « à vérifier » est posée.
    const prov = db.prepare(`SELECT engine, engine_version, language, confidence, reviewed_at
                               FROM ocr_reading WHERE version_id = ?`).get(String(ecrit.version)) as
      Record<string, unknown>;
    assert.equal(prov.engine, "essai");
    assert.equal(prov.engine_version, "1.0");
    assert.equal(prov.language, "grc");
    assert.equal(prov.confidence, 0.82);
    assert.equal(prov.reviewed_at, null, "personne ne l'a relue tant qu'on ne le dit pas");
  });

  test("le passage relu garde la mise en forme qu'on y pose, blancs de bord compris", async (ctx) => {
    const { db, ctxService } = avecMoteur(ctx);
    const lu = (await lire(db, ctxService, image())).corps as { lecture: string };
    const r = await citer(db, ctxService, {
      lecture: lu.lecture, texte: "\n lire le Cratyle ", marques: [{ kind: "italic", debut: 10, fin: 17 }],
    });
    assert.equal(r.statut, 200);
    assert.deepEqual((r.corps as { marques: unknown }).marques, [{ kind: "italic", debut: 8, fin: 15 }]);
  });

  test("l'écran ne dicte pas la provenance : la demande est REFUSÉE", async (ctx) => {
    const { db, ctxService } = avecMoteur(ctx);
    const lu = (await lire(db, ctxService, image())).corps as { lecture: string };
    // Un écran fautif — ou malveillant — qui prétendrait un autre moteur. Ce qu'il dit
    // du moteur était IGNORÉ, ce qui suffisait à protéger la provenance : sans l'image,
    // ce nom est le seul recours pour retrouver un jour ce qu'un moteur fautif a produit.
    //
    // Depuis que chaque route déclare les champs qu'elle lit, la demande est refusée au
    // lieu d'être servie en silence — et c'est plus fort : un envoi ignoré laisse croire
    // à son auteur qu'il a posé une provenance, et la citation entre quand même. La
    // garantie précédente était « ce mensonge ne sert à rien » ; celle-ci est « ce
    // mensonge ne passe pas ».
    const r = await citer(db, ctxService, {
      lecture: lu.lecture, texte: "un passage coupé",
      moteur: "un-autre", versionMoteur: "9.9", confiance: 1,
    });
    assert.equal(r.statut, 400);
    assert.match((r.corps as { erreur: string }).erreur, /champ inconnu : moteur/);
    // Et rien n'est entré : la lecture reste à enregistrer.
    assert.equal(Number((db.prepare("SELECT count(*) n FROM ocr_reading")
      .get() as { n: number }).n), 0);

    // La demande honnête, elle, passe — et sa provenance vient de la lecture gardée.
    const bonne = await citer(db, ctxService, {
      lecture: lu.lecture, texte: "un passage coupé",
    });
    const v = (bonne.corps as { version: string }).version;
    const prov = db.prepare("SELECT engine, engine_version FROM ocr_reading WHERE version_id = ?")
      .get(v) as Record<string, unknown>;
    assert.equal(prov.engine, "essai");
    assert.equal(prov.engine_version, "1.0");
  });

  test("une lecture ne s'enregistre qu'une fois", async (ctx) => {
    const { db, ctxService } = avecMoteur(ctx);
    const lu = (await lire(db, ctxService, image())).corps as { lecture: string };
    assert.equal((await citer(db, ctxService, { lecture: lu.lecture, texte: "un passage" })).statut, 200);
    // Rejouer le même jeton écrirait une seconde citation que rien ne distingue.
    const encore = await citer(db, ctxService, { lecture: lu.lecture, texte: "un passage" });
    assert.equal(encore.statut, 400);
    assert.match((encore.corps as { erreur: string }).erreur, /plus en attente/);
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 1);
  });

  test("une page scannée prend le même formulaire que la saisie, et un refus garde la lecture", async (ctx) => {
    const { db, ctxService } = avecMoteur(ctx);
    const lu = (await lire(db, ctxService, image())).corps as { lecture: string };
    const demande = { lecture: lu.lecture, texte: "μῆνιν ἄειδε θεά", langue: "grc",
                      "livre-nomme": "Iliade", page: "12", note: "l'ouverture", tags: ["colère"] };
    const refuse = await citer(db, ctxService, { ...demande, composantes: "1 1" });
    assert.equal(refuse.statut, 400, "des rangs sans système");
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 0);
    const r = await citer(db, ctxService, demande);
    assert.equal(r.statut, 200);
    assert.deepEqual((r.corps as { tags: string[] }).tags, ["colère"]);
    assert.equal(db.prepare("SELECT note FROM passage").get()!.note, "l'ouverture");
    assert.equal(db.prepare("SELECT engine FROM ocr_reading").get()!.engine, "essai");
  });

  test("l'aperçu d'une page scannée n'écrit rien et ne consomme pas la lecture", async (ctx) => {
    const { db, ctxService } = avecMoteur(ctx);
    const lu = (await lire(db, ctxService, image())).corps as { lecture: string; texte: string };
    const vu = await citer(db, ctxService, { lecture: lu.lecture, texte: lu.texte, apercu: true });
    assert.equal(vu.statut, 200);
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 0);
    assert.equal((await citer(db, ctxService, { lecture: lu.lecture, texte: "un passage" })).statut, 200);
  });

  test("« à vérifier » décoché devant la page vaut relecture ; coché, la marque reste une seule", async (ctx) => {
    const { db, ctxService } = avecMoteur(ctx);
    for (const [aVerifier, relecture] of [[true, null], [false, "accepted"]] as const) {
      const lu = (await lire(db, ctxService, image())).corps as { lecture: string };
      const r = await citer(db, ctxService, { lecture: lu.lecture, texte: "un passage", "a-verifier": aVerifier });
      const v = (r.corps as { version: string }).version;
      assert.equal(db.prepare("SELECT review_kind FROM ocr_reading WHERE version_id = ?").get(v)!.review_kind, relecture);
      assert.equal(db.prepare("SELECT needs_review_at FROM text_version WHERE id = ?").get(v)!.needs_review_at, null);
    }
  });

  test("écrire exige de choisir, et TOUTE forme proposée est la page entière", async (ctx) => {
    // Le défaut trouvé en conduisant : le garde comparait au seul texte brut, et l'écran
    // avait cessé de présenter le texte brut — il présente la prose. La page entière est
    // donc entrée en base, en-tête courant et pagination comprises, sans un mot.
    //
    // Cet essai attache le garde à ce que la COUTURE REND : chaque forme qu'un écran peut
    // afficher sans que personne n'y touche doit être refusée. En ajouter une troisième
    // sans l'ajouter au garde fera tomber la suite.
    const { db, ctxService } = avecMoteur(ctx);
    const lu = (await lire(db, ctxService, image())).corps as
      { lecture: string; texte: string; prose: string };
    assert.notEqual(lu.prose, lu.texte, "les deux formes diffèrent, sinon l'essai ne dit rien");

    for (const forme of [lu.texte, lu.prose]) {
      const nu = await citer(db, ctxService, { lecture: lu.lecture, texte: forme });
      assert.equal(nu.statut, 400, JSON.stringify(forme.slice(0, 30)));
      assert.match((nu.corps as { erreur: string }).erreur, /page entière/);
      assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 0,
                   "un refus n'écrit rien");
    }

    // Mais la page EST parfois le passage, et le dire suffit.
    const dit = await citer(db, ctxService, { lecture: lu.lecture, texte: lu.prose, tout: true });
    assert.equal(dit.statut, 200);
  });

  test("la langue n'a pas de défaut, et une image absente n'est pas une page", async (ctx) => {
    const { db, ctxService } = avecMoteur(ctx);
    const sansLangue = await lire(db, ctxService, image(), "");
    assert.equal(sansLangue.statut, 400);
    assert.match((sansLangue.corps as { erreur: string }).erreur, /langue/);
    const vide = await lire(db, ctxService, new Uint8Array(0));
    assert.equal(vide.statut, 400);
    assert.match((vide.corps as { erreur: string }).erreur, /aucune image/);
  });

  test("un exécutant distant ne reçoit rien sans un geste qui le dit", async (ctx) => {
    const exe = moteurQui("distant", LIT, { distant: true });
    const { db, ctxService } = avecMoteur(ctx, exe);
    const sans = await lire(db, ctxService, image());
    assert.equal(sans.statut, 400);
    assert.match((sans.corps as { erreur: string }).erreur, /sortir|consent/i);
    const avec = await lire(db, ctxService, image(), "langue=grc&jAccepteQueCaSorte=oui");
    assert.equal(avec.statut, 200);
  });

  test("un moteur qui ne lit rien est un refus, pas une proposition vide", async (ctx) => {
    const muet = moteurQui("muet", `
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "essai", version: "1.0" },
  pages: travail.pages.map((p) => ({ id: p.id, echec: "page trop floue" })) }));
`);
    const { db, ctxService } = avecMoteur(ctx, muet);
    const r = await lire(db, ctxService, image());
    assert.equal(r.statut, 400);
    assert.match((r.corps as { erreur: string }).erreur, /page trop floue/);
    assert.match((r.corps as { erreur: string }).erreur, /l'image ne reste pas/);
  });
});

/** Le même moteur d'essai que la suite d'océrisation, réutilisé pour la jointure. */
const avecMoteurPourJointure = (ctx: TestContext) => {
  const BOITE = dossierTemporaire("ibid-coque-joint-");
  const script = join(BOITE, "m.mjs");
  writeFileSync(script, `
import { readFileSync, writeFileSync } from "node:fs";
const travail = JSON.parse(readFileSync(process.argv[2], "utf8"));
writeFileSync(travail.resultat, JSON.stringify({
  format: 1, moteur: { nom: "essai", version: "1.0" },
  pages: travail.pages.map((p) => ({
    id: p.id, texte: "EN-TÊTE\\nμῆνιν ἄειδε θεὰ Πηληϊά-\\nδεω\\n\\nοὐλομένην" })),
}));
`, "utf8");
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(() => db.close());
  return {
    db,
    ctxService: {
      executant: validerExecutant({ nom: "j", commande: [process.execPath, script] }, "<j>"),
      attente: creerAttente(),
    },
  };
};

describe("joindre les lignes se demande au noyau", () => {
  // Une route pour trois lignes de code, et c'est un choix. La règle qu'elle porte n'est
  // pas évidente — le tiret de fin de ligne se garde, le blanc de paragraphe sépare — et
  // mon premier jet la réécrivait en JavaScript dans l'écran. C'était une seconde copie
  // de la seule règle non évidente de tout le geste, le jour où ce dépôt en a réparé six.
  const joint = (db: ReturnType<typeof ouvrir>, corps: unknown) =>
    traiter(db, { methode: "POST", chemin: "/api/ocr/joindre",
                  parametres: new URLSearchParams(), corps }, {});

  test("les coupures de colonne se referment, le blanc de paragraphe reste", async (ctx) => {
    const db = neuve(ctx);
    const r = await joint(db, { texte: "μῆνιν ἄειδε\nθεὰ Πηληϊά-\nδεω\n\nοὐλομένην" });
    assert.equal(r.statut, 200);
    assert.equal((r.corps as { prose: string }).prose,
                 "μῆνιν ἄειδε θεὰ Πηληϊά-δεω\n\nοὐλομένην");
  });

  test("et c'est la MÊME règle que celle du texte proposé", async (ctx) => {
    // Ce que la route rend sur le texte brut d'une lecture doit être, au caractère près,
    // la prose que cette lecture annonçait. Deux chemins, une règle : si l'un dérive,
    // cet essai tombe.
    const { db, ctxService } = avecMoteurPourJointure(ctx);
    const lu = (await traiter(db, { methode: "POST", chemin: "/api/ocr/lire",
                                    parametres: new URLSearchParams("langue=grc"),
                                    corps: new Uint8Array([0x89, 0x50]) }, ctxService)).corps as
      { texte: string; prose: string };
    const r = await joint(db, { texte: lu.texte });
    assert.equal((r.corps as { prose: string }).prose, lu.prose);
  });

  test("un texte absent se refuse plutôt que de rendre du vide", async (ctx) => {
    const db = neuve(ctx);
    for (const corps of [{}, { texte: 3 }, null]) {
      const r = await joint(db, corps);
      assert.equal(r.statut, 400, JSON.stringify(corps));
    }
  });
});

describe("les trois gestes qui restaient au terminal", () => {
  // IHM-1 les portait en cases ouvertes depuis l'écran de recherche : ranger une citation
  // dans un travail, la classer sous un thème, lui ajouter une version. Le noyau savait
  // les faire ; l'écran ne savait pas les demander — et le troisième n'était pas même
  // faisable avant que `versionner` existe.

  const appel = (db: ReturnType<typeof ouvrir>, chemin: string, corps: unknown) =>
    traiter(db, { methode: "POST", chemin, parametres: new URLSearchParams(), corps });

  /** Une citation entrée par la porte normale, comme l'écran la liste. */
  const une = (db: ReturnType<typeof ouvrir>) => saisir(db, {
    texte: "Μῆνιν ἄειδε, θεά", langue: "grc",
    adresse: { systeme: "book-line", libelle: "Il. I, 1–7", debut: [1, 1], fin: [1, 7] },
  });

  test("ranger crée le travail s'il manque, et rend son compte", async (ctx) => {
    const db = neuve(ctx);
    const v = une(db);
    const r = await appel(db, "/api/ranger", {
      version: v.version, collection: "Chapitre I", claim: "ce que l'ouverture établit",
    });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    assert.equal(corps(r).collection, "Chapitre I");
    assert.equal(corps(r).claim, "ce que l'ouverture établit");
    assert.equal(corps(r).usages, 1);

    // Une seconde fois : deux USAGES du même passage, ce que le domaine permet.
    const encore = await appel(db, "/api/ranger", {
      version: v.version, collection: "Chapitre I", claim: "et une seconde fois",
    });
    assert.equal(corps(encore).usages, 2);
  });

  test("classer pose un thème, le retire, et peut lui donner sa forme à trier", async (ctx) => {
    const db = neuve(ctx);
    const v = une(db);
    const pose = await appel(db, "/api/classer", {
      version: v.version, tag: "La Rhétorique", tri: "Rhétorique, La",
    });
    assert.equal(pose.statut, 200, JSON.stringify(pose.corps));
    assert.equal(corps(pose).tri, "Rhétorique, La",
                 "la forme à trier décide de la place dans un index : l'écran doit pouvoir la donner");
    assert.deepEqual(corps(pose).themes, ["La Rhétorique"]);

    const retire = await appel(db, "/api/classer", {
      version: v.version, tag: "La Rhétorique", retirer: true,
    });
    assert.equal(corps(retire).retire, true);
    assert.deepEqual(corps(retire).themes, []);
  });

  test("versionner ajoute une traduction, et rend ce que le passage porte", async (ctx) => {
    const db = neuve(ctx);
    const v = une(db);
    const r = await appel(db, "/api/versionner", {
      version: v.version, langue: "fr", texte: "Chante, déesse, la colère", page: "31",
    });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    const portees = corps(r).versions as unknown as Array<Record<string, unknown>>;
    assert.deepEqual(portees.map((x) => [x.langue, x.role, x.base]), [
      ["grc", "original", true],
      ["fr", "translation", false],
    ]);
    // Le SENS D'ÉCRITURE vient du noyau, comme partout ailleurs dans cette couture : le
    // navigateur devinerait d'après les caractères.
    assert.deepEqual(portees.map((x) => x.sens), ["ltr", "ltr"]);
  });

  test("l'écran montre où une citation est citée, et sait retirer un usage en deux temps", async (ctx) => {
    const db = neuve(ctx);
    const v = une(db);
    assert.deepEqual(corps(await traiter(db, q("/api/usages", `version=${v.version}`))).usages, []);
    const range = await appel(db, "/api/ranger", { version: v.version, collection: "chapitre II", claim: "un claim" });
    assert.equal(range.statut, 200, JSON.stringify(range.corps));

    const liste = corps(await traiter(db, q("/api/usages", `version=${v.version}`))).usages as
      unknown as Array<Record<string, unknown>>;
    assert.equal(liste.length, 1);
    assert.equal(liste[0]!.collection, "chapitre II");
    assert.equal(liste[0]!.claim, "un claim");
    const usage = String(liste[0]!.id);

    // Premier temps : l'annonce, et rien d'écrit.
    const annonce = await appel(db, "/api/retirer", { usage });
    assert.equal(annonce.statut, 200, JSON.stringify(annonce.corps));
    assert.equal(corps(annonce).ecrit, false);
    assert.equal(corps(annonce).claim, "un claim");
    assert.equal(db.prepare("SELECT count(*) n FROM passage_use").get()!.n, 1);
    // Second temps : le retrait, et la citation reste.
    const fait = await appel(db, "/api/retirer", { usage, ecrire: true });
    assert.equal(corps(fait).ecrit, true);
    assert.equal(db.prepare("SELECT count(*) n FROM passage_use").get()!.n, 0);
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 1);
    // Un usage inconnu se dit en phrase, pas en 500.
    const inconnu = await appel(db, "/api/retirer", { usage: "PAS_UN_USAGE", ecrire: true });
    assert.equal(inconnu.statut, 400);
    assert.match((inconnu.corps as { erreur: string }).erreur, /aucun usage PAS_UN_USAGE/);
  });

  test("une version ajoutée depuis l'écran nomme qui l'a faite", async (ctx) => {
    const db = neuve(ctx);
    const v = une(db);
    const r = await appel(db, "/api/versionner", {
      version: v.version, langue: "fr", texte: "Chante, déesse, la colère",
      traducteur: "Bréan, Simon",
    });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    const portees = corps(r).versions as unknown as Array<Record<string, unknown>>;
    assert.deepEqual(portees.map((x) => x.traducteurs), [[], ["Bréan, Simon"]]);
  });

  test("une forme à trier donnée s'applique, même sur une ligne déjà là", async (ctx) => {
    // Elle était silencieusement jetée : « Rhétorique, La » sur un thème déjà posé ne
    // faisait rien, et l'index continuait de le ranger sous L. Or personne n'écrit une
    // forme à trier par accident — on ne la découvre fausse qu'une fois l'index rendu,
    // donc c'est toujours une correction sur une ligne qui existe.
    //
    // Trois fonctions posaient la même question et y répondaient de deux façons : deux
    // la jetaient, `oeuvreDeTitre` l'appliquait. Elles s'accordent maintenant.
    const db = neuve(ctx);
    const v = une(db);
    await appel(db, "/api/classer", { version: v.version, tag: "La Rhétorique" });
    const corrige = await appel(db, "/api/classer", {
      version: v.version, tag: "La Rhétorique", tri: "Rhétorique, La",
    });
    assert.equal(corps(corrige).tri, "Rhétorique, La");

    // La même chose pour un travail, dont le libellé prend aussi un article.
    await appel(db, "/api/ranger", { version: v.version, collection: "La Cité antique" });
    const rangee = await appel(db, "/api/ranger", {
      version: v.version, collection: "La Cité antique", tri: "Cité antique, La",
    });
    assert.equal(rangee.statut, 200, JSON.stringify(rangee.corps));
    assert.equal(collections(db).find((c) => c.label === "La Cité antique")!.sortLabel,
                 "Cité antique, La");
  });

  test("les trois refusent lisiblement, et ne devinent rien", async (ctx) => {
    const db = neuve(ctx);
    const v = une(db);
    for (const [chemin, corpsEnvoye, motif] of [
      ["/api/ranger", { version: v.version }, /chantier où ranger/],
      ["/api/ranger", { version: "PASUNE", collection: "x" }, /aucune version/],
      ["/api/classer", { version: v.version }, /thème à poser/],
      ["/api/versionner", { version: v.version, texte: "x" }, /langue manque/],
      ["/api/versionner", { version: v.version, langue: "fr", texte: "  " }, /sans texte/],
      ["/api/versionner", { version: v.version, langue: "fr", texte: "x",
                            edition: "PASUNE" }, /aucune édition/],
      // Le rôle était contrôlé par la ligne de commande et PAS par la couture : un rôle
      // inventé par l'écran sortait en `CHECK constraint failed`, hors de `traiter`. La
      // règle vit maintenant dans `versionner`, donc les deux portes en héritent.
      ["/api/versionner", { version: v.version, langue: "fr", texte: "x",
                            role: "paraphrase" }, /rôle inconnu/],
      // Un champ que la route ne LIT pas est refusé, comme une option inconnue au
      // terminal : l'écran qui l'envoie croirait avoir posé une autorité.
      ["/api/versionner", { version: v.version, langue: "fr", texte: "x",
                            autorite: "published" }, /champ inconnu : autorite/],
      ["/api/ranger", { version: v.version, collection: "x", note: "…" },
       /champ inconnu : note/],
      // Un oui qui n'est pas un oui ferait le CONTRAIRE de ce qu'on demande : « oui »
      // n'étant pas `true`, le thème se posait là où on voulait le retirer.
      ["/api/classer", { version: v.version, tag: "x", retirer: "oui" },
       /se dit par oui ou par non/],
    ] as const) {
      const r = await appel(db, chemin, corpsEnvoye);
      assert.equal(r.statut, 400, `${chemin} ${JSON.stringify(corpsEnvoye)}`);
      assert.match((r.corps as { erreur: string }).erreur, motif);
    }
  });
});

describe("un refus du noyau devient une réponse, jamais une sortie du service", () => {
  // LE DÉFAUT MESURÉ le 22 septembre. Chaque route énumérait les erreurs qu'elle sait
  // rendre lisibles. `LocatorEtiquete` puis `LangueMalformee` ont été ajoutées à la liste
  // de `/api/citer` et pas à celle de `/api/versionner` : une langue mal écrite envoyée
  // depuis l'écran ne rendait pas un refus, elle SORTAIT du service avec sa pile — donc
  // une requête morte, et un écran qui ne dit rien.
  //
  // Une liste vieillit à chaque erreur ajoutée, et son défaut ne se voit qu'en tombant
  // sur le cas. Le TYPE ne vieillit pas : cet essai tient que les routes qui écrivent le
  // lisent toutes, et il tombe le jour où l'une d'elles réénumère.

  const poser = async (db: ReturnType<typeof ouvrir>, chemin: string, corps: unknown) =>
    traiter(db, { methode: "POST", chemin, parametres: new URLSearchParams(), corps });

  test("les quatre routes qui écrivent refusent lisiblement, et ne lèvent pas", async (ctx) => {
    const db = neuve(ctx);
    const s = saisir(db, { texte: "Chante, déesse", langue: "fr" });
    const cas: Array<[string, Record<string, unknown>, RegExp]> = [
      ["/api/citer", { texte: "un texte", langue: "Grec ancien" },
       /n'est pas une étiquette/],
      ["/api/citer", { texte: "un texte", langue: "fr", page: "p. 3" }, /se donne NU/],
      ["/api/citer", { texte: "un texte", langue: "fr", edition: "01PASUNEEDITION" },
       /aucune édition/],
      ["/api/citer", { texte: "   ", langue: "fr" }, /sans texte/],
      ["/api/citer", { texte: "x", langue: "fr", composantes: "514 a" },
       /le système manque/],
      ["/api/citer", { texte: "x", langue: "fr", systeme: "stephanus" },
       /les rangs manquent/],
      // Celles-ci SORTAIENT du service : la route ne connaissait pas les deux refus
      // ajoutés le jour même à sa voisine.
      ["/api/versionner", { version: s.version, texte: "x", langue: "Grec ancien" },
       /n'est pas une étiquette/],
      ["/api/versionner", { version: s.version, texte: "x", langue: "fr", page: "pp. 1-2" },
       /se donne NU/],
      ["/api/versionner", { version: s.version, texte: "x", langue: "" },
       /la langue manque/],
      ["/api/versionner", { version: "01PASUNEVERSION", texte: "x", langue: "fr" },
       /aucune version/],
      ["/api/ranger", { version: s.version, collection: "" }, /il faut un chantier/],
      ["/api/ranger", { version: "01PASUNEVERSION", collection: "ch. II" }, /aucune version/],
      ["/api/classer", { version: s.version, tag: "" }, /il faut un thème/],
      ["/api/memo/repondre", { carte: "01PASUNECARTE", note: 3 }, /aucune carte/],
    ];
    for (const [chemin, corps, motif] of cas) {
      // `traiter` ne doit RIEN laisser passer : un rejet de promesse ici est exactement
      // ce que le service voyait, et il n'a rien à répondre à l'écran.
      const r = await poser(db, chemin, corps);
      assert.equal(r.statut, 400, `${chemin} ${JSON.stringify(corps)} → ${r.statut}`);
      const erreur = (r.corps as { erreur?: string }).erreur ?? "";
      assert.match(erreur, motif, chemin);
      // AUCUNE OPTION DE LIGNE DE COMMANDE, où qu'elle soit dans le message. La version
      // d'avant n'interdisait qu'un message qui COMMENÇAIT par une option — et le refus
      // d'une adresse incomplète disait « --systeme manque » au milieu d'une phrase, à
      // qui regarde un formulaire dont le champ s'appelle « système ». Vu en pilotant
      // l'écran dans un navigateur, ce qu'aucun essai ne faisait.
      //
      // Ni aucune commande : la couture les traduit en gestes d'écran (`gestes.ts`).
      assert.doesNotMatch(erreur, /npm run/, `${chemin} renvoie au terminal`);
      assert.doesNotMatch(erreur, /(^|\s)--[a-z]/,
                          `${chemin} nomme une option de ligne de commande`);
    }
  });
});

describe("l'écran peut dire de quelle œuvre, de qui, et ce que le texte EST", () => {
  // LE TROU. La ligne de commande demande l'œuvre, son auteur et leurs formes à trier
  // depuis toujours ; l'écran ne les demandait pas. Une citation saisie à l'écran ne
  // pouvait donc jamais paraître sous les niveaux « auteur » et « œuvre » de l'index
  // locorum — celui que tout REN-2 a construit — et il fallait repasser par le terminal
  // pour un geste que le formulaire avait sous la main.
  //
  // Le rôle manquait aux DEUX portes : toute citation entrée était « original », donc
  // une traduction saisie seule devenait l'original de son passage.

  const poser = async (db: ReturnType<typeof ouvrir>, corps: unknown) =>
    traiter(db, { methode: "POST", chemin: "/api/citer", parametres: new URLSearchParams(), corps });

  test("l'œuvre, l'auteur et le rôle entrent, et le reçu les relit de la base", async (ctx) => {
    const db = neuve(ctx);
    const r = await poser(db, {
      texte: "Représente-toi maintenant", langue: "fr", role: "translation",
      oeuvre: "La République", "oeuvre-tri": "République, La",
      auteur: "Platon", "auteur-tri": "Platon",
    });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    const c = r.corps as { role: string; oeuvre: string; oeuvreTri: string; auteurs: string[] };
    assert.equal(c.role, "translation");
    assert.equal(c.oeuvre, "La République");
    // La forme à trier SÉPARÉMENT : c'est la seule chose qui distingue une œuvre qui se
    // rangera où on l'espère d'une œuvre qui se rangera sous son article. Le libellé est
    // impeccable dans les deux cas.
    assert.equal(c.oeuvreTri, "République, La");
    assert.deepEqual(c.auteurs, ["Platon"]);
  });

  test("un auteur sans œuvre ni livre est refusé : il n'a rien à quoi s'attacher", async (ctx) => {
    const db = neuve(ctx);
    const r = await poser(db, { texte: "x", langue: "fr", auteur: "Platon" });
    assert.equal(r.statut, 400);
    assert.match((r.corps as { erreur: string }).erreur, /s'attache à une œuvre/);
  });

  test("titre, auteur et page suffisent pour un livre courant, et l'auteur sort dans la copie", async (ctx) => {
    const db = neuve(ctx);
    const livre = { texte: "Longtemps", langue: "fr", "livre-nomme": "À la recherche du temps perdu",
                    auteur: "Proust", page: "12" };
    const r = await poser(db, livre);
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    const c = r.corps as { oeuvre: string; auteurs: string[]; source: string };
    assert.deepEqual([c.oeuvre, c.auteurs, c.source],
      ["À la recherche du temps perdu", ["Proust"], "À la recherche du temps perdu"]);
    const vu = await poser(db, { ...livre, texte: "Une autre", apercu: true, profil: "francais" });
    assert.equal((vu.corps as { rendus: Array<{ reference: string }> }).rendus[0]!.reference,
                 "Proust, À la recherche du temps perdu, p. 12");
    // La suivante, prise dans le livre sans redire l'auteur, l'a quand même.
    const edition = (db.prepare("SELECT id FROM edition").get() as { id: string }).id;
    const suite = await poser(db, { texte: "Suite", langue: "fr", edition });
    assert.deepEqual((suite.corps as { auteurs: string[] }).auteurs, ["Proust"]);
    assert.equal(Number((db.prepare("SELECT count(*) n FROM work").get() as { n: number }).n), 1);
  });

  test("nom et prénom à part : affichés, rangés, et le nom seul dans la copie", async (ctx) => {
    const db = neuve(ctx);
    const essai = async (livre: string, auteurs: Array<{ nom: string; prenom?: string }>) => {
      const c = { texte: "x", langue: "fr", "livre-nomme": livre, auteurs, page: "12" };
      const a = await poser(db, { ...c, apercu: true, profil: "francais" });
      assert.equal(a.statut, 200, JSON.stringify(a.corps));
      const r = await poser(db, c);
      return [(r.corps as { auteurs: string[] }).auteurs,
              (a.corps as { rendus: Array<{ reference: string }> }).rendus[0]!.reference];
    };
    assert.deepEqual(await essai("L1", [{ nom: "Proust", prenom: "Marcel" }]), [["Marcel Proust"], "Proust, L1, p. 12"]);
    assert.deepEqual(await essai("L2", [{ nom: "Proust, Marcel" }]), [["Marcel Proust"], "Proust, L2, p. 12"]);
    assert.deepEqual(await essai("L3", [{ nom: "Beauvoir", prenom: "Simone de" }]), [["Simone de Beauvoir"], "Beauvoir, L3, p. 12"]);
    assert.deepEqual(await essai("L4", [{ nom: "Urfé", prenom: "Honoré d'" }]), [["Honoré d'Urfé"], "Urfé, L4, p. 12"]);
    assert.deepEqual(await essai("L5", [{ nom: "Platon" }]), [["Platon"], "Platon, L5, p. 12"]);
    assert.deepEqual(await essai("L6", [{ nom: "Deleuze", prenom: "Gilles" }, { nom: "Guattari", prenom: "Félix" }]),
                     [["Gilles Deleuze", "Félix Guattari"], "Deleuze et Guattari, L6, p. 12"]);
    assert.deepEqual((db.prepare("SELECT sort_name AS t FROM person ORDER BY sort_name").all() as Array<{ t: string }>).map((x) => x.t),
      ["Beauvoir, Simone de", "Deleuze, Gilles", "Guattari, Félix", "Platon", "Proust, Marcel", "Urfé, Honoré d'"]);
    assert.equal((await poser(db, { texte: "x", "livre-nomme": "L7", auteurs: [{ nom: "", prenom: "Marcel" }] })).statut, 400);
  });

  test("éditeur, lieu et date : saisis, dans la copie, gardés pour le livre et corrigés", async (ctx) => {
    const db = neuve(ctx);
    const c = { texte: "Longtemps", langue: "fr", "livre-nomme": "Swann", page: "3",
                auteurs: [{ nom: "Proust", prenom: "Marcel" }],
                publication: { editeur: "Gallimard", lieu: "Paris", date: "1988" } };
    const apercu = async (x: object) => ((await poser(db, { ...x, apercu: true, profil: "francais" })).corps as {
      rendus: Array<{ reference: string }> }).rendus[0]!.reference;
    assert.equal(await apercu(c), "Proust, Swann, Paris, Gallimard, 1988, p. 3");
    const pose = (await poser(db, c)).corps as { version: string };
    const livre = async () => (corps(await traiter(db, q("/api/saisie"))).editions as unknown as Array<{
      id: string; publication: Record<string, string | null> }>)[0]!;
    // Renommé sans ses infos, le livre les garde ; désigné et vidé, il les perd.
    await poser(db, { ...c, publication: { editeur: "", lieu: "", date: "1992" } });
    assert.deepEqual([(await livre()).publication.editeur, (await livre()).publication.date], ["Gallimard", "1992"]);
    const { id } = await livre();
    await poser(db, { texte: "autre", langue: "fr", edition: id, publication: { lieu: "" } });
    assert.equal((await livre()).publication.lieu, null);
    // L'écran Modifier, et le refus d'un livre qui n'est pas le sien.
    const modif = (edition: string) => traiter(db, { ...q("/api/modifier"), methode: "POST",
      corps: { version: pose.version, livres: [{ edition, publication: { lieu: "Paris" } }] } });
    assert.deepEqual(((await modif(id)).corps as { changements: unknown }).changements, [{ genre: "livre", n: 1 }]);
    assert.equal((await modif("inconnu")).statut, 400);
    assert.equal((await poser(db, { texte: "x", langue: "fr", publication: { editeur: "Minuit" } })).statut, 400);
    assert.equal((await poser(db, { ...c, publication: { prix: "12" } })).statut, 400);
  });

  test("la liste donne auteur et titre, et nomme l'édition seulement quand il y en a deux", async (ctx) => {
    const db = neuve(ctx);
    const swann = { texte: "Longtemps", langue: "fr", oeuvre: "Swann", auteurs: [{ nom: "Proust", prenom: "Marcel" }], page: "3" };
    const court = async () => ((await traiter(db, q("/api/chercher", "tout=1"))).corps as {
      trouvailles: Array<{ champs: { auteur: string; titre: string }; precision: string | null }> })
      .trouvailles.map((t) => [t.champs.auteur, t.champs.titre, t.precision]);
    await poser(db, { ...swann, "livre-nomme": "Swann (Folio, 1988)" });
    assert.deepEqual(await court(), [["Proust, Marcel", "Swann", null]]);
    // Une traduction dans son propre livre ne crée pas d'ambiguïté : la langue diffère.
    await poser(db, { ...swann, langue: "en", texte: "For a long time", "livre-nomme": "Swann's Way (Penguin)" });
    assert.deepEqual((await court()).map((c) => c[2]), [null, null]);
    await poser(db, { ...swann, page: "9", "livre-nomme": "Recherche, I (Pléiade)" });
    assert.deepEqual((await court()).map((c) => c[2] ?? "").sort(), ["", "Recherche, I (Pléiade)", "Swann (Folio, 1988)"]);
  });

  test("« Proust » puis « Marcel Proust » sur le même livre : une seule personne, la plus complète", async (ctx) => {
    const db = neuve(ctx);
    const c = { texte: "x", langue: "fr", "livre-nomme": "Swann" };
    const vus = [];
    for (const auteurs of [[{ nom: "Proust" }], [{ nom: "Proust", prenom: "Marcel" }], [{ nom: "Proust" }]])
      vus.push(((await poser(db, { ...c, auteurs })).corps as { auteurs: string[] }).auteurs);
    assert.deepEqual(vus, [["Proust"], ["Marcel Proust"], ["Marcel Proust"]]);
    assert.equal((await poser(db, { ...c, auteurs: [{ nom: "Proust", prenom: "Adrien" }] })).statut, 400);
    const deux = await poser(db, { ...c, auteurs: [{ nom: "Proust", prenom: "Marcel" }, { nom: "Bréan", prenom: "Simon" }] });
    assert.deepEqual((deux.corps as { auteurs: string[] }).auteurs, ["Marcel Proust", "Simon Bréan"]);
  });

  test("deux livres de même titre font deux œuvres, chacune son auteur", async (ctx) => {
    const db = neuve(ctx);
    oeuvreDeTitre(db, "Poésies");
    const r = await poser(db, { texte: "x", langue: "fr", "livre-nomme": "Poésies", auteur: "Rimbaud" });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    assert.equal(Number((db.prepare("SELECT count(*) n FROM work WHERE title = 'Poésies'").get() as { n: number }).n), 2);
  });

  test("un autre auteur pour un livre déjà attribué est refusé, sauf à nommer l'œuvre", async (ctx) => {
    const db = neuve(ctx);
    const livre = { texte: "x", langue: "fr", "livre-nomme": "Mélanges" };
    assert.equal((await poser(db, { ...livre, auteur: "Rimbaud" })).statut, 200);
    assert.equal((await poser(db, { ...livre, auteur: "rimbaud" })).statut, 200, "la casse ne fait pas une autre personne");
    const refus = await poser(db, { ...livre, auteur: "Mallarmé" });
    assert.equal(refus.statut, 400);
    assert.match((refus.corps as { erreur: string }).erreur, /déjà enregistré avec pour auteur Rimbaud/);
    assert.equal(Number((db.prepare("SELECT count(*) n FROM person").get() as { n: number }).n), 1);
  });

  test("une citation refusée ne laisse derrière elle ni œuvre ni personne", async (ctx) => {
    // L'œuvre s'écrit AVANT la citation, parce que `saisir` attend un identifiant qui
    // existe déjà. Un refus après coup laissait donc une œuvre et une personne sans
    // aucun passage, invisibles jusqu'à ce qu'on liste les œuvres. Le point de reprise
    // du 22 septembre rend les trois écritures solidaires.
    const db = neuve(ctx);
    const r = await poser(db, {
      texte: "x", langue: "fr", role: "paraphrase",
      oeuvre: "Œuvre fantôme", auteur: "Auteur fantôme",
    });
    assert.equal(r.statut, 400, JSON.stringify(r.corps));
    assert.equal(Number((db.prepare("SELECT count(*) n FROM work").get() as { n: number }).n), 0);
    assert.equal(Number((db.prepare("SELECT count(*) n FROM person").get() as { n: number }).n), 0);
  });

  test("les rôles servis à l'écran viennent du noyau, et non d'une seconde liste", async (ctx) => {
    const db = neuve(ctx);
    const r = await traiter(db, q("/api/saisie"));
    assert.deepEqual((r.corps as { roles: string[] }).roles,
                     ["original", "translation", "transliteration", "modernized"]);
  });
});

describe("les dossiers, depuis l'écran", () => {
  const lu = (r: Reponse) => r.corps as Record<string, any>;
  const poste = (db: ReturnType<typeof ouvrir>, chemin: string, corps: unknown) => traiter(db, {
    methode: "POST", chemin, parametres: new URLSearchParams(), corps,
  });

  test("créer, ranger, et l'arbre rend les comptes qu'un clic rend", async (ctx) => {
    const db = neuve(ctx);
    const a = saisir(db, { texte: "la caverne", langue: "fr" });
    saisir(db, { texte: "le soleil", langue: "fr" });
    indexer(db);
    const platon = lu(await poste(db, "/api/dossiers/creer", { label: "Platon" })).dossier as { id: string };
    const rep = lu(await poste(db, "/api/dossiers/creer", { label: "République", parent: platon.id }))
      .dossier as { id: string };
    const range = await poste(db, "/api/dossiers/ranger", { version: a.version, dossier: rep.id });
    assert.equal(range.statut, 200, JSON.stringify(range.corps));
    assert.deepEqual((lu(range).dossiers as Array<{ chemin: string[] }>).map((d) => d.chemin),
                     [["Platon", "République"]]);

    const arbre = lu(await traiter(db, q("/api/dossiers")));
    assert.equal(arbre.total, 2);
    assert.equal(arbre.nonClasses, 1);
    const p = (arbre.dossiers as Array<{ id: string; citations: number; avecSousDossiers: number }>)
      .find((d) => d.id === platon.id)!;
    assert.deepEqual([p.citations, p.avecSousDossiers], [0, 1]);

    // Le compte « avec les sous-dossiers » est celui que la recherche rend, et la case
    // décochée rend l'autre.
    assert.equal(lu(await traiter(db, q("/api/chercher", `dossier=${platon.id}`))).total, 1);
    assert.equal(lu(await traiter(db, q("/api/chercher", `dossier=${platon.id}&sous-dossiers=0`))).total, 0);
    assert.equal(lu(await traiter(db, q("/api/chercher", "non-classees=1"))).total, 1);
    // Les deux à la fois n'ont pas de réponse : un refus lisible, pas une liste vide.
    const contradiction = await traiter(db, q("/api/chercher", `dossier=${platon.id}&non-classees=1`));
    assert.equal(contradiction.statut, 400);
    assert.match(String(lu(contradiction).erreur), /non classées/);

    const de = lu(await traiter(db, q("/api/dossiers/de", `version=${a.version}`)));
    assert.equal((de.dossiers as unknown[]).length, 1);

    const sortie = lu(await poste(db, "/api/dossiers/ranger", { version: a.version, dossier: rep.id, retirer: true }));
    assert.deepEqual([sortie.retire, sortie.change, (sortie.dossiers as unknown[]).length], [true, true, 0]);
  });

  test("ce que rien ne renseigne se compte et s'ouvre", async (ctx) => {
    const db = neuve(ctx);
    saisir(db, { texte: "une phrase nue", langue: "fr" });
    assert.deepEqual(lu(await traiter(db, q("/api/manques"))), { auteur: 1, titre: 1 });
    assert.equal(lu(await traiter(db, q("/api/chercher", "sans=auteur"))).total, 1);
    assert.deepEqual(lu(await traiter(db, q("/api/tags-du-lieu", "tout=1"))), { tags: [], sansTag: 1 });
    assert.equal((await traiter(db, q("/api/chercher", "sans=page"))).statut, 400);
  });

  test("supprimer annonce d'abord, puis écrit ; renommer et déplacer répondent", async (ctx) => {
    const db = neuve(ctx);
    const a = saisir(db, { texte: "une citation", langue: "fr" });
    const x = lu(await poste(db, "/api/dossiers/creer", { label: "X" })).dossier as { id: string };
    const y = lu(await poste(db, "/api/dossiers/creer", { label: "Y" })).dossier as { id: string };
    await poste(db, "/api/dossiers/ranger", { version: a.version, dossier: x.id });

    assert.equal((lu(await poste(db, "/api/dossiers/renommer", { dossier: x.id, label: "Corpus" }))
      .dossier as { label: string }).label, "Corpus");
    assert.equal((lu(await poste(db, "/api/dossiers/deplacer", { dossier: x.id, parent: y.id }))
      .dossier as { parent: string }).parent, y.id);
    const boucle = await poste(db, "/api/dossiers/deplacer", { dossier: y.id, parent: x.id });
    assert.equal(boucle.statut, 400);
    assert.match(String(lu(boucle).erreur), /boucle/);

    const porteur = lu(await poste(db, "/api/dossiers/supprimer", { dossier: y.id }));
    assert.deepEqual([porteur.sousDossiers, porteur.ecrit], [1, false]);
    assert.equal((await poste(db, "/api/dossiers/supprimer", { dossier: y.id, ecrire: true })).statut, 400);

    const annonce = lu(await poste(db, "/api/dossiers/supprimer", { dossier: x.id }));
    assert.deepEqual([annonce.citations, annonce.ecrit], [1, false]);
    const fait = lu(await poste(db, "/api/dossiers/supprimer", { dossier: x.id, ecrire: true }));
    assert.equal(fait.ecrit, true);
    assert.ok(db.prepare("SELECT 1 FROM passage WHERE id = ?").get(a.passage), "aucune citation ne part");
  });

  test("chaque route refuse un champ qu'elle ne lit pas, et un oui qui n'est pas un booléen", async (ctx) => {
    const db = neuve(ctx);
    const x = lu(await poste(db, "/api/dossiers/creer", { label: "X" })).dossier as { id: string };
    for (const [route, corpsFautif] of [
      ["creer", { label: "Z", nature: "free" }],
      ["renommer", { dossier: x.id, label: "Z", collection: "c" }],
      ["deplacer", { dossier: x.id, parent: null, tri: "z" }],
      ["supprimer", { dossier: x.id, ecrire: "oui" }],
      ["ranger", { version: "v", dossier: x.id, retirer: 1 }],
    ] as const) {
      const r = await poste(db, `/api/dossiers/${route}`, corpsFautif);
      assert.equal(r.statut, 400, route);
    }
    assert.equal((await poste(db, "/api/dossiers/inconnu", {})).statut, 404);
    assert.ok(db.prepare("SELECT 1 FROM folder WHERE id = ?").get(x.id), "le refus n'a rien supprimé");
  });
});

describe("la Bibliothèque, depuis l'écran", () => {
  const lu = (r: Reponse) => r.corps as Record<string, any>;

  test("toute la base, dans l'ordre demandé, avec ce que les colonnes montrent", async (ctx) => {
    const db = neuve(ctx);
    const a = saisir(db, { texte: "ἀρχὴ", langue: "grc" });
    saisir(db, { texte: "le soleil", langue: "fr" });
    await traiter(db, { methode: "POST", chemin: "/api/versionner", parametres: new URLSearchParams(),
      corps: { version: a.version, texte: "le commencement", langue: "fr" } });
    affecter(db, a.passage, creer(db, "principe").id);
    indexer(db);

    assert.equal((await traiter(db, q("/api/chercher"))).statut, 400, "rien n'est pas tout");
    const r = lu(await traiter(db, q("/api/chercher", "tout=1&ordre=recent")));
    assert.equal(r.total, 2);
    const ligne = r.trouvailles.find((t: any) => t.passage === a.passage);
    assert.deepEqual(ligne.langues, ["grc", "fr"]);
    assert.deepEqual(ligne.tags, ["principe"]);
    assert.equal(ligne.traduction.texte, "le commencement");
    assert.equal(ligne.traduction.sens, "ltr");
    assert.equal((await traiter(db, q("/api/chercher", "tout=1&ordre=alpha"))).statut, 400);
    assert.equal((await traiter(db, q("/api/chercher", "tout=1&ordre=date&sens=haut"))).statut, 400);
    const parTexte = lu(await traiter(db, q("/api/chercher", "tout=1&ordre=citation&sens=desc")));
    assert.deepEqual(parTexte.trouvailles.map((t: any) => t.texte), ["ἀρχὴ", "le soleil"]);
    assert.equal(ligne.champs.titre, null);
    assert.ok(ligne.champs.ajout);

    // Quand c'est la traduction qui répond, elle est la ligne, et l'original est sous `base`.
    const fr = lu(await traiter(db, q("/api/chercher", "texte=commencement"))).trouvailles[0];
    assert.equal(fr.base.texte, "ἀρχὴ");
    assert.equal(fr.traduction, null);
  });

  test("la fiche : chaque version avec son livre et sa page, les dossiers, les tags", async (ctx) => {
    const db = neuve(ctx);
    const a = saisir(db, { texte: "ἀρχὴ", langue: "grc", locator: "12", typeLocator: "page" });
    await traiter(db, { methode: "POST", chemin: "/api/versionner", parametres: new URLSearchParams(),
      corps: { version: a.version, texte: "le commencement", langue: "fr", page: "7" } });
    const x = lu(await traiter(db, { methode: "POST", chemin: "/api/dossiers/creer",
      parametres: new URLSearchParams(), corps: { label: "Principes" } })).dossier;
    await traiter(db, { methode: "POST", chemin: "/api/dossiers/ranger", parametres: new URLSearchParams(),
      corps: { version: a.version, dossier: x.id } });

    const f = lu(await traiter(db, q("/api/fiche", `version=${a.version}`)));
    assert.equal(f.passage, a.passage);
    assert.deepEqual(f.versions.map((v: any) => [v.langue, v.base, v.annonce]),
      [["grc", true, "p. 12"], ["fr", false, "p. 7"]]);
    assert.deepEqual(f.dossiers.map((d: any) => d.label), ["Principes"]);
    assert.equal((await traiter(db, q("/api/fiche", "version=PAS_UNE"))).statut, 400);
  });
});

describe("la saisie refaite : tout ce qui se décide en saisissant, en une transaction", () => {
  const lu = (r: Reponse) => r.corps as Record<string, any>;
  const citer = (db: ReturnType<typeof ouvrir>, corps: unknown) =>
    traiter(db, { methode: "POST", chemin: "/api/citer", parametres: new URLSearchParams(), corps });

  test("traduction, tags, dossier, travail, note et « à vérifier » entrent avec le texte", async (ctx) => {
    const db = neuve(ctx);
    const x = lu(await traiter(db, { methode: "POST", chemin: "/api/dossiers/creer",
      parametres: new URLSearchParams(), corps: { label: "Paideia" } })).dossier;
    const r = await citer(db, {
      texte: "ἀρχὴ ἥμισυ παντός", langue: "grc", page: "12", oeuvre: "Proverbes",
      "a-verifier": true, note: "à reprendre au livre",
      traduction: { texte: "le commencement est la moitié du tout", langue: "fr", page: "7" },
      tags: ["commencement", "commencement", " "], dossiers: [x.id],
      travail: "Chapitre II", claim: "le début décide",
    });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    const c = lu(r);
    const f = lu(await traiter(db, q("/api/fiche", `version=${c.version}`)));
    assert.deepEqual(f.versions.map((v: any) => [v.langue, v.annonce, v.aVerifier]),
      [["grc", "p. 12", true], ["fr", "p. 7", false]], "la marque pend de la version saisie, pas de sa traduction");
    assert.deepEqual(f.tags, ["commencement"]);
    assert.deepEqual(f.dossiers.map((d: any) => d.label), ["Paideia"]);
    assert.equal(f.usages[0].collection, "Chapitre II");
    assert.equal(f.usages[0].claim, "le début décide");
    assert.equal(f.maNote, "à reprendre au livre");
    assert.equal(lu(await traiter(db, q("/api/chercher", "a-verifier=1"))).total, 1);
  });

  test("un refus de la suite annule tout, texte compris", async (ctx) => {
    const db = neuve(ctx);
    const r = await citer(db, { texte: "rien ne doit rester", langue: "fr", dossiers: ["PAS_UN_DOSSIER"] });
    assert.equal(r.statut, 400);
    assert.equal(r.statut === 400 && (db.prepare("SELECT count(*) AS n FROM passage").get() as { n: number }).n, 0);
    assert.equal((await citer(db, { texte: "x", langue: "fr", claim: "sans travail" })).statut, 400);
    assert.equal((await citer(db, { texte: "x", langue: "fr", tags: "pas une liste" })).statut, 400);
    assert.equal((await citer(db, { texte: "x", langue: "fr", traduction: { texte: "y", couleur: "z" } })).statut, 400);
    assert.equal((db.prepare("SELECT count(*) AS n FROM passage").get() as { n: number }).n, 0);
  });

  test("l'aperçu rend la citation telle qu'elle sortirait, et n'écrit rien", async (ctx) => {
    const db = neuve(ctx);
    const r = await citer(db, { texte: "Le style est l'homme même.", langue: "fr", page: "3", apercu: true,
                                oeuvre: "Discours", tags: ["style"] });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    const a = lu(r);
    assert.equal(a.apercu, true);
    assert.match(a.rendus[0].plat, /Le style est l.homme même/);
    for (const t of ["passage", "text_version", "work", "concept"])
      assert.equal((db.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n, 0, t);
  });

  test("« à vérifier » se pose et se lève à la main, sans toucher à une lecture de machine", async (ctx) => {
    const db = neuve(ctx);
    const v = lu(await citer(db, { texte: "recopié vite", langue: "fr" })).version;
    const poste = (corps: unknown) => traiter(db, { methode: "POST", chemin: "/api/a-verifier",
      parametres: new URLSearchParams(), corps });
    assert.deepEqual([lu(await poste({ version: v, oui: true })).change, lu(await poste({ version: v, oui: true })).change],
      [true, false]);
    assert.equal(lu(await traiter(db, q("/api/fiche", `version=${v}`))).versions[0].aVerifier, true);
    assert.equal(lu(await poste({ version: v, oui: false })).aVerifier, false);
    assert.equal((await poste({ version: v, oui: "oui" })).statut, 400);
  });
});

describe("ce que la saisie propose sans l'appliquer", () => {
  const lu = (r: Reponse) => r.corps as Record<string, any>;
  const poste = (db: ReturnType<typeof ouvrir>, chemin: string, corps: unknown) =>
    traiter(db, { methode: "POST", chemin, parametres: new URLSearchParams(), corps });

  test("le doublon probable : approchant, à part, et rien n'est écrit", async (ctx) => {
    const db = neuve(ctx);
    const a = saisir(db, { texte: "Représente-toi des hommes dans une sorte de demeure souterraine", langue: "fr" });
    const avant = (db.prepare("SELECT count(*) AS n FROM text_version").get() as { n: number }).n;
    // Collée d'un PDF : casse, césure, espaces — le repli les efface.
    const r = lu(await poste(db, "/api/saisie/proposer",
      { texte: "REPRÉSENTE-TOI  des hom-\nmes dans une sorte de demeure", langue: "fr" }));
    assert.deepEqual(r.approchant.doublons.map((d: any) => d.version), [a.version]);
    assert.equal(r.approchant.doublons[0].raison, "mêmes premiers mots");
    assert.deepEqual(r.defauts.map((d: any) => d.genre), ["cesure", "espaces"]);
    assert.equal(lu(await poste(db, "/api/saisie/proposer", { texte: "tout autre chose, vraiment différente ici", langue: "fr" }))
      .approchant.doublons.length, 0);
    assert.equal((db.prepare("SELECT count(*) AS n FROM text_version").get() as { n: number }).n, avant);
  });

  test("la langue n'est proposée que si elle diffère du champ", async (ctx) => {
    const db = neuve(ctx);
    const grec = "μῆνιν ἄειδε θεὰ Πηληϊάδεω Ἀχιλῆος";
    assert.equal(lu(await poste(db, "/api/saisie/proposer", { texte: grec, langue: "fr" })).langue.etiquette, "grc");
    assert.equal(lu(await poste(db, "/api/saisie/proposer", { texte: grec, langue: "grc" })).langue, null);
  });

  test("réparer ne fait que ce qu'on demande, et refuse un genre inconnu", async (ctx) => {
    const db = neuve(ctx);
    assert.equal(lu(await poste(db, "/api/saisie/reparer", { texte: "a  b ﬁ", genres: ["espaces"] })).texte, "a b ﬁ");
    assert.equal((await poste(db, "/api/saisie/reparer", { texte: "x", genres: ["tout"] })).statut, 400);
    assert.equal((await poste(db, "/api/saisie/reparer", { texte: "x", genres: "espaces" })).statut, 400);
  });
});

describe("agir sur plusieurs citations, par la couture", () => {
  const lu = (r: Reponse) => r.corps as Record<string, any>;
  const lot = (db: ReturnType<typeof ouvrir>, geste: string, corps: unknown) =>
    traiter(db, { methode: "POST", chemin: `/api/lot/${geste}`, parametres: new URLSearchParams(), corps });
  const trois = (db: ReturnType<typeof ouvrir>) =>
    ["la caverne", "le soleil", "la ligne"].map((texte) => saisir(db, { texte, langue: "fr" }).version);

  test("classer, puis l'état dit la part du tag", async (ctx) => {
    const db = neuve(ctx);
    const versions = trois(db);
    assert.equal(lu(await lot(db, "classer", { versions: versions.slice(0, 2), tag: "mythe" })).changees, 2);
    const e = lu(await lot(db, "etat", { versions }));
    assert.equal(e.citations, 3);
    assert.deepEqual(e.tags.map((t: any) => [t.label, t.n]), [["mythe", 2]]);
    assert.equal(lu(await lot(db, "declasser", { versions, tag: e.tags[0].id })).changees, 2);
  });

  test("ce qui manque ou ne se connaît pas est refusé, et rien n'est écrit", async (ctx) => {
    const db = neuve(ctx);
    const versions = trois(db);
    assert.equal((await lot(db, "classer", { versions })).statut, 400, "pas de tag");
    assert.equal((await lot(db, "classer", { versions, tag: "x", autre: 1 })).statut, 400, "champ inconnu");
    assert.equal((await lot(db, "classer", { versions: [], tag: "x" })).statut, 400, "lot vide");
    assert.equal((await lot(db, "classer", { versions: [...versions, "inconnue"], tag: "x" })).statut, 400);
    assert.equal((db.prepare("SELECT count(*) AS n FROM passage_concept").get() as { n: number }).n, 0);
    assert.equal((await lot(db, "effacer-tout", { versions })).statut, 404);
  });

  test("supprimer s'annonce, puis s'écrit sur demande", async (ctx) => {
    const db = neuve(ctx);
    const versions = trois(db);
    const a = lu(await lot(db, "supprimer", { versions }));
    assert.equal(a.ecrit, false);
    assert.equal(a.citations, 3);
    assert.equal(lu(await lot(db, "supprimer", { versions, ecrire: true })).ecrit, true);
    assert.equal((db.prepare("SELECT count(*) AS n FROM passage").get() as { n: number }).n, 0);
  });

  test("à vérifier et travail, en lot", async (ctx) => {
    const db = neuve(ctx);
    const versions = trois(db);
    assert.equal(lu(await lot(db, "a-verifier", { versions, oui: true })).changees, 3);
    assert.equal(lu(await lot(db, "etat", { versions })).aVerifier, 3);
    assert.deepEqual(lu(await lot(db, "travail", { versions, travail: "Mémoire" })), { collection: "Mémoire", usages: 3 });
    assert.equal(lu(await lot(db, "supprimer", { versions })).bloquees, 3);
    assert.equal((await lot(db, "supprimer", { versions, ecrire: true })).statut, 400);
  });
});

describe("modifier une citation, par la couture", () => {
  const lu = (r: Reponse) => r.corps as Record<string, any>;
  const poste = (db: ReturnType<typeof ouvrir>, corps: unknown) =>
    traiter(db, { methode: "POST", chemin: "/api/modifier", parametres: new URLSearchParams(), corps });

  test("charger, enregistrer, relire", async (ctx) => {
    const db = neuve(ctx);
    const s = saisir(db, { texte: "le soleil", langue: "fr" });
    const avant = lu(await traiter(db, q("/api/modifier", `version=${s.version}`)));
    assert.equal(avant.versions[0].sens, "ltr");
    const r = lu(await poste(db, { version: s.version, versions: [{ version: s.version, texte: "le Soleil", "a-verifier": true }],
      "tags-ajoutes": ["Bien"], note: "à relire" }));
    assert.deepEqual(r.changements.map((c: any) => c.genre), ["texte", "a-verifier", "tag", "note"]);
    const apres = lu(await traiter(db, q("/api/modifier", `version=${s.version}`)));
    assert.deepEqual([apres.versions[0].texte, apres.tags[0].label, apres.note], ["le Soleil", "Bien", "à relire"]);
  });

  test("ce qui est mal formé est refusé, et rien n'est écrit", async (ctx) => {
    const db = neuve(ctx);
    const s = saisir(db, { texte: "le soleil", langue: "fr" });
    assert.equal((await poste(db, { version: s.version, autre: 1 })).statut, 400);
    assert.equal((await poste(db, { version: s.version, versions: [{ version: s.version, texte: 3 }] })).statut, 400);
    assert.equal((await poste(db, { version: s.version, "tags-ajoutes": "Bien" })).statut, 400);
    assert.equal((await poste(db, { version: s.version, versions: [{ version: s.version, texte: "x", langue: "fran çais" }] })).statut, 400);
    assert.equal(lu(await traiter(db, q("/api/modifier", `version=${s.version}`))).versions[0].texte, "le soleil");
    assert.equal((await traiter(db, q("/api/modifier", "version=inconnue"))).statut, 400);
  });
});

describe("la page des tags, par la couture", () => {
  const lu = (r: Reponse) => r.corps as Record<string, any>;
  const geste = (db: ReturnType<typeof ouvrir>, g: string, corps: unknown) =>
    traiter(db, { methode: "POST", chemin: `/api/tags/${g}`, parametres: new URLSearchParams(), corps });

  test("l'arbre, les comptes hérités, les paires à part", async (ctx) => {
    const db = neuve(ctx);
    const s = saisir(db, { texte: "le chant des Muses", langue: "fr" });
    const haut = promouvoir(db, creer(db, "poésie").id);
    const bas = promouvoir(db, creer(db, "Muses").id, haut.id);
    affecter(db, s.passage, bas.id);
    creer(db, "muses");
    const r = lu(await traiter(db, q("/api/tags")));
    const poesie = r.tags.find((t: any) => t.label === "poésie");
    assert.deepEqual([poesie.citations, poesie.directes], [1, 0]);
    assert.deepEqual(r.tags.find((t: any) => t.label === "Muses").ancetres, ["poésie"]);
    assert.equal(r.approchant.paires.length, 1);
  });

  test("fusionner, déclarer distincts, supprimer après annonce", async (ctx) => {
    const db = neuve(ctx);
    const s = saisir(db, { texte: "le chant des Muses", langue: "fr" });
    const a = creer(db, "Muses"), b = creer(db, "muses"), c = creer(db, "chant");
    affecter(db, s.passage, b.id);
    affecter(db, s.passage, c.id);
    assert.equal(lu(await geste(db, "fusionner", { garde: a.id, absorbe: b.id })).citations, 1);
    assert.equal((await geste(db, "fusionner", { garde: a.id })).statut, 400);
    assert.deepEqual(lu(await geste(db, "supprimer", { tag: c.id })), { citations: 1, ecrit: false });
    assert.deepEqual(lu(await geste(db, "supprimer", { tag: c.id, ecrire: true })), { citations: 1, ecrit: true });
    assert.equal((await geste(db, "inventer", {})).statut, 404);
    const n = lu(await geste(db, "creer", { nom: "poésie" }));
    assert.equal(n.nature, "thesaurus");
    assert.equal(lu(await geste(db, "ranger", { tag: a.id, parent: n.id })).parent, n.id);
  });
});

describe("la page d'une œuvre, par la couture", () => {
  const lu = (r: Reponse) => r.corps as Record<string, any>;
  const geste = (db: ReturnType<typeof ouvrir>, g: string, corps: unknown) =>
    traiter(db, { methode: "POST", chemin: `/api/oeuvre/${g}`, parametres: new URLSearchParams(), corps });

  test("décrire, diviser, retirer ; ce qui est à l'envers est refusé", async (ctx) => {
    const db = neuve(ctx);
    const oeuvre = oeuvreDeTitre(db, "La République");
    saisir(db, { texte: "τὸν ἥλιον", langue: "grc", oeuvre,
      adresse: { systeme: "stephanus", libelle: "Rép. 516b", debut: [516, "b"] } });
    assert.equal(lu(await geste(db, "decrire", { oeuvre, abreviation: "Rép.", "autres-noms": ["Politeia"] })).abreviation, "Rép.");
    const f = lu(await geste(db, "diviser", { oeuvre, systeme: "stephanus", libelle: "Livre VII", de: "514 a", a: "541 b" }));
    assert.deepEqual(f.groupes.map((g: any) => g.libelle), ["Livre VII"]);
    assert.equal((await geste(db, "diviser", { oeuvre, systeme: "stephanus", libelle: "Livre X", de: "621 d", a: "595 a" })).statut, 400);
    const apres = lu(await geste(db, "retirer-division", { oeuvre, division: f.divisions[0].id }));
    assert.equal(apres.divisions.length, 0);
    assert.equal((await traiter(db, q("/api/oeuvre", "id=inconnue"))).statut, 400);
  });
});

describe("l'écran Chantiers", () => {
  const poste = (db: ReturnType<typeof ouvrir>, chemin: string, corps: unknown) =>
    traiter(db, { methode: "POST", chemin, parametres: new URLSearchParams(), corps });

  /** Un travail de trois usages, rangés dans l'ordre de leur saisie. */
  const chapitre = (db: ReturnType<typeof ouvrir>) => {
    const c = creerCollection(db, "Chapitre III");
    const usages = ["un", "deux", "trois"].map((mot) => {
      const s = saisir(db, { texte: `la citation ${mot}`, langue: "fr" });
      return citer(db, { collection: c.id, passage: s.passage, versions: [s.version] }).id;
    });
    return { c, usages };
  };

  test("la liste, le travail, l'ordre, l'écart et le claim passent la couture", async (ctx) => {
    const db = neuve(ctx);
    const { c, usages } = chapitre(db);
    const liste = corps(await traiter(db, q("/api/travaux"))) as unknown as { travaux: { id: string; enJeu: number }[] };
    assert.deepEqual(liste.travaux.map((t) => [t.id, t.enJeu]), [[c.id, 3]]);

    const ordre = [usages[2]!, usages[0]!, usages[1]!];
    assert.equal((await poste(db, "/api/travail/ordonner", { travail: c.id, ordre })).statut, 200);
    assert.equal((await poste(db, "/api/travail/ecarter", { usage: usages[0]!, ecarter: true })).statut, 200);
    assert.equal((await poste(db, "/api/travail/claim", { usage: usages[1]!, claim: "  établit  " })).statut, 200);

    const t = corps(await traiter(db, q("/api/travail", `id=${c.id}`))) as unknown as
      { usages: { id: string; texte: string; claim: string | null; ecarteLe: string | null }[] };
    assert.deepEqual(t.usages.map((u) => u.texte), ["la citation trois", "la citation un", "la citation deux"]);
    assert.ok(t.usages[1]!.ecarteLe);
    assert.equal(t.usages[2]!.claim, "établit");
  });

  test("le renommage et la note du travail passent la couture", async (ctx) => {
    const db = neuve(ctx);
    const { c } = chapitre(db);
    creerCollection(db, "Introduction");
    const r = await poste(db, "/api/travail/renommer", { travail: c.id, libelle: "  Chapitre 3  " });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    assert.equal((corps(r) as unknown as { libelle: string }).libelle, "Chapitre 3");
    // Un nom déjà pris refuse : deux travaux ne se fondent pas par un renommage.
    const pris = await poste(db, "/api/travail/renommer", { travail: c.id, libelle: "Introduction" });
    assert.equal(pris.statut, 400);
    assert.match((pris.corps as { erreur: string }).erreur, /déjà le nom/);

    assert.equal((await poste(db, "/api/travail/note", { travail: c.id, note: " ce qu'il faut défendre " })).statut, 200);
    let t = corps(await traiter(db, q("/api/travail", `id=${c.id}`))) as unknown as { libelle: string; note: string | null };
    assert.equal(t.libelle, "Chapitre 3");
    assert.equal(t.note, "ce qu'il faut défendre");
    assert.equal((await poste(db, "/api/travail/note", { travail: c.id, note: "   " })).statut, 200);
    t = corps(await traiter(db, q("/api/travail", `id=${c.id}`))) as unknown as { libelle: string; note: string | null };
    assert.equal(t.note, null, "une note vidée est retirée");

    for (const [chemin, demande] of [
      ["/api/travail/renommer", { travail: c.id, libelle: "  " }],
      ["/api/travail/renommer", { travail: "inconnu", libelle: "x" }],
      ["/api/travail/note", { travail: c.id, note: 3 }],
      ["/api/travail/note", { travail: c.id, note: "x", titre: "y" }],
    ] as const)
      assert.equal((await poste(db, chemin, demande)).statut, 400, `${chemin} ${JSON.stringify(demande)}`);
  });

  test("un ordre incomplet, un champ inconnu ou un travail inconnu sont des refus, pas des pannes", async (ctx) => {
    const db = neuve(ctx);
    const { c, usages } = chapitre(db);
    for (const [chemin, demande] of [
      ["/api/travail/ordonner", { travail: c.id, ordre: usages.slice(1) }],
      ["/api/travail/ordonner", { travail: c.id, ordre: usages, rang: 2 }],
      ["/api/travail/ecarter", { usage: usages[0]!, ecarter: "oui" }],
      ["/api/travail/creer", { libelle: "  " }],
      ["/api/travail/exporter", { travail: c.id, format: "pdf" }],
    ] as const)
      assert.equal((await poste(db, chemin, demande)).statut, 400, `${chemin} ${JSON.stringify(demande)}`);
    assert.equal((await traiter(db, q("/api/travail", "id=inconnu"))).statut, 400);
  });

  test("l'export rend un .docx en base64, sans les usages écartés", async (ctx) => {
    const db = neuve(ctx);
    const { c, usages } = chapitre(db);
    await poste(db, "/api/travail/ecarter", { usage: usages[1]!, ecarter: true });
    const r = await poste(db, "/api/travail/exporter", { travail: c.id, format: "docx" });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    const e = corps(r) as unknown as { nom: string; base64: string; phrase: string };
    assert.equal(e.nom, "Chapitre III.docx");
    assert.equal(Buffer.from(e.base64, "base64").subarray(0, 2).toString(), "PK");
    assert.match(e.phrase, /^2 citation/);
  });
});

describe("la mise en forme par la couture", () => {
  const poster = (chemin: string, corps: unknown) =>
    ({ methode: "POST", chemin, parametres: new URLSearchParams(), corps });

  test("elle entre avec la citation, revient dans la liste, et un intervalle faux se refuse", async (ctx) => {
    const db = neuve(ctx);
    const marques = [{ kind: "italic", debut: 3, fin: 10 }, { kind: "highlight", debut: 0, fin: 2 }];
    const entree = await traiter(db, poster("/api/citer", { texte: "le Cratyle", langue: "fr", marques }));
    assert.equal(entree.statut, 200);
    assert.equal((corps(entree).marques as unknown as unknown[]).length, 2, "le reçu la montre");
    const r = corps(await traiter(db, q("/api/chercher", "texte=cratyle")));
    const [t] = r.trouvailles as unknown as Array<{ texte: string; marques: Array<{ kind: string }> }>;
    assert.equal(t!.texte, "le Cratyle");
    assert.deepEqual(t!.marques.map((m) => m.kind).sort(), ["highlight", "italic"]);
    for (const faux of [[{ kind: "italic", debut: 3, fin: 99 }], [{ kind: "rouge", debut: 0, fin: 1 }], "gras"])
      assert.equal((await traiter(db, poster("/api/citer", { texte: "autre texte", langue: "fr", marques: faux }))).statut, 400);
    assert.equal(corps(await traiter(db, q("/api/chercher", "texte=autre"))).total, 0, "rien n'est entré à moitié");
  });

  test("un doublon signalé à la saisie se montre avec la sienne", async (ctx) => {
    const db = neuve(ctx);
    const texte = "Une chose est de lire le Cratyle, une autre de le comprendre";
    await traiter(db, poster("/api/citer", { texte, langue: "fr", marques: [{ kind: "italic", debut: 25, fin: 32 }] }));
    const r = corps(await traiter(db, poster("/api/saisie/proposer", { texte, langue: "fr" })));
    const { doublons } = r.approchant as unknown as { doublons: Array<{ marques: unknown }> };
    assert.deepEqual(doublons[0]!.marques, [{ kind: "italic", debut: 25, fin: 32 }]);
  });
});
